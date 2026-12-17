$ErrorActionPreference = 'Stop'
$csc = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'

$nativeSource = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../Antigravity-Cat-Widget/src/native/ForegroundHost.cs')).Path
$nativeOutput = [IO.Path]::ChangeExtension($nativeSource, '.exe')
& $csc '/nologo' '/target:exe' '/optimize+' ('/out:' + $nativeOutput) $nativeSource
if ($LASTEXITCODE -ne 0) { throw 'Native helper compilation failed' }

$shellSource = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../Antigravity-Hachimi-Pet/src-app/shell-win32/HachimiPetShell.cs')).Path
$shellVendor = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../Antigravity-Hachimi-Pet/src-app/shell-win32/vendor')).Path
$shellBinDir = Join-Path (Split-Path $shellSource -Parent) 'bin'
New-Item -ItemType Directory -Force -Path $shellBinDir | Out-Null
$shellOutput = Join-Path $shellBinDir 'HachimiPetShell.exe'
$wv2Core = Join-Path $shellVendor 'Microsoft.Web.WebView2.Core.dll'
$wv2Forms = Join-Path $shellVendor 'Microsoft.Web.WebView2.WinForms.dll'
& $csc '/nologo' '/codepage:65001' '/platform:x64' '/target:winexe' '/optimize+' `
  '/r:System.Windows.Forms.dll' '/r:System.Drawing.dll' '/r:System.Web.Extensions.dll' `
  ('/r:' + $wv2Core) ('/r:' + $wv2Forms) ('/out:' + $shellOutput) $shellSource
if ($LASTEXITCODE -ne 0) { throw 'HachimiPetShell compilation failed' }

$pluginShellDest = Join-Path $PSScriptRoot '../Antigravity-Hachimi-Pet/plugin/app/shell-win32/HachimiPetShell.exe'
Copy-Item -Force $shellOutput $pluginShellDest

$physicsSource = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../Antigravity-Physics-Pet/native/PhysicsDesktopHost.cs')).Path
$physicsOutput = [IO.Path]::ChangeExtension($physicsSource, '.exe')
& $csc '/nologo' '/codepage:65001' '/platform:x64' '/target:exe' '/optimize+' `
  '/r:System.Windows.Forms.dll' '/r:System.Drawing.dll' '/r:System.Web.Extensions.dll' `
  ('/out:' + $physicsOutput) $physicsSource
if ($LASTEXITCODE -ne 0) { throw 'PhysicsDesktopHost compilation failed' }

$tugSource = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../Antigravity-MischiefCat-Pet/native/MischiefCursorTug.cs')).Path
$tugOutput = [IO.Path]::ChangeExtension($tugSource, '.exe')
& $csc '/nologo' '/codepage:65001' '/platform:x64' '/target:exe' '/optimize+' `
  '/r:System.Web.Extensions.dll' `
  ('/out:' + $tugOutput) $tugSource
if ($LASTEXITCODE -ne 0) { throw 'MischiefCursorTug compilation failed' }
