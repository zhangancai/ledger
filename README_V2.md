# 听账 2.0

薄原生壳（WebView）+ 手机目录 `www` 热更新。开发分支：`v2`。

## 目录

- `www/`：全部界面与业务（可热更新）
- `android/`：WebView 壳、无障碍、小组件、Bridge

## 本机构建

```powershell
cd android
.\gradlew.bat :app:assembleDebug
```

APK：`android/app/build/outputs/apk/debug/app-debug.apk`

## 手机路径

- 页面：`/storage/emulated/0/ledger/www/`
- 数据：`/storage/emulated/0/ledger/data/`

首次安装从 APK assets 拷贝 www；目录已存在则不覆盖。

## 更新 www

1. 改 `www/`，升高 `www/version.json` 的 `version`
2. `git push origin v2`
3. App 设置 → **检查更新 www**

或直接覆盖手机 `ledger/www/` 后强停重开。

## 浏览器调试

直接打开 `www/index.html`（数据走 localStorage，无障碍/小组件不可用）。
