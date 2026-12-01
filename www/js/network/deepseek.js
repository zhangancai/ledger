/**
 * DeepSeek API：拉模型列表、测试连接
 */
(function (global) {
  const BASE = 'https://api.deepseek.com';

  async function request(apiKey, path, options) {
    options = options || {};
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), options.timeoutMs || 20000);
    try {
      const resp = await fetch(BASE + path, {
        method: options.method || 'GET',
        headers: {
          Authorization: 'Bearer ' + apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
        signal: ctrl.signal,
      });
      const text = await resp.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch (_) {
        data = { raw: text };
      }
      if (!resp.ok) {
        const msg =
          (data && (data.error && data.error.message)) ||
          data.message ||
          'HTTP ' + resp.status;
        throw new Error(msg);
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  function parseModelIds(data) {
    const list = (data && data.data) || [];
    const ids = [];
    for (const item of list) {
      const id = item && item.id;
      if (id && ids.indexOf(id) < 0) ids.push(id);
    }
    ids.sort();
    return ids;
  }

  /** 拉取官方模型列表 */
  async function listModels(apiKey) {
    let lastErr = null;
    for (const path of ['/models', '/v1/models']) {
      try {
        const data = await request(apiKey, path);
        const ids = parseModelIds(data);
        if (ids.length) return ids;
      } catch (e) {
        lastErr = e;
        const msg = String(e.message || e);
        if (msg.indexOf('401') >= 0 || msg.indexOf('403') >= 0 || msg.indexOf('Authentication') >= 0) {
          throw e;
        }
      }
    }
    throw lastErr || new Error('拉取模型失败');
  }

  /** 发一条极短对话验证 Key + 模型 */
  async function testConnection(apiKey, model) {
    const data = await request(apiKey, '/chat/completions', {
      method: 'POST',
      timeoutMs: 20000,
      body: {
        model: model || 'deepseek-chat',
        temperature: 0,
        max_tokens: 16,
        messages: [{ role: 'user', content: '只回复一个字：好' }],
      },
    });
    const text =
      ((((data.choices || [])[0] || {}).message || {}).content || '').trim();
    if (!text) throw new Error('连接成功但回复为空');
    return text;
  }

  global.DeepseekApi = { listModels, testConnection };
})(window);
