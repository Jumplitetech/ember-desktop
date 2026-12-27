# Installs Ember in this folder: Python, its parts, the voice, the hearing, Claude Code and a desktop shortcut.
# Run it again at any time. What is already there is kept. -Check only says what is there and what is missing.
param([switch]$Check)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
$venv=Join-Path $root '.venv\Scripts\python.exe'

function Find-Python {
    foreach ($v in '3.13','3.12') {
        try { $p=& py "-$v" -c "import sys,struct; print(sys.executable if struct.calcsize('P')==8 else '')" 2>$null } catch { $p=$null }
        if ($LASTEXITCODE -eq 0 -and $p) { return "$p".Trim() }
    }
    $own=Join-Path $env:LOCALAPPDATA 'Programs\Python\Python313\python.exe'
    if (Test-Path $own) { return $own }
}
function Find-Claude {
    $c=Get-Command claude -ErrorAction SilentlyContinue
    if ($c) { return $c.Source }
    $own=Join-Path $HOME '.local\bin\claude.exe'
    if (Test-Path $own) { return $own }
}
function Get-Program([string]$Id,[string]$Name) {
    if (-not (Get-Command winget -ErrorAction SilentlyContinue)) { throw "$Name is missing, and so is winget. Install $Name yourself, then run this again." }
    Write-Host "Installing $Name..."
    winget install --id $Id -e --accept-source-agreements --accept-package-agreements
}
function Assert-Done([string]$What) { if ($LASTEXITCODE -ne 0) { throw "$What did not finish. Check your internet connection and run this again." } }

if ($Check) {
    "Python: $(Find-Python)"
    "Claude Code: $(Find-Claude)"
    "Ember's own Python: $(Test-Path $venv)"
    exit 0
}

try {
    Write-Host "`nEmber setup. It downloads about 1 GB, so it can take a while.`n"
    $python=Find-Python
    if (-not $python) { Get-Program 'Python.Python.3.13' 'Python 3.13'; $python=Find-Python }
    if (-not $python) { throw 'Python was installed but is not found yet. Close this window and run this again.' }
    if (-not (Test-Path $venv)) { Write-Host 'Making a place for the parts...'; & $python -m venv (Join-Path $root '.venv'); Assert-Done 'The Python folder' }
    Write-Host 'Getting the parts. The biggest one is several hundred MB...'
    & $venv -m pip install --disable-pip-version-check -r (Join-Path $root 'requirements.txt'); Assert-Done 'Getting the parts'
    & $venv -X utf8 (Join-Path $root 'tools\setup.py'); Assert-Done 'The voice and the questions'
    $claude=Find-Claude
    if (-not $claude) { Get-Program 'Anthropic.ClaudeCode' 'Claude Code' }
    & (Join-Path $PSScriptRoot 'shortcut.ps1') $venv | Out-Null
    Write-Host "`nEmber is installed, with a shortcut on your desktop."
    Write-Host 'One thing left: open a new terminal, type  claude  and sign in with your Claude account. Then open Ember.'
} catch {
    Write-Host "`nSetup stopped: $_" -ForegroundColor Yellow
    exit 1
}
