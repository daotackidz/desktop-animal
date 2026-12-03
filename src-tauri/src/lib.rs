use std::{thread, time::Duration};

use serde::Serialize;
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewWindow,
};

const OVERLAY_LABEL: &str = "overlay";
const CURSOR_POLL_INTERVAL: Duration = Duration::from_millis(16);

/// Cursor position relative to the overlay window, in CSS (logical) pixels.
#[derive(Clone, Copy, PartialEq, Serialize)]
struct CursorPos {
    x: f64,
    y: f64,
}

/// Stretches the overlay over the primary monitor's work area (excluding the taskbar),
/// so the bottom edge of the window is the "ground" pets walk on.
fn fit_overlay_to_work_area(window: &WebviewWindow) -> tauri::Result<()> {
    let monitor = window
        .primary_monitor()?
        .or(window.current_monitor()?)
        .ok_or(tauri::Error::WindowNotFound)?;
    let area = monitor.work_area();
    window.set_position(PhysicalPosition::new(area.position.x, area.position.y))?;
    window.set_size(PhysicalSize::new(area.size.width, area.size.height))?;
    Ok(())
}

/// Streams the global cursor position to the overlay so the frontend can hit-test pets
/// and toggle click-through only while the cursor hovers a pet.
fn spawn_cursor_tracker(app: AppHandle) {
    thread::spawn(move || {
        let mut last: Option<CursorPos> = None;
        loop {
            thread::sleep(CURSOR_POLL_INTERVAL);
            let Some(window) = app.get_webview_window(OVERLAY_LABEL) else {
                break;
            };
            let (Ok(cursor), Ok(origin), Ok(scale)) = (
                app.cursor_position(),
                window.inner_position(),
                window.scale_factor(),
            ) else {
                continue;
            };
            let pos = CursorPos {
                x: (cursor.x - origin.x as f64) / scale,
                y: (cursor.y - origin.y as f64) / scale,
            };
            if last != Some(pos) {
                last = Some(pos);
                let _ = window.emit("cursor-pos", pos);
            }
        }
    });
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let toggle = MenuItem::with_id(app, "toggle", "Ẩn / Hiện thú cưng", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Thoát", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&toggle, &quit])?;

    let mut tray = TrayIconBuilder::with_id("main-tray")
        .tooltip("Desktop Animal")
        .menu(&menu)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "toggle" => {
                if let Some(window) = app.get_webview_window(OVERLAY_LABEL) {
                    if window.is_visible().unwrap_or(false) {
                        let _ = window.hide();
                    } else {
                        let _ = window.show();
                    }
                }
            }
            "quit" => app.exit(0),
            _ => {}
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let window = app
                .get_webview_window(OVERLAY_LABEL)
                .expect("overlay window must be defined in tauri.conf.json");
            fit_overlay_to_work_area(&window)?;
            // Start fully click-through; the frontend re-enables input while hovering a pet.
            window.set_ignore_cursor_events(true)?;
            window.show()?;

            setup_tray(app.handle())?;
            spawn_cursor_tracker(app.handle().clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
