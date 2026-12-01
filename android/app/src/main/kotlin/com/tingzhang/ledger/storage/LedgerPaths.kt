package com.tingzhang.ledger.storage

import android.content.Context
import android.os.Environment
import java.io.File

/**
 * 手机固定目录：页面 www、数据 data。
 * 优先外部存储 /storage/emulated/0/ledger/；不可用时退到 App 外部专属目录。
 */
object LedgerPaths {
    fun rootDir(context: Context): File {
        val publicRoot = Environment.getExternalStorageDirectory()
        if (publicRoot != null && (publicRoot.exists() || publicRoot.mkdirs())) {
            val dir = File(publicRoot, "ledger")
            if (dir.exists() || dir.mkdirs()) return dir
        }
        val fallback = File(context.getExternalFilesDir(null), "ledger")
        if (!fallback.exists()) fallback.mkdirs()
        return fallback
    }

    fun wwwDir(context: Context): File = File(rootDir(context), "www").also {
        if (!it.exists()) it.mkdirs()
    }

    fun dataDir(context: Context): File = File(rootDir(context), "data").also {
        if (!it.exists()) it.mkdirs()
    }
}
