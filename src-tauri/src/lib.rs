//! Cœur natif de Mes Stats.
//!
//! L'interface (dossier `ui/`) ne peut rien faire d'autre que ce qui est listé ici :
//! lire et écrire ses propres fichiers de données, interroger une courte liste de
//! serveurs (Roblox et GitHub), ouvrir un lien dans le navigateur, installer une
//! mise à jour publiée sur le GitHub du projet (`maj.rs`, Windows seulement), et régler
//! les notifications d'achat (`veille.rs`, et `bureau.rs` pour l'ordinateur).

#[cfg(desktop)]
mod bureau;
mod maj;
mod veille;

use std::{collections::HashMap, fs, path::PathBuf, sync::OnceLock, time::Duration};

use serde::Serialize;
use tauri::{AppHandle, Manager, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

/// Seuls serveurs que l'application a le droit de contacter.
const ALLOWED_HOSTS: [&str; 6] = [
    "apis.roblox.com",
    "games.roblox.com",
    "groups.roblox.com",
    "users.roblox.com",
    "thumbnails.roblox.com",
    "api.github.com",
];

/// Seul serveur auquel la clé API peut être envoyée.
const KEY_HOST: &str = "apis.roblox.com";
const KEY_HEADER: &str = "x-api-key";

static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();

fn client() -> &'static reqwest::Client {
    CLIENT.get_or_init(|| {
        // Une réponse « va voir ailleurs » n'est suivie que sur le même serveur : la clé ne peut pas partir avec elle.
        let same_host = reqwest::redirect::Policy::custom(|attempt| {
            let from = attempt
                .previous()
                .last()
                .and_then(|u| u.host_str().map(str::to_string));
            if attempt.previous().len() < 5 && from.as_deref() == attempt.url().host_str() {
                attempt.follow()
            } else {
                attempt.stop()
            }
        });
        reqwest::Client::builder()
            .https_only(true)
            .redirect(same_host)
            .timeout(Duration::from_secs(30))
            .user_agent(concat!("MesStats/", env!("CARGO_PKG_VERSION")))
            .build()
            .expect("client HTTP")
    })
}

/// Chemin d'un fichier de données de l'application (`<dossier privé>/<nom>.json`).
/// Le nom est limité aux lettres, chiffres et tirets : impossible de sortir du dossier.
fn data_file(app: &AppHandle, name: &str) -> Result<PathBuf, String> {
    let valid = !name.is_empty()
        && name.len() <= 48
        && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-');
    if !valid {
        return Err("Nom de fichier refusé".to_string());
    }
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(format!("{name}.json")))
}

/// Lit un fichier de données. Renvoie une chaîne vide s'il n'existe pas encore.
#[tauri::command]
fn file_load(app: AppHandle, name: String) -> Result<String, String> {
    let file = data_file(&app, &name)?;
    if !file.exists() {
        return Ok(String::new());
    }
    fs::read_to_string(file).map_err(|e| e.to_string())
}

/// Écrit un fichier de données (écriture dans un fichier temporaire, puis remplacement).
#[tauri::command]
fn file_save(app: AppHandle, name: String, json: String) -> Result<(), String> {
    let file = data_file(&app, &name)?;
    let tmp = file.with_extension("tmp");
    fs::write(&tmp, json).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &file).map_err(|e| e.to_string())
}

/// Supprime un fichier de données (compte ou jeu retiré).
#[tauri::command]
fn file_delete(app: AppHandle, name: String) -> Result<(), String> {
    let file = data_file(&app, &name)?;
    if file.exists() {
        fs::remove_file(file).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[derive(Serialize)]
struct HttpReply {
    status: u16,
    body: String,
}

/// Message d'erreur complet, avec sa cause (« … : dns error : … »).
fn explain(error: reqwest::Error) -> String {
    let mut text = error.to_string();
    let mut cause = std::error::Error::source(&error);
    while let Some(c) = cause {
        text.push_str(" : ");
        text.push_str(&c.to_string());
        cause = c.source();
    }
    text
}

/// Envoie une requête HTTPS à l'un des serveurs autorisés et renvoie la réponse telle quelle.
#[tauri::command]
async fn net_request(
    method: String,
    url: String,
    headers: Option<HashMap<String, String>>,
    body: Option<String>,
) -> Result<HttpReply, String> {
    let parsed = reqwest::Url::parse(&url).map_err(|_| "Adresse invalide".to_string())?;
    let host = parsed.host_str().unwrap_or("").to_string();
    if parsed.scheme() != "https" || !ALLOWED_HOSTS.contains(&host.as_str()) {
        return Err(format!("Serveur non autorisé : {host}"));
    }
    let method = reqwest::Method::from_bytes(method.to_uppercase().as_bytes())
        .map_err(|_| "Méthode invalide".to_string())?;

    let mut request = client().request(method, parsed);
    for (name, value) in headers.unwrap_or_default() {
        // La clé API ne part jamais ailleurs que chez Roblox.
        if name.eq_ignore_ascii_case(KEY_HEADER) && host != KEY_HOST {
            continue;
        }
        request = request.header(name.as_str(), value.as_str());
    }
    if let Some(body) = body {
        request = request.body(body);
    }

    let response = request.send().await.map_err(explain)?;
    let status = response.status().as_u16();
    let body = response.text().await.map_err(explain)?;
    Ok(HttpReply { status, body })
}

/// Ouvre un lien https dans le navigateur de l'appareil.
#[tauri::command]
fn open_url(app: AppHandle, url: String) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err("Seuls les liens https sont ouverts".to_string());
    }
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| e.to_string())
}

#[derive(Serialize)]
struct AppInfo {
    version: String,
    platform: &'static str,
    /// Écran à ouvrir en démonstration, pour les captures faites pendant la fabrication
    /// (variable MES_STATS_DEMO). Absent en usage normal.
    demo: Option<String>,
}

/// Version installée et système (« windows », « android »…).
#[tauri::command]
fn app_info(app: AppHandle) -> AppInfo {
    AppInfo {
        version: app.package_info().version.to_string(),
        platform: std::env::consts::OS,
        demo: std::env::var("MES_STATS_DEMO").ok(),
    }
}

/// Test de lancement automatique, utilisé seulement pendant la fabrication sur GitHub.
/// Si la variable MES_STATS_SMOKE contient un chemin, la commande répond `true` ; quand
/// l'interface lui envoie son rapport, il est écrit à ce chemin et l'application se ferme.
/// Sans cette variable (cas normal), la commande répond `false` et ne fait rien.
#[tauri::command]
fn smoke(app: AppHandle, report: Option<String>) -> bool {
    let Ok(path) = std::env::var("MES_STATS_SMOKE") else {
        return false;
    };
    if let Some(report) = report {
        let _ = fs::write(path, report);
        app.exit(0);
    }
    true
}

/// Ouvre la fenêtre décrite dans `tauri.conf.json`. Elle n'y est pas créée d'office (« create ») : au démarrage de Windows,
/// l'application peut se contenter de surveiller les achats.
fn window(app: &AppHandle) -> tauri::Result<()> {
    WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?.build()?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default();
    // Une seule application à la fois : relancer Mes Stats rouvre celle qui attend près de l'horloge.
    #[cfg(windows)]
    let app = app.plugin(tauri_plugin_single_instance::init(|app, args, _| {
        if !args.iter().any(|arg| arg == bureau::QUIET) {
            bureau::open(app, None);
        }
    }));
    #[cfg(desktop)]
    let app = app.invoke_handler(tauri::generate_handler![
        file_load,
        file_save,
        file_delete,
        net_request,
        open_url,
        app_info,
        maj::update_install,
        bureau::alert_apply,
        bureau::alert_test,
        bureau::alert_asked,
        bureau::alert_startup,
        smoke
    ]);
    // Sur Android, les notifications sont réglées par `MainActivity.kt`.
    #[cfg(mobile)]
    let app = app.invoke_handler(tauri::generate_handler![
        file_load,
        file_save,
        file_delete,
        net_request,
        open_url,
        app_info,
        maj::update_install,
        smoke
    ]);
    app.plugin(tauri_plugin_opener::init())
        .setup(|app| {
            maj::tidy(app.handle());
            #[cfg(mobile)]
            window(app.handle())?;
            #[cfg(desktop)]
            {
                if bureau::wants_window(app.handle()) {
                    window(app.handle())?;
                }
                bureau::start(app.handle());
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("erreur au lancement de Mes Stats")
        .run(|_app, _event| {
            // Dernière fenêtre fermée par l'utilisateur (`code` absent) : l'application reste si elle doit prévenir des achats.
            #[cfg(desktop)]
            if let tauri::RunEvent::ExitRequested {
                code: None, api, ..
            } = &_event
            {
                if bureau::stays(_app) {
                    api.prevent_exit();
                }
            }
        });
}
