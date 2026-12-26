//! Mise à jour sur Windows, sans passer par le navigateur.
//!
//! L'application télécharge l'installateur publié sur le GitHub du projet, vérifie que le fichier
//! est bien celui que GitHub annonce (taille et empreinte SHA-256), le lance, puis se ferme.
//! L'installateur remplace l'ancienne version et rouvre l'application.
//!
//! L'interface ne choisit que le numéro de version : l'adresse du fichier est fixée ici.

use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
    sync::atomic::{AtomicBool, Ordering},
    time::Duration,
};

use serde::Deserialize;
use sha2::{Digest, Sha256};
use tauri::{ipc::Channel, AppHandle, Manager};

const PROJECT: &str = "MatMoving/mes-stats-roblox";
/// Un installateur pèse environ 2 Mo : au-delà, ce n'est pas le nôtre.
const MAX_SIZE: u64 = 100 * 1024 * 1024;

/// Une mise à jour est en cours : pas de deuxième, et pas de ménage dans son dossier.
static BUSY: AtomicBool = AtomicBool::new(false);

#[derive(Deserialize)]
struct Release {
    assets: Vec<Asset>,
}

#[derive(Deserialize)]
struct Asset {
    name: String,
    browser_download_url: String,
    size: u64,
    /// « sha256:… », calculée par GitHub à la publication.
    digest: Option<String>,
}

/// « 1.2.3 » en trois nombres. Tout autre texte est refusé.
fn numbers(version: &str) -> Option<[u32; 3]> {
    let mut parts = version.split('.');
    let mut next = || {
        let part = parts.next()?;
        let digits =
            !part.is_empty() && part.len() <= 5 && part.bytes().all(|b| b.is_ascii_digit());
        digits.then(|| part.parse().ok())?
    };
    let found = [next()?, next()?, next()?];
    parts.next().is_none().then_some(found)
}

fn file_name(version: &str) -> String {
    format!("MesStats-Setup-{version}.exe")
}

/// L'installateur de cette version parmi les fichiers publiés, avec son empreinte.
fn pick(release: Release, version: &str) -> Result<(Asset, String), String> {
    let name = file_name(version);
    let url = format!("https://github.com/{PROJECT}/releases/download/v{version}/{name}");
    let asset = release
        .assets
        .into_iter()
        .find(|a| a.name == name && a.browser_download_url == url)
        .ok_or("L'installateur de cette version est introuvable sur GitHub")?;
    if asset.size == 0 || asset.size > MAX_SIZE {
        return Err("Taille de fichier inattendue".to_string());
    }
    let digest = asset
        .digest
        .as_deref()
        .and_then(|d| d.strip_prefix("sha256:"))
        .filter(|d| d.len() == 64 && d.bytes().all(|b| b.is_ascii_hexdigit()))
        .ok_or("GitHub ne donne pas l'empreinte du fichier")?
        .to_ascii_lowercase();
    Ok((asset, digest))
}

/// Client à part : pas de limite de durée au total (connexion lente), mais 30 secondes sans rien recevoir l'arrêtent.
/// Les fichiers de GitHub sont servis depuis githubusercontent.com ; aucune autre redirection n'est suivie.
fn client() -> Result<reqwest::Client, String> {
    let follow = reqwest::redirect::Policy::custom(|attempt| {
        let host = attempt.url().host_str().unwrap_or("");
        let known = host == "github.com" || host.ends_with(".githubusercontent.com");
        if known && attempt.previous().len() < 5 {
            attempt.follow()
        } else {
            attempt.error("redirection refusée")
        }
    });
    reqwest::Client::builder()
        .https_only(true)
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(30))
        .redirect(follow)
        .user_agent(concat!("MesStats/", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(super::explain)
}

/// Télécharge `asset` dans `file` et vérifie sa taille et son empreinte. `part` reçoit le pourcentage.
async fn fetch(
    client: &reqwest::Client,
    asset: &Asset,
    digest: &str,
    file: &Path,
    part: impl Fn(u8),
) -> Result<(), String> {
    let mut reply = client
        .get(&asset.browser_download_url)
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(super::explain)?;
    let mut out = fs::File::create(file).map_err(|e| e.to_string())?;
    let mut hash = Sha256::new();
    let mut got: u64 = 0;
    let mut said = 0;
    while let Some(bytes) = reply.chunk().await.map_err(super::explain)? {
        got += bytes.len() as u64;
        if got > asset.size {
            break;
        }
        hash.update(&bytes);
        out.write_all(&bytes).map_err(|e| e.to_string())?;
        let now = (got * 100 / asset.size) as u8;
        if now != said {
            said = now;
            part(now);
        }
    }
    out.sync_all().map_err(|e| e.to_string())?;
    let found: String = hash.finalize().iter().map(|b| format!("{b:02x}")).collect();
    if got != asset.size || found != digest {
        return Err("Le fichier reçu n'est pas celui publié sur GitHub".to_string());
    }
    Ok(())
}

/// Dossier des installateurs téléchargés, vidé à chaque mise à jour et au lancement suivant.
fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_cache_dir()
        .map_err(|e| e.to_string())?
        .join("maj"))
}

/// Efface l'installateur de la dernière mise à jour. Il vient peut-être tout juste de nous rouvrir : on lui laisse le temps de finir.
pub fn tidy(app: &AppHandle) {
    let Ok(dir) = folder(app) else { return };
    if dir.exists() {
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_secs(20));
            if !BUSY.load(Ordering::SeqCst) {
                let _ = fs::remove_dir_all(dir);
            }
        });
    }
}

/// Télécharge la version demandée, l'installe et ferme l'application, que l'installateur rouvrira.
/// En cas d'échec, rien n'a changé : l'interface propose alors le téléchargement par le navigateur.
#[tauri::command]
pub async fn update_install(
    app: AppHandle,
    version: String,
    progress: Channel<u8>,
) -> Result<(), String> {
    if !cfg!(windows) {
        return Err("Mise à jour directe : seulement sur Windows".to_string());
    }
    if BUSY.swap(true, Ordering::SeqCst) {
        return Err("Une mise à jour est déjà en cours".to_string());
    }
    let done = install(&app, &version, &progress).await;
    if done.is_err() {
        BUSY.store(false, Ordering::SeqCst);
    }
    done
}

async fn install(app: &AppHandle, version: &str, progress: &Channel<u8>) -> Result<(), String> {
    let wanted = numbers(version).ok_or("Numéro de version refusé")?;
    if Some(wanted) <= numbers(&app.package_info().version.to_string()) {
        return Err("Cette version est déjà installée".to_string());
    }

    let client = client()?;
    let list = client
        .get(format!(
            "https://api.github.com/repos/{PROJECT}/releases/tags/v{version}"
        ))
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(super::explain)?
        .text()
        .await
        .map_err(super::explain)?;
    let release: Release = serde_json::from_str(&list).map_err(|e| e.to_string())?;
    let (asset, digest) = pick(release, version)?;

    let dir = folder(app)?;
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let file = dir.join(&asset.name);
    if let Err(error) = fetch(&client, &asset, &digest, &file, |p| {
        let _ = progress.send(p);
    })
    .await
    {
        let _ = fs::remove_dir_all(&dir);
        return Err(error);
    }

    launch(&file)?;
    app.exit(0);
    Ok(())
}

/// /P : une barre de progression, sans question · /UPDATE : remplace l'ancienne version · /R : rouvre l'application.
/// L'antivirus lit parfois le fichier qu'on vient d'écrire et bloque son ouverture un court instant : on réessaie.
fn launch(file: &Path) -> Result<(), String> {
    let mut last = String::new();
    for _ in 0..6 {
        match std::process::Command::new(file)
            .args(["/P", "/UPDATE", "/R"])
            .spawn()
        {
            Ok(_) => return Ok(()),
            Err(e) => last = e.to_string(),
        }
        std::thread::sleep(Duration::from_millis(500));
    }
    Err(last)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn release(name: &str, url: &str, size: u64, digest: Option<&str>) -> Release {
        Release {
            assets: vec![Asset {
                name: name.to_string(),
                browser_download_url: url.to_string(),
                size,
                digest: digest.map(str::to_string),
            }],
        }
    }
    const URL: &str = "https://github.com/MatMoving/mes-stats-roblox/releases/download/v1.2.3/MesStats-Setup-1.2.3.exe";
    const NAME: &str = "MesStats-Setup-1.2.3.exe";
    const SUM: &str = "sha256:E3B0C44298FC1C149AFBF4C8996FB92427AE41E4649B934CA495991B7852B855";

    #[test]
    fn versions() {
        assert_eq!(numbers("1.1.10"), Some([1, 1, 10]));
        assert!(numbers("1.1.10") > numbers("1.1.9"));
        for bad in [
            "",
            "1",
            "1.2",
            "1.2.3.4",
            "1.2.x",
            "1.2.3/../x",
            "1..3",
            " 1.2.3",
            "1.2.-3",
            "1.2.123456",
            "1.2.3-beta",
        ] {
            assert_eq!(numbers(bad), None, "{bad}");
        }
    }

    #[test]
    fn only_our_installer() {
        let (asset, sum) =
            pick(release(NAME, URL, 2_000_000, Some(SUM)), "1.2.3").expect("le bon fichier");
        assert_eq!(asset.name, NAME);
        assert_eq!(sum, SUM[7..].to_lowercase());
        // Autre dépôt, autre serveur, autre nom, autre version, taille ou empreinte absente : refusé.
        for (name, url, size, digest) in [
            (NAME, "https://github.com/autre/mes-stats-roblox/releases/download/v1.2.3/MesStats-Setup-1.2.3.exe", 1, Some(SUM)),
            (NAME, "https://exemple.com/MesStats-Setup-1.2.3.exe", 1, Some(SUM)),
            ("Autre.exe", URL, 1, Some(SUM)),
            (NAME, URL, 0, Some(SUM)),
            (NAME, URL, MAX_SIZE + 1, Some(SUM)),
            (NAME, URL, 1, None),
            (NAME, URL, 1, Some("sha256:1234")),
            (NAME, URL, 1, Some("md5:E3B0C44298FC1C149AFBF4C8996FB92427AE41E4649B934CA495991B7852B855")),
        ] {
            assert!(pick(release(name, url, size, digest), "1.2.3").is_err(), "{name} {url} {size} {digest:?}");
        }
        assert!(pick(release(NAME, URL, 1, Some(SUM)), "1.2.4").is_err());
    }
}
