mod phrases;

use std::{thread, time::Duration};

use serde::Serialize;
use tauri::{
    AppHandle, Emitter, Listener, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
    menu::{CheckMenuItem, Menu, MenuItem, Submenu},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};

const OVERLAY_LABEL: &str = "overlay";
const SETTINGS_LABEL: &str = "settings";
const CURSOR_POLL_INTERVAL: Duration = Duration::from_millis(33);
/// Re-check the work area about once per second (in cursor-poll ticks).
const WORK_AREA_CHECK_TICKS: u32 = 30;
/// Overlay đang ẩn: các tracker chỉ dò thưa, riêng phần toàn màn hình vẫn chạy để hiện lại được.
const HIDDEN_POLL_INTERVAL: Duration = Duration::from_millis(500);
const VISIBLE_CHECK_TICKS: u32 = 10;

/// Cursor position relative to the overlay window, in CSS (logical) pixels.
#[derive(Clone, Copy, PartialEq, Serialize)]
struct CursorPos {
    x: f64,
    y: f64,
}

/// Work area of a monitor in physical pixels, with its DPI scale.
fn monitor_area(monitor: &tauri::Monitor) -> (Rect, f64) {
    let a = monitor.work_area();
    let (x, y) = (a.position.x, a.position.y);
    let rect = Rect {
        left: x,
        top: y,
        right: x + a.size.width as i32,
        bottom: y + a.size.height as i32,
    };
    (rect, monitor.scale_factor())
}

/// Vùng overlay phủ: work area màn hình chính, nối thêm các màn hình liền kề cùng hàng
/// (cùng top, bottom, tỉ lệ DPI) để mặt đất liền một dải; các bố trí khác chỉ dùng màn hình chính.
fn overlay_area(primary: (Rect, f64), monitors: &[(Rect, f64)]) -> Rect {
    let (mut area, scale) = primary;
    loop {
        let next = monitors.iter().find(|(m, s)| {
            *s == scale
                && m.top == area.top
                && m.bottom == area.bottom
                && (m.left == area.right || m.right == area.left)
        });
        let Some((m, _)) = next else {
            return area;
        };
        area.left = area.left.min(m.left);
        area.right = area.right.max(m.right);
    }
}

/// Stretches the overlay over the work area (excluding the taskbar) of the primary monitor
/// and the monitors in line with it, so the bottom edge of the window is the "ground" pets
/// walk on. No-op when already fitted.
fn fit_overlay_to_work_area(window: &WebviewWindow) -> tauri::Result<()> {
    let primary = window
        .primary_monitor()?
        .or(window.current_monitor()?)
        .ok_or(tauri::Error::WindowNotFound)?;
    let monitors: Vec<_> = window.available_monitors()?.iter().map(monitor_area).collect();
    let area = overlay_area(monitor_area(&primary), &monitors);
    let pos = PhysicalPosition::new(area.left, area.top);
    let size = PhysicalSize::new((area.right - area.left) as u32, (area.bottom - area.top) as u32);
    if window.outer_position()? != pos {
        window.set_position(pos)?;
    }
    if window.inner_size()? != size {
        window.set_size(size)?;
    }
    Ok(())
}

/// Cursor position in physical pixels. Gọi thẳng Win32 vì `AppHandle::cursor_position`
/// phải đi vòng qua vòng lặp sự kiện, đánh thức luồng chính mỗi lần đọc.
#[cfg(windows)]
fn cursor_position(_app: &AppHandle) -> Option<PhysicalPosition<f64>> {
    use windows_sys::Win32::{Foundation::POINT, UI::WindowsAndMessaging::GetCursorPos};
    let mut p = POINT { x: 0, y: 0 };
    (unsafe { GetCursorPos(&mut p) } != 0).then(|| PhysicalPosition::new(p.x as f64, p.y as f64))
}

#[cfg(not(windows))]
fn cursor_position(app: &AppHandle) -> Option<PhysicalPosition<f64>> {
    app.cursor_position().ok()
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
        let mut hidden = false;
        loop {
            thread::sleep(if hidden { HIDDEN_POLL_INTERVAL } else { CURSOR_POLL_INTERVAL });
            let Some(window) = app.get_webview_window(OVERLAY_LABEL) else {
                break;
            };
            // Hỏi trạng thái hiện/ẩn thưa thôi vì mỗi lần là một vòng khứ hồi tới event loop.
            if hidden || ticks % VISIBLE_CHECK_TICKS == 0 {
                hidden = !window.is_visible().unwrap_or(true);
            }
            if hidden {
                continue;
            }
            if ticks % WORK_AREA_CHECK_TICKS == 0 || geometry.is_none() {
                let _ = fit_overlay_to_work_area(&window);
                geometry = window.inner_position().ok().zip(window.scale_factor().ok());
            }
            ticks = ticks.wrapping_add(1);
            let (Some((origin, scale)), Some(cursor)) = (geometry, cursor_position(&app)) else {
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

const PLATFORM_POLL_INTERVAL: Duration = Duration::from_millis(150);
/// Đọc lại vị trí overlay ~1,5s một lần; phát lại danh sách ~3s một lần cho webview vừa nạp lại.
const PLATFORM_GEOMETRY_TICKS: u32 = 10;
const PLATFORM_REEMIT_TICKS: u32 = 20;
/// Mép quá sát đỉnh work area (cửa sổ toàn màn hình...) thì pet không có chỗ đứng.
const PLATFORM_MIN_TOP_GAP: f64 = 48.0;
const PLATFORM_MIN_WIDTH: f64 = 32.0;
const WINDOW_MIN_SIZE: i32 = 64;

/// Top edge segment of another app's window, in overlay CSS pixels.
#[derive(Clone, Copy, PartialEq, Debug, Serialize)]
struct Platform {
    left: f64,
    right: f64,
    top: f64,
}

/// Screen rectangle in physical pixels.
#[derive(Clone, Copy, PartialEq, Debug)]
struct Rect {
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
}

fn subtract_span(spans: &[(i32, i32)], cut_left: i32, cut_right: i32) -> Vec<(i32, i32)> {
    let mut out = Vec::with_capacity(spans.len() + 1);
    for &(l, r) in spans {
        if cut_right <= l || cut_left >= r {
            out.push((l, r));
            continue;
        }
        if l < cut_left {
            out.push((l, cut_left));
        }
        if cut_right < r {
            out.push((cut_right, r));
        }
    }
    out
}

/// Visible parts `(left, right, top)` of the top edges of standable windows.
/// `windows` is in z-order, front first; the flag marks windows pets may stand on
/// (the others only hide edges behind them).
fn visible_edges(windows: &[(Rect, bool)]) -> Vec<(i32, i32, i32)> {
    let mut edges = Vec::new();
    for (i, &(rect, standable)) in windows.iter().enumerate() {
        if !standable {
            continue;
        }
        let mut spans = vec![(rect.left, rect.right)];
        for &(front, _) in &windows[..i] {
            if front.top <= rect.top && rect.top < front.bottom {
                spans = subtract_span(&spans, front.left, front.right);
                if spans.is_empty() {
                    break;
                }
            }
        }
        edges.extend(spans.into_iter().map(|(l, r)| (l, r, rect.top)));
    }
    edges
}

/// Clips edges to the overlay (`origin`/`size` physical) and converts them to its CSS pixels.
fn to_platforms(
    edges: &[(i32, i32, i32)],
    origin: PhysicalPosition<i32>,
    size: PhysicalSize<u32>,
    scale: f64,
) -> Vec<Platform> {
    let (width, height) = (size.width as f64 / scale, size.height as f64 / scale);
    let to_css = |v: i32, o: i32| ((v - o) as f64 / scale).round();
    edges
        .iter()
        .filter_map(|&(l, r, top)| {
            let top = to_css(top, origin.y);
            let left = to_css(l, origin.x).max(0.0);
            let right = to_css(r, origin.x).min(width);
            (top >= PLATFORM_MIN_TOP_GAP && top < height && right - left >= PLATFORM_MIN_WIDTH)
                .then_some(Platform { left, right, top })
        })
        .collect()
}

const WALL_MIN_HEIGHT: f64 = 48.0;

/// Visible part of a window's side, in overlay CSS pixels. `left`: the window's left side
/// (reached by a pet walking right). `over`: the part reaches the window's top edge, so a pet
/// climbing all the way up can step onto it.
#[derive(Clone, Copy, PartialEq, Debug, Serialize)]
struct Wall {
    x: f64,
    top: f64,
    bottom: f64,
    left: bool,
    over: bool,
}

/// Visible parts `(x, top, bottom, is_left, reaches_top)` of the sides of standable windows,
/// with the same z-order rules as `visible_edges`.
fn visible_sides(windows: &[(Rect, bool)]) -> Vec<(i32, i32, i32, bool, bool)> {
    let mut sides = Vec::new();
    for (i, &(rect, standable)) in windows.iter().enumerate() {
        if !standable {
            continue;
        }
        for (x, is_left) in [(rect.left, true), (rect.right, false)] {
            let mut spans = vec![(rect.top, rect.bottom)];
            for &(front, _) in &windows[..i] {
                if front.left <= x && x <= front.right {
                    spans = subtract_span(&spans, front.top, front.bottom);
                    if spans.is_empty() {
                        break;
                    }
                }
            }
            sides.extend(spans.into_iter().map(|(t, b)| (x, t, b, is_left, t == rect.top)));
        }
    }
    sides
}

/// Clips sides to the overlay and converts them to its CSS pixels (see `to_platforms`).
fn to_walls(
    sides: &[(i32, i32, i32, bool, bool)],
    origin: PhysicalPosition<i32>,
    size: PhysicalSize<u32>,
    scale: f64,
) -> Vec<Wall> {
    let (width, height) = (size.width as f64 / scale, size.height as f64 / scale);
    let to_css = |v: i32, o: i32| ((v - o) as f64 / scale).round();
    sides
        .iter()
        .filter_map(|&(x, t, b, left, reaches_top)| {
            let x = to_css(x, origin.x);
            let top = to_css(t, origin.y).max(0.0);
            let bottom = to_css(b, origin.y).min(height);
            // trèo lên được chỉ khi mép trên cũng là chỗ đứng (đủ xa đỉnh màn hình)
            let over = reaches_top && top >= PLATFORM_MIN_TOP_GAP;
            (x > 0.0 && x < width && bottom - top >= WALL_MIN_HEIGHT)
                .then_some(Wall { x, top, bottom, left, over })
        })
        .collect()
}

/// Top-level windows in z-order (front first), see `visible_edges`.
#[cfg(windows)]
fn list_windows() -> Vec<(Rect, bool)> {
    use std::ffi::c_void;
    use windows_sys::{
        Win32::{
            Foundation::{HWND, LPARAM, RECT},
            Graphics::Dwm::{DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS, DwmGetWindowAttribute},
            UI::WindowsAndMessaging::{
                EnumWindows, GWL_EXSTYLE, GetWindowLongW, GetWindowTextLengthW,
                GetWindowThreadProcessId, IsIconic, IsWindowVisible, IsZoomed, WS_EX_TOOLWINDOW,
                WS_EX_TRANSPARENT,
            },
        },
        core::BOOL,
    };

    unsafe fn inspect(hwnd: HWND) -> Option<(Rect, bool)> {
        unsafe {
            if IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 {
                return None;
            }
            let mut cloaked: u32 = 0;
            let ok = DwmGetWindowAttribute(
                hwnd,
                DWMWA_CLOAKED as _,
                &mut cloaked as *mut u32 as *mut c_void,
                size_of::<u32>() as u32,
            );
            if ok == 0 && cloaked != 0 {
                return None;
            }
            let mut pid = 0;
            GetWindowThreadProcessId(hwnd, &mut pid);
            let ex_style = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
            // Lớp phủ xuyên chuột (kể cả overlay của app này) không che gì cả.
            if pid == std::process::id() || ex_style & WS_EX_TRANSPARENT != 0 {
                return None;
            }
            // Bounds không gồm viền bóng vô hình.
            let mut r: RECT = std::mem::zeroed();
            let ok = DwmGetWindowAttribute(
                hwnd,
                DWMWA_EXTENDED_FRAME_BOUNDS as _,
                &mut r as *mut RECT as *mut c_void,
                size_of::<RECT>() as u32,
            );
            if ok != 0 || r.right - r.left < WINDOW_MIN_SIZE || r.bottom - r.top < WINDOW_MIN_SIZE {
                return None;
            }
            let standable = IsZoomed(hwnd) == 0
                && ex_style & WS_EX_TOOLWINDOW == 0
                && GetWindowTextLengthW(hwnd) > 0;
            let rect = Rect {
                left: r.left,
                top: r.top,
                right: r.right,
                bottom: r.bottom,
            };
            Some((rect, standable))
        }
    }

    unsafe extern "system" fn collect(hwnd: HWND, lparam: LPARAM) -> BOOL {
        unsafe {
            let out = &mut *(lparam as *mut Vec<(Rect, bool)>);
            out.extend(inspect(hwnd));
        }
        1
    }

    let mut out: Vec<(Rect, bool)> = Vec::new();
    unsafe { EnumWindows(Some(collect), &mut out as *mut _ as LPARAM) };
    out
}

#[cfg(not(windows))]
fn list_windows() -> Vec<(Rect, bool)> {
    Vec::new()
}

/// (busy, fullscreen): `busy` gồm cả chế độ không làm phiền (chỉ chặn sự kiện); `fullscreen` chỉ khi
/// toàn màn hình thật hoặc trình chiếu (đủ để ẩn pet). Dựa vào `SHQueryUserNotificationState`,
/// thêm so khớp cửa sổ foreground với màn hình làm dự phòng.
#[cfg(windows)]
fn fullscreen_busy() -> (bool, bool) {
    use windows_sys::Win32::{
        Foundation::RECT,
        Graphics::Gdi::{GetMonitorInfoW, MONITOR_DEFAULTTONEAREST, MONITORINFO, MonitorFromWindow},
        UI::{
            Shell::SHQueryUserNotificationState,
            WindowsAndMessaging::{
                GetClassNameW, GetForegroundWindow, GetShellWindow, GetWindowRect,
                GetWindowThreadProcessId,
            },
        },
    };

    // QUNS_BUSY, QUNS_RUNNING_D3D_FULL_SCREEN, QUNS_PRESENTATION_MODE
    const FULLSCREEN_STATES: [i32; 3] = [2, 3, 4];
    const QUNS_QUIET_TIME: i32 = 6;
    unsafe {
        let mut state = 0;
        if SHQueryUserNotificationState(&mut state) == 0 {
            if FULLSCREEN_STATES.contains(&(state as i32)) {
                return (true, true);
            }
            if state as i32 == QUNS_QUIET_TIME {
                return (true, false);
            }
        }
        let hwnd = GetForegroundWindow();
        if hwnd.is_null() || hwnd == GetShellWindow() {
            return (false, false);
        }
        let mut pid = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid == std::process::id() {
            return (false, false);
        }
        let mut class = [0u16; 32];
        let len = GetClassNameW(hwnd, class.as_mut_ptr(), class.len() as i32).max(0) as usize;
        let class = String::from_utf16_lossy(&class[..len]);
        if class == "Progman" || class == "WorkerW" {
            return (false, false);
        }
        let mut window: RECT = std::mem::zeroed();
        let mut info: MONITORINFO = std::mem::zeroed();
        info.cbSize = size_of::<MONITORINFO>() as u32;
        let monitor = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
        if GetWindowRect(hwnd, &mut window) == 0 || GetMonitorInfoW(monitor, &mut info) == 0 {
            return (false, false);
        }
        let m = info.rcMonitor;
        let full = window.left <= m.left && window.top <= m.top && window.right >= m.right && window.bottom >= m.bottom;
        (full, full)
    }
}

#[cfg(not(windows))]
fn fullscreen_busy() -> (bool, bool) {
    (false, false)
}

#[derive(Clone, Copy, Serialize)]
struct BusyPayload {
    busy: bool,
    fullscreen: bool,
}

/// Dò trạng thái toàn màn hình ~0,45 s một lần (mỗi 3 chu kỳ của tracker).
const BUSY_CHECK_TICKS: u32 = 3;

/// Sends the visible top edges of other apps' windows to the overlay as "platforms"
/// pets can stand on, only when they change.
fn spawn_platform_tracker(app: AppHandle) {
    thread::spawn(move || {
        let mut last_busy: Option<(bool, bool)> = None;
        let mut last: Option<Vec<Platform>> = None;
        let mut last_walls: Option<Vec<Wall>> = None;
        let mut geometry = None;
        let mut ticks: u32 = 0;
        let mut hidden = false;
        loop {
            thread::sleep(if hidden { HIDDEN_POLL_INTERVAL } else { PLATFORM_POLL_INTERVAL });
            let Some(window) = app.get_webview_window(OVERLAY_LABEL) else {
                break;
            };
            let was_hidden = hidden;
            hidden = !window.is_visible().unwrap_or(true);
            if hidden {
                // Chỉ giữ phần dò toàn màn hình; danh sách cửa sổ gửi lại ngay khi overlay hiện.
                let state = fullscreen_busy();
                if last_busy != Some(state) {
                    let _ = window.emit("busy-changed", BusyPayload { busy: state.0, fullscreen: state.1 });
                    last_busy = Some(state);
                }
                continue;
            }
            if was_hidden {
                geometry = None;
                ticks = 0;
            }
            if ticks.is_multiple_of(PLATFORM_GEOMETRY_TICKS) || geometry.is_none() {
                geometry = match (
                    window.inner_position(),
                    window.inner_size(),
                    window.scale_factor(),
                ) {
                    (Ok(pos), Ok(size), Ok(scale)) => Some((pos, size, scale)),
                    _ => None,
                };
            }
            let reemit = ticks.is_multiple_of(PLATFORM_REEMIT_TICKS);
            if ticks.is_multiple_of(BUSY_CHECK_TICKS) || reemit {
                let state = fullscreen_busy();
                if reemit || last_busy != Some(state) {
                    let _ = window.emit("busy-changed", BusyPayload { busy: state.0, fullscreen: state.1 });
                    last_busy = Some(state);
                }
            }
            ticks = ticks.wrapping_add(1);
            let Some((origin, size, scale)) = geometry else {
                continue;
            };
            let windows = list_windows();
            let platforms = to_platforms(&visible_edges(&windows), origin, size, scale);
            if reemit || last.as_ref() != Some(&platforms) {
                let _ = window.emit("platforms", &platforms);
                last = Some(platforms);
            }
            let walls = to_walls(&visible_sides(&windows), origin, size, scale);
            if reemit || last_walls.as_ref() != Some(&walls) {
                let _ = window.emit("walls", &walls);
                last_walls = Some(walls);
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
        let mut builder = WebviewWindowBuilder::new(
            &app,
            SETTINGS_LABEL,
            WebviewUrl::App("settings.html".into()),
        )
        .title("Desktop Animal — Cài đặt")
        .inner_size(760.0, 560.0)
        .min_inner_size(640.0, 460.0)
        .center();
        // WebView2 dùng chung một browser process: tham số trình duyệt phải trùng với overlay, khác là không mở được cửa sổ.
        let overlay_args = app
            .config()
            .app
            .windows
            .iter()
            .find(|w| w.label == OVERLAY_LABEL)
            .and_then(|w| w.additional_browser_args.clone());
        if let Some(args) = overlay_args {
            builder = builder.additional_browser_args(&args);
        }
        let built = builder.build();
        if let Err(err) = built {
            eprintln!("failed to open settings window: {err}");
        }
    });
}

/// Mở cài đặt từ menu chuột phải của pet.
#[tauri::command]
fn open_settings(app: AppHandle) {
    show_settings(&app);
}

/// Thả một món ăn xuống overlay (menu khay hoặc chạy lại app với `--feed`).
fn feed(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(OVERLAY_LABEL) {
        let _ = window.emit("feed", ());
    }
}

/// Thả một quả bóng xuống overlay (menu khay).
fn drop_ball(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(OVERLAY_LABEL) {
        let _ = window.emit("drop-ball", ());
    }
}

/// Gọi một sự kiện bất ngờ trên overlay (`None` = ngẫu nhiên).
fn trigger_event(app: &AppHandle, id: Option<&str>) {
    if let Some(window) = app.get_webview_window(OVERLAY_LABEL) {
        let _ = window.emit("trigger-event", TriggerPayload { id: id.map(str::to_owned) });
    }
}

#[derive(Clone, Serialize)]
struct TriggerPayload {
    id: Option<String>,
}

const SUMMON_EVENT: &str = "summon";

#[derive(Clone, Serialize)]
struct SummonPayload {
    id: Option<String>,
}

/// Gọi mọi pet đang hiện về (menu khay). Overlay được hiện lại trong `show_overlay_on_summon`.
fn summon_all(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(OVERLAY_LABEL) {
        let _ = window.emit(SUMMON_EVENT, SummonPayload { id: None });
    }
}

/// Gọi về (từ khay hoặc cửa sổ Cài đặt) thì hiện lại overlay nếu đang bị ẩn bằng khay.
fn show_overlay_on_summon(app: &AppHandle) {
    let handle = app.clone();
    app.listen_any(SUMMON_EVENT, move |_| {
        if let Some(window) = handle.get_webview_window(OVERLAY_LABEL) {
            let _ = window.show();
        }
    });
}

/// Mục khay "Chế độ yên tĩnh"; giữ lại để overlay cập nhật dấu tích khi đổi từ Cài đặt.
struct QuietItem(CheckMenuItem<tauri::Wry>);

#[tauri::command]
fn set_quiet_checked(item: tauri::State<QuietItem>, on: bool) {
    let _ = item.0.set_checked(on);
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let settings = MenuItem::with_id(app, "settings", "Cài đặt…", true, None::<&str>)?;
    let feed_item = MenuItem::with_id(app, "feed", "Cho ăn", true, None::<&str>)?;
    let ball_item = MenuItem::with_id(app, "ball", "Thả bóng", true, None::<&str>)?;
    let summon_item = MenuItem::with_id(app, "summon", "Gọi thú cưng về", true, None::<&str>)?;
    let toggle = MenuItem::with_id(app, "toggle", "Ẩn / Hiện thú cưng", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Thoát", true, None::<&str>)?;
    let quiet = CheckMenuItem::with_id(app, "quiet", "Chế độ yên tĩnh", true, false, None::<&str>)?;
    app.manage(QuietItem(quiet.clone()));
    let events = Submenu::with_items(
        app,
        "Gọi sự kiện",
        true,
        &[
            &MenuItem::with_id(app, "event:random", "Ngẫu nhiên", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:sleigh", "Xe tuần lộc phát quà", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:snow", "Tuyết rơi", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:ufo", "UFO bắt cóc", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:fireworks", "Pháo hoa", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:lion", "Múa lân + lì xì", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:blossom", "Cành mai/đào", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:balloons", "Bóng bay tim", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:rain", "Mưa rào", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:rainbow", "Cầu vồng", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:leaves", "Lá rơi", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:meteor", "Sao băng", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:firefly", "Đom đóm", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:flock", "Đàn chim", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:bubbles", "Bong bóng xà phòng", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:guest", "Thú lạc ghé thăm", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:midautumn", "Trung Thu: rước đèn", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:halloween", "Halloween: bí ngô + ma", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:bouquet", "Bó hoa 8/3, 20/10", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:birthday", "Sinh nhật: bánh kem", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:hotair", "Khinh khí cầu", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:plane", "Máy bay kéo băng rôn", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:icecart", "Xe kem", true, None::<&str>)?,
            &MenuItem::with_id(app, "event:wind", "Gió thổi", true, None::<&str>)?,
        ],
    )?;
    let menu = Menu::with_items(app, &[&settings, &feed_item, &ball_item, &summon_item, &events, &quiet, &toggle, &quit])?;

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
        .on_menu_event(move |app, event| match event.id().as_ref() {
            "quiet" => {
                if let Some(window) = app.get_webview_window(OVERLAY_LABEL) {
                    let _ = window.emit("quiet-toggle", quiet.is_checked().unwrap_or(false));
                }
            }
            "settings" => show_settings(app),
            "feed" => feed(app),
            "ball" => drop_ball(app),
            "summon" => summon_all(app),
            "toggle" => {
                // JS giữ cờ userHidden và quyết định ẩn/hiện, kể cả khi đang tự ẩn vì toàn màn hình.
                if let Some(window) = app.get_webview_window(OVERLAY_LABEL) {
                    let _ = window.emit("tray-toggle", ());
                }
            }
            "quit" => app.exit(0),
            other => {
                if let Some(id) = other.strip_prefix("event:") {
                    trigger_event(app, (id != "random").then_some(id));
                }
            }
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
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if args.iter().any(|a| a == "--feed") {
                feed(app);
            } else {
                show_settings(app);
            }
        }))
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .invoke_handler(tauri::generate_handler![open_settings, set_quiet_checked, phrases::fetch_phrases])
        .setup(|app| {
            let window = app
                .get_webview_window(OVERLAY_LABEL)
                .expect("overlay window must be defined in tauri.conf.json");
            fit_overlay_to_work_area(&window)?;
            // Start fully click-through; the frontend re-enables input while hovering a pet.
            window.set_ignore_cursor_events(true)?;
            window.show()?;

            setup_tray(app.handle())?;
            show_overlay_on_summon(app.handle());
            spawn_cursor_tracker(app.handle().clone());
            spawn_platform_tracker(app.handle().clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rect(left: i32, top: i32, right: i32, bottom: i32) -> Rect {
        Rect {
            left,
            top,
            right,
            bottom,
        }
    }

    #[test]
    fn subtract_span_cuts_middle_and_edges() {
        assert_eq!(subtract_span(&[(0, 100)], 40, 60), vec![(0, 40), (60, 100)]);
        assert_eq!(subtract_span(&[(0, 100)], -10, 30), vec![(30, 100)]);
        assert_eq!(subtract_span(&[(0, 100)], 100, 200), vec![(0, 100)]);
        assert!(subtract_span(&[(0, 100)], 0, 100).is_empty());
    }

    #[test]
    fn edges_hidden_by_front_windows() {
        let windows = [
            (rect(50, 100, 150, 300), false),
            (rect(0, 200, 400, 500), true),
            (rect(0, 50, 400, 90), true),
            (rect(300, 20, 500, 400), true),
            (rect(320, 100, 480, 300), true),
        ];
        assert_eq!(
            visible_edges(&windows),
            vec![(0, 50, 200), (150, 400, 200), (0, 400, 50), (300, 500, 20)]
        );
    }

    #[test]
    fn sides_hidden_by_front_windows() {
        let windows = [
            (rect(300, 0, 500, 150), true),
            (rect(100, 100, 400, 400), true),
            (rect(0, 0, 50, 50), false),
        ];
        assert_eq!(
            visible_sides(&windows),
            vec![
                (300, 0, 150, true, true),
                (500, 0, 150, false, true),
                (100, 100, 400, true, true),
                (400, 150, 400, false, false),
            ]
        );
    }

    #[test]
    fn overlay_spans_monitors_in_line() {
        let main = rect(0, 0, 1920, 1032);
        let right = rect(1920, 0, 3840, 1032);
        let left = rect(-1280, 0, 0, 1032);
        let taller = rect(-1920, 0, -1280, 1400);
        let hidpi = rect(3840, 0, 5760, 1032);
        let monitors = [
            (main, 1.0),
            (right, 1.0),
            (hidpi, 1.5),
            (taller, 1.0),
            (left, 1.0),
        ];
        assert_eq!(overlay_area((main, 1.0), &monitors), rect(-1280, 0, 3840, 1032));
        assert_eq!(overlay_area((main, 1.0), &[(main, 1.0)]), main);
    }

    #[test]
    fn platforms_in_overlay_css_pixels() {
        let edges = [
            (100, 900, 300),
            (-200, 100, 600),
            (0, 400, 80),
            (0, 400, 2000),
        ];
        let platforms = to_platforms(
            &edges,
            PhysicalPosition::new(0, 40),
            PhysicalSize::new(1600, 1200),
            2.0,
        );
        assert_eq!(
            platforms,
            vec![
                Platform {
                    left: 50.0,
                    right: 450.0,
                    top: 130.0
                },
                Platform {
                    left: 0.0,
                    right: 50.0,
                    top: 280.0
                },
            ]
        );
    }
}
