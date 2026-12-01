package com.tingzhang.ledger.bridge

import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.tingzhang.ledger.payment.FakePaymentActivity
import com.tingzhang.ledger.payment.PaymentCaptureStore
import com.tingzhang.ledger.storage.ApkUpdater
import com.tingzhang.ledger.storage.LedgerPaths
import com.tingzhang.ledger.storage.WwwUpdater
import com.tingzhang.ledger.widget.LedgerWidgetProvider
import com.tingzhang.ledger.widget.WidgetDataStore
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors

/**
 * JS Bridge：业务在 www，系统能力在此。
 * 约定：所有方法入参/出参尽量用 JSON 字符串，便于排查。
 */
class LedgerJsBridge(
    private val activity: AppCompatActivity,
    private val store: PaymentCaptureStore,
    private val reloadWebView: () -> Unit,
    private val isA11yEnabled: () -> Boolean,
) {
    private val main = Handler(Looper.getMainLooper())
    private val io = Executors.newSingleThreadExecutor()

    @JavascriptInterface
    fun getPaths(): String {
        val root = LedgerPaths.rootDir(activity)
        val o = JSONObject()
        o.put("root", root.absolutePath)
        o.put("www", LedgerPaths.wwwDir(activity).absolutePath)
        o.put("data", LedgerPaths.dataDir(activity).absolutePath)
        return o.toString()
    }

    /** 相对 data 目录读文本；文件不存在返回空串。 */
    @JavascriptInterface
    fun readText(relPath: String): String {
        val f = safeDataFile(relPath) ?: return ""
        if (!f.exists()) return ""
        return f.readText(Charsets.UTF_8)
    }

    @JavascriptInterface
    fun writeText(relPath: String, content: String): String {
        return try {
            val f = safeDataFile(relPath) ?: return err("非法路径")
            f.parentFile?.mkdirs()
            f.writeText(content ?: "", Charsets.UTF_8)
            ok()
        } catch (t: Throwable) {
            err(t.message ?: "写入失败")
        }
    }

    @JavascriptInterface
    fun toast(msg: String) {
        main.post {
            Toast.makeText(activity, msg, Toast.LENGTH_SHORT).show()
        }
    }

    @JavascriptInterface
    fun isAccessibilityEnabled(): Boolean = isA11yEnabled()

    @JavascriptInterface
    fun openAccessibilitySettings() {
        main.post {
            activity.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
        }
    }

    @JavascriptInterface
    fun setCaptureEnabled(enabled: Boolean) {
        store.setCaptureEnabled(enabled)
    }

    @JavascriptInterface
    fun isCaptureEnabled(): Boolean = store.isCaptureEnabled()

    @JavascriptInterface
    fun drainPaymentQueue(): String {
        val arr = JSONArray()
        store.drain().forEach { arr.put(it) }
        return arr.toString()
    }

    @JavascriptInterface
    fun updateWidget(json: String): String {
        return try {
            val o = JSONObject(json)
            val ws = WidgetDataStore(activity)
            if (o.has("todaySpend")) ws.todaySpend = o.getDouble("todaySpend")
            if (o.has("balance")) ws.balance = o.getDouble("balance")
            if (o.has("dailyBudget")) ws.dailyBudget = o.getDouble("dailyBudget")
            if (o.has("periodLabel")) ws.periodLabel = o.getString("periodLabel")
            main.post { LedgerWidgetProvider.refreshAll(activity) }
            ok()
        } catch (t: Throwable) {
            err(t.message ?: "updateWidget failed")
        }
    }

    @JavascriptInterface
    fun getWwwVersion(): String {
        val f = File(LedgerPaths.dataDir(activity), "www_version.txt")
        if (!f.exists()) {
            // 尝试读 www/version.json
            val v = File(LedgerPaths.wwwDir(activity), "version.json")
            if (v.exists()) {
                try {
                    return JSONObject(v.readText()).optString("version", "unknown")
                } catch (_: Exception) {
                }
            }
            return "unknown"
        }
        return f.readText(Charsets.UTF_8).trim()
    }

    @JavascriptInterface
    fun setWwwVersion(version: String): String {
        val f = File(LedgerPaths.dataDir(activity), "www_version.txt")
        f.writeText(version.trim(), Charsets.UTF_8)
        return ok()
    }

    /**
     * 异步更新 www。完成后通过 evaluateJavascript 回调 window.__onWwwUpdateResult
     * 入参 JSON：{ zipUrl, wwwSubdir?, version?, authToken? }
     */
    @JavascriptInterface
    fun updateWwwFromUrl(json: String) {
        io.execute {
            val result = try {
                val o = JSONObject(json)
                val zipUrl = o.getString("zipUrl")
                val subRaw = o.optString("wwwSubdir", "")
                val sub = if (subRaw.isBlank()) null else subRaw
                val version = o.optString("version", "")
                val token = o.optString("authToken", "")
                val r = WwwUpdater.updateFromZipUrl(
                    activity,
                    zipUrl,
                    sub,
                    if (token.isBlank()) null else token,
                )
                if (r.ok && version.isNotBlank()) {
                    File(LedgerPaths.dataDir(activity), "www_version.txt")
                        .writeText(version, Charsets.UTF_8)
                }
                JSONObject().put("ok", r.ok).put("message", r.message).toString()
            } catch (t: Throwable) {
                JSONObject().put("ok", false).put("message", t.message ?: "失败").toString()
            }
            main.post {
                (activity as? com.tingzhang.ledger.MainActivity)
                    ?.notifyWwwUpdate(result)
            }
        }
    }

    @JavascriptInterface
    fun reloadWebView() {
        main.post { reloadWebView.invoke() }
    }

    /** 返回当前壳 APK 版本：{ versionCode, versionName } */
    @JavascriptInterface
    fun getAppVersion(): String {
        return try {
            val pm = activity.packageManager
            val info = if (android.os.Build.VERSION.SDK_INT >= 33) {
                pm.getPackageInfo(
                    activity.packageName,
                    android.content.pm.PackageManager.PackageInfoFlags.of(0),
                )
            } else {
                @Suppress("DEPRECATION")
                pm.getPackageInfo(activity.packageName, 0)
            }
            val code = if (android.os.Build.VERSION.SDK_INT >= 28) {
                info.longVersionCode
            } else {
                @Suppress("DEPRECATION")
                info.versionCode.toLong()
            }
            JSONObject()
                .put("versionCode", code)
                .put("versionName", info.versionName ?: "")
                .toString()
        } catch (t: Throwable) {
            JSONObject()
                .put("versionCode", 0)
                .put("versionName", "?")
                .put("message", t.message ?: "")
                .toString()
        }
    }

    /**
     * 异步下载并安装 APK。完成后回调 window.__onApkUpdateResult
     * 入参 JSON：{ apkUrl }
     */
    @JavascriptInterface
    fun updateApkFromUrl(json: String) {
        io.execute {
            val result = try {
                val o = JSONObject(json)
                val apkUrl = o.getString("apkUrl")
                val r = ApkUpdater.downloadAndInstall(activity, apkUrl)
                JSONObject().put("ok", r.ok).put("message", r.message).toString()
            } catch (t: Throwable) {
                JSONObject().put("ok", false).put("message", t.message ?: "失败").toString()
            }
            main.post {
                (activity as? com.tingzhang.ledger.MainActivity)
                    ?.notifyApkUpdate(result)
            }
        }
    }

    @JavascriptInterface
    fun openFakePayment(amount: String, merchant: String) {
        main.post {
            activity.startActivity(
                Intent(activity, FakePaymentActivity::class.java)
                    .putExtra(FakePaymentActivity.EXTRA_AMOUNT, amount)
                    .putExtra(FakePaymentActivity.EXTRA_MERCHANT, merchant),
            )
        }
    }

    private fun safeDataFile(relPath: String): File? {
        val clean = relPath.replace('\\', '/').trim().trimStart('/')
        if (clean.contains("..") || clean.startsWith("www/", true)) return null
        val base = LedgerPaths.dataDir(activity).canonicalFile
        val f = File(base, clean).canonicalFile
        if (!f.path.startsWith(base.path)) return null
        return f
    }

    private fun ok(): String = JSONObject().put("ok", true).toString()
    private fun err(msg: String): String =
        JSONObject().put("ok", false).put("message", msg).toString()
}
