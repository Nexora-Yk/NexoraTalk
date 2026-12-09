package com.ldjx.accountmanager

import android.Manifest
import android.app.Activity
import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.ExifInterface
import android.net.Uri
import android.net.VpnService
import android.util.Base64
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PersistableBundle
import android.provider.Settings
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.browser.customtabs.CustomTabsClient
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.webkit.ProfileStore
import androidx.webkit.WebViewFeature
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Channel
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.Locale
import java.util.concurrent.atomic.AtomicInteger
import kotlin.concurrent.thread

internal fun isVpnActive(context: android.content.Context): Boolean {
    return try {
        val cm = context.getSystemService(ConnectivityManager::class.java) ?: return false
        val network = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(network) ?: return false
        caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)
    } catch (_: Throwable) {
        false
    }
}

internal object AccountSessionLanguage {
    @Volatile
    var english = Locale.getDefault().language != "zh"

    fun text(chinese: String, english: String): String = if (this.english) english else chinese
}

@InvokeArg
class OpenVpnAppArgs {
    var packageName: String = ""
}

@InvokeArg
class SetAppIconArgs {
    var iconId: String = "mahkota"
}

@InvokeArg
class DecodePhotoArgs {
    var base64Data: String = ""
    var maxDim: Int = 256
    var square: Boolean = false
}

internal val APP_ICON_ALIASES = linkedMapOf(
    "mahkota" to "IconMahkota",
    "gerbang" to "IconGerbang",
    "bulan" to "IconBulan",
    "senja" to "IconSenja",
)

@InvokeArg
class UiLanguageArgs {
    var english: Boolean = false
}

@InvokeArg
class SubscribeEventsArgs {
    lateinit var channel: Channel
}

@InvokeArg
class OpenSessionArgs {
    var providerId: String = ""
    var providerName: String = ""
    var uuid: String = ""
    var alias: String = ""
    var autoAlias: Boolean = false
    var entryUrl: String = ""
    var allowedHosts: Array<String> = emptyArray()
    var proxyUrl: String? = null
    var timezone: String? = null
    var timezoneInitScript: String? = null
    var switchSeq: Long = 0L
    var viewInstanceId: Long = 0L
    var isColdStart: Boolean = false
}

@InvokeArg
class UpdateTitleArgs {
    var switchSeq: Long = 0L
    var title: String = ""
}

@InvokeArg
class CloseSessionArgs {
    var switchSeq: Long = 0L
}

@InvokeArg
class DeleteProfileArgs {
    var uuid: String = ""
}

@InvokeArg
class CopyProfileCookieArgs {
    var uuid: String = ""
    var url: String = ""
    var text: String? = null
}

@InvokeArg
class MobileCookieSpecArg {
    var name: String = ""
    var value: String = ""
    var domain: String = ""
    var path: String = "/"
    var secure: Boolean = true
    var httpOnly: Boolean = false
    var sameSite: String? = null
    var maxAgeSecs: Long? = null
}

@InvokeArg
class ImportProfileCookiesArgs {
    var uuid: String = ""
    var url: String = ""
    var cookies: Array<String> = emptyArray()
    var cookieSpecs: Array<MobileCookieSpecArg> = emptyArray()
}

@InvokeArg
class ExportProfileCookiesArgs {
    var uuid: String = ""
    var allowedHosts: Array<String> = emptyArray()
    var urls: Array<String> = emptyArray()
}

@InvokeArg
class OpenExternalUrlArgs {
    var url: String = ""
}

@InvokeArg
class FetchTextArgs {
    var url: String = ""
    var userAgent: String = ""
    var accept: String? = null
}

@InvokeArg
class HttpRequestArgs {
    var method: String = "GET"
    var url: String = ""
    var headers: Map<String, String>? = null
    var body: String? = null
}

@InvokeArg
class DownloadApkArgs {
    var url: String = ""
    var sha256: String? = null
    var filename: String = ""
    var userAgent: String = ""
}

@InvokeArg
class RecognizeSpeechArgs {
    var lang: String = "id-ID"
    var timeoutMs: Long = 14000L
}

@InvokeArg
class SpeakTextArgs {
    var text: String = ""
    var lang: String = "id-ID"
    var speaker: Boolean = true
}

@InvokeArg
class SetCallSpeakerArgs {
    var enabled: Boolean = false
}

@TauriPlugin
class AccountSessionPlugin(private val activity: Activity) : Plugin(activity) {
    @Volatile
    private var lastDownloadedUrl: String? = null

    @Volatile
    private var lastDownloadedPath: String? = null

    private val speechHandler = Handler(Looper.getMainLooper())
    @Volatile private var speechRecognizer: SpeechRecognizer? = null
    @Volatile private var speechInvoke: Invoke? = null
    @Volatile private var speechDone = true
    @Volatile private var speechPartial = ""
    @Volatile private var speechTimeout: Runnable? = null
    @Volatile private var textToSpeech: TextToSpeech? = null
    @Volatile private var ttsReady = false
    @Volatile private var ttsInvoke: Invoke? = null
    @Volatile private var ttsUtteranceId: String? = null
    @Volatile private var ttsTimeout: Runnable? = null
    private val ttsInitCallbacks = mutableListOf<(Boolean) -> Unit>()
    @Volatile private var previousAudioMode: Int? = null
    @Volatile private var previousSpeakerphone: Boolean? = null

    @Command
    fun setUiLanguage(invoke: Invoke) {
        AccountSessionLanguage.english = invoke.parseArgs(UiLanguageArgs::class.java).english
        invoke.resolve(JSObject())
    }

    @Command
    fun subscribeEvents(invoke: Invoke) {
        val args = invoke.parseArgs(SubscribeEventsArgs::class.java)
        AccountSessionCoordinator.setEventChannel(args.channel)
        invoke.resolve(JSObject())
    }

    @Command
    fun checkCapabilities(invoke: Invoke) {
        activity.runOnUiThread {
            try {
                val supported = WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)
                val profiles = JSArray()
                if (supported) {
                    for (name in ProfileStore.getInstance().allProfileNames) {
                        profiles.put(name)
                    }
                }
                val ret = JSObject().apply {
                    put("multiProfileSupported", supported)
                    put("profileNames", profiles)
                }
                invoke.resolve(ret)
            } catch (t: Throwable) {
                invoke.reject(t.message ?: "检测 Android WebView 能力异常")
            }
        }
    }

    @Command
    fun openAccountSession(invoke: Invoke) {
        try {
            val args = invoke.parseArgs(OpenSessionArgs::class.java)
            activity.runOnUiThread {
                try {
                    if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
                        invoke.reject("系统 WebView 不支持 MULTI_PROFILE")
                        return@runOnUiThread
                    }
                    if (args.isColdStart) {
                        val allNames = ProfileStore.getInstance().allProfileNames
                        if (!allNames.contains(args.uuid)) {
                            invoke.reject("已提交账号的 Profile 不存在")
                            return@runOnUiThread
                        }
                    }

                    val spec = AndroidAccountSessionSpec(
                        providerId = args.providerId,
                        providerName = args.providerName,
                        uuid = args.uuid,
                        alias = args.alias,
                        autoAlias = args.autoAlias,
                        entryUrl = args.entryUrl,
                        allowedHosts = args.allowedHosts.toList(),
                        timezone = args.timezone,
                        timezoneInitScript = args.timezoneInitScript,
                        proxyUrl = args.proxyUrl,
                        switchSeq = args.switchSeq,
                        viewInstanceId = args.viewInstanceId,
                        isColdStart = args.isColdStart,
                    )

                    val existing = AccountSessionCoordinator.beginSession(spec)
                    if (!AccountSessionCoordinator.isCurrent(spec.switchSeq, spec.viewInstanceId)) {
                        invoke.reject("切换请求已过期")
                        return@runOnUiThread
                    }
                    if (existing != null && !existing.isFinishing && !existing.isDestroyed) {
                        existing.bindSessionSpec(spec)
                    } else {
                        val intent = Intent(activity, AccountWebActivity::class.java).apply {
                            addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
                        }
                        activity.startActivity(intent)
                    }
                    invoke.resolve(JSObject())
                } catch (t: Throwable) {
                    invoke.reject("打开账号会话失败: ${t.message ?: t.javaClass.simpleName}")
                }
            }
        } catch (t: Throwable) {
            invoke.reject("打开账号会话失败: ${t.message ?: t.javaClass.simpleName}")
        }
    }

    @Command
    fun getVpnStatus(invoke: Invoke) {
        activity.runOnUiThread {
            try {
                val out = JSObject()
                out.put("vpnActive", isVpnActive(activity))
                val apps = JSArray()
                val pm = activity.packageManager
                val intent = Intent(VpnService.SERVICE_INTERFACE)
                @Suppress("DEPRECATION")
                val services = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    pm.queryIntentServices(
                        intent,
                        android.content.pm.PackageManager.ResolveInfoFlags.of(0L),
                    )
                } else {
                    pm.queryIntentServices(intent, 0)
                }
                val seen = mutableSetOf<String>()
                for (info in services) {
                    val pkg = info.serviceInfo?.packageName ?: continue
                    if (pkg == activity.packageName || !seen.add(pkg)) continue
                    val label = runCatching {
                        pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
                    }.getOrDefault(pkg)
                    apps.put(JSObject().apply {
                        put("packageName", pkg)
                        put("label", label)
                    })
                }
                out.put("apps", apps)
                invoke.resolve(out)
            } catch (t: Throwable) {
                invoke.reject(t.message ?: "Tidak bisa membaca status VPN")
            }
        }
    }

    @Command
    fun openVpnApp(invoke: Invoke) {
        val args = invoke.parseArgs(OpenVpnAppArgs::class.java)
        activity.runOnUiThread {
            try {
                val launch = activity.packageManager.getLaunchIntentForPackage(args.packageName)
                if (launch == null) {
                    invoke.reject("Aplikasi VPN itu tidak bisa dibuka langsung")
                    return@runOnUiThread
                }
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                activity.startActivity(launch)
                invoke.resolve(JSObject())
            } catch (t: Throwable) {
                invoke.reject(t.message ?: "Tidak bisa membuka aplikasi VPN")
            }
        }
    }

    @Command
    fun openVpnSettings(invoke: Invoke) {
        activity.runOnUiThread {
            try {
                val intent = Intent(Settings.ACTION_VPN_SETTINGS).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                activity.startActivity(intent)
                invoke.resolve(JSObject())
            } catch (t: Throwable) {
                invoke.reject(t.message ?: "Tidak bisa membuka pengaturan VPN")
            }
        }
    }

    @Command
    fun setAppIcon(invoke: Invoke) {
        val args = invoke.parseArgs(SetAppIconArgs::class.java)
        activity.runOnUiThread {
            try {
                val target = APP_ICON_ALIASES[args.iconId]
                if (target == null) {
                    invoke.reject("Ikon tidak dikenal")
                    return@runOnUiThread
                }
                val pm = activity.packageManager
                val pkg = activity.packageName
                for ((id, alias) in APP_ICON_ALIASES) {
                    val state = if (id == args.iconId) {
                        PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                    } else {
                        PackageManager.COMPONENT_ENABLED_STATE_DISABLED
                    }
                    pm.setComponentEnabledSetting(
                        ComponentName(pkg, "$pkg.$alias"),
                        state,
                        PackageManager.DONT_KILL_APP,
                    )
                }
                invoke.resolve(JSObject().apply { put("iconId", args.iconId) })
            } catch (t: Throwable) {
                invoke.reject(t.message ?: "Tidak bisa mengganti ikon aplikasi")
            }
        }
    }

    // Dekode foto pilihan galeri di sisi native: BitmapFactory menangani
    // jpg/png/webp/heic, rotasi EXIF diterapkan, lalu gambar diperkecil
    // (persegi tengah untuk foto profil) dan dikembalikan sebagai data URL
    // JPEG. Jalur canvas WebView gagal untuk sebagian foto (blob: terhalang
    // CSP, HEIC, foto sangat besar) sehingga native adalah jalur utama.
    @Command
    fun decodePhoto(invoke: Invoke) {
        val args = invoke.parseArgs(DecodePhotoArgs::class.java)
        thread {
            try {
                val raw = args.base64Data
                if (raw.isEmpty() || raw.length > 42_000_000) {
                    invoke.reject("Foto terlalu besar (maks 30 MB)")
                    return@thread
                }
                val bytes = Base64.decode(raw, Base64.DEFAULT)
                val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
                if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
                    invoke.reject("Foto itu tidak bisa dibaca. Coba foto lain ya.")
                    return@thread
                }
                val maxDim = args.maxDim.coerceIn(64, 2048)
                var sample = 1
                while (bounds.outWidth / (sample * 2) >= maxDim && bounds.outHeight / (sample * 2) >= maxDim) {
                    sample *= 2
                }
                val opts = BitmapFactory.Options().apply { inSampleSize = sample }
                var bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
                    ?: run {
                        invoke.reject("Foto itu tidak bisa dibaca. Coba foto lain ya.")
                        return@thread
                    }
                // Rotasi EXIF (foto kamera HP sering tersimpan miring).
                try {
                    val exif = ExifInterface(java.io.ByteArrayInputStream(bytes))
                    val orientation = exif.getAttributeInt(
                        ExifInterface.TAG_ORIENTATION,
                        ExifInterface.ORIENTATION_NORMAL,
                    )
                    val matrix = Matrix()
                    when (orientation) {
                        ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
                        ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
                        ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
                        ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.postScale(-1f, 1f)
                        ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.postScale(1f, -1f)
                    }
                    if (!matrix.isIdentity) {
                        val rotated = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, matrix, true)
                        if (rotated !== bmp) bmp.recycle()
                        bmp = rotated
                    }
                } catch (_: Throwable) {
                    // EXIF tidak terbaca: lanjut tanpa rotasi.
                }
                if (args.square) {
                    val side = minOf(bmp.width, bmp.height)
                    val x = (bmp.width - side) / 2
                    val y = (bmp.height - side) / 2
                    val cropped = Bitmap.createBitmap(bmp, x, y, side, side)
                    if (cropped !== bmp) bmp.recycle()
                    bmp = cropped
                }
                val longest = maxOf(bmp.width, bmp.height)
                if (longest > maxDim) {
                    val scale = maxDim.toFloat() / longest.toFloat()
                    val w = maxOf(1, (bmp.width * scale).toInt())
                    val h = maxOf(1, (bmp.height * scale).toInt())
                    val scaled = Bitmap.createScaledBitmap(bmp, w, h, true)
                    if (scaled !== bmp) bmp.recycle()
                    bmp = scaled
                }
                val out = ByteArrayOutputStream()
                bmp.compress(Bitmap.CompressFormat.JPEG, 85, out)
                val result = JSObject().apply {
                    put(
                        "dataUrl",
                        "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP),
                    )
                    put("width", bmp.width)
                    put("height", bmp.height)
                }
                bmp.recycle()
                invoke.resolve(result)
            } catch (t: Throwable) {
                invoke.reject(t.message ?: "Foto itu tidak bisa dibaca. Coba foto lain ya.")
            }
        }
    }

    @Command
    fun getAppIcon(invoke: Invoke) {
        activity.runOnUiThread {
            try {
                val pm = activity.packageManager
                val pkg = activity.packageName
                var current = "mahkota"
                for ((id, alias) in APP_ICON_ALIASES) {
                    val state = pm.getComponentEnabledSetting(ComponentName(pkg, "$pkg.$alias"))
                    val enabled = state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED ||
                        (state == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT && id == "mahkota")
                    if (enabled) {
                        current = id
                        break
                    }
                }
                invoke.resolve(JSObject().apply { put("iconId", current) })
            } catch (t: Throwable) {
                invoke.reject(t.message ?: "Tidak bisa membaca ikon aplikasi")
            }
        }
    }

    @Command
    fun updateAccountTitle(invoke: Invoke) {
        val args = invoke.parseArgs(UpdateTitleArgs::class.java)
        activity.runOnUiThread {
            AccountSessionCoordinator.markCommittedAndReveal(args.switchSeq, args.title)
            invoke.resolve(JSObject())
        }
    }

    @Command
    fun closeActiveSession(invoke: Invoke) {
        val args = invoke.parseArgs(CloseSessionArgs::class.java)
        activity.runOnUiThread {
            val previous = AccountSessionCoordinator.currentActiveSpec()
            val act = AccountSessionCoordinator.invalidateAndClose(args.switchSeq)
            act?.closeAndFinishFromManager(keepPage = previous != null && args.switchSeq > previous.switchSeq)
            invoke.resolve(JSObject())
        }
    }

    @Command
    fun deleteProfile(invoke: Invoke) {
        val args = invoke.parseArgs(DeleteProfileArgs::class.java)
        activity.runOnUiThread {
            try {
                if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
                    invoke.resolve(JSObject())
                    return@runOnUiThread
                }
                if (AccountSessionCoordinator.isUuidActive(args.uuid)) {
                    invoke.reject("目标 Profile 视图尚未销毁")
                    return@runOnUiThread
                }
                RecentAccountPages.discardProfile(args.uuid)
                val store = ProfileStore.getInstance()
                if (store.allProfileNames.contains(args.uuid)) {
                    val deleted = store.deleteProfile(args.uuid)
                    if (!deleted) {
                        invoke.reject("系统 Profile 正在被占用，待下次启动重试")
                        return@runOnUiThread
                    }
                }
                invoke.resolve(JSObject())
            } catch (t: Throwable) {
                invoke.reject(t.message ?: "删除 Android Profile 失败")
            }
        }
    }

    @Command
    fun copyProfileCookie(invoke: Invoke) {
        val args = invoke.parseArgs(CopyProfileCookieArgs::class.java)
        activity.runOnUiThread {
            try {
                val cookies = if (!args.text.isNullOrEmpty()) {
                    args.text!!
                } else {
                    if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
                        invoke.reject("系统 WebView 不支持 MULTI_PROFILE")
                        return@runOnUiThread
                    }
                    ProfileStore.getInstance().getProfile(args.uuid)
                        ?.cookieManager?.getCookie(args.url)
                }
                if (cookies.isNullOrEmpty()) {
                    invoke.reject("该账号暂无可复制的 Cookie，请先登录")
                    return@runOnUiThread
                }
                val clipboard = activity.getSystemService(ClipboardManager::class.java)
                if (clipboard == null) {
                    invoke.reject("无法写入系统剪贴板，请重试")
                    return@runOnUiThread
                }
                val clip = ClipData.newPlainText("Cookie", cookies)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    clip.description.extras = PersistableBundle().apply {
                        putBoolean(ClipDescription.EXTRA_IS_SENSITIVE, true)
                    }
                }
                clipboard.setPrimaryClip(clip)
                invoke.resolve(JSObject())
            } catch (error: Exception) {
                invoke.reject("复制 Cookie 失败，请稍后重试")
            }
        }
    }

    @Command
    fun importProfileCookies(invoke: Invoke) {
        val args = invoke.parseArgs(ImportProfileCookiesArgs::class.java)
        activity.runOnUiThread {
            try {
                if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
                    invoke.reject("系统 WebView 不支持 MULTI_PROFILE")
                    return@runOnUiThread
                }
                val cookieManager = ProfileStore.getInstance().getOrCreateProfile(args.uuid).cookieManager
                cookieManager.setAcceptCookie(true)
                val pairs = ArrayList<Pair<String, String>>()
                if (args.cookieSpecs.isNotEmpty()) {
                    for (spec in args.cookieSpecs) {
                        val name = spec.name.trim()
                        if (name.isEmpty()) continue
                        val rawDom = spec.domain.trim().lowercase()
                        val bareHost = rawDom.trimStart('.')
                        val targetUrl = if (bareHost.isNotEmpty() && !bareHost.contains('/') && !bareHost.contains(' ')) {
                            "https://$bareHost/"
                        } else {
                            args.url
                        }
                        val path = spec.path.ifBlank { "/" }
                        val maxAge = (spec.maxAgeSecs ?: 604800L).coerceIn(60L, 365L * 86400L)
                        val sb = StringBuilder()
                        sb.append(name).append('=').append(spec.value)
                        if (!name.startsWith("__Host-") && rawDom.startsWith(".")) {
                            sb.append("; Domain=").append(rawDom)
                        }
                        sb.append("; Path=").append(path)
                        sb.append("; Max-Age=").append(maxAge)
                        if (spec.secure) sb.append("; Secure")
                        if (spec.httpOnly) sb.append("; HttpOnly")
                        when (spec.sameSite?.trim()?.lowercase()) {
                            "lax" -> sb.append("; SameSite=Lax")
                            "strict" -> sb.append("; SameSite=Strict")
                            "none", "no_restriction" -> sb.append("; SameSite=None")
                        }
                        pairs.add(Pair(targetUrl, sb.toString()))
                    }
                } else {
                    for (header in args.cookies) {
                        if (header.isNotBlank()) {
                            val targetUrl = resolveCookieTargetUrl(header, args.url)
                            pairs.add(Pair(targetUrl, header))
                        }
                    }
                }
                if (pairs.isEmpty()) {
                    invoke.reject("未生成可写入 Android 容器的 Cookie，请检查格式")
                    return@runOnUiThread
                }
                RecentAccountPages.discardProfile(args.uuid)
                val remaining = AtomicInteger(pairs.size)
                for ((targetUrl, header) in pairs) {
                    cookieManager.setCookie(targetUrl, header) {
                        if (remaining.decrementAndGet() == 0) {
                            cookieManager.flush()
                            invoke.resolve(JSObject())
                        }
                    }
                }
            } catch (error: Exception) {
                invoke.reject("导入 Cookie 失败，请检查格式后重试")
            }
        }
    }

    private fun resolveCookieTargetUrl(header: String, fallbackUrl: String): String {
        val parts = header.split(';')
        for (i in 1 until parts.size) {
            val kv = parts[i].trim()
            if (kv.startsWith("domain=", ignoreCase = true)) {
                val rawDomain = kv.substring(7).trim().trim('.', ' ', '"')
                if (rawDomain.isNotEmpty() && !rawDomain.contains('/') && !rawDomain.contains(' ')) {
                    return "https://$rawDomain/"
                }
            }
        }
        return fallbackUrl
    }

    @Command
    fun exportProfileCookies(invoke: Invoke) {
        val args = invoke.parseArgs(ExportProfileCookiesArgs::class.java)
        activity.runOnUiThread {
            try {
                if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
                    invoke.reject("系统 WebView 不支持 MULTI_PROFILE")
                    return@runOnUiThread
                }
                val cookieManager = ProfileStore.getInstance().getProfile(args.uuid)?.cookieManager
                val arr = JSArray()
                val allowedSet = args.allowedHosts
                    .map { it.trim().trimStart('.').lowercase() }
                    .filter { it.isNotEmpty() }
                    .toSet()
                if (cookieManager != null) {
                    val seen = HashSet<String>()
                    for (rawUrl in args.urls) {
                        val u = rawUrl.trim()
                        if (u.isEmpty()) continue
                        val host = try {
                            Uri.parse(u).host?.lowercase()?.trimStart('.') ?: ""
                        } catch (_: Exception) {
                            ""
                        }
                        if (host.isEmpty()) continue
                        val rawCookie = cookieManager.getCookie(u) ?: continue
                        for (pair in rawCookie.split(';')) {
                            val trimmed = pair.trim()
                            val eqIdx = trimmed.indexOf('=')
                            if (eqIdx <= 0) continue
                            val name = trimmed.substring(0, eqIdx).trim()
                            val value = trimmed.substring(eqIdx + 1).trim()
                            if (name.isEmpty()) continue
                            val dedupKey = "$host|$name"
                            if (!seen.add(dedupKey)) continue
                            val exportedDomain = if (!name.startsWith("__Host-") && allowedSet.contains(host)) {
                                ".$host"
                            } else {
                                host
                            }
                            val item = JSObject().apply {
                                put("name", name)
                                put("value", value)
                                put("domain", exportedDomain)
                                put("path", "/")
                                put("secure", u.startsWith("https://", ignoreCase = true))
                                put("httpOnly", false)
                                put("maxAgeSecs", 604800L)
                            }
                            arr.put(item)
                        }
                    }
                }
                val ret = JSObject().apply {
                    put("cookies", arr)
                }
                invoke.resolve(ret)
            } catch (error: Exception) {
                invoke.reject("导出 Cookie 失败，请稍后重试")
            }
        }
    }

    @Command
    fun openExternalUrl(invoke: Invoke) {
        val args = invoke.parseArgs(OpenExternalUrlArgs::class.java)
        activity.runOnUiThread {
            try {
                val uri = Uri.parse(args.url)
                val scheme = uri.scheme?.lowercase() ?: ""
                if (scheme != "http" && scheme != "https") {
                    invoke.reject("仅允许打开 http/https 外部链接")
                    return@runOnUiThread
                }
                val intent = Intent(Intent.ACTION_VIEW, uri).apply {
                    addCategory(Intent.CATEGORY_BROWSABLE)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                activity.startActivity(intent)
                invoke.resolve(JSObject())
            } catch (t: Throwable) {
                invoke.reject(t.message ?: "无法调用系统浏览器打开链接")
            }
        }
    }

    @Command
    fun openAppSettings(invoke: Invoke) {
        activity.runOnUiThread {
            try {
                val intent = Intent(
                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.fromParts("package", activity.packageName, null)
                ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
                activity.startActivity(intent)
                invoke.resolve(JSObject())
            } catch (t: Throwable) {
                invoke.reject(t.message ?: "Tidak bisa membuka info aplikasi")
            }
        }
    }

    @Command
    fun biometricAvailable(invoke: Invoke) {
        activity.runOnUiThread {
            val out = JSObject()
            var available = false
            try {
                // API framework Android (tanpa dependensi androidx.biometric).
                if (Build.VERSION.SDK_INT >= 29) {
                    val mgr = activity.getSystemService(android.hardware.biometrics.BiometricManager::class.java)
                    @Suppress("DEPRECATION")
                    available = mgr?.canAuthenticate() == android.hardware.biometrics.BiometricManager.BIOMETRIC_SUCCESS
                } else if (Build.VERSION.SDK_INT >= 28) {
                    available = activity.packageManager.hasSystemFeature(android.content.pm.PackageManager.FEATURE_FINGERPRINT)
                }
            } catch (_: Throwable) {
                available = false
            }
            out.put("available", available)
            invoke.resolve(out)
        }
    }

    @Command
    fun authenticateBiometric(invoke: Invoke) {
        activity.runOnUiThread {
            try {
                if (Build.VERSION.SDK_INT < 28) {
                    val out = JSObject()
                    out.put("success", false)
                    invoke.resolve(out)
                    return@runOnUiThread
                }
                val executor = androidx.core.content.ContextCompat.getMainExecutor(activity)
                val prompt = android.hardware.biometrics.BiometricPrompt.Builder(activity)
                    .setTitle("NexoraTalk")
                    .setSubtitle("Buka dengan sidik jari")
                    .setNegativeButton("Pakai PIN", executor) { _, _ ->
                        val out = JSObject()
                        out.put("success", false)
                        invoke.resolve(out)
                    }
                    .build()
                prompt.authenticate(
                    android.os.CancellationSignal(),
                    executor,
                    object : android.hardware.biometrics.BiometricPrompt.AuthenticationCallback() {
                        override fun onAuthenticationSucceeded(result: android.hardware.biometrics.BiometricPrompt.AuthenticationResult) {
                            val out = JSObject()
                            out.put("success", true)
                            invoke.resolve(out)
                        }

                        override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                            val out = JSObject()
                            out.put("success", false)
                            invoke.resolve(out)
                        }

                        override fun onAuthenticationFailed() {
                            // Biarkan prompt tetap terbuka agar pengguna bisa mencoba lagi.
                        }
                    }
                )
            } catch (t: Throwable) {
                val out = JSObject()
                out.put("success", false)
                invoke.resolve(out)
            }
        }
    }

    @Command
    fun requestBatteryExemption(invoke: Invoke) {
        activity.runOnUiThread {
            try {
                val pm = activity.getSystemService(android.os.PowerManager::class.java)
                val already = pm?.isIgnoringBatteryOptimizations(activity.packageName) == true
                if (!already && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    val intent = Intent(
                        Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                        Uri.fromParts("package", activity.packageName, null)
                    ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
                    activity.startActivity(intent)
                }
                val out = JSObject()
                out.put("alreadyExempt", already)
                invoke.resolve(out)
            } catch (t: Throwable) {
                invoke.reject(t.message ?: "Tidak bisa meminta izin jalan di latar")
            }
        }
    }

    @Command
    fun openAuthTab(invoke: Invoke) {
        val args = invoke.parseArgs(OpenExternalUrlArgs::class.java)
        activity.runOnUiThread {
            try {
                val uri = Uri.parse(args.url)
                val scheme = uri.scheme?.lowercase() ?: ""
                if (scheme != "http" && scheme != "https") {
                    invoke.reject("仅允许打开 http/https 授权链接")
                    return@runOnUiThread
                }
                val customTabPkg = runCatching {
                    CustomTabsClient.getPackageName(activity, null)
                }.getOrNull()
                val customTabsIntent = CustomTabsIntent.Builder()
                    .setShowTitle(true)
                    .setShareState(CustomTabsIntent.SHARE_STATE_OFF)
                    .setInstantAppsEnabled(false)
                    .build()
                if (!customTabPkg.isNullOrBlank()) {
                    customTabsIntent.intent.`package` = customTabPkg
                }
                try {
                    customTabsIntent.launchUrl(activity, uri)
                } catch (_: Throwable) {
                    val fallback = Intent(Intent.ACTION_VIEW, uri).apply {
                        addCategory(Intent.CATEGORY_BROWSABLE)
                    }
                    activity.startActivity(fallback)
                }
                invoke.resolve(JSObject())
            } catch (t: Throwable) {
                invoke.reject(t.message ?: "无法打开授权弹窗")
            }
        }
    }

    @Command
    fun fetchText(invoke: Invoke) {
        val args = invoke.parseArgs(FetchTextArgs::class.java)
        thread(name = "maam-update-fetch") {
            var conn: HttpURLConnection? = null
            try {
                conn = openHttpConnection(args.url, args.userAgent, args.accept, 20_000)
                val status = conn.responseCode
                val stream = if (status in 200..299) conn.inputStream else conn.errorStream
                val body = if (stream != null) {
                    stream.use { input ->
                        val out = ByteArrayOutputStream()
                        val buf = ByteArray(8192)
                        var totalRead = 0
                        while (true) {
                            val n = input.read(buf)
                            if (n <= 0) break
                            totalRead += n
                            if (totalRead > 2 * 1024 * 1024) {
                                throw IllegalStateException("响应内容过大")
                            }
                            out.write(buf, 0, n)
                        }
                        out.toString(Charsets.UTF_8.name())
                    }
                } else {
                    ""
                }
                val ret = JSObject().apply {
                    put("status", status)
                    put("body", body)
                }
                invoke.resolve(ret)
            } catch (t: Throwable) {
                invoke.reject(t.message ?: "网络请求失败")
            } finally {
                conn?.disconnect()
            }
        }
    }

    @Command
    fun httpRequest(invoke: Invoke) {
        val args = invoke.parseArgs(HttpRequestArgs::class.java)
        thread(name = "maam-relay-http") {
            var conn: HttpURLConnection? = null
            try {
                val method = args.method.uppercase()
                if (method !in setOf("GET", "POST", "PUT", "DELETE", "HEAD", "OPTIONS")) {
                    throw IllegalArgumentException("不支持的 HTTP 方法")
                }
                val parsed = URL(args.url)
                val allowLocalHttp =
                    parsed.protocol.equals("http", ignoreCase = true) && isPrivateOrLocalHost(parsed.host ?: "")
                if (!parsed.protocol.equals("https", ignoreCase = true) && !allowLocalHttp) {
                    throw IllegalArgumentException("仅允许 HTTPS 或局域网内网 WebDAV 地址")
                }
                conn = (parsed.openConnection() as HttpURLConnection).apply {
                    instanceFollowRedirects = false
                    connectTimeout = 15_000
                    readTimeout = 30_000
                    requestMethod = method
                    useCaches = false
                    args.headers?.forEach { (k, v) ->
                        setRequestProperty(k, v)
                    }
                    if (args.body != null && (method == "POST" || method == "PUT")) {
                        doOutput = true
                        val bytes = args.body!!.toByteArray(Charsets.UTF_8)
                        setFixedLengthStreamingMode(bytes.size)
                        outputStream.use { it.write(bytes) }
                    }
                }
                val status = conn.responseCode
                val stream = if (status in 200..299) conn.inputStream else conn.errorStream
                val body = if (stream != null) {
                    stream.use { input ->
                        val out = ByteArrayOutputStream()
                        val buf = ByteArray(8192)
                        var totalRead = 0
                        while (true) {
                            val n = input.read(buf)
                            if (n <= 0) break
                            totalRead += n
                            if (totalRead > 16 * 1024 * 1024) {
                                throw IllegalStateException("响应内容过大")
                            }
                            out.write(buf, 0, n)
                        }
                        out.toString(Charsets.UTF_8.name())
                    }
                } else {
                    ""
                }
                val ret = JSObject().apply {
                    put("status", status)
                    put("body", body)
                }
                invoke.resolve(ret)
            } catch (t: Throwable) {
                invoke.reject(t.message ?: "网络请求失败")
            } finally {
                conn?.disconnect()
            }
        }
    }

    private fun isPrivateOrLocalHost(host: String): Boolean {
        val lower = host.trim().lowercase()
        if (lower == "localhost" || lower.endsWith(".local") || lower == "127.0.0.1" || lower == "::1" || lower == "[::1]") {
            return true
        }
        val parts = lower.split(".").mapNotNull { it.toIntOrNull() }
        if (parts.size != 4 || parts.any { it !in 0..255 }) {
            return false
        }
        if (parts[0] == 10 || parts[0] == 127) return true
        if (parts[0] == 192 && parts[1] == 168) return true
        if (parts[0] == 172 && parts[1] in 16..31) return true
        if (parts[0] == 169 && parts[1] == 254) return true
        return false
    }

    @Command
    fun downloadAndInstallApk(invoke: Invoke) {
        val args = invoke.parseArgs(DownloadApkArgs::class.java)
        thread(name = "maam-update-apk") {
            var conn: HttpURLConnection? = null
            val rawName = args.filename.substringAfterLast('/').substringAfterLast('\\').trim()
            val safeName = rawName
                .replace(Regex("""[^A-Za-z0-9._-]"""), "_")
                .trimStart('.')
                .ifEmpty { "update.apk" }
                .let { if (it.endsWith(".apk", ignoreCase = true)) it else "$it.apk" }
            val updatesDir = File(activity.cacheDir, "updates").apply { mkdirs() }
            val targetFile = File(updatesDir, safeName)
            val partFile = File(updatesDir, "$safeName.part")
            val expectedSha = args.sha256?.trim()?.lowercase()?.takeIf { it.isNotEmpty() }

            try {
                val canReuse = targetFile.exists() && targetFile.length() > 0L && (
                    (expectedSha != null && computeSha256Hex(targetFile) == expectedSha) ||
                        (expectedSha == null && lastDownloadedUrl == args.url && lastDownloadedPath == targetFile.absolutePath)
                )

                if (!canReuse) {
                    AccountSessionCoordinator.emitUpdateProgress(
                        stage = "downloading",
                        downloaded = 0L,
                        total = null,
                        percent = 0,
                        message = "正在连接下载服务器...",
                    )
                    conn = openHttpConnection(args.url, args.userAgent, null, 60_000)
                    val status = conn.responseCode
                    if (status !in 200..299) {
                        throw IllegalStateException("下载更新包失败（HTTP $status）")
                    }
                    val totalBytes = conn.contentLengthLong.takeIf { it > 0L }
                    val digest = MessageDigest.getInstance("SHA-256")
                    var downloaded = 0L
                    var lastEmitTime = 0L
                    var lastEmitPercent = -1

                    if (partFile.exists()) {
                        partFile.delete()
                    }
                    conn.inputStream.use { input ->
                        FileOutputStream(partFile).use { output ->
                            val buf = ByteArray(16 * 1024)
                            while (true) {
                                val n = input.read(buf)
                                if (n <= 0) break
                                output.write(buf, 0, n)
                                digest.update(buf, 0, n)
                                downloaded += n
                                val pct = totalBytes?.let { ((downloaded * 100L) / it).toInt().coerceIn(0, 100) }
                                val now = System.currentTimeMillis()
                                if (now - lastEmitTime >= 150L || (pct != null && pct != lastEmitPercent)) {
                                    lastEmitTime = now
                                    if (pct != null) lastEmitPercent = pct
                                    AccountSessionCoordinator.emitUpdateProgress(
                                        stage = "downloading",
                                        downloaded = downloaded,
                                        total = totalBytes,
                                        percent = pct,
                                        message = "正在下载安装包...",
                                    )
                                }
                            }
                            output.fd.sync()
                        }
                    }

                    AccountSessionCoordinator.emitUpdateProgress(
                        stage = "verifying",
                        downloaded = downloaded,
                        total = totalBytes,
                        percent = 100,
                        message = "正在校验安装包完整性...",
                    )
                    val actualSha = digest.digest().joinToString("") { "%02x".format(it) }
                    if (expectedSha != null && actualSha != expectedSha) {
                        partFile.delete()
                        throw IllegalStateException("安装包 SHA-256 校验失败，请重试")
                    }

                    if (targetFile.exists()) {
                        targetFile.delete()
                    }
                    if (!partFile.renameTo(targetFile)) {
                        FileInputStream(partFile).use { input ->
                            FileOutputStream(targetFile).use { output ->
                                input.copyTo(output)
                                output.fd.sync()
                            }
                        }
                        partFile.delete()
                    }

                    updatesDir.listFiles()?.forEach { f ->
                        if (f.name != targetFile.name) {
                            f.delete()
                        }
                    }
                    lastDownloadedUrl = args.url
                    lastDownloadedPath = targetFile.absolutePath
                }

                activity.runOnUiThread {
                    try {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.packageManager.canRequestPackageInstalls()) {
                            val permIntent = Intent(
                                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:${activity.packageName}"),
                            ).apply {
                                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            }
                            activity.startActivity(permIntent)
                            val msg = "请先开启“允许安装未知来源应用”，开启后返回再次点击安装"
                            AccountSessionCoordinator.emitUpdateProgress(
                                stage = "needs_permission",
                                downloaded = targetFile.length(),
                                total = targetFile.length(),
                                percent = 100,
                                message = msg,
                            )
                            val ret = JSObject().apply {
                                put("status", "needs_permission")
                                put("message", msg)
                            }
                            invoke.resolve(ret)
                            return@runOnUiThread
                        }

                        val apkUri = FileProvider.getUriForFile(
                            activity,
                            "${activity.packageName}.fileprovider",
                            targetFile,
                        )
                        val installIntent = Intent(Intent.ACTION_VIEW).apply {
                            setDataAndType(apkUri, "application/vnd.android.package-archive")
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        activity.startActivity(installIntent)
                        val msg = "已调起系统安装器，请按提示完成覆盖更新"
                        AccountSessionCoordinator.emitUpdateProgress(
                            stage = "ready",
                            downloaded = targetFile.length(),
                            total = targetFile.length(),
                            percent = 100,
                            message = msg,
                        )
                        val ret = JSObject().apply {
                            put("status", "installer_launched")
                            put("message", msg)
                        }
                        invoke.resolve(ret)
                    } catch (t: Throwable) {
                        val err = t.message ?: "调起系统安装器失败"
                        AccountSessionCoordinator.emitUpdateProgress("error", 0L, null, null, err)
                        invoke.reject(err)
                    }
                }
            } catch (t: Throwable) {
                if (partFile.exists()) {
                    partFile.delete()
                }
                val err = t.message ?: "下载更新包失败"
                AccountSessionCoordinator.emitUpdateProgress("error", 0L, null, null, err)
                invoke.reject(err)
            } finally {
                conn?.disconnect()
            }
        }
    }

    private fun openHttpConnection(
        rawUrl: String,
        userAgent: String,
        accept: String?,
        readTimeoutMs: Int,
    ): HttpURLConnection {
        var currentUrl = URL(rawUrl)
        if (!currentUrl.protocol.equals("https", ignoreCase = true)) {
            throw IllegalArgumentException("仅允许 HTTPS 更新地址")
        }
        for (hop in 0 until 10) {
            val conn = (currentUrl.openConnection() as HttpURLConnection).apply {
                connectTimeout = 15_000
                readTimeout = readTimeoutMs
                instanceFollowRedirects = false
                if (userAgent.isNotEmpty()) {
                    setRequestProperty("User-Agent", userAgent)
                }
                if (!accept.isNullOrEmpty()) {
                    setRequestProperty("Accept", accept)
                }
            }
            val code = conn.responseCode
            if (code == HttpURLConnection.HTTP_MOVED_PERM ||
                code == HttpURLConnection.HTTP_MOVED_TEMP ||
                code == HttpURLConnection.HTTP_SEE_OTHER ||
                code == 307 ||
                code == 308
            ) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                if (location.isNullOrEmpty()) {
                    throw IllegalStateException("重定向缺少 Location 头")
                }
                val nextUrl = URL(currentUrl, location)
                if (!nextUrl.protocol.equals("https", ignoreCase = true)) {
                    throw IllegalStateException("重定向到非 HTTPS 地址已被拒绝")
                }
                currentUrl = nextUrl
                continue
            }
            return conn
        }
        throw IllegalStateException("网络重定向次数过多")
    }

    private fun hasMicPermission(): Boolean {
        return ContextCompat.checkSelfPermission(activity, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
    }

    private fun finishSpeechInternal(text: String, error: String?) {
        if (speechDone) return
        speechDone = true
        speechTimeout?.let { speechHandler.removeCallbacks(it) }
        speechTimeout = null
        val inv = speechInvoke
        speechInvoke = null
        val rec = speechRecognizer
        speechRecognizer = null
        try { rec?.cancel() } catch (_: Throwable) {}
        try { rec?.destroy() } catch (_: Throwable) {}
        val out = JSObject().apply {
            put("text", text.trim())
            if (!error.isNullOrBlank()) put("error", error)
        }
        inv?.resolve(out)
    }

    private fun rejectSpeechInternal(message: String) {
        if (speechDone) return
        speechDone = true
        speechTimeout?.let { speechHandler.removeCallbacks(it) }
        speechTimeout = null
        val inv = speechInvoke
        speechInvoke = null
        val rec = speechRecognizer
        speechRecognizer = null
        try { rec?.cancel() } catch (_: Throwable) {}
        try { rec?.destroy() } catch (_: Throwable) {}
        inv?.reject(message)
    }

    private fun finishSpeech(text: String, error: String?) {
        if (Looper.myLooper() == Looper.getMainLooper()) finishSpeechInternal(text, error)
        else activity.runOnUiThread { finishSpeechInternal(text, error) }
    }

    private fun rejectSpeech(message: String) {
        if (Looper.myLooper() == Looper.getMainLooper()) rejectSpeechInternal(message)
        else activity.runOnUiThread { rejectSpeechInternal(message) }
    }

    @Command
    fun speechCapabilities(invoke: Invoke) {
        activity.runOnUiThread {
            val ttsAvailable = ttsReady || runCatching {
                @Suppress("DEPRECATION")
                activity.packageManager.queryIntentServices(Intent(TextToSpeech.Engine.INTENT_ACTION_TTS_SERVICE), 0).isNotEmpty()
            }.getOrDefault(false)
            val out = JSObject().apply {
                put("sttAvailable", SpeechRecognizer.isRecognitionAvailable(activity))
                put("ttsAvailable", ttsAvailable)
                put("micPermission", hasMicPermission())
            }
            invoke.resolve(out)
        }
    }

    @Command
    fun recognizeSpeechOnce(invoke: Invoke) {
        val args = invoke.parseArgs(RecognizeSpeechArgs::class.java)
        activity.runOnUiThread {
            if (!hasMicPermission()) {
                invoke.reject("Izin mikrofon belum diberikan. Izinkan mikrofon untuk NexoraTalk lalu coba lagi.")
                return@runOnUiThread
            }
            if (!SpeechRecognizer.isRecognitionAvailable(activity)) {
                invoke.reject("Pengenal suara Android tidak tersedia di perangkat ini")
                return@runOnUiThread
            }
            if (speechInvoke != null) {
                finishSpeechInternal("", "Pengenalan suara sebelumnya dibatalkan.")
            }
            try {
                val rec = SpeechRecognizer.createSpeechRecognizer(activity)
                speechRecognizer = rec
                speechInvoke = invoke
                speechDone = false
                speechPartial = ""
                rec.setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(params: Bundle?) {}
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(rmsdB: Float) {}
                    override fun onBufferReceived(buffer: ByteArray?) {}
                    override fun onEndOfSpeech() {}
                    override fun onError(error: Int) {
                        when (error) {
                            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> rejectSpeech("Izin mikrofon belum diberikan. Izinkan mikrofon untuk NexoraTalk lalu coba lagi.")
                            SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT, SpeechRecognizer.ERROR_SERVER -> rejectSpeech("Pengenal suara Android tidak bisa menjangkau layanan suara")
                            SpeechRecognizer.ERROR_AUDIO -> rejectSpeech("Mikrofon tidak bisa dipakai saat ini")
                            SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> finishSpeech("", "Pengenal suara sedang sibuk. Coba lagi ya.")
                            else -> finishSpeech(speechPartial, if (speechPartial.isBlank()) "Belum ada suara terdeteksi. Silakan bicara lagi." else null)
                        }
                    }
                    override fun onResults(results: Bundle?) {
                        val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim().orEmpty()
                        finishSpeech(text.ifBlank { speechPartial }, if (text.isBlank() && speechPartial.isBlank()) "Belum ada suara terdeteksi. Silakan bicara lagi." else null)
                    }
                    override fun onPartialResults(partialResults: Bundle?) {
                        val text = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim().orEmpty()
                        if (text.isNotBlank()) speechPartial = text
                    }
                    override fun onEvent(eventType: Int, params: Bundle?) {}
                })
                val lang = args.lang.ifBlank { "id-ID" }
                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang)
                    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
                    putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1200L)
                    putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 900L)
                    putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 800L)
                }
                val timeout = args.timeoutMs.coerceIn(3000L, 30000L)
                val runnable = Runnable {
                    finishSpeech(speechPartial, if (speechPartial.isBlank()) "Belum ada suara terdeteksi. Silakan bicara lagi." else null)
                }
                speechTimeout = runnable
                speechHandler.postDelayed(runnable, timeout)
                rec.startListening(intent)
            } catch (t: Throwable) {
                speechInvoke = null
                speechRecognizer = null
                speechDone = true
                invoke.reject(t.message ?: "Pengenal suara Android gagal dimulai")
            }
        }
    }

    @Command
    fun stopSpeechRecognition(invoke: Invoke) {
        activity.runOnUiThread {
            if (speechInvoke != null) {
                finishSpeechInternal(speechPartial, if (speechPartial.isBlank()) "Pengenalan suara dihentikan." else null)
            }
            invoke.resolve(JSObject())
        }
    }

    private fun configureTtsVoice(langTag: String) {
        val tts = textToSpeech ?: return
        try {
            val locale = Locale.forLanguageTag(langTag.ifBlank { "id-ID" })
            val result = tts.setLanguage(locale)
            if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
                tts.setLanguage(Locale("in", "ID"))
            }
            val voices = tts.voices ?: emptySet()
            val indonesianVoices = voices.filter {
                it.locale.language == "id" || it.locale.language == "in" || it.locale.toLanguageTag().startsWith("id")
            }
            val chosen = indonesianVoices.maxByOrNull { voice ->
                val label = (voice.name + " " + voice.features.joinToString(" ")).lowercase()
                var score = voice.quality
                if (label.contains("female") || label.contains("wanita") || label.contains("perempuan") || label.contains("gadis") || label.contains("hana")) score += 1000
                if (label.contains("male") || label.contains("pria") || label.contains("laki")) score -= 300
                score -= voice.latency / 10
                score
            }
            if (chosen != null) tts.voice = chosen
            tts.setPitch(1.05f)
            tts.setSpeechRate(1.0f)
        } catch (_: Throwable) {}
    }

    private fun ensureTts(callback: (Boolean) -> Unit) {
        activity.runOnUiThread {
            if (ttsReady && textToSpeech != null) {
                callback(true)
                return@runOnUiThread
            }
            ttsInitCallbacks.add(callback)
            if (textToSpeech != null) return@runOnUiThread
            try {
                textToSpeech = TextToSpeech(activity.applicationContext) { status ->
                    activity.runOnUiThread {
                        val ok = status == TextToSpeech.SUCCESS
                        ttsReady = ok
                        if (ok) configureTtsVoice("id-ID") else textToSpeech = null
                        val callbacks = ttsInitCallbacks.toList()
                        ttsInitCallbacks.clear()
                        callbacks.forEach { it(ok) }
                    }
                }
            } catch (_: Throwable) {
                ttsReady = false
                val callbacks = ttsInitCallbacks.toList()
                ttsInitCallbacks.clear()
                callbacks.forEach { it(false) }
            }
        }
    }

    private fun finishTtsInternal(ok: Boolean, errorMessage: String? = null) {
        val inv = ttsInvoke ?: return
        ttsInvoke = null
        ttsUtteranceId = null
        ttsTimeout?.let { speechHandler.removeCallbacks(it) }
        ttsTimeout = null
        if (ok) inv.resolve(JSObject().apply { put("ok", true) })
        else inv.reject(errorMessage ?: "Suara balasan gagal dibacakan")
    }

    private fun finishTts(ok: Boolean, errorMessage: String? = null) {
        if (Looper.myLooper() == Looper.getMainLooper()) finishTtsInternal(ok, errorMessage)
        else activity.runOnUiThread { finishTtsInternal(ok, errorMessage) }
    }

    private fun setCallSpeakerInternal(enabled: Boolean) {
        try {
            val am = activity.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
            if (previousAudioMode == null) {
                previousAudioMode = am.mode
                @Suppress("DEPRECATION")
                previousSpeakerphone = am.isSpeakerphoneOn
            }
            am.mode = AudioManager.MODE_IN_COMMUNICATION
            var routed = false
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val type = if (enabled) AudioDeviceInfo.TYPE_BUILTIN_SPEAKER else AudioDeviceInfo.TYPE_BUILTIN_EARPIECE
                val device = am.availableCommunicationDevices.firstOrNull { it.type == type }
                if (device != null) routed = am.setCommunicationDevice(device)
            }
            if (!routed) {
                @Suppress("DEPRECATION")
                am.isSpeakerphoneOn = enabled
            }
        } catch (_: Throwable) {}
    }

    private fun restoreCallAudioInternal() {
        try {
            val am = activity.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                am.clearCommunicationDevice()
            }
            am.mode = previousAudioMode ?: AudioManager.MODE_NORMAL
            @Suppress("DEPRECATION")
            am.isSpeakerphoneOn = previousSpeakerphone ?: false
            previousAudioMode = null
            previousSpeakerphone = null
        } catch (_: Throwable) {}
    }

    @Command
    fun speakText(invoke: Invoke) {
        val args = invoke.parseArgs(SpeakTextArgs::class.java)
        val text = args.text.trim().take(1400)
        if (text.isBlank()) {
            invoke.resolve(JSObject().apply { put("ok", true) })
            return
        }
        ensureTts { ok ->
            if (!ok) {
                invoke.reject("Text-to-speech Android tidak tersedia")
                return@ensureTts
            }
            activity.runOnUiThread {
                val tts = textToSpeech
                if (tts == null) {
                    invoke.reject("Text-to-speech Android tidak tersedia")
                    return@runOnUiThread
                }
                try {
                    configureTtsVoice(args.lang)
                    setCallSpeakerInternal(args.speaker)
                    try { tts.stop() } catch (_: Throwable) {}
                    finishTtsInternal(true)
                    val utteranceId = "nexoratalk-${System.currentTimeMillis()}"
                    ttsUtteranceId = utteranceId
                    ttsInvoke = invoke
                    tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                        override fun onStart(utteranceId: String?) {}
                        override fun onDone(utteranceId: String?) {
                            if (utteranceId == ttsUtteranceId) finishTts(true)
                        }
                        override fun onError(utteranceId: String?) {
                            if (utteranceId == ttsUtteranceId) finishTts(false, "Suara balasan gagal dibacakan")
                        }
                        override fun onError(utteranceId: String?, errorCode: Int) {
                            if (utteranceId == ttsUtteranceId) finishTts(false, "Suara balasan gagal dibacakan")
                        }
                        override fun onStop(utteranceId: String?, interrupted: Boolean) {
                            if (utteranceId == ttsUtteranceId) finishTts(true)
                        }
                    })
                    val params = Bundle().apply {
                        putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_VOICE_CALL)
                        putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f)
                    }
                    val timeoutMs = (text.length * 110L + 4000L).coerceIn(6000L, 120000L)
                    val runnable = Runnable {
                        try { tts.stop() } catch (_: Throwable) {}
                        finishTtsInternal(true)
                    }
                    ttsTimeout = runnable
                    speechHandler.postDelayed(runnable, timeoutMs)
                    val result = tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, utteranceId)
                    if (result != TextToSpeech.SUCCESS) {
                        finishTtsInternal(false, "Suara balasan gagal dibacakan")
                    }
                } catch (t: Throwable) {
                    finishTtsInternal(false, t.message ?: "Suara balasan gagal dibacakan")
                }
            }
        }
    }

    @Command
    fun stopSpeaking(invoke: Invoke) {
        activity.runOnUiThread {
            try { textToSpeech?.stop() } catch (_: Throwable) {}
            finishTtsInternal(true)
            invoke.resolve(JSObject())
        }
    }

    @Command
    fun setCallSpeaker(invoke: Invoke) {
        val args = invoke.parseArgs(SetCallSpeakerArgs::class.java)
        activity.runOnUiThread {
            if (args.enabled) setCallSpeakerInternal(true) else restoreCallAudioInternal()
            invoke.resolve(JSObject())
        }
    }

    @Command
    fun scanQrCode(invoke: Invoke) {
        activity.runOnUiThread {
            try {
                QrScannerBridge.setCallback { content, cancelled, error ->
                    if (error != null) {
                        invoke.reject(error)
                    } else {
                        val ret = JSObject().apply {
                            put("content", content ?: "")
                            put("cancelled", cancelled)
                        }
                        invoke.resolve(ret)
                    }
                }
                val intent = Intent(activity, QrScannerActivity::class.java)
                activity.startActivity(intent)
            } catch (t: Throwable) {
                invoke.reject(t.message ?: "无法打开扫码界面")
            }
        }
    }

    private fun computeSha256Hex(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        FileInputStream(file).use { input ->
            val buf = ByteArray(16 * 1024)
            while (true) {
                val n = input.read(buf)
                if (n <= 0) break
                digest.update(buf, 0, n)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }
}
