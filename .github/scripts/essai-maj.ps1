# Essaie la mise à jour sur un vrai Windows, comme chez un utilisateur, avant de publier.
#   1. La dernière version publiée est installée et ouverte. On ouvre le nouvel installateur : il la remplace sans rien demander.
#   2. La même application, étiquetée 1.0.0 et pilotable par le port 9333, se met à jour avec son bouton « Mettre à jour ».
# À chaque fois : bonne version, données gardées, application rouverte.
param(
  [Parameter(Mandatory)][string]$Installateur,   # le nouvel installateur
  [Parameter(Mandatory)][string]$Version,        # sa version
  [Parameter(Mandatory)][string]$Etiquetee100    # le programme étiqueté 1.0.0
)
$ErrorActionPreference = 'Stop'
$Installateur = (Resolve-Path $Installateur).Path
$Etiquetee100 = (Resolve-Path $Etiquetee100).Path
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
function DonneesGardees {
  $c = Get-Content $compte -Raw | ConvertFrom-Json
  Verifier 'le compte est toujours là' ($c.profiles.Count -eq 1 -and $c.profiles[0].name -eq 'Essai')
  Verifier 'les autres fichiers n''ont pas bougé' ((Get-Content $temoin -Raw) -eq '{"essai":1}')
}

Write-Host '--- 1. Le nouvel installateur, ouvert par-dessus la version publiée'
Fermer
gh release download --repo $env:GITHUB_REPOSITORY --pattern 'MesStats-Setup-*.exe' --dir "$env:RUNNER_TEMP\publiee"
if ($LASTEXITCODE) { throw 'Version publiée introuvable.' }
$publie = Get-ChildItem "$env:RUNNER_TEMP\publiee\*.exe" | Select-Object -First 1
Start-Process $publie.FullName -ArgumentList '/S' -Wait
$publiee = Inscrite
Write-Host "Version publiée, installée : $publiee"
Verifier 'la version publiée est en place' ($publie.Name -eq "MesStats-Setup-$publiee.exe" -and (Test-Path (Programme)))
New-Item -ItemType Directory -Force $donnees | Out-Null
[IO.File]::WriteAllText($compte, '{"v":2,"active":"essai","profiles":[{"id":"essai","name":"Essai","key":"","games":[],"cfg":{}}]}')
[IO.File]::WriteAllText($temoin, '{"essai":1}')
if (Test-Path $raccourci) { Remove-Item $raccourci }
$ouverte = Start-Process (Programme) -PassThru
Start-Sleep -Seconds 8
Verifier 'l''ancienne application est ouverte' (-not $ouverte.HasExited)

$debut = Get-Date
$p = Start-Process $Installateur -PassThru
$null = $p.Handle # sans quoi Windows ne garde pas le code de sortie
$photos = 0
while (-not $p.HasExited -and ((Get-Date) - $debut).TotalSeconds -lt 60) {
  $p.Refresh()
  if (-not $p.HasExited -and $p.MainWindowHandle -ne 0 -and $photos -lt 2) { $photos++; Photo "windows-maj-$photos" }
  Start-Sleep -Milliseconds 100
}
if (-not $p.HasExited) {
  Photo 'windows-question'
  $p.Kill()
  throw 'L''installateur attend une réponse au lieu de mettre à jour.'
}
Write-Host ("Terminé tout seul en {0:N1} s, code {1}" -f ($p.ExitTime - $debut).TotalSeconds, $p.ExitCode)
Verifier 'aucune erreur' ($p.ExitCode -eq 0)
Verifier "version $Version inscrite" ((Inscrite) -eq $Version)
Verifier "programme en version $Version" ((DuProgramme) -eq $Version)
Verifier 'l''ancienne application a été fermée' $ouverte.HasExited
Verifier 'l''application s''est rouverte' (Rouverte $ouverte)
Verifier 'le raccourci supprimé n''est pas revenu' (-not (Test-Path $raccourci))
Start-Sleep -Seconds 6
Photo 'windows-apres-maj'
DonneesGardees
Fermer

Write-Host '--- 2. La mise à jour depuis l''application'
Copy-Item $Etiquetee100 (Programme) -Force
Verifier 'programme étiqueté 1.0.0' ((DuProgramme) -eq '1.0.0')
$ouverte = Start-Process (Programme) -PassThru
node .github/scripts/essai-maj.mjs 9333
$code = $LASTEXITCODE
if ($code -eq 3) {
  Write-Host '::warning::Mise à jour depuis l''application : pas essayée, GitHub limite les demandes de cette machine.'
  Fermer
  exit 0
}
if ($code) { Photo 'windows-question'; throw 'La mise à jour depuis l''application a échoué.' }
for ($i = 0; $i -lt 60 -and (DuProgramme) -ne $publiee; $i++) { Start-Sleep -Seconds 1 }
Verifier "programme passé de 1.0.0 à $publiee" ((DuProgramme) -eq $publiee)
Verifier "version $publiee inscrite" ((Inscrite) -eq $publiee)
Verifier 'l''application s''est rouverte' (Rouverte $ouverte)
DonneesGardees
Fermer
Write-Host 'Mise à jour : tout est bon.'
exit 0
