# Turns one Word file into a PDF with the Microsoft Word installed on this
# computer, hidden, for the app's Word to PDF (src/main/convert/wordToPdf.ts).
#
# Input, from the environment only (never a command line, never a string
# that is run):
#   PDFAPP_IN   the file to convert: a copy in the app's own job folder
#   PDFAPP_OUT  the PDF to write, in the same folder
#   PDFAPP_STOP a file in the same folder that the app creates to ask the
#               run to stop (a cancel or the time limit): checked between
#               Word's steps, it ends the run as a failure does, through the
#               same careful ending below. The app no longer ends Word itself.
#
# Output on stdout, one JSON object per line:
#   {"type":"pid","pid":N}         only when exactly one new WINWORD process
#                                  started for this run (DCOM starts it outside
#                                  this script's process tree), for the developer
#   {"type":"done","check":{...}}  the PDF is written; `check` reads back the
#                                  settings Word took, for the developer
#   {"type":"error","code":"failed"}
# Exit 0 on success, 1 otherwise. Error details go to stderr, which the app
# keeps for the developer only.
#
# Word runs invisible, with no alerts and with macros forced off; the file is
# opened read-only, kept out of the recent files, with a made-up password so
# that an encrypted file fails at once instead of waiting on a hidden prompt.
# Links are not updated at open nor fields at print: Word keeps those two
# options in the user's settings, so they are put back before Word quits. They
# do not keep Word from the network: measured, it asks for a remote template
# and a linked picture all the same. The app asks the user about a file that
# refers outside itself before this script is started for it.
# The file is closed without saving. Only a Word this run started is used: a
# Word the user has open (no new process, or a visible one) is left untouched,
# and the run fails. Windows may hand this run's Word a document the user
# opens meanwhile. So nothing but the run's own file is ever closed, and when
# anything else is open in it, or it became visible, or that cannot be told,
# this Word is the user's from then on: its settings are put back, it is shown
# and left running. Otherwise it is quit, or, when it will not, ended by its PID.

$ErrorActionPreference = 'Stop'

function Send-Line([string]$json) {
  [Console]::Out.WriteLine($json)
  [Console]::Out.Flush()
}

# The app asked the run to stop: it fails here, and the ending below lets
# Word go as for any failure.
function Test-Stop {
  $stop = $env:PDFAPP_STOP
  if (-not [string]::IsNullOrEmpty($stop) -and [System.IO.File]::Exists($stop)) { throw 'The app asked the run to stop.' }
}

function Get-WordIds {
  @(Get-Process -Name 'WINWORD' -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
}

function Release-Com($object) {
  if ($null -ne $object) {
    try { [void][System.Runtime.InteropServices.Marshal]::FinalReleaseComObject($object) } catch { }
  }
}

# The run's own document, by its path. The temp folder may come as a short
# (8.3) path, which GetFullPath makes long.
function Test-OwnPath($path) {
  if ($path -isnot [string] -or $path -eq '') { return $false }
  $same = [System.StringComparison]::OrdinalIgnoreCase
  [string]::Equals($path, $inPath, $same) -or [string]::Equals($path, [System.IO.Path]::GetFullPath($inPath), $same)
}

# Closes the run's own document, should it still be open, and nothing else.
function Close-Own {
  try {
    for ($i = [int]$word.Documents.Count; $i -ge 1; $i--) {
      $item = $null
      try {
        $item = $word.Documents.Item($i)
        if (Test-OwnPath $item.FullName) {
          $item.Saved = $true
          $item.Close(0)
        }
      } catch {
        [Console]::Error.WriteLine('Closing the document failed: ' + $_.Exception.Message)
      }
      Release-Com $item
    }
  } catch {
    [Console]::Error.WriteLine('Listing the open documents failed: ' + $_.Exception.Message)
  }
}

# True only when Word is certainly still this run's alone: invisible, with
# nothing but the run's own document open in it. A property that fails may
# read as null without an error, so each is checked by its type.
function Test-Alone {
  try {
    $visible = $word.Visible
    if ($visible -isnot [bool] -or $visible) { return $false }
    $documents = $word.Documents
    if ($null -eq $documents) { return $false }
    $count = $documents.Count
    if ($count -isnot [int]) { return $false }
    for ($i = 1; $i -le $count; $i++) {
      $item = $documents.Item($i)
      $own = $null -ne $item -and (Test-OwnPath $item.FullName)
      Release-Com $item
      if (-not $own) { return $false }
    }
    return $true
  } catch {
    [Console]::Error.WriteLine('Looking at the open documents failed: ' + $_.Exception.Message)
    return $false
  }
}

# Puts one setting back, when it was read; a failure is noted and no more.
function Restore-Setting([string]$name, $object, $value) {
  if ($null -eq $value) { return }
  try { $object.$name = $value } catch {
    [Console]::Error.WriteLine('Putting ' + $name + ' back failed: ' + $_.Exception.Message)
  }
}

$inPath = $env:PDFAPP_IN
$outPath = $env:PDFAPP_OUT
$word = $null
$doc = $null
$closed = $false
$ours = $false
$wordId = $null
$oldAlerts = $null
$oldSecurity = $null
$oldLinks = $null
$oldFields = $null
$code = 1
$check = [ordered]@{}

try {
  if ([string]::IsNullOrEmpty($inPath) -or [string]::IsNullOrEmpty($outPath)) { throw 'PDFAPP_IN and PDFAPP_OUT must be set.' }
  if (-not [System.IO.File]::Exists($inPath)) { throw 'The input file is not there.' }
  if ([System.IO.File]::Exists($outPath)) { throw 'The output file is there already.' }

  $before = Get-WordIds
  $word = New-Object -ComObject 'Word.Application'
  $started = @(Get-WordIds | Where-Object { $before -notcontains $_ })
  # A Word this run started is a new process, and invisible. Any other is the
  # user's: nothing in it is changed.
  if ($started.Count -lt 1 -or [bool]$word.Visible) { throw 'This Word is not one this run started.' }
  $ours = $true
  if ($started.Count -eq 1) {
    $wordId = [int]$started[0]
    Send-Line ('{"type":"pid","pid":' + $wordId + '}')
  }
  Test-Stop

  $word.Visible = $false
  $oldAlerts = $word.DisplayAlerts
  $oldSecurity = $word.AutomationSecurity
  # wdAlertsNone; msoAutomationSecurityForceDisable (no macros run, no prompt).
  $word.DisplayAlerts = 0
  $word.AutomationSecurity = 3
  # Links and fields stay as the file has them (a remote template or a linked
  # picture is asked for all the same). Both are read before either is changed.
  $oldLinks = [bool]$word.Options.UpdateLinksAtOpen
  $oldFields = [bool]$word.Options.UpdateFieldsAtPrint
  $check['linksBefore'] = $oldLinks
  $check['fieldsBefore'] = $oldFields
  $word.Options.UpdateLinksAtOpen = $false
  $word.Options.UpdateFieldsAtPrint = $false

  $missing = [System.Type]::Missing
  $password = 'pdfapp-no-password'
  Test-Stop
  $recentBefore = $word.RecentFiles.Count
  # Documents.Open(FileName, ConfirmConversions, ReadOnly, AddToRecentFiles,
  #   PasswordDocument, PasswordTemplate, Revert, WritePasswordDocument,
  #   WritePasswordTemplate, Format, Encoding, Visible, OpenAndRepair,
  #   DocumentDirection, NoEncodingDialog)
  try {
    $doc = $word.Documents.Open($inPath, $false, $true, $false, $password, $password, $false, $password, $password, 0, $missing, $false, $false, $missing, $true)
    $check['open'] = 'full'
  } catch {
    [Console]::Error.WriteLine('Documents.Open with all arguments failed: ' + $_.Exception.Message)
    # The first six, the same meaning, should the binder refuse the rest.
    $doc = $word.Documents.Open($inPath, $false, $true, $false, $password, $password)
    $check['open'] = 'short'
  }
  $check['readOnly'] = [bool]$doc.ReadOnly
  $check['automationSecurity'] = [int]$word.AutomationSecurity
  $check['displayAlerts'] = [int]$word.DisplayAlerts
  $check['visible'] = [bool]$word.Visible
  $check['updateLinks'] = [bool]$word.Options.UpdateLinksAtOpen
  $check['updateFields'] = [bool]$word.Options.UpdateFieldsAtPrint
  $check['recentAdded'] = [int]($word.RecentFiles.Count - $recentBefore)

  Test-Stop
  # wdExportFormatPDF
  $doc.ExportAsFixedFormat($outPath, 17)
  $doc.Saved = $true
  try {
    # wdDoNotSaveChanges
    $doc.Close(0)
    $check['close'] = 'Close(0)'
  } catch {
    [Console]::Error.WriteLine('Close(0) failed: ' + $_.Exception.Message)
    $doc.Close()
    $check['close'] = 'Close()'
  }
  $closed = $true
  if (-not [System.IO.File]::Exists($outPath)) { throw 'Word wrote no PDF.' }
  Test-Stop
  $code = 0
} catch {
  [Console]::Error.WriteLine('Word to PDF failed: ' + $_.Exception.Message)
} finally {
  # What Open answered is the run's own document.
  if ($null -ne $doc -and -not $closed) {
    try { $doc.Saved = $true; $doc.Close(0); $closed = $true } catch { }
  }
  Release-Com $doc
  $doc = $null
  if ($null -ne $word) {
    if ($ours) {
      if (-not $closed) { [void](Close-Own) }
      # Before Word quits, which keeps its options.
      Restore-Setting 'UpdateLinksAtOpen' $word.Options $oldLinks
      Restore-Setting 'UpdateFieldsAtPrint' $word.Options $oldFields
      try {
        $check['linksAfter'] = [bool]$word.Options.UpdateLinksAtOpen
        $check['fieldsAfter'] = [bool]$word.Options.UpdateFieldsAtPrint
      } catch {
        [Console]::Error.WriteLine('Reading the options back failed: ' + $_.Exception.Message)
      }
      $quit = $false
      $alone = Test-Alone
      if ($alone) {
        try {
          # Without an argument: measured in real Word, Quit(0) failed and
          # Quit() did not. The run's document is closed without saving, or
          # marked as saved, by now, so there is nothing to ask about.
          $word.Quit()
          $check['quit'] = 'Quit()'
          $quit = $true
        } catch {
          [Console]::Error.WriteLine('Quitting Word failed: ' + $_.Exception.Message)
          # A document of the user's may be why.
          $alone = Test-Alone
        }
      }
      if (-not $alone) {
        # The user's from now on: as it was set, then shown.
        Restore-Setting 'DisplayAlerts' $word $oldAlerts
        Restore-Setting 'AutomationSecurity' $word $oldSecurity
        Restore-Setting 'Visible' $word $true
        $check['quit'] = 'kept'
      } elseif (-not $quit -and $null -ne $wordId -and (Get-WordIds) -contains $wordId) {
        # No hidden Word stays behind.
        try { Stop-Process -Id $wordId -Force; $check['quit'] = 'ended' } catch {
          [Console]::Error.WriteLine('Ending Word failed: ' + $_.Exception.Message)
        }
      }
    }
    Release-Com $word
    $word = $null
  }
  [System.GC]::Collect()
  [System.GC]::WaitForPendingFinalizers()
}

if ($code -eq 0) {
  Send-Line (@{ type = 'done'; check = $check } | ConvertTo-Json -Compress -Depth 3)
} else {
  Send-Line '{"type":"error","code":"failed"}'
}
exit $code
