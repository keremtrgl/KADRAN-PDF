# The app's bridge to the Windows printers (src/main/printers.ts): lists the
# printers, tells what one of them can do, and prints sheets to it. It uses
# System.Drawing.Printing only, with the standard print controller, which
# shows no window. It never writes a file of its own: the sheets come over
# stdin and go straight to the printer. Only PrintToFile, when the request
# asks for it, has the printer driver write its output to that file.
#
# Input on stdin only (never a command line, never a string that is run):
# blocks of a 4-byte little-endian length and that many bytes of UTF-8 JSON.
# The first block is the request, one of:
#   {"type":"list"}
#   {"type":"details","printer":NAME,"paper":ID}
#       ID is a paper's RawKind; one the printer lacks means its default paper
#   {"type":"print","printer":NAME,"paper":ID,"copies":N,"duplex":"simplex"|"long"|"short",
#    "color":BOOL,"title":TEXT,"toFile":PATH-or-null}
# After a print request come the sheets, each a block
#   {"type":"sheet","landscape":BOOL,"length":N}
# followed by N bytes of PNG, the whole paper, and at last {"type":"end"}.
# When stdin closes before the end block, the job is cancelled (AbortDoc).
#
# Output on stdout, one UTF-8 JSON object per line:
#   {"type":"printer","name":NAME,"isDefault":BOOL}       per printer, for list
#   {"type":"paper","id":ID,"name":TEXT,"width":W,"height":H}
#       per paper, for details; W and H in hundredths of an inch, as the driver gives them
#   {"type":"details","duplex":BOOL,"color":BOOL,"maxCopies":N,"paper":ID,
#    "area":{"x":X,"y":Y,"width":W,"height":H}-or-null,"port":TEXT,"driver":TEXT}
#       the chosen paper and, upright, its printable area in hundredths of an inch;
#       the printer's port and driver as Windows keeps them ('' when unknown):
#       a PORTPROMPT: port asks the user for a file name
#   {"type":"taken","n":K}    a print job is ready (K = 0) or has drawn its K-th sheet
#   {"type":"done"}
#   {"type":"error","code":"no-printer"|"failed"|"restricted"}
# Exit 0 when done, 2 when cancelled, 1 or 3 otherwise. Error details go to
# stderr, which the app does not keep.

# A restricted PowerShell (ConstrainedLanguage) cannot use System.Drawing:
# say so at once, with nothing but what that mode allows.
if ($ExecutionContext.SessionState.LanguageMode -ne 'FullLanguage') {
  Write-Output '{"type":"error","code":"restricted"}'
  exit 3
}

$ErrorActionPreference = 'Stop'

# UTF-8 both ways, without a byte order mark, so printer names keep their letters.
try { [Console]::InputEncoding = New-Object System.Text.UTF8Encoding $false } catch { }
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false } catch { }

Add-Type -AssemblyName System.Drawing

$stdin = [Console]::OpenStandardInput()

# The longest JSON block, and the largest sheet, in bytes.
$maxJson = 65536
$maxSheet = 536870912

# What the error line says when the script stops on an exception.
$script:code = 'failed'

function Send-Line($object) {
  [Console]::Out.WriteLine((ConvertTo-Json -InputObject $object -Compress -Depth 4))
  [Console]::Out.Flush()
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

# The next sheet as { Landscape; Bytes }, 'end' at the end block, or $null when stdin ends first.
function Read-Sheet {
  $block = Read-Block
  if ($null -eq $block) { return $null }
  if ($block.type -eq 'end') { return 'end' }
  if ($block.type -ne 'sheet') { throw 'A sheet was expected.' }
  $length = [long]$block.length
  if ($length -lt 1 -or $length -gt $maxSheet) { throw 'A sheet has a wrong length.' }
  $bytes = Read-Exact ([int]$length)
  if ($null -eq $bytes) { return $null }
  return [pscustomobject]@{ Landscape = [bool]$block.landscape; Bytes = $bytes }
}

# The settings of the printer of that name; stops with no-printer when there is none.
function Get-Printer($name) {
  if ($name -isnot [string] -or $name -eq '') {
    $script:code = 'no-printer'
    throw 'No printer name.'
  }
  $settings = New-Object System.Drawing.Printing.PrinterSettings
  $settings.PrinterName = $name
  if (-not $settings.IsValid) {
    $script:code = 'no-printer'
    throw 'No such printer.'
  }
  return $settings
}

# The printer's paper whose RawKind is $id, or $null.
function Find-Paper($settings, $id) {
  foreach ($size in $settings.PaperSizes) {
    if ([int]$size.RawKind -eq [int]$id) { return $size }
  }
  return $null
}

function Send-List {
  $default = ''
  try { $default = [string](New-Object System.Drawing.Printing.PrinterSettings).PrinterName } catch { }
  foreach ($name in [System.Drawing.Printing.PrinterSettings]::InstalledPrinters) {
    Send-Line ([ordered]@{ type = 'printer'; name = [string]$name; isDefault = ([string]$name -ceq $default) })
  }
  Send-Line @{ type = 'done' }
}

# The port and the driver of a printer of this computer, as Windows keeps
# them (read only); '' for what is not there, such as a shared printer of
# another computer.
function Get-PortAndDriver([string]$name) {
  $found = [ordered]@{ port = ''; driver = '' }
  try {
    $key = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey('SYSTEM\CurrentControlSet\Control\Print\Printers\' + $name)
    if ($null -ne $key) {
      try {
        $found.port = [string]$key.GetValue('Port')
        $found.driver = [string]$key.GetValue('Printer Driver')
      } finally {
        $key.Dispose()
      }
    }
  } catch {
    [Console]::Error.WriteLine('The port is unknown: ' + $_.Exception.Message)
  }
  return $found
}

function Send-Details($request) {
  $settings = Get-Printer $request.printer
  foreach ($size in $settings.PaperSizes) {
    Send-Line ([ordered]@{
        type = 'paper'; id = [int]$size.RawKind; name = [string]$size.PaperName
        width = [int]$size.Width; height = [int]$size.Height
      })
  }
  # A fresh PageSettings at each read of DefaultPageSettings: keep this one.
  $page = $settings.DefaultPageSettings
  $chosen = Find-Paper $settings $request.paper
  if ($null -eq $chosen) { $chosen = $page.PaperSize }
  $area = $null
  try {
    $page.PaperSize = $chosen
    $page.Landscape = $false
    $printable = $page.PrintableArea
    $area = [ordered]@{ x = [double]$printable.X; y = [double]$printable.Y; width = [double]$printable.Width; height = [double]$printable.Height }
  } catch {
    [Console]::Error.WriteLine('The printable area is unknown: ' + $_.Exception.Message)
  }
  $where = Get-PortAndDriver $request.printer
  Send-Line ([ordered]@{
      type = 'details'; duplex = [bool]$settings.CanDuplex; color = [bool]$settings.SupportsColor
      maxCopies = [int]$settings.MaximumCopies; paper = [int]$chosen.RawKind; area = $area
      port = $where.port; driver = $where.driver
    })
  Send-Line @{ type = 'done' }
}

# Prints the sheets that follow on stdin. 'done', 'cancelled' or 'failed'.
function Invoke-Print($request) {
  $settings = Get-Printer $request.printer
  $script:paper = Find-Paper $settings $request.paper
  if ($null -eq $script:paper) { throw 'The printer has no such paper.' }
  $settings.Copies = [int16]$request.copies
  $settings.Collate = $true
  switch ([string]$request.duplex) {
    'long' { $settings.Duplex = [System.Drawing.Printing.Duplex]::Vertical }
    'short' { $settings.Duplex = [System.Drawing.Printing.Duplex]::Horizontal }
    default { $settings.Duplex = [System.Drawing.Printing.Duplex]::Simplex }
  }
  if ($request.toFile -is [string] -and $request.toFile -ne '') {
    $settings.PrintToFile = $true
    $settings.PrintFileName = $request.toFile
  }
  $script:color = [bool]$request.color

  $document = New-Object System.Drawing.Printing.PrintDocument
  $document.PrinterSettings = $settings
  $document.DocumentName = [string]$request.title
  $document.PrintController = New-Object System.Drawing.Printing.StandardPrintController
  $document.DefaultPageSettings.PaperSize = $script:paper
  $document.DefaultPageSettings.Color = $script:color

  Send-Line ([ordered]@{ type = 'taken'; n = 0 })
  $script:current = Read-Sheet
  if ($null -eq $script:current) { return 'cancelled' }
  if ($script:current -is [string]) { return 'done' }
  $script:taken = 0
  $script:outcome = 'done'

  $document.add_QueryPageSettings({
      param($sender, $e)
      $e.PageSettings.PaperSize = $script:paper
      $e.PageSettings.Color = $script:color
      $e.PageSettings.Landscape = $script:current.Landscape
    })
  $document.add_PrintPage({
      param($sender, $e)
      try {
        $stream = New-Object System.IO.MemoryStream (, $script:current.Bytes)
        $script:current = $null
        try {
          $image = [System.Drawing.Image]::FromStream($stream)
          try {
            # The graphics start at the printable area: move back to the
            # paper's corner and draw the sheet over the whole paper.
            $e.Graphics.TranslateTransform(-$e.PageSettings.HardMarginX, -$e.PageSettings.HardMarginY)
            $bounds = $e.PageBounds
            $e.Graphics.DrawImage($image, [float]0, [float]0, [float]$bounds.Width, [float]$bounds.Height)
          } finally {
            $image.Dispose()
          }
        } finally {
          $stream.Dispose()
        }
        $script:taken++
        Send-Line ([ordered]@{ type = 'taken'; n = $script:taken })
        $next = Read-Sheet
        if ($null -eq $next) {
          $script:outcome = 'cancelled'
          $e.Cancel = $true
          $e.HasMorePages = $false
        } elseif ($next -is [string]) {
          $e.HasMorePages = $false
        } else {
          $script:current = $next
          $e.HasMorePages = $true
        }
      } catch {
        [Console]::Error.WriteLine('Printing a sheet failed: ' + $_.Exception.Message)
        $script:outcome = 'failed'
        $e.Cancel = $true
        $e.HasMorePages = $false
      }
    })
  $document.Print()
  $document.Dispose()
  return $script:outcome
}

try {
  $request = Read-Block
  if ($null -eq $request) { exit 2 }
  switch ([string]$request.type) {
    'list' { Send-List; exit 0 }
    'details' { Send-Details $request; exit 0 }
    'print' {
      $outcome = Invoke-Print $request
      if ($outcome -eq 'done') { Send-Line @{ type = 'done' }; exit 0 }
      if ($outcome -eq 'cancelled') { exit 2 }
      Send-Line ([ordered]@{ type = 'error'; code = 'failed' })
      exit 1
    }
    default { throw 'An unknown request.' }
  }
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  Send-Line ([ordered]@{ type = 'error'; code = $script:code })
  exit 1
}
