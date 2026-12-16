/* 两小时检讨会（2026-11-19 v3）
   数据：DM 后台每分钟算好写到同一个实时库 /dm_meeting/<车间>（作业长手机填的 LOSS 问题点、本车间未关闭异常单、逐小时 LOSS），30 秒读一次。
   车间：#meeting = PRO2 Final A–D；#meeting/PRO1 = PRO1 电机 5 条线（2026-11-23 加）；#meeting/PRO2S = PRO2 Shipping line（看板 Inspection A–D，2026-11-26 加）；#meeting/PRO3 · PRO4C · PRO4F · PRO4M · PRO5（DM 第 167、183 轮）；顶栏可切换。看板「未达成原因」模块仍读 PRO2。
   ① 看板「未达成原因」模块改读这份数据（renderProblems 开头调 mtgPanel）
   ② 模块右上角 ⛶ → 完整页面 #meeting（不是弹窗；刷新后仍停在本页，返回回看板）
   ③ 会议大屏：一屏放下、不滚动。顶部横条 = 每小时产出（看板 segsOf 同一份分段数据，时间从左到右，进行中时段发光）；
      下方 = 四条线问题卡一字排开到底（每条只写问题点，左框 = LOSS + 部门；同一问题合并，放不下先缩字到 80%，再折叠成「另 N 条 · X 台」，没填原因的 LOSS 合成一行压卡底）+ 右下角 NG 窄栏（第 157 轮起，原升级问题）。 */
(function () {
  "use strict";
  var DB = "https://dm111-e8a7d-default-rtdb.firebaseio.com/dm_meeting/";
  var qs = new URLSearchParams(location.search);
  var SRC = qs.get("mtgsrc");                  // ?mtgsrc= 仅供本地用样例数据测试（{area} 换成车间）
  function srcOf(a) { return SRC ? SRC.replace("{area}", a) : DB + a + ".json"; }
  var POLL = 30000, STALE = 5 * 60000;
  var DEPT_COLORS = ["#6ea1ff", "#3ed1c0", "#b49cff", "#ff8fc4", "#5cc8ff", "#e6d38a", "#9aa6b8"];
  /* 各车间上大屏的线，顺序 = 位置（固定，不按数字排）；和 DM 后台 MEET_LINES 一致 */
  var AREAS = {
    PRO2: { sub: "PRO2 FINAL A–D", lines: ["Final A line", "Final B Line", "Final C line", "Final D line"] },
    PRO1: { sub: "PRO1 MOTOR", lines: ["Motor FL CL", "Motor WL", "Motor H-Series", "Motor F-Series", "Motor S-Series"] },
    PRO2S: { sub: "PRO2 SHIPPING A–D", area: "PRO2", lines: ["Inspection A", "Inspection B", "Inspection C", "Inspection D"] },
    /* DM 第 167 轮：其他车间，按看板小类分屏（PRO4 Machining 第 183 轮补上）；线名要和 DM hourly.mjs MEET_SCREENS 一致 */
    PRO3: { sub: "PRO3 WELDING A–D", lines: ["Welding A line", "Welding B line", "Welding C line", "Welding D line"] },
    PRO4C: { sub: "PRO4 C-SHAFT", area: "PRO4", noNg: 1, lines: ["C-Shaft Body A", "C-Shaft Body B", "C-Shaft Body C", "C-Shaft Pin A", "C-Shaft Pin B", "C-Shaft Pin C"] },
    PRO4F: { sub: "PRO4 FRAME", area: "PRO4", noNg: 1, lines: ["Frame No.1", "Frame No.2", "Frame No.3", "Frame No.4", "Frame No.5"] },
    PRO4M: { sub: "PRO4 MACHINING", area: "PRO4", noNg: 1, lines: ["Press C-Shaft", "Piston Grinding", "Piston Balljion", "Rod balljion", "Rod Pispin"] },   // DM 第 183 轮
    PRO5: { sub: "PRO5 HONING", lines: ["Frame Honing FL", "Piston honing FL", "Cylinder Honing"] }
  };
  /* DM 第 171 轮 顶栏两级：先选车间，有小类的（PRO2 / PRO4）旁边再出小类按钮，和看板主页一样 */
  var GROUPS = [["PRO1", ["PRO1"]], ["PRO2", ["PRO2", "PRO2S"]], ["PRO3", ["PRO3"]], ["PRO4", ["PRO4C", "PRO4F", "PRO4M"]], ["PRO5", ["PRO5"]]];
  var SUBL = { PRO2: "Final", PRO2S: "Shipping", PRO4C: "C-Shaft", PRO4F: "Frame", PRO4M: "Machining" };
  function lk(n) { return normName(String(n || "").replace(/c-?shft/gi, "cshaft")); }   // 看板里有错拼 C-Shft Pin B
  function areaOfHash() { var m = /^#meeting(?:\/(\w+))?$/.exec(location.hash); return m ? (AREAS[(m[1] || "").toUpperCase()] ? m[1].toUpperCase() : "PRO2") : null; }
  var T = {
    zh: { title: "DM meeting", back: "看板", scopeWin: "本次检讨", scopeAll: "全班", hourly: "每小时产出", leads: "作业长 · DM 登录",
      probs: "问题点", issues: "升级问题", day: "白班", night: "夜班", loss: "LOSS", unexp: "未说明",
      lgA: "实际", lgP: "计划", lgGap: "欠产", lgOver: "超产", deptT: "LOSS 责任部门",
      noLoss: "无 LOSS", noIss: "没有未关闭的问题", ngT: "NG", noNg: "本班没有 NG", ngRate: "不良率", moreNg: "另 {n} 类", gapTx: "未填原因", more: "另 {n} 条", moreQ: "{q} 台",
      upd: "更新", stale: "检讨会数据超过 5 分钟没更新，请检查网络或 DM 后台", loading: "正在读取…", fail: "读取失败，30 秒后自动重试",
      open: "待接单", doing: "处理中", verify: "待确认", over: "超时", min: "分钟", hr: "小时", day0: "天", rate: "达成", hrsFmt: "{h} 点", wk: "本周", wkVs: "上周同期", wkLoss: "LOSS 本周 · 上周" },
    th: { title: "DM meeting", back: "บอร์ด", scopeWin: "รอบนี้", scopeAll: "ทั้งกะ", hourly: "ยอดผลิตรายชั่วโมง", leads: "หัวหน้าไลน์ · เข้าสู่ระบบ DM",
      probs: "ปัญหา", issues: "ปัญหาที่ยกระดับ", day: "กะเช้า", night: "กะดึก", loss: "LOSS", unexp: "ยังไม่ระบุ",
      lgA: "จริง", lgP: "แผน", lgGap: "ขาด", lgOver: "เกิน", deptT: "LOSS ตามหน่วยงาน",
      noLoss: "ไม่มี LOSS", noIss: "ไม่มีปัญหาค้าง", ngT: "NG", noNg: "กะนี้ไม่มี NG", ngRate: "อัตราเสีย", moreNg: "อีก {n} ประเภท", gapTx: "ยังไม่ระบุสาเหตุ", more: "อีก {n} รายการ", moreQ: "{q} เครื่อง",
      upd: "อัปเดต", stale: "ข้อมูลประชุมไม่อัปเดตเกิน 5 นาที กรุณาตรวจสอบเครือข่ายหรือระบบ DM", loading: "กำลังโหลด…", fail: "โหลดไม่สำเร็จ จะลองใหม่ใน 30 วินาที",
      open: "รอรับงาน", doing: "กำลังแก้ไข", verify: "รอยืนยัน", over: "เกินเวลา", min: "นาที", hr: "ชม.", day0: "วัน", rate: "สำเร็จ", hrsFmt: "{h} น.", wk: "สัปดาห์นี้", wkVs: "สัปดาห์ก่อน ช่วงเดียวกัน", wkLoss: "LOSS สัปดาห์นี้ · ก่อน" }
  };
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  var st = { lang: ls("mtg_lang") || "th",   /* 2026-11-26 默认泰文（现场看的人多是泰国员工）；点过中文的设备记住选择 */ scope: ls("mtg_scope") || "win", area: areaOfHash() || "PRO2", data: {}, errs: {}, d: null, err: false };
  function pick() { st.d = st.data[st.area] || null; st.err = !!st.errs[st.area]; }
  if (!T[st.lang]) st.lang = "th";
  function t(k) { return T[st.lang][k]; }
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function n0(x) { return Math.round(Number(x) || 0).toLocaleString("en-US"); }
  function neg(x) { return Math.round(Number(x) || 0) > 0 ? "−" + n0(x) : n0(x); }   // 损失台数一律写成负数
  function nm(o, lg) { return o ? (o[lg || st.lang] || o.zh || "") : ""; }
  function short(name) { return String(name || "").replace(/\s*line$/i, "").replace(/^(motor|c-?sha?ft)\s+/i, "").toUpperCase(); }
  function arr(x) { return Array.isArray(x) ? x.filter(function (v) { return v != null; }) : x && typeof x === "object" ? Object.keys(x).map(function (k) { return x[k]; }) : []; }
  function bkk(ts) { return new Date(ts + 7 * 3600000); }   // 工厂时间 UTC+7，与电脑时区无关
  function hhmm(ts) { var d = bkk(ts); return ("0" + d.getUTCHours()).slice(-2) + ":" + ("0" + d.getUTCMinutes()).slice(-2); }
  var ICON_BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
  var ICON_OK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.6 2.5L16 9.5"/></svg>';

  /* 本次检讨覆盖的小时 = 当班累计：开班 → 本次会议时刻（最近一次会开始后 60 分钟内算本次，否则看下一次会）；
     例：15:00 的会看 8–15 点。最后一次会过后看整班。（创始人 2026-11-19 定：LOSS 按当班累计，不是两次会之间） */
  function windowHours(d) {
    var hours = arr(d.hours), slots = arr(d.slots).map(function (s) { var p = String(s.time).split(":"); return +p[0] * 60 + (+p[1] || 0); });
    if (!slots.length) return hours;
    var night = d.shift === "NIGHT";
    var rel = function (m) { return night && m < 20 * 60 ? m + 1440 : m; };
    var nd = bkk(Date.now()), nowM = rel(nd.getUTCHours() * 60 + nd.getUTCMinutes());
    var ss = slots.map(rel).sort(function (a, b) { return a - b; }), meet = null, i;
    for (i = 0; i < ss.length; i++) if (ss[i] <= nowM && nowM - ss[i] < 60) meet = i;
    if (meet == null) for (i = 0; i < ss.length; i++) if (ss[i] > nowM) { meet = i; break; }
    if (meet == null) return hours;
    var to = ss[meet];
    return hours.filter(function (h) { return rel(h * 60) < to; });
  }
  function hrs(list) { return list.length ? t("hrsFmt").replace("{h}", list.join(" ")) : ""; }   // 小时短写：8 9 10 点
  function winLabel(win) { return win.length ? win[0] + ":00–" + ((win[win.length - 1] + 1) % 24) + ":00" : ""; }

  /* 按范围汇总每条线：计划 / 实际 / LOSS / 未说明（及哪几个小时）/ 按部门归因 / 同一问题合并（台数相加、记下小时） */
  function summarize(d, scopeH) {
    var inS = function (h) { return scopeH.indexOf(h) >= 0; };
    var lines = arr(d.lines).map(function (ln) {
      var s = { key: ln.key, name: ln.name, p: 0, a: 0, l: 0, gap: 0, gapH: [], depts: {}, groups: [], rate: ln.rate, best: ln.best || 0, pf: ln.pf || 0 };   // rate / best：整班（DM 第 146 轮）
      arr(ln.h).forEach(function (h) {
        if (!inS(h.hour)) return;
        s.p += h.p || 0; s.a += h.a || 0;
        if (h.st !== "done") return;
        s.l += h.l || 0;
        var g = Math.round((h.l || 0) - (h.q || 0));
        if (g > 0 && !h.f) { s.gap += g; s.gapH.push(h.hour); }   // DM 第 147 轮：≥98% 过关的小时不算「未说明」
      });
      return s;
    });
    var byKey = {}; lines.forEach(function (s) { byKey[s.key] = s; });
    var deptTot = {}, gmap = {};
    arr(d.probs).forEach(function (p) {
      var s = byKey[p.line];
      if (!s || !inS(p.hour)) return;
      var dk = p.d ? p.d.zh : "";
      if (p.qty && dk) { if (!s.depts[dk]) s.depts[dk] = { d: p.d, q: 0 }; s.depts[dk].q += p.qty; deptTot[dk] = (deptTot[dk] || 0) + p.qty; }
      var gk = p.line + "|" + String(p.text || p.zh || p.type || "").trim().replace(/\s+/g, " ").replace(/[。.,，;；!！\s]+$/, "").toLowerCase() + "|" + dk, g = gmap[gk];   // 只差空格 / 句尾标点也算同一问题
      if (!g) { g = gmap[gk] = { p: p, q: 0, hours: [], equip: [] }; s.groups.push(g); }
      g.q += p.qty || 0;
      if (g.hours.indexOf(p.hour) < 0) g.hours.push(p.hour);
      if (p.equip && g.equip.indexOf(p.equip) < 0) g.equip.push(p.equip);
    });
    lines.forEach(function (s) {
      s.groups.sort(function (a, b) { return b.q - a.q; });
      s.groups.forEach(function (g) { g.hours.sort(function (a, b) { return scopeH.indexOf(a) - scopeH.indexOf(b); }); });
    });
    var order = Object.keys(deptTot).sort(function (a, b) { return deptTot[b] - deptTot[a]; });
    var color = {}; order.forEach(function (k, i) { color[k] = DEPT_COLORS[Math.min(i, DEPT_COLORS.length - 1)]; });
    var tot = lines.reduce(function (o, s) { o.p += s.p; o.a += s.a; o.l += s.l; o.gap += s.gap; return o; }, { p: 0, a: 0, l: 0, gap: 0 });
    return { lines: lines, order: order, color: color, deptTot: deptTot, tot: tot };
  }

  /* 一屏放下：内容超出就从尾部收起，换成「另 N 条」，绝不出滚动条 */
  /* 左列宽度只按 LOSS 数字定（同卡统一、文字左边对齐）；部门名长（如 Model Change）在框里换行，绝不撑宽盖住问题文字 */
  function alignQ(box) {
    var qs = box.querySelectorAll(".qb .q"), mw = 34, i;
    for (i = 0; i < qs.length; i++) mw = Math.max(mw, Math.ceil(qs[i].getBoundingClientRect().width));
    box.style.setProperty("--qw", (mw + 8) + "px");
    /* 部门名只在空格处换行：最长的单词放不下时再加宽（封顶 64px，超出裁掉，绝不盖住文字） */
    var ds = box.querySelectorAll(".qb .d"), dw = mw;
    for (i = 0; i < ds.length; i++) dw = Math.max(dw, Math.min(56, ds[i].scrollWidth));
    if (dw > mw) box.style.setProperty("--qw", (dw + 8) + "px");
  }
  function fitList(box, rows, moreHtml) {
    box.innerHTML = rows.map(function (r) { return r.html; }).join("");
    box.style.removeProperty("--k"); alignQ(box);
    if (box.scrollHeight <= box.clientHeight + 1) return;
    /* 先整体缩字（最小 80%，电视上还看得清），还放不下再从尾部收起 */
    for (var k = 0.95; k >= 0.799 && box.scrollHeight > box.clientHeight + 1; k -= 0.05) { box.style.setProperty("--k", k.toFixed(2)); alignQ(box); }
    if (box.scrollHeight <= box.clientHeight + 1) return;
    var foot = document.createElement("div"); foot.className = "mtg-more"; box.appendChild(foot);
    var n = rows.length;
    while (n > 0 && box.scrollHeight > box.clientHeight + 1) { n--; box.removeChild(box.children[n]); foot.innerHTML = moreHtml(rows.slice(n)); }
  }
  function moreTxt(hidden, withQ) {
    var q = hidden.reduce(function (a, r) { return a + (r.q || 0); }, 0);
    return t("more").replace("{n}", '<b>' + hidden.length + '</b>') + (withQ && q ? " · " + t("moreQ").replace("{q}", '<b>' + neg(q) + '</b>') : "");
  }

  /* ---------- 页面 DOM ---------- */
  function build() {
    if ($("mtg")) return;
    var el = document.createElement("div");
    el.id = "mtg"; el.hidden = true; el.setAttribute("role", "main");
    el.innerHTML =
      '<header class="mtg-top">' +
        '<button class="mtg-back" id="mtgBack">' + ICON_BACK + '<span data-mk="back"></span></button>' +
        '<div class="mtg-title"><h1 data-mk="title"></h1><span class="mtg-wk" id="mtgWk" hidden></span><span class="mtg-sub" id="mtgSub"></span></div><div class="mtg-sp"></div>' +
        '<div class="mtg-seg" id="mtgArea">' + GROUPS.map(function (g) { return '<button data-v="' + g[1][0] + '">' + g[0] + '</button>'; }).join("") + '</div>' +
        '<div class="mtg-seg mtg-seg2" id="mtgArea2" hidden></div>' +
        '<div class="mtg-seg" id="mtgScope"><button data-v="win" data-mk="scopeWin"></button><button data-v="all" data-mk="scopeAll"></button></div>' +
        '<button id="mtgFishBtn" aria-pressed="false"></button><div class="mtg-seg" id="mtgLang"><button data-v="zh">中文</button><button data-v="th">ไทย</button></div>' +
        '<span class="mtg-fresh" id="mtgFresh"><i></i><span></span></span><span class="mtg-clock" id="mtgClock"></span>' +
      '</header>' +
      '<div class="mtg-banner" id="mtgBanner"></div>' +
      '<div id="mtgFish" hidden></div><div class="mtg-body">' +
        '<section class="mtg-box mtg-strip"><div class="mtg-h"><h2 data-mk="hourly"></h2><a class="dm-access" id="mtgAccess" data-mk="leads"></a><span class="sp"></span><div class="mtg-lg">' +
          '<span><i style="background:linear-gradient(90deg,#3b7cf0,#6aa4ff)"></i><span data-mk="lgA"></span></span>' +
          '<span><i style="background:var(--track)"></i><span data-mk="lgP"></span></span>' +
          '<span><i style="background:var(--hatch-red)"></i><span data-mk="lgGap"></span></span>' +
          '<span><i style="background:var(--green)"></i><span data-mk="lgOver"></span></span></div></div><div class="ms-wrap" id="mtgStrip"></div></section>' +
        '<section class="mtg-box mtg-dept"><div class="mtg-h"><h2 data-mk="deptT"></h2><span class="sp"></span><span class="tot r" id="mtgDeptTot"></span></div><div class="mtg-items md-list" id="mtgDept"></div></section>' +
        '<div class="mtg-cards" id="mtgCards"></div>' +
        '<section class="mtg-box mi-box"><div class="mw" id="mtgWkL"></div><div class="mtg-h"><h2 data-mk="ngT"></h2><span class="sp"></span><span class="tot r" id="mtgNgTot"></span></div><div class="mtg-items mn-list" id="mtgNg"></div></section>' +
      '</div>';
    document.body.appendChild(el);
    $("mtgFish").addEventListener("close", function () { if (isOpen()) render(); }, true);
    el.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.id === "mtgBack") return closeMeeting();
      var p = b.parentNode && b.parentNode.id;
      if (p === "mtgArea" || p === "mtgArea2") { location.hash = b.dataset.v === "PRO2" ? "meeting" : "meeting/" + b.dataset.v; return; }
      if (b.id === "mtgFishBtn") st.fish = !st.fish;
      else if (p === "mtgLang") { st.lang = b.dataset.v; ls("mtg_lang", st.lang); }
      else if (p === "mtgScope") { if ($("mtgFish").f) $("mtgFish").f.mode = "live"; st.scope = b.dataset.v; ls("mtg_scope", st.scope); }
      else return;
      render();
    });
    document.addEventListener("keydown", function (e) { if (e.key !== "Escape" || !isOpen() || $("mtgFish").querySelector("dialog[open]")) return;
      if (st.fish) { st.fish = false; render(); } else closeMeeting(); });
    if (window.ResizeObserver) {
      var rq = 0;
      new ResizeObserver(function () { clearTimeout(rq); rq = setTimeout(function () { if (isOpen()) render(); }, 80); }).observe(el);
    }
  }
  function isOpen() { var el = $("mtg"); return !!(el && !el.hidden); }

  /* DM 第 146 轮 小火苗 / 奖杯图标；fireSeen = 上次画过的火苗（null = 首次打开，不播动画） */
  var FLAME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.5 2c.6 3.2-1 5-2.6 6.8C8.3 10.6 7 12.2 7 14.6A5 5 0 0 0 12 20a5 5 0 0 0 5-5.2c0-2-1-3.5-2-4.6.1 1.5-.5 2.6-1.6 3.1.4-2.6-.1-6.6-.9-11.3z"/></svg>';
  var CUP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V18h3v3H8v-3h3v-3.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V5h3zm0 4H6v1a2 2 0 0 0 1 1.7zm10 0v2.7A2 2 0 0 0 18 8V7z"/></svg>';
  var fireSeen = null;
  /* ---------- 顶部横条：看板小时分段（segsOf，和看板主页同一份数，进行中时段实时） ---------- */
  function finalLines() {
    try {
      var names = AREAS[st.area].lines, keys = names.map(lk);
      return keys.map(function (k, i) { return state.lines.filter(function (l) { return lk(l.name) === k; })[0] || makeMissingLine(names[i]); });
    } catch (e) { return []; }
  }
  function renderStrip(scopeH) {
    var box = $("mtgStrip"); if (!box) return;
    var fireNow = {};
    var night, table, nowM;
    try { nowM = bkkMins(); night = shiftSegAt(nowM).shift === "night"; table = night ? NIGHT_SEGS : DAY_SEGS; } catch (e) { box.innerHTML = ""; return; }
    var cmp = night && nowM < 480 ? nowM + 1440 : nowM;
    if (st.d && st.d.shift !== (night ? "NIGHT" : "DAY")) scopeH = null;   // 交班时 DM（20:30）与看板切班可能差几分钟：班次对不上就不按检讨范围变暗
    var fm =function (m) { m = ((m % 1440) + 1440) % 1440; return Math.floor(m / 60) + ":" + ("0" + (m % 60)).slice(-2); };
    var inWin = function (t0) { return !scopeH || scopeH.indexOf(Math.floor((t0 % 1440) / 60)) >= 0; };
    var rowsHtml = [];
    /* 2026-11-26 列 = DM 整点小时：已结束的小时用 DM 数据（和下方卡片、作业长填 LOSS 是同一份，数字对得上）；
       正在进行的小时用看板实时段。DM 数据没到 / 交班时班次对不上 → 仍按看板时段画（原逻辑） */
    var dmOn = !!(st.d && st.d.shift === (night ? "NIGHT" : "DAY") && arr(st.d.hours).length);
    var dmBy = {}, hrSt = {};
    if (dmOn) arr(st.d.lines).forEach(function (ln) { var m = {}; arr(ln.h).forEach(function (h) { m[h.hour] = h; hrSt[h.hour] = h.st; }); dmBy[lk(ln.name)] = m; });
    var cols = dmOn ? arr(st.d.hours).map(function (hr) { return { t0: hr * 60, hr: hr, cur: hrSt[hr] === "cur", past: hrSt[hr] === "done" }; })
      : table.map(function (sg, i) { return { t0: sg[0], i: i, cur: sg[0] <= cmp && cmp < sg[1], past: sg[0] < cmp }; });
    var head = '<span></span>' + cols.map(function (c) {
      return '<span class="ms-th' + (c.cur ? " cur" : c.past && inWin(c.t0) ? " win" : "") + '">' + fm(c.t0) + '</span>';
    }).join("");
    finalLines().forEach(function (l) {
      var html = "", any = false;
      var segs = []; try { segs = segsOf(l.name, l.actual, l.plan, l.target) || []; } catch (e) { segs = []; }
      var byLab = {}; segs.forEach(function (s) { if (s.lab) byLab[s.lab] = s; else if (s.base) byLab.base = s; });
      var segAt = function (i) { return byLab[i + 1] || (i === 0 ? byLab.base : null); };
      var liveS = null, liveHr = null;   // 看板正在走的段，及它属于哪个整点
      table.forEach(function (sg, i) { var s = segAt(i); if (s && s.live && sg[0] <= cmp) { liveS = s; liveHr = Math.floor(sg[0] / 60) % 24; } });
      var dmH = dmBy[lk(l.name)] || {};
      html += '<span class="ms-ln" data-line="' + esc(l.name) + '"><span>' + esc(short(l.name)) + '</span></span>';
      cols.forEach(function (c) {
        var s;
        if (!dmOn) { s = segAt(c.i); if (s && c.t0 > cmp) s = null; }
        else {
          var h = dmH[c.hr] || {};
          if (h.st === "done") s = { actual: h.a, plan: h.p, f: h.f, fb: h.fb, pf: h.pf, k: l.name + "|" + c.hr + "|" + h.f };
          else if (h.st === "cur") s = liveS && liveHr === c.hr ? liveS : (h.a != null || h.p != null ? { actual: h.a, plan: h.p, live: true } : null);
          else s = null;
        }
        if (!s) { html += '<div class="ms-c todo"></div>'; return; }
        var a = Math.round(s.actual || 0), p = Math.round(s.plan || 0), dif = a - p;
        if (!a && !p) { html += '<div class="ms-c idle">—</div>'; return; }   // 没计划也没产出（停线 / 没开线）：不画红斜纹，免得像欠产
        any = true;
        /* 真实比例：蓝 = 实际 ÷ 计划（原来从计划 70% 起画会把 59% 画成一点点，创始人指出看着不对） */
        var w = p > 0 ? Math.min(100, a / p * 100) : (a > 0 ? 100 : 0);
        var cls = "ms-c" + (s.live ? " cur" : "") + (st.scope === "win" && !s.live && !inWin(c.t0) ? " out" : "");
        /* 一格一根粗条：底轨 = 计划（条尾写计划数），蓝 = 实际（条里写实际数），红斜纹 = 欠产，绿边 = 超产；上 = 差异 */
        /* DM 第 146 轮 小火苗：这一小时 ≥98% 过关 = 🔥×连胜数，≥105% 爆燃（金色大火苗）；刚亮起的闪一下（首次打开不闪） */
        /* DM 第 147 轮：连胜满 4 的倍数 = PERFECT（金底标签，×8 显示 PERFECT×2） */
        var fire = !s.f ? "" : '<span class="ms-fire' + (s.pf ? " pf" : s.fb ? " big" : "") + (fireSeen && !fireSeen[s.k] ? " pop" : "") + '">' + FLAME +
          (s.pf ? '<b>PERFECT' + (s.f > 4 ? "×" + Math.floor(s.f / 4) : "") + '</b>' : '<b>×' + s.f + '</b>') + '</span>';
        if (s.f) fireNow[s.k] = 1;
        html += '<div class="' + cls + '"><div class="ms-top"><span class="ms-d ' + (dif < 0 ? "r" : dif > 0 ? "g" : "z") + '">' + (dif > 0 ? "+" : dif < 0 ? "−" : "") + n0(Math.abs(dif)) + '</span>' + fire + '</div>' +
          '<div class="ms-b' + (p > 0 && a > p ? " over" : "") + (a < p ? " short" : "") + '"><i style="width:' + w.toFixed(1) + '%"></i><span class="a">' + n0(a) + '</span><span class="p">' + n0(p) + '</span></div></div>';
      });
      if (any) rowsHtml.push(html);   // 整班没开线的线不占行（创始人：无 LOSS 的隐藏）
    });
    fireSeen = fireNow;
    box.innerHTML = '<div class="ms-grid' + (rowsHtml.length > 4 ? " dense" : "") + '" style="grid-template-columns:minmax(var(--lbl),max-content) repeat(' + cols.length + ',minmax(0,1fr));grid-template-rows:auto repeat(' + Math.max(1, rowsHtml.length) + ',minmax(0,1fr))">' + head + rowsHtml.join("") + '</div>';
    box.dataset.shift = st.d?.shift || "";
    box.dataset.date = st.d?.date || "";
    window.dmLineLeads?.paint(box);
    fitStrip(box);
  }
  /* DM 第 173 轮 横条自适应：线多（PRO4 C-Shaft 6 条）时每行变矮，差异数字会压到上一行的条上。
     先按原尺寸画，量每行可用高度 ÷ 格子需要的高度，得到缩放 --k（最小 0.55），数字和条一起缩 */
  function fitStrip(box) {
    var g = box.firstChild; if (!g) return;
    g.style.removeProperty("--k");
    var cells = g.querySelectorAll(".ms-c:not(.todo):not(.idle)"); if (!cells.length) return;
    var need = 0; cells.forEach(function (c) { need = Math.max(need, c.scrollHeight); });
    var have = Infinity; cells.forEach(function (c) { have = Math.min(have, c.clientHeight); });
    if (need <= have + 1) return;
    var over = function () { for (var i = 0; i < cells.length; i++) if (cells[i].scrollHeight > cells[i].clientHeight + 1) return true; return false; };
    for (var k = Math.min(0.98, Math.floor(have / need * 100) / 100); k > 0.55; k -= 0.04) { g.style.setProperty("--k", k.toFixed(2)); if (!over()) return; }
    g.style.setProperty("--k", "0.55");
  }

  /* ---------- 问题卡 ---------- */
  function cardHtml(s, S) {
    var rate = s.p > 0 ? Math.round(s.a / s.p * 100) : null, rc = rate == null ? "var(--ink3)" : rate >= 95 ? "var(--green)" : rate >= 85 ? "var(--amber)" : "var(--red)";
    var segs = "";
    if (s.l > 0) {
      var used = 0;
      S.order.forEach(function (k) { if (!s.depts[k]) return; var q = Math.min(s.depts[k].q, s.l - used); if (q <= 0) return; used += q; segs += '<span style="flex:0 0 ' + (q / s.l * 100).toFixed(2) + '%;background:' + S.color[k] + '"></span>'; });
      if (s.l - used > 0) segs += '<span class="gap" style="flex:1 1 auto"></span>';
    }
    /* DM 第 146 轮：整班（已结束的小时）≥98% 奖杯、≥105% 大金杯；本班最高连胜 🔥×N */
    var cup = s.rate >= 1.05 ? '<span class="mc-cup big">' + CUP + '</span>' : s.rate >= 0.98 ? '<span class="mc-cup">' + CUP + '</span>' : "";
    /* DM 第 185 轮：奖杯 / PERFECT / 火苗放到线名下面一行（达成率前），线名行只放线名，不再压右边的 LOSS 大数字 */
    var best = (s.pf ? '<span class="mc-pf">PERFECT' + (s.pf > 1 ? "×" + s.pf : "") + '</span>' : "") + (s.best ? '<span class="mc-best">' + FLAME + '<b>×' + s.best + '</b></span>' : "");
    var head = '<div class="mc-hd"><span class="mc-nm">' + esc(short(s.name)) + '</span><span class="mc-ls' + (s.l > 0 ? "" : " z") + '"><b>' + neg(s.l) + '</b><span>' + t("loss") + '</span></span>' +
      '<span class="mc-rt">' + cup + best + '<span class="tx">' + t("rate") + ' <b style="color:' + rc + '">' + (rate == null ? "—" : rate + "%") + '</b> · <span class="n">' + n0(s.a) + ' / ' + n0(s.p) + '</span></span></span></div>' +
      '<div class="mc-bar">' + segs + '</div>';
    var gapRow = s.gap > 0 ? '<div class="mp gap"><div class="qb"><span class="q">' + neg(s.gap) + '</span></div><div class="tx"><span class="sw"></span>' + t("gapTx") + '</div></div>' : "";
    var body = !s.groups.length && !s.gap ? '<div class="mtg-clear">' + ICON_OK + t("noLoss") + '</div>' : '<div class="mtg-items" data-k="' + esc(s.key) + '"></div>' + gapRow;
    return '<section class="mtg-box mc">' + head + body + '</section>';
  }
  /* 2026-12-03 创始人：要看得出是第几小时的 LOSS → 行首小时标签（和顶部时间轴同写法 9:00）；合并的问题写多个小时 */
  function hrTag(h) { return h && h.length ? '<span class="hr">' + h.map(function (x) { return x + ":00"; }).join(" · ") + '</span>' : ""; }
  /* 作业长常写「-A -B」或换行列多条：拆成分行，去掉行首的 -，长空格也当分隔 */
  function txLines(tx) {
    var parts = String(tx || "").split(/\n|\s{2,}|\s+-\s*|^\s*-\s*/).map(function (x) { return x.replace(/^[-•·\s]+/, "").trim(); }).filter(Boolean);
    if (parts.length < 2) return esc(parts[0] || tx || "");
    return parts.map(function (x) { return '<span class="li">' + esc(x) + '</span>'; }).join("");
  }
  function probRow(g, S) {
    var p = g.p, tx = st.lang === "zh" ? (p.zh || p.text) : (p.text || p.zh), dk = p.d ? p.d.zh : "";
    /* 创始人：小字（类别 / 设备 / 泰文备注）全不要（小时 2026-12-03 起要显示），只写问题点；部门写在左边 LOSS 数字下面，数字做成小框 */
    return { q: g.q, html: '<div class="mp"><div class="qb"><span class="q">' + (g.q ? neg(g.q) : "—") + '</span>' +
      (p.d ? '<span class="d" style="color:' + (S.color[dk] || "#9aa6b8") + '">' + esc(nm(p.d)) + '</span>' : "") + '</div>' +
      '<div class="tx' + (/[一-鿿]/.test(tx) && !/[฀-๿]/.test(tx) ? " j" : "") + '">' + hrTag(g.hours) + txLines(tx || nm(p.t)) + '</div></div>' };
  }

  function render() {
    if (!$("mtg")) return;
    $("mtgAccess").href = "https://dm111-e8a7d.web.app/#/board/pc/meeting-" + st.area;
    // Keep the open detail snapshot stable while polling. Redraw on close.
    if ($("mtgFish").querySelector("dialog[open]")) return;
    $("mtg").classList.toggle("no-ng", !!(AREAS[st.area] || {}).noNg);   // 2026-12-03 创始人：PRO4 不要 NG 栏，整排给问题卡
    document.querySelectorAll("#mtg [data-mk]").forEach(function (el) { el.textContent = t(el.getAttribute("data-mk")); });
    document.querySelectorAll("#mtgLang button").forEach(function (b) { b.classList.toggle("on", b.dataset.v === st.lang); });
    document.querySelectorAll("#mtgScope button").forEach(function (b) { b.classList.toggle("on", b.dataset.v === st.scope); });
    var grp = GROUPS.filter(function (g) { return g[1].indexOf(st.area) >= 0; })[0] || GROUPS[1];
    document.querySelectorAll("#mtgArea button").forEach(function (b) { b.classList.toggle("on", grp[1][0] === b.dataset.v); });
    var a2 = $("mtgArea2"); a2.hidden = grp[1].length < 2;
    a2.innerHTML = grp[1].length < 2 ? "" : grp[1].map(function (v) { return '<button data-v="' + v + '"' + (v === st.area ? ' class="on"' : "") + ">" + SUBL[v] + "</button>"; }).join("");
    var d = st.d, stale = d && Date.now() - d.at > STALE;
    $("mtgFresh").classList.toggle("bad", !!(stale || st.err));
    $("mtgFresh").lastChild.textContent = d ? t("upd") + " " + hhmm(d.at) : t(st.err ? "fail" : "loading");
    $("mtgBanner").textContent = st.err ? t("fail") : t("stale");
    $("mtgBanner").classList.toggle("show", !!(d && (stale || st.err)));
    var hours = d ? arr(d.hours) : [], win = d ? windowHours(d) : [], scopeH = st.scope === "win" && win.length ? win : hours;
    var fish = $("mtgFish"), fb = $("mtgFishBtn"), cn = st.lang === "zh";
    fb.textContent = st.fish ? (cn ? "← 会议总览" : "← ภาพรวม") : (cn ? "LOSS 鱼骨图" : "ผังก้างปลา LOSS");
    fb.setAttribute("aria-pressed", String(!!st.fish));
    fish.hidden = !st.fish;
    $("mtg").classList.toggle("fish-on", !!st.fish);
    if (!st.fish) $("mtg").classList.remove("fb-history");
    if (!d) { $("mtgSub").textContent = ""; fish.textContent = t(st.err ? "fail" : "loading"); fish._last = null; }
    if (!st.fish) renderStrip(d && st.scope === "win" ? scopeH : null);
    if (!d) return;
    $("mtgSub").innerHTML = AREAS[st.area].sub + " · " + esc(String(d.date).slice(5).replace("-", "/")) + " " + t(d.shift === "NIGHT" ? "night" : "day") + ' · <b class="n">' + winLabel(scopeH) + "</b>";
    if (st.fish) {
      $("mtgWk").hidden = true;
      window.drawMeetingFish(fish, { source:d, screen:st.area, lines:arr(d.lines).map(l => ({ ...l, h:arr(l.h) })), probs:arr(d.probs) }, scopeH, st.lang, esc, render);
      return;
    }
    var S = summarize(d, scopeH);

    /* DM 第 148 轮 本周 vs 上周：顶栏 本周达成 ↑↓ 几个点（和上周同一时刻比，悬浮看上周数）；升级问题栏上方 LOSS 最大的 3 个原因 上周 → 本周 */
    var wk = d.wk || {}, wkEl = $("mtgWk");
    wkEl.hidden = wk.r == null;
    wkEl.innerHTML = wk.r == null ? "" : t("wk") + ' <b>' + wk.r + '%</b>' + (wk.pr != null && wk.r !== wk.pr ? '<em class="' + (wk.r > wk.pr ? "g" : "r") + '">' + (wk.r > wk.pr ? "▲" : "▼") + Math.abs(wk.r - wk.pr) + '</em>' : "");
    wkEl.title = wk.pr != null ? t("wkVs") + " " + wk.pr + "%" : "";
    var wtop = arr(wk.top);
    $("mtgWkL").innerHTML = !wtop.length ? "" : '<div class="mtg-h"><h2>' + t("wkLoss") + '</h2></div>' + wtop.map(function (x) {
      var dn = (x.c || 0) - (x.p || 0), hasP = x.p != null;   // DM 第 150 轮：上周数据太少时后台不给 p，只写本周数
      return '<div class="mw-r"><span class="tx">' + esc(nm(x)) + '</span><span class="n">' + (hasP ? n0(x.p) + ' → ' : "") + '<b>' + n0(x.c) + '</b></span><span class="ar ' + (!hasP ? "z" : dn < 0 ? "g" : dn > 0 ? "r" : "z") + '">' + (!hasP ? "" : dn < 0 ? "▼" : dn > 0 ? "▲" : "–") + '</span></div>';
    }).join("");

    var deptName = function (k) { for (var i = 0; i < S.lines.length; i++) if (S.lines[i].depts[k]) return nm(S.lines[i].depts[k].d); return k; };
    /* 横条右侧：LOSS 责任部门排行（本范围，四条线合计；没填原因的单列一行黄色斜纹） */
    var drows = S.order.map(function (k) { return { nm: deptName(k), q: S.deptTot[k], c: S.color[k] }; });
    if (S.tot.gap > 0) drows.push({ nm: t("unexp"), q: S.tot.gap, gap: true });
    var dmax = Math.max.apply(null, drows.map(function (r) { return r.q; }).concat([1])), dsum = drows.reduce(function (a, r) { return a + r.q; }, 0) || 1;
    $("mtgDeptTot").innerHTML = S.tot.l > 0 ? t("loss") + " <b>" + neg(S.tot.l) + "</b>" : "";
    var dbox = $("mtgDept");
    if (!drows.length) dbox.innerHTML = '<div class="mtg-clear">' + ICON_OK + t("noLoss") + '</div>';
    else fitList(dbox, drows.map(function (r) {
      var bg = r.gap ? "var(--hatch-amber)" : r.c;
      return { q: r.q, html: '<div class="md' + (r.gap ? " gap" : "") + '"><span class="nm"><i style="background:' + bg + '"></i>' + esc(r.nm) + '</span>' +
        '<div class="tr"><span style="width:' + (r.q / dmax * 100).toFixed(1) + '%;background:' + bg + '"></span></div>' +
        '<b>' + neg(r.q) + '</b><em>' + Math.round(r.q / dsum * 100) + '%</em></div>' };
    }), function (h) { return moreTxt(h, true); });

    /* 四条线固定 A B C D 从左到右（和横条行序一致） */
    var cards = $("mtgCards"), shown = S.lines.filter(function (s) { return s.l > 0 || s.gap > 0 || s.groups.length; });
    cards.innerHTML = shown.length ? shown.map(function (s) { return cardHtml(s, S); }).join("") : '<section class="mtg-box mc"><div class="mtg-clear">' + ICON_OK + t("noLoss") + '</div></section>';
    shown.forEach(function (s) {
      var box = cards.querySelector('.mtg-items[data-k="' + s.key + '"]');
      if (box) fitList(box, s.groups.map(function (g) { return probRow(g, S); }), function (h) { return moreTxt(h, true); });
    });

    /* DM 第 157 轮 右下角改成 NG（原来是升级问题）：按线（固定线序）本班 NG 数 + 不良率 + 各类型数量；没有 NG 的线隐藏。
       类型一个一块、块内不换行，最多 4 类，其余合成「另 N 类」；放不下照常先缩字再折叠 */
    var ngBy = {}; arr(d.ng).forEach(function (x) { ngBy[x.line] = x; });
    var ngs = S.lines.map(function (s) { return ngBy[s.key] ? { s: s, x: ngBy[s.key] } : null; }).filter(Boolean);
    var ngTot = ngs.reduce(function (a, r) { return a + (r.x.q || 0); }, 0);
    $("mtgNgTot").innerHTML = ngTot ? "<b>" + n0(ngTot) + "</b>" : "";
    var nbox = $("mtgNg");
    if (!ngs.length) nbox.innerHTML = '<div class="mtg-empty">' + ICON_OK + t("noNg") + '</div>';
    else fitList(nbox, ngs.map(function (r) {
      var its = arr(r.x.items), top = its.slice(0, 4), rest = its.slice(4);
      return { q: r.x.q, html: '<div class="mn"><div class="mn-h"><span class="nm">' + esc(short(r.s.name)) + '</span>' +
        (r.x.rate != null ? '<span class="rt">' + t("ngRate") + ' <b>' + r.x.rate + '%</b></span>' : '<span></span>') + '<b class="q">' + n0(r.x.q) + '</b></div>' +
        '<div class="mn-t">' + top.map(function (i) { return '<span><em>' + esc(nm(i) || i.zh) + '</em><b>' + n0(i.q) + '</b></span>'; }).join("") +
        (rest.length ? '<span class="mo"><em>' + t("moreNg").replace("{n}", rest.length) + '</em><b>' + n0(rest.reduce(function (a, i) { return a + (i.q || 0); }, 0)) + '</b></span>' : "") + '</div></div>' };
    }), function (h) { return moreTxt(h, false); });
    document.documentElement.lang = st.lang === "th" ? "th" : document.documentElement.lang;
  }

  /* ---------- 看板「未达成原因」模块：改读 DM 数据（看板中文 = 中文；EN = 泰文原文） ---------- */
  window.mtgPanel = function () {
    var d = st.data.PRO2, body = document.getElementById("prob-body"), src = document.getElementById("prob-src");
    if (!d || !body) return false;
    var zh = (typeof lang === "undefined") || lang === "zh", lg = zh ? "zh" : "th";
    var hours = arr(d.hours), win = windowHours(d), scopeH = win.length ? win : hours, S = summarize(d, scopeH);
    if (src) src.textContent = "SRC: DM · " + hhmm(d.at);
    var shTxt = d.shift === "NIGHT" ? (zh ? "夜班" : "Night") : (zh ? "白班" : "Day");
    var summary = "<div class='prob-summary'>📋 <b>" + shTxt + " · " + winLabel(scopeH) + "</b> · LOSS <b style='color:var(--red)'>" + neg(S.tot.l) + "</b>" +
      (S.tot.gap > 0 ? " · " + (zh ? "未说明" : "Unexplained") + " <b style='color:var(--orange)'>" + neg(S.tot.gap) + "</b>" : "") +
      " · " + (zh ? "升级问题" : "Escalated") + " <b>" + arr(d.issues).length + "</b></div>";
    var groups = [];
    S.lines.forEach(function (s) { s.groups.forEach(function (g) { groups.push({ s: s, g: g }); }); });
    groups.sort(function (a, b) { return b.g.q - a.g.q; });
    var items = groups.slice(0, 4).map(function (x) {
      var p = x.g.p, tx = zh ? (p.zh || p.text) : (p.text || p.zh);
      return { line: short(x.s.name), html: "<span class='prob-txt'>" + esc(tx || nm(p.t, lg)) + "</span>" + (x.g.q ? " <b class='prob-imp' style='color:var(--red)'>" + neg(x.g.q) + (zh ? "台" : "") + "</b>" : "") };
    });
    if (!items.length) S.lines.filter(function (s) { return s.gap > 0; }).sort(function (a, b) { return b.gap - a.gap; }).slice(0, 4).forEach(function (s) {
      items.push({ line: short(s.name), html: "<span class='prob-txt' style='color:var(--orange)'>" + (zh ? "有 LOSS 未填原因" : "LOSS without reason") + "</span> <b class='prob-imp' style='color:var(--orange)'>" + neg(s.gap) + (zh ? "台" : "") + "</b>" });
    });
    var rows = items.map(function (it, i) {
      return "<tr><td class='prob-line'>" + esc(it.line) + "</td><td class='prob-cell'><div class='prob-top'><span class='prob-rank " + (["r1", "r2", "r3"][i] || "") + "'>" + (i + 1) + ".</span>" + it.html + "</div></td></tr>";
    }).join("");
    body.innerHTML = summary + (rows ? "<table class='mod-table'><thead><tr><th style='width:100px'>" + (zh ? "线体" : "Line") + "</th><th>" + (zh ? "主要问题点" : "Key issues") + "</th></tr></thead><tbody>" + rows + "</tbody></table>"
      : "<div style='color:var(--gray);padding:6px 2px'>" + (zh ? "本次检讨时段没有 LOSS" : "No LOSS in this review window") + "</div>");
    try { if (typeof fitProbFont === "function") fitProbFont(body); } catch (e) {}
    return true;
  };

  /* ---------- 打开 / 关闭（地址带 #meeting：电视刷新后仍停在本页） ---------- */
  function openMeeting() { if (!areaOfHash()) location.hash = "meeting"; else sync(); }
  function closeMeeting() { if (areaOfHash()) history.replaceState(null, "", location.pathname + location.search); sync(); }
  function sync() {
    build();
    var a = areaOfHash(), on = !!a, el = $("mtg");
    if (a && a !== st.area) $("mtgFish").querySelector("dialog[open]")?.close();
    if (a && a !== st.area) { st.area = a; pick(); if (!st.data[a]) load(); if (!el.hidden) { render(); return; } }
    if (el.hidden === !on) { if (on) render(); return; }
    if (!on) $("mtgFish").querySelector("dialog[open]")?.close();
    if (!on) {
      st.fish = false;
      // Detach pending renders when leaving the meeting.
      const root = $("mtgFish");
      root.replaceChildren();
      root.onclick = root.onchange = null;
      root.history = root._ledger = root._data = root._last = root.area = root.f = null;
    }
    el.hidden = !on;
    document.body.classList.toggle("mtg-on", on);
    if (on) { render(); requestAnimationFrame(render); }
  }
  window.openMeeting = openMeeting;
  /* 看板每次刷新数据（renderAll）都会调这里：横条跟着看板实时变 */
  window.mtgDrawChart = function () { if (!isOpen()) return; var d = st.d, win = d ? windowHours(d) : []; renderStrip(d && st.scope === "win" && win.length ? win : null); };
  addEventListener("hashchange", sync);

  /* PRO2 一直读（看板「未达成原因」模块要用）；大屏开着别的车间时再读那个车间 */
  function load() {
    var areas = ["PRO2"]; if (isOpen() && st.area !== "PRO2") areas.push(st.area);
    areas.forEach(function (a) {
      var u = srcOf(a), old = st.data[a];
      var full = function () {
        return fetch(u + (u.indexOf("?") >= 0 ? "&" : "?") + "_=" + Date.now(), { cache: "no-store" })
          .then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.json(); })
          .then(function (j) { if (j && j.lines) { st.data[a] = j; st.errs[a] = false; } else st.errs[a] = true; });
      };
      /* 省流量（2026-11-27）：DM 每次推送都会换 at。先读 at（约 300 字节），没变就不重下整份（约 13KB）；读不到 at 照旧整份下载 */
      var job = SRC || !old || st.errs[a] || !old.at ? full() :
        fetch(DB + a + "/at.json?_=" + Date.now(), { cache: "no-store" })
          .then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.json(); })
          .then(function (at) { if (at !== old.at) return full(); }, full);
      job.catch(function () { st.errs[a] = true; })
        .then(function () { pick(); try { if (a === "PRO2" && typeof renderProblems === "function") renderProblems(); } catch (e) {} if (isOpen() && a === st.area) render(); });
    });
  }
  function clock() { var c = $("mtgClock"); if (c) { var d = bkk(Date.now()); c.textContent = hhmm(Date.now()) + ":" + ("0" + d.getUTCSeconds()).slice(-2); } }
  build(); sync(); load(); clock();
  setInterval(load, POLL);
  setInterval(clock, 1000);
  setInterval(function () { if (isOpen()) render(); }, 60000);   // 本次检讨时段、超时、几分钟前随时间走
})();
