package com.tingzhang.ledger

import android.accessibilityservice.AccessibilityServiceInfo
import android.annotation.SuppressLint
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.view.accessibility.AccessibilityManager
import android.webkit.ConsoleMessage
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import com.tingzhang.ledger.bridge.LedgerJsBridge
import com.tingzhang.ledger.payment.PaymentCaptureBridge
import com.tingzhang.ledger.payment.PaymentCaptureStore
import com.tingzhang.ledger.payment.PaymentAccessibilityService
import com.tingzhang.ledger.storage.WwwBootstrap
import com.tingzhang.ledger.widget.LedgerWidgetProvider
import org.json.JSONObject
import java.io.File

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var store: PaymentCaptureStore
    private lateinit var bridge: LedgerJsBridge

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        store = PaymentCaptureStore(
            getSharedPreferences(PaymentCaptureStore.PREFS_NAME, MODE_PRIVATE),
        )
        webView = findViewById(R.id.webView)

        try {
            LedgerWidgetProvider.refreshAll(this)
        } catch (_: Throwable) {
        }

        val www = WwwBootstrap.ensureWww(this)
        bridge = LedgerJsBridge(
            activity = this,
            store = store,
            reloadWebView = { loadWww(www) },
            isA11yEnabled = { isAccessibilityServiceEnabled() },
        )

        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.allowFileAccess = true
        settings.allowContentAccess = true
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        settings.cacheMode = WebSettings.LOAD_DEFAULT

        webView.addJavascriptInterface(bridge, "LedgerNative")
        webView.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                android.util.Log.d(
                    "WWW",
                    "${consoleMessage?.message()} @${consoleMessage?.lineNumber()}",
                )
                return true
            }
        }
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?,
            ): Boolean = false
        }

        PaymentCaptureBridge.onEvent = { json ->
            runOnUiThread {
                val payload = JSONObject.quote(json.toString())
                webView.evaluateJavascript(
                    "window.__onPaymentEvent && window.__onPaymentEvent($payload)",
                    null,
                )
            }
        }

        loadWww(www)
        handleIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntent(intent)
    }

    override fun onResume() {
        super.onResume()
        // 前台时把队列推给页面
        webView.evaluateJavascript(
            "window.__onAppResume && window.__onAppResume()",
            null,
        )
    }

    fun notifyWwwUpdate(resultJson: String) {
        val q = JSONObject.quote(resultJson)
        webView.evaluateJavascript(
            "window.__onWwwUpdateResult && window.__onWwwUpdateResult($q)",
            null,
        )
    }

    fun notifyApkUpdate(resultJson: String) {
        val q = JSONObject.quote(resultJson)
        webView.evaluateJavascript(
            "window.__onApkUpdateResult && window.__onApkUpdateResult($q)",
            null,
        )
    }

    private fun loadWww(www: File) {
        // 避免热更新后仍用旧 JS 缓存
        webView.clearCache(true)
        val index = File(www, "index.html")
        val uri = "file://${index.absolutePath}?t=${System.currentTimeMillis()}"
        webView.loadUrl(uri)
    }

    private fun handleIntent(intent: Intent?) {
        if (intent?.getBooleanExtra("open_payment_confirm", false) == true) {
            webView.evaluateJavascript(
                "window.__onAppResume && window.__onAppResume()",
                null,
            )
        }
    }

    private fun isAccessibilityServiceEnabled(): Boolean {
        val am = getSystemService(ACCESSIBILITY_SERVICE) as AccessibilityManager
        val enabled = am.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
        val expect = packageName + "/" + PaymentAccessibilityService::class.java.canonicalName
        return enabled.any { it.id == expect || it.resolveInfo?.serviceInfo?.name == PaymentAccessibilityService::class.java.name }
    }

    override fun onDestroy() {
        PaymentCaptureBridge.onEvent = null
        webView.destroy()
        super.onDestroy()
    }
}
