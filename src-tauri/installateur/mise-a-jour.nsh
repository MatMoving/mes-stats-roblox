; Mises à jour sans question, ajoutées à l'installateur fabriqué par Tauri.
;
; Quand Mes Stats est déjà là, l'installateur de Tauri montre une page « Désinstaller avant d'installer »,
; alors que remplacer le programme suffit. Avec ces lignes, ouvrir un installateur plus récent (ou le même,
; pour réparer) remplace directement l'ancienne version, puis rouvre Mes Stats.
;
; Le compte, la clé et les chiffres sont dans un autre dossier : rien ici n'y touche.
; Première installation, ou retour à une version plus ancienne : les pages habituelles s'affichent.
;
; À la fin, Windows est prévenu que l'icône a pu changer : il la garde en mémoire, et la barre des tâches
; pouvait montrer l'ancien logo après une mise à jour.

; Appelée par NSIS juste avant la première page.
!define MUI_CUSTOMFUNCTION_GUIINIT MiseAJourDirecte

; Tauri place cette macro après ses variables ($PassiveMode, $UpdateMode…) : la fonction peut donc les utiliser.
!macro NSIS_HOOK_PREFINISHPAGE
  Var MajDirecte          ; 1 quand l'installateur a été ouvert à la main et qu'il remplace une version déjà là
  Var MajVersionInstallee
  Var MajComparaison
  Var MajWebView2
  Var MajReouverte

  Function MiseAJourDirecte
    ; Lancé par l'application elle-même (/P /R /UPDATE) : tout est déjà réglé.
    ${If} $PassiveMode = 1
      Return
    ${EndIf}

    ; Le programme est-il déjà installé, et dans quelle version ?
    ReadRegStr $MajVersionInstallee SHCTX "${UNINSTKEY}" "DisplayVersion"
    ${If} $MajVersionInstallee == ""
      Return
    ${EndIf}
    nsis_tauri_utils::SemverCompare "${VERSION}" $MajVersionInstallee
    Pop $MajComparaison
    ${If} $MajComparaison < 0
      Return
    ${EndIf}

    ; Le moteur d'affichage de Windows manque : les pages habituelles s'occupent de l'installer.
    ReadRegStr $MajWebView2 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
    ${If} $MajWebView2 == ""
      ReadRegStr $MajWebView2 HKLM "SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
    ${EndIf}
    ${If} $MajWebView2 == ""
      ReadRegStr $MajWebView2 HKCU "SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
    ${EndIf}
    ${If} $MajWebView2 == ""
      Return
    ${EndIf}

    ; Mêmes réglages que « /P /UPDATE » : une barre de progression, aucune question, raccourcis laissés tels quels.
    StrCpy $MajDirecte 1
    StrCpy $PassiveMode 1
    StrCpy $UpdateMode 1
  FunctionEnd
!macroend

!macro NSIS_HOOK_PREINSTALL
  ${If} $UpdateMode = 1
  ${AndIfNot} ${Silent}
    SendMessage $HWNDPARENT ${WM_SETTEXT} 0 "STR:Mise à jour de ${PRODUCTNAME}"
    !insertmacro MUI_HEADER_TEXT "Mise à jour vers la version ${VERSION}" "Ton compte et tes chiffres restent en place."
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; SHChangeNotify : « cet élément a changé » (0x2000) pour le programme et son raccourci épinglé, puis « relis les icônes » (0x08000000).
  ; 0x3000 : sans attendre la réponse des fenêtres ouvertes.
  System::Call 'shell32::SHChangeNotify(i 0x2000, i 0x3005, w "$INSTDIR\${MAINBINARYNAME}.exe", p 0)'
  System::Call 'shell32::SHChangeNotify(i 0x2000, i 0x3005, w "$APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar\${PRODUCTNAME}.lnk", p 0)'
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0x3000, p 0, p 0)'

  ; Lancé par l'application (/R), l'installateur la rouvre déjà lui-même : ici, seulement quand il a été ouvert à la main.
  ${If} $MajDirecte = 1
    nsis_tauri_utils::RunAsUser "$INSTDIR\${MAINBINARYNAME}.exe" ""
    Pop $MajReouverte
  ${EndIf}
!macroend
