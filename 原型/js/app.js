/* ============================================================
   智能记账助手 · 原型共享脚本
   ============================================================ */

/* ---------- Toast ---------- */
function showToast(msg, phoneId) {
  const host = phoneId ? document.getElementById(phoneId) : document.querySelector('.phone .screen');
  if (!host) return;
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  host.appendChild(t);
  setTimeout(() => t.remove(), 1800);
}

/* ---------- 弹窗 ---------- */
function openModal(html, phoneId) {
  const host = document.getElementById(phoneId);
  const mask = document.createElement('div');
  mask.className = 'modal-mask';
  mask.innerHTML = `<div class="modal">${html}</div>`;
  host.appendChild(mask);
  mask.addEventListener('click', (e) => {
    if (e.target === mask) mask.remove();
  });
  return mask;
}
function closeModal(mask) {
  if (mask) mask.remove();
}

/* ---------- 底部抽屉 ---------- */
function openSheet(html, phoneId) {
  const host = document.getElementById(phoneId);
  const mask = document.createElement('div');
  mask.className = 'sheet-mask';
  mask.innerHTML = `<div class="sheet">${html}</div>`;
  host.appendChild(mask);
  mask.addEventListener('click', (e) => {
    if (e.target === mask) mask.remove();
  });
  return mask;
}

/* ---------- 生成环形图（SVG） ----------
   data: [{value, color, name}]
   返回 SVG 字符串 */
function ringChart(data, size = 128, stroke = 20) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  let segs = '';
  data.forEach(d => {
    const len = (d.value / total) * c;
    segs += `<circle cx="${size/2}" cy="${size/2}" r="${r}"
      fill="none" stroke="${d.color}" stroke-width="${stroke}"
      stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-offset}"
      transform="rotate(-90 ${size/2} ${size/2})" stroke-linecap="butt"/>`;
    offset += len;
  });
  return `<svg class="pie" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="flex-shrink:0">
    <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="#f0f1f5" stroke-width="${stroke}"/>
    ${segs}
  </svg>`;
}

/* ---------- 通用确认弹窗 ---------- */
function confirmDialog({ title, desc, danger, confirmText = '确认', phoneId, onOk }) {
  const mask = openModal(`
    <div class="m-title">${title}</div>
    ${desc ? `<div class="m-desc">${desc}</div>` : ''}
    <div class="m-actions">
      <button class="btn btn-ghost" data-act="cancel">取消</button>
      <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-act="ok">${confirmText}</button>
    </div>`, phoneId);
  mask.addEventListener('click', (e) => {
    const act = e.target.getAttribute && e.target.getAttribute('data-act');
    if (act === 'ok') { closeModal(mask); if (onOk) onOk(); }
    else if (act === 'cancel') closeModal(mask);
  });
  return mask;
}

/* ---------- 快捷入口：自动跳转预览（原型演示用） ---------- */
function demoTime(sec, fn) {
  setTimeout(fn, sec);
}
