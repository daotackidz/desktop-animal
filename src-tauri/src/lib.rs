use std::{thread, time::Duration};

use serde::Serialize;
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};

const OVERLAY_LABEL: &str = "overlay";
const SETTINGS_LABEL: &str = "settings";
const CURSOR_POLL_INTERVAL: Duration = Duration::from_millis(16);
/// Re-check the work area about once per second (in cursor-poll ticks).
const WORK_AREA_CHECK_TICKS: u32 = 60;

/// Cursor position relative to the overlay window, in CSS (logical) pixels.
#[derive(Clone, Copy, PartialEq, Serialize)]
struct CursorPos {
    x: f64,
    y: f64,
}

/// Stretches the overlay over the primary monitor's work area (excluding the taskbar),
/// so the bottom edge of the window is the "ground" pets walk on. No-op when already fitted.
fn fit_overlay_to_work_area(window: &WebviewWindow) -> tauri::Result<()> {
    let monitor = window
        .primary_monitor()?
        .or(window.current_monitor()?)
        .ok_or(tauri::Error::WindowNotFound)?;
    let area = monitor.work_area();
    let pos = PhysicalPosition::new(area.position.x, area.position.y);
    let size = PhysicalSize::new(area.size.width, area.size.height);
    if window.outer_position()? != pos {
        window.set_position(pos)?;
    }
    if window.inner_size()? != size {
        window.set_size(size)?;
    }
    Ok(())
}

/// Streams the global cursor position to the overlay so the frontend can hit-test pets
/// and toggle click-through only while the cursor hovers a pet. Also re-fits the overlay
/// periodically to follow resolution / taskbar changes.
fn spawn_cursor_tracker(app: AppHandle) {
    thread::spawn(move || {
        let mut last: Option<CursorPos> = None;
        // Window geometry rarely changes; each query is a blocking round trip to the
        // event loop, so refresh it only on the periodic work-area check.
        let mut geometry: Option<(PhysicalPosition<i32>, f64)> = None;
        let mut ticks: u32 = 0;
        loop {
            thread::sleep(CURSOR_POLL_INTERVAL);
            let Some(window) = app.get_webview_window(OVERLAY_LABEL) else {
                break;
            };
            if ticks % WORK_AREA_CHECK_TICKS == 0 || geometry.is_none() {
                let _ = fit_overlay_to_work_area(&window);
                geometry = window.inner_position().ok().zip(window.scale_factor().ok());
            }
            ticks = ticks.wrapping_add(1);
            let (Some((origin, scale)), Ok(cursor)) = (geometry, app.cursor_position()) else {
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

/// Focuses the settings window, creating it on demand. It is destroyed when closed,
/// so its preview animations don't run for the whole lifetime of the app.
fn show_settings(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(SETTINGS_LABEL) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
        return;
    }
    // Building a webview from an event handler on the main thread deadlocks on Windows.
    let app = app.clone();
    thread::spawn(move || {
        let built = WebviewWindowBuilder::new(
            &app,
            SETTINGS_LABEL,
            WebviewUrl::App("settings.html".into()),
        )
        .title("Desktop Animal — Cài đặt")
        .inner_size(760.0, 560.0)
        .min_inner_size(640.0, 460.0)
        .center()
        .build();
        if let Err(err) = built {
            eprintln!("failed to open settings window: {err}");
        }
    });
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let settings = MenuItem::with_id(app, "settings", "Cài đặt…", true, None::<&str>)?;
    let toggle = MenuItem::with_id(app, "toggle", "Ẩn / Hiện thú cưng", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Thoát", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&settings, &toggle, &quit])?;

    let mut tray = TrayIconBuilder::with_id("main-tray")
        .tooltip("Desktop Animal")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_settings(tray.app_handle());
            }
        })
        .on_menu_event(|app, event| match event.id().as_ref() {
            "settings" => show_settings(app),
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
        // Must be registered first. Launching the app again (e.g. after autostart) opens
        // settings in the running instance instead of stacking a second overlay.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_settings(app)))
        .plugin(tauri_plugin_autostart::Builder::new().build())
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
