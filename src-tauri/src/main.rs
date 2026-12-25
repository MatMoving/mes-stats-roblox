// Pas de fenêtre de console noire derrière l'application sous Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    mes_stats_lib::run()
}
