package com.tingzhang.ledger.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Typeface
import android.widget.RemoteViews
import androidx.core.content.res.ResourcesCompat
import com.tingzhang.ledger.MainActivity
import com.tingzhang.ledger.R
import java.text.DecimalFormat

/**
 * 桌面小组件（RemoteViews）。
 * 「听账」品牌字用志莽行书渲染成 Bitmap，规避 RemoteViews 无法可靠加载自定义字体的限制。
 */
open class LedgerWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray,
    ) {
        for (id in appWidgetIds) {
            appWidgetManager.updateAppWidget(id, buildViews(context))
        }
    }

    companion object {
        fun buildViews(context: Context): RemoteViews {
            val store = WidgetDataStore(context)
            val views = RemoteViews(context.packageName, R.layout.widget_ledger)
            views.setImageViewBitmap(R.id.widget_brand, renderBrandLogo(context))
            views.setTextViewText(R.id.widget_today, "¥${money(store.todaySpend)}")
            views.setTextViewText(R.id.widget_balance, "¥${money(store.balance)}")
            views.setTextViewText(R.id.widget_daily, "¥${money(store.dailyBudget)}")
            views.setTextViewText(R.id.widget_period, store.periodLabel)

            val open = PendingIntent.getActivity(
                context,
                0,
                Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            views.setOnClickPendingIntent(R.id.widget_root, open)
            return views
        }

        fun refreshAll(context: Context) {
            val mgr = AppWidgetManager.getInstance(context)
            val providers = listOf(
                ComponentName(context, LedgerWidgetProvider::class.java),
                ComponentName(context, LedgerGlanceWidgetReceiver::class.java),
            )
            for (cn in providers) {
                val ids = mgr.getAppWidgetIds(cn)
                for (id in ids) {
                    mgr.updateAppWidget(id, buildViews(context))
                }
            }
        }

        /** 原型同款青绿行书「听账」。 */
        private fun renderBrandLogo(context: Context): Bitmap {
            val density = context.resources.displayMetrics.density
            val textSizePx = 30f * density
            val typeface = ResourcesCompat.getFont(context, R.font.zhimangxing_regular)
                ?: Typeface.DEFAULT
            val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG).apply {
                color = 0xFF0F6B56.toInt()
                textSize = textSizePx
                this.typeface = typeface
                letterSpacing = 0.02f
            }
            val text = "听账"
            val pad = (2f * density)
            val width = (paint.measureText(text) + pad * 2).toInt().coerceAtLeast(1)
            val fm = paint.fontMetrics
            val height = (fm.descent - fm.ascent + pad * 2).toInt().coerceAtLeast(1)
            val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bmp)
            canvas.drawText(text, pad, pad - fm.ascent, paint)
            return bmp
        }

        private fun money(v: Double): String {
            val fmt = DecimalFormat("#,##0.##")
            return fmt.format(v)
        }
    }
}

class WidgetDataStore(context: Context) {
    private val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    var todaySpend: Double
        get() = java.lang.Double.longBitsToDouble(
            prefs.getLong(KEY_TODAY, java.lang.Double.doubleToRawLongBits(128.0)),
        )
        set(value) = prefs.edit().putLong(KEY_TODAY, java.lang.Double.doubleToRawLongBits(value)).apply()

    var balance: Double
        get() = java.lang.Double.longBitsToDouble(
            prefs.getLong(KEY_BALANCE, java.lang.Double.doubleToRawLongBits(2486.0)),
        )
        set(value) = prefs.edit().putLong(KEY_BALANCE, java.lang.Double.doubleToRawLongBits(value)).apply()

    var dailyBudget: Double
        get() = java.lang.Double.longBitsToDouble(
            prefs.getLong(KEY_DAILY, java.lang.Double.doubleToRawLongBits(92.0)),
        )
        set(value) = prefs.edit().putLong(KEY_DAILY, java.lang.Double.doubleToRawLongBits(value)).apply()

    var periodLabel: String
        get() = prefs.getString(KEY_PERIOD, "至 10月11日 · 还剩 27 天") ?: "至 10月11日 · 还剩 27 天"
        set(value) = prefs.edit().putString(KEY_PERIOD, value).apply()

    companion object {
        const val PREFS = "ledger_widget"
        private const val KEY_TODAY = "today"
        private const val KEY_BALANCE = "balance"
        private const val KEY_DAILY = "daily"
        private const val KEY_PERIOD = "period"
    }
}
