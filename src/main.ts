import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import "./styles.css";
import iconMahkota from "./assets/icon-mahkota.png";
import iconGerbang from "./assets/icon-gerbang.png";
import iconBulan from "./assets/icon-bulan.png";
import iconSenja from "./assets/icon-senja.png";
import { icon, iconNormal, type IconName } from "./icons";
import type {
  AccountKey,
  AccountRecord,
  AiReplyNotificationPayload,
  DirectUploadAttachment,
  ExportSyncBundleResponse,
  GroupChatMessage,
  GroupChatRecord,
  ImportSyncBundleResponse,
  LanSyncShareInfo,
  ManagerSnapshot,
  ProxyTestResult,
  ScanQrResult,
  WebDavPushResult,
  WebDavTestResult,
} from "./types";

// ---------- local store ----------
type ThemeId = "pixel" | "simpel" | "teal" | "kertas";
type SlotStatus = "tayang" | "terjadwal" | "siap";
interface Slot { id: string; time: string; title: string; status: SlotStatus }
interface SchedMsg { id: string; text: string; time: string; days: number[]; groupId: string; lastSentDate?: string }
interface LocalSummary { id: string; createdAtMs: number; text: string }
interface LocalMedia { id: string; createdAtMs: number; kind: string; name: string; dataUrl: string; mimeType?: string; durationMs?: number; status?: "recalled"; linkedMsgId?: string }
type LangId = "id" | "en" | "zh" | "ja" | "ko" | "ar" | "hi" | "es" | "fr" | "de" | "pt" | "ru";
interface LocalStore {
  ownerName: string;
  theme: ThemeId;
  lang: LangId;
  accent: string;
  bubbleMine: string;
  chatBg: string;
  channels: Record<string, string>;
  lastRead: Record<string, number>;
  lastActivity: Record<string, number>;
  schedule: Record<string, Record<string, Slot[]>>;
  schedMsgs: SchedMsg[];
  notif: { enabled: boolean; tagOnly: boolean; tayang: boolean };
  pinHash: string | null;
  batterySaver: boolean;
  summaries: Record<string, LocalSummary[]>;
  localMedia: Record<string, LocalMedia[]>;
  pins: Record<string, string>;
  reactions: Record<string, Record<string, string>>;
  defaultGroupIds: string[];
  notifiedSlots: Record<string, boolean>;
  tokenAccountKey: string | null;
  fontScale: "kecil" | "sedang" | "besar";
  biometric: boolean;
  wallpaperGlobal: string | null;
  wallpaperRooms: Record<string, string>;
  ownerPhoto: string | null;
  ownerStatus: string;
  ownerStatusKind: "online" | "sibuk" | "tidur" | "custom";
  accountPhotos: Record<string, string>;
  fontFamily: "bawaan" | "serif" | "mono" | "ringkas";
  appIcon: string;
}
const LS_KEY = "nexoratalk.v1";
function loadStore(): LocalStore {
  const base: LocalStore = {
    ownerName: "Paksu",
    theme: "teal",
    lang: "id",
    accent: "auto",
    bubbleMine: "auto",
    chatBg: "auto",
    channels: {},
    lastRead: {},
    lastActivity: {},
    schedule: {},
    schedMsgs: [],
    notif: { enabled: true, tagOnly: false, tayang: true },
    pinHash: null,
    batterySaver: true,
    summaries: {},
    localMedia: {},
    pins: {},
    reactions: {},
    defaultGroupIds: [],
    notifiedSlots: {},
    tokenAccountKey: null,
    fontScale: "sedang",
    biometric: false,
    wallpaperGlobal: null,
    wallpaperRooms: {},
    ownerPhoto: null,
    ownerStatus: "",
    ownerStatusKind: "online",
    accountPhotos: {},
    fontFamily: "bawaan",
    appIcon: "mahkota",
  };
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const merged = { ...base, ...(JSON.parse(raw) as Partial<LocalStore>) };
      const oldTheme = merged.theme as string;
      const themeMap: Record<string, ThemeId> = { biru: "pixel", putih: "kertas", hitam: "simpel", abu: "teal" };
      if (oldTheme in themeMap) merged.theme = themeMap[oldTheme];
      if (!["pixel", "simpel", "teal", "kertas"].includes(merged.theme)) merged.theme = "teal";
      if (!["id", "en", "zh", "ja", "ko", "ar", "hi", "es", "fr", "de", "pt", "ru"].includes(merged.lang)) merged.lang = "id";
      if (!["kecil", "sedang", "besar"].includes(merged.fontScale)) merged.fontScale = "sedang";
      if (!["bawaan", "serif", "mono", "ringkas"].includes(merged.fontFamily)) merged.fontFamily = "bawaan";
      if (!["online", "sibuk", "tidur", "custom"].includes(merged.ownerStatusKind)) merged.ownerStatusKind = "online";
      if (!merged.accountPhotos || typeof merged.accountPhotos !== "object") merged.accountPhotos = {};
      if (typeof merged.ownerStatus !== "string") merged.ownerStatus = "";
      if (typeof merged.appIcon !== "string" || !merged.appIcon) merged.appIcon = "mahkota";
      return merged;
    }
  } catch { /* abaikan */ }
  return base;
}
const store: LocalStore = loadStore();
function saveStore(): boolean {
  try { localStorage.setItem(LS_KEY, JSON.stringify(store)); return true; } catch { return false; }
}

// ---------- i18n (12 bahasa) ----------
const LANGS: { id: LangId; label: string; locale: string }[] = [
  { id: "id", label: "Bahasa Indonesia", locale: "id-ID" },
  { id: "en", label: "English", locale: "en-US" },
  { id: "zh", label: "中文", locale: "zh-CN" },
  { id: "ja", label: "日本語", locale: "ja-JP" },
  { id: "ko", label: "한국어", locale: "ko-KR" },
  { id: "ar", label: "العربية", locale: "ar-SA" },
  { id: "hi", label: "हिन्दी", locale: "hi-IN" },
  { id: "es", label: "Español", locale: "es-ES" },
  { id: "fr", label: "Français", locale: "fr-FR" },
  { id: "de", label: "Deutsch", locale: "de-DE" },
  { id: "pt", label: "Português", locale: "pt-BR" },
  { id: "ru", label: "Русский", locale: "ru-RU" },
];
function localeTag(): string {
  return LANGS.find((l) => l.id === store.lang)?.locale ?? "id-ID";
}
function applyLangDir() {
  const root = document.documentElement;
  root.lang = store.lang;
  root.dir = store.lang === "ar" ? "rtl" : "ltr";
}
// Kamus: kunci = teks Bahasa Indonesia persis seperti tampil di UI.
const STR: Record<string, Partial<Record<LangId, string>>> = {
  "Chat": { en: "Chat", zh: "聊天", ja: "チャット", ko: "채팅", ar: "المحادثة", hi: "चैट", es: "Chat", fr: "Discussion", de: "Chat", pt: "Bate-papo", ru: "Чат" },
  "Dashboard": { en: "Dashboard", zh: "仪表盘", ja: "ダッシュボード", ko: "대시보드", ar: "لوحة المعلومات", hi: "डैशबोर्ड", es: "Panel", fr: "Tableau de bord", de: "Dashboard", pt: "Painel", ru: "Панель" },
  "Anggota": { en: "Members", zh: "成员", ja: "メンバー", ko: "멤버", ar: "الأعضاء", hi: "सदस्य", es: "Miembros", fr: "Membres", de: "Mitglieder", pt: "Membros", ru: "Участники" },
  "Pengaturan": { en: "Settings", zh: "设置", ja: "設定", ko: "설정", ar: "الإعدادات", hi: "सेटिंग्स", es: "Ajustes", fr: "Paramètres", de: "Einstellungen", pt: "Configurações", ru: "Настройки" },
  "Kamu": { en: "You", zh: "你", ja: "あなた", ko: "나", ar: "أنت", hi: "आप", es: "Tú", fr: "Vous", de: "Du", pt: "Você", ru: "Вы" },
  "Ruang Pribadi": { en: "Private Rooms", zh: "私人房间", ja: "プライベートルーム", ko: "개인 룸", ar: "الغرف الخاصة", hi: "निजी कक्ष", es: "Salas privadas", fr: "Salons privés", de: "Private Räume", pt: "Salas privadas", ru: "Личные комнаты" },
  "1-on-1 tiap Muse": { en: "1-on-1 with each Muse", zh: "与每位 Muse 一对一", ja: "各 Muse と 1対1", ko: "각 Muse와 1:1", ar: "فردي مع كل Muse", hi: "हर Muse के साथ 1-ऑन-1", es: "1 a 1 con cada Muse", fr: "En tête-à-tête avec chaque Muse", de: "1-zu-1 mit jedem Muse", pt: "1 a 1 com cada Muse", ru: "Один на один с каждым Muse" },
  "Grup": { en: "Groups", zh: "群组", ja: "グループ", ko: "그룹", ar: "المجموعات", hi: "समूह", es: "Grupos", fr: "Groupes", de: "Gruppen", pt: "Grupos", ru: "Группы" },
  "semua anggota": { en: "all members", zh: "全部成员", ja: "全メンバー", ko: "모든 멤버", ar: "جميع الأعضاء", hi: "सभी सदस्य", es: "todos los miembros", fr: "tous les membres", de: "alle Mitglieder", pt: "todos os membros", ru: "все участники" },
  "＋ Akun": { en: "＋ Account", zh: "＋ 账号", ja: "＋ アカウント", ko: "＋ 계정", ar: "＋ حساب", hi: "＋ खाता", es: "＋ Cuenta", fr: "＋ Compte", de: "＋ Konto", pt: "＋ Conta", ru: "＋ Аккаунт" },
  "＋ Grup": { en: "＋ Group", zh: "＋ 群组", ja: "＋ グループ", ko: "＋ 그룹", ar: "＋ مجموعة", hi: "＋ समूह", es: "＋ Grupo", fr: "＋ Groupe", de: "＋ Gruppe", pt: "＋ Grupo", ru: "＋ Группа" },
  "＋ Slot": { en: "＋ Slot", zh: "＋ 时段", ja: "＋ スロット", ko: "＋ 슬롯", ar: "＋ موعد", hi: "＋ स्लॉट", es: "＋ Horario", fr: "＋ Créneau", de: "＋ Slot", pt: "＋ Horário", ru: "＋ Слот" },
  "＋ Tambah akun Muse": { en: "＋ Add Muse account", zh: "＋ 添加 Muse 账号", ja: "＋ Muse アカウントを追加", ko: "＋ Muse 계정 추가", ar: "＋ إضافة حساب Muse", hi: "＋ Muse खाता जोड़ें", es: "＋ Añadir cuenta Muse", fr: "＋ Ajouter un compte Muse", de: "＋ Muse-Konto hinzufügen", pt: "＋ Adicionar conta Muse", ru: "＋ Добавить аккаунт Muse" },
  "＋ Tambah pesan terjadwal": { en: "＋ Add scheduled message", zh: "＋ 添加定时消息", ja: "＋ 予約メッセージを追加", ko: "＋ 예약 메시지 추가", ar: "＋ إضافة رسالة مجدولة", hi: "＋ निर्धारित संदेश जोड़ें", es: "＋ Añadir mensaje programado", fr: "＋ Ajouter un message programmé", de: "＋ Geplante Nachricht hinzufügen", pt: "＋ Adicionar mensagem agendada", ru: "＋ Добавить запланированное сообщение" },
  "Belum ada akun Muse": { en: "No Muse accounts yet", zh: "还没有 Muse 账号", ja: "Muse アカウントはまだありません", ko: "아직 Muse 계정이 없습니다", ar: "لا توجد حسابات Muse بعد", hi: "अभी कोई Muse खाता नहीं", es: "Aún no hay cuentas Muse", fr: "Aucun compte Muse pour l'instant", de: "Noch keine Muse-Konten", pt: "Ainda sem contas Muse", ru: "Пока нет аккаунтов Muse" },
  "Tambahkan akun Muse pertamamu. Setelah login, akun itu jadi anggota NexoraTalk: punya ruang pribadi 1-on-1 dan ikut semua grup.": { en: "Add your first Muse account. After signing in, it becomes a NexoraTalk member with a private 1-on-1 room and joins every group.", zh: "添加你的第一个 Muse 账号。登录后，它将成为 NexoraTalk 成员，拥有私人一对一房间并加入所有群组。", ja: "最初の Muse アカウントを追加してください。ログインすると NexoraTalk のメンバーになり、プライベートルームを持ち、すべてのグループに参加します。", ko: "첫 Muse 계정을 추가하세요. 로그인하면 NexoraTalk 멤버가 되어 개인 룸을 갖고 모든 그룹에 참여합니다.", ar: "أضف أول حساب Muse لديك. بعد تسجيل الدخول يصبح عضوًا في NexoraTalk وله غرفة خاصة وينضم إلى كل المجموعات.", hi: "अपना पहला Muse खाता जोड़ें। लॉगिन के बाद यह NexoraTalk सदस्य बन जाता है, निजी कक्ष पाता है और सभी समूहों में शामिल होता है।", es: "Añade tu primera cuenta Muse. Al iniciar sesión se convierte en miembro de NexoraTalk, con sala privada 1 a 1 y acceso a todos los grupos.", fr: "Ajoutez votre premier compte Muse. Après connexion, il devient membre NexoraTalk avec un salon privé et rejoint tous les groupes.", de: "Füge dein erstes Muse-Konto hinzu. Nach dem Login wird es NexoraTalk-Mitglied mit privatem Raum und tritt allen Gruppen bei.", pt: "Adicione sua primeira conta Muse. Após entrar, ela vira membro do NexoraTalk, com sala privada e acesso a todos os grupos.", ru: "Добавьте первый аккаунт Muse. После входа он станет участником NexoraTalk с личной комнатой и доступом ко всем группам." },
  "Belum ada grup.": { en: "No groups yet.", zh: "还没有群组。", ja: "グループはまだありません。", ko: "아직 그룹이 없습니다.", ar: "لا توجد مجموعات بعد.", hi: "अभी कोई समूह नहीं।", es: "Aún no hay grupos.", fr: "Aucun groupe pour l'instant.", de: "Noch keine Gruppen.", pt: "Ainda sem grupos.", ru: "Пока нет групп." },
  "Grup akan dibuat otomatis setelah akun pertama ditambahkan.": { en: "Groups are created automatically after the first account is added.", zh: "添加第一个账号后将自动创建群组。", ja: "最初のアカウント追加後にグループが自動作成されます。", ko: "첫 계정을 추가하면 그룹이 자동으로 생성됩니다.", ar: "تُنشأ المجموعات تلقائيًا بعد إضافة الحساب الأول.", hi: "पहला खाता जोड़ने के बाद समूह अपने आप बन जाएंगे।", es: "Los grupos se crean automáticamente al añadir la primera cuenta.", fr: "Les groupes se créent automatiquement après l'ajout du premier compte.", de: "Gruppen werden nach dem ersten Konto automatisch erstellt.", pt: "Os grupos são criados automaticamente após a primeira conta.", ru: "Группы создадутся автоматически после первого аккаунта." },
  "Belum ada grup. Tambah akun Muse dulu ya.": { en: "No groups yet. Add a Muse account first.", zh: "还没有群组。请先添加 Muse 账号。", ja: "グループはまだありません。まず Muse アカウントを追加してください。", ko: "아직 그룹이 없습니다. 먼저 Muse 계정을 추가하세요.", ar: "لا توجد مجموعات بعد. أضف حساب Muse أولًا.", hi: "अभी कोई समूह नहीं। पहले Muse खाता जोड़ें।", es: "Aún no hay grupos. Añade primero una cuenta Muse.", fr: "Aucun groupe. Ajoutez d'abord un compte Muse.", de: "Noch keine Gruppen. Füge zuerst ein Muse-Konto hinzu.", pt: "Ainda sem grupos. Adicione primeiro uma conta Muse.", ru: "Пока нет групп. Сначала добавьте аккаунт Muse." },
  "Online": { en: "Online", zh: "在线", ja: "オンライン", ko: "온라인", ar: "متصل", hi: "ऑनलाइन", es: "En línea", fr: "En ligne", de: "Online", pt: "Online", ru: "В сети" },
  "Belum login": { en: "Not signed in", zh: "未登录", ja: "未ログイン", ko: "로그인 안 됨", ar: "غير مسجل", hi: "लॉगिन नहीं", es: "Sin iniciar sesión", fr: "Non connecté", de: "Nicht angemeldet", pt: "Não conectado", ru: "Не выполнен вход" },
  "Belum login · ketuk untuk masuk": { en: "Not signed in · tap to sign in", zh: "未登录 · 点击登录", ja: "未ログイン · タップしてログイン", ko: "로그인 안 됨 · 눌러서 로그인", ar: "غير مسجل · اضغط للدخول", hi: "लॉगिन नहीं · प्रवेश के लिए टैप करें", es: "Sin sesión · toca para entrar", fr: "Non connecté · touchez pour vous connecter", de: "Nicht angemeldet · zum Anmelden tippen", pt: "Não conectado · toque para entrar", ru: "Не выполнен вход · нажмите, чтобы войти" },
  "Memeriksa sesi… · ketuk untuk chat": { en: "Checking session… · tap to chat", zh: "正在检查会话… · 点击聊天", ja: "セッション確認中… · タップしてチャット", ko: "세션 확인 중… · 눌러서 채팅", ar: "جارٍ فحص الجلسة… · اضغط للمحادثة", hi: "सत्र जाँच रहे हैं… · चैट के लिए टैप करें", es: "Comprobando sesión… · toca para chatear", fr: "Vérification de la session… · touchez pour discuter", de: "Sitzung wird geprüft… · zum Chatten tippen", pt: "Verificando sessão… · toque para conversar", ru: "Проверка сессии… · нажмите, чтобы писать" },
  "Online · ketuk untuk chat": { en: "Online · tap to chat", zh: "在线 · 点击聊天", ja: "オンライン · タップしてチャット", ko: "온라인 · 눌러서 채팅", ar: "متصل · اضغط للمحادثة", hi: "ऑनलाइन · चैट के लिए टैप करें", es: "En línea · toca para chatear", fr: "En ligne · touchez pour discuter", de: "Online · zum Chatten tippen", pt: "Online · toque para conversar", ru: "В сети · нажмите, чтобы писать" },
  "baru saja": { en: "just now", zh: "刚刚", ja: "たった今", ko: "방금", ar: "الآن", hi: "अभी-अभी", es: "ahora mismo", fr: "à l'instant", de: "gerade eben", pt: "agora mesmo", ru: "только что" },
  "menit lalu": { en: "min ago", zh: "分钟前", ja: "分前", ko: "분 전", ar: "دقيقة مضت", hi: "मिनट पहले", es: "min atrás", fr: "min", de: "Min. her", pt: "min atrás", ru: "мин назад" },
  "jam lalu": { en: "h ago", zh: "小时前", ja: "時間前", ko: "시간 전", ar: "ساعة مضت", hi: "घंटे पहले", es: "h atrás", fr: "h", de: "Std. her", pt: "h atrás", ru: "ч назад" },
  "hari lalu": { en: "d ago", zh: "天前", ja: "日前", ko: "일 전", ar: "يوم مضى", hi: "दिन पहले", es: "d atrás", fr: "j", de: "Tage her", pt: "d atrás", ru: "д назад" },
  "terakhir": { en: "last seen", zh: "上次活跃", ja: "最終アクティブ", ko: "마지막 활동", ar: "آخر نشاط", hi: "अंतिम सक्रिय", es: "última vez", fr: "vu", de: "zuletzt", pt: "visto por último", ru: "был(а)" },
  "ketuk untuk chat": { en: "tap to chat", zh: "点击聊天", ja: "タップしてチャット", ko: "눌러서 채팅", ar: "اضغط للمحادثة", hi: "चैट के लिए टैप करें", es: "toca para chatear", fr: "touchez pour discuter", de: "zum Chatten tippen", pt: "toque para conversar", ru: "нажмите, чтобы писать" },
  "sedang mengetik...": { en: "is typing...", zh: "正在输入…", ja: "入力中…", ko: "입력 중…", ar: "يكتب الآن…", hi: "टाइप कर रहे हैं…", es: "está escribiendo...", fr: "écrit...", de: "schreibt...", pt: "digitando...", ru: "печатает..." },
  "Ketik pesan...": { en: "Type a message...", zh: "输入消息…", ja: "メッセージを入力…", ko: "메시지 입력…", ar: "اكتب رسالة…", hi: "संदेश लिखें…", es: "Escribe un mensaje...", fr: "Écrivez un message...", de: "Nachricht schreiben...", pt: "Digite uma mensagem...", ru: "Введите сообщение..." },
  "Ketik pesan... (@ untuk tag)": { en: "Type a message... (@ to mention)", zh: "输入消息…（@ 提及）", ja: "メッセージを入力…（@でメンション）", ko: "메시지 입력… (@ 멘션)", ar: "اكتب رسالة… (@ للإشارة)", hi: "संदेश लिखें… (@ टैग)", es: "Escribe un mensaje... (@ para mencionar)", fr: "Écrivez un message... (@ pour mentionner)", de: "Nachricht schreiben... (@ zum Markieren)", pt: "Digite uma mensagem... (@ para mencionar)", ru: "Введите сообщение... (@ — упомянуть)" },
  "✨ Ringkas": { en: "✨ Summarize", zh: "✨ 总结", ja: "✨ 要約", ko: "✨ 요약", ar: "✨ ملخص", hi: "✨ सारांश", es: "✨ Resumir", fr: "✨ Résumer", de: "✨ Zusammenfassen", pt: "✨ Resumir", ru: "✨ Кратко" },
  "Absen": { en: "Check-in", zh: "签到", ja: "出席確認", ko: "출석", ar: "تسجيل الحضور", hi: "उपस्थिति", es: "Asistencia", fr: "Appel", de: "Anwesenheit", pt: "Presença", ru: "Перекличка" },
  "Jadwal hari ini": { en: "Today's schedule", zh: "今日日程", ja: "今日の予定", ko: "오늘 일정", ar: "جدول اليوم", hi: "आज का कार्यक्रम", es: "Horario de hoy", fr: "Programme du jour", de: "Heutiger Zeitplan", pt: "Agenda de hoje", ru: "Расписание на сегодня" },
  "Status upload": { en: "Upload status", zh: "上传状态", ja: "アップロード状況", ko: "업로드 상태", ar: "حالة الرفع", hi: "अपलोड स्थिति", es: "Estado de subida", fr: "État des envois", de: "Upload-Status", pt: "Status de envio", ru: "Статус загрузок" },
  "Ringkasan": { en: "Summary", zh: "总结", ja: "要約", ko: "요약", ar: "ملخص", hi: "सारांश", es: "Resumen", fr: "Résumé", de: "Zusammenfassung", pt: "Resumo", ru: "Сводка" },
  "Minta ringkasan ke Muse": { en: "Ask Muse for a summary", zh: "让 Muse 总结", ja: "Muse に要約を依頼", ko: "Muse에게 요약 요청", ar: "اطلب ملخصًا من Muse", hi: "Muse से सारांश माँगें", es: "Pedir resumen a Muse", fr: "Demander un résumé à Muse", de: "Muse um Zusammenfassung bitten", pt: "Pedir resumo ao Muse", ru: "Попросить сводку у Muse" },
  "Minta jadwal ke Muse": { en: "Ask Muse for the schedule", zh: "让 Muse 提供日程", ja: "Muse に予定を依頼", ko: "Muse에게 일정 요청", ar: "اطلب الجدول من Muse", hi: "Muse से कार्यक्रम माँगें", es: "Pedir horario a Muse", fr: "Demander le programme à Muse", de: "Muse um Zeitplan bitten", pt: "Pedir agenda ao Muse", ru: "Попросить расписание у Muse" },
  "Cari pesan di ruang ini…": { en: "Search messages in this room…", zh: "搜索此房间的消息…", ja: "このルームのメッセージを検索…", ko: "이 룸에서 메시지 검색…", ar: "ابحث في رسائل هذه الغرفة…", hi: "इस कक्ष में संदेश खोजें…", es: "Buscar mensajes en esta sala…", fr: "Rechercher dans ce salon…", de: "Nachrichten in diesem Raum suchen…", pt: "Buscar mensagens nesta sala…", ru: "Поиск сообщений в этой комнате…" },
  "Tidak ada pesan yang cocok.": { en: "No matching messages.", zh: "没有匹配的消息。", ja: "一致するメッセージはありません。", ko: "일치하는 메시지가 없습니다.", ar: "لا توجد رسائل مطابقة.", hi: "कोई मेल खाता संदेश नहीं।", es: "Sin mensajes coincidentes.", fr: "Aucun message correspondant.", de: "Keine übereinstimmenden Nachrichten.", pt: "Nenhuma mensagem correspondente.", ru: "Совпадающих сообщений нет." },
  "Belum ada pesan. Kirim pesan pertamamu.": { en: "No messages yet. Send your first one.", zh: "还没有消息。发送你的第一条吧。", ja: "メッセージはまだありません。最初のメッセージを送りましょう。", ko: "아직 메시지가 없습니다. 첫 메시지를 보내세요.", ar: "لا رسائل بعد. أرسل أول رسالة.", hi: "अभी कोई संदेश नहीं। अपना पहला भेजें।", es: "Aún no hay mensajes. Envía el primero.", fr: "Aucun message. Envoyez le premier.", de: "Noch keine Nachrichten. Sende die erste.", pt: "Ainda sem mensagens. Envie a primeira.", ru: "Сообщений пока нет. Отправьте первое." },
  "↩ Balas": { en: "↩ Reply", zh: "↩ 回复", ja: "↩ 返信", ko: "↩ 답장", ar: "↩ رد", hi: "↩ जवाब", es: "↩ Responder", fr: "↩ Répondre", de: "↩ Antworten", pt: "↩ Responder", ru: "↩ Ответить" },
  "Reaksi": { en: "React", zh: "回应", ja: "リアクション", ko: "반응", ar: "تفاعل", hi: "प्रतिक्रिया", es: "Reaccionar", fr: "Réagir", de: "Reagieren", pt: "Reagir", ru: "Реакция" },
  "📋 Salin teks": { en: "📋 Copy text", zh: "📋 复制文本", ja: "📋 テキストをコピー", ko: "📋 텍스트 복사", ar: "📋 نسخ النص", hi: "📋 पाठ कॉपी करें", es: "📋 Copiar texto", fr: "📋 Copier le texte", de: "📋 Text kopieren", pt: "📋 Copiar texto", ru: "📋 Копировать текст" },
  "Sematkan": { en: "Pin", zh: "置顶", ja: "ピン留め", ko: "고정", ar: "تثبيت", hi: "पिन करें", es: "Fijar", fr: "Épingler", de: "Anheften", pt: "Fixar", ru: "Закрепить" },
  "Lepas sematan": { en: "Unpin", zh: "取消置顶", ja: "ピン解除", ko: "고정 해제", ar: "إلغاء التثبيت", hi: "पिन हटाएँ", es: "Desfijar", fr: "Désépingler", de: "Lösen", pt: "Desafixar", ru: "Открепить" },
  "🧹 Kosongkan pesan": { en: "🧹 Clear messages", zh: "🧹 清空消息", ja: "🧹 メッセージを消去", ko: "🧹 메시지 비우기", ar: "🧹 مسح الرسائل", hi: "🧹 संदेश साफ़ करें", es: "🧹 Borrar mensajes", fr: "🧹 Effacer les messages", de: "🧹 Nachrichten leeren", pt: "🧹 Limpar mensagens", ru: "🧹 Очистить сообщения" },
  "📷 Foto / video": { en: "📷 Photo / video", zh: "📷 照片 / 视频", ja: "📷 写真 / 動画", ko: "📷 사진 / 동영상", ar: "📷 صورة / فيديو", hi: "📷 फोटो / वीडियो", es: "📷 Foto / video", fr: "📷 Photo / vidéo", de: "📷 Foto / Video", pt: "📷 Foto / vídeo", ru: "📷 Фото / видео" },
  "📎 Dokumen (PDF, teks)": { en: "📎 Document (PDF, text)", zh: "📎 文档（PDF、文本）", ja: "📎 ドキュメント（PDF、テキスト）", ko: "📎 문서 (PDF, 텍스트)", ar: "📎 مستند (PDF، نص)", hi: "📎 दस्तावेज़ (PDF, पाठ)", es: "📎 Documento (PDF, texto)", fr: "📎 Document (PDF, texte)", de: "📎 Dokument (PDF, Text)", pt: "📎 Documento (PDF, texto)", ru: "📎 Документ (PDF, текст)" },
  "📣 Kirim pengumuman": { en: "📣 Send announcement", zh: "📣 发送公告", ja: "📣 お知らせを送信", ko: "📣 공지 보내기", ar: "📣 إرسال إعلان", hi: "📣 घोषणा भेजें", es: "📣 Enviar anuncio", fr: "📣 Envoyer une annonce", de: "📣 Ankündigung senden", pt: "📣 Enviar anúncio", ru: "📣 Отправить объявление" },
  "Isi pengumuman": { en: "Announcement text", zh: "公告内容", ja: "お知らせの内容", ko: "공지 내용", ar: "نص الإعلان", hi: "घोषणा का पाठ", es: "Texto del anuncio", fr: "Texte de l'annonce", de: "Text der Ankündigung", pt: "Texto do anúncio", ru: "Текст объявления" },
  "mis. @all Absen pagi ini": { en: "e.g. @all Morning check-in", zh: "例：@all 早上签到", ja: "例：@all 朝の出席確認", ko: "예: @all 아침 출석", ar: "مثال: @all حضور الصباح", hi: "उदा. @all सुबह की उपस्थिति", es: "ej. @all Asistencia de la mañana", fr: "ex. @all Appel du matin", de: "z. B. @all Morgendliche Anwesenheit", pt: "ex. @all Presença da manhã", ru: "напр. @all Утренняя перекличка" },
  "Pesan dikirim ke grup NexoraTalk dengan tag @all — semua akun Muse diminta menjawab.": { en: "The message goes to the NexoraTalk group tagged @all — every Muse account is asked to reply.", zh: "消息将发送到 NexoraTalk 群组并标记 @all — 所有 Muse 账号都会被要求回复。", ja: "メッセージは @all タグ付きで NexoraTalk グループに送信され、全 Muse アカウントに返信が求められます。", ko: "메시지는 @all 태그와 함께 NexoraTalk 그룹으로 전송되며 모든 Muse 계정에 답장이 요청됩니다.", ar: "تُرسل الرسالة إلى مجموعة NexoraTalk مع إشارة @all — يُطلب من كل حسابات Muse الرد.", hi: "संदेश @all टैग के साथ NexoraTalk समूह में जाता है — सभी Muse खातों से जवाब माँगा जाता है।", es: "El mensaje va al grupo NexoraTalk con @all: se pide respuesta a todas las cuentas Muse.", fr: "Le message part dans le groupe NexoraTalk avec @all : tous les comptes Muse sont invités à répondre.", de: "Die Nachricht geht mit @all in die NexoraTalk-Gruppe — alle Muse-Konten werden um Antwort gebeten.", pt: "A mensagem vai ao grupo NexoraTalk com @all — todas as contas Muse são chamadas a responder.", ru: "Сообщение уходит в группу NexoraTalk с @all — ответ запрашивается у всех аккаунтов Muse." },
  "Tulis isi pengumumannya dulu ya.": { en: "Write the announcement first.", zh: "请先填写公告内容。", ja: "まずお知らせの内容を書いてください。", ko: "먼저 공지 내용을 입력하세요.", ar: "اكتب نص الإعلان أولًا.", hi: "पहले घोषणा का पाठ लिखें।", es: "Escribe primero el anuncio.", fr: "Écrivez d'abord l'annonce.", de: "Schreibe zuerst die Ankündigung.", pt: "Escreva primeiro o anúncio.", ru: "Сначала напишите объявление." },
  "Grup belum tersedia. Tambahkan akun dulu.": { en: "Group not available yet. Add an account first.", zh: "群组尚不可用。请先添加账号。", ja: "グループはまだ利用できません。まずアカウントを追加してください。", ko: "그룹을 아직 사용할 수 없습니다. 먼저 계정을 추가하세요.", ar: "المجموعة غير متاحة بعد. أضف حسابًا أولًا.", hi: "समूह अभी उपलब्ध नहीं। पहले खाता जोड़ें।", es: "El grupo aún no está disponible. Añade una cuenta primero.", fr: "Groupe pas encore disponible. Ajoutez d'abord un compte.", de: "Gruppe noch nicht verfügbar. Füge zuerst ein Konto hinzu.", pt: "Grupo ainda indisponível. Adicione uma conta primeiro.", ru: "Группа пока недоступна. Сначала добавьте аккаунт." },
  "Menunggu persetujuanmu.": { en: "Waiting for your approval.", zh: "等待你的批准。", ja: "あなたの承認待ちです。", ko: "승인을 기다리는 중입니다.", ar: "بانتظار موافقتك.", hi: "आपकी स्वीकृति की प्रतीक्षा है।", es: "Esperando tu aprobación.", fr: "En attente de votre approbation.", de: "Wartet auf deine Freigabe.", pt: "Aguardando sua aprovação.", ru: "Ожидает вашего одобрения." },
  "Setujui": { en: "Approve", zh: "批准", ja: "承認", ko: "승인", ar: "موافقة", hi: "स्वीकृत करें", es: "Aprobar", fr: "Approuver", de: "Freigeben", pt: "Aprovar", ru: "Одобрить" },
  "Tolak": { en: "Reject", zh: "拒绝", ja: "却下", ko: "거절", ar: "رفض", hi: "अस्वीकार करें", es: "Rechazar", fr: "Refuser", de: "Ablehnen", pt: "Recusar", ru: "Отклонить" },
  "Coba lagi": { en: "Retry", zh: "重试", ja: "再試行", ko: "다시 시도", ar: "إعادة المحاولة", hi: "पुनः प्रयास करें", es: "Reintentar", fr: "Réessayer", de: "Erneut versuchen", pt: "Tentar de novo", ru: "Повторить" },
  "Sesi akun habis — login ulang untuk melanjutkan.": { en: "Session expired — sign in again to continue.", zh: "会话已过期 — 请重新登录以继续。", ja: "セッションが切れました。再ログインしてください。", ko: "세션이 만료되었습니다. 다시 로그인하세요.", ar: "انتهت الجلسة — سجل الدخول مجددًا للمتابعة.", hi: "सत्र समाप्त — जारी रखने के लिए फिर लॉगिन करें।", es: "Sesión caducada: inicia sesión de nuevo.", fr: "Session expirée : reconnectez-vous.", de: "Sitzung abgelaufen — bitte erneut anmelden.", pt: "Sessão expirada — entre novamente.", ru: "Сессия истекла — войдите снова." },
  "Akun ini belum login, jadi chat langsung belum bisa jalan.": { en: "This account is not signed in yet, so direct chat cannot run.", zh: "此账号尚未登录，无法使用直接聊天。", ja: "このアカウントは未ログインのため、直接チャットは使えません。", ko: "이 계정은 로그인되지 않아 직접 채팅을 사용할 수 없습니다.", ar: "هذا الحساب غير مسجل بعد، لذا لا تعمل المحادثة المباشرة.", hi: "यह खाता लॉगिन नहीं है, इसलिए सीधी चैट नहीं चल सकती।", es: "Esta cuenta aún no ha iniciado sesión; el chat directo no puede funcionar.", fr: "Ce compte n'est pas connecté : le chat direct est impossible.", de: "Dieses Konto ist nicht angemeldet, Direktchat ist nicht möglich.", pt: "Esta conta ainda não entrou; o chat direto não funciona.", ru: "Этот аккаунт не вошёл в систему, прямой чат недоступен." },
  "🌐 Buka halaman login": { en: "🌐 Open sign-in page", zh: "🌐 打开登录页", ja: "🌐 ログインページを開く", ko: "🌐 로그인 페이지 열기", ar: "🌐 فتح صفحة الدخول", hi: "🌐 लॉगिन पृष्ठ खोलें", es: "🌐 Abrir página de acceso", fr: "🌐 Ouvrir la page de connexion", de: "🌐 Anmeldeseite öffnen", pt: "🌐 Abrir página de login", ru: "🌐 Открыть страницу входа" },
  "Buka halaman login": { en: "Open sign-in page", zh: "打开登录页", ja: "ログインページを開く", ko: "로그인 페이지 열기", ar: "فتح صفحة الدخول", hi: "लॉगिन पृष्ठ खोलें", es: "Abrir página de acceso", fr: "Ouvrir la page de connexion", de: "Anmeldeseite öffnen", pt: "Abrir página de login", ru: "Открыть страницу входа" },
  "Membuka halaman login akun…": { en: "Opening the account sign-in page…", zh: "正在打开账号登录页…", ja: "アカウントのログインページを開いています…", ko: "계정 로그인 페이지를 여는 중…", ar: "جارٍ فتح صفحة دخول الحساب…", hi: "खाता लॉगिन पृष्ठ खोल रहे हैं…", es: "Abriendo la página de acceso…", fr: "Ouverture de la page de connexion…", de: "Anmeldeseite wird geöffnet…", pt: "Abrindo a página de login…", ru: "Открывается страница входа…" },
  "Aktifkan mode langsung": { en: "Enable direct mode", zh: "启用直接模式", ja: "ダイレクトモードを有効化", ko: "직접 모드 활성화", ar: "تفعيل الوضع المباشر", hi: "सीधा मोड चालू करें", es: "Activar modo directo", fr: "Activer le mode direct", de: "Direktmodus aktivieren", pt: "Ativar modo direto", ru: "Включить прямой режим" },
  "Mode langsung aktif.": { en: "Direct mode is on.", zh: "直接模式已启用。", ja: "ダイレクトモードが有効です。", ko: "직접 모드가 켜졌습니다.", ar: "الوضع المباشر مفعّل.", hi: "सीधा मोड चालू है।", es: "Modo directo activado.", fr: "Mode direct activé.", de: "Direktmodus aktiv.", pt: "Modo direto ativo.", ru: "Прямой режим включён." },
  "Mode langsung belum aktif untuk akun ini.": { en: "Direct mode is not active for this account yet.", zh: "此账号尚未启用直接模式。", ja: "このアカウントではダイレクトモードが未有効です。", ko: "이 계정에는 직접 모드가 아직 활성화되지 않았습니다.", ar: "الوضع المباشر غير مفعّل لهذا الحساب بعد.", hi: "इस खाते के लिए सीधा मोड अभी चालू नहीं है।", es: "El modo directo aún no está activo en esta cuenta.", fr: "Le mode direct n'est pas encore actif pour ce compte.", de: "Direktmodus ist für dieses Konto noch nicht aktiv.", pt: "O modo direto ainda não está ativo nesta conta.", ru: "Прямой режим для этого аккаунта пока не активен." },
  "Hari ini": { en: "Today", zh: "今天", ja: "今日", ko: "오늘", ar: "اليوم", hi: "आज", es: "Hoy", fr: "Aujourd'hui", de: "Heute", pt: "Hoje", ru: "Сегодня" },
  "Besok": { en: "Tomorrow", zh: "明天", ja: "明日", ko: "내일", ar: "غدًا", hi: "कल", es: "Mañana", fr: "Demain", de: "Morgen", pt: "Amanhã", ru: "Завтра" },
  "hari ini": { en: "today", zh: "今天", ja: "今日", ko: "오늘", ar: "اليوم", hi: "आज", es: "hoy", fr: "aujourd'hui", de: "heute", pt: "hoje", ru: "сегодня" },
  "besok": { en: "tomorrow", zh: "明天", ja: "明日", ko: "내일", ar: "غدًا", hi: "कल", es: "mañana", fr: "demain", de: "morgen", pt: "amanhã", ru: "завтра" },
  "Tayang": { en: "Published", zh: "已发布", ja: "公開済み", ko: "게시됨", ar: "نُشر", hi: "प्रकाशित", es: "Publicado", fr: "Publié", de: "Veröffentlicht", pt: "Publicado", ru: "Опубликовано" },
  "Terjadwal": { en: "Scheduled", zh: "已排期", ja: "予定済み", ko: "예정됨", ar: "مجدول", hi: "निर्धारित", es: "Programado", fr: "Programmé", de: "Geplant", pt: "Agendado", ru: "Запланировано" },
  "Siap": { en: "Ready", zh: "就绪", ja: "準備完了", ko: "준비됨", ar: "جاهز", hi: "तैयार", es: "Listo", fr: "Prêt", de: "Bereit", pt: "Pronto", ru: "Готово" },
  "● Tayang": { en: "● Published", zh: "● 已发布", ja: "● 公開済み", ko: "● 게시됨", ar: "● نُشر", hi: "● प्रकाशित", es: "● Publicado", fr: "● Publié", de: "● Veröffentlicht", pt: "● Publicado", ru: "● Опубликовано" },
  "◷ Terjadwal": { en: "◷ Scheduled", zh: "◷ 已排期", ja: "◷ 予定済み", ko: "◷ 예정됨", ar: "◷ مجدول", hi: "◷ निर्धारित", es: "◷ Programado", fr: "◷ Programmé", de: "◷ Geplant", pt: "◷ Agendado", ru: "◷ Запланировано" },
  "Ketuk untuk ganti status": { en: "Tap to change status", zh: "点击更改状态", ja: "タップしてステータス変更", ko: "눌러서 상태 변경", ar: "اضغط لتغيير الحالة", hi: "स्थिति बदलने के लिए टैप करें", es: "Toca para cambiar el estado", fr: "Touchez pour changer le statut", de: "Zum Ändern des Status tippen", pt: "Toque para mudar o status", ru: "Нажмите, чтобы изменить статус" },
  "Slot akan terisi otomatis oleh akun Muse pemilik channel ini": { en: "Slots fill automatically from the Muse account that owns this channel", zh: "时段将由拥有此频道的 Muse 账号自动填充", ja: "スロットはこのチャンネルの Muse アカウントにより自動で埋まります", ko: "슬롯은 이 채널의 Muse 계정이 자동으로 채웁니다", ar: "تُملأ المواعيد تلقائيًا من حساب Muse صاحب هذه القناة", hi: "स्लॉट इस चैनल के Muse खाते द्वारा अपने आप भरते हैं", es: "Los horarios se llenan automáticamente desde la cuenta Muse dueña del canal", fr: "Les créneaux se remplissent automatiquement depuis le compte Muse du canal", de: "Slots werden automatisch vom Muse-Konto dieses Kanals gefüllt", pt: "Os horários são preenchidos automaticamente pela conta Muse do canal", ru: "Слоты заполняются автоматически аккаунтом Muse этого канала" },
  "Diperbarui otomatis tiap ~30 menit · Ketuk label status untuk mengubahnya (Terjadwal → Siap → Tayang) · Jadwal dikelola di aplikasi ini.": { en: "Auto-updates every ~30 minutes · Tap a status label to change it (Scheduled → Ready → Published) · Schedules are managed in this app.", zh: "每约30分钟自动更新 · 点击状态标签可更改（已排期 → 就绪 → 已发布）· 日程在此应用中管理。", ja: "約30分ごとに自動更新 · ステータスラベルをタップで変更（予定済み → 準備完了 → 公開済み）· 予定はこのアプリで管理します。", ko: "약 30분마다 자동 업데이트 · 상태 라벨을 눌러 변경 (예정됨 → 준비됨 → 게시됨) · 일정은 이 앱에서 관리합니다.", ar: "يُحدّث تلقائيًا كل ~30 دقيقة · اضغط على حالة لتغييرها (مجدول ← جاهز ← نُشر) · تُدار الجداول في هذا التطبيق.", hi: "हर ~30 मिनट में ऑटो-अपडेट · स्थिति बदलने के लिए लेबल टैप करें (निर्धारित → तैयार → प्रकाशित) · कार्यक्रम इस ऐप में प्रबंधित होते हैं।", es: "Se actualiza cada ~30 minutos · Toca una etiqueta para cambiarla (Programado → Listo → Publicado) · Los horarios se gestionan en esta app.", fr: "Mise à jour auto toutes les ~30 min · Touchez un statut pour le changer (Programmé → Prêt → Publié) · Les programmes se gèrent dans cette app.", de: "Aktualisiert alle ~30 Minuten · Statuslabel antippen zum Ändern (Geplant → Bereit → Veröffentlicht) · Zeitpläne werden in dieser App verwaltet.", pt: "Atualiza a cada ~30 minutos · Toque num status para mudar (Agendado → Pronto → Publicado) · As agendas são geridas neste app.", ru: "Автообновление каждые ~30 минут · Нажмите на статус, чтобы изменить (Запланировано → Готово → Опубликовано) · Расписание ведётся в этом приложении." },
  "Belum ada akun Muse. Tambahkan akun dulu untuk melihat jadwal upload.": { en: "No Muse accounts yet. Add one to see upload schedules.", zh: "还没有 Muse 账号。添加后即可查看上传日程。", ja: "Muse アカウントはまだありません。追加するとアップロード予定が見られます。", ko: "아직 Muse 계정이 없습니다. 추가하면 업로드 일정을 볼 수 있습니다.", ar: "لا توجد حسابات Muse بعد. أضف حسابًا لرؤية جداول الرفع.", hi: "अभी कोई Muse खाता नहीं। अपलोड कार्यक्रम देखने के लिए जोड़ें।", es: "Aún no hay cuentas Muse. Añade una para ver los horarios de subida.", fr: "Aucun compte Muse. Ajoutez-en un pour voir les programmes d'envoi.", de: "Noch keine Muse-Konten. Füge eines hinzu, um Upload-Zeitpläne zu sehen.", pt: "Ainda sem contas Muse. Adicione uma para ver as agendas de envio.", ru: "Пока нет аккаунтов Muse. Добавьте, чтобы видеть расписание загрузок." },
  "Belum ada slot. Ketuk ＋ Slot untuk menambah jadwal.": { en: "No slots yet. Tap ＋ Slot to add a schedule.", zh: "还没有时段。点击 ＋ 时段 添加日程。", ja: "スロットはまだありません。＋ スロット で予定を追加してください。", ko: "아직 슬롯이 없습니다. ＋ 슬롯을 눌러 일정을 추가하세요.", ar: "لا مواعيد بعد. اضغط ＋ موعد لإضافة جدول.", hi: "अभी कोई स्लॉट नहीं। कार्यक्रम जोड़ने के लिए ＋ स्लॉट टैप करें।", es: "Aún no hay horarios. Toca ＋ Horario para añadir.", fr: "Aucun créneau. Touchez ＋ Créneau pour ajouter.", de: "Noch keine Slots. Tippe auf ＋ Slot.", pt: "Ainda sem horários. Toque em ＋ Horário.", ru: "Слотов пока нет. Нажмите ＋ Слот, чтобы добавить." },
  "Jam": { en: "Time", zh: "时间", ja: "時刻", ko: "시간", ar: "الوقت", hi: "समय", es: "Hora", fr: "Heure", de: "Uhrzeit", pt: "Hora", ru: "Время" },
  "Judul video": { en: "Video title", zh: "视频标题", ja: "動画タイトル", ko: "동영상 제목", ar: "عنوان الفيديو", hi: "वीडियो शीर्षक", es: "Título del video", fr: "Titre de la vidéo", de: "Videotitel", pt: "Título do vídeo", ru: "Название видео" },
  "Status": { en: "Status", zh: "状态", ja: "ステータス", ko: "상태", ar: "الحالة", hi: "स्थिति", es: "Estado", fr: "Statut", de: "Status", pt: "Status", ru: "Статус" },
  "Simpan slot": { en: "Save slot", zh: "保存时段", ja: "スロットを保存", ko: "슬롯 저장", ar: "حفظ الموعد", hi: "स्लॉट सहेजें", es: "Guardar horario", fr: "Enregistrer le créneau", de: "Slot speichern", pt: "Salvar horário", ru: "Сохранить слот" },
  "Hapus slot": { en: "Delete slot", zh: "删除时段", ja: "スロットを削除", ko: "슬롯 삭제", ar: "حذف الموعد", hi: "स्लॉट हटाएँ", es: "Eliminar horario", fr: "Supprimer le créneau", de: "Slot löschen", pt: "Excluir horário", ru: "Удалить слот" },
  "Ketuk kontak untuk lihat profil & channel. Online = aktif dalam 20 menit terakhir.": { en: "Tap a contact to see their profile & channel. Online = active in the last 20 minutes.", zh: "点击联系人查看资料与频道。在线 = 最近20分钟内活跃。", ja: "連絡先をタップでプロフィールとチャンネル表示。オンライン = 過去20分以内にアクティブ。", ko: "연락처를 눌러 프로필과 채널을 보세요. 온라인 = 최근 20분 내 활동.", ar: "اضغط على جهة اتصال لرؤية ملفها وقناتها. متصل = نشط خلال آخر 20 دقيقة.", hi: "प्रोफ़ाइल और चैनल देखने के लिए संपर्क टैप करें। ऑनलाइन = पिछले 20 मिनट में सक्रिय।", es: "Toca un contacto para ver su perfil y canal. En línea = activo en los últimos 20 minutos.", fr: "Touchez un contact pour voir son profil et sa chaîne. En ligne = actif ces 20 dernières minutes.", de: "Tippe auf einen Kontakt für Profil & Kanal. Online = in den letzten 20 Minuten aktiv.", pt: "Toque num contato para ver perfil e canal. Online = ativo nos últimos 20 minutos.", ru: "Нажмите на контакт, чтобы увидеть профиль и канал. В сети = активен за последние 20 минут." },
  "OWNER": { en: "OWNER", zh: "所有者", ja: "オーナー", ko: "소유자", ar: "المالك", hi: "मालिक", es: "PROPIETARIO", fr: "PROPRIÉTAIRE", de: "INHABER", pt: "DONO", ru: "ВЛАДЕЛЕЦ" },
  "Chat pribadi": { en: "Private chat", zh: "私聊", ja: "プライベートチャット", ko: "개인 채팅", ar: "محادثة خاصة", hi: "निजी चैट", es: "Chat privado", fr: "Discussion privée", de: "Privater Chat", pt: "Bate-papo privado", ru: "Личный чат" },
  "💬 Chat pribadi": { en: "💬 Private chat", zh: "💬 私聊", ja: "💬 プライベートチャット", ko: "💬 개인 채팅", ar: "💬 محادثة خاصة", hi: "💬 निजी चैट", es: "💬 Chat privado", fr: "💬 Discussion privée", de: "💬 Privater Chat", pt: "💬 Bate-papo privado", ru: "💬 Личный чат" },
  "Halaman login": { en: "Sign-in page", zh: "登录页", ja: "ログインページ", ko: "로그인 페이지", ar: "صفحة الدخول", hi: "लॉगिन पृष्ठ", es: "Página de acceso", fr: "Page de connexion", de: "Anmeldeseite", pt: "Página de login", ru: "Страница входа" },
  "Impor token": { en: "Import token", zh: "导入令牌", ja: "トークンをインポート", ko: "토큰 가져오기", ar: "استيراد الرمز", hi: "टोकन आयात करें", es: "Importar token", fr: "Importer le jeton", de: "Token importieren", pt: "Importar token", ru: "Импорт токена" },
  "Ganti nama": { en: "Rename", zh: "重命名", ja: "名前を変更", ko: "이름 변경", ar: "إعادة تسمية", hi: "नाम बदलें", es: "Renombrar", fr: "Renommer", de: "Umbenennen", pt: "Renomear", ru: "Переименовать" },
  "✏️ Ganti nama": { en: "✏️ Rename", zh: "✏️ 重命名", ja: "✏️ 名前を変更", ko: "✏️ 이름 변경", ar: "✏️ إعادة تسمية", hi: "✏️ नाम बदलें", es: "✏️ Renombrar", fr: "✏️ Renommer", de: "✏️ Umbenennen", pt: "✏️ Renomear", ru: "✏️ Переименовать" },
  "Hapus akun": { en: "Delete account", zh: "删除账号", ja: "アカウントを削除", ko: "계정 삭제", ar: "حذف الحساب", hi: "खाता हटाएँ", es: "Eliminar cuenta", fr: "Supprimer le compte", de: "Konto löschen", pt: "Excluir conta", ru: "Удалить аккаунт" },
  "🗑️ Hapus akun": { en: "🗑️ Delete account", zh: "🗑️ 删除账号", ja: "🗑️ アカウントを削除", ko: "🗑️ 계정 삭제", ar: "🗑️ حذف الحساب", hi: "🗑️ खाता हटाएँ", es: "🗑️ Eliminar cuenta", fr: "🗑️ Supprimer le compte", de: "🗑️ Konto löschen", pt: "🗑️ Excluir conta", ru: "🗑️ Удалить аккаунт" },
  "Username channel": { en: "Channel username", zh: "频道用户名", ja: "チャンネルユーザー名", ko: "채널 사용자 이름", ar: "اسم مستخدم القناة", hi: "चैनल उपयोगकर्ता नाम", es: "Usuario del canal", fr: "Nom d'utilisateur de la chaîne", de: "Kanal-Benutzername", pt: "Usuário do canal", ru: "Имя пользователя канала" },
  "@channelmu": { en: "@yourchannel", zh: "@你的频道", ja: "@あなたのチャンネル", ko: "@내채널", ar: "@قناتك", hi: "@आपकाचैनल", es: "@tucanal", fr: "@votrechaîne", de: "@deinkanal", pt: "@seucanal", ru: "@вашканал" },
  "Tampil di daftar Kontak.": { en: "Shown in the Contacts list.", zh: "显示在联系人列表中。", ja: "連絡先一覧に表示されます。", ko: "연락처 목록에 표시됩니다.", ar: "يظهر في قائمة جهات الاتصال.", hi: "संपर्क सूची में दिखता है।", es: "Se muestra en la lista de contactos.", fr: "Affiché dans la liste des contacts.", de: "Wird in der Kontaktliste angezeigt.", pt: "Aparece na lista de contatos.", ru: "Показывается в списке контактов." },
  "Nama tampilan": { en: "Display name", zh: "显示名称", ja: "表示名", ko: "표시 이름", ar: "الاسم المعروض", hi: "प्रदर्शन नाम", es: "Nombre visible", fr: "Nom affiché", de: "Anzeigename", pt: "Nome de exibição", ru: "Отображаемое имя" },
  "Nama ini tampil sebagai pengirim pesanmu": { en: "This name appears as the sender of your messages", zh: "此名称将作为你的消息发送者显示", ja: "この名前があなたのメッセージの送信者として表示されます", ko: "이 이름이 메시지 발신자로 표시됩니다", ar: "يظهر هذا الاسم كمرسل لرسائلك", hi: "यह नाम आपके संदेशों के प्रेषक के रूप में दिखता है", es: "Este nombre aparece como remitente de tus mensajes", fr: "Ce nom apparaît comme expéditeur de vos messages", de: "Dieser Name erscheint als Absender deiner Nachrichten", pt: "Este nome aparece como remetente das suas mensagens", ru: "Это имя показывается как отправитель ваших сообщений" },
  "Ubah": { en: "Edit", zh: "编辑", ja: "編集", ko: "수정", ar: "تعديل", hi: "बदलें", es: "Editar", fr: "Modifier", de: "Ändern", pt: "Editar", ru: "Изменить" },
  "Simpan": { en: "Save", zh: "保存", ja: "保存", ko: "저장", ar: "حفظ", hi: "सहेजें", es: "Guardar", fr: "Enregistrer", de: "Speichern", pt: "Salvar", ru: "Сохранить" },
  "Batal": { en: "Cancel", zh: "取消", ja: "キャンセル", ko: "취소", ar: "إلغاء", hi: "रद्द करें", es: "Cancelar", fr: "Annuler", de: "Abbrechen", pt: "Cancelar", ru: "Отмена" },
  "Hapus": { en: "Delete", zh: "删除", ja: "削除", ko: "삭제", ar: "حذف", hi: "हटाएँ", es: "Eliminar", fr: "Supprimer", de: "Löschen", pt: "Excluir", ru: "Удалить" },
  "Tutup": { en: "Close", zh: "关闭", ja: "閉じる", ko: "닫기", ar: "إغلاق", hi: "बंद करें", es: "Cerrar", fr: "Fermer", de: "Schließen", pt: "Fechar", ru: "Закрыть" },
  "Ya, lanjutkan": { en: "Yes, continue", zh: "是，继续", ja: "はい、続行", ko: "예, 계속", ar: "نعم، متابعة", hi: "हाँ, जारी रखें", es: "Sí, continuar", fr: "Oui, continuer", de: "Ja, weiter", pt: "Sim, continuar", ru: "Да, продолжить" },
  "Nama disimpan.": { en: "Name saved.", zh: "名称已保存。", ja: "名前を保存しました。", ko: "이름이 저장되었습니다.", ar: "تم حفظ الاسم.", hi: "नाम सहेजा गया।", es: "Nombre guardado.", fr: "Nom enregistré.", de: "Name gespeichert.", pt: "Nome salvo.", ru: "Имя сохранено." },
  "Tema": { en: "Theme", zh: "主题", ja: "テーマ", ko: "테마", ar: "السمة", hi: "थीम", es: "Tema", fr: "Thème", de: "Design", pt: "Tema", ru: "Тема" },
  "Langsung berubah di seluruh aplikasi.": { en: "Applies instantly across the app.", zh: "立即在整个应用中生效。", ja: "アプリ全体にすぐ反映されます。", ko: "앱 전체에 즉시 적용됩니다.", ar: "يُطبق فورًا في التطبيق كله.", hi: "पूरे ऐप में तुरंत लागू होता है।", es: "Se aplica al instante en toda la app.", fr: "S'applique aussitôt dans toute l'app.", de: "Wird sofort in der ganzen App angewendet.", pt: "Aplica-se de imediato em todo o app.", ru: "Применяется сразу во всём приложении." },
  "Warna": { en: "Colors", zh: "颜色", ja: "カラー", ko: "색상", ar: "الألوان", hi: "रंग", es: "Colores", fr: "Couleurs", de: "Farben", pt: "Cores", ru: "Цвета" },
  "Pilih warna sendiri. Warna tulisan otomatis hitam/putih supaya tetap terbaca.": { en: "Pick your own colors. Text automatically turns black/white to stay readable.", zh: "选择你自己的颜色。文字会自动变黑/白以保持可读。", ja: "好きな色を選べます。文字色は読みやすさのため自動で黒/白になります。", ko: "원하는 색상을 고르세요. 글자 색은 가독성을 위해 자동으로 흑/백으로 바뀝니다.", ar: "اختر ألوانك. يتحول لون النص تلقائيًا إلى أسود/أبيض ليبقى مقروءًا.", hi: "अपने रंग चुनें। पाठ पठनीय रहने के लिए अपने आप काला/सफ़ेद हो जाता है।", es: "Elige tus colores. El texto se vuelve negro/blanco automáticamente para leerse bien.", fr: "Choisissez vos couleurs. Le texte devient noir/blanc automatiquement pour rester lisible.", de: "Wähle eigene Farben. Text wird automatisch schwarz/weiß, damit er lesbar bleibt.", pt: "Escolha suas cores. O texto fica preto/branco automaticamente para continuar legível.", ru: "Выберите свои цвета. Текст автоматически становится чёрным/белым для читаемости." },
  "Warna aksen (tombol, ikon, garis kutipan) · ikut tema": { en: "Accent color (buttons, icons, quote lines) · follows theme", zh: "强调色（按钮、图标、引用线）· 跟随主题", ja: "アクセントカラー（ボタン、アイコン、引用線）· テーマ連動", ko: "강조 색상 (버튼, 아이콘, 인용선) · 테마 따름", ar: "لون التمييز (الأزرار، الأيقونات، خطوط الاقتباس) · يتبع السمة", hi: "एक्सेंट रंग (बटन, आइकन, उद्धरण रेखाएँ) · थीम अनुसार", es: "Color de acento (botones, iconos, citas) · sigue el tema", fr: "Couleur d'accent (boutons, icônes, citations) · suit le thème", de: "Akzentfarbe (Buttons, Icons, Zitatlinien) · folgt dem Design", pt: "Cor de destaque (botões, ícones, citações) · segue o tema", ru: "Акцентный цвет (кнопки, значки, линии цитат) · по теме" },
  "Gelembung pesanku": { en: "My message bubble", zh: "我的消息气泡", ja: "自分のメッセージの吹き出し", ko: "내 메시지 말풍선", ar: "فقاعة رسائلي", hi: "मेरा संदेश बुलबुला", es: "Burbuja de mis mensajes", fr: "Bulle de mes messages", de: "Meine Nachrichtenblase", pt: "Balão das minhas mensagens", ru: "Пузырь моих сообщений" },
  "Latar chat": { en: "Chat background", zh: "聊天背景", ja: "チャット背景", ko: "채팅 배경", ar: "خلفية المحادثة", hi: "चैट पृष्ठभूमि", es: "Fondo del chat", fr: "Arrière-plan du chat", de: "Chat-Hintergrund", pt: "Fundo do bate-papo", ru: "Фон чата" },
  "Reset ke Pixel Pastel": { en: "Reset to Pixel Pastel", zh: "重置为 Pixel Pastel", ja: "Pixel Pastel にリセット", ko: "Pixel Pastel로 초기화", ar: "إعادة تعيين إلى Pixel Pastel", hi: "Pixel Pastel पर रीसेट करें", es: "Restablecer a Pixel Pastel", fr: "Réinitialiser à Pixel Pastel", de: "Auf Pixel Pastel zurücksetzen", pt: "Redefinir para Pixel Pastel", ru: "Сбросить к Pixel Pastel" },
  "Video sudah siap, tinggal QC": { en: "The video is ready, just needs QC", zh: "视频已准备好，只需质检", ja: "動画は準備完了、あとはQCのみ", ko: "동영상이 준비됐어요, QC만 남았어요", ar: "الفيديو جاهز، يحتاج فقط إلى مراجعة", hi: "वीडियो तैयार है, बस QC बाकी है", es: "El video está listo, solo falta QC", fr: "La vidéo est prête, reste le QC", de: "Das Video ist fertig, nur QC fehlt", pt: "O vídeo está pronto, só falta o QC", ru: "Видео готово, остался контроль качества" },
  "Mantap, kirim file-nya ya": { en: "Great, send the file please", zh: "太好了，把文件发来吧", ja: "いいね、ファイルを送って", ko: "좋아요, 파일 보내주세요", ar: "رائع، أرسل الملف", hi: "बढ़िया, फ़ाइल भेज दो", es: "Genial, envía el archivo", fr: "Super, envoie le fichier", de: "Super, schick die Datei", pt: "Ótimo, envie o arquivo", ru: "Отлично, пришли файл" },
  "Token kamu": { en: "Your token", zh: "你的令牌", ja: "あなたのトークン", ko: "내 토큰", ar: "الرمز الخاص بك", hi: "आपका टोकन", es: "Tu token", fr: "Votre jeton", de: "Dein Token", pt: "Seu token", ru: "Ваш токен" },
  "Tempel token di sini...": { en: "Paste token here...", zh: "在此粘贴令牌…", ja: "トークンをここに貼り付け…", ko: "여기에 토큰 붙여넣기…", ar: "الصق الرمز هنا…", hi: "टोकन यहाँ चिपकाएँ…", es: "Pega el token aquí...", fr: "Collez le jeton ici...", de: "Token hier einfügen...", pt: "Cole o token aqui...", ru: "Вставьте токен сюда..." },
  "Simpan & cek": { en: "Save & check", zh: "保存并检查", ja: "保存して確認", ko: "저장 및 확인", ar: "حفظ وفحص", hi: "सहेजें और जाँचें", es: "Guardar y comprobar", fr: "Enregistrer et vérifier", de: "Speichern & prüfen", pt: "Salvar e verificar", ru: "Сохранить и проверить" },
  "Hapus token": { en: "Delete token", zh: "删除令牌", ja: "トークンを削除", ko: "토큰 삭제", ar: "حذف الرمز", hi: "टोकन हटाएँ", es: "Eliminar token", fr: "Supprimer le jeton", de: "Token löschen", pt: "Excluir token", ru: "Удалить токен" },
  "Notifikasi": { en: "Notifications", zh: "通知", ja: "通知", ko: "알림", ar: "الإشعارات", hi: "सूचनाएँ", es: "Notificaciones", fr: "Notifications", de: "Benachrichtigungen", pt: "Notificações", ru: "Уведомления" },
  "Notifikasi pesan baru": { en: "New message notifications", zh: "新消息通知", ja: "新着メッセージ通知", ko: "새 메시지 알림", ar: "إشعارات الرسائل الجديدة", hi: "नए संदेश की सूचनाएँ", es: "Notificaciones de mensajes nuevos", fr: "Notifications de nouveaux messages", de: "Benachrichtigungen für neue Nachrichten", pt: "Notificações de mensagens novas", ru: "Уведомления о новых сообщениях" },
  "Hanya kalau aku di-tag (@nama / @all)": { en: "Only when I'm tagged (@name / @all)", zh: "仅当我被提及时（@名字 / @all）", ja: "タグ付けされたときのみ（@名前 / @all）", ko: "태그될 때만 (@이름 / @all)", ar: "فقط عند الإشارة إليّ (@الاسم / @all)", hi: "केवल जब मुझे टैग किया जाए (@नाम / @all)", es: "Solo cuando me etiqueten (@nombre / @all)", fr: "Seulement si je suis mentionné (@nom / @all)", de: "Nur wenn ich markiert werde (@Name / @all)", pt: "Só quando me marcarem (@nome / @all)", ru: "Только когда меня упомянули (@имя / @all)" },
  "Kabar saat video tayang (Dashboard)": { en: "Alert when a video is published (Dashboard)", zh: "视频发布时提醒（仪表盘）", ja: "動画公開時のお知らせ（ダッシュボード）", ko: "동영상 게시 시 알림 (대시보드)", ar: "تنبيه عند نشر فيديو (لوحة المعلومات)", hi: "वीडियो प्रकाशित होने पर सूचना (डैशबोर्ड)", es: "Aviso cuando se publique un video (Panel)", fr: "Alerte à la publication d'une vidéo (Tableau de bord)", de: "Meldung bei Videoveröffentlichung (Dashboard)", pt: "Aviso quando um vídeo for publicado (Painel)", ru: "Оповещение о публикации видео (Панель)" },
  "Uji notifikasi": { en: "Test notification", zh: "测试通知", ja: "通知をテスト", ko: "알림 테스트", ar: "اختبار الإشعار", hi: "सूचना परीक्षण", es: "Probar notificación", fr: "Tester la notification", de: "Benachrichtigung testen", pt: "Testar notificação", ru: "Тест уведомления" },
  "🔔 Notifikasi uji terkirim": { en: "🔔 Test notification sent", zh: "🔔 测试通知已发送", ja: "🔔 テスト通知を送信しました", ko: "🔔 테스트 알림 전송됨", ar: "🔔 تم إرسال إشعار الاختبار", hi: "🔔 परीक्षण सूचना भेजी गई", es: "🔔 Notificación de prueba enviada", fr: "🔔 Notification de test envoyée", de: "🔔 Testbenachrichtigung gesendet", pt: "🔔 Notificação de teste enviada", ru: "🔔 Тестовое уведомление отправлено" },
  "Notifikasi muncul tiap ada balasan, walau aplikasi ditutup. Bisukan ruang tertentu dengan menahan ruang di tab Chat.": { en: "Notifications appear for every reply, even when the app is closed. Mute a room by long-pressing it in the Chat tab.", zh: "每次有回复都会通知，即使应用已关闭。在聊天标签长按房间可静音。", ja: "返信のたびに通知が来ます（アプリを閉じていても）。チャットタブでルームを長押しするとミュートできます。", ko: "앱이 닫혀 있어도 답장마다 알림이 옵니다. 채팅 탭에서 룸을 길게 눌러 음소거하세요.", ar: "تظهر الإشعارات مع كل رد حتى عند إغلاق التطبيق. اكتم غرفة بالضغط المطول عليها في تبويب المحادثة.", hi: "ऐप बंद होने पर भी हर जवाब पर सूचना आती है। चैट टैब में कक्ष को देर तक दबाकर मौन करें।", es: "Las notificaciones llegan con cada respuesta, aunque la app esté cerrada. Silencia una sala manteniéndola pulsada en Chat.", fr: "Les notifications arrivent à chaque réponse, même app fermée. Mettez un salon en sourdine par appui long dans Discussion.", de: "Benachrichtigungen kommen bei jeder Antwort, auch bei geschlossener App. Räume im Chat-Tab lange drücken zum Stummschalten.", pt: "As notificações chegam a cada resposta, mesmo com o app fechado. Silencie uma sala com toque longo no Bate-papo.", ru: "Уведомления приходят при каждом ответе, даже когда приложение закрыто. Заглушите комнату долгим нажатием во вкладке Чат." },
  "Filter tag berlaku untuk bunyi & tanda di dalam aplikasi": { en: "The tag filter applies to in-app sounds & badges", zh: "提及过滤适用于应用内声音与标记", ja: "タグフィルターはアプリ内の音とバッジに適用されます", ko: "태그 필터는 앱 내 소리와 배지에 적용됩니다", ar: "ينطبق مرشح الإشارة على الأصوات والشارات داخل التطبيق", hi: "टैग फ़िल्टर ऐप के अंदर की ध्वनि और बैज पर लागू होता है", es: "El filtro de etiquetas aplica a sonidos y distintivos dentro de la app", fr: "Le filtre de mention s'applique aux sons et badges dans l'app", de: "Der Markierungsfilter gilt für Töne & Badges in der App", pt: "O filtro de marcações vale para sons e selos no app", ru: "Фильтр упоминаний действует для звуков и значков в приложении" },
  "Kunci aplikasi": { en: "App lock", zh: "应用锁", ja: "アプリロック", ko: "앱 잠금", ar: "قفل التطبيق", hi: "ऐप लॉक", es: "Bloqueo de la app", fr: "Verrouillage de l'app", de: "App-Sperre", pt: "Bloqueio do app", ru: "Блокировка приложения" },
  "Kunci dengan PIN": { en: "Lock with PIN", zh: "用 PIN 锁定", ja: "PINでロック", ko: "PIN으로 잠금", ar: "القفل برقم PIN", hi: "PIN से लॉक करें", es: "Bloquear con PIN", fr: "Verrouiller par code PIN", de: "Mit PIN sperren", pt: "Bloquear com PIN", ru: "Блокировка по PIN" },
  "Minta PIN tiap membuka NexoraTalk (terkunci lagi setelah ditinggal 30 detik).": { en: "Ask for a PIN every time NexoraTalk opens (locks again after 30 seconds away).", zh: "每次打开 NexoraTalk 时要求 PIN（离开30秒后重新锁定）。", ja: "NexoraTalk を開くたびにPINを求めます（30秒離れると再ロック）。", ko: "NexoraTalk을 열 때마다 PIN을 묻습니다 (30초 떠나면 다시 잠김).", ar: "يطلب PIN عند كل فتح لـ NexoraTalk (يُقفل مجددًا بعد 30 ثانية).", hi: "NexoraTalk खोलने पर हर बार PIN माँगता है (30 सेकंड बाद फिर लॉक)।", es: "Pide PIN cada vez que abres NexoraTalk (se bloquea tras 30 segundos fuera).", fr: "Demande un PIN à chaque ouverture de NexoraTalk (reverrouillage après 30 s).", de: "Fragt bei jedem Öffnen von NexoraTalk eine PIN ab (sperrt nach 30 Sekunden erneut).", pt: "Pede PIN sempre que o NexoraTalk abre (bloqueia após 30 segundos fora).", ru: "Запрашивает PIN при каждом открытии NexoraTalk (блокируется через 30 секунд)." },
  "Masukkan PIN untuk membuka": { en: "Enter PIN to unlock", zh: "输入 PIN 解锁", ja: "PINを入力して解除", ko: "잠금 해제를 위해 PIN 입력", ar: "أدخل PIN للفتح", hi: "खोलने के लिए PIN डालें", es: "Introduce el PIN para desbloquear", fr: "Entrez le PIN pour déverrouiller", de: "PIN zum Entsperren eingeben", pt: "Digite o PIN para desbloquear", ru: "Введите PIN для разблокировки" },
  "PIN aktif. NexoraTalk akan terkunci saat dibuka.": { en: "PIN is on. NexoraTalk will lock when opened.", zh: "PIN 已启用。NexoraTalk 打开时将锁定。", ja: "PINが有効です。NexoraTalk は開くときにロックされます。", ko: "PIN이 켜졌습니다. NexoraTalk이 열릴 때 잠깁니다.", ar: "PIN مفعّل. سيُقفل NexoraTalk عند فتحه.", hi: "PIN चालू है। NexoraTalk खुलने पर लॉक होगा।", es: "PIN activado. NexoraTalk se bloqueará al abrirse.", fr: "PIN activé. NexoraTalk se verrouillera à l'ouverture.", de: "PIN aktiv. NexoraTalk sperrt sich beim Öffnen.", pt: "PIN ativo. O NexoraTalk bloqueará ao abrir.", ru: "PIN включён. NexoraTalk будет блокироваться при открытии." },
  "Kunci PIN dimatikan.": { en: "PIN lock turned off.", zh: "PIN 锁已关闭。", ja: "PINロックをオフにしました。", ko: "PIN 잠금이 꺼졌습니다.", ar: "تم إيقاف قفل PIN.", hi: "PIN लॉक बंद किया गया।", es: "Bloqueo PIN desactivado.", fr: "Verrouillage PIN désactivé.", de: "PIN-Sperre aus.", pt: "Bloqueio PIN desligado.", ru: "Блокировка PIN выключена." },
  "Matikan kunci PIN?": { en: "Turn off PIN lock?", zh: "关闭 PIN 锁？", ja: "PINロックをオフにしますか？", ko: "PIN 잠금을 끌까요?", ar: "إيقاف قفل PIN؟", hi: "PIN लॉक बंद करें?", es: "¿Desactivar el bloqueo PIN?", fr: "Désactiver le verrouillage PIN ?", de: "PIN-Sperre ausschalten?", pt: "Desligar o bloqueio PIN?", ru: "Выключить блокировку PIN?" },
  "NexoraTalk tidak akan meminta PIN lagi saat dibuka.": { en: "NexoraTalk will no longer ask for a PIN when opened.", zh: "NexoraTalk 打开时将不再要求 PIN。", ja: "NexoraTalk は開くときにPINを求めなくなります。", ko: "NexoraTalk이 열릴 때 더 이상 PIN을 묻지 않습니다.", ar: "لن يطلب NexoraTalk رقم PIN عند الفتح بعد الآن.", hi: "NexoraTalk खुलने पर अब PIN नहीं माँगेगा।", es: "NexoraTalk ya no pedirá PIN al abrirse.", fr: "NexoraTalk ne demandera plus de PIN à l'ouverture.", de: "NexoraTalk fragt beim Öffnen keine PIN mehr ab.", pt: "O NexoraTalk não pedirá mais PIN ao abrir.", ru: "NexoraTalk больше не будет запрашивать PIN при открытии." },
  "Pesan terjadwal": { en: "Scheduled messages", zh: "定时消息", ja: "予約メッセージ", ko: "예약 메시지", ar: "الرسائل المجدولة", hi: "निर्धारित संदेश", es: "Mensajes programados", fr: "Messages programmés", de: "Geplante Nachrichten", pt: "Mensagens agendadas", ru: "Запланированные сообщения" },
  "Kirim pesan otomatis di jam tertentu, mis. \"Absen\" tiap hari 07.00. Terkirim selama aplikasi berjalan di HP ini.": { en: "Send messages automatically at a set time, e.g. \"Check-in\" daily at 07:00. Sent while the app runs on this phone.", zh: "在设定时间自动发送消息，例如每天07:00发送“签到”。应用在本机运行时发送。", ja: "設定時刻に自動送信します（例：毎日07:00に「出席確認」）。この端末でアプリ実行中に送信されます。", ko: "설정 시간에 자동으로 메시지를 보냅니다 (예: 매일 07:00 \"출석\"). 이 휴대폰에서 앱이 실행 중일 때 전송됩니다.", ar: "أرسل رسائل تلقائيًا في وقت محدد، مثل «تسجيل الحضور» يوميًا 07:00. تُرسل أثناء تشغيل التطبيق على هذا الهاتف.", hi: "निश्चित समय पर अपने आप संदेश भेजें, जैसे रोज़ 07:00 \"उपस्थिति\"। इस फ़ोन पर ऐप चलने के दौरान भेजा जाता है।", es: "Envía mensajes automáticamente a una hora, ej. \"Asistencia\" cada día a las 07:00. Se envían mientras la app corre en este teléfono.", fr: "Envoie des messages automatiquement à heure fixe, ex. « Appel » chaque jour à 07:00. Envoyés tant que l'app tourne sur ce téléphone.", de: "Nachrichten automatisch zu fester Zeit senden, z. B. „Anwesenheit“ täglich um 07:00. Gesendet, solange die App auf diesem Handy läuft.", pt: "Envie mensagens automaticamente num horário, ex. \"Presença\" todo dia às 07:00. Enviadas enquanto o app roda neste celular.", ru: "Отправляйте сообщения автоматически в заданное время, напр. «Перекличка» ежедневно в 07:00. Отправляются, пока приложение работает на этом телефоне." },
  "Belum ada pesan terjadwal.": { en: "No scheduled messages yet.", zh: "还没有定时消息。", ja: "予約メッセージはまだありません。", ko: "아직 예약 메시지가 없습니다.", ar: "لا رسائل مجدولة بعد.", hi: "अभी कोई निर्धारित संदेश नहीं।", es: "Aún no hay mensajes programados.", fr: "Aucun message programmé.", de: "Noch keine geplanten Nachrichten.", pt: "Ainda sem mensagens agendadas.", ru: "Запланированных сообщений пока нет." },
  "Isi pesan": { en: "Message text", zh: "消息内容", ja: "メッセージ内容", ko: "메시지 내용", ar: "نص الرسالة", hi: "संदेश पाठ", es: "Texto del mensaje", fr: "Texte du message", de: "Nachrichtentext", pt: "Texto da mensagem", ru: "Текст сообщения" },
  "mis. @all Absen": { en: "e.g. @all Check-in", zh: "例：@all 签到", ja: "例：@all 出席確認", ko: "예: @all 출석", ar: "مثال: @all تسجيل الحضور", hi: "उदा. @all उपस्थिति", es: "ej. @all Asistencia", fr: "ex. @all Appel", de: "z. B. @all Anwesenheit", pt: "ex. @all Presença", ru: "напр. @all Перекличка" },
  "Jam kirim": { en: "Send time", zh: "发送时间", ja: "送信時刻", ko: "전송 시간", ar: "وقت الإرسال", hi: "भेजने का समय", es: "Hora de envío", fr: "Heure d'envoi", de: "Sendezeit", pt: "Hora de envio", ru: "Время отправки" },
  "Hari": { en: "Days", zh: "星期", ja: "曜日", ko: "요일", ar: "الأيام", hi: "दिन", es: "Días", fr: "Jours", de: "Tage", pt: "Dias", ru: "Дни" },
  "Grup tujuan": { en: "Target group", zh: "目标群组", ja: "送信先グループ", ko: "대상 그룹", ar: "المجموعة المستهدفة", hi: "लक्ष्य समूह", es: "Grupo destino", fr: "Groupe cible", de: "Zielgruppe", pt: "Grupo de destino", ru: "Целевая группа" },
  "Isi pesan dan pilih grup dulu ya.": { en: "Fill in the message and pick a group first.", zh: "请先填写消息并选择群组。", ja: "まずメッセージを入力し、グループを選んでください。", ko: "먼저 메시지를 입력하고 그룹을 선택하세요.", ar: "املأ الرسالة واختر مجموعة أولًا.", hi: "पहले संदेश भरें और समूह चुनें।", es: "Escribe el mensaje y elige un grupo primero.", fr: "Remplissez le message et choisissez un groupe d'abord.", de: "Fülle zuerst die Nachricht aus und wähle eine Gruppe.", pt: "Preencha a mensagem e escolha um grupo primeiro.", ru: "Сначала заполните сообщение и выберите группу." },
  "tiap hari": { en: "every day", zh: "每天", ja: "毎日", ko: "매일", ar: "كل يوم", hi: "हर दिन", es: "cada día", fr: "chaque jour", de: "jeden Tag", pt: "todo dia", ru: "каждый день" },
  "Hemat baterai": { en: "Battery saver", zh: "省电", ja: "バッテリー節約", ko: "배터리 절약", ar: "توفير البطارية", hi: "बैटरी बचत", es: "Ahorro de batería", fr: "Économie de batterie", de: "Akku sparen", pt: "Economia de bateria", ru: "Экономия батареи" },
  "Hemat baterai otomatis": { en: "Automatic battery saver", zh: "自动省电", ja: "自動バッテリー節約", ko: "자동 배터리 절약", ar: "توفير البطارية التلقائي", hi: "स्वचालित बैटरी बचत", es: "Ahorro de batería automático", fr: "Économie de batterie automatique", de: "Automatischer Akkusparmodus", pt: "Economia de bateria automática", ru: "Автоматическая экономия батареи" },
  "Kalau baterai di bawah 20% dan tidak dicas, cek pesan diperlambat (10 → 30 detik).": { en: "When battery is below 20% and not charging, message checks slow down (10 → 30 seconds).", zh: "电量低于20%且未充电时，消息检查会变慢（10 → 30秒）。", ja: "バッテリー20%未満で充電中でない場合、メッセージチェックが遅くなります（10→30秒）。", ko: "배터리가 20% 미만이고 충전 중이 아니면 메시지 확인이 느려집니다 (10→30초).", ar: "عندما تكون البطارية أقل من 20% ولا تُشحن، يتباطأ فحص الرسائل (10 ← 30 ثانية).", hi: "बैटरी 20% से नीचे और चार्ज न हो रही हो तो संदेश जाँच धीमी हो जाती है (10 → 30 सेकंड)।", es: "Con batería bajo 20% y sin cargar, la revisión de mensajes se ralentiza (10 → 30 segundos).", fr: "Batterie sous 20 % sans charge : la vérification des messages ralentit (10 → 30 secondes).", de: "Unter 20 % Akku ohne Laden wird die Nachrichtenprüfung langsamer (10 → 30 Sekunden).", pt: "Com bateria abaixo de 20% e sem carregar, a verificação de mensagens fica mais lenta (10 → 30 segundos).", ru: "При заряде ниже 20% без зарядки проверка сообщений замедляется (10 → 30 секунд)." },
  "Widget layar utama": { en: "Home screen widget", zh: "主屏幕小部件", ja: "ホーム画面ウィジェット", ko: "홈 화면 위젯", ar: "أداة الشاشة الرئيسية", hi: "होम स्क्रीन विजेट", es: "Widget de pantalla de inicio", fr: "Widget d'écran d'accueil", de: "Startbildschirm-Widget", pt: "Widget da tela inicial", ru: "Виджет главного экрана" },
  "Widget tidak tersedia di versi ini.": { en: "Widget is not available in this version.", zh: "此版本不提供小部件。", ja: "このバージョンではウィジェットは利用できません。", ko: "이 버전에서는 위젯을 사용할 수 없습니다.", ar: "الأداة غير متاحة في هذا الإصدار.", hi: "इस संस्करण में विजेट उपलब्ध नहीं है।", es: "El widget no está disponible en esta versión.", fr: "Le widget n'est pas disponible dans cette version.", de: "Widget ist in dieser Version nicht verfügbar.", pt: "O widget não está disponível nesta versão.", ru: "Виджет недоступен в этой версии." },
  "Izinkan jalan di latar": { en: "Allow running in background", zh: "允许后台运行", ja: "バックグラウンド実行を許可", ko: "백그라운드 실행 허용", ar: "السماح بالعمل في الخلفية", hi: "पृष्ठभूमि में चलने दें", es: "Permitir ejecución en segundo plano", fr: "Autoriser l'exécution en arrière-plan", de: "Hintergrundbetrieb erlauben", pt: "Permitir execução em segundo plano", ru: "Разрешить работу в фоне" },
  "Supaya Android/MIUI tidak mematikan pengecekan pesan. Di POCO juga aktifkan Autostart dan set Penghemat baterai = Tanpa batasan.": { en: "So Android/MIUI doesn't kill message checks. On POCO also enable Autostart and set Battery saver = No restrictions.", zh: "防止 Android/MIUI 停止消息检查。在 POCO 上还需启用自启动并将省电设为无限制。", ja: "Android/MIUI がメッセージチェックを止めないように。POCO では Autostart を有効にし、バッテリー節約を「制限なし」にしてください。", ko: "Android/MIUI가 메시지 확인을 끄지 않도록 합니다. POCO에서는 Autostart를 켜고 배터리 절약을 제한 없음으로 설정하세요.", ar: "حتى لا يوقف Android/MIUI فحص الرسائل. في POCO فعّل أيضًا التشغيل التلقائي واضبط توفير البطارية = بلا قيود.", hi: "ताकि Android/MIUI संदेश जाँच बंद न करे। POCO पर Autostart भी चालू करें और बैटरी बचत = कोई प्रतिबंध नहीं रखें।", es: "Para que Android/MIUI no detenga la revisión de mensajes. En POCO activa también Autostart y pon Ahorro de batería = Sin restricciones.", fr: "Pour qu'Android/MIUI ne tue pas la vérification des messages. Sur POCO, activez aussi Autostart et mettez Économie de batterie = Sans restriction.", de: "Damit Android/MIUI die Nachrichtenprüfung nicht beendet. Auf POCO auch Autostart aktivieren und Akkusparen = Keine Einschränkung setzen.", pt: "Para o Android/MIUI não matar a verificação de mensagens. No POCO ative também o Autostart e ponha Economia de bateria = Sem restrições.", ru: "Чтобы Android/MIUI не останавливал проверку сообщений. На POCO также включите Autostart и поставьте Экономию батареи = Без ограничений." },
  "Ini membuat pengecekan pesan & pesan terjadwal tidak dimatikan sistem.": { en: "This keeps message checks & scheduled messages from being killed by the system.", zh: "这样系统不会停止消息检查与定时消息。", ja: "これによりメッセージチェックと予約メッセージがシステムに止められなくなります。", ko: "이렇게 하면 시스템이 메시지 확인과 예약 메시지를 끄지 않습니다.", ar: "هذا يمنع النظام من إيقاف فحص الرسائل والرسائل المجدولة.", hi: "इससे सिस्टम संदेश जाँच और निर्धारित संदेश बंद नहीं करता।", es: "Esto evita que el sistema detenga la revisión y los mensajes programados.", fr: "Cela empêche le système de tuer la vérification et les messages programmés.", de: "So beendet das System Nachrichtenprüfung & geplante Nachrichten nicht.", pt: "Isso impede o sistema de matar a verificação e as mensagens agendadas.", ru: "Это не даёт системе останавливать проверку сообщений и запланированные сообщения." },
  "Ikuti dialog sistem untuk mengizinkan jalan di latar.": { en: "Follow the system dialog to allow background running.", zh: "按照系统对话框允许后台运行。", ja: "システムダイアログに従ってバックグラウンド実行を許可してください。", ko: "시스템 대화상자를 따라 백그라운드 실행을 허용하세요.", ar: "اتبع حوار النظام للسماح بالعمل في الخلفية.", hi: "पृष्ठभूमि में चलने की अनुमति के लिए सिस्टम संवाद का पालन करें।", es: "Sigue el diálogo del sistema para permitir el segundo plano.", fr: "Suivez la boîte de dialogue système pour autoriser l'arrière-plan.", de: "Folge dem Systemdialog, um Hintergrundbetrieb zu erlauben.", pt: "Siga o diálogo do sistema para permitir segundo plano.", ru: "Следуйте системному диалогу, чтобы разрешить фоновую работу." },
  "NexoraTalk sudah diizinkan jalan di latar.": { en: "NexoraTalk is already allowed to run in the background.", zh: "NexoraTalk 已获准后台运行。", ja: "NexoraTalk はすでにバックグラウンド実行が許可されています。", ko: "NexoraTalk은 이미 백그라운드 실행이 허용되어 있습니다.", ar: "NexoraTalk مسموح له بالعمل في الخلفية بالفعل.", hi: "NexoraTalk को पहले से पृष्ठभूमि में चलने की अनुमति है।", es: "NexoraTalk ya puede ejecutarse en segundo plano.", fr: "NexoraTalk est déjà autorisé en arrière-plan.", de: "NexoraTalk darf bereits im Hintergrund laufen.", pt: "O NexoraTalk já pode rodar em segundo plano.", ru: "NexoraTalk уже разрешена фоновая работа." },
  "Buka info aplikasi (Autostart, baterai)": { en: "Open app info (Autostart, battery)", zh: "打开应用信息（自启动、电池）", ja: "アプリ情報を開く（Autostart、バッテリー）", ko: "앱 정보 열기 (Autostart, 배터리)", ar: "فتح معلومات التطبيق (التشغيل التلقائي، البطارية)", hi: "ऐप जानकारी खोलें (Autostart, बैटरी)", es: "Abrir info de la app (Autostart, batería)", fr: "Ouvrir les infos de l'app (Autostart, batterie)", de: "App-Info öffnen (Autostart, Akku)", pt: "Abrir info do app (Autostart, bateria)", ru: "Открыть сведения о приложении (Autostart, батарея)" },
  "Buka info aplikasi": { en: "Open app info", zh: "打开应用信息", ja: "アプリ情報を開く", ko: "앱 정보 열기", ar: "فتح معلومات التطبيق", hi: "ऐप जानकारी खोलें", es: "Abrir info de la app", fr: "Ouvrir les infos de l'app", de: "App-Info öffnen", pt: "Abrir info do app", ru: "Открыть сведения о приложении" },
  "Buka Pengaturan HP → Aplikasi → NexoraTalk:": { en: "Open phone Settings → Apps → NexoraTalk:", zh: "打开手机设置 → 应用 → NexoraTalk：", ja: "スマホの設定 → アプリ → NexoraTalk を開く：", ko: "휴대폰 설정 → 앱 → NexoraTalk 열기:", ar: "افتح إعدادات الهاتف ← التطبيقات ← NexoraTalk:", hi: "फ़ोन सेटिंग्स → ऐप्स → NexoraTalk खोलें:", es: "Abre Ajustes del teléfono → Aplicaciones → NexoraTalk:", fr: "Ouvrez Paramètres du téléphone → Applications → NexoraTalk :", de: "Öffne Handy-Einstellungen → Apps → NexoraTalk:", pt: "Abra Configurações do celular → Apps → NexoraTalk:", ru: "Откройте Настройки телефона → Приложения → NexoraTalk:" },
  "1. Izinkan": { en: "1. Allow", zh: "1. 允许", ja: "1. 許可", ko: "1. 허용", ar: "1. السماح بـ", hi: "1. अनुमति दें", es: "1. Permitir", fr: "1. Autoriser", de: "1. Erlauben:", pt: "1. Permitir", ru: "1. Разрешить" },
  "2. Penghemat baterai →": { en: "2. Battery saver →", zh: "2. 省电 →", ja: "2. バッテリー節約 →", ko: "2. 배터리 절약 →", ar: "2. توفير البطارية ←", hi: "2. बैटरी बचत →", es: "2. Ahorro de batería →", fr: "2. Économie de batterie →", de: "2. Akkusparen →", pt: "2. Economia de bateria →", ru: "2. Экономия батареи →" },
  "3. Izinkan": { en: "3. Allow", zh: "3. 允许", ja: "3. 許可", ko: "3. 허용", ar: "3. السماح بـ", hi: "3. अनुमति दें", es: "3. Permitir", fr: "3. Autoriser", de: "3. Erlauben:", pt: "3. Permitir", ru: "3. Разрешить" },
  "Tanpa batasan": { en: "No restrictions", zh: "无限制", ja: "制限なし", ko: "제한 없음", ar: "بلا قيود", hi: "कोई प्रतिबंध नहीं", es: "Sin restricciones", fr: "Sans restriction", de: "Keine Einschränkung", pt: "Sem restrições", ru: "Без ограничений" },
  "(Xiaomi/POCO: di menu Izin).": { en: "(Xiaomi/POCO: in the Permissions menu).", zh: "（小米/POCO：在权限菜单中）。", ja: "（Xiaomi/POCO：権限メニュー内）。", ko: "(Xiaomi/POCO: 권한 메뉴에서).", ar: "(Xiaomi/POCO: في قائمة الأذونات).", hi: "(Xiaomi/POCO: अनुमतियाँ मेनू में)।", es: "(Xiaomi/POCO: en el menú Permisos).", fr: "(Xiaomi/POCO : dans le menu Autorisations).", de: "(Xiaomi/POCO: im Menü Berechtigungen).", pt: "(Xiaomi/POCO: no menu Permissões).", ru: "(Xiaomi/POCO: в меню Разрешения)." },
  "Tentang NexoraTalk": { en: "About NexoraTalk", zh: "关于 NexoraTalk", ja: "NexoraTalk について", ko: "NexoraTalk 정보", ar: "حول NexoraTalk", hi: "NexoraTalk के बारे में", es: "Acerca de NexoraTalk", fr: "À propos de NexoraTalk", de: "Über NexoraTalk", pt: "Sobre o NexoraTalk", ru: "О NexoraTalk" },
  "Chat multi-akun Muse dalam satu ruang. Basis engine Nexora (fork multi-agent-account-manager, Apache-2.0). Kanal Muse bersifat tidak resmi dan bisa berubah sewaktu-waktu; fallback WebView tersedia lewat halaman login akun.": { en: "Multi-account Muse chat in one space. Based on the Nexora engine (fork of multi-agent-account-manager, Apache-2.0). The Muse channel is unofficial and may change anytime; a WebView fallback is available via the account sign-in page.", zh: "在一个空间中进行多账号 Muse 聊天。基于 Nexora 引擎（multi-agent-account-manager 的分支，Apache-2.0）。Muse 通道为非官方，可能随时变化；可通过账号登录页使用 WebView 备用方案。", ja: "1つの空間で複数アカウントの Muse チャット。Nexora エンジン基盤（multi-agent-account-manager のフォーク、Apache-2.0）。Muse チャンネルは非公式でいつでも変わる可能性があります。アカウントのログインページから WebView フォールバックが使えます。", ko: "하나의 공간에서 다중 계정 Muse 채팅. Nexora 엔진 기반 (multi-agent-account-manager 포크, Apache-2.0). Muse 채널은 비공식이며 언제든 바뀔 수 있습니다. 계정 로그인 페이지에서 WebView 대체 수단을 사용할 수 있습니다.", ar: "محادثة Muse متعددة الحسابات في مكان واحد. مبنية على محرك Nexora (فرع من multi-agent-account-manager، Apache-2.0). قناة Muse غير رسمية وقد تتغير في أي وقت؛ يتوفر بديل WebView عبر صفحة دخول الحساب.", hi: "एक ही स्थान में बहु-खाता Muse चैट। Nexora इंजन पर आधारित (multi-agent-account-manager का फोर्क, Apache-2.0)। Muse चैनल अनौपचारिक है और कभी भी बदल सकता है; खाता लॉगिन पृष्ठ से WebView विकल्प उपलब्ध है।", es: "Chat Muse multicuenta en un solo espacio. Basado en el motor Nexora (fork de multi-agent-account-manager, Apache-2.0). El canal Muse es no oficial y puede cambiar en cualquier momento; hay alternativa WebView en la página de acceso.", fr: "Chat Muse multi-comptes en un seul espace. Basé sur le moteur Nexora (fork de multi-agent-account-manager, Apache-2.0). Le canal Muse est non officiel et peut changer à tout moment ; un repli WebView est disponible via la page de connexion.", de: "Muse-Chat mit mehreren Konten in einem Raum. Basiert auf der Nexora-Engine (Fork von multi-agent-account-manager, Apache-2.0). Der Muse-Kanal ist inoffiziell und kann sich jederzeit ändern; ein WebView-Fallback ist über die Anmeldeseite verfügbar.", pt: "Bate-papo Muse com várias contas num só espaço. Baseado no motor Nexora (fork do multi-agent-account-manager, Apache-2.0). O canal Muse é não oficial e pode mudar a qualquer momento; há alternativa WebView na página de login.", ru: "Чат Muse с несколькими аккаунтами в одном пространстве. На движке Nexora (форк multi-agent-account-manager, Apache-2.0). Канал Muse неофициальный и может измениться в любой момент; есть запасной WebView через страницу входа." },
  "Grup Telegram": { en: "Telegram group", zh: "Telegram 群组", ja: "Telegram グループ", ko: "Telegram 그룹", ar: "مجموعة Telegram", hi: "Telegram समूह", es: "Grupo de Telegram", fr: "Groupe Telegram", de: "Telegram-Gruppe", pt: "Grupo do Telegram", ru: "Группа Telegram" },
  "Toko Lynk.id": { en: "Lynk.id store", zh: "Lynk.id 商店", ja: "Lynk.id ストア", ko: "Lynk.id 스토어", ar: "متجر Lynk.id", hi: "Lynk.id स्टोर", es: "Tienda Lynk.id", fr: "Boutique Lynk.id", de: "Lynk.id-Shop", pt: "Loja Lynk.id", ru: "Магазин Lynk.id" },
  "NexoraTalk versi 1.0.0": { en: "NexoraTalk version 1.0.0", zh: "NexoraTalk 版本 1.0.0", ja: "NexoraTalk バージョン 1.0.0", ko: "NexoraTalk 버전 1.0.0", ar: "NexoraTalk الإصدار 1.0.0", hi: "NexoraTalk संस्करण 1.0.0", es: "NexoraTalk versión 1.0.0", fr: "NexoraTalk version 1.0.0", de: "NexoraTalk Version 1.0.0", pt: "NexoraTalk versão 1.0.0", ru: "NexoraTalk версия 1.0.0" },
  "Dikembangkan oleh SoftGuNz & HannaZu": { en: "Developed by SoftGuNz & HannaZu", zh: "由 SoftGuNz & HannaZu 开发", ja: "SoftGuNz & HannaZu による開発", ko: "SoftGuNz & HannaZu 개발", ar: "طُوّر بواسطة SoftGuNz & HannaZu", hi: "SoftGuNz & HannaZu द्वारा विकसित", es: "Desarrollado por SoftGuNz & HannaZu", fr: "Développé par SoftGuNz & HannaZu", de: "Entwickelt von SoftGuNz & HannaZu", pt: "Desenvolvido por SoftGuNz & HannaZu", ru: "Разработано SoftGuNz & HannaZu" },
  "Tambah akun Muse": { en: "Add Muse account", zh: "添加 Muse 账号", ja: "Muse アカウントを追加", ko: "Muse 계정 추가", ar: "إضافة حساب Muse", hi: "Muse खाता जोड़ें", es: "Añadir cuenta Muse", fr: "Ajouter un compte Muse", de: "Muse-Konto hinzufügen", pt: "Adicionar conta Muse", ru: "Добавить аккаунт Muse" },
  "Kosongkan untuk memakai email login": { en: "Leave empty to use the login email", zh: "留空则使用登录邮箱", ja: "空欄でログイン用メールを使用", ko: "비워두면 로그인 이메일 사용", ar: "اتركه فارغًا لاستخدام بريد الدخول", hi: "लॉगिन ईमेल के लिए खाली छोड़ें", es: "Déjalo vacío para usar el correo de acceso", fr: "Laissez vide pour utiliser l'e-mail de connexion", de: "Leer lassen, um die Login-E-Mail zu nutzen", pt: "Deixe vazio para usar o e-mail de login", ru: "Оставьте пустым, чтобы использовать e-mail входа" },
  "Proxy khusus (HTTP/SOCKS5)": { en: "Custom proxy (HTTP/SOCKS5)", zh: "自定义代理（HTTP/SOCKS5）", ja: "カスタムプロキシ（HTTP/SOCKS5）", ko: "사용자 지정 프록시 (HTTP/SOCKS5)", ar: "وكيل مخصص (HTTP/SOCKS5)", hi: "कस्टम प्रॉक्सी (HTTP/SOCKS5)", es: "Proxy personalizado (HTTP/SOCKS5)", fr: "Proxy personnalisé (HTTP/SOCKS5)", de: "Eigener Proxy (HTTP/SOCKS5)", pt: "Proxy personalizado (HTTP/SOCKS5)", ru: "Свой прокси (HTTP/SOCKS5)" },
  "Tes & cek IP": { en: "Test & check IP", zh: "测试并检查 IP", ja: "テスト & IP確認", ko: "테스트 및 IP 확인", ar: "اختبار وفحص IP", hi: "परीक्षण और IP जाँच", es: "Probar y comprobar IP", fr: "Tester et vérifier l'IP", de: "Testen & IP prüfen", pt: "Testar e verificar IP", ru: "Тест и проверка IP" },
  "Otomatis — akun Muse memakai rute langsung Nexora; proxy hanya bila ingin rute khusus.": { en: "Automatic — Muse accounts use Nexora's direct route; a proxy is only needed for a special route.", zh: "自动 — Muse 账号使用 Nexora 直连路由；仅在需要特殊路由时才填代理。", ja: "自動 — Muse アカウントは Nexora の直接ルートを使います。プロキシは特別なルートが必要な場合のみ。", ko: "자동 — Muse 계정은 Nexora 직접 경로를 사용합니다. 프록시는 특별한 경로가 필요할 때만 입력하세요.", ar: "تلقائي — تستخدم حسابات Muse مسار Nexora المباشر؛ الوكيل فقط عند الحاجة لمسار خاص.", hi: "स्वचालित — Muse खाते Nexora के सीधे मार्ग का उपयोग करते हैं; प्रॉक्सी केवल विशेष मार्ग के लिए।", es: "Automático — las cuentas Muse usan la ruta directa de Nexora; el proxy solo si quieres una ruta especial.", fr: "Automatique — les comptes Muse utilisent la route directe Nexora ; le proxy seulement pour une route spéciale.", de: "Automatisch — Muse-Konten nutzen die direkte Nexora-Route; Proxy nur für eine spezielle Route.", pt: "Automático — as contas Muse usam a rota direta da Nexora; proxy só para uma rota especial.", ru: "Автоматически — аккаунты Muse используют прямой маршрут Nexora; прокси только для особого маршрута." },
  "VPN & cek IP": { en: "VPN & IP check", zh: "VPN 与 IP 检查", ja: "VPNとIPチェック", ko: "VPN 및 IP 확인", ar: "VPN وفحص IP", hi: "VPN और IP जाँच", es: "VPN y comprobación de IP", fr: "VPN et vérification IP", de: "VPN & IP-Prüfung", pt: "VPN e verificação de IP", ru: "VPN и проверка IP" },
  "Lihat rute koneksi yang dipakai akunmu: VPN di HP, proxy aplikasi, dan IP yang terlihat oleh situs.": { en: "See the connection route your accounts use: phone VPN, app proxy, and the IP websites see.", zh: "查看账号使用的连接路由：手机 VPN、应用代理，以及网站看到的 IP。", ja: "アカウントが使う接続経路（スマホのVPN、アプリのプロキシ、サイトから見えるIP）を確認できます。", ko: "계정이 사용하는 연결 경로(휴대폰 VPN, 앱 프록시, 사이트에 보이는 IP)를 확인하세요.", ar: "اطّلع على مسار اتصال حساباتك: VPN الهاتف وبروكسي التطبيق وعنوان IP الذي تراه المواقع.", hi: "अपने खातों का कनेक्शन मार्ग देखें: फ़ोन VPN, ऐप प्रॉक्सी, और साइटों को दिखने वाला IP।", es: "Mira la ruta de conexión de tus cuentas: VPN del teléfono, proxy de la app y la IP que ven los sitios.", fr: "Voyez la route de connexion de vos comptes : VPN du téléphone, proxy de l'app et IP vue par les sites.", de: "Sehen Sie die Verbindungsroute Ihrer Konten: Handy-VPN, App-Proxy und die IP, die Websites sehen.", pt: "Veja a rota de conexão das suas contas: VPN do celular, proxy do app e o IP que os sites veem.", ru: "Посмотрите маршрут подключения аккаунтов: VPN телефона, прокси приложения и IP, видимый сайтам." },
  "VPN di HP": { en: "Phone VPN", zh: "手机 VPN", ja: "スマホのVPN", ko: "휴대폰 VPN", ar: "VPN الهاتف", hi: "फ़ोन VPN", es: "VPN del teléfono", fr: "VPN du téléphone", de: "Handy-VPN", pt: "VPN do celular", ru: "VPN телефона" },
  "Proxy aplikasi": { en: "App proxy", zh: "应用代理", ja: "アプリのプロキシ", ko: "앱 프록시", ar: "بروكسي التطبيق", hi: "ऐप प्रॉक्सी", es: "Proxy de la app", fr: "Proxy de l'app", de: "App-Proxy", pt: "Proxy do app", ru: "Прокси приложения" },
  "Belum dicek": { en: "Not checked yet", zh: "尚未检查", ja: "未確認", ko: "아직 확인 안 됨", ar: "لم يُفحص بعد", hi: "अभी जाँच नहीं हुई", es: "Sin comprobar", fr: "Pas encore vérifié", de: "Noch nicht geprüft", pt: "Ainda não verificado", ru: "Ещё не проверено" },
  "Aktif": { en: "On", zh: "已开启", ja: "オン", ko: "켜짐", ar: "مفعّل", hi: "चालू", es: "Activo", fr: "Actif", de: "Aktiv", pt: "Ativo", ru: "Включено" },
  "Mati": { en: "Off", zh: "已关闭", ja: "オフ", ko: "꺼짐", ar: "معطّل", hi: "बंद", es: "Apagado", fr: "Inactif", de: "Aus", pt: "Desativado", ru: "Выключено" },
  "Semua akun memakai rute langsung": { en: "All accounts use the direct route", zh: "所有账号使用直连路由", ja: "全アカウントが直接ルートを使用", ko: "모든 계정이 직접 경로 사용", ar: "كل الحسابات تستخدم المسار المباشر", hi: "सभी खाते सीधा मार्ग उपयोग करते हैं", es: "Todas las cuentas usan la ruta directa", fr: "Tous les comptes utilisent la route directe", de: "Alle Konten nutzen die direkte Route", pt: "Todas as contas usam a rota direta", ru: "Все аккаунты используют прямой маршрут" },
  "IP yang terlihat oleh situs": { en: "IP seen by websites", zh: "网站看到的 IP", ja: "サイトから見えるIP", ko: "사이트에 보이는 IP", ar: "IP الذي تراه المواقع", hi: "साइटों को दिखने वाला IP", es: "IP que ven los sitios", fr: "IP vue par les sites", de: "IP, die Websites sehen", pt: "IP que os sites veem", ru: "IP, видимый сайтам" },
  "Lokasi": { en: "Location", zh: "位置", ja: "場所", ko: "위치", ar: "الموقع", hi: "स्थान", es: "Ubicación", fr: "Lieu", de: "Standort", pt: "Local", ru: "Местоположение" },
  "Jaringan": { en: "Network", zh: "网络", ja: "ネットワーク", ko: "네트워크", ar: "الشبكة", hi: "नेटवर्क", es: "Red", fr: "Réseau", de: "Netzwerk", pt: "Rede", ru: "Сеть" },
  "Cek IP sekarang": { en: "Check IP now", zh: "立即检查 IP", ja: "今すぐIPを確認", ko: "지금 IP 확인", ar: "افحص IP الآن", hi: "अभी IP जाँचें", es: "Comprobar IP ahora", fr: "Vérifier l'IP", de: "IP jetzt prüfen", pt: "Verificar IP agora", ru: "Проверить IP сейчас" },
  "Perbarui status VPN": { en: "Refresh VPN status", zh: "刷新 VPN 状态", ja: "VPN状態を更新", ko: "VPN 상태 새로고침", ar: "تحديث حالة VPN", hi: "VPN स्थिति ताज़ा करें", es: "Actualizar estado VPN", fr: "Actualiser le statut VPN", de: "VPN-Status aktualisieren", pt: "Atualizar status VPN", ru: "Обновить статус VPN" },
  "Aplikasi VPN di HP ini": { en: "VPN apps on this phone", zh: "此手机上的 VPN 应用", ja: "このスマホのVPNアプリ", ko: "이 휴대폰의 VPN 앱", ar: "تطبيقات VPN على هذا الهاتف", hi: "इस फ़ोन पर VPN ऐप्स", es: "Apps VPN en este teléfono", fr: "Applications VPN sur ce téléphone", de: "VPN-Apps auf diesem Handy", pt: "Apps VPN neste celular", ru: "VPN-приложения на этом телефоне" },
  "Buka pengaturan VPN Android": { en: "Open Android VPN settings", zh: "打开 Android VPN 设置", ja: "AndroidのVPN設定を開く", ko: "Android VPN 설정 열기", ar: "فتح إعدادات VPN في Android", hi: "Android VPN सेटिंग खोलें", es: "Abrir ajustes VPN de Android", fr: "Ouvrir les réglages VPN Android", de: "Android-VPN-Einstellungen öffnen", pt: "Abrir configurações VPN do Android", ru: "Открыть настройки VPN Android" },
  "VPN dinyalakan dari aplikasi VPN-nya sendiri. Bila VPN dan proxy sama-sama aktif, lalu lintas akun melewati VPN dulu, lalu ke proxy. Bila halaman login Muse macet di verifikasi sesi, coba matikan VPN sebentar lalu coba lagi.": { en: "Turn the VPN on from its own app. If both VPN and proxy are active, account traffic goes through the VPN first, then the proxy. If the Muse login page stalls at session verification, try turning the VPN off briefly and retry.", zh: "VPN 需在其自己的应用中开启。若 VPN 与代理同时启用，账号流量先经 VPN 再到代理。若 Muse 登录页卡在会话验证，请暂时关闭 VPN 后重试。", ja: "VPNは専用アプリからオンにします。VPNとプロキシ両方が有効な場合、トラフィックはまずVPN、次にプロキシを通ります。ログインのセッション確認で止まる場合は、VPNを一時的にオフにして再試行してください。", ko: "VPN은 해당 앱에서 켜세요. VPN과 프록시가 모두 켜져 있으면 트래픽은 VPN을 먼저 거쳐 프록시로 갑니다. 로그인 세션 확인에서 멈추면 VPN을 잠시 끄고 다시 시도하세요.", ar: "شغّل VPN من تطبيقه الخاص. إذا كان VPN والبروكسي مفعّلين معًا، تمر حركة الحساب عبر VPN أولًا ثم البروكسي. إذا علقت صفحة تسجيل دخول Muse عند التحقق من الجلسة، عطّل VPN مؤقتًا وحاول مجددًا.", hi: "VPN उसके अपने ऐप से चालू करें। यदि VPN और प्रॉक्सी दोनों चालू हों, तो ट्रैफ़िक पहले VPN फिर प्रॉक्सी से जाता है। यदि Muse लॉगिन सत्र सत्यापन पर अटक जाए, तो VPN अस्थायी रूप से बंद करके फिर कोशिश करें।", es: "Enciende la VPN desde su propia app. Si VPN y proxy están activos, el tráfico pasa primero por la VPN y luego por el proxy. Si el inicio de sesión de Muse se atasca en la verificación, apaga la VPN un momento y reintenta.", fr: "Activez le VPN depuis son application. Si VPN et proxy sont actifs, le trafic passe d'abord par le VPN puis le proxy. Si la connexion Muse bloque à la vérification, coupez le VPN un instant et réessayez.", de: "Schalten Sie das VPN in seiner eigenen App ein. Sind VPN und Proxy aktiv, läuft der Datenverkehr zuerst über das VPN, dann den Proxy. Hängt die Muse-Anmeldung bei der Sitzungsprüfung, schalten Sie das VPN kurz aus und versuchen Sie es erneut.", pt: "Ative a VPN no app dela. Se VPN e proxy estiverem ativos, o tráfego passa primeiro pela VPN e depois pelo proxy. Se o login do Muse travar na verificação, desligue a VPN por um momento e tente de novo.", ru: "Включайте VPN в его собственном приложении. Если VPN и прокси активны, трафик идёт сначала через VPN, затем через прокси. Если вход Muse зависает на проверке сеанса, временно выключите VPN и повторите." },
  "Panel VPN & cek IP": { en: "VPN & IP check panel", zh: "VPN 与 IP 检查面板", ja: "VPNとIPチェック", ko: "VPN 및 IP 확인 패널", ar: "لوحة VPN وفحص IP", hi: "VPN और IP जाँच पैनल", es: "Panel VPN e IP", fr: "Panneau VPN et IP", de: "VPN- & IP-Panel", pt: "Painel VPN e IP", ru: "Панель VPN и IP" },
  "Halaman login belum merespons. Masuk memakai cookie/token sesi ya.": { en: "The login page isn't responding. Sign in with a session cookie/token instead.", zh: "登录页面无响应。请改用会话 Cookie/令牌登录。", ja: "ログインページが応答しません。セッション Cookie/トークンでログインしてください。", ko: "로그인 페이지가 응답하지 않습니다. 세션 쿠키/토큰으로 로그인하세요.", ar: "صفحة تسجيل الدخول لا تستجيب. سجّل الدخول بملف تعريف جلسة/رمز بدلًا من ذلك.", hi: "लॉगिन पृष्ठ प्रतिक्रिया नहीं दे रहा। सत्र कुकी/टोकन से लॉगिन करें।", es: "La página de inicio de sesión no responde. Inicia sesión con una cookie/token de sesión.", fr: "La page de connexion ne répond pas. Connectez-vous avec un cookie/jeton de session.", de: "Die Login-Seite reagiert nicht. Melde dich stattdessen mit einem Sitzungs-Cookie/Token an.", pt: "A página de login não responde. Entre com um cookie/token de sessão.", ru: "Страница входа не отвечает. Войдите с помощью сессионного cookie/токена." },
  "Menguji koneksi…": { en: "Testing connection…", zh: "正在测试连接…", ja: "接続をテスト中…", ko: "연결 테스트 중…", ar: "جارٍ اختبار الاتصال…", hi: "कनेक्शन परीक्षण हो रहा है…", es: "Probando conexión…", fr: "Test de connexion…", de: "Verbindung wird getestet…", pt: "Testando conexão…", ru: "Проверка соединения…" },
  "Koneksi langsung gagal diuji. Periksa internet HP-mu lalu coba lagi.": { en: "Direct connection test failed. Check your phone's internet and try again.", zh: "直连测试失败。请检查手机网络后重试。", ja: "直接接続のテストに失敗しました。スマホのネットを確認して再試行してください。", ko: "직접 연결 테스트에 실패했습니다. 휴대폰 인터넷을 확인하고 다시 시도하세요.", ar: "فشل اختبار الاتصال المباشر. تحقق من إنترنت هاتفك وحاول مجددًا.", hi: "सीधा कनेक्शन परीक्षण विफल। फ़ोन का इंटरनेट जाँचकर फिर प्रयास करें।", es: "Falló la prueba de conexión directa. Revisa el internet de tu teléfono e inténtalo de nuevo.", fr: "Échec du test de connexion directe. Vérifiez l'internet de votre téléphone puis réessayez.", de: "Direktverbindungstest fehlgeschlagen. Prüfe das Internet deines Handys und versuche es erneut.", pt: "Falha no teste de conexão direta. Verifique a internet do celular e tente de novo.", ru: "Проверка прямого соединения не удалась. Проверьте интернет телефона и попробуйте снова." },
  "Proxy gagal diuji. Periksa alamat proxy-nya lalu coba lagi.": { en: "Proxy test failed. Check the proxy address and try again.", zh: "代理测试失败。请检查代理地址后重试。", ja: "プロキシのテストに失敗しました。アドレスを確認して再試行してください。", ko: "프록시 테스트에 실패했습니다. 프록시 주소를 확인하고 다시 시도하세요.", ar: "فشل اختبار الوكيل. تحقق من عنوان الوكيل وحاول مجددًا.", hi: "प्रॉक्सी परीक्षण विफल। प्रॉक्सी पता जाँचकर फिर प्रयास करें।", es: "Falló la prueba del proxy. Revisa la dirección del proxy e inténtalo de nuevo.", fr: "Échec du test du proxy. Vérifiez l'adresse du proxy puis réessayez.", de: "Proxy-Test fehlgeschlagen. Prüfe die Proxy-Adresse und versuche es erneut.", pt: "Falha no teste do proxy. Verifique o endereço do proxy e tente de novo.", ru: "Проверка прокси не удалась. Проверьте адрес прокси и попробуйте снова." },
  "Zona waktu otomatis: {tz}": { en: "Timezone set automatically: {tz}", zh: "时区已自动设置：{tz}", ja: "タイムゾーンを自動設定：{tz}", ko: "시간대 자동 설정: {tz}", ar: "تم ضبط المنطقة الزمنية تلقائيًا: {tz}", hi: "समय क्षेत्र स्वतः सेट: {tz}", es: "Zona horaria automática: {tz}", fr: "Fuseau horaire automatique : {tz}", de: "Zeitzone automatisch: {tz}", pt: "Fuso horário automático: {tz}", ru: "Часовой пояс автоматически: {tz}" },
  "Zona waktu disarankan: {tz} (ketuk chip-nya bila mau memakai)": { en: "Suggested timezone: {tz} (tap its chip to use it)", zh: "建议时区：{tz}（点选对应标签即可使用）", ja: "推奨タイムゾーン：{tz}（使う場合はチップをタップ）", ko: "추천 시간대: {tz} (사용하려면 칩을 누르세요)", ar: "المنطقة الزمنية المقترحة: {tz} (اضغط شريحتها لاستخدامها)", hi: "सुझाया गया समय क्षेत्र: {tz} (उपयोग के लिए चिप दबाएँ)", es: "Zona horaria sugerida: {tz} (toca su chip para usarla)", fr: "Fuseau horaire suggéré : {tz} (touchez sa puce pour l'utiliser)", de: "Empfohlene Zeitzone: {tz} (tippe auf den Chip, um sie zu nutzen)", pt: "Fuso horário sugerido: {tz} (toque no chip para usar)", ru: "Рекомендуемый часовой пояс: {tz} (нажмите чип, чтобы применить)" },
  "Ada data yang tidak terbaca aplikasi. Coba lagi ya — kalau masih gagal, tutup lalu buka lagi aplikasinya.": { en: "Some data couldn't be read by the app. Try again — if it still fails, close and reopen the app.", zh: "有数据无法被应用读取。请重试；若仍失败，请关闭后重新打开应用。", ja: "アプリが読めないデータがあります。再試行し、だめならアプリを閉じて開き直してください。", ko: "앱이 읽지 못한 데이터가 있습니다. 다시 시도하고, 계속 실패하면 앱을 닫았다가 다시 여세요.", ar: "تعذّرت قراءة بعض البيانات. حاول مجددًا، وإن استمر الفشل أغلق التطبيق وأعد فتحه.", hi: "कुछ डेटा ऐप नहीं पढ़ सका। फिर प्रयास करें; फिर भी विफल हो तो ऐप बंद करके दोबारा खोलें।", es: "La app no pudo leer algunos datos. Inténtalo de nuevo; si sigue fallando, cierra y reabre la app.", fr: "L'app n'a pas pu lire certaines données. Réessayez ; si cela échoue encore, fermez puis rouvrez l'app.", de: "Die App konnte einige Daten nicht lesen. Versuche es erneut; falls es weiter fehlschlägt, App schließen und neu öffnen.", pt: "O app não conseguiu ler alguns dados. Tente de novo; se continuar falhando, feche e reabra o app.", ru: "Приложение не смогло прочитать часть данных. Попробуйте снова; если не поможет, закройте и откройте приложение." },
  "Kosongkan bila tidak memakai proxy. Proxy ikut dipasang ke sesi akun ini.": { en: "Leave empty if not using a proxy. The proxy is applied to this account's session.", zh: "不使用代理则留空。代理将应用于此账号会话。", ja: "プロキシを使わない場合は空欄。プロキシはこのアカウントのセッションに適用されます。", ko: "프록시를 쓰지 않으면 비워두세요. 프록시는 이 계정 세션에 적용됩니다.", ar: "اتركه فارغًا إن لم تستخدم وكيلًا. يُطبق الوكيل على جلسة هذا الحساب.", hi: "प्रॉक्सी न हो तो खाली छोड़ें। प्रॉक्सी इस खाते के सत्र पर लागू होता है।", es: "Déjalo vacío si no usas proxy. El proxy se aplica a la sesión de esta cuenta.", fr: "Laissez vide sans proxy. Le proxy s'applique à la session de ce compte.", de: "Leer lassen ohne Proxy. Der Proxy gilt für die Sitzung dieses Kontos.", pt: "Deixe vazio sem proxy. O proxy vale para a sessão desta conta.", ru: "Оставьте пустым без прокси. Прокси применяется к сессии этого аккаунта." },
  "Zona waktu khusus": { en: "Custom time zone", zh: "自定义时区", ja: "カスタムタイムゾーン", ko: "사용자 지정 시간대", ar: "منطقة زمنية مخصصة", hi: "कस्टम समय क्षेत्र", es: "Zona horaria personalizada", fr: "Fuseau horaire personnalisé", de: "Eigene Zeitzone", pt: "Fuso horário personalizado", ru: "Свой часовой пояс" },
  "Zona waktu": { en: "Time zone", zh: "时区", ja: "タイムゾーン", ko: "시간대", ar: "المنطقة الزمنية", hi: "समय क्षेत्र", es: "Zona horaria", fr: "Fuseau horaire", de: "Zeitzone", pt: "Fuso horário", ru: "Часовой пояс" },
  "Bawaan sistem": { en: "System default", zh: "系统默认", ja: "システム既定", ko: "시스템 기본값", ar: "افتراضي النظام", hi: "सिस्टम डिफ़ॉल्ट", es: "Predeterminado del sistema", fr: "Par défaut du système", de: "Systemstandard", pt: "Padrão do sistema", ru: "По умолчанию системы" },
  "Situs melihat zona waktu ini. Samakan dengan negara proxy bila memakai proxy.": { en: "Sites see this time zone. Match it to your proxy country if you use one.", zh: "网站会看到此时区。使用代理时请与代理国家一致。", ja: "サイトにはこのタイムゾーンが見えます。プロキシ使用時はその国に合わせてください。", ko: "사이트는 이 시간대를 봅니다. 프록시 사용 시 프록시 국가와 맞추세요.", ar: "ترى المواقع هذه المنطقة الزمنية. طابقها مع دولة الوكيل إن استخدمته.", hi: "साइटें यह समय क्षेत्र देखती हैं। प्रॉक्सी हो तो उसके देश से मिलाएँ।", es: "Los sitios ven esta zona horaria. Iguala al país del proxy si usas uno.", fr: "Les sites voient ce fuseau. Alignez-le sur le pays du proxy si vous en utilisez un.", de: "Websites sehen diese Zeitzone. Bei Proxy-Nutzung ans Proxy-Land anpassen.", pt: "Os sites veem este fuso. Combine com o país do proxy, se usar.", ru: "Сайты видят этот часовой пояс. При прокси подберите под его страну." },
  "Impor Cookie": { en: "Import cookies", zh: "导入 Cookie", ja: "Cookie をインポート", ko: "쿠키 가져오기", ar: "استيراد ملفات تعريف الارتباط", hi: "कुकी आयात करें", es: "Importar cookies", fr: "Importer les cookies", de: "Cookies importieren", pt: "Importar cookies", ru: "Импорт cookie" },
  "Cookie / token sesi (opsional)": { en: "Session cookie / token (optional)", zh: "会话 Cookie / 令牌（可选）", ja: "セッション Cookie / トークン（任意）", ko: "세션 쿠키 / 토큰 (선택)", ar: "ملف تعريف جلسة / رمز (اختياري)", hi: "सत्र कुकी / टोकन (वैकल्पिक)", es: "Cookie / token de sesión (opcional)", fr: "Cookie / jeton de session (optionnel)", de: "Sitzungs-Cookie / Token (optional)", pt: "Cookie / token de sessão (opcional)", ru: "Сессионный cookie / токен (необязательно)" },
  "Tempel cookie sesi Muse dari browser yang sudah login…": { en: "Paste the Muse session cookie from a signed-in browser…", zh: "粘贴已登录浏览器中的 Muse 会话 Cookie…", ja: "ログイン済みブラウザの Muse セッション Cookie を貼り付け…", ko: "로그인된 브라우저의 Muse 세션 쿠키 붙여넣기…", ar: "الصق ملف تعريف جلسة Muse من متصفح مسجل الدخول…", hi: "लॉगिन किए ब्राउज़र से Muse सत्र कुकी चिपकाएँ…", es: "Pega la cookie de sesión de Muse desde un navegador con sesión…", fr: "Collez le cookie de session Muse d'un navigateur connecté…", de: "Muse-Sitzungs-Cookie aus einem angemeldeten Browser einfügen…", pt: "Cole o cookie de sessão do Muse de um navegador logado…", ru: "Вставьте сессионный cookie Muse из браузера со входом…" },
  "Bisa juga dikosongkan — login langsung di halaman berikutnya.": { en: "You can also leave it empty — sign in directly on the next page.", zh: "也可以留空 — 在下一页直接登录。", ja: "空欄でもOK — 次のページで直接ログインできます。", ko: "비워둬도 됩니다 — 다음 페이지에서 직접 로그인하세요.", ar: "يمكن تركه فارغًا أيضًا — سجل الدخول مباشرة في الصفحة التالية.", hi: "खाली भी छोड़ सकते हैं — अगले पृष्ठ पर सीधे लॉगिन करें।", es: "También puedes dejarlo vacío: inicia sesión en la página siguiente.", fr: "Vous pouvez aussi laisser vide : connectez-vous à la page suivante.", de: "Kann auch leer bleiben — melde dich auf der nächsten Seite an.", pt: "Também pode deixar vazio — entre direto na próxima página.", ru: "Можно оставить пустым — войдите на следующей странице." },
  "Buat Akun": { en: "Create account", zh: "创建账号", ja: "アカウントを作成", ko: "계정 만들기", ar: "إنشاء حساب", hi: "खाता बनाएँ", es: "Crear cuenta", fr: "Créer le compte", de: "Konto erstellen", pt: "Criar conta", ru: "Создать аккаунт" },
  "Simpan akun": { en: "Save account", zh: "保存账号", ja: "アカウントを保存", ko: "계정 저장", ar: "حفظ الحساب", hi: "खाता सहेजें", es: "Guardar cuenta", fr: "Enregistrer le compte", de: "Konto speichern", pt: "Salvar conta", ru: "Сохранить аккаунт" },
  "Buat grup": { en: "Create group", zh: "创建群组", ja: "グループを作成", ko: "그룹 만들기", ar: "إنشاء مجموعة", hi: "समूह बनाएँ", es: "Crear grupo", fr: "Créer un groupe", de: "Gruppe erstellen", pt: "Criar grupo", ru: "Создать группу" },
  "Nama grup": { en: "Group name", zh: "群组名称", ja: "グループ名", ko: "그룹 이름", ar: "اسم المجموعة", hi: "समूह का नाम", es: "Nombre del grupo", fr: "Nom du groupe", de: "Gruppenname", pt: "Nome do grupo", ru: "Название группы" },
  "mis. Divisi 3": { en: "e.g. Division 3", zh: "例：Division 3", ja: "例：Division 3", ko: "예: Division 3", ar: "مثال: Division 3", hi: "उदा. Division 3", es: "ej. Division 3", fr: "ex. Division 3", de: "z. B. Division 3", pt: "ex. Division 3", ru: "напр. Division 3" },
  "Anggota grup": { en: "Group members", zh: "群组成员", ja: "グループメンバー", ko: "그룹 멤버", ar: "أعضاء المجموعة", hi: "समूह सदस्य", es: "Miembros del grupo", fr: "Membres du groupe", de: "Gruppenmitglieder", pt: "Membros do grupo", ru: "Участники группы" },
  "👥 Kelola anggota": { en: "👥 Manage members", zh: "👥 管理成员", ja: "👥 メンバー管理", ko: "👥 멤버 관리", ar: "👥 إدارة الأعضاء", hi: "👥 सदस्य प्रबंधित करें", es: "👥 Gestionar miembros", fr: "👥 Gérer les membres", de: "👥 Mitglieder verwalten", pt: "👥 Gerenciar membros", ru: "👥 Управление участниками" },
  "✏️ Ganti nama grup": { en: "✏️ Rename group", zh: "✏️ 重命名群组", ja: "✏️ グループ名を変更", ko: "✏️ 그룹 이름 변경", ar: "✏️ إعادة تسمية المجموعة", hi: "✏️ समूह का नाम बदलें", es: "✏️ Renombrar grupo", fr: "✏️ Renommer le groupe", de: "✏️ Gruppe umbenennen", pt: "✏️ Renomear grupo", ru: "✏️ Переименовать группу" },
  "🗑️ Hapus grup": { en: "🗑️ Delete group", zh: "🗑️ 删除群组", ja: "🗑️ グループを削除", ko: "🗑️ 그룹 삭제", ar: "🗑️ حذف المجموعة", hi: "🗑️ समूह हटाएँ", es: "🗑️ Eliminar grupo", fr: "🗑️ Supprimer le groupe", de: "🗑️ Gruppe löschen", pt: "🗑️ Excluir grupo", ru: "🗑️ Удалить группу" },
  "💬 Buka grup": { en: "💬 Open group", zh: "💬 打开群组", ja: "💬 グループを開く", ko: "💬 그룹 열기", ar: "💬 فتح المجموعة", hi: "💬 समूह खोलें", es: "💬 Abrir grupo", fr: "💬 Ouvrir le groupe", de: "💬 Gruppe öffnen", pt: "💬 Abrir grupo", ru: "💬 Открыть группу" },
  "Grup bawaan — anggotanya selalu semua akun Muse.": { en: "Default group — its members are always all Muse accounts.", zh: "默认群组 — 成员始终是所有 Muse 账号。", ja: "既定グループ — メンバーは常に全 Muse アカウントです。", ko: "기본 그룹 — 멤버는 항상 모든 Muse 계정입니다.", ar: "مجموعة افتراضية — أعضاؤها دائمًا كل حسابات Muse.", hi: "डिफ़ॉल्ट समूह — इसके सदस्य हमेशा सभी Muse खाते होते हैं।", es: "Grupo predeterminado: sus miembros son siempre todas las cuentas Muse.", fr: "Groupe par défaut : ses membres sont toujours tous les comptes Muse.", de: "Standardgruppe — Mitglieder sind immer alle Muse-Konten.", pt: "Grupo padrão — os membros são sempre todas as contas Muse.", ru: "Группа по умолчанию — её участники всегда все аккаунты Muse." },
  "Nama baru": { en: "New name", zh: "新名称", ja: "新しい名前", ko: "새 이름", ar: "الاسم الجديد", hi: "नया नाम", es: "Nombre nuevo", fr: "Nouveau nom", de: "Neuer Name", pt: "Novo nome", ru: "Новое имя" },
  "Teks tersalin.": { en: "Text copied.", zh: "文本已复制。", ja: "テキストをコピーしました。", ko: "텍스트가 복사되었습니다.", ar: "تم نسخ النص.", hi: "पाठ कॉपी किया गया।", es: "Texto copiado.", fr: "Texte copié.", de: "Text kopiert.", pt: "Texto copiado.", ru: "Текст скопирован." },
  "Tidak bisa menyalin di perangkat ini.": { en: "Cannot copy on this device.", zh: "此设备无法复制。", ja: "このデバイスではコピーできません。", ko: "이 기기에서는 복사할 수 없습니다.", ar: "لا يمكن النسخ على هذا الجهاز.", hi: "इस डिवाइस पर कॉपी नहीं हो सकता।", es: "No se puede copiar en este dispositivo.", fr: "Copie impossible sur cet appareil.", de: "Kopieren auf diesem Gerät nicht möglich.", pt: "Não é possível copiar neste dispositivo.", ru: "Невозможно скопировать на этом устройстве." },
  "Bahasa": { en: "Language", zh: "语言", ja: "言語", ko: "언어", ar: "اللغة", hi: "भाषा", es: "Idioma", fr: "Langue", de: "Sprache", pt: "Idioma", ru: "Язык" },
  "Pilih bahasa aplikasi. Langsung berlaku tanpa pasang ulang.": { en: "Choose the app language. Applies instantly, no reinstall needed.", zh: "选择应用语言。立即生效，无需重新安装。", ja: "アプリの言語を選んでください。再インストールなしですぐ反映されます。", ko: "앱 언어를 선택하세요. 재설치 없이 즉시 적용됩니다.", ar: "اختر لغة التطبيق. تُطبق فورًا دون إعادة تثبيت.", hi: "ऐप की भाषा चुनें। पुनः इंस्टॉल किए बिना तुरंत लागू होती है।", es: "Elige el idioma de la app. Se aplica al instante, sin reinstalar.", fr: "Choisissez la langue de l'app. Effet immédiat, sans réinstallation.", de: "Wähle die App-Sprache. Wirkt sofort, ohne Neuinstallation.", pt: "Escolha o idioma do app. Aplica-se de imediato, sem reinstalar.", ru: "Выберите язык приложения. Применяется сразу, без переустановки." },
  "Kunci sidik jari": { en: "Fingerprint lock", zh: "指纹锁", ja: "指紋ロック", ko: "지문 잠금", ar: "قفل بصمة الإصبع", hi: "फ़िंगरप्रिंट लॉक", es: "Bloqueo por huella", fr: "Verrouillage par empreinte", de: "Fingerabdrucksperre", pt: "Bloqueio por impressão digital", ru: "Блокировка по отпечатку" },
  "Buka NexoraTalk dengan sidik jari. PIN tetap bisa dipakai sebagai cadangan.": { en: "Unlock NexoraTalk with your fingerprint. PIN still works as a backup.", zh: "用指纹解锁 NexoraTalk。PIN 仍可作为备用。", ja: "指紋で NexoraTalk のロックを解除します。PINも予備として使えます。", ko: "지문으로 NexoraTalk 잠금을 해제합니다. PIN도 예비로 사용할 수 있습니다.", ar: "افتح NexoraTalk ببصمة إصبعك. يبقى PIN صالحًا كبديل.", hi: "फ़िंगरप्रिंट से NexoraTalk खोलें। PIN बैकअप के रूप में काम करता रहेगा।", es: "Desbloquea NexoraTalk con tu huella. El PIN sigue como respaldo.", fr: "Déverrouillez NexoraTalk avec votre empreinte. Le PIN reste en secours.", de: "NexoraTalk per Fingerabdruck entsperren. PIN bleibt als Ersatz nutzbar.", pt: "Desbloqueie o NexoraTalk com a impressão digital. O PIN continua como reserva.", ru: "Разблокируйте NexoraTalk отпечатком. PIN остаётся запасным вариантом." },
  "Buka dengan sidik jari": { en: "Unlock with fingerprint", zh: "用指纹解锁", ja: "指紋で解除", ko: "지문으로 잠금 해제", ar: "الفتح ببصمة الإصبع", hi: "फ़िंगरप्रिंट से खोलें", es: "Desbloquear con huella", fr: "Déverrouiller par empreinte", de: "Mit Fingerabdruck entsperren", pt: "Desbloquear com impressão digital", ru: "Разблокировать отпечатком" },
  "Sidik jari tidak tersedia di perangkat ini.": { en: "Fingerprint is not available on this device.", zh: "此设备不支持指纹。", ja: "このデバイスでは指紋は利用できません。", ko: "이 기기에서는 지문을 사용할 수 없습니다.", ar: "بصمة الإصبع غير متاحة على هذا الجهاز.", hi: "इस डिवाइस पर फ़िंगरप्रिंट उपलब्ध नहीं है।", es: "La huella no está disponible en este dispositivo.", fr: "L'empreinte n'est pas disponible sur cet appareil.", de: "Fingerabdruck ist auf diesem Gerät nicht verfügbar.", pt: "Impressão digital indisponível neste dispositivo.", ru: "Отпечаток пальца недоступен на этом устройстве." },
  "Verifikasi sidik jari gagal. Coba lagi atau pakai PIN.": { en: "Fingerprint verification failed. Try again or use PIN.", zh: "指纹验证失败。请重试或使用 PIN。", ja: "指紋認証に失敗しました。再試行するかPINを使ってください。", ko: "지문 인증에 실패했습니다. 다시 시도하거나 PIN을 사용하세요.", ar: "فشل التحقق من البصمة. حاول مجددًا أو استخدم PIN.", hi: "फ़िंगरप्रिंट सत्यापन विफल। पुनः प्रयास करें या PIN उपयोग करें।", es: "La verificación de huella falló. Inténtalo de nuevo o usa el PIN.", fr: "Échec de la vérification d'empreinte. Réessayez ou utilisez le PIN.", de: "Fingerabdruckprüfung fehlgeschlagen. Erneut versuchen oder PIN nutzen.", pt: "A verificação de impressão digital falhou. Tente de novo ou use o PIN.", ru: "Проверка отпечатка не удалась. Попробуйте ещё раз или используйте PIN." },
  "Aktifkan PIN dulu untuk memakai sidik jari.": { en: "Enable a PIN first to use fingerprint.", zh: "请先启用 PIN 才能使用指纹。", ja: "指紋を使うにはまずPINを有効にしてください。", ko: "지문을 사용하려면 먼저 PIN을 활성화하세요.", ar: "فعّل PIN أولًا لاستخدام البصمة.", hi: "फ़िंगरप्रिंट उपयोग करने के लिए पहले PIN चालू करें।", es: "Activa primero un PIN para usar la huella.", fr: "Activez d'abord un PIN pour utiliser l'empreinte.", de: "Aktiviere zuerst eine PIN, um den Fingerabdruck zu nutzen.", pt: "Ative primeiro um PIN para usar a impressão digital.", ru: "Сначала включите PIN, чтобы использовать отпечаток." },
  "Cadangan & pulihkan": { en: "Backup & restore", zh: "备份与恢复", ja: "バックアップと復元", ko: "백업 및 복원", ar: "النسخ الاحتياطي والاستعادة", hi: "बैकअप और पुनर्स्थापना", es: "Copia de seguridad y restauración", fr: "Sauvegarde et restauration", de: "Sicherung & Wiederherstellung", pt: "Backup e restauração", ru: "Резервная копия и восстановление" },
  "Cadangan berisi chat, grup, jadwal, pengaturan, dan sesi akun — terenkripsi AES-256-GCM.": { en: "The backup contains chats, groups, schedules, settings, and account sessions — encrypted with AES-256-GCM.", zh: "备份包含聊天、群组、日程、设置和账号会话 — 以 AES-256-GCM 加密。", ja: "バックアップにはチャット、グループ、予定、設定、アカウントセッションが含まれ、AES-256-GCMで暗号化されます。", ko: "백업에는 채팅, 그룹, 일정, 설정, 계정 세션이 포함되며 AES-256-GCM으로 암호화됩니다.", ar: "يحتوي النسخ الاحتياطي على المحادثات والمجموعات والجداول والإعدادات وجلسات الحسابات — مشفرًا بـ AES-256-GCM.", hi: "बैकअप में चैट, समूह, कार्यक्रम, सेटिंग्स और खाता सत्र शामिल हैं — AES-256-GCM से एन्क्रिप्टेड।", es: "La copia contiene chats, grupos, horarios, ajustes y sesiones — cifrada con AES-256-GCM.", fr: "La sauvegarde contient discussions, groupes, programmes, paramètres et sessions — chiffrée en AES-256-GCM.", de: "Die Sicherung enthält Chats, Gruppen, Zeitpläne, Einstellungen und Kontositzungen — AES-256-GCM-verschlüsselt.", pt: "O backup contém bate-papos, grupos, agendas, configurações e sessões — criptografado com AES-256-GCM.", ru: "Резервная копия содержит чаты, группы, расписания, настройки и сессии аккаунтов — зашифрована AES-256-GCM." },
  "Peringatan: kata sandi cadangan tidak bisa dipulihkan bila lupa. Simpan baik-baik.": { en: "Warning: the backup password cannot be recovered if forgotten. Keep it safe.", zh: "警告：备份密码忘记后无法找回。请妥善保管。", ja: "警告：バックアップのパスワードは忘れると復旧できません。大切に保管してください。", ko: "경고: 백업 비밀번호는 잊으면 복구할 수 없습니다. 잘 보관하세요.", ar: "تحذير: لا يمكن استعادة كلمة مرور النسخ الاحتياطي إذا نُسيت. احفظها جيدًا.", hi: "चेतावनी: बैकअप पासवर्ड भूल जाने पर पुनर्प्राप्त नहीं हो सकता। सुरक्षित रखें।", es: "Aviso: la contraseña de la copia no se puede recuperar si la olvidas. Guárdala bien.", fr: "Attention : le mot de passe de sauvegarde est irrécupérable en cas d'oubli. Conservez-le précieusement.", de: "Warnung: Das Sicherungspasswort kann bei Vergessen nicht wiederhergestellt werden. Gut aufbewahren.", pt: "Aviso: a senha do backup não pode ser recuperada se esquecida. Guarde-a bem.", ru: "Внимание: пароль резервной копии нельзя восстановить при утрате. Храните его надёжно." },
  "Buat cadangan": { en: "Create backup", zh: "创建备份", ja: "バックアップを作成", ko: "백업 만들기", ar: "إنشاء نسخة احتياطية", hi: "बैकअप बनाएँ", es: "Crear copia de seguridad", fr: "Créer une sauvegarde", de: "Sicherung erstellen", pt: "Criar backup", ru: "Создать резервную копию" },
  "Pulihkan cadangan": { en: "Restore backup", zh: "恢复备份", ja: "バックアップを復元", ko: "백업 복원", ar: "استعادة النسخة الاحتياطية", hi: "बैकअप पुनर्स्थापित करें", es: "Restaurar copia", fr: "Restaurer la sauvegarde", de: "Sicherung wiederherstellen", pt: "Restaurar backup", ru: "Восстановить копию" },
  "Kata sandi cadangan": { en: "Backup password", zh: "备份密码", ja: "バックアップのパスワード", ko: "백업 비밀번호", ar: "كلمة مرور النسخ الاحتياطي", hi: "बैकअप पासवर्ड", es: "Contraseña de la copia", fr: "Mot de passe de sauvegarde", de: "Sicherungspasswort", pt: "Senha do backup", ru: "Пароль резервной копии" },
  "Ulangi kata sandi": { en: "Repeat password", zh: "重复密码", ja: "パスワードを再入力", ko: "비밀번호 다시 입력", ar: "كرر كلمة المرور", hi: "पासवर्ड दोहराएँ", es: "Repite la contraseña", fr: "Répétez le mot de passe", de: "Passwort wiederholen", pt: "Repita a senha", ru: "Повторите пароль" },
  "Pilih file cadangan (.maam)": { en: "Choose backup file (.maam)", zh: "选择备份文件（.maam）", ja: "バックアップファイルを選択（.maam）", ko: "백업 파일 선택 (.maam)", ar: "اختر ملف النسخ الاحتياطي (.maam)", hi: "बैकअप फ़ाइल चुनें (.maam)", es: "Elige el archivo de copia (.maam)", fr: "Choisissez le fichier de sauvegarde (.maam)", de: "Sicherungsdatei wählen (.maam)", pt: "Escolha o arquivo de backup (.maam)", ru: "Выберите файл копии (.maam)" },
  "Cadangan dibuat. Simpan file-nya di tempat aman.": { en: "Backup created. Keep the file somewhere safe.", zh: "备份已创建。请将文件存放在安全处。", ja: "バックアップを作成しました。ファイルを安全な場所に保管してください。", ko: "백업이 만들어졌습니다. 파일을 안전한 곳에 보관하세요.", ar: "تم إنشاء النسخة الاحتياطية. احفظ الملف في مكان آمن.", hi: "बैकअप बनाया गया। फ़ाइल सुरक्षित जगह रखें।", es: "Copia creada. Guarda el archivo en un lugar seguro.", fr: "Sauvegarde créée. Conservez le fichier en lieu sûr.", de: "Sicherung erstellt. Bewahre die Datei sicher auf.", pt: "Backup criado. Guarde o arquivo em local seguro.", ru: "Резервная копия создана. Храните файл в надёжном месте." },
  "Cadangan dipulihkan. Semua data kembali seperti saat cadangan dibuat.": { en: "Backup restored. All data is back as it was when the backup was made.", zh: "备份已恢复。所有数据已回到备份时的状态。", ja: "バックアップを復元しました。すべてのデータが作成時の状態に戻りました。", ko: "백업이 복원되었습니다. 모든 데이터가 백업 시점으로 돌아왔습니다.", ar: "تمت استعادة النسخة الاحتياطية. عادت كل البيانات كما كانت عند إنشائها.", hi: "बैकअप पुनर्स्थापित हुआ। सभी डेटा बैकअप के समय जैसा हो गया।", es: "Copia restaurada. Todos los datos volvieron a como estaban al crearla.", fr: "Sauvegarde restaurée. Toutes les données sont revenues à l'état de la sauvegarde.", de: "Sicherung wiederhergestellt. Alle Daten sind wie zum Sicherungszeitpunkt.", pt: "Backup restaurado. Todos os dados voltaram ao estado do backup.", ru: "Копия восстановлена. Все данные вернулись к состоянию на момент создания." },
  "Kata sandi salah atau file cadangan rusak.": { en: "Wrong password or the backup file is damaged.", zh: "密码错误或备份文件已损坏。", ja: "パスワードが違うか、バックアップファイルが壊れています。", ko: "비밀번호가 틀렸거나 백업 파일이 손상되었습니다.", ar: "كلمة المرور خاطئة أو ملف النسخ الاحتياطي تالف.", hi: "पासवर्ड गलत है या बैकअप फ़ाइल क्षतिग्रस्त है।", es: "Contraseña incorrecta o archivo de copia dañado.", fr: "Mot de passe incorrect ou fichier de sauvegarde endommagé.", de: "Falsches Passwort oder Sicherungsdatei beschädigt.", pt: "Senha incorreta ou arquivo de backup danificado.", ru: "Неверный пароль или файл копии повреждён." },
  "Kata sandi tidak sama.": { en: "Passwords do not match.", zh: "两次密码不一致。", ja: "パスワードが一致しません。", ko: "비밀번호가 일치하지 않습니다.", ar: "كلمتا المرور غير متطابقتين.", hi: "पासवर्ड मेल नहीं खाते।", es: "Las contraseñas no coinciden.", fr: "Les mots de passe ne correspondent pas.", de: "Passwörter stimmen nicht überein.", pt: "As senhas não coincidem.", ru: "Пароли не совпадают." },
  "Kata sandi minimal 4 karakter.": { en: "Password must be at least 4 characters.", zh: "密码至少4个字符。", ja: "パスワードは4文字以上にしてください。", ko: "비밀번호는 최소 4자 이상이어야 합니다.", ar: "يجب أن تكون كلمة المرور 4 أحرف على الأقل.", hi: "पासवर्ड कम से कम 4 अक्षर का हो।", es: "La contraseña debe tener al menos 4 caracteres.", fr: "Le mot de passe doit comporter au moins 4 caractères.", de: "Passwort muss mindestens 4 Zeichen haben.", pt: "A senha deve ter pelo menos 4 caracteres.", ru: "Пароль должен содержать не менее 4 символов." },
  "Data saat ini akan diganti dengan isi cadangan. Lanjutkan?": { en: "Current data will be replaced by the backup contents. Continue?", zh: "当前数据将被备份内容替换。继续吗？", ja: "現在のデータはバックアップの内容に置き換わります。続けますか？", ko: "현재 데이터가 백업 내용으로 교체됩니다. 계속할까요?", ar: "ستُستبدل البيانات الحالية بمحتوى النسخة الاحتياطية. متابعة؟", hi: "मौजूदा डेटा बैकअप सामग्री से बदल जाएगा। जारी रखें?", es: "Los datos actuales se reemplazarán por la copia. ¿Continuar?", fr: "Les données actuelles seront remplacées par la sauvegarde. Continuer ?", de: "Aktuelle Daten werden durch die Sicherung ersetzt. Fortfahren?", pt: "Os dados atuais serão substituídos pelo backup. Continuar?", ru: "Текущие данные будут заменены содержимым копии. Продолжить?" },
  "Ukuran huruf": { en: "Font size", zh: "字体大小", ja: "文字サイズ", ko: "글자 크기", ar: "حجم الخط", hi: "फ़ॉन्ट आकार", es: "Tamaño de fuente", fr: "Taille de police", de: "Schriftgröße", pt: "Tamanho da fonte", ru: "Размер шрифта" },
  "Kecil": { en: "Small", zh: "小", ja: "小", ko: "작게", ar: "صغير", hi: "छोटा", es: "Pequeño", fr: "Petit", de: "Klein", pt: "Pequeno", ru: "Мелкий" },
  "Sedang": { en: "Medium", zh: "中", ja: "中", ko: "보통", ar: "متوسط", hi: "मध्यम", es: "Mediano", fr: "Moyen", de: "Mittel", pt: "Médio", ru: "Средний" },
  "Besar": { en: "Large", zh: "大", ja: "大", ko: "크게", ar: "كبير", hi: "बड़ा", es: "Grande", fr: "Grand", de: "Groß", pt: "Grande", ru: "Крупный" },
  "Wallpaper chat": { en: "Chat wallpaper", zh: "聊天壁纸", ja: "チャット壁紙", ko: "채팅 배경화면", ar: "خلفية المحادثة", hi: "चैट वॉलपेपर", es: "Fondo de chat", fr: "Fond de discussion", de: "Chat-Hintergrundbild", pt: "Papel de parede do chat", ru: "Обои чата" },
  "Pilih foto wallpaper": { en: "Choose wallpaper photo", zh: "选择壁纸照片", ja: "壁紙の写真を選択", ko: "배경화면 사진 선택", ar: "اختر صورة الخلفية", hi: "वॉलपेपर फ़ोटो चुनें", es: "Elige foto de fondo", fr: "Choisissez une photo de fond", de: "Hintergrundfoto wählen", pt: "Escolha a foto de fundo", ru: "Выберите фото обоев" },
  "Wallpaper untuk semua ruang": { en: "Wallpaper for all rooms", zh: "所有房间的壁纸", ja: "すべてのルームの壁紙", ko: "모든 룸 배경화면", ar: "خلفية لكل الغرف", hi: "सभी कक्षों के लिए वॉलपेपर", es: "Fondo para todas las salas", fr: "Fond pour tous les salons", de: "Hintergrund für alle Räume", pt: "Papel de parede para todas as salas", ru: "Обои для всех комнат" },
  "Wallpaper ruang ini": { en: "This room's wallpaper", zh: "此房间的壁纸", ja: "このルームの壁紙", ko: "이 룸 배경화면", ar: "خلفية هذه الغرفة", hi: "इस कक्ष का वॉलपेपर", es: "Fondo de esta sala", fr: "Fond de ce salon", de: "Hintergrund dieses Raums", pt: "Papel de parede desta sala", ru: "Обои этой комнаты" },
  "Hapus wallpaper": { en: "Remove wallpaper", zh: "移除壁纸", ja: "壁紙を削除", ko: "배경화면 제거", ar: "إزالة الخلفية", hi: "वॉलपेपर हटाएँ", es: "Quitar fondo", fr: "Retirer le fond", de: "Hintergrund entfernen", pt: "Remover papel de parede", ru: "Убрать обои" },
  "Foto dari galeri dipakai sebagai latar chat. Bisa untuk semua ruang atau khusus ruang ini.": { en: "A gallery photo becomes the chat background. Apply to all rooms or just this room.", zh: "将相册照片设为聊天背景。可用于所有房间或仅此房间。", ja: "ギャラリーの写真をチャット背景にします。全ルームまたはこのルームだけに適用できます。", ko: "갤러리 사진을 채팅 배경으로 사용합니다. 모든 룸 또는 이 룸에만 적용할 수 있습니다.", ar: "تصبح صورة من المعرض خلفية للمحادثة. طبّقها على كل الغرف أو هذه الغرفة فقط.", hi: "गैलरी की फ़ोटो चैट पृष्ठभूमि बनती है। सभी कक्षों या केवल इस कक्ष पर लागू करें।", es: "Una foto de la galería será el fondo del chat. Aplícala a todas las salas o solo a esta.", fr: "Une photo de la galerie devient le fond du chat. Pour tous les salons ou celui-ci seulement.", de: "Ein Galeriefoto wird Chat-Hintergrund. Für alle Räume oder nur diesen Raum.", pt: "Uma foto da galeria vira o fundo do chat. Aplique a todas as salas ou só a esta.", ru: "Фото из галереи станет фоном чата. Примените ко всем комнатам или только к этой." },
  "Wallpaper dipasang.": { en: "Wallpaper set.", zh: "壁纸已设置。", ja: "壁紙を設定しました。", ko: "배경화면이 설정되었습니다.", ar: "تم تعيين الخلفية.", hi: "वॉलपेपर लगाया गया।", es: "Fondo aplicado.", fr: "Fond appliqué.", de: "Hintergrund gesetzt.", pt: "Papel de parede aplicado.", ru: "Обои установлены." },
  "Wallpaper dihapus.": { en: "Wallpaper removed.", zh: "壁纸已移除。", ja: "壁紙を削除しました。", ko: "배경화면이 제거되었습니다.", ar: "تمت إزالة الخلفية.", hi: "वॉलपेपर हटाया गया।", es: "Fondo eliminado.", fr: "Fond retiré.", de: "Hintergrund entfernt.", pt: "Papel de parede removido.", ru: "Обои убраны." },
  "Memuat NexoraTalk…": { en: "Loading NexoraTalk…", zh: "正在加载 NexoraTalk…", ja: "NexoraTalk を読み込み中…", ko: "NexoraTalk 로딩 중…", ar: "جارٍ تحميل NexoraTalk…", hi: "NexoraTalk लोड हो रहा है…", es: "Cargando NexoraTalk…", fr: "Chargement de NexoraTalk…", de: "NexoraTalk wird geladen…", pt: "Carregando NexoraTalk…", ru: "Загрузка NexoraTalk…" },
  "Terjadi kesalahan saat membuka aplikasi.": { en: "Something went wrong while opening the app.", zh: "打开应用时出错。", ja: "アプリを開くときにエラーが発生しました。", ko: "앱을 여는 중 오류가 발생했습니다.", ar: "حدث خطأ أثناء فتح التطبيق.", hi: "ऐप खोलते समय त्रुटि हुई।", es: "Algo salió mal al abrir la app.", fr: "Une erreur est survenue à l'ouverture de l'app.", de: "Beim Öffnen der App ist ein Fehler aufgetreten.", pt: "Algo deu errado ao abrir o app.", ru: "При открытии приложения произошла ошибка." },
  "Muat ulang": { en: "Reload", zh: "重新加载", ja: "再読み込み", ko: "새로고침", ar: "إعادة التحميل", hi: "पुनः लोड करें", es: "Recargar", fr: "Recharger", de: "Neu laden", pt: "Recarregar", ru: "Перезагрузить" },
  "Jadwal": { en: "Schedule", zh: "日程", ja: "予定", ko: "일정", ar: "الجدول", hi: "कार्यक्रम", es: "Horario", fr: "Programme", de: "Zeitplan", pt: "Agenda", ru: "Расписание" },
  "Belum ada slot hari ini.": { en: "No slots today yet.", zh: "今天还没有时段。", ja: "今日のスロットはまだありません。", ko: "오늘 슬롯이 아직 없습니다.", ar: "لا مواعيد اليوم بعد.", hi: "आज अभी कोई स्लॉट नहीं।", es: "Aún no hay horarios hoy.", fr: "Aucun créneau aujourd'hui.", de: "Heute noch keine Slots.", pt: "Ainda sem horários hoje.", ru: "Слотов на сегодня пока нет." },
  "Belum ada kabar di 20 pesan terakhir.": { en: "No news in the last 20 messages.", zh: "最近20条消息中没有动态。", ja: "直近20件のメッセージに情報はありません。", ko: "최근 20개 메시지에 소식이 없습니다.", ar: "لا أخبار في آخر 20 رسالة.", hi: "पिछले 20 संदेशों में कोई खबर नहीं।", es: "Sin novedades en los últimos 20 mensajes.", fr: "Aucune nouvelle dans les 20 derniers messages.", de: "Keine Neuigkeiten in den letzten 20 Nachrichten.", pt: "Sem novidades nas últimas 20 mensagens.", ru: "Нет новостей в последних 20 сообщениях." },
  "semua hadir": { en: "all present", zh: "全部到齐", ja: "全員出席", ko: "전원 출석", ar: "الجميع حاضر", hi: "सभी उपस्थित", es: "todos presentes", fr: "tous présents", de: "alle anwesend", pt: "todos presentes", ru: "все присутствуют" },
  "belum ada": { en: "none yet", zh: "暂无", ja: "まだなし", ko: "아직 없음", ar: "لا أحد بعد", hi: "अभी कोई नहीं", es: "ninguno aún", fr: "aucun pour l'instant", de: "noch keiner", pt: "nenhum ainda", ru: "пока никого" },
  "minta": { en: "asked for", zh: "请求", ja: "依頼", ko: "요청", ar: "طلب", hi: "माँगा", es: "pidió", fr: "a demandé", de: "bat um", pt: "pediu", ru: "запросил" },
  "status upload": { en: "upload status", zh: "上传状态", ja: "アップロード状況", ko: "업로드 상태", ar: "حالة الرفع", hi: "अपलोड स्थिति", es: "estado de subida", fr: "état des envois", de: "Upload-Status", pt: "status de envio", ru: "статус загрузок" },
  "absen": { en: "check-in", zh: "签到", ja: "出席確認", ko: "출석", ar: "تسجيل الحضور", hi: "उपस्थिति", es: "asistencia", fr: "appel", de: "Anwesenheit", pt: "presença", ru: "перекличка" },
  "jadwal": { en: "schedule", zh: "日程", ja: "予定", ko: "일정", ar: "الجدول", hi: "कार्यक्रम", es: "horario", fr: "programme", de: "Zeitplan", pt: "agenda", ru: "расписание" },
  "dan": { en: "and", zh: "和", ja: "と", ko: "및", ar: "و", hi: "और", es: "y", fr: "et", de: "und", pt: "e", ru: "и" },
  "slot hari ini": { en: "slots today", zh: "今日时段", ja: "今日のスロット", ko: "오늘 슬롯", ar: "مواعيد اليوم", hi: "आज के स्लॉट", es: "horarios de hoy", fr: "créneaux du jour", de: "Slots heute", pt: "horários de hoje", ru: "слотов сегодня" },
  "Yang nunggu": { en: "Waiting on", zh: "等待", ja: "待ち", ko: "대기 중", ar: "بانتظار", hi: "प्रतीक्षा में", es: "Esperando a", fr: "En attente de", de: "Wartet auf", pt: "Aguardando", ru: "Ожидает" },
  "nggak ada — semua slot hari ini sudah beres, tinggal nunggu jam tayang.": { en: "nothing — all of today's slots are done, just waiting for publish time.", zh: "没有 — 今天的时段都已完成，只等发布时间。", ja: "なし — 今日のスロットはすべて完了、公開時刻を待つだけです。", ko: "없음 — 오늘 슬롯이 모두 완료되어 게시 시간만 기다립니다.", ar: "لا شيء — كل مواعيد اليوم منجزة، بانتظار وقت النشر فقط.", hi: "कुछ नहीं — आज के सभी स्लॉट पूरे हैं, बस प्रकाशन समय की प्रतीक्षा है।", es: "nada: todos los horarios de hoy están listos, solo falta la hora de publicación.", fr: "rien : tous les créneaux du jour sont terminés, il ne reste que l'heure de publication.", de: "nichts — alle heutigen Slots sind erledigt, nur die Veröffentlichungszeit fehlt.", pt: "nada — todos os horários de hoje estão prontos, só falta a hora de publicar.", ru: "ничего — все слоты на сегодня готовы, осталось время публикации." },
  "pesan terakhir di room ini": { en: "last messages in this room", zh: "此房间的最近消息", ja: "このルームの直近メッセージ", ko: "이 룸의 최근 메시지", ar: "آخر الرسائل في هذه الغرفة", hi: "इस कक्ष के अंतिम संदेश", es: "últimos mensajes de esta sala", fr: "derniers messages de ce salon", de: "letzte Nachrichten in diesem Raum", pt: "últimas mensagens desta sala", ru: "последних сообщений в этой комнате" },
  "Ringkasan {n} pesan terakhir di room ini, {owner}:": { en: "Summary of the last {n} messages in this room, {owner}:", zh: "此房间最近 {n} 条消息的总结，{owner}：", ja: "このルームの直近 {n} 件の要約、{owner}：", ko: "이 룸 최근 {n}개 메시지 요약, {owner}:", ar: "ملخص آخر {n} رسالة في هذه الغرفة، {owner}:", hi: "इस कक्ष के अंतिम {n} संदेशों का सारांश, {owner}:", es: "Resumen de los últimos {n} mensajes de esta sala, {owner}:", fr: "Résumé des {n} derniers messages de ce salon, {owner} :", de: "Zusammenfassung der letzten {n} Nachrichten in diesem Raum, {owner}:", pt: "Resumo das últimas {n} mensagens desta sala, {owner}:", ru: "Сводка последних {n} сообщений в этой комнате, {owner}:" },
  "{owner} minta {parts}.": { en: "{owner} asked for {parts}.", zh: "{owner} 请求 {parts}。", ja: "{owner} が {parts} を依頼しました。", ko: "{owner}님이 {parts}을(를) 요청했습니다.", ar: "طلب {owner} {parts}.", hi: "{owner} ने {parts} माँगा।", es: "{owner} pidió {parts}.", fr: "{owner} a demandé {parts}.", de: "{owner} bat um {parts}.", pt: "{owner} pediu {parts}.", ru: "{owner} запросил: {parts}." },
  "Absen: {names} semua hadir.": { en: "Check-in: {names} — all present.", zh: "签到：{names} — 全部到齐。", ja: "出席確認：{names} — 全員出席。", ko: "출석: {names} — 전원 출석.", ar: "الحضور: {names} — الجميع حاضر.", hi: "उपस्थिति: {names} — सभी उपस्थित।", es: "Asistencia: {names} — todos presentes.", fr: "Appel : {names} — tous présents.", de: "Anwesenheit: {names} — alle anwesend.", pt: "Presença: {names} — todos presentes.", ru: "Перекличка: {names} — все присутствуют." },
  "Absen: yang sudah hadir {names}.": { en: "Check-in: present so far {names}.", zh: "签到：已到 {names}。", ja: "出席確認：出席済み {names}。", ko: "출석: 현재까지 {names}.", ar: "الحضور: الحاضرون حتى الآن {names}.", hi: "उपस्थिति: अब तक उपस्थित {names}।", es: "Asistencia: presentes hasta ahora {names}.", fr: "Appel : présents pour l'instant {names}.", de: "Anwesenheit: bisher anwesend {names}.", pt: "Presença: presentes até agora {names}.", ru: "Перекличка: присутствуют пока {names}." },
  "Yang nunggu {owner}: {list}.": { en: "Waiting on {owner}: {list}.", zh: "等待 {owner}：{list}。", ja: "{owner} 待ち：{list}。", ko: "{owner} 대기 중: {list}.", ar: "بانتظار {owner}: {list}.", hi: "{owner} की प्रतीक्षा: {list}।", es: "Esperando a {owner}: {list}.", fr: "En attente de {owner} : {list}.", de: "Wartet auf {owner}: {list}.", pt: "Aguardando {owner}: {list}.", ru: "Ожидает {owner}: {list}." },
  "Yang nunggu {owner}: nggak ada — semua slot hari ini sudah beres, tinggal nunggu jam tayang.": { en: "Waiting on {owner}: nothing — all of today's slots are done, just waiting for publish time.", zh: "等待 {owner}：没有 — 今天的时段都已完成，只等发布时间。", ja: "{owner} 待ち：なし — 今日のスロットはすべて完了、公開時刻を待つだけです。", ko: "{owner} 대기 중: 없음 — 오늘 슬롯이 모두 완료되어 게시 시간만 기다립니다.", ar: "بانتظار {owner}: لا شيء — كل مواعيد اليوم منجزة، بانتظار وقت النشر فقط.", hi: "{owner} की प्रतीक्षा: कुछ नहीं — आज के सभी स्लॉट पूरे हैं, बस प्रकाशन समय की प्रतीक्षा है।", es: "Esperando a {owner}: nada — todos los horarios de hoy están listos, solo falta la hora de publicación.", fr: "En attente de {owner} : rien — tous les créneaux du jour sont terminés, il ne reste que l'heure de publication.", de: "Wartet auf {owner}: nichts — alle heutigen Slots sind erledigt, nur die Veröffentlichungszeit fehlt.", pt: "Aguardando {owner}: nada — todos os horários de hoje estão prontos, só falta a hora de publicar.", ru: "Ожидает {owner}: ничего — все слоты на сегодня готовы, осталось время публикации." },
  "{alias}: belum ada kabar di 20 pesan terakhir.": { en: "{alias}: no news in the last 20 messages.", zh: "{alias}：最近20条消息中没有动态。", ja: "{alias}：直近20件に情報なし。", ko: "{alias}: 최근 20개 메시지에 소식 없음.", ar: "{alias}: لا أخبار في آخر 20 رسالة.", hi: "{alias}: पिछले 20 संदेशों में कोई खबर नहीं।", es: "{alias}: sin novedades en los últimos 20 mensajes.", fr: "{alias} : aucune nouvelle dans les 20 derniers messages.", de: "{alias}: keine Neuigkeiten in den letzten 20 Nachrichten.", pt: "{alias}: sem novidades nas últimas 20 mensagens.", ru: "{alias}: нет новостей в последних 20 сообщениях." },
  "dari": { en: "of", zh: "/", ja: "/", ko: "/", ar: "من", hi: "में से", es: "de", fr: "sur", de: "von", pt: "de", ru: "из" },
  "anggota online": { en: "members online", zh: "成员在线", ja: "メンバーがオンライン", ko: "멤버 온라인", ar: "أعضاء متصلون", hi: "सदस्य ऑनलाइन", es: "miembros en línea", fr: "membres en ligne", de: "Mitglieder online", pt: "membros online", ru: "участников в сети" },
  "upload": { en: "uploads", zh: "上传", ja: "アップロード", ko: "업로드", ar: "الرفع", hi: "अपलोड", es: "subidas", fr: "envois", de: "Uploads", pt: "envios", ru: "загрузки" },
  "Muse": { en: "Muse", zh: "Muse", ja: "Muse", ko: "Muse", ar: "Muse", hi: "Muse", es: "Muse", fr: "Muse", de: "Muse", pt: "Muse", ru: "Muse" },
  "Akun Muse": { en: "Muse account", zh: "Muse 账号", ja: "Muse アカウント", ko: "Muse 계정", ar: "حساب Muse", hi: "Muse खाता", es: "Cuenta Muse", fr: "Compte Muse", de: "Muse-Konto", pt: "Conta Muse", ru: "Аккаунт Muse" },
  "Kuota": { en: "Quota", zh: "配额", ja: "クォータ", ko: "할당량", ar: "الحصة", hi: "कोटा", es: "Cuota", fr: "Quota", de: "Kontingent", pt: "Cota", ru: "Квота" },
  "Jadwal hari ini:": { en: "Today's schedule:", zh: "今日日程：", ja: "今日の予定：", ko: "오늘 일정:", ar: "جدول اليوم:", hi: "आज का कार्यक्रम:", es: "Horario de hoy:", fr: "Programme du jour :", de: "Heutiger Zeitplan:", pt: "Agenda de hoje:", ru: "Расписание на сегодня:" },
  "Tidak ada slot.": { en: "No slots.", zh: "没有时段。", ja: "スロットなし。", ko: "슬롯 없음.", ar: "لا مواعيد.", hi: "कोई स्लॉट नहीं।", es: "Sin horarios.", fr: "Aucun créneau.", de: "Keine Slots.", pt: "Sem horários.", ru: "Слотов нет." },
  "Hapus grup ini?": { en: "Delete this group?", zh: "删除此群组？", ja: "このグループを削除しますか？", ko: "이 그룹을 삭제할까요?", ar: "حذف هذه المجموعة؟", hi: "यह समूह हटाएँ?", es: "¿Eliminar este grupo?", fr: "Supprimer ce groupe ?", de: "Diese Gruppe löschen?", pt: "Excluir este grupo?", ru: "Удалить эту группу?" },
  "Hapus akun ini?": { en: "Delete this account?", zh: "删除此账号？", ja: "このアカウントを削除しますか？", ko: "이 계정을 삭제할까요?", ar: "حذف هذا الحساب؟", hi: "यह खाता हटाएँ?", es: "¿Eliminar esta cuenta?", fr: "Supprimer ce compte ?", de: "Dieses Konto löschen?", pt: "Excluir esta conta?", ru: "Удалить этот аккаунт?" },
  "Akun dan sesinya dihapus dari perangkat ini.": { en: "The account and its session are removed from this device.", zh: "账号及其会话将从此设备移除。", ja: "アカウントとセッションがこのデバイスから削除されます。", ko: "계정과 세션이 이 기기에서 제거됩니다.", ar: "يُزال الحساب وجلسته من هذا الجهاز.", hi: "खाता और उसका सत्र इस डिवाइस से हटाया जाएगा।", es: "La cuenta y su sesión se eliminan de este dispositivo.", fr: "Le compte et sa session sont retirés de cet appareil.", de: "Konto und Sitzung werden von diesem Gerät entfernt.", pt: "A conta e sua sessão são removidas deste dispositivo.", ru: "Аккаунт и его сессия будут удалены с этого устройства." },
  "Grup dan riwayat pesannya dihapus.": { en: "The group and its message history are deleted.", zh: "群组及其消息记录将被删除。", ja: "グループとメッセージ履歴が削除されます。", ko: "그룹과 메시지 기록이 삭제됩니다.", ar: "تُحذف المجموعة وسجل رسائلها.", hi: "समूह और उसका संदेश इतिहास हटाया जाएगा।", es: "El grupo y su historial se eliminan.", fr: "Le groupe et son historique sont supprimés.", de: "Gruppe und Nachrichtenverlauf werden gelöscht.", pt: "O grupo e seu histórico são excluídos.", ru: "Группа и её история сообщений будут удалены." },
  "Kosongkan semua pesan di ruang ini?": { en: "Clear all messages in this room?", zh: "清空此房间的所有消息？", ja: "このルームの全メッセージを消去しますか？", ko: "이 룸의 모든 메시지를 비울까요?", ar: "مسح كل رسائل هذه الغرفة؟", hi: "इस कक्ष के सभी संदेश साफ़ करें?", es: "¿Borrar todos los mensajes de esta sala?", fr: "Effacer tous les messages de ce salon ?", de: "Alle Nachrichten in diesem Raum leeren?", pt: "Limpar todas as mensagens desta sala?", ru: "Очистить все сообщения в этой комнате?" },
  "Lampiran": { en: "Attachment", zh: "附件", ja: "添付", ko: "첨부", ar: "مرفق", hi: "अनुलग्नक", es: "Adjunto", fr: "Pièce jointe", de: "Anhang", pt: "Anexo", ru: "Вложение" },
  "Foto": { en: "Photo", zh: "照片", ja: "写真", ko: "사진", ar: "صورة", hi: "फ़ोटो", es: "Foto", fr: "Photo", de: "Foto", pt: "Foto", ru: "Фото" },
  "Video": { en: "Video", zh: "视频", ja: "動画", ko: "동영상", ar: "فيديو", hi: "वीडियो", es: "Video", fr: "Vidéo", de: "Video", pt: "Vídeo", ru: "Видео" },
  "terlampir di aplikasi NexoraTalk": { en: "attached in the NexoraTalk app", zh: "已在 NexoraTalk 应用中附加", ja: "NexoraTalk アプリに添付", ko: "NexoraTalk 앱에 첨부됨", ar: "مرفق في تطبيق NexoraTalk", hi: "NexoraTalk ऐप में संलग्न", es: "adjunto en la app NexoraTalk", fr: "joint dans l'app NexoraTalk", de: "in der NexoraTalk-App angehängt", pt: "anexado no app NexoraTalk", ru: "приложено в приложении NexoraTalk" },
  "terlalu besar (maks 8 MB).": { en: "is too large (max 8 MB).", zh: "太大（最大8 MB）。", ja: "大きすぎます（最大8 MB）。", ko: "너무 큽니다 (최대 8 MB).", ar: "كبير جدًا (الحد الأقصى 8 MB).", hi: "बहुत बड़ी है (अधिकतम 8 MB)।", es: "es demasiado grande (máx. 8 MB).", fr: "est trop volumineux (max 8 Mo).", de: "ist zu groß (max. 8 MB).", pt: "é muito grande (máx. 8 MB).", ru: "слишком большой (макс. 8 МБ)." },
  "Pesan disematkan.": { en: "Message pinned.", zh: "消息已置顶。", ja: "メッセージをピン留めしました。", ko: "메시지가 고정되었습니다.", ar: "تم تثبيت الرسالة.", hi: "संदेश पिन किया गया।", es: "Mensaje fijado.", fr: "Message épinglé.", de: "Nachricht angeheftet.", pt: "Mensagem fixada.", ru: "Сообщение закреплено." },
  "Sematan dilepas.": { en: "Pin removed.", zh: "已取消置顶。", ja: "ピンを解除しました。", ko: "고정이 해제되었습니다.", ar: "تمت إزالة التثبيت.", hi: "पिन हटाया गया।", es: "Fijación retirada.", fr: "Épingle retirée.", de: "Anheftung entfernt.", pt: "Fixação removida.", ru: "Закрепление снято." },
  "Pesan tersemat": { en: "Pinned message", zh: "置顶消息", ja: "ピン留めメッセージ", ko: "고정된 메시지", ar: "رسالة مثبتة", hi: "पिन किया संदेश", es: "Mensaje fijado", fr: "Message épinglé", de: "Angeheftete Nachricht", pt: "Mensagem fixada", ru: "Закреплённое сообщение" },
  "Grup dibuat.": { en: "Group created.", zh: "群组已创建。", ja: "グループを作成しました。", ko: "그룹이 만들어졌습니다.", ar: "تم إنشاء المجموعة.", hi: "समूह बनाया गया।", es: "Grupo creado.", fr: "Groupe créé.", de: "Gruppe erstellt.", pt: "Grupo criado.", ru: "Группа создана." },
  "Slot disimpan.": { en: "Slot saved.", zh: "时段已保存。", ja: "スロットを保存しました。", ko: "슬롯이 저장되었습니다.", ar: "تم حفظ الموعد.", hi: "स्लॉट सहेजा गया।", es: "Horario guardado.", fr: "Créneau enregistré.", de: "Slot gespeichert.", pt: "Horário salvo.", ru: "Слот сохранён." },
  "Pesan terjadwal disimpan.": { en: "Scheduled message saved.", zh: "定时消息已保存。", ja: "予約メッセージを保存しました。", ko: "예약 메시지가 저장되었습니다.", ar: "تم حفظ الرسالة المجدولة.", hi: "निर्धारित संदेश सहेजा गया।", es: "Mensaje programado guardado.", fr: "Message programmé enregistré.", de: "Geplante Nachricht gespeichert.", pt: "Mensagem agendada salva.", ru: "Запланированное сообщение сохранено." },
  "Token disimpan.": { en: "Token saved.", zh: "令牌已保存。", ja: "トークンを保存しました。", ko: "토큰이 저장되었습니다.", ar: "تم حفظ الرمز.", hi: "टोकन सहेजा गया।", es: "Token guardado.", fr: "Jeton enregistré.", de: "Token gespeichert.", pt: "Token salvo.", ru: "Токен сохранён." },
  "Token dihapus.": { en: "Token deleted.", zh: "令牌已删除。", ja: "トークンを削除しました。", ko: "토큰이 삭제되었습니다.", ar: "تم حذف الرمز.", hi: "टोकन हटाया गया।", es: "Token eliminado.", fr: "Jeton supprimé.", de: "Token gelöscht.", pt: "Token excluído.", ru: "Токен удалён." },
  "Akun ditambahkan.": { en: "Account added.", zh: "账号已添加。", ja: "アカウントを追加しました。", ko: "계정이 추가되었습니다.", ar: "تمت إضافة الحساب.", hi: "खाता जोड़ा गया।", es: "Cuenta añadida.", fr: "Compte ajouté.", de: "Konto hinzugefügt.", pt: "Conta adicionada.", ru: "Аккаунт добавлен." },
  "Proxy terhubung": { en: "Proxy connected", zh: "代理已连接", ja: "プロキシ接続済み", ko: "프록시 연결됨", ar: "الوكيل متصل", hi: "प्रॉक्सी जुड़ा", es: "Proxy conectado", fr: "Proxy connecté", de: "Proxy verbunden", pt: "Proxy conectado", ru: "Прокси подключён" },
  "Jaringan sistem terhubung": { en: "System network connected", zh: "系统网络已连接", ja: "システムネットワーク接続済み", ko: "시스템 네트워크 연결됨", ar: "شبكة النظام متصلة", hi: "सिस्टम नेटवर्क जुड़ा", es: "Red del sistema conectada", fr: "Réseau système connecté", de: "Systemnetzwerk verbunden", pt: "Rede do sistema conectada", ru: "Системная сеть подключена" },
  "latensi": { en: "latency", zh: "延迟", ja: "レイテンシ", ko: "지연 시간", ar: "زمن الاستجابة", hi: "विलंब", es: "latencia", fr: "latence", de: "Latenz", pt: "latência", ru: "задержка" },
  "IP keluar": { en: "Exit IP", zh: "出口 IP", ja: "出口IP", ko: "출구 IP", ar: "IP الخروج", hi: "निकास IP", es: "IP de salida", fr: "IP de sortie", de: "Ausgangs-IP", pt: "IP de saída", ru: "Выходной IP" },
  "Kata sandi": { en: "Password", zh: "密码", ja: "パスワード", ko: "비밀번호", ar: "كلمة المرور", hi: "पासवर्ड", es: "Contraseña", fr: "Mot de passe", de: "Passwort", pt: "Senha", ru: "Пароль" },
  "PIN salah. Coba lagi.": { en: "Wrong PIN. Try again.", zh: "PIN 错误。请重试。", ja: "PINが違います。再試行してください。", ko: "PIN이 틀렸습니다. 다시 시도하세요.", ar: "PIN خاطئ. حاول مجددًا.", hi: "PIN गलत है। पुनः प्रयास करें।", es: "PIN incorrecto. Inténtalo de nuevo.", fr: "PIN incorrect. Réessayez.", de: "Falsche PIN. Erneut versuchen.", pt: "PIN incorreto. Tente de novo.", ru: "Неверный PIN. Попробуйте ещё раз." },
  "PIN minimal 4 angka.": { en: "PIN must be at least 4 digits.", zh: "PIN 至少4位数字。", ja: "PINは4桁以上にしてください。", ko: "PIN은 최소 4자리여야 합니다.", ar: "يجب أن يكون PIN من 4 أرقام على الأقل.", hi: "PIN कम से कम 4 अंक का हो।", es: "El PIN debe tener al menos 4 dígitos.", fr: "Le PIN doit comporter au moins 4 chiffres.", de: "PIN muss mindestens 4 Ziffern haben.", pt: "O PIN deve ter pelo menos 4 dígitos.", ru: "PIN должен содержать не менее 4 цифр." },
  "Ulangi PIN": { en: "Repeat PIN", zh: "重复 PIN", ja: "PINを再入力", ko: "PIN 다시 입력", ar: "كرر PIN", hi: "PIN दोहराएँ", es: "Repite el PIN", fr: "Répétez le PIN", de: "PIN wiederholen", pt: "Repita o PIN", ru: "Повторите PIN" },
  "PIN tidak sama.": { en: "PINs do not match.", zh: "两次 PIN 不一致。", ja: "PINが一致しません。", ko: "PIN이 일치하지 않습니다.", ar: "رقما PIN غير متطابقين.", hi: "PIN मेल नहीं खाते।", es: "Los PIN no coinciden.", fr: "Les PIN ne correspondent pas.", de: "PINs stimmen nicht überein.", pt: "Os PINs não coincidem.", ru: "PIN-коды не совпадают." },
  "Buat PIN": { en: "Create PIN", zh: "创建 PIN", ja: "PINを作成", ko: "PIN 만들기", ar: "إنشاء PIN", hi: "PIN बनाएँ", es: "Crear PIN", fr: "Créer un PIN", de: "PIN erstellen", pt: "Criar PIN", ru: "Создать PIN" },
  "Masukkan PIN baru": { en: "Enter a new PIN", zh: "输入新 PIN", ja: "新しいPINを入力", ko: "새 PIN 입력", ar: "أدخل PIN جديدًا", hi: "नया PIN डालें", es: "Introduce un PIN nuevo", fr: "Entrez un nouveau PIN", de: "Neue PIN eingeben", pt: "Digite um novo PIN", ru: "Введите новый PIN" },
  "Semua": { en: "All", zh: "全部", ja: "すべて", ko: "전체", ar: "الكل", hi: "सभी", es: "Todo", fr: "Tout", de: "Alle", pt: "Tudo", ru: "Все" },
  "Ming": { en: "Sun", zh: "日", ja: "日", ko: "일", ar: "الأحد", hi: "रवि", es: "dom", fr: "dim", de: "So", pt: "dom", ru: "вс" },
  "Sen": { en: "Mon", zh: "一", ja: "月", ko: "월", ar: "الاثنين", hi: "सोम", es: "lun", fr: "lun", de: "Mo", pt: "seg", ru: "пн" },
  "Sel": { en: "Tue", zh: "二", ja: "火", ko: "화", ar: "الثلاثاء", hi: "मंगल", es: "mar", fr: "mar", de: "Di", pt: "ter", ru: "вт" },
  "Rab": { en: "Wed", zh: "三", ja: "水", ko: "수", ar: "الأربعاء", hi: "बुध", es: "mié", fr: "mer", de: "Mi", pt: "qua", ru: "ср" },
  "Kam": { en: "Thu", zh: "四", ja: "木", ko: "목", ar: "الخميس", hi: "गुरु", es: "jue", fr: "jeu", de: "Do", pt: "qui", ru: "чт" },
  "Jum": { en: "Fri", zh: "五", ja: "金", ko: "금", ar: "الجمعة", hi: "शुक्र", es: "vie", fr: "ven", de: "Fr", pt: "sex", ru: "пт" },
  "Sab": { en: "Sat", zh: "六", ja: "土", ko: "토", ar: "السبت", hi: "शनि", es: "sáb", fr: "sam", de: "Sa", pt: "sáb", ru: "сб" },
  "Kontak": { en: "Contacts", zh: "联系人", ja: "連絡先", ko: "연락처", ar: "جهات الاتصال", hi: "संपर्क", es: "Contactos", fr: "Contacts", de: "Kontakte", pt: "Contatos", ru: "Контакты" },
  "kontak online": { en: "contacts online", zh: "联系人在线", ja: "連絡先がオンライン", ko: "연락처 온라인", ar: "جهات اتصال متصلة", hi: "संपर्क ऑनलाइन", es: "contactos en línea", fr: "contacts en ligne", de: "Kontakte online", pt: "contatos online", ru: "контактов в сети" },
  "Profil": { en: "Profile", zh: "个人资料", ja: "プロフィール", ko: "프로필", ar: "الملف الشخصي", hi: "प्रोफ़ाइल", es: "Perfil", fr: "Profil", de: "Profil", pt: "Perfil", ru: "Профиль" },
  "Keamanan": { en: "Security", zh: "安全", ja: "セキュリティ", ko: "보안", ar: "الأمان", hi: "सुरक्षा", es: "Seguridad", fr: "Sécurité", de: "Sicherheit", pt: "Segurança", ru: "Безопасность" },
  "Kembali": { en: "Back", zh: "返回", ja: "戻る", ko: "뒤로", ar: "رجوع", hi: "वापस", es: "Atrás", fr: "Retour", de: "Zurück", pt: "Voltar", ru: "Назад" },
  "Foto, nama & status": { en: "Photo, name & status", zh: "照片、名称与状态", ja: "写真・名前・ステータス", ko: "사진, 이름 및 상태", ar: "الصورة والاسم والحالة", hi: "फोटो, नाम और स्थिति", es: "Foto, nombre y estado", fr: "Photo, nom et statut", de: "Foto, Name & Status", pt: "Foto, nome e status", ru: "Фото, имя и статус" },
  "VPN & cek IP · Token": { en: "VPN & IP check · Token", zh: "VPN 与 IP 检查 · 令牌", ja: "VPN と IP 確認 · トークン", ko: "VPN 및 IP 확인 · 토큰", ar: "VPN وفحص IP · الرمز", hi: "VPN और IP जाँच · टोकन", es: "VPN y revisión de IP · Token", fr: "VPN et vérification IP · Jeton", de: "VPN & IP-Prüfung · Token", pt: "VPN e verificação de IP · Token", ru: "VPN и проверка IP · Токен" },
  "VPN Aktif · Token": { en: "VPN On · Token", zh: "VPN 已开启 · 令牌", ja: "VPN オン · トークン", ko: "VPN 켜짐 · 토큰", ar: "VPN مفعّل · الرمز", hi: "VPN चालू · टोकन", es: "VPN activado · Token", fr: "VPN activé · Jeton", de: "VPN an · Token", pt: "VPN ligado · Token", ru: "VPN включён · Токен" },
  "VPN Mati · Token": { en: "VPN Off · Token", zh: "VPN 已关闭 · 令牌", ja: "VPN オフ · トークン", ko: "VPN 꺼짐 · 토큰", ar: "VPN متوقف · الرمز", hi: "VPN बंद · टोकन", es: "VPN desactivado · Token", fr: "VPN désactivé · Jeton", de: "VPN aus · Token", pt: "VPN desligado · Token", ru: "VPN выключен · Токен" },
  "Kunci aplikasi aktif": { en: "App lock on", zh: "应用锁已开启", ja: "アプリロック有効", ko: "앱 잠금 켜짐", ar: "قفل التطبيق مفعّل", hi: "ऐप लॉक चालू", es: "Bloqueo activado", fr: "Verrouillage activé", de: "App-Sperre an", pt: "Bloqueio ligado", ru: "Блокировка включена" },
  "Kunci aplikasi mati": { en: "App lock off", zh: "应用锁已关闭", ja: "アプリロック無効", ko: "앱 잠금 꺼짐", ar: "قفل التطبيق متوقف", hi: "ऐप लॉक बंद", es: "Bloqueo desactivado", fr: "Verrouillage désactivé", de: "App-Sperre aus", pt: "Bloqueio desligado", ru: "Блокировка выключена" },
  "Notifikasi aktif": { en: "Notifications on", zh: "通知已开启", ja: "通知オン", ko: "알림 켜짐", ar: "الإشعارات مفعّلة", hi: "सूचनाएँ चालू", es: "Notificaciones activadas", fr: "Notifications activées", de: "Benachrichtigungen an", pt: "Notificações ligadas", ru: "Уведомления включены" },
  "Notifikasi mati": { en: "Notifications off", zh: "通知已关闭", ja: "通知オフ", ko: "알림 꺼짐", ar: "الإشعارات متوقفة", hi: "सूचनाएँ बंद", es: "Notificaciones desactivadas", fr: "Notifications désactivées", de: "Benachrichtigungen aus", pt: "Notificações desligadas", ru: "Уведомления выключены" },
  "Versi 1.0.0 · Cadangan · Komunitas": { en: "Version 1.0.0 · Backup · Community", zh: "版本 1.0.0 · 备份 · 社区", ja: "バージョン 1.0.0 · バックアップ · コミュニティ", ko: "버전 1.0.0 · 백업 · 커뮤니티", ar: "الإصدار 1.0.0 · النسخ الاحتياطي · المجتمع", hi: "संस्करण 1.0.0 · बैकअप · समुदाय", es: "Versión 1.0.0 · Copia · Comunidad", fr: "Version 1.0.0 · Sauvegarde · Communauté", de: "Version 1.0.0 · Sicherung · Community", pt: "Versão 1.0.0 · Backup · Comunidade", ru: "Версия 1.0.0 · Резервная копия · Сообщество" },
  "Ikon": { en: "Icon", zh: "图标", ja: "アイコン", ko: "아이콘", ar: "الأيقونة", hi: "आइकन", es: "Icono", fr: "Icône", de: "Symbol", pt: "Ícone", ru: "Значок" },
  "Ganti foto": { en: "Change photo", zh: "更换照片", ja: "写真を変更", ko: "사진 변경", ar: "تغيير الصورة", hi: "फोटो बदलें", es: "Cambiar foto", fr: "Changer la photo", de: "Foto ändern", pt: "Trocar foto", ru: "Сменить фото" },
  "Hapus foto": { en: "Remove photo", zh: "删除照片", ja: "写真を削除", ko: "사진 삭제", ar: "حذف الصورة", hi: "फोटो हटाएँ", es: "Eliminar foto", fr: "Supprimer la photo", de: "Foto entfernen", pt: "Remover foto", ru: "Удалить фото" },
  "Ketuk foto untuk memilih foto dari galeri.": { en: "Tap the photo to pick one from your gallery.", zh: "点击照片从相册中选择。", ja: "写真をタップしてギャラリーから選択してください。", ko: "사진을 눌러 갤러리에서 선택하세요.", ar: "اضغط على الصورة لاختيار صورة من المعرض.", hi: "गैलरी से चुनने के लिए फोटो टैप करें।", es: "Toca la foto para elegir una de la galería.", fr: "Touchez la photo pour en choisir une dans la galerie.", de: "Tippe auf das Foto, um eines aus der Galerie zu wählen.", pt: "Toque na foto para escolher da galeria.", ru: "Нажмите на фото, чтобы выбрать из галереи." },
  "Simpan nama": { en: "Save name", zh: "保存名称", ja: "名前を保存", ko: "이름 저장", ar: "حفظ الاسم", hi: "नाम सहेजें", es: "Guardar nombre", fr: "Enregistrer le nom", de: "Name speichern", pt: "Salvar nome", ru: "Сохранить имя" },
  "Status bebas": { en: "Custom status", zh: "自定义状态", ja: "カスタムステータス", ko: "사용자 지정 상태", ar: "حالة مخصصة", hi: "कस्टम स्थिति", es: "Estado personalizado", fr: "Statut personnalisé", de: "Eigener Status", pt: "Status personalizado", ru: "Свой статус" },
  "mis. Sibuk produksi Reels…": { en: "e.g. Busy producing Reels…", zh: "例：忙于制作 Reels…", ja: "例：Reels 制作で忙しい…", ko: "예: Reels 제작 중…", ar: "مثال: مشغول بإنتاج Reels…", hi: "उदा. Reels बनाने में व्यस्त…", es: "ej. Ocupado produciendo Reels…", fr: "ex. Occupé à produire des Reels…", de: "z. B. Beschäftigt mit Reels…", pt: "ex. Ocupado produzindo Reels…", ru: "напр. Занят производством Reels…" },
  "Simpan status": { en: "Save status", zh: "保存状态", ja: "ステータスを保存", ko: "상태 저장", ar: "حفظ الحالة", hi: "स्थिति सहेजें", es: "Guardar estado", fr: "Enregistrer le statut", de: "Status speichern", pt: "Salvar status", ru: "Сохранить статус" },
  "Hapus status": { en: "Clear status", zh: "清除状态", ja: "ステータスを消去", ko: "상태 지우기", ar: "مسح الحالة", hi: "स्थिति हटाएँ", es: "Borrar estado", fr: "Effacer le statut", de: "Status löschen", pt: "Limpar status", ru: "Сбросить статус" },
  "Sibuk": { en: "Busy", zh: "忙碌", ja: "多忙", ko: "바쁨", ar: "مشغول", hi: "व्यस्त", es: "Ocupado", fr: "Occupé", de: "Beschäftigt", pt: "Ocupado", ru: "Занят" },
  "Tidur": { en: "Sleeping", zh: "睡觉", ja: "睡眠中", ko: "자는 중", ar: "نائم", hi: "सो रहा हूँ", es: "Durmiendo", fr: "Endormi", de: "Schläft", pt: "Dormindo", ru: "Спит" },
  "Status tampil di profil, lingkaran cerita, dan daftar Kontak. Tulis bebas semaumu.": { en: "Your status shows on your profile, story ring, and the Contacts list. Write anything you like.", zh: "状态会显示在个人资料、故事圈和联系人列表中。随意填写。", ja: "ステータスはプロフィール、ストーリーリング、連絡先一覧に表示されます。自由に書けます。", ko: "상태는 프로필, 스토리 링, 연락처 목록에 표시됩니다. 자유롭게 입력하세요.", ar: "تظهر حالتك في ملفك وحلقة القصص وقائمة جهات الاتصال. اكتب ما تشاء.", hi: "स्थिति प्रोफ़ाइल, स्टोरी रिंग और संपर्क सूची में दिखती है। मनचाहा लिखें।", es: "Tu estado se muestra en tu perfil, el círculo de historias y la lista de contactos. Escribe lo que quieras.", fr: "Votre statut s'affiche sur le profil, l'anneau des stories et la liste des contacts. Écrivez ce que vous voulez.", de: "Dein Status erscheint im Profil, im Story-Ring und in der Kontaktliste. Schreibe, was du magst.", pt: "Seu status aparece no perfil, no anel de stories e na lista de contatos. Escreva o que quiser.", ru: "Статус показывается в профиле, кольце историй и списке контактов. Пишите что угодно." },
  "Foto profil diganti.": { en: "Profile photo changed.", zh: "头像已更换。", ja: "プロフィール写真を変更しました。", ko: "프로필 사진이 변경되었습니다.", ar: "تم تغيير صورة الملف الشخصي.", hi: "प्रोफ़ाइल फोटो बदल गया।", es: "Foto de perfil cambiada.", fr: "Photo de profil modifiée.", de: "Profilfoto geändert.", pt: "Foto de perfil alterada.", ru: "Фото профиля изменено." },
  "Foto profil dihapus.": { en: "Profile photo removed.", zh: "头像已删除。", ja: "プロフィール写真を削除しました。", ko: "프로필 사진이 삭제되었습니다.", ar: "تم حذف صورة الملف الشخصي.", hi: "प्रोफ़ाइल फोटो हट गया।", es: "Foto de perfil eliminada.", fr: "Photo de profil supprimée.", de: "Profilfoto entfernt.", pt: "Foto de perfil removida.", ru: "Фото профиля удалено." },
  "Status disimpan.": { en: "Status saved.", zh: "状态已保存。", ja: "ステータスを保存しました。", ko: "상태가 저장되었습니다.", ar: "تم حفظ الحالة.", hi: "स्थिति सहेजी गई।", es: "Estado guardado.", fr: "Statut enregistré.", de: "Status gespeichert.", pt: "Status salvo.", ru: "Статус сохранён." },
  "Foto itu tidak bisa dibaca. Coba foto lain ya.": { en: "That photo could not be read. Try another one.", zh: "无法读取该照片。请换一张。", ja: "その写真を読み込めませんでした。別の写真をお試しください。", ko: "그 사진을 읽을 수 없습니다. 다른 사진을 시도하세요.", ar: "تعذّرت قراءة تلك الصورة. جرّب صورة أخرى.", hi: "वह फोटो पढ़ा नहीं जा सका। दूसरा आज़माएँ।", es: "No se pudo leer esa foto. Prueba con otra.", fr: "Impossible de lire cette photo. Essayez-en une autre.", de: "Dieses Foto konnte nicht gelesen werden. Versuche ein anderes.", pt: "Não foi possível ler essa foto. Tente outra.", ru: "Не удалось прочитать это фото. Попробуйте другое." },
  "Ganti foto akun": { en: "Change account photo", zh: "更换账号照片", ja: "アカウント写真を変更", ko: "계정 사진 변경", ar: "تغيير صورة الحساب", hi: "खाता फोटो बदलें", es: "Cambiar foto de la cuenta", fr: "Changer la photo du compte", de: "Kontofoto ändern", pt: "Trocar foto da conta", ru: "Сменить фото аккаунта" },
  "Pakai foto akun": { en: "Use account photo", zh: "使用账号照片", ja: "アカウント写真を使う", ko: "계정 사진 사용", ar: "استخدام صورة الحساب", hi: "खाता फोटो उपयोग करें", es: "Usar foto de la cuenta", fr: "Utiliser la photo du compte", de: "Kontofoto verwenden", pt: "Usar foto da conta", ru: "Использовать фото аккаунта" },
  "🖼️ Ganti foto akun": { en: "🖼️ Change account photo", zh: "🖼️ 更换账号照片", ja: "🖼️ アカウント写真を変更", ko: "🖼️ 계정 사진 변경", ar: "🖼️ تغيير صورة الحساب", hi: "🖼️ खाता फोटो बदलें", es: "🖼️ Cambiar foto de la cuenta", fr: "🖼️ Changer la photo du compte", de: "🖼️ Kontofoto ändern", pt: "🖼️ Trocar foto da conta", ru: "🖼️ Сменить фото аккаунта" },
  "↩️ Pakai foto akun": { en: "↩️ Use account photo", zh: "↩️ 使用账号照片", ja: "↩️ アカウント写真を使う", ko: "↩️ 계정 사진 사용", ar: "↩️ استخدام صورة الحساب", hi: "↩️ खाता फोटो उपयोग करें", es: "↩️ Usar foto de la cuenta", fr: "↩️ Utiliser la photo du compte", de: "↩️ Kontofoto verwenden", pt: "↩️ Usar foto da conta", ru: "↩️ Использовать фото аккаунта" },
  "Foto akun diganti.": { en: "Account photo changed.", zh: "账号照片已更换。", ja: "アカウント写真を変更しました。", ko: "계정 사진이 변경되었습니다.", ar: "تم تغيير صورة الحساب.", hi: "खाता फोटो बदल गया।", es: "Foto de la cuenta cambiada.", fr: "Photo du compte modifiée.", de: "Kontofoto geändert.", pt: "Foto da conta alterada.", ru: "Фото аккаунта изменено." },
  "Foto akun Muse dipakai lagi.": { en: "Muse account photo restored.", zh: "已恢复 Muse 账号照片。", ja: "Muse アカウント写真に戻しました。", ko: "Muse 계정 사진으로 복원되었습니다.", ar: "تمت استعادة صورة حساب Muse.", hi: "Muse खाता फोटो फिर उपयोग हो रहा है।", es: "Foto de la cuenta Muse restaurada.", fr: "Photo du compte Muse restaurée.", de: "Muse-Kontofoto wiederhergestellt.", pt: "Foto da conta Muse restaurada.", ru: "Фото аккаунта Muse восстановлено." },
  "Foto manual dari galeri sedang dipakai. Ketuk “Pakai foto akun” untuk kembali ke foto Muse.": { en: "A manual gallery photo is in use. Tap “Use account photo” to go back to the Muse photo.", zh: "正在使用手动选择的图片。点击“使用账号照片”恢复 Muse 照片。", ja: "ギャラリーの写真を使用中です。「アカウント写真を使う」で Muse の写真に戻ります。", ko: "갤러리 사진이 사용 중입니다. “계정 사진 사용”을 눌러 Muse 사진으로 돌아가세요.", ar: "الصورة اليدوية من المعرض قيد الاستخدام. اضغط «استخدام صورة الحساب» للعودة إلى صورة Muse.", hi: "गैलरी का मैन्युअल फोटो उपयोग हो रहा है। Muse फोटो पर लौटने के लिए “खाता फोटो उपयोग करें” टैप करें।", es: "Se usa una foto manual de la galería. Toca «Usar foto de la cuenta» para volver a la foto Muse.", fr: "Une photo manuelle de la galerie est utilisée. Touchez « Utiliser la photo du compte » pour revenir à la photo Muse.", de: "Ein manuelles Galerie-Foto wird verwendet. Tippe auf „Kontofoto verwenden“, um zum Muse-Foto zurückzukehren.", pt: "Uma foto manual da galeria está em uso. Toque em “Usar foto da conta” para voltar à foto Muse.", ru: "Используется фото из галереи. Нажмите «Использовать фото аккаунта», чтобы вернуться к фото Muse." },
  "Foto mengikuti foto akun Muse. Ketuk foto untuk menggantinya dari galeri.": { en: "The photo follows the Muse account photo. Tap it to replace it from your gallery.", zh: "照片跟随 Muse 账号照片。点击可从相册更换。", ja: "写真は Muse アカウント写真に連動します。タップでギャラリーから変更できます。", ko: "사진은 Muse 계정 사진을 따릅니다. 눌러서 갤러리 사진으로 바꾸세요.", ar: "الصورة تتبع صورة حساب Muse. اضغط عليها لاستبدالها من المعرض.", hi: "फोटो Muse खाता फोटो का अनुसरण करता है। गैलरी से बदलने के लिए टैप करें।", es: "La foto sigue la foto de la cuenta Muse. Tócala para cambiarla desde la galería.", fr: "La photo suit celle du compte Muse. Touchez-la pour la remplacer depuis la galerie.", de: "Das Foto folgt dem Muse-Kontofoto. Tippe darauf, um es aus der Galerie zu ersetzen.", pt: "A foto segue a foto da conta Muse. Toque para trocar pela galeria.", ru: "Фото повторяет фото аккаунта Muse. Нажмите, чтобы заменить из галереи." },
  "Ubah font": { en: "Change font", zh: "更改字体", ja: "フォントを変更", ko: "글꼴 변경", ar: "تغيير الخط", hi: "फ़ॉन्ट बदलें", es: "Cambiar fuente", fr: "Changer la police", de: "Schriftart ändern", pt: "Trocar fonte", ru: "Сменить шрифт" },
  "Jenis huruf di seluruh aplikasi.": { en: "The typeface used across the app.", zh: "整个应用使用的字体。", ja: "アプリ全体で使う書体です。", ko: "앱 전체에 사용되는 글꼴입니다.", ar: "الخط المستخدم في التطبيق بالكامل.", hi: "पूरे ऐप में उपयोग होने वाला फ़ॉन्ट।", es: "La tipografía usada en toda la app.", fr: "La police utilisée dans toute l'application.", de: "Die Schriftart der gesamten App.", pt: "A fonte usada em todo o app.", ru: "Шрифт, используемый во всём приложении." },
  "Bawaan": { en: "Default", zh: "默认", ja: "デフォルト", ko: "기본", ar: "الافتراضي", hi: "डिफ़ॉल्ट", es: "Predeterminada", fr: "Par défaut", de: "Standard", pt: "Padrão", ru: "По умолчанию" },
  "Serif": { en: "Serif", zh: "衬线", ja: "セリフ", ko: "세리프", ar: "سيريف", hi: "सेरिफ़", es: "Serif", fr: "Serif", de: "Serif", pt: "Serif", ru: "С засечками" },
  "Mono": { en: "Mono", zh: "等宽", ja: "モノ", ko: "모노", ar: "أحادي", hi: "मोनो", es: "Mono", fr: "Mono", de: "Mono", pt: "Mono", ru: "Моно" },
  "Ringkas": { en: "Condensed", zh: "窄体", ja: "コンデンス", ko: "컨덴스드", ar: "مضغوط", hi: "संक्षिप्त", es: "Condensada", fr: "Condensée", de: "Schmal", pt: "Condensada", ru: "Узкий" },
  "Ubah Icon": { en: "Change Icon", zh: "更换图标", ja: "アイコンを変更", ko: "아이콘 변경", ar: "تغيير الأيقونة", hi: "आइकन बदलें", es: "Cambiar icono", fr: "Changer l'icône", de: "Symbol ändern", pt: "Trocar ícone", ru: "Сменить значок" },
  "Ganti ikon NexoraTalk di layar utama HP. Ikon baru biasanya muncul setelah beberapa saat.": { en: "Change the NexoraTalk icon on your home screen. The new icon usually appears after a short while.", zh: "更换主屏幕上的 NexoraTalk 图标。新图标通常稍后出现。", ja: "ホーム画面の NexoraTalk アイコンを変更します。新しいアイコンは少し待つと表示されます。", ko: "홈 화면의 NexoraTalk 아이콘을 바꿉니다. 새 아이콘은 잠시 후 나타납니다.", ar: "غيّر أيقونة NexoraTalk على الشاشة الرئيسية. تظهر الأيقونة الجديدة بعد قليل عادةً.", hi: "होम स्क्रीन पर NexoraTalk आइकन बदलें। नया आइकन थोड़ी देर में दिखता है।", es: "Cambia el icono de NexoraTalk en tu pantalla de inicio. El nuevo icono suele aparecer tras un momento.", fr: "Changez l'icône NexoraTalk sur l'écran d'accueil. La nouvelle icône apparaît en général après un court moment.", de: "Ändere das NexoraTalk-Symbol auf dem Startbildschirm. Das neue Symbol erscheint meist nach kurzer Zeit.", pt: "Troque o ícone do NexoraTalk na tela inicial. O novo ícone costuma aparecer após alguns instantes.", ru: "Смените значок NexoraTalk на главном экране. Новый значок обычно появляется через некоторое время." },
  "Ikon diganti. Ikon di layar utama berubah setelah beberapa saat.": { en: "Icon changed. The home-screen icon updates after a short while.", zh: "图标已更换。主屏幕图标稍后更新。", ja: "アイコンを変更しました。ホーム画面のアイコンは少し待つと更新されます。", ko: "아이콘이 변경되었습니다. 홈 화면 아이콘은 잠시 후 업데이트됩니다.", ar: "تم تغيير الأيقونة. تُحدّث أيقونة الشاشة الرئيسية بعد قليل.", hi: "आइकन बदल गया। होम स्क्रीन आइकन थोड़ी देर में अपडेट होगा।", es: "Icono cambiado. El icono de la pantalla de inicio se actualiza tras un momento.", fr: "Icône modifiée. L'icône de l'écran d'accueil se met à jour après un court moment.", de: "Symbol geändert. Das Symbol auf dem Startbildschirm aktualisiert sich nach kurzer Zeit.", pt: "Ícone alterado. O ícone da tela inicial atualiza após alguns instantes.", ru: "Значок изменён. Значок на главном экране обновится через некоторое время." },
  "Versi aplikasi": { en: "App version", zh: "应用版本", ja: "アプリのバージョン", ko: "앱 버전", ar: "إصدار التطبيق", hi: "ऐप संस्करण", es: "Versión de la app", fr: "Version de l'application", de: "App-Version", pt: "Versão do app", ru: "Версия приложения" },
  "Pengembang": { en: "Developer", zh: "开发者", ja: "開発者", ko: "개발자", ar: "المطوّر", hi: "डेवलपर", es: "Desarrollador", fr: "Développeur", de: "Entwickler", pt: "Desenvolvedor", ru: "Разработчик" },
  "Komunitas & tautan": { en: "Community & links", zh: "社区与链接", ja: "コミュニティとリンク", ko: "커뮤니티 및 링크", ar: "المجتمع والروابط", hi: "समुदाय और लिंक", es: "Comunidad y enlaces", fr: "Communauté et liens", de: "Community & Links", pt: "Comunidade e links", ru: "Сообщество и ссылки" },
  "Lisensi: NexoraTalk dibangun di atas multi-agent-account-manager (Apache License 2.0). Teks lisensi lengkap tersedia di repositori GitHub.": { en: "License: NexoraTalk is built on multi-agent-account-manager (Apache License 2.0). The full license text is in the GitHub repository.", zh: "许可证：NexoraTalk 基于 multi-agent-account-manager（Apache License 2.0）。完整许可证文本见 GitHub 仓库。", ja: "ライセンス：NexoraTalk は multi-agent-account-manager（Apache License 2.0）を基にしています。ライセンス全文は GitHub リポジトリにあります。", ko: "라이선스: NexoraTalk는 multi-agent-account-manager(Apache License 2.0)를 기반으로 합니다. 전체 라이선스는 GitHub 저장소에 있습니다.", ar: "الترخيص: NexoraTalk مبني على multi-agent-account-manager (رخصة Apache 2.0). نص الترخيص الكامل في مستودع GitHub.", hi: "लाइसेंस: NexoraTalk multi-agent-account-manager (Apache License 2.0) पर बना है। पूरा लाइसेंस GitHub रिपॉजिटरी में है।", es: "Licencia: NexoraTalk se basa en multi-agent-account-manager (Apache License 2.0). El texto completo está en el repositorio de GitHub.", fr: "Licence : NexoraTalk est basé sur multi-agent-account-manager (Apache License 2.0). Le texte complet est dans le dépôt GitHub.", de: "Lizenz: NexoraTalk basiert auf multi-agent-account-manager (Apache License 2.0). Der vollständige Lizenztext steht im GitHub-Repository.", pt: "Licença: o NexoraTalk é baseado no multi-agent-account-manager (Apache License 2.0). O texto completo está no repositório do GitHub.", ru: "Лицензия: NexoraTalk основан на multi-agent-account-manager (Apache License 2.0). Полный текст лицензии — в репозитории GitHub." },
  "Belum ada akun Muse. Tambahkan akun dulu di tab Chat/Kontak.": { en: "No Muse accounts yet. Add one in the Chat/Contacts tab first.", zh: "还没有 Muse 账号。请先在聊天/联系人标签页添加。", ja: "Muse アカウントはまだありません。チャット/連絡先タブで追加してください。", ko: "아직 Muse 계정이 없습니다. 채팅/연락처 탭에서 먼저 추가하세요.", ar: "لا توجد حسابات Muse بعد. أضف حسابًا في تبويب المحادثة/جهات الاتصال أولًا.", hi: "अभी कोई Muse खाता नहीं। पहले चैट/संपर्क टैब में जोड़ें।", es: "Aún no hay cuentas Muse. Añade una en la pestaña Chat/Contactos.", fr: "Aucun compte Muse. Ajoutez-en un dans l'onglet Discussion/Contacts.", de: "Noch keine Muse-Konten. Füge zuerst im Tab Chat/Kontakte eines hinzu.", pt: "Ainda sem contas Muse. Adicione uma na aba Bate-papo/Contatos.", ru: "Пока нет аккаунтов Muse. Сначала добавьте во вкладке Чат/Контакты." },

};

Object.assign(STR, {
  "PIN salah, coba lagi.": { en: "Wrong PIN, try again.", zh: "PIN 错误，请重试。", ja: "PINが違います。再試行してください。", ko: "PIN이 틀렸습니다. 다시 시도하세요.", ar: "PIN خاطئ، حاول مجددًا.", hi: "PIN गलत है, पुनः प्रयास करें।", es: "PIN incorrecto, inténtalo de nuevo.", fr: "PIN incorrect, réessayez.", de: "Falsche PIN, erneut versuchen.", pt: "PIN incorreto, tente de novo.", ru: "Неверный PIN, попробуйте ещё раз." },
  "Menu ruang": { en: "Room menu", zh: "房间菜单", ja: "ルームメニュー", ko: "룸 메뉴", ar: "قائمة الغرفة", hi: "कक्ष मेनू", es: "Menú de la sala", fr: "Menu du salon", de: "Raummenü", pt: "Menu da sala", ru: "Меню комнаты" },
  "Cari pesan": { en: "Search messages", zh: "搜索消息", ja: "メッセージ検索", ko: "메시지 검색", ar: "بحث في الرسائل", hi: "संदेश खोजें", es: "Buscar mensajes", fr: "Rechercher des messages", de: "Nachrichten suchen", pt: "Buscar mensagens", ru: "Поиск сообщений" },
  "Media di ruang ini": { en: "Media in this room", zh: "此房间的媒体", ja: "このルームのメディア", ko: "이 룸의 미디어", ar: "وسائط هذه الغرفة", hi: "इस कक्ष का मीडिया", es: "Medios de esta sala", fr: "Médias de ce salon", de: "Medien in diesem Raum", pt: "Mídias desta sala", ru: "Медиа этой комнаты" },
  "Tempel token/cookie dulu ya.": { en: "Paste a token/cookie first.", zh: "请先粘贴令牌/Cookie。", ja: "まずトークン/Cookieを貼り付けてください。", ko: "먼저 토큰/쿠키를 붙여넣으세요.", ar: "الصق رمزًا/ملف تعريف أولًا.", hi: "पहले टोकन/कुकी चिपकाएँ।", es: "Pega primero un token/cookie.", fr: "Collez d'abord un jeton/cookie.", de: "Füge zuerst ein Token/Cookie ein.", pt: "Cole primeiro um token/cookie.", ru: "Сначала вставьте токен/cookie." },
  "Menyimpan & memeriksa…": { en: "Saving & checking…", zh: "保存并检查中…", ja: "保存して確認中…", ko: "저장 및 확인 중…", ar: "جارٍ الحفظ والفحص…", hi: "सहेज रहे हैं और जाँच रहे हैं…", es: "Guardando y comprobando…", fr: "Enregistrement et vérification…", de: "Speichern & Prüfen…", pt: "Salvando e verificando…", ru: "Сохранение и проверка…" },
  "Gagal menyimpan token. Periksa formatnya lalu coba lagi.": { en: "Failed to save the token. Check its format and try again.", zh: "保存令牌失败。请检查格式后重试。", ja: "トークンの保存に失敗しました。形式を確認して再試行してください。", ko: "토큰 저장에 실패했습니다. 형식을 확인하고 다시 시도하세요.", ar: "فشل حفظ الرمز. تحقق من صيغته وحاول مجددًا.", hi: "टोकन सहेजना विफल। प्रारूप जाँचकर पुनः प्रयास करें।", es: "No se pudo guardar el token. Revisa el formato e inténtalo de nuevo.", fr: "Échec de l'enregistrement du jeton. Vérifiez le format et réessayez.", de: "Token konnte nicht gespeichert werden. Format prüfen und erneut versuchen.", pt: "Falha ao salvar o token. Verifique o formato e tente de novo.", ru: "Не удалось сохранить токен. Проверьте формат и попробуйте снова." },
  "Token tersimpan, tapi sesi belum terdeteksi login. Coba buka halaman login akun.": { en: "Token saved, but no signed-in session detected yet. Try opening the account sign-in page.", zh: "令牌已保存，但尚未检测到登录会话。请打开账号登录页。", ja: "トークンを保存しましたが、ログインセッションがまだ検出されません。アカウントのログインページを開いてください。", ko: "토큰은 저장됐지만 로그인 세션이 아직 감지되지 않았습니다. 계정 로그인 페이지를 열어보세요.", ar: "حُفظ الرمز، لكن لم تُكتشف جلسة مسجلة بعد. جرّب فتح صفحة دخول الحساب.", hi: "टोकन सहेजा गया, लेकिन लॉगिन सत्र अभी नहीं मिला। खाता लॉगिन पृष्ठ खोलकर देखें।", es: "Token guardado, pero aún no se detecta sesión. Prueba abrir la página de acceso.", fr: "Jeton enregistré, mais aucune session détectée. Essayez la page de connexion du compte.", de: "Token gespeichert, aber noch keine Sitzung erkannt. Öffne die Anmeldeseite des Kontos.", pt: "Token salvo, mas nenhuma sessão detectada ainda. Abra a página de login da conta.", ru: "Токен сохранён, но сессия входа пока не обнаружена. Откройте страницу входа аккаунта." },
  "Hapus token?": { en: "Delete token?", zh: "删除令牌？", ja: "トークンを削除しますか？", ko: "토큰을 삭제할까요?", ar: "حذف الرمز؟", hi: "टोकन हटाएँ?", es: "¿Eliminar el token?", fr: "Supprimer le jeton ?", de: "Token löschen?", pt: "Excluir o token?", ru: "Удалить токен?" },
  "Sesi login akun ini akan dibersihkan dari HP ini. Akunnya tetap ada, tinggal login ulang.": { en: "This account's sign-in session will be cleared from this phone. The account stays; just sign in again.", zh: "此账号的登录会话将从本机清除。账号保留，只需重新登录。", ja: "このアカウントのログインセッションがこの端末から消去されます。アカウントは残るので再ログインしてください。", ko: "이 계정의 로그인 세션이 이 휴대폰에서 지워집니다. 계정은 남아 있으니 다시 로그인하세요.", ar: "ستُمسح جلسة دخول هذا الحساب من هذا الهاتف. يبقى الحساب؛ سجل الدخول مجددًا فقط.", hi: "इस खाते का लॉगिन सत्र इस फ़ोन से साफ़ होगा। खाता रहेगा; बस फिर लॉगिन करें।", es: "La sesión de esta cuenta se borrará de este teléfono. La cuenta queda; solo inicia sesión de nuevo.", fr: "La session de ce compte sera effacée de ce téléphone. Le compte reste ; reconnectez-vous.", de: "Die Sitzung dieses Kontos wird von diesem Handy gelöscht. Das Konto bleibt; einfach erneut anmelden.", pt: "A sessão desta conta será apagada deste celular. A conta fica; basta entrar de novo.", ru: "Сессия этого аккаунта будет удалена с телефона. Аккаунт останется; просто войдите снова." },
  "Menguji proxy…": { en: "Testing proxy…", zh: "正在测试代理…", ja: "プロキシをテスト中…", ko: "프록시 테스트 중…", ar: "جارٍ اختبار الوكيل…", hi: "प्रॉक्सी परीक्षण…", es: "Probando el proxy…", fr: "Test du proxy…", de: "Proxy wird getestet…", pt: "Testando o proxy…", ru: "Проверка прокси…" },
  "Proxy gagal": { en: "Proxy failed", zh: "代理失败", ja: "プロキシ失敗", ko: "프록시 실패", ar: "فشل الوكيل", hi: "प्रॉक्सी विफल", es: "El proxy falló", fr: "Proxy en échec", de: "Proxy fehlgeschlagen", pt: "Proxy falhou", ru: "Прокси не работает" },
  "Gagal menguji proxy.": { en: "Failed to test the proxy.", zh: "测试代理失败。", ja: "プロキシのテストに失敗しました。", ko: "프록시 테스트에 실패했습니다.", ar: "فشل اختبار الوكيل.", hi: "प्रॉक्सी परीक्षण विफल।", es: "No se pudo probar el proxy.", fr: "Échec du test du proxy.", de: "Proxy-Test fehlgeschlagen.", pt: "Falha ao testar o proxy.", ru: "Не удалось проверить прокси." },
  "Isi alamat proxy dulu, atau kosongkan untuk tanpa proxy.": { en: "Enter a proxy address first, or leave empty for no proxy.", zh: "请先填写代理地址，或留空表示不用代理。", ja: "まずプロキシアドレスを入力するか、空欄でプロキシなしにしてください。", ko: "먼저 프록시 주소를 입력하거나, 프록시 없이 쓰려면 비워두세요.", ar: "أدخل عنوان الوكيل أولًا، أو اتركه فارغًا لعدم استخدام وكيل.", hi: "पहले प्रॉक्सी पता भरें, या बिना प्रॉक्सी के लिए खाली छोड़ें।", es: "Introduce una dirección proxy primero, o déjala vacía para no usar proxy.", fr: "Entrez d'abord une adresse de proxy, ou laissez vide pour aucun proxy.", de: "Gib zuerst eine Proxy-Adresse ein oder lasse leer für keinen Proxy.", pt: "Digite um endereço de proxy primeiro, ou deixe vazio para nenhum proxy.", ru: "Сначала введите адрес прокси или оставьте пустым без прокси." },
  "Kosongkan pesan?": { en: "Clear messages?", zh: "清空消息？", ja: "メッセージを消去しますか？", ko: "메시지를 비울까요?", ar: "مسح الرسائل؟", hi: "संदेश साफ़ करें?", es: "¿Borrar los mensajes?", fr: "Effacer les messages ?", de: "Nachrichten leeren?", pt: "Limpar as mensagens?", ru: "Очистить сообщения?" },
  "Media": { en: "Media", zh: "媒体", ja: "メディア", ko: "미디어", ar: "الوسائط", hi: "मीडिया", es: "Medios", fr: "Médias", de: "Medien", pt: "Mídias", ru: "Медиа" },
  "Belum ada media di ruang ini.": { en: "No media in this room yet.", zh: "此房间还没有媒体。", ja: "このルームにはまだメディアがありません。", ko: "이 룸에는 아직 미디어가 없습니다.", ar: "لا وسائط في هذه الغرفة بعد.", hi: "इस कक्ष में अभी कोई मीडिया नहीं।", es: "Aún no hay medios en esta sala.", fr: "Aucun média dans ce salon.", de: "Noch keine Medien in diesem Raum.", pt: "Ainda sem mídias nesta sala.", ru: "В этой комнате пока нет медиа." },
  "Ganti nama grup": { en: "Rename group", zh: "重命名群组", ja: "グループ名を変更", ko: "그룹 이름 변경", ar: "إعادة تسمية المجموعة", hi: "समूह का नाम बदलें", es: "Renombrar grupo", fr: "Renommer le groupe", de: "Gruppe umbenennen", pt: "Renomear grupo", ru: "Переименовать группу" },
  "Anggota {name}": { en: "Members of {name}", zh: "{name} 的成员", ja: "{name} のメンバー", ko: "{name} 멤버", ar: "أعضاء {name}", hi: "{name} के सदस्य", es: "Miembros de {name}", fr: "Membres de {name}", de: "Mitglieder von {name}", pt: "Membros de {name}", ru: "Участники {name}" },
  "PIN baru": { en: "New PIN", zh: "新 PIN", ja: "新しいPIN", ko: "새 PIN", ar: "PIN جديد", hi: "नया PIN", es: "PIN nuevo", fr: "Nouveau PIN", de: "Neue PIN", pt: "Novo PIN", ru: "Новый PIN" },
  "Hapus pesan terjadwal ini?": { en: "Delete this scheduled message?", zh: "删除此定时消息？", ja: "この予約メッセージを削除しますか？", ko: "이 예약 메시지를 삭제할까요?", ar: "حذف هذه الرسالة المجدولة؟", hi: "यह निर्धारित संदेश हटाएँ?", es: "¿Eliminar este mensaje programado?", fr: "Supprimer ce message programmé ?", de: "Diese geplante Nachricht löschen?", pt: "Excluir esta mensagem agendada?", ru: "Удалить это запланированное сообщение?" },
  "Hapus slot ini?": { en: "Delete this slot?", zh: "删除此时段？", ja: "このスロットを削除しますか？", ko: "이 슬롯을 삭제할까요?", ar: "حذف هذا الموعد؟", hi: "यह स्लॉट हटाएँ?", es: "¿Eliminar este horario?", fr: "Supprimer ce créneau ?", de: "Diesen Slot löschen?", pt: "Excluir este horário?", ru: "Удалить этот слот?" },
  "Judul wajib diisi.": { en: "Title is required.", zh: "标题必填。", ja: "タイトルは必須です。", ko: "제목은 필수입니다.", ar: "العنوان مطلوب.", hi: "शीर्षक आवश्यक है।", es: "El título es obligatorio.", fr: "Le titre est requis.", de: "Titel ist erforderlich.", pt: "O título é obrigatório.", ru: "Название обязательно." },
  "Gagal memuat.": { en: "Failed to load.", zh: "加载失败。", ja: "読み込みに失敗しました。", ko: "불러오기에 실패했습니다.", ar: "فشل التحميل.", hi: "लोड विफल।", es: "Error al cargar.", fr: "Échec du chargement.", de: "Laden fehlgeschlagen.", pt: "Falha ao carregar.", ru: "Не удалось загрузить." },
});

Object.assign(STR, {
  "Kontak": { en: "Contacts", zh: "联系人", ja: "連絡先", ko: "연락처", ar: "جهات الاتصال", hi: "संपर्क", es: "Contactos", fr: "Contacts", de: "Kontakte", pt: "Contatos", ru: "Контакты" },
  "Profil saya": { en: "My profile", zh: "我的资料", ja: "マイプロフィール", ko: "내 프로필", ar: "ملفي", hi: "मेरी प्रोफ़ाइल", es: "Mi perfil", fr: "Mon profil", de: "Mein Profil", pt: "Meu perfil", ru: "Мой профиль" },
  "Tampil di chat dan daftar kontak": { en: "Shown in chats and the contact list", zh: "显示在聊天和联系人列表中", ja: "チャットと連絡先に表示", ko: "채팅과 연락처에 표시", ar: "يظهر في المحادثات وقائمة الاتصال", hi: "चैट और संपर्क सूची में दिखता है", es: "Se muestra en chats y contactos", fr: "Affiché dans les discussions et contacts", de: "Wird in Chats und Kontakten gezeigt", pt: "Aparece nos chats e contatos", ru: "Показывается в чатах и контактах" },
  "Ganti Foto": { en: "Change photo", zh: "更换照片", ja: "写真を変更", ko: "사진 변경", ar: "تغيير الصورة", hi: "फ़ोटो बदलें", es: "Cambiar foto", fr: "Changer la photo", de: "Foto ändern", pt: "Trocar foto", ru: "Сменить фото" },
  "Hapus Foto": { en: "Remove photo", zh: "删除照片", ja: "写真を削除", ko: "사진 삭제", ar: "حذف الصورة", hi: "फ़ोटो हटाएँ", es: "Quitar foto", fr: "Retirer la photo", de: "Foto entfernen", pt: "Remover foto", ru: "Удалить фото" },
  "Status kerja saya": { en: "My work status", zh: "我的工作状态", ja: "私の仕事ステータス", ko: "내 업무 상태", ar: "حالة عملي", hi: "मेरी कार्य स्थिति", es: "Mi estado de trabajo", fr: "Mon statut de travail", de: "Mein Arbeitsstatus", pt: "Meu status de trabalho", ru: "Мой рабочий статус" },
  "Ubah Status": { en: "Change status", zh: "更改状态", ja: "ステータスを変更", ko: "상태 변경", ar: "تغيير الحالة", hi: "स्थिति बदलें", es: "Cambiar estado", fr: "Changer le statut", de: "Status ändern", pt: "Alterar status", ru: "Изменить статус" },
  "Semua Akun": { en: "All accounts", zh: "所有账号", ja: "すべてのアカウント", ko: "모든 계정", ar: "كل الحسابات", hi: "सभी खाते", es: "Todas las cuentas", fr: "Tous les comptes", de: "Alle Konten", pt: "Todas as contas", ru: "Все аккаунты" },
  "Menunggu ACC": { en: "Waiting for approval", zh: "等待批准", ja: "承認待ち", ko: "승인 대기", ar: "بانتظار الموافقة", hi: "अनुमोदन की प्रतीक्षा", es: "Esperando aprobación", fr: "En attente d'approbation", de: "Wartet auf Freigabe", pt: "Aguardando aprovação", ru: "Ожидает подтверждения" },
  "Siap • sesi web terpisah": { en: "Ready • separate web session", zh: "就绪 · 独立网页会话", ja: "準備完了 · 別Webセッション", ko: "준비됨 · 별도 웹 세션", ar: "جاهز • جلسة ويب منفصلة", hi: "तैयार • अलग वेब सत्र", es: "Listo • sesión web separada", fr: "Prêt • session web séparée", de: "Bereit • eigene Websitzung", pt: "Pronto • sessão web separada", ru: "Готов • отдельная веб-сессия" },
  "Pilih": { en: "Select", zh: "选择", ja: "選択", ko: "선택", ar: "اختيار", hi: "चुनें", es: "Seleccionar", fr: "Sélectionner", de: "Auswählen", pt: "Selecionar", ru: "Выбрать" },
  "Batal": { en: "Cancel", zh: "取消", ja: "キャンセル", ko: "취소", ar: "إلغاء", hi: "रद्द करें", es: "Cancelar", fr: "Annuler", de: "Abbrechen", pt: "Cancelar", ru: "Отмена" },
  "Tarik pesan": { en: "Recall message", zh: "撤回消息", ja: "メッセージを撤回", ko: "메시지 회수", ar: "سحب الرسالة", hi: "संदेश वापस लें", es: "Retirar mensaje", fr: "Retirer le message", de: "Nachricht zurückziehen", pt: "Recolher mensagem", ru: "Отозвать сообщение" },
  "Hapus pesan": { en: "Delete message", zh: "删除消息", ja: "メッセージを削除", ko: "메시지 삭제", ar: "حذف الرسالة", hi: "संदेश हटाएँ", es: "Eliminar mensaje", fr: "Supprimer le message", de: "Nachricht löschen", pt: "Excluir mensagem", ru: "Удалить сообщение" },
  "Pesan suara": { en: "Voice message", zh: "语音消息", ja: "ボイスメッセージ", ko: "음성 메시지", ar: "رسالة صوتية", hi: "ध्वनि संदेश", es: "Mensaje de voz", fr: "Message vocal", de: "Sprachnachricht", pt: "Mensagem de voz", ru: "Голосовое сообщение" },
  "Telepon suara": { en: "Voice call", zh: "语音通话", ja: "音声通話", ko: "음성 통화", ar: "مكالمة صوتية", hi: "ध्वनि कॉल", es: "Llamada de voz", fr: "Appel vocal", de: "Sprachanruf", pt: "Chamada de voz", ru: "Голосовой звонок" },
  "Siaran": { en: "Broadcast", zh: "广播", ja: "一斉送信", ko: "브로드캐스트", ar: "بث", hi: "प्रसारण", es: "Difusión", fr: "Diffusion", de: "Broadcast", pt: "Transmissão", ru: "Рассылка" },
  "Kirim Siaran": { en: "Send broadcast", zh: "发送广播", ja: "一斉送信する", ko: "브로드캐스트 보내기", ar: "إرسال البث", hi: "प्रसारण भेजें", es: "Enviar difusión", fr: "Envoyer la diffusion", de: "Broadcast senden", pt: "Enviar transmissão", ru: "Отправить рассылку" },
  "Penerima": { en: "Recipients", zh: "收件人", ja: "宛先", ko: "수신자", ar: "المستلمون", hi: "प्राप्तकर्ता", es: "Destinatarios", fr: "Destinataires", de: "Empfänger", pt: "Destinatários", ru: "Получатели" },
  "Terkirim": { en: "Sent", zh: "已发送", ja: "送信済み", ko: "전송됨", ar: "تم الإرسال", hi: "भेजा गया", es: "Enviado", fr: "Envoyé", de: "Gesendet", pt: "Enviado", ru: "Отправлено" },
  "Gagal": { en: "Failed", zh: "失败", ja: "失敗", ko: "실패", ar: "فشل", hi: "विफल", es: "Falló", fr: "Échec", de: "Fehlgeschlagen", pt: "Falhou", ru: "Ошибка" },
  "Menghubungkan…": { en: "Connecting…", zh: "连接中…", ja: "接続中…", ko: "연결 중…", ar: "جارٍ الاتصال…", hi: "जोड़ रहे हैं…", es: "Conectando…", fr: "Connexion…", de: "Verbinden…", pt: "Conectando…", ru: "Подключение…" },
  "Mendengarkan…": { en: "Listening…", zh: "聆听中…", ja: "聞いています…", ko: "듣는 중…", ar: "جارٍ الاستماع…", hi: "सुन रहे हैं…", es: "Escuchando…", fr: "Écoute…", de: "Zuhören…", pt: "Ouvindo…", ru: "Слушаю…" },
  "Sedang berbicara…": { en: "Speaking…", zh: "说话中…", ja: "話しています…", ko: "말하는 중…", ar: "جارٍ التحدث…", hi: "बोल रहे हैं…", es: "Hablando…", fr: "Parle…", de: "Spricht…", pt: "Falando…", ru: "Говорит…" },
  "Akhiri panggilan": { en: "End call", zh: "结束通话", ja: "通話を終了", ko: "통화 종료", ar: "إنهاء المكالمة", hi: "कॉल समाप्त करें", es: "Terminar llamada", fr: "Terminer l'appel", de: "Anruf beenden", pt: "Encerrar chamada", ru: "Завершить звонок" },
  "Bisu": { en: "Mute", zh: "静音", ja: "ミュート", ko: "음소거", ar: "كتم", hi: "म्यूट", es: "Silenciar", fr: "Muet", de: "Stumm", pt: "Silenciar", ru: "Без звука" },
  "Speaker": { en: "Speaker", zh: "扬声器", ja: "スピーカー", ko: "스피커", ar: "مكبر الصوت", hi: "स्पीकर", es: "Altavoz", fr: "Haut-parleur", de: "Lautsprecher", pt: "Alto-falante", ru: "Динамик" },
  "Pengenal suara tidak tersedia di perangkat ini. Coba aktifkan layanan suara Google/Android lalu mulai panggilan lagi.": { en: "Speech recognition is not available on this device. Enable the Google/Android voice service, then start the call again.", zh: "此设备不支持语音识别。请启用 Google/Android 语音服务后重新开始通话。", ja: "この端末では音声認識を利用できません。Google/Android の音声サービスを有効にして、もう一度通話を開始してください。", ko: "이 기기에서는 음성 인식을 사용할 수 없습니다. Google/Android 음성 서비스를 켠 뒤 통화를 다시 시작하세요.", ar: "التعرف على الكلام غير متاح على هذا الجهاز. فعّل خدمة صوت Google/Android ثم ابدأ المكالمة مجددًا.", hi: "इस डिवाइस पर वाक् पहचान उपलब्ध नहीं है। Google/Android वॉयस सेवा चालू करके कॉल फिर शुरू करें।", es: "El reconocimiento de voz no está disponible en este dispositivo. Activa el servicio de voz de Google/Android y vuelve a iniciar la llamada.", fr: "La reconnaissance vocale n'est pas disponible sur cet appareil. Activez le service vocal Google/Android, puis relancez l'appel.", de: "Spracherkennung ist auf diesem Gerät nicht verfügbar. Aktiviere den Google/Android-Sprachdienst und starte den Anruf erneut.", pt: "O reconhecimento de voz não está disponível neste dispositivo. Ative o serviço de voz do Google/Android e inicie a chamada novamente.", ru: "Распознавание речи недоступно на этом устройстве. Включите голосовую службу Google/Android и снова начните звонок." },
});

const DAY_ABBR: Record<string, string[]> = {
  id: ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"],
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  zh: ["日", "一", "二", "三", "四", "五", "六"],
  ja: ["日", "月", "火", "水", "木", "金", "土"],
  ko: ["일", "월", "화", "수", "목", "금", "토"],
  ar: ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"],
  hi: ["रवि", "सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि"],
  es: ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"],
  fr: ["dim", "lun", "mar", "mer", "jeu", "ven", "sam"],
  de: ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"],
  pt: ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"],
  ru: ["вс", "пн", "вт", "ср", "чт", "пт", "сб"],
};
function T(s: string, vars?: Record<string, string | number>): string {
  if (store.lang === "id") {
    let out = s;
    if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
    return out;
  }
  let out = STR[s]?.[store.lang] ?? s;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}
const PATTERNS: { re: RegExp; make: (m: RegExpMatchArray) => string }[] = [
  { re: /^(\d+) online · (\d+) anggota$/, make: (m) => `${m[1]} ${T("Online").toLowerCase()} · ${m[2]} ${T("Anggota").toLowerCase()}` },
  { re: /^(\d+) dari (\d+) anggota online$/, make: (m) => `${m[1]} ${T("dari")} ${m[2]} ${T("anggota online")}` },
  { re: /^(\d+) dari (\d+) kontak online$/, make: (m) => `${m[1]} ${T("dari")} ${m[2]} ${T("kontak online")}` },
  { re: /^Akun aktif (\d+)\/(\d+) • (\d+) sedang bekerja$/, make: (m) => `${T("Semua Akun")}: ${m[1]}/${m[2]} • ${m[3]} ${T("Sedang bekerja…").replace("…", "")}` },
  { re: /^(\d+) dipilih$/, make: (m) => `${m[1]} ${T("Pilih").toLowerCase()}` },
  { re: /^terakhir (.+)$/, make: (m) => `${T("terakhir")} ${translateAgo(m[1])}` },
  { re: /^(.+) · Ikon (.+)$/, make: (m) => `${m[1]} · ${T("Ikon")} ${m[2]}` },
  { re: /^terakhir (.+) · ketuk untuk chat$/, make: (m) => `${T("terakhir")} ${translateAgo(m[1])} · ${T("ketuk untuk chat")}` },
  { re: /^terakhir (.+)$/, make: (m) => `${T("terakhir")} ${translateAgo(m[1])}` },
  { re: /^(.+) sedang mengetik\.\.\.$/, make: (m) => `${m[1]} ${T("sedang mengetik...")}` },
  { re: /^Grup (.+) dibuat\.$/, make: (m) => `${T("Grup dibuat.")} (${m[1]})` },
  { re: /^"(.+)" terlalu besar \(maks 8 MB\)\.$/, make: (m) => `"${m[1]}" ${T("terlalu besar (maks 8 MB).")}` },
  { re: /^(.+) · ke (.+)$/, make: (m) => `${translateDays(m[1])} · ${T("Grup tujuan")}: ${m[2]}` },
  { re: /^(.+) · upload (hari ini|besok)$/, make: (m) => `${m[1]} · ${T("upload")} ${T(m[2])}` },
  { re: /^Akun (.+) ditambahkan dan sudah login\.$/, make: (m) => `${T("Akun ditambahkan.")} (${m[1]})` },
  { re: /^Akun (.+) ditambahkan\. Ketuk akunnya lalu "Buka halaman login"\.$/, make: (m) => `${T("Akun ditambahkan.")} (${m[1]})` },
];
function translateAgo(s: string): string {
  if (s === "baru saja") return T("baru saja");
  let m = s.match(/^(\d+) menit lalu$/); if (m) return `${m[1]} ${T("menit lalu")}`;
  m = s.match(/^(\d+) jam lalu$/); if (m) return `${m[1]} ${T("jam lalu")}`;
  m = s.match(/^(\d+) hari lalu$/); if (m) return `${m[1]} ${T("hari lalu")}`;
  return s;
}
function translateDays(s: string): string {
  if (s === "tiap hari") return T("tiap hari");
  const idDays = DAY_ABBR.id;
  const out = DAY_ABBR[store.lang] ?? idDays;
  return s.split(", ").map((d) => { const i = idDays.indexOf(d); return i >= 0 ? out[i] : d; }).join(", ");
}
function translateText(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return raw;
  let out: string | null = null;
  if (STR[trimmed]?.[store.lang]) out = STR[trimmed][store.lang] as string;
  else {
    for (const p of PATTERNS) {
      const m = trimmed.match(p.re);
      if (m) { out = p.make(m); break; }
    }
  }
  if (out === null) return raw;
  const lead = raw.slice(0, raw.indexOf(trimmed));
  const tail = raw.slice(raw.indexOf(trimmed) + trimmed.length);
  return lead + out + tail;
}
function translateUI() {
  applyLangDir();
  if (store.lang === "id") return;
  const app = document.getElementById("app");
  if (!app) return;
  const walker = document.createTreeWalker(app, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      let el = node.parentElement;
      while (el && el !== app) {
        if (el.classList?.contains("bubble") || el.classList?.contains("sender") || el.hasAttribute("data-no-i18n")) return NodeFilter.FILTER_REJECT;
        el = el.parentElement;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  for (const n of nodes) n.nodeValue = translateText(n.nodeValue ?? "");
  app.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("[placeholder]").forEach((el) => {
    el.placeholder = translateText(el.placeholder);
  });
  app.querySelectorAll<HTMLElement>("[title]").forEach((el) => {
    el.title = translateText(el.title);
  });
}


// ---------- app state ----------
type TabId = "chat" | "dashboard" | "anggota" | "pengaturan";
type RoomRef = { kind: "group"; id: string } | { kind: "direct"; uuid: string };
interface CtxAnchor { left: number; right: number; top: number; bottom: number; mine: boolean }
type ModalState =
  | { kind: "none" }
  | { kind: "addAccount" }
  | { kind: "createGroup" }
  | { kind: "memberDetail"; uuid: string }
  | { kind: "accountMenu"; uuid: string }
  | { kind: "msgActions"; roomKey: string; msgId: string; anchor: CtxAnchor }
  | { kind: "slotEditor"; accountKey: string; dateISO: string; slotId: string | null }
  | { kind: "schedMsgEditor"; id: string | null }
  | { kind: "pinSetup" }
  | { kind: "confirm"; title: string; body: string; action: string; payload?: string }
  | { kind: "attachSheet"; anchor: CtxAnchor }
  | { kind: "renameGroup"; groupId: string }
  | { kind: "groupMenu"; groupId: string }
  | { kind: "backgroundGuide" }
  | { kind: "announce" }
  | { kind: "groupMembers"; groupId: string }
  | { kind: "backupCreate" }
  | { kind: "backupRestore" }
  | { kind: "groupDetail"; groupId: string }
  | { kind: "imageView"; url: string; name: string }
  | { kind: "videoView"; url: string; name: string }
  | { kind: "localMediaActions"; roomKey: string; mediaId: string; anchor: CtxAnchor }
  | { kind: "broadcast" }
  | { kind: "callPicker"; roomKey: string }
  | { kind: "voiceCall"; roomKey: string; uuid: string }
  | { kind: "wallpaperPick"; target: string }
  | { kind: "promptEditor"; id: string | null }
  | { kind: "agentEditor"; id: string | null }
  | { kind: "loginFailed"; uuid: string; message: string };

let snapshot: ManagerSnapshot | null = null;
let mockMode = false;
let tab: TabId = "chat";
let room: RoomRef | null = null;
let modal: ModalState = { kind: "none" };
let dashDay: "today" | "tomorrow" = "today";
let locked = false;
let biometricTried = false;
let pinEntry = "";
let pinErr = "";
let toastMsg = "";
let toastTimer = 0;
let sending = false;
let roomSearchOpen = false;
let roomSearchQuery = "";
let replyTo: { msgId: string; name: string; excerpt: string } | null = null;
let mentionOpen = false;
let slashOpen = false;
let slashQuery = "";
let selectMode: { roomKey: string; ids: Set<string> } | null = null;
let suppressBubbleClickUntil = 0;
const broadcastForm = { text: "", recipients: new Set<string>(), results: {} as Record<string, "sending" | "sent" | "failed">, busy: false, imageName: "" };
let broadcastImage: DirectUploadAttachment | null = null;
const drafts: Record<string, string> = {};
const pendingFiles: Record<string, DirectUploadAttachment[]> = {};
const scrollPos: Record<string, number> = {};
let forceScrollBottom = false;
let hiddenAt = 0;
const appStartMs = Date.now();
let syncingGroups = false;
// Penjaga login: dipasang sinkron sebelum perintah yang membuka halaman
// login (add_account/switch_account). Selama aktif, perintah otomatis
// (grup bawaan, dismiss_notice, scheduler, kuota, VPN) ditahan agar tidak
// menaikkan nomor urut switch di tengah verifikasi sesi.
let loginGuardUntil = 0;
function loginGuardActive(): boolean {
  return Date.now() < loginGuardUntil;
}
function armLoginGuard(): void {
  loginGuardUntil = Date.now() + 120_000;
}
function releaseLoginGuardIfSettled(): void {
  if (!snapshot) return;
  if (!snapshot.switchingAccount && (snapshot.activeAccount || Date.now() >= loginGuardUntil)) {
    loginGuardUntil = 0;
  }
}

// form drafts
const addForm = { alias: "", proxy: "", tz: "Asia/Jakarta", tzManual: false, cookies: "", proxyMsg: "", busy: false };
const groupForm = { name: "", members: new Set<string>() };
const slotForm = { time: "09:00", title: "", status: "terjadwal" as SlotStatus };
const schedForm = { text: "Absen", time: "07:00", days: [0, 1, 2, 3, 4, 5, 6] as number[], groupId: "" };
const promptForm = { shortcut: "", title: "", content: "" };
const agentForm = { kind: "openai_api" as "openai_api" | "local_cli", name: "", baseUrl: "", apiKey: "", model: "", command: "", args: "", workdir: "" };
// Draf halaman Sinkronisasi (diisi dari snapshot.settings.webdav saat dibuka).
const syncForm = {
  includeProxy: false,
  selectedKeys: new Set<string>(),
  keysInit: false,
  sharePass: "",
  relay: false,
  relayUrl: "",
  shareInfo: null as LanSyncShareInfo | null,
  pullAddr: "",
  pullPass: "",
  wdUrl: "",
  wdUser: "",
  wdPass: "",
  wdFile: "maam-sync.maam",
  wdSyncPass: "",
  wdInit: false,
  autoEnabled: false,
  autoPull: false,
  autoProxy: false,
  autoInterval: 15,
  exportPass: "",
  exportRes: null as ExportSyncBundleResponse | null,
  importJson: "",
  importName: "",
  importPass: "",
  busy: "",
  msg: "",
  err: "",
};
let tokenDraft = "";
let tokenMsg = "";
interface VpnStatus { vpnActive: boolean; apps: { packageName: string; label: string }[] }
interface ExitIpInfo { ip: string; city?: string; region?: string; country?: string; org?: string; timezone?: string }
let vpnStatus: VpnStatus | null = null;
let vpnLoading = false;
let exitIpInfo: ExitIpInfo | null = null;
let exitIpMsg = "";
let exitIpBusy = false;
async function refreshVpnStatus() {
  const res = await call<VpnStatus>("get_vpn_status");
  if (res) vpnStatus = res;
  render();
}
async function refreshExitIp() {
  exitIpBusy = true; exitIpMsg = ""; render();
  const res = await call<ExitIpInfo>("check_exit_ip");
  exitIpBusy = false;
  if (res) exitIpInfo = res;
  else exitIpMsg = "Cek IP gagal. Periksa koneksi internetmu lalu coba lagi.";
  render();
}
let ownerNameDraft: string | null = null;
type SettingsPage = "profil" | "jaringan" | "tema" | "keamanan" | "notifikasi" | "bahasa" | "tentang" | "shortcut" | "agen" | "sinkron";
let settingsPage: SettingsPage | null = null;
let ownerStatusDraft: string | null = null;
let appIconLoaded = false;
const APP_ICONS: { id: string; label: string; img: string }[] = [
  { id: "mahkota", label: "Mahkota", img: iconMahkota },
  { id: "gerbang", label: "Gerbang", img: iconGerbang },
  { id: "bulan", label: "Bulan Sabit", img: iconBulan },
  { id: "senja", label: "Mahkota Senja", img: iconSenja },
];
let pinSetupStage: "new" | "confirm" = "new";
let pinSetupFirst = "";

const params = new URLSearchParams(location.search);
const MEMBER_COLORS = ["#1d9e75", "#e07b39", "#7c5cd6", "#0e7c86", "#d64f8b", "#3b7dd8", "#b8860b", "#5b8c5a"];
const GROUP_COLORS = ["#2f7cf6", "#14b8a6", "#e5484d", "#8b5cf6", "#f59e0b", "#22a55b", "#ec4899"];
const ACCENTS = ["auto", "#14181f", "#8a94a6", "#e5484d", "#f0762b", "#f5b301", "#22a55b", "#14b8a6", "#2f7cf6", "#7c5cd6", "#d64f8b"];
const BUBBLES = ["auto", "#d9e8fd", "#d7f0e2", "#fde8d7", "#f6d9e8", "#e4dcfb", "#d3f2f0", "#fde68a", "#2f7cf6", "#22a55b", "#7c5cd6"];
const CHATBGS = ["auto", "#eef2f7", "#ffffff", "#fdf6ec", "#eef7ee", "#f7eef5", "#e8f4f8", "#14181f", "#1c1f26"];
const TZ_CHIPS = ["", "Asia/Jakarta", "America/New_York", "America/Los_Angeles", "Europe/London", "Asia/Tokyo", "Asia/Singapore", "Asia/Shanghai", "UTC"];
function tzFromExit(res: ProxyTestResult): string | null {
  const tz = (res.exitTimezone ?? "").trim();
  if (tz && TZ_CHIPS.includes(tz)) return tz;
  if (tz) {
    if (["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura", "Asia/Pontianak"].includes(tz)) return "Asia/Jakarta";
    if (tz === "Asia/Tokyo") return "Asia/Tokyo";
    if (tz === "Asia/Singapore") return "Asia/Singapore";
    if (["Asia/Shanghai", "Asia/Chongqing", "Asia/Harbin", "Asia/Urumqi"].includes(tz)) return "Asia/Shanghai";
    if (tz === "Europe/London") return "Europe/London";
    if (["America/Los_Angeles", "America/Phoenix", "America/Denver", "America/Boise", "America/Tijuana", "America/Vancouver"].includes(tz)) return "America/Los_Angeles";
    if (tz.startsWith("America/")) return "America/New_York";
  }
  const loc = (res.exitLocation ?? "").toLowerCase();
  if (!loc) return null;
  if (/\bid\b|indonesia|jakarta|surabaya|bandung|medan|makassar|denpasar|semarang|palembang/.test(loc)) return "Asia/Jakarta";
  if (/los angeles|california|san francisco|seattle|las vegas|phoenix|san diego|portland|denver|salt lake/.test(loc)) return "America/Los_Angeles";
  if (/\bus\b|united states|new york|chicago|dallas|houston|miami|atlanta|boston|washington|ashburn/.test(loc)) return "America/New_York";
  if (/\bgb\b|united kingdom|london/.test(loc)) return "Europe/London";
  if (/\bjp\b|japan|tokyo|osaka/.test(loc)) return "Asia/Tokyo";
  if (/\bsg\b|singapore/.test(loc)) return "Asia/Singapore";
  if (/\bcn\b|china|shanghai|beijing|shenzhen|guangzhou/.test(loc)) return "Asia/Shanghai";
  return null;
}

// ---------- helpers ----------
const $ = (s: string, r: ParentNode = document) => r.querySelector<HTMLElement>(s);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const keyOf = (a: AccountKey) => `${a.providerId}:${a.uuid}`;
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
function fmtClock(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}.${String(d.getMinutes()).padStart(2, "0")}`;
}
function fmtTimeInput(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
function dateISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function fmtDateLabel(d: Date): string {
  return d.toLocaleDateString(localeTag(), { weekday: "long", day: "numeric", month: "long" });
}
function dayLabel(ms: number): string {
  const d = new Date(ms); const now = new Date();
  if (dateISO(d) === dateISO(now)) return "Hari ini";
  const y = new Date(now); y.setDate(y.getDate() - 1);
  if (dateISO(d) === dateISO(y)) return "Kemarin";
  return d.toLocaleDateString(localeTag(), { day: "numeric", month: "long", year: "numeric" });
}
function agoText(ms: number): string {
  const diff = Date.now() - ms;
  const m = Math.floor(diff / 60000);
  if (m < 1) return "baru saja";
  if (m < 60) return `${m} menit lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} jam lalu`;
  return `${Math.floor(h / 24)} hari lalu`;
}
function initialOf(name: string): string {
  const t = name.trim();
  return (t[0] ?? "?").toUpperCase();
}
function colorFor(seed: string, palette: string[]): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return palette[h % palette.length];
}
function accountPhoto(acc: AccountRecord | undefined): string | null {
  if (!acc) return null;
  return store.accountPhotos[acc.uuid] ?? acc.avatarUrl ?? null;
}
function avatarHtml(acc: AccountRecord | undefined, name: string, online: boolean): string {
  const photo = accountPhoto(acc);
  // Inisial selalu digambar di bawah foto: bila foto gagal dimuat, img
  // menghapus dirinya (onerror) dan inisial tampil — tidak ada ikon rusak.
  const fallback = `<div class="avatar-fallback" style="background:${colorFor(name, MEMBER_COLORS)}">${esc(initialOf(name))}</div>`;
  const inner = photo
    ? `${fallback}<img class="avatar" src="${esc(photo)}" alt="" onerror="this.remove()" />`
    : fallback;
  return `<div class="av-wrap">${inner}${online ? '<span class="dot"></span>' : ""}</div>`;
}
function ownerDotColor(): string {
  return store.ownerStatusKind === "sibuk" ? "#f59e0b" : store.ownerStatusKind === "tidur" ? "#9aa3b2" : "var(--green)";
}
function ownerAvatarHtml(online = true): string {
  const fallback = `<div class="avatar-fallback" style="background:#f5a301">${esc(initialOf(store.ownerName))}</div>`;
  const inner = store.ownerPhoto
    ? `${fallback}<img class="avatar" src="${esc(store.ownerPhoto)}" alt="" onerror="this.remove()" />`
    : fallback;
  return `<div class="av-wrap">${inner}${online ? `<span class="dot" style="background:${ownerDotColor()}"></span>` : ""}</div>`;
}
function ownerStatusText(): string {
  return store.ownerStatus.trim() || "Online";
}
// ---------- baca foto galeri (berjenjang, robust) ----------
// Akar bug lama: foto dibaca lewat URL.createObjectURL (blob:) lalu
// img.src=blob: — CSP img-src hanya mengizinkan 'self' data:, sehingga
// decode selalu gagal ("Foto itu tidak bisa dibaca"). Sekarang: CSP
// mengizinkan blob:, dan pembacaan berjenjang — native Android
// (BitmapFactory + EXIF, menangani jpg/png/webp/heic & foto besar),
// lalu createImageBitmap, lalu FileReader data URL, terakhir blob:.
async function fileToBase64(f: File): Promise<string> {
  const buf = await f.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function drawToDataUrl(src: CanvasImageSource, sw: number, sh: number, maxDim: number, square: boolean, quality: number): string | null {
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  if (!ctx || sw <= 0 || sh <= 0) return null;
  if (square) {
    const side = Math.min(sw, sh);
    c.width = maxDim; c.height = maxDim;
    ctx.drawImage(src, (sw - side) / 2, (sh - side) / 2, side, side, 0, 0, maxDim, maxDim);
  } else {
    const scale = Math.min(1, maxDim / Math.max(sw, sh));
    c.width = Math.max(1, Math.round(sw * scale));
    c.height = Math.max(1, Math.round(sh * scale));
    ctx.drawImage(src, 0, 0, c.width, c.height);
  }
  return c.toDataURL("image/jpeg", quality);
}
async function readImageFile(f: File, maxDim: number, square: boolean, quality = 0.85): Promise<string | null> {
  if (f.size > 30 * 1024 * 1024) {
    toast(T("Foto terlalu besar (maks 30 MB). Coba foto lain ya."));
    return null;
  }
  // 1) Native Android (paling robust: EXIF, HEIC, foto raksasa).
  if (!mockMode) {
    try {
      const b64 = await fileToBase64(f);
      const res = await invoke<{ dataUrl: string }>("decode_photo_image", { base64Data: b64, maxDim, square });
      if (res?.dataUrl?.startsWith("data:image/")) return res.dataUrl;
    } catch { /* lanjut ke jalur canvas */ }
  }
  // 2) createImageBitmap (menghormati orientasi EXIF bila didukung).
  try {
    const bmp = await createImageBitmap(f, { imageOrientation: "from-image" } as ImageBitmapOptions);
    const out = drawToDataUrl(bmp, bmp.width, bmp.height, maxDim, square, quality);
    bmp.close();
    if (out) return out;
  } catch { /* lanjut */ }
  // 3) FileReader -> data URL -> Image (data: selalu lolos CSP).
  // Setiap jalur diberi batas waktu: Image yang tidak pernah memicu
  // onload/onerror tidak boleh membuat pembacaan menggantung diam-diam.
  const viaDataUrl = await new Promise<string | null>((resolve) => {
    const timer = window.setTimeout(() => resolve(null), 8000);
    const done = (v: string | null) => { window.clearTimeout(timer); resolve(v); };
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => done(drawToDataUrl(img, img.width, img.height, maxDim, square, quality));
      img.onerror = () => done(null);
      img.src = String(reader.result ?? "");
    };
    reader.onerror = () => done(null);
    reader.readAsDataURL(f);
  });
  if (viaDataUrl) return viaDataUrl;
  // 4) Blob URL (kini diizinkan CSP) sebagai jalan terakhir.
  return new Promise<string | null>((resolve) => {
    const url = URL.createObjectURL(f);
    const img = new Image();
    const timer = window.setTimeout(() => { URL.revokeObjectURL(url); resolve(null); }, 8000);
    img.onload = () => { window.clearTimeout(timer); const out = drawToDataUrl(img, img.width, img.height, maxDim, square, quality); URL.revokeObjectURL(url); resolve(out); };
    img.onerror = () => { window.clearTimeout(timer); URL.revokeObjectURL(url); resolve(null); };
    img.src = url;
  });
}
function pickImageFile(onFile: (f: File) => void) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*,.jpg,.jpeg,.png,.webp,.heic,.heif";
  input.style.display = "none";
  document.body.appendChild(input);
  input.addEventListener("change", () => {
    const f = input.files?.[0];
    input.remove();
    if (f) onFile(f);
  });
  input.click();
}
function pickPhoto(onDone: (dataUrl: string) => void) {
  pickImageFile((f) => {
    void (async () => {
      const dataUrl = await readImageFile(f, 256, true, 0.85);
      if (dataUrl) onDone(dataUrl);
      else toast(T("Foto itu tidak bisa dibaca. Coba foto lain ya."));
    })();
  });
}
function mdLite(text: string): string {
  let h = esc(text);
  h = h.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  // Gambar markdown ![alt](url) tampil sebagai gambar sungguhan.
  h = h.replace(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g, '<img class="media" src="$2" alt="$1" data-img-view="$2" data-img-name="$1" />');
  h = h.replace(/(https?:\/\/[^\s<]+)/g, (m, _g, off: number, full: string) => {
    // Jangan jadikan URL di dalam atribut img yang baru dibuat sebagai tautan.
    const before = full.slice(Math.max(0, off - 12), off);
    if (before.includes('src="') || before.includes('data-img-view="')) return m;
    return `<a href="${m}" target="_blank" rel="noreferrer">${m}</a>`;
  });
  return h;
}
function fileIcon(name: string): string {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (ext === "pdf") return "📕";
  if (["txt", "md", "doc", "docx"].includes(ext)) return "📝";
  if (["xls", "xlsx", "csv"].includes(ext)) return "📊";
  if (["zip", "rar", "7z"].includes(ext)) return "🗜️";
  if (["mp3", "wav", "ogg", "m4a"].includes(ext)) return "🎵";
  return "📎";
}
function msgPreviewText(m: GroupChatMessage): string {
  if (m.status === "recalled") return "Pesan ditarik";
  const img = (m.media ?? []).find((x) => x.kind === "image");
  if (img && !m.content.trim()) return "📷 Foto";
  const aud = (m.media ?? []).find((x) => x.kind === "audio" || (x.mimeType ?? "").startsWith("audio/"));
  if (aud && !m.content.trim()) return "🎙️ Pesan suara";
  const vid = (m.media ?? []).find((x) => x.kind === "video");
  if (vid && !m.content.trim()) return "🎬 Video";
  const fil = (m.media ?? [])[0];
  if (fil && !m.content.trim()) return `📎 ${fil.name ?? "Lampiran"}`;
  return m.content.replace(/\s+/g, " ").slice(0, 42);
}
function toast(msg: string) {
  toastMsg = store.lang === "id" ? msg : translateText(msg);
  renderToast();
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { toastMsg = ""; renderToast(); }, 3400);
}
function renderToast() {
  let el = $("#toast-el");
  if (!toastMsg) { el?.remove(); return; }
  if (!el) { el = document.createElement("div"); el.id = "toast-el"; el.className = "toast"; document.body.appendChild(el); }
  el.textContent = toastMsg;
}
async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------- engine access ----------
function friendlyError(e: unknown): string {
  const raw = String(e).replace(/^Error:\s*/, "").trim();
  // Pesan teknis dari lapisan IPC/serde tidak boleh tampil mentah ke pengguna.
  if (/invalid args|invalid type|missing required|unknown variant|failed to deserialize|expected a string|expected u\d+|expected i\d+|expected bool|unit value|Tauri/i.test(raw)) {
    return "Ada data yang tidak terbaca aplikasi. Coba lagi ya — kalau masih gagal, tutup lalu buka lagi aplikasinya.";
  }
  return raw;
}
async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  try {
    const res = (mockMode ? await mockCall(cmd, args) : await invoke<T>(cmd, args)) as T;
    if (res && typeof res === "object" && "accounts" in (res as Record<string, unknown>)) {
      snapshot = res as unknown as ManagerSnapshot;
      onSnapshot();
    }
    return res;
  } catch (e) {
    toast(friendlyError(e));
    return null;
  }
}
function museAccounts(): AccountRecord[] {
  return (snapshot?.accounts ?? []).filter((a) => a.providerId === "muse");
}
/// Akun agen eksternal (API/CLI) disajikan sebagai akun chat biasa agar
/// bisa diajak chat langsung & ikut grup, sama seperti di Nexora.
function externalAccounts(): AccountRecord[] {
  return (snapshot?.externalAgents ?? []).map((e) => ({
    providerId: e.kind === "openai_api" ? "api" : "cli",
    uuid: e.id,
    alias: e.name,
    createdAtMs: e.createdAtMs,
    autoAlias: false,
    proxyUrl: null,
    timezone: null,
    avatarUrl: null,
    quotaText: null,
    quotaPercent: null,
    quotaDetail: null,
    authState: "authenticated" as const,
    cookieExpiresAtMs: null,
    cookieSessionOnly: false,
    lightweightChat: true,
  }));
}
function talkAccounts(): AccountRecord[] {
  return [...museAccounts(), ...externalAccounts()];
}
function accountByUuid(uuid: string): AccountRecord | undefined {
  return talkAccounts().find((a) => a.uuid === uuid);
}
function isExternalAcc(acc: AccountRecord | undefined): boolean {
  return !!acc && acc.providerId !== "muse";
}
function agentKindLabel(acc: AccountRecord): string {
  const rec = (snapshot?.externalAgents ?? []).find((e) => e.id === acc.uuid);
  if (!rec) return "Agen";
  return rec.kind === "openai_api" ? `Agen API · ${rec.model || "model bawaan"}` : `Agen CLI lokal · ${rec.command || "cli"}`;
}
/// Akun sedang bekerja: ada balasan yang sedang diproses (streaming /
/// sending / queued) di chat langsungnya atau di grup mana pun.
function accountBusy(acc: AccountRecord): boolean {
  const busy = (m: GroupChatMessage) => m.role === "assistant" && (m.status === "streaming" || m.status === "sending" || m.status === "queued");
  if (directMessages(acc.uuid).some(busy)) return true;
  return (snapshot?.groupChats ?? []).some((g) => g.messages.some((m) => busy(m) && m.sender?.uuid === acc.uuid));
}
function museIndex(acc: AccountRecord): number {
  const list = [...museAccounts()].sort((a, b) => a.createdAtMs - b.createdAtMs);
  return list.findIndex((a) => a.uuid === acc.uuid) + 1;
}
function lastActivityOf(acc: AccountRecord): number {
  return store.lastActivity[keyOf(acc)] ?? appStartMs;
}
function isOnline(acc: AccountRecord): boolean {
  if (acc.authState !== "authenticated") return false;
  return Date.now() - lastActivityOf(acc) < 20 * 60 * 1000;
}
function presenceText(acc: AccountRecord): string {
  if (accountBusy(acc)) return "Sedang bekerja…";
  if (isExternalAcc(acc)) return `${agentKindLabel(acc)} · ketuk untuk chat`;
  if (acc.authState === "logged_out") return "Belum login · ketuk untuk masuk";
  if (acc.authState === "unknown") return "Memeriksa sesi… · ketuk untuk chat";
  if (isOnline(acc)) return "Online · ketuk untuk chat";
  return `terakhir ${agoText(lastActivityOf(acc))} · ketuk untuk chat`;
}
function accountWaitingApproval(acc: AccountRecord): boolean {
  const waiting = (m: GroupChatMessage) => m.role === "assistant" && (!!m.pendingApproval || m.status === "waiting_approval");
  if (directMessages(acc.uuid).some(waiting)) return true;
  return (snapshot?.groupChats ?? []).some((g) => g.messages.some((m) => waiting(m) && m.sender?.uuid === acc.uuid));
}
function accountDivisionChip(acc: AccountRecord): string {
  const names = (snapshot?.groupChats ?? [])
    .filter((g) => g.members.some((m) => m.uuid === acc.uuid))
    .map((g) => g.name.toLowerCase());
  const inD1 = names.some((n) => n.includes("divisi 1"));
  const inD2 = names.some((n) => n.includes("divisi 2"));
  if (inD1 && inD2) return "DIVISI 1+2";
  if (inD1) return "DIVISI 1";
  if (inD2) return "DIVISI 2";
  return "AKUN";
}
function accountContactState(acc: AccountRecord): { dot: "green" | "yellow" | "gray"; text: string } {
  if (accountWaitingApproval(acc)) return { dot: "yellow", text: "Menunggu ACC" };
  if (accountBusy(acc)) return { dot: "yellow", text: "Sedang bekerja…" };
  if (isExternalAcc(acc)) return { dot: "green", text: "Siap • agen eksternal" };
  if (acc.authState === "authenticated") {
    return isOnline(acc)
      ? { dot: "green", text: "Siap • sesi web terpisah" }
      : { dot: "gray", text: `Terakhir aktif ${agoText(lastActivityOf(acc))}` };
  }
  if (acc.authState === "unknown") return { dot: "gray", text: "Memeriksa sesi…" };
  return { dot: "gray", text: "Belum login" };
}
// ---------- token mingguan ----------
// Data berasal dari sinkron langganan Muse: persen terpakai batas mingguan
// (planUsedPercent), waktu reset (weeklyResetAtMs / planSubtext), dan token
// tambahan topup yang tidak kedaluwarsa (topupBalance/topupTotal). Angka
// hanya ditampilkan bila benar-benar disediakan sinkron.
interface WeeklyTokenInfo {
  synced: boolean;
  usedPct: number | null;
  remPct: number | null;
  resetText: string | null;
  planLine: string;
  topupBalance: number | null;
  topupTotal: number | null;
  topupRemPct: number | null;
}
const MON_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
function weeklyResetText(ms: number): string {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return "";
  const dateTxt = `${d.getDate()} ${MON_ID[d.getMonth()]}`;
  const diff = ms - Date.now();
  if (diff <= 60_000) return `Reset ${dateTxt} · segera reset`;
  const mins = Math.round(diff / 60_000);
  if (mins < 60) return `Reset ${dateTxt} · dalam ±${mins} menit`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Reset ${dateTxt} · dalam ±${hours} jam`;
  const days = Math.round(hours / 24);
  return `Reset ${dateTxt} · dalam ±${days} hari`;
}
function weeklyTokenInfo(a: AccountRecord): WeeklyTokenInfo {
  const d = a.quotaDetail;
  const usedPct = d?.planUsedPercent ?? (a.quotaPercent !== null ? Math.max(0, Math.min(100, 100 - a.quotaPercent)) : null);
  const remPct = usedPct !== null ? Math.max(0, Math.min(100, 100 - usedPct)) : null;
  const resetText = d?.weeklyResetAtMs ? weeklyResetText(d.weeklyResetAtMs) : (d?.planSubtext ?? null);
  const topupBalance = typeof d?.topupBalance === "number" ? d.topupBalance : null;
  const topupTotal = typeof d?.topupTotal === "number" ? d.topupTotal : null;
  const topupRemPct = topupTotal !== null && topupTotal > 0 && topupBalance !== null
    ? Math.max(0, Math.min(100, Math.round((topupBalance / topupTotal) * 100)))
    : null;
  const planLine = [d?.planLabel, d?.planValue].filter(Boolean).join(" · ");
  const synced = !!d && (usedPct !== null || resetText !== null || topupBalance !== null || !!d.planValue);
  return { synced, usedPct, remPct, resetText, planLine, topupBalance, topupTotal, topupRemPct };
}
function weeklyTokenSection(a: AccountRecord): string {
  const info = weeklyTokenInfo(a);
  if (!info.synced) {
    const hint = a.authState === "authenticated"
      ? "Token mingguan belum tersinkron. Data token dimuat ulang setelah sesi terverifikasi; buka halaman login bila belum muncul."
      : "Token mingguan belum tersinkron — login dulu untuk memuat data token akun ini.";
    return `<div class="field" data-token-weekly><label>Token Mingguan</label><div class="hint">${hint}</div></div>`;
  }
  const bar = info.remPct !== null
    ? `<div class="token-row"><span>Sisa <b>${info.remPct}%</b></span><span class="sub">Terpakai ${info.usedPct}%</span></div>
       <div class="quota-bar"><i style="width:${info.remPct}%"></i></div>`
    : "";
  const reset = info.resetText ? `<div class="hint">${esc(info.resetText)}</div>` : "";
  const plan = info.planLine ? `<div class="hint">${esc(info.planLine)}</div>` : "";
  const topup = info.topupBalance !== null
    ? `<div class="token-topup" data-token-topup>
         <div class="token-row"><span>Token tidak hangus: sisa <b>${info.topupBalance.toLocaleString("id-ID")} token</b></span>${info.topupTotal !== null ? `<span class="sub">dari ${info.topupTotal.toLocaleString("id-ID")}</span>` : ""}</div>
         ${info.topupRemPct !== null ? `<div class="quota-bar"><i style="width:${info.topupRemPct}%"></i></div>` : ""}
         <div class="hint">Token tambahan ini tidak kedaluwarsa.</div>
       </div>`
    : "";
  return `<div class="field" data-token-weekly><label>Token Mingguan</label>${bar}${reset}${plan}${topup}</div>`;
}
function contactTokenLine(a: AccountRecord): string {
  if (isExternalAcc(a)) return "";
  const info = weeklyTokenInfo(a);
  if (!info.synced) {
    return a.authState === "authenticated"
      ? `<div class="sub contact-token" data-contact-token>Token mingguan belum tersinkron</div>`
      : "";
  }
  const parts: string[] = [];
  if (info.remPct !== null) parts.push(`Token mingguan: sisa ${info.remPct}%`);
  if (info.resetText) parts.push(info.resetText.replace(/^Reset /, "reset "));
  if (info.topupBalance !== null) parts.push(`tidak hangus ${info.topupBalance.toLocaleString("id-ID")} token`);
  if (!parts.length) return "";
  return `<div class="sub contact-token" data-contact-token>${esc(parts.join(" · "))}</div>`;
}
function contactSummary(): { active: number; total: number; busy: number } {
  const accounts = talkAccounts();
  const active = 1 + accounts.filter((a) => isExternalAcc(a) || a.authState === "authenticated").length;
  const busy = accounts.filter(accountBusy).length;
  return { active, total: accounts.length + 1, busy };
}
function anchorFromEl(el: HTMLElement): CtxAnchor {
  const r = el.getBoundingClientRect();
  const row = el.closest(".msg-row");
  return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, mine: !!row?.classList.contains("mine") };
}
function groupById(id: string): GroupChatRecord | undefined {
  return snapshot?.groupChats.find((g) => g.id === id);
}
function directChatOf(uuid: string) {
  // UUID unik lintas provider (akun Muse & agen eksternal), jadi cukup
  // cocokkan UUID-nya; provider diambil dari catatan akun saat mengirim.
  return (snapshot?.cueDirectChats ?? []).find((c) => c.accountUuid === uuid);
}
function directMessages(uuid: string): GroupChatMessage[] {
  return directChatOf(uuid)?.messages ?? [];
}
function roomKey(r: RoomRef): string {
  return r.kind === "group" ? `g:${r.id}` : `d:${r.uuid}`;
}
function roomMessages(r: RoomRef): GroupChatMessage[] {
  return r.kind === "group" ? (groupById(r.id)?.messages ?? []) : directMessages(r.uuid);
}
function unreadCount(rk: string, msgs: GroupChatMessage[]): number {
  const last = store.lastRead[rk] ?? 0;
  return msgs.filter((m) => m.role === "assistant" && m.createdAtMs > last && m.status === "done").length;
}
function totalUnread(): number {
  let n = 0;
  for (const g of snapshot?.groupChats ?? []) n += unreadCount(`g:${g.id}`, g.messages);
  for (const a of talkAccounts()) n += unreadCount(`d:${a.uuid}`, directMessages(a.uuid));
  return n;
}
function markRead(rk: string) {
  store.lastRead[rk] = Date.now();
  saveStore();
}
function memberName(key: AccountKey | null, fallback: string): string {
  if (!key) return store.ownerName;
  return accountByUuid(key.uuid)?.alias ?? fallback ?? "Muse";
}
const prevAuthState = new Map<string, string>();
const photoSyncTried = new Set<string>();
const tokenSyncTried = new Set<string>();
function ensureAccountPhotoSync() {
  if (!snapshot) return;
  for (const a of museAccounts()) {
    const prev = prevAuthState.get(a.uuid);
    prevAuthState.set(a.uuid, a.authState);
    if (a.authState !== "authenticated") continue;
    const becameAuth = prev !== undefined && prev !== "authenticated";
    const missingPhoto = !a.avatarUrl && !store.accountPhotos[a.uuid];
    // Data token mingguan ikut dimuat ulang bersama pemicu sinkron sesi:
    // reload_account menarik identitas + foto + kuota/token lewat jalur
    // protokol ringan, hasilnya masuk lewat snapshot dan tampilan
    // Kontak/profil segar tanpa restart aplikasi.
    const missingToken = !a.quotaDetail;
    if (becameAuth) tokenSyncTried.delete(a.uuid);
    // Sesi baru terverifikasi ATAU foto akun belum termuat ATAU data token
    // belum tersinkron: muat ulang sekarang.
    if (becameAuth || (missingPhoto && !photoSyncTried.has(a.uuid)) || (missingToken && !tokenSyncTried.has(a.uuid))) {
      photoSyncTried.add(a.uuid);
      tokenSyncTried.add(a.uuid);
      void call("reload_account", { providerId: "muse", uuid: a.uuid });
    }
  }
}
function onSnapshot() {
  if (!snapshot) return;
  releaseLoginGuardIfSettled();
  ensureAccountPhotoSync();
  const now = Date.now();
  for (const w of snapshot.warmAccounts ?? []) {
    if (w.providerId === "muse") store.lastActivity[keyOf(w)] = now;
  }
  for (const g of snapshot.groupChats) {
    for (const m of g.messages) {
      if (m.sender && m.role === "assistant") {
        const k = keyOf(m.sender);
        if ((store.lastActivity[k] ?? 0) < m.createdAtMs) store.lastActivity[k] = m.createdAtMs;
      }
    }
  }
  for (const c of snapshot.cueDirectChats ?? []) {
    for (const m of c.messages) {
      if (m.role === "assistant") {
        const k = `muse:${c.accountUuid}`;
        if ((store.lastActivity[k] ?? 0) < m.createdAtMs) store.lastActivity[k] = m.createdAtMs;
      }
    }
  }
  saveStore();
  handleNotice();
  void ensureDefaultGroups();
  void ensureLightweightFlags();
}
const lightweightSetDone = new Set<string>();
async function ensureLightweightFlags() {
  // Mode ringan dipasang setelah akun benar-benar login, bukan tepat setelah
  // akun dibuat: memasangnya di jendela login memicu probe+snapshot tambahan.
  if (!snapshot || loginGuardActive() || snapshot.switchingAccount) return;
  for (const a of museAccounts()) {
    if (a.authState === "authenticated" && !a.lightweightChat && !lightweightSetDone.has(a.uuid)) {
      lightweightSetDone.add(a.uuid);
      await call("set_account_lightweight_chat", { providerId: "muse", uuid: a.uuid, enabled: true });
    }
  }
}
let lastNotice: string | null = null;
let noticeDismissTimer: number | undefined;
function handleNotice() {
  const notice = snapshot?.notice ?? null;
  if (!notice || notice === lastNotice) return;
  lastNotice = notice;
  // dismiss_notice ditunda dan ditahan selama login berjalan: perintah ini
  // ikut menaikkan nomor urut switch di sisi Rust.
  window.clearTimeout(noticeDismissTimer);
  noticeDismissTimer = window.setTimeout(() => {
    if (!loginGuardActive() && !snapshot?.switchingAccount) void call("dismiss_notice");
  }, 2800);
  if (notice.startsWith("LOGIN_STUCK_IMPORT:")) {
    const uuid = notice.slice("LOGIN_STUCK_IMPORT:".length);
    toast(T("Halaman login belum merespons. Masuk memakai cookie/token sesi ya."));
    if (uuid) {
      store.tokenAccountKey = `muse:${uuid}`;
      saveStore();
      modal = { kind: "none" };
      tab = "pengaturan";
      settingsPage = "jaringan";
      room = null;
      render();
      window.setTimeout(() => document.getElementById("token-section")?.scrollIntoView({ behavior: "smooth" }), 80);
    }
    return;
  }
  toast(notice);
}
async function ensureDefaultGroups() {
  if (syncingGroups || !snapshot) return;
  // Jangan menyentuh grup selama halaman login akun sedang diverifikasi:
  // create_group_chat menaikkan nomor urut switch dan menyembunyikan slot
  // akun, sehingga commit halaman login diabaikan dan spinner macet.
  // Grup juga hanya bisa dibuat dari akun yang sudah login (anggota belum
  // login ditolak Rust), jadi sebelum ada akun login tidak ada gunanya mencoba.
  if (loginGuardActive() || snapshot.switchingAccount) return;
  const accounts = museAccounts().filter((a) => a.authState === "authenticated");
  if (accounts.length === 0) return;
  syncingGroups = true;
  try {
    const wanted = ["NexoraTalk", "Divisi 1", "Divisi 2"];
    const members: AccountKey[] = accounts.map((a) => ({ providerId: "muse", uuid: a.uuid }));
    for (const name of wanted) {
      // Periksa ulang penjaga sebelum SETIAP perintah: login bisa mulai di
      // tengah loop (mis. snapshot probe tiba) dan perintah berikutnya
      // akan menaikkan seq di jendela verifikasi.
      if (loginGuardActive() || snapshot?.switchingAccount) return;
      let g = snapshot.groupChats.find((x) => x.name === name);
      if (!g) {
        const res = await call<ManagerSnapshot>("create_group_chat", { name, members });
        if (!res) return;
        g = res.groupChats.find((x) => x.name === name);
      }
      if (g) {
        if (!store.defaultGroupIds.includes(g.id)) { store.defaultGroupIds.push(g.id); saveStore(); }
        const have = new Set(g.members.map(keyOf));
        const want = new Set(members.map(keyOf));
        if (have.size !== want.size || [...want].some((k) => !have.has(k))) {
          if (loginGuardActive() || snapshot?.switchingAccount) return;
          await call("update_group_chat", { groupId: g.id, name: g.name, members });
        }
      }
    }
  } finally {
    syncingGroups = false;
  }
}

// ---------- mock engine (untuk pratinjau/screenshot) ----------
function mockSnapshot(): ManagerSnapshot {
  const now = Date.now();
  const mkAcc = (uuid: string, alias: string, _minsAgo: number, quota: string, pct: number, avatarUrl: string | null = null): AccountRecord => ({
    providerId: "muse", uuid, alias, createdAtMs: now - 86400000 * 5, autoAlias: false,
    proxyUrl: null, timezone: "Asia/Jakarta", avatarUrl,
    quotaText: quota, quotaPercent: pct,
    quotaDetail: { planLabel: "Paket gratis", planValue: `${pct}% terpakai`, planSubtext: "Batas mingguan diatur ulang Senin", planUsedPercent: pct, extraLabel: "Token tambahan", extraValue: "Sisa 30 token", extraSubtext: "Tidak kedaluwarsa", extraUsedPercent: 70, weeklyResetAtMs: now + 3 * 86400000, topupBalance: 30, topupTotal: 100 },
    authState: "authenticated", cookieExpiresAtMs: null, cookieSessionOnly: false, lightweightChat: true,
  });
  const a1 = mkAcc("mock-1", "Hanna", 1, "Paket gratis · 42%", 42, iconMahkota);
  const a2 = mkAcc("mock-2", "Jendela Misteri", 28, "Paket gratis · 67%", 67, iconBulan);
  const a3 = mkAcc("mock-3", "Yura Klip", 2, "Paket gratis · 18%", 18, iconGerbang);
  if (!store.ownerPhoto) store.ownerPhoto = iconSenja;
  if (!store.ownerStatus) { store.ownerStatus = "Sibuk · produksi Reels"; store.ownerStatusKind = "sibuk"; }
  store.lastActivity["muse:mock-1"] = now - 60000;
  store.lastActivity["muse:mock-2"] = now - 28 * 60000;
  store.lastActivity["muse:mock-3"] = now - 120000;
  store.channels["muse:mock-1"] = "@diorama.cerita · @angkerstories";
  store.channels["muse:mock-2"] = "@jendelamisteri.official";
  store.channels["muse:mock-3"] = "@YuraClipsy3k";
  const key = (u: string): AccountKey => ({ providerId: "muse", uuid: u });
  const msg = (id: string, role: string, sender: AccountKey | null, senderName: string, content: string, minsAgo: number, status: GroupChatMessage["status"] = "done"): GroupChatMessage => ({
    id, role, sender, senderName, content, createdAtMs: now - minsAgo * 60000, status,
    targets: [], error: null,
  });
  const groupMsgs: GroupChatMessage[] = [
    msg("m1", "user", null, "Paksu", "@all Absen", 42),
    msg("m2", "assistant", key("mock-1"), a1.alias, "Hadir, Bos 👋 siap jalan.", 41),
    msg("m3", "assistant", key("mock-2"), a2.alias, "Hadir! Jendela standby.", 41),
    msg("m4", "assistant", key("mock-3"), a3.alias, "Hadir, Yura siap ✅", 40),
    msg("m5", "user", null, "Paksu", "Status upload hari ini gimana?", 12),
    msg("m6", "assistant", key("mock-1"), a1.alias, "Diorama 09.00 Pajajaran Menghilang sudah tayang. Komodo 12.00 terjadwal, Sultan Hasanuddin 17.00 terjadwal.", 11),
    msg("m7", "assistant", key("mock-3"), a3.alias, "Yura: 3 video siap antre — 09.00 Nyamuk Gatal, 12.00 Tersedak, 19.00 Penumpang Terakhir Kereta Malam Part 10.", 10),
  ];
  const groups: GroupChatRecord[] = [
    { id: "g-main", name: "NexoraTalk", members: [key("mock-1"), key("mock-2"), key("mock-3")], createdAtMs: now - 86400000, messages: groupMsgs, sharedContext: "", sharedSkills: [], memberRoles: [] },
    { id: "g-d1", name: "Divisi 1", members: [key("mock-1"), key("mock-2"), key("mock-3")], createdAtMs: now - 86400000, messages: [], sharedContext: "", sharedSkills: [], memberRoles: [] },
    { id: "g-d2", name: "Divisi 2", members: [key("mock-1"), key("mock-2"), key("mock-3")], createdAtMs: now - 86400000, messages: [], sharedContext: "", sharedSkills: [], memberRoles: [] },
  ];
  store.defaultGroupIds = ["g-main", "g-d1", "g-d2"];
  const today = dateISO(new Date());
  if (!store.schedule[today]) {
    store.schedule[today] = {
      "muse:mock-1": [
        { id: "s1", time: "09:00", title: "Kenapa Kerajaan Pajajaran Menghilang?", status: "tayang" },
        { id: "s2", time: "12:00", title: "Kenapa Komodo Hanya Ada di Indonesia?", status: "terjadwal" },
        { id: "s3", time: "17:00", title: "Kenapa Sultan Hasanuddin Disebut Ayam Jantan dari Timur?", status: "terjadwal" },
      ],
      "muse:mock-2": [
        { id: "s4", time: "16:00", title: "Pompa Nomor Tiga Itu Mengisi Sendiri", status: "terjadwal" },
        { id: "s5", time: "20:00", title: "Mesin Cuci Nomor 7 Itu Berputar Sendiri", status: "siap" },
      ],
      "muse:mock-3": [],
    };
  }
  return {
    platform: "android",
    providers: [{ id: "muse", name: "Muse", shortName: "Muse", enabled: true, statusText: "", entryUrl: "https://muse.ai/", homepageUrl: "https://muse.ai/", callbackOrigins: [], verifiedMethods: [] }],
    accounts: [a1, a2, a3],
    selectedProviderId: "muse",
    activeAccount: null, switchingAccount: null,
    warmAccounts: [key("mock-1"), key("mock-3")],
    lastCommitted: null, pendingCleanup: [], conflicts: [], notice: null, modalActive: false,
    settings: { minimizeToTray: false, globalShortcut: "", autoApprove: false, isolateSameProxyKeepAlive: false, silentSyncIntervalMins: 10, replyNotificationEnabled: true },
    globalShortcutActive: false, globalShortcutError: null,
    groupChats: groups, activeGroupId: "g-main",
    externalAgents: [
      { id: "mock-agent-1", kind: "openai_api", name: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", apiKey: "sk-mock", model: "deepseek-chat", command: "", args: [], workdir: null, createdAtMs: now - 3600000 },
    ],
    promptTemplates: [
      { id: "pt-sum", shortcut: "sum", title: "Ringkas", content: "Ringkas percakapan ini jadi poin-poin singkat." },
      { id: "pt-tr", shortcut: "tr", title: "Terjemahkan", content: "Terjemahkan teks berikut ke Bahasa Indonesia:" },
      { id: "pt-code", shortcut: "code", title: "Bantu coding", content: "Bantu saya menulis kode untuk:" },
    ],
    cueDirectChats: [
      { providerId: "muse", accountUuid: "mock-1", messages: [
        msg("d1", "user", null, "Paksu", "Besok jadwal Diorama jam berapa aja?", 90),
        msg("d2", "assistant", key("mock-1"), a1.alias, "Besok: 09.00 Pajajaran Menghilang, 12.00 Komodo, 17.00 Sultan Hasanuddin. Semua sudah terjadwal.", 89),
      ] },
      { providerId: "muse", accountUuid: "mock-3", messages: [
        msg("d3", "assistant", key("mock-3"), a3.alias, "Video klip 19.00 sudah siap, tinggal QC.", 30),
      ] },
    ],
  };
}
let mockSnap: ManagerSnapshot | null = null;
async function mockCall(cmd: string, args?: Record<string, unknown>): Promise<unknown> {
  if (!mockSnap) mockSnap = mockSnapshot();
  const snap = mockSnap;
  const now = Date.now();
  const pushReply = (msgs: GroupChatMessage[], senderUuid: string, text: string) => {
    const acc = snap.accounts.find((a) => a.uuid === senderUuid);
    const m: GroupChatMessage = { id: uid(), role: "assistant", sender: { providerId: "muse", uuid: senderUuid }, senderName: acc?.alias ?? "Muse", content: "", createdAtMs: now, status: "streaming", targets: [], error: null };
    msgs.push(m);
    render();
    window.setTimeout(() => { m.content = text; m.status = "done"; m.createdAtMs = Date.now(); onSnapshot(); render(); }, 1400);
  };
  switch (cmd) {
    case "get_manager_state": return snap;
    case "send_group_message": {
      const g = snap.groupChats.find((x) => x.id === args?.groupId);
      if (!g) return snap;
      g.messages.push({ id: uid(), role: "user", sender: null, senderName: store.ownerName, content: String(args?.content ?? ""), createdAtMs: now, status: "done", targets: (args?.targetMembers as AccountKey[]) ?? [], error: null });
      const targets = ((args?.targetMembers as AccountKey[] | null) ?? g.members).map((t) => t.uuid);
      window.setTimeout(() => {
        for (const u of targets) pushReply(g.messages, u, "Siap, Bos. Sudah saya catat dan saya kerjakan.");
      }, 500);
      return snap;
    }
    case "send_direct_message": {
      const uuid = String(args?.uuid ?? "");
      const targetAcc = snap.accounts.find((a) => a.uuid === uuid);
      if (targetAcc && targetAcc.authState !== "authenticated") {
        throw new Error("Silakan selesaikan otorisasi masuk akun Muse ini terlebih dahulu");
      }
      let chat = snap.cueDirectChats?.find((c) => c.accountUuid === uuid);
      if (!chat) { chat = { providerId: String(args?.providerId ?? "muse"), accountUuid: uuid, messages: [] }; snap.cueDirectChats?.push(chat); }
      const atts = (args?.attachments as DirectUploadAttachment[] | undefined) ?? [];
      const media = atts.map((a) => a.mimeType.startsWith("image/")
        ? { kind: "image", url: `data:${a.mimeType};base64,${a.dataBase64}`, mimeType: a.mimeType, name: a.name }
        : a.mimeType.startsWith("audio/")
          ? { kind: "audio", url: `data:${a.mimeType};base64,${a.dataBase64}`, mimeType: a.mimeType, name: a.name }
          : a.mimeType.startsWith("video/")
            ? { kind: "video", url: `data:${a.mimeType};base64,${a.dataBase64}`, mimeType: a.mimeType, name: a.name }
            : { kind: "file", url: "", mimeType: a.mimeType, name: a.name });
      chat.messages.push({ id: uid(), role: "user", sender: null, senderName: store.ownerName, content: String(args?.content ?? ""), createdAtMs: now, status: "done", targets: [], error: null, media });
      window.setTimeout(() => pushReply(chat!.messages, uuid, "Siap, Bos. Lagi saya siapkan ya."), 500);
      return snap;
    }
    case "create_group_chat": {
      const g: GroupChatRecord = { id: uid(), name: String(args?.name ?? "Grup"), members: (args?.members as AccountKey[]) ?? [], createdAtMs: now, messages: [], sharedContext: "", sharedSkills: [], memberRoles: [] };
      snap.groupChats.push(g);
      return snap;
    }
    case "update_group_chat": {
      const g = snap.groupChats.find((x) => x.id === args?.groupId);
      if (g) { g.name = String(args?.name ?? g.name); g.members = (args?.members as AccountKey[]) ?? g.members; }
      return snap;
    }
    case "delete_group_chat": snap.groupChats = snap.groupChats.filter((x) => x.id !== args?.groupId); return snap;
    case "add_account": {
      const uuid = uid();
      snap.accounts.push({ providerId: "muse", uuid, alias: String(args?.alias || `Muse ${snap.accounts.length + 1}`), createdAtMs: now, autoAlias: false, proxyUrl: null, timezone: "Asia/Jakarta", avatarUrl: null, quotaText: null, quotaPercent: null, quotaDetail: null, authState: "logged_out", cookieExpiresAtMs: null, cookieSessionOnly: false, lightweightChat: true });
      return snap;
    }
    case "remove_account": snap.accounts = snap.accounts.filter((a) => a.uuid !== args?.uuid); return snap;
    case "rename_account": { const a = snap.accounts.find((x) => x.uuid === args?.uuid); if (a) a.alias = String(args?.alias ?? a.alias); return snap; }
    case "set_account_lightweight_chat": { const a = snap.accounts.find((x) => x.uuid === args?.uuid); if (a) a.lightweightChat = Boolean(args?.enabled); return snap; }
    case "import_account_cookies": { const a = snap.accounts.find((x) => x.uuid === args?.uuid); if (a) { a.authState = "authenticated"; a.quotaText = "Paket gratis · 5%"; a.quotaPercent = 5; } return snap; }
    case "clear_account_data": { const a = snap.accounts.find((x) => x.uuid === args?.uuid); if (a) { a.authState = "logged_out"; a.quotaText = null; a.quotaPercent = null; a.quotaDetail = null; } return snap; }
    case "trigger_quota_sync": return snap;
    case "test_account_proxy": return { ok: true, latencyMs: 120, statusCode: 200, targetHost: "muse.ai", usedProxy: false, message: "Rute langsung Nexora · Tanpa proxy — koneksi langsung · muse.ai · latensi 120ms (koneksi pertama 240ms · HTTP 200) · IP keluar 36.85.10.20 (ID · Jakarta)", exitIp: "36.85.10.20", exitLocation: "ID · Jakarta", exitTimezone: "Asia/Jakarta", routeLabel: "Rute langsung Nexora" } satisfies ProxyTestResult;
    case "clear_direct_chat": { const c = snap.cueDirectChats?.find((x) => x.accountUuid === args?.uuid); if (c) c.messages = []; return snap; }
    case "clear_group_messages": { const g = snap.groupChats.find((x) => x.id === args?.groupId); if (g) g.messages = []; return snap; }
    case "delete_direct_message": { const c = snap.cueDirectChats?.find((x) => x.accountUuid === args?.uuid); if (c) c.messages = c.messages.filter((x) => x.id !== args?.msgId); return snap; }
    case "recall_direct_message": { const m = snap.cueDirectChats?.find((x) => x.accountUuid === args?.uuid)?.messages.find((x) => x.id === args?.msgId); if (m && m.role === "user") { m.content = ""; m.media = []; m.status = "recalled"; } return snap; }
    case "delete_group_message": { const g = snap.groupChats.find((x) => x.id === args?.groupId); if (g) g.messages = g.messages.filter((x) => x.id !== args?.msgId); return snap; }
    case "recall_group_message": { const m = snap.groupChats.find((x) => x.id === args?.groupId)?.messages.find((x) => x.id === args?.msgId); if (m && m.role === "user") { m.content = ""; m.media = []; m.status = "recalled"; } return snap; }
    case "save_prompt_template": {
      snap.promptTemplates ??= [];
      const id = String(args?.id ?? "") || uid();
      const rec = { id, shortcut: String(args?.shortcut ?? ""), title: String(args?.title ?? ""), content: String(args?.content ?? "") };
      const i = snap.promptTemplates.findIndex((x) => x.id === id);
      if (i >= 0) snap.promptTemplates[i] = rec; else snap.promptTemplates.push(rec);
      return snap;
    }
    case "delete_prompt_template": snap.promptTemplates = (snap.promptTemplates ?? []).filter((x) => x.id !== args?.id); return snap;
    case "upsert_external_agent": {
      const id = String(args?.id ?? "") || uid();
      const rec = { id, kind: (args?.kind as "openai_api" | "local_cli") ?? "openai_api", name: String(args?.name ?? "Agen"), baseUrl: String(args?.baseUrl ?? ""), apiKey: String(args?.apiKey ?? ""), model: String(args?.model ?? ""), command: String(args?.command ?? ""), args: (args?.args as string[]) ?? [], workdir: (args?.workdir as string | null) ?? null, createdAtMs: now };
      const i = snap.externalAgents.findIndex((x) => x.id === id);
      if (i >= 0) snap.externalAgents[i] = rec; else snap.externalAgents.push(rec);
      return snap;
    }
    case "delete_external_agent": snap.externalAgents = snap.externalAgents.filter((x) => x.id !== args?.id); return snap;
    case "set_ui_zoom": if (snap.settings) snap.settings.uiZoomPercent = Number(args?.zoomPercent ?? 100); return snap;
    case "start_lan_sync_share": case "start_relay_sync_share":
      return { mode: cmd === "start_relay_sync_share" ? "relay" : "lan", address: "192.168.1.20:48123", passphrase: "482913", syncUri: "maam-sync://192.168.1.20:48123#482913", qrSvg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#fff"/><rect x="10" y="10" width="24" height="24" fill="#111"/><rect x="66" y="10" width="24" height="24" fill="#111"/><rect x="10" y="66" width="24" height="24" fill="#111"/><rect x="45" y="45" width="12" height="12" fill="#111"/></svg>', expiresAtMs: now + 180000, maxDownloads: 3, accountCount: snap.accounts.length, cookieAccountCount: snap.accounts.length };
    case "stop_lan_sync_share": return null;
    case "scan_sync_qr_code": return { content: "maam-sync://192.168.1.20:48123#482913", cancelled: false };
    case "pull_lan_sync_share": case "pull_webdav_sync": case "import_sync_bundle":
      return { snapshot: snap, summary: { addedAccounts: 1, updatedAccounts: 2, importedCookieAccounts: 3, skippedCookieAccounts: 0, mergedGroups: 1, mergedExternalAgents: 0 } };
    case "test_webdav_sync": return { ok: true, remoteUrl: String(args?.url ?? ""), fileExists: true, message: "(mock) Koneksi WebDAV berhasil, file sinkron ditemukan." };
    case "push_webdav_sync": return { remoteUrl: String(args?.url ?? ""), accountCount: snap.accounts.length, cookieAccountCount: snap.accounts.length, sizeBytes: 123456 };
    case "update_webdav_auto_sync": {
      snap.settings.webdav = { url: String(args?.url ?? ""), username: String(args?.username ?? ""), password: String(args?.password ?? ""), filename: String(args?.filename ?? "maam-sync.maam"), syncPassphrase: String(args?.syncPassphrase ?? ""), autoSyncEnabled: Boolean(args?.autoSyncEnabled), autoPullOnStartup: Boolean(args?.autoPullOnStartup), autoPushIntervalMins: Number(args?.autoPushIntervalMins ?? 15), autoIncludeProxy: Boolean(args?.autoIncludeProxy), lastSyncStatus: "Berhasil (mock)", lastSyncAtMs: now };
      return snap;
    }
    case "export_sync_bundle": return { filename: "maam-sync.maam", savedPath: null, downloadId: null, bundleJson: "{\"mock\":\"terenkripsi\"}", accountCount: snap.accounts.length, cookieAccountCount: snap.accounts.length };
    case "retry_group_message": case "retry_direct_message": return snap;
    case "resolve_direct_approval": return snap;
    case "switch_account": {
      (window as unknown as Record<string, unknown>).__lastSwitchArgs = args;
      if (localStorage.getItem("__mockLoginFail") === "1") { snap.switchingAccount = null; snap.notice = "Gagal membuka halaman sesi terpisah: uji gagal"; return snap; }
      snap.switchingAccount = { providerId: "muse", uuid: String(args?.uuid ?? "") };
      snap.notice = null;
      { const a = snap.accounts.find((x) => x.uuid === args?.uuid); if (a && a.authState !== "authenticated") { a.authState = "authenticated"; a.quotaText = "Paket gratis · 5%"; a.quotaPercent = 95; a.quotaDetail = { planLabel: "Paket gratis", planValue: "5% terpakai", planSubtext: "Batas mingguan diatur ulang Senin", planUsedPercent: 5, extraLabel: null, extraValue: null, extraSubtext: null, extraUsedPercent: null, weeklyResetAtMs: now + 5 * 86400000, topupBalance: null, topupTotal: null }; } }
      toast("(mock) Halaman login akun dibuka");
      return snap;
    }
    case "reload_account": {
      const a = snap.accounts.find((x) => x.uuid === args?.uuid);
      if (a && a.authState === "authenticated" && !a.avatarUrl) a.avatarUrl = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==";
      (window as unknown as Record<string, unknown>).__lastReloadArgs = args;
      return snap;
    }
    case "select_group_chat": return snap;
    case "update_app_settings": {
      if (snap.settings) {
        snap.settings.silentSyncIntervalMins = Number(args?.silentSyncIntervalMins ?? snap.settings.silentSyncIntervalMins);
        snap.settings.replyNotificationEnabled = Boolean(args?.replyNotificationEnabled ?? true);
      }
      return snap;
    }
    case "post_local_notification": toast(`🔔 ${String(args?.title ?? "")}`); return null;
    case "open_app_settings": toast("(mock) Info aplikasi dibuka"); return undefined;
    case "request_battery_exemption": return false;
    case "biometric_available": return true;
    case "authenticate_biometric": return true;
    case "export_talk_backup": return { filename: "nexoratalk-cadangan.maam", bundleJson: "{\"mock\":true}" };
    case "import_talk_backup": return { localStoreJson: null };
    case "open_external_url": return null;
    case "get_vpn_status": return { vpnActive: true, apps: [{ packageName: "com.example.pawxy", label: "Pawxy" }, { packageName: "com.example.vpn", label: "VPN Cepat" }] };
    case "set_app_icon": return { iconId: String(args?.iconId ?? "mahkota") };
    case "get_app_icon": return { iconId: store.appIcon };
    case "check_exit_ip": return { ip: "135.136.109.118", city: "Los Angeles", region: "California", country: "US", org: "AS9009 M247", timezone: "America/Los_Angeles" };
    case "open_vpn_app": toast("Membuka aplikasi VPN…"); return null;
    case "open_vpn_settings": toast("Membuka pengaturan VPN Android…"); return null;
    case "test_reply_notification": toast("🔔 Notifikasi uji terkirim"); return null;
    case "speech_capabilities": return { sttAvailable: true, ttsAvailable: true, micPermission: true };
    case "recognize_speech_once": return { text: "Halo, ini uji panggilan suara." };
    case "stop_speech_recognition": case "stop_speaking": case "set_call_speaker": return null;
    case "speak_text": return { ok: true };
    default: return snap;
  }
}

// ---------- theme ----------
function fontZoomPercent(): number {
  return store.fontScale === "kecil" ? 85 : store.fontScale === "besar" ? 118 : 100;
}
function applyTheme() {
  const root = document.documentElement;
  root.dataset.theme = store.theme;
  const style = root.style;
  const accentDefault: Record<ThemeId, string> = { pixel: "#2f6fde", simpel: "#2fdc72", teal: "#2dd4bf", kertas: "#ff7a59" };
  const accent = store.accent === "auto" ? accentDefault[store.theme] : store.accent;
  style.setProperty("--accent", accent);
  style.setProperty("--on-accent", luminance(accent) > 0.62 ? "#14181f" : "#ffffff");
  if (store.bubbleMine !== "auto") style.setProperty("--bubble-mine", store.bubbleMine);
  else style.removeProperty("--bubble-mine");
  if (store.chatBg !== "auto") style.setProperty("--chat-bg", store.chatBg);
  else style.removeProperty("--chat-bg");
  style.setProperty("--font-size", store.fontScale === "kecil" ? "12.5px" : store.fontScale === "besar" ? "15px" : "13.5px");
  // Ukuran huruf memakai zoom dokumen persis mekanisme Nexora
  // (document.documentElement.style.zoom): hampir semua komponen memakai
  // px tetap, jadi variabel --font-size saja nyaris tidak terlihat.
  // Zoom memperbesar seluruh tampilan (chat, daftar, menu) secara nyata.
  const zoomPct = fontZoomPercent();
  root.style.zoom = zoomPct === 100 ? "" : String(zoomPct / 100);
  const fontStacks: Record<LocalStore["fontFamily"], string> = {
    bawaan: '-apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    serif: 'Georgia, "Noto Serif", "Times New Roman", serif',
    mono: '"Roboto Mono", "Droid Sans Mono", "Courier New", monospace',
    ringkas: '"Roboto Condensed", "Arial Narrow", Roboto, sans-serif',
  };
  style.setProperty("--font-family", fontStacks[store.fontFamily] ?? fontStacks.bawaan);
}
// Tinggi aplikasi mengikuti tinggi WebView. Inset keyboard ditangani
// native Android (MainActivity menerapkan padding bawah sebesar tinggi
// IME ke wadah WebView), sehingga innerHeight sudah menyusut tepat
// sebesar keyboard dan composer yang menempel di dasar layout duduk
// persis di atas keyboard. Frontend tidak lagi menghitung tinggi dari
// visualViewport sebagai sumber utama — di WebView vivo cara itu
// menyisakan bidang kosong antara composer dan keyboard. visualViewport
// hanya cadangan bila inset native tidak tersedia (mis. pratinjau
// desktop): bila tepi bawah visual viewport jauh lebih kecil dari
// innerHeight saat kolom teks berfokus, pakai tepi itu.
let viewportSyncBound = false;
let fullViewportHeight = 0;
let viewportSyncTimers: number[] = [];
function editableFocused(): boolean {
  const a = document.activeElement as HTMLElement | null;
  if (!a) return false;
  return a.tagName === "TEXTAREA" || a.tagName === "INPUT" || a.isContentEditable === true;
}
function syncViewport() {
  const root = document.documentElement;
  const vv = window.visualViewport;
  const layoutH = window.innerHeight;
  const focused = editableFocused();
  // Tinggi penuh (tanpa keyboard) untuk mendeteksi keyboard terbuka dari
  // penyusutan innerHeight akibat inset native.
  if (!focused && layoutH > fullViewportHeight) fullViewportHeight = layoutH;
  let height = layoutH;
  // Cadangan visualViewport: hanya bila inset native tidak menyusutkan
  // WebView (innerHeight tetap penuh padahal keyboard menutupi bawah).
  if (focused && vv) {
    const vvBottom = vv.offsetTop + vv.height;
    if (vvBottom < layoutH - 40) height = vvBottom;
  }
  const kb = fullViewportHeight > 0 ? Math.max(0, fullViewportHeight - height) : 0;
  const kbOpen = focused && kb > 40;
  height = Math.max(240, Math.round(height));
  const msgs = document.getElementById("msgs") as HTMLElement | null;
  const wasNearBottom = msgs ? (msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 90) : false;
  root.style.setProperty("--app-height", `${height}px`);
  root.style.setProperty("--kb-height", `${Math.round(kbOpen ? kb : 0)}px`);
  root.classList.toggle("kb-open", kbOpen);
  if (msgs && room && (wasNearBottom || document.activeElement?.id === "composer")) {
    requestAnimationFrame(() => { msgs.scrollTop = msgs.scrollHeight; });
  }
}
function scheduleViewportSync() {
  syncViewport();
  for (const t of viewportSyncTimers) window.clearTimeout(t);
  viewportSyncTimers = [60, 150, 300, 600].map((ms) => window.setTimeout(syncViewport, ms));
}
function bindViewportSync() {
  if (viewportSyncBound) return;
  viewportSyncBound = true;
  syncViewport();
  window.visualViewport?.addEventListener("resize", scheduleViewportSync);
  window.visualViewport?.addEventListener("scroll", syncViewport);
  window.addEventListener("resize", scheduleViewportSync);
  window.addEventListener("orientationchange", () => { fullViewportHeight = 0; scheduleViewportSync(); });
  document.addEventListener("focusin", scheduleViewportSync);
  document.addEventListener("focusout", scheduleViewportSync);
}
function luminance(hex: string): number {
  const m = hex.replace("#", "");
  if (m.length < 6) return 0;
  const r = parseInt(m.slice(0, 2), 16) / 255, g = parseInt(m.slice(2, 4), 16) / 255, b = parseInt(m.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// ---------- render shell ----------
let lastModalKind = "none";
function render() {
  // Beri tahu Rust setiap modal dibuka/ditutup (paritas Nexora): selama
  // modal aktif, Rust menahan penyegaran tampilan sesi di belakangnya.
  if (modal.kind !== lastModalKind) {
    lastModalKind = modal.kind;
    if (!mockMode) {
      void invoke<ManagerSnapshot>("set_modal_active", { active: modal.kind !== "none" })
        .then((res) => { if (res && typeof res === "object" && "accounts" in res) snapshot = res; })
        .catch(() => {});
    }
  }
  renderInner();
  translateUI();
  if ((tab === "pengaturan" || modal.kind === "addAccount") && vpnStatus === null && !vpnLoading && !loginGuardActive() && !snapshot?.switchingAccount) {
    vpnLoading = true;
    void call<VpnStatus>("get_vpn_status").then((res) => { vpnLoading = false; if (res) { vpnStatus = res; render(); } });
  }
}
function renderInner() {
  applyTheme();
  document.documentElement.classList.toggle("in-room", !!room && !locked);
  const app = $("#app");
  if (!app) return;
  const scrollEl = $("#scroll-area") as HTMLElement | null;
  const msgsEl = $("#msgs") as HTMLElement | null;
  if (scrollEl) scrollPos["tab:" + tab + ":" + (settingsPage ?? "")] = scrollEl.scrollTop;
  if (msgsEl && room) scrollPos[roomKey(room)] = msgsEl.scrollTop;
  const active = document.activeElement as HTMLElement | null;
  const activeId = active?.id ?? "";
  const selStart = (active as HTMLTextAreaElement | null)?.selectionStart ?? null;

  if (locked) { app.innerHTML = renderLock(); bindLock(); return; }
  if (room) { app.innerHTML = renderRoom(); bindRoom(); }
  else {
    app.innerHTML = `
      <div class="page-head">${renderHead()}</div>
      <div class="scroll-area" id="scroll-area">${renderTab()}</div>
      ${renderTabbar()}`;
    bindTab();
  }
  if (modal.kind !== "none") {
    app.insertAdjacentHTML("beforeend", renderModal());
    bindModal();
  }
  const newScroll = $("#scroll-area") as HTMLElement | null;
  if (newScroll) newScroll.scrollTop = scrollPos["tab:" + tab + ":" + (settingsPage ?? "")] ?? 0;
  const newMsgs = $("#msgs") as HTMLElement | null;
  if (newMsgs && room) {
    if (forceScrollBottom) { newMsgs.scrollTop = newMsgs.scrollHeight; forceScrollBottom = false; }
    else newMsgs.scrollTop = scrollPos[roomKey(room)] ?? newMsgs.scrollHeight;
  }
  if (activeId) {
    const el = document.getElementById(activeId) as HTMLTextAreaElement | null;
    if (el && (el.tagName === "TEXTAREA" || el.tagName === "INPUT")) {
      el.focus();
      if (selStart !== null) { try { el.setSelectionRange(selStart, selStart); } catch { /* abaikan */ } }
    }
  }
  requestAnimationFrame(syncViewport);
}
function renderHead(): string {
  if (tab === "chat") {
    return `<div class="head-row"><div><div class="page-kicker">NexoraTalk · ${esc(store.ownerName)}</div><h1 class="page-title">Chat</h1></div>
      <span class="head-actions"><button class="icon-btn" id="btn-broadcast" title="Siaran">${icon("broadcast", store.theme)}</button>
      <button class="icon-btn" id="btn-announce" title="Pengumuman ke grup utama">${icon("notifications", store.theme)}</button></span></div>`;
  }
  if (tab === "dashboard") {
    const d = dashDay === "today" ? new Date() : new Date(Date.now() + 86400000);
    return `<div class="head-row"><div><div class="page-kicker">${esc(fmtDateLabel(d))} · upload ${dashDay === "today" ? "hari ini" : "besok"}</div><h1 class="page-title">Dashboard</h1></div>
      <span class="head-actions"><button class="icon-btn" id="btn-broadcast" title="Siaran">${icon("broadcast", store.theme)}</button>
      <span class="seg"><button data-dashday="today" class="${dashDay === "today" ? "on" : ""}">Hari ini</button><button data-dashday="tomorrow" class="${dashDay === "tomorrow" ? "on" : ""}">Besok</button></span></span></div>`;
  }
  if (tab === "anggota") {
    return `<div><div class="page-kicker">NexoraTalk · ${esc(store.ownerName)}</div><h1 class="page-title">Kontak</h1></div>`;
  }
  if (settingsPage) {
    const titles: Record<SettingsPage, string> = {
      profil: "Profil", jaringan: "Jaringan", tema: "Tema", keamanan: "Keamanan",
      notifikasi: "Notifikasi", bahasa: "Bahasa", tentang: "Tentang NexoraTalk",
      shortcut: "Shortcut Prompt", agen: "Agen API & CLI", sinkron: "Sinkronisasi",
    };
    return `<div class="head-row"><button class="icon-btn plain back-btn" id="btn-settings-back" title="Kembali">‹</button>
      <div style="flex:1"><div class="page-kicker">Pengaturan</div><h1 class="page-title">${titles[settingsPage]}</h1></div></div>`;
  }
  return `<div><div class="page-kicker">NexoraTalk · ${esc(store.ownerName)}</div><h1 class="page-title">Pengaturan</h1></div>`;
}
function renderTabbar(): string {
  const unread = totalUnread();
  const item = (id: TabId, ic: IconName, label: string) => `
    <button class="tab ${tab === id ? "active" : ""}" data-tab="${id}">
      <span class="ic">${icon(ic, store.theme)}</span>${label}
      ${id === "chat" && unread > 0 ? `<span class="tbadge">${unread > 99 ? "99+" : unread}</span>` : ""}
    </button>`;
  return `<nav class="tabbar">${item("chat", "chat", "Chat")}${item("dashboard", "dashboard", "Dashboard")}${item("anggota", "contacts", "Kontak")}${item("pengaturan", "settings", "Pengaturan")}</nav>`;
}
function renderTab(): string {
  if (tab === "chat") return renderChatTab();
  if (tab === "dashboard") return renderDashboard();
  if (tab === "anggota") return renderMembers();
  return renderSettings();
}
function bindTab() {
  document.querySelectorAll<HTMLElement>("[data-tab]").forEach((el) => {
    el.addEventListener("click", () => {
      const next = el.dataset.tab as TabId;
      if (next === "pengaturan" && tab === "pengaturan") settingsPage = null;
      tab = next; render();
    });
  });
  $("#btn-settings-back")?.addEventListener("click", () => { settingsPage = null; render(); });
  $("#btn-broadcast")?.addEventListener("click", () => { openBroadcast(); });
  $("#btn-announce")?.addEventListener("click", () => {
    const main = (snapshot?.groupChats ?? []).find((g) => g.name === "NexoraTalk") ?? snapshot?.groupChats[0];
    if (main) { openRoom({ kind: "group", id: main.id }); drafts[roomKey({ kind: "group", id: main.id })] = "@all "; render(); }
    else toast("Belum ada grup. Tambah akun Muse dulu ya.");
  });
  document.querySelectorAll<HTMLElement>("[data-dashday]").forEach((el) => {
    el.addEventListener("click", () => { dashDay = el.dataset.dashday as "today" | "tomorrow"; render(); });
  });
  if (tab === "chat") bindChatTab();
  if (tab === "dashboard") bindDashboard();
  if (tab === "anggota") bindMembers();
  if (tab === "pengaturan") bindSettings();
}
function openRoom(r: RoomRef) {
  room = r;
  replyTo = null; mentionOpen = false; slashOpen = false; roomSearchOpen = false; roomSearchQuery = ""; selectMode = null;
  markRead(roomKey(r));
  forceScrollBottom = true;
  if (r.kind === "group") void call("select_group_chat", { groupId: r.id });
  render();
}
function closeRoom() {
  if (callSession) endCall(false);
  cancelVoiceRecording(false);
  room = null; replyTo = null; mentionOpen = false; slashOpen = false; selectMode = null;
  render();
}

// ---------- chat tab ----------
function renderChatTab(): string {
  const accounts = talkAccounts();
  if (accounts.length === 0) {
    return `<div class="card empty-card" style="display:block">
      <div class="big">💬</div>
      <div style="font-weight:800;font-size:15px">Belum ada akun Muse</div>
      <p>Tambahkan akun Muse pertamamu. Setelah login, akun itu jadi anggota NexoraTalk: punya ruang pribadi 1-on-1 dan ikut semua grup.</p>
      <button class="btn" data-act="add-account">＋ Tambah akun Muse</button>
    </div>`;
  }
  const stories = `
    <div class="story-row">
      <button class="story" data-owner-profile><div class="ring online" style="border-color:${ownerDotColor()}">${ownerAvatarHtml(false)}<span class="dot" style="background:${ownerDotColor()}"></span></div><span class="nm">Kamu</span>${store.ownerStatus.trim() ? `<span class="st">${esc(store.ownerStatus.trim())}</span>` : ""}</button>
      ${accounts.map((a) => `
        <button class="story" data-open-direct="${a.uuid}">
          <div class="ring ${isOnline(a) ? "online" : ""}">${avatarHtml(a, a.alias, false)}${isOnline(a) ? '<span class="dot"></span>' : ""}</div>
          <span class="nm">${esc(a.alias)}</span>
        </button>`).join("")}
    </div>`;
  const privates = accounts.map((a) => {
    const unread = unreadCount(`d:${a.uuid}`, directMessages(a.uuid));
    const last = directMessages(a.uuid).slice(-1)[0];
    const busy = accountBusy(a);
    return `<button class="card" data-open-direct="${a.uuid}" data-longpress-account="${a.uuid}">
      <span class="card-avatar" data-profile-avatar="${a.uuid}" title="Lihat profil">${avatarHtml(a, a.alias, isOnline(a))}</span>
      <div class="main"><div class="name">${esc(a.alias)}${busy ? ' <span class="busy-pill"><i></i>bekerja</span>' : ""}</div>
      <div class="sub">${busy ? '<span class="on">Sedang bekerja…</span>' : a.authState === "authenticated" && isOnline(a) && !isExternalAcc(a) ? '<span class="on">Online</span> · ketuk untuk chat' : esc(presenceText(a))}</div></div>
      ${last ? `<span class="time">${fmtClock(last.createdAtMs)}</span>` : ""}
      ${unread > 0 ? `<span class="badge">${unread}</span>` : ""}
    </button>`;
  }).join("");
  const groups = (snapshot?.groupChats ?? []).map((g) => {
    const unread = unreadCount(`g:${g.id}`, g.messages);
    const last = g.messages.slice(-1)[0];
    const preview = last ? `${last.role === "user" ? store.ownerName : memberName(last.sender, last.senderName)}: ${msgPreviewText(last)}` : "Belum ada pesan · ketuk untuk mulai";
    return `<button class="card" data-open-group="${g.id}" data-longpress-group="${g.id}">
      <div class="group-av" style="background:${colorFor(g.id, GROUP_COLORS)}">#</div>
      <div class="main"><div class="name">${esc(g.name)}</div><div class="sub">${esc(preview)}</div></div>
      ${last ? `<span class="time">${fmtClock(last.createdAtMs)}</span>` : ""}
      ${unread > 0 ? `<span class="badge">${unread}</span>` : ""}
    </button>`;
  }).join("");
  return `${stories}
    <div class="section-head"><h2>Ruang Pribadi</h2><span>1-on-1 tiap Muse</span><span class="spacer"></span><button class="add-link" data-act="add-account">＋ Akun</button></div>
    ${privates}
    <div class="section-head"><h2>Grup</h2><span>semua anggota</span><span class="spacer"></span><button class="add-link" data-act="create-group">＋ Grup</button></div>
    ${groups || '<div class="note">Grup akan dibuat otomatis setelah akun pertama ditambahkan.</div>'}`;
}
function bindChatTab() {
  $("[data-owner-profile]")?.addEventListener("click", () => { tab = "pengaturan"; settingsPage = "profil"; room = null; render(); });
  document.querySelectorAll<HTMLElement>("[data-open-direct]").forEach((el) => {
    el.addEventListener("click", () => openRoom({ kind: "direct", uuid: el.dataset.openDirect as string }));
  });
  // Ketuk foto akun di daftar membuka profilnya (bukan ruang chat).
  document.querySelectorAll<HTMLElement>("[data-profile-avatar]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      modal = { kind: "memberDetail", uuid: el.dataset.profileAvatar as string };
      render();
    });
  });
  document.querySelectorAll<HTMLElement>("[data-open-group]").forEach((el) => {
    el.addEventListener("click", () => openRoom({ kind: "group", id: el.dataset.openGroup as string }));
  });
  document.querySelectorAll<HTMLElement>("[data-act='add-account']").forEach((el) => el.addEventListener("click", () => { modal = { kind: "addAccount" }; render(); }));
  document.querySelectorAll<HTMLElement>("[data-act='create-group']").forEach((el) => el.addEventListener("click", () => { groupForm.name = ""; groupForm.members = new Set(talkAccounts().map((a) => a.uuid)); modal = { kind: "createGroup" }; render(); }));
  bindLongPress("[data-longpress-account]", (el) => { modal = { kind: "accountMenu", uuid: el.dataset.longpressAccount as string }; render(); });
  bindLongPress("[data-longpress-group]", (el) => { modal = { kind: "groupMenu", groupId: el.dataset.longpressGroup as string }; render(); });
}
function bindLongPress(selector: string, fn: (el: HTMLElement) => void) {
  document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
    let timer = 0;
    let startX = 0; let startY = 0; let fired = false;
    const clear = () => window.clearTimeout(timer);
    el.addEventListener("pointerdown", (e) => {
      const pe = e as PointerEvent;
      startX = pe.clientX; startY = pe.clientY; fired = false;
      clear();
      timer = window.setTimeout(() => {
        fired = true;
        suppressBubbleClickUntil = Date.now() + 650;
        try { navigator.vibrate?.(12); } catch { /* abaikan */ }
        fn(el);
      }, 480);
    });
    el.addEventListener("pointermove", (e) => {
      const pe = e as PointerEvent;
      if (Math.abs(pe.clientX - startX) > 10 || Math.abs(pe.clientY - startY) > 10) clear();
    });
    ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => el.addEventListener(ev, () => { clear(); if (fired) suppressBubbleClickUntil = Date.now() + 650; }));
    el.addEventListener("contextmenu", (e) => { e.preventDefault(); suppressBubbleClickUntil = Date.now() + 650; fn(el); });
    el.addEventListener("dragstart", (e) => e.preventDefault());
  });
}

// ---------- room ----------
function typingMembers(r: RoomRef): string[] {
  const msgs = roomMessages(r);
  const names: string[] = [];
  for (const m of msgs) {
    if (m.role === "assistant" && (m.status === "streaming" || m.status === "sending" || m.status === "queued")) {
      const n = memberName(m.sender, m.senderName);
      if (!names.includes(n)) names.push(n);
    }
  }
  return names;
}
const WALLPAPER_BUILTINS: { id: string; label: string; css: string }[] = [
  { id: "senja", label: "Senja", css: "linear-gradient(160deg,#fde8d7 0%,#f7c8a0 45%,#e88ca0 100%)" },
  { id: "langit", label: "Langit", css: "linear-gradient(165deg,#dff3ff 0%,#a8d8f8 55%,#7fb8e8 100%)" },
  { id: "daun", label: "Daun", css: "linear-gradient(160deg,#e6f7e3 0%,#b5e3b0 55%,#7cc47f 100%)" },
  { id: "malam", label: "Malam", css: "linear-gradient(165deg,#232733 0%,#2b2154 60%,#123b5c 100%)" },
  { id: "permen", label: "Permen", css: "linear-gradient(160deg,#ffe3f1 0%,#ffd6e8 40%,#c8e6ff 100%)" },
];
function wallpaperCssValue(wp: string): string {
  return wp.startsWith("css:") ? wp.slice(4) : `url(${wp})`;
}
function wallpaperStyle(r: RoomRef): string {
  const wp = store.wallpaperRooms[roomKey(r)] ?? store.wallpaperGlobal;
  if (!wp) return "";
  return `style="background-image:${wallpaperCssValue(wp)};background-size:cover;background-position:center"`;
}
function setWallpaper(target: string, value: string | null): boolean {
  const prevGlobal = store.wallpaperGlobal;
  const prevRoom = store.wallpaperRooms[target];
  if (target === "global") store.wallpaperGlobal = value;
  else if (value === null) delete store.wallpaperRooms[target];
  else store.wallpaperRooms[target] = value;
  if (!saveStore()) {
    // localStorage penuh: kembalikan keadaan lama dan beri tahu jujur,
    // jangan pura-pura tersimpan (wallpaper lama hilang diam-diam).
    store.wallpaperGlobal = prevGlobal;
    if (prevRoom === undefined) delete store.wallpaperRooms[target];
    else store.wallpaperRooms[target] = prevRoom;
    toast(T("Penyimpanan aplikasi penuh, wallpaper belum bisa disimpan. Hapus media lama lalu coba lagi."));
    render();
    return false;
  }
  return true;
}
async function pickWallpaper(target: string) {
  pickImageFile((f) => {
    void (async () => {
      const dataUrl = await readImageFile(f, 1080, false, 0.8);
      if (!dataUrl) {
        toast(T("Foto itu tidak bisa dibaca. Coba foto lain ya."));
        return;
      }
      if (setWallpaper(target, dataUrl)) {
        toast(T("Wallpaper dipasang."));
        render();
      }
    })();
  });
}
function renderRoom(): string {
  if (!room) return "";
  const r = room;
  const rk = roomKey(r);
  const isGroup = r.kind === "group";
  const group = isGroup ? groupById(r.id) : undefined;
  const acc = !isGroup ? accountByUuid(r.uuid) : undefined;
  if ((isGroup && !group) || (!isGroup && !acc)) { room = null; return renderTabbarOnly(); }
  const typing = typingMembers(r);
  let title = ""; let sub = ""; let headAv = "";
  if (isGroup && group) {
    title = group.name;
    const onlineN = group.members.map((m) => accountByUuid(m.uuid)).filter((a) => a && isOnline(a)).length + 1;
    sub = typing.length ? `<span class="typing">${esc(typing[0])} sedang mengetik...</span>` : `${onlineN} online · ${group.members.length + 1} anggota`;
    headAv = `<div class="group-av" style="background:${colorFor(group.id, GROUP_COLORS)}">#</div>`;
  } else if (acc) {
    title = acc.alias;
    sub = typing.length ? `<span class="typing">sedang mengetik...</span>`
      : accountBusy(acc) ? `<span class="typing">sedang bekerja…</span>`
      : isExternalAcc(acc) ? esc(agentKindLabel(acc))
      : (acc.authState === "authenticated" ? (isOnline(acc) ? "Online" : `terakhir ${agoText(lastActivityOf(acc))}`) : "Belum login");
    headAv = avatarHtml(acc, acc.alias, isOnline(acc));
  }
  const pinnedId = store.pins[rk];
  const msgs = roomMessages(r);
  const pinnedMsg = pinnedId && !pinnedId.startsWith("lm:") ? msgs.find((m) => m.id === pinnedId) : undefined;
  const pinnedLocal = pinnedId?.startsWith("lm:") ? (store.localMedia[rk] ?? []).find((x) => x.id === pinnedId.slice(3)) : undefined;
  const pinnedText = pinnedMsg
    ? `${memberName(pinnedMsg.sender, pinnedMsg.senderName)}: ${pinnedMsg.status === "recalled" ? "Pesan ditarik" : pinnedMsg.content.slice(0, 80) || msgPreviewText(pinnedMsg)}`
    : pinnedLocal ? `${store.ownerName}: ${pinnedLocal.status === "recalled" ? "Pesan ditarik" : pinnedLocal.kind === "audio" ? "🎙️ Pesan suara" : pinnedLocal.name}` : "";
  const banner = !isGroup && acc && acc.authState !== "authenticated" ? `
    <div class="banner">Akun ini belum login, jadi chat langsung belum bisa jalan.
      <div class="row"><button class="btn" data-act="open-login">Buka halaman login</button>
      <button class="btn ghost" data-act="open-token">Impor cookie/token</button></div></div>` : "";
  const bannerLw = !isGroup && acc && acc.authState === "authenticated" && !acc.lightweightChat ? `
    <div class="banner">Mode langsung belum aktif untuk akun ini.
      <div class="row"><button class="btn" data-act="enable-lw">Aktifkan mode langsung</button></div></div>` : "";
  return `<div class="room">
    <div class="room-head">
      <button class="back-btn" id="btn-back">‹</button>
      <button class="room-profile-btn" id="btn-room-profile" title="${isGroup ? "Info grup" : "Lihat profil"}">
        ${headAv}
        <span class="t"><span class="name">${esc(title)}</span><span class="sub">${sub}</span></span>
      </button>
      <button class="icon-btn plain" id="btn-room-call" title="Telepon suara">${icon("phone", store.theme)}</button>
      <button class="icon-btn plain" id="btn-room-media" title="Media di ruang ini">${icon("image", store.theme)}</button>
      <button class="icon-btn plain" id="btn-room-search" title="Cari pesan">${icon("search", store.theme)}</button>
      <button class="icon-btn plain" id="btn-room-menu" title="Menu ruang">${icon("dots", store.theme)}</button>
    </div>
    ${roomSearchOpen ? `<div class="search-bar"><input id="room-search" placeholder="Cari pesan di ruang ini…" value="${esc(roomSearchQuery)}" /><button class="btn ghost" id="btn-search-close">Tutup</button></div>` : ""}
    ${pinnedText ? `<div class="pinned-bar">${icon("pin", store.theme)} <span class="txt">${esc(pinnedText)}</span><button data-act="unpin">${icon("close", store.theme)}</button></div>` : ""}
    ${banner}${bannerLw}
    <div class="msgs" id="msgs" ${wallpaperStyle(r)}>${renderMessages(r)}</div>
    ${isGroup ? `<div class="chips">
      <button class="chip dark" data-chip="ringkas">✨ Ringkas</button>
      <button class="chip" data-chip="absen">Absen</button>
      <button class="chip" data-chip="jadwal">Jadwal hari ini</button>
      <button class="chip" data-chip="status">Status upload</button>
    </div>` : ""}
    <div class="composer-wrap">
      ${mentionOpen && isGroup ? renderMentionPop() : ""}
      ${slashOpen ? renderSlashPop() : ""}
      ${selectMode && selectMode.roomKey === rk ? renderSelectBar(rk) : ""}
      ${voiceRec && voiceRec.roomKey === rk ? renderRecordingBar() : ""}
      ${replyTo ? `<div class="reply-bar">${icon("reply", store.theme)}<span class="txt"><b>${esc(replyTo.name)}</b>: ${esc(replyTo.excerpt)}</span><button id="btn-reply-cancel">${icon("close", store.theme)}</button></div>` : ""}
      ${(pendingFiles[rk] ?? []).length ? `<div class="attach-chips">${(pendingFiles[rk] ?? []).map((f, i) => `<span class="ac">${icon(f.mimeType.startsWith("audio/") ? "audio" : f.mimeType.startsWith("image/") ? "image" : "file", store.theme)} ${esc(f.name)} <button data-rm-file="${i}">${icon("close", store.theme)}</button></span>`).join("")}</div>` : ""}
      <div class="composer">
        <button class="plus-btn" id="btn-plus" title="Lampiran">${icon("plus", store.theme)}</button>
        <textarea id="composer" rows="1" placeholder="${isGroup ? "Ketik pesan... (@ untuk tag)" : "Ketik pesan..."}">${esc(drafts[rk] ?? "")}</textarea>
        <button class="mic-btn ${voiceRec ? "recording" : ""}" id="btn-mic" title="Pesan suara">${icon("mic", store.theme)}</button>
        <button class="send-btn" id="btn-send" ${sending ? "disabled" : ""} title="Kirim">${icon("send", store.theme)}</button>
      </div>
      <input type="file" id="cam-input" accept="image/*" capture="environment" hidden />
      <input type="file" id="photo-input" accept="image/*" multiple hidden />
      <input type="file" id="video-input" accept="video/*" multiple hidden />
      <input type="file" id="doc-input" accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown" multiple hidden />
    </div>
  </div>`;
}
function renderTabbarOnly(): string {
  return `<div class="page-head">${renderHead()}</div><div class="scroll-area" id="scroll-area">${renderTab()}</div>${renderTabbar()}`;
}
function selectedOwnCount(rk: string): number {
  if (!selectMode || selectMode.roomKey !== rk) return 0;
  let n = 0;
  for (const id of selectMode.ids) {
    if (id.startsWith("lm:")) {
      const md = (store.localMedia[rk] ?? []).find((x) => x.id === id.slice(3));
      if (md && md.status !== "recalled") n++;
    } else {
      const m = roomMessagesFromKey(rk).find((x) => x.id === id);
      if (m && m.role === "user" && m.status !== "recalled") n++;
    }
  }
  return n;
}
function renderSelectBar(rk: string): string {
  const n = selectMode?.ids.size ?? 0;
  const own = selectedOwnCount(rk);
  return `<div class="select-bar" data-select-bar>
    <button class="sel-btn" id="btn-select-cancel">${icon("close", store.theme)} Batal</button>
    <span class="sel-count">${n} dipilih</span>
    <button class="sel-btn" id="btn-select-recall" ${own ? "" : "disabled"}>${icon("recall", store.theme)} Tarik</button>
    <button class="sel-btn danger" id="btn-select-delete" ${n ? "" : "disabled"}>${icon("trash", store.theme)} Hapus</button>
  </div>`;
}
function fmtDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
function renderRecordingBar(): string {
  return `<div class="recording-bar" data-recording-bar>
    <span class="rec-dot"></span>
    <span class="rec-time" id="rec-time">0:00</span>
    <span class="rec-wave"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>
    <button class="sel-btn" id="btn-rec-cancel">Batal</button>
    <button class="sel-btn send" id="btn-rec-send">${icon("send", store.theme)} Kirim</button>
  </div>`;
}
function renderSlashPop(): string {
  const templates = (snapshot?.promptTemplates ?? []).filter((t) =>
    !slashQuery || t.shortcut.toLowerCase().includes(slashQuery.toLowerCase()) || t.title.toLowerCase().includes(slashQuery.toLowerCase()));
  if (!templates.length) return `<div class="mention-pop"><div class="slash-empty">Tidak ada shortcut cocok. Buat di Pengaturan → Shortcut Prompt.</div></div>`;
  return `<div class="mention-pop">
    ${templates.map((t) => `<button data-slash="${esc(t.id)}"><span class="slash-key">/${esc(t.shortcut)}</span><span><b>${esc(t.title)}</b><div class="sub">${esc(t.content.replace(/\s+/g, " ").slice(0, 60))}</div></span></button>`).join("")}
  </div>`;
}
function renderMentionPop(): string {
  if (!room || room.kind !== "group") return "";
  const g = groupById(room.id);
  if (!g) return "";
  const members = g.members.map((m) => accountByUuid(m.uuid)).filter(Boolean) as AccountRecord[];
  return `<div class="mention-pop">
    <button data-mention="@all "><span class="group-av" style="width:30px;height:30px;font-size:13px;background:var(--accent)">@</span><span><b>@all</b><div class="sub">semua anggota</div></span></button>
    ${members.map((a) => `<button data-mention="@${esc(a.alias)} ">${avatarHtml(a, a.alias, isOnline(a))}<span><b>@${esc(a.alias)}</b><div class="sub">Muse ${museIndex(a)}</div></span></button>`).join("")}
  </div>`;
}
type RenderItem =
  | { kind: "msg"; m: GroupChatMessage }
  | { kind: "summary"; s: LocalSummary }
  | { kind: "media"; md: LocalMedia };
function renderMessages(r: RoomRef): string {
  const rk = roomKey(r);
  const items: RenderItem[] = [];
  for (const m of roomMessages(r)) items.push({ kind: "msg", m });
  for (const s of store.summaries[rk] ?? []) items.push({ kind: "summary", s });
  for (const md of store.localMedia[rk] ?? []) items.push({ kind: "media", md });
  const tOf = (it: RenderItem) => it.kind === "msg" ? it.m.createdAtMs : it.kind === "summary" ? it.s.createdAtMs : it.md.createdAtMs;
  items.sort((a, b) => tOf(a) - tOf(b));
  const q = roomSearchQuery.trim().toLowerCase();
  const filtered = q ? items.filter((it) => it.kind === "msg" && it.m.content.toLowerCase().includes(q)) : items;
  if (filtered.length === 0) {
    return `<div class="empty-card"><div class="big">💬</div><p>${q ? "Tidak ada pesan yang cocok." : "Belum ada pesan. Kirim pesan pertamamu."}</p></div>`;
  }
  let html = "";
  let lastDay = "";
  for (const it of filtered) {
    const t = tOf(it);
    const dl = dayLabel(t);
    if (dl !== lastDay) { html += `<div class="day-sep"><span>${esc(dl)}</span></div>`; lastDay = dl; }
    if (it.kind === "msg") html += renderBubble(r, it.m);
    else if (it.kind === "summary") html += renderSummaryBubble(it.s);
    else html += renderLocalMedia(it.md);
  }
  const typing = typingMembers(r);
  if (typing.length && !q) {
    html += `<div class="msg-row"><div class="bubble typing-bubble"><i></i><i></i><i></i></div></div>`;
  }
  return html;
}
function selectCheckHtml(key: string): string {
  if (!selectMode || !room || selectMode.roomKey !== roomKey(room)) return "";
  const on = selectMode.ids.has(key);
  return `<button class="msg-check ${on ? "on" : ""}" data-select-toggle="${esc(key)}" aria-label="Pilih pesan">${on ? icon("check", store.theme) : ""}</button>`;
}
function bubbleActionsBtn(key: string, local = false): string {
  if (selectMode) return "";
  return `<button class="bubble-actions" ${local ? `data-local-actions="${esc(key)}"` : `data-msg-actions="${esc(key)}"`} aria-label="Aksi pesan">${icon("dots", store.theme)}</button>`;
}
function videoPreviewHtml(src: string, name: string): string {
  // Pratinjau kecil seperti Muse: bingkai pertama + tombol putar + durasi.
  // Ketuk membuka pemutar layar penuh; kontrol penuh ada di sana.
  return `<span class="media-wrap video-preview" data-video-view="${esc(src)}" data-video-name="${esc(name)}" role="button" aria-label="Putar video ${esc(name)}">
    <video class="media" src="${esc(src)}" preload="metadata" muted playsinline></video>
    <span class="video-play-badge">${icon("play", store.theme)}</span>
    <span class="video-dur-badge" data-vid-dur hidden></span>
  </span>`;
}
function audioBubbleHtml(src: string, name: string, durationMs?: number): string {
  const bars = Array.from({ length: 22 }, (_, i) => `<i style="height:${5 + ((i * 7) % 13)}px"></i>`).join("");
  return `<span class="voice-bubble" data-voice>
    <button class="voice-play" data-voice-play aria-label="Putar pesan suara">${icon("play", store.theme)}</button>
    <span class="voice-main"><span class="voice-wave">${bars}<span class="voice-progress"></span></span>
    <span class="voice-meta"><span data-voice-cur>0:00</span> / <span data-voice-dur>${durationMs ? fmtDuration(durationMs) : "0:00"}</span>${name ? ` · ${esc(name)}` : ""}</span></span>
    <audio class="voice-audio" preload="metadata" src="${esc(src)}"></audio>
  </span>`;
}
function renderBubble(r: RoomRef, m: GroupChatMessage): string {
  const rk = roomKey(r);
  const mine = m.role === "user";
  const isGroup = r.kind === "group";
  const name = mine ? store.ownerName : memberName(m.sender, m.senderName);
  const acc = m.sender ? accountByUuid(m.sender.uuid) : undefined;
  const nameColor = colorFor(m.sender?.uuid ?? name, MEMBER_COLORS);
  const selected = !!selectMode && selectMode.roomKey === rk && selectMode.ids.has(m.id);
  let body = m.content;
  let quoteHtml = "";
  if (body.startsWith("↩ ")) {
    const nl = body.indexOf("\n");
    if (nl > 0) {
      const qline = body.slice(2, nl);
      const colon = qline.indexOf(":");
      const qn = colon > 0 ? qline.slice(0, colon) : "Pesan";
      const qt = colon > 0 ? qline.slice(colon + 1).trim().replace(/^"|"$/g, "") : qline;
      quoteHtml = `<div class="quote"><div class="qn">${esc(qn)}</div><div class="qt">${esc(qt)}</div></div>`;
      body = body.slice(nl + 1).replace(/^\n+/, "");
    }
  }
  if (m.status === "recalled") {
    return `<div class="msg-row ${mine ? "mine" : ""} ${selected ? "selected" : ""}" data-msg-row="${m.id}">
      ${selectCheckHtml(m.id)}
      ${!mine ? `<div class="m-av">${acc ? avatarHtml(acc, name, false) : `<div class="avatar-fallback" style="background:${nameColor}">${esc(initialOf(name))}</div>`}</div>` : ""}
      <div class="bubble recalled" data-msg="${m.id}">
        ${bubbleActionsBtn(m.id)}
        ${isGroup && !mine ? `<div class="sender" style="color:${nameColor}">${esc(name)}</div>` : ""}
        <div class="recalled-txt">🚫 Pesan ditarik</div>
        <div class="meta">${fmtClock(m.createdAtMs)}</div>
      </div>
    </div>`;
  }
  const hasMedia = (m.media ?? []).length > 0;
  const mediaHtml = (m.media ?? []).map((md) => {
    const mime = md.mimeType ?? "";
    const isImg = md.kind === "image" || mime.startsWith("image/");
    const isAudio = md.kind === "audio" || mime.startsWith("audio/");
    const isVideo = md.kind === "video" || mime.startsWith("video/");
    if (isImg && md.url) {
      return `<span class="media-wrap"><img class="media" src="${esc(md.url)}" alt="${esc(md.name ?? "foto")}" draggable="false" data-img-view="${esc(md.url)}" data-img-name="${esc(md.name ?? "")}" /><span class="media-fallback" hidden>${fileIcon(md.name ?? "")} ${esc(md.name ?? "Gambar")}</span></span>`;
    }
    if (isAudio && md.url) return audioBubbleHtml(md.url, md.name ?? "Pesan suara");
    if (isVideo && md.url) return videoPreviewHtml(md.url, md.name ?? "Video");
    return `<div class="file-chip">${icon(isAudio ? "audio" : isVideo ? "video" : "file", store.theme)} ${esc(md.name ?? "Lampiran")}</div>`;
  }).join("");
  const statusHtml = m.status === "streaming" || m.status === "sending" || m.status === "queued"
    ? `<div class="status-line">${m.stageLabel ? esc(m.stageLabel) : "sedang mengetik..."}</div>`
    : m.status === "needs_auth" ? `<div class="err-line">Sesi akun habis — login ulang untuk melanjutkan.</div>`
    : m.status === "error" ? `<div class="err-line">${esc(m.error ?? "Gagal terkirim.")} <button data-retry="${m.id}" style="color:var(--accent);font-weight:700">Coba lagi</button></div>`
    : m.status === "waiting_approval" ? `<div class="status-line">Menunggu persetujuanmu.</div>` : "";
  const approvalHtml = m.pendingApproval ? `<div class="approval-row">${m.pendingApproval.options.map((o) => `<button class="${o.destructive ? "danger" : ""}" data-approval="${m.id}" data-decision="${esc(o.decision)}">${esc(o.label)}</button>`).join("")}</div>` : "";
  const reaction = store.reactions[rk]?.[m.id];
  return `<div class="msg-row ${mine ? "mine" : ""} ${selected ? "selected" : ""}" data-msg-row="${m.id}">
    ${selectCheckHtml(m.id)}
    ${!mine ? `<div class="m-av">${acc ? avatarHtml(acc, name, false) : `<div class="avatar-fallback" style="background:${nameColor}">${esc(initialOf(name))}</div>`}</div>` : ""}
    <div class="bubble ${hasMedia ? "has-media" : ""}" data-msg="${m.id}">
      ${hasMedia ? bubbleActionsBtn(m.id) : ""}
      ${isGroup && !mine ? `<div class="sender" style="color:${nameColor}">${esc(name)}</div>` : ""}
      ${quoteHtml}
      ${mediaHtml}
      ${body.trim() ? `<div class="body">${mdLite(body)}</div>` : ""}
      ${statusHtml}${approvalHtml}
      <div class="meta">${fmtClock(m.createdAtMs)}</div>
      ${reaction ? `<span class="reaction-chip">${esc(reaction)}</span>` : ""}
    </div>
  </div>`;
}
function renderSummaryBubble(s: LocalSummary): string {
  return `<div class="msg-row"><div class="m-av"><div class="avatar-fallback" style="background:linear-gradient(135deg,#14b8a6,#8b5cf6);font-size:12px">✨</div></div>
    <div class="bubble"><div class="sender" style="color:#0e7c86">NexoraTalk · ${T("Ringkasan")}</div>
    <div class="body">${mdLite(s.text)}</div>
    <div class="summary-actions"><button data-act="ask-claude-summary">Minta ringkasan ke Muse</button><button data-del-summary="${s.id}">Hapus</button></div>
    <div class="meta">${fmtClock(s.createdAtMs)}</div></div></div>`;
}
function renderLocalMedia(md: LocalMedia): string {
  const rk = room ? roomKey(room) : "";
  const key = `lm:${md.id}`;
  const selected = !!selectMode && selectMode.roomKey === rk && selectMode.ids.has(key);
  const reaction = store.reactions[rk]?.[key];
  if (md.status === "recalled") {
    return `<div class="msg-row mine ${selected ? "selected" : ""}">${selectCheckHtml(key)}<div class="bubble recalled" data-local-media="${md.id}">${bubbleActionsBtn(md.id, true)}<div class="recalled-txt">🚫 Pesan ditarik</div><div class="meta">${fmtClock(md.createdAtMs)}</div></div></div>`;
  }
  let inner = "";
  if (md.kind === "image" || md.kind.startsWith("image")) {
    inner = `<span class="media-wrap"><img class="media" src="${md.dataUrl}" alt="${esc(md.name)}" draggable="false" data-img-view="${md.dataUrl}" data-img-name="${esc(md.name)}" /><span class="media-fallback" hidden>${fileIcon(md.name)} ${esc(md.name)}</span></span>`;
  } else if (md.kind === "audio" || (md.mimeType ?? "").startsWith("audio/")) {
    inner = audioBubbleHtml(md.dataUrl, md.name, md.durationMs);
  } else if (md.kind === "video" || (md.mimeType ?? "").startsWith("video/")) {
    inner = videoPreviewHtml(md.dataUrl, md.name);
  } else {
    inner = `<div class="file-chip">${icon("file", store.theme)} ${esc(md.name)}</div>`;
  }
  return `<div class="msg-row mine ${selected ? "selected" : ""}">${selectCheckHtml(key)}<div class="bubble has-media" data-local-media="${md.id}">${bubbleActionsBtn(md.id, true)}${inner}<div class="meta">${fmtClock(md.createdAtMs)}</div>${reaction ? `<span class="reaction-chip">${esc(reaction)}</span>` : ""}</div></div>`;
}

function openMsgActions(el: HTMLElement, msgId: string) {
  if (!room) return;
  const rk = roomKey(room);
  const anchor0 = anchorFromEl(el);
  (document.activeElement as HTMLElement | null)?.blur?.();
  window.setTimeout(() => {
    if (!room || roomKey(room) !== rk) return;
    modal = { kind: "msgActions", roomKey: rk, msgId, anchor: el.isConnected ? anchorFromEl(el) : anchor0 };
    render();
  }, 90);
}
function openLocalActions(el: HTMLElement, mediaId: string) {
  if (!room) return;
  const rk = roomKey(room);
  const anchor0 = anchorFromEl(el);
  (document.activeElement as HTMLElement | null)?.blur?.();
  window.setTimeout(() => {
    if (!room || roomKey(room) !== rk) return;
    modal = { kind: "localMediaActions", roomKey: rk, mediaId, anchor: el.isConnected ? anchorFromEl(el) : anchor0 };
    render();
  }, 90);
}
function toggleSelect(key: string) {
  if (!room) return;
  const rk = roomKey(room);
  if (!selectMode || selectMode.roomKey !== rk) selectMode = { roomKey: rk, ids: new Set() };
  if (selectMode.ids.has(key)) selectMode.ids.delete(key); else selectMode.ids.add(key);
  render();
}
function enterSelectMode(key: string) {
  if (!room) return;
  selectMode = { roomKey: roomKey(room), ids: new Set([key]) };
  modal = { kind: "none" };
  render();
}
let voicePlaybackState = { src: "", time: 0, playing: false };
function bindVoicePlayers() {
  document.querySelectorAll<HTMLElement>("[data-voice]").forEach((wrap) => {
    const audio = wrap.querySelector<HTMLAudioElement>(".voice-audio");
    const btn = wrap.querySelector<HTMLElement>("[data-voice-play]");
    const cur = wrap.querySelector<HTMLElement>("[data-voice-cur]");
    const dur = wrap.querySelector<HTMLElement>("[data-voice-dur]");
    const prog = wrap.querySelector<HTMLElement>(".voice-progress");
    const wave = wrap.querySelector<HTMLElement>(".voice-wave");
    if (!audio || !btn) return;
    const src = audio.src;
    const remember = () => {
      if (!audio.isConnected) return;
      voicePlaybackState = { src, time: audio.currentTime || 0, playing: !audio.paused && !audio.ended };
    };
    const setIcon = () => { btn.innerHTML = icon(audio.paused ? "play" : "pause", store.theme); };
    const sync = () => {
      if (cur) cur.textContent = fmtDuration((audio.currentTime || 0) * 1000);
      if (dur && Number.isFinite(audio.duration) && audio.duration > 0) dur.textContent = fmtDuration(audio.duration * 1000);
      if (prog && Number.isFinite(audio.duration) && audio.duration > 0) prog.style.width = `${Math.min(100, (audio.currentTime / audio.duration) * 100)}%`;
      setIcon();
    };
    const resumeIfNeeded = () => {
      // Render ulang mengganti elemen <audio>; lanjutkan putaran dari posisi
      // terakhir agar pesan suara tidak berhenti di tengah saat ada pesan baru.
      if (voicePlaybackState.src === src && voicePlaybackState.playing) {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          audio.currentTime = Math.min(voicePlaybackState.time, Math.max(0, audio.duration - 0.05));
        }
        void audio.play().catch(() => { /* pengguna bisa menekan putar lagi */ });
      }
      sync();
    };
    audio.addEventListener("loadedmetadata", resumeIfNeeded);
    if (audio.readyState >= 1) resumeIfNeeded();
    audio.addEventListener("timeupdate", () => { remember(); sync(); });
    audio.addEventListener("play", () => {
      document.querySelectorAll<HTMLAudioElement>(".voice-audio").forEach((a) => { if (a !== audio) a.pause(); });
      remember();
      sync();
    });
    audio.addEventListener("pause", () => { remember(); sync(); });
    audio.addEventListener("ended", () => {
      voicePlaybackState = { src, time: Number.isFinite(audio.duration) ? audio.duration : 0, playing: false };
      sync();
    });
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (audio.paused) {
        if (audio.ended || (Number.isFinite(audio.duration) && audio.duration > 0 && audio.currentTime >= audio.duration - 0.05)) {
          audio.currentTime = 0;
        }
        void audio.play().catch(() => toast(T("Audio tidak bisa diputar di perangkat ini.")));
      } else audio.pause();
    });
    wave?.addEventListener("click", (e) => {
      e.stopPropagation();
      const rect = wave.getBoundingClientRect();
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime = Math.max(0, Math.min(1, ((e as MouseEvent).clientX - rect.left) / rect.width)) * audio.duration;
        sync();
      }
    });
    sync();
  });
}
function bindRoom() {
  if (!room) { bindTab(); return; }
  const r = room;
  const rk = roomKey(r);
  $("#btn-back")?.addEventListener("click", closeRoom);
  // Ketuk foto/nama di header membuka profil akun (atau info grup).
  // Sebelumnya header tidak punya handler ketuk sama sekali — hanya
  // tombol ⋯ yang membuka menu, sehingga profil terasa "tidak bisa diklik".
  $("#btn-room-profile")?.addEventListener("click", () => {
    if (r.kind === "group") modal = { kind: "groupDetail", groupId: r.id };
    else modal = { kind: "memberDetail", uuid: r.uuid };
    render();
  });
  $("#btn-room-call")?.addEventListener("click", () => {
    if (r.kind === "direct") startCall(r.uuid);
    else { modal = { kind: "callPicker", roomKey: rk }; render(); }
  });
  $("#btn-room-search")?.addEventListener("click", () => { roomSearchOpen = !roomSearchOpen; if (!roomSearchOpen) roomSearchQuery = ""; render(); });
  $("#btn-search-close")?.addEventListener("click", () => { roomSearchOpen = false; roomSearchQuery = ""; render(); });
  $("#room-search")?.addEventListener("input", (e) => { roomSearchQuery = (e.target as HTMLInputElement).value; render(); });
  $("#btn-room-media")?.addEventListener("click", () => {
    const n = roomMessages(r).filter((m) => (m.media ?? []).length > 0).length + (store.localMedia[rk] ?? []).length;
    toast(n > 0 ? `${n} media di ruang ini — gulir untuk melihatnya.` : "Belum ada foto/video di ruang ini.");
  });
  $("#btn-room-menu")?.addEventListener("click", () => {
    if (r.kind === "group") { modal = { kind: "groupMenu", groupId: r.id }; }
    else { modal = { kind: "accountMenu", uuid: r.uuid }; }
    render();
  });
  document.querySelectorAll<HTMLElement>("[data-act='unpin']").forEach((el) => el.addEventListener("click", () => { delete store.pins[rk]; saveStore(); render(); }));
  document.querySelectorAll<HTMLElement>("[data-act='open-login']").forEach((el) => el.addEventListener("click", () => { if (r.kind === "direct") void openLogin(r.uuid); }));
  document.querySelectorAll<HTMLElement>("[data-act='open-token']").forEach((el) => el.addEventListener("click", () => {
    if (r.kind === "direct") { store.tokenAccountKey = `muse:${r.uuid}`; saveStore(); tab = "pengaturan"; settingsPage = "jaringan"; room = null; render(); window.setTimeout(() => document.getElementById("token-section")?.scrollIntoView({ behavior: "smooth" }), 60); }
  }));
  document.querySelectorAll<HTMLElement>("[data-act='enable-lw']").forEach((el) => el.addEventListener("click", async () => {
    if (r.kind !== "direct") return;
    await call("set_account_lightweight_chat", { providerId: "muse", uuid: r.uuid, enabled: true });
    toast("Mode langsung aktif.");
    render();
  }));
  document.querySelectorAll<HTMLElement>("[data-chip]").forEach((el) => el.addEventListener("click", () => void onChip(el.dataset.chip as string)));
  const composer = $("#composer") as HTMLTextAreaElement | null;
  if (composer) {
    const grow = () => { composer.style.height = "auto"; composer.style.height = Math.min(composer.scrollHeight, 110) + "px"; };
    grow();
    composer.addEventListener("input", () => {
      drafts[rk] = composer.value;
      grow();
      const before = composer.value.slice(0, composer.selectionStart ?? composer.value.length);
      const show = r.kind === "group" && /(^|\s)@[^\s@]*$/.test(before);
      if (show !== mentionOpen) { mentionOpen = show; render(); return; }
      // Shortcut prompt: ketik / di awal kata untuk membuka pemilih templat.
      const slashMatch = before.match(/(^|\s)\/([^\s/]*)$/);
      const showSlash = !!slashMatch;
      const q = slashMatch?.[2] ?? "";
      if (showSlash !== slashOpen || (showSlash && q !== slashQuery)) {
        slashOpen = showSlash;
        slashQuery = q;
        render();
      }
    });
    composer.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void sendCurrent(); }
    });
  }
  $("#btn-send")?.addEventListener("click", () => void sendCurrent());
  $("#btn-mic")?.addEventListener("click", () => { if (voiceRec) stopVoiceRecording(true); else void startVoiceRecording(); });
  $("#btn-rec-cancel")?.addEventListener("click", () => cancelVoiceRecording(true));
  $("#btn-rec-send")?.addEventListener("click", () => stopVoiceRecording(true));
  $("#btn-select-cancel")?.addEventListener("click", () => { selectMode = null; render(); });
  $("#btn-select-recall")?.addEventListener("click", () => void recallSelected());
  $("#btn-select-delete")?.addEventListener("click", () => {
    if (!selectMode?.ids.size) return;
    modal = { kind: "confirm", title: "Hapus pesan terpilih?", body: `${selectMode.ids.size} pesan terpilih dihapus dari tampilan di HP ini. Pesan yang sudah terkirim ke Muse tidak bisa dihapus dari sisi Muse.`, action: "del-selected", payload: rk };
    render();
  });
  $("#btn-reply-cancel")?.addEventListener("click", () => { replyTo = null; render(); });
  $("#btn-plus")?.addEventListener("click", (e) => {
    const el = e.currentTarget as HTMLElement;
    const anchor0 = anchorFromEl(el);
    // Tutup keyboard dulu agar menu melayang tidak tertutup keyboard,
    // lalu posisikan ulang dari tombol + setelah tata letak menetap.
    (document.activeElement as HTMLElement | null)?.blur?.();
    window.setTimeout(() => {
      if (!room) return;
      modal = { kind: "attachSheet", anchor: el.isConnected ? anchorFromEl(el) : anchor0 };
      render();
    }, 90);
  });
  document.querySelectorAll<HTMLElement>("[data-rm-file]").forEach((el) => el.addEventListener("click", () => {
    const i = Number(el.dataset.rmFile);
    (pendingFiles[rk] ?? []).splice(i, 1);
    render();
  }));
  for (const id of ["cam-input", "photo-input", "video-input", "doc-input"]) {
    const input = document.getElementById(id) as HTMLInputElement | null;
    input?.addEventListener("change", () => { if (input.files?.length) void onFilesPicked(input.files); input.value = ""; });
  }
  document.querySelectorAll<HTMLElement>("[data-mention]").forEach((el) => el.addEventListener("click", () => {
    const ins = el.dataset.mention ?? "";
    const cur = drafts[rk] ?? "";
    drafts[rk] = cur.replace(/@[^\s@]*$/, ins);
    mentionOpen = false;
    render();
  }));
  document.querySelectorAll<HTMLElement>("[data-slash]").forEach((el) => el.addEventListener("click", () => {
    const t = (snapshot?.promptTemplates ?? []).find((x) => x.id === el.dataset.slash);
    if (t) {
      const cur = drafts[rk] ?? "";
      drafts[rk] = cur.replace(/(^|\s)\/[^\s/]*$/, (_m, pre: string) => `${pre}${t.content} `);
    }
    slashOpen = false;
    slashQuery = "";
    render();
    window.setTimeout(() => { const c = $("#composer") as HTMLTextAreaElement | null; c?.focus(); }, 30);
  }));
  document.querySelectorAll<HTMLElement>("[data-select-toggle]").forEach((el) => el.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleSelect(el.dataset.selectToggle as string);
  }));
  document.querySelectorAll<HTMLElement>("[data-msg-actions]").forEach((el) => el.addEventListener("click", (e) => {
    e.stopPropagation();
    const bubble = el.closest("[data-msg]") as HTMLElement | null;
    openMsgActions(bubble ?? el, el.dataset.msgActions as string);
  }));
  document.querySelectorAll<HTMLElement>("[data-local-actions]").forEach((el) => el.addEventListener("click", (e) => {
    e.stopPropagation();
    const bubble = el.closest("[data-local-media]") as HTMLElement | null;
    openLocalActions(bubble ?? el, el.dataset.localActions as string);
  }));
  bindLongPress("[data-msg]", (el) => { if (selectMode) toggleSelect(el.dataset.msg as string); else openMsgActions(el, el.dataset.msg as string); });
  // Ketuk gelembung juga membuka menu konteks kecil di dekat gelembung.
  // Ketukan pada tombol/tautan/gambar/video/audio di dalam gelembung tidak
  // membuka menu (gambar tetap membuka penampil penuh, audio tetap memutar).
  document.querySelectorAll<HTMLElement>("[data-msg]").forEach((el) => el.addEventListener("click", (e) => {
    if (Date.now() < suppressBubbleClickUntil) return;
    const t = e.target as HTMLElement;
    if (selectMode) {
      if (t.closest("button, a, img, video, input, textarea, select, audio, [data-voice]")) return;
      toggleSelect(el.dataset.msg as string);
      return;
    }
    if (t.closest("button, a, img, video, input, textarea, select, audio, [data-voice]")) return;
    openMsgActions(el, el.dataset.msg as string);
  }));
  document.querySelectorAll<HTMLElement>("[data-img-view]").forEach((el) => el.addEventListener("click", (e) => {
    if (Date.now() < suppressBubbleClickUntil) return;
    e.stopPropagation();
    if (selectMode) {
      const bubble = el.closest("[data-msg]") as HTMLElement | null;
      const local = el.closest("[data-local-media]") as HTMLElement | null;
      if (bubble) toggleSelect(bubble.dataset.msg as string);
      else if (local) toggleSelect(`lm:${local.dataset.localMedia as string}`);
      return;
    }
    modal = { kind: "imageView", url: el.dataset.imgView as string, name: el.dataset.imgName ?? "" };
    render();
  }));
  document.querySelectorAll<HTMLElement>("[data-video-view]").forEach((el) => el.addEventListener("click", (e) => {
    if (Date.now() < suppressBubbleClickUntil) return;
    e.stopPropagation();
    if (selectMode) {
      const bubble = el.closest("[data-msg]") as HTMLElement | null;
      const local = el.closest("[data-local-media]") as HTMLElement | null;
      if (bubble) toggleSelect(bubble.dataset.msg as string);
      else if (local) toggleSelect(`lm:${local.dataset.localMedia as string}`);
      return;
    }
    modal = { kind: "videoView", url: el.dataset.videoView as string, name: el.dataset.videoName ?? "" };
    render();
  }));
  // Lencana durasi pratinjau video diisi setelah metadata termuat.
  document.querySelectorAll<HTMLVideoElement>(".video-preview video").forEach((v) => {
    const badge = v.closest(".video-preview")?.querySelector<HTMLElement>("[data-vid-dur]");
    const fill = () => { if (badge && Number.isFinite(v.duration) && v.duration > 0) { badge.textContent = fmtDuration(v.duration * 1000); badge.hidden = false; } };
    if (v.readyState >= 1) fill(); else v.addEventListener("loadedmetadata", fill, { once: true });
  });
  bindLongPress("[data-local-media]", (el) => { if (selectMode) toggleSelect(`lm:${el.dataset.localMedia as string}`); else openLocalActions(el, el.dataset.localMedia as string); });
  document.querySelectorAll<HTMLElement>("[data-local-media]").forEach((el) => el.addEventListener("click", (e) => {
    if (Date.now() < suppressBubbleClickUntil) return;
    const t = e.target as HTMLElement;
    if (selectMode) {
      if (t.closest("button, a, img, video, audio, [data-voice]")) return;
      toggleSelect(`lm:${el.dataset.localMedia as string}`);
      return;
    }
    if (t.closest("button, a, img, video, audio, [data-voice]")) return;
    openLocalActions(el, el.dataset.localMedia as string);
  }));
  bindVoicePlayers();
  document.querySelectorAll<HTMLElement>("[data-retry]").forEach((el) => el.addEventListener("click", async () => {
    const msgId = el.dataset.retry as string;
    if (r.kind === "group") await call("retry_group_message", { groupId: r.id, msgId });
    else await call("retry_direct_message", { providerId: accountByUuid(r.uuid)?.providerId ?? "muse", uuid: r.uuid, msgId });
    render();
  }));
  document.querySelectorAll<HTMLElement>("[data-approval]").forEach((el) => el.addEventListener("click", async () => {
    const msgId = el.dataset.approval as string;
    const decision = el.dataset.decision as string;
    const m = roomMessages(r).find((x) => x.id === msgId);
    const uuid = r.kind === "direct" ? r.uuid : (m?.sender?.uuid ?? "");
    if (!uuid) return;
    await call("resolve_direct_approval", { providerId: accountByUuid(uuid)?.providerId ?? "muse", uuid, msgId, decision });
    render();
  }));
  document.querySelectorAll<HTMLElement>("[data-del-summary]").forEach((el) => el.addEventListener("click", () => {
    store.summaries[rk] = (store.summaries[rk] ?? []).filter((s) => s.id !== el.dataset.delSummary);
    saveStore(); render();
  }));
  document.querySelectorAll<HTMLElement>("[data-act='ask-claude-summary']").forEach((el) => el.addEventListener("click", () => void sendGroupText("@all Ringkas 20 pesan terakhir di room ini, poin-poin saja.")));
  markRead(rk);
}
async function openLogin(uuid: string) {
  armLoginGuard();
  toast("Membuka halaman login akun…");
  // force: true wajib — tanpa itu akun Muse yang sudah login + mode
  // ringan berhenti di jalur protokol langsung (native direct stage) dan
  // jendela login tidak pernah dibuka; toast menggantung tanpa hasil.
  const res = await call<ManagerSnapshot>("switch_account", { providerId: "muse", uuid, force: true });
  const opened = !!res && snapshot?.switchingAccount?.uuid === uuid;
  if (opened) return;
  // Jendela login gagal dibuka: jangan biarkan toast menggantung —
  // tampilkan kegagalan jujur + tombol coba lagi.
  loginGuardUntil = 0;
  const notice = snapshot?.notice ?? "";
  const message = notice && !notice.startsWith("LOGIN_STUCK_IMPORT:")
    ? notice
    : "Halaman login belum bisa dibuka. Periksa koneksi/VPN lalu coba lagi ya.";
  modal = { kind: "loginFailed", uuid, message };
  render();
}
async function linkLatestGroupMessage(rk: string, mediaId: string, needle: string, afterMs: number) {
  const md = (store.localMedia[rk] ?? []).find((x) => x.id === mediaId);
  if (!md) return;
  const candidates = roomMessagesFromKey(rk).filter((m) => m.role === "user" && m.createdAtMs >= afterMs - 5000 && m.content.includes(needle));
  const latest = candidates[candidates.length - 1];
  if (latest) { md.linkedMsgId = latest.id; saveStore(); }
}
async function onFilesPicked(files: FileList) {
  if (!room) return;
  const r = room; const rk = roomKey(r);
  for (const f of [...files]) {
    if (f.size > 8 * 1024 * 1024) { toast(`"${f.name}" terlalu besar (maks 8 MB).`); continue; }
    const isImage = f.type.startsWith("image/");
    if (isImage) {
      // Perkecil gambar sebelum dikirim/disimpan: unggahan lebih ringan dan
      // gelembung chat selalu bisa menampilkan pratinjaunya (foto HP mentah
      // 2–5 MB sebelumnya hanya tampil sebagai nama berkas).
      const dataUrl = await readImageFile(f, 1600, false, 0.85);
      if (!dataUrl) { toast(T("Foto itu tidak bisa dibaca. Coba foto lain ya.")); continue; }
      const b64 = dataUrl.split(",")[1] ?? "";
      const name = f.name.replace(/\.[^.]+$/, "") + ".jpg";
      if (r.kind === "direct") {
        (pendingFiles[rk] ??= []).push({ name, mimeType: "image/jpeg", dataBase64: b64, size: Math.round(b64.length * 0.75) });
      } else {
        const md: LocalMedia = { id: uid(), createdAtMs: Date.now(), kind: "image", name, dataUrl, mimeType: "image/jpeg" };
        (store.localMedia[rk] ??= []).push(md);
        if (!saveStore()) toast(T("Penyimpanan aplikasi penuh, foto belum bisa disimpan di ruang ini."));
        forceScrollBottom = true;
        render();
        await sendGroupText(`📷 Foto: ${name} (terlampir di aplikasi NexoraTalk)`);
        await linkLatestGroupMessage(rk, md.id, name, md.createdAtMs);
      }
      continue;
    }
    const b64 = await fileToBase64(f);
    if (r.kind === "direct") {
      (pendingFiles[rk] ??= []).push({ name: f.name, mimeType: f.type || "application/octet-stream", dataBase64: b64, size: f.size });
    } else {
      const kind = f.type.startsWith("video") ? "video" : f.type.startsWith("audio") ? "audio" : "file";
      const label = kind === "video" ? "🎬 Video" : kind === "audio" ? "🎙️ Pesan suara" : "📎 Berkas";
      const md: LocalMedia = { id: uid(), createdAtMs: Date.now(), kind, name: f.name, dataUrl: `data:${f.type || "application/octet-stream"};base64,${b64}`, mimeType: f.type || "application/octet-stream" };
      (store.localMedia[rk] ??= []).push(md);
      if (!saveStore()) toast(T("Penyimpanan aplikasi penuh, media belum bisa disimpan di ruang ini."));
      forceScrollBottom = true;
      render();
      await sendGroupText(`${label}: ${f.name} (terlampir di aplikasi NexoraTalk)`);
      await linkLatestGroupMessage(rk, md.id, f.name, md.createdAtMs);
    }
  }
  render();
}

function parseTargets(content: string, g: GroupChatRecord): AccountKey[] | null {
  if (/@all\b/i.test(content)) return null;
  const hits: AccountKey[] = [];
  for (const m of g.members) {
    const acc = accountByUuid(m.uuid);
    if (acc && content.includes("@" + acc.alias)) hits.push(m);
  }
  return hits.length ? hits : null;
}
async function sendGroupText(text: string) {
  if (!room || room.kind !== "group" || sending) return;
  const g = groupById(room.id);
  if (!g) return;
  sending = true; render();
  const targets = parseTargets(text, g);
  await call("send_group_message", { groupId: g.id, content: text, targetMembers: targets, autoChannels: null });
  sending = false;
  forceScrollBottom = true;
  render();
}
async function sendCurrent() {
  if (!room || sending) return;
  const r = room; const rk = roomKey(r);
  let text = (drafts[rk] ?? "").trim();
  const files = pendingFiles[rk] ?? [];
  if (!text && files.length === 0) return;
  if (replyTo) text = `↩ ${replyTo.name}: "${replyTo.excerpt}"\n\n${text}`;
  sending = true;
  drafts[rk] = "";
  replyTo = null; mentionOpen = false; slashOpen = false;
  render();
  if (r.kind === "group") {
    const g = groupById(r.id);
    if (g) {
      const targets = parseTargets(text, g);
      const ok = await call("send_group_message", { groupId: g.id, content: text, targetMembers: targets, autoChannels: null });
      if (!ok) drafts[rk] = text;
    }
  } else {
    const ok = await call("send_direct_message", {
      providerId: accountByUuid(r.uuid)?.providerId ?? "muse", uuid: r.uuid, content: text,
      attachments: files.length ? files : undefined,
    });
    if (ok) pendingFiles[rk] = []; else drafts[rk] = text;
  }
  sending = false;
  forceScrollBottom = true;
  render();
}
// ---------- tarik / hapus pesan (teks, foto, berkas, suara) ----------
async function recallMessageByKey(rk: string, msgId: string): Promise<boolean> {
  const ok = rk.startsWith("g:")
    ? await call("recall_group_message", { groupId: rk.slice(2), msgId })
    : await call("recall_direct_message", { providerId: accountByUuid(rk.slice(2))?.providerId ?? "muse", uuid: rk.slice(2), msgId });
  return !!ok;
}
async function deleteMessageByKey(rk: string, msgId: string): Promise<boolean> {
  const ok = rk.startsWith("g:")
    ? await call("delete_group_message", { groupId: rk.slice(2), msgId })
    : await call("delete_direct_message", { providerId: accountByUuid(rk.slice(2))?.providerId ?? "muse", uuid: rk.slice(2), msgId });
  if (ok) {
    if (store.pins[rk] === msgId) delete store.pins[rk];
    if (store.reactions[rk]) delete store.reactions[rk][msgId];
    saveStore();
  }
  return !!ok;
}
async function recallLocalMedia(rk: string, mediaId: string): Promise<boolean> {
  const md = (store.localMedia[rk] ?? []).find((x) => x.id === mediaId);
  if (!md) return false;
  if (md.status !== "recalled") {
    md.status = "recalled";
    md.dataUrl = "";
    saveStore();
  }
  if (md.linkedMsgId) await recallMessageByKey(rk, md.linkedMsgId);
  return true;
}
async function deleteLocalMedia(rk: string, mediaId: string): Promise<boolean> {
  const md = (store.localMedia[rk] ?? []).find((x) => x.id === mediaId);
  if (!md) return true;
  const linked = md.linkedMsgId;
  store.localMedia[rk] = (store.localMedia[rk] ?? []).filter((x) => x.id !== mediaId);
  if (store.pins[rk] === `lm:${mediaId}`) delete store.pins[rk];
  if (store.reactions[rk]) delete store.reactions[rk][`lm:${mediaId}`];
  saveStore();
  if (linked) await deleteMessageByKey(rk, linked);
  return true;
}
async function recallSelected() {
  if (!selectMode) return;
  const rk = selectMode.roomKey;
  let n = 0;
  for (const id of [...selectMode.ids]) {
    if (id.startsWith("lm:")) {
      if (await recallLocalMedia(rk, id.slice(3))) n++;
    } else {
      const m = roomMessagesFromKey(rk).find((x) => x.id === id);
      if (m && m.role === "user" && m.status !== "recalled" && await recallMessageByKey(rk, id)) n++;
    }
  }
  selectMode = null;
  toast(n ? `${n} pesan ditarik.` : T("Tidak ada pesan sendiri yang bisa ditarik."));
  render();
}
async function deleteSelected(rk: string) {
  if (!selectMode || selectMode.roomKey !== rk) return;
  let n = 0;
  for (const id of [...selectMode.ids]) {
    const ok = id.startsWith("lm:") ? await deleteLocalMedia(rk, id.slice(3)) : await deleteMessageByKey(rk, id);
    if (ok) n++;
  }
  selectMode = null;
  toast(n ? `${n} pesan dihapus.` : T("Pesan gagal dihapus. Coba lagi ya."));
  render();
}

// ---------- pesan suara ----------
interface VoiceRecState {
  roomKey: string;
  recorder: MediaRecorder;
  stream: MediaStream;
  chunks: Blob[];
  startedAt: number;
  timer: number;
  mime: string;
  cancelled: boolean;
}
let voiceRec: VoiceRecState | null = null;
function pickAudioMime(): string {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus", "audio/aac"];
  for (const c of candidates) {
    try { if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(c)) return c; } catch { /* lanjut */ }
  }
  return "";
}
async function ensureMicPermission(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("Mikrofon tidak tersedia di perangkat ini.");
  return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
}
function micDeniedMessage(): string {
  return T("Izin mikrofon ditolak. Aktifkan izin mikrofon NexoraTalk di Pengaturan HP untuk memakai suara.");
}
async function startVoiceRecording() {
  if (!room || voiceRec) return;
  const rk = roomKey(room);
  let stream: MediaStream;
  try {
    stream = await ensureMicPermission();
  } catch {
    toast(micDeniedMessage());
    return;
  }
  if (typeof MediaRecorder === "undefined") {
    stream.getTracks().forEach((t) => t.stop());
    toast(T("Perekam suara tidak tersedia di perangkat ini."));
    return;
  }
  const mime = pickAudioMime();
  let recorder: MediaRecorder;
  try {
    recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
  } catch {
    stream.getTracks().forEach((t) => t.stop());
    toast(T("Perekam suara tidak tersedia di perangkat ini."));
    return;
  }
  const state: VoiceRecState = { roomKey: rk, recorder, stream, chunks: [], startedAt: Date.now(), timer: 0, mime: recorder.mimeType || mime || "audio/webm", cancelled: false };
  voiceRec = state;
  recorder.addEventListener("dataavailable", (e) => { if (e.data && e.data.size) state.chunks.push(e.data); });
  recorder.addEventListener("stop", () => void finishVoiceRecording(state));
  recorder.addEventListener("error", () => { state.cancelled = true; toast(T("Rekaman suara gagal. Coba lagi ya.")); });
  state.timer = window.setInterval(() => {
    const el = document.getElementById("rec-time");
    if (el) el.textContent = fmtDuration(Date.now() - state.startedAt);
    if (Date.now() - state.startedAt >= 120000) stopVoiceRecording(true);
  }, 250);
  try { recorder.start(250); } catch {
    voiceRec = null;
    stream.getTracks().forEach((t) => t.stop());
    toast(T("Rekaman suara gagal dimulai."));
    return;
  }
  render();
}
function stopVoiceRecording(send: boolean) {
  if (!voiceRec) return;
  voiceRec.cancelled = !send;
  try { voiceRec.recorder.stop(); } catch { void finishVoiceRecording(voiceRec); }
}
function cancelVoiceRecording(notify = true) {
  if (!voiceRec) return;
  stopVoiceRecording(false);
  if (notify) toast(T("Rekaman dibatalkan."));
}
async function finishVoiceRecording(state: VoiceRecState) {
  if (voiceRec === state) voiceRec = null;
  window.clearInterval(state.timer);
  state.stream.getTracks().forEach((t) => t.stop());
  if (state.cancelled) { render(); return; }
  const blob = new Blob(state.chunks, { type: state.mime });
  const durationMs = Date.now() - state.startedAt;
  if (blob.size < 700 || durationMs < 350) {
    toast(T("Rekaman terlalu pendek. Tahan bicara sebentar lagi ya."));
    render();
    return;
  }
  const dataUrl = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => resolve("");
    reader.readAsDataURL(blob);
  });
  if (!dataUrl) { toast(T("Rekaman suara gagal dibaca.")); render(); return; }
  await sendVoiceNote(state.roomKey, dataUrl, state.mime, durationMs);
  forceScrollBottom = true;
  render();
}
async function sendVoiceNote(rk: string, dataUrl: string, mime: string, durationMs: number) {
  const ext = mime.includes("mp4") || mime.includes("aac") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm";
  const name = `pesan-suara-${fmtClock(Date.now()).replace(".", "")}.${ext}`;
  const b64 = dataUrl.split(",")[1] ?? "";
  if (rk.startsWith("d:")) {
    const uuid = rk.slice(2);
    const ok = await call("send_direct_message", {
      providerId: accountByUuid(uuid)?.providerId ?? "muse", uuid, content: "",
      attachments: [{ name, mimeType: mime, dataBase64: b64, size: Math.round(b64.length * 0.75) }],
    });
    if (!ok) {
      (store.localMedia[rk] ??= []).push({ id: uid(), createdAtMs: Date.now(), kind: "audio", name, dataUrl, mimeType: mime, durationMs });
      if (!saveStore()) toast(T("Penyimpanan aplikasi penuh, pesan suara belum bisa disimpan."));
      else toast(T("Pesan suara tersimpan di NexoraTalk dan bisa diputar di sini. Kanal Muse tidak menerima audionya kali ini."));
    }
    return;
  }
  const md: LocalMedia = { id: uid(), createdAtMs: Date.now(), kind: "audio", name, dataUrl, mimeType: mime, durationMs };
  (store.localMedia[rk] ??= []).push(md);
  if (!saveStore()) toast(T("Penyimpanan aplikasi penuh, pesan suara belum bisa disimpan."));
  render();
  const prevRoom = room;
  if (!prevRoom || roomKey(prevRoom) !== rk) return;
  await sendGroupText(`🎙️ Pesan suara: ${name} (terlampir di aplikasi NexoraTalk)`);
  await linkLatestGroupMessage(rk, md.id, name, md.createdAtMs);
}

// ---------- siaran ----------
function openBroadcast() {
  broadcastForm.recipients = new Set(talkAccounts().map((a) => a.uuid));
  broadcastForm.results = {};
  broadcastForm.busy = false;
  modal = { kind: "broadcast" };
  render();
}
async function sendBroadcast() {
  if (broadcastForm.busy) return;
  const text = broadcastForm.text.trim();
  if (!text && !broadcastImage) { toast(T("Isi pesan siaran dulu ya.")); return; }
  const recipients = [...broadcastForm.recipients];
  if (!recipients.length) { toast(T("Pilih minimal satu akun penerima.")); return; }
  broadcastForm.busy = true;
  for (const u of recipients) broadcastForm.results[u] = "sending";
  render();
  let sent = 0;
  for (const uuid of recipients) {
    const acc = accountByUuid(uuid);
    if (!acc) { broadcastForm.results[uuid] = "failed"; render(); continue; }
    const ok = await call("send_direct_message", {
      providerId: acc.providerId, uuid, content: text,
      attachments: broadcastImage ? [broadcastImage] : undefined,
    });
    broadcastForm.results[uuid] = ok ? "sent" : "failed";
    if (ok) sent++;
    render();
  }
  broadcastForm.busy = false;
  toast(sent === recipients.length ? `Siaran terkirim ke ${sent} akun.` : `Siaran terkirim ke ${sent} dari ${recipients.length} akun. Yang gagal ditandai di daftar.`);
  render();
}

// ---------- telepon suara ----------
interface CallSession {
  id: string;
  roomKey: string;
  uuid: string;
  startedAt: number;
  status: "connecting" | "listening" | "thinking" | "speaking" | "muted" | "error";
  muted: boolean;
  speaker: boolean;
  transcript: string;
  timer: number;
  ended: boolean;
  turn: number;
  barge: boolean;
  webRec: { stop: () => void; abort: () => void } | null;
}
let callSession: CallSession | null = null;
function callStatusText(s: CallSession): string {
  if (s.status === "connecting") return "Menghubungkan…";
  if (s.status === "listening") return "Mendengarkan…";
  if (s.status === "thinking") return "Muse sedang berpikir…";
  if (s.status === "speaking") return "Sedang berbicara…";
  if (s.status === "muted") return "Mikrofon bisu";
  return "Panggilan bermasalah";
}
function updateCallDom() {
  const s = callSession;
  if (!s) return;
  const st = document.getElementById("call-status");
  if (st) st.textContent = callStatusText(s);
  const tr = document.getElementById("call-transcript");
  if (tr) tr.textContent = s.transcript;
  const tm = document.getElementById("call-timer");
  if (tm) tm.textContent = fmtDuration(Date.now() - s.startedAt);
}
function startCall(uuid: string) {
  if (!room) return;
  const acc = accountByUuid(uuid);
  if (!acc) return;
  if (callSession) endCall(false);
  cancelVoiceRecording(false);
  const s: CallSession = {
    id: uid(), roomKey: roomKey(room), uuid, startedAt: Date.now(), status: "connecting",
    muted: false, speaker: true, transcript: "", timer: 0, ended: false, turn: 0, barge: false, webRec: null,
  };
  callSession = s;
  modal = { kind: "voiceCall", roomKey: s.roomKey, uuid };
  render();
  void runCallLoop(s.id);
}
function endCall(renderAfter = true) {
  const s = callSession;
  if (!s) return;
  s.ended = true;
  window.clearInterval(s.timer);
  try { s.webRec?.abort(); } catch { /* abaikan */ }
  void call("stop_speech_recognition").catch(() => null);
  void call("stop_speaking").catch(() => null);
  try { window.speechSynthesis?.cancel(); } catch { /* abaikan */ }
  void call("set_call_speaker", { enabled: false }).catch(() => null);
  callSession = null;
  if (modal.kind === "voiceCall") modal = { kind: "none" };
  if (renderAfter) render();
}
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
async function recognizeOnce(s: CallSession): Promise<string> {
  if (mockMode) {
    const q = (window as unknown as { __mockSpeechTexts?: string[] }).__mockSpeechTexts;
    await sleep(120);
    if (Array.isArray(q)) return q.shift() ?? "";
    return s.turn === 0 ? "Halo, ini uji panggilan suara." : "";
  }
  // Jalur utama: pengenal suara native Android (id-ID).
  try {
    const res = await invoke<{ text?: string; error?: string }>("recognize_speech_once", { lang: "id-ID", timeoutMs: 14000 });
    if (res?.text?.trim()) return res.text.trim();
    if (res?.error) {
      if (/izin|permission|ditolak/i.test(res.error)) throw new Error("MIC_DENIED");
      s.transcript = res.error;
      updateCallDom();
      return "";
    }
    return "";
  } catch (e) {
    const msg = String(e);
    if (/MIC_DENIED|izin|permission|ditolak/i.test(msg)) throw new Error("MIC_DENIED");
    // Cadangan: Web Speech API bila WebView menyediakannya.
    return recognizeWebSpeech(s);
  }
}
function recognizeWebSpeech(s: CallSession): Promise<string> {
  return new Promise((resolve) => {
    const Ctor = (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition
      ?? (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    if (!Ctor) { throw new Error("STT_UNAVAILABLE"); }
    try {
      const rec = new (Ctor as new () => {
        lang: string; interimResults: boolean; maxAlternatives: number;
        start: () => void; stop: () => void; abort: () => void;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
        onerror: (() => void) | null; onend: (() => void) | null;
      })();
      s.webRec = rec;
      rec.lang = "id-ID";
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      let finalText = "";
      let done = false;
      const finish = () => { if (!done) { done = true; s.webRec = null; resolve(finalText.trim()); } };
      rec.onresult = (e) => {
        for (let i = 0; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalText += r[0]?.transcript ?? "";
        }
        if (finalText.trim()) { try { rec.stop(); } catch { /* abaikan */ } finish(); }
      };
      rec.onerror = finish;
      rec.onend = finish;
      window.setTimeout(() => { try { rec.stop(); } catch { /* abaikan */ } finish(); }, 14000);
      rec.start();
    } catch {
      resolve("");
    }
  });
}
function cleanForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "tautan")
    .replace(/[*_#>`~]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1400);
}
async function speakReply(s: CallSession, text: string): Promise<void> {
  const clean = cleanForSpeech(text);
  if (!clean) return;
  s.barge = false;
  if (!mockMode) {
    try {
      await invoke("speak_text", { text: clean, lang: "id-ID", speaker: s.speaker });
      return;
    } catch { /* jatuh ke TTS WebView */ }
  }
  await new Promise<void>((resolve) => {
    try {
      const synth = window.speechSynthesis;
      if (!synth) { resolve(); return; }
      const utter = new SpeechSynthesisUtterance(clean);
      utter.lang = "id-ID";
      utter.rate = 1;
      utter.pitch = 1.05;
      utter.volume = s.speaker ? 1 : 0.55;
      const voices = synth.getVoices();
      const idVoices = voices.filter((v) => /^id|^in/i.test(v.lang));
      const female = idVoices.find((v) => /female|wanita|perempuan|gadis|hana/i.test(v.name));
      utter.voice = female ?? idVoices[0] ?? null;
      utter.onend = () => resolve();
      utter.onerror = () => resolve();
      synth.cancel();
      synth.speak(utter);
      const iv = window.setInterval(() => {
        if (s.ended || s.barge) { window.clearInterval(iv); synth.cancel(); resolve(); }
        if (!synth.speaking && !synth.pending) { window.clearInterval(iv); resolve(); }
      }, 250);
    } catch {
      resolve();
    }
  });
}
async function waitForCallReply(s: CallSession, beforeIds: Set<string>): Promise<string | null> {
  const started = Date.now();
  while (!s.ended && Date.now() - started < 180000) {
    const msgs = roomMessagesFromKey(s.roomKey);
    const fresh = msgs.filter((m) => m.role === "assistant" && !beforeIds.has(m.id) && (s.roomKey.startsWith("d:") || m.sender?.uuid === s.uuid));
    const done = fresh.find((m) => m.status === "done" && m.content.trim());
    if (done) return done.content;
    if (fresh.some((m) => m.status === "error" || m.status === "needs_auth")) return null;
    await sleep(450);
  }
  return null;
}
async function sendCallUtterance(s: CallSession, text: string): Promise<string | null> {
  const beforeIds = new Set(roomMessagesFromKey(s.roomKey).map((m) => m.id));
  let ok: unknown = null;
  if (s.roomKey.startsWith("d:")) {
    ok = await call("send_direct_message", { providerId: accountByUuid(s.uuid)?.providerId ?? "muse", uuid: s.uuid, content: text });
  } else {
    const acc = accountByUuid(s.uuid);
    const groupId = s.roomKey.slice(2);
    const g = groupById(groupId);
    if (!acc || !g) return null;
    ok = await call("send_group_message", {
      groupId, content: `@${acc.alias} ${text}`,
      targetMembers: [{ providerId: acc.providerId, uuid: acc.uuid }], autoChannels: null,
    });
  }
  if (!ok) return null;
  forceScrollBottom = true;
  render();
  return waitForCallReply(s, beforeIds);
}
async function runCallLoop(id: string) {
  const s = callSession;
  if (!s || s.id !== id) return;
  s.timer = window.setInterval(updateCallDom, 500);
  try {
    const stream = await ensureMicPermission();
    stream.getTracks().forEach((t) => t.stop());
  } catch {
    s.status = "error";
    s.transcript = micDeniedMessage();
    render();
    return;
  }
  void call("set_call_speaker", { enabled: s.speaker }).catch(() => null);
  while (callSession?.id === id && !s.ended) {
    if (s.muted) {
      s.status = "muted";
      updateCallDom();
      await sleep(350);
      continue;
    }
    const prevStatus = s.status;
    s.status = "listening";
    if (prevStatus === "speaking") render(); else updateCallDom();
    let text = "";
    try {
      text = await recognizeOnce(s);
    } catch (e) {
      s.status = "error";
      s.transcript = String(e).includes("STT_UNAVAILABLE")
        ? T("Pengenal suara tidak tersedia di perangkat ini. Coba aktifkan layanan suara Google/Android lalu mulai panggilan lagi.")
        : micDeniedMessage();
      render();
      return;
    }
    if (!callSession || s.ended) break;
    if (!text.trim()) { await sleep(250); continue; }
    s.turn++;
    s.transcript = text.trim();
    s.status = "thinking";
    render();
    const reply = await sendCallUtterance(s, text.trim());
    if (!callSession || s.ended) break;
    if (!reply) {
      s.transcript = T("Balasan belum diterima. Coba bicara lagi ya.");
      s.status = "listening";
      render();
      continue;
    }
    s.transcript = cleanForSpeech(reply).slice(0, 220);
    s.status = "speaking";
    render();
    await speakReply(s, reply);
  }
}

async function onChip(chip: string) {
  if (!room || room.kind !== "group") return;
  if (chip === "ringkas") {
    const rk = roomKey(room);
    const text = buildSummary(room);
    (store.summaries[rk] ??= []).push({ id: uid(), createdAtMs: Date.now(), text });
    saveStore();
    forceScrollBottom = true;
    render();
    return;
  }
  if (chip === "absen") return sendGroupText("@all Absen");
  if (chip === "jadwal") return sendGroupText("@all Jadwal hari ini?");
  if (chip === "status") return sendGroupText("@all Status upload?");
}
function buildSummary(r: RoomRef): string {
  const msgs = roomMessages(r).slice(-20);
  const owner = store.ownerName;
  const ownerMsgs = msgs.filter((m) => m.role === "user");
  const count = (re: RegExp) => ownerMsgs.filter((m) => re.test(m.content.toLowerCase())).length;
  const nAbsen = count(/absen/);
  const nStatus = count(/status/);
  const nJadwal = count(/jadwal/);
  const lines: string[] = [T("Ringkasan {n} pesan terakhir di room ini, {owner}:", { n: msgs.length, owner }), ""];
  const reqParts: string[] = [];
  if (nStatus) reqParts.push(`${T("status upload")} (${nStatus}x)`);
  if (nAbsen) reqParts.push(`${T("absen")} (${nAbsen}x)`);
  if (nJadwal) reqParts.push(`${T("jadwal")} (${nJadwal}x)`);
  if (reqParts.length) lines.push(`• ${T("{owner} minta {parts}.", { owner, parts: reqParts.join(` ${T("dan")} `) })}`);
  const today = dateISO(new Date());
  const members = r.kind === "group" ? (groupById(r.id)?.members ?? []) : [{ providerId: "muse", uuid: r.uuid }];
  const hadir: string[] = [];
  const lastAbsenAt = [...ownerMsgs].reverse().find((m) => /absen/i.test(m.content))?.createdAtMs ?? 0;
  const waiting: string[] = [];
  for (const mk of members) {
    const acc = accountByUuid(mk.uuid);
    if (!acc) continue;
    const slots = store.schedule[today]?.[keyOf(mk)] ?? [];
    const myMsgs = msgs.filter((m) => m.role === "assistant" && m.sender?.uuid === mk.uuid);
    if (lastAbsenAt && myMsgs.some((m) => m.createdAtMs > lastAbsenAt)) hadir.push(acc.alias);
    if (slots.length) {
      const tayang = slots.filter((s) => s.status === "tayang").length;
      const detail = slots.map((s) => `${s.time.replace(":", ".")} ${s.title} (${s.status})`).join(", ");
      lines.push(`• ${acc.alias}: ${tayang}/${slots.length} ${T("slot hari ini")} ${fmtDateLabel(new Date())} — ${detail}.`);
      for (const s of slots) if (s.status !== "tayang") waiting.push(`${s.time.replace(":", ".")} ${s.title} (${acc.alias})`);
    } else if (myMsgs.length) {
      const last = myMsgs[myMsgs.length - 1];
      const excerpt = last.content.replace(/\s+/g, " ").slice(0, 110);
      lines.push(`• ${acc.alias}: ${excerpt}${last.content.length > 110 ? "…" : ""}`);
    } else {
      lines.push(`• ${T("{alias}: belum ada kabar di 20 pesan terakhir.", { alias: acc.alias })}`);
    }
  }
  if (lastAbsenAt) {
    lines.push(hadir.length === members.length
      ? `• ${T("Absen: {names} semua hadir.", { names: hadir.join(", ") })}`
      : `• ${T("Absen: yang sudah hadir {names}.", { names: hadir.length ? hadir.join(", ") : T("belum ada") })}`);
  }
  lines.push(waiting.length
    ? `• ${T("Yang nunggu {owner}: {list}.", { owner, list: waiting.join("; ") })}`
    : `• ${T("Yang nunggu {owner}: nggak ada — semua slot hari ini sudah beres, tinggal nunggu jam tayang.", { owner })}`);
  return lines.join("\n");
}

// ---------- dashboard ----------
function dashDateISO(): string {
  const d = new Date();
  if (dashDay === "tomorrow") d.setDate(d.getDate() + 1);
  return dateISO(d);
}
function slotsOf(date: string, accountKey: string): Slot[] {
  return [...(store.schedule[date]?.[accountKey] ?? [])].sort((a, b) => a.time.localeCompare(b.time));
}
function renderDashboard(): string {
  const date = dashDateISO();
  const accounts = museAccounts();
  let nTayang = 0, nTerjadwal = 0, nSiap = 0;
  for (const a of accounts) for (const s of slotsOf(date, keyOf(a))) {
    if (s.status === "tayang") nTayang++; else if (s.status === "terjadwal") nTerjadwal++; else nSiap++;
  }
  const cards = accounts.map((a) => {
    const slots = slotsOf(date, keyOf(a));
    const tayang = slots.filter((s) => s.status === "tayang").length;
    const slotRows = slots.map((s) => `
      <div class="slot-row">
        <span class="slot-time">${esc(s.time.replace(":", "."))}</span>
        <span class="slot-title">${esc(s.title)}</span>
        <button class="pill ${s.status}" data-slot-cycle="${keyOf(a)}|${s.id}" title="Ketuk untuk ganti status">${s.status === "tayang" ? "● Tayang" : s.status === "terjadwal" ? "◷ Terjadwal" : "Siap"}</button>
        <button class="pencil" data-slot-edit="${keyOf(a)}|${s.id}">✎</button>
      </div>`).join("");
    return `<div class="card dash-card">
      <div class="head">${avatarHtml(a, a.alias, isOnline(a))}
        <div style="flex:1"><div class="name">${esc(a.alias)}</div>
        <div class="sub">${slots.length ? `${tayang} dari ${slots.length} slot tayang` : "belum ada jadwal"}${a.quotaText ? ` · ${esc(a.quotaText)}` : ""}</div></div>
        <button class="add-link" data-slot-add="${keyOf(a)}">＋ Slot</button>
      </div>
      ${slotRows || `<div class="note">Slot akan terisi otomatis oleh akun Muse pemilik channel ini. Ketuk ＋ Slot untuk mengisi manual, atau minta jadwalnya lewat ruang pribadi.</div>`}
      <div class="btn-row" style="margin-top:8px"><button class="btn ghost" data-ask-schedule="${a.uuid}">Minta jadwal ke Muse</button></div>
    </div>`;
  }).join("");
  return `<div class="stat-row">
      <div class="stat-card green"><div class="n">${nTayang}</div><div class="l">Tayang</div></div>
      <div class="stat-card"><div class="n">${nTerjadwal}</div><div class="l">Terjadwal</div></div>
      <div class="stat-card"><div class="n">${nSiap}</div><div class="l">Siap</div></div>
    </div>
    ${accounts.length ? cards : `<div class="card empty-card" style="display:block"><div class="big">▦</div><p>Belum ada akun Muse. Tambahkan akun dulu untuk melihat jadwal upload.</p><button class="btn" data-act="add-account">＋ Tambah akun Muse</button></div>`}
    <div class="note">Diperbarui otomatis tiap ~30 menit · Ketuk label status untuk mengubahnya (Terjadwal → Siap → Tayang) · Jadwal dikelola di aplikasi ini.</div>`;
}
function bindDashboard() {
  document.querySelectorAll<HTMLElement>("[data-act='add-account']").forEach((el) => el.addEventListener("click", () => { modal = { kind: "addAccount" }; render(); }));
  document.querySelectorAll<HTMLElement>("[data-slot-add]").forEach((el) => el.addEventListener("click", () => {
    slotForm.time = fmtTimeInput(Date.now() + 3600000); slotForm.title = ""; slotForm.status = "terjadwal";
    modal = { kind: "slotEditor", accountKey: el.dataset.slotAdd as string, dateISO: dashDateISO(), slotId: null };
    render();
  }));
  document.querySelectorAll<HTMLElement>("[data-slot-edit]").forEach((el) => el.addEventListener("click", () => {
    const [ak, sid] = (el.dataset.slotEdit as string).split("|");
    const s = slotsOf(dashDateISO(), ak).find((x) => x.id === sid);
    if (s) { slotForm.time = s.time; slotForm.title = s.title; slotForm.status = s.status; }
    modal = { kind: "slotEditor", accountKey: ak, dateISO: dashDateISO(), slotId: sid };
    render();
  }));
  document.querySelectorAll<HTMLElement>("[data-slot-cycle]").forEach((el) => el.addEventListener("click", () => {
    const [ak, sid] = (el.dataset.slotCycle as string).split("|");
    const date = dashDateISO();
    const s = store.schedule[date]?.[ak]?.find((x) => x.id === sid);
    if (s) {
      s.status = s.status === "terjadwal" ? "siap" : s.status === "siap" ? "tayang" : "terjadwal";
      if (s.status === "tayang") void notifySlotTayang(ak, s, true);
      saveStore(); render();
    }
  }));
  document.querySelectorAll<HTMLElement>("[data-ask-schedule]").forEach((el) => el.addEventListener("click", () => {
    const uuid = el.dataset.askSchedule as string;
    openRoom({ kind: "direct", uuid });
    drafts[`d:${uuid}`] = `Halo, tolong laporkan jadwal upload ${dashDay === "today" ? "hari ini" : "besok"}: jam berapa saja, judul videonya apa, dan statusnya (sudah tayang / terjadwal / siap).`;
    render();
  }));
}
async function notifySlotTayang(accountKey: string, slot: Slot, manual: boolean) {
  if (!store.notif.tayang || !store.notif.enabled) return;
  const acc = museAccounts().find((a) => keyOf(a) === accountKey);
  await call("post_local_notification", {
    title: `Video tayang · ${slot.time.replace(":", ".")}`,
    body: `${acc?.alias ?? "Muse"}: ${slot.title}${manual ? "" : " (jam tayang tiba)"}`,
  });
}

// ---------- members ----------
function renderMembers(): string {
  const accounts = [...talkAccounts()].sort((a, b) => a.createdAtMs - b.createdAtMs);
  const sum = contactSummary();
  const summary = `<div class="contact-summary" data-contact-summary>Akun aktif ${sum.active}/${sum.total} • ${sum.busy} sedang bekerja</div>`;
  const profileCard = `<section class="contact-card" data-profile-card>
    <h2>Profil saya</h2>
    <div class="contact-profile-row">
      <button class="contact-owner-av" data-owner-profile title="Buka profil">${ownerAvatarHtml(true)}</button>
      <div class="main"><div class="name">${esc(store.ownerName)}</div>
      <div class="sub">Tampil di chat dan daftar kontak</div></div>
      <span class="owner-badge">OWNER</span>
    </div>
    <div class="btn-row contact-actions">
      <button class="btn pill-white" id="btn-contact-photo">${icon("camera", store.theme)} Ganti Foto</button>
      <button class="btn ghost pill-white-ghost" id="btn-contact-photo-del" ${store.ownerPhoto ? "" : "disabled"}>${icon("trash", store.theme)} Hapus Foto</button>
    </div>
  </section>`;
  const statusCard = `<section class="contact-card" data-status-card>
    <h2>Status kerja saya</h2>
    <div class="contact-status-row">
      <span class="status-dot" style="background:${ownerDotColor()}"></span>
      <div class="main"><div class="name">${esc(ownerStatusText())}</div>
      <div class="sub">${store.ownerStatusKind === "sibuk" ? "Sibuk" : store.ownerStatusKind === "tidur" ? "Tidur" : store.ownerStatusKind === "custom" ? "Status bebas" : "Online"}</div></div>
      <button class="btn pill-white" id="btn-contact-status">${icon("edit", store.theme)} Ubah Status</button>
    </div>
  </section>`;
  const cards = accounts.map((a) => {
    const st = accountContactState(a);
    const chip = accountDivisionChip(a);
    const kindLine = isExternalAcc(a) ? esc(agentKindLabel(a)) : `Muse ${museIndex(a)}`;
    return `<button class="card contact-account" data-member="${a.uuid}">
      <span class="contact-av">${avatarHtml(a, a.alias, false)}<span class="status-dot ${st.dot}"></span></span>
      <div class="main">
        <div class="name">${esc(a.alias)}</div>
        <div class="contact-meta"><span class="div-chip">${chip}</span><span>${kindLine}</span></div>
        <div class="sub contact-activity"><span class="status-dot ${st.dot}"></span>${esc(st.text)}</div>
        ${contactTokenLine(a)}
      </div>
      <span class="chev">›</span>
    </button>`;
  }).join("");
  return `${summary}${profileCard}${statusCard}
    <div class="section-head"><h2>Semua Akun</h2><span>${accounts.length} akun</span><span class="spacer"></span><button class="add-link" data-act="add-account">＋ Akun</button></div>
    ${cards || '<div class="note">Belum ada akun Muse. Tambahkan akun pertama untuk mulai chat.</div>'}
    <button class="btn block" data-act="add-account" style="margin-top:4px">＋ Tambah akun Muse</button>
    <div class="note">Ketuk kartu akun untuk membuka profilnya. Titik kuning berarti akun sedang bekerja atau menunggu persetujuanmu.</div>`;
}
function bindMembers() {
  document.querySelectorAll<HTMLElement>("[data-member]").forEach((el) => el.addEventListener("click", () => { modal = { kind: "memberDetail", uuid: el.dataset.member as string }; render(); }));
  document.querySelectorAll<HTMLElement>("[data-owner-profile]").forEach((el) => el.addEventListener("click", () => { tab = "pengaturan"; settingsPage = "profil"; room = null; render(); }));
  $("#btn-contact-photo")?.addEventListener("click", () => pickPhoto((dataUrl) => { store.ownerPhoto = dataUrl; saveStore(); toast(T("Foto profil diganti.")); render(); }));
  $("#btn-contact-photo-del")?.addEventListener("click", () => { store.ownerPhoto = null; saveStore(); toast(T("Foto profil dihapus.")); render(); });
  $("#btn-contact-status")?.addEventListener("click", () => {
    tab = "pengaturan"; settingsPage = "profil"; room = null; render();
    window.setTimeout(() => document.getElementById("owner-status-section")?.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
  });
  document.querySelectorAll<HTMLElement>("[data-act='add-account']").forEach((el) => el.addEventListener("click", () => { modal = { kind: "addAccount" }; render(); }));
}

// ---------- settings ----------
function themePreview(t: ThemeId): string {
  const conf: Record<ThemeId, { bg: string; bar: string; mine: string }> = {
    pixel: { bg: "#f5efe6", bar: "#a7c7ef", mine: "#2f6fde" },
    simpel: { bg: "#101010", bar: "#2c2c2c", mine: "#2fdc72" },
    teal: { bg: "linear-gradient(145deg,#2b1055 0%,#0f766e 52%,#831843 100%)", bar: "#5eead4", mine: "#ffffff" },
    kertas: { bg: "#fff7e8", bar: "#ffd166", mine: "#ff7a59" },
  };
  const c = conf[t];
  return `<div class="theme-prev" style="background:${c.bg}"><i style="background:${c.bar}"></i><i style="background:${c.bar}"></i><i style="background:${c.mine}"></i></div>`;
}
function paletteHtml(kind: "accent" | "bubble" | "chatbg", values: string[], current: string): string {
  return `<div class="palette">${values.map((v) => {
    const label = v === "auto" ? "Auto" : "";
    const bg = v === "auto" ? "var(--surface)" : v;
    return `<button class="swatch ${current === v ? "on" : ""}" data-palette="${kind}|${v}" style="background:${bg}" title="${v}">${label}</button>`;
  }).join("")}</div>`;
}
function settingsMenuRow(page: SettingsPage, ic: IconName, name: string, sub: string): string {
  return `<button class="set-menu-row" data-settings-page="${page}">
    <span class="mi">${icon(ic, store.theme)}</span>
    <span class="main"><span class="name">${name}</span><span class="sub" style="display:block">${sub}</span></span>
    <span class="chev">›</span>
  </button>`;
}
function renderSettings(): string {
  const accounts = museAccounts();
  const proxyAccountsCount = accounts.filter((a) => a.proxyUrl).length;
  const proxyActive = proxyAccountsCount > 0 || Boolean(snapshot?.settings?.relayProxy?.enabled);
  const tokenKey = store.tokenAccountKey && accounts.some((a) => keyOf(a) === store.tokenAccountKey)
    ? store.tokenAccountKey : (accounts[0] ? keyOf(accounts[0]) : null);
  const tokenAcc = tokenKey ? accounts.find((a) => keyOf(a) === tokenKey) : undefined;
  const themes: { id: ThemeId; label: string }[] = [
    { id: "pixel", label: "Pixel Pastel" }, { id: "simpel", label: "Simpel" },
    { id: "teal", label: "Teal Violet" }, { id: "kertas", label: "Kertas Ceria" },
  ];
  const previewAcc = accounts[0];
  const schedList = store.schedMsgs.map((s) => {
    const g = groupById(s.groupId);
    return `<div class="set-row"><div class="lbl">“${esc(s.text)}” · ${esc(s.time.replace(":", "."))}<small>${s.days.length === 7 ? "tiap hari" : s.days.map((d) => ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"][d]).join(", ")} · ke ${esc(g?.name ?? "grup")}</small></div>
      <button class="add-link" data-sched-edit="${s.id}">Ubah</button>
      <button class="add-link" style="color:#e5484d" data-sched-del="${s.id}">Hapus</button></div>`;
  }).join("");

  if (settingsPage === null) {
    const themeLabel = themes.find((t) => t.id === store.theme)?.label ?? "Pixel Pastel";
    const iconLabel = APP_ICONS.find((i) => i.id === store.appIcon)?.label ?? "Mahkota";
    const langLabel = LANGS.find((l) => l.id === store.lang)?.label ?? "Bahasa Indonesia";
    return `
    <button class="card profile-head-card" data-settings-page="profil">
      ${ownerAvatarHtml(true)}
      <div class="main"><div class="name">${esc(store.ownerName)}</div>
      <div class="sub">${store.ownerStatus.trim() ? `<span style="color:${ownerDotColor()};font-weight:600">${esc(store.ownerStatus.trim())}</span>` : "Nama ini tampil sebagai pengirim pesanmu"}</div></div>
      <span class="chev">›</span>
    </button>
    <div class="set-menu">
      ${settingsMenuRow("profil", "profile", "Profil", "Foto, nama & status")}
      ${settingsMenuRow("jaringan", "network", "Jaringan", vpnStatus === null ? "VPN & cek IP · Token" : `VPN ${vpnStatus.vpnActive ? "Aktif" : "Mati"} · Token`)}
      ${settingsMenuRow("tema", "theme", "Tema", `${themeLabel} · Ikon ${iconLabel}`)}
      ${settingsMenuRow("keamanan", "security", "Keamanan", store.pinHash ? "Kunci aplikasi aktif" : "Kunci aplikasi mati")}
      ${settingsMenuRow("notifikasi", "notifications", "Notifikasi", store.notif.enabled ? "Notifikasi aktif" : "Notifikasi mati")}
      ${settingsMenuRow("bahasa", "language", "Bahasa", langLabel)}
      ${settingsMenuRow("tentang", "about", "Tentang NexoraTalk", "Versi 1.0.0 · Cadangan · Komunitas")}
    </div>
    <div class="section-head"><h2>Lanjutan</h2><span>tetap simpel, semua bisa</span></div>
    <div class="set-menu">
      ${settingsMenuRow("shortcut", "shortcut", "Shortcut Prompt", `${(snapshot?.promptTemplates ?? []).length} templat · ketik / di chat`)}
      ${settingsMenuRow("agen", "agent", "Agen API & CLI", `${(snapshot?.externalAgents ?? []).length} agen · OpenAI, DeepSeek, Ollama, CLI`)}
      ${settingsMenuRow("sinkron", "sync", "Sinkronisasi", "QR/LAN · WebDAV · Cadangan terenkripsi")}
    </div>
    <div class="note" style="text-align:center">NexoraTalk versi 1.0.0<br><span style="font-weight:700">Dikembangkan oleh SoftGuNz &amp; HannaZu</span></div>`;
  }

  if (settingsPage === "profil") {
    const statusDraft = ownerStatusDraft ?? store.ownerStatus;
    const preset = (kind: LocalStore["ownerStatusKind"], label: string, color: string) => `
      <button class="status-chip ${store.ownerStatusKind === kind && ownerStatusDraft === null ? "on" : ""}" data-status-preset="${kind}"><span class="sdot" style="background:${color}"></span>${label}</button>`;
    return `
    <div class="set-card">
      <div class="profile-center">
        <button class="profile-photo-big" id="btn-owner-photo" title="Ganti foto">
          ${ownerAvatarHtml(false)}<span class="cam">${icon("camera", store.theme)}</span>
        </button>
        <div class="pname">${esc(store.ownerName)}</div>
        <div class="pstatus"><span style="color:${ownerDotColor()};font-weight:700">●</span> ${esc(ownerStatusText())}</div>
      </div>
      <div class="btn-row" style="margin-top:12px"><button class="btn" id="btn-owner-photo2">Ganti foto</button>
      ${store.ownerPhoto ? `<button class="btn ghost" id="btn-owner-photo-del">Hapus foto</button>` : ""}</div>
      <div class="hint" style="text-align:center;margin-top:6px">Ketuk foto untuk memilih foto dari galeri.</div>
    </div>
    <div class="set-card">
      <h3>Nama tampilan</h3><div class="desc">Nama ini tampil sebagai pengirim pesanmu.</div>
      <div class="field"><input type="text" id="owner-name-input" value="${esc(ownerNameDraft ?? store.ownerName)}" /></div>
      <div class="btn-row"><button class="btn" id="btn-owner-save">Simpan nama</button></div>
    </div>
    <div class="set-card" id="owner-status-section">
      <h3>Status</h3><div class="desc">Status tampil di profil, lingkaran cerita, dan daftar Kontak. Tulis bebas semaumu.</div>
      <div class="status-chips">
        ${preset("online", "Online", "var(--green)")}
        ${preset("sibuk", "Sibuk", "#f59e0b")}
        ${preset("tidur", "Tidur", "#9aa3b2")}
      </div>
      <div class="field" style="margin-top:12px"><label>Status bebas</label>
        <input type="text" id="owner-status-input" placeholder="mis. Sibuk produksi Reels…" value="${esc(statusDraft)}" maxlength="60" /></div>
      <div class="btn-row"><button class="btn" id="btn-owner-status-save">Simpan status</button>
      ${store.ownerStatus ? `<button class="btn ghost" id="btn-owner-status-clear">Hapus status</button>` : ""}</div>
    </div>`;
  }

  if (settingsPage === "jaringan") {
    return `
    <div class="set-card" id="vpn-section">
      <h3>VPN &amp; cek IP</h3>
      <div class="desc">Lihat rute koneksi yang dipakai akunmu: VPN di HP, proxy aplikasi, dan IP yang terlihat oleh situs.</div>
      <div class="set-row"><div class="lbl">VPN di HP</div><span class="status-pill ${vpnStatus === null ? "" : vpnStatus.vpnActive ? "on" : ""}">${vpnStatus === null ? "Belum dicek" : vpnStatus.vpnActive ? "Aktif" : "Mati"}</span></div>
      <div class="set-row"><div class="lbl">Proxy aplikasi<small>${proxyAccountsCount ? `${proxyAccountsCount} akun memakai proxy` : "Semua akun memakai rute langsung"}</small></div><span class="status-pill ${proxyActive ? "on" : ""}">${proxyActive ? "Aktif" : "Mati"}</span></div>
      <div class="field" style="margin-top:10px"><label>IP yang terlihat oleh situs</label>
        ${exitIpInfo ? `<div class="ip-grid">
          <div><small>IP keluar</small><b>${esc(exitIpInfo.ip)}</b></div>
          <div><small>Lokasi</small><b>${esc([exitIpInfo.city, exitIpInfo.region, exitIpInfo.country].filter(Boolean).join(", ") || "—")}</b></div>
          <div><small>Jaringan</small><b>${esc(exitIpInfo.org ?? "—")}</b></div>
        </div>` : `<div class="hint">${esc(exitIpMsg || "Ketuk tombol di bawah untuk memeriksa IP keluar HP ini.")}</div>`}
      </div>
      <div class="btn-row"><button class="btn" id="btn-check-ip">${exitIpBusy ? "Memeriksa…" : "Cek IP sekarang"}</button><button class="btn ghost" id="btn-vpn-refresh">Perbarui status VPN</button></div>
      <div class="field" style="margin-top:12px"><label>Aplikasi VPN di HP ini</label>
        ${vpnStatus === null ? `<div class="hint">Ketuk "Perbarui status VPN" untuk memindai aplikasi VPN yang terpasang.</div>`
          : vpnStatus.apps.length ? vpnStatus.apps.map((a) => `<div class="set-row"><div class="lbl">${esc(a.label)}<small>${esc(a.packageName)}</small></div><button class="add-link" data-vpn-open="${esc(a.packageName)}">Buka ${esc(a.label)}</button></div>`).join("")
          : `<div class="hint">Tidak ada aplikasi VPN yang terdeteksi di HP ini.</div>`}
      </div>
      <div class="btn-row"><button class="btn ghost" id="btn-vpn-settings">Buka pengaturan VPN Android</button></div>
      <div class="note" style="margin-top:10px">VPN dinyalakan dari aplikasi VPN-nya sendiri. Bila VPN dan proxy sama-sama aktif, lalu lintas akun melewati VPN dulu, lalu ke proxy. Bila halaman login Muse macet di verifikasi sesi, coba matikan VPN sebentar lalu coba lagi.</div>
    </div>
    <div class="set-card" id="token-section">
      <h3>Token kamu</h3>
      <div class="desc">Token tersimpan di HP ini (disembunyikan). Tempel baru untuk mengganti. Isi dengan cookie sesi Muse dari browser yang sudah login (JSON / cookies.txt / header).</div>
      ${accounts.length ? `<div class="chip-row" style="margin-bottom:10px">${accounts.map((a) => `<button class="tz-chip ${tokenKey === keyOf(a) ? "on" : ""}" data-token-acc="${keyOf(a)}">${esc(a.alias)}</button>`).join("")}</div>
      <div class="field"><textarea id="token-input" placeholder="Tempel token di sini..." style="font-family:monospace">${esc(tokenDraft)}</textarea>
      <div class="hint">${tokenAcc ? `Status ${esc(tokenAcc.alias)}: ${tokenAcc.authState === "authenticated" ? "sudah login" : "belum login"}${tokenAcc.quotaText ? ` · ${esc(tokenAcc.quotaText)}` : ""}` : ""}${tokenMsg ? `<br>${esc(tokenMsg)}` : ""}</div></div>
      <div class="btn-row"><button class="btn" id="btn-token-save">Simpan &amp; cek</button><button class="btn ghost" id="btn-token-del">Hapus token</button></div>`
      : `<div class="note">Belum ada akun Muse. Tambahkan akun dulu di tab Chat/Kontak.</div>`}
    </div>`;
  }

  if (settingsPage === "tema") {
    const fonts: { id: LocalStore["fontFamily"]; label: string; sample: string; stack: string }[] = [
      { id: "bawaan", label: "Bawaan", sample: "Aa Bb Cc 123", stack: '-apple-system, Roboto, sans-serif' },
      { id: "serif", label: "Serif", sample: "Aa Bb Cc 123", stack: 'Georgia, "Noto Serif", serif' },
      { id: "mono", label: "Mono", sample: "Aa Bb Cc 123", stack: '"Roboto Mono", monospace' },
      { id: "ringkas", label: "Ringkas", sample: "Aa Bb Cc 123", stack: '"Roboto Condensed", sans-serif' },
    ];
    return `
    <div class="set-card">
      <h3>Tema</h3><div class="desc">Langsung berubah di seluruh aplikasi.</div>
      <div class="theme-grid">${themes.map((t) => `<button class="theme-opt ${store.theme === t.id ? "on" : ""}" data-theme-set="${t.id}">${themePreview(t.id)}${t.label}</button>`).join("")}</div>
    </div>
    <div class="set-card">
      <h3>Warna</h3><div class="desc">Pilih warna sendiri. Warna tulisan otomatis hitam/putih supaya tetap terbaca.</div>
      <div class="mini-preview">
        <div class="mp-name" style="color:${colorFor(previewAcc?.uuid ?? "x", MEMBER_COLORS)}">${esc(previewAcc?.alias ?? "Muse")}</div>
        <div class="mp-typing">sedang mengetik...</div>
        <div class="mp-b">Video sudah siap, tinggal QC</div>
        <div class="mp-b mp-mine"><div class="mp-q">${esc(previewAcc?.alias ?? "Muse")}: Video sudah siap...</div>Mantap, kirim file-nya ya</div>
        <div class="mp-comp"><span class="fake-in">Ketik pesan...</span><span class="fake-send">➤</span></div>
      </div>
      <div style="font-weight:800;font-size:12.5px">Warna aksen (tombol, ikon, garis kutipan) · ikut tema</div>
      ${paletteHtml("accent", ACCENTS, store.accent)}
      <div style="font-weight:800;font-size:12.5px">Gelembung pesanku</div>
      ${paletteHtml("bubble", BUBBLES, store.bubbleMine)}
      <div style="font-weight:800;font-size:12.5px">Latar chat</div>
      ${paletteHtml("chatbg", CHATBGS, store.chatBg)}
      <button class="btn ghost block" id="btn-reset-putih">Reset ke Pixel Pastel</button>
    </div>
    <div class="set-card">
      <h3>Ubah font</h3><div class="desc">Jenis huruf di seluruh aplikasi.</div>
      <div class="font-opt-row">${fonts.map((f) => `<button class="font-row ${store.fontFamily === f.id ? "on" : ""}" data-fontfamily-set="${f.id}" style="font-family:${f.stack}"><span>${f.label}</span><span class="sample">${f.sample}</span>${store.fontFamily === f.id ? "<span>✓</span>" : ""}</button>`).join("")}</div>
    </div>
    <div class="set-card">
      <h3>Ukuran huruf</h3>
      <div class="seg seg3">
        <button data-font-set="kecil" class="${store.fontScale === "kecil" ? "on" : ""}">Kecil</button>
        <button data-font-set="sedang" class="${store.fontScale === "sedang" ? "on" : ""}">Sedang</button>
        <button data-font-set="besar" class="${store.fontScale === "besar" ? "on" : ""}">Besar</button>
      </div>
    </div>
    <div class="set-card">
      <h3>Wallpaper chat</h3><div class="desc">Latar layar chat untuk semua ruang. Pilih wallpaper bawaan atau foto dari galeri. Wallpaper khusus per ruang bisa diatur dari menu ruang (⋯).</div>
      ${store.wallpaperGlobal ? `<div class="wp-prev" style="background-image:${wallpaperCssValue(store.wallpaperGlobal)}"></div>` : ""}
      <div class="wp-grid">
        <button class="wp-opt ${!store.wallpaperGlobal ? "on" : ""}" data-wp-builtin=""><span class="wp-swatch" style="background:var(--chat-bg)"></span>Bawaan tema</button>
        ${WALLPAPER_BUILTINS.map((w) => `<button class="wp-opt ${store.wallpaperGlobal === "css:" + w.css ? "on" : ""}" data-wp-builtin="${esc(w.css)}"><span class="wp-swatch" style="background:${w.css}"></span>${w.label}</button>`).join("")}
      </div>
      <div class="btn-row" style="margin-top:10px"><button class="btn ghost" id="btn-wallpaper-global">${icon("image", store.theme)} Foto dari galeri</button>
      ${store.wallpaperGlobal ? `<button class="btn ghost" id="btn-wallpaper-global-del">Kembalikan ke bawaan</button>` : ""}</div>
    </div>
    <div class="set-card">
      <h3>Ubah Icon</h3><div class="desc">Ganti ikon NexoraTalk di layar utama HP. Ikon baru biasanya muncul setelah beberapa saat.</div>
      <div class="icon-grid">${APP_ICONS.map((i) => `<button class="icon-opt ${store.appIcon === i.id ? "on" : ""}" data-app-icon="${i.id}"><img src="${i.img}" alt="" />${i.label}</button>`).join("")}</div>
    </div>`;
  }

  if (settingsPage === "keamanan") {
    return `
    <div class="set-card">
      <h3>Kunci aplikasi</h3>
      <div class="desc">Minta PIN tiap membuka NexoraTalk (terkunci lagi setelah ditinggal 30 detik).</div>
      <div class="set-row"><div class="lbl">Kunci dengan PIN</div><button class="switch ${store.pinHash ? "on" : ""}" id="sw-pin"></button></div>
      <div class="set-row"><div class="lbl">Kunci sidik jari<small>Buka NexoraTalk dengan sidik jari. PIN tetap bisa dipakai sebagai cadangan.</small></div><button class="switch ${store.biometric ? "on" : ""}" id="sw-biometric"></button></div>
    </div>`;
  }

  if (settingsPage === "notifikasi") {
    return `
    <div class="set-card">
      <h3>Notifikasi</h3>
      <div class="desc">Notifikasi muncul tiap ada balasan, walau aplikasi ditutup. Bisukan ruang tertentu dengan menahan ruang di tab Chat.</div>
      <div class="set-row"><div class="lbl">Notifikasi pesan baru</div><button class="switch ${store.notif.enabled ? "on" : ""}" data-notif="enabled"></button></div>
      <div class="set-row"><div class="lbl">Hanya kalau aku di-tag (@nama / @all)<small>Filter tag berlaku untuk bunyi &amp; tanda di dalam aplikasi</small></div><button class="switch ${store.notif.tagOnly ? "on" : ""}" data-notif="tagOnly"></button></div>
      <div class="set-row"><div class="lbl">Kabar saat video tayang (Dashboard)</div><button class="switch ${store.notif.tayang ? "on" : ""}" data-notif="tayang"></button></div>
      <div class="btn-row" style="margin-top:8px"><button class="btn ghost" id="btn-notif-test">Uji notifikasi</button></div>
    </div>
    <div class="set-card">
      <h3>Pesan terjadwal</h3>
      <div class="desc">Kirim pesan otomatis di jam tertentu, mis. "Absen" tiap hari 07.00. Terkirim selama aplikasi berjalan di HP ini.</div>
      ${schedList || `<div class="note">Belum ada pesan terjadwal.</div>`}
      <button class="btn block" id="btn-sched-add" style="margin-top:8px">＋ Tambah pesan terjadwal</button>
    </div>
    <div class="set-card">
      <h3>Jaga akun tetap hidup</h3>
      <div class="desc">Sesi tiap slot akun dicek &amp; disegarkan berkala (±5 menit) selama aplikasi berjalan, supaya akun tidak gampang dianggap keluar dan balasan tetap masuk. Sedikit lebih boros baterai. Android tetap bisa menghentikan aplikasi latar — aktifkan juga “Izinkan jalan di latar” di bawah agar paling awet.</div>
      <div class="set-row"><div class="lbl">Jaga slot tetap hidup<small>${(snapshot?.settings?.silentSyncIntervalMins ?? 10) <= 5 ? "Aktif · cek sesi ±5 menit" : "Mati · cek sesi santai"}</small></div><button class="switch ${(snapshot?.settings?.silentSyncIntervalMins ?? 10) <= 5 ? "on" : ""}" id="sw-keepalive"></button></div>
    </div>
    <div class="set-card">
      <h3>Hemat baterai</h3>
      <div class="desc">Kalau baterai di bawah 20% dan tidak dicas, cek pesan diperlambat (10 → 30 detik).</div>
      <div class="set-row"><div class="lbl">Hemat baterai otomatis</div><button class="switch ${store.batterySaver ? "on" : ""}" id="sw-battery"></button></div>
    </div>
    <div class="set-card">
      <h3>Izinkan jalan di latar</h3>
      <div class="desc">Supaya Android/MIUI tidak mematikan pengecekan pesan. Di POCO juga aktifkan Autostart dan set Penghemat baterai = Tanpa batasan.</div>
      <div class="btn-row"><button class="btn ghost" id="btn-bg-allow">Izinkan jalan di latar</button></div>
      <div class="btn-row" style="margin-top:8px"><button class="btn ghost" id="btn-app-info">Buka info aplikasi (Autostart, baterai)</button></div>
    </div>`;
  }

  if (settingsPage === "bahasa") {
    return `
    <div class="set-card">
      <h3>Bahasa</h3><div class="desc">Pilih bahasa aplikasi. Langsung berlaku tanpa pasang ulang.</div>
      <div class="lang-list">${LANGS.map((l) => `<button class="lang-row ${store.lang === l.id ? "on" : ""}" data-lang-set="${l.id}" data-no-i18n><span>${l.label}</span>${store.lang === l.id ? "<span>✓</span>" : ""}</button>`).join("")}</div>
    </div>`;
  }

  if (settingsPage === "shortcut") {
    const templates = snapshot?.promptTemplates ?? [];
    return `
    <div class="set-card">
      <h3>Shortcut Prompt</h3>
      <div class="desc">Templat prompt pintasan. Di chat, ketik <b>/</b> lalu pilih shortcut untuk menyisipkan isinya — berlaku di chat pribadi dan grup.</div>
      ${templates.length ? templates.map((t) => `
        <div class="set-row tpl-row">
          <div class="lbl"><span class="tpl-key">/${esc(t.shortcut)}</span> ${esc(t.title)}<small>${esc(t.content.replace(/\s+/g, " ").slice(0, 90))}</small></div>
          <button class="add-link" data-prompt-edit="${t.id}">Ubah</button>
          <button class="add-link" style="color:#e5484d" data-prompt-del="${t.id}">Hapus</button>
        </div>`).join("") : `<div class="note">Belum ada templat. Buat shortcut pertamamu, mis. /ringkas.</div>`}
      <button class="btn block" id="btn-prompt-add" style="margin-top:10px">＋ Shortcut baru</button>
    </div>`;
  }

  if (settingsPage === "agen") {
    const agents = snapshot?.externalAgents ?? [];
    return `
    <div class="set-card">
      <h3>Agen API &amp; CLI lokal</h3>
      <div class="desc">Tambahkan agen AI lain di samping Muse: API kompatibel OpenAI (OpenAI, DeepSeek, Ollama lokal, dll) atau CLI lokal. Agen muncul di Chat &amp; Kontak dan bisa ikut grup.</div>
      <div class="field"><label>Mulai dari preset</label>
      <div class="chip-row">
        <button class="tz-chip" data-agent-preset="openai">OpenAI</button>
        <button class="tz-chip" data-agent-preset="deepseek">DeepSeek</button>
        <button class="tz-chip" data-agent-preset="ollama">Ollama lokal</button>
        <button class="tz-chip" data-agent-preset="claude-cli">Claude CLI</button>
        <button class="tz-chip" data-agent-preset="codex-cli">Codex CLI</button>
      </div></div>
      ${agents.length ? agents.map((e) => `
        <div class="set-row tpl-row">
          <div class="lbl">${esc(e.name)}<small>${e.kind === "openai_api" ? `API · ${esc(e.model || "-")} · ${esc(e.baseUrl)}` : `CLI lokal · ${esc(e.command)} ${esc(e.args.join(" "))}`}</small></div>
          <button class="add-link" data-agent-chat="${e.id}">Chat</button>
          <button class="add-link" data-agent-edit="${e.id}">Ubah</button>
          <button class="add-link" style="color:#e5484d" data-agent-del="${e.id}">Hapus</button>
        </div>`).join("") : `<div class="note">Belum ada agen. Pilih preset di atas atau buat manual.</div>`}
      <button class="btn block" id="btn-agent-add" style="margin-top:10px">＋ Agen manual</button>
      <div class="hint" style="margin-top:8px">Kunci API tersimpan hanya di HP ini. Agen API butuh kunci dari penyedianya; Ollama lokal butuh server Ollama berjalan di jaringanmu.</div>
    </div>`;
  }

  if (settingsPage === "sinkron") {
    return renderSinkronPage();
  }

  return `
  <div class="set-card">
    <h3>Tentang NexoraTalk</h3>
    <div class="desc">Chat multi-akun Muse dalam satu ruang. Basis engine Nexora (fork multi-agent-account-manager, Apache-2.0). Kanal Muse bersifat tidak resmi dan bisa berubah sewaktu-waktu; fallback WebView tersedia lewat halaman login akun.</div>
    <div class="set-row"><div class="lbl">Versi aplikasi</div><span class="status-pill on">1.0.0</span></div>
    <div class="set-row"><div class="lbl">Pengembang</div><b>SoftGuNz &amp; HannaZu</b></div>
  </div>
  <div class="set-card">
    <h3>Cadangan &amp; pulihkan</h3>
    <div class="desc">Cadangan berisi chat, grup, jadwal, pengaturan, dan sesi akun — terenkripsi AES-256-GCM.</div>
    <div class="note">⚠️ Peringatan: kata sandi cadangan tidak bisa dipulihkan bila lupa. Simpan baik-baik.</div>
    <div class="btn-row"><button class="btn" id="btn-backup-create">Buat cadangan</button><button class="btn ghost" id="btn-backup-restore">Pulihkan cadangan</button></div>
  </div>
  <div class="set-card">
    <h3>Komunitas &amp; tautan</h3>
    <div class="btn-row"><button class="btn ghost" data-ext="https://t.me/+266Q0t8zab04OTVl">Grup Telegram</button><button class="btn ghost" data-ext="https://github.com/Nexora-Yk/nexora">GitHub</button></div>
    <div class="btn-row" style="margin-top:8px"><button class="btn ghost" data-ext="https://lynk.id/nexorapaper">Toko Lynk.id</button><button class="btn ghost" data-ext="https://www.instagram.com/nexorapaper">Instagram @nexorapaper</button></div>
    <div class="note" style="margin-top:10px">Lisensi: NexoraTalk dibangun di atas multi-agent-account-manager (Apache License 2.0). Teks lisensi lengkap tersedia di repositori GitHub.</div>
  </div>
  <div class="note" style="text-align:center">NexoraTalk versi 1.0.0<br><span style="font-weight:700">Dikembangkan oleh SoftGuNz &amp; HannaZu</span></div>`;
}

// ---------- halaman Sinkronisasi (replika panel Nexora) ----------
function syncAccountKeys(): string[] {
  return museAccounts().map((a) => `muse:${a.uuid}`);
}
function initSyncForm() {
  if (!syncForm.keysInit) {
    syncForm.selectedKeys = new Set(syncAccountKeys());
    syncForm.keysInit = true;
  }
  const wd = snapshot?.settings?.webdav;
  if (wd && !syncForm.wdInit) {
    syncForm.wdUrl = wd.url ?? "";
    syncForm.wdUser = wd.username ?? "";
    syncForm.wdPass = wd.password ?? "";
    syncForm.wdFile = wd.filename || "maam-sync.maam";
    syncForm.wdSyncPass = wd.syncPassphrase ?? "";
    syncForm.autoEnabled = !!wd.autoSyncEnabled;
    syncForm.autoPull = !!wd.autoPullOnStartup;
    syncForm.autoProxy = !!wd.autoIncludeProxy;
    syncForm.autoInterval = wd.autoPushIntervalMins ?? 15;
    syncForm.wdInit = true;
  }
  if (!syncForm.relayUrl) syncForm.relayUrl = snapshot?.officialRelayUrl ?? "";
}
function renderSinkronPage(): string {
  initSyncForm();
  const accounts = museAccounts();
  const busy = syncForm.busy;
  const info = syncForm.shareInfo;
  const wd = snapshot?.settings?.webdav;
  const acctChecks = accounts.length ? accounts.map((a) => {
    const k = `muse:${a.uuid}`;
    return `<label class="check-row"><input type="checkbox" data-sync-acc="${k}" ${syncForm.selectedKeys.has(k) ? "checked" : ""} /> ${avatarHtml(a, a.alias, isOnline(a))} ${esc(a.alias)}</label>`;
  }).join("") : `<div class="note">Belum ada akun Muse untuk disinkronkan.</div>`;
  return `
  ${syncForm.err ? `<div class="note err-note">${esc(syncForm.err)}</div>` : ""}
  ${syncForm.msg ? `<div class="note ok-note">${esc(syncForm.msg)}</div>` : ""}
  <div class="set-card">
    <h3>Akun yang disertakan</h3>
    <div class="desc">Berlaku untuk kirim QR/LAN, unggah WebDAV, dan ekspor cadangan.</div>
    ${acctChecks}
    <label class="check-row" style="margin-top:8px"><input type="checkbox" id="sync-include-proxy" ${syncForm.includeProxy ? "checked" : ""} /> Sertakan pengaturan proxy</label>
  </div>
  <div class="set-card">
    <h3>Kode QR / LAN</h3>
    <div class="desc">Kirim akun ke perangkat lain lewat jaringan lokal yang sama, terenkripsi. Berbagi berakhir setelah ±3 menit atau 3 kali unduhan.</div>
    <label class="check-row"><input type="checkbox" id="sync-relay" ${syncForm.relay ? "checked" : ""} /> Pakai relay terenkripsi (lintas jaringan)</label>
    ${syncForm.relay ? `
    <div class="field" style="margin-top:8px"><label>URL relay</label><input type="text" id="sync-relay-url" placeholder="https://… (kosong = relay resmi)" value="${esc(syncForm.relayUrl)}" /></div>
    <div class="hint">Server relay hanya menerima teks sandi dan menghapusnya setelah diambil atau 3 menit. Kunci hanya ada di kode QR/string sinkronisasi.</div>`
    : `<div class="field" style="margin-top:8px"><label>Kode sinkronisasi (opsional)</label><input type="text" id="sync-share-pass" placeholder="Kosongkan untuk PIN acak 6 digit" value="${esc(syncForm.sharePass)}" maxlength="64" /></div>`}
    <div class="btn-row"><button class="btn" id="btn-sync-share">${busy === "share" ? "Memulai…" : info ? "Buat ulang kode" : syncForm.relay ? "Buat kode relay" : "Mulai berbagi"}</button></div>
    ${info ? `
    <div class="sync-qr-box">${info.qrSvg}</div>
    <div class="set-row"><div class="lbl">${info.mode === "relay" ? "Relay" : "Alamat jaringan lokal"}</div><b>${esc(info.address)}</b></div>
    <div class="set-row"><div class="lbl">${info.mode === "relay" ? "Enkripsi ujung-ke-ujung" : "Kode sinkronisasi"}</div><b>${esc(info.passphrase)}</b></div>
    <div class="set-row"><div class="lbl">Data disertakan</div><span>${info.accountCount} akun (${info.cookieAccountCount} dengan sesi)</span></div>
    <div class="btn-row" style="margin-top:8px"><button class="btn ghost" id="btn-sync-copy-uri">Salin string sinkronisasi</button><button class="btn ghost" id="btn-sync-stop">Berhenti berbagi</button></div>` : ""}
    <div class="field" style="margin-top:14px"><label>Terima dari perangkat lain</label>
    <div class="btn-row"><button class="btn" id="btn-sync-scan">${busy === "scan" ? "Memindai…" : `${icon("qr", store.theme)} Pindai kode QR`}</button></div>
    <input type="text" id="sync-pull-addr" placeholder="Alamat lokal atau tempel string maam-sync://" value="${esc(syncForm.pullAddr)}" style="margin-top:8px" />
    <input type="text" id="sync-pull-pass" placeholder="Kode sinkronisasi" value="${esc(syncForm.pullPass)}" style="margin-top:8px" /></div>
    <div class="btn-row"><button class="btn ghost" id="btn-sync-pull">${busy === "pull" ? "Mengunduh…" : "Unduh & gabungkan"}</button></div>
  </div>
  <div class="set-card">
    <h3>Sinkron WebDAV</h3>
    <div class="desc">Cadangan terenkripsi AES-256-GCM di server WebDAV milikmu (Nextcloud, Nutstore, NAS, dll). Frasa sandi sama di kedua perangkat.</div>
    <div class="field"><label>URL WebDAV</label><input type="text" id="wd-url" placeholder="https://dav.contoh.com/dav/" value="${esc(syncForm.wdUrl)}" /></div>
    <div class="field"><label>Nama pengguna</label><input type="text" id="wd-user" placeholder="email / username" value="${esc(syncForm.wdUser)}" /></div>
    <div class="field"><label>Kata sandi aplikasi</label><input type="password" id="wd-pass" value="${esc(syncForm.wdPass)}" autocomplete="off" /></div>
    <div class="field"><label>Nama file</label><input type="text" id="wd-file" value="${esc(syncForm.wdFile)}" /></div>
    <div class="btn-row"><button class="btn ghost" id="btn-wd-test">${busy === "wdtest" ? "Menguji…" : "Uji koneksi"}</button></div>
    <div class="field" style="margin-top:10px"><label>Frasa sandi enkripsi</label><input type="password" id="wd-sync-pass" placeholder="Min. 4 karakter, sama di kedua perangkat" value="${esc(syncForm.wdSyncPass)}" autocomplete="off" /></div>
    <div class="btn-row"><button class="btn" id="btn-wd-push">${busy === "wdpush" ? "Mengunggah…" : "Enkripsi & unggah"}</button><button class="btn ghost" id="btn-wd-pull">${busy === "wdpull" ? "Mengunduh…" : "Unduh & gabungkan"}</button></div>
    <div class="field" style="margin-top:12px"><label>Sinkron otomatis</label>
    <label class="check-row"><input type="checkbox" id="wd-auto-enabled" ${syncForm.autoEnabled ? "checked" : ""} /> Unggah perubahan di latar belakang</label>
    <label class="check-row"><input type="checkbox" id="wd-auto-pull" ${syncForm.autoPull ? "checked" : ""} /> Unduh & gabungkan saat aplikasi dibuka</label>
    <label class="check-row"><input type="checkbox" id="wd-auto-proxy" ${syncForm.autoProxy ? "checked" : ""} /> Sertakan proxy</label>
    <div class="chip-row" style="margin-top:8px">${[5, 15, 30, 60].map((mi) => `<button class="tz-chip ${syncForm.autoInterval === mi ? "on" : ""}" data-wd-interval="${mi}">Tiap ${mi} mnt</button>`).join("")}</div>
    <div class="btn-row" style="margin-top:8px"><button class="btn ghost" id="btn-wd-auto-save">${busy === "wdauto" ? "Menyimpan…" : "Simpan sinkron otomatis"}</button></div>
    ${wd?.lastSyncStatus ? `<div class="hint" style="margin-top:8px">Sinkron terakhir: ${esc(wd.lastSyncStatus)}${wd.lastSyncAtMs ? ` (${esc(new Date(wd.lastSyncAtMs).toLocaleString("id-ID"))})` : ""}</div>` : ""}
    </div>
  </div>
  <div class="set-card">
    <h3>Cadangan terenkripsi (.maam)</h3>
    <div class="desc">Berkas cadangan terenkripsi AES-256-GCM berisi akun & sesi. Bisa dipindah manual antarperangkat dan kompatibel dengan Nexora.</div>
    <div class="field"><label>Frasa sandi ekspor</label><input type="password" id="sync-export-pass" placeholder="Min. 4 karakter" value="${esc(syncForm.exportPass)}" autocomplete="off" /></div>
    <div class="btn-row"><button class="btn" id="btn-sync-export">${busy === "export" ? "Mengekspor…" : "Ekspor cadangan"}</button></div>
    ${syncForm.exportRes ? `
    <div class="hint" style="margin-top:8px">${syncForm.exportRes.accountCount} akun terenkripsi (${syncForm.exportRes.cookieAccountCount} dengan sesi).</div>
    <div class="btn-row" style="margin-top:8px"><button class="btn ghost" id="btn-sync-download">Simpan file .maam</button><button class="btn ghost" id="btn-sync-copy-bundle">Salin data terenkripsi</button></div>` : ""}
    <div class="field" style="margin-top:14px"><label>Impor cadangan</label>
    <input type="file" id="sync-import-file" accept=".maam,.json,application/json,text/plain" />
    ${syncForm.importName ? `<div class="hint">File dimuat: ${esc(syncForm.importName)}</div>` : ""}
    <textarea id="sync-import-json" placeholder="Atau tempel isi cadangan .maam di sini" rows="3" style="margin-top:8px">${esc(syncForm.importJson)}</textarea>
    <input type="password" id="sync-import-pass" placeholder="Frasa sandi cadangan" value="${esc(syncForm.importPass)}" autocomplete="off" style="margin-top:8px" /></div>
    <div class="btn-row"><button class="btn" id="btn-sync-import">${busy === "import" ? "Mengimpor…" : "Dekripsi & impor"}</button></div>
  </div>`;
}
function syncSummaryText(s: ImportSyncBundleResponse["summary"]): string {
  return `Sinkron selesai: ${s.addedAccounts} akun baru, ${s.updatedAccounts} diperbarui, ${s.importedCookieAccounts} sesi masuk${s.skippedCookieAccounts ? `, ${s.skippedCookieAccounts} sesi dilewati` : ""}, ${s.mergedGroups} grup & ${s.mergedExternalAgents} agen digabungkan.`;
}
function bindSinkron() {
  const setBusy = (b: string) => { syncForm.busy = b; syncForm.err = ""; render(); };
  const done = (msg: string) => { syncForm.busy = ""; syncForm.msg = msg; render(); };
  const fail = (msg: string) => { syncForm.busy = ""; syncForm.err = msg; render(); };
  document.querySelectorAll<HTMLInputElement>("[data-sync-acc]").forEach((el) => el.addEventListener("change", () => {
    const k = el.dataset.syncAcc as string;
    if (el.checked) syncForm.selectedKeys.add(k); else syncForm.selectedKeys.delete(k);
  }));
  $("#sync-include-proxy")?.addEventListener("change", (e) => { syncForm.includeProxy = (e.target as HTMLInputElement).checked; });
  $("#sync-relay")?.addEventListener("change", (e) => { syncForm.relay = (e.target as HTMLInputElement).checked; render(); });
  $("#sync-relay-url")?.addEventListener("input", (e) => { syncForm.relayUrl = (e.target as HTMLInputElement).value; });
  $("#sync-share-pass")?.addEventListener("input", (e) => { syncForm.sharePass = (e.target as HTMLInputElement).value; });
  $("#btn-sync-share")?.addEventListener("click", async () => {
    if (museAccounts().length && syncForm.selectedKeys.size === 0) { fail("Pilih minimal satu akun untuk disinkronkan."); return; }
    setBusy("share");
    const info = syncForm.relay
      ? await call<LanSyncShareInfo>("start_relay_sync_share", { relayUrl: syncForm.relayUrl.trim() || null, includeProxy: syncForm.includeProxy, accountKeys: [...syncForm.selectedKeys] })
      : await call<LanSyncShareInfo>("start_lan_sync_share", { passphrase: syncForm.sharePass.trim() || null, includeProxy: syncForm.includeProxy, accountKeys: [...syncForm.selectedKeys] });
    if (info) { syncForm.shareInfo = info; done("Kode sinkronisasi dibuat. Pindai dari perangkat lain dalam ±3 menit."); }
    else fail("Gagal memulai berbagi. Periksa koneksi Wi-Fi lalu coba lagi.");
  });
  $("#btn-sync-stop")?.addEventListener("click", async () => { await call("stop_lan_sync_share"); syncForm.shareInfo = null; done("Berbagi dihentikan."); });
  $("#btn-sync-copy-uri")?.addEventListener("click", async () => {
    if (!syncForm.shareInfo) return;
    try { await navigator.clipboard.writeText(syncForm.shareInfo.syncUri); toast(T("String sinkronisasi disalin.")); }
    catch { toast(T("Gagal menyalin. Masukkan alamat & kode manual.")); }
  });
  const applyPullResult = (res: ImportSyncBundleResponse | null) => {
    if (res) { snapshot = res.snapshot; onSnapshot(); done(syncSummaryText(res.summary)); }
    else fail("Unduhan gagal. Periksa alamat, kode, dan jaringan yang sama.");
  };
  $("#btn-sync-scan")?.addEventListener("click", async () => {
    setBusy("scan");
    const scanned = await call<ScanQrResult>("scan_sync_qr_code");
    if (!scanned || scanned.cancelled) { syncForm.busy = ""; render(); return; }
    const raw = (scanned.content || "").trim();
    if (!raw) { fail("Kode QR ini tidak berisi data sinkronisasi."); return; }
    let addr = raw; let pass = syncForm.pullPass.trim();
    const hashIdx = raw.indexOf("#");
    if (hashIdx > 0) {
      addr = raw.slice(0, hashIdx).trim();
      const frag = raw.slice(hashIdx + 1).trim();
      if (frag) { try { pass = decodeURIComponent(frag); } catch { pass = frag; } }
    }
    syncForm.pullAddr = addr;
    if (pass) syncForm.pullPass = pass;
    if (!pass) { done("Alamat sinkronisasi ditemukan. Masukkan kode lalu pilih Unduh & gabungkan."); return; }
    setBusy("pull");
    applyPullResult(await call<ImportSyncBundleResponse>("pull_lan_sync_share", { address: addr, passphrase: pass, includeProxy: syncForm.includeProxy }));
  });
  $("#sync-pull-addr")?.addEventListener("input", (e) => {
    const el = e.target as HTMLInputElement;
    const val = el.value;
    const hashIdx = val.indexOf("#");
    if (val.trim().startsWith("maam-sync://") && hashIdx > 0) {
      const frag = val.slice(hashIdx + 1).trim();
      if (frag) {
        try {
          syncForm.pullAddr = val.slice(0, hashIdx).trim();
          syncForm.pullPass = decodeURIComponent(frag);
          el.value = syncForm.pullAddr;
          const passEl = $("#sync-pull-pass") as HTMLInputElement | null;
          if (passEl) passEl.value = syncForm.pullPass;
          return;
        } catch { /* abaikan */ }
      }
    }
    syncForm.pullAddr = val;
  });
  $("#sync-pull-pass")?.addEventListener("input", (e) => { syncForm.pullPass = (e.target as HTMLInputElement).value; });
  $("#btn-sync-pull")?.addEventListener("click", async () => {
    if (!syncForm.pullAddr.trim()) { fail("Masukkan alamat atau tempel string sinkronisasi dulu."); return; }
    setBusy("pull");
    applyPullResult(await call<ImportSyncBundleResponse>("pull_lan_sync_share", { address: syncForm.pullAddr.trim(), passphrase: syncForm.pullPass.trim(), includeProxy: syncForm.includeProxy }));
  });
  const wdFields = () => ({
    url: syncForm.wdUrl.trim(),
    username: syncForm.wdUser.trim(),
    password: syncForm.wdPass,
    filename: syncForm.wdFile.trim() || null,
  });
  $("#wd-url")?.addEventListener("input", (e) => { syncForm.wdUrl = (e.target as HTMLInputElement).value; });
  $("#wd-user")?.addEventListener("input", (e) => { syncForm.wdUser = (e.target as HTMLInputElement).value; });
  $("#wd-pass")?.addEventListener("input", (e) => { syncForm.wdPass = (e.target as HTMLInputElement).value; });
  $("#wd-file")?.addEventListener("input", (e) => { syncForm.wdFile = (e.target as HTMLInputElement).value; });
  $("#wd-sync-pass")?.addEventListener("input", (e) => { syncForm.wdSyncPass = (e.target as HTMLInputElement).value; });
  $("#btn-wd-test")?.addEventListener("click", async () => {
    setBusy("wdtest");
    const res = await call<WebDavTestResult>("test_webdav_sync", wdFields());
    if (res) done(res.message); else fail("Uji koneksi WebDAV gagal. Periksa URL & kredensial.");
  });
  $("#btn-wd-push")?.addEventListener("click", async () => {
    if (museAccounts().length && syncForm.selectedKeys.size === 0) { fail("Pilih minimal satu akun untuk disinkronkan."); return; }
    if (syncForm.wdSyncPass.length < 4) { fail("Frasa sandi enkripsi minimal 4 karakter."); return; }
    setBusy("wdpush");
    const res = await call<WebDavPushResult>("push_webdav_sync", { ...wdFields(), passphrase: syncForm.wdSyncPass, includeProxy: syncForm.includeProxy, accountKeys: [...syncForm.selectedKeys] });
    if (res) done(`Data terenkripsi diunggah ke WebDAV: ${res.accountCount} akun (${res.cookieAccountCount} dengan sesi), ±${Math.max(1, Math.round(res.sizeBytes / 1024))} KB.`);
    else fail("Unggahan WebDAV gagal. Periksa koneksi & frasa sandi.");
  });
  $("#btn-wd-pull")?.addEventListener("click", async () => {
    if (syncForm.wdSyncPass.length < 4) { fail("Frasa sandi enkripsi minimal 4 karakter."); return; }
    setBusy("wdpull");
    applyPullResult(await call<ImportSyncBundleResponse>("pull_webdav_sync", { ...wdFields(), passphrase: syncForm.wdSyncPass, includeProxy: syncForm.includeProxy }));
  });
  $("#wd-auto-enabled")?.addEventListener("change", (e) => { syncForm.autoEnabled = (e.target as HTMLInputElement).checked; });
  $("#wd-auto-pull")?.addEventListener("change", (e) => { syncForm.autoPull = (e.target as HTMLInputElement).checked; });
  $("#wd-auto-proxy")?.addEventListener("change", (e) => { syncForm.autoProxy = (e.target as HTMLInputElement).checked; });
  document.querySelectorAll<HTMLElement>("[data-wd-interval]").forEach((el) => el.addEventListener("click", () => { syncForm.autoInterval = Number(el.dataset.wdInterval) || 15; render(); }));
  $("#btn-wd-auto-save")?.addEventListener("click", async () => {
    setBusy("wdauto");
    const ok = await call("update_webdav_auto_sync", {
      ...wdFields(),
      syncPassphrase: syncForm.wdSyncPass,
      autoSyncEnabled: syncForm.autoEnabled,
      autoPullOnStartup: syncForm.autoPull,
      autoPushIntervalMins: syncForm.autoInterval,
      autoIncludeProxy: syncForm.autoProxy,
    });
    if (ok) done("Pengaturan sinkron otomatis tersimpan."); else fail("Gagal menyimpan sinkron otomatis.");
  });
  $("#sync-export-pass")?.addEventListener("input", (e) => { syncForm.exportPass = (e.target as HTMLInputElement).value; });
  $("#btn-sync-export")?.addEventListener("click", async () => {
    if (museAccounts().length && syncForm.selectedKeys.size === 0) { fail("Pilih minimal satu akun untuk disinkronkan."); return; }
    if (syncForm.exportPass.length < 4) { fail("Frasa sandi ekspor minimal 4 karakter."); return; }
    setBusy("export");
    const res = await call<ExportSyncBundleResponse>("export_sync_bundle", { passphrase: syncForm.exportPass, includeProxy: syncForm.includeProxy, accountKeys: [...syncForm.selectedKeys] });
    if (res) { syncForm.exportRes = res; done("Cadangan terenkripsi dibuat. Simpan file-nya atau salin datanya."); }
    else fail("Ekspor gagal. Coba lagi ya.");
  });
  $("#btn-sync-download")?.addEventListener("click", () => {
    const res = syncForm.exportRes;
    if (!res) return;
    const blob = new Blob([res.bundleJson], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = res.filename;
    document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  $("#btn-sync-copy-bundle")?.addEventListener("click", async () => {
    if (!syncForm.exportRes) return;
    try { await navigator.clipboard.writeText(syncForm.exportRes.bundleJson); toast(T("Cadangan terenkripsi disalin.")); }
    catch { toast(T("Gagal menyalin. Simpan file .maam saja.")); }
  });
  $("#sync-import-file")?.addEventListener("change", (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    syncForm.importName = f.name;
    void f.text().then((txt) => { syncForm.importJson = txt; render(); }).catch(() => fail("File cadangan tidak bisa dibaca."));
  });
  $("#sync-import-json")?.addEventListener("input", (e) => { syncForm.importJson = (e.target as HTMLTextAreaElement).value; });
  $("#sync-import-pass")?.addEventListener("input", (e) => { syncForm.importPass = (e.target as HTMLInputElement).value; });
  $("#btn-sync-import")?.addEventListener("click", async () => {
    if (!syncForm.importJson.trim()) { fail("Pilih file cadangan atau tempel isinya dulu."); return; }
    setBusy("import");
    applyPullResult(await call<ImportSyncBundleResponse>("import_sync_bundle", { bundleJson: syncForm.importJson, passphrase: syncForm.importPass, includeProxy: syncForm.includeProxy }));
  });
}
function bindShortcutAgen() {
  $("#btn-prompt-add")?.addEventListener("click", () => { promptForm.shortcut = ""; promptForm.title = ""; promptForm.content = ""; modal = { kind: "promptEditor", id: null }; render(); });
  document.querySelectorAll<HTMLElement>("[data-prompt-edit]").forEach((el) => el.addEventListener("click", () => {
    const t = (snapshot?.promptTemplates ?? []).find((x) => x.id === el.dataset.promptEdit);
    if (t) { promptForm.shortcut = t.shortcut; promptForm.title = t.title; promptForm.content = t.content; }
    modal = { kind: "promptEditor", id: el.dataset.promptEdit as string };
    render();
  }));
  document.querySelectorAll<HTMLElement>("[data-prompt-del]").forEach((el) => el.addEventListener("click", () => {
    modal = { kind: "confirm", title: "Hapus shortcut?", body: "Templat shortcut ini akan dihapus.", action: "del-prompt", payload: el.dataset.promptDel };
    render();
  }));
  const presets: Record<string, Partial<typeof agentForm>> = {
    openai: { kind: "openai_api", name: "OpenAI", baseUrl: "https://api.openai.com/v1", model: "gpt-4o", apiKey: "" },
    deepseek: { kind: "openai_api", name: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat", apiKey: "" },
    ollama: { kind: "openai_api", name: "Ollama lokal", baseUrl: "http://127.0.0.1:11434/v1", model: "qwen2.5:14b", apiKey: "" },
    "claude-cli": { kind: "local_cli", name: "Claude CLI", command: "claude", args: "-p" },
    "codex-cli": { kind: "local_cli", name: "Codex CLI", command: "codex", args: "exec" },
  };
  document.querySelectorAll<HTMLElement>("[data-agent-preset]").forEach((el) => el.addEventListener("click", () => {
    const p = presets[el.dataset.agentPreset as string];
    Object.assign(agentForm, { kind: "openai_api", name: "", baseUrl: "", apiKey: "", model: "", command: "", args: "", workdir: "" }, p);
    modal = { kind: "agentEditor", id: null };
    render();
  }));
  $("#btn-agent-add")?.addEventListener("click", () => {
    Object.assign(agentForm, { kind: "openai_api", name: "", baseUrl: "", apiKey: "", model: "", command: "", args: "", workdir: "" });
    modal = { kind: "agentEditor", id: null };
    render();
  });
  document.querySelectorAll<HTMLElement>("[data-agent-edit]").forEach((el) => el.addEventListener("click", () => {
    const rec = (snapshot?.externalAgents ?? []).find((e) => e.id === el.dataset.agentEdit);
    if (rec) {
      agentForm.kind = rec.kind; agentForm.name = rec.name; agentForm.baseUrl = rec.baseUrl;
      agentForm.apiKey = rec.apiKey; agentForm.model = rec.model; agentForm.command = rec.command;
      agentForm.args = rec.args.join(" "); agentForm.workdir = rec.workdir ?? "";
    }
    modal = { kind: "agentEditor", id: el.dataset.agentEdit as string };
    render();
  }));
  document.querySelectorAll<HTMLElement>("[data-agent-del]").forEach((el) => el.addEventListener("click", () => {
    modal = { kind: "confirm", title: "Hapus agen?", body: "Agen ini dihapus dari NexoraTalk. Riwayat chatnya ikut terhapus dari tampilan.", action: "del-agent", payload: el.dataset.agentDel };
    render();
  }));
  document.querySelectorAll<HTMLElement>("[data-agent-chat]").forEach((el) => el.addEventListener("click", () => {
    openRoom({ kind: "direct", uuid: el.dataset.agentChat as string });
  }));
}

function bindSettings() {
  document.querySelectorAll<HTMLElement>("[data-settings-page]").forEach((el) => el.addEventListener("click", () => {
    settingsPage = el.dataset.settingsPage as SettingsPage;
    render();
  }));
  if (settingsPage === "sinkron") bindSinkron();
  if (settingsPage === "shortcut" || settingsPage === "agen") bindShortcutAgen();
  const pickOwnerPhoto = () => pickPhoto((dataUrl) => { store.ownerPhoto = dataUrl; saveStore(); toast(T("Foto profil diganti.")); render(); });
  $("#btn-owner-photo")?.addEventListener("click", pickOwnerPhoto);
  $("#btn-owner-photo2")?.addEventListener("click", pickOwnerPhoto);
  $("#btn-owner-photo-del")?.addEventListener("click", () => { store.ownerPhoto = null; saveStore(); toast(T("Foto profil dihapus.")); render(); });
  $("#owner-name-input")?.addEventListener("input", (e) => { ownerNameDraft = (e.target as HTMLInputElement).value; });
  $("#btn-owner-save")?.addEventListener("click", () => {
    const v = ($("#owner-name-input") as HTMLInputElement | null)?.value.trim();
    if (v) { store.ownerName = v; saveStore(); toast("Nama disimpan."); }
    ownerNameDraft = null; render();
  });
  document.querySelectorAll<HTMLElement>("[data-status-preset]").forEach((el) => el.addEventListener("click", () => {
    const kind = el.dataset.statusPreset as LocalStore["ownerStatusKind"];
    store.ownerStatusKind = kind;
    store.ownerStatus = kind === "online" ? "Online" : kind === "sibuk" ? "Sibuk" : "Tidur";
    ownerStatusDraft = null;
    saveStore(); render();
  }));
  $("#owner-status-input")?.addEventListener("input", (e) => { ownerStatusDraft = (e.target as HTMLInputElement).value; });
  $("#btn-owner-status-save")?.addEventListener("click", () => {
    const v = ($("#owner-status-input") as HTMLInputElement | null)?.value.trim() ?? "";
    store.ownerStatus = v;
    const low = v.toLowerCase();
    store.ownerStatusKind = low === "online" ? "online" : low.startsWith("sibuk") ? "sibuk" : low.startsWith("tidur") ? "tidur" : v ? "custom" : "online";
    ownerStatusDraft = null;
    saveStore(); toast(T("Status disimpan.")); render();
  });
  $("#btn-owner-status-clear")?.addEventListener("click", () => {
    store.ownerStatus = ""; store.ownerStatusKind = "online"; ownerStatusDraft = null;
    saveStore(); render();
  });
  document.querySelectorAll<HTMLElement>("[data-fontfamily-set]").forEach((el) => el.addEventListener("click", () => {
    store.fontFamily = el.dataset.fontfamilySet as LocalStore["fontFamily"]; saveStore(); render();
  }));
  document.querySelectorAll<HTMLElement>("[data-app-icon]").forEach((el) => el.addEventListener("click", async () => {
    const id = el.dataset.appIcon as string;
    if (id === store.appIcon) return;
    const res = await call<{ iconId: string }>("set_app_icon", { iconId: id });
    if (res) {
      store.appIcon = res.iconId; saveStore();
      toast(T("Ikon diganti. Ikon di layar utama berubah setelah beberapa saat."));
      render();
    }
  }));
  if (settingsPage === "tema" && !appIconLoaded && !loginGuardActive()) {
    appIconLoaded = true;
    void call<{ iconId: string }>("get_app_icon").then((res) => {
      if (res && res.iconId && res.iconId !== store.appIcon) { store.appIcon = res.iconId; saveStore(); render(); }
    });
  }
  document.querySelectorAll<HTMLElement>("[data-theme-set]").forEach((el) => el.addEventListener("click", () => { store.theme = el.dataset.themeSet as ThemeId; saveStore(); render(); }));
  document.querySelectorAll<HTMLElement>("[data-lang-set]").forEach((el) => el.addEventListener("click", () => { store.lang = el.dataset.langSet as LangId; saveStore(); render(); }));
  document.querySelectorAll<HTMLElement>("[data-font-set]").forEach((el) => el.addEventListener("click", () => {
    store.fontScale = el.dataset.fontSet as LocalStore["fontScale"];
    saveStore();
    // Simpan juga ke backend (set_ui_zoom) agar ukuran persisten di
    // penyimpanan aplikasi, bukan hanya localStorage WebView.
    void call("set_ui_zoom", { zoomPercent: fontZoomPercent(), persist: true });
    render();
  }));
  $("#btn-wallpaper-global")?.addEventListener("click", () => { void pickWallpaper("global"); });
  $("#btn-wallpaper-global-del")?.addEventListener("click", () => { if (setWallpaper("global", null)) { toast(T("Wallpaper dikembalikan ke bawaan.")); render(); } });
  document.querySelectorAll<HTMLElement>("[data-wp-builtin]").forEach((el) => el.addEventListener("click", () => {
    const css = el.dataset.wpBuiltin ?? "";
    if (setWallpaper("global", css ? `css:${css}` : null)) {
      toast(css ? T("Wallpaper dipasang.") : T("Wallpaper dikembalikan ke bawaan."));
      render();
    }
  }));
  $("#sw-biometric")?.addEventListener("click", async () => {
    if (!store.biometric) {
      if (!store.pinHash) { toast(T("Aktifkan PIN dulu untuk memakai sidik jari.")); return; }
      const avail = await call<boolean>("biometric_available");
      if (!avail) { toast(T("Sidik jari tidak tersedia di perangkat ini.")); return; }
      const ok = await call<boolean>("authenticate_biometric");
      if (!ok) { toast(T("Verifikasi sidik jari gagal. Coba lagi atau pakai PIN.")); return; }
      store.biometric = true;
    } else {
      store.biometric = false;
    }
    saveStore(); render();
  });
  $("#btn-backup-create")?.addEventListener("click", () => { modal = { kind: "backupCreate" }; render(); });
  $("#btn-check-ip")?.addEventListener("click", () => { void refreshExitIp(); });
  $("#btn-vpn-refresh")?.addEventListener("click", () => { void refreshVpnStatus(); });
  $("#btn-vpn-settings")?.addEventListener("click", () => { void call("open_vpn_settings"); });
  document.querySelectorAll<HTMLElement>("[data-vpn-open]").forEach((el) => el.addEventListener("click", () => { void call("open_vpn_app", { packageName: el.dataset.vpnOpen }); }));
  $("#btn-backup-restore")?.addEventListener("click", () => { modal = { kind: "backupRestore" }; render(); });
  document.querySelectorAll<HTMLElement>("[data-palette]").forEach((el) => el.addEventListener("click", () => {
    const [kind, v] = (el.dataset.palette as string).split("|");
    if (kind === "accent") store.accent = v; else if (kind === "bubble") store.bubbleMine = v; else store.chatBg = v;
    saveStore(); render();
  }));
  $("#btn-reset-putih")?.addEventListener("click", () => { store.theme = "pixel"; store.accent = "auto"; store.bubbleMine = "auto"; store.chatBg = "auto"; saveStore(); render(); });
  document.querySelectorAll<HTMLElement>("[data-token-acc]").forEach((el) => el.addEventListener("click", () => { store.tokenAccountKey = el.dataset.tokenAcc as string; saveStore(); render(); }));
  $("#token-input")?.addEventListener("input", (e) => { tokenDraft = (e.target as HTMLTextAreaElement).value; });
  $("#btn-token-save")?.addEventListener("click", async () => {
    const accounts = museAccounts();
    const key = store.tokenAccountKey && accounts.some((a) => keyOf(a) === store.tokenAccountKey) ? store.tokenAccountKey : (accounts[0] ? keyOf(accounts[0]) : null);
    if (!key) return;
    const uuid = key.split(":")[1];
    const raw = tokenDraft.trim();
    if (!raw) { tokenMsg = "Tempel token/cookie dulu ya."; render(); return; }
    tokenMsg = "Menyimpan & memeriksa…"; render();
    const ok = await call("import_account_cookies", { providerId: "muse", uuid, rawCookies: raw });
    if (ok) {
      await call("trigger_quota_sync");
      const acc = accountByUuid(uuid);
      tokenMsg = acc?.authState === "authenticated" ? `Berhasil — ${acc.alias} sudah login${acc.quotaText ? ` · ${acc.quotaText}` : ""}.` : "Token tersimpan, tapi sesi belum terdeteksi login. Coba buka halaman login akun.";
      tokenDraft = "";
    } else tokenMsg = "Gagal menyimpan token. Periksa formatnya lalu coba lagi.";
    render();
  });
  $("#btn-token-del")?.addEventListener("click", () => {
    const accounts = museAccounts();
    const key = store.tokenAccountKey && accounts.some((a) => keyOf(a) === store.tokenAccountKey) ? store.tokenAccountKey : (accounts[0] ? keyOf(accounts[0]) : null);
    if (!key) return;
    modal = { kind: "confirm", title: "Hapus token?", body: "Sesi login akun ini akan dibersihkan dari HP ini. Akunnya tetap ada, tinggal login ulang.", action: "del-token", payload: key.split(":")[1] };
    render();
  });
  document.querySelectorAll<HTMLElement>("[data-notif]").forEach((el) => el.addEventListener("click", async () => {
    const k = el.dataset.notif as keyof LocalStore["notif"];
    store.notif[k] = !store.notif[k];
    saveStore();
    if (k === "enabled") {
      const s = snapshot?.settings;
      await call("update_app_settings", {
        minimizeToTray: s?.minimizeToTray ?? false,
        globalShortcut: s?.globalShortcut ?? "",
        autoApprove: s?.autoApprove ?? false,
        isolateSameProxyKeepAlive: s?.isolateSameProxyKeepAlive ?? false,
        silentSyncIntervalMins: s?.silentSyncIntervalMins ?? 10,
        replyNotificationEnabled: store.notif.enabled,
        replySoundEnabled: store.notif.enabled,
      });
    }
    render();
  }));
  $("#btn-notif-test")?.addEventListener("click", async () => { await call("test_reply_notification", { enablePopup: true, enableSound: true }); });
  $("#sw-keepalive")?.addEventListener("click", async () => {
    const s = snapshot?.settings;
    const on = (s?.silentSyncIntervalMins ?? 10) <= 5;
    const ok = await call("update_app_settings", {
      minimizeToTray: s?.minimizeToTray ?? false,
      globalShortcut: s?.globalShortcut ?? "",
      autoApprove: s?.autoApprove ?? false,
      isolateSameProxyKeepAlive: s?.isolateSameProxyKeepAlive ?? false,
      silentSyncIntervalMins: on ? 30 : 5,
      replyNotificationEnabled: store.notif.enabled,
      replySoundEnabled: store.notif.enabled,
    });
    if (ok) {
      toast(on ? T("Jaga akun tetap hidup dimatikan.") : T("Jaga akun tetap hidup aktif — sesi dicek ±5 menit."));
      if (!on) void call("trigger_quota_sync");
    }
    render();
  });
  $("#sw-pin")?.addEventListener("click", () => {
    if (store.pinHash) { modal = { kind: "confirm", title: "Matikan kunci PIN?", body: "NexoraTalk tidak akan meminta PIN lagi saat dibuka.", action: "pin-off" }; render(); }
    else { pinSetupStage = "new"; pinSetupFirst = ""; pinEntry = ""; pinErr = ""; modal = { kind: "pinSetup" }; render(); }
  });
  $("#btn-sched-add")?.addEventListener("click", () => {
    schedForm.text = "Absen"; schedForm.time = "07:00"; schedForm.days = [0, 1, 2, 3, 4, 5, 6];
    schedForm.groupId = snapshot?.groupChats[0]?.id ?? "";
    modal = { kind: "schedMsgEditor", id: null }; render();
  });
  document.querySelectorAll<HTMLElement>("[data-sched-edit]").forEach((el) => el.addEventListener("click", () => {
    const s = store.schedMsgs.find((x) => x.id === el.dataset.schedEdit);
    if (s) { schedForm.text = s.text; schedForm.time = s.time; schedForm.days = [...s.days]; schedForm.groupId = s.groupId; }
    modal = { kind: "schedMsgEditor", id: el.dataset.schedEdit as string }; render();
  }));
  document.querySelectorAll<HTMLElement>("[data-sched-del]").forEach((el) => el.addEventListener("click", () => {
    store.schedMsgs = store.schedMsgs.filter((x) => x.id !== el.dataset.schedDel);
    saveStore(); render();
  }));
  $("#sw-battery")?.addEventListener("click", async () => {
    store.batterySaver = !store.batterySaver;
    saveStore();
    const s = snapshot?.settings;
    await call("update_app_settings", {
      minimizeToTray: s?.minimizeToTray ?? false,
      globalShortcut: s?.globalShortcut ?? "",
      silentSyncIntervalMins: store.batterySaver ? 30 : 10,
      replyNotificationEnabled: store.notif.enabled,
    });
    render();
  });
  $("#btn-bg-allow")?.addEventListener("click", async () => {
    const already = await call<boolean>("request_battery_exemption");
    if (already === true) toast("NexoraTalk sudah diizinkan jalan di latar.");
    else if (already === false) toast("Ikuti dialog sistem untuk mengizinkan jalan di latar.");
    else { modal = { kind: "backgroundGuide" }; render(); }
  });
  $("#btn-app-info")?.addEventListener("click", async () => {
    const ok = await call("open_app_settings");
    if (ok === null) { modal = { kind: "backgroundGuide" }; render(); }
  });
  document.querySelectorAll<HTMLElement>("[data-ext]").forEach((el) => el.addEventListener("click", () => { void call("open_external_url", { url: el.dataset.ext }); }));
}

// ---------- modals ----------
function ctxMenuStyle(anchor: CtxAnchor, estHeight: number): string {
  const vv = window.visualViewport;
  const vw = vv ? vv.width : window.innerWidth;
  const vh = vv ? vv.height : window.innerHeight;
  const width = Math.min(248, vw - 16);
  const height = Math.min(estHeight, vh - 16);
  let left = anchor.mine ? anchor.right - width : anchor.left;
  left = Math.max(8, Math.min(left, vw - width - 8));
  let top = anchor.bottom + 8;
  if (top + height > vh - 8) top = anchor.top - height - 8;
  top = Math.max(8, Math.min(top, vh - height - 8));
  return `left:${Math.round(left)}px;top:${Math.round(top)}px;width:${Math.round(width)}px;max-height:${Math.round(height)}px`;
}
// Menu lampiran melayang menempel di atas tombol + composer (pola Muse):
// kartu kecil berikon garis berisi Kamera, Foto, Video, File.
function attachMenuStyle(anchor: CtxAnchor): string {
  const vv = window.visualViewport;
  const vw = vv ? vv.width : window.innerWidth;
  const vh = vv ? vv.height : window.innerHeight;
  const width = Math.min(216, vw - 16);
  const height = 4 * 47 + 14;
  let left = anchor.left;
  left = Math.max(8, Math.min(left, vw - width - 8));
  let top = anchor.top - height - 8;
  if (top < 8) top = anchor.bottom + 8;
  top = Math.max(8, Math.min(top, vh - height - 8));
  return `left:${Math.round(left)}px;top:${Math.round(top)}px;width:${Math.round(width)}px`;
}
function sheet(title: string, body: string): string {
  return `<div class="overlay" id="overlay"><div class="sheet"><div class="grip"></div><h3>${esc(title)}</h3>${body}</div></div>`;
}
function renderModal(): string {
  if (modal.kind === "none") return "";
  const m = modal;
  switch (m.kind) {
    case "addAccount": return sheet("Tambah akun Muse", `
      <div class="field"><label>Nama tampilan</label><input type="text" id="add-alias" placeholder="mis. Diorama Cerita" value="${esc(addForm.alias)}" /></div>
      <div class="field"><label>Proxy</label><input type="text" id="add-proxy" placeholder="mis. socks5://user:pass@host:1080" value="${esc(addForm.proxy)}" />
        <div class="hint">Otomatis — akun Muse memakai rute langsung Nexora; proxy hanya bila ingin rute khusus.</div></div>
      <div class="btn-row"><button class="btn ghost" id="btn-proxy-test">Tes &amp; cek IP</button></div>
      <div class="hint" id="proxy-result" style="margin:6px 0 10px">${esc(addForm.proxyMsg)}</div>
      <div class="field">
        <div class="hint">${vpnStatus === null ? "VPN di HP: belum dicek" : vpnStatus.vpnActive ? "VPN di HP: Aktif — rute VPN kadang membuat login macet" : "VPN di HP: Mati"}${exitIpInfo ? ` · IP keluar: ${esc(exitIpInfo.ip)}${exitIpInfo.city ? ` (${esc(exitIpInfo.city)}${exitIpInfo.country ? `, ${esc(exitIpInfo.country)}` : ""})` : ""}` : ""}</div>
        <div class="btn-row" style="margin-top:6px"><button class="btn ghost" id="add-vpn-panel">Panel VPN &amp; cek IP</button></div>
      </div>
      <div class="field"><label>Zona waktu</label><div class="chip-row">${TZ_CHIPS.map((t) => `<button class="tz-chip ${addForm.tz === t ? "on" : ""}" data-tz="${esc(t)}">${esc(t === "" ? "Otomatis" : (t.split("/")[1] ?? t).replace(/_/g, " "))}</button>`).join("")}</div></div>
      <div class="field"><label>Cookie / token sesi (opsional)</label><textarea id="add-cookies" placeholder="Tempel cookie sesi Muse dari browser yang sudah login…" style="font-family:monospace">${esc(addForm.cookies)}</textarea>
        <div class="hint">Bisa juga dikosongkan — login langsung di halaman berikutnya.</div></div>
      <div class="btn-row"><button class="btn" id="btn-add-save">Simpan akun</button><button class="btn ghost" data-close> Batal</button></div>`);
    case "createGroup": {
      const accounts = talkAccounts();
      return sheet("Buat grup", `
        <div class="field"><label>Nama grup</label><input type="text" id="group-name" placeholder="mis. Divisi 3" value="${esc(groupForm.name)}" /></div>
        <div class="field"><label>Anggota</label>${accounts.map((a) => `<label class="check-row"><input type="checkbox" data-group-member="${a.uuid}" ${groupForm.members.has(a.uuid) ? "checked" : ""} /> ${avatarHtml(a, a.alias, isOnline(a))} ${esc(a.alias)} <span class="sub">· ${isExternalAcc(a) ? esc(agentKindLabel(a)) : `Muse ${museIndex(a)}`}</span></label>`).join("")}</div>
        <div class="btn-row"><button class="btn" id="btn-group-save">Buat grup</button><button class="btn ghost" data-close>Batal</button></div>`);
    }
    case "memberDetail": {
      const a = accountByUuid(m.uuid);
      if (!a) return "";
      const ch = store.channels[keyOf(a)] ?? "";
      const slots = slotsOf(dateISO(new Date()), keyOf(a));
      const tayang = slots.filter((s) => s.status === "tayang").length;
      const ext = isExternalAcc(a);
      const statusLine = accountBusy(a) ? "Sedang bekerja…" : ext ? agentKindLabel(a) : a.authState === "authenticated" ? (isOnline(a) ? "Online" : `terakhir ${agoText(lastActivityOf(a))}`) : "Belum login";
      return sheet(a.alias, `
        <div class="profile-center">
          <button class="profile-photo-big" id="btn-member-photo" title="Ganti foto">${avatarHtml(a, a.alias, isOnline(a))}<span class="cam">${icon("camera", store.theme)}</span></button>
          <div class="pname">${esc(a.alias)}${accountBusy(a) ? ' <span class="busy-pill"><i></i>bekerja</span>' : ""}</div>
          <div class="pstatus">${ext ? "" : `Muse ${museIndex(a)} · `}${esc(statusLine)}</div>
        </div>
        <div class="btn-row" style="margin-top:10px"><button class="btn ghost" id="btn-member-photo2">${icon("camera", store.theme)} Ganti foto akun</button>
        ${store.accountPhotos[a.uuid] ? `<button class="btn ghost" id="btn-member-photo-sync">${icon("sync", store.theme)} Pakai foto akun</button>` : ""}</div>
        <div class="hint" style="margin:6px 0 10px">${store.accountPhotos[a.uuid] ? "Foto manual dari galeri sedang dipakai. Ketuk “Pakai foto akun” untuk kembali ke foto akun." : ext ? "Ketuk foto untuk memasang foto agen dari galeri." : "Foto mengikuti foto akun Muse. Ketuk foto untuk menggantinya dari galeri."}</div>
        ${ext ? (a.quotaPercent !== null ? `<div class="field"><label>Kuota ${a.quotaPercent}%</label><div class="quota-bar"><i style="width:${Math.min(100, a.quotaPercent)}%"></i></div><div class="hint">${esc([a.quotaDetail?.planLabel, a.quotaDetail?.planSubtext].filter(Boolean).join(" · ") || a.quotaText || "")}</div></div>` : "") : weeklyTokenSection(a)}
        ${ext ? "" : `<div class="field"><label>Username channel</label><input type="text" id="member-channel" placeholder="@channelmu" value="${esc(ch)}" />
        <div class="hint">Tampil di daftar Kontak.</div></div>
        <div class="field"><label>Jadwal hari ini</label><div class="hint">${slots.length ? `${tayang} dari ${slots.length} slot tayang: ${slots.map((s) => `${s.time.replace(":", ".")} ${s.title}`).join(" · ")}` : "Belum ada jadwal hari ini."}</div></div>`}
        <div class="btn-row"><button class="btn" id="btn-member-chat">Chat pribadi</button>${ext ? `<button class="btn ghost" id="btn-member-agent-edit">${icon("edit", store.theme)} Ubah agen</button>` : `<button class="btn ghost" id="btn-member-login">Halaman login</button>`}</div>
        ${ext ? "" : `<div class="btn-row" style="margin-top:8px"><button class="btn ghost" id="btn-member-token">Impor token</button><button class="btn ghost" id="btn-member-rename">Ganti nama</button></div>
        <div class="btn-row" style="margin-top:8px"><button class="btn danger" id="btn-member-remove">Hapus akun</button></div>`}`);
    }
    case "accountMenu": {
      const a = accountByUuid(m.uuid);
      if (!a) return "";
      const ext = isExternalAcc(a);
      return sheet(a.alias, `
        <button class="menu-item" id="am-chat">${icon("chat", store.theme)} Chat pribadi</button>
        <button class="menu-item" id="am-photo">${icon("camera", store.theme)} Ganti foto akun</button>
        ${store.accountPhotos[a.uuid] ? `<button class="menu-item" id="am-photo-sync">${icon("sync", store.theme)} Pakai foto akun</button>` : ""}
        ${ext ? `<button class="menu-item" id="am-agent-edit">${icon("edit", store.theme)} Ubah agen</button>` : `<button class="menu-item" id="am-login">${icon("globe", store.theme)} Buka halaman login</button>
        <button class="menu-item" id="am-rename">${icon("edit", store.theme)} Ganti nama</button>`}
        <button class="menu-item" id="am-wallpaper">${icon("image", store.theme)} Wallpaper ruang ini</button>
        ${store.wallpaperRooms[`d:${a.uuid}`] ? `<button class="menu-item" id="am-wallpaper-del">Kembalikan wallpaper ke bawaan</button>` : ""}
        ${ext ? `<button class="menu-item danger" id="am-agent-del">${icon("trash", store.theme)} Hapus agen</button>` : `<button class="menu-item danger" id="am-remove">${icon("trash", store.theme)} Hapus akun</button>`}`);
    }
    case "backupCreate": {
      return sheet(T("Buat cadangan"), `
        <div class="note">⚠️ ${T("Peringatan: kata sandi cadangan tidak bisa dipulihkan bila lupa. Simpan baik-baik.")}</div>
        <div class="field"><label>${T("Kata sandi cadangan")}</label><input type="password" id="backup-pass" autocomplete="new-password" /></div>
        <div class="field"><label>${T("Ulangi kata sandi")}</label><input type="password" id="backup-pass2" autocomplete="new-password" /></div>
        <div class="btn-row"><button class="btn" id="btn-backup-go">${T("Buat cadangan")}</button><button class="btn ghost" data-close>${T("Batal")}</button></div>`);
    }
    case "backupRestore": {
      return sheet(T("Pulihkan cadangan"), `
        <div class="note">${T("Data saat ini akan diganti dengan isi cadangan. Lanjutkan?")}</div>
        <div class="field"><label>${T("Pilih file cadangan (.maam)")}</label><input type="file" id="backup-file" accept=".maam,.json,.txt" /></div>
        <div class="field"><label>${T("Kata sandi cadangan")}</label><input type="password" id="restore-pass" autocomplete="current-password" /></div>
        <div class="btn-row"><button class="btn" id="btn-restore-go">${T("Pulihkan cadangan")}</button><button class="btn ghost" data-close>${T("Batal")}</button></div>`);
    }
    case "groupMenu": {
      const g = groupById(m.groupId);
      if (!g) return "";
      const isDefault = store.defaultGroupIds.includes(g.id);
      return sheet(g.name, `
        <button class="menu-item" id="gm-open">${icon("chat", store.theme)} Buka grup</button>
        <button class="menu-item" id="gm-rename">${icon("edit", store.theme)} Ganti nama grup</button>
        <button class="menu-item" id="gm-members">${icon("contacts", store.theme)} Kelola anggota</button>
        <button class="menu-item" id="gm-clear">${icon("trash", store.theme)} Kosongkan pesan</button>
        <button class="menu-item" id="gm-wallpaper">${icon("image", store.theme)} Wallpaper ruang ini</button>
        ${store.wallpaperRooms[`g:${g.id}`] ? `<button class="menu-item" id="gm-wallpaper-del">Kembalikan wallpaper ke bawaan</button>` : ""}
        ${isDefault ? `<div class="note">Grup bawaan — anggotanya selalu semua akun Muse.</div>` : `<button class="menu-item danger" id="gm-delete">${icon("trash", store.theme)} Hapus grup</button>`}`);
    }
    case "renameGroup": {
      const g = groupById(m.groupId);
      if (!g) return "";
      return sheet("Ganti nama grup", `
        <div class="field"><label>Nama baru</label><input type="text" id="rename-input" value="${esc(g.name)}" /></div>
        <div class="btn-row"><button class="btn" id="btn-rename-save">Simpan</button><button class="btn ghost" data-close>Batal</button></div>`);
    }
    case "groupMembers": {
      const g = groupById(m.groupId);
      if (!g) return "";
      const current = new Set(g.members.map((x) => x.uuid));
      return sheet(`Anggota ${g.name}`, `
        ${talkAccounts().map((a) => `<label class="check-row"><input type="checkbox" data-gm-member="${a.uuid}" ${current.has(a.uuid) ? "checked" : ""} /> ${avatarHtml(a, a.alias, isOnline(a))} ${esc(a.alias)}${isExternalAcc(a) ? ` <span class="sub">· ${esc(agentKindLabel(a))}</span>` : ""}</label>`).join("")}
        <div class="btn-row"><button class="btn" id="btn-gm-save">Simpan</button><button class="btn ghost" data-close>Batal</button></div>`);
    }
    case "msgActions": {
      const msgs = roomMessagesFromKey(m.roomKey);
      const msg = msgs.find((x) => x.id === m.msgId);
      if (!msg) return "";
      const pinned = store.pins[m.roomKey] === m.msgId;
      const mine = msg.role === "user";
      const recalled = msg.status === "recalled";
      const pos = ctxMenuStyle(m.anchor, recalled ? 210 : mine ? 390 : 330);
      return `<div class="ctx-overlay" id="overlay"><div class="ctx-menu" style="${pos}" role="menu">
        <div class="ctx-preview">${recalled ? "Pesan ini sudah ditarik." : esc(msgPreviewText(msg) || msg.content.replace(/\s+/g, " ").slice(0, 90))}</div>
        ${recalled ? "" : `<button class="ctx-item" id="ma-reply">${icon("reply", store.theme)}<span>Balas</span></button>
        <button class="ctx-item" id="ma-copy">${icon("copy", store.theme)}<span>Salin</span></button>`}
        <button class="ctx-item" id="ma-select">${icon("select", store.theme)}<span>Pilih</span></button>
        ${recalled ? "" : `<button class="ctx-item" id="ma-pin">${icon("pin", store.theme)}<span>${pinned ? "Lepas sematan" : "Sematkan pesan"}</span></button>
        <div class="ctx-item ctx-reactions">${icon("reaction", store.theme)}<span>Reaksi</span><span class="ctx-reacts">${["❤️", "👍", "😄", "🔥"].map((e) => `<button data-react="${e}" aria-label="Reaksi ${e}">${e}</button>`).join("")}</span></div>
        ${mine ? `<button class="ctx-item" id="ma-recall">${icon("recall", store.theme)}<span>Tarik pesan</span></button>
        <div class="ctx-hint">Tarik bersifat lokal di HP ini. Muse mungkin sudah menerimanya.</div>` : ""}`}
        <button class="ctx-item danger" id="ma-delete">${icon("trash", store.theme)}<span>Hapus pesan</span></button>
      </div></div>`;
    }
    case "broadcast": {
      const accounts = [...talkAccounts()].sort((a, b) => a.createdAtMs - b.createdAtMs);
      const resultLabel = (u: string) => {
        const r = broadcastForm.results[u];
        if (r === "sending") return `<span class="bc-result sending">Mengirim…</span>`;
        if (r === "sent") return `<span class="bc-result sent">${icon("check", store.theme)} Terkirim</span>`;
        if (r === "failed") return `<span class="bc-result failed">Gagal</span>`;
        return "";
      };
      return sheet("Siaran", `
        <div class="field"><label>Pesan siaran</label><textarea id="broadcast-text" rows="4" placeholder="Tulis pesan untuk dikirim ke akun terpilih…">${esc(broadcastForm.text)}</textarea>
        <div class="hint">Pesan dikirim satu per satu ke chat langsung tiap akun terpilih.</div></div>
        <div class="field"><label>Lampiran gambar (opsional)</label>
          <div class="btn-row"><button class="btn ghost" id="btn-broadcast-image">${icon("image", store.theme)} ${broadcastImage ? esc(broadcastForm.imageName) : "Pilih gambar"}</button>
          ${broadcastImage ? `<button class="btn ghost" id="btn-broadcast-image-del">${icon("trash", store.theme)} Hapus</button>` : ""}</div></div>
        <div class="field"><label>Penerima</label>
          <div class="btn-row" style="margin-bottom:8px"><button class="btn ghost" id="btn-broadcast-all">Semua</button><button class="btn ghost" id="btn-broadcast-none">Kosongkan</button></div>
          ${accounts.map((a) => `<label class="check-row"><input type="checkbox" data-broadcast-acc="${a.uuid}" ${broadcastForm.recipients.has(a.uuid) ? "checked" : ""} /> ${avatarHtml(a, a.alias, isOnline(a))} <span class="nm">${esc(a.alias)}</span> ${resultLabel(a.uuid)}</label>`).join("") || '<div class="note">Belum ada akun Muse.</div>'}
        </div>
        <div class="btn-row"><button class="btn" id="btn-broadcast-send" ${broadcastForm.busy ? "disabled" : ""}>${icon("broadcast", store.theme)} ${broadcastForm.busy ? "Mengirim…" : "Kirim Siaran"}</button><button class="btn ghost" data-close>Batal</button></div>`);
    }
    case "callPicker": {
      const g = m.roomKey.startsWith("g:") ? groupById(m.roomKey.slice(2)) : undefined;
      const members = (g?.members ?? []).map((x) => accountByUuid(x.uuid)).filter(Boolean) as AccountRecord[];
      return sheet("Telepon suara", `
        <div class="note">Pilih satu akun untuk diajak ngobrol suara. Transkrip panggilan tampil sebagai pesan di grup ini.</div>
        ${members.map((a) => `<button class="menu-item" data-call-acc="${a.uuid}">${avatarHtml(a, a.alias, isOnline(a))}<span><b>${esc(a.alias)}</b><div class="sub">${esc(presenceText(a))}</div></span></button>`).join("") || '<div class="note">Belum ada anggota grup.</div>'}
        <div class="btn-row" style="margin-top:10px"><button class="btn ghost" data-close>Batal</button></div>`);
    }
    case "voiceCall": {
      const a = accountByUuid(m.uuid);
      const s = callSession && callSession.uuid === m.uuid ? callSession : null;
      if (!a || !s) return "";
      return `<div class="call-screen" role="dialog" aria-label="Telepon suara">
        <div class="call-top"><span class="call-badge">${icon("phone", store.theme)} Telepon suara</span><span class="call-timer" id="call-timer">${fmtDuration(Date.now() - s.startedAt)}</span></div>
        <div class="call-avatar ${s.status === "speaking" ? "speaking" : ""}">${avatarHtml(a, a.alias, isOnline(a))}</div>
        <div class="call-name">${esc(a.alias)}</div>
        <div class="call-status" id="call-status">${esc(callStatusText(s))}</div>
        <div class="call-transcript" id="call-transcript">${esc(s.transcript)}</div>
        <div class="call-note">Pola giliran: bicara → teks terkirim → balasan dibacakan. Transkrip tampil sebagai pesan di ruang chat.</div>
        <div class="call-controls">
          <button class="call-btn ${s.muted ? "on" : ""}" id="btn-call-mute">${icon(s.muted ? "micOff" : "mic", store.theme)}<span>${s.muted ? "Bisu aktif" : "Bisu"}</span></button>
          <button class="call-btn end" id="btn-call-end">${icon("phoneOff", store.theme)}<span>Akhiri panggilan</span></button>
          <button class="call-btn ${s.speaker ? "on" : ""}" id="btn-call-speaker">${icon("speaker", store.theme)}<span>Speaker</span></button>
        </div>
        ${s.status === "speaking" ? `<button class="btn ghost call-barge" id="btn-call-barge">${icon("mic", store.theme)} Potong & bicara</button>` : ""}
      </div>`;
    }
    case "slotEditor": {
      const acc = museAccounts().find((a) => keyOf(a) === m.accountKey);
      return sheet(`${m.slotId ? "Ubah" : "Tambah"} slot · ${acc?.alias ?? ""}`, `
        <div class="field"><label>Jam</label><input type="time" id="slot-time" value="${esc(slotForm.time)}" /></div>
        <div class="field"><label>Judul video</label><input type="text" id="slot-title" placeholder="mis. Lonceng Kabut Part 4" value="${esc(slotForm.title)}" /></div>
        <div class="field"><label>Status</label><div class="chip-row">${(["terjadwal", "siap", "tayang"] as SlotStatus[]).map((s) => `<button class="tz-chip ${slotForm.status === s ? "on" : ""}" data-slot-status="${s}">${s === "tayang" ? "Tayang" : s === "terjadwal" ? "Terjadwal" : "Siap"}</button>`).join("")}</div></div>
        <div class="btn-row"><button class="btn" id="btn-slot-save">Simpan slot</button>${m.slotId ? `<button class="btn danger" id="btn-slot-del">Hapus</button>` : ""}<button class="btn ghost" data-close>Batal</button></div>`);
    }
    case "schedMsgEditor": {
      const groups = snapshot?.groupChats ?? [];
      return sheet(m.id ? "Ubah pesan terjadwal" : "Tambah pesan terjadwal", `
        <div class="field"><label>Isi pesan</label><input type="text" id="sched-text" value="${esc(schedForm.text)}" placeholder="mis. @all Absen" /></div>
        <div class="field"><label>Jam kirim</label><input type="time" id="sched-time" value="${esc(schedForm.time)}" /></div>
        <div class="field"><label>Hari</label><div class="chip-row">${["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"].map((d, i) => `<button class="tz-chip ${schedForm.days.includes(i) ? "on" : ""}" data-sched-day="${i}">${d}</button>`).join("")}</div></div>
        <div class="field"><label>Grup tujuan</label><div class="chip-row">${groups.map((g) => `<button class="tz-chip ${schedForm.groupId === g.id ? "on" : ""}" data-sched-group="${g.id}">${esc(g.name)}</button>`).join("") || '<span class="hint">Belum ada grup.</span>'}</div></div>
        <div class="btn-row"><button class="btn" id="btn-sched-save">Simpan</button><button class="btn ghost" data-close>Batal</button></div>`);
    }
    case "pinSetup": return sheet(pinSetupStage === "new" ? "Buat PIN" : "Ulangi PIN", pinPadHtml());
    case "confirm": return sheet(m.title, `
      <div class="note">${esc(m.body)}</div>
      <div class="btn-row"><button class="btn danger" id="btn-confirm-yes">Ya, lanjutkan</button><button class="btn ghost" data-close>Batal</button></div>`);
    case "loginFailed": return sheet("Halaman login gagal dibuka", `
      <div class="note">${esc(m.message)}</div>
      <div class="hint" style="margin:6px 0 10px">Coba lagi membuka halaman login akun ini, atau tutup dan periksa koneksi/VPN dulu.</div>
      <div class="btn-row"><button class="btn" id="btn-login-retry">Coba lagi</button><button class="btn ghost" data-close>Tutup</button></div>`);
    case "attachSheet": return `<div class="ctx-overlay" id="overlay"><div class="ctx-menu attach-menu" style="${attachMenuStyle(m.anchor)}" role="menu" aria-label="Lampiran">
      <button class="ctx-item" id="at-camera">${iconNormal("camera")}<span>Kamera</span></button>
      <button class="ctx-item" id="at-photo">${iconNormal("image")}<span>Foto</span></button>
      <button class="ctx-item" id="at-video">${iconNormal("video")}<span>Video</span></button>
      <button class="ctx-item" id="at-doc">${iconNormal("file")}<span>File</span></button>
    </div></div>`;
    case "backgroundGuide": return sheet("Izinkan jalan di latar", `
      <div class="note">Buka Pengaturan HP → Aplikasi → NexoraTalk:<br>
      1. Izinkan <b>Autostart</b> (Xiaomi/POCO: di menu Izin).<br>
      2. Penghemat baterai → <b>Tanpa batasan</b>.<br>
      3. Izinkan <b>Notifikasi</b>.<br><br>
      Ini membuat pengecekan pesan &amp; pesan terjadwal tidak dimatikan sistem.</div>
      <div class="btn-row"><button class="btn" id="btn-bg-open">Buka info aplikasi</button><button class="btn ghost" data-close>Tutup</button></div>`);
    case "announce": return sheet("Umumkan ke semua", `
      <div class="note">Pesan dikirim ke grup NexoraTalk dengan tag @all — semua akun Muse diminta menjawab.</div>
      <div class="field"><label>Isi pengumuman</label><textarea id="announce-text" placeholder="mis. @all Absen pagi ini">${esc(announceDraft)}</textarea></div>
      <div class="btn-row"><button class="btn" id="btn-announce-send">${icon("notifications", store.theme)} Kirim pengumuman</button><button class="btn ghost" data-close>Batal</button></div>`);
    case "wallpaperPick": {
      const cur = store.wallpaperRooms[m.target];
      return sheet("Wallpaper ruang ini", `
        <div class="wp-grid">
          <button class="wp-opt ${!cur ? "on" : ""}" data-wp-room=""><span class="wp-swatch" style="background:var(--chat-bg)"></span>Ikuti umum</button>
          ${WALLPAPER_BUILTINS.map((w) => `<button class="wp-opt ${cur === "css:" + w.css ? "on" : ""}" data-wp-room="${esc(w.css)}"><span class="wp-swatch" style="background:${w.css}"></span>${w.label}</button>`).join("")}
        </div>
        <div class="btn-row" style="margin-top:10px"><button class="btn ghost" id="btn-wp-room-galeri">${icon("image", store.theme)} Foto dari galeri</button>
        ${cur ? `<button class="btn ghost" id="btn-wp-room-del">Kembalikan ke bawaan</button>` : ""}</div>`);
    }
    case "imageView": return `
      <div class="image-viewer">
        <button class="image-viewer-close" data-close aria-label="Tutup">✕</button>
        <img id="viewer-img" src="${esc(m.url)}" alt="${esc(m.name)}" draggable="false" onerror="this.style.display='none'" />
        ${m.name ? `<div class="image-viewer-name">${esc(m.name)}</div>` : ""}
      </div>`;
    case "videoView": return `
      <div class="image-viewer">
        <button class="image-viewer-close" data-close aria-label="Tutup">✕</button>
        <video id="viewer-video" src="${esc(m.url)}" controls autoplay playsinline></video>
        ${m.name ? `<div class="image-viewer-name">${esc(m.name)}</div>` : ""}
      </div>`;
    case "localMediaActions": {
      const md = (store.localMedia[m.roomKey] ?? []).find((x) => x.id === m.mediaId);
      if (!md) return "";
      const recalled = md.status === "recalled";
      const pinned = store.pins[m.roomKey] === `lm:${md.id}`;
      const pos = ctxMenuStyle(m.anchor, recalled ? 210 : 400);
      const viewLabel = md.kind === "audio" ? "Putar suara" : md.kind === "video" ? "Putar video" : md.kind === "image" ? "Lihat gambar" : "Lihat berkas";
      return `<div class="ctx-overlay" id="overlay"><div class="ctx-menu" style="${pos}" role="menu">
        <div class="ctx-preview">${recalled ? "Pesan ini sudah ditarik." : esc(md.kind === "audio" ? "🎙️ Pesan suara" : md.name)}</div>
        ${recalled ? "" : `<button class="ctx-item" id="lm-reply">${icon("reply", store.theme)}<span>Balas</span></button>
        <button class="ctx-item" id="lm-copy">${icon("copy", store.theme)}<span>Salin</span></button>
        ${md.kind === "image" || md.kind === "video" ? `<button class="ctx-item" id="lm-view">${icon(md.kind === "video" ? "video" : "image", store.theme)}<span>${viewLabel}</span></button>` : ""}`}
        <button class="ctx-item" id="lm-select">${icon("select", store.theme)}<span>Pilih</span></button>
        ${recalled ? "" : `<button class="ctx-item" id="lm-pin">${icon("pin", store.theme)}<span>${pinned ? "Lepas sematan" : "Sematkan pesan"}</span></button>
        <div class="ctx-item ctx-reactions">${icon("reaction", store.theme)}<span>Reaksi</span><span class="ctx-reacts">${["❤️", "👍", "😄", "🔥"].map((e) => `<button data-lm-react="${e}" aria-label="Reaksi ${e}">${e}</button>`).join("")}</span></div>
        <button class="ctx-item" id="lm-recall">${icon("recall", store.theme)}<span>Tarik pesan</span></button>
        <div class="ctx-hint">Tarik bersifat lokal di HP ini. Muse mungkin sudah menerimanya.</div>`}
        <button class="ctx-item danger" id="lm-delete">${icon("trash", store.theme)}<span>Hapus pesan</span></button>
      </div></div>`;
    }
    case "groupDetail": {
      const g = groupById(m.groupId);
      if (!g) return "";
      const onlineN = g.members.map((x) => accountByUuid(x.uuid)).filter((a) => a && isOnline(a)).length + 1;
      return sheet(g.name, `
        <div class="profile-center">
          <div class="group-av big" style="background:${colorFor(g.id, GROUP_COLORS)}">#</div>
          <div class="pname">${esc(g.name)}</div>
          <div class="pstatus">${g.members.length + 1} anggota · ${onlineN} online</div>
        </div>
        <div class="field" style="margin-top:12px"><label>Anggota</label>
        <div class="member-list">
          <div class="member-row">${ownerAvatarHtml(true)}<span><b>${esc(store.ownerName)} (Kamu)</b><div class="sub">${esc(ownerStatusText())}</div></span></div>
          ${g.members.map((x) => { const a = accountByUuid(x.uuid); return a ? `<button class="member-row" data-member-open="${a.uuid}">${avatarHtml(a, a.alias, isOnline(a))}<span><b>${esc(a.alias)}</b><div class="sub">${accountBusy(a) ? "Sedang bekerja…" : esc(presenceText(a))}</div></span><span class="chev">›</span></button>` : ""; }).join("")}
        </div></div>
        <div class="btn-row"><button class="btn" id="gd-open">${icon("chat", store.theme)} Buka grup</button><button class="btn ghost" id="gd-members">${icon("contacts", store.theme)} Kelola anggota</button></div>
        <div class="btn-row" style="margin-top:8px"><button class="btn ghost" id="gd-wallpaper">${icon("image", store.theme)} Wallpaper ruang ini</button><button class="btn ghost" id="gd-rename">${icon("edit", store.theme)} Ganti nama</button></div>`);
    }
    case "promptEditor": {
      return sheet(m.id ? "Ubah shortcut" : "Shortcut baru", `
        <div class="field"><label>Shortcut (tanpa garis miring)</label><input type="text" id="prompt-shortcut" placeholder="mis. ringkas" value="${esc(promptForm.shortcut)}" maxlength="24" /></div>
        <div class="field"><label>Judul</label><input type="text" id="prompt-title" placeholder="mis. Ringkas pesan" value="${esc(promptForm.title)}" maxlength="60" /></div>
        <div class="field"><label>Isi prompt</label><textarea id="prompt-content" placeholder="Tulis prompt yang akan disisipkan…" rows="5">${esc(promptForm.content)}</textarea>
        <div class="hint">Di chat, ketik / lalu pilih shortcut ini untuk menyisipkan isinya.</div></div>
        <div class="btn-row"><button class="btn" id="btn-prompt-save">Simpan</button><button class="btn ghost" data-close>Batal</button></div>`);
    }
    case "agentEditor": {
      const api = agentForm.kind === "openai_api";
      return sheet(m.id ? "Ubah agen" : "Agen baru", `
        <div class="seg seg2">
          <button data-agent-kind="openai_api" class="${api ? "on" : ""}">API (OpenAI-compatible)</button>
          <button data-agent-kind="local_cli" class="${!api ? "on" : ""}">CLI lokal</button>
        </div>
        <div class="field" style="margin-top:12px"><label>Nama agen</label><input type="text" id="agent-name" placeholder="mis. DeepSeek" value="${esc(agentForm.name)}" maxlength="60" /></div>
        ${api ? `
        <div class="field"><label>Alamat API (base URL)</label><input type="text" id="agent-baseurl" placeholder="https://api.openai.com/v1" value="${esc(agentForm.baseUrl)}" /></div>
        <div class="field"><label>Kunci API</label><input type="password" id="agent-apikey" placeholder="sk-…" value="${esc(agentForm.apiKey)}" autocomplete="off" /></div>
        <div class="field"><label>Model</label><input type="text" id="agent-model" placeholder="gpt-4o" value="${esc(agentForm.model)}" /></div>`
        : `
        <div class="field"><label>Perintah CLI</label><input type="text" id="agent-command" placeholder="claude" value="${esc(agentForm.command)}" /></div>
        <div class="field"><label>Argumen (pisahkan spasi)</label><input type="text" id="agent-args" placeholder="-p" value="${esc(agentForm.args)}" /></div>
        <div class="field"><label>Folder kerja (opsional)</label><input type="text" id="agent-workdir" placeholder="/sdcard/…" value="${esc(agentForm.workdir)}" /></div>
        <div class="hint">CLI lokal berjalan di perangkat ini. Di Android, perintah seperti claude/codex perlu terpasang di lingkungan terminal perangkat.</div>`}
        <div class="btn-row" style="margin-top:10px"><button class="btn" id="btn-agent-save">Simpan agen</button><button class="btn ghost" data-close>Batal</button></div>`);
    }
  }
}
function pinPadHtml(): string {
  const dots = [0, 1, 2, 3].map((i) => `<i class="${pinEntry.length > i ? "fill" : ""}"></i>`).join("");
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];
  return `<div class="pin-dots">${dots}</div>${pinErr ? `<div class="pin-err">${esc(pinErr)}</div>` : ""}
    <div class="pin-pad">${keys.map((k) => k ? `<button data-pin="${k}">${k}</button>` : "<span></span>").join("")}</div>`;
}
function renderLock(): string {
  return `<div class="lock-screen">
    <div class="lock-logo">💬</div>
    <div style="font-weight:800;font-size:18px">NexoraTalk</div>
    <div style="color:var(--muted);font-size:13px">Masukkan PIN untuk membuka</div>
    ${pinPadHtml()}
    ${store.biometric && store.pinHash ? `<button class="btn ghost" id="btn-biometric" style="margin-top:14px">👆 Buka dengan sidik jari</button>` : ""}
  </div>`;
}
async function tryBiometricUnlock() {
  if (!store.biometric || !store.pinHash) return;
  const ok = await call<boolean>("authenticate_biometric");
  if (ok) { locked = false; pinEntry = ""; pinErr = ""; render(); }
  else { pinErr = T("Verifikasi sidik jari gagal. Coba lagi atau pakai PIN."); render(); }
}
function roomMessagesFromKey(rk: string): GroupChatMessage[] {
  if (rk.startsWith("g:")) return groupById(rk.slice(2))?.messages ?? [];
  return directMessages(rk.slice(2));
}
function bindModal() {
  if (modal.kind === "none") return;
  const m = modal;
  $("#overlay")?.addEventListener("click", (e) => { if (e.target === e.currentTarget) { modal = { kind: "none" }; render(); } });
  document.querySelectorAll<HTMLElement>("[data-close]").forEach((el) => el.addEventListener("click", () => { modal = { kind: "none" }; render(); }));
  if (m.kind === "loginFailed") {
    $("#btn-login-retry")?.addEventListener("click", () => { const uuid = m.uuid; modal = { kind: "none" }; render(); void openLogin(uuid); });
  }
  if (m.kind === "backupCreate") {
    $("#btn-backup-go")?.addEventListener("click", async () => {
      const p1 = ($("#backup-pass") as HTMLInputElement | null)?.value ?? "";
      const p2 = ($("#backup-pass2") as HTMLInputElement | null)?.value ?? "";
      if (p1.trim().length < 4) { toast(T("Kata sandi minimal 4 karakter.")); return; }
      if (p1 !== p2) { toast(T("Kata sandi tidak sama.")); return; }
      const res = await call<{ filename: string; bundleJson: string }>("export_talk_backup", { passphrase: p1, localStoreJson: JSON.stringify(store) });
      if (!res) return;
      const blob = new Blob([res.bundleJson], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = res.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      modal = { kind: "none" };
      toast(T("Cadangan dibuat. Simpan file-nya di tempat aman."));
      render();
    });
  }
  if (m.kind === "backupRestore") {
    $("#btn-restore-go")?.addEventListener("click", async () => {
      const file = ($("#backup-file") as HTMLInputElement | null)?.files?.[0];
      const pass = ($("#restore-pass") as HTMLInputElement | null)?.value ?? "";
      if (!file) { toast(T("Pilih file cadangan (.maam)")); return; }
      if (pass.trim().length < 4) { toast(T("Kata sandi minimal 4 karakter.")); return; }
      const text = await file.text();
      const res = await call<{ localStoreJson: string | null }>("import_talk_backup", { bundleJson: text, passphrase: pass });
      if (!res) { toast(T("Kata sandi salah atau file cadangan rusak.")); return; }
      if (res.localStoreJson) {
        try {
          const restored = JSON.parse(res.localStoreJson) as Partial<LocalStore>;
          Object.assign(store, restored);
          saveStore();
        } catch { /* abaikan */ }
      }
      modal = { kind: "none" };
      toast(T("Cadangan dipulihkan. Semua data kembali seperti saat cadangan dibuat."));
      await call("get_manager_state");
      render();
    });
  }
  if (m.kind === "addAccount") {
    $("#add-alias")?.addEventListener("input", (e) => { addForm.alias = (e.target as HTMLInputElement).value; });
    $("#add-proxy")?.addEventListener("input", (e) => { addForm.proxy = (e.target as HTMLInputElement).value; });
    $("#add-cookies")?.addEventListener("input", (e) => { addForm.cookies = (e.target as HTMLTextAreaElement).value; });
    document.querySelectorAll<HTMLElement>("[data-tz]").forEach((el) => el.addEventListener("click", () => { addForm.tz = el.dataset.tz as string; addForm.tzManual = true; render(); }));
    $("#add-vpn-panel")?.addEventListener("click", () => { modal = { kind: "none" }; tab = "pengaturan"; settingsPage = "jaringan"; room = null; render(); window.setTimeout(() => document.getElementById("vpn-section")?.scrollIntoView({ behavior: "smooth" }), 80); });
    $("#btn-proxy-test")?.addEventListener("click", async () => {
      addForm.proxyMsg = T("Menguji koneksi…"); render();
      const res = await call<ProxyTestResult>("test_account_proxy", { providerId: "muse", proxyUrl: addForm.proxy.trim() });
      if (res) {
        let msg = res.message || (res.ok ? "Koneksi OK" : "Koneksi gagal");
        const suggested = tzFromExit(res);
        if (suggested) {
          const label = (suggested.split("/")[1] ?? suggested).replace(/_/g, " ");
          if (!addForm.tzManual) {
            addForm.tz = suggested;
            msg += ` · ${T("Zona waktu otomatis: {tz}", { tz: label })}`;
          } else if (addForm.tz !== suggested) {
            msg += ` · ${T("Zona waktu disarankan: {tz} (ketuk chip-nya bila mau memakai)", { tz: label })}`;
          }
        }
        addForm.proxyMsg = msg;
      } else {
        addForm.proxyMsg = addForm.proxy.trim()
          ? T("Proxy gagal diuji. Periksa alamat proxy-nya lalu coba lagi.")
          : T("Koneksi langsung gagal diuji. Periksa internet HP-mu lalu coba lagi.");
      }
      render();
    });
    $("#btn-add-save")?.addEventListener("click", async () => {
      const alias = addForm.alias.trim() || "Muse baru";
      armLoginGuard();
      const snap = await call<ManagerSnapshot>("add_account", {
        providerId: "muse", alias,
        proxyUrl: addForm.proxy.trim(),
        timezone: addForm.tz,
        rawCookies: addForm.cookies.trim() ? addForm.cookies : undefined,
        proxyPoolId: null, proxyPoolNodeId: null, proxyViaRelay: false,
      });
      if (snap) {
        const created = (snapshot?.accounts ?? []).filter((a) => a.providerId === "muse").sort((a, b) => b.createdAtMs - a.createdAtMs)[0];
        // Mode ringan dipasang nanti oleh ensureLightweightFlags setelah
        // akun login, bukan di jendela verifikasi sesi.
        addForm.alias = ""; addForm.proxy = ""; addForm.tz = "Asia/Jakarta"; addForm.tzManual = false; addForm.cookies = ""; addForm.proxyMsg = "";
        modal = { kind: "none" };
        toast(created && created.authState === "authenticated" ? `Akun ${alias} ditambahkan dan sudah login.` : `Akun ${alias} ditambahkan. Ketuk akunnya lalu "Buka halaman login".`);
        render();
        if (created && created.authState !== "authenticated") window.setTimeout(() => { modal = { kind: "accountMenu", uuid: created.uuid }; render(); }, 350);
      }
    });
  }
  if (m.kind === "createGroup") {
    $("#group-name")?.addEventListener("input", (e) => { groupForm.name = (e.target as HTMLInputElement).value; });
    document.querySelectorAll<HTMLInputElement>("[data-group-member]").forEach((el) => el.addEventListener("change", () => {
      if (el.checked) groupForm.members.add(el.dataset.groupMember as string); else groupForm.members.delete(el.dataset.groupMember as string);
    }));
    $("#btn-group-save")?.addEventListener("click", async () => {
      const name = groupForm.name.trim() || "Grup baru";
      const members: AccountKey[] = [...groupForm.members].map((uuid) => ({ providerId: accountByUuid(uuid)?.providerId ?? "muse", uuid }));
      const snap = await call<ManagerSnapshot>("create_group_chat", { name, members });
      if (snap) {
        modal = { kind: "none" };
        const created = (snapshot?.groupChats ?? []).find((g) => g.name === name);
        toast(`Grup ${name} dibuat.`);
        if (created) openRoom({ kind: "group", id: created.id }); else render();
      }
    });
  }
  if (m.kind === "memberDetail") {
    const a = accountByUuid(m.uuid);
    $("#member-channel")?.addEventListener("input", (e) => {
      if (a) { store.channels[keyOf(a)] = (e.target as HTMLInputElement).value.trim(); saveStore(); }
    });
    $("#btn-member-chat")?.addEventListener("click", () => openRoom({ kind: "direct", uuid: m.uuid }));
    $("#btn-member-agent-edit")?.addEventListener("click", () => {
      const rec = (snapshot?.externalAgents ?? []).find((e) => e.id === m.uuid);
      if (rec) {
        agentForm.kind = rec.kind; agentForm.name = rec.name; agentForm.baseUrl = rec.baseUrl;
        agentForm.apiKey = rec.apiKey; agentForm.model = rec.model; agentForm.command = rec.command;
        agentForm.args = rec.args.join(" "); agentForm.workdir = rec.workdir ?? "";
      }
      modal = { kind: "agentEditor", id: m.uuid };
      render();
    });
    const pickMemberPhoto = () => pickPhoto((dataUrl) => { store.accountPhotos[m.uuid] = dataUrl; saveStore(); toast(T("Foto akun diganti.")); render(); });
    $("#btn-member-photo")?.addEventListener("click", pickMemberPhoto);
    $("#btn-member-photo2")?.addEventListener("click", pickMemberPhoto);
    $("#btn-member-photo-sync")?.addEventListener("click", () => { delete store.accountPhotos[m.uuid]; saveStore(); toast(T("Foto akun Muse dipakai lagi.")); render(); });
    $("#btn-member-login")?.addEventListener("click", () => { modal = { kind: "none" }; void openLogin(m.uuid); render(); });
    $("#btn-member-token")?.addEventListener("click", () => { store.tokenAccountKey = `muse:${m.uuid}`; saveStore(); modal = { kind: "none" }; tab = "pengaturan"; settingsPage = "jaringan"; room = null; render(); window.setTimeout(() => document.getElementById("token-section")?.scrollIntoView({ behavior: "smooth" }), 60); });
    $("#btn-member-rename")?.addEventListener("click", async () => {
      const name = window.prompt?.("Nama baru", a?.alias ?? "");
      if (name && name.trim()) { await call("rename_account", { providerId: "muse", uuid: m.uuid, alias: name.trim() }); render(); }
    });
    $("#btn-member-remove")?.addEventListener("click", () => { modal = { kind: "confirm", title: "Hapus akun?", body: `Akun ${a?.alias ?? ""} dan sesi loginnya dihapus dari HP ini. Chat grup yang sudah ada tetap tersimpan.`, action: "remove-account", payload: m.uuid }; render(); });
  }
  if (m.kind === "accountMenu") {
    const a = accountByUuid(m.uuid);
    $("#am-wallpaper")?.addEventListener("click", () => { modal = { kind: "wallpaperPick", target: `d:${m.uuid}` }; render(); });
    $("#am-wallpaper-del")?.addEventListener("click", () => { if (setWallpaper(`d:${m.uuid}`, null)) toast(T("Wallpaper dikembalikan ke bawaan.")); modal = { kind: "none" }; render(); });
    $("#am-chat")?.addEventListener("click", () => openRoom({ kind: "direct", uuid: m.uuid }));
    $("#am-photo")?.addEventListener("click", () => { modal = { kind: "none" }; render(); pickPhoto((dataUrl) => { store.accountPhotos[m.uuid] = dataUrl; saveStore(); toast(T("Foto akun diganti.")); render(); }); });
    $("#am-photo-sync")?.addEventListener("click", () => { delete store.accountPhotos[m.uuid]; saveStore(); toast(T("Foto akun Muse dipakai lagi.")); modal = { kind: "none" }; render(); });
    $("#am-login")?.addEventListener("click", () => { modal = { kind: "none" }; void openLogin(m.uuid); render(); });
    $("#am-rename")?.addEventListener("click", async () => {
      const name = window.prompt?.("Nama baru", a?.alias ?? "");
      if (name && name.trim()) { await call("rename_account", { providerId: "muse", uuid: m.uuid, alias: name.trim() }); modal = { kind: "none" }; render(); }
    });
    $("#am-remove")?.addEventListener("click", () => { modal = { kind: "confirm", title: "Hapus akun?", body: `Akun ${a?.alias ?? ""} dan sesi loginnya dihapus dari HP ini.`, action: "remove-account", payload: m.uuid }; render(); });
    $("#am-agent-edit")?.addEventListener("click", () => {
      const rec = (snapshot?.externalAgents ?? []).find((e) => e.id === m.uuid);
      if (rec) {
        agentForm.kind = rec.kind; agentForm.name = rec.name; agentForm.baseUrl = rec.baseUrl;
        agentForm.apiKey = rec.apiKey; agentForm.model = rec.model; agentForm.command = rec.command;
        agentForm.args = rec.args.join(" "); agentForm.workdir = rec.workdir ?? "";
      }
      modal = { kind: "agentEditor", id: m.uuid };
      render();
    });
    $("#am-agent-del")?.addEventListener("click", () => { modal = { kind: "confirm", title: "Hapus agen?", body: "Agen ini dihapus dari NexoraTalk. Riwayat chatnya ikut terhapus dari tampilan.", action: "del-agent", payload: m.uuid }; render(); });
  }
  if (m.kind === "groupMenu") {
    const g = groupById(m.groupId);
    $("#gm-wallpaper")?.addEventListener("click", () => { modal = { kind: "wallpaperPick", target: `g:${m.groupId}` }; render(); });
    $("#gm-wallpaper-del")?.addEventListener("click", () => { if (setWallpaper(`g:${m.groupId}`, null)) toast(T("Wallpaper dikembalikan ke bawaan.")); modal = { kind: "none" }; render(); });
    $("#gm-open")?.addEventListener("click", () => openRoom({ kind: "group", id: m.groupId }));
    $("#gm-rename")?.addEventListener("click", () => { modal = { kind: "renameGroup", groupId: m.groupId }; render(); });
    $("#gm-members")?.addEventListener("click", () => { modal = { kind: "groupMembers", groupId: m.groupId }; render(); });
    $("#gm-clear")?.addEventListener("click", () => { modal = { kind: "confirm", title: "Kosongkan pesan?", body: `Semua pesan di ${g?.name ?? "grup"} dihapus dari HP ini.`, action: "clear-group", payload: m.groupId }; render(); });
    $("#gm-delete")?.addEventListener("click", () => { modal = { kind: "confirm", title: "Hapus grup?", body: `Grup ${g?.name ?? ""} beserta pesannya dihapus.`, action: "delete-group", payload: m.groupId }; render(); });
  }
  if (m.kind === "renameGroup") {
    $("#btn-rename-save")?.addEventListener("click", async () => {
      const name = ($("#rename-input") as HTMLInputElement | null)?.value.trim();
      const g = groupById(m.groupId);
      if (name && g) await call("update_group_chat", { groupId: m.groupId, name, members: g.members });
      modal = { kind: "none" }; render();
    });
  }
  if (m.kind === "groupMembers") {
    $("#btn-gm-save")?.addEventListener("click", async () => {
      const g = groupById(m.groupId);
      const members: AccountKey[] = [...document.querySelectorAll<HTMLInputElement>("[data-gm-member]:checked")].map((el) => ({ providerId: accountByUuid(el.dataset.gmMember as string)?.providerId ?? "muse", uuid: el.dataset.gmMember as string }));
      if (g) await call("update_group_chat", { groupId: m.groupId, name: g.name, members });
      modal = { kind: "none" }; render();
    });
  }
  if (m.kind === "msgActions") {
    const msg = roomMessagesFromKey(m.roomKey).find((x) => x.id === m.msgId);
    $("#ma-reply")?.addEventListener("click", () => {
      if (msg) replyTo = { msgId: msg.id, name: msg.role === "user" ? store.ownerName : memberName(msg.sender, msg.senderName), excerpt: (msg.content || msgPreviewText(msg)).replace(/\s+/g, " ").slice(0, 80) };
      modal = { kind: "none" }; render();
      window.setTimeout(() => document.getElementById("composer")?.focus(), 40);
    });
    $("#ma-copy")?.addEventListener("click", async () => {
      const text = msg?.content?.trim() ? msg.content : (msg?.media ?? []).map((x) => x.name ?? "").filter(Boolean).join("\n") || msgPreviewText(msg as GroupChatMessage);
      try { await navigator.clipboard.writeText(text); toast("Teks tersalin."); } catch { toast("Tidak bisa menyalin di perangkat ini."); }
      modal = { kind: "none" }; render();
    });
    $("#ma-select")?.addEventListener("click", () => enterSelectMode(m.msgId));
    $("#ma-pin")?.addEventListener("click", () => {
      if (store.pins[m.roomKey] === m.msgId) delete store.pins[m.roomKey]; else store.pins[m.roomKey] = m.msgId;
      saveStore(); modal = { kind: "none" }; render();
    });
    document.querySelectorAll<HTMLElement>("[data-react]").forEach((el) => el.addEventListener("click", () => {
      (store.reactions[m.roomKey] ??= {})[m.msgId] = el.dataset.react as string;
      saveStore(); modal = { kind: "none" }; render();
    }));
    $("#ma-recall")?.addEventListener("click", async () => {
      modal = { kind: "none" };
      const ok = await recallMessageByKey(m.roomKey, m.msgId);
      if (ok) toast(T("Pesan ditarik."));
      render();
    });
    $("#ma-delete")?.addEventListener("click", () => {
      modal = { kind: "confirm", title: "Hapus pesan?", body: "Pesan ini dihapus dari tampilan di HP ini. Pesan yang sudah terkirim ke Muse tidak bisa dihapus dari sisi Muse.", action: "del-msg", payload: `${m.roomKey}|${m.msgId}` };
      render();
    });
  }
  if (m.kind === "broadcast") {
    $("#broadcast-text")?.addEventListener("input", (e) => { broadcastForm.text = (e.target as HTMLTextAreaElement).value; });
    document.querySelectorAll<HTMLInputElement>("[data-broadcast-acc]").forEach((el) => el.addEventListener("change", () => {
      if (el.checked) broadcastForm.recipients.add(el.dataset.broadcastAcc as string); else broadcastForm.recipients.delete(el.dataset.broadcastAcc as string);
    }));
    $("#btn-broadcast-all")?.addEventListener("click", () => { broadcastForm.recipients = new Set(talkAccounts().map((a) => a.uuid)); render(); });
    $("#btn-broadcast-none")?.addEventListener("click", () => { broadcastForm.recipients = new Set(); render(); });
    $("#btn-broadcast-image")?.addEventListener("click", () => pickImageFile((f) => void (async () => {
      const dataUrl = await readImageFile(f, 1600, false, 0.85);
      if (!dataUrl) { toast(T("Foto itu tidak bisa dibaca. Coba foto lain ya.")); return; }
      const b64 = dataUrl.split(",")[1] ?? "";
      const name = f.name.replace(/\.[^.]+$/, "") + ".jpg";
      broadcastImage = { name, mimeType: "image/jpeg", dataBase64: b64, size: Math.round(b64.length * 0.75) };
      broadcastForm.imageName = name;
      render();
    })()));
    $("#btn-broadcast-image-del")?.addEventListener("click", () => { broadcastImage = null; broadcastForm.imageName = ""; render(); });
    $("#btn-broadcast-send")?.addEventListener("click", () => void sendBroadcast());
  }
  if (m.kind === "callPicker") {
    document.querySelectorAll<HTMLElement>("[data-call-acc]").forEach((el) => el.addEventListener("click", () => startCall(el.dataset.callAcc as string)));
  }
  if (m.kind === "voiceCall") {
    updateCallDom();
    $("#btn-call-end")?.addEventListener("click", () => { endCall(true); toast(T("Panggilan berakhir. Transkripnya tampil sebagai pesan di ruang chat.")); });
    $("#btn-call-mute")?.addEventListener("click", () => {
      if (!callSession) return;
      callSession.muted = !callSession.muted;
      if (callSession.muted) {
        try { callSession.webRec?.abort(); } catch { /* abaikan */ }
        void call("stop_speech_recognition").catch(() => null);
      }
      render();
    });
    $("#btn-call-speaker")?.addEventListener("click", () => {
      if (!callSession) return;
      callSession.speaker = !callSession.speaker;
      void call("set_call_speaker", { enabled: callSession.speaker }).catch(() => null);
      render();
    });
    $("#btn-call-barge")?.addEventListener("click", () => {
      if (!callSession) return;
      callSession.barge = true;
      void call("stop_speaking").catch(() => null);
      try { window.speechSynthesis?.cancel(); } catch { /* abaikan */ }
      render();
    });
  }
  if (m.kind === "slotEditor") {
    $("#slot-time")?.addEventListener("input", (e) => { slotForm.time = (e.target as HTMLInputElement).value; });
    $("#slot-title")?.addEventListener("input", (e) => { slotForm.title = (e.target as HTMLInputElement).value; });
    document.querySelectorAll<HTMLElement>("[data-slot-status]").forEach((el) => el.addEventListener("click", () => { slotForm.status = el.dataset.slotStatus as SlotStatus; render(); }));
    $("#btn-slot-save")?.addEventListener("click", () => {
      const title = slotForm.title.trim() || "Video baru";
      const day = ((store.schedule[m.dateISO] ??= {})[m.accountKey] ??= []);
      if (m.slotId) {
        const s = day.find((x) => x.id === m.slotId);
        if (s) { s.time = slotForm.time; s.title = title; s.status = slotForm.status; }
      } else day.push({ id: uid(), time: slotForm.time, title, status: slotForm.status });
      saveStore(); modal = { kind: "none" }; render();
    });
    $("#btn-slot-del")?.addEventListener("click", () => {
      const day = store.schedule[m.dateISO]?.[m.accountKey];
      if (day) store.schedule[m.dateISO][m.accountKey] = day.filter((x) => x.id !== m.slotId);
      saveStore(); modal = { kind: "none" }; render();
    });
  }
  if (m.kind === "schedMsgEditor") {
    $("#sched-text")?.addEventListener("input", (e) => { schedForm.text = (e.target as HTMLInputElement).value; });
    $("#sched-time")?.addEventListener("input", (e) => { schedForm.time = (e.target as HTMLInputElement).value; });
    document.querySelectorAll<HTMLElement>("[data-sched-day]").forEach((el) => el.addEventListener("click", () => {
      const d = Number(el.dataset.schedDay);
      schedForm.days = schedForm.days.includes(d) ? schedForm.days.filter((x) => x !== d) : [...schedForm.days, d].sort();
      render();
    }));
    document.querySelectorAll<HTMLElement>("[data-sched-group]").forEach((el) => el.addEventListener("click", () => { schedForm.groupId = el.dataset.schedGroup as string; render(); }));
    $("#btn-sched-save")?.addEventListener("click", () => {
      const text = schedForm.text.trim();
      if (!text || !schedForm.groupId) { toast("Isi pesan dan pilih grup dulu ya."); return; }
      if (m.id) {
        const s = store.schedMsgs.find((x) => x.id === m.id);
        if (s) Object.assign(s, { text, time: schedForm.time, days: schedForm.days, groupId: schedForm.groupId });
      } else store.schedMsgs.push({ id: uid(), text, time: schedForm.time, days: schedForm.days, groupId: schedForm.groupId, lastSentDate: "" });
      saveStore(); modal = { kind: "none" }; render();
    });
  }
  if (m.kind === "pinSetup") bindPinPad(async () => {
    if (pinSetupStage === "new") { pinSetupFirst = pinEntry; pinEntry = ""; pinSetupStage = "confirm"; render(); return; }
    if (pinEntry === pinSetupFirst) {
      store.pinHash = await sha256(pinEntry);
      saveStore(); modal = { kind: "none" }; pinEntry = ""; pinErr = "";
      toast("PIN aktif. NexoraTalk akan terkunci saat dibuka.");
      render();
    } else { pinErr = "PIN tidak sama, coba lagi."; pinEntry = ""; pinSetupStage = "new"; render(); }
  });
  if (m.kind === "confirm") {
    $("#btn-confirm-yes")?.addEventListener("click", async () => {
      const { action, payload } = m;
      modal = { kind: "none" };
      if (action === "remove-account" && payload) { await call("remove_account", { providerId: "muse", uuid: payload }); if (room?.kind === "direct" && room.uuid === payload) room = null; }
      if (action === "del-token" && payload) { await call("clear_account_data", { providerId: "muse", uuid: payload }); tokenMsg = "Token dihapus. Akun perlu login ulang."; }
      if (action === "del-msg" && payload) {
        const [rk, msgId] = payload.split("|");
        const ok = await deleteMessageByKey(rk, msgId);
        if (ok) toast(T("Pesan dihapus."));
      }
      if (action === "del-selected" && payload) {
        await deleteSelected(payload);
      }
      if (action === "del-local-media" && payload) {
        const [rk, mediaId] = payload.split("|");
        const ok = await deleteLocalMedia(rk, mediaId);
        if (ok) toast(T("Pesan dihapus."));
      }
      if (action === "del-prompt" && payload) { await call("delete_prompt_template", { id: payload }); toast(T("Shortcut dihapus.")); }
      if (action === "del-agent" && payload) { await call("delete_external_agent", { id: payload }); toast(T("Agen dihapus.")); }
      if (action === "clear-group" && payload) await call("clear_group_messages", { groupId: payload });
      if (action === "delete-group" && payload) { await call("delete_group_chat", { groupId: payload }); if (room?.kind === "group" && room.id === payload) room = null; }
      if (action === "pin-off") { store.pinHash = null; saveStore(); toast("Kunci PIN dimatikan."); }
      render();
    });
  }
  if (m.kind === "attachSheet") {
    const openPicker = (id: string) => {
      modal = { kind: "none" }; render();
      window.setTimeout(() => (document.getElementById(id) as HTMLInputElement | null)?.click(), 30);
    };
    // Kamera: pemilih berkas dengan petunjuk capture membuka kamera
    // langsung di WebView Android; bila perangkat tidak mendukungnya,
    // sistem membuka pemilih foto biasa.
    $("#at-camera")?.addEventListener("click", () => openPicker("cam-input"));
    $("#at-photo")?.addEventListener("click", () => openPicker("photo-input"));
    $("#at-video")?.addEventListener("click", () => openPicker("video-input"));
    $("#at-doc")?.addEventListener("click", () => openPicker("doc-input"));
  }
  if (m.kind === "backgroundGuide") {
    $("#btn-bg-open")?.addEventListener("click", async () => { await call("open_app_settings"); modal = { kind: "none" }; render(); });
  }
  if (m.kind === "wallpaperPick") {
    document.querySelectorAll<HTMLElement>("[data-wp-room]").forEach((el) => el.addEventListener("click", () => {
      const css = el.dataset.wpRoom ?? "";
      if (setWallpaper(m.target, css ? `css:${css}` : null)) {
        toast(css ? T("Wallpaper dipasang.") : T("Wallpaper dikembalikan ke bawaan."));
      }
      modal = { kind: "none" };
      render();
    }));
    $("#btn-wp-room-galeri")?.addEventListener("click", () => { modal = { kind: "none" }; render(); void pickWallpaper(m.target); });
    $("#btn-wp-room-del")?.addEventListener("click", () => { if (setWallpaper(m.target, null)) toast(T("Wallpaper dikembalikan ke bawaan.")); modal = { kind: "none" }; render(); });
  }
  if (m.kind === "imageView") {
    const viewer = document.querySelector(".image-viewer") as HTMLElement | null;
    const img = document.getElementById("viewer-img") as HTMLImageElement | null;
    viewer?.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).tagName !== "IMG") { modal = { kind: "none" }; render(); }
    });
    if (viewer && img) {
      // Zoom: cubit dua jari (skala 1–4), geser saat ter-zoom, ketuk dua
      // kali untuk berganti 1x ↔ 2,5x pada titik ketukan.
      let scale = 1, tx = 0, ty = 0;
      const apply = () => { img.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`; };
      const pointers = new Map<number, { x: number; y: number }>();
      let pinchDist = 0, pinchScale = 1, lastTap = 0, moved = false;
      viewer.addEventListener("pointerdown", (e) => {
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        moved = false;
        if (pointers.size === 2) {
          const [a, b] = [...pointers.values()];
          pinchDist = Math.hypot(a.x - b.x, a.y - b.y); pinchScale = scale;
        }
      });
      viewer.addEventListener("pointermove", (e) => {
        const prev = pointers.get(e.pointerId);
        if (!prev) return;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.size === 2) {
          const [a, b] = [...pointers.values()];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinchDist > 0) { scale = Math.min(4, Math.max(1, pinchScale * (d / pinchDist))); if (scale === 1) { tx = 0; ty = 0; } apply(); }
          moved = true;
        } else if (pointers.size === 1 && scale > 1) {
          tx += e.clientX - prev.x; ty += e.clientY - prev.y;
          const maxX = (img.clientWidth * (scale - 1)) / 2 + 40;
          const maxY = (img.clientHeight * (scale - 1)) / 2 + 40;
          tx = Math.max(-maxX, Math.min(maxX, tx)); ty = Math.max(-maxY, Math.min(maxY, ty));
          apply(); moved = true;
        }
      });
      const endPointer = (e: PointerEvent) => {
        pointers.delete(e.pointerId);
        if (pointers.size < 2) pinchDist = 0;
        if (pointers.size === 0 && !moved) {
          const now = Date.now();
          if (now - lastTap < 320) {
            if (scale > 1) { scale = 1; tx = 0; ty = 0; }
            else { scale = 2.5; const r = img.getBoundingClientRect(); tx = (r.left + r.width / 2 - e.clientX) * 1.5; ty = (r.top + r.height / 2 - e.clientY) * 1.5; }
            apply(); lastTap = 0;
          } else lastTap = now;
        }
      };
      viewer.addEventListener("pointerup", endPointer);
      viewer.addEventListener("pointercancel", endPointer);
    }
  }
  if (m.kind === "videoView") {
    document.querySelector(".image-viewer")?.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).tagName !== "VIDEO") { modal = { kind: "none" }; render(); }
    });
  }
  if (m.kind === "localMediaActions") {
    const md = (store.localMedia[m.roomKey] ?? []).find((x) => x.id === m.mediaId);
    $("#lm-reply")?.addEventListener("click", () => {
      if (md) replyTo = { msgId: `lm:${md.id}`, name: store.ownerName, excerpt: md.kind === "audio" ? "🎙️ Pesan suara" : md.kind === "image" ? `📷 Foto: ${md.name}` : md.name };
      modal = { kind: "none" }; render();
      window.setTimeout(() => document.getElementById("composer")?.focus(), 40);
    });
    $("#lm-copy")?.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(md?.name ?? ""); toast("Teks tersalin."); } catch { toast("Tidak bisa menyalin di perangkat ini."); }
      modal = { kind: "none" }; render();
    });
    $("#lm-view")?.addEventListener("click", () => {
      if (md) { modal = md.kind === "video" ? { kind: "videoView", url: md.dataUrl, name: md.name } : { kind: "imageView", url: md.dataUrl, name: md.name }; render(); }
    });
    $("#lm-select")?.addEventListener("click", () => enterSelectMode(`lm:${m.mediaId}`));
    $("#lm-pin")?.addEventListener("click", () => {
      const key = `lm:${m.mediaId}`;
      if (store.pins[m.roomKey] === key) delete store.pins[m.roomKey]; else store.pins[m.roomKey] = key;
      saveStore(); modal = { kind: "none" }; render();
    });
    document.querySelectorAll<HTMLElement>("[data-lm-react]").forEach((el) => el.addEventListener("click", () => {
      (store.reactions[m.roomKey] ??= {})[`lm:${m.mediaId}`] = el.dataset.lmReact as string;
      saveStore(); modal = { kind: "none" }; render();
    }));
    $("#lm-recall")?.addEventListener("click", async () => {
      modal = { kind: "none" };
      const ok = await recallLocalMedia(m.roomKey, m.mediaId);
      if (ok) toast(T("Pesan ditarik."));
      render();
    });
    $("#lm-delete")?.addEventListener("click", () => {
      modal = { kind: "confirm", title: "Hapus pesan?", body: "Pesan ini dihapus dari tampilan di HP ini. Pesan yang sudah terkirim ke Muse tidak bisa dihapus dari sisi Muse.", action: "del-local-media", payload: `${m.roomKey}|${m.mediaId}` };
      render();
    });
  }
  if (m.kind === "groupDetail") {
    document.querySelectorAll<HTMLElement>("[data-member-open]").forEach((el) => el.addEventListener("click", () => { modal = { kind: "memberDetail", uuid: el.dataset.memberOpen as string }; render(); }));
    $("#gd-open")?.addEventListener("click", () => { modal = { kind: "none" }; openRoom({ kind: "group", id: m.groupId }); });
    $("#gd-members")?.addEventListener("click", () => { modal = { kind: "groupMembers", groupId: m.groupId }; render(); });
    $("#gd-wallpaper")?.addEventListener("click", () => { modal = { kind: "wallpaperPick", target: `g:${m.groupId}` }; render(); });
    $("#gd-rename")?.addEventListener("click", () => { modal = { kind: "renameGroup", groupId: m.groupId }; render(); });
  }
  if (m.kind === "promptEditor") {
    $("#prompt-shortcut")?.addEventListener("input", (e) => { promptForm.shortcut = (e.target as HTMLInputElement).value; });
    $("#prompt-title")?.addEventListener("input", (e) => { promptForm.title = (e.target as HTMLInputElement).value; });
    $("#prompt-content")?.addEventListener("input", (e) => { promptForm.content = (e.target as HTMLTextAreaElement).value; });
    $("#btn-prompt-save")?.addEventListener("click", async () => {
      const shortcut = promptForm.shortcut.trim().replace(/^\//, "").replace(/\s+/g, "");
      const content = promptForm.content.trim();
      if (!shortcut || !content) { toast(T("Shortcut dan isi prompt wajib diisi.")); return; }
      const ok = await call("save_prompt_template", { id: m.id, shortcut, title: promptForm.title.trim() || shortcut, content });
      if (ok) { toast(T("Shortcut disimpan.")); modal = { kind: "none" }; render(); }
    });
  }
  if (m.kind === "agentEditor") {
    document.querySelectorAll<HTMLElement>("[data-agent-kind]").forEach((el) => el.addEventListener("click", () => {
      agentForm.kind = el.dataset.agentKind as "openai_api" | "local_cli";
      render();
    }));
    $("#agent-name")?.addEventListener("input", (e) => { agentForm.name = (e.target as HTMLInputElement).value; });
    $("#agent-baseurl")?.addEventListener("input", (e) => { agentForm.baseUrl = (e.target as HTMLInputElement).value; });
    $("#agent-apikey")?.addEventListener("input", (e) => { agentForm.apiKey = (e.target as HTMLInputElement).value; });
    $("#agent-model")?.addEventListener("input", (e) => { agentForm.model = (e.target as HTMLInputElement).value; });
    $("#agent-command")?.addEventListener("input", (e) => { agentForm.command = (e.target as HTMLInputElement).value; });
    $("#agent-args")?.addEventListener("input", (e) => { agentForm.args = (e.target as HTMLInputElement).value; });
    $("#agent-workdir")?.addEventListener("input", (e) => { agentForm.workdir = (e.target as HTMLInputElement).value; });
    $("#btn-agent-save")?.addEventListener("click", async () => {
      if (!agentForm.name.trim()) { toast(T("Nama agen wajib diisi.")); return; }
      const ok = await call("upsert_external_agent", {
        id: m.id,
        kind: agentForm.kind,
        name: agentForm.name.trim(),
        baseUrl: agentForm.baseUrl.trim(),
        apiKey: agentForm.apiKey.trim(),
        model: agentForm.model.trim(),
        command: agentForm.command.trim(),
        args: agentForm.args.trim() ? agentForm.args.trim().split(/\s+/) : [],
        workdir: agentForm.workdir.trim() || null,
      });
      if (ok) { toast(T("Agen disimpan.")); modal = { kind: "none" }; render(); }
    });
  }
  if (m.kind === "announce") {
    $("#announce-text")?.addEventListener("input", (e) => { announceDraft = (e.target as HTMLTextAreaElement).value; });
    $("#btn-announce-send")?.addEventListener("click", async () => {
      const text = announceDraft.trim();
      if (!text) { toast("Tulis isi pengumumannya dulu ya."); return; }
      const main = mainGroup();
      if (!main) { toast("Grup belum tersedia. Tambahkan akun dulu."); return; }
      modal = { kind: "none" };
      openRoom({ kind: "group", id: main.id });
      await sendGroupText(text.startsWith("@") ? text : `@all ${text}`);
      announceDraft = "";
    });
  }
}
function bindPinPad(onFull: () => void) {
  document.querySelectorAll<HTMLElement>("[data-pin]").forEach((el) => el.addEventListener("click", () => {
    const k = el.dataset.pin as string;
    if (k === "⌫") pinEntry = pinEntry.slice(0, -1);
    else if (pinEntry.length < 4) pinEntry += k;
    pinErr = "";
    if (pinEntry.length === 4) { onFull(); return; }
    render();
  }));
}
function bindLock() {
  $("#btn-biometric")?.addEventListener("click", () => { void tryBiometricUnlock(); });
  if (store.biometric && store.pinHash && !biometricTried) { biometricTried = true; window.setTimeout(() => { void tryBiometricUnlock(); }, 350); }
  bindPinPad(async () => {
    const h = await sha256(pinEntry);
    if (h === store.pinHash) { locked = false; pinEntry = ""; pinErr = ""; render(); }
    else { pinErr = "PIN salah, coba lagi."; pinEntry = ""; render(); }
  });
}

// ---------- scheduled work ----------
async function runSchedulers() {
  // Pesan terjadwal tidak dikirim di tengah verifikasi login.
  if (loginGuardActive() || snapshot?.switchingAccount) return;
  const now = new Date();
  const today = dateISO(now);
  const hhmm = fmtTimeInput(now.getTime());
  for (const s of store.schedMsgs) {
    if (s.days.includes(now.getDay()) && s.time === hhmm && s.lastSentDate !== today) {
      const g = groupById(s.groupId);
      if (!g) continue;
      s.lastSentDate = today; saveStore();
      const targets = parseTargets(s.text, g);
      await call("send_group_message", { groupId: g.id, content: s.text, targetMembers: targets, autoChannels: null });
      if (room?.kind === "group" && room.id === g.id) forceScrollBottom = true;
      render();
    }
  }
  if (store.notif.tayang && store.notif.enabled) {
    const todaySlots = store.schedule[today] ?? {};
    for (const [ak, slots] of Object.entries(todaySlots)) {
      for (const s of slots) {
        if (s.time === hhmm && !store.notifiedSlots[`${today}|${ak}|${s.id}`]) {
          store.notifiedSlots[`${today}|${ak}|${s.id}`] = true; saveStore();
          await notifySlotTayang(ak, s, false);
        }
      }
    }
  }
}

// ---------- init ----------
let announceDraft = "";
function mainGroup(): GroupChatRecord | undefined {
  return (snapshot?.groupChats ?? []).find((g) => g.name === "NexoraTalk") ?? snapshot?.groupChats[0];
}
function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 880;
    g.gain.value = 0.06;
    o.connect(g); g.connect(ctx.destination);
    o.start();
    window.setTimeout(() => { o.stop(); void ctx.close(); }, 160);
  } catch { /* abaikan */ }
}
function showFatalError(err: unknown) {
  const app = document.getElementById("app");
  if (!app) return;
  const msg = err instanceof Error ? err.message : String(err);
  app.innerHTML = `<div style="padding:28px 20px;text-align:center;font-family:sans-serif">
    <div style="font-size:40px">💬</div>
    <div style="font-weight:800;font-size:17px;margin:10px 0 6px">NexoraTalk</div>
    <div style="color:#666;font-size:13px">Terjadi kesalahan saat membuka aplikasi.</div>
    <div style="color:#999;font-size:11px;margin-top:8px;word-break:break-word">${msg.replace(/</g, "&lt;")}</div>
    <button onclick="location.reload()" style="margin-top:16px;padding:10px 22px;border-radius:12px;border:0;background:#2f6fde;color:#fff;font-weight:700">Muat ulang</button>
  </div>`;
}
async function init() {
  try {
    await initInner();
  } catch (e) {
    showFatalError(e);
  }
}
async function initInner() {
  bindViewportSync();
  mockMode = params.get("mock") === "1" || !("__TAURI_INTERNALS__" in window);
  void invoke("diag_log", { message: "init: mulai" }).catch(() => {});
  // Listener dipasang sebelum mengambil state awal agar snapshot yang
  // dipancarkan Rust selama pengambilan state tidak hilang (paritas Nexora).
  if (!mockMode) {
    try {
      await listen<ManagerSnapshot>("manager-state-changed", (e) => { snapshot = e.payload; onSnapshot(); render(); });
      await listen<AiReplyNotificationPayload>("ai-reply-notify", (e) => {
        if (!store.notif.enabled || !e.payload?.playSound) return;
        if (store.notif.tagOnly) {
          const txt = `${e.payload.title} ${e.payload.body}`;
          if (!txt.includes("@" + store.ownerName) && !/@all\b/i.test(txt)) return;
        }
        beep();
      });
      await listen("notification-open-target", () => { tab = "chat"; room = null; render(); });
    } catch { /* event opsional */ }
  }
  await call("get_manager_state");
  // Samakan zoom backend dengan pilihan ukuran huruf tersimpan agar
  // ukuran tetap sama setelah aplikasi dibuka ulang.
  if (!mockMode && snapshot && (snapshot.settings?.uiZoomPercent ?? 100) !== fontZoomPercent()) {
    void call("set_ui_zoom", { zoomPercent: fontZoomPercent(), persist: true });
  }
  void invoke("diag_log", { message: "init: get_manager_state ok" }).catch(() => {});
  if (mockMode) {
    const t = params.get("tab");
    if (t === "dashboard" || t === "anggota" || t === "pengaturan") tab = t;
    const pg = params.get("page");
    if (pg === "profil" || pg === "jaringan" || pg === "tema" || pg === "keamanan" || pg === "notifikasi" || pg === "bahasa" || pg === "tentang") { tab = "pengaturan"; settingsPage = pg; }
    const theme = params.get("theme");
    if (theme === "pixel" || theme === "simpel" || theme === "teal" || theme === "kertas") store.theme = theme;
    const langP = params.get("lang");
    if (langP && ["id", "en", "zh", "ja", "ko", "ar", "hi", "es", "fr", "de", "pt", "ru"].includes(langP)) store.lang = langP as LangId;
    const rm = params.get("room");
    if (rm === "g-main") room = { kind: "group", id: "g-main" };
    else if (rm?.startsWith("d:")) room = { kind: "direct", uuid: rm.slice(2) };
  }
  if (store.pinHash && !mockMode) { locked = true; biometricTried = false; }
  render();
  void invoke("diag_log", { message: "init: render pertama ok" }).catch(() => {});
  window.setInterval(() => { void runSchedulers(); }, 20000);
  window.setInterval(() => { if (!mockMode && !loginGuardActive() && !snapshot?.switchingAccount) void call("trigger_quota_sync"); }, 30 * 60 * 1000);
  // Gambar lampiran yang benar-benar gagal dimuat diganti chip nama berkas
  // (bukan ikon rusak / teks alt). Event error tidak membuih, jadi dengarkan
  // di fase capture.
  document.addEventListener("error", (e) => {
    const t = e.target as HTMLElement | null;
    if (t && t.tagName === "IMG" && t.classList.contains("media")) {
      t.style.display = "none";
      const fb = t.parentElement?.querySelector(".media-fallback") as HTMLElement | null;
      if (fb) fb.hidden = false;
    }
  }, true);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (store.pinHash && hiddenAt && Date.now() - hiddenAt > 30000) { locked = true; pinEntry = ""; biometricTried = false; render(); }
  });
}
void init();
