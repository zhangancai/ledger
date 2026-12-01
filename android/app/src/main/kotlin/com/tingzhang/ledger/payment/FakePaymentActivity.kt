package com.tingzhang.ledger.payment

import android.app.Activity
import android.os.Bundle
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Debug 专用：模拟支付成功页，供无障碍服务抓取。
 * 不依赖 Google / 真实支付 App。
 */
class FakePaymentActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val amount = intent.getStringExtra(EXTRA_AMOUNT) ?: "28.50"
        val merchant = intent.getStringExtra(EXTRA_MERCHANT) ?: "瑞幸咖啡"

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 96, 48, 48)
        }

        fun addText(value: String, sizeSp: Float = 18f) {
            root.addView(
                TextView(this).apply {
                    text = value
                    textSize = sizeSp
                    setPadding(0, 16, 0, 16)
                },
            )
        }

        addText("支付成功", 28f)
        addText("¥$amount", 36f)
        addText("收款方")
        addText(merchant, 22f)
        addText("付款方式 零钱")
        addText("完成")

        root.addView(
            Button(this).apply {
                text = "关闭"
                setOnClickListener { finish() }
            },
        )

        setContentView(root)
    }

    companion object {
        const val EXTRA_AMOUNT = "amount"
        const val EXTRA_MERCHANT = "merchant"
    }
}
