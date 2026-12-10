/**
 * 本地 JSON 仓库：账本/流水/分类/商家/设置
 */
(function (global) {
  const FILES = {
    ledgers: 'ledgers.json',
    txns: 'txns.json',
    categories: 'categories.json',
    merchants: 'merchants.json',
    settings: 'settings.json',
  };

  function id(prefix) {
    return prefix + '_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
  }

  function seedCategories() {
    return [
      { id: 'g_food', name: '餐饮', minors: ['早餐', '午餐', '晚餐', '零食', '饮品'] },
      { id: 'g_traffic', name: '交通', minors: ['地铁', '公交', '打车', '加油'] },
      { id: 'g_shop', name: '购物', minors: ['衣服', '数码', '日用品'] },
      { id: 'g_badminton', name: '羽毛球', minors: ['球费', '装备'] },
      { id: 'g_income', name: '收入', minors: ['工资', '奖金', '红包'] },
      { id: 'g_other', name: '其他', minors: ['未分类'], system: true },
    ];
  }

  const Store = {
    async loadJson(file, fallback) {
      const raw = LedgerBridge.readText(file);
      if (!raw) return fallback;
      try {
        return JSON.parse(raw);
      } catch (_) {
        return fallback;
      }
    },

    saveJson(file, data) {
      LedgerBridge.writeText(file, JSON.stringify(data, null, 2));
    },

    async ensureReady() {
      let ledgers = await this.loadJson(FILES.ledgers, null);
      if (!ledgers || !ledgers.length) {
        ledgers = [
          {
            id: id('l'),
            name: '默认账本',
            createdAt: new Date().toISOString(),
            isDefault: true,
          },
        ];
        this.saveJson(FILES.ledgers, ledgers);
      }
      let cats = await this.loadJson(FILES.categories, null);
      if (!cats || !cats.length) {
        cats = seedCategories();
        this.saveJson(FILES.categories, cats);
      }
      if (!(await this.loadJson(FILES.txns, null))) this.saveJson(FILES.txns, []);
      if (!(await this.loadJson(FILES.merchants, null))) this.saveJson(FILES.merchants, []);
      if (!(await this.loadJson(FILES.settings, null))) {
        this.saveJson(FILES.settings, {
          deepseekApiKey: '',
          deepseekModelId: 'deepseek-chat',
          cachedDeepseekModels: [],
          updateManifestUrl:
            'https://raw.githubusercontent.com/zhangancai/ledger/v2/www/version.json',
          githubToken: '',
          captureEnabled: true,
        });
      }
      return true;
    },

    async getLedgers() {
      return this.loadJson(FILES.ledgers, []);
    },

    async saveLedgers(list) {
      this.saveJson(FILES.ledgers, list);
    },

    async defaultLedger() {
      const list = await this.getLedgers();
      return list.find((e) => e.isDefault) || list[0];
    },

    async createLedger(name) {
      const n = String(name || '').trim();
      if (!n) throw new Error('账本名称不能为空');
      if (n.length > 20) throw new Error('账本名称不超过 20 字');
      const list = await this.getLedgers();
      if (list.some((e) => e.name === n)) throw new Error('账本名称不可重名');
      const book = {
        id: id('l'),
        name: n,
        createdAt: new Date().toISOString(),
        isDefault: true,
      };
      const next = list.map((e) => Object.assign({}, e, { isDefault: false }));
      next.push(book);
      await this.saveLedgers(next);
      return book;
    },

    async setDefaultLedger(ledgerId) {
      const list = await this.getLedgers();
      if (!list.some((e) => e.id === ledgerId)) throw new Error('账本不存在');
      await this.saveLedgers(
        list.map((e) => Object.assign({}, e, { isDefault: e.id === ledgerId })),
      );
    },

    async deleteLedger(ledgerId) {
      const list = await this.getLedgers();
      if (list.length <= 1) throw new Error('至少保留一个账本');
      const target = list.find((e) => e.id === ledgerId);
      let remain = list.filter((e) => e.id !== ledgerId);
      if (target && target.isDefault) {
        remain = remain
          .slice()
          .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
        remain = remain.map((e, i) =>
          Object.assign({}, e, { isDefault: i === 0 }),
        );
      }
      await this.saveLedgers(remain);
      const txns = await this.getTxns();
      this.saveJson(
        FILES.txns,
        txns.filter((t) => t.ledgerId !== ledgerId),
      );
    },

    async getTxns() {
      return this.loadJson(FILES.txns, []);
    },

    async addTxn( partial ) {
      const book = partial.ledgerId
        ? (await this.getLedgers()).find((e) => e.id === partial.ledgerId)
        : await this.defaultLedger();
      const txn = {
        id: id('t'),
        ledgerId: book.id,
        amount: Math.abs(Number(partial.amount) || 0),
        isIncome: !!partial.isIncome,
        major: partial.major || '其他',
        minor: partial.minor || '未分类',
        note: partial.note || '',
        source: partial.source || 'text',
        occurredAt: partial.occurredAt || new Date().toISOString(),
      };
      const txns = await this.getTxns();
      txns.push(txn);
      this.saveJson(FILES.txns, txns);
      await this.syncWidget();
      return txn;
    },

    async updateTxn(id, patch) {
      const txns = await this.getTxns();
      const i = txns.findIndex((e) => e.id === id);
      if (i < 0) return null;
      const old = txns[i];
      txns[i] = Object.assign({}, old, patch, {
        amount: Math.abs(Number(patch.amount != null ? patch.amount : old.amount)),
      });
      this.saveJson(FILES.txns, txns);
      await this.syncWidget();
      return txns[i];
    },

    async deleteTxn(id) {
      const txns = await this.getTxns();
      const next = txns.filter((e) => e.id !== id);
      this.saveJson(FILES.txns, next);
      await this.syncWidget();
      return next.length !== txns.length;
    },

    async getCategories() {
      return this.loadJson(FILES.categories, seedCategories());
    },

    async saveCategories(list) {
      this.saveJson(FILES.categories, list);
    },

    async ensureCategory(major, minor) {
      const cats = await this.getCategories();
      let g = cats.find((c) => c.name === major);
      let created = false;
      if (!g) {
        g = { id: id('g'), name: major || '其他', minors: [] };
        cats.push(g);
        created = true;
      }
      const m = minor || '未分类';
      if (!g.minors.includes(m)) {
        g.minors.push(m);
        created = true;
      }
      if (created) await this.saveCategories(cats);
      return { major: g.name, minor: m, created };
    },

    /** 删除小类；「其他/未分类」不可删。 */
    async deleteMinor(majorName, minorName) {
      if (majorName === '其他' && minorName === '未分类') {
        throw new Error('系统兜底分类不可删除');
      }
      const cats = await this.getCategories();
      const g = cats.find((c) => c.name === majorName);
      if (!g) return false;
      g.minors = (g.minors || []).filter((m) => m !== minorName);
      await this.saveCategories(cats);
      return true;
    },

    /** 删除大类（含其下小类）；「其他」不可删。 */
    async deleteMajor(majorName) {
      if (majorName === '其他') throw new Error('系统兜底大类不可删除');
      const cats = await this.getCategories();
      const next = cats.filter((c) => c.name !== majorName);
      if (next.length === cats.length) return false;
      await this.saveCategories(next);
      return true;
    },

    matchCategoryFromText(text, cats) {
      let bestMinor = null;
      let bestMajor = null;
      let bestLen = 0;
      for (const g of cats) {
        for (const m of g.minors || []) {
          if (m && text.indexOf(m) >= 0 && m.length > bestLen) {
            bestLen = m.length;
            bestMinor = m;
            bestMajor = g.name;
          }
        }
      }
      if (bestMinor) return { major: bestMajor, minor: bestMinor };
      for (const g of cats) {
        if (text.indexOf(g.name) >= 0) return { major: g.name, minor: null };
      }
      return { major: null, minor: null };
    },

    async getMerchants() {
      return this.loadJson(FILES.merchants, []);
    },

    /**
     * 仅支付捕获链路调用。新建时标记 source=accessibility。
     * 文本记账不要调用本方法。
     */
    async upsertMerchant(name, patch) {
      const n = String(name || '').trim();
      if (!n) return null;
      const list = await this.getMerchants();
      let row = list.find((e) => e.name === n);
      const now = new Date().toISOString();
      if (!row) {
        row = {
          name: n,
          major: '',
          minor: '',
          source: 'accessibility',
          updatedAt: now,
          lastSeenAt: now,
        };
        list.push(row);
      }
      Object.assign(row, patch || {}, { lastSeenAt: now });
      if (!row.source) row.source = 'accessibility';
      if (patch && (patch.major || patch.minor)) row.updatedAt = now;
      this.saveJson(FILES.merchants, list);
      return row;
    },

    async deleteMerchant(name) {
      const n = String(name || '').trim();
      if (!n) return false;
      const list = await this.getMerchants();
      const next = list.filter((e) => e.name !== n);
      if (next.length === list.length) return false;
      this.saveJson(FILES.merchants, next);
      return true;
    },

    /**
     * 删除未维护商家：大类或小类为空的记录。
     * 大类和小类都有值的商家保留。不改流水。
     * @returns {number} 实际删除条数
     */
    async deleteUnmaintainedMerchants() {
      const list = await this.getMerchants();
      const next = [];
      let removed = 0;
      for (let i = 0; i < list.length; i++) {
        const row = list[i] || {};
        // 与页面「待维护」同一规则：缺大类或缺小类都算未维护
        if (row.major && row.minor) {
          next.push(row);
        } else {
          removed += 1;
        }
      }
      if (removed > 0) this.saveJson(FILES.merchants, next);
      return removed;
    },

    async findMerchantExact(name) {
      const n = String(name || '').trim();
      const list = await this.getMerchants();
      return list.find((e) => e.name === n) || null;
    },

    async getSettings() {
      return this.loadJson(FILES.settings, {});
    },

    async saveSettings(s) {
      this.saveJson(FILES.settings, s);
    },

    async snapshotDefault() {
      const book = await this.defaultLedger();
      const txns = (await this.getTxns()).filter((t) => t.ledgerId === book.id);
      let balance = 0;
      let todaySpend = 0;
      const now = new Date();
      const y = now.getFullYear();
      const m = now.getMonth();
      const d = now.getDate();
      for (const t of txns) {
        balance += t.isIncome ? t.amount : -t.amount;
        const od = new Date(t.occurredAt);
        if (
          !t.isIncome &&
          od.getFullYear() === y &&
          od.getMonth() === m &&
          od.getDate() === d
        ) {
          todaySpend += t.amount;
        }
      }
      const days = daysUntilNextMonth11(now);
      const dailyBudget = days <= 0 ? 0 : Math.max(0, balance / days);
      return {
        ledger: book,
        balance,
        todaySpend,
        dailyBudget,
        periodLabel: periodLabel(now, days),
      };
    },

    async syncWidget() {
      const s = await this.snapshotDefault();
      LedgerBridge.updateWidget({
        todaySpend: s.todaySpend,
        balance: s.balance,
        dailyBudget: s.dailyBudget,
        periodLabel: s.periodLabel,
      });
      return s;
    },
  };

  function daysUntilNextMonth11(now) {
    let target = new Date(now.getFullYear(), now.getMonth(), 11);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (!(target > today)) {
      target = new Date(now.getFullYear(), now.getMonth() + 1, 11);
    }
    return Math.round((target - today) / 86400000);
  }

  function periodLabel(now, days) {
    let target = new Date(now.getFullYear(), now.getMonth(), 11);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (!(target > today)) {
      target = new Date(now.getFullYear(), now.getMonth() + 1, 11);
    }
    return '至 ' + (target.getMonth() + 1) + '月' + target.getDate() + '日 · 还剩 ' + days + ' 天';
  }

  global.LedgerStore = Store;
})(window);
