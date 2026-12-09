use serde::{Deserialize, Serialize};
use std::sync::{OnceLock, RwLock};
use url::Url;

#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(transparent)]
pub struct ProviderId(String);

impl ProviderId {
  pub fn muse() -> Self {
    Self("muse".to_string())
  }

  pub fn chatgpt() -> Self {
    Self("chatgpt".to_string())
  }

  pub fn claude() -> Self {
    Self("claude".to_string())
  }

  pub fn meta_ai() -> Self {
    Self("meta-ai".to_string())
  }

  pub fn grok() -> Self {
    Self("grok".to_string())
  }

  pub fn perplexity() -> Self {
    Self("perplexity".to_string())
  }

  pub fn copilot() -> Self {
    Self("copilot".to_string())
  }

  pub fn poe() -> Self {
    Self("poe".to_string())
  }

  pub fn deepseek() -> Self {
    Self("deepseek".to_string())
  }

  pub fn whatsapp() -> Self {
    Self("whatsapp".to_string())
  }

  pub fn whatsapp_business() -> Self {
    Self("whatsapp-business".to_string())
  }

  pub fn telegram() -> Self {
    Self("telegram".to_string())
  }

  pub fn instagram() -> Self {
    Self("instagram".to_string())
  }

  pub fn facebook() -> Self {
    Self("facebook".to_string())
  }

  pub fn tiktok() -> Self {
    Self("tiktok".to_string())
  }

  pub fn x() -> Self {
    Self("x".to_string())
  }




  pub fn hark() -> Self {
    Self("hark".to_string())
  }

  pub fn cue() -> Self {
    Self("cue".to_string())
  }

  pub fn xiaodou() -> Self {
    Self("xiaodou".to_string())
  }

  pub fn dot() -> Self {
    Self("dot".to_string())
  }

  pub fn api() -> Self {
    Self("api".to_string())
  }

  pub fn cli() -> Self {
    Self("cli".to_string())
  }

  pub fn as_str(&self) -> &str {
    &self.0
  }

  pub fn is_muse(&self) -> bool {
    self.0 == "muse"
  }

  pub fn is_chatgpt(&self) -> bool {
    self.0 == "chatgpt"
  }

  pub fn is_claude(&self) -> bool {
    self.0 == "claude"
  }

  pub fn is_meta_ai(&self) -> bool {
    self.0 == "meta-ai"
  }

  pub fn is_grok(&self) -> bool {
    self.0 == "grok"
  }

  pub fn is_perplexity(&self) -> bool {
    self.0 == "perplexity"
  }

  pub fn is_copilot(&self) -> bool {
    self.0 == "copilot"
  }

  pub fn is_poe(&self) -> bool {
    self.0 == "poe"
  }

  pub fn is_deepseek(&self) -> bool {
    self.0 == "deepseek"
  }

  pub fn is_whatsapp(&self) -> bool {
    self.0 == "whatsapp"
  }

  pub fn is_whatsapp_business(&self) -> bool {
    self.0 == "whatsapp-business"
  }

  pub fn is_telegram(&self) -> bool {
    self.0 == "telegram"
  }

  pub fn is_instagram(&self) -> bool {
    self.0 == "instagram"
  }

  pub fn is_facebook(&self) -> bool {
    self.0 == "facebook"
  }

  pub fn is_tiktok(&self) -> bool {
    self.0 == "tiktok"
  }

  pub fn is_x(&self) -> bool {
    self.0 == "x"
  }




  pub fn is_hark(&self) -> bool {
    self.0 == "hark"
  }

  pub fn is_cue(&self) -> bool {
    self.0 == "cue"
  }

  pub fn is_xiaodou(&self) -> bool {
    self.0 == "xiaodou"
  }

  pub fn is_dot(&self) -> bool {
    self.0 == "dot"
  }

  pub fn is_api(&self) -> bool {
    self.0 == "api"
  }

  pub fn is_cli(&self) -> bool {
    self.0 == "cli"
  }

  #[cfg_attr(not(desktop), allow(dead_code))]
  pub fn is_external(&self) -> bool {
    self.is_api() || self.is_cli()
  }

  pub fn is_builtin(&self) -> bool {
    self.is_muse()
      || self.is_chatgpt()
      || self.is_claude()
      || self.is_meta_ai()
      || self.is_grok()
      || self.is_perplexity()
      || self.is_copilot()
      || self.is_poe()
      || self.is_deepseek()
      || self.is_whatsapp()
      || self.is_whatsapp_business()
      || self.is_telegram()
      || self.is_instagram()
      || self.is_facebook()
      || self.is_tiktok()
      || self.is_x()
      || self.is_dot()
  }

  pub fn is_custom(&self) -> bool {
    self.0.starts_with("custom-") && self.0.len() > "custom-".len()
  }

  pub fn parse(value: &str) -> Option<Self> {
    let clean = value.trim().to_ascii_lowercase();
    if clean == "muse"
      || clean == "chatgpt"
      || clean == "claude"
      || clean == "meta-ai"
      || clean == "grok"
      || clean == "perplexity"
      || clean == "copilot"
      || clean == "poe"
      || clean == "deepseek"
      || clean == "whatsapp"
      || clean == "whatsapp-business"
      || clean == "telegram"
      || clean == "instagram"
      || clean == "facebook"
      || clean == "tiktok"
      || clean == "x"
      || clean == "dot"
      || clean == "api"
      || clean == "cli"
    {
      Some(Self(clean))
    } else if let Some(suffix) = clean.strip_prefix("custom-") {
      if (2..=40).contains(&suffix.len())
        && suffix
          .bytes()
          .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-' || b == b'_')
      {
        Some(Self(clean))
      } else {
        None
      }
    } else {
      None
    }
  }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderInfo {
  pub id: ProviderId,
  pub name: String,
  pub short_name: String,
  pub enabled: bool,
  pub status_text: String,
  pub entry_url: String,
  pub homepage_url: String,
  pub callback_origins: Vec<String>,
  pub verified_methods: Vec<String>,
  #[serde(default)]
  pub is_custom: bool,
}

#[derive(Debug, Clone)]
pub struct ProviderSpec {
  pub info: ProviderInfo,
  pub allowed_hosts: Vec<String>,
}

pub fn builtin_provider_specs() -> Vec<ProviderSpec> {
  vec![
    ProviderSpec {
      info: ProviderInfo {
        id: ProviderId::muse(),
        name: "Muse · Meta".to_string(),
        short_name: "Muse".to_string(),
        enabled: true,
        status_text: "Aktif".to_string(),
        entry_url: "https://muse.ai/".to_string(),
        homepage_url: "https://muse.ai/".to_string(),
        callback_origins: vec![
          "https://muse.ai".to_string(),
          "https://www.muse.ai".to_string(),
        ],
        verified_methods: vec!["email".to_string(), "phone".to_string()],
        is_custom: false,
      },
      allowed_hosts: vec![
        "muse.ai".to_string(),
        "metaaivm.com".to_string(),
        "meta.com".to_string(),
        "meta.ai".to_string(),
        "metaaiusercontent.com".to_string(),
        "ecto1usercontent.com".to_string(),
        "meta-agents-apps.workers.dev".to_string(),
        "facebook.com".to_string(),
        "fbsbx.com".to_string(),
        "fbcdn.net".to_string(),
        "instagram.com".to_string(),
        "cdninstagram.com".to_string(),
        "fb.com".to_string(),
        "appleid.apple.com".to_string(),
        "idmsa.apple.com".to_string(),
      ],
    },
    ProviderSpec {
      info: ProviderInfo {
        id: ProviderId::chatgpt(),
        name: "ChatGPT".to_string(),
        short_name: "ChatGPT".to_string(),
        enabled: true,
        status_text: "Aktif".to_string(),
        entry_url: "https://chatgpt.com/".to_string(),
        homepage_url: "https://chatgpt.com/".to_string(),
        callback_origins: vec![
          "https://chatgpt.com".to_string(),
          "https://chat.openai.com".to_string(),
        ],
        verified_methods: vec![
          "email".to_string(),
          "google".to_string(),
          "apple".to_string(),
          "cookie".to_string(),
        ],
        is_custom: false,
      },
      allowed_hosts: vec![
        "chatgpt.com".to_string(),
        "chat.openai.com".to_string(),
        "openai.com".to_string(),
        "auth.openai.com".to_string(),
        "auth0.openai.com".to_string(),
        "codex-cloud-backend.chatgpt.com".to_string(),
        "oaistatic.com".to_string(),
        "oaiusercontent.com".to_string(),
        "cdn.oaistatic.com".to_string(),
        "accounts.google.com".to_string(),
        "google.com".to_string(),
        "appleid.apple.com".to_string(),
        "idmsa.apple.com".to_string(),
      ],
    },
    ProviderSpec {
      info: ProviderInfo {
        id: ProviderId::claude(),
        name: "Claude".to_string(),
        short_name: "Claude".to_string(),
        enabled: true,
        status_text: "Aktif".to_string(),
        entry_url: "https://claude.ai/".to_string(),
        homepage_url: "https://claude.ai/".to_string(),
        callback_origins: vec![
          "https://claude.ai".to_string(),
          "https://accounts.google.com".to_string(),
        ],
        verified_methods: vec![
          "email".to_string(),
          "google".to_string(),
          "cookie".to_string(),
        ],
        is_custom: false,
      },
      allowed_hosts: vec![
        "claude.ai".to_string(),
        "anthropic.com".to_string(),
        "accounts.google.com".to_string(),
        "google.com".to_string(),
        "appleid.apple.com".to_string(),
        "idmsa.apple.com".to_string(),
      ],
    },
    ProviderSpec {
      info: ProviderInfo {
        id: ProviderId::meta_ai(),
        name: "Meta AI".to_string(),
        short_name: "Meta AI".to_string(),
        enabled: true,
        status_text: "Aktif".to_string(),
        entry_url: "https://www.meta.ai/".to_string(),
        homepage_url: "https://www.meta.ai/".to_string(),
        callback_origins: vec![
          "https://www.meta.ai".to_string(),
          "https://www.facebook.com".to_string(),
          "https://www.instagram.com".to_string(),
        ],
        verified_methods: vec![
          "facebook".to_string(),
          "instagram".to_string(),
          "cookie".to_string(),
        ],
        is_custom: false,
      },
      allowed_hosts: vec![
        "meta.ai".to_string(),
        "www.meta.ai".to_string(),
        "meta.com".to_string(),
        "facebook.com".to_string(),
        "instagram.com".to_string(),
        "fbcdn.net".to_string(),
        "cdninstagram.com".to_string(),
      ],
    },
    ProviderSpec {
      info: ProviderInfo {
        id: ProviderId::grok(),
        name: "Grok".to_string(),
        short_name: "Grok".to_string(),
        enabled: true,
        status_text: "Aktif".to_string(),
        entry_url: "https://grok.com/".to_string(),
        homepage_url: "https://grok.com/".to_string(),
        callback_origins: vec![
          "https://grok.com".to_string(),
          "https://x.com".to_string(),
          "https://accounts.google.com".to_string(),
        ],
        verified_methods: vec![
          "x".to_string(),
          "email".to_string(),
          "google".to_string(),
          "cookie".to_string(),
        ],
        is_custom: false,
      },
      allowed_hosts: vec![
        "grok.com".to_string(),
        "x.ai".to_string(),
        "x.com".to_string(),
        "twitter.com".to_string(),
        "twimg.com".to_string(),
        "accounts.google.com".to_string(),
        "google.com".to_string(),
      ],
    },
    ProviderSpec {
      info: ProviderInfo {
        id: ProviderId::perplexity(),
        name: "Perplexity".to_string(),
        short_name: "Perplexity".to_string(),
        enabled: true,
        status_text: "Aktif".to_string(),
        entry_url: "https://www.perplexity.ai/".to_string(),
        homepage_url: "https://www.perplexity.ai/".to_string(),
        callback_origins: vec![
          "https://www.perplexity.ai".to_string(),
          "https://accounts.google.com".to_string(),
        ],
        verified_methods: vec![
          "email".to_string(),
          "google".to_string(),
          "cookie".to_string(),
        ],
        is_custom: false,
      },
      allowed_hosts: vec![
        "perplexity.ai".to_string(),
        "www.perplexity.ai".to_string(),
        "accounts.google.com".to_string(),
        "google.com".to_string(),
      ],
    },
    ProviderSpec {
      info: ProviderInfo {
        id: ProviderId::copilot(),
        name: "Copilot · Microsoft".to_string(),
        short_name: "Copilot".to_string(),
        enabled: true,
        status_text: "Aktif".to_string(),
        entry_url: "https://copilot.microsoft.com/".to_string(),
        homepage_url: "https://copilot.microsoft.com/".to_string(),
        callback_origins: vec![
          "https://copilot.microsoft.com".to_string(),
          "https://login.microsoftonline.com".to_string(),
          "https://login.live.com".to_string(),
        ],
        verified_methods: vec![
          "microsoft".to_string(),
          "cookie".to_string(),
        ],
        is_custom: false,
      },
      allowed_hosts: vec![
        "copilot.microsoft.com".to_string(),
        "microsoft.com".to_string(),
        "live.com".to_string(),
        "microsoftonline.com".to_string(),
        "bing.com".to_string(),
        "msn.com".to_string(),
      ],
    },
    ProviderSpec {
      info: ProviderInfo {
        id: ProviderId::poe(),
        name: "Poe".to_string(),
        short_name: "Poe".to_string(),
        enabled: true,
        status_text: "Aktif".to_string(),
        entry_url: "https://poe.com/".to_string(),
        homepage_url: "https://poe.com/".to_string(),
        callback_origins: vec![
          "https://poe.com".to_string(),
          "https://accounts.google.com".to_string(),
        ],
        verified_methods: vec![
          "email".to_string(),
          "google".to_string(),
          "cookie".to_string(),
        ],
        is_custom: false,
      },
      allowed_hosts: vec![
        "poe.com".to_string(),
        "quora.com".to_string(),
        "accounts.google.com".to_string(),
        "google.com".to_string(),
      ],
    },
    ProviderSpec {
      info: ProviderInfo {
        id: ProviderId::deepseek(),
        name: "DeepSeek".to_string(),
        short_name: "DeepSeek".to_string(),
        enabled: true,
        status_text: "Aktif".to_string(),
        entry_url: "https://chat.deepseek.com/".to_string(),
        homepage_url: "https://chat.deepseek.com/".to_string(),
        callback_origins: vec![
          "https://chat.deepseek.com".to_string(),
          "https://accounts.google.com".to_string(),
        ],
        verified_methods: vec![
          "email".to_string(),
          "google".to_string(),
          "cookie".to_string(),
        ],
        is_custom: false,
      },
      allowed_hosts: vec![
        "deepseek.com".to_string(),
        "chat.deepseek.com".to_string(),
        "accounts.google.com".to_string(),
        "google.com".to_string(),
      ],
    },
    ProviderSpec {
      info: ProviderInfo {
        id: ProviderId::whatsapp(),
        name: "WhatsApp".to_string(),
        short_name: "WhatsApp".to_string(),
        enabled: true,
        status_text: "Aktif".to_string(),
        entry_url: "https://web.whatsapp.com/".to_string(),
        homepage_url: "https://web.whatsapp.com/".to_string(),
        callback_origins: vec![
          "https://web.whatsapp.com".to_string(),
        ],
        verified_methods: vec!["phone".to_string(), "cookie".to_string()],
        is_custom: false,
      },
      allowed_hosts: vec![
        "whatsapp.com".to_string(),
        "whatsapp.net".to_string(),
      ],
    },
    ProviderSpec {
      info: ProviderInfo {
        id: ProviderId::whatsapp_business(),
        name: "WhatsApp Bisnis".to_string(),
        short_name: "WA Bisnis".to_string(),
        enabled: true,
        status_text: "Aktif".to_string(),
        entry_url: "https://web.whatsapp.com/".to_string(),
        homepage_url: "https://web.whatsapp.com/".to_string(),
        callback_origins: vec![
          "https://web.whatsapp.com".to_string(),
        ],
        verified_methods: vec!["phone".to_string(), "cookie".to_string()],
        is_custom: false,
      },
      allowed_hosts: vec![
        "whatsapp.com".to_string(),
        "whatsapp.net".to_string(),
      ],
    },
    ProviderSpec {
      info: ProviderInfo {
        id: ProviderId::telegram(),
        name: "Telegram".to_string(),
        short_name: "Telegram".to_string(),
        enabled: true,
        status_text: "Aktif".to_string(),
        entry_url: "https://web.telegram.org/a/".to_string(),
        homepage_url: "https://web.telegram.org/".to_string(),
        callback_origins: vec![
          "https://web.telegram.org".to_string(),
        ],
        verified_methods: vec!["phone".to_string(), "cookie".to_string()],
        is_custom: false,
      },
      allowed_hosts: vec![
        "telegram.org".to_string(),
        "t.me".to_string(),
      ],
    },
    ProviderSpec {
      info: ProviderInfo {
        id: ProviderId::instagram(),
        name: "Instagram".to_string(),
        short_name: "Instagram".to_string(),
        enabled: true,
        status_text: "Aktif".to_string(),
        entry_url: "https://www.instagram.com/".to_string(),
        homepage_url: "https://www.instagram.com/".to_string(),
        callback_origins: vec![
          "https://www.instagram.com".to_string(),
        ],
        verified_methods: vec![
          "email".to_string(),
          "phone".to_string(),
          "cookie".to_string(),
        ],
        is_custom: false,
      },
      allowed_hosts: vec![
        "instagram.com".to_string(),
        "facebook.com".to_string(),
        "cdninstagram.com".to_string(),
        "fbcdn.net".to_string(),
        "fbsbx.com".to_string(),
      ],
    },
    ProviderSpec {
      info: ProviderInfo {
        id: ProviderId::facebook(),
        name: "Facebook".to_string(),
        short_name: "Facebook".to_string(),
        enabled: true,
        status_text: "Aktif".to_string(),
        entry_url: "https://www.facebook.com/".to_string(),
        homepage_url: "https://www.facebook.com/".to_string(),
        callback_origins: vec![
          "https://www.facebook.com".to_string(),
        ],
        verified_methods: vec![
          "email".to_string(),
          "phone".to_string(),
          "cookie".to_string(),
        ],
        is_custom: false,
      },
      allowed_hosts: vec![
        "facebook.com".to_string(),
        "messenger.com".to_string(),
        "fbcdn.net".to_string(),
        "fbsbx.com".to_string(),
      ],
    },
    ProviderSpec {
      info: ProviderInfo {
        id: ProviderId::tiktok(),
        name: "TikTok".to_string(),
        short_name: "TikTok".to_string(),
        enabled: true,
        status_text: "Aktif".to_string(),
        entry_url: "https://www.tiktok.com/".to_string(),
        homepage_url: "https://www.tiktok.com/".to_string(),
        callback_origins: vec![
          "https://www.tiktok.com".to_string(),
        ],
        verified_methods: vec![
          "email".to_string(),
          "phone".to_string(),
          "cookie".to_string(),
        ],
        is_custom: false,
      },
      allowed_hosts: vec![
        "tiktok.com".to_string(),
        "tiktokv.com".to_string(),
        "tiktokcdn.com".to_string(),
        "tiktokcdn-us.com".to_string(),
        "ttwstatic.com".to_string(),
      ],
    },
    ProviderSpec {
      info: ProviderInfo {
        id: ProviderId::x(),
        name: "X".to_string(),
        short_name: "X".to_string(),
        enabled: true,
        status_text: "Aktif".to_string(),
        entry_url: "https://x.com/".to_string(),
        homepage_url: "https://x.com/".to_string(),
        callback_origins: vec![
          "https://x.com".to_string(),
        ],
        verified_methods: vec![
          "email".to_string(),
          "phone".to_string(),
          "cookie".to_string(),
        ],
        is_custom: false,
      },
      allowed_hosts: vec![
        "x.com".to_string(),
        "twitter.com".to_string(),
        "twimg.com".to_string(),
      ],
    },
    ProviderSpec {
      info: ProviderInfo {
        id: ProviderId::dot(),
        name: "ChatGPT · Dot".to_string(),
        short_name: "Dot".to_string(),
        enabled: true,
        status_text: "Aktif".to_string(),
        entry_url: "https://chatgpt.com/dots".to_string(),
        homepage_url: "https://chatgpt.com/dots".to_string(),
        callback_origins: vec![
          "https://chatgpt.com".to_string(),
          "https://chat.openai.com".to_string(),
        ],
        verified_methods: vec![
          "email".to_string(),
          "google".to_string(),
          "apple".to_string(),
          "cookie".to_string(),
        ],
        is_custom: false,
      },
      allowed_hosts: vec![
        "chatgpt.com".to_string(),
        "chat.openai.com".to_string(),
        "openai.com".to_string(),
        "auth.openai.com".to_string(),
        "auth0.openai.com".to_string(),
        "codex-cloud-backend.chatgpt.com".to_string(),
        "oaistatic.com".to_string(),
        "oaiusercontent.com".to_string(),
        "cdn.oaistatic.com".to_string(),
        "appleid.apple.com".to_string(),
        "idmsa.apple.com".to_string(),
      ],
    },
  ]
}

static CUSTOM_PROVIDERS_REGISTRY: OnceLock<RwLock<Vec<ProviderSpec>>> = OnceLock::new();

fn custom_registry() -> &'static RwLock<Vec<ProviderSpec>> {
  CUSTOM_PROVIDERS_REGISTRY.get_or_init(|| RwLock::new(Vec::new()))
}

pub fn sync_custom_providers(records: &[crate::storage::CustomProviderRecord]) {
  let specs = records
    .iter()
    .filter_map(|rec| {
      let id = ProviderId::parse(&rec.id).filter(|p| p.is_custom())?;
      let parsed = Url::parse(rec.entry_url.trim()).ok()?;
      if parsed.scheme() != "https" {
        return None;
      }
      let host = parsed.host_str()?.trim().to_ascii_lowercase();
      if host.is_empty() {
        return None;
      }
      let origin = parsed.origin().ascii_serialization();
      let mut allowed = vec![host];
      for extra in &rec.allowed_hosts {
        let clean = extra.trim().trim_start_matches('.').to_ascii_lowercase();
        if !clean.is_empty() && !allowed.contains(&clean) {
          allowed.push(clean);
        }
      }
      if !allowed.iter().any(|h| h == "*") {
        allowed.push("*".to_string());
      }
      let short_name = if rec.short_name.trim().is_empty() {
        rec.name.trim().to_string()
      } else {
        rec.short_name.trim().to_string()
      };
      Some(ProviderSpec {
        info: ProviderInfo {
          id,
          name: rec.name.trim().to_string(),
          short_name,
          enabled: true,
          status_text: "Situs kustom".to_string(),
          entry_url: parsed.to_string(),
          homepage_url: origin.clone(),
          callback_origins: vec![origin],
          verified_methods: vec!["email".to_string(), "cookie".to_string()],
          is_custom: true,
        },
        allowed_hosts: allowed,
      })
    })
    .collect::<Vec<_>>();
  if let Ok(mut guard) = custom_registry().write() {
    *guard = specs;
  }
}

pub fn resolve_provider(id: &ProviderId) -> Option<ProviderSpec> {
  if id.is_builtin() {
    return builtin_provider_specs()
      .into_iter()
      .find(|p| &p.info.id == id);
  }
  if id.is_custom() {
    if let Ok(guard) = custom_registry().read() {
      return guard.iter().find(|p| &p.info.id == id).cloned();
    }
  }
  None
}

pub fn all_provider_infos() -> Vec<ProviderInfo> {
  let mut list: Vec<ProviderInfo> = builtin_provider_specs()
    .into_iter()
    .map(|p| p.info)
    .collect();
  if let Ok(guard) = custom_registry().read() {
    list.extend(guard.iter().map(|p| p.info.clone()));
  }
  list
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NavigationDecision {
  AllowBlank,
  AllowHttps,
  ExternalGoogleOAuth,
  Deny,
}

pub fn host_matches(host: &str, domain: &str) -> bool {
  if host.eq_ignore_ascii_case(domain) {
    return true;
  }
  let suffix = format!(".{}", domain.to_ascii_lowercase());
  host.to_ascii_lowercase().ends_with(&suffix)
}

const EMBEDDED_WIDGET_HOSTS: &[&str] = &[
  "challenges.cloudflare.com",
  "turnstile.cloudflare.com",
  "hcaptcha.com",
  "recaptcha.net",
  "recaptcha.google.com",
  "gstatic.com",
  "fbsbx.com",
  "arkoselabs.com",
  "funcaptcha.com",
  "friendlycaptcha.com",
  "geetest.com",
  "captcha-delivery.com",
  "firebaseapp.com",
  "stripe.com",
  "stripecdn.com",
];

fn is_embedded_widget_url(url: &Url, host: &str) -> bool {
  if EMBEDDED_WIDGET_HOSTS.iter().any(|allowed| host_matches(host, allowed)) {
    return true;
  }
  (host.eq_ignore_ascii_case("www.google.com") || host.eq_ignore_ascii_case("google.com"))
    && url.path().starts_with("/recaptcha")
}

pub fn classify_top_level_url(spec: &ProviderSpec, url: &Url, allow_blank: bool) -> NavigationDecision {
  let raw = url.as_str();
  if raw == "about:srcdoc"
    || raw.starts_with("blob:https://")
    || raw.starts_with("blob:null/")
  {
    return NavigationDecision::AllowBlank;
  }
  if allow_blank && raw == "about:blank" {
    return NavigationDecision::AllowBlank;
  }
  if url.scheme() != "https" {
    return NavigationDecision::Deny;
  }
  let Some(host) = url.host_str() else {
    return NavigationDecision::Deny;
  };
  if host_matches(host, "accounts.google.com") {
    return NavigationDecision::ExternalGoogleOAuth;
  }
  if spec
    .allowed_hosts
    .iter()
    .any(|allowed| allowed == "*" || host_matches(host, allowed))
    || is_embedded_widget_url(url, host)
  {
    NavigationDecision::AllowHttps
  } else {
    NavigationDecision::Deny
  }
}

pub fn is_verified_callback_origin(spec: &ProviderSpec, url: &Url) -> bool {
  if url.scheme() != "https" {
    return false;
  }
  let origin = url.origin().ascii_serialization();
  spec
    .info
    .callback_origins
    .iter()
    .any(|allowed| allowed.eq_ignore_ascii_case(&origin))
}
