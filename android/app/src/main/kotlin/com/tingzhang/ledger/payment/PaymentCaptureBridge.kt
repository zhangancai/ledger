package com.tingzhang.ledger.payment

import org.json.JSONObject

/**
 * 无障碍捕获 → WebView 事件桥（不再依赖 Flutter EventChannel）。
 */
object PaymentCaptureBridge {
    @Volatile
    var onEvent: ((JSONObject) -> Unit)? = null

    fun emit(payload: JSONObject) {
        onEvent?.invoke(payload)
    }

    fun onServiceStateChanged(enabled: Boolean) {
        val o = JSONObject()
            .put("type", "service_state")
            .put("enabled", enabled)
        onEvent?.invoke(o)
    }
}
