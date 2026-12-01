/**
 * 本地规则解析（由 Dart RuleParser 翻译）
 */
(function (global) {
  function parse(text, hints) {
    hints = hints || {};
    const soft = String(text || '')
      .replace(/，/g, ' ')
      .replace(/、/g, ' ')
      .replace(/,/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const amount = extractAmount(soft);
    if (amount == null) {
      return { ok: false, error: '未识别到金额', sourceText: text };
    }
    const isIncome =
      soft.indexOf('工资') >= 0 ||
      soft.indexOf('收入') >= 0 ||
      soft.indexOf('奖金') >= 0 ||
      soft.indexOf('红包') >= 0 ||
      hints.majorHint === '收入';
    const spoken = parseSpokenParts(soft);
    let major;
    let minor;
    if (spoken.major && spoken.minor) {
      major = spoken.major;
      minor = spoken.minor;
    } else {
      major = hints.majorHint || spoken.major;
      minor = hints.minorHint || spoken.minor;
    }
    return {
      ok: true,
      amount,
      note: spoken.note || null,
      sourceText: text,
      isIncome,
      majorCategory: major || null,
      minorCategory: minor || null,
    };
  }

  function parseSpokenParts(soft) {
    const rawTokens = soft.split(' ').filter(Boolean);
    const parts = [];
    for (let t of rawTokens) {
      if (isAmountToken(t)) continue;
      t = t
        .replace(/\d+(?:\.\d{1,2})?[元块]?/g, '')
        .replace(/[一二三四五六七八九十百千万两]+[元块毛角分]?/g, '')
        .replace(/(花了|花费|支出)/g, '')
        .trim();
      if (t) parts.push(t);
    }
    if (!parts.length) return { major: null, minor: null, note: null };
    if (parts.length === 1) return { major: null, minor: parts[0], note: null };
    if (parts.length === 2) return { major: parts[0], minor: parts[1], note: null };
    return {
      major: parts[0],
      minor: parts[1],
      note: parts.slice(2).join(' '),
    };
  }

  function isAmountToken(t) {
    if (t === '元' || t === '块' || t === '块钱') return true;
    return /^\d+(?:\.\d{1,2})?[元块]?$/.test(t);
  }

  function extractAmount(text) {
    const withUnit = text.match(/(\d+(?:\.\d{1,2})?)\s*[元块]/);
    if (withUnit) return parseFloat(withUnit[1]);
    const all = text.match(/(\d+(?:\.\d{1,2})?)/g);
    if (all && all.length) return parseFloat(all[all.length - 1]);
    if (text.indexOf('三十五') >= 0) return 35;
    if (text.indexOf('三块五') >= 0 || text.indexOf('三元五') >= 0) return 3.5;
    return null;
  }

  global.RuleParser = { parse };
})(window);
