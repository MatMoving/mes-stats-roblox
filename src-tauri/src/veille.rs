//! Notifications d'achat, même quand la fenêtre est fermée.
//!
//! Le script du jeu range ses 40 derniers achats chez Roblox (MemoryStore « MesStatsAchats »). Ici, on relit cette
//! liste de temps en temps avec la clé du compte, et on prévient pour chaque achat pas encore vu. Rien n'est écrit chez Roblox.
//!
//! - Windows : un fil de l'application s'en charge. Une fois la fenêtre fermée, elle reste près de l'horloge, sans moteur d'affichage.
//! - Android : un petit service s'en charge (`android/SalesService.kt`), dans son propre processus. Il appelle `check` d'ici.
//!
//! Le réglage (activé ou non, jeux en sourdine) est écrit par l'interface dans le fichier des comptes, sous « alert ».

use std::{
    collections::BTreeSet,
    fs,
    future::Future,
    path::Path,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use serde::Serialize;
use serde_json::{json, Map, Value};

/// Ce qui a déjà été annoncé, pour chaque jeu. L'interface lit aussi ce fichier : il dit de quand date la dernière vérification.
const SEEN: &str = "achats-vus.json";
/// Au-delà, les achats arrivés d'un coup (application fermée longtemps) tiennent en une seule notification.
const APART: usize = 3;

#[derive(Serialize, Debug, PartialEq)]
pub struct Notice {
    /// Numéro du jeu : toucher la notification ouvre ses ventes.
    pub game: String,
    pub title: String,
    pub text: String,
    /// Moment de l'achat, en secondes.
    pub at: u64,
}

/// `state` : « ok » · « droit » la clé ne peut pas lire · « reseau » pas de réponse · « arret » les notifications sont coupées
#[derive(Serialize, Debug)]
pub struct Report {
    pub state: &'static str,
    pub notices: Vec<Notice>,
}

struct Game {
    id: String,
    name: String,
}

struct Sale {
    id: String,
    at: u64,
    name: String,
    /// Prix sans doute payé, en Robux.
    paid: Option<u64>,
    /// Roblox a sans doute baissé le prix dans le pays du joueur : le montant est une estimation.
    about: bool,
}

pub fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs())
}

/// Un texte JSON, ou rien si le fichier manque ou est abîmé.
fn load(dir: &Path, name: &str) -> Option<Value> {
    serde_json::from_str(&fs::read_to_string(dir.join(name)).ok()?).ok()
}

/// L'interface a-t-elle activé les notifications sur cet appareil ?
pub fn enabled(dir: &Path) -> bool {
    load(dir, "comptes.json").is_some_and(|accounts| accounts["alert"]["on"] == json!(true))
}

/// La clé et les jeux à surveiller : ceux du compte ouvert, sauf ceux mis en sourdine. Rien si c'est désactivé ou sans clé.
fn watched(accounts: &Value) -> Option<(String, Vec<Game>)> {
    let alert = &accounts["alert"];
    if alert["on"] != json!(true) {
        return None;
    }
    let profiles = accounts["profiles"].as_array()?;
    let profile = profiles
        .iter()
        .find(|p| p["id"] == accounts["active"])
        .or(profiles.first())?;
    let key = profile["key"].as_str().filter(|k| !k.is_empty())?;
    let games = profile["games"]
        .as_array()?
        .iter()
        .filter_map(|game| {
            let id = match &game["universeId"] {
                Value::String(id) => id.clone(),
                Value::Number(id) => id.to_string(),
                _ => return None,
            };
            let digits = !id.is_empty() && id.len() <= 20 && id.bytes().all(|b| b.is_ascii_digit());
            let muted = alert["mute"].get(&id).is_some_and(|m| *m != json!(false));
            (digits && !muted).then(|| Game {
                name: game["name"].as_str().unwrap_or("ton jeu").to_string(),
                id,
            })
        })
        .collect();
    Some((key.to_string(), games))
}

/// Les achats contenus dans la réponse de Roblox. Une valeur peut arriver telle quelle, ou en texte JSON.
fn sales(body: &str) -> Vec<Sale> {
    let Ok(reply) = serde_json::from_str::<Value>(body) else {
        return Vec::new();
    };
    let items = reply["items"]
        .as_array()
        .or(reply["memoryStoreSortedMapItems"].as_array());
    let Some(item) = items.into_iter().flatten().find(|item| {
        let id = item["id"]
            .as_str()
            .or_else(|| item["path"].as_str()?.rsplit('/').next());
        id == Some("liste")
    }) else {
        return Vec::new();
    };
    let value = match &item["value"] {
        Value::String(text) => serde_json::from_str(text).unwrap_or_default(),
        value => value.clone(),
    };
    let list = value["l"].as_array().cloned().unwrap_or_default();
    let mut found: Vec<Sale> = list
        .iter()
        .filter_map(|sale| {
            let part = sale["r"].as_f64().unwrap_or(1.0).clamp(0.3, 1.0);
            let price = sale["p"].as_f64().filter(|p| *p > 0.0 && *p < 1e9);
            Some(Sale {
                id: sale["u"].as_str()?.to_string(),
                at: sale["t"].as_f64()? as u64,
                name: sale["n"].as_str().unwrap_or("un article").to_string(),
                paid: price.map(|p| (p * part).round() as u64),
                about: part < 1.0,
            })
        })
        .collect();
    found.sort_by_key(|sale| sale.at);
    found
}

/// Ce qui te revient sur un prix : Roblox garde 30 %.
fn yours(paid: u64) -> u64 {
    paid * 7 / 10
}

/// 12500 → « 12 500 », avec une espace fine qui ne se coupe pas.
fn count(n: u64) -> String {
    let digits = n.to_string();
    let mut out = String::new();
    for (i, digit) in digits.chars().enumerate() {
        if i > 0 && (digits.len() - i) % 3 == 0 {
            out.push('\u{202f}');
        }
        out.push(digit);
    }
    out
}

/// « il y a 25 min », seulement si l'achat n'est pas tout récent.
fn ago(at: u64, now: u64) -> String {
    let minutes = now.saturating_sub(at) / 60;
    match minutes {
        0..=9 => String::new(),
        10..=59 => format!(" · il y a {minutes} min"),
        60..=1439 => format!(" · il y a {} h", minutes / 60),
        _ => format!(" · il y a {} j", minutes / 1440),
    }
}

/// Les textes à afficher pour les nouveaux achats d'un jeu.
fn notices(game: &Game, fresh: &[Sale], now: u64) -> Vec<Notice> {
    let notice = |title: String, text: String, at: u64| Notice {
        game: game.id.clone(),
        title,
        text,
        at,
    };
    if fresh.len() <= APART {
        return fresh
            .iter()
            .map(|sale| {
                let title = match sale.paid {
                    Some(paid) => format!(
                        "💰 {}+{} Robux · {}",
                        if sale.about { "≈ " } else { "" },
                        count(yours(paid)),
                        sale.name
                    ),
                    None => format!("💰 Achat · {}", sale.name),
                };
                let price = sale.paid.map_or(String::new(), |paid| {
                    let about = if sale.about { "environ " } else { "" };
                    format!(" · payé {about}{} Robux", count(paid))
                });
                notice(
                    title,
                    format!("{}{price}{}", game.name, ago(sale.at, now)),
                    sale.at,
                )
            })
            .collect();
    }
    let total: u64 = fresh.iter().filter_map(|s| s.paid.map(yours)).sum();
    let about = fresh.iter().any(|s| s.about);
    let mut names: Vec<&str> = Vec::new();
    for sale in fresh.iter().rev() {
        if !names.contains(&sale.name.as_str()) {
            names.push(&sale.name);
        }
    }
    let more = names.len().saturating_sub(APART);
    names.truncate(APART);
    let mut list = names.join(", ");
    if more > 0 {
        list.push_str(&format!(
            " et {more} autre{}",
            if more > 1 { "s" } else { "" }
        ));
    }
    vec![notice(
        format!(
            "💰 {} achats · {}+{} Robux",
            fresh.len(),
            if about { "≈ " } else { "" },
            count(total)
        ),
        format!("{} · {list}", game.name),
        fresh.last().map_or(now, |s| s.at),
    )]
}

/// Lit la liste des achats d'un jeu. Renvoie le code de la réponse et son contenu.
pub async fn read(key: String, game: String) -> Result<(u16, String), String> {
    let reply = super::client()
        .get(format!(
            "https://{}/cloud/v2/universes/{game}/memory-store/sorted-maps/MesStatsAchats/items?maxPageSize=200",
            super::KEY_HOST
        ))
        .header(super::KEY_HEADER, key)
        .timeout(Duration::from_secs(12))
        .send()
        .await
        .map_err(super::explain)?;
    let status = reply.status().as_u16();
    Ok((status, reply.text().await.map_err(super::explain)?))
}

/// Une vérification : lit les achats de chaque jeu, retient ce qui a été vu et renvoie ce qu'il faut annoncer.
/// La toute première fois, les achats déjà faits sont seulement retenus : on n'annonce que les suivants.
pub async fn check<F, R>(dir: &Path, read: F) -> Report
where
    F: Fn(String, String) -> R,
    R: Future<Output = Result<(u16, String), String>>,
{
    let quiet = |state| Report {
        state,
        notices: Vec::new(),
    };
    let Some((key, games)) = load(dir, "comptes.json").as_ref().and_then(watched) else {
        return quiet("arret");
    };
    let mut known = load(dir, SEEN)
        .and_then(|seen| seen["games"].as_object().cloned())
        .unwrap_or_default();
    let mut kept = Map::new();
    let mut out = quiet("ok");
    let at = now();
    for game in &games {
        let old = known.remove(&game.id);
        // Plus de réseau : inutile d'attendre la réponse des autres jeux.
        let reply = if out.state == "reseau" {
            Err(String::new())
        } else {
            read(key.clone(), game.id.clone()).await
        };
        let (state, list) = match reply {
            Ok((200, body)) => ("ok", sales(&body)),
            Ok((404, _)) => ("ok", Vec::new()), // le jeu n'a encore rien rangé
            Ok((401 | 403, _)) => ("droit", Vec::new()),
            _ => ("reseau", Vec::new()),
        };
        if state != "ok" {
            out.state = state;
            if let Some(old) = old {
                kept.insert(game.id.clone(), old);
            }
            continue;
        }
        let seen: Option<BTreeSet<&str>> = old
            .as_ref()
            .and_then(|o| o.as_array())
            .map(|list| list.iter().filter_map(Value::as_str).collect());
        let ids: Vec<&str> = list.iter().map(|s| s.id.as_str()).collect();
        kept.insert(game.id.clone(), json!(ids));
        if let Some(seen) = seen {
            let fresh: Vec<Sale> = list
                .into_iter()
                .filter(|sale| !seen.contains(sale.id.as_str()))
                .collect();
            out.notices.extend(notices(game, &fresh, at));
        }
    }
    // On retient avant d'annoncer : si l'application s'arrête ici, rien ne sera annoncé deux fois.
    let record = json!({ "v": 1, "at": at, "state": out.state, "games": kept });
    let tmp = dir.join("achats-vus.tmp");
    let saved = fs::write(&tmp, record.to_string()).and_then(|()| fs::rename(&tmp, dir.join(SEEN)));
    if saved.is_err() {
        out.notices.clear(); // disque plein : mieux vaut se taire que répéter la même notification toutes les 15 secondes
    }
    out
}

/// Le texte du bouton « Envoyer un essai ».
pub fn sample() -> Notice {
    Notice {
        game: String::new(),
        title: "💰 +69 Robux · Pack de 500 pièces".to_string(),
        text: "Exemple : voilà ce que tu recevras à chaque achat".to_string(),
        at: now(),
    }
}

/// Appelées par l’objet « Sales » de `android/SalesService.kt`, avec le dossier privé de l’application.
#[cfg(target_os = "android")]
mod android {
    use std::path::Path;

    use jni::{
        objects::{JObject, JString},
        sys::jstring,
        JNIEnv,
    };

    fn answer(env: &JNIEnv, value: &impl serde::Serialize) -> jstring {
        let text = serde_json::to_string(value).unwrap_or_default();
        env.new_string(text)
            .map_or(std::ptr::null_mut(), |t| t.into_raw())
    }

    #[no_mangle]
    pub extern "system" fn Java_com_matmoving_messtats_Sales_check<'a>(
        mut env: JNIEnv<'a>,
        _object: JObject<'a>,
        dir: JString<'a>,
    ) -> jstring {
        let dir: String = env.get_string(&dir).map(Into::into).unwrap_or_default();
        let report = tauri::async_runtime::block_on(super::check(Path::new(&dir), super::read));
        answer(&env, &report)
    }

    #[no_mangle]
    pub extern "system" fn Java_com_matmoving_messtats_Sales_sample<'a>(
        env: JNIEnv<'a>,
        _object: JObject<'a>,
    ) -> jstring {
        answer(&env, &super::sample())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{cell::RefCell, collections::HashMap, path::PathBuf};

    /// Un dossier neuf, avec un compte à deux jeux.
    fn folder(name: &str, alert: Value) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("mes-stats-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        accounts(&dir, alert);
        dir
    }
    fn accounts(dir: &Path, alert: Value) {
        let file = json!({
            "v": 2, "active": "b", "alert": alert,
            "profiles": [
                { "id": "a", "key": "AUTRE", "games": [{ "universeId": "999", "name": "Pas le bon compte" }] },
                { "id": "b", "key": "CLE", "games": [
                    { "universeId": "101", "name": "Jeu A" },
                    { "universeId": 202, "name": "Jeu B" },
                    { "universeId": "../303", "name": "Refusé" },
                ] },
            ],
        });
        fs::write(dir.join("comptes.json"), file.to_string()).unwrap();
    }
    fn sale(id: &str, at: u64, name: &str, price: Value) -> Value {
        json!({ "u": id, "t": at, "k": "pass", "id": 1, "n": name, "p": price })
    }
    fn reply(list: &[Value]) -> (u16, String) {
        let body = json!({ "items": [
            { "path": "cloud/v2/universes/1/memory-store/sorted-maps/MesStatsAchats/items/signe", "value": { "v": 1, "t": 5 } },
            { "path": "cloud/v2/universes/1/memory-store/sorted-maps/MesStatsAchats/items/liste", "id": "liste", "value": { "v": 1, "l": list } },
        ] });
        (200, body.to_string())
    }
    /// Lance une vérification avec un faux Roblox. Un jeu sans réponse prévue : pas de réseau.
    fn run(dir: &Path, web: &HashMap<&str, (u16, String)>) -> (Report, Vec<(String, String)>) {
        let asked = RefCell::new(Vec::new());
        let report = tauri::async_runtime::block_on(check(dir, |key, game| {
            asked.borrow_mut().push((key, game.clone()));
            let answer = web
                .get(game.as_str())
                .cloned()
                .ok_or("pas de réseau".to_string());
            async move { answer }
        }));
        (report, asked.into_inner())
    }
    fn titles(report: &Report) -> Vec<&str> {
        report.notices.iter().map(|n| n.title.as_str()).collect()
    }

    #[test]
    fn only_new_sales_once() {
        let dir = folder("neufs", json!({ "on": true, "mute": {} }));
        let t = now();
        let mut web = HashMap::from([
            ("101", reply(&[sale("a-1", t - 9000, "Vieux", json!(10))])),
            ("202", (404, String::new())),
        ]);
        // Première fois : ce qui a été vendu avant n'est pas annoncé. Seul le compte ouvert est lu, avec sa clé.
        let (report, asked) = run(&dir, &web);
        assert_eq!(report.state, "ok");
        assert!(report.notices.is_empty());
        let clean = [("CLE", "101"), ("CLE", "202")].map(|(k, g)| (k.to_string(), g.to_string()));
        assert_eq!(asked, clean);
        // Un achat dans chaque jeu, dont le tout premier du second.
        web.insert(
            "101",
            reply(&[
                sale("a-1", t - 9000, "Vieux", json!(10)),
                sale("a-2", t, "Pack de 500 pièces", json!(99)),
            ]),
        );
        web.insert("202", reply(&[sale("b-1", t - 1500, "VIP", json!(18000))]));
        let (report, _) = run(&dir, &web);
        assert_eq!(
            titles(&report),
            [
                "💰 +69 Robux · Pack de 500 pièces",
                "💰 +12\u{202f}600 Robux · VIP"
            ]
        );
        assert_eq!(report.notices[0].text, "Jeu A · payé 99 Robux");
        assert_eq!(
            report.notices[1].text,
            "Jeu B · payé 18\u{202f}000 Robux · il y a 25 min"
        );
        assert_eq!(report.notices[1].game, "202");
        // Rien de neuf : rien à dire. Et la clé n'est jamais écrite dans le fichier.
        assert!(run(&dir, &web).0.notices.is_empty());
        let file = fs::read_to_string(dir.join(SEEN)).unwrap();
        assert!(!file.contains("CLE") && file.contains("a-2"));
    }

    #[test]
    fn lower_price_or_unknown() {
        let dir = folder("prix", json!({ "on": true }));
        let t = now();
        let mut web = HashMap::from([("101", reply(&[])), ("202", reply(&[]))]);
        run(&dir, &web);
        let mut cheap = sale("a-1", t, "Coussin doré", json!(99));
        cheap["r"] = json!(0.35);
        web.insert(
            "101",
            reply(&[cheap, sale("a-2", t, "Hors vente", Value::Null)]),
        );
        let (report, _) = run(&dir, &web);
        // 35 % de 99 : 35 Robux payés, 24 pour toi.
        assert_eq!(
            titles(&report),
            ["💰 ≈ +24 Robux · Coussin doré", "💰 Achat · Hors vente"]
        );
        assert_eq!(report.notices[0].text, "Jeu A · payé environ 35 Robux");
        assert_eq!(report.notices[1].text, "Jeu A");
    }

    #[test]
    fn many_at_once() {
        let dir = folder("absence", json!({ "on": true }));
        let t = now();
        let mut web = HashMap::from([("101", reply(&[])), ("202", reply(&[]))]);
        run(&dir, &web);
        let names = ["VIP", "Nuke", "VIP", "Pièces", "Relance", "Nuke"];
        let list: Vec<Value> = names
            .iter()
            .enumerate()
            .map(|(i, n)| sale(&format!("a-{i}"), t - 100 + i as u64, n, json!(100)))
            .collect();
        web.insert("101", reply(&list));
        let (report, _) = run(&dir, &web);
        assert_eq!(titles(&report), ["💰 6 achats · +420 Robux"]);
        assert_eq!(
            report.notices[0].text,
            "Jeu A · Nuke, Relance, Pièces et 1 autre"
        );
    }

    #[test]
    fn nothing_lost_without_network() {
        let dir = folder("panne", json!({ "on": true }));
        let t = now();
        let full = HashMap::from([("101", reply(&[])), ("202", reply(&[]))]);
        run(&dir, &full);
        // Pas de réseau : une seule demande, et l'état est gardé.
        let (report, asked) = run(&dir, &HashMap::new());
        assert_eq!((report.state, asked.len()), ("reseau", 1));
        // Roblox refuse la clé pour un jeu, l'autre continue.
        let mut web = full.clone();
        web.insert("101", (403, String::new()));
        web.insert("202", reply(&[sale("b-1", t, "VIP", json!(10))]));
        let (report, _) = run(&dir, &web);
        assert_eq!((report.state, report.notices.len()), ("droit", 1));
        // Le réseau revient : l'achat fait pendant la panne est annoncé.
        web.insert("101", reply(&[sale("a-9", t, "Nuke", json!(10))]));
        assert_eq!(titles(&run(&dir, &web).0), ["💰 +7 Robux · Nuke"]);
        // Une réponse illisible ne fait rien planter et n'annonce rien.
        web.insert("101", (200, "<html>".to_string()));
        assert!(run(&dir, &web).0.notices.is_empty());
    }

    #[test]
    fn off_and_muted() {
        let t = now();
        for off in [json!({ "on": false }), Value::Null, json!({ "on": "oui" })] {
            let dir = folder("coupe", off);
            let (report, asked) = run(&dir, &HashMap::new());
            assert_eq!((report.state, asked.len()), ("arret", 0));
            assert!(!enabled(&dir));
        }
        let dir = folder("sourdine", json!({ "on": true, "mute": { "101": 1 } }));
        assert!(enabled(&dir));
        let mut web = HashMap::from([("202", reply(&[]))]);
        let (_, asked) = run(&dir, &web);
        assert_eq!(asked.len(), 1);
        // Un jeu qui n'est plus en sourdine repart de zéro : les achats faits entre-temps ne tombent pas d'un coup.
        accounts(&dir, json!({ "on": true, "mute": {} }));
        web.insert("101", reply(&[sale("a-1", t, "Nuke", json!(10))]));
        assert!(run(&dir, &web).0.notices.is_empty());
        // Fichier des comptes absent ou abîmé.
        fs::write(dir.join("comptes.json"), "{").unwrap();
        assert_eq!(run(&dir, &web).0.state, "arret");
    }

    #[test]
    fn value_as_text() {
        let text = json!({ "v": 1, "l": [sale("a-1", 12, "Texte", json!(10))] }).to_string();
        let body = json!({ "memoryStoreSortedMapItems": [{ "id": "liste", "value": text }] });
        let found = sales(&body.to_string());
        assert_eq!((found.len(), found[0].name.as_str()), (1, "Texte"));
    }

    #[test]
    fn numbers_and_times() {
        assert_eq!(count(7), "7");
        assert_eq!(count(1234), "1\u{202f}234");
        assert_eq!(count(1234567), "1\u{202f}234\u{202f}567");
        assert_eq!([99, 60, 28, 1].map(yours), [69, 42, 19, 0]);
        assert_eq!(ago(1000, 1000 + 599), "");
        assert_eq!(ago(1000, 1000 + 7300), " · il y a 2 h");
        assert_eq!(ago(1000, 1000 + 200000), " · il y a 2 j");
    }
}
