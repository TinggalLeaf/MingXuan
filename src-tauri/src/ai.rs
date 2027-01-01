//! 通用 OpenAI 兼容 AI 转发：模型列表、SSE 流式对话与非流式连通性测试。

use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::time::Duration;
use tauri::ipc::Channel;

const HTTP_USER_AGENT: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
}

fn http_client(total_timeout: Duration) -> reqwest::Client {
    reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(10))
        .timeout(total_timeout)
        .build()
        .unwrap_or_default()
}

pub(crate) fn normalize_base(url: &str) -> String {
    let mut u = url.trim().trim_end_matches('/').to_string();
    loop {
        if let Some(rest) = u.strip_suffix("/chat/completions") {
            u = rest.trim_end_matches('/').to_string();
            continue;
        }
        if let Some(rest) = u.strip_suffix("/models") {
            u = rest.trim_end_matches('/').to_string();
            continue;
        }
        if let Some(rest) = u.strip_suffix("/v1") {
            u = rest.trim_end_matches('/').to_string();
            continue;
        }
        break;
    }
    u
}

fn preview(text: &str, max_chars: usize) -> String {
    text.chars().take(max_chars).collect()
}

#[derive(Debug, Deserialize)]
struct ModelsResponse {
    data: Option<Vec<ModelEntry>>,
}

#[derive(Debug, Deserialize)]
struct ModelEntry {
    id: Option<String>,
}

#[tauri::command]
pub async fn ai_models(base_url: String, api_key: String) -> Result<Vec<String>, String> {
    let base = normalize_base(&base_url);
    if base.is_empty() {
        return Err("请填写模型服务 Base URL".to_string());
    }
    let url = format!("{base}/v1/models");
    let mut req = http_client(Duration::from_secs(20))
        .get(&url)
        .header("User-Agent", HTTP_USER_AGENT)
        .header("Accept", "application/json");
    if !api_key.trim().is_empty() {
        req = req.bearer_auth(api_key.trim());
    }
    let res = req
        .send()
        .await
        .map_err(|e| format!("模型列表请求失败：{e}"))?;
    if !res.status().is_success() {
        let status = res.status();
        let text = res.text().await.unwrap_or_default();
        return Err(format!(
            "模型服务返回 HTTP {status}：{}",
            preview(&text, 200)
        ));
    }
    let body: ModelsResponse = res
        .json()
        .await
        .map_err(|e| format!("模型列表解析失败：{e}"))?;
    let mut out: Vec<String> = body
        .data
        .unwrap_or_default()
        .into_iter()
        .filter_map(|m| m.id)
        .map(|id| id.trim().to_string())
        .filter(|id| !id.is_empty())
        .collect();
    out.sort();
    out.dedup();
    Ok(out)
}

fn stream_cancellers(
) -> &'static std::sync::Mutex<std::collections::HashMap<String, tokio::sync::watch::Sender<bool>>>
{
    static REGISTRY: std::sync::OnceLock<
        std::sync::Mutex<std::collections::HashMap<String, tokio::sync::watch::Sender<bool>>>,
    > = std::sync::OnceLock::new();
    REGISTRY.get_or_init(|| std::sync::Mutex::new(std::collections::HashMap::new()))
}

#[tauri::command]
pub async fn ai_cancel_stream(request_id: String) -> Result<(), String> {
    if let Some(tx) = stream_cancellers()
        .lock()
        .map_err(|e| e.to_string())?
        .remove(&request_id)
    {
        let _ = tx.send(true);
    }
    Ok(())
}

#[tauri::command]
pub async fn ai_chat_stream(
    base_url: String,
    api_key: String,
    model: String,
    messages: Vec<ChatMessage>,
    on_event: Channel<String>,
    request_id: Option<String>,
) -> Result<(), String> {
    let (tx, mut rx) = tokio::sync::watch::channel(false);
    if let Some(id) = &request_id {
        stream_cancellers()
            .lock()
            .map_err(|e| e.to_string())?
            .insert(id.clone(), tx);
    }
    let fut = async move {
        let base = normalize_base(&base_url);
        if base.is_empty() {
            return Err("请填写模型服务 Base URL".to_string());
        }
        let url = format!("{base}/v1/chat/completions");
        let mut req = http_client(Duration::from_secs(300))
            .post(&url)
            .header("User-Agent", HTTP_USER_AGENT)
            .header("Accept", "text/event-stream, application/json")
            .json(&serde_json::json!({
                "model": model,
                "messages": messages,
                "stream": true,
                "temperature": 0.7
            }));
        if !api_key.trim().is_empty() {
            req = req.bearer_auth(api_key.trim());
        }
        let res = req.send().await.map_err(|e| format!("AI 请求失败：{e}"))?;
        if !res.status().is_success() {
            let status = res.status();
            let text = res.text().await.unwrap_or_default();
            return Err(format!(
                "AI 服务返回 HTTP {status}：{}",
                preview(&text, 200)
            ));
        }

        let is_sse = res
            .headers()
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .map(|s| s.to_ascii_lowercase().contains("text/event-stream"))
            .unwrap_or(false);

        if !is_sse {
            let bytes = res
                .bytes()
                .await
                .map_err(|e| format!("响应读取失败：{e}"))?;
            let text = String::from_utf8_lossy(&bytes);
            let trimmed = text.trim_start();
            if trimmed.starts_with("data:")
                || trimmed.contains("\ndata:")
                || trimmed.contains("\r\ndata:")
            {
                return emit_parsed_events(&bytes, &on_event, true).await;
            }
            let v: serde_json::Value = serde_json::from_slice(&bytes)
                .map_err(|e| format!("非流式响应 JSON 解析失败：{e}"))?;
            let content = v
                .get("choices")
                .and_then(|c| c.get(0))
                .and_then(|c| c.get("message"))
                .and_then(|m| m.get("content"))
                .and_then(|x| x.as_str())
                .unwrap_or("");
            let chunk = serde_json::json!({
            "object": "chat.completion.chunk",
            "choices": [{ "index": 0, "delta": { "role": "assistant", "content": content }, "finish_reason": serde_json::Value::Null }]
        })
        .to_string();
            on_event
                .send(chunk)
                .map_err(|e| format!("通道推送失败：{e}"))?;
            on_event
                .send("[DONE]".to_string())
                .map_err(|e| format!("通道推送失败：{e}"))?;
            return Ok(());
        }

        pump_sse(res, &on_event).await
    };

    let result = tokio::select! {
        _ = rx.changed() => Ok(()),
        r = fut => r,
    };
    if let Some(id) = &request_id {
        if let Ok(mut map) = stream_cancellers().lock() {
            map.remove(id);
        }
    }
    result
}

async fn emit_parsed_events(
    bytes: &[u8],
    on_event: &Channel<String>,
    already_complete: bool,
) -> Result<(), String> {
    let mut parser = SseParser::default();
    let first = parser.push(bytes);
    let rest = if already_complete {
        parser.finish()
    } else {
        Vec::new()
    };
    let mut done_sent = false;
    send_events(first.into_iter().chain(rest), on_event, &mut done_sent).await?;
    if !done_sent {
        on_event
            .send("[DONE]".to_string())
            .map_err(|e| format!("通道推送失败：{e}"))?;
    }
    Ok(())
}

async fn send_events<I: Iterator<Item = String>>(
    events: I,
    on_event: &Channel<String>,
    done_sent: &mut bool,
) -> Result<(), String> {
    for payload in events {
        if payload == "[DONE]" {
            if !*done_sent {
                on_event
                    .send("[DONE]".to_string())
                    .map_err(|e| format!("通道推送失败：{e}"))?;
                *done_sent = true;
            }
        } else {
            on_event
                .send(payload)
                .map_err(|e| format!("通道推送失败：{e}"))?;
        }
    }
    Ok(())
}

/// 字节级 SSE 解析器：先按 \n 切完整行再做 UTF-8 lossy 解码，避免中文多字节跨 chunk 损坏；
/// 同一 SSE 事件的多条 data 行按规范以 \n 拼接，在空行处一次性 dispatch。
#[derive(Default)]
struct SseParser {
    line_buf: Vec<u8>,
    data_lines: Vec<String>,
    done: bool,
}

impl SseParser {
    fn push(&mut self, chunk: &[u8]) -> Vec<String> {
        if self.done {
            return Vec::new();
        }
        self.line_buf.extend_from_slice(chunk);
        let mut out = Vec::new();
        let mut consumed = 0usize;
        while let Some(rel) = self.line_buf[consumed..].iter().position(|b| *b == b'\n') {
            let end = consumed + rel;
            let mut line_bytes = &self.line_buf[consumed..end];
            if line_bytes.last() == Some(&b'\r') {
                line_bytes = &line_bytes[..line_bytes.len() - 1];
            }
            let line = String::from_utf8_lossy(line_bytes).into_owned();
            consumed = end + 1;
            self.handle_line(&line, &mut out);
            if self.done {
                consumed = self.line_buf.len();
                self.data_lines.clear();
                break;
            }
        }
        if consumed > 0 {
            self.line_buf.drain(..consumed);
        }
        out
    }

    fn finish(&mut self) -> Vec<String> {
        if self.done {
            return Vec::new();
        }
        let mut out = Vec::new();
        if !self.line_buf.is_empty() {
            let mut bytes = std::mem::take(&mut self.line_buf);
            if bytes.last() == Some(&b'\r') {
                bytes.pop();
            }
            let line = String::from_utf8_lossy(&bytes).into_owned();
            self.handle_line(&line, &mut out);
        }
        if !self.done && !self.data_lines.is_empty() {
            self.dispatch_event(&mut out);
        }
        out
    }

    fn handle_line(&mut self, line: &str, out: &mut Vec<String>) {
        let line = line.strip_prefix('\u{feff}').unwrap_or(line);
        if line.is_empty() {
            if !self.data_lines.is_empty() {
                self.dispatch_event(out);
            }
            return;
        }
        if line.starts_with(':') {
            return;
        }
        if let Some((field, rest)) = line.split_once(':') {
            if field == "data" {
                let value = rest.strip_prefix(' ').unwrap_or(rest);
                self.data_lines.push(value.to_string());
            }
        } else if line == "data" {
            self.data_lines.push(String::new());
        }
    }

    fn dispatch_event(&mut self, out: &mut Vec<String>) {
        let payload = std::mem::take(&mut self.data_lines).join("\n");
        if payload.trim() == "[DONE]" {
            if !self.done {
                self.done = true;
                out.push("[DONE]".to_string());
            }
        } else if !payload.is_empty() {
            out.push(payload);
        }
    }
}

async fn pump_sse(res: reqwest::Response, on_event: &Channel<String>) -> Result<(), String> {
    let mut stream = res.bytes_stream();
    let mut parser = SseParser::default();
    let mut done_sent = false;

    while !parser.done {
        match stream.next().await {
            Some(Ok(chunk)) => {
                let events = parser.push(&chunk);
                send_events(events.into_iter(), on_event, &mut done_sent).await?;
            }
            Some(Err(e)) => return Err(format!("流读取失败：{e}")),
            None => break,
        }
    }

    let tail = parser.finish();
    send_events(tail.into_iter(), on_event, &mut done_sent).await?;
    if !done_sent {
        on_event
            .send("[DONE]".to_string())
            .map_err(|e| format!("通道推送失败：{e}"))?;
    }
    Ok(())
}

#[tauri::command]
pub async fn ai_chat_test(
    base_url: String,
    api_key: String,
    model: String,
) -> Result<String, String> {
    let base = normalize_base(&base_url);
    if base.is_empty() {
        return Err("请填写模型服务 Base URL".to_string());
    }
    let url = format!("{base}/v1/chat/completions");
    let mut req = http_client(Duration::from_secs(30))
        .post(&url)
        .header("User-Agent", HTTP_USER_AGENT)
        .header("Content-Type", "application/json")
        .json(&serde_json::json!({
            "model": model,
            "messages": [{ "role": "user", "content": "请只回复一个字：通" }],
            "stream": false,
            "max_tokens": 16
        }));
    if !api_key.trim().is_empty() {
        req = req.bearer_auth(api_key.trim());
    }
    let res = req.send().await.map_err(|e| format!("测试请求失败：{e}"))?;
    if !res.status().is_success() {
        let status = res.status();
        let text = res.text().await.unwrap_or_default();
        return Err(format!(
            "AI 服务返回 HTTP {status}：{}",
            preview(&text, 200)
        ));
    }
    let body: serde_json::Value = res
        .json()
        .await
        .map_err(|e| format!("测试响应解析失败：{e}"))?;
    let content = body
        .get("choices")
        .and_then(|c| c.get(0))
        .and_then(|c| c.get("message"))
        .and_then(|m| m.get("content"))
        .and_then(|x| x.as_str())
        .unwrap_or("");
    if content.trim().is_empty() {
        Ok("连接成功".to_string())
    } else {
        Ok(content.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalize_base_handles_common_suffixes() {
        assert_eq!(
            normalize_base("https://api.openai.com/v1/"),
            "https://api.openai.com"
        );
        assert_eq!(
            normalize_base("  http://localhost:8000  "),
            "http://localhost:8000"
        );
        assert_eq!(
            normalize_base("https://open.bigmodel.cn/api/paas/v4"),
            "https://open.bigmodel.cn/api/paas/v4"
        );
        assert_eq!(
            normalize_base("https://api.openai.com/v1/chat/completions"),
            "https://api.openai.com"
        );
        assert_eq!(
            normalize_base("https://api.openai.com/chat/completions/v1/"),
            "https://api.openai.com"
        );
        assert_eq!(
            normalize_base("https://api.openai.com/v1/models/"),
            "https://api.openai.com"
        );
        assert_eq!(
            normalize_base("https://api.openai.com/v1/v1/"),
            "https://api.openai.com"
        );
    }

    #[test]
    fn sse_parser_handles_utf8_split_across_chunks_and_crlf() {
        let raw = "data: {\"choices\":[{\"delta\":{\"content\":\"你好，梦境\"}}]}\r\n\r\n";
        let bytes = raw.as_bytes();
        let split1 = bytes.iter().position(|b| *b == "你".as_bytes()[0]).unwrap() + 1;
        let split2 = bytes.iter().position(|b| *b == "梦".as_bytes()[0]).unwrap() + 2;
        let mut parser = SseParser::default();
        let mut events = parser.push(&bytes[..split1]);
        events.extend(parser.push(&bytes[split1..split2]));
        events.extend(parser.push(&bytes[split2..]));
        events.extend(parser.finish());
        assert_eq!(events.len(), 1);
        assert_eq!(
            events[0],
            "{\"choices\":[{\"delta\":{\"content\":\"你好，梦境\"}}]}"
        );
        let v: serde_json::Value = serde_json::from_str(&events[0]).unwrap();
        assert_eq!(v["choices"][0]["delta"]["content"], "你好，梦境");
    }

    #[test]
    fn sse_parser_joins_multiline_data_and_dispatches_on_blank_line() {
        let mut parser = SseParser::default();
        let mut events = parser.push(b": keep-alive\n\ndata: line1\ndata: line2\r\n\r\n");
        events.extend(parser.finish());
        assert_eq!(events, vec!["line1\nline2".to_string()]);
    }

    #[test]
    fn sse_parser_done_is_emitted_once_and_tail_flushed() {
        let mut parser = SseParser::default();
        let mut events = parser.push(b"data: first\n\ndata: [DONE]\n\ndata: after\n");
        events.extend(parser.finish());
        assert_eq!(events, vec!["first".to_string(), "[DONE]".to_string()]);

        let mut p2 = SseParser::default();
        let tail = p2.finish_from_partial(b"data: {\"x\":\"\\u4e2d\"}");
        assert_eq!(tail.len(), 1);
    }

    impl SseParser {
        fn finish_from_partial(&mut self, partial: &[u8]) -> Vec<String> {
            let mut v = self.push(partial);
            v.extend(self.finish());
            v
        }
    }

    fn spawn_http_once(response: String) -> (String, std::sync::mpsc::Receiver<String>) {
        use std::io::{Read, Write};
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        let (tx, rx) = std::sync::mpsc::channel();
        std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut buf = Vec::new();
            let mut tmp = [0u8; 4096];
            loop {
                let n = stream.read(&mut tmp).unwrap();
                if n == 0 {
                    break;
                }
                buf.extend_from_slice(&tmp[..n]);
                if let Some(pos) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
                    let headers = String::from_utf8_lossy(&buf[..pos]).to_string();
                    let cl = headers
                        .lines()
                        .find_map(|l| {
                            l.to_ascii_lowercase()
                                .strip_prefix("content-length:")
                                .and_then(|v| v.trim().parse::<usize>().ok())
                        })
                        .unwrap_or(0);
                    if buf.len() >= pos + 4 + cl {
                        break;
                    }
                }
            }
            let _ = tx.send(String::from_utf8_lossy(&buf).into_owned());
            stream.write_all(response.as_bytes()).unwrap();
            let _ = stream.flush();
        });
        (format!("http://{addr}"), rx)
    }

    fn http_response(status: &str, body: &str) -> String {
        format!(
            "HTTP/1.1 {status}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
            body.len()
        )
    }

    #[tokio::test]
    async fn ai_models_and_chat_test_real_http_roundtrip() {
        let (base, req_rx) = spawn_http_once(http_response(
            "200 OK",
            "{\"data\":[{\"id\":\"b\"},{\"id\":\" a \"},{\"id\":\"a\"},{\"id\":\"\"},{}]}",
        ));
        let models = ai_models(format!("{base}/v1/"), "  sk-test  ".to_string())
            .await
            .unwrap();
        assert_eq!(models, vec!["a".to_string(), "b".to_string()]);
        let req = req_rx.recv().unwrap();
        assert!(req.starts_with("GET /v1/models HTTP/1.1"));
        assert!(req
            .to_ascii_lowercase()
            .contains("authorization: bearer sk-test"));

        let (base2, req_rx2) = spawn_http_once(http_response(
            "200 OK",
            "{\"choices\":[{\"message\":{\"content\":\"通\"}}]}",
        ));
        let reply = ai_chat_test(base2, "".to_string(), "demo-model".to_string())
            .await
            .unwrap();
        assert_eq!(reply, "通");
        let req2 = req_rx2.recv().unwrap();
        assert!(req2.starts_with("POST /v1/chat/completions HTTP/1.1"));
        let body = req2.split("\r\n\r\n").nth(1).unwrap();
        let v: serde_json::Value = serde_json::from_str(body).unwrap();
        assert_eq!(v["stream"], false);
        assert_eq!(v["max_tokens"], 16);
        assert_eq!(v["model"], "demo-model");
    }

    #[tokio::test]
    async fn http_error_truncates_non_ascii_by_chars_without_panic() {
        let long_cn = "梦".repeat(300);
        let (base, _rx) = spawn_http_once(http_response("400 Bad Request", &long_cn));
        let err = ai_models(base, "".to_string()).await.unwrap_err();
        assert!(err.contains("HTTP 400 Bad Request"));
        assert_eq!(err.chars().filter(|c| *c == '梦').count(), 200);
    }
}
