// 仅接收登录版 DM 父页面的当班快照。人名和头像只在内存中，绝不写入公开看板数据。
(function () {
  "use strict";
  const origins = ["https://dm111-e8a7d.web.app", "https://dm111-e8a7d.firebaseapp.com"];
  if (parent === window) return;
  const key = name => String(name || "").toLowerCase().replace(/c-shft/g, "cshaft").replace(/[^a-z0-9\u0e00-\u0e7f]+/g, "");
  const cache = new WeakMap();
  let data = new Map(), expires = 0, stamp = "";
  function current() {
    const mins = bkkMins();
    return bkkDateStr(bkkDay0() - (mins < NIGHT_END ? 86400000 : 0)) + "/" +
      (mins < NIGHT_END || mins >= NIGHT_START ? "NIGHT" : "DAY");
  }
  function paint(root = document) {
    const valid = Date.now() < expires && stamp === current();
    for (const cell of root.querySelectorAll("tr[data-line] > .line-name, .ms-ln[data-line]")) {
      const box = cell.closest("#mtgStrip");
      const same = !box || (box.dataset.date + "/" + box.dataset.shift === stamp);
      const row = valid && same && data.get(key(cell.dataset.line || cell.parentElement.dataset.line));
      const old = cell.querySelector(".dm-lead");
      if (old && row && cache.get(cell) === row) continue;
      old?.remove();
      if (!row?.name) continue;
      const wrap = document.createElement("span");
      wrap.className = "dm-lead";
      const face = document.createElement("span"), name = document.createElement("span");
      face.className = "dm-face";
      face.textContent = Array.from(row.name.trim())[0] || "";
      if (/^data:image\/(jpeg|png|webp);base64,/.test(row.photo) ||
          /^https:\/\/dm111-e8a7d\.(web\.app|firebaseapp\.com)\/avatars\/[hz]\d{2}\.png$/.test(row.photo)) {
        const img = new Image();
        img.alt = "";
        img.onerror = () => img.remove();
        img.src = row.photo;
        face.append(img);
      }
      name.className = "dm-person";
      name.textContent = row.name;
      wrap.append(face, name);
      const rank = row.rank;
      if (rank && rank.total >= 2 && rank.place > 0 && rank.place <= rank.total) {
        const badge = document.createElement("span");
        badge.className = "dm-place";
        badge.dataset.place = rank.place;
        badge.textContent = "#" + rank.place + "/" + rank.total;
        wrap.append(badge);
      }
      wrap.title = row.name + (rank ? " · " + rank.label + " #" + rank.place + "/" + rank.total : "");
      cell.append(wrap);
      cache.set(cell, row);
    }
  }
  function request() {
    if (document.hidden) return;
    // 只发送固定的就绪信号。接收数据时仍严格校验父窗口及其来源。
    parent.postMessage("dm:leads:request", "*");
  }
  function clear() {
    data.clear(); stamp = ""; expires = 0; paint();
  }
  window.dmLineLeads = { paint };
  window.addEventListener("message", e => {
    if (e.source !== parent || !origins.includes(e.origin) || e.data?.type !== "dm:leads") return;
    const { date, shift, rows } = e.data;
    document.documentElement.classList.add("dm-connected");
    if (date + "/" + shift !== current() || !Array.isArray(rows)) return clear();
    stamp = date + "/" + shift;
    expires = Date.now() + 75000;
    data = new Map(rows.map(row => [key(row.key), row]));
    paint();
    fitLineNames();
    scheduleFitMainTable();
  });
  // 网络中断不长期保留旧人；换班立刻清空，下一份数据到达才重新显示。
  setInterval(() => {
    if (stamp && (stamp !== current() || Date.now() >= expires)) { clear(); request(); }
  }, 1000);
  setInterval(request, 30000);
  window.addEventListener("pagehide", clear);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) { paint(); request(); }
  });
  request();
})();
