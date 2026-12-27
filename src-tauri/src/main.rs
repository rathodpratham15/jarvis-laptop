// JARVIS for laptop: a hotkey-summoned frosted-glass panel around the web UI.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{Manager, WebviewWindow, WindowEvent};
use tauri_plugin_global_shortcut::{Code, Modifiers, Shortcut, ShortcutState};

/// Desktop tools. Arguments are validated and passed as argv (never through a shell).
fn run(cmd: &str, args: &[&str]) -> Result<(), String> {
    std::process::Command::new(cmd).args(args).spawn().map(|_| ()).map_err(|e| e.to_string())
}

#[tauri::command]
fn open_app(name: String) -> Result<(), String> {
    let ok = !name.is_empty() && name.len() < 60 && name.chars().all(|c| c.is_alphanumeric() || " ._-+".contains(c));
    if !ok { return Err("bad app name".into()); }
    #[cfg(target_os = "macos")]
    { return run("open", &["-a", &name]); }
    #[cfg(target_os = "windows")]
    { return run("powershell", &["-NoProfile", "-Command", &format!("Start-Process '{}'", name)]); }
    #[allow(unreachable_code)]
    Err("unsupported platform".into())
}

#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) || url.len() > 2000 { return Err("only http(s) links".into()); }
    #[cfg(target_os = "macos")]
    { return run("open", &[&url]); }
    #[cfg(target_os = "windows")]
    { return run("rundll32", &["url.dll,FileProtocolHandler", &url]); }
    #[allow(unreachable_code)]
    Err("unsupported platform".into())
}

#[tauri::command]
fn open_folder(which: String) -> Result<(), String> {
    let home = std::env::var("HOME").or_else(|_| std::env::var("USERPROFILE")).map_err(|e| e.to_string())?;
    let sub = match which.as_str() { "downloads" => "Downloads", "documents" => "Documents", "desktop" => "Desktop", "pictures" => "Pictures", _ => return Err("unknown folder".into()) };
    let path = format!("{}/{}", home, sub);
    #[cfg(target_os = "macos")]
    { return run("open", &[&path]); }
    #[cfg(target_os = "windows")]
    { return run("explorer.exe", &[&path.replace('/', "\\")]); }
    #[allow(unreachable_code)]
    Err("unsupported platform".into())
}

#[tauri::command]
fn read_clipboard() -> Result<String, String> {
    #[cfg(target_os = "macos")]
    let out = std::process::Command::new("pbpaste").output();
    #[cfg(target_os = "windows")]
    let out = std::process::Command::new("powershell").args(["-NoProfile", "-Command", "Get-Clipboard -Raw"]).output();
    out.map_err(|e| e.to_string()).map(|o| String::from_utf8_lossy(&o.stdout).chars().take(8000).collect())
}

#[tauri::command]
fn write_clipboard(text: String) -> Result<(), String> {
    use std::io::Write;
    #[cfg(target_os = "macos")]
    let mut child = std::process::Command::new("pbcopy").stdin(std::process::Stdio::piped()).spawn().map_err(|e| e.to_string())?;
    #[cfg(target_os = "windows")]
    let mut child = std::process::Command::new("clip").stdin(std::process::Stdio::piped()).spawn().map_err(|e| e.to_string())?;
    child.stdin.take().ok_or("no stdin")?.write_all(text.as_bytes()).map_err(|e| e.to_string())?;
    let _ = child.wait();
    Ok(())
}

#[tauri::command]
fn show_panel(window: WebviewWindow) {
    let _ = window.center();
    let _ = window.show();
    let _ = window.set_focus();
}

#[tauri::command]
fn hide_panel(window: WebviewWindow) {
    let _ = window.hide();
}

fn toggle(window: &WebviewWindow) {
    if window.is_visible().unwrap_or(false) {
        let _ = window.hide();
    } else {
        let _ = window.center();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn main() {
    let hotkey = Shortcut::new(Some(Modifiers::ALT), Code::Space);

    tauri::Builder::default()
        .plugin(tauri_plugin_http::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if shortcut == &hotkey && event.state() == ShortcutState::Pressed {
                        if let Some(w) = app.get_webview_window("main") {
                            toggle(&w);
                        }
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![hide_panel, show_panel, open_app, open_url, open_folder, read_clipboard, write_clipboard])
        .setup(move |app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory); // no Dock icon, like Spotlight

            let window = app.get_webview_window("main").expect("main window");

            #[cfg(target_os = "macos")]
            {
                use window_vibrancy::{apply_vibrancy, NSVisualEffectMaterial, NSVisualEffectState};
                let _ = apply_vibrancy(&window, NSVisualEffectMaterial::HudWindow, Some(NSVisualEffectState::Active), Some(24.0));
            }
            #[cfg(target_os = "windows")]
            {
                use window_vibrancy::{apply_acrylic, apply_mica};
                if apply_mica(&window, Some(true)).is_err() {
                    let _ = apply_acrylic(&window, Some((18, 18, 18, 140)));
                }
            }

            use tauri_plugin_global_shortcut::GlobalShortcutExt;
            app.global_shortcut().register(hotkey)?;

            // Hide when the panel loses focus, like a launcher.
            let w = window.clone();
            window.on_window_event(move |e| {
                if let WindowEvent::Focused(false) = e {
                    let _ = w.hide();
                }
            });

            // First launch: show the panel so the user sees it works.
            let _ = window.center();
            let _ = window.show();
            let _ = window.set_focus();
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running JARVIS");
}
