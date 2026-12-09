#[cfg(mobile)]
use serde::{Deserialize, Serialize};
#[cfg(mobile)]
use tauri::{
  ipc::Channel,
  plugin::{Builder, PluginHandle, TauriPlugin},
  AppHandle, Manager, Runtime,
};

#[cfg(target_os = "ios")]
tauri::ios_plugin_binding!(init_plugin_account_session);

#[cfg(mobile)]
pub struct MobileSessionBridge<R: Runtime>(pub PluginHandle<R>);

#[cfg(mobile)]
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenMobileAccountPayload {
  pub provider_id: String,
  pub provider_name: String,
  pub uuid: String,
  pub alias: String,
  pub auto_alias: bool,
  pub entry_url: String,
  pub allowed_hosts: Vec<String>,
  pub proxy_url: Option<String>,
  pub timezone: Option<String>,
  pub timezone_init_script: Option<String>,
  pub switch_seq: u64,
  pub view_instance_id: u64,
  pub is_cold_start: bool,
}

#[cfg(mobile)]
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileCapabilitiesResponse {
  pub multi_profile_supported: bool,
  pub profile_names: Vec<String>,
}

#[cfg(mobile)]
#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum MobileSessionEvent {
  #[serde(rename_all = "camelCase")]
  PageCommitVisible {
    provider_id: String,
    uuid: String,
    switch_seq: u64,
    view_instance_id: u64,
    url: String,
  },
  #[serde(rename_all = "camelCase")]
  IdentityDetected {
    provider_id: String,
    uuid: String,
    switch_seq: u64,
    view_instance_id: u64,
    identity: String,
    #[serde(default)]
    avatar_url: Option<String>,
    #[serde(default)]
    quota_text: Option<String>,
    #[serde(default)]
    quota_percent: Option<u8>,
    #[serde(default)]
    quota_detail_json: Option<String>,
  },
  #[serde(rename_all = "camelCase")]
  SessionFailed {
    switch_seq: u64,
    view_instance_id: u64,
    reason: String,
  },
  #[serde(rename_all = "camelCase")]
  ActivityClosed {
    switch_seq: u64,
    view_instance_id: u64,
  },
  #[serde(rename_all = "camelCase")]
  ExternalAuthUnavailable {
    switch_seq: u64,
    view_instance_id: u64,
    reason: String,
    #[serde(default)]
    url: Option<String>,
  },
  #[serde(rename_all = "camelCase")]
  OAuthCallback {
    url: String,
  },
  #[serde(rename_all = "camelCase")]
  RecreateRequested {
    previous_switch_seq: u64,
  },
  #[serde(rename_all = "camelCase")]
  UpdateProgress {
    stage: String,
    downloaded: u64,
    #[serde(default)]
    total: Option<u64>,
    #[serde(default)]
    percent: Option<u8>,
    message: String,
  },
  #[serde(rename_all = "camelCase")]
  GoogleLoginBlocked {
    provider_id: String,
    uuid: String,
    switch_seq: u64,
    view_instance_id: u64,
    reason: String,
  },
  #[serde(rename_all = "camelCase")]
  SessionLoggedOut {
    provider_id: String,
    uuid: String,
    switch_seq: u64,
    view_instance_id: u64,
  },
}

#[cfg(mobile)]
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileFetchTextResponse {
  pub status: u16,
  pub body: String,
}

#[cfg(target_os = "android")]
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AndroidInstallApkResponse {
  pub status: String,
  pub message: String,
}

#[cfg(mobile)]
pub fn init<R: Runtime>() -> TauriPlugin<R> {
  Builder::new("account-session")
    .setup(|app, api| {
      #[cfg(target_os = "android")]
      let handle =
        api.register_android_plugin("com.ldjx.accountmanager", "AccountSessionPlugin")?;
      #[cfg(target_os = "ios")]
      let handle = api.register_ios_plugin(init_plugin_account_session)?;
      app.manage(MobileSessionBridge(handle));
      Ok(())
    })
    .build()
}

#[cfg(mobile)]
pub async fn subscribe_events(
  app: &AppHandle,
  channel: Channel<serde_json::Value>,
) -> Result<(), String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async::<serde_json::Value>(
      "subscribeEvents",
      serde_json::json!({ "channel": channel }),
    )
    .await
    .map(|_| ())
    .map_err(|e| e.to_string())
}

#[cfg(mobile)]
pub async fn set_ui_language(app: &AppHandle, english: bool) -> Result<(), String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async::<serde_json::Value>(
      "setUiLanguage",
      serde_json::json!({ "english": english }),
    )
    .await
    .map(|_| ())
    .map_err(|err| err.to_string())
}

#[cfg(mobile)]
pub async fn check_capabilities(app: &AppHandle) -> Result<MobileCapabilitiesResponse, String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async("checkCapabilities", serde_json::json!({}))
    .await
    .map_err(|e| e.to_string())
}

#[cfg(mobile)]
pub async fn open_account_session(
  app: &AppHandle,
  payload: OpenMobileAccountPayload,
) -> Result<(), String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async::<serde_json::Value>("openAccountSession", payload)
    .await
    .map(|_| ())
    .map_err(|e| e.to_string())
}

#[cfg(mobile)]
pub async fn update_account_title(
  app: &AppHandle,
  switch_seq: u64,
  title: &str,
) -> Result<(), String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async::<serde_json::Value>(
      "updateAccountTitle",
      serde_json::json!({ "switchSeq": switch_seq, "title": title }),
    )
    .await
    .map(|_| ())
    .map_err(|e| e.to_string())
}

#[cfg(mobile)]
pub async fn close_active_session(app: &AppHandle, switch_seq: u64) -> Result<(), String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async::<serde_json::Value>(
      "closeActiveSession",
      serde_json::json!({ "switchSeq": switch_seq }),
    )
    .await
    .map(|_| ())
    .map_err(|e| e.to_string())
}

#[cfg(mobile)]
pub async fn delete_profile(app: &AppHandle, uuid: &str) -> Result<(), String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async::<serde_json::Value>(
      "deleteProfile",
      serde_json::json!({ "uuid": uuid }),
    )
    .await
    .map(|_| ())
    .map_err(|e| e.to_string())
}

#[cfg(mobile)]
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileImportedCookie {
  pub name: String,
  pub value: String,
  pub domain: String,
  pub path: String,
  pub secure: bool,
  pub http_only: bool,
  pub same_site: Option<String>,
  pub max_age_secs: Option<i64>,
}

#[cfg(mobile)]
pub async fn copy_profile_cookie(
  app: &AppHandle,
  uuid: &str,
  url: &str,
  text: Option<String>,
) -> Result<(), String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async::<serde_json::Value>(
      "copyProfileCookie",
      serde_json::json!({ "uuid": uuid, "url": url, "text": text }),
    )
    .await
    .map(|_| ())
    .map_err(|e| e.to_string())
}

#[cfg(mobile)]
pub async fn import_profile_cookies(
  app: &AppHandle,
  uuid: &str,
  url: &str,
  cookies: Vec<String>,
  cookie_specs: Vec<MobileImportedCookie>,
) -> Result<(), String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async::<serde_json::Value>(
      "importProfileCookies",
      serde_json::json!({
        "uuid": uuid,
        "url": url,
        "cookies": cookies,
        "cookieSpecs": cookie_specs,
      }),
    )
    .await
    .map(|_| ())
    .map_err(|e| e.to_string())
}

#[cfg(mobile)]
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileExportedCookie {
  pub name: String,
  pub value: String,
  pub domain: String,
  pub path: String,
  pub secure: bool,
  pub http_only: bool,
  pub same_site: Option<String>,
  pub max_age_secs: Option<i64>,
}

#[cfg(mobile)]
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct MobileExportCookiesResponse {
  cookies: Vec<MobileExportedCookie>,
}

#[cfg(mobile)]
pub async fn export_profile_cookies(
  app: &AppHandle,
  uuid: &str,
  allowed_hosts: Vec<String>,
  urls: Vec<String>,
) -> Result<Vec<MobileExportedCookie>, String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  let resp: MobileExportCookiesResponse = bridge
    .0
    .run_mobile_plugin_async(
      "exportProfileCookies",
      serde_json::json!({ "uuid": uuid, "allowedHosts": allowed_hosts, "urls": urls }),
    )
    .await
    .map_err(|e| e.to_string())?;
  Ok(resp.cookies)
}

#[cfg(mobile)]
pub async fn open_external_url(app: &AppHandle, url: &str) -> Result<(), String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async::<serde_json::Value>(
      "openExternalUrl",
      serde_json::json!({ "url": url }),
    )
    .await
    .map(|_| ())
    .map_err(|e| e.to_string())
}

#[cfg(target_os = "android")]
#[derive(Debug, Clone, serde::Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VpnAppInfo {
  pub package_name: String,
  pub label: String,
}

#[cfg(target_os = "android")]
#[derive(Debug, Clone, serde::Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VpnStatusResponse {
  pub vpn_active: bool,
  pub apps: Vec<VpnAppInfo>,
}

#[cfg(target_os = "android")]
pub async fn get_vpn_status(app: &AppHandle) -> Result<VpnStatusResponse, String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async("getVpnStatus", serde_json::json!({}))
    .await
    .map_err(|e| e.to_string())
}

#[cfg(target_os = "android")]
pub async fn open_vpn_app(app: &AppHandle, package_name: &str) -> Result<(), String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async::<serde_json::Value>(
      "openVpnApp",
      serde_json::json!({ "packageName": package_name }),
    )
    .await
    .map(|_| ())
    .map_err(|e| e.to_string())
}

#[cfg(target_os = "android")]
pub async fn open_vpn_settings(app: &AppHandle) -> Result<(), String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async::<serde_json::Value>("openVpnSettings", serde_json::json!({}))
    .await
    .map(|_| ())
    .map_err(|e| e.to_string())
}

#[cfg(target_os = "android")]
#[derive(Debug, Clone, serde::Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppIconResponse {
  pub icon_id: String,
}

#[cfg(target_os = "android")]
pub async fn set_app_icon(app: &AppHandle, icon_id: &str) -> Result<AppIconResponse, String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async("setAppIcon", serde_json::json!({ "iconId": icon_id }))
    .await
    .map_err(|e| e.to_string())
}

#[cfg(target_os = "android")]
#[derive(Debug, Clone, serde::Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DecodedPhotoResponse {
  pub data_url: String,
  pub width: u32,
  pub height: u32,
}

/// Dekode foto galeri di Android: BitmapFactory (jpg/png/webp/heic),
/// rotasi EXIF, potong persegi bila `square`, skala ke `max_dim`, JPEG.
#[cfg(target_os = "android")]
pub async fn decode_photo(
  app: &AppHandle,
  base64_data: &str,
  max_dim: u32,
  square: bool,
) -> Result<DecodedPhotoResponse, String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async(
      "decodePhoto",
      serde_json::json!({ "base64Data": base64_data, "maxDim": max_dim, "square": square }),
    )
    .await
    .map_err(|e| e.to_string())
}

#[cfg(target_os = "android")]
pub async fn get_app_icon(app: &AppHandle) -> Result<AppIconResponse, String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async("getAppIcon", serde_json::json!({}))
    .await
    .map_err(|e| e.to_string())
}

#[cfg(target_os = "android")]
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatteryExemptionResponse {
  pub already_exempt: bool,
}

#[cfg(target_os = "android")]
pub async fn open_app_settings(app: &AppHandle) -> Result<(), String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async::<serde_json::Value>("openAppSettings", serde_json::json!({}))
    .await
    .map(|_| ())
    .map_err(|e| e.to_string())
}

#[cfg(target_os = "android")]
pub async fn request_battery_exemption(app: &AppHandle) -> Result<BatteryExemptionResponse, String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async("requestBatteryExemption", serde_json::json!({}))
    .await
    .map_err(|e| e.to_string())
}

#[cfg(target_os = "android")]
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BiometricAvailableResponse {
  pub available: bool,
}

#[cfg(target_os = "android")]
pub async fn biometric_available(app: &AppHandle) -> Result<bool, String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  let resp = bridge
    .0
    .run_mobile_plugin_async::<BiometricAvailableResponse>("biometricAvailable", serde_json::json!({}))
    .await
    .map_err(|e| e.to_string())?;
  Ok(resp.available)
}

#[cfg(target_os = "android")]
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BiometricAuthResponse {
  pub success: bool,
}

#[cfg(target_os = "android")]
pub async fn authenticate_biometric(app: &AppHandle) -> Result<bool, String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  let resp = bridge
    .0
    .run_mobile_plugin_async::<BiometricAuthResponse>("authenticateBiometric", serde_json::json!({}))
    .await
    .map_err(|e| e.to_string())?;
  Ok(resp.success)
}

#[cfg(target_os = "android")]
#[derive(Debug, Clone, serde::Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeechCapabilitiesResponse {
  pub stt_available: bool,
  pub tts_available: bool,
  pub mic_permission: bool,
}

#[cfg(target_os = "android")]
#[derive(Debug, Clone, serde::Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeechRecognitionResponse {
  pub text: String,
  pub error: Option<String>,
}

#[cfg(target_os = "android")]
#[derive(Debug, Clone, serde::Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeakTextResponse {
  pub ok: bool,
}

#[cfg(target_os = "android")]
pub async fn speech_capabilities(app: &AppHandle) -> Result<SpeechCapabilitiesResponse, String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async("speechCapabilities", serde_json::json!({}))
    .await
    .map_err(|e| e.to_string())
}

#[cfg(target_os = "android")]
pub async fn recognize_speech_once(
  app: &AppHandle,
  lang: &str,
  timeout_ms: u64,
) -> Result<SpeechRecognitionResponse, String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async(
      "recognizeSpeechOnce",
      serde_json::json!({ "lang": lang, "timeoutMs": timeout_ms }),
    )
    .await
    .map_err(|e| e.to_string())
}

#[cfg(target_os = "android")]
pub async fn stop_speech_recognition(app: &AppHandle) -> Result<(), String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async::<serde_json::Value>("stopSpeechRecognition", serde_json::json!({}))
    .await
    .map(|_| ())
    .map_err(|e| e.to_string())
}

#[cfg(target_os = "android")]
pub async fn speak_text(
  app: &AppHandle,
  text: &str,
  lang: &str,
  speaker: bool,
) -> Result<SpeakTextResponse, String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async(
      "speakText",
      serde_json::json!({ "text": text, "lang": lang, "speaker": speaker }),
    )
    .await
    .map_err(|e| e.to_string())
}

#[cfg(target_os = "android")]
pub async fn stop_speaking(app: &AppHandle) -> Result<(), String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async::<serde_json::Value>("stopSpeaking", serde_json::json!({}))
    .await
    .map(|_| ())
    .map_err(|e| e.to_string())
}

#[cfg(target_os = "android")]
pub async fn set_call_speaker(app: &AppHandle, enabled: bool) -> Result<(), String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async::<serde_json::Value>(
      "setCallSpeaker",
      serde_json::json!({ "enabled": enabled }),
    )
    .await
    .map(|_| ())
    .map_err(|e| e.to_string())
}

#[cfg(target_os = "android")]
pub async fn open_auth_tab(app: &AppHandle, url: &str) -> Result<(), String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async::<serde_json::Value>(
      "openAuthTab",
      serde_json::json!({ "url": url }),
    )
    .await
    .map(|_| ())
    .map_err(|e| e.to_string())
}

#[cfg(target_os = "ios")]
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct MobileWebAuthResponse {
  callback_url: String,
}

#[cfg(target_os = "ios")]
pub async fn authenticate_web_session(
  app: &AppHandle,
  url: &str,
  callback_scheme: &str,
  ephemeral: bool,
) -> Result<String, String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  let resp: MobileWebAuthResponse = bridge
    .0
    .run_mobile_plugin_async(
      "authenticateWebSession",
      serde_json::json!({
        "url": url,
        "callbackScheme": callback_scheme,
        "ephemeral": ephemeral,
      }),
    )
    .await
    .map_err(|e| e.to_string())?;
  Ok(resp.callback_url)
}

#[cfg(mobile)]
pub async fn fetch_text(
  app: &AppHandle,
  url: &str,
  user_agent: &str,
  accept: Option<&str>,
) -> Result<MobileFetchTextResponse, String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async(
      "fetchText",
      serde_json::json!({
        "url": url,
        "userAgent": user_agent,
        "accept": accept,
      }),
    )
    .await
    .map_err(|e| e.to_string())
}

#[cfg(mobile)]
pub async fn http_request(
  app: &AppHandle,
  method: &str,
  url: &str,
  headers: std::collections::HashMap<String, String>,
  body: Option<String>,
) -> Result<MobileFetchTextResponse, String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async(
      "httpRequest",
      serde_json::json!({
        "method": method,
        "url": url,
        "headers": headers,
        "body": body,
      }),
    )
    .await
    .map_err(|e| e.to_string())
}

#[cfg(mobile)]
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileScanQrResponse {
  pub content: String,
  pub cancelled: bool,
}

#[cfg(mobile)]
pub async fn scan_qr_code(app: &AppHandle) -> Result<MobileScanQrResponse, String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async("scanQrCode", serde_json::json!({}))
    .await
    .map_err(|e| e.to_string())
}

#[cfg(target_os = "android")]
pub async fn download_and_install_apk(
  app: &AppHandle,
  url: &str,
  sha256: Option<&str>,
  filename: &str,
  user_agent: &str,
) -> Result<AndroidInstallApkResponse, String> {
  let bridge = app.state::<MobileSessionBridge<tauri::Wry>>();
  bridge
    .0
    .run_mobile_plugin_async(
      "downloadAndInstallApk",
      serde_json::json!({
        "url": url,
        "sha256": sha256,
        "filename": filename,
        "userAgent": user_agent,
      }),
    )
    .await
    .map_err(|e| e.to_string())
}
