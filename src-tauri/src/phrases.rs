//! Câu nói online dự phòng cho pet: chỉ GET các URL cố định dưới đây, không gửi dữ liệu người dùng.
//! JS lọc nội dung rồi mới lưu cache.

use std::{
    thread,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use serde::Serialize;
use serde_json::Value;

const JOKE_URL: &str = "https://v2.jokeapi.dev/joke/Any?safe-mode&type=single&amount=10&lang=en&blacklistFlags=nsfw,religious,political,racist,sexist,explicit";
const JOKE_REQUESTS: usize = 3;
const ADVICE_URL: &str = "https://api.adviceslip.com/advice/search/";
const ADVICE_WORDS: [&str; 4] = ["sleep", "friend", "food", "smile"];
const ADVICE_REQUESTS: usize = 3;
const TIMEOUT: Duration = Duration::from_secs(5);
const REQUEST_GAP: Duration = Duration::from_secs(3);
const MAX_BODY: u64 = 64 * 1024;

#[derive(Debug, PartialEq, Serialize)]
pub struct Phrase {
    source: &'static str,
    text: String,
}

/// JokeAPI: `{"jokes": [{"type": "single", "joke": "..."}]}` (hoặc một câu đơn khi amount = 1).
fn parse_jokes(body: &str) -> Vec<String> {
    let Ok(json) = serde_json::from_str::<Value>(body) else {
        return Vec::new();
    };
    let list = match json.get("jokes").and_then(Value::as_array) {
        Some(list) => list.clone(),
        None => vec![json],
    };
    list.iter()
        .filter(|j| j.get("type").and_then(Value::as_str) == Some("single"))
        .filter_map(|j| j.get("joke").and_then(Value::as_str).map(str::to_owned))
        .collect()
}

/// Advice Slip: `{"slips": [{"advice": "..."}]}`; không có kết quả thì trả `{"message": ...}`.
fn parse_advice(body: &str) -> Vec<String> {
    let Ok(json) = serde_json::from_str::<Value>(body) else {
        return Vec::new();
    };
    json.get("slips")
        .and_then(Value::as_array)
        .map(|slips| {
            slips
                .iter()
                .filter_map(|s| s.get("advice").and_then(Value::as_str).map(str::to_owned))
                .collect()
        })
        .unwrap_or_default()
}

/// 3 từ khóa Advice Slip, xoay vòng theo ngày.
fn advice_words(day: u64) -> impl Iterator<Item = &'static str> {
    (0..ADVICE_REQUESTS).map(move |i| ADVICE_WORDS[(day as usize + i) % ADVICE_WORDS.len()])
}

fn fetch_all() -> Vec<Phrase> {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(TIMEOUT))
        .user_agent("desktop-pet")
        .build()
        .into();
    let get = |url: &str| -> Option<String> {
        let mut res = agent.get(url).call().ok()?;
        res.body_mut().with_config().limit(MAX_BODY).read_to_string().ok()
    };
    let day = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() / 86_400).unwrap_or(0);
    let urls = (0..JOKE_REQUESTS)
        .map(|_| ("jokeapi", JOKE_URL.to_owned()))
        .chain(advice_words(day).map(|w| ("adviceslip", format!("{ADVICE_URL}{w}"))));
    let mut out = Vec::new();
    for (i, (source, url)) in urls.enumerate() {
        if i > 0 {
            thread::sleep(REQUEST_GAP);
        }
        let Some(body) = get(&url) else { continue };
        let texts = if source == "jokeapi" { parse_jokes(&body) } else { parse_advice(&body) };
        out.extend(texts.into_iter().map(|text| Phrase { source, text }));
    }
    out
}

/// Tải một đợt câu (≤ 6 request, cách nhau 3 giây) trong thread riêng; lỗi mạng thì trả danh sách rỗng.
#[tauri::command]
pub async fn fetch_phrases() -> Vec<Phrase> {
    tauri::async_runtime::spawn_blocking(fetch_all).await.unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn jokes_keep_only_single_type() {
        let body = r#"{"error":false,"amount":2,"jokes":[{"type":"single","joke":"A"},{"type":"twopart","setup":"B","delivery":"C"}]}"#;
        assert_eq!(parse_jokes(body), vec!["A"]);
        assert_eq!(parse_jokes(r#"{"type":"single","joke":"Solo"}"#), vec!["Solo"]);
        assert!(parse_jokes("not json").is_empty());
    }

    #[test]
    fn advice_handles_results_and_empty_search() {
        let body = r#"{"total_results":"2","query":"food","slips":[{"id":1,"advice":"Eat food."},{"id":2,"advice":"Don't waste food."}]}"#;
        assert_eq!(parse_advice(body), vec!["Eat food.", "Don't waste food."]);
        assert!(parse_advice(r#"{"message":{"type":"notice","text":"No advice slips found"}}"#).is_empty());
    }

    #[test]
    fn advice_words_rotate_daily() {
        assert_eq!(advice_words(0).collect::<Vec<_>>(), ["sleep", "friend", "food"]);
        assert_eq!(advice_words(3).collect::<Vec<_>>(), ["smile", "sleep", "friend"]);
    }
}
