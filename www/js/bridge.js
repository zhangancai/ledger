/**
 * 原生 Bridge 封装；浏览器调试时用 localStorage 模拟 data 读写。
 */
(function (global) {
  const native = global.LedgerNative || null;
  const hasNative = !!native;

  function lsKey(rel) {
    return 'ledger_data_' + rel;
  }

  const Bridge = {
    hasNative,

    getPaths() {
      if (!hasNative) {
        return { root: '(browser)', www: '(browser)', data: '(browser-localStorage)' };
      }
      try {
        return JSON.parse(native.getPaths());
      } catch (_) {
        return { root: '', www: '', data: '' };
      }
    },

    readText(relPath) {
      if (!hasNative) {
        return localStorage.getItem(lsKey(relPath)) || '';
      }
      return native.readText(relPath) || '';
    },

    writeText(relPath, content) {
      if (!hasNative) {
        localStorage.setItem(lsKey(relPath), content);
        return { ok: true };
      }
      try {
        return JSON.parse(native.writeText(relPath, content));
      } catch (e) {
        return { ok: false, message: String(e) };
      }
    },

    toast(msg) {
      if (hasNative) native.toast(String(msg));
      else console.log('[toast]', msg);
    },

    isAccessibilityEnabled() {
      return hasNative ? !!native.isAccessibilityEnabled() : false;
    },

    openAccessibilitySettings() {
      if (hasNative) native.openAccessibilitySettings();
    },

    setCaptureEnabled(v) {
      if (hasNative) native.setCaptureEnabled(!!v);
      else localStorage.setItem('capture_enabled', v ? '1' : '0');
    },

    isCaptureEnabled() {
      if (hasNative) return !!native.isCaptureEnabled();
      return localStorage.getItem('capture_enabled') !== '0';
    },

    drainPaymentQueue() {
      if (!hasNative) return [];
      try {
        return JSON.parse(native.drainPaymentQueue() || '[]');
      } catch (_) {
        return [];
      }
    },

    updateWidget(payload) {
      if (!hasNative) return { ok: true };
      try {
        return JSON.parse(native.updateWidget(JSON.stringify(payload)));
      } catch (e) {
        return { ok: false, message: String(e) };
      }
    },

    getWwwVersion() {
      if (!hasNative) return localStorage.getItem('www_version') || '2.0.0-proto';
      return native.getWwwVersion() || 'unknown';
    },

    setWwwVersion(v) {
      if (!hasNative) {
        localStorage.setItem('www_version', v);
        return;
      }
      native.setWwwVersion(v);
    },

    updateWwwFromUrl(payload) {
      if (!hasNative) {
        Bridge.toast('浏览器模式无法联网覆盖 www');
        if (typeof global.__onWwwUpdateResult === 'function') {
          global.__onWwwUpdateResult(JSON.stringify({ ok: false, message: '无原生壳' }));
        }
        return;
      }
      native.updateWwwFromUrl(JSON.stringify(payload));
    },

    reloadWebView() {
      if (hasNative) native.reloadWebView();
      else location.reload();
    },

    openFakePayment(amount, merchant) {
      if (hasNative) native.openFakePayment(String(amount), String(merchant));
      else Bridge.toast('模拟支付仅原生可用');
    },

    /** 壳 APK 版本 { versionCode, versionName } */
    getAppVersion() {
      if (!hasNative) return { versionCode: 0, versionName: 'browser' };
      try {
        return JSON.parse(native.getAppVersion() || '{}');
      } catch (_) {
        return { versionCode: 0, versionName: '?' };
      }
    },

    /** 下载并拉起安装；结果走 window.__onApkUpdateResult */
    updateApkFromUrl(payload) {
      if (!hasNative) {
        Bridge.toast('浏览器模式无法安装 APK');
        if (typeof global.__onApkUpdateResult === 'function') {
          global.__onApkUpdateResult(JSON.stringify({ ok: false, message: '无原生壳' }));
        }
        return;
      }
      native.updateApkFromUrl(JSON.stringify(payload || {}));
    },
  };

  global.LedgerBridge = Bridge;
})(window);
