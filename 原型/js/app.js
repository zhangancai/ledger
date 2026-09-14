/**
 * 听账原型 V2 — 页面切换与关键交互演示
 */
(function () {
  const pages = document.querySelectorAll(".page");
  const tabs = document.querySelectorAll("#tabbar button");
  const chips = document.querySelectorAll("#demoLinks [data-go]");
  const chatScroll = document.getElementById("chatScroll");

  /** 切换页面 */
  function go(name) {
    pages.forEach((p) => p.classList.toggle("active", p.dataset.page === name));
    tabs.forEach((t) => t.classList.toggle("active", t.dataset.go === name));
    chips.forEach((c) => c.classList.toggle("active", c.dataset.go === name));
    if (name === "home" && chatScroll) {
      requestAnimationFrame(() => {
        chatScroll.scrollTop = chatScroll.scrollHeight;
      });
    }
  }

  document.querySelectorAll("[data-go]").forEach((el) => {
    el.addEventListener("click", () => go(el.dataset.go));
  });

  // 语音 / 表单模式
  const modeBtns = document.querySelectorAll(".mode-switch button");
  const voicePanel = document.getElementById("voicePanel");
  const formPanel = document.getElementById("formPanel");
  modeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      modeBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const isVoice = btn.dataset.mode === "voice";
      voicePanel.classList.toggle("hide", !isVoice);
      formPanel.classList.toggle("show", !isVoice);
    });
  });

  // 收支切换
  const typeToggle = document.getElementById("typeToggle");
  if (typeToggle) {
    typeToggle.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        typeToggle.querySelectorAll("button").forEach((b) => {
          b.classList.remove("on-expense", "on-income");
        });
        btn.classList.add(btn.dataset.type === "expense" ? "on-expense" : "on-income");
      });
    });
  }

  // 按住说话演示
  const holdMic = document.getElementById("holdMic");
  if (holdMic) {
    const start = () => {
      holdMic.classList.add("recording");
      holdMic.textContent = "正在听… 松开结束";
    };
    const end = () => {
      holdMic.classList.remove("recording");
      holdMic.textContent = "按住 说话记账";
      appendDemoUtterance();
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

  /** 追加一条离线解析演示气泡 */
  function appendDemoUtterance() {
    const user = document.createElement("div");
    user.className = "bubble user";
    user.innerHTML = '买了瓶水花了三块<br /><div class="meta">腾讯云识别 · 演示</div>';

    const card = document.createElement("div");
    card.className = "parse-card";
    card.innerHTML = `
      <div class="head">
        <strong>解析预览 · 待确认</strong>
        <span class="badge warn">已用离线解析</span>
      </div>
      <div class="parse-row">
        <span>购物 · 日用品 · 今天</span>
        <span class="amt expense">-3.00</span>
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
      card.querySelector(".head").innerHTML =
        '<strong>已确认入账</strong><span class="badge warn">已用离线解析</span>';
      card.querySelector(".parse-actions").remove();
      bumpBalance(-3);
    });
  }

  // 首页待确认预览
  const confirmPreview = document.getElementById("confirmPreview");
  const dismissPreview = document.getElementById("dismissPreview");
  if (confirmPreview) {
    confirmPreview.addEventListener("click", () => {
      const card = confirmPreview.closest(".parse-card");
      card.querySelector(".head").innerHTML =
        '<strong>已确认入账</strong><span class="badge">DeepSeek V4 Flash</span>';
      card.querySelector(".parse-actions").remove();
      bumpBalance(8000 - 35.5);
    });
  }
  if (dismissPreview) {
    dismissPreview.addEventListener("click", () => {
      dismissPreview.closest(".parse-card").remove();
    });
  }

  function bumpBalance(delta) {
    const el = document.getElementById("balanceValue");
    if (!el) return;
    const raw = Number(String(el.textContent).replace(/,/g, ""));
    const next = Math.round((raw + delta) * 100) / 100;
    el.textContent = next.toLocaleString("en-US", { maximumFractionDigits: 0 });
    el.classList.toggle("neg", next < 0);
  }

  // 表单保存提示
  const formSave = document.getElementById("formSave");
  if (formSave) {
    formSave.addEventListener("click", () => {
      const amount = Number(document.getElementById("formAmount").value || 0);
      if (!(amount > 0)) {
        alert("请填写有效金额");
        return;
      }
      const isExpense = typeToggle.querySelector(".on-expense");
      bumpBalance(isExpense ? -amount : amount);
      alert("已保存到账目（表单模式不生成对话记录）");
      document.getElementById("formAmount").value = "";
    });
  }

  // 统计维度互斥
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

  // 开关
  document.querySelectorAll(".switch").forEach((sw) => {
    sw.addEventListener("click", () => sw.classList.toggle("on"));
  });

  // 支付捕获演示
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
      const card = document.createElement("div");
      card.className = "parse-card";
      card.innerHTML = `
        <div class="head">
          <strong>无障碍入账</strong>
          <span class="badge">支付宝 · 已确认</span>
        </div>
        <div class="parse-row">
          <span>餐饮 · 饮品 · 瑞幸咖啡</span>
          <span class="amt expense">-48.00</span>
        </div>`;
      chatScroll.appendChild(card);
      chatScroll.scrollTop = chatScroll.scrollHeight;
      bumpBalance(-48);
    });
  }

  // 编辑对比弹层（点用户气泡演示）
  const editSheet = document.getElementById("editSheet");
  chatScroll.addEventListener("click", (e) => {
    const bubble = e.target.closest(".bubble.user");
    if (!bubble) return;
    editSheet.classList.add("show");
  });
  document.getElementById("editCancel").addEventListener("click", () => {
    editSheet.classList.remove("show");
  });
  document.getElementById("editOk").addEventListener("click", () => {
    editSheet.classList.remove("show");
    alert("已按新文本更新该对话下全部账目（原型演示）");
  });
  editSheet.addEventListener("click", (e) => {
    if (e.target === editSheet) editSheet.classList.remove("show");
  });

  // 初始滚到底
  go("home");
})();
