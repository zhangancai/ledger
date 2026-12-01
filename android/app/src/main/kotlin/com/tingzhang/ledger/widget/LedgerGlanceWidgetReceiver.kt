package com.tingzhang.ledger.widget

/**
 * 兼容旧版 Glance 小组件组件名，避免升级后桌面实例「无法加载」。
 * 新安装请使用 [LedgerWidgetProvider]。
 */
class LedgerGlanceWidgetReceiver : LedgerWidgetProvider()
