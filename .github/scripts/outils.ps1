# Fonctions communes aux essais faits sur un vrai Windows, pendant la fabrication (essai-maj.ps1 et essai-achats.ps1).
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
New-Item -ItemType Directory -Force photos | Out-Null

$cle = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Mes Stats'
$donnees = Join-Path $env:APPDATA 'com.matmoving.messtats'
$compte = Join-Path $donnees 'comptes.json'
$temoin = Join-Path $donnees 'temoin-essai.json'
$raccourci = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Mes Stats.lnk'

function Inscrite { (Get-ItemProperty $cle -ErrorAction SilentlyContinue).DisplayVersion }
function Programme { Join-Path (Get-ItemProperty $cle).InstallLocation.Trim('"') 'mes-stats.exe' }
function DuProgramme { "$((Get-Item (Programme) -ErrorAction SilentlyContinue).VersionInfo.ProductVersion)".Trim() }
function Photo($nom) {
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $image = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  [System.Drawing.Graphics]::FromImage($image).CopyFromScreen(0, 0, 0, 0, $image.Size)
  $image.Save("$PWD\photos\$nom.png")
  $image.Dispose()
}
function Verifier($ce, $bon) {
  if (-not $bon) { throw "$ce : NON" }
  Write-Host "ok  $ce"
}
# Ferme l'application et attend la fin de son moteur d'affichage, sinon la prochaine fenêtre reprendrait le même.
function Fermer {
  Get-Process mes-stats -ErrorAction SilentlyContinue | Stop-Process -Force
  for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Milliseconds 500
    $reste = Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object { $_.CommandLine -like '*com.matmoving.messtats*' }
    if (-not $reste) { return }
  }
}
# Vrai dès que l'application tourne à nouveau, dans un autre processus que l'ancien. Faux au bout de 30 secondes.
function Rouverte($ancien) {
  $chemin = Programme
  for ($i = 0; $i -lt 60; $i++) {
    if (Get-Process mes-stats -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $chemin -and $_.Id -ne $ancien.Id }) { return $true }
    Start-Sleep -Milliseconds 500
  }
  return $false
}
