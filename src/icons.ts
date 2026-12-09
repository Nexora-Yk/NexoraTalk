// Ikon vektor orisinal NexoraTalk. Tiga set mengikuti tema:
// A Pixel Pastel Voxel (Pixel Pastel), B Kaca Gradasi Gelap (Teal Violet + Simpel),
// C Kertas Berlapis (Kertas Ceria). Kirim, Sematkan, Mikrofon, Reaksi, dan Balas
// memakai gaya normal polos yang sama di semua tema.
export type IconName =
  | "chat" | "dashboard" | "contacts" | "settings" | "phone" | "camera" | "attach"
  | "copy" | "select" | "recall" | "trash" | "broadcast" | "profile" | "network"
  | "theme" | "security" | "notifications" | "language" | "about" | "shortcut"
  | "agent" | "sync" | "plus" | "search" | "dots" | "back" | "close" | "check"
  | "image" | "file" | "video" | "audio" | "play" | "pause" | "speaker" | "micOff"
  | "phoneOff" | "clock" | "key" | "edit" | "globe" | "qr" | "download" | "upload"
  | "send" | "pin" | "mic" | "reaction" | "reply";

export type IconSetId = "a" | "b" | "c" | "normal";

const NORMAL_ICONS = new Set<IconName>(["send", "pin", "mic", "reaction", "reply"]);

export function iconSetForTheme(theme: string): "a" | "b" | "c" {
  if (theme === "pixel") return "a";
  if (theme === "kertas") return "c";
  return "b"; // teal (gradasi gelap) dan simpel (gelap) memakai Set B
}

let gradientSeq = 0;

function glyph(name: IconName, stroke: string, sw: number, cap: string): string {
  const s = `stroke="${stroke}" stroke-width="${sw}" stroke-linecap="${cap}" stroke-linejoin="${cap === "square" ? "miter" : "round"}" fill="none"`;
  const f = `fill="${stroke}" stroke="none"`;
  switch (name) {
    case "chat": return `<path ${s} d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H9l-4.2 3.4v-3.4H6.5A2.5 2.5 0 0 1 4 13.5z"/><circle ${f} cx="8.4" cy="9.5" r="1.05"/><circle ${f} cx="12" cy="9.5" r="1.05"/><circle ${f} cx="15.6" cy="9.5" r="1.05"/>`;
    case "dashboard": return `<rect ${s} x="4" y="4" width="16" height="16" rx="2.5"/><path ${s} d="M4 12h16M12 4v16M8 8h.01M16 8h.01M8 16h.01M16 16h.01"/>`;
    case "contacts": case "profile": return `<circle ${s} cx="12" cy="8" r="3.4"/><path ${s} d="M5 20c1.2-3.4 3.8-5 7-5s5.8 1.6 7 5"/>`;
    case "settings": return `<circle ${s} cx="12" cy="12" r="3.2"/><path ${s} d="M12 3.4v3M12 17.6v3M3.4 12h3M17.6 12h3M5.9 5.9l2.1 2.1M16 16l2.1 2.1M18.1 5.9L16 8M8 16l-2.1 2.1"/>`;
    case "phone": return `<path ${s} d="M6.6 3.8c.5-.3 1.2-.1 1.5.4l1.6 2.8c.3.5.2 1.1-.2 1.5l-1.1 1.2c.9 1.9 2.6 3.6 4.5 4.5l1.2-1.1c.4-.4 1-.5 1.5-.2l2.8 1.6c.5.3.7 1 .4 1.5l-.8 1.3c-.3.5-.9.8-1.5.7C10.7 17.4 6.6 13.3 6 7.5c-.1-.6.2-1.2.7-1.5z"/>`;
    case "phoneOff": return `<path ${s} d="M5 5l14 14M9.5 4.6l1 2.6-1.2 1.2c.8 1.7 2.2 3.1 3.9 3.9l1.2-1.2 2.6 1c.6.2 1 .8.9 1.4-.1 2-1.8 3.5-3.8 3.3C9.4 16.2 7.8 14.6 7.2 9.9c-.2-2 1.3-3.7 3.3-3.8"/>`;
    case "camera": return `<path ${s} d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.2-2h6.6L16.5 7h2A1.5 1.5 0 0 1 20 8.5v9A1.5 1.5 0 0 1 18.5 19h-13A1.5 1.5 0 0 1 4 17.5z"/><circle ${s} cx="12" cy="13" r="3.4"/><circle ${f} cx="17.4" cy="10" r=".9"/>`;
    case "image": return `<rect ${s} x="4" y="5" width="16" height="14" rx="2"/><circle ${s} cx="9" cy="10" r="1.6"/><path ${s} d="M5 17l4.5-4.5 3 3L16 12l3 3.5"/>`;
    case "attach": return `<path ${s} d="M15.5 6.5l-6.8 6.8a3.4 3.4 0 0 0 4.8 4.8l7-7a5.4 5.4 0 0 0-7.6-7.6l-6.8 6.8a5 5 0 0 0 7 7l5.6-5.6"/>`;
    case "copy": return `<rect ${s} x="8" y="8" width="11" height="12" rx="2"/><path ${s} d="M16 8V6.5A1.5 1.5 0 0 0 14.5 5h-8A1.5 1.5 0 0 0 5 6.5v8A1.5 1.5 0 0 0 6.5 16H8"/>`;
    case "select": return `<rect ${s} x="4.5" y="4.5" width="15" height="15" rx="3"/><path ${s} d="M8.5 12.4l2.4 2.4 4.6-5.4"/>`;
    case "recall": return `<path ${s} d="M8.5 6.5L5 10l3.5 3.5M5 10h6.5a5 5 0 0 1 5 5v4"/>`;
    case "trash": return `<path ${s} d="M4.5 6.5h15M9.5 6V4.8A1.3 1.3 0 0 1 10.8 3.5h2.4A1.3 1.3 0 0 1 14.5 4.8V6M6.5 6.5l.8 12A1.7 1.7 0 0 0 9 20h6a1.7 1.7 0 0 0 1.7-1.5l.8-12M10 10.5v5M14 10.5v5"/>`;
    case "broadcast": return `<path ${s} d="M4 10.5v3a1.5 1.5 0 0 0 1.5 1.5H8l6.5 4v-14L8 9H5.5A1.5 1.5 0 0 0 4 10.5z"/><path ${s} d="M17.5 9.5a4 4 0 0 1 0 5M20 7a7.5 7.5 0 0 1 0 10M7.5 15v3.2a1.3 1.3 0 0 0 2.6 0V16"/>`;
    case "network": case "globe": return `<circle ${s} cx="12" cy="12" r="8"/><path ${s} d="M4 12h16M12 4c2.2 2.2 3.2 5 3.2 8S14.2 17.8 12 20c-2.2-2.2-3.2-5-3.2-8S9.8 6.2 12 4z"/>`;
    case "theme": return `<circle ${s} cx="12" cy="12" r="8"/><circle ${f} cx="8.6" cy="10" r="1.2"/><circle ${f} cx="12" cy="7.6" r="1.2"/><circle ${f} cx="15.4" cy="10" r="1.2"/><path ${s} d="M12 20a2.6 2.6 0 0 1-2.6-2.6c0-1 .8-1.6 1.8-1.9 1.2-.4 2.8.1 3.7-.8"/>`;
    case "security": return `<path ${s} d="M12 3.5l6.5 2.3v5.4c0 4.3-2.7 7.5-6.5 9.3-3.8-1.8-6.5-5-6.5-9.3V5.8z"/><path ${s} d="M9.3 12l2 2 3.6-3.8"/>`;
    case "notifications": return `<path ${s} d="M6 16.5h12M7 16.5V11a5 5 0 0 1 10 0v5.5M10 19a2.2 2.2 0 0 0 4 0M12 4.5V6"/>`;
    case "language": return `<path ${s} d="M4 5.5h9M8.5 3.5v2c0 3.4-1.7 6.3-4.5 8M6 8.5c1 2.3 2.9 4.2 5.4 5.4M13.5 20l3.7-8.5L21 20M14.7 17h4.6"/>`;
    case "about": return `<circle ${s} cx="12" cy="12" r="8.5"/><path ${s} d="M12 11v5.5"/><circle ${f} cx="12" cy="8" r="1.15"/>`;
    case "shortcut": return `<rect ${s} x="3" y="6.5" width="18" height="11" rx="2"/><path ${s} d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M6.5 13.8h.01M17.5 13.8h.01M9.5 13.8h5"/>`;
    case "agent": return `<rect ${s} x="5" y="8" width="14" height="10" rx="3"/><path ${s} d="M12 8V4.8M12 4.8h.01"/><circle ${f} cx="9.2" cy="13" r="1.1"/><circle ${f} cx="14.8" cy="13" r="1.1"/><path ${s} d="M9.5 16.2h5"/>`;
    case "sync": return `<path ${s} d="M19 12a7 7 0 0 1-12 4.9M5 12a7 7 0 0 1 12-4.9M17.5 3.8v3.7h-3.7M6.5 20.2v-3.7h3.7"/>`;
    case "plus": return `<path ${s} d="M12 5v14M5 12h14"/>`;
    case "search": return `<circle ${s} cx="10.8" cy="10.8" r="6.3"/><path ${s} d="M15.5 15.5L20 20"/>`;
    case "dots": return `<circle ${f} cx="12" cy="5.5" r="1.35"/><circle ${f} cx="12" cy="12" r="1.35"/><circle ${f} cx="12" cy="18.5" r="1.35"/>`;
    case "back": return `<path ${s} d="M14.5 5L8 12l6.5 7"/>`;
    case "close": return `<path ${s} d="M6 6l12 12M18 6L6 18"/>`;
    case "check": return `<path ${s} d="M5 12.5l4.5 4.5L19 7.5"/>`;
    case "file": return `<path ${s} d="M7 3.5h6L18 8.5V20a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 20V5A1.5 1.5 0 0 1 7 3.5z"/><path ${s} d="M13 3.5V9h5"/>`;
    case "video": return `<rect ${s} x="3.5" y="7" width="12" height="10" rx="2.5"/><path ${s} d="M15.5 10.5l5-3v9l-5-3"/>`;
    case "audio": return `<path ${s} d="M4 10v4M8 7v10M12 4.5v15M16 8v8M20 10.5v3"/>`;
    case "play": return `<path ${f} d="M8 5.5v13l11-6.5z"/>`;
    case "pause": return `<path ${s} d="M8.5 5.5v13M15.5 5.5v13"/>`;
    case "speaker": return `<path ${s} d="M4.5 10v4H8l5 4V6l-5 4z"/><path ${s} d="M16 9.5a3.8 3.8 0 0 1 0 5M18.4 7a7.4 7.4 0 0 1 0 10"/>`;
    case "micOff": return `<path ${s} d="M5 5l14 14M12 4a3 3 0 0 1 3 3v3.2M9 10.5V7a3 3 0 0 1 5.7-1.3M6.5 11a5.5 5.5 0 0 0 10.6 1.6M12 16.5V20M9 20h6"/>`;
    case "clock": return `<circle ${s} cx="12" cy="12" r="8.5"/><path ${s} d="M12 7.5V12l3.2 2"/>`;
    case "key": return `<circle ${s} cx="8" cy="15.5" r="4.2"/><path ${s} d="M11 12.5L20 3.5M16.5 7l2.5 2.5M13.8 9.7l2 2"/>`;
    case "edit": return `<path ${s} d="M5 19.5l1-3.8L16.8 4.9a2 2 0 0 1 2.8 0l.5.5a2 2 0 0 1 0 2.8L9.3 18.5z"/><path ${s} d="M14.8 6.9l2.3 2.3"/>`;
    case "qr": return `<path ${s} d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5v2.5H14zM20 14v.01M14 20v.01M17 17h3v3h-3z"/>`;
    case "download": return `<path ${s} d="M12 4v10M7.5 10.5L12 15l4.5-4.5M5 20h14"/>`;
    case "upload": return `<path ${s} d="M12 14V4M7.5 8L12 3.5 16.5 8M5 20h14"/>`;
    case "send": return `<path ${s} d="M20.5 3.5L10.8 13.2M20.5 3.5L14 20.5l-3.2-7.3-7.3-3.2z"/>`;
    case "pin": return `<path ${s} d="M14.5 4.5l5 5M13 6l5 5-3.2 1-2.3 4.3-1.7-1.7L6.5 18.9l-2.4 1.6 1.6-2.4 4.3-4.3-1.7-1.7L12.6 9.8zM9 15l-4.5 4.5"/>`;
    case "mic": return `<rect ${s} x="9" y="3.5" width="6" height="11" rx="3"/><path ${s} d="M6 11a6 6 0 0 0 12 0M12 17v3.5M9 20.5h6"/>`;
    case "reaction": return `<circle ${s} cx="12" cy="12" r="8.5"/><path ${s} d="M8.5 14.5c1 1.4 2.2 2 3.5 2s2.5-.6 3.5-2"/><circle ${f} cx="9" cy="10" r="1.05"/><circle ${f} cx="15" cy="10" r="1.05"/>`;
    case "reply": return `<path ${s} d="M9 6L4.5 10.5 9 15M4.5 10.5H14a5 5 0 0 1 5 5V19"/>`;
  }
}

const A_TILES: Record<string, { tile: string; edge: string; glyph: string }> = {
  blue: { tile: "#a9cdf2", edge: "#7fb0e6", glyph: "#174a7c" },
  mint: { tile: "#a9eac6", edge: "#6fd3a0", glyph: "#14532d" },
  pink: { tile: "#f6a9bc", edge: "#e87f9c", glyph: "#7a2440" },
  cream: { tile: "#f7e3bd", edge: "#e6c98f", glyph: "#4a3b26" },
};
function aTileFor(name: IconName): { tile: string; edge: string; glyph: string } {
  if (["chat", "phone", "profile", "language", "download"].includes(name)) return A_TILES.blue;
  if (["dashboard", "camera", "copy", "recall", "theme", "sync", "image", "video"].includes(name)) return A_TILES.mint;
  if (["contacts", "broadcast", "notifications", "agent", "audio"].includes(name)) return A_TILES.pink;
  return A_TILES.cream;
}
function cColorFor(name: IconName): string {
  if (["chat", "phone", "profile", "language", "download", "upload"].includes(name)) return "#4a7fb5";
  if (["dashboard", "camera", "copy", "recall", "theme", "sync", "image", "video", "select"].includes(name)) return "#4f8f5f";
  if (["contacts", "broadcast", "notifications", "agent", "audio"].includes(name)) return "#e58aa0";
  return "#e08a3c";
}

// Ikon garis normal polos (sama di semua tema), dipakai menu lampiran.
export function iconNormal(name: IconName, cls = ""): string {
  return `<span class="nx-icon set-normal ${cls}" data-icon="${name}" data-icon-set="normal" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false">${glyph(name, "currentColor", 1.9, "round")}</svg></span>`;
}

export function icon(name: IconName, theme: string, cls = ""): string {
  const set: IconSetId = NORMAL_ICONS.has(name) ? "normal" : iconSetForTheme(theme);
  let inner = "";
  if (set === "normal") {
    inner = glyph(name, "currentColor", 1.9, "round");
  } else if (set === "a") {
    const t = aTileFor(name);
    inner = `<path fill="${t.edge}" d="M5 2h14v2h2v14h-2v2H5v-2H3V4h2z"/><path fill="${t.tile}" d="M5.5 3.5h13v1.7h1.7v13h-1.7v1.7h-13v-1.7H3.8v-13h1.7z"/><rect fill="#fff" opacity=".65" x="5" y="5" width="1.6" height="1.6"/><g shape-rendering="crispEdges">${glyph(name, t.glyph, 1.85, "square")}</g>`;
  } else if (set === "b") {
    const id = `nxg${++gradientSeq}`;
    inner = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c3aed" stop-opacity=".55"/><stop offset=".52" stop-color="#0f766e" stop-opacity=".5"/><stop offset="1" stop-color="#be185d" stop-opacity=".5"/></linearGradient></defs><rect x="2.2" y="2.2" width="19.6" height="19.6" rx="5.4" fill="url(#${id})" stroke="rgba(255,255,255,.55)" stroke-width="1"/><path d="M5 6.2c3-1.7 7-2 11-1" stroke="rgba(255,255,255,.5)" stroke-width="1.1" fill="none" stroke-linecap="round"/>${glyph(name, "#ffffff", 1.75, "round")}`;
  } else {
    const c = cColorFor(name);
    inner = `<g transform="translate(.85 .95)" opacity=".28">${glyph(name, "#7a5a3a", 2.25, "round")}</g>${glyph(name, c, 2.15, "round")}`;
  }
  return `<span class="nx-icon set-${set} ${cls}" data-icon="${name}" data-icon-set="${set}" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false">${inner}</svg></span>`;
}
