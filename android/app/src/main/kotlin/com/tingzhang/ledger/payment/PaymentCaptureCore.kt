package com.tingzhang.ledger.payment

import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale
import java.util.regex.Pattern

/**
 * 从窗口文本列表抽取支付成功页的金额与商家。
 * 纯逻辑，便于 JVM 侧单测与 Debug 模拟页复用。
 */
object PaymentCaptureParser {
    private val successHints = listOf(
        "支付成功",
        "付款成功",
        "已支付",
        "支付完成",
        "收款成功",
        "交易成功",
        "付款给",
        "已付款",
    )

    private val amountPatterns = listOf(
        Pattern.compile("¥\\s*([0-9]+(?:\\.[0-9]{1,2})?)"),
        Pattern.compile("￥\\s*([0-9]+(?:\\.[0-9]{1,2})?)"),
        Pattern.compile("([0-9]+(?:\\.[0-9]{1,2})?)\\s*元"),
        Pattern.compile("^([0-9]+(?:\\.[0-9]{1,2})?)$"),
    )

    private val merchantLabels = listOf("收款方", "商家", "商户", "收款人", "付款给", "向")

    data class Result(
        val amount: String,
        val merchant: String,
        val rawSummary: String,
    )

    fun looksLikeSuccessPage(texts: List<String>): Boolean {
        val joined = texts.joinToString(" ")
        return successHints.any { joined.contains(it) }
    }

    fun parse(texts: List<String>): Result? {
        if (!looksLikeSuccessPage(texts)) return null
        val amount = extractAmount(texts) ?: return null
        val merchant = extractMerchant(texts) ?: "未知商家"
        val summary = texts.filter { it.isNotBlank() }.distinct().take(16).joinToString(" | ")
        return Result(amount = amount, merchant = merchant, rawSummary = summary)
    }

    private fun extractAmount(texts: List<String>): String? {
        for (i in texts.indices) {
            val text = texts[i].trim()
            // ¥ 与金额拆成两个节点（微信常见）
            if ((text == "¥" || text == "￥") && i + 1 < texts.size) {
                val next = texts[i + 1].trim()
                if (next.matches(Regex("[0-9]+(?:\\.[0-9]{1,2})?"))) return next
            }
            for (pattern in amountPatterns) {
                val matcher = pattern.matcher(text)
                if (matcher.find()) {
                    val g = matcher.group(1) ?: continue
                    // 纯数字兜底时要求旁边有成功语境且数值合理
                    if (pattern.pattern().startsWith("^") && g.toDoubleOrNull()?.let { it > 100000 } == true) {
                        continue
                    }
                    if (pattern.pattern().startsWith("^")) {
                        // 单独数字：需同页有货币符号或「元」
                        val joined = texts.joinToString(" ")
                        if (!joined.contains("¥") && !joined.contains("￥") && !joined.contains("元")) {
                            continue
                        }
                    }
                    return g
                }
            }
        }
        return null
    }

    private fun extractMerchant(texts: List<String>): String? {
        for (i in texts.indices) {
            val text = texts[i].trim()
            for (label in merchantLabels) {
                if (text.startsWith(label) || text.contains(label)) {
                    val inline = text.substringAfter(label).trim(' ', ':', '：', '-', '—')
                    if (inline.isNotEmpty() && !looksLikeNoise(inline)) return inline
                    if (i + 1 < texts.size) {
                        val next = texts[i + 1].trim()
                        if (next.isNotEmpty() && !looksLikeNoise(next)) return next
                    }
                }
            }
        }
        return texts
            .map { it.trim() }
            .firstOrNull { t ->
                t.length in 2..24 &&
                    successHints.none { t.contains(it) } &&
                    !t.contains("¥") &&
                    !t.contains("￥") &&
                    !t.endsWith("元") &&
                    !t.matches(Regex("[0-9]+(?:\\.[0-9]{1,2})?")) &&
                    merchantLabels.none { t.contains(it) } &&
                    !looksLikeNoise(t)
            }
    }

    private fun looksLikeNoise(text: String): Boolean {
        val lower = text.lowercase(Locale.ROOT)
        return (lower.contains("完成") && !lower.contains("支付")) ||
            text == "确定" ||
            text == "返回" ||
            text == "完成" ||
            text == "关闭" ||
            text == "账单" ||
            text == "首页"
    }
}

object PaymentDeduper {
    fun key(amount: String, merchant: String): String = "$amount|$merchant"

    fun isDuplicate(
        lastKey: String?,
        lastAt: Long,
        amount: String,
        merchant: String,
        now: Long,
        windowMs: Long = 60_000L,
    ): Boolean {
        if (lastKey == null) return false
        if (now - lastAt > windowMs) return false
        return lastKey == key(amount, merchant)
    }
}

/** 进程不在时仍可落盘的捕获队列（enqueue 使用 commit）。 */
class PaymentCaptureStore(private val prefs: android.content.SharedPreferences) {
    companion object {
        private const val KEY_QUEUE = "payment_queue"
        private const val KEY_ENABLED = "capture_enabled"
        private const val KEY_DEDUP = "dedup_key"
        private const val KEY_DEDUP_AT = "dedup_at"
        const val PREFS_NAME = "payment_capture"
    }

    fun isCaptureEnabled(): Boolean = prefs.getBoolean(KEY_ENABLED, true)

    fun setCaptureEnabled(enabled: Boolean) {
        prefs.edit().putBoolean(KEY_ENABLED, enabled).commit()
    }

    fun enqueue(event: JSONObject) {
        val arr = JSONArray(prefs.getString(KEY_QUEUE, "[]"))
        arr.put(event)
        // 同步落盘，避免进程被杀时 apply 丢失
        prefs.edit().putString(KEY_QUEUE, arr.toString()).commit()
    }

    fun drain(): List<JSONObject> {
        val arr = JSONArray(prefs.getString(KEY_QUEUE, "[]"))
        val out = mutableListOf<JSONObject>()
        for (i in 0 until arr.length()) {
            out.add(arr.getJSONObject(i))
        }
        prefs.edit().putString(KEY_QUEUE, "[]").commit()
        return out
    }

    fun pendingCount(): Int = JSONArray(prefs.getString(KEY_QUEUE, "[]")).length()

    fun getDedup(): Pair<String?, Long> {
        val key = prefs.getString(KEY_DEDUP, null)
        val at = prefs.getLong(KEY_DEDUP_AT, 0L)
        return key to at
    }

    fun setDedup(key: String, at: Long) {
        prefs.edit().putString(KEY_DEDUP, key).putLong(KEY_DEDUP_AT, at).commit()
    }
}
