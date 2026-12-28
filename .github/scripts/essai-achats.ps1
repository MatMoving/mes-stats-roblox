# Essaie les notifications d'achat sur un vrai Windows, comme chez un utilisateur, avant de publier.
#   1. On les active dans l'application : elle vérifie les achats, envoie la notification d'essai et se lance avec Windows.
#   2. On ferme la fenêtre : l'application reste près de l'horloge, sans moteur d'affichage. La relancer rouvre la fenêtre.
#   3. Lancée par Windows, elle n'ouvre pas de fenêtre. Notifications coupées, fermer la fenêtre la quitte.
#   4. Désinstallée, elle ne se lance plus avec Windows.
# Le programme installé par essai-maj.ps1 est remplacé par la copie étiquetée 1.0.0, pilotable par le port 9333 :
# Windows n'affiche que les notifications d'une application installée. La clé du compte d'essai n'existe pas : Roblox la refuse.
param([Parameter(Mandatory)][string]$Etiquetee100)
$ErrorActionPreference = 'Stop'
$Etiquetee100 = (Resolve-Path $Etiquetee100).Path
. "$PSScriptRoot\outils.ps1"

$vus = Join-Path $donnees 'achats-vus.json'
$lancement = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
Add-Type -Name Ecran -Namespace MesStats -MemberDefinition @'
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string classe, string titre);
[DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr fenetre);
[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr fenetre, uint message, IntPtr w, IntPtr l);
'@

function Fenetre {
  $f = [MesStats.Ecran]::FindWindow([NullString]::Value, 'Mes Stats')
  if ($f -ne [IntPtr]::Zero -and [MesStats.Ecran]::IsWindowVisible($f)) { return $f }
  return [IntPtr]::Zero
}
function Ouverte { (Fenetre) -ne [IntPtr]::Zero }
# Comme la croix de la fenêtre.
function FermerLaFenetre { $null = [MesStats.Ecran]::PostMessage((Fenetre), 0x10, [IntPtr]::Zero, [IntPtr]::Zero) }
function Moteurs {
  @(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object { $_.CommandLine -like '*com.matmoving.messtats*' }).Count
}
function Attendre($secondes, [scriptblock]$condition) {
  for ($i = 0; $i -lt $secondes * 4; $i++) {
    if (& $condition) { return $true }
    Start-Sleep -Milliseconds 250
  }
  return $false
}
function EcrireCompte($active) {
  $texte = '{"v":2,"active":"essai","profiles":[{"id":"essai","name":"Essai","key":"cle-d-essai","games":[{"universeId":"1","name":"Jeu essai"}],"cfg":{}}],"alert":{"on":' + $active + ',"mute":{}}}'
  [IO.File]::WriteAllText($compte, $texte)
}
function Memoire($programme) {
  $programme.Refresh()
  Write-Host ("    mémoire : {0:N0} Mo en propre, {1:N0} Mo en comptant la mémoire partagée" -f ($programme.PrivateMemorySize64 / 1MB), ($programme.WorkingSet64 / 1MB))
}

Write-Host '--- 1. Activer les notifications'
Fermer
Copy-Item $Etiquetee100 (Programme) -Force
EcrireCompte 'false'
Remove-Item $vus, (Join-Path $donnees 'veille-dite.json') -ErrorAction SilentlyContinue
$app = Start-Process (Programme) -PassThru
node .github/scripts/essai-achats.mjs 9333
$code = $LASTEXITCODE
Start-Sleep -Milliseconds 700
Photo 'windows-notification'
if ($code) { throw 'Les notifications ne s''activent pas.' }
# Les notifications reçues par Windows : ce PowerShell-là sait parler à cette partie de Windows.
$lire = '[void][Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]; ' +
  '[Windows.UI.Notifications.ToastNotificationManager]::History.GetHistory(''com.matmoving.messtats'') | ForEach-Object { $_.Content.InnerText }'
$recues = @(powershell.exe -NoProfile -Command $lire)
Write-Host "Notifications reçues par Windows : $($recues -join ' / ')"
if (-not $recues) { Write-Host '::warning::Windows ne garde pas trace de la notification d''essai : regarder la photo « windows-notification ».' }
$etat = (Get-Content $vus -Raw | ConvertFrom-Json).state
Write-Host "Dernière vérification des achats : $etat"
Verifier 'les achats sont vérifiés' ($etat -in 'droit', 'reseau')
if ($etat -eq 'reseau') { Write-Host '::warning::Roblox n''a pas répondu à la surveillance.' }
$ligne = (Get-ItemProperty $lancement).'Mes Stats'
Verifier "au démarrage de Windows : $ligne" ($ligne -eq "`"$(Programme)`" --veille")

Write-Host '--- 2. Fermer la fenêtre, puis relancer'
Verifier 'la fenêtre est ouverte' (Ouverte)
FermerLaFenetre
Verifier 'la fenêtre se ferme' (Attendre 10 { -not (Ouverte) })
Start-Sleep -Milliseconds 1500
Photo 'windows-horloge'
Verifier 'le moteur d''affichage s''arrête' (Attendre 25 { (Moteurs) -eq 0 })
Verifier 'l''application reste' (-not $app.HasExited)
Memoire $app
$avant = (Get-Item $vus).LastWriteTime
Verifier 'elle continue de vérifier les achats' (Attendre 40 { (Get-Item $vus -ErrorAction SilentlyContinue).LastWriteTime -gt $avant })
$deuxieme = Start-Process (Programme) -PassThru
Verifier 'relancée, elle rouvre sa fenêtre' (Attendre 20 { Ouverte })
Verifier 'sans deuxième programme' (Attendre 10 { $deuxieme.HasExited })
Verifier 'c''est toujours le même' (-not $app.HasExited)
node .github/scripts/essai-achats.mjs 9333 verifier
if ($LASTEXITCODE) { Photo 'windows-question'; throw 'La fenêtre rouverte ne marche pas.' }
Photo 'windows-rouverte'

Write-Host '--- 3. Lancée par Windows, puis notifications coupées'
Fermer
$app = Start-Process (Programme) -ArgumentList '--veille' -PassThru
Start-Sleep -Seconds 10
Verifier 'pas de fenêtre' (-not (Ouverte))
Verifier 'elle tourne' (-not $app.HasExited)
Memoire $app
Fermer
EcrireCompte 'false'
$app = Start-Process (Programme) -PassThru
Verifier 'la fenêtre s''ouvre' (Attendre 20 { Ouverte })
Start-Sleep -Seconds 4
FermerLaFenetre
Verifier 'fermer la fenêtre quitte l''application' (Attendre 15 { $app.HasExited })

Write-Host '--- 4. Désinstaller'
Start-Process (Join-Path (Split-Path (Programme)) 'uninstall.exe') -ArgumentList '/S' -Wait
Verifier 'elle ne se lance plus avec Windows' (Attendre 30 { -not (Get-ItemProperty $lancement -ErrorAction SilentlyContinue).'Mes Stats' })
Verifier 'le compte est toujours là' (Test-Path $compte)
Write-Host 'Notifications d''achat : tout est bon.'
exit 0
