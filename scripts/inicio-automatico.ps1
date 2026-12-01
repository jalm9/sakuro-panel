# Arranque automático del panel al iniciar sesión en Windows, sin ventana.
#   npm run inicio:instalar    crea el acceso directo en la carpeta Inicio y arranca el servicio ya
#   npm run inicio:quitar      quita el acceso directo y detiene el servicio
#   .\scripts\inicio-automatico.ps1 -Detener    solo detiene el servicio
param([switch]$Quitar, [switch]$Detener)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$link = Join-Path ([Environment]::GetFolderPath('Startup')) 'Sakuro Panel.lnk'
$pidFile = Join-Path $root 'data\servicio.pid'

function Stop-Servicio {
  if (Test-Path $pidFile) {
    $servicePid = Get-Content $pidFile
    # /T cierra también el servidor web y los recolectores que haya lanzado.
    taskkill /PID $servicePid /T /F 2>$null | Out-Null
    Remove-Item $pidFile -ErrorAction SilentlyContinue
    Write-Host "Servicio detenido (proceso $servicePid)."
  } else {
    Write-Host 'El servicio no estaba en marcha.'
  }
}

if ($Detener) { Stop-Servicio; exit 0 }

if ($Quitar) {
  if (Test-Path $link) { Remove-Item $link; Write-Host "Quitado: $link" }
  Stop-Servicio
  exit 0
}

$node = (Get-Command node -ErrorAction Stop).Source
$inner = "Start-Process -WindowStyle Hidden -FilePath '$node' -ArgumentList '--no-warnings=ExperimentalWarning','scripts\servicio.mjs' -WorkingDirectory '$root'"

$shell = New-Object -ComObject WScript.Shell
$sc = $shell.CreateShortcut($link)
$sc.TargetPath = (Get-Command powershell.exe).Source
$sc.Arguments = "-NoProfile -WindowStyle Hidden -Command `"$inner`""
$sc.WorkingDirectory = $root
$sc.WindowStyle = 7
$sc.Description = 'Panel de webs de Sakuro (http://127.0.0.1:4321)'
$sc.Save()
Write-Host "Creado: $link"

# Compila antes de arrancar para que el servicio sirva la versión actual.
Push-Location $root
try { npm run build --silent } finally { Pop-Location }
if ($LASTEXITCODE -ne 0) { Write-Host 'La compilación falló; el acceso directo está creado pero el servicio no se ha arrancado.'; exit 1 }

Stop-Servicio
Start-Process -WindowStyle Hidden -FilePath $node -ArgumentList '--no-warnings=ExperimentalWarning', 'scripts\servicio.mjs' -WorkingDirectory $root
Write-Host 'Servicio en marcha: abre http://127.0.0.1:4321 (registro en data\logs).'
