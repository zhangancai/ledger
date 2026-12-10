/**
 * 听账 2.0 主界面：hash 路由 + 各页渲染
 */
(function () {
  const state = {
    page: 'home',
    snapshot: null,
    pendingPayment: null,
    stats: {
      io: 'expense',
      dim: 'time',
      period: 'month',
      grain: 'minor',
    },
    txnFilter: null,
  };

  const $ = (sel) => document.querySelector(sel);
  const pages = {
    home: $('#page-home'),
    ledgers: $('#page-ledgers'),
    categories: $('#page-categories'),
    merchants: $('#page-merchants'),
    stats: $('#page-stats'),
    txnlist: $('#page-txnlist'),
    settings: $('#page-settings'),
  };

  function go(name) {
    state.page = name;
    Object.keys(pages).forEach((k) => {
      pages[k].classList.toggle('active', k === name);
    });
    document.querySelectorAll('#tabbar button').forEach((b) => {
      b.classList.toggle('active', b.dataset.go === name);
    });
    render();
  }

  function toast(msg) {
    const el = $('#autoToast');
    el.textContent = msg;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 2200);
    LedgerBridge.toast(msg);
  }

  function money(v) {
    const n = Number(v) || 0;
    return n.toLocaleString('zh-CN', { maximumFractionDigits: 2 });
  }

  function fmtTime(iso) {
    const t = new Date(iso);
    const p = (n) => String(n).padStart(2, '0');
    return (
      t.getFullYear() +
      '-' +
      p(t.getMonth() + 1) +
      '-' +
      p(t.getDate()) +
      ' ' +
      p(t.getHours()) +
      ':' +
      p(t.getMinutes())
    );
  }

  async function refreshSnapshot() {
    state.snapshot = await LedgerStore.syncWidget();
  }

  async function render() {
    if (!state.snapshot) await refreshSnapshot();
    if (state.page === 'home') return renderHome();
    if (state.page === 'ledgers') return renderLedgers();
    if (state.page === 'categories') return renderCategories();
    if (state.page === 'merchants') return renderMerchants();
    if (state.page === 'stats') return renderStats();
    if (state.page === 'txnlist') return renderTxnList();
    if (state.page === 'settings') return renderSettings();
  }

  async function renderHome() {
    const snap = state.snapshot;
    const book = snap.ledger;
    const txns = (await LedgerStore.getTxns())
      .filter((t) => t.ledgerId === book.id)
      .sort((a, b) => String(a.occurredAt).localeCompare(String(b.occurredAt)))
      .slice(-40);

    let html =
      '<header class="topbar"><div><div class="brand">听账</div><div class="sub">' +
      book.name +
      ' · 文本记账</div></div>' +
      '<div class="balance-pill"><div class="label">当前余额</div><div class="value">' +
      money(snap.balance) +
      '</div></div></header>' +
      '<div class="chat-scroll" id="chatScroll">';

    if (!txns.length) {
      html += '<div class="empty">暂无记录<br/>输入一句话记一笔</div>';
    } else {
      let lastDay = '';
      for (const t of txns) {
        const day = fmtTime(t.occurredAt).slice(0, 10);
        if (day !== lastDay) {
          lastDay = day;
          html += '<div class="day-sep">' + day + '</div>';
        }
        const sign = t.isIncome ? '+' : '-';
        const cls = t.isIncome ? 'income' : 'expense';
        html +=
          '<div class="parse-card confirmed" data-txn="' +
          t.id +
          '"><div class="head"><strong>已确认入账</strong><span class="badge">' +
          (t.source || 'text') +
          '</span></div><div class="parse-row"><span>' +
          t.major +
          ' · ' +
          t.minor +
          '</span><span class="amt ' +
          cls +
          '">' +
          sign +
          t.amount.toFixed(2) +
          '</span></div>' +
          (t.note
            ? '<div class="note-line">' + escapeHtml(t.note) + '</div>'
            : '') +
          '<div class="tap-hint">点按可修改或删除</div></div>';
      }
    }
    html +=
      '</div><div class="composer"><div class="dock-row">' +
      '<input id="textInput" placeholder="例如：早上包子花了8块" />' +
      '<button type="button" class="send-btn" id="textSend">发送</button></div></div>';

    pages.home.innerHTML = html;
    const scroll = $('#chatScroll');
    if (scroll) scroll.scrollTop = scroll.scrollHeight;

    $('#textSend').onclick = onSendText;
    $('#textInput').onkeydown = (e) => {
      if (e.key === 'Enter') onSendText();
    };
    pages.home.querySelectorAll('[data-txn]').forEach((el) => {
      el.onclick = () => openTxnActions(el.getAttribute('data-txn'));
    });
  }

  async function onSendText() {
    const input = $('#textInput');
    const text = (input.value || '').trim();
    if (!text) return;
    input.value = '';
    const outcome = await ParserDispatcher.parse(text);
    const r = outcome.result;
    if (!r.ok) {
      toast(r.error || '解析失败');
      return;
    }
    openConfirmSheet({
      title: '解析预览 · 待确认',
      engine: outcome.engineLabel,
      amount: r.amount,
      isIncome: r.isIncome,
      major: r.majorCategory,
      minor: r.minorCategory,
      note: text,
      source: 'text',
    });
  }

  function openConfirmSheet(item) {
    const sheet = $('#sheet');
    const body = $('#sheetBody');
    const sign = item.isIncome ? '+' : '-';
    body.innerHTML =
      '<h3 style="margin:0 0 8px">' +
      item.title +
      '</h3>' +
      '<div class="badge">' +
      escapeHtml(item.engine || '') +
      '</div>' +
      '<div class="parse-row" style="margin-top:12px"><span>' +
      escapeHtml(item.major + ' · ' + item.minor) +
      '</span><span class="amt ' +
      (item.isIncome ? 'income' : 'expense') +
      '">' +
      sign +
      Number(item.amount).toFixed(2) +
      '</span></div>' +
      '<div class="note-line">' +
      escapeHtml(item.note || '') +
      '</div>' +
      (item.alsoMaintain
        ? '<label style="display:flex;gap:8px;align-items:center;margin-top:12px;font-size:13px"><input type="checkbox" id="alsoMaintain" checked /> 同时维护该商家分类</label>'
        : '') +
      '<div class="parse-actions"><button type="button" class="btn btn-ghost" id="sheetCancel">取消</button>' +
      '<button type="button" class="btn btn-primary" id="sheetOk">确认</button></div>';
    sheet.classList.add('show');
    $('#sheetCancel').onclick = () => sheet.classList.remove('show');
    $('#sheetOk').onclick = async () => {
      if (item.alsoMaintain && $('#alsoMaintain') && $('#alsoMaintain').checked) {
        await LedgerStore.upsertMerchant(item.merchantName, {
          major: item.major,
          minor: item.minor,
        });
      }
      await LedgerStore.addTxn({
        amount: item.amount,
        isIncome: item.isIncome,
        major: item.major,
        minor: item.minor,
        note: item.note,
        source: item.source,
      });
      sheet.classList.remove('show');
      state.pendingPayment = null;
      hideBanner();
      await refreshSnapshot();
      go('home');
      toast('已入账');
    };
  }

  async function openTxnActions(txnId) {
    const txns = await LedgerStore.getTxns();
    const t = txns.find((e) => e.id === txnId);
    if (!t) return;
    const sheet = $('#sheet');
    const body = $('#sheetBody');
    body.innerHTML =
      '<h3 style="margin:0 0 12px">修改记账</h3>' +
      field('金额', 'editAmount', t.amount) +
      field('大类', 'editMajor', t.major) +
      field('小类', 'editMinor', t.minor) +
      field('备注/原文', 'editNote', t.note || '') +
      '<label style="display:flex;gap:8px;margin-top:10px"><input type="checkbox" id="editIncome" ' +
      (t.isIncome ? 'checked' : '') +
      ' /> 收入</label>' +
      '<div class="parse-actions" style="margin-top:12px">' +
      '<button type="button" class="btn btn-danger" id="editDel">删除</button>' +
      '<button type="button" class="btn btn-ghost" id="editCancel">取消</button>' +
      '<button type="button" class="btn btn-primary" id="editSave">保存</button></div>';
    sheet.classList.add('show');
    $('#editCancel').onclick = () => sheet.classList.remove('show');
    $('#editDel').onclick = async () => {
      const ok = await askConfirm('确认删除这条记账？', '删除');
      if (!ok) return;
      await LedgerStore.deleteTxn(txnId);
      sheet.classList.remove('show');
      await refreshSnapshot();
      render();
    };
    $('#editSave').onclick = async () => {
      await LedgerStore.updateTxn(txnId, {
        amount: parseFloat($('#editAmount').value),
        major: $('#editMajor').value.trim() || '其他',
        minor: $('#editMinor').value.trim() || '未分类',
        note: $('#editNote').value.trim(),
        isIncome: $('#editIncome').checked,
      });
      sheet.classList.remove('show');
      await refreshSnapshot();
      render();
    };
  }

  function field(label, id, val) {
    return (
      '<label class="field"><span>' +
      label +
      '</span><input id="' +
      id +
      '" value="' +
      escapeAttr(val) +
      '" /></label>'
    );
  }

  /** 自有底部弹层输入，避免 WebView 原生 prompt 带 file:// 提示 */
  function askText(title, defVal, placeholder) {
    return new Promise((resolve) => {
      const sheet = $('#sheet');
      const body = $('#sheetBody');
      body.innerHTML =
        '<h3>' +
        escapeHtml(title) +
        '</h3>' +
        '<label class="field"><span>内容</span><input id="askInput" value="' +
        escapeAttr(defVal == null ? '' : defVal) +
        '" placeholder="' +
        escapeAttr(placeholder || '') +
        '" /></label>' +
        '<div class="parse-actions">' +
        '<button type="button" class="btn btn-ghost" id="askCancel">取消</button>' +
        '<button type="button" class="btn btn-primary" id="askOk">确定</button></div>';
      sheet.classList.add('show');
      const input = $('#askInput');
      if (input) {
        setTimeout(() => {
          input.focus();
          input.select();
        }, 50);
      }
      $('#askCancel').onclick = () => {
        sheet.classList.remove('show');
        resolve(null);
      };
      $('#askOk').onclick = () => {
        const v = ($('#askInput') && $('#askInput').value) || '';
        sheet.classList.remove('show');
        resolve(v);
      };
    });
  }

  /** 自有确认弹层，避免原生 confirm */
  function askConfirm(message, okText) {
    return new Promise((resolve) => {
      const sheet = $('#sheet');
      const body = $('#sheetBody');
      body.innerHTML =
        '<h3>请确认</h3><p class="hint" style="margin:8px 0 0;font-size:14px;color:var(--ink)">' +
        escapeHtml(message) +
        '</p><div class="parse-actions">' +
        '<button type="button" class="btn btn-ghost" id="askCancel">取消</button>' +
        '<button type="button" class="btn btn-danger" id="askOk">' +
        escapeHtml(okText || '确定') +
        '</button></div>';
      sheet.classList.add('show');
      $('#askCancel').onclick = () => {
        sheet.classList.remove('show');
        resolve(false);
      };
      $('#askOk').onclick = () => {
        sheet.classList.remove('show');
        resolve(true);
      };
    });
  }

  /** 新增大类：一次填大类+小类 */
  function askNewCategory() {
    return new Promise((resolve) => {
      const sheet = $('#sheet');
      const body = $('#sheetBody');
      body.innerHTML =
        '<h3>新增分类</h3>' +
        field('大类名', 'askMajor', '') +
        field('小类名', 'askMinor', '未分类') +
        '<div class="parse-actions">' +
        '<button type="button" class="btn btn-ghost" id="askCancel">取消</button>' +
        '<button type="button" class="btn btn-primary" id="askOk">确定</button></div>';
      sheet.classList.add('show');
      setTimeout(() => {
        const el = $('#askMajor');
        if (el) el.focus();
      }, 50);
      $('#askCancel').onclick = () => {
        sheet.classList.remove('show');
        resolve(null);
      };
      $('#askOk').onclick = () => {
        const major = (($('#askMajor') && $('#askMajor').value) || '').trim();
        const minor = (($('#askMinor') && $('#askMinor').value) || '').trim() || '未分类';
        sheet.classList.remove('show');
        if (!major) resolve(null);
        else resolve({ major: major, minor: minor });
      };
    });
  }

  async function renderLedgers() {
    const list = await LedgerStore.getLedgers();
    const txns = await LedgerStore.getTxns();
    let html =
      '<div class="page-head"><h2>账本</h2><button type="button" class="btn btn-primary btn-sm" id="addLedger">新建</button></div><div class="page-body">';
    for (const b of list) {
      const bal = txns
        .filter((t) => t.ledgerId === b.id)
        .reduce((s, t) => s + (t.isIncome ? t.amount : -t.amount), 0);
      html +=
        '<div class="ledger-item"><div class="grow"><div class="name">' +
        escapeHtml(b.name) +
        '</div><div class="hint">余额 ' +
        money(bal) +
        '</div></div><div class="item-actions">' +
        (b.isDefault
          ? '<span class="tag-default">当前默认</span>'
          : '<button type="button" class="btn btn-ghost btn-sm" data-def="' +
            b.id +
            '">设为默认</button>') +
        (list.length > 1
          ? '<button type="button" class="btn btn-danger btn-sm" data-del="' +
            b.id +
            '">删除</button>'
          : '') +
        '</div></div>';
    }
    html += '</div>';
    pages.ledgers.innerHTML = html;
    $('#addLedger').onclick = async () => {
      const name = await askText('新建账本', '', '账本名称');
      if (name == null || !String(name).trim()) return;
      try {
        await LedgerStore.createLedger(String(name).trim());
        await refreshSnapshot();
        render();
      } catch (e) {
        toast(e.message || String(e));
      }
    };
    pages.ledgers.querySelectorAll('[data-def]').forEach((el) => {
      el.onclick = async () => {
        await LedgerStore.setDefaultLedger(el.getAttribute('data-def'));
        await refreshSnapshot();
        render();
      };
    });
    pages.ledgers.querySelectorAll('[data-del]').forEach((el) => {
      el.onclick = async () => {
        const ok = await askConfirm('删除后该账本记录不可恢复', '删除');
        if (!ok) return;
        try {
          await LedgerStore.deleteLedger(el.getAttribute('data-del'));
          await refreshSnapshot();
          render();
        } catch (e) {
          toast(e.message || String(e));
        }
      };
    });
  }

  async function renderCategories() {
    const cats = await LedgerStore.getCategories();
    let html =
      '<div class="page-head"><h2>分类</h2><button type="button" class="btn btn-primary btn-sm" id="addCat">新增</button></div><div class="page-body">';
    html +=
      '<p class="hint">全局二级分类。点小类可删除；大类右侧可删整组。「其他 / 未分类」为系统兜底不可删。</p>';
    for (const g of cats) {
      const system = g.name === '其他' || g.system;
      html +=
        '<div class="cat-group"><div class="g-title"><span>' +
        escapeHtml(g.name) +
        '</span>' +
        (system
          ? '<span class="hint">系统</span>'
          : '<button type="button" class="btn btn-danger btn-sm" data-del-major="' +
            escapeAttr(g.name) +
            '">删大类</button>') +
        '</div><div class="cat-chips">';
      for (const m of g.minors || []) {
        const locked = g.name === '其他' && m === '未分类';
        html +=
          '<button type="button" class="cat-chip' +
          (locked ? '' : ' cat-chip-del') +
          '" data-major="' +
          escapeAttr(g.name) +
          '" data-minor="' +
          escapeAttr(m) +
          '"' +
          (locked ? ' disabled' : '') +
          '>' +
          escapeHtml(m) +
          (locked ? '' : ' ×') +
          '</button>';
      }
      html +=
        '<button type="button" class="btn btn-ghost btn-sm" data-add-minor="' +
        escapeAttr(g.name) +
        '">+ 小类</button></div></div>';
    }
    html += '</div>';
    pages.categories.innerHTML = html;
    $('#addCat').onclick = async () => {
      const r = await askNewCategory();
      if (!r) return;
      await LedgerStore.ensureCategory(r.major, r.minor);
      render();
    };
    pages.categories.querySelectorAll('[data-add-minor]').forEach((el) => {
      el.onclick = async () => {
        const major = el.getAttribute('data-add-minor');
        const minor = await askText('新增小类', '', '在「' + major + '」下');
        if (minor == null || !String(minor).trim()) return;
        await LedgerStore.ensureCategory(major, String(minor).trim());
        render();
      };
    });
    pages.categories.querySelectorAll('.cat-chip-del').forEach((el) => {
      el.onclick = async () => {
        const major = el.getAttribute('data-major');
        const minor = el.getAttribute('data-minor');
        const ok = await askConfirm('删除小类「' + major + ' · ' + minor + '」？', '删除');
        if (!ok) return;
        try {
          await LedgerStore.deleteMinor(major, minor);
          render();
        } catch (e) {
          toast(e.message || String(e));
        }
      };
    });
    pages.categories.querySelectorAll('[data-del-major]').forEach((el) => {
      el.onclick = async () => {
        const major = el.getAttribute('data-del-major');
        const ok = await askConfirm('删除大类「' + major + '」及其全部小类？', '删除');
        if (!ok) return;
        try {
          await LedgerStore.deleteMajor(major);
          render();
        } catch (e) {
          toast(e.message || String(e));
        }
      };
    });
  }

  /** 已维护：大类和小类都有值，与列表「已维护 / 待维护」同一规则 */
  function merchantMaintained(row) {
    return !!(row && row.major && row.minor);
  }

  async function renderMerchants() {
    const list = (await LedgerStore.getMerchants()).slice().sort((a, b) =>
      String(b.lastSeenAt || '').localeCompare(String(a.lastSeenAt || '')),
    );
    let pending = 0;
    for (let i = 0; i < list.length; i++) {
      if (!merchantMaintained(list[i])) pending += 1;
    }
    let html =
      '<div class="page-head"><h2>商家维护</h2>' +
      (pending
        ? '<button type="button" class="btn btn-danger btn-sm" id="delUnmaintained">删除未维护</button>'
        : '') +
      '</div><div class="page-body">' +
      '<p class="hint">仅支付捕获到的商家会进入本列表；文本记账不会加入。已维护：同名下次直接按分类入账。待维护可一键删除，不影响已维护商家和已入账流水。</p>';
    if (!list.length) html += '<div class="empty">暂无商家，支付捕获后会出现在这里</div>';
    for (const m of list) {
      const ok = merchantMaintained(m);
      html +=
        '<div class="merchant-item"><div class="grow"><div class="name">' +
        escapeHtml(m.name) +
        '</div><div class="hint">' +
        (ok
          ? escapeHtml(m.major + ' · ' + m.minor)
          : '未设分类') +
        '</div></div>' +
        (ok
          ? '<span class="tag-ok">已维护</span>'
          : '<span class="tag-wait">待维护</span>') +
        '<div class="item-actions">' +
        '<button type="button" class="btn btn-primary btn-sm" data-m="' +
        escapeAttr(m.name) +
        '">设置</button>' +
        '<button type="button" class="btn btn-danger btn-sm" data-del-m="' +
        escapeAttr(m.name) +
        '">删除</button></div></div>';
    }
    html += '</div>';
    pages.merchants.innerHTML = html;
    const bulkBtn = pages.merchants.querySelector('#delUnmaintained');
    if (bulkBtn) bulkBtn.onclick = () => deleteUnmaintainedConfirm(pending);
    pages.merchants.querySelectorAll('[data-m]').forEach((el) => {
      el.onclick = () => editMerchant(el.getAttribute('data-m'));
    });
    pages.merchants.querySelectorAll('[data-del-m]').forEach((el) => {
      el.onclick = () => deleteMerchantConfirm(el.getAttribute('data-del-m'));
    });
  }

  /** 一键删除全部未设分类的商家 */
  async function deleteUnmaintainedConfirm(count) {
    const ok = await askConfirm(
      '删除 ' + count + ' 个未设分类的商家？已维护的商家和已入账流水会保留。',
      '删除',
    );
    if (!ok) return;
    const n = await LedgerStore.deleteUnmaintainedMerchants();
    toast(n > 0 ? '已删除 ' + n + ' 个未维护商家' : '没有未维护的商家');
    if (state.page === 'merchants') renderMerchants();
    else render();
  }

  async function deleteMerchantConfirm(name) {
    const ok = await askConfirm(
      '删除商家「' + name + '」？删除后下次捕获需重新设置分类。',
      '删除',
    );
    if (!ok) return;
    await LedgerStore.deleteMerchant(name);
    toast('已删除');
    if (state.page === 'merchants') renderMerchants();
    else render();
  }

  async function editMerchant(name) {
    // 只允许维护已在捕获列表中的商家；若不存在（异常）则仅支付场景可新建
    let row = await LedgerStore.findMerchantExact(name);
    if (!row && state.pendingPayment && state.pendingPayment.merchant === name) {
      row = await LedgerStore.upsertMerchant(name, {});
    }
    if (!row) {
      toast('仅支付捕获的商家可维护');
      return;
    }
    const sheet = $('#sheet');
    const body = $('#sheetBody');
    body.innerHTML =
      '<h3 style="margin:0 0 8px">设置商家分类</h3><p class="hint">' +
      escapeHtml(name) +
      '</p>' +
      field('大类', 'mMajor', (row && row.major) || '') +
      field('小类', 'mMinor', (row && row.minor) || '') +
      '<div class="parse-actions">' +
      '<button type="button" class="btn btn-danger" id="mDel">删除</button>' +
      '<button type="button" class="btn btn-ghost" id="mCancel">取消</button>' +
      '<button type="button" class="btn btn-primary" id="mSave">保存</button></div>';
    sheet.classList.add('show');
    $('#mCancel').onclick = () => sheet.classList.remove('show');
    $('#mDel').onclick = async () => {
      sheet.classList.remove('show');
      await deleteMerchantConfirm(name);
    };
    $('#mSave').onclick = async () => {
      const major = $('#mMajor').value.trim();
      const minor = $('#mMinor').value.trim();
      if (!major || !minor) {
        toast('请填写大类和小类');
        return;
      }
      await LedgerStore.ensureCategory(major, minor);
      await LedgerStore.upsertMerchant(name, { major, minor });
      sheet.classList.remove('show');
      render();
      toast('已维护 ' + name);
    };
  }

  async function renderStats() {
    const s = state.stats;
    const all = await LedgerStore.getTxns();
    const wantIncome = s.io === 'income';
    let filtered = all.filter((t) => !!t.isIncome === wantIncome);
    if (s.dim === 'time') {
      const range = periodRange(s.period);
      filtered = filtered.filter((t) => {
        const d = new Date(t.occurredAt).getTime();
        return d >= range[0] && d < range[1];
      });
    } else {
      const book = await LedgerStore.defaultLedger();
      filtered = filtered.filter((t) => t.ledgerId === book.id);
    }
    const byCat = {};
    for (const t of filtered) {
      const key =
        s.grain === 'major' ? t.major : t.major + ' · ' + t.minor;
      byCat[key] = (byCat[key] || 0) + t.amount;
    }
    const slices = Object.keys(byCat)
      .map((k) => ({ key: k, value: byCat[k] }))
      .sort((a, b) => b.value - a.value);
    const total = filtered.reduce((x, t) => x + t.amount, 0);
    const palette = ['#0F6B56', '#1A8F72', '#7BB8A4', '#C24B3A', '#E0B35A', '#5B7C99'];

    let html =
      '<div class="page-head"><h2>统计</h2></div><div class="page-body">' +
      '<div class="seg" id="ioSeg"><button type="button" data-io="expense" class="' +
      (s.io === 'expense' ? 'active' : '') +
      '">支出</button><button type="button" data-io="income" class="' +
      (s.io === 'income' ? 'active' : '') +
      '">收入</button></div>' +
      '<div class="seg"><button type="button" data-dim="time" class="' +
      (s.dim === 'time' ? 'active' : '') +
      '">时间周期</button><button type="button" data-dim="ledger" class="' +
      (s.dim === 'ledger' ? 'active' : '') +
      '">按账本</button></div>' +
      '<div class="filter-row">' +
      '<button type="button" data-period="week" class="' +
      (s.period === 'week' ? 'active' : '') +
      '">本周</button>' +
      '<button type="button" data-period="month" class="' +
      (s.period === 'month' ? 'active' : '') +
      '">本月</button>' +
      '<button type="button" data-grain="major" class="' +
      (s.grain === 'major' ? 'active' : '') +
      '">大类</button>' +
      '<button type="button" data-grain="minor" class="' +
      (s.grain === 'minor' ? 'active' : '') +
      '">小类</button></div>' +
      '<div class="stat-summary"><div class="card"><div class="k">合计</div><div class="v">¥' +
      money(total) +
      '</div></div><div class="card"><div class="k">笔数</div><div class="v">' +
      filtered.length +
      '</div></div></div>' +
      '<div class="settings-card"><div class="hint" style="margin-bottom:8px">点分类查看流水（最近在上）</div>';

    if (!slices.length) html += '<div class="empty">暂无数据</div>';
    slices.forEach((e, i) => {
      html +=
        '<button type="button" class="cat-row" data-slice="' +
        escapeAttr(e.key) +
        '"><span class="dot" style="background:' +
        palette[i % palette.length] +
        '"></span><span class="grow">' +
        escapeHtml(e.key) +
        '</span><span>¥' +
        money(e.value) +
        '</span><span>›</span></button>';
    });
    html += '</div></div>';
    pages.stats.innerHTML = html;

    pages.stats.querySelectorAll('[data-io]').forEach((b) => {
      b.onclick = () => {
        state.stats.io = b.getAttribute('data-io');
        render();
      };
    });
    pages.stats.querySelectorAll('[data-dim]').forEach((b) => {
      b.onclick = () => {
        state.stats.dim = b.getAttribute('data-dim');
        render();
      };
    });
    pages.stats.querySelectorAll('[data-period]').forEach((b) => {
      b.onclick = () => {
        state.stats.period = b.getAttribute('data-period');
        render();
      };
    });
    pages.stats.querySelectorAll('[data-grain]').forEach((b) => {
      b.onclick = () => {
        state.stats.grain = b.getAttribute('data-grain');
        render();
      };
    });
    pages.stats.querySelectorAll('[data-slice]').forEach((b) => {
      b.onclick = () => {
        const key = b.getAttribute('data-slice');
        if (state.stats.grain === 'minor') {
          const parts = key.split(' · ');
          state.txnFilter = {
            title: key,
            major: parts[0],
            minor: parts.slice(1).join(' · '),
          };
        } else {
          state.txnFilter = { title: key, major: key, minor: null };
        }
        go('txnlist');
      };
    });
  }

  function periodRange(period) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (period === 'week') {
      const start = new Date(today);
      start.setDate(today.getDate() - ((today.getDay() + 6) % 7));
      const end = new Date(start);
      end.setDate(start.getDate() + 7);
      return [start.getTime(), end.getTime()];
    }
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return [start.getTime(), end.getTime()];
  }

  async function renderTxnList() {
    const f = state.txnFilter || { title: '流水', major: null, minor: null };
    const s = state.stats;
    const all = await LedgerStore.getTxns();
    const wantIncome = s.io === 'income';
    let filtered = all.filter((t) => !!t.isIncome === wantIncome);
    if (s.dim === 'time') {
      const range = periodRange(s.period);
      filtered = filtered.filter((t) => {
        const d = new Date(t.occurredAt).getTime();
        return d >= range[0] && d < range[1];
      });
    }
    if (f.major) filtered = filtered.filter((t) => t.major === f.major);
    if (f.minor) filtered = filtered.filter((t) => t.minor === f.minor);
    filtered.sort((a, b) => String(b.occurredAt).localeCompare(String(a.occurredAt)));
    const total = filtered.reduce((x, t) => x + t.amount, 0);

    let html =
      '<div class="page-head"><button type="button" class="btn btn-ghost" id="backStats" style="flex:0;padding:6px 8px">‹</button>' +
      '<h2 style="text-align:center;font-size:18px">' +
      escapeHtml(f.title) +
      '</h2><span style="width:36px"></span></div><div class="page-body">' +
      '<p class="hint">共 ' +
      filtered.length +
      ' 笔 · ¥' +
      money(total) +
      ' · 最近在上</p>';
    if (!filtered.length) html += '<div class="empty">暂无记录</div>';
    for (const t of filtered) {
      const sign = t.isIncome ? '+' : '-';
      html +=
        '<div class="txn-tile"><div class="parse-row"><strong>' +
        escapeHtml(t.major + ' · ' + t.minor) +
        '</strong><span class="amt ' +
        (t.isIncome ? 'income' : 'expense') +
        '">' +
        sign +
        t.amount.toFixed(2) +
        '</span></div><div class="hint" style="margin-top:6px">' +
        fmtTime(t.occurredAt) +
        '</div>' +
        (t.note
          ? '<div class="note-line">' + escapeHtml(t.note) + '</div>'
          : '') +
        '</div>';
    }
    html += '</div>';
    pages.txnlist.innerHTML = html;
    $('#backStats').onclick = () => go('stats');
  }

  async function renderSettings() {
    const s = await LedgerStore.getSettings();
    const paths = LedgerBridge.getPaths();
    const ver = LedgerBridge.getWwwVersion();
    const appVer = LedgerBridge.getAppVersion() || {};
    const models = s.cachedDeepseekModels || [];
    const selected = s.deepseekModelId || 'deepseek-chat';
    let modelOptions = '';
    const list = models.length ? models : [selected];
    for (let i = 0; i < list.length; i++) {
      const id = list[i];
      modelOptions +=
        '<option value="' +
        escapeAttr(id) +
        '"' +
        (id === selected ? ' selected' : '') +
        '>' +
        escapeHtml(id) +
        '</option>';
    }
    let html =
      '<div class="page-head"><h2>设置</h2></div><div class="page-body">' +
      '<div class="settings-card highlight"><div style="font-weight:600;margin-bottom:8px">检查更新 www</div>' +
      '<p class="hint">日常界面/逻辑走这里，无需重装 APK。私有仓库需 Token。</p>' +
      field('当前版本', 'wwwVer', ver) +
      '<label class="field"><span>GitHub Token（私有仓库必填）</span>' +
      '<input id="ghToken" type="password" value="' +
      escapeAttr(s.githubToken || '') +
      '" autocomplete="off" /></label>' +
      field(
        'updateManifestUrl',
        'manifestUrl',
        s.updateManifestUrl ||
          'https://raw.githubusercontent.com/zhangancai/ledger/v2/www/version.json',
      ) +
      '<div class="parse-actions" style="margin-top:10px">' +
      '<button type="button" class="btn btn-ghost" id="reloadPage">重新加载</button>' +
      '<button type="button" class="btn btn-primary" id="checkUpdate">检查更新 www</button></div>' +
      '<div class="parse-actions" style="margin-top:8px">' +
      '<button type="button" class="btn btn-ghost" id="forceUpdate" style="flex:1">强制重新下载</button></div>' +
      '<p class="hint" id="updateHint" style="margin-top:8px">若显示「已是最新」但界面没变：点强制重新下载，或对比下方本地/远程版本号。</p></div>' +
      '<div class="settings-card"><div style="font-weight:600;margin-bottom:8px">检查更新 APK（壳）</div>' +
      '<p class="hint">仅 Bridge / 无障碍 / 小组件等原生能力变更时才需要。日常用上面的 www 更新即可。</p>' +
      '<div class="hint" style="margin-bottom:8px">本机壳：' +
      escapeHtml(String(appVer.versionName || '?')) +
      '（code ' +
      escapeHtml(String(appVer.versionCode || 0)) +
      '）</div>' +
      '<div class="parse-actions">' +
      '<button type="button" class="btn btn-primary" id="checkApk" style="flex:1">检查更新 APK</button></div>' +
      '<p class="hint" id="apkHint" style="margin-top:8px">远程 version.json 里配置 apkUrl / apkVersionCode 后可下载安装。</p></div>' +
      '<div class="settings-card"><div style="font-weight:600;margin-bottom:8px">DeepSeek</div>' +
      field('API Key', 'dsKey', s.deepseekApiKey || '') +
      '<label class="field"><span>模型</span><select id="dsModel">' +
      modelOptions +
      '</select></label>' +
      '<p class="hint" id="dsStatus">' +
      (s.deepseekApiKey
        ? '已配置 · 模型 ' + escapeHtml(selected)
        : '未配置 · 解析将使用本地规则') +
      '</p>' +
      '<div class="parse-actions" style="margin-top:10px">' +
      '<button type="button" class="btn btn-ghost" id="fetchModels">拉取模型</button>' +
      '<button type="button" class="btn btn-ghost" id="testDs">测试连接</button>' +
      '<button type="button" class="btn btn-primary" id="saveDs">保存</button></div></div>' +
      '<div class="settings-card"><div style="font-weight:600;margin-bottom:8px">支付捕获</div>' +
      '<div class="row-between"><span>无障碍</span><button type="button" class="btn btn-ghost btn-sm" id="openA11y">去开启</button></div>' +
      '<div class="row-between" style="margin-top:8px"><span>状态</span><span class="hint" id="a11yState">…</span></div>' +
      '<div class="row-between" style="margin-top:8px"><span>捕获开关</span><button type="button" class="btn btn-ghost btn-sm" id="togCapture">切换</button></div>' +
      '<div class="parse-actions" style="margin-top:10px"><button type="button" class="btn btn-ghost" id="fakePay">模拟支付页</button></div></div>' +
      '<div class="settings-card"><div style="font-weight:600;margin-bottom:8px">路径</div>' +
      '<div class="hint mono">' +
      escapeHtml(paths.www || '') +
      '</div><div class="hint mono">' +
      escapeHtml(paths.data || '') +
      '</div></div>' +
      '<div class="settings-card"><button type="button" class="btn btn-ghost" id="goCats" style="width:100%">管理分类</button></div>' +
      '</div>';
    pages.settings.innerHTML = html;
    $('#a11yState').textContent = LedgerBridge.isAccessibilityEnabled()
      ? '已开启'
      : '未开启';
    $('#saveDs').onclick = async () => {
      await saveDeepseekSettings();
      toast('已保存 DeepSeek');
      const st = $('#dsStatus');
      if (st) {
        st.textContent =
          '已配置 · 模型 ' + ($('#dsModel').value || 'deepseek-chat');
      }
    };
    $('#fetchModels').onclick = fetchDeepseekModels;
    $('#testDs').onclick = testDeepseek;
    $('#openA11y').onclick = () => LedgerBridge.openAccessibilitySettings();
    $('#togCapture').onclick = () => {
      const next = !LedgerBridge.isCaptureEnabled();
      LedgerBridge.setCaptureEnabled(next);
      toast(next ? '捕获已开' : '捕获已关');
    };
    $('#fakePay').onclick = () =>
      LedgerBridge.openFakePayment('40.00', '闪动科技');
    $('#reloadPage').onclick = () => LedgerBridge.reloadWebView();
    $('#goCats').onclick = () => go('categories');
    $('#checkUpdate').onclick = () => checkWwwUpdate(false);
    $('#forceUpdate').onclick = () => checkWwwUpdate(true);
    $('#checkApk').onclick = () => checkApkUpdate();
  }

  async function saveDeepseekSettings() {
    const cur = await LedgerStore.getSettings();
    cur.deepseekApiKey = $('#dsKey').value.trim();
    cur.deepseekModelId = ($('#dsModel') && $('#dsModel').value) || 'deepseek-chat';
    await LedgerStore.saveSettings(cur);
    return cur;
  }

  async function fetchDeepseekModels() {
    const key = ($('#dsKey').value || '').trim();
    if (!key) {
      toast('请先填写 API Key');
      return;
    }
    const st = $('#dsStatus');
    if (st) st.textContent = '正在拉取模型列表…';
    try {
      await saveDeepseekSettings();
      const models = await DeepseekApi.listModels(key);
      const cur = await LedgerStore.getSettings();
      cur.cachedDeepseekModels = models;
      if (models.indexOf(cur.deepseekModelId) < 0) {
        cur.deepseekModelId = models[0];
      }
      await LedgerStore.saveSettings(cur);
      toast('已拉取 ' + models.length + ' 个模型');
      renderSettings();
    } catch (e) {
      if (st) st.textContent = '拉取失败：' + (e.message || e);
      toast('拉取失败：' + (e.message || e));
    }
  }

  async function testDeepseek() {
    const key = ($('#dsKey').value || '').trim();
    const model = ($('#dsModel') && $('#dsModel').value) || 'deepseek-chat';
    if (!key) {
      toast('请先填写 API Key');
      return;
    }
    const st = $('#dsStatus');
    if (st) st.textContent = '正在测试连接…';
    try {
      await saveDeepseekSettings();
      const text = await DeepseekApi.testConnection(key, model);
      if (st) st.textContent = '测试成功 · ' + model + ' · 回复「' + text + '」';
      toast('DeepSeek 连接成功');
    } catch (e) {
      if (st) st.textContent = '测试失败：' + (e.message || e);
      toast('测试失败：' + (e.message || e));
    }
  }

  async function checkWwwUpdate(force) {
    const hint = $('#updateHint');
    const s = await LedgerStore.getSettings();
    const url =
      ($('#manifestUrl') && $('#manifestUrl').value.trim()) ||
      s.updateManifestUrl;
    const token = ($('#ghToken') && $('#ghToken').value.trim()) || s.githubToken || '';
    s.updateManifestUrl = url;
    s.githubToken = token;
    await LedgerStore.saveSettings(s);
    if (hint) hint.textContent = force ? '强制下载中…' : '正在检查…';
    try {
      const headers = { Accept: 'application/json' };
      if (token) headers.Authorization = 'Bearer ' + token;
      const resp = await fetch(url + (url.indexOf('?') >= 0 ? '&' : '?') + 't=' + Date.now(), {
        headers: headers,
        cache: 'no-store',
      });
      if (resp.status === 404) {
        throw new Error(
          '404：私有仓库未带 Token，或远程无该文件。请填 GitHub Token，或把仓库改为 Public',
        );
      }
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const remote = await resp.json();
      const local = LedgerBridge.getWwwVersion();
      if (hint) {
        hint.textContent =
          '本地 ' + local + ' · 远程 ' + remote.version + (force ? ' · 强制下载' : '');
      }
      if (!force && String(remote.version) === String(local)) {
        toast('版本号相同（' + local + '），界面若未变请点「强制重新下载」');
        return;
      }
      if (hint) {
        hint.textContent =
          '本地 ' + local + ' → 远程 ' + remote.version + '，下载中…';
      }
      window.__onWwwUpdateResult = function (raw) {
        let r;
        try {
          r = typeof raw === 'string' ? JSON.parse(raw) : raw;
          if (typeof r === 'string') r = JSON.parse(r);
        } catch (_) {
          r = { ok: false, message: String(raw) };
        }
        if (r.ok) {
          LedgerBridge.setWwwVersion(remote.version);
          if (hint) hint.textContent = '更新成功 ' + remote.version;
          toast('www 已更新，即将刷新');
          setTimeout(() => LedgerBridge.reloadWebView(), 600);
        } else {
          if (hint) hint.textContent = '失败：' + (r.message || '');
          toast(r.message || '更新失败');
        }
      };
      LedgerBridge.updateWwwFromUrl({
        zipUrl: remote.zipUrl,
        wwwSubdir: remote.wwwSubdir || '',
        version: remote.version,
        authToken: token,
      });
    } catch (e) {
      if (hint) hint.textContent = '检查失败：' + (e.message || e);
      toast('检查失败：' + (e.message || e));
    }
  }

  /** 检查并下载安装壳 APK（低频） */
  async function checkApkUpdate() {
    const hint = $('#apkHint');
    const s = await LedgerStore.getSettings();
    const url =
      ($('#manifestUrl') && $('#manifestUrl').value.trim()) ||
      s.updateManifestUrl ||
      'https://raw.githubusercontent.com/zhangancai/ledger/v2/www/version.json';
    const token = ($('#ghToken') && $('#ghToken').value.trim()) || s.githubToken || '';
    const local = LedgerBridge.getAppVersion() || {};
    const localCode = Number(local.versionCode || 0);
    if (hint) hint.textContent = '正在检查壳版本…';
    try {
      const headers = { Accept: 'application/json' };
      if (token) headers.Authorization = 'Bearer ' + token;
      const resp = await fetch(url + (url.indexOf('?') >= 0 ? '&' : '?') + 't=' + Date.now(), {
        headers: headers,
        cache: 'no-store',
      });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const remote = await resp.json();
      const remoteCode = Number(remote.apkVersionCode || 0);
      const apkUrl = (remote.apkUrl || '').trim();
      if (hint) {
        hint.textContent =
          '本机 code ' +
          localCode +
          ' · 远程 code ' +
          remoteCode +
          (remote.apkVersionName ? '（' + remote.apkVersionName + '）' : '');
      }
      if (!remoteCode || !apkUrl) {
        toast('远程未配置 apkUrl / apkVersionCode，暂无壳更新包');
        if (hint) {
          hint.textContent =
            (hint.textContent || '') +
            ' · 请在 GitHub Release 上传 APK，并把直链写入 version.json 的 apkUrl';
        }
        return;
      }
      if (remoteCode <= localCode) {
        toast('壳已是最新（code ' + localCode + '）');
        return;
      }
      if (hint) hint.textContent = '发现新壳 ' + remote.apkVersionName + '，下载中…';
      toast('开始下载 APK…');
      window.__onApkUpdateResult = function (raw) {
        let r;
        try {
          r = typeof raw === 'string' ? JSON.parse(raw) : raw;
          if (typeof r === 'string') r = JSON.parse(r);
        } catch (_) {
          r = { ok: false, message: String(raw) };
        }
        if (r.ok) {
          if (hint) hint.textContent = r.message || '已拉起安装';
          toast(r.message || '请按系统提示安装');
        } else {
          if (hint) hint.textContent = '失败：' + (r.message || '');
          toast(r.message || 'APK 更新失败');
        }
      };
      LedgerBridge.updateApkFromUrl({ apkUrl: apkUrl });
    } catch (e) {
      if (hint) hint.textContent = '检查失败：' + (e.message || e);
      toast('检查失败：' + (e.message || e));
    }
  }

  function showBanner(ev) {
    state.pendingPayment = ev;
    $('#captureTitle').textContent = '检测到支付 ¥' + ev.amount;
    $('#captureSub').textContent = '商家：' + (ev.merchant || '') + ' · 点按确认或维护';
    $('#captureBanner').classList.add('show');
  }

  function hideBanner() {
    $('#captureBanner').classList.remove('show');
  }

  async function handlePaymentEvent(ev) {
    if (!ev || ev.type === 'service_state') return;
    const merchant = String(ev.merchant || '').trim() || '未知商家';
    const amount = String(ev.amount || '');
    await LedgerStore.upsertMerchant(merchant, {});
    const mapped = await LedgerStore.findMerchantExact(merchant);
    if (mapped && mapped.major && mapped.minor) {
      await LedgerStore.addTxn({
        amount: parseFloat(amount),
        isIncome: false,
        major: mapped.major,
        minor: mapped.minor,
        note: merchant,
        source: 'accessibility_auto',
      });
      await refreshSnapshot();
      toast('已记 ¥' + amount + ' · ' + mapped.major + ' / ' + mapped.minor);
      if (state.page === 'home') render();
      return;
    }
    showBanner({ amount, merchant, raw: ev });
  }

  async function drainPayments() {
    const list = LedgerBridge.drainPaymentQueue();
    for (const ev of list) {
      await handlePaymentEvent(ev);
    }
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function escapeAttr(s) {
    return escapeHtml(s).replace(/'/g, '&#39;');
  }

  // 事件绑定
  document.querySelectorAll('#tabbar button').forEach((b) => {
    b.onclick = () => go(b.dataset.go);
  });
  $('#captureConfirm').onclick = () => {
    const p = state.pendingPayment;
    if (!p) return;
    openConfirmSheet({
      title: '支付确认入账',
      engine: '无障碍',
      amount: parseFloat(p.amount),
      isIncome: false,
      major: '其他',
      minor: '未分类',
      note: p.merchant,
      source: 'accessibility_confirm',
      alsoMaintain: true,
      merchantName: p.merchant,
    });
  };
  $('#captureBind').onclick = () => {
    const p = state.pendingPayment;
    if (!p) return;
    hideBanner();
    editMerchant(p.merchant);
  };

  window.__onPaymentEvent = function (raw) {
    try {
      const ev = typeof raw === 'string' ? JSON.parse(raw) : raw;
      handlePaymentEvent(ev);
    } catch (e) {
      console.warn(e);
    }
  };
  window.__onAppResume = function () {
    drainPayments();
  };
  window.__onWwwUpdateResult = window.__onWwwUpdateResult || function () {};

  LedgerStore.ensureReady()
    .then(() => refreshSnapshot())
    .then(() => {
      const hash = (location.hash || '#/home').replace(/^#\/?/, '') || 'home';
      go(hash === 'categories' ? 'categories' : hash);
      drainPayments();
    });
})();
