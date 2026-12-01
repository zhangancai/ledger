package com.tingzhang.ledger.storage

import android.content.Context
import android.util.Log
import java.io.BufferedInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.zip.ZipInputStream

/**
 * 下载 zip → 解压 → 只覆盖 ledger/www，绝不碰 ledger/data。
 */
object WwwUpdater {
    private const val TAG = "WwwUpdater"

    data class Result(val ok: Boolean, val message: String)

    fun updateFromZipUrl(
        context: Context,
        zipUrl: String,
        wwwSubdirHint: String? = null,
        authToken: String? = null,
    ): Result {
        return try {
            val tmpDir = File(context.cacheDir, "www_update_${System.currentTimeMillis()}")
            tmpDir.mkdirs()
            val zipFile = File(tmpDir, "update.zip")
            download(zipUrl, zipFile, authToken)
            val unzipRoot = File(tmpDir, "unzipped")
            unzipRoot.mkdirs()
            unzip(zipFile, unzipRoot)
            val sourceWww = findWwwDir(unzipRoot, wwwSubdirHint)
                ?: return Result(false, "zip 中未找到 www 目录")
            val target = LedgerPaths.wwwDir(context)
            // 先写到临时 www，再替换，失败则保留旧版
            val staging = File(tmpDir, "staging_www")
            copyDir(sourceWww, staging)
            if (!File(staging, "index.html").exists()) {
                return Result(false, "新包缺少 index.html，已取消")
            }
            if (target.exists()) {
                deleteRecursive(target)
            }
            copyDir(staging, target)
            deleteRecursive(tmpDir)
            Result(true, "www 已更新")
        } catch (t: Throwable) {
            Log.e(TAG, "update failed", t)
            Result(false, t.message ?: "更新失败")
        }
    }

    private fun download(urlStr: String, dest: File, authToken: String?) {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            connectTimeout = 20000
            readTimeout = 120000
            instanceFollowRedirects = true
            requestMethod = "GET"
            setRequestProperty("Accept", "application/octet-stream, application/zip, */*")
            if (!authToken.isNullOrBlank()) {
                // 私有仓库：GitHub PAT
                setRequestProperty("Authorization", "Bearer ${authToken.trim()}")
            }
        }
        val code = conn.responseCode
        if (code !in 200..299) {
            val err = try {
                conn.errorStream?.bufferedReader()?.readText()
            } catch (_: Exception) {
                null
            }
            conn.disconnect()
            throw IllegalStateException("下载失败 HTTP $code ${err?.take(120) ?: ""}".trim())
        }
        conn.inputStream.use { input ->
            FileOutputStream(dest).use { output ->
                input.copyTo(output)
            }
        }
        conn.disconnect()
    }

    private fun unzip(zipFile: File, destDir: File) {
        ZipInputStream(BufferedInputStream(FileInputStream(zipFile))).use { zis ->
            var entry = zis.nextEntry
            while (entry != null) {
                val out = File(destDir, entry.name)
                if (entry.isDirectory) {
                    out.mkdirs()
                } else {
                    out.parentFile?.mkdirs()
                    FileOutputStream(out).use { fos ->
                        zis.copyTo(fos)
                    }
                }
                zis.closeEntry()
                entry = zis.nextEntry
            }
        }
    }

    private fun findWwwDir(root: File, hint: String?): File? {
        if (!hint.isNullOrBlank()) {
            val byHint = File(root, hint)
            if (byHint.isDirectory && File(byHint, "index.html").exists()) return byHint
        }
        // 常见：ledger-v2/www
        val queue = ArrayDeque<File>()
        queue.add(root)
        while (queue.isNotEmpty()) {
            val d = queue.removeFirst()
            if (d.name == "www" && File(d, "index.html").exists()) return d
            d.listFiles()?.filter { it.isDirectory }?.forEach { queue.add(it) }
        }
        return null
    }

    private fun copyDir(from: File, to: File) {
        if (!from.exists()) return
        if (from.isFile) {
            to.parentFile?.mkdirs()
            from.copyTo(to, overwrite = true)
            return
        }
        to.mkdirs()
        from.listFiles()?.forEach { child ->
            copyDir(child, File(to, child.name))
        }
    }

    private fun deleteRecursive(f: File) {
        if (f.isDirectory) {
            f.listFiles()?.forEach { deleteRecursive(it) }
        }
        f.delete()
    }
}
