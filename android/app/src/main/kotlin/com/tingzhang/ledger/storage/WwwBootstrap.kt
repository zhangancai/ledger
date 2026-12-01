package com.tingzhang.ledger.storage

import android.content.Context
import android.util.Log
import java.io.File
import java.io.FileOutputStream

/**
 * 首次安装：assets/www → 手机 ledger/www（目录已有 index.html 则不覆盖，方便手改）。
 */
object WwwBootstrap {
    private const val TAG = "WwwBootstrap"

    fun ensureWww(context: Context): File {
        val www = LedgerPaths.wwwDir(context)
        val index = File(www, "index.html")
        if (index.exists() && index.length() > 0) {
            return www
        }
        copyAssetDir(context, "www", www)
        Log.i(TAG, "seeded www -> ${www.absolutePath}")
        return www
    }

    private fun copyAssetDir(context: Context, assetPath: String, dest: File) {
        val am = context.assets
        val children = try {
            am.list(assetPath)
        } catch (_: Exception) {
            null
        }
        if (children.isNullOrEmpty()) {
            // 可能是文件
            copyAssetFile(context, assetPath, dest)
            return
        }
        if (!dest.exists()) dest.mkdirs()
        for (name in children) {
            val childAsset = if (assetPath.isEmpty()) name else "$assetPath/$name"
            val childDest = File(dest, name)
            val sub = try {
                am.list(childAsset)
            } catch (_: Exception) {
                null
            }
            if (sub != null && sub.isNotEmpty()) {
                copyAssetDir(context, childAsset, childDest)
            } else {
                copyAssetFile(context, childAsset, childDest)
            }
        }
    }

    private fun copyAssetFile(context: Context, assetPath: String, dest: File) {
        dest.parentFile?.mkdirs()
        context.assets.open(assetPath).use { input ->
            FileOutputStream(dest).use { output ->
                input.copyTo(output)
            }
        }
    }
}
