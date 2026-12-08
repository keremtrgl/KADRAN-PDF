# The app's bridge to the Windows voices (src/main/speech.ts): lists the
# OneCore voices and turns text into speech with them, through WinRT
# Windows.Media.SpeechSynthesis, without a network. It never plays anything
# and never writes a file: the speech is made in memory and goes back over
# stdout as a WAV. One process serves request after request.
#
# Input on stdin only (never a command line, never a string that is run):
# blocks of a 4-byte little-endian length and that many bytes of UTF-8 JSON,
# each a request:
#   {"type":"voices"}
#   {"type":"speak","id":N,"text":TEXT,"voice":ID,"rate":R}
#       ID is a voice's VoiceInformation.Id; R is 0.5 to 2 (1 is normal)
#   {"type":"end"}
# The script ends at the end block, or when stdin closes.
#
# Output on stdout, one UTF-8 JSON object per line:
#   {"type":"voices","voices":[{"id":ID,"name":TEXT,"lang":TAG},...]}
#   {"type":"audio","id":N,"wav":BASE64}
#   {"type":"error","id":N-or-null,"code":"no-voice"|"failed"|"restricted"}
# Error details go to stderr, which the app does not keep.
#
# The framing below (Read-Exact, Read-Block) is the same as in
# resources/print/print.ps1: the two scripts ship in separate folders.

# A restricted PowerShell (ConstrainedLanguage) cannot use WinRT: say so at
# once, with nothing but what that mode allows.
if ($ExecutionContext.SessionState.LanguageMode -ne 'FullLanguage') {
  Write-Output '{"type":"error","id":null,"code":"restricted"}'
  exit 3
}

$ErrorActionPreference = 'Stop'

# UTF-8 both ways, without a byte order mark, so the text keeps its letters.
try { [Console]::InputEncoding = New-Object System.Text.UTF8Encoding $false } catch { }
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false } catch { }

$stdin = [Console]::OpenStandardInput()

# The longest JSON block, in bytes, and the largest WAV (as in speech.ts).
$maxJson = 65536
$maxWav = 16777216

function Send-Line($object) {
  [Console]::Out.WriteLine((ConvertTo-Json -InputObject $object -Compress -Depth 4))
  [Console]::Out.Flush()
}

function Send-Error($id, [string]$code) {
  Send-Line ([ordered]@{ type = 'error'; id = $id; code = $code })
}

# Exactly $count bytes from stdin, or $null when it ends first.
function Read-Exact([int]$count) {
  $buffer = New-Object byte[] $count
  $offset = 0
  while ($offset -lt $count) {
    $read = $stdin.Read($buffer, $offset, $count - $offset)
    if ($read -le 0) { return $null }
    $offset += $read
  }
  return , $buffer
}

# The next JSON block, or $null when stdin ends first.
function Read-Block {
  $size = Read-Exact 4
  if ($null -eq $size) { return $null }
  $length = [BitConverter]::ToUInt32($size, 0)
  if ($length -lt 2 -or $length -gt $maxJson) { throw 'A block is too long.' }
  $json = Read-Exact ([int]$length)
  if ($null -eq $json) { return $null }
  return ConvertFrom-Json ([System.Text.Encoding]::UTF8.GetString($json))
}

try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
  $null = [Windows.Media.SpeechSynthesis.SpeechSynthesisStream, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
  $null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
} catch {
  [Console]::Error.WriteLine('WinRT speech is not there: ' + $_.Exception.Message)
  Send-Error $null 'failed'
  exit 1
}

# WinRT's IAsyncOperation<T> as a .NET Task, which can be waited for.
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and
  $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1

function Wait-Operation($operation, [type]$resultType) {
  $task = $asTask.MakeGenericMethod($resultType).Invoke($null, @($operation))
  $null = $task.Wait(-1)
  return $task.Result
}

$synthesizer = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer

function Send-Voices {
  $list = New-Object System.Collections.ArrayList
  foreach ($voice in [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices) {
    $null = $list.Add([ordered]@{ id = [string]$voice.Id; name = [string]$voice.DisplayName; lang = [string]$voice.Language })
  }
  Send-Line ([ordered]@{ type = 'voices'; voices = $list })
}

function Send-Speech($request) {
  $id = [long]$request.id
  $voice = $null
  foreach ($one in [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices) {
    if ([string]$one.Id -ceq [string]$request.voice) { $voice = $one; break }
  }
  if ($null -eq $voice) { Send-Error $id 'no-voice'; return }
  $text = [string]$request.text
  $rate = [double]$request.rate
  if ($text.Trim() -eq '' -or $rate -lt 0.5 -or $rate -gt 2) { Send-Error $id 'failed'; return }

  $synthesizer.Voice = $voice
  $synthesizer.Options.SpeakingRate = $rate
  $stream = Wait-Operation ($synthesizer.SynthesizeTextToStreamAsync($text)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
  try {
    $size = [long]$stream.Size
    if ($size -lt 44 -or $size -gt $maxWav) { Send-Error $id 'failed'; return }
    $reader = New-Object Windows.Storage.Streams.DataReader ($stream.GetInputStreamAt(0))
    try {
      $null = Wait-Operation ($reader.LoadAsync([uint32]$size)) ([uint32])
      $bytes = New-Object byte[] $size
      $reader.ReadBytes($bytes)
    } finally {
      $reader.Dispose()
    }
  } finally {
    $stream.Dispose()
  }
  # Base64 needs no escaping: the line is put together as it is, which is
  # far quicker than ConvertTo-Json on a string of some MB.
  [Console]::Out.WriteLine('{"type":"audio","id":' + $id + ',"wav":"' + [Convert]::ToBase64String($bytes) + '"}')
  [Console]::Out.Flush()
}

try {
  while ($true) {
    $request = Read-Block
    if ($null -eq $request) { exit 0 }
    switch ([string]$request.type) {
      'end' { exit 0 }
      'voices' {
        try {
          Send-Voices
        } catch {
          [Console]::Error.WriteLine('The voices could not be listed: ' + $_.Exception.Message)
          Send-Error $null 'failed'
        }
      }
      'speak' {
        try {
          Send-Speech $request
        } catch {
          [Console]::Error.WriteLine('The speech could not be made: ' + $_.Exception.Message)
          Send-Error ([long]$request.id) 'failed'
        }
      }
      default { throw 'An unknown request.' }
    }
  }
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  Send-Error $null 'failed'
  exit 1
}
