# Makes the Ember shortcut on the desktop. Give the python.exe that has localdive: .\shortcut.ps1 C:\path\to\venv\Scripts\python.exe
param([Parameter(Mandatory)][string]$Python)
$root=Split-Path $PSScriptRoot
$s=(New-Object -ComObject WScript.Shell).CreateShortcut("$([Environment]::GetFolderPath('Desktop'))\Ember.lnk")
$s.TargetPath=(Join-Path (Split-Path $Python) 'pythonw.exe'); $s.Arguments="-X utf8 `"$root\engine\app.py`""
$s.WorkingDirectory=$root; $s.IconLocation="$root\client\public\assets\icon.ico"; $s.Save(); $s.FullName
