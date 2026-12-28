//! Sur ordinateur : la fenêtre, l'icône près de l'horloge et les notifications de Windows.
//!
//! Notifications d'achat activées : fermer la fenêtre ne quitte plus l'application. La fenêtre est vraiment détruite,
//! avec le moteur d'affichage ; il ne reste que ce programme et son icône près de l'horloge.
//! Désactivées : rien ne change, fermer la fenêtre quitte.

use std::{
    fs,
    sync::{Condvar, Mutex},
    time::Duration,
};

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager,
};

use crate::veille::{self, Notice};

/// Ajouté au lancement avec Windows : l'application démarre sans fenêtre, si les notifications sont activées.
pub const QUIET: &str = "--veille";
const TRAY: &str = "veille";
/// Temps entre deux vérifications.
const PAUSE: Duration = Duration::from_secs(15);

/// Le jeu de la notification qu'on vient de toucher : l'interface vient le chercher et ouvre ses ventes.
static ASKED: Mutex<Option<String>> = Mutex::new(None);
/// Réveille la surveillance sans attendre la fin de la pause, quand le réglage vient de changer.
static WAKE: (Mutex<bool>, Condvar) = (Mutex::new(false), Condvar::new());

/// Les notifications sont-elles activées sur cet ordinateur ?
pub fn enabled(app: &AppHandle) -> bool {
    app.path()
        .app_data_dir()
        .is_ok_and(|dir| veille::enabled(&dir))
}

/// Au lancement : faut-il une fenêtre ? Non si Windows vient de démarrer et qu'il n'y a qu'à surveiller.
pub fn wants_window(app: &AppHandle) -> bool {
    !(std::env::args().any(|arg| arg == QUIET) && enabled(app))
}

/// Remet la fenêtre au premier plan, ou la recrée si elle avait été fermée : depuis l'icône, une notification ou un
/// deuxième lancement. Dans un fil à part : sous Windows, créer une fenêtre pendant qu'on répond à un clic bloquerait tout.
pub fn open(app: &AppHandle, game: Option<String>) {
    if game.is_some() {
        *ASKED.lock().unwrap() = game;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        if let Some(open) = app.get_webview_window("main") {
            let _ = open.unminimize();
            let _ = open.show();
            let _ = open.set_focus();
        } else if let Err(error) = crate::window(&app) {
            eprintln!("fenêtre : {error}");
        }
    });
}

/// Lance la surveillance. Le fil tourne tant que l'application est ouverte ; notifications coupées, il ne fait que relire le réglage.
pub fn start(app: &AppHandle) {
    tray(app);
    let app = app.clone();
    std::thread::spawn(move || loop {
        if let Ok(dir) = app.path().app_data_dir() {
            let report = tauri::async_runtime::block_on(veille::check(&dir, veille::read));
            for notice in report.notices {
                if let Err(error) = show(&app, notice) {
                    eprintln!("notification : {error}");
                }
            }
        }
        let (flag, bell) = &WAKE;
        let waiting = flag.lock().unwrap();
        let (mut woken, _) = bell
            .wait_timeout_while(waiting, PAUSE, |woken| !*woken)
            .unwrap();
        *woken = false;
    });
}

/// L'icône près de l'horloge, présente seulement quand les notifications sont activées.
fn tray(app: &AppHandle) {
    let there = app.tray_by_id(TRAY).is_some();
    if there == enabled(app) || !cfg!(windows) {
        return;
    }
    if there {
        app.remove_tray_by_id(TRAY);
    } else if let Err(error) = add_tray(app) {
        eprintln!("icône près de l'horloge : {error}");
    }
}
fn add_tray(app: &AppHandle) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "ouvrir", "Ouvrir Mes Stats", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quitter", "Quitter", true, None::<&str>)?;
    // Le logo simplifié, sans ondes : à cette taille, il reste lisible.
    TrayIconBuilder::with_id(TRAY)
        .icon(tauri::include_image!("icons/32x32.png"))
        .tooltip("Mes Stats te prévient à chaque achat")
        .menu(&Menu::with_items(app, &[&show, &quit])?)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "ouvrir" => open(app, None),
            "quitter" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|icon, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                open(icon.app_handle(), None);
            }
        })
        .build(app)?;
    Ok(())
}

/// La dernière fenêtre vient de se fermer. Vrai : l'application reste, près de l'horloge.
pub fn stays(app: &AppHandle) -> bool {
    if !enabled(app) {
        return false;
    }
    // On le dit une fois, sinon on croirait l'application quittée.
    if let Ok(dir) = app.path().app_data_dir() {
        let told = dir.join("veille-dite.json");
        if !told.exists() && fs::write(told, "{}").is_ok() {
            let _ = show(
                app,
                Notice {
                    game: String::new(),
                    title: "Mes Stats reste près de l'horloge".to_string(),
                    text: "Tu seras prévenu à chaque achat. Pour quitter : clic droit sur l'icône."
                        .to_string(),
                    at: 0,
                },
            );
        }
    }
    true
}

/// Affiche une notification de Windows. La toucher ouvre l'application sur les ventes du jeu.
#[cfg(windows)]
fn show(app: &AppHandle, notice: Notice) -> Result<(), String> {
    use tauri_winrt_notification::{Duration, Toast};
    let clicked = app.clone();
    let game = Some(notice.game).filter(|game| !game.is_empty());
    // L'identifiant est celui que l'installateur donne au raccourci du menu Démarrer : Windows y prend le nom et l'icône.
    Toast::new(&app.config().identifier)
        .title(&notice.title)
        .text1(&notice.text)
        .duration(Duration::Short)
        .on_activated(move |_| {
            open(&clicked, game.clone());
            Ok(())
        })
        .show()
        .map_err(|error| error.to_string())
}
#[cfg(not(windows))]
fn show(_app: &AppHandle, notice: Notice) -> Result<(), String> {
    println!(
        "notification : {} | {} | {}",
        notice.title, notice.text, notice.game
    );
    Ok(())
}

/// Le réglage vient de changer (l'interface l'a écrit dans le fichier des comptes) : met l'icône à jour et vérifie tout de suite.
#[tauri::command]
pub fn alert_apply(app: AppHandle) {
    tray(&app);
    let (flag, bell) = &WAKE;
    *flag.lock().unwrap() = true;
    bell.notify_one();
}

/// Envoie une notification d'essai.
#[tauri::command]
pub fn alert_test(app: AppHandle) -> Result<(), String> {
    show(&app, veille::sample())
}

/// Le jeu de la notification touchée, une seule fois.
#[tauri::command]
pub fn alert_asked() -> Option<String> {
    ASKED.lock().unwrap().take()
}

/// Lancer Mes Stats avec Windows, sans fenêtre. `on` absent : dit seulement si c'est activé.
/// Le nom est celui de l'application : le désinstallateur de Tauri retire cette ligne du registre.
#[tauri::command]
pub fn alert_startup(app: AppHandle, on: Option<bool>) -> Result<bool, String> {
    let program = std::env::current_exe().map_err(|e| e.to_string())?;
    let name = app.config().product_name.clone().unwrap_or_default();
    let launch = auto_launch::AutoLaunchBuilder::new()
        .set_app_name(&name)
        .set_app_path(&program.to_string_lossy())
        .set_args(&[QUIET])
        .set_windows_enable_mode(auto_launch::WindowsEnableMode::CurrentUser)
        .build()
        .map_err(|e| e.to_string())?;
    match on {
        Some(true) => launch.enable(),
        Some(false) => launch.disable(),
        None => Ok(()),
    }
    .map_err(|e| e.to_string())?;
    launch.is_enabled().map_err(|e| e.to_string())
}
