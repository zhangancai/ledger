/**
 * 听账原型 V3 — 语音/文本切换、入账点按改删、桌面小组件
 */
(function () {
  const pages = document.querySelectorAll(".page");
  const tabs = document.querySelectorAll("#tabbar button");
  const chips = document.querySelectorAll("#demoLinks [data-go]");
  const chatScroll = document.getElementById("chatScroll");

  let activeCard = null;
  let todaySpend = 128;
  const ledgerCreated = new Date(2026, 8, 1); // 2026-09-01

  function go(name) {
    pages.forEach((p) => p.classList.toggle("active", p.dataset.page === name));
    tabs.forEach((t) => t.classList.toggle("active", t.dataset.go === name));
    chips.forEach((c) => c.classList.toggle("active", c.dataset.go === name));
    if (name === "home" && chatScroll) {
      requestAnimationFrame(() => {
        chatScroll.scrollTop = chatScroll.scrollHeight;
      });
    }
    if (name === "widget") refreshWidget();
  }

  document.querySelectorAll("[data-go]").forEach((el) => {
    el.addEventListener("click", () => go(el.dataset.go));
  });

  // 底部输入区：语音 / 文本切换
  const inputDock = document.getElementById("inputDock");
  const voicePanel = document.getElementById("voicePanel");
  const textPanel = document.getElementById("textPanel");
  const toText = document.getElementById("toText");
  const toVoice = document.getElementById("toVoice");

  function setInputMode(mode) {
    const isVoice = mode === "voice";
    if (inputDock) inputDock.dataset.mode = mode;
    voicePanel.classList.toggle("hide", !isVoice);
    textPanel.classList.toggle("hide", isVoice);
    if (!isVoice) {
      const input = document.getElementById("textInput");
      if (input) input.focus();
    }
  }

  if (toText) toText.addEventListener("click", () => setInputMode("text"));
  if (toVoice) toVoice.addEventListener("click", () => setInputMode("voice"));

  // 按住说话
  const holdMic = document.getElementById("holdMic");
  if (holdMic) {
    const start = () => {
      holdMic.classList.add("recording");
      holdMic.textContent = "正在听… 松开结束";
    };
    const end = () => {
      holdMic.classList.remove("recording");
      holdMic.textContent = "按住 说话记账";
      appendParsed("买了瓶水花了三块", "语音", true);
    };
    holdMic.addEventListener("mousedown", start);
    holdMic.addEventListener("mouseup", end);
    holdMic.addEventListener("mouseleave", () => {
      if (holdMic.classList.contains("recording")) end();
    });
    holdMic.addEventListener("touchstart", (e) => {
      e.preventDefault();
      start();
    }, { passive: false });
    holdMic.addEventListener("touchend", (e) => {
      e.preventDefault();
      end();
    });
  }

  // 文本发送
  const textInput = document.getElementById("textInput");
  const textSend = document.getElementById("textSend");
  function submitText() {
    const raw = (textInput.value || "").trim();
    if (!raw) return;
    textInput.value = "";
    appendParsed(raw, "文本", false);
  }
  if (textSend) textSend.addEventListener("click", submitText);
  if (textInput) {
    textInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submitText();
      }
    });
  }

  /** 简易原型解析：从文本抽金额与分类线索 */
  function roughParse(text) {
    const incomeHit = /收入|工资|奖金|红包|进账/.test(text);
    let amount = 0;
    const arab = text.match(/(\d+(?:\.\d+)?)\s*(?:块|元|块钱)?/);
    const cnMap = { 三十五: 35, 三块五: 3.5, 三块: 3, 八千: 8000, 四十五: 45 };
    if (arab) amount = Number(arab[1]);
    else {
      for (const [k, v] of Object.entries(cnMap)) {
        if (text.includes(k)) {
          amount = v;
          break;
        }
      }
    }
    if (!amount) amount = 12;

    let cat = "其他 · 未分类 · 今天";
    if (/午餐|早饭|早餐|晚饭|晚餐|咖啡|水|零食|餐饮/.test(text)) {
      if (/午餐/.test(text)) cat = "餐饮 · 午餐 · 今天";
      else if (/水/.test(text)) cat = "购物 · 日用品 · 今天";
      else if (/咖啡|饮/.test(text)) cat = "餐饮 · 饮品 · 今天";
      else cat = "餐饮 · 其他 · 今天";
    } else if (/打车|地铁|公交|加油|交通/.test(text)) {
      cat = "交通 · 打车 · 今天";
    } else if (incomeHit) {
      cat = "收入 · 工资 · 今天";
    }

    const signed = incomeHit ? amount : -Math.abs(amount);
    return { cat, amount: signed, type: incomeHit ? "income" : "expense" };
  }

  function appendParsed(text, source, offline) {
    const user = document.createElement("div");
    user.className = "bubble user";
    user.innerHTML = `${escapeHtml(text)}<div class="meta">${offline ? "端上识别 · " : ""}${source}</div>`;

    const parsed = roughParse(text);
    const card = document.createElement("div");
    card.className = "parse-card";
    const amtCls = parsed.type === "expense" ? "expense" : "income";
    const amtStr = (parsed.amount > 0 ? "+" : "") + parsed.amount.toFixed(2);
    card.innerHTML = `
      <div class="head">
        <strong>解析预览 · 待确认</strong>
        <span class="badge${offline ? " warn" : ""}">${offline ? "已用离线解析" : "DeepSeek V4 Flash"}</span>
      </div>
      <div class="parse-row">
        <span>${escapeHtml(parsed.cat)}</span>
        <span class="amt ${amtCls}">${amtStr}</span>
      </div>
      <div class="parse-actions">
        <button type="button" class="btn btn-ghost dismiss-dyn">取消</button>
        <button type="button" class="btn btn-primary confirm-dyn">确认</button>
      </div>`;

    chatScroll.appendChild(user);
    chatScroll.appendChild(card);
    chatScroll.scrollTop = chatScroll.scrollHeight;

    card.querySelector(".dismiss-dyn").addEventListener("click", () => {
      user.remove();
      card.remove();
    });
    card.querySelector(".confirm-dyn").addEventListener("click", () => {
      confirmCard(card, {
        text,
        cat: parsed.cat,
        amount: parsed.amount,
        type: parsed.type,
        badge: offline ? "已用离线解析" : "DeepSeek V4 Flash",
        warn: offline,
      });
    });
  }

  function confirmCard(card, data) {
    card.classList.add("confirmed");
    card.dataset.cat = data.cat;
    card.dataset.amt = String(data.amount);
    card.dataset.type = data.type;
    card.dataset.text = data.text;
    card.dataset.id = "tx-" + Date.now();
    card.innerHTML = `
      <div class="head">
        <strong>已确认入账</strong>
        <span class="badge${data.warn ? " warn" : ""}">${data.badge}</span>
      </div>
      <div class="parse-row">
        <span>${escapeHtml(data.cat)}</span>
        <span class="amt ${data.type}">${formatAmt(data.amount)}</span>
      </div>
      <div class="tap-hint">点按可修改或删除</div>`;
    bumpBalance(data.amount);
    if (data.amount < 0) {
      todaySpend = Math.round((todaySpend + Math.abs(data.amount)) * 100) / 100;
      refreshWidget();
    }
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatAmt(n) {
    const num = Number(n);
    const sign = num > 0 ? "+" : "";
    return sign + num.toFixed(2);
  }

  function getBalance() {
    const el = document.getElementById("balanceValue");
    return Number(String(el.textContent).replace(/,/g, ""));
  }

  function setBalance(next) {
    const el = document.getElementById("balanceValue");
    el.textContent = next.toLocaleString("en-US", { maximumFractionDigits: 0 });
    el.classList.toggle("neg", next < 0);
  }

  function bumpBalance(delta) {
    setBalance(Math.round((getBalance() + delta) * 100) / 100);
    refreshWidget();
  }

  // 首页待确认预览
  const confirmPreview = document.getElementById("confirmPreview");
  const dismissPreview = document.getElementById("dismissPreview");
  if (confirmPreview) {
    confirmPreview.addEventListener("click", () => {
      const card = confirmPreview.closest(".parse-card");
      // 拆成两张已确认卡，便于点按单笔操作
      const parent = card.parentNode;
      const ref = document.createElement("div");
      parent.insertBefore(ref, card);
      card.remove();

      const c1 = makeConfirmedCard({
        text: "工资收入八千",
        cat: "收入 · 工资 · 今天",
        amount: 8000,
        type: "income",
        badge: "DeepSeek V4 Flash",
      });
      const c2 = makeConfirmedCard({
        text: "昨天打车三十五块五",
        cat: "交通 · 打车 · 昨天",
        amount: -35.5,
        type: "expense",
        badge: "DeepSeek V4 Flash",
      });
      parent.insertBefore(c1, ref);
      parent.insertBefore(c2, ref);
      ref.remove();
      bumpBalance(8000 - 35.5);
      todaySpend = Math.round((todaySpend + 35.5) * 100) / 100;
      refreshWidget();
    });
  }
  if (dismissPreview) {
    dismissPreview.addEventListener("click", () => {
      dismissPreview.closest(".parse-card").remove();
    });
  }

  function makeConfirmedCard(data) {
    const card = document.createElement("div");
    card.className = "parse-card confirmed";
    card.dataset.cat = data.cat;
    card.dataset.amt = String(data.amount);
    card.dataset.type = data.type;
    card.dataset.text = data.text;
    card.dataset.id = "tx-" + Date.now() + Math.random().toString(16).slice(2);
    card.innerHTML = `
      <div class="head">
        <strong>已确认入账</strong>
        <span class="badge">${data.badge}</span>
      </div>
      <div class="parse-row">
        <span>${escapeHtml(data.cat)}</span>
        <span class="amt ${data.type}">${formatAmt(data.amount)}</span>
      </div>
      <div class="tap-hint">点按可修改或删除</div>`;
    return card;
  }

  // 点已入账卡片 → 操作菜单
  const actionSheet = document.getElementById("actionSheet");
  const editSheet = document.getElementById("editSheet");
  const deleteSheet = document.getElementById("deleteSheet");

  chatScroll.addEventListener("click", (e) => {
    if (e.target.closest(".parse-actions")) return;
    const card = e.target.closest(".parse-card.confirmed");
    if (!card) return;
    openActionSheet(card);
  });

  function openActionSheet(card) {
    activeCard = card;
    const amt = Number(card.dataset.amt);
    document.getElementById("actionTitle").textContent = card.dataset.cat || "账目";
    const amtEl = document.getElementById("actionAmt");
    amtEl.textContent = formatAmt(amt);
    amtEl.className = "action-amt " + (amt < 0 ? "expense" : "income");
    actionSheet.classList.add("show");
  }

  function closeSheets() {
    actionSheet.classList.remove("show");
    editSheet.classList.remove("show");
    deleteSheet.classList.remove("show");
  }

  document.getElementById("actionCancel").addEventListener("click", closeSheets);
  actionSheet.addEventListener("click", (e) => {
    if (e.target === actionSheet) closeSheets();
  });

  document.getElementById("actionEdit").addEventListener("click", () => {
    if (!activeCard) return;
    actionSheet.classList.remove("show");
    document.getElementById("editText").value = activeCard.dataset.text || "";
    document.getElementById("editCat").value = activeCard.dataset.cat || "";
    document.getElementById("editAmt").value = activeCard.dataset.amt || "";
    editSheet.classList.add("show");
  });

  document.getElementById("actionDelete").addEventListener("click", () => {
    if (!activeCard) return;
    actionSheet.classList.remove("show");
    document.getElementById("deleteHint").textContent =
      "将删除「" + (activeCard.dataset.cat || "") + " " + formatAmt(Number(activeCard.dataset.amt)) + "」，余额回滚。";
    deleteSheet.classList.add("show");
  });

  document.getElementById("editCancel").addEventListener("click", closeSheets);
  editSheet.addEventListener("click", (e) => {
    if (e.target === editSheet) closeSheets();
  });

  document.getElementById("editOk").addEventListener("click", () => {
    if (!activeCard) return;
    const oldAmt = Number(activeCard.dataset.amt);
    let newAmt = Number(document.getElementById("editAmt").value);
    const newCat = document.getElementById("editCat").value.trim() || activeCard.dataset.cat;
    const newText = document.getElementById("editText").value.trim() || activeCard.dataset.text;
    if (Number.isNaN(newAmt)) newAmt = oldAmt;

    // 今日花费：支出变化回滚再计入
    if (oldAmt < 0) todaySpend = Math.round((todaySpend - Math.abs(oldAmt)) * 100) / 100;
    if (newAmt < 0) todaySpend = Math.round((todaySpend + Math.abs(newAmt)) * 100) / 100;

    bumpBalance(-oldAmt + newAmt);
    activeCard.dataset.amt = String(newAmt);
    activeCard.dataset.cat = newCat;
    activeCard.dataset.text = newText;
    activeCard.dataset.type = newAmt < 0 ? "expense" : "income";
    const row = activeCard.querySelector(".parse-row");
    if (row) {
      row.innerHTML = `<span>${escapeHtml(newCat)}</span><span class="amt ${activeCard.dataset.type}">${formatAmt(newAmt)}</span>`;
    }
    closeSheets();
    refreshWidget();
  });

  document.getElementById("deleteCancel").addEventListener("click", closeSheets);
  deleteSheet.addEventListener("click", (e) => {
    if (e.target === deleteSheet) closeSheets();
  });
  document.getElementById("deleteOk").addEventListener("click", () => {
    if (!activeCard) return;
    const amt = Number(activeCard.dataset.amt);
    bumpBalance(-amt);
    if (amt < 0) todaySpend = Math.round((todaySpend - Math.abs(amt)) * 100) / 100;
    activeCard.remove();
    activeCard = null;
    closeSheets();
    refreshWidget();
  });

  // 统计维度
  const dimSeg = document.getElementById("dimSeg");
  const timeFilters = document.getElementById("timeFilters");
  const ledgerFilters = document.getElementById("ledgerFilters");
  const barTitle = document.getElementById("barTitle");
  const sumLabel = document.getElementById("sumLabel");
  if (dimSeg) {
    dimSeg.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        dimSeg.querySelectorAll("button").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const isTime = btn.dataset.dim === "time";
        timeFilters.style.display = isTime ? "flex" : "none";
        ledgerFilters.style.display = isTime ? "none" : "flex";
        barTitle.textContent = isTime ? "时间趋势" : "类别对比";
        sumLabel.textContent = isTime ? "本周支出" : "所选账本支出";
      });
    });
  }

  document.querySelectorAll("#ioSeg button, #timeFilters button, #ledgerFilters button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const parent = btn.parentElement;
      parent.querySelectorAll("button").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
    });
  });

  document.querySelectorAll(".switch").forEach((sw) => {
    sw.addEventListener("click", () => sw.classList.toggle("on"));
  });

  // 支付捕获
  const banner = document.getElementById("captureBanner");
  const demoCapture = document.getElementById("demoCapture");
  const captureConfirm = document.getElementById("captureConfirm");
  if (demoCapture) {
    demoCapture.addEventListener("click", () => {
      go("home");
      banner.classList.add("show");
    });
  }
  if (captureConfirm) {
    captureConfirm.addEventListener("click", () => {
      banner.classList.remove("show");
      const card = makeConfirmedCard({
        text: "瑞幸咖啡 48",
        cat: "餐饮 · 饮品 · 瑞幸咖啡",
        amount: -48,
        type: "expense",
        badge: "支付宝 · 已确认",
      });
      const headBadge = card.querySelector(".head");
      headBadge.innerHTML = '<strong>无障碍入账</strong><span class="badge">支付宝 · 已确认</span>';
      chatScroll.appendChild(card);
      chatScroll.scrollTop = chatScroll.scrollHeight;
      bumpBalance(-48);
      todaySpend = Math.round((todaySpend + 48) * 100) / 100;
      refreshWidget();
    });
  }

  /** 下个月 11 号（相对「今天」） */
  function nextMonth11(from = new Date()) {
    const y = from.getFullYear();
    const m = from.getMonth();
    return new Date(y, m + 1, 11);
  }

  function daysBetween(a, b) {
    const ms = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
      Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    return Math.max(1, Math.round(ms / 86400000));
  }

  function refreshWidget() {
    const balance = getBalance();
    const today = new Date(2026, 8, 14); // 原型定格 2026-09-14
    const end = nextMonth11(today); // 2026-10-11
    const days = daysBetween(today, end);
    const daily = Math.floor((balance / days) * 100) / 100;

    const wToday = document.getElementById("wTodaySpend");
    const wBal = document.getElementById("wBalance");
    const wDaily = document.getElementById("wDaily");
    const wPeriod = document.getElementById("wPeriod");
    if (!wToday) return;

    wToday.textContent = "¥" + todaySpend.toLocaleString("en-US", { maximumFractionDigits: 0 });
    wBal.textContent = "¥" + balance.toLocaleString("en-US", { maximumFractionDigits: 0 });
    wBal.classList.toggle("neg", balance < 0);
    wDaily.textContent = "¥" + daily.toLocaleString("en-US", { maximumFractionDigits: 0 });
    wPeriod.textContent =
      "账本自 " +
      (ledgerCreated.getMonth() + 1) +
      "月" +
      ledgerCreated.getDate() +
      "日 · 至 " +
      (end.getMonth() + 1) +
      "月" +
      end.getDate() +
      "日 · 还剩 " +
      days +
      " 天";
  }

  refreshWidget();
  go("home");
})();
