package com.tingzhang.ledger.storage

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.util.Log
import androidx.core.content.FileProvider
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * 下载 APK 并用系统安装器拉起安装（壳更新，低频）。
 */
object ApkUpdater {
    private const val TAG = "ApkUpdater"

    data class Result(val ok: Boolean, val message: String)

    /**
     * 下载 [apkUrl] 到 cache/apk/update.apk，并弹出安装界面。
     * 调用方需在后台线程执行；弹安装 Intent 需切回主线程（本方法内部 startActivity）。
     */
    fun downloadAndInstall(context: Context, apkUrl: String): Result {
        return try {
            if (apkUrl.isBlank()) {
                return Result(false, "apkUrl 为空")
            }
            // Android 8+：需允许「安装未知应用」
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (!context.packageManager.canRequestPackageInstalls()) {
                    val intent = Intent(
                        android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:${context.packageName}"),
                    ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    context.startActivity(intent)
                    return Result(false, "请先允许「安装未知应用」，再点检查更新 APK")
                }
            }

            val dir = File(context.cacheDir, "apk")
            if (!dir.exists()) dir.mkdirs()
            val out = File(dir, "update.apk")
            if (out.exists()) out.delete()

            Log.i(TAG, "downloading $apkUrl")
            val conn = (URL(apkUrl).openConnection() as HttpURLConnection).apply {
                connectTimeout = 30000
                readTimeout = 120000
                instanceFollowRedirects = true
                setRequestProperty("User-Agent", "LedgerApkUpdater/1.0")
            }
            conn.connect()
            val code = conn.responseCode
            if (code !in 200..299) {
                return Result(false, "下载失败 HTTP $code")
            }
            conn.inputStream.use { input ->
                out.outputStream().use { output ->
                    input.copyTo(output)
                }
            }
            if (!out.exists() || out.length() < 1024) {
                return Result(false, "APK 文件异常（过小）")
            }

            val uri = FileProvider.getUriForFile(
                context,
                context.packageName + ".fileprovider",
                out,
            )
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            context.startActivity(intent)
            Result(true, "已拉起安装，请按系统提示完成")
        } catch (t: Throwable) {
            Log.e(TAG, "install failed", t)
            Result(false, t.message ?: "安装失败")
        }
    }
}
