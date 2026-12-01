/**
 * DeepSeek 主解析 + RuleParser 兜底；note 始终带回用户原句。
 */
(function (global) {
  async function parse(text) {
    const source = String(text || '').trim();
    const cats = await LedgerStore.getCategories();
    const settings = await LedgerStore.getSettings();
    const hint = LedgerStore.matchCategoryFromText(source, cats);

    if (settings.deepseekApiKey) {
      try {
        const llm = await callDeepseek(source, cats, settings);
        if (llm && llm.ok) {
          const resolved = await attachCategory(llm, cats);
          resolved.note = source;
          resolved.sourceText = source;
          return {
            result: resolved,
            engineLabel: 'DeepSeek · ' + (settings.deepseekModelId || 'chat'),
            fromCloud: true,
          };
        }
      } catch (e) {
        console.warn('llm fail', e);
      }
    }

    const structural = RuleParser.parse(source);
    let major = structural.majorCategory || hint.major;
    let minor = structural.minorCategory || hint.minor;
    if (
      !structural.majorCategory &&
      hint.major &&
      (!minor || minor === hint.minor || !hint.minor)
    ) {
      major = hint.major;
      minor = hint.minor || minor;
    }
    if (!structural.ok) {
      return {
        result: structural,
        engineLabel: '本地规则',
        fromCloud: false,
      };
    }
    const base = {
      ok: true,
      amount: structural.amount,
      note: source,
      sourceText: source,
      isIncome: structural.isIncome || hint.major === '收入',
      majorCategory: major,
      minorCategory: minor,
    };
    const resolved = await attachCategory(base, cats);
    return { result: resolved, engineLabel: '本地规则', fromCloud: false };
  }

  async function attachCategory(parsed, cats) {
    let major = parsed.majorCategory || '其他';
    let minor = parsed.minorCategory || '未分类';
    const ensured = await LedgerStore.ensureCategory(major, minor);
    return Object.assign({}, parsed, {
      majorCategory: ensured.major,
      minorCategory: ensured.minor,
      categoryLabel: ensured.major + ' · ' + ensured.minor,
      categoryCreated: ensured.created,
    });
  }

  async function callDeepseek(text, cats, settings) {
    const catalog = cats.map((g) => ({
      major: g.name,
      minors: g.minors,
    }));
    const body = {
      model: settings.deepseekModelId || 'deepseek-chat',
      temperature: 0,
      messages: [
        {
          role: 'system',
          content:
            '你是记账解析器。只输出 JSON，不要 markdown。\n' +
            '当前分类库：' +
            JSON.stringify(catalog) +
            '\n' +
            '规则：解析金额/收支/大类/小类；note 必须填用户原句全文。\n' +
            '格式：{"amount":7.0,"type":"expense","major":"餐饮","minor":"早餐","note":"早上包子花了8块"}\n' +
            '无法解析则 {"error":"原因"}',
        },
        { role: 'user', content: text },
      ],
    };
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const resp = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + settings.deepseekApiKey,
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    const data = await resp.json();
    const content =
      (((data.choices || [])[0] || {}).message || {}).content || '';
    return parseLlmJson(content, text);
  }

  function parseLlmJson(raw, source) {
    let slice = String(raw || '');
    const start = slice.indexOf('{');
    const end = slice.lastIndexOf('}');
    if (start >= 0 && end > start) slice = slice.slice(start, end + 1);
    let obj;
    try {
      obj = JSON.parse(slice);
    } catch (_) {
      return { ok: false, error: 'JSON非法' };
    }
    if (obj.error) return { ok: false, error: String(obj.error) };
    const amount = Number(obj.amount);
    if (!(amount > 0)) return { ok: false, error: '无金额' };
    return {
      ok: true,
      amount,
      isIncome: obj.type === 'income',
      majorCategory: obj.major || null,
      minorCategory: obj.minor || null,
      note: source,
      sourceText: source,
    };
  }

  global.ParserDispatcher = { parse };
})(window);
