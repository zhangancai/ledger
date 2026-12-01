package com.tingzhang.ledger.payment

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.tingzhang.ledger.MainActivity
import com.tingzhang.ledger.R
import org.json.JSONObject

/**
 * 系统绑定的无障碍服务：App / Flutter 进程不在时仍可由系统拉起并同步写入本地队列。
 * 注意：系统「强行停止」应用会同时关掉无障碍开关，需在设置里重新开启。
 */
class PaymentAccessibilityService : android.accessibilityservice.AccessibilityService() {
    private lateinit var store: PaymentCaptureStore
    private var lastScanAt = 0L

    override fun onCreate() {
        super.onCreate()
        store = PaymentCaptureStore(
            applicationContext.getSharedPreferences(
                PaymentCaptureStore.PREFS_NAME,
                MODE_PRIVATE,
            ),
        )
        ensureNotificationChannel()
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        PaymentCaptureBridge.onServiceStateChanged(true)
    }

    override fun onDestroy() {
        PaymentCaptureBridge.onServiceStateChanged(false)
        super.onDestroy()
    }

    override fun onInterrupt() {}

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return
        if (!store.isCaptureEnabled()) return

        val pkg = event.packageName?.toString() ?: return
        if (!isWhitelisted(pkg)) return

        // 节流：微信页面频繁 contentChanged，避免打爆主线程
        val now = System.currentTimeMillis()
        if (now - lastScanAt < 350L &&
            event.eventType == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED
        ) {
            return
        }
        lastScanAt = now

        val texts = collectWindowTexts(event)
        if (texts.isEmpty()) return

        val parsed = PaymentCaptureParser.parse(texts) ?: return
        val (lastKey, lastAt) = store.getDedup()
        if (PaymentDeduper.isDuplicate(lastKey, lastAt, parsed.amount, parsed.merchant, now)) {
            return
        }
        store.setDedup(PaymentDeduper.key(parsed.amount, parsed.merchant), now)

        val payload = JSONObject()
            .put("amount", parsed.amount)
            .put("merchant", parsed.merchant)
            .put("packageName", pkg)
            .put("capturedAt", now)
            .put("rawSummary", parsed.rawSummary)

        // commit：进程被杀时 apply 可能来不及落盘
        store.enqueue(payload)
        PaymentCaptureBridge.emit(payload)
        notifyCapture(parsed.amount, parsed.merchant)
        // emit 已走 WebView 桥；队列保证 App 未打开也不丢
    }

    private fun isWhitelisted(pkg: String): Boolean {
        if (pkg == packageName) return true
        return pkg == "com.tencent.mm" || pkg == "com.eg.android.AlipayGphone"
    }

    private fun collectWindowTexts(event: AccessibilityEvent): List<String> {
        val out = linkedSetOf<String>()
        // 1) 事件自带文本（通知等）
        event.text?.forEach { c ->
            val t = c?.toString()?.trim()
            if (!t.isNullOrEmpty()) out.add(t)
        }
        // 2) 事件 source 子树
        val source = event.source
        if (source != null) {
            try {
                walkTexts(source, out, 0)
            } finally {
                try {
                    source.recycle()
                } catch (_: Exception) {
                }
            }
        }
        // 3) 活动窗口
        val root = rootInActiveWindow
        if (root != null) {
            try {
                walkTexts(root, out, 0)
            } finally {
                try {
                    root.recycle()
                } catch (_: Exception) {
                }
            }
        }
        // 4) 多窗口兜底（部分机型微信成功页不在 activeRoot）
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            try {
                for (w in windows.orEmpty()) {
                    if (w.type != AccessibilityWindowInfo.TYPE_APPLICATION &&
                        w.type != AccessibilityWindowInfo.TYPE_SYSTEM
                    ) {
                        continue
                    }
                    val wr = w.root ?: continue
                    try {
                        walkTexts(wr, out, 0)
                    } finally {
                        try {
                            wr.recycle()
                        } catch (_: Exception) {
                        }
                    }
                }
            } catch (_: Exception) {
            }
        }
        return out.toList()
    }

    private fun walkTexts(node: AccessibilityNodeInfo, out: MutableSet<String>, depth: Int) {
        if (depth > 28) return
        val text = node.text?.toString()?.trim()
        if (!text.isNullOrEmpty()) out.add(text)
        val desc = node.contentDescription?.toString()?.trim()
        if (!desc.isNullOrEmpty()) out.add(desc)
        for (i in 0 until node.childCount) {
            val child = try {
                node.getChild(i)
            } catch (_: Exception) {
                null
            } ?: continue
            try {
                walkTexts(child, out, depth + 1)
            } finally {
                try {
                    child.recycle()
                } catch (_: Exception) {
                }
            }
        }
    }

    private fun ensureNotificationChannel() {
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.payment_notification_channel),
            NotificationManager.IMPORTANCE_HIGH,
        )
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(channel)
    }

    private fun notifyCapture(amount: String, merchant: String) {
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("open_payment_confirm", true)
        }
        val pending = PendingIntent.getActivity(
            this,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(getString(R.string.payment_notification_title))
            .setContentText("¥$amount · $merchant · 打开听账确认")
            .setContentIntent(pending)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .build()
        try {
            NotificationManagerCompat.from(this).notify(NOTIFICATION_ID, notification)
        } catch (_: SecurityException) {
            // Android 13+ 未授权通知时忽略，队列仍保留
        }
    }

    companion object {
        private const val CHANNEL_ID = "payment_capture"
        private const val NOTIFICATION_ID = 1001
    }
}
