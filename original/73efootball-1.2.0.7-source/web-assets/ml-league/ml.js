// 独立大师联赛界面 v2（我们自己的代码，不依赖 PC 版 app.js / pad.js）。
// 源码在 work/ml-league-ui/src/ml/*.js（按页面分文件，按文件名顺序拼成一个闭包）；app/ml.js 由 tools/build_ml_js.py 生成，不要直接改它。
// 数据：GET /api/state | /api/history | /api/fixture/<id> | /api/team/<id> | /api/season/options（work/tools/iml_ui.py，经 iml_host / 预览服务器）。
// 宿主：window.AndroidMlLeague.{closePanel, startMatch, newSeason(team)}；宿主回调 window.MlLeague.{matchReady, matchFailed(msg), refresh, postMatch(round)}。
// 结构：一级菜单 = 左侧图标栏（SECTIONS），二级菜单 = 内容区顶部标签；战报、他队阵容等是盖在内容区上的子页面层（layer）。
"use strict";
(() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const host = () => window.AndroidMlLeague || null;
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ================= 音效：游戏系统音（/sfx/*.wav）；只给页面级跳转与主要操作；文件不在（包里默认不带）就静音 ================= */
const SFX = { ok: ["SE_SYS_DECIDE", .55], back: ["SE_SYS_CANCEL", .55], page: ["SE_SYS_PAGE_CHANGE", .5], open: ["SE_SYS_DIALOG_OPEN", .5], close: ["SE_SYS_DIALOG_CLOSE", .5], cursor: ["SE_SYS_CURSOR", .3] };
let actx = null; const bufs = {};
function audio() {
  if (!actx) {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
    actx = new C();
    for (const [id] of Object.values(SFX)) fetch(`/sfx/${id}.wav`).then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); })
      .then((b) => actx.decodeAudioData(b)).then((b) => { bufs[id] = b; }).catch(() => {});
  }
  if (actx.state === "suspended") actx.resume().catch(() => {});
  return actx;
}
function sound(name) {
  const s = SFX[name], a = audio(); if (!s || !a || !bufs[s[0]]) return;
  const src = a.createBufferSource(), g = a.createGain(); src.buffer = bufs[s[0]]; g.gain.value = s[1]; src.connect(g).connect(a.destination); src.start();
}
for (const ev of ["pointerdown", "keydown"]) addEventListener(ev, () => audio(), { capture: true, passive: true });
addEventListener("click", (e) => { const el = e.target.closest && e.target.closest("[data-sound]"); if (el && !el.disabled) sound(el.dataset.sound); }, true);

/* ================= 数据 ================= */
let S = null, H = null, lastJson = "";
let hostHidden = false;          // 宿主把面板藏起来了（MlLeague.setHidden）：不轮询、不跑动画
const teamCache = {}, fxCache = {};
// 性能（2026-11-14）：手机上每个 /api 读取都要排进宿主唯一的 Python 线程。同一路径正在读的，后来者共用同一次请求；
// 体能/状态这类一页里会被几处同时要的小接口，1.5 秒内复用结果（以前主页一次要读两遍 /api/health）。
const apiPending = new Map(), apiMemo = new Map(), API_MEMO_MS = { "/api/health": 1500, "/api/form": 1500 };
async function api(path) {
  const memo = apiMemo.get(path);
  if (memo && performance.now() - memo.t < (API_MEMO_MS[path] || 0)) return memo.j;
  if (apiPending.has(path)) return apiPending.get(path);
  const p = (async () => {
    const r = await fetch(path, { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
    if (API_MEMO_MS[path]) apiMemo.set(path, { t: performance.now(), j });
    return j;
  })();
  apiPending.set(path, p);
  try { return await p; } finally { apiPending.delete(path); }
}
const me = () => S.career.user_team;
const T = (tid) => (S && S.teams[String(tid)]) || {};
const tname = (tid) => (EN ? T(tid).latin || T(tid).zh : T(tid).zh || T(tid).latin) || `#${tid}`;      // EN / tzh 在 01-i18n.js：英文模式用拉丁名
const tcode = (tid) => (T(tid).short || (T(tid).latin || "").replace(/[^A-Za-z]/g, "").slice(0, 3) || "?").toUpperCase().slice(0, 3);
const tcolor = (tid) => T(tid).c || "#3a3d45";
const row = (tid) => (S.table || []).find((r) => r.team === tid) || null;
const isMine = (f) => f && (f.home === me() || f.away === me());

/* ================= 小部件 ================= */
const crest = (tid, cls = "") => `<span class="cw ${cls}"><img src="/img/emblem/${tid}.png" alt="" onerror="this.parentNode.classList.add('fb')"><i style="--c:${tcolor(tid)};--k:${T(tid).ink || "#fff"}">${esc(tcode(tid))}</i></span>`;
/* 俱乐部现实资料与主帅（2026-11-14，iml_club_history 的静态底稿；只有五大联赛球队有）。读不到就是 null，页面不显示这一块。
   主帅头像不一定随包（社区头像包，分发条件未核，同步默认跳过 img/coach）：没有图时显示姓名首字母。 */
const clubCache = {};
const clubInfo = (tid) => clubCache[tid] || (clubCache[tid] = api(`/api/club/${tid}`).then((j) => (j && !j.error && j.team != null ? j : null)).catch(() => null));
const initials = (n) => String(n || "").split(/[\s-]+/).filter(Boolean).map((w) => w[0]).slice(-2).join("").toUpperCase();
const coachFace = (c, cls = "") => `<span class="cf${cls ? " " + cls : ""}" title="${esc(c.name)}"><i>${esc(initials(c.name))}</i>${c.face ? `<img src="/${esc(c.face)}" alt="" onerror="this.remove()">` : ""}</span>`;
const grp = (p) => !p ? "" : p === "GK" ? "GK" : /^(CB|LB|RB)$/.test(p) ? "DF" : /MF$/.test(p) ? "MF" : "FW";
// E433（2026-11-27 用户）：启动器“球员中文名”开着且页面是中文时，位置显示中文（国服叫法）；其余照旧显示缩写。
// 只管看得见的文字：逻辑 / data 属性 / 比较 / 筛选 / 排序一律继续用缩写代码。CN_POS 由 95-menu-boot 里 /api/ui_lang 的回复（cn_names）设置。
let CN_POS = false;
const POS_CN = { GK: "门将", CB: "中后卫", LB: "左后卫", RB: "右后卫", DMF: "后腰", CMF: "中前卫", LMF: "左边卫", RMF: "右边卫", AMF: "前腰", LWF: "左边锋", RWF: "右边锋", SS: "影锋", CF: "中锋" };
const posLabel = (c) => (CN_POS && !EN && POS_CN[c]) || c;
const pos = (p, g) => `<span class="pos ${g || grp(p)}${CN_POS && !EN && POS_CN[p] ? " zh" : ""}">${esc(posLabel(p) || g || "—")}</span>`;
const tier = (o) => o >= 85 ? "t1" : o >= 80 ? "t2" : o >= 75 ? "t3" : "";
const ovr = (o) => o ? `<span class="ovr ${tier(o)}">${o}</span>` : `<span class="ovr na">—</span>`;
const stars = (t) => { const n = Math.max(1, Math.min(5, (t | 0) + 1)); return `<span class="stars">${"★".repeat(n)}<i>${"★".repeat(5 - n)}</i></span>`; };
const RES = { W: "胜", D: "平", L: "负" };
const formDots = (f) => `<span class="fdots">${(f || []).map((c) => `<i class="${c}" title="${RES[c]}"></i>`).join("")}</span>`;
const form = (f) => `<span class="form">${(f || []).map((c) => `<b class="${c}">${RES[c]}</b>`).join("")}</span>`;
const bar = (w, c) => `<div class="bar"><i data-w="${Math.max(0, Math.min(100, w))}" style="--c:${c}"></i></div>`;
// 2026-11-15 用户：“侧边栏这几个图标……太简陋了 你重新画一下”。主页 / 转会 / 训练 / 财务 / 赛季 / 设置改成双色线面：线条描边 + 一层 .fi 淡色填充
// （ml.css 里 .fi = currentColor 低透明度，选中时加深），箭头等小部件用 .fh 实心。同一个键在别处（标题、按钮）也一起换新。
const ICON = {
  home: '<path class="fi" d="M5.5 10.2L12 5l6.5 5.2V20h-13z"/><path d="M2.8 11.3L12 4l9.2 7.3"/><path d="M5.5 9.6V20h13V9.6"/><path d="M9.8 20v-4.6a2.2 2.2 0 0 1 4.4 0V20"/><path d="M16 6.6V4.3h2.2v4"/>',
  squad: '<path d="M8 3l-5 3 2 5 2-1v11h10V10l2 1 2-5-5-3c0 2-2 3-4 3S8 5 8 3z"/>',
  // 转会（2026-11-15 第二版，用户“这个转会标志有点丑了”）：中间一件球衣，外面两段首尾相接的环形箭头 = 球员换东家
  transfer: '<path class="fi" d="M10.1 7.9L7.9 9.2l.9 2.1 1.1-.5V16.3h4.2v-5.5l1.1.5.9-2.1-2.2-1.3c-.3.8-1 1.3-1.9 1.3s-1.6-.5-1.9-1.3z"/><path d="M10.1 7.9L7.9 9.2l.9 2.1 1.1-.5V16.3h4.2v-5.5l1.1.5.9-2.1-2.2-1.3c-.3.8-1 1.3-1.9 1.3s-1.6-.5-1.9-1.3z"/><path d="M4.21 8.37A8.6 8.6 0 0 1 18.78 6.71"/><path class="fh" d="M20.22 8.81L17.36 7.60L20.18 5.70z"/><path d="M19.79 15.63A8.6 8.6 0 0 1 5.22 17.29"/><path class="fh" d="M3.78 15.19L6.64 16.40L3.82 18.30z"/>',
  training: '<path d="M8.4 12h7.2"/><rect class="fi" x="5" y="6.2" width="3.4" height="11.6" rx="1.2"/><rect x="5" y="6.2" width="3.4" height="11.6" rx="1.2"/><rect class="fi" x="15.6" y="6.2" width="3.4" height="11.6" rx="1.2"/><rect x="15.6" y="6.2" width="3.4" height="11.6" rx="1.2"/><rect x="2.2" y="8.8" width="2.8" height="6.4" rx="1"/><rect x="19" y="8.8" width="2.8" height="6.4" rx="1"/>',
  finance: '<rect class="fi" x="4" y="15" width="3.6" height="5.5" rx=".8"/><rect class="fi" x="10.2" y="12" width="3.6" height="8.5" rx=".8"/><rect class="fi" x="16.4" y="9" width="3.6" height="11.5" rx=".8"/><path d="M4 20.5v-4.7a.8.8 0 0 1 .8-.8h2a.8.8 0 0 1 .8.8v4.7M10.2 20.5v-7.7a.8.8 0 0 1 .8-.8h2a.8.8 0 0 1 .8.8v7.7M16.4 20.5V9.8a.8.8 0 0 1 .8-.8h2a.8.8 0 0 1 .8.8v10.7M2.5 20.5h19"/><path d="M4 10.5l5-4.2 3.6 2.4L19 3.6"/><path class="fh" d="M20.6 2.4l.2 4.3-3.7-2.1z"/>',
  season: '<path class="fi" d="M7 3.8h10v5.4a5 5 0 0 1-10 0z"/><path d="M7 3.8h10v5.4a5 5 0 0 1-10 0z"/><path d="M7 5.8H4.6v1.3a3.6 3.6 0 0 0 3.1 3.6M17 5.8h2.4v1.3a3.6 3.6 0 0 1-3.1 3.6"/><path d="M12 14.2v2.6"/><path class="fi" d="M8.6 20.5l.9-3.7h5l.9 3.7z"/><path d="M8.6 20.5l.9-3.7h5l.9 3.7zM7 20.5h10"/><path class="fh" d="M12 6.1l.8 1.6 1.7.2-1.3 1.2.4 1.7-1.6-.9-1.6.9.4-1.7-1.3-1.2 1.7-.2z"/>',
  exit: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2M12 16v2"/>',
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  me: '<rect class="fi" x="6.5" y="2.5" width="11" height="19" rx="2.4"/><rect x="6.5" y="2.5" width="11" height="19" rx="2.4"/><path d="M10.5 5h3"/><circle cx="12" cy="10.2" r="2.1"/><path d="M8.8 16.2c.4-1.9 1.7-2.8 3.2-2.8s2.8.9 3.2 2.8"/><path d="M11 19h2"/>',   // 侧栏“我的”：手机里一个人像
  med: '<path d="M12 5v14M5 12h14"/>',
  up: '<path d="M4 16l5-5 4 4 7-7M15 8h5v5"/>',
  down: '<path d="M4 8l5 5 4-4 7 7M15 16h5v-5"/>',      // E323 降级（up 的镜像）
  ball: '<circle cx="12" cy="12" r="9"/><path d="M12 8.6L15.23 10.95L14 14.75H10L8.77 10.95z"/><path d="M12 8.6V3.6M15.23 10.95L19.99 9.4M14 14.75L16.94 18.8M10 14.75L7.06 18.8M8.77 10.95L4.01 9.4"/>',
  doc: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  readall: '<path d="M18 6L7 17l-5-5M22 10l-7.5 7.5L13 16"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14c.8 1.2 2 1.8 3.5 1.8s2.7-.6 3.5-1.8M9 9.5h.01M15 9.5h.01"/>',
  sad: '<circle cx="12" cy="12" r="9"/><path d="M8.5 16c.8-1.2 2-1.8 3.5-1.8s2.7.6 3.5 1.8M9 9.5h.01M15 9.5h.01"/>',
  bolt: '<path d="M13 2.5L5 13.5h6.5L10.5 21.5 19 10h-6.5z"/>',
  shield: '<path d="M12 3l7.5 2.8v6c0 4.6-3.2 7.6-7.5 9.2-4.3-1.6-7.5-4.6-7.5-9.2v-6z"/><path d="M8.8 12.2l2.3 2.3 4.2-4.5"/>',
  rank: '<path d="M3 21v-8h5.5v8M9.25 21V5h5.5v16M15.5 21V10H21v11M3 21h18"/>',
  play: '<path d="M8 5l11 7-11 7z"/>',
  plus: '<path d="M12 5v14M5 12h14"/><circle cx="12" cy="12" r="10"/>',
  gear: '<path class="fi" d="M19.13 10.03L21.86 10.31L21.86 13.69L19.13 13.97L18.44 15.65L20.17 17.77L17.77 20.17L15.65 18.44L13.97 19.13L13.69 21.86L10.31 21.86L10.03 19.13L8.35 18.44L6.23 20.17L3.83 17.77L5.56 15.65L4.87 13.97L2.14 13.69L2.14 10.31L4.87 10.03L5.56 8.35L3.83 6.23L6.23 3.83L8.35 5.56L10.03 4.87L10.31 2.14L13.69 2.14L13.97 4.87L15.65 5.56L17.77 3.83L20.17 6.23L18.44 8.35z"/><path d="M19.13 10.03L21.86 10.31L21.86 13.69L19.13 13.97L18.44 15.65L20.17 17.77L17.77 20.17L15.65 18.44L13.97 19.13L13.69 21.86L10.31 21.86L10.03 19.13L8.35 18.44L6.23 20.17L3.83 17.77L5.56 15.65L4.87 13.97L2.14 13.69L2.14 10.31L4.87 10.03L5.56 8.35L3.83 6.23L6.23 3.83L8.35 5.56L10.03 4.87L10.31 2.14L13.69 2.14L13.97 4.87L15.65 5.56L17.77 3.83L20.17 6.23L18.44 8.35z"/><circle cx="12" cy="12" r="3.2"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 4 5.6 4 9s-1.4 6.4-4 9c-2.6-2.6-4-5.6-4-9s1.4-6.4 4-9z"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1"/>',
};
const svg = (k, w = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;
/* ---- 球员小头像加载队列（2026-11-14，用户：“新建档没有缓存的时候市场有超级多球员然后就卡”） ----
   手机上每张没缓存的头像都要宿主调一次 Python（editor_portrait），而 Python 只有网关一条业务线程：几百张头像排在前面，页面自己的数据请求
   （市场、俱乐部、财务）就全得等。所以：头像一律 <img data-face>，滚到屏幕附近才排队；同时最多 FACE_MAX 张在路上，最新进入屏幕的先加载，
   已经离开页面的跳过；加载过的直接出图。后台预取（只取自己阵容）排在最后，屏幕上的头像永远插队。 */
const FACE = { ok: new Set(), q: [], low: [], busy: 0 }, FACE_MAX = 2;
const faceUrl = (pid) => `/img/player/${encodeURIComponent(pid)}.png`;
function faceShow(img, queued) {
  const pid = img.dataset.face; img.removeAttribute("data-face");
  let done = false;
  const fin = (ok) => { if (done) return; done = true; if (queued) FACE.busy--; if (ok) FACE.ok.add(pid); else img.remove(); if (queued) facePump(); };
  img.addEventListener("load", () => fin(true), { once: true });
  img.addEventListener("error", () => fin(false), { once: true });
  if (queued) FACE.busy++;
  img.src = faceUrl(pid);
}
function facePump() {
  while (FACE.busy < FACE_MAX) {
    let img = FACE.q.pop();                                    // 最新进入屏幕的先来
    while (img && (!img.isConnected || !img.dataset.face)) img = FACE.q.pop();
    if (img) { faceShow(img, true); continue; }
    const pid = FACE.low.shift(); if (pid == null) return;
    if (FACE.ok.has(pid)) continue;
    FACE.busy++;
    const im = new Image(), fin = (ok) => { FACE.busy--; if (ok) FACE.ok.add(pid); facePump(); };
    im.onload = () => fin(true); im.onerror = () => fin(false); im.src = faceUrl(pid);
  }
}
function faceWant(img) {
  if (!img.dataset.face) return;
  if (FACE.ok.has(img.dataset.face)) return faceShow(img, false);          // 已经加载过：宿主内存里有，直接出图
  FACE.q.push(img); facePump();
}
const faceIO = "IntersectionObserver" in window
  ? new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { faceIO.unobserve(e.target); faceWant(e.target); } }, { rootMargin: "120px" }) : null;
function faceScan(node) {
  const list = node.matches && node.matches("img[data-face]") ? [node] : node.querySelectorAll ? [...node.querySelectorAll("img[data-face]")] : [];
  for (const img of list) faceIO ? faceIO.observe(img) : faceWant(img);
}
new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) faceScan(n); }).observe(document.documentElement, { childList: true, subtree: true });
function toast(t) { const el = $("#toast"); el.textContent = t; el.classList.add("show"); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove("show"), 2600); }
// 数值一律直接显示真实值（2026-11-14 体验评审 U02：从 0 计数会瞬时出现“体能 5%”“排名 0”“预算跳动”）。
// 带 data-k 的数值和上次渲染不同时短暂高亮一次；没变就什么都不做，刷新/切页不重播。
const lastNum = new Map();
function countUp(el) {
  const k = el.dataset.k, v = el.dataset.to;
  if (!k) return;
  const prev = lastNum.get(k); lastNum.set(k, v);
  if (prev === undefined || prev === v || REDUCED) return;
  el.classList.remove("chg"); void el.offsetWidth; el.classList.add("chg");
}
function animate(root) {
  $$("[data-to]", root).forEach(countUp);
  const bars = $$(".bar > i[data-w]", root), cols = $$(".chart i[data-h]", root);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    bars.forEach((b, i) => { b.style.transitionDelay = (i % 8) * 40 + "ms"; b.style.width = Math.max(0, Math.min(100, +b.dataset.w)) + "%"; });
    cols.forEach((c, i) => { c.style.transitionDelay = Math.floor(i / 2) * 60 + "ms"; c.style.height = c.dataset.h + "%"; });
  }));
}

/* ================= 多语言：英文模式（2026-11-15 用户：“把这个联赛做成英文模式，做一个 xml 方便别人翻译”） =================
   中文是源语言，所有页面照旧用中文生成；英文模式下这里在浏览器端把 DOM 里的中文文字按 /lang/en.json 换成英文，不改任何页面的写法。
   目录由 work/ml-league-ui/tools/i18n_tool.py 从源码（本目录 *.js 和 work/tools/iml_*.py）抽取成 i18n/ml-strings.xml 供翻译，build 后生成 app/lang/en.json：
     exact  整句对整句；tpl  带占位符的句型（{0}、{team}…，匹配后占位符里的中文再递归翻译）；names  俱乐部中→英名。
   没有译文的文字保持中文；球队名（tname）直接用接口里的拉丁名。切换语言＝写 localStorage 后重新载入（也可用 ?lang=en / ?lang=zh）。
   不想被翻译的元素加 translate="no"。 */
// 语言表（2026-11-16 用户：新增了好几种语言，做语言切换）：每种语言一个 /lang/<code>.json（由 i18n_tool.py build 从 i18n/translations/ 生成，缺的句子回落英文）。
// 新增语言：放一份 ml-strings-<code>.xml 到 i18n/translations/、在这里加一行、build。rtl＝从右往左书写。
const LANGS = [
  { code: "zh", name: "中文" }, { code: "en", name: "English" }, { code: "ko", name: "한국어" }, { code: "pt", name: "Português" },
  { code: "id", name: "Bahasa Indonesia" }, { code: "vi", name: "Tiếng Việt" }, { code: "th", name: "ไทย" }, { code: "tr", name: "Türkçe" }, { code: "fr", name: "Français" },
  { code: "ar", name: "العربية", rtl: true }, { code: "fa", name: "فارسی", rtl: true },
];
const LANG = (() => {
  const ok = (c) => LANGS.some((l) => l.code === c);
  try {
    const q = new URLSearchParams(location.search).get("lang");
    if (q && ok(q)) localStorage.setItem("ml-lang", q);
    const v = localStorage.getItem("ml-lang");
    return ok(v) ? v : "zh";
  } catch (e) { return "zh"; }
})();
const EN = LANG !== "zh";                                                        // 历史名：“非中文模式”（用拉丁队名、加载语言包），不再只指英文
const langInfo = (c) => LANGS.find((l) => l.code === c) || LANGS[0];
const HAN = /[一-鿿]/;
const I18N = { exact: new Map(), tpl: [], names: new Map(), nameRe: null, cache: new Map(), ready: Promise.resolve(false), on: false };
function setLang(l) {
  try { localStorage.setItem("ml-lang", LANGS.some((x) => x.code === l) ? l : "zh"); } catch (e) { /* 存不了就保持当前语言 */ }
  const u = new URL(location.href); u.searchParams.delete("lang");                 // 网址里的 ?lang= 每次载入都会覆盖设置，切换时要先去掉
  location.replace(u.toString());
}
// 球队名：英文模式用拉丁名（接口给 zh 和 latin 两个）
const tzh = (x) => (EN ? x.latin || x.zh : x.zh || x.latin);
const esc1 = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function i18nCompile(d) {
  for (const [k, v] of Object.entries(d.exact || {})) I18N.exact.set(k, v);
  for (const [k, v] of Object.entries(d.names || {})) I18N.names.set(k, v);
  for (const [zh, en] of Object.entries(d.tpl || {})) {
    const tail = /^([^{}]+)\{0\}$/.exec(zh), tailTo = tail && /^([^{}]+?)\s*\{0\}$/.exec(en);      // “俱乐部状态{0}”后面那段常为空：去掉占位符也认
    if (tailTo && !I18N.exact.has(tail[1].trim())) I18N.exact.set(tail[1].trim(), tailTo[1].trim());
    const groups = [], lits = [];                                                // 相邻的占位符（{0}{1}）合成一个捕获组，匹配后再按“能翻译的边界”切开
    let body = "", prevPh = false;
    for (const p of zh.split(/(\{\w+\})/)) {
      const m = /^\{(\w+)\}$/.exec(p);
      if (m) { if (prevPh) groups[groups.length - 1].push(m[1]); else { groups.push([m[1]]); body += "(.+?)"; } prevPh = true; }
      else if (p) { lits.push(p); body += esc1(p); prevPh = false; }
    }
    const weight = lits.join("").length;
    if (weight >= 12 && body.endsWith("(.+?)")) body = body.slice(0, -5) + "(.*?)";     // 长句末尾的占位符（附加提示）常为空，也要认得出这句话
    I18N.tpl.push({ re: new RegExp(`^${body}$`), key: lits.sort((a, b) => b.length - a.length)[0] || "", groups, en, weight });
  }
  I18N.tpl.sort((a, b) => b.weight - a.weight);                                  // 固定文字多的句型优先，避免被宽松句型抢先匹配
  const nm = [...I18N.names.keys()].sort((a, b) => b.length - a.length);
  I18N.nameRe = nm.length ? new RegExp(nm.map(esc1).join("|"), "g") : null;
}
// 把相邻占位符合并后的一段文字切成 k 份：优先让每份都“没有中文或能翻译”，同分取靠前的切法（只用于 {0}{1} 这类相邻占位符，文字很短）
function i18nSplit(chunk, k, depth) {
  if (k <= 1 || chunk.length < k || chunk.length > 40) return k <= 1 ? [chunk] : [chunk, ...Array(k - 1).fill("")];
  const good = (p) => (!HAN.test(p) || i18nCore(p.trim(), depth) != null ? 1 : 0);
  let best = null, bestScore = -1;
  const walk = (rest, left, acc, score) => {
    if (left === 1) { const s = score + good(rest); if (s > bestScore) { bestScore = s; best = [...acc, rest]; } return; }
    for (let i = 1; i <= rest.length - (left - 1); i++) { const p = rest.slice(0, i); walk(rest.slice(i), left - 1, [...acc, p], score + good(p)); }
  };
  walk(chunk, k, [], 0);
  return best;
}
// 一段规整过的文字（单空格、已 trim）→ 英文；没有译文返回 null
function i18nCore(core, depth = 0) {
  if (!HAN.test(core)) return core;
  const hit = I18N.cache.get(core);
  if (hit !== undefined) return hit;
  const pm = /^([·•\s]*)(.*?)([·•\s]*)$/s.exec(core);                          // 首尾的“ · ”是排版分隔符：剥掉后翻译里面的句子再接回去
  if ((pm[1] || pm[3]) && pm[2]) { const inner = i18nCore(pm[2], depth + 1); const out = inner == null ? null : pm[1] + inner + pm[3]; I18N.cache.set(core, out); return out; }
  let r = I18N.exact.get(core);
  if (r == null) r = I18N.names.get(core);
  if (r == null) {                                                              // “筛选 ▾”“赛季日程 ›”：句尾的箭头是图标，剥掉后翻译再接回去
    const ar = /^(.*?)(\s*[▾›▸]+)$/s.exec(core), inner = ar && ar[1] ? i18nCore(ar[1], depth + 1) : null;
    if (inner != null) r = inner + ar[2];
  }
  if (r == null && depth < 4) {
    for (const t of I18N.tpl) {
      if (t.key && core.indexOf(t.key) < 0) continue;
      const m = t.re.exec(core); if (!m) continue;
      const vals = {};
      t.groups.forEach((g, i) => {
        const chunk = m[i + 1].trim(), pieces = g.length > 1 ? i18nSplit(chunk, g.length, depth + 1) : [chunk];
        g.forEach((n, k) => { if (!(n in vals)) { const v = pieces[k]; const tv = i18nCore(v.trim(), depth + 1); vals[n] = (k === 0 ? /^\s*/.exec(m[i + 1])[0] : "") + (tv == null ? v : tv) + (k === g.length - 1 ? /\s*$/.exec(m[i + 1])[0] : ""); } });      // 两端空格留着（“赛季 · 英冠”）
      });
      r = t.en.replace(/\{(\w+)\}/g, (_, n) => (n in vals ? vals[n] : "")).trim();
      break;
    }
  }
  if (r == null && depth < 4) {                                                  // “ · ”“，”等分隔的几段，各自再试一次
    const parts = core.split(core.includes(" · ") ? /( · )/ : /(，|、|；|：| \/ | → )/);      // 先按“ · ”分段，每段先试整句，再按逗号拆
    if (parts.length > 1) {
      let any = false;
      const out = parts.map((p, i) => { if (i % 2) return p === "，" ? ", " : p === "、" ? ", " : p === "；" ? "; " : p === "：" ? ": " : p; const t = i18nCore(p.trim(), depth + 1); if (t != null && t !== p.trim()) any = true; return t == null ? p : t; }).join("");
      if (any) r = out;
    }
  }
  if (r == null && depth < 4) {                                                  // E435：句尾全角括号“剩余球员（后卫）”“（东部）”：括号内外各自翻译，换成半角括号
    const pm2 = /^(.*?)\s*（([^（）]+)）$/s.exec(core);
    if (pm2) {
      const head = pm2[1] ? i18nCore(pm2[1].trim(), depth + 1) : "", inner = i18nCore(pm2[2].trim(), depth + 1);
      if (head != null && inner != null) r = `${head ? head + " " : ""}(${inner})`;
    }
  }
  if (r == null) {                                                              // “20负”“3胜”：数字紧跟一个有译文的词
    const nw = /^(\d+)\s*(\D+)$/.exec(core), t = nw && I18N.exact.get(nw[2]);
    if (t) r = `${nw[1]} ${t}`;
  }
  if (r == null && I18N.nameRe && I18N.nameRe.test(core)) { I18N.nameRe.lastIndex = 0; r = core.replace(I18N.nameRe, (m) => I18N.names.get(m)); }
  if (I18N.nameRe) I18N.nameRe.lastIndex = 0;
  if (I18N.cache.size > 6000) I18N.cache.clear();
  I18N.cache.set(core, r == null ? null : r);
  return r == null ? null : r;
}
function i18nStr(v) {
  if (!v || !HAN.test(v)) return null;
  const core = v.replace(/\s+/g, " ").trim(), r = i18nCore(core);
  if (r == null || r === core) return null;
  return /^\s*/.exec(v)[0] + r + /\s*$/.exec(v)[0];
}
const I18N_ATTRS = ["title", "placeholder", "aria-label", "alt"];
function i18nEl(el) {
  for (const a of I18N_ATTRS) { const v = el.getAttribute && el.getAttribute(a); if (v) { const r = i18nStr(v); if (r != null) el.setAttribute(a, r); } }
}
const i18nSkip = (el) => /^(SCRIPT|STYLE|TEXTAREA|CODE)$/.test(el.tagName) || (el.getAttribute && el.getAttribute("translate") === "no");
function i18nTree(root) {
  if (!root) return;
  if (root.nodeType === 3) { if (!(root.parentNode && root.parentNode.closest && root.parentNode.closest("[translate=no]"))) { const r = i18nStr(root.nodeValue); if (r != null) root.nodeValue = r; } return; }
  if (root.nodeType !== 1 || (root.closest && root.closest("[translate=no]"))) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeType === 1 && i18nSkip(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  if (!i18nSkip(root)) i18nEl(root);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === 1) i18nEl(n);
    else { const r = i18nStr(n.nodeValue); if (r != null) n.nodeValue = r; }
  }
}
function i18nStart() {
  I18N.on = true;
  const info = langInfo(LANG);
  document.documentElement.lang = LANG;
  if (info.rtl) document.documentElement.dir = "rtl";
  const t = i18nStr(document.title); if (t != null) document.title = t;
  i18nTree(document.body);
  const mo = new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === "childList") m.addedNodes.forEach(i18nTree);
      else if (m.type === "characterData") i18nTree(m.target);
      else if (m.type === "attributes") i18nEl(m.target);
    }
    mo.takeRecords();                                                            // 丢掉我们自己改文字产生的记录，避免来回触发
  });
  mo.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: I18N_ATTRS });
}
if (EN) {
  I18N.ready = fetch(`/lang/${LANG}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((d) => { i18nCompile(d); i18nStart(); return true; })
    .catch((e) => { console.warn("语言包读取失败，保持中文：", LANG, e); return false; });
}
/* ================= 分区与二级菜单 ================= */
// tab: [名称, 渲染函数 | null(规划中)]
let SECTIONS = {        // E408：选秀杯赛生涯时由 cupSync 换成 CUP_SECTIONS（88-cup.js），其余时候是这一份
  home:     { t: "主页", tabs: [["概览", viewHome], ["通知", viewInbox], ["新闻", viewNews], ["董事会", viewBoard]] },
  // 2026-11-17 用户：“把青训放到训练里面，然后将训练改成成长”。青训从球队移走后荣誉/深度的下标各减 1——链接仍写旧编号，由 LINK_ALIAS 换算（见 navLink）
  // 2026-11-17 UI 评估第二档（用户“做第二档”）：低频页并进相关页当“子页”——标签第三项是 [[子页名, 渲染函数], …]，页签行右侧出一个分段开关切换。
  // 球队 7→5：深度并进阵容，伤病并进球员；赛季 6→4：日程、战报并进赛程。旧链接编号由 LINK_ALIAS 换算到 [分区, 标签, 子页]。
  squad:    { t: "球队", tabs: [["概况", viewClub], ["阵容", viewLineup, [["阵容", viewLineup], ["深度", viewDepth]]], ["球员", viewRoster], ["荣誉", viewHonors]] },
  transfer: { t: "转会", tabs: [["市场", viewMarket], ["球探", viewScout], ["报价", viewOffers], ["挂牌出售", viewListings], ["联赛球员", viewWorld], ["自由球员", viewFree]] },     // 联赛球员库放最后（M8-W0），不改已有下标
  training: { t: "成长", tabs: [["本周计划", viewWeek], ["个人训练", viewIndividual], ["成长记录", viewGrowth], ["青训", viewYouth]] },     // 青训放最后：training:0~2 不变
  finance:  { t: "财务", tabs: [["概览", viewFinance], ["薪资", viewWages], ["赞助", viewSponsors], ["设施", viewFacilities]] },
  // 2026-11-17 用户：“把这个我的放在这个侧栏”——“我的教练”从主页标签移到侧栏独立分区，页面做成手机界面（53-coach.js）；旧链接 home:4 由 LINK_ALIAS 换到这里
  me:       { t: "我的", tabs: [["我的手机", viewCoach]] },
  season:   { t: "赛季", tabs: [["积分榜", viewTable], ["赛程", viewHistory, [["赛果", viewHistory], ["日历", viewCalendar], ["战报", viewReports]]], ["数据榜", viewStats], ["联赛", viewLeagues], ["杯赛", viewEurope]] },     // 联赛放最后（四大联赛并排看）；E336 欧战再往后（旧编号 season:6）
};
// 经营层数据（/api/biz/*，M4 服务端未上线前手机上取不到 -> null，对应页面显示“上线后显示”的规划说明；预览服务器给 demo 数据并在标签栏标“示例数据”）
const BIZ = {};
let usedDemo = false;
let pageTools = "";       // 当前页想放到页签行右侧（#tools）的内容；每次 draw 前清空，由视图函数设置
const bizFailed = new Set();          // 本次重画里读取失败的经营数据键（不缓存，重试会重新请求）
// 服务端没有 /api/biz/*（手机现状）时用前端自带的示例数据（用户 2026-11-12：“现在是有什么就显示什么吧 反正我是自己测试”）；示例数据带 demo:true，标签栏标“示例数据”
// 同一个键正在读时，后来的调用等同一次读取（外壳在后台读市场时页面也要市场，只读一次）
const bizPending = new Map();
function biz(k) {
  if (k in BIZ) { if (BIZ[k] && BIZ[k].demo) usedDemo = true; return Promise.resolve(BIZ[k]); }
  if (!bizPending.has(k)) bizPending.set(k, bizLoad(k).finally(() => bizPending.delete(k)));
  return bizPending.get(k).then((v) => { if (v && v.demo) usedDemo = true; return v; });
}
async function bizLoad(k) {
  if (!(k in BIZ)) {
    // 手机上的宿主对未实现的 /api/* 回 200 + {}（不是 404）：空对象不是经营数据，按“服务端没有”处理（V28.1 实机：{} 让 renderShell 抛错，页面永远停在“正在载入”）
    // 服务端已接真数据的键（M4 批 1：training / inbox / stats）回真实 JSON；其余键回 {error: "not-built"}，同样走示例数据
    // 体验评审 U14：只有“服务端没有这一块”（not-built / 旧宿主的 {}）才用示例数据；真出错（网络失败、其他 error）不拿别的球员/金额顶替，
    // 记进 bizFailed 并且不缓存，页面显示“读取失败 + 重试”；没有赛季（no-season）回 null，显示“暂无数据”。
    let r = null, failed = false;
    try { r = await api(`/api/biz/${k}`); } catch (e) { failed = true; }
    const unbuilt = !failed && (!r || typeof r !== "object" || !Object.keys(r).length || r.error === "not-built");
    if (failed || (r && r.error && r.error !== "not-built" && r.error !== "no-season")) { bizFailed.add(k); return null; }
    if (r && r.error === "no-season") BIZ[k] = null;
    else if (unbuilt) { try { BIZ[k] = await demoBiz(k); } catch (e2) { BIZ[k] = null; } }
    else BIZ[k] = r;
    if (k === "inbox" && BIZ[k] && !BIZ[k].demo) { const rd = ibxRead(); BIZ[k].items.forEach((x) => { if (rd.has(x.id)) x.unread = false; }); }
  }
  if (BIZ[k] && BIZ[k].demo) usedDemo = true;
  return BIZ[k];
}
// 示例数据：形状即 M4 服务端契约（见 preview/mock_biz.py 文档串）；球员名取自 ML 存档真实阵容
const MARKET_PID = { "维尔茨": 105684381342404, "姆贝乌莫": 105665322409437, "伊萨克": 105553653252487, "西蒙斯": 105569222530856, "吉奥克雷斯": 105666127720390,
  "弗林蓬": 105649484728794, "苏比门迪": 105625862405274, "亚马尔": 105702903413058, "哈伊森": 105775380983650, "迪奥曼德": 105802761397591 };
const DEMO_MARKET = [["维尔茨", "AMF", 23, 89, 93, ["LEV", "勒沃库森", "#e32221", 128], 98], ["姆贝乌莫", "RWF", 26, 84, 85, ["BRE", "布伦特福德", "#e30613", 4180], 58],
  ["伊萨克", "CF", 26, 88, 90, ["NEW", "纽卡斯尔", "#241f20", 106], 110], ["奎罗斯", "CB", 22, 80, 87, ["TOT", "热刺", "#1e3871", 179], 34],
  ["西蒙斯", "AMF", 22, 85, 90, ["RBL", "莱比锡", "#dd0741", 5010], 72], ["吉奥克雷斯", "CF", 27, 86, 87, ["SCP", "葡萄牙体育", "#008057", 193], 80],
  ["弗林蓬", "RB", 24, 84, 87, ["LEV", "勒沃库森", "#e32221", 128], 45], ["苏比门迪", "DMF", 26, 86, 88, ["RSO", "皇家社会", "#0067b1", 0], 60],
  ["亚马尔", "RWF", 19, 90, 97, ["BAR", "巴塞罗那", "#a50044", 108], 180], ["巴克雷", "GK", 23, 78, 84, ["SEV", "塞维利亚", "#d4001f", 265], 15],
  ["哈伊森", "CB", 20, 80, 88, ["BOU", "伯恩茅斯", "#da291c", 4071], 40], ["迪奥曼德", "CB", 21, 81, 86, ["SCP", "葡萄牙体育", "#008057", 193], 52]];
async function demoBiz(k) {
  let sq = [];
  try { const t = await team(me()); sq = [...t.squad, ...t.reserve]; } catch (e) { /* 没阵容也能出页面 */ }
  const nm = (i, d) => (sq[Math.min(i, sq.length - 1)] || {}).name || d;
  const wageOf = (p, i) => Math.round((0.05 + ((p.overall || 80) - 70) * 0.012 + (i % 4) * 0.02) * 1000);      // 示例周薪：K / 周
  const r = row(me()) || {}, n = S.next, opp = n ? tname(n.home === me() ? n.away : n.home) : "对手";
  if (k === "club") return { demo: true, budget: 86.4, weekly_wages: sq.reduce((a, p, i) => a + wageOf(p, i), 0) || 3100, wage_room: 420, season_net: 12.8, morale: 74, fitness: 81,
    window: { kind: "winter", open: false, days: 3 },
    board: { trust: 68, target: "联赛前四", verdict: (r.position || 9) <= 4 ? "非常满意" : "满意", final: false, objectives: [
      { text: "联赛排名进入前四", state: (r.position || 9) <= 4 ? "met" : "chasing", note: `当前第 ${r.position || "—"} 名` },
      { text: "本季财务不亏损", state: "met", note: "目前盈余 €12.8M" },
      { text: "薪资占收入低于 60%", state: "met", note: "目前 58%" }] } };
  if (k === "inbox") return { demo: true, items: [
    { id: 1, kind: "transfer", title: `拜仁对 ${nm(0, "萨利巴")} 报价 €62M`, body: "对方希望 48 小时内答复，可以接受、拒绝或还价。", when: "2 小时前", unread: true },
    { id: 2, kind: "injury", title: `${nm(5, "厄德高")} 腿筋拉伤，预计缺阵 2 周`, body: "队医建议本周不参加高强度训练。", when: "上一轮后", unread: true },
    { id: 3, kind: "board", title: "董事会：本季目标 联赛前四", body: `董事会信任度 68%，目前第 ${r.position || "—"} 名。`, when: "赛季初", unread: true },
    { id: 4, kind: "growth", title: `${nm(2, "恩瓦内里")} 能力 +2`, body: "本月训练成长最快的球员。", when: "本周", unread: true },
    { id: 5, kind: "contract", title: "3 名球员合同将在本季结束后到期", body: "到“球队 · 合同”查看并续约。", when: "本周", unread: false },
    { id: 6, kind: "finance", title: "转播分成到账 €8.2M", body: "第二期转播分成。", when: "上周", unread: false },
    { id: 7, kind: "match", title: `下一场 vs ${opp}`, body: "赛前记得检查体能与阵容。", when: "本周", unread: false }] };
  if (k === "squad") {
    const players = {};
    sq.forEach((p, i) => { const o = p.overall || 80;
      players[String(p.pid)] = { age: 19 + (i * 7) % 15, wage: wageOf(p, i), until: 2027 + i % 4, value: +((o - 70) * 4.2 + (i % 5) * 2.5).toFixed(1), morale: 55 + (i * 17) % 45,
        fitness: 68 + (i * 13) % 32, potential: Math.min(97, o + (i * 5) % 8), injury: i === 5 ? { name: "腿筋拉伤", weeks: 2 } : i === 9 ? { name: "脚踝扭伤", weeks: 1 } : null }; });
    return { demo: true, players, youth: [["刘易斯-斯克利", "LB", 18, 68, 84, "左脚，助攻积极"], ["诺加德", "CMF", 17, 64, 86, "视野好，体能一般"], ["鲁特", "GK", 18, 61, 80, "反应快"],
      ["哈里森", "CF", 16, 58, 88, "最高潜力"], ["奥拉卢", "RWF", 17, 63, 82, "速度型"]].map(([name, position, age, overall, potential, note]) => ({ name, position, age, overall, potential, note })) };
  }
  if (k === "market") return { demo: true,
    market: DEMO_MARKET.map(([name, position, age, overall, potential, [code, cn, c, id], price], i) => ({ id: i + 1, pid: MARKET_PID[name], name, position, age, overall, potential, club: { id, code, name: cn, c }, price, wage: Math.round(price * 1000 / 300) })),
    shortlist: [1, 4, 9],
    offers: { incoming: [{ pid: (sq[0] || {}).pid, player: nm(0, "萨利巴"), position: (sq[0] || {}).position || "CB", club: "拜仁慕尼黑", clubId: 127, fee: 62, expires: "48 小时", state: "pending" },
      { pid: (sq[3] || {}).pid, player: nm(3, "若日尼奥"), position: (sq[3] || {}).position || "DMF", club: "那不勒斯", clubId: 327, fee: 18, expires: "3 天", state: "pending" }],
      outgoing: [{ player: "奎罗斯", position: "CB", club: "热刺", clubId: 179, fee: 30, expires: "2 天", state: "pending" }, { player: "巴克雷", position: "GK", club: "塞维利亚", clubId: 265, fee: 12, expires: "—", state: "rejected" }] },
    listings: [{ pid: (sq[6] || {}).pid, name: nm(6, "特罗萨德"), position: (sq[6] || {}).position || "RWF", overall: (sq[6] || {}).overall || 80, price: 25, interest: 3, days: 5 },
      { pid: (sq[8] || {}).pid, name: nm(8, "热苏斯"), position: (sq[8] || {}).position || "CF", overall: (sq[8] || {}).overall || 76, price: 9, interest: 1, days: 2 }] };
  if (k === "training") {
    const days = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"], kinds = ["normal", "intense", "normal", "intense", "recovery", "match", "rest"];
    return { demo: true, focus: "attack", risk: 38,
      focuses: [{ k: "attack", name: "进攻配合", desc: "传球 · 射门" }, { k: "defence", name: "防守组织", desc: "防守 · 对抗" }, { k: "fitness", name: "体能储备", desc: "体能 · 速度" }],
      week: days.map((day, i) => ({ day, kind: kinds[i], opp: kinds[i] === "match" ? opp : null })),
      players: sq.slice(0, 14).map((p, i) => ({ pid: p.pid, name: p.name, position: p.position || "", overall: p.overall, focus: ["射门", "传球", "防守", "体能", "速度"][i % 5], progress: (i * 23) % 100 })),
      growth: sq.slice(0, 6).map((p, i) => ({ pid: p.pid, name: p.name, position: p.position || "", from: (p.overall || 80) - 2, to: p.overall || 80, when: ["本周", "上周", "2 周前", "3 周前"][i % 4] })) };
  }
  if (k === "finance") {
    const wages = sq.map((p, i) => ({ pid: p.pid, name: p.name, position: p.position || "", wage: wageOf(p, i), until: 2027 + i % 4 })).sort((a, b) => b.wage - a.wage);
    return { demo: true, balance: 86.4,
      months: [["7月", 8, 41], ["8月", 22, 15], ["9月", 18, 14], ["10月", 20, 15], ["11月", 21, 14], ["12月", null, null], ["1月", null, null], ["2月", null, null]].map(([m, inc, exp]) => ({ m, inc, exp })),
      ledger: [["转播分成", 38.2], ["比赛日门票", 21.5], ["赞助与商业", 19.0], ["球员薪资", -53.6], ["转会支出", -32.0], ["训练与设施", -6.3]].map(([name, v]) => ({ name, v })),
      wages: { total: wages.reduce((a, w) => a + w.wage, 0), cap: 3500, players: wages },
      sponsors: [["主赞助（球衣胸前）", "球衣", 12.0, 2028, "进欧冠 +€3M"], ["球衣制造商", "装备", 6.5, 2029, "联赛冠军 +€2M"], ["球场冠名", "场馆", 4.0, 2027, "—"], ["训练基地合作", "设施", 1.2, 2027, "—"]]
        .map(([name, kind, amount, until, bonus]) => ({ name, kind, amount, until, bonus })) };
  }
  if (k === "stats") {
    // 我方：用真实卡上记录的进球/助攻；他队示例
    const goals = [...sq].filter((p) => p.goals).sort((a, b) => b.goals - a.goals).slice(0, 6).map((p) => ({ pid: p.pid, name: p.name, team: null, n: p.goals }));
    const asts = [...sq].filter((p) => p.assists).sort((a, b) => b.assists - a.assists).slice(0, 6).map((p) => ({ pid: p.pid, name: p.name, team: null, n: p.assists }));
    return { demo: true, scorers: goals.length ? goals : [{ name: nm(0, "—"), team: null, n: 0 }], assisters: asts.length ? asts : [{ name: nm(0, "—"), team: null, n: 0 }] };
  }
  if (k === "honors") return { demo: true, seasons: [{ season: S.career.season || 1, league: S.career.league_name, rank: S.career.finished ? r.position : null, points: r.points ?? null, trophy: null }],
    cabinet: [{ name: "联赛冠军", count: 0 }, { name: "国内杯赛", count: 0 }, { name: "欧冠", count: 0 }] };
  return null;
}
const money = (v, d = 1) => v == null ? "—" : `€${(+v).toFixed(d)}M`;
// 周薪一律用 K（2026-11-14 用户：“周薪还是用 K 为单位吧，不要用 M”）：服务端周薪是整数 K / 周，转会费、预算、收入仍是 M
const kfmt = (v) => v == null ? "—" : `€${Math.round(+v).toLocaleString("en-US")}K`;
const PLANS = {
  home: ["通知与董事会", "俱乐部的消息都汇到这里：转会报价、伤病、球员成长、董事会目标与信任度。", [["收件箱", "报价、伤病、合同到期等事件，未读计数显示在顶栏"], ["董事会", "赛季目标、信任度与评价"]]],
  squad: ["合同 · 伤病 · 荣誉", "球员的合同、周薪、伤病与体能，俱乐部的冠军与奖杯记录都在这里；开始赛季后才有数据。", [["合同", "到期提醒、续约与解约"], ["伤病", "伤情、预计缺阵轮次"], ["荣誉", "冠军、奖杯与赛季归档"]]],
  transfer: ["转会市场", "用转会预算从卡库签下新球员，挂牌出售多余球员；同一真人在大师联赛里只能有一张卡。", [["市场", "按位置、能力、年龄、预算筛选"], ["球探", "发现目标与能力报告"], ["报价", "收到与发出的报价，下一场比赛后答复"], ["挂牌出售", "设定价格，等待其他俱乐部出价"]]],
  training: ["成长", "每周安排训练强度与团队重点，球员在比赛与训练中成长，年龄增长后能力会下滑；青训营每个转会窗迎来一批新人。", [["本周计划", "七天日程，比赛日前建议恢复"], ["个人训练", "针对单个球员的能力方向"], ["成长记录", "能力变化与潜力"], ["青训", "青训日新人与学员成长"]]],
  finance: ["财务", "门票、转播、赞助与奖金是收入，薪资、转会与设施是支出；董事会按收支评价你的经营。", [["概览", "可用资金与月度收支"], ["薪资", "周薪总额与薪资占比"], ["赞助", "赞助合同与奖金条款"]]],
  season: ["数据榜", "射手榜、助攻榜与出场记录会放在这里。", [["数据榜", "射手、助攻、出场"], ["联赛", "四大联赛积分榜、赛果、射手榜与历届冠军"]]],
};
let cur = { sec: "home", tab: 0, sub: 0 };
// 字符串链接（data-tab、顶栏跳转、赛前简报、服务端通知/日历的 go、存档里的旧通知）一律沿用“旧编号”，由这里换算到现在的 [分区, 标签, 子页]：
//   球队（2026-11-17 前的编号）：0 概况 1 阵容 2 球员 3 合同 4 伤病 5 青训（已移到 成长·青训） 6 荣誉 7 深度
//   赛季：0 积分榜 1 赛程结果 2 日程 3 战报 4 数据榜 5 联赛 6 欧战（E336）
// 新写链接也照这套旧编号写（例如伤病写 squad:4、日程写 season:2），不要写现在的下标。
// E489：合同、伤病并进“球员”，旧链接到那里并先筛出对应的人（第四项＝rsPreset 的类别）
const LINK_ALIAS = { "squad:2": ["squad", 2, 0, ""], "squad:3": ["squad", 2, 0, "until"], "squad:4": ["squad", 2, 0, "hurt"], "squad:5": ["training", 3], "squad:6": ["squad", 3], "squad:7": ["squad", 1, 1], "squad:8": ["squad", 2, 0, "mood"],
  "season:1": ["season", 1, 0], "season:2": ["season", 1, 1], "season:3": ["season", 1, 2], "season:4": ["season", 2], "season:5": ["season", 3], "season:6": ["season", 4],
  "home:4": ["me", 0] };
function navLink(to, opts) {
  const a = LINK_ALIAS[to]; if (a && a[3] != null) rsPreset(a[3]); if (a) return openSec(a[0], a[1], { ...(opts || {}), sub: a[2] || 0 });
  const [s, i] = String(to).split(":"); return openSec(s, +i || 0, opts);
}
const tabSubs = (sec, tab) => (SECTIONS[sec] && SECTIONS[sec].tabs[tab] && SECTIONS[sec].tabs[tab][2]) || null;
function openSec(sec, tab = 0, opts = {}) {
  if (!SECTIONS[sec]) sec = SECTIONS.home ? "home" : Object.keys(SECTIONS)[0];     // E408：杯赛生涯没有“主页”分区
  if (!SECTIONS[sec].tabs[tab]) tab = 0;            // 旧版本记住的下标超出（例如球队少了一个标签）：回到第一个
  const changed = sec !== cur.sec;
  if (!opts.silent && changed) sound("page");
  if (!opts.keepLayer) closeLayer(true);
  const subs = tabSubs(sec, tab);
  let si = opts.sub != null ? +opts.sub : sec === cur.sec && tab === cur.tab ? cur.sub || 0 : 0;     // 同一标签重画时保留子页
  if (!subs || !subs[si]) si = 0;
  if (sec !== cur.sec || tab !== cur.tab || si !== (cur.sub || 0)) calMonth = null;      // 每次点开日程都定位到下一场所在的月份 (月份翻页用 draw()，不受影响)
  cur = { sec, tab, sub: si };
  const S2 = SECTIONS[sec], ri = $(`.ri[data-sec="${sec}"]`);
  $$(".ri[data-sec]").forEach((b) => b.classList.toggle("on", b === ri));
  // E490：左栏重新有“球队”项（排在主页下面）；左上角队徽仍能进球队页，进去后两处一起亮
  $("#rind").style.opacity = ri ? "" : "0"; if (ri) { $("#rind").style.transform = `translateY(${ri.offsetTop}px)`; $("#rind").style.height = ri.offsetHeight + "px"; }
  const bd = $(".brand"); if (bd) bd.classList.toggle("on", sec === "squad");
  const sub = $("#subnav");
  sub.style.display = sec === "me" ? "none" : "";      // 2026-11-17 用户：“你取消掉这个顶栏啊”——“我的”是整页手机，不要分区标题与标签行
  // E360：页签行在顶栏里，不再写分区大标题（左栏已经亮着所在分区）；分区名留给读屏
  if (changed || !sub.dataset.sec || opts.redraw) {
    sub.dataset.sec = sec;
    sub.setAttribute("aria-label", S2.t);
    // 工具区（#tools：子页开关、窗口状态等）在顶栏里独立一块、不随页签行横向滑动，永远看得见
    sub.innerHTML = S2.tabs.map(([n], i) => `<button class="st" data-i="${i}">${n}${tabBadge(sec, i)}</button>`).join("") + `<i class="uline"></i>`;
    $$(".st", sub).forEach((b) => b.onclick = () => { if (+b.dataset.i !== cur.tab) { sound("cursor"); openSec(sec, +b.dataset.i); } });
    const ul = $(".uline", sub); ul.style.transition = "none"; requestAnimationFrame(() => { ul.style.transition = ""; });
    if (typeof fitTop === "function") fitTop();
  }
  const tb = $$(".st", sub)[tab], ul = $(".uline", sub);
  $$(".st", sub).forEach((b) => b.classList.toggle("on", b === tb));
  if (tb && ul) { ul.style.left = tb.offsetLeft + 11 + "px"; ul.style.width = tb.offsetWidth - 22 + "px"; }
  if (tb && sub.scrollWidth > sub.clientWidth) {           // 页签行放不下时在横向滑动：把当前页签滑进视野
    const l = tb.offsetLeft, r = l + tb.offsetWidth;
    if (l < sub.scrollLeft) sub.scrollLeft = l - 8; else if (r > sub.scrollLeft + sub.clientWidth) sub.scrollLeft = r - sub.clientWidth + 8;
  }
  draw();
}
let drawSeq = 0, quietDraw = false;       // quietDraw：下一次重画不播入场动画、不闪“正在读取…”（战术板拖动换位后用）
async function draw() {
  const seq = ++drawSeq, page = $("#page"), subs = tabSubs(cur.sec, cur.tab), [name, fn] = subs ? subs[cur.sub || 0] || subs[0] : SECTIONS[cur.sec].tabs[cur.tab];
  let html;
  const quiet = quietDraw; quietDraw = false;
  const slow = quiet ? 0 : setTimeout(() => { if (seq === drawSeq) page.innerHTML = `<div class="view"><div class="empty-note">正在读取…</div></div>`; }, 120);
  usedDemo = false; bizFailed.clear(); pageTools = "";
  try { html = await fn(name); }
  catch (e) { html = viewBizError(name, e.message); }
  finally { clearTimeout(slow); }
  if (seq !== drawSeq) return;
  const tools = $("#tools");
  if (tools) {
    // 子页开关（UI 评估第二档）：并进来的低频页在这里切换；角标与标签同源（tabBadge 的子页版本）
    const seg = subs ? `<div class="subseg" role="tablist">${subs.map(([n], i) => `<button type="button" role="tab" data-sub="${i}" class="${i === (cur.sub || 0) ? "on" : ""}" aria-selected="${i === (cur.sub || 0)}">${n}</button>`).join("")}</div>` : "";
    tools.innerHTML = (usedDemo ? `<span class="demo" title="经营层服务端未上线，这一页用的是预览示例数据">示例数据</span>` : "") + pageTools + seg;
    $$(".subseg button", tools).forEach((b) => b.onclick = () => { const i = +b.dataset.sub; if (i === (cur.sub || 0)) return; sound("cursor"); calMonth = null; cur = { ...cur, sub: i }; draw(); });
    if (typeof fitTop === "function") fitTop();            // E360：工具区在顶栏页签行里，内容变了要重新量
  }
  page.innerHTML = html;
  page.classList.toggle("still", quiet);
  bindPage(page);
  const rb = $("[data-bizretry]", page); if (rb) rb.onclick = () => { sound("cursor"); draw(); };
  animate(page);
  refreshBadges();
}
// 未读/待办计数：标签角标与顶栏铃铛（读过通知后即时减少）
function refreshBadges() {
  const ib = BIZ.inbox, n = ib ? ib.items.filter((m) => m.unread).length : 0, b = $("#bell");
  if (b) { const i = $("i", b); if (n) { if (i) i.textContent = n; else b.insertAdjacentHTML("beforeend", `<i>${n}</i>`); } else if (i) i.remove(); }
  $$("#subnav .st").forEach((t, i) => { const old = $(".b", t); if (old) old.remove(); t.insertAdjacentHTML("beforeend", tabBadge(cur.sec, i)); });
  const tb = $$("#subnav .st")[cur.tab], ul = $("#subnav .uline");
  if (tb && ul) { ul.style.left = tb.offsetLeft + 11 + "px"; ul.style.width = tb.offsetWidth - 22 + "px"; }
}

/* ================= 主页 · 概览 ================= */
function lastMine() {
  const lr = S.last_round; if (!lr) return null;
  return (lr.fixtures || []).find((f) => isMine(f) && f.result) || null;
}
function resultOf(f) { const mh = f.home === me(), a = f.result.home_goals, b = f.result.away_goals; const gf = mh ? a : b, ga = mh ? b : a; return gf > ga ? "W" : gf < ga ? "L" : "D"; }
// 主页概览（2026-11-13 重排，“俱乐部总览式”）：左列 = 下一场横幅（两队 + 主客/日期/倒计时 + 胜平负 + 按钮）和 6 格俱乐部指标，右列 = 通知。
// 指标：上一场、联赛排名、士气、体能、董事会信任、本季收支；经营数据取不到时换成进失球和之后三场。
let hmSide = "todo";
/* 经理待办（2026-11-14 体验评审批次 C / §5）：右列默认先给“现在该决定什么”，最多 3 条，每条直接通向处理的地方。
   只从真数据生成（示例数据不出待办，没有对应数据的提醒不编）：首发伤停 → 阵容；对方还价 → 报价页；收到出价 → 报价页；
   新援还在预备队 → 直接打开“换下谁”；合同季末到期（赛季最后 10 轮起）→ 合同页；赛季结束 → 总结。 */
// E355（2026-11-17 用户“点继续的时候卡顿”）：待办只用报价与自家阵容（offers / own），读轻量的 /api/biz/offers——不再每次“继续”后重建整个转会市场
// （约 0.5 s、700 KB 球员行）；旧宿主 / 预览没有这个键（示例数据或空）时照旧读整个市场。
const hmOffers = () => biz("offers").catch(() => null).then((o) => (o && !o.demo ? o : biz("market")));
async function hmTodos() {
  const [mk, sq, hl, tm, lu, club, yt, talks] = await Promise.all([hmOffers(), biz("squad"), api("/api/health").catch(() => null), team(me()).catch(() => null), biz("lineup").catch(() => null),
    biz("club").catch(() => null), biz("youth").catch(() => null), biz("talks").catch(() => null)]);
  const out = [], c = S.career;
  if (c.finished && !S.next) out.push({ ic: "season", col: "var(--gold)", t: "赛季已结束", s: "看看本季总结，再进入新赛季", btn: "赛季总结", attr: `data-act="review"` });
  // 2026-11-17 UI 评估第三档（待办中心）：转会窗快关（3 天内）、青训新人等揭晓 / 等签约决定也进待办，都直接通向处理的地方。
  // 排在伤停与转会决定之后（later 在 return 前接上，合同到期仍在最后）
  const later = [];
  if (yt && !yt.demo) {
    const pend = yt.pending_reveal || [], wait = yt.waiting || [];
    if (pend.length) later.push({ ic: "person", col: "var(--gold)", t: `${pend.length} 名青训新人等你揭晓`, s: "青训日来了一批新人，看看都是谁", btn: "揭晓", attr: `data-ytplay="1"` });
    if (wait.length) later.push({ ic: "person", col: "var(--win)", t: `${wait.length} 名青训新人等你决定`, s: "签下或放弃，不签的会离开青训营", btn: "去青训", attr: `data-tab="training:3"` });
  }
  const win = club && club.window;
  if (win && win.open && win.days != null && win.days <= 3) {
    const live = mk && !mk.demo ? mk.offers.outgoing.filter((o) => ["pending", "countered", "agreed", "personal"].includes(o.state)).length : 0;
    later.unshift({ ic: "transfer", col: "var(--draw)", t: win.days ? `转会窗 ${win.days} 天后关闭` : "转会窗今天关闭", s: live ? `还有 ${live} 个报价在谈，关窗前没谈完就作废` : "关窗前最后的签人、卖人机会", btn: "去转会", attr: `data-tab="transfer:0"` });
  }
  if (luOk(lu) && lu.rotation.length) {          // M6-F2：首发伤停 / 疲劳 / 刚复出 → 直接打开阵容助手的轮换建议（比只说“去调整”多一个可接受的方案）
    const r = lu.rotation, hurt = r.filter((x) => x.kind === "injured").length, tired = r.filter((x) => x.kind === "tired").length;
    out.push({ ic: hurt ? "med" : "bolt", col: hurt ? "var(--loss)" : "var(--draw)", t: hurt ? `${hurt} 名首发伤停${tired ? `、${tired} 名疲劳` : ""}` : `${r.length} 名首发${tired ? "疲劳偏高" : "需要关注"}`,
      s: r[0].reason.split("；")[0], btn: "轮换建议", attr: `data-lu-assist="rot"` });
  } else if (hl && Array.isArray(hl.players) && tm) {
    const starters = new Set(tm.squad.filter((p) => p.starter).map((p) => String(p.pid)));
    const hurt = hl.players.filter((p) => p.injury && starters.has(String(p.pid)));
    if (hurt.length) { const nm = (tm.squad.find((p) => String(p.pid) === String(hurt[0].pid)) || {}).name || "首发球员";
      out.push({ ic: "med", col: "var(--loss)", t: hurt.length > 1 ? `${hurt.length} 名首发伤停` : `首发 ${nm} 伤停`, s: "伤员不能首发，开赛前换人", btn: "调整阵容", attr: `data-tab="squad:1"` }); }
  }
  if (mk && !mk.demo) {
    for (const o of mk.offers.outgoing.filter((x) => x.state === "agreed"))                 // M6-E1：俱乐部已同意，去和球员谈
      out.push({ ic: "transfer", col: "var(--gold)", t: `和 ${o.player} 谈个人条款`, s: `${o.club} 已同意 ${money(o.fee, 1)} · ${o.expires}`, btn: "谈条款", attr: `data-terms="${o.id}"` });
    for (const o of mk.offers.outgoing.filter((x) => x.state === "countered")) out.push({ ic: "transfer", col: "var(--gold)", t: `${o.club} 对 ${o.player} 还价 ${money(o.fee, 1)}`, s: `你的报价 ${money(o.bid, 1)} · 剩 ${o.expires}`, btn: "答复", attr: `data-tab="transfer:2"` });
    const inc = mk.offers.incoming.filter((x) => x.state === "pending");
    if (inc.length) { const top = [...inc].sort((a, b) => b.fee - a.fee)[0];
      out.push({ ic: "coin", col: "var(--gold)", t: inc.length > 1 ? `收到 ${inc.length} 份出价` : `${top.club} 出价 ${money(top.fee, 1)} 求购 ${top.player}`, s: inc.length > 1 ? `最高：${top.club} ${money(top.fee, 1)} 求购 ${top.player}` : `剩 ${top.expires} 答复`, btn: "答复", attr: `data-tab="transfer:2"` }); }
    const own = new Map((mk.own || []).map((p) => [String(p.pid), p]));
    const fresh = mk.offers.outgoing.filter((o) => o.state === "accepted" && own.has(String(o.pid)) && !own.get(String(o.pid)).in_squad);
    for (const o of fresh) out.push({ ic: "person", col: "var(--win)", t: `新援 ${o.player} 还在预备队`, s: "换进 23 人名单才能上场", btn: "安排上阵", attr: `data-sub="${esc(o.pid)}"` });
  }
  out.push(...later);
  if (sq && !sq.demo && sq.players && (c.finished || (c.rounds_total && c.current_round > c.rounds_total - 10))) {
    const end = 2026 + (c.season || 1), n = Object.values(sq.players).filter((p) => p.until && p.until <= end).length;
    if (n) out.push({ ic: "cal", col: "var(--draw)", t: `${n} 名球员合同季末到期`, s: "不续约的会在新赛季前离队", btn: "查看续约", attr: `data-tab="squad:3"` });
  }
  if (sq && !sq.demo && sq.players && talks && !talks.demo && talks.players) {          // E490：想离队、而且现在能约谈的人（谈过或已有承诺的不再提醒）
    const sad = Object.entries(sq.players).filter(([id, p]) => { const t = talks.players[id]; return t && !t.promise && !t.blocked && p.relationship && /^(seeking|concerned)$/.test(p.relationship.state); }).length;
    if (sad) out.push({ ic: "sad", col: "var(--draw)", t: `${sad} 名球员对现状不满`, s: "谈一谈，答应多给机会可以留住人", btn: "去约谈", attr: `data-tab="squad:8"` });
  }
  return out;
}
function hmTodoHtml(list) {
  if (!list.length) { const n = S.next, opp = n ? (n.home === me() ? n.away : n.home) : null;
    return `<div class="todo-empty">${svg("check", 2.2)}<b>本周暂无必须处理的事</b><small>${n ? "可以看看对手，或者直接推进到下一场" : "一切就绪"}</small>
      <div>${opp ? `<button class="btn" data-team="${opp}">对手阵容</button>` : ""}${n ? `<button class="btn pri" data-act="kickoff">${isMatchDay() ? "开始比赛" : "继续"}</button>` : ""}</div></div>`; }
  return list.map((x) => `<div class="todo" style="--k:${x.col}"><span class="ico">${svg(x.ic, 2)}</span><div><b>${esc(x.t)}</b><small>${esc(x.s)}</small></div><button class="btn sm pri" ${x.attr}>${esc(x.btn)}</button></div>`).join("");
}
// 主页右列面板（待办 / 通知 / 联赛排行 / 数据榜）。单独成函数：切标签时只替换这一块，不重画整个主页，也就不会重播主页动画。
async function hmSidePanel() {
  const [inbox, todos] = await Promise.all([biz("inbox"), hmTodos().catch(() => [])]);
  const hasIn = false;      // 2026-11-17 UI 评估第三档：右列不再放“通知”页签（顶栏铃铛与 主页·通知 已有，三处重复）；待办底部“全部通知 ›”直达
  if (hmSide === "inbox") hmSide = "todo";
  const un = hasIn ? inbox.items.filter((m) => m.unread).length : 0;
  let body, more;
  if (hmSide === "todo") {
    const fresh = inbox && !inbox.demo ? inbox.items.filter((m) => m.unread).slice(0, 3) : [];      // E491：待办下面接没看的通知，右列不再空一大块
    body = hmTodoHtml(todos) + (fresh.length ? `<div class="hm-sub">没看的通知</div>${fresh.map((m) => ibxRow(m, false, true)).join("")}` : ""); more = ["全部通知 ›", "home:1"];
  } else if (hmSide === "inbox") {
    body = inbox.items.slice(0, 6).map((m) => ibxRow(m, false, m.unread)).join(""); more = ["全部通知 ›", "home:1"];
  } else if (hmSide === "table") {
    const tb = S.table || [];
    body = `<table class="mini hm-rank"><thead><tr><th>#</th><th>球队</th><th class="n">赛</th><th class="n">净</th><th class="n">分</th></tr></thead><tbody>${tb.map((x) => `<tr class="go-row${x.team === me() ? " me" : ""}" data-team="${x.team}"><td class="muted">${x.position}</td><td class="name"><span class="tn">${crest(x.team, "sm")}<span>${esc(tname(x.team))}</span></span></td><td class="n muted">${x.played}</td><td class="n muted">${x.gd > 0 ? "+" : ""}${x.gd}</td><td class="n"><span class="num">${x.points}</span></td></tr>`).join("")}</tbody></table>`; more = ["完整积分榜 ›", "season:0"];
  } else {
    const d = await biz("stats");
    const part = (title, rows, unit) => `<div class="ibg">${title}</div><table class="mini"><tbody>${(rows || []).slice(0, 5).map((r, i) => { const tid = r.team == null ? me() : r.team;
      return `<tr class="${tid === me() ? "me" : ""}"><td class="muted" style="width:20px">${i + 1}</td><td class="name"><span class="tn">${crest(tid, "sm")}${pface(r)}<b>${esc(r.name)}</b></span></td><td class="n"><span class="num">${r.n}</span> <span class="muted fs-s">${unit}</span></td></tr>`; }).join("")}</tbody></table>`;
    body = d ? part("射手榜", d.scorers, "球") + part("助攻榜", d.assisters, "次") : `<div class="empty-note">赛季数据榜上线后显示</div>`; more = ["完整数据榜 ›", "season:4"];
  }
  const tabBtn = (k, label, icon, extra = "") => `<button class="hm-tab${hmSide === k ? " on" : ""}" data-hms="${k}" title="${label}" aria-label="${label}">${svg(icon, 1.8)}${extra}</button>`;
  const side = `<div class="card hm-in${hmSide === "inbox" ? " inbox" : ""}" style="--i:1"><div class="hm-tabs">${tabBtn("todo", "经理待办", "check", todos.length ? `<b class="hm-n">${Math.min(todos.length, 9)}</b>` : "")}${hasIn ? tabBtn("inbox", "通知", "bell", un ? `<b class="hm-n">${un}</b>` : "") : ""}${tabBtn("table", "联赛排行", "rank")}${tabBtn("stats", "赛季数据榜", "ball")}</div>
    <div class="cb scroll">${body}</div><div class="hm-bot">${hmSide === "inbox" ? `<button class="hm-read" data-ibread title="全部已读" aria-label="全部已读"${un ? "" : " disabled"}>${svg("readall", 1.9)}</button>` : ""}<button class="hm-more" data-tab="${more[1]}">${more[0]}</button></div></div>`;
  return side;
}
async function hmSwap() {
  const old = $(".hm-in"); if (!old) { quietDraw = true; return draw(); }
  const tmp = document.createElement("div"); tmp.innerHTML = (await hmSidePanel()).trim();
  const n = tmp.firstElementChild; n.style.animation = "none";
  old.replaceWith(n); bindPage(n); refreshBadges();
}
async function viewHome() {
  const c = S.career, n = S.next, r = row(me()) || {};
  const [club, inbox, hl, tm, st, sq] = await Promise.all([biz("club"), biz("inbox"), api("/api/health").catch(() => null), team(me()).catch(() => null), biz("stats").catch(() => null), biz("squad").catch(() => null)]);
  const di = dayInfo();
  // 赛程条：下一场之后的 3 场（队徽 + 主/客 + 日期）
  const dOf = (f) => { const x = (S.schedule || []).find((y) => y.id === f.id || y.round === f.round); return x && x.date ? parseD(x.date) : null; };
  const sch = (S.upcoming || []).slice(euroFirst() ? 0 : 1, euroFirst() ? 3 : 4).map((f) => { const opp = f.home === me() ? f.away : f.home, d = dOf(f);
    return `<span class="sc" data-team="${opp}" title="第 ${f.round} 轮 · ${esc(tname(opp))}">${crest(opp, "sm")}<i>${f.home === me() ? "主" : "客"}</i>${d ? `<em>${d.getMonth() + 1}/${d.getDate()}</em>` : ""}</span>`; }).join("");
  // 伤停 / 疲劳条：优先用宿主 /api/health；没有就用经营层示例数据里的伤情
  const squadAll = tm ? [...tm.squad, ...tm.reserve] : [], nameOf = (pid) => (squadAll.find((p) => String(p.pid) === String(pid)) || {}).name || "球员";
  let hurt = [];
  if (hl && Array.isArray(hl.players)) hurt = hl.players.filter((p) => p.injury || (p.fatigue || 0) >= 60).map((p) => ({ pid: p.pid, inj: !!p.injury, fat: p.fatigue || 0 }));
  else if (sq && sq.players) hurt = Object.entries(sq.players).filter(([, v]) => v.injury).map(([pid]) => ({ pid, inj: true, fat: 0 }));
  hurt.sort((a, b) => (b.inj - a.inj) || (b.fat - a.fat));
  const injN = hurt.filter((h) => h.inj).length, fatN = hurt.length - injN;
  const hurtHtml = hurt.length ? `${injN ? `<span class="hb inj" title="伤停 ${injN} 人">${svg("med", 2.6)}<b>${injN}</b></span>` : ""}${fatN ? `<span class="hb fat" title="疲劳 ${fatN} 人">${svg("bolt", 2.2)}<b>${fatN}</b></span>` : ""}<span class="hps">${hurt.slice(0, 3).map((h) => `<span class="hp${h.inj ? " inj" : ""}" data-player="${h.pid}" title="${esc(nameOf(h.pid))} · ${h.inj ? "伤停" : `疲劳 ${h.fat}`}">${pface(squadAll.find((p) => String(p.pid) === String(h.pid)) || { pid: h.pid })}</span>`).join("")}${hurt.length > 3 ? `<b class="hmore">+${hurt.length - 3}</b>` : ""}</span>` : `<span class="hb ok" title="全员健康">${svg("check", 2.6)}<b>健康</b></span>`;
  const schBox = `<div class="hm-t sch"><div class="hm-sch" title="之后的赛程">${svg("cal", 1.8)}${sch || `<span class="muted fs-s">之后没有比赛</span>`}</div></div>`, injBox = `<button class="hm-t inj" data-tab="squad:4" title="伤停 / 疲劳"><div class="hm-inj">${hurtHtml}</div></button>`;
  let banner;
  if (euroFirst()) {                                  // E341：下一场是欧战：同一块横幅，赛事名 + 主/客/中立场 + 日期；没有联赛的排名和胜平负
    const e = CAL.europe, today = euroToday(), isHome = !e.neutral && e.home, hm = e.neutral || e.home;
    await euTeamsAll();
    const side = (tid, away) => `<div class="hm-side${away ? " a" : ""}${tid === me() ? " me" : ""}" data-team="${tid}">${crest(tid, "lg")}<div><b>${esc(tname(tid))}</b><small>实力 ${T(tid).strength || "—"}</small></div></div>`;
    const goTxt = today ? "开始比赛" : "继续", goAct = today || n ? "kickoff" : "offgo";
    banner = `<div class="card hm-next eu ${euCls(e)}" style="--i:0;--hc:${tcolor(hm ? me() : e.opponent)};--ac:${tcolor(hm ? e.opponent : me())}">
      <div class="hm-hd">${euLogo(e) ? `<i class="eulg">${euLogo(e)}</i>` : svg("season", 1.8)}<b>${esc(e.label)}</b></div>
      <div class="hm-vs">${side(hm ? me() : e.opponent, false)}<div class="hm-mid"><b>${dateTxt(parseD(e.date))}</b><small>${e.neutral ? "中立场" : isHome ? "主场" : "客场"}</small><em class="${today ? "now" : ""}">${today ? "今天比赛" : `还有 ${e.days} 天`}</em></div>${side(hm ? e.opponent : me(), true)}</div>
      <div class="hm-foot"><div class="odds"></div><button class="btn" data-team="${e.opponent}">对手阵容</button><button class="btn pri" data-act="${goAct}">${goTxt}</button></div></div>`;
  } else if (n) {
    const opp = n.home === me() ? n.away : n.home, home = n.home === me(), o = n.odds || [0, 0, 0], fav = o.indexOf(Math.max(...o));
    const side = (tid, away) => { const rr = row(tid) || {}; return `<div class="hm-side${away ? " a" : ""}${tid === me() ? " me" : ""}" data-team="${tid}">${crest(tid, "lg")}<div><b>${esc(tname(tid))}</b><small>实力 ${T(tid).strength || "—"}</small><span class="hm-rk"><em class="rkc" title="联赛排名">${rr.position || "—"}</em>${formDots(rr.form)}</span></div></div>`; };
    banner = `<div class="card hm-next" style="--i:0;--hc:${tcolor(n.home)};--ac:${tcolor(n.away)}">
      <div class="hm-hd">${lgLogo() || svg("cal")}<b>第 ${n.round} 轮</b>${CAL && CAL.phase === "preseason" ? `<span class="hm-pre" title="7 月 1 日到首轮前：转会、续约、登记">季前期</span>` : ""}</div>
      <div class="hm-vs">${side(n.home, false)}<div class="hm-mid">${di ? `<b>${dateTxt(di.nd)}</b>` : ""}<small>${home ? "主场" : "客场"}</small>${di ? `<em class="${di.matchDay ? "now" : ""}">${di.matchDay ? "今天比赛" : `还有 ${di.left} 天`}</em>` : ""}</div>${side(n.away, true)}</div>
      <div class="hm-foot"><div class="odds">${(EN ? ["1", "X", "2"] : ["主胜", "平", "客胜"]).map((l, i) => `<div class="${i === fav ? "fav" : ""}">${l}<span class="num">${Math.round(o[i] * 100)}%</span>${bar(o[i] * 100, i === fav ? "#fff" : "#ffffff80")}</div>`).join("")}</div>
        <button class="btn" data-brief title="对手、我方风险、一项建议（对手阵容在简报里）">赛前简报</button><button class="btn pri" data-act="kickoff">${isMatchDay() ? "开始比赛" : "继续"}</button></div></div>`;
  } else {
    // M5-D-c：休赛期写今天与到 6/30 还有几天，可“过一天/继续”；到了 6/30 主按钮变“进入新赛季”（同样先打开赛季总结确认）
    const off = c.finished && offWalk(), end = c.finished && seasonEnd();
    const left = CAL ? Math.max(0, Math.round((new Date(+CAL.date.slice(0, 4), 5, 30) - parseD(CAL.date)) / 864e5)) : 0;
    const when = c.finished && CAL ? `<em class="hm-off"><span>${dateTxt(parseD(CAL.date))}</span> · <span>${end ? "赛季最后一天，明天 7 月 1 日新赛季开始" : `休赛期还有 ${left} 天`}</span></em>` : "";
    banner = `<div class="card hm-next done" style="--i:0;--hc:${tcolor(me())};--ac:${tcolor(me())}">
      <div class="ch">${c.finished ? "赛季已结束" : "暂无比赛"}</div>
      <div class="hm-vs one"><div class="hm-side me" data-team="${me()}">${crest(me(), "xl")}<div><b>${esc(tname(me()))}</b><small>${lgLogo()}${esc(c.league_name)} · 最终第 ${r.position || "—"} 名 · ${r.points ?? 0} 分</small>${form(r.form)}${when}</div></div></div>
      <div class="hm-foot">${c.finished ? `<button class="btn${off ? "" : " pri"}" data-act="review">${svg("season", 2)} ${end ? "进入新赛季" : "赛季总结"}</button>${off ? `<button class="btn pri" data-act="offgo">继续</button>` : ""}` : ""}</div></div>`;
  }
  // 6 个指标：无边框，每格 = 圆环（环内是图标）+ 数值；状态用环的填充表示，不再用条形和文字标签（名称放在 title 里）
  const lm = lastMine(), tiles = [], pl = r.played || 0, nTeams = (S.table || []).length || 20;
  const ringT = (cls, label, icon, pct, color, big, small, attrs = "", inner = "") => `<${attrs ? "button" : "div"} class="hm-t ${cls}" title="${esc(label)}" aria-label="${esc(label)}" ${attrs}><span class="ring" style="--v:${Math.max(0, Math.min(100, pct))};--c:${color}">${inner || svg(icon, 1.8)}</span><span class="hm-v">${big}${small ? `<small>${small}</small>` : ""}</span></${attrs ? "button" : "div"}>`;
  if (lm) { const rs = resultOf(lm), opp = lm.home === me() ? lm.away : lm.home, col = `var(--${rs === "W" ? "win" : rs === "L" ? "loss" : "draw"})`;
    tiles.push(ringT("last", `上一场 · 第 ${lm.round} 轮 · 点开看战报`, "", 100, col, `<span class="num">${lm.result.home_goals} : ${lm.result.away_goals}</span>`, `<i class="res ${rs}">${RES[rs]}</i>`, `data-fx="${lm.id}" data-sound="page"`, crest(opp, "sm")));
  } else tiles.push(ringT("last", "上一场", "ball", 0, "var(--ink3)", `<span class="num muted">—</span>`, "", ""));
  // 队内最佳射手（数据榜里我队的第一名）
  const top = st && st.scorers ? st.scorers.find((x) => (x.team == null ? me() : x.team) === me()) : null;
  const scorerTile = top ? `<button class="hm-t" data-player="${esc(top.pid || "")}" title="队内最佳射手 · ${esc(top.name)}"><span class="ring" style="--v:100;--c:var(--gold)">${pface(top)}</span><span class="hm-v"><span class="num">${top.n}</span>${svg("ball", 2)}<small>${esc(short(top.name))}</small></span></button>` : null;
  if (club) {
    const b = club.board || {}, net = club.season_net;
    // 短标签（体验评审 U05）：触摸没有悬停，圆环下补两个字的名称；完整名称仍在 title / aria-label
    const fitTxt = club.fitness >= 80 ? "体能" : club.fitness >= 65 ? "体能·留意" : "体能·轮换";
    tiles.push(ringT("", "平均体能", "bolt", club.fitness, "var(--blue)", `<span class="num" data-k="hm-fit" data-to="${club.fitness}">${club.fitness}%</span>`, fitTxt, `data-tab="squad:4" data-lbl`),
      ...(scorerTile ? [scorerTile] : [ringT("", "进球 / 失球", "ball", pl ? (r.gf || 0) / Math.max(1, (r.gf || 0) + (r.ga || 0)) * 100 : 0, "var(--win)", `<span class="num">${r.gf || 0} : ${r.ga || 0}</span>`, "进失球", "")]),
      ringT("", "球队士气", "smile", club.morale, "var(--win)", `<span class="num" data-k="hm-mor" data-to="${club.morale}">${club.morale}</span>`, "士气", `data-tab="squad:2" data-lbl`),
      ringT("", "董事会信任", "shield", b.trust, "var(--draw)", `<span class="num" data-k="hm-trust" data-to="${b.trust}">${b.trust}</span>`, "信任", `data-tab="home:3" data-lbl`),
      ringT("net", "本季收支", "coin", 100, net >= 0 ? "var(--win)" : "var(--loss)", `<span class="num ${net >= 0 ? "up" : "dn"}" data-k="hm-net" data-to="${net}">${net >= 0 ? "+" : "-"}${money(Math.abs(net))}</span>`, "收支", `data-tab="finance:0" data-lbl`));
  } else {
    tiles.push(ringT("", "进球 / 失球", "ball", pl ? (r.gf || 0) / Math.max(1, (r.gf || 0) + (r.ga || 0)) * 100 : 0, "var(--win)", `<span class="num">${r.gf || 0} : ${r.ga || 0}</span>`, "", ""));
    for (const f of (S.upcoming || []).slice(1, 4)) { const opp = f.home === me() ? f.away : f.home;
      tiles.push(ringT("", `第 ${f.round} 轮 · ${tname(opp)}`, "", 100, "var(--ink3)", `<span class="num">${f.home === me() ? "主" : "客"}</span>`, `第 ${f.round} 轮`, `data-team="${opp}"`, crest(opp, "sm"))); }
    while (tiles.length < 6) tiles.push(`<div class="hm-t"><span class="ring" style="--v:0"></span><span class="hm-v"><span class="num muted">—</span></span></div>`);
  }  if (club && tiles.length === 6) { const c0 = tiles.slice(); tiles.length = 0; [0, 3, 5, 1, 4, 2].forEach((i) => tiles.push(c0[i])); }   // 排成：上一场 士气 收支 / 体能 信任 射手
  const side = await hmSidePanel();
  return `<div class="view v-home2"><div class="hm-left">${banner}<div class="hm-tiles" style="--i:2">${tiles.join("")}${schBox}${injBox}</div></div>${side}</div>`;
}
/* ================= 球队 ================= */
// 同一队的并发请求共用一个 promise（主页一次会有多份示例数据同时要阵容）；失败不缓存
function team(tid, force) {
  if (!teamCache[tid] || force) teamCache[tid] = api(`/api/team/${tid}`).catch((e) => { delete teamCache[tid]; throw e; });
  return teamCache[tid];
}
// 阵型站位：按登记位置分线（门将/后卫/后腰/中场/前腰/前锋），同一线内左→右（屏幕上→下）均分。只表示球员的登记位置，不是比赛里的阵型。
const LINE = { GK: [0, 7], CB: [1, 23], LB: [1, 23], RB: [1, 23], DMF: [2, 39], CMF: [3, 53], LMF: [3, 53], RMF: [3, 53], AMF: [4, 68], LWF: [5, 86], RWF: [5, 86], SS: [5, 80], CF: [5, 86] };
const short = (n) => { const s = String(n || "").trim().split(/\s+/); return s.length > 1 && /^[\x00-ɏ]+$/.test(n) ? s[s.length - 1] : n; };
const SIDE = (p) => p[0] === "L" ? 0 : p[0] === "R" ? 2 : 1;
function layout(starters) {
  const lines = {};
  starters.forEach((p) => { const k = (LINE[p.position] || [3, 50])[0]; (lines[k] = lines[k] || []).push(p); });
  const out = [];
  for (const k of Object.keys(lines)) {
    const ps = lines[k].sort((a, b) => SIDE(a.position) - SIDE(b.position)), n = ps.length;
    ps.forEach((p, i) => out.push({ p, x: (LINE[p.position] || [3, 50])[1], y: n === 1 ? 50 : 16 + (68 * i) / (n - 1) }));
  }
  return out;
}
// 阵容页 = 战术板（2026-11-13）。阵型和谁踢哪个位置来自存档（GET /api/formation：站位坐标 + 槽位 → 球员），不再只按登记位置猜。
// 直接按住球员拖到另一名（首发或替补）身上松手互换位置（轻点仍是看详情），右上角下拉可换 23 个原生阵型；写存档，下一场比赛开始前宿主会把新阵容刷给游戏。
// 读不到 /api/formation（预览没有存档、旧宿主）就退回按登记位置排布、只读。
let simSequence = 0;
const simRequests = new Map();
function simDone(id, raw) {
  const resolve = simRequests.get(id); if (!resolve) return;
  simRequests.delete(id);
  try {
    const result = JSON.parse(raw);
    if (!result || (!result.ok && !result.reason) || result.reason === "exception") {
      resolve({ error: "数据暂时不可用", reason: "result-unknown" });
    } else resolve(result);
  } catch (e) { resolve({ error: "数据暂时不可用", reason: "result-unknown" }); }
}
async function post(path, body) {
  const h = host();
  if (path === "/api/sim" && h && h.simulateAsync) {
    const id = `sim-${Date.now()}-${++simSequence}`;
    return new Promise((resolve) => {
      simRequests.set(id, resolve);
      try {
        if (!h.simulateAsync(id)) { simRequests.delete(id); resolve({ error: "正在模拟比赛", reason: "busy" }); }
      } catch (e) {
        simRequests.delete(id); resolve({ error: "数据暂时不可用", reason: "result-unknown" });
      }
    }); // no timeout/retry: a delayed result must never simulate the next fixture
  }
  if (h && h.act) { try { return JSON.parse(h.act(path, JSON.stringify(body || {}))); } catch (e) { return { error: "数据暂时不可用", reason: "exception" }; } }
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
  return r.json().catch(() => ({}));
}
const FM_ERR = { busy: "正在进入比赛，稍后再调整", formation: "这个调整不行", "no-ml-profile": "还没有大师联赛存档" };
async function fmApply(path, body, done) {
  const r = await post(path, body);
  // 2026-11-18（用户：“现在这个自由摆位是用不了吗”）：宿主不认识这个操作时回 200 + {}（旧版本宿主 / 没重启的预览服务器），
  // 以前当成功、静悄悄弹回原位；成功一定带新的站位（spots），空回复按“这个版本不支持”提示。
  if (r && !r.error && !Array.isArray(r.spots) && !Object.keys(r).length) { toast("当前版本还不支持这个操作，请更新到最新版本后再试"); quietDraw = true; return draw(); }
  if (!r || r.error) { toast(r && /[一-龥]/.test(r.error || "") ? r.error : FM_ERR[r && r.reason] || (r && r.error) || "调整失败"); quietDraw = true; return draw(); }
  luDrop(); try { await team(me(), true); } catch (e) { /* 下次进页面会重取 */ }
  sound("ok"); quietDraw = true; draw();
}
// 拖动换位：按住球场上的球员（替补列表按住头像）拖到另一名球员上松手 = 互换位置。拖动中只动一个跟手的影子，不重画页面。
// 2026-11-15 用户：“做成拖动头像就可以拖动，而不是那个竖着的点”——替补行去掉 ⠿ 把手列，头像就是抓手；行的其它地方照常滑动列表 / 点开详情。
// 2026-11-18：预备队行（data-fmr = 卡 id）也能拖——拖到场上 / 替补球员身上 = 用这名预备队员换下他（/api/formation/substitute）；
// 反过来把场上 / 替补拖到预备队员身上也是同一个换人。预备队员之间不能互拖。
function fmDragBind(root) {
  $$("[data-fm], [data-fmr]", root).forEach((el) => {
    const grip = el.tagName === "TR" ? $(".pf", el) : el;          // 替补行只抓头像：列表本身还要能用手指滑动
    if (!grip) return;
    grip.addEventListener("dragstart", (e) => e.preventDefault());
    grip.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      e.preventDefault();                                   // 不让浏览器开始拖图片 / 选文字
      if (fmFree && el.dataset.spot != null) return fmFreeDrag(e, el);   // 自由摆位模式：球场上的球员拖动 = 改站位坐标，不是互换
      const res = el.dataset.fmr != null, slot = res ? null : +el.dataset.fm, x0 = e.clientX, y0 = e.clientY; let ghost = null, over = null;
      const okTarget = (tg) => tg && tg !== el && (tg.dataset.fmr != null ? !res : !(slot != null && +tg.dataset.fm === slot));
      const move = (ev) => {
        if (!ghost) {
          if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 7) return;
          if (el.tagName === "TR") { ghost = document.createElement("div"); ghost.className = "fm-ghost"; ghost.innerHTML = ($(".pf", el) || el).outerHTML; }
          else { ghost = el.cloneNode(true); ghost.classList.remove("drag", "drop"); ghost.classList.add("fm-ghost"); ghost.style.left = "0"; ghost.style.top = "0"; }
          document.body.appendChild(ghost); el.classList.add("drag"); sound("cursor");
        }
        ghost.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px) translate(-50%, -50%)`;
        const t = document.elementFromPoint(ev.clientX, ev.clientY), tg = t && t.closest ? t.closest("[data-fm], [data-fmr]") : null, ns = okTarget(tg) ? tg : null;
        if (over !== ns) { if (over) over.classList.remove("drop"); if (ns) ns.classList.add("drop"); over = ns; }
      };
      const end = () => {
        window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end);
        const moved = !!ghost, target = over;
        if (ghost) ghost.remove(); el.classList.remove("drag"); if (over) over.classList.remove("drop");
        if (moved) {                                          // 拖动结束后浏览器还会补一个 click：吞掉，免得弹出球员详情
          const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
          window.addEventListener("click", stop, { capture: true, once: true }); setTimeout(() => window.removeEventListener("click", stop, true), 120);
        }
        if (!moved || !target) return;
        if (res) fmApply("/api/formation/substitute", { slot: +target.dataset.fm, card: el.dataset.fmr }, "已换入");
        else if (target.dataset.fmr != null) fmApply("/api/formation/substitute", { slot, card: target.dataset.fmr }, "已换入");
        else fmSwap(slot, +target.dataset.fm);
      };
      window.addEventListener("pointermove", move); window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end);
    });
  });
}
// 自由摆位（2026-11-17）：球场左上角“自由摆位”打开后，拖球场上的球员就是改他的站位坐标（角色不变），松手保存；关掉后拖动仍是互换。
// 屏幕 % → 游戏坐标是 fmPct 的反函数，并限制在原生阵型用到的范围内（纵深 3..43、横向 12..92），球员拖不出球场。
let fmFree = false;
const FM_X = [8, 43], FM_Y = [12, 92];                    // 场上球员不进小禁区（原生后卫最深 11）；门将不能动
const FM_BACK = 17, FM_MID = 36;                           // 纵深分区：≤17 后卫线、18..36 中场、更前为锋线（原生后卫 11..15、中场 19..34、锋线 39 起）
function fmZones(xs) { return [xs.filter((x) => x <= FM_BACK).length, xs.filter((x) => x > FM_BACK && x <= FM_MID).length]; }
// 后卫线、中场各至少两人；已经不足的只要不更糟就允许（便于修回来）。与服务端 iml_formation.set_spot 一致。
function fmLineErr(spot, nx) {
  const sp = ((lastFm && lastFm.spots) || []).filter((s) => s.role !== "GK");
  const b = fmZones(sp.map((s) => s.x)), a = fmZones(sp.map((s) => s.spot === spot ? nx : s.x));
  if (a[0] < 2 && a[0] < b[0]) return "后卫线最少要有两个人";
  if (a[1] < 2 && a[1] < b[1]) return "中场最少要有两个人";
  return "";
}
const fmGame = (px, py) => ({
  x: Math.max(FM_X[0], Math.min(FM_X[1], Math.round(52 - py / 100 * 54))),
  y: Math.max(FM_Y[0], Math.min(FM_Y[1], Math.round((px / 100 - .5) * 107.4 + 52))),
});
function fmFreeDrag(e, el) {
  const field = el.closest(".pf-field"); if (!field) return;
  const x0 = e.clientX, y0 = e.clientY, spot = +el.dataset.spot; let moved = false, g = null;
  const me0 = ((lastFm && lastFm.spots) || []).find((s) => s.spot === spot);
  if (me0 && me0.role === "GK") {                                // 门将的位置不能动：拖一下只提示，不改任何东西
    const tip = () => { window.removeEventListener("pointerup", tip); toast("门将的位置不能移动"); };
    window.addEventListener("pointerup", tip); return;
  }
  const move = (ev) => {
    if (!moved) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 7) return; moved = true; el.classList.add("mv"); sound("cursor"); }
    const r = field.getBoundingClientRect();
    g = fmGame((ev.clientX - r.left) / r.width * 100, (ev.clientY - r.top) / r.height * 100);
    const q = fmPct({ x: g.x, y: g.y });                          // 吸回合法范围内再显示，所见即所存
    el.style.left = q.x + "%"; el.style.top = q.y + "%";
  };
  const end = () => {
    window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end);
    el.classList.remove("mv");
    if (!moved) return;
    const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
    window.addEventListener("click", stop, { capture: true, once: true }); setTimeout(() => window.removeEventListener("click", stop, true), 120);
    const err = g ? fmLineErr(spot, g.x) : "";
    if (err) { toast(err); sound("ng"); quietDraw = true; return draw(); }     // 不合规：弹回原位
    if (g) fmApply("/api/formation/spot", { spot, x: g.x, y: g.y }, "站位已改，下一场比赛起生效");
  };
  window.addEventListener("pointermove", move); window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end);
}
// 还原预设：摆位会连带改位置（角色），所以回到“自定义之前的原生阵型”——宿主在 base 里记着；当前正是某个原生阵型就还原它自己。
function fmRestore() {
  const fm = lastFm; if (!fm) return;
  const idx = fm.preset != null ? fm.preset : fm.base;
  if (idx == null) return toast("找不到之前的预设阵型，请点阵型按钮重新选择");
  fmApply("/api/formation/preset", { index: idx }, "已还原预设站位，下一场比赛起生效");
}
function fmSwap(a, b) {
  const bench = (s) => { const r = document.querySelector(`tr[data-fm="${s}"]`); return !!r; };
  if (bench(a) && bench(b)) return toast("两名替补互换不会改变场上");
  fmApply("/api/formation/swap", { a, b }, "已互换，下一场比赛起生效");
}
// 阵型选择（2026-11-13）：点阵容页右上角的阵型按钮弹出窗口，每个阵型一张带站位示意图的卡片，点一张就换。
// 示意图优先用宿主给的原生站位（presets[i].spots：{role,x,y}，x 3..43 纵深、y 12..92 横向）；旧宿主没给就按名字里的数字（4-2-3-1）分线画。
let lastFm = null;
const FM_GRP = { GK: "g", CB: "d", LB: "d", RB: "d", DMF: "m", CMF: "m", LMF: "m", RMF: "m", AMF: "m", LWF: "f", RWF: "f", SS: "f", CF: "f" };
// 游戏站位坐标 → 屏幕（2026-11-15 真机校准，outputs/runs/20261115-ML-formation-calib/CALIB.md）：
// 原生战术页把阵型画在“竖着的本方半场”里——底边本方球门线、顶边中线（中圈圆心在顶边），横竖等比约 22px/米。
// 用主存档一套手调阵容的 11 个原始坐标对照卡片中心：横向 52 = 中线、两条边线 ≈ −1.7 / 105.7（每单位 0.63 米）；
// 纵深本方球门线 ≈ −2、中线 ≈ 52（每单位 1.08 米）。所以中锋 43 站在中圈下方、门将 3 贴着小禁区——与游戏一致。
// 返回 x = 距左边线 %，y = 距顶边（中线）%；阵容页大球场和阵型缩略图共用。
const PW = 68, PH = 58;                                    // 画出来的半场：宽 68 米 × 长 58 米（游戏图的实测长宽比）
const fmPct = (s) => ({ x: Math.max(0, Math.min(100, ((s.y - 52) / 107.4 + .5) * 100)), y: Math.max(0, Math.min(100, (52 - s.x) / 54 * 100)) });
// 半场球场线（单位：米）：禁区 40.32×16.5、小禁区 18.32×5.5、点球点 11、中圈/罚球弧半径 9.15、球门 7.32
function pitchLines(cls) {
  const c = PW / 2, g = PH, box = (w, d) => `<path d="M${c - w / 2} ${g}V${g - d}H${c + w / 2}V${g}"/>`;
  const dx = Math.sqrt(9.15 ** 2 - 5.5 ** 2);
  return `<g class="${cls}"><rect x="0" y="0" width="${PW}" height="${PH}"/>`
    + `<path d="M${c - 9.15} 0A9.15 9.15 0 0 0 ${c + 9.15} 0"/><circle cx="${c}" cy="0" r=".5" class="dot"/>`
    + box(40.32, 16.5) + box(18.32, 5.5) + `<circle cx="${c}" cy="${g - 11}" r=".5" class="dot"/>`
    + `<path d="M${(c - dx).toFixed(2)} ${g - 16.5}A9.15 9.15 0 0 1 ${(c + dx).toFixed(2)} ${g - 16.5}"/>`
    + `<path d="M${c - 3.66} ${g}V${g + 1.8}H${c + 3.66}V${g}" class="goal"/></g>`;
}
function fmDots(p) {
  if (Array.isArray(p.spots) && p.spots.length) return p.spots.map((s) => { const q = fmPct(s); return { x: q.x / 100, y: q.y / 100, g: FM_GRP[s.role] || "m" }; });
  const ln = String(p.name || "").replace(/（.*?）/g, "").split("-").map(Number).filter((n) => n > 0), out = [{ x: .5, y: .9, g: "g" }];
  ln.forEach((n, i) => { for (let k = 0; k < n; k++) out.push({ y: .72 - i / Math.max(1, ln.length - 1) * .56, x: n === 1 ? .5 : .14 + .72 * k / (n - 1), g: i === 0 ? "d" : i === ln.length - 1 ? "f" : "m" }); });
  return out;
}
function fmDiagram(p, cls = "") {
  const dots = fmDots(p).map((d) => `<circle cx="${(d.x * PW).toFixed(1)}" cy="${(d.y * PH).toFixed(1)}" r="3" class="fd-${d.g}"/>`).join("");
  return `<svg class="fm-dia ${cls}" viewBox="-3 -3 ${PW + 6} ${PH + 6}" aria-hidden="true">${pitchLines("fd-line")}${dots}</svg>`;
}
function fmPicker() {
  const fm = lastFm; if (!fm || !$(".main")) return;
  $$(".fm-pop").forEach((e) => e.remove());
  const pop = document.createElement("div"); pop.className = "fm-pop";
  pop.innerHTML = `<div class="fm-box" role="dialog" aria-label="选择阵型"><div class="fm-head"><b>选择阵型</b><span>当前：${esc(fm.name)} · 下一场比赛起生效</span><button class="fm-x" aria-label="关闭">×</button></div>
    <div class="fm-grid scroll">${fm.presets.map((x) => `<button class="fm-card${x.index === fm.preset ? " on" : ""}" data-pidx="${x.index}">${fmDiagram(x)}<b>${esc(x.name)}</b>${x.index === fm.preset ? "<i>当前</i>" : ""}</button>`).join("")}</div>
    <div class="fm-key"><u class="fd-g"></u>门将<u class="fd-d"></u>后卫<u class="fd-m"></u>中场<u class="fd-f"></u>前锋</div></div>`;
  const esc2 = (e) => { if (e.key === "Escape") close(); }, close = () => { document.removeEventListener("keydown", esc2); pop.remove(); };
  pop.addEventListener("click", (e) => { if (e.target === pop || e.target.closest(".fm-x")) return close();
    const c = e.target.closest(".fm-card"); if (!c) return; close();
    if (+c.dataset.pidx === fm.preset) return; fmApply("/api/formation/preset", { index: +c.dataset.pidx }, "已换阵型，下一场比赛起生效"); });
  document.addEventListener("keydown", esc2); $(".main").appendChild(pop);
}
// 对手难度（2026-11-13 用户：“对手难度是实时下发的吗？可以在菜单里面加一个难度选项”）：放在左下角“设置”页里（见 openSettings），不放阵容页。
// 每次开赛游戏都会向服务端要一次对手，回包里的 cpu_level 就是这场的难度；默认（自动）跟随游戏里“AI 对战”的段位（新存档是最低档），
// 手选后固定用选的档，下一场开赛起生效；已经开球的比赛不变。7 档为游戏原生档位（引擎怎么用它不在我们控制内）。
// 档位名按游戏原生（eFootball 的 CPU 难度七档）：VERYEASY 新手 / EASY 业余 / NORMAL 普通 / HARD 职业 / VERYHARD 顶尖球员 / HARDEST 超级巨星 / LEGEND 传奇。
// “顶尖球员 / 超级巨星 / 传奇 / 职业”来自项目 E103/E120 对游戏界面的记录；最低三档按用户确认：新手 / 业余 / 普通。
const DF = { VERYEASY: ["新手"], EASY: ["业余"], NORMAL: ["普通"], HARD: ["职业"], VERYHARD: ["顶尖球员"], HARDEST: ["超级巨星"], LEGEND: ["传奇"] };
const dfName = (k) => (DF[k] || [k])[0];
const dfBars = (k) => { const n = Math.max(0, Object.keys(DF).indexOf(k)) + 1; return `<svg class="df-bars" viewBox="0 0 28 16" aria-hidden="true">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${i * 4}" y="${15 - 2 - i * 2}" width="3" height="${2 + i * 2}" class="${i < n ? "on" : ""}"/>`).join("")}</svg>`; };
const dfLabel = (df) => df.level === "AUTO" ? `自动（${dfName(df.auto)}）` : dfName(df.level);
function dfRows(df) {
  const opts = [["AUTO", df.level === "AUTO" ? `自动（${dfName(df.auto)}）` : "自动"], ...df.levels.map((k) => [k, dfName(k)])];
  return opts.map(([k, n]) => `<button class="df-row${k === df.level ? " on" : ""}" data-df="${k}">${k === "AUTO" ? `<i class="df-auto">A</i>` : dfBars(k)}<b>${esc(n)}</b>${k === df.level ? `<span class="df-ck">${svg("check", 2.4)}</span>` : ""}</button>`).join("");
}
// 存档里的站位坐标坏了（全挤在同一点 / 缺失 / 不是数字）时，球员会全叠在球场中心。检测到就按“角色”从原生阵型里借坐标仅用于显示
// （选了阵型或换位后会写回正常坐标）：优先角色组成相同的阵型，其次 4-2-3-1。
function fmRepairSpots(fm) {
  const good = (a) => a.length >= 11 && a.every((s) => Number.isFinite(+s.x) && Number.isFinite(+s.y) && s.x !== null && s.y !== null)
    && new Set(a.map((s) => (+s.x) + "," + (+s.y))).size >= 8;
  if (good(fm.spots)) return fm;
  const sig = (a) => a.map((s) => s.role).sort().join(",");
  const ps = Array.isArray(fm.presets) ? fm.presets.filter((p) => p.spots && p.spots.length === fm.spots.length) : [];
  if (!ps.length) return fm;
  const pr = ps.find((p) => sig(p.spots) === sig(fm.spots)) || ps.find((p) => p.name === "4-2-3-1") || ps[0];
  const pool = pr.spots.map((s) => ({ ...s, used: false }));
  const spots = fm.spots.map((s) => {
    const hit = pool.find((q) => !q.used && q.role === s.role) || pool.find((q) => !q.used);
    hit.used = true;
    return { ...s, x: hit.x, y: hit.y };
  });
  return { ...fm, spots, repaired: true };
}
let lnSort = "ovr";                                       // 阵容页右侧替补 / 预备队表的排序：ovr 能力 / pos 位置
async function viewLineup() {
  const t = await team(me());
  let fm = null; try { fm = await api("/api/formation"); if (!fm || fm.error || !Array.isArray(fm.spots)) fm = null; } catch (e) { fm = null; }
  if (fm) fm = fmRepairSpots(fm);
  const lu = fm ? await biz("lineup").catch(() => null) : null;       // M6-F2 阵容助手（推荐 / 上一场 / 轮换）；取不到就不显示按钮
  const bySlot = new Map(t.squad.map((p) => [p.slot, p]));
  const starters = t.squad.filter((p) => p.starter), bench = t.squad.filter((p) => !p.starter);
  const avg = starters.length ? Math.round(starters.reduce((a, p) => a + (p.overall || 0), 0) / starters.length) : 0;
  // 站位坐标：和游戏战术页一样竖着画本方半场（球门在下、中线在上，左路在左），换算见 fmPct。
  // 读不到存档阵型时按登记位置分线：layout 的 x 7..86 / y 16..84 先折回游戏坐标（纵深 3..43、横向 12..92）再换算。
  const spots = fm ? fm.spots.map((s) => ({ p: bySlot.get(s.slot), ...fmPct(s), role: s.role, slot: s.slot, spot: s.spot })).filter((o) => o.p)
    : layout(starters).map((o) => ({ p: o.p, ...fmPct({ x: 3 + (o.x - 7) / 79 * 40, y: 12 + (o.y - 16) / 68 * 80 }), role: "", slot: o.p.slot }));
  const edit = !!fm;                       // 有存档阵型就一直可拖（轻点仍是看详情，拖动超过 7px 才算换位）
  const att = (p, slot, spot) => edit ? `data-player="${p.pid}" data-fm="${slot}"${spot != null ? ` data-spot="${spot}"` : ""}` : `data-player="${p.pid}"`;
  // 2026-11-13：球员小头像（游戏自带缩略图，宿主 /img/player/<pid>.png）；能力值缩成头像右下角小角标。读不到头像就退回原来的能力值方块。
  const toks = spots.map((o, i) => `<div class="tok face tg-${grp(o.role || o.p.position)}${edit ? " edit" : ""}"style="left:${o.x}%;top:${o.y}%;--d:${i}" title="${esc(o.p.name)}" ${att(o.p, o.slot, o.spot)}><i class="fc"><img src="/img/player/${encodeURIComponent(o.p.pid)}.png" alt="" draggable="false" onerror="this.closest('.tok').classList.remove('face')">${edit && o.role ? `<em class="rl${o.role !== o.p.position ? " off" : ""}">${esc(posLabel(o.role))}</em>` : ""}${ovr(o.p.overall)}</i><span>${esc(short(o.p.name))}</span></div>`).join("");
  // 2026-11-18 用户：“右边可以放一些预备队的球员，能直接选择预备队球员放进来…不要显示出场和进球，改为能力值排序和位置排序，显示士气和状态”：
  // 右侧一张表两段（替补 / 预备队），列＝位置 · 球员 · 能力 · 状态（本场 A~E，开赛前定）· 士气；点“位置”“能力”表头排序。
  // 预备队行：“换入”按钮（先给建议换下谁，同 58-lineup mkSubstitute），或按住头像拖到场上 / 替补球员身上直接换入；场上 / 替补拖到预备队员身上也一样。
  // 2026-11-29 用户：“阵容页的士气改成疲劳度，不用每次开赛前切去别的页看”——这一列改读 /api/health 的 fatigue（0 满状态 … 100 累透，越高越要换人）；士气仍在球员页 / 球员详情里
  const [hlx, frm] = await Promise.all([api("/api/health").catch(() => null), api("/api/form").catch(() => null)]);
  const fatMap = new Map(((hlx && Array.isArray(hlx.players)) ? hlx.players : []).map((r) => [String(r.pid), +r.fatigue || 0]));
  const fatOf = (p) => fatMap.has(String(p.pid)) ? fatMap.get(String(p.pid)) : null;
  const gradeOf = new Map(((frm && Array.isArray(frm.players)) ? frm.players : []).map((r) => [String(r.pid), r.grade]));
  const POS_ORDER = ["GK", "CB", "LB", "RB", "DMF", "CMF", "LMF", "RMF", "AMF", "LWF", "RWF", "SS", "CF"];
  const posIdx = (p) => { const i = POS_ORDER.indexOf(p.position); return i < 0 ? 99 : i; };
  // 用户追加：“状态和士气也可以排序吧”——状态 A→E（还没定的排后面），疲劳 高→低（最累的在前，没有数据的排后面）；同值再按能力
  const byOvr = (a, b) => (b.overall || 0) - (a.overall || 0) || posIdx(a) - posIdx(b);
  const gIdx = (p) => { const i = "ABCDE".indexOf(gradeOf.get(String(p.pid)) || "?"); return i < 0 ? 9 : i; };
  const fVal = (p) => { const m = fatOf(p); return m == null ? -1 : m; };                 // 没有数据的排最后
  const lnCmp = { pos: (a, b) => posIdx(a) - posIdx(b) || byOvr(a, b), form: (a, b) => gIdx(a) - gIdx(b) || byOvr(a, b),
    fat: (a, b) => fVal(b) - fVal(a) || byOvr(a, b) }[lnSort] || byOvr;
  const cells = (p) => { const g = gradeOf.get(String(p.pid)), m = fatOf(p);
    return `<td class="n">${ovr(p.overall)}</td><td class="n">${g ? `<b class="ln-grade num" style="color:${GRADE_C[g] || "var(--ink)"}">${esc(g)}</b>` : `<span class="muted">—</span>`}</td>
      <td class="n">${m == null ? `<span class="muted">—</span>` : `<b class="ln-mor num" style="color:${gaugeColor(100 - m)}">${Math.round(m)}</b>`}</td>`; };
  const rows = [...bench].sort(lnCmp).map((p) => `<tr class="go-row${edit ? " fmb-row" : ""}" ${att(p, p.slot)}><td>${pos(p.position, p.group)}</td><td class="name">${pface(p, edit ? "fm-h" : "")}<b>${esc(p.name)}</b></td>${cells(p)}</tr>`).join("");
  const rsv = [...t.reserve].sort(lnCmp).map((p) => `<tr class="go-row fmr-row" data-player="${p.pid}"${edit ? ` data-fmr="${p.pid}"` : ""}><td>${pos(p.position, p.group)}</td>
    <td class="name">${pface(p, edit ? "fm-h" : "")}<b>${esc(p.name)}</b>${edit ? `<button class="btn sm ln-in" data-ln-in="${p.pid}" title="换入 23 人名单（先选换下谁）">换入</button>` : ""}</td>${cells(p)}</tr>`).join("");
  const sortTh = (k, label, cls = "") => `<th class="${cls}${cls ? " " : ""}ln-sort${lnSort === k ? " on" : ""}" data-ln-sort="${k}" role="button" title="按${label}排序">${label}${lnSort === k ? " ↓" : ""}</th>`;
  const sec = (label, n, hint) => `<tr class="ln-sec"><td colspan="5"><b>${label}</b><i>${n}</i>${hint ? `<small>${hint}</small>` : ""}</td></tr>`;
  lastFm = fm;
  // 2026-11-29 玩家反馈“阵容页球场完全空白、替补 0、所有人在预备队里，没法上阵”：23 人名单里没有球员（新档 / 名单被清空）时场上画不出任何人，页面也没有上阵的入口。
  // 场上不满 11 人而预备队 / 替补里还有人 → 球场上给一个“自动选择首发”（按当前阵型的位置补齐名单并排出首发，服务端 /api/formation/autofill）。
  const nOn = spots.length, nAll = t.squad.length + t.reserve.length;
  const needXI = nOn < 11 && (nOn === 0 ? nAll > 0 : t.reserve.length + bench.length > 0);
  const xiBox = !needXI ? "" : `<div class="pitch-empty${nOn ? " part" : ""}"><b>${nOn ? `场上只有 ${nOn} 名首发` : "球场上还没有首发"}</b>
      <small>${nAll < 11 ? `现在只有 ${nAll} 名球员，不足 11 人，签人后才能开赛` : "按阵型的位置从全队里挑人排好首发"}</small><button type="button" class="btn pri" data-lu-auto>自动选择首发</button></div>`;
  const curP = fm && fm.presets.find((x) => x.index === fm.preset);
  // 2026-11-18 用户：“把阵型、自由摆位、阵容助手都放到阵容的右上角吧，用一些小的图案去表示就好了，不要用文字了。这样右边就可以空出更多的空间”——
  // 球场右上角一排小图标按钮（名字只在悬停提示 / 读屏里）：阵型＝当前阵型的小示意图，自由摆位＝四向箭头（开着时变 ✓ 完成），还原预设＝撤回箭头（只在摆位时），阵容助手＝魔杖（带轮换建议数）。右侧表不再有卡头。
  const PT = (d) => `<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const IC_MOVE = PT(`<path d="M10 2.5v15M2.5 10h15M10 2.5 7.6 4.9M10 2.5l2.4 2.4M10 17.5l-2.4-2.4M10 17.5l2.4-2.4M2.5 10l2.4-2.4M2.5 10l2.4 2.4M17.5 10l-2.4-2.4M17.5 10l-2.4 2.4"/>`);
  const IC_DONE = PT(`<path d="M4 10.5l4 4 8-9"/>`);
  const IC_UNDO = PT(`<path d="M5.5 7.5H12a4.5 4.5 0 0 1 0 9H8"/><path d="M8.5 4.5l-3 3 3 3"/>`);
  const IC_WAND = PT(`<path d="M4 16 13.5 6.5"/><path d="M12 5l3 3"/><path d="M15.5 2.5v2.5M14.25 3.75h2.5M5.5 3v2M4.5 4h2M16.5 11v2M15.5 12h2"/>`);
  const fmName = fm ? `阵型 ${fm.name} · 点击更换` : "";
  // 还原预设放在摆位键左边：这一排靠右对齐，放右边会把摆位键挤走，再点一下就误点成“还原预设”
  const ptools = !fm ? "" : `<button class="pt-btn pt-fm" data-fm-open title="${esc(fmName)}" aria-label="${esc(fmName)}">${fmDiagram(curP || { name: fm.name })}</button>`
    + (fmFree ? `<button class="pt-btn" data-fm-restore title="还原预设" aria-label="还原预设">${IC_UNDO}</button>` : "")
    + `<button class="pt-btn${fmFree ? " on" : ""}" data-fm-free aria-pressed="${fmFree}" title="${fmFree ? "完成摆位" : "自由摆位"}" aria-label="${fmFree ? "完成摆位" : "自由摆位"}">${fmFree ? IC_DONE : IC_MOVE}</button>`
    + (luOk(lu) ? `<button class="pt-btn" data-lu-assist title="阵容助手：推荐阵容 / 上一场阵容 / 轮换建议" aria-label="阵容助手">${IC_WAND}${lu.rotation.length ? `<b class="pt-n">${lu.rotation.length}</b>` : ""}</button>` : "");
  // 2026-11-13 重构：球场占满左侧整张卡（去掉原来占一行高度的卡头），阵型下拉移到右侧替补卡的卡头、平均能力做成球场左上角小标。
  // 2026-11-15：照游戏战术页画竖着的本方半场（.pf-field 68:58，容器查询定尺寸、四周留出半个标记的余量），球员与球场线共用同一坐标。
  return `<div class="view v-lineup">
    <div class="card pitch-card" style="--i:0"><div class="pitch pv">
      <div class="pitch-avg">平均能力 <b class="num">${avg || "—"}</b></div>
      ${edit ? `<div class="pitch-tools">${ptools}</div>${fmFree ? `<div class="pitch-hint">拖动球员到想要的位置</div>` : ""}` : ""}
      <div class="pf-field"><svg class="pf-lines" viewBox="0 0 ${PW} ${PH}" preserveAspectRatio="none" aria-hidden="true">${pitchLines("pl")}</svg>${toks}</div>
      <div class="pitch-dir" aria-hidden="true">进攻方向 ↑</div>${xiBox}</div></div>
    <div class="card bench-card" style="--i:1">
      <div class="cb scroll">${rows || rsv ? `<table class="ln-table"><thead><tr>${sortTh("pos", "位置")}<th>球员</th>${sortTh("ovr", "能力", "n")}${sortTh("form", "状态", "n")}${sortTh("fat", "疲劳", "n")}</tr></thead>
        <tbody>${sec("替补", bench.length)}${rows || `<tr><td colspan="5" class="muted">没有替补</td></tr>`}${t.reserve.length ? sec("预备队", t.reserve.length, edit ? "点“换入”或拖头像到场上 / 替补身上" : "") + rsv : ""}</tbody></table>` : `<div class="empty-note">没有替补</div>`}</div></div></div>`;
}
// 列表里的球员小头像（2026-11-13）：宿主 /img/player/<pid>.png；读不到就只留一个灰圆，名字照样对齐
// 没有 pid（示例/外部球员：市场、青训）或读不到头像时，.pf 的底图是一个人形剪影，所以每个有球员的地方都有统一的圆头像位。
// 2026-11-14：不再直接写 src——交给 00-core 的头像队列（滚到屏幕附近才加载、同时最多 2 张、读不到就移除）
// p.face（战报里电脑队球员）＝他所在俱乐部真正出场的那张卡的 id：头像用它，而不是 pid（原生球员 id，会显示成原生头像）
const pface = (p, cls = "") => { const id = p && (p.face || p.pid); return `<i class="pf${cls ? " " + cls : ""}">${id ? `<img data-face="${esc(id)}" alt="">` : ""}</i>`; };
// 可点的头像 / 整行（2026-11-15 用户：“榜单、转会市场、联赛球员的头像点不进去”）：pgo 给元素加上 data-player，bindPage 点开球员页。
// tid＝球员所在队（我队→球员详情，他队→球探报告，"free"→自由球员）；kind "g"/"a" + n＝榜单里已有的本季进球 / 助攻
const pgo = (p, tid, kind, n) => p && p.pid ? ` data-player="${esc(p.pid)}"${tid === "free" ? ` data-pfree="1"` : tid != null ? ` data-pteam="${esc(tid)}"` : ""}${kind === "g" ? ` data-pg="${+n || 0}"` : kind === "a" ? ` data-pa="${+n || 0}"` : ""}` : "";
const pfaceGo = (p, tid, cls = "", kind, n) => `<i class="pf pf-go${cls ? " " + cls : ""}"${pgo(p, tid, kind, n)}>${p && p.pid ? `<img data-face="${esc(p.pid)}" alt="">` : ""}</i>`;
let pgroup = "全部";
// 杯赛球员页：默认卡面网格，可切到列表（记在 localStorage）；大师联赛球员页不受影响
let pview = (() => { try { return localStorage.getItem("cupSquadView") === "list" ? "list" : "card"; } catch (e) { return "card"; } })();
const setPview = (v) => { pview = v === "list" ? "list" : "card"; try { localStorage.setItem("cupSquadView", pview); } catch (e) { /* 存不了就只在本次有效 */ } };
// E390：改球衣号码（1～99；号码被名单里别人占着时两人互换，宿主 /api/formation/number），下一场开赛时随阵容同步给游戏
function shirtDialog(slot, name, now) {
  sound("page");
  mkDialog("球衣号码", `<div class="cb"><p>${esc(name)} · 现在 ${now || "—"} 号</p><label>新号码 <input id="shirt-no" type="number" inputmode="numeric" min="1" max="99" value="${esc(now || "")}"></label><p class="muted fs-s">号码被名单里其他人占用时，两人互换。下一场开赛时同步到游戏。</p></div>`,
    [{ label: "取消" }, { label: "确定", pri: true, fn: async (box, close) => { const n = Math.round(+$("#shirt-no", box).value);
      if (!(n >= 1 && n <= 99)) { toast("球衣号码要在 1～99 之间"); return false; }
      // 阵型类操作成功时回新的阵型视图（带 spots，没有 ok 字段），判定同 fmApply；旧宿主回 {} = 不支持
      const r = await post("/api/formation/number", { slot, number: n });
      if (!r || r.error || !Array.isArray(r.spots)) { toast(r && r.error ? (/[一-龥]/.test(r.error) ? r.error : "修改失败") : "当前版本还不支持这个操作，请更新到最新版本后再试"); return false; }
      close();
      try { await team(me(), true); } catch (e) { /* 下次进页面会重取 */ }
      sound("ok"); quietDraw = true; draw(); } }]);
}
// 2026-11-29 玩家反馈：球员页 / 合同页加排序。一排小按钮（能力 / 年龄 / 位置 / 周薪 / 到期 / 疲劳），再点同一个反向；选择记在 localStorage（球员页、合同页各记一份），下次进来还是上次的排法。
// 每个键的自然方向：能力 高→低、年龄 小→大、位置 门将→前锋、周薪 高→低、到期 早→晚、疲劳 高→低（最累的在前）；存成 "key" 或 "-key"（反向）。
const PS_KEYS = [["ovr", "能力"], ["age", "年龄"], ["pos", "位置"], ["wage", "周薪"], ["until", "到期"], ["fat", "疲劳"]];
const PS_POS = ["GK", "CB", "LB", "RB", "DMF", "CMF", "LMF", "RMF", "AMF", "LWF", "RWF", "SS", "CF"];
const psLoad = (store, def) => { try { return localStorage.getItem(store) || def; } catch (e) { return def; } };
const psSave = (store, v) => { try { localStorage.setItem(store, v); } catch (e) { /* 存不了就只在本次有效 */ } };
// 返回比较函数；没有数据（null / undefined）的永远排在最后，同值再按能力
function psCmp(sort, fat) {
  const rev = sort[0] === "-", k = rev ? sort.slice(1) : sort;
  const val = { ovr: (p) => -(p.overall ?? null), age: (p) => p.age ?? null, pos: (p) => { const i = PS_POS.indexOf(p.position); return i < 0 ? null : i; },
    wage: (p) => p.wage == null ? null : -p.wage, until: (p) => p.until ?? null, fat: (p) => { const f = fat && fat.get(String(p.pid)); return f == null ? null : -f; } }[k];
  if (!val) return null;
  return (a, b) => { const x = val(a), y = val(b);
    if (x == null || y == null) return x == null && y == null ? (b.overall || 0) - (a.overall || 0) : x == null ? 1 : -1;
    return (rev ? y - x : x - y) || (b.overall || 0) - (a.overall || 0); };
}
const psBar = (scope, sort, keys = PS_KEYS) => `<span class="ps-sort" role="group" aria-label="排序">${keys.map(([k, l]) => { const on = sort === k || sort === "-" + k;
  return `<button type="button" class="chip sm${on ? " on" : ""}" data-ps-sort="${scope}:${k}" aria-pressed="${on}">${l}${on ? (sort[0] === "-" ? " ↑" : " ↓") : ""}</button>`; }).join("")}</span>`;
const psNext = (sort, k) => sort === k ? "-" + k : k;
// 排序键对应的值写在名字旁边的小字里（表里本来没有这一列时也看得见为什么这样排）
const psTag = (sort, p, fat) => { const k = sort[0] === "-" ? sort.slice(1) : sort; let v = null;
  if (k === "age") v = p.age != null ? `${p.age} 岁` : null; else if (k === "wage") v = p.wage != null ? `周薪 ${kfmt(p.wage)}` : null;
  else if (k === "until") v = p.until != null ? `${p.until}.06 到期` : null; else if (k === "fat") { const f = fat && fat.get(String(p.pid)); v = f != null ? `疲劳 ${Math.round(f)}` : null; }
  return v ? ` <span class="muted fs-s">${esc(v)}</span>` : ""; };
let plSort = psLoad("mlPlayersSort", "");
async function psFatMap() { const h = await api("/api/health").catch(() => null); return new Map(((h && Array.isArray(h.players)) ? h.players : []).map((r) => [String(r.pid), +r.fatigue || 0])); }
async function viewPlayers() {
  const t = await team(me());
  const all = [...t.squad.map((p) => ({ ...p, st: p.starter ? "首发" : "替补" })), ...t.reserve.map((p) => ({ ...p, st: "预备" }))];
  let list = all.filter((p) => pgroup === "全部" || p.group === pgroup);
  let fat = null;
  if (!CUP) {          // 大师联赛：年龄 / 周薪 / 到期来自经营层（biz squad），疲劳来自 /api/health；杯赛没有这些，不显示排序
    const [x, f] = await Promise.all([biz("squad").catch(() => null), psFatMap()]); fat = f;
    if (x && x.players) list = list.map((p) => { const b = x.players[String(p.pid)] || {}; return { ...p, age: b.age, wage: b.wage, until: b.until }; });
    const cmp = plSort && psCmp(plSort, fat); if (cmp) list = [...list].sort(cmp);
  }
  const mkd = await biz("market"), canTrade = !!(mkd && !mkd.demo);        // 转会市场是真数据：预备队球员可以上阵 / 出售
  // E390（玩家建议加“球衣号码等原生阵容页面里有的功能”）：23 人名单里的号码可点改（号码属于名单位置，被占用时两人互换）
  const shirt = (p) => p.slot != null && canTrade ? `<button class="btn sm ghost num" data-shirt="${p.slot}" data-shirtnm="${esc(p.name)}" data-shirtno="${p.shirt ?? ""}" title="点击修改球衣号码">${p.shirt ?? "—"}</button>` : `<span class="muted">${p.slot != null ? p.shirt ?? "—" : "—"}</span>`;
  const rows = list.map((p) => `<tr class="go-row${p.st === "预备" ? " dim" : ""}" data-player="${p.pid}"><td class="n">${shirt(p)}</td><td>${pos(p.position, p.group)}</td><td class="name">${pface(p)}<b>${esc(p.name)}</b>${p.kind ? ` <span class="muted fs-s">${esc(p.kind)}</span>` : ""}${plSort ? psTag(plSort, p, fat) : ""}</td><td class="n">${ovr(p.overall)}</td><td class="n muted">${p.level != null ? `${p.level}/${p.level_limit ?? "—"}` : "—"}</td><td class="n">${p.apps}</td><td class="n">${p.goals}</td><td class="n">${p.assists}</td><td class="c" style="font-size:11px;color:${p.st === "首发" ? "#fff" : "var(--ink3)"}">${p.st}</td>${CUPR ? `<td class="c">${protBtn(p.pid)}</td>` : ""}${canTrade ? `<td class="c">${p.st === "预备" ? `<button class="btn sm pri" data-sub="${p.pid}">上阵</button> <button class="btn sm" data-sellp="${p.pid}">出售</button>` : `<button class="btn sm" data-sellp="${p.pid}">出售</button>`}</td>` : ""}</tr>`).join("");
  // E390（玩家：“租借球员租出去就不见了，不知道在哪里可以召回，目标球队里也找不到”）：外租的人以前只在“挂牌 → 外租名单”弹窗里。
  // 现在列在全部球员最后：去了哪队、几号归队、估算出场，转会窗开着时可以直接召回（外租是独立培养估算，不进对方 CPU 阵容）。
  const loans = (canTrade && mkd.loans && mkd.loans.active) || [], winOpen = !!(mkd && mkd.window && mkd.window.open);
  const lrows = pgroup !== "全部" ? "" : loans.map((r) => `<tr class="dim"><td></td><td><span class="muted fs-s">外租</span></td><td class="name">${pface({ pid: r.card })}<b>${esc(r.name)}</b></td>`
    + `<td class="muted fs-s" colspan="3" style="white-space:nowrap">→ ${esc(tname(r.team) || r.club || "")} · ${esc(r.end || "")} 归队</td><td class="n muted fs-s" colspan="2" title="估算出场（首发 / 替补）">${r.starts ?? 0} / ${r.subs ?? 0} 场</td><td class="c" style="font-size:11px;color:var(--ink3)">外租</td>`
    + `${canTrade ? `<td class="c"><button class="btn sm" data-loanrc="${r.card}"${winOpen ? "" : ` disabled title="转会窗开放时才能召回"`}>召回</button></td>` : ""}</tr>`).join("");
  return `<div class="view" style="grid-template-columns:minmax(0,1fr)"><div class="card">
    <div class="ch">全部球员<span class="r">${all.length} 人${loans.length ? ` · 外租 ${loans.length} 人` : ""}</span></div>
    <div style="display:flex;flex-wrap:wrap;gap:5px;padding:0 10px 6px${CUP ? ";align-items:center" : ""}">${["全部", "GK", "DF", "MF", "FW"].map((g) => `<button class="chip${pgroup === g ? " on" : ""}" data-pgroup="${g}">${g}</button>`).join("")}${CUP ? "" : psBar("players", plSort)}${CUP ? `<span class="cq-view" role="group" aria-label="显示方式"><button data-pview="card" class="${pview === "card" ? "on" : ""}" aria-pressed="${pview === "card"}">卡面</button><button data-pview="list" class="${pview === "list" ? "on" : ""}" aria-pressed="${pview === "list"}">列表</button></span>` : ""}</div>
    ${CUP && pview === "card" ? `<div class="cb scroll"><div class="cq-grid">${list.map((p) => `<div class="cq-c${p.st === "预备" ? " dim" : ""}" data-player="${esc(p.pid)}" title="${esc(p.name)}">${sdArt({ card: p.pid, name: p.name })}<span class="sd-pos ${esc(p.group || "")}">${esc(posLabel(p.position || p.group) || "")}</span>${CUPR ? protBtn(p.pid).replace('class="ft-sh', 'class="cq-sh ft-sh') : ""}<b class="cq-nm">${esc(p.name)}</b><span class="cq-sub">${p.overall != null ? `能力 ${p.overall} · ` : ""}${p.st}</span></div>`).join("") || `<div class="empty-note">没有球员</div>`}</div></div>` : `<div class="cb scroll"><table><thead><tr><th class="n">号码</th><th>位置</th><th>球员</th><th class="n">能力</th><th class="n">等级</th><th class="n">出场</th><th class="n">进球</th><th class="n">助攻</th><th class="c">状态</th>${CUPR ? `<th class="c" title="核心球员：输球时不会被对方换走">核心</th>` : ""}${canTrade ? `<th class="c"></th>` : ""}</tr></thead><tbody>${rows}${lrows}</tbody></table></div>`}</div></div>`;
}

/* ================= 球队 · 球员（E489，2026-12-24 用户选“球队页”改版）：左名单、右操作 =================
   以前一名球员的事散在四处：球员（出售 / 上阵 / 号码）、合同（续约 / 解约 / 约谈）、伤病、个人训练。现在名单上用小图标标出谁有事，点人只换右侧卡片，
   能做的事都在卡片里；弹窗与服务端接口全部沿用原来的（ctRenew / ctTalk / ctRelease / mkSellFromPlayers / trGoalMenu / mkSubstitute / shirtDialog）。
   杯赛和没有经营数据时仍用 30-squad.js 的 viewPlayers。 */
let rsSel = null, rsFlt = "", rsTop = 0, rsCtx = null, rsOnce = "";          // rsOnce：外部链接临时指定的排序，不写进记忆
const rsSort = () => rsOnce || plSort;
const RS_FLT = { until: ["doc", "合同本季到期"], mood: ["sad", "不满"], hurt: ["med", "伤病 / 疲劳"] };
// 外部链接（通知、主页、赛季总结）指定先看哪一类；没有人符合时伤病改按疲劳排、其他回到全部
function rsPreset(k) { rsFlt = k || ""; rsOnce = ""; rsSel = null; rsTop = 0; pgroup = "全部"; }
async function rsLoad() {
  const [t, x, fat, talks, trn, mk] = await Promise.all([team(me()), biz("squad").catch(() => null), psFatMap(), biz("talks").catch(() => null), biz("training").catch(() => null), biz("market").catch(() => null)]);
  if (!x || x.demo || !x.players) return null;
  const until = 2026 + (S.career.season || 1), tr = trn && !trn.demo ? trn : null, real = mk && !mk.demo ? mk : null;
  const own = new Map(((real && real.own) || []).map((o) => [String(o.pid), o])), goal = new Map(((tr && tr.players) || []).map((p) => [String(p.pid), p]));
  const all = [...t.squad.map((p) => ({ ...p, st: p.starter ? "首发" : "替补" })), ...t.reserve.map((p) => ({ ...p, st: "预备" }))].map((p) => {
    const id = String(p.pid), b = x.players[id] || {}, q = { ...p, ...b, own: own.get(id), tr: goal.get(id), talk: talks && talks.players ? talks.players[id] : null };
    q.fat = fat.get(id); if (q.fitness == null && q.fat != null) q.fitness = Math.max(0, Math.round(100 - q.fat));
    q.ending = q.until != null && q.until <= until;
    q.mood = !(q.talk && q.talk.promise) && q.relationship && /^(seeking|concerned)$/.test(q.relationship.state) ? q.relationship.state : "";
    q.tired = !q.injury && q.fitness != null && q.fitness < 70;
    q.is = { until: q.ending, mood: !!q.mood || !!(q.talk && q.talk.promise), hurt: !!q.injury || q.tired };
    return q; });
  return { all, fat, tr, mk: real, talks, cap: x.cap, loans: (real && real.loans && real.loans.active) || [] };
}
const rsFlag = (ic, c, title, txt = "") => `<i class="rs-f" style="--k:${c}" title="${esc(title)}">${svg(ic, 2.2)}${txt ? `<b>${txt}</b>` : ""}</i>`;
function rsFlags(p) {
  const pr = p.talk && p.talk.promise;
  return (p.injury ? rsFlag("med", "var(--loss)", `${p.injury.name} · 约 ${p.injury.weeks} 周`, `${p.injury.weeks}周`) : p.tired ? rsFlag("bolt", "var(--draw)", "疲劳，建议轮换") : "")
    + (p.mood ? rsFlag("sad", p.mood === "seeking" ? "var(--loss)" : "var(--draw)", p.mood === "seeking" ? "希望转会" : "留队存疑") : pr ? rsFlag("smile", "var(--gold)", "你答应他多上场", `${+pr.part.toFixed(1)}/${pr.need}`) : "")
    + (p.ending ? rsFlag("doc", "var(--loss)", "合同本季到期") : "") + (p.own && p.own.listed != null ? rsFlag("coin", "var(--blue)", "挂牌中") : "");
}
// 排序键对应的值单独占一小列；没排序时按 首发 / 替补 / 预备 分组
function rsVal(p) { const k = rsSort().replace("-", "");
  return k === "age" ? p.age ?? "—" : k === "wage" ? kfmt(p.wage) : k === "until" ? (p.until ? String(p.until) : "—") : k === "fat" ? (p.fat != null ? Math.round(p.fat) : "—") : ""; }
const rsRow = (p) => `<button type="button" class="rs-r${String(p.pid) === rsSel ? " on" : ""}${p.st === "预备" ? " dim" : ""}" data-rs="${p.pid}">${pos(p.position, p.group)}${pface(p)}<b>${esc(p.name)}</b><span class="rs-fs">${rsFlags(p)}</span>${rsVal(p) !== "" ? `<em class="num">${rsVal(p)}</em>` : ""}${ovr(p.overall)}</button>`;
function rsList(c) {
  let l = c.all.filter((p) => pgroup === "全部" || p.group === pgroup);
  if (rsFlt) { const f = l.filter((p) => p.is[rsFlt]); if (f.length || pgroup !== "全部") l = f; else { if (rsFlt === "hurt") rsOnce = "fat"; rsFlt = ""; } }
  const by = rsSort(), cmp = by && psCmp(by, c.fat); if (cmp) l = [...l].sort(cmp);
  return { l, grouped: !cmp && !rsFlt };
}
function rsDetail(c) {
  const ln = c.loans.find((r) => "L" + r.card === rsSel), win = !!(c.mk && c.mk.window && c.mk.window.open);
  if (ln) return `<div class="card rs-d"><div class="rs-who">${pface({ pid: ln.card }, "lg")}<div><b>${esc(ln.name)}</b><small>外租 · ${esc(tname(ln.team) || ln.club || "")}</small></div></div>
    <div class="rs-kv">${[["归队", esc(ln.end || "—")], ["首发", ln.starts ?? 0], ["替补", ln.subs ?? 0]].map(([k, v]) => `<div><small>${k}</small><b class="num">${v}</b></div>`).join("")}</div>
    <div class="rs-acts"><button class="btn pri" data-loanrc="${ln.card}"${win ? "" : " disabled"}>召回</button></div>${win ? "" : `<p class="rs-note">转会窗开放时才能召回</p>`}</div>`;
  const p = c.all.find((x) => String(x.pid) === rsSel); if (!p) return `<div class="card rs-d"><div class="empty-note">没有符合条件的球员</div></div>`;
  const pr = p.talk && p.talk.promise, seek = p.mood === "seeking", rl = p.relationship || {};
  const sat = p.talk ? p.talk.satisfaction : rl.observed ? rl.satisfaction : null;
  const kv = [["周薪", kfmt(p.wage), "var(--gold)"], ["合同到", p.until ? `${p.until}.06` : "—", p.ending ? "var(--loss)" : ""], ["身价", money(p.value)],
    ["体能", p.fitness != null ? `${p.fitness}%` : "—", p.tired ? "var(--draw)" : ""], sat != null ? ["满意度", sat, sat < 45 ? "var(--loss)" : ""] : ["出场", p.apps ?? 0], ["进球 / 助攻", `${p.goals ?? 0} / ${p.assists ?? 0}`]];
  // 只说需要处理的事，最多两条
  const notes = [p.injury ? ["med", "var(--loss)", `${p.injury.name} · 约 ${p.injury.weeks} 周`] : p.tired ? ["bolt", "var(--draw)", "疲劳，建议轮换"] : null,
    p.mood ? ["sad", seek ? "var(--loss)" : "var(--draw)", seek ? "希望转会" : "留队存疑"] : pr ? ["smile", "var(--gold)", `你答应他：${pr.of} 场联赛里参与 ${pr.need} 场`] : null,
    p.role ? ["person", { up: "var(--win)", dn: "var(--loss)", warn: "var(--draw)" }[roleCls(p.role)] || "var(--ink3)", roleTag(p.role)] : null,
    p.own && p.own.listed != null ? ["coin", "var(--blue)", `挂牌中 ${money(p.own.listed, 1)}`] : null].filter(Boolean).slice(0, 2);
  const main = p.mood && p.talk && !p.talk.blocked ? "talk" : p.ending ? "ct" : p.st === "预备" && c.mk ? "sub" : "";
  const bt = (k, attr, label, sub = "") => `<button class="btn${main === k ? " pri" : ""}" ${attr}><span>${label}</span>${sub ? `<small>${sub}</small>` : ""}</button>`;
  const acts = [p.mood && p.talk ? bt("talk", `data-talk="${p.pid}"`, "约谈") : "", p.st === "预备" && c.mk ? bt("sub", `data-sub="${p.pid}"`, "上阵") : "",
    bt("ct", `data-ct="${p.pid}"`, p.ending ? "续约" : "调整合同"), p.tr ? bt("tr", `data-ind="${p.pid}"`, "训练", esc(p.tr.goal || p.tr.cat_name || "")) : "",
    p.own ? bt("sell", `data-sellp="${p.pid}"`, p.own.listed != null ? "改价" : "出售 / 外租") : "", p.release_fee != null ? bt("rel", `data-rel="${p.pid}"`, "解约") : ""].filter(Boolean);
  const shirt = p.slot != null && c.mk ? `<button class="rs-no num" data-shirt="${p.slot}" data-shirtnm="${esc(p.name)}" data-shirtno="${p.shirt ?? ""}" title="点击修改球衣号码">${p.shirt ?? "—"}</button>` : "";
  return `<div class="card rs-d"><div class="rs-who" data-player="${p.pid}" title="球员详情">${pface(p, "lg")}<div><b>${esc(p.name)}</b><small>${esc(posLabel(p.position))} · ${p.age != null ? `${p.age} 岁` : "—"} · ${p.st}</small></div>${shirt}${ovr(p.overall)}<i class="rs-go">›</i></div>
    <div class="rs-kv">${kv.map(([k, v, col]) => `<div><small>${k}</small><b class="num"${col ? ` style="color:${col}"` : ""}>${v}</b></div>`).join("")}</div>
    ${notes.length ? `<div class="rs-ns">${notes.map(([ic, col, s]) => `<p style="--k:${col}">${svg(ic, 2.2)}<span>${esc(s)}</span></p>`).join("")}</div>` : ""}
    <div class="rs-acts${(acts.length - (main ? 1 : 0)) % 2 ? " odd" : ""}">${acts.join("")}</div></div>`;
}
async function viewRoster() {
  const c = CUP ? null : await rsLoad(); if (!c) return viewPlayers();
  rsCtx = c;
  const { l, grouped } = rsList(c), loans = pgroup === "全部" && !rsFlt ? c.loans : [], ids = [...l.map((p) => String(p.pid)), ...loans.map((r) => "L" + r.card)];
  if (!ids.includes(rsSel)) rsSel = ids[0] || null;
  const total = c.all.reduce((a, p) => a + (p.wage || 0), 0), key = rsSort().replace("-", "");
  const flt = Object.entries(RS_FLT).map(([k, [ic, nm]]) => { const n = c.all.filter((p) => p.is[k]).length; return n ? `<button class="chip rs-fl${rsFlt === k ? " on" : ""}" data-rsf="${k}" title="${nm}" aria-label="${nm} ${n}" aria-pressed="${rsFlt === k}">${svg(ic, 2.2)}<b>${n}</b></button>` : ""; }).join("");
  const grp = (st) => { const g = l.filter((p) => p.st === st); return g.length ? `<div class="rs-h">${st}<b>${g.length}</b></div>${g.map(rsRow).join("")}` : ""; };
  const lr = loans.length ? `<div class="rs-h">外租<b>${loans.length}</b></div>${loans.map((r) => `<button type="button" class="rs-r dim${"L" + r.card === rsSel ? " on" : ""}" data-rs="L${r.card}">${pface({ pid: r.card })}<b>${esc(r.name)}</b><span class="rs-fs muted">→ ${esc(tname(r.team) || r.club || "")}</span></button>`).join("")}` : "";
  return `<div class="view v-rs"><div class="card rs-l" style="--i:0"><div class="rs-bar"><span class="mk-seg">${["全部", "GK", "DF", "MF", "FW"].map((g) => `<button class="chip${pgroup === g ? " on" : ""}" data-pgroup="${g}">${g}</button>`).join("")}</span>${flt}
      <span class="rs-srt"><select class="chip" id="rs-sort" aria-label="排序"><option value="">首发 / 替补</option>${PS_KEYS.map(([k, n]) => `<option value="${k}"${key === k ? " selected" : ""}>${n}</option>`).join("")}</select>${key ? `<button class="chip" data-ps-sort="players:${key}" aria-label="反向排序">${rsSort()[0] === "-" ? "↑" : "↓"}</button>` : ""}</span></div>
    <div class="cb scroll" id="rs-list">${grouped ? ["首发", "替补", "预备"].map(grp).join("") : l.map(rsRow).join("") || `<div class="empty-note">没有符合条件的球员</div>`}${lr}</div>
    <div class="rs-ft"><span>${c.all.length} 人</span><span>周薪合计 <span class="rs-pay"><b class="num">${kfmt(total)}</b>${c.cap ? ` / ${kfmt(c.cap)}` : ""}</span></span></div></div>${rsDetail(c)}</div>`;
}
// 点人：只换右侧卡片和选中样式，名单不动
function rsPick(id) {
  if (id === rsSel || !rsCtx) return; rsSel = id; sound("cursor");
  $$("#rs-list [data-rs]").forEach((e) => e.classList.toggle("on", e.dataset.rs === id));
  const old = $("#page .rs-d"); if (!old) return draw();
  const tmp = document.createElement("div"); tmp.innerHTML = rsDetail(rsCtx).trim(); const n = tmp.firstElementChild; n.style.animation = "none"; old.replaceWith(n); bindPage(n);
}
function rsBind(root) {
  const box = $("#rs-list", root);
  if (box) { box.scrollTop = rsTop; box.addEventListener("scroll", () => { rsTop = box.scrollTop; }, { passive: true }); }
  $$("[data-rs]", root).forEach((e) => e.addEventListener("click", () => rsPick(e.dataset.rs)));
  $$("[data-rsf]", root).forEach((e) => e.addEventListener("click", () => { rsFlt = rsFlt === e.dataset.rsf ? "" : e.dataset.rsf; rsTop = 0; sound("cursor"); quietDraw = true; draw(); }));
  const so = $("#rs-sort", root); if (so) so.onchange = () => { rsOnce = ""; plSort = so.value; psSave("mlPlayersSort", plSort); rsTop = 0; sound("cursor"); quietDraw = true; draw(); };
}
/* ================= 赛季 ================= */
async function history(force) { if (!H || force) H = await api("/api/history"); return H; }
// E323 升降级：积分榜行带 zone（up / down），表下一行图例（服务端 iml_promotion.zones；德甲没有次级联赛，不显示）
// 2026-11-17：另有 ucl / uel（前 N 名进下赛季欧冠 / 前 N+M 名进欧联，iml_europe.SLOTS）；第 1 赛季没有上赛季排名，欧战名单按实力定（欧战页写明）。
const zoneKey = (z) => z && (z.up || z.down || z.ucl || z.uel) ? `<div class="zone-key">${z.ucl ? `<span class="zk-ucl"><i></i>前 ${z.ucl} 名进欧冠</span>` : ""}${z.uel ? `<span class="zk-uel"><i></i>接下来 ${z.uel} 名进欧联</span>` : ""}${z.up ?`<span class="zk-up"><i></i>前 ${z.up} 名升入${esc(z.up_name || "顶级联赛")}</span>` : ""}${z.down ? `<span class="zk-down"><i></i>后 ${z.down} 名降入${esc(z.down_name || "次级联赛")}</span>` : ""}</div>` : "";
async function viewTable() {
  const h = await history();
  const rows = (S.table || []).map((x, i, a) => `<tr class="go-row${x.team === me() ? " me" : ""}${x.zone ? ` z-${x.zone}` : ""}" data-team="${x.team}"><td class="muted">${x.position}</td><td class="name"><span class="tn">${crest(x.team, "sm")}<span style="font-weight:${x.team === me() ? 800 : 500}">${esc(tname(x.team))}</span></span></td><td class="n">${x.played}</td><td class="n">${x.won}</td><td class="n">${x.drawn}</td><td class="n">${x.lost}</td><td class="n">${x.gf}:${x.ga}</td><td class="n">${x.gd > 0 ? "+" : ""}${x.gd}</td><td class="n"><span class="num">${x.points}</span></td><td>${form(x.form)}</td></tr>`).join("");
  const mine = [];
  for (const r of [...h.rounds].reverse()) for (const f of r.fixtures) if (isMine(f) && f.result) mine.push(f);
  const played = mine.slice(-4).map((f) => { const opp = f.home === me() ? f.away : f.home, rs = resultOf(f);
    return `<div class="fxl" data-fx="${f.id}" data-sound="page"><span class="fs-s">第${f.round}轮</span>${crest(opp, "sm")}<span>${esc(tname(opp))}</span><span class="num" style="color:var(--${rs === "W" ? "win" : rs === "L" ? "loss" : "draw"})">${f.result.home_goals}:${f.result.away_goals}</span></div>`; });
  const next = (S.upcoming || []).map((f, i) => { const opp = f.home === me() ? f.away : f.home;
    return `<div class="fxl ${i === 0 ? "next" : "later"}" data-team="${opp}"><span class="fs-s">第${f.round}轮</span>${crest(opp, "sm")}<span>${esc(tname(opp))}</span><span class="ha${f.home === me() ? " h" : ""}">${f.home === me() ? "主" : "客"}</span></div>`; });
  return `<div class="view v-table">
    <div class="card" style="--i:0"><div class="cb scroll" style="padding-top:0" id="tablebox"><table><thead><tr><th>#</th><th>球队</th><th class="n">赛</th><th class="n">胜</th><th class="n">平</th><th class="n">负</th><th class="n">进:失</th><th class="n">净</th><th class="n">分</th><th>近况</th></tr></thead><tbody>${rows}</tbody></table>${zoneKey((S.career || {}).zones)}</div></div>
    <div class="card" style="--i:1"><div class="ch">我的赛程<span class="r">第 ${S.career.current_round} / ${S.career.rounds_total} 轮</span></div><div class="cb scroll">${played.join("") + next.join("") || `<div class="empty-note">没有赛程</div>`}</div></div></div>`;
}
let histRound = null;
function matchRows(fixtures) {
  return fixtures.map((f) => `<div class="mrow${isMine(f) ? " mine" : ""}" data-fx="${f.id}" data-sound="page"><span>${esc(tname(f.home))}</span>${crest(f.home, "sm")}<span class="sc">${f.result ? `${f.result.home_goals} - ${f.result.away_goals}` : "vs"}</span>${crest(f.away, "sm")}<span>${esc(tname(f.away))}</span></div>`).join("");
}
async function viewHistory() {
  const h = await history();
  if (!h.rounds.length) return `<div class="view"><div class="card"><div class="empty-note">还没有赛果</div></div></div>`;
  if (histRound == null || !h.rounds.some((r) => r.round === histRound)) histRound = h.rounds[0].round;
  const r = h.rounds.find((x) => x.round === histRound);
  const list = h.rounds.map((x) => { const m = x.fixtures.find(isMine); const rs = m && m.result ? resultOf(m) : null;
    return `<button class="rnd${x.round === histRound ? " on" : ""}" data-round="${x.round}">第 ${x.round} 轮${rs ? `<i class="res ${rs}">${RES[rs]}</i>` : ""}</button>`; }).join("");
  return `<div class="view v-hist"><div class="card scroll" style="--i:0;padding:4px 0">${list}</div>
    <div class="card" style="--i:1"><div class="ch">第 ${r.round} 轮 · 全部比赛<span class="r">点比赛看战报</span></div><div class="cb scroll">${matchRows(r.fixtures)}</div></div></div>`;
}
let repSel = null;
async function viewReports() {
  const h = await history(), mine = [];
  for (const r of h.rounds) for (const f of r.fixtures) if (isMine(f) && f.result) mine.push(f);
  if (!mine.length) return `<div class="view"><div class="card"><div class="empty-note">踢完第一场后这里会有战报</div></div></div>`;
  if (!repSel || !mine.some((f) => f.id === repSel)) repSel = mine[0].id;
  // 2026-11-15 战报改版（用户图例）：最左一列只有对手队徽 + 比分，没有文字
  const list = mine.map((f) => { const opp = f.home === me() ? f.away : f.home, rs = resultOf(f);
    return `<button class="rp-mini${f.id === repSel ? " on" : ""}" data-rep="${f.id}" title="第${f.round}轮 ${esc(tname(opp))}" aria-label="第${f.round}轮 ${esc(tname(opp))} ${f.result.home_goals}:${f.result.away_goals}">${crest(opp, "sm")}<i class="res ${rs}">${f.result.home_goals}:${f.result.away_goals}</i></button>`; }).join("");
  const f = await fixture(repSel);
  // M7-G4：本轮变化（新伤 / 月度成长 / 半季评估 / 转会 / 收支，只列真实发生的）；宽度 ≤ 800 时左侧轮次列表收成顶部下拉（CSS 切换，见 .rep-pick）
  const chg = await biz("changes").catch(() => null), cr = chg && chg.rounds ? chg.rounds[String(f.round)] : null;
  const CHG = { injury: ["新伤", "med"], growth: ["成长", "up"], form: ["半季评估", "star"], deal: ["转会", "transfer"], money: ["收支", "coin"] };
  const strip = cr ? (cr.empty ? ""                                             // 没有变化就不占一行（2026-11-15 战报改版）
    : `<div class="rp-chg${repChgOpen ? " open" : ""}"><button class="rp-chg-h" data-chg aria-expanded="${repChgOpen}"><b>本轮变化</b>${cr.groups.map((g) => `<span class="k-${g.kind}">${CHG[g.kind][0]}${g.kind === "money" ? "" : ` ${g.n}`}</span>`).join("")}<i>${repChgOpen ? "收起" : "展开"}</i></button>
      ${repChgOpen ? `<div class="rp-chg-b">${cr.groups.map((g) => `<div class="k-${g.kind}">${esc(g.text)}</div>`).join("")}</div>` : ""}</div>`) : "";
  const sel = mine.find((x) => x.id === repSel), selOpp = sel ? (sel.home === me() ? sel.away : sel.home) : 0;
  const pick = `<button class="rep-pick" data-rep-menu>${sel ? `<span class="tn">${crest(selOpp, "sm")}<span>第${sel.round}轮 ${esc(tname(selOpp))}</span></span><i class="res ${resultOf(sel)}">${sel.result.home_goals}:${sel.result.away_goals}</i>` : "选择比赛"}<em>▾</em></button>`;
  void pick;                                                                   // 窄屏下拉已不需要：小列表在任何宽度都放得下
  return `<div class="view v-reports v-rp-new"><div class="card scroll rep-list rp-minis" style="--i:0">${list}</div>
    <div class="rep-main" style="--i:1;min-height:0;display:flex;flex-direction:column">${strip}${reportBody(f)}</div></div>`;
}
let repChgOpen = false;
// 窄屏的战报下拉：菜单里每个我方已赛的轮次，选了就切战报
async function repMenu(anchor) {
  const h = await history(), mine = [];
  for (const r of h.rounds) for (const f of r.fixtures) if (isMine(f) && f.result) mine.push(f);
  trMenu(anchor, mine.map((f) => { const opp = f.home === me() ? f.away : f.home; return { k: f.id, label: `第${f.round}轮 ${tname(opp)}  ${f.result.home_goals}:${f.result.away_goals}`, on: f.id === repSel }; }), (it) => { repSel = it.k; sound("cursor"); draw(); });
}
async function fixture(id) { if (!fxCache[id]) fxCache[id] = await api(`/api/fixture/${encodeURIComponent(id)}`); return fxCache[id]; }
// 战报（2026-11-13 重做）：只用宿主真有的数据——比分、进球者、我方出场/进球/助攻（原生赛果没有分钟数、评分、技术统计，不编）。
// 头部计分牌带结果标签（胜/平/负）、轮次/日期/主客场和几个一眼能看懂的小标签（零封、大胜…）；进球按主队在左、客队在右排；
// 我方出场按首发 / 替补登场分组，有进球助攻的行高亮并把贡献写成图标。
function rpPossession(r, home, away) {
  const s = r.sim_stats;
  if (!s || s.source !== "simulated" || (r.native && r.native.status === "ok")) return "";
  const p = s.possession || {}, h = p[String(home)], a = p[String(away)];
  if (!Number.isFinite(h) || !Number.isFinite(a) || h < 0 || a < 0 || h > 100 || a > 100 || Math.abs(h + a - 100) > .11) return "";
  // 2026-11-18 用户：战报里只有控球率。模拟比赛的射门／射正／xG／关键传球／扑救（宿主 iml_ui._sim_possession 汇总自模拟的逐次射门）也列出来，同一块里一行一项
  const num = (k, d) => { const o = s[k] || {}, x = o[String(home)], y = o[String(away)]; return Number.isFinite(x) && Number.isFinite(y) ? [x, y, d] : null; };
  const more = [["射门", num("shots", 0)], ["射正", num("on_target", 0)], ["xG（预期进球）", num("xg", 2)], ["关键传球", num("key_passes", 0)], ["扑救", num("saves", 0)]].filter(([, v]) => v)
    .map(([name, [x, y, d]]) => { const t = x + y, pa = t > 0 ? Math.round(x / t * 100) : 50;
      return `<div class="rp-pr"><b>${x.toFixed(d)}</b><span>${name}</span><b>${y.toFixed(d)}</b></div>
        <div class="rp-pb" aria-hidden="true"><span style="width:${pa}%;background:var(--hc,#66aaff)"></span><span style="width:${100 - pa}%;background:var(--ac,#ffbb66)"></span></div>`; }).join("");
  return `<div class="rp-blk rp-possession"><div class="rp-bt">${more ? "技术统计" : "控球率"} · ${EN ? "Simulated" : "模拟"}</div>
    <div class="rp-pr"><b>${h}%</b><span>控球率</span><b>${a}%</b></div>
    <div class="rp-pb" aria-label="${h}% : ${a}%"><span style="width:${h}%;background:var(--hc,#66aaff)"></span><span style="width:${a}%;background:var(--ac,#ffbb66)"></span></div>${more}</div>`;
}
function reportBody(f) {
  const r = f.result;
  if (!r) return `<div class="empty-note">比赛还没进行</div>`;
  const mine = isMine(f), mh = f.home === me(), rs = mine ? resultOf(f) : null;
  const gf = mh ? r.home_goals : r.away_goals, ga = mh ? r.away_goals : r.home_goals, tot = r.home_goals + r.away_goals, diff = Math.abs(r.home_goals - r.away_goals);
  const cup = f.cup || null;                                  // E341：欧战比赛用同一张战报页（宿主 /api/fixture/eu:<场次>），cup = 赛事名、两回合总比分/加时/点球
  const sc = (S.schedule || []).find((x) => x.id === f.id), dt = cup ? (f.date ? parseD(f.date) : null) : sc && sc.date ? parseD(sc.date) : null;
  const meta = [...(cup ? String(cup.label).split(" · ") : [`第 ${f.round} 轮`]), dt ? `${dt.getMonth() + 1} 月 ${dt.getDate()} 日` : "", mine ? (cup && cup.neutral ? "中立场" : mh ? "主场" : "客场") : "", r.source === "played" ? "实际比赛" : EN ? "Simulated" : "模拟"]
    .filter(Boolean).map((x) => `<span>${x}</span>`).join(" · ");                // E435：每段单独一个元素，非中文模式逐段翻译（整串会被句型切错）；“模拟”在这里是形容词
  const tieNote = cup && cup.tie && cup.tie.text ? `<div class="rp-note" style="text-align:center">${esc(cup.tie.text)}</div>` : cup && cup.tie ? `<div class="rp-note" style="text-align:center">两回合，次回合见分晓</div>` : "";
  const tags = [];
  if (tot === 0) tags.push(["互交白卷", ""]);
  else if (mine) { if (ga === 0) tags.push(["零封", "W"]); if (gf === 0) tags.push(["未能进球", "L"]); if (rs === "W" && diff >= 3) tags.push(["大胜", "W"]); if (rs === "L" && diff >= 3) tags.push(["惨败", "L"]); }
  if (tot >= 5) tags.push(["进球大战", ""]);
  // 2026-11-15 战报改版（用户图例）：中间框＝两队队徽夹比分（不写队名），下面只列进球者和助攻者，主队在左、客队在右
  const nat = r.native, natOk = nat && nat.status === "ok";
  const simTeam = (tid) => (!natOk && r.ratings && r.ratings.teams && r.ratings.teams[String(tid)]) || null;
  const assists = (tid) => natOk
    ? nat.players.filter((p) => p.team === tid && p.stats.assists).map((p) => ({ pid: p.pid, name: p.name, n: p.stats.assists }))
    : simTeam(tid) ? simTeam(tid).filter((p) => p.assists).map((p) => ({ pid: p.pid, name: p.name, n: p.assists }))
    : cup && !(r.players || []).length ? (cup.assists || []).filter((a) => a.team === tid)
    : (r.players || []).filter((p) => p.team === tid && p.assists).map((p) => ({ pid: p.pid, name: p.name, n: p.assists }));
  // 进球者 / 助攻者的头像：电脑队球员用他们真正出场的那张卡（模拟评分里的 face），不是原生球员头像
  const faceOf = (x) => { if (x.face || !simR) return x; const hit = [...(simR.teams[String(f.home)] || []), ...(simR.teams[String(f.away)] || [])].find((p) => p.pid && String(p.pid) === String(x.pid)); return hit && hit.face ? { ...x, face: hit.face } : x; };
  const who = (x, n, icon) => `<div class="rp-who">${icon}${x.pid ? pface(faceOf(x)) : ""}<b>${esc(x.name)}</b>${n > 1 ? `<i>×${n}</i>` : ""}</div>`;
  const col = (tid, kind) => kind === "g"
    ? (r.scorers || []).filter((g) => g.team === tid).map((g) => who(g, g.goals, gIcon())).join("")     // 含“进球者未记录”行
    : assists(tid).map((a) => who(a, a.n, aIcon())).join("");
  const block = (kind, title) => { const h = col(f.home, kind), a = col(f.away, kind);
    return h || a ? `<div class="rp-blk"><div class="rp-bt">${title}</div>${h}<div class="a">${a}</div></div>` : ""; };     // 单列：主队靠左、客队靠右，名字用满整宽
  const ps = r.players || [], starters = ps.filter((p) => p.sub !== "on"), subs = ps.filter((p) => p.sub === "on");
  const prow = (p) => { const hl = p.goals || p.assists;
    return `<tr${hl ? ' class="hl"' : ""}><td>${pos(p.position, p.position)}</td><td class="name">${pface(p)}${hl ? `<b>${esc(p.name)}</b>` : esc(p.name)}</td><td class="ct">${p.goals ? `<span class="cg">${gIcon()}${p.goals > 1 ? `×${p.goals}` : ""}</span>` : ""}${p.assists ? `<span class="ca">${aIcon()}${p.assists > 1 ? `×${p.assists}` : ""}</span>` : ""}</td></tr>`; };
  const sumG = ps.reduce((a, p) => a + (p.goals || 0), 0), sumA = ps.reduce((a, p) => a + (p.assists || 0), 0);
  const natNote = nat && !natOk ? `<div class="rp-note">球员技术统计：${esc(nat.reason || "没有采集到")}</div>` : "";
  const right = natOk ? rpStatsCard(f)
    : ps.length
    ? `<div class="card"><div class="ch">我方出场<span class="r">${ps.length} 人${sumG || sumA ? ` · 进球 ${sumG} · 助攻 ${sumA}` : ""}</span></div><div class="cb scroll"><table class="rp-tab"><tbody>${starters.map(prow).join("")}${subs.length ? `<tr class="sep"><td colspan="3">替补登场</td></tr>${subs.map(prow).join("")}` : ""}</tbody></table>${natNote}</div></div>`
    : `<div class="card"><div class="ch">比赛信息</div><div class="cb"><div class="empty-note">${r.source === "sim" ? "电脑模拟赛果，没有球员数据" : "这场没有记录球员数据"}</div>${natNote}</div></div>`;
  const simR = !natOk && r.ratings && r.ratings.teams ? r.ratings : null;                  // C2：电脑赛 / 模拟赛的模拟评分
  const simAll = simR ? [...(simR.teams[String(f.home)] || []).map((p) => ({ ...p, team: f.home })), ...(simR.teams[String(f.away)] || []).map((p) => ({ ...p, team: f.away }))] : [];
  const best = natOk ? nat.players.find((p) => p.best && p.rating != null) : simAll.find((p) => p.best) || null;   // 批次C：全场最佳（评分最高、出场够长）
  const events = (best ? `<div class="rp-blk rp-mvp"><div class="rp-bt">全场最佳</div><div class="rp-who${best.team === f.away ? " a" : ""}">${crest(best.team, "sm")}${pface(best)}<b>${esc(best.name)}</b>${rpRt(best.rating)}</div></div>` : "")
    + block("g", "进球") + block("a", "助攻");
  const simCard = () => { const colR = (tid) => (simR.teams[String(tid)] || []).map((p) => `<div class="rp-sr${p.best ? " best" : ""}${p.started ? "" : " sub"}"${p.mine && p.pid ? ` data-player="${esc(p.pid)}"` : ""}>${pface(p)}<span>${esc(p.name)}</span>${p.goals ? `${gIcon()}${p.goals > 1 ? `<small>×${p.goals}</small>` : ""}` : ""}${p.assists ? `${aIcon()}${p.assists > 1 ? `<small>×${p.assists}</small>` : ""}` : ""}${p.started ? "" : `<i class="rp-sub">替补</i>`}${p.best ? `<i class="rp-best">★</i>` : ""}${rpRt(p.rating)}</div>`).join("");
    return `<div class="card"><div class="ch">球员评分<span class="r">模拟评分</span></div><div class="cb scroll"><div class="rp-sim"><div><div class="rp-st-h">${crest(f.home, "sm")}</div>${colR(f.home)}</div><div><div class="rp-st-h">${crest(f.away, "sm")}</div>${colR(f.away)}</div></div><div class="rp-note">${esc(simR.note || "")}</div></div></div>`; };
  const solo = !natOk && !ps.length && !simR;                                // 没有任何球员数据：只留中间卡，居中，不放空的大框
  return `<div class="view v-report v-rp3${solo ? " solo" : ""}">
    <div class="card rp-mid ${rs || ""}" style="--hc:${tcolor(f.home)};--ac:${tcolor(f.away)}"><div class="cb scroll">
      <div class="rp-sb"><span data-team="${f.home}" title="${esc(tname(f.home))}">${crest(f.home, "lg")}</span><div class="rp-sc"><b class="num">${r.home_goals} : ${r.away_goals}</b>${rs ? `<i class="res ${rs}">${RES[rs]}</i>` : ""}</div><span data-team="${f.away}" title="${esc(tname(f.away))}">${crest(f.away, "lg")}</span></div>
      <div class="rp-meta">${meta}</div>${tieNote}${tags.length ? `<div class="rp-tags">${tags.map(([x, c]) => `<u class="${c}">${x}</u>`).join("")}</div>` : ""}
      ${rpPossession(r, f.home, f.away)}${events || `<div class="empty-note">${tot ? "进球者未记录" : "双方都没有进球"}</div>`}${solo ? `<div class="rp-note" style="text-align:center">${r.source === "sim" ? "电脑模拟赛果，没有球员数据" : "这场没有记录球员数据"}</div>${natNote}` : ""}
    </div></div>
    ${solo ? "" : simR ? simCard() : right}</div>`;
}
// E307 批次B（2026-11-15）：结算时从游戏里读到的逐人技术统计＋14×10 活动热区（宿主 iml_match_stats）。只显示真采到的数字；
// 没采到时上面的旧卡片写原因。评分是批次 C，这里不出分。点“我方/对方”切队，点一行看这名球员的热区（只重画本卡，不整页重绘）。
const rpState = {};
// 进球＝小足球、助攻＝球鞋（2026-11-15 用户：“进球的标志用一个小足球；助攻不要用‘助’，用一个鞋子”）。行内小图标，尺寸由 .ic-g / .ic-a 控制
const gIcon = () => `<span class="ic-g" title="进球"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.6" fill="#101010" stroke="#fff" stroke-width="1.4"/><g fill="#fff" stroke="#fff" stroke-width=".8" stroke-linejoin="round"><polygon points="12,8.25 9.38,6.35 10.38,3.28 13.62,3.28 14.62,6.35"/><polygon points="15.57,10.84 16.57,7.77 19.8,7.77 20.8,10.84 18.18,12.74"/><polygon points="14.2,15.03 17.44,15.03 18.44,18.11 15.82,20.01 13.21,18.11"/><polygon points="9.8,15.03 10.79,18.11 8.18,20.01 5.56,18.11 6.56,15.03"/><polygon points="8.43,10.84 5.82,12.74 3.2,10.84 4.2,7.77 7.43,7.77"/></g></svg></span>`;
const aIcon = () => `<span class="ic-a" title="助攻"><svg viewBox="0 0 24 24"><path d="M2.8 16.6c0-.9.6-1.6 1.5-2l5.6-2.6 2.3-5.3 3 1.3 2.2-3 3.9 2c.6.3.8 1 .5 1.6l-2.7 5.4c-.6 1.1-1.5 1.9-2.7 2.3L5.7 19.2c-1.6.5-2.9-.4-2.9-2.6z" fill="currentColor"/><path d="M8.2 12.4l2.2 4M11.2 10.8l2.2 4" stroke="#1c1c1e" stroke-width="1.4" stroke-linecap="round"/></svg></span>`;
const RP_COLS = [[gIcon(), (s) => s.goals], [aIcon(), (s) => s.assists], ["射门", (s) => `${s.shots}/${s.shots_on_target}`], ["传球", (s) => `${s.passes}/${s.passes_completed}`],
  ["抢断", (s) => `${s.tackles}/${s.tackles_won}`], ["拦截", (s) => s.interceptions], ["触球", (s) => s.touches]];   // 射门=射门/射正，传球/抢断=次数/成功（表下注明）
const rpMore = (s) => [`盘带 ${s.dribbles}/${s.dribbles_completed}`, `直塞 ${s.through_balls}/${s.through_completed}`, `夺回 ${s.recoveries}`, `丢失 ${s.possession_lost}`,
  s.crosses ? `传中 ${s.crosses}/${s.crosses_completed}` : "", s.clearances ? `解围 ${s.clearances}` : "", s.fouls ? `犯规 ${s.fouls}` : "",
  s.yellow_cards ? `黄牌 ${s.yellow_cards}` : "", s.red_cards ? `红牌 ${s.red_cards}` : "", s.gk_on_target_faced ? `扑救 ${s.gk_saves}/${s.gk_on_target_faced}` : ""].filter(Boolean).join(" · ");
function rpStatsCard(f) { return `<div class="card rp-stats" data-rpfx="${esc(f.id)}">${rpInner(f)}</div>`; }
// E307 批次C：自有评分（宿主 iml_match_rating）。没分时说明原因，不显示 0
const RP_Q = { not_played: "未出场", too_short: "出场不足 15 分钟", no_time: "缺出场时间" };
const rpRt = (v, lg) => v == null ? `<em class="rt rt-n${lg ? " lg" : ""}">—</em>` : `<em class="rt ${v >= 8 ? "rt-a" : v >= 7 ? "rt-b" : v >= 6 ? "rt-c" : "rt-d"}${lg ? " lg" : ""}">${v.toFixed(1)}</em>`;
function rpInner(f) {
  const n = f.result.native, st = rpState[f.id] || (rpState[f.id] = { mine: true, pick: null });
  const rows = n.players.filter((p) => p.mine === st.mine).sort((a, b) => (a.sub === "on") - (b.sub === "on"));
  if (!rows.some((p) => p.player_key === st.pick)) st.pick = ([...rows].sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1))[0] || {}).player_key || null;   // 默认选本队评分最高的人
  const pick = rows.find((p) => p.player_key === st.pick), opp = f.home === me() ? f.away : f.home, tid = st.mine ? me() : opp, pi = pick && pick.rating_info;
  const ts = (n.team_stats || {})[String(tid)] || {};
  const cell = (v) => (v === 0 || v === "0/0" ? `<span class="muted">${v}</span>` : esc(String(v)));
  const tr = (p) => `<tr class="${p.player_key === st.pick ? "on" : ""}${p.sub === "on" ? " sub" : ""}" data-rpp="${esc(p.player_key)}"><td class="name"><div class="rp-nm">${pface(p)}<span>${esc(p.name)}</span>${p.best ? `<i class="rp-best" title="全场最佳">★</i>` : ""}${p.sub === "on" ? `<i class="rp-sub">替补</i>` : ""}</div></td><td class="rtc">${rpRt(p.rating)}</td>${RP_COLS.map(([, fn]) => `<td>${cell(fn(p.stats))}</td>`).join("")}</tr>`;
  const sw = `<span class="rp-sw"><button class="chip${st.mine ? " on" : ""}" data-rpside="1" title="${esc(tname(me()))}">${crest(me(), "sm")}我方</button><button class="chip${st.mine ? "" : " on"}" data-rpside="0" title="${esc(tname(opp))}">${crest(opp, "sm")}对方</button></span>`;
  const top = pick ? `<div class="rp-top"><div class="rp-heat"><canvas data-rpheat="${pick.heat.join(",")}"></canvas><div class="rp-hl"><span>本方球门</span><span class="rp-lg"><i>低</i><u></u><i>高</i></span><span>进攻方向</span></div></div>
      <div class="rp-pi"><div class="rp-pn">${pface(pick, "lg")}<div><b>${esc(pick.name)}</b><small>${pick.sub === "on" ? "替补登场 · " : ""}${pi && pi.minutes_est != null ? `约 ${Math.round(pi.minutes_est)} 分钟` : `热区采样 ${pick.heat_total} 次`}${pi && pi.group ? ` · ${pi.group}` : ""}</small></div>${rpRt(pick.rating, true)}</div>
      ${pick.rating == null ? `<div class="rp-why muted">${esc((pi && RP_Q[pi.quality]) || "没有评分")}</div>` : (pi && pi.reasons && pi.reasons.length ? `<div class="rp-why">${pi.reasons.map((x) => `<span class="${x.delta >= 0 ? "up" : "dn"}">${esc(x.label)} ${x.delta >= 0 ? "+" : ""}${x.delta.toFixed(1)}</span>`).join("")}</div>` : "")}
      <div class="rp-more">${rpMore(pick.stats).split(" · ").map((x) => `<span>${esc(x)}</span>`).join("")}</div></div></div>` : "";
  return `<div class="ch">球员数据${sw}<span class="r">${ts.pass_accuracy != null ? `传球成功率 ${ts.pass_accuracy}% · ` : ""}射门 ${ts.shots || 0}/${ts.shots_on_target || 0}</span></div>
    <div class="cb scroll">${top}
    <table class="rp-tab rp-st"><thead><tr><th class="name">球员</th><th class="rtc">评分</th>${RP_COLS.map(([h]) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map(tr).join("")}</tbody></table>
    <div class="rp-note">射门＝射门/射正，传球、抢断＝次数/成功。${esc(n.heat_note || "")}${n.rating_note ? `<br>${esc(n.rating_note)}` : ""}</div></div>`;
}
// 热成像风格（2026-11-15 用户）：每格按强度画一个柔和光斑叠加成强度场，再按热成像色带上色（深蓝→青→绿→黄→橙→红）。
// 只是显示方式：原始分辨率仍是 14×10 格，颜色按本人最大值归一化，不同球员之间不可比。
let RP_PAL = null;
function rpPalette() {
  if (RP_PAL) return RP_PAL;
  const c = document.createElement("canvas"); c.width = 256; c.height = 1;
  const g = c.getContext("2d"), gr = g.createLinearGradient(0, 0, 256, 0);
  [[0, "#1a1a8c"], [.2, "#0050ff"], [.4, "#00c8e6"], [.56, "#52e04a"], [.7, "#ffe600"], [.85, "#ff7800"], [1, "#ff1e28"]].forEach(([o, k]) => gr.addColorStop(o, k));
  g.fillStyle = gr; g.fillRect(0, 0, 256, 1);
  return (RP_PAL = g.getImageData(0, 0, 256, 1).data);
}
function rpPaint(cv) {
  const v = cv.dataset.rpheat.split(",").map(Number), w = cv.clientWidth || 300, h = Math.round(w * 10 / 14 * 0.68), dpr = window.devicePixelRatio || 1;
  const W = Math.round(w * dpr), H = Math.round(h * dpr);
  cv.width = W; cv.height = H; cv.style.height = h + "px";
  const x = cv.getContext("2d");
  x.fillStyle = "#0b1f16"; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 7; i++) if (i % 2) { x.fillStyle = "rgba(255,255,255,.025)"; x.fillRect(i * W / 7, 0, W / 7, H); }   // 草皮条纹
  const off = document.createElement("canvas"); off.width = W; off.height = H;
  const o = off.getContext("2d"), cw = W / 14, ch = H / 10, rad = Math.max(cw, ch) * 1.45, max = Math.max(1, ...v);
  for (let a = 0; a < 14; a++) for (let b = 0; b < 10; b++) {
    const c = v[a * 10 + b]; if (!c) continue;
    const px = (a + .5) * cw, py = (b + .5) * ch, g = o.createRadialGradient(px, py, 0, px, py, rad);
    g.addColorStop(0, `rgba(0,0,0,${(.5 * c / max).toFixed(3)})`); g.addColorStop(1, "rgba(0,0,0,0)");
    o.fillStyle = g; o.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
  const img = o.getImageData(0, 0, W, H), d = img.data, pal = rpPalette();
  let peak = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > peak) peak = d[i];
  if (peak) for (let i = 0; i < d.length; i += 4) {
    const t = Math.round(d[i + 3] / peak * 255); if (t < 10) { d[i + 3] = 0; continue; }
    const k = t * 4; d[i] = pal[k]; d[i + 1] = pal[k + 1]; d[i + 2] = pal[k + 2]; d[i + 3] = Math.min(230, 50 + t * .8);
  }
  o.putImageData(img, 0, 0); x.drawImage(off, 0, 0);
  x.strokeStyle = "rgba(255,255,255,.45)"; x.lineWidth = Math.max(1, dpr);
  const L = (fn) => { x.beginPath(); fn(); x.stroke(); };
  L(() => x.rect(.5, .5, W - 1, H - 1)); L(() => { x.moveTo(W / 2, 0); x.lineTo(W / 2, H); }); L(() => x.arc(W / 2, H / 2, H * .15, 0, Math.PI * 2));
  L(() => x.rect(.5, H * .21, W * .14, H * .58)); L(() => x.rect(W - W * .14 - .5, H * .21, W * .14, H * .58));
  L(() => x.rect(.5, H * .36, W * .05, H * .28)); L(() => x.rect(W - W * .05 - .5, H * .36, W * .05, H * .28));
}
function rpBind(el) {
  const f = fxCache[el.dataset.rpfx]; if (!f || !f.result || !f.result.native) return;
  const st = rpState[f.id];
  $$("[data-rpside]", el).forEach((b) => b.onclick = (e) => { e.stopPropagation(); st.mine = b.dataset.rpside === "1"; st.pick = null; sound("cursor"); el.innerHTML = rpInner(f); rpBind(el); });
  $$("[data-rpp]", el).forEach((row) => row.onclick = (e) => { e.stopPropagation(); st.pick = row.dataset.rpp; sound("cursor"); el.innerHTML = rpInner(f); rpBind(el); });
  $$("canvas[data-rpheat]", el).forEach(rpPaint);
}
/* ================= 规划中的分区 ================= */
function viewPlan(sec, tabName) {
  if (bizFailed.size) return viewBizError(tabName);
  const [title, desc, items] = PLANS[sec];
  return `<div class="view v-plan">
    <div class="card plan-hero" style="--i:0"><span class="big">${svg(sec === "home" ? "home" : sec, 1.2)}</span>
      <small>暂无数据</small><b>${esc(tabName || title)}</b><p>${esc(desc)}</p></div>
    <div class="card" style="--i:1"><div class="ch">这里会显示</div><div class="cb scroll"><ul class="plist">${items.map(([a, b]) => `<li><i></i><div>${esc(a)}<span>${esc(b)}</span></div></li>`).join("")}</ul></div></div></div>`;
}

// 读取失败（不是“没有数据”，更不是 0）：说清楚并给重试
function viewBizError(tabName, msg = "") {
  return `<div class="view v-plan" style="grid-template-columns:minmax(0,1fr)"><div class="card plan-hero" style="--i:0"><span class="big">${svg("bell", 1.2)}</span>
    <small>读取失败</small><b>${esc(tabName || "经营数据")}</b><p>这一页的数据暂时取不到${msg ? `（${esc(msg)}）` : ""}。金额、球员和报价都没有变化，稍后重试即可。</p>
    <button class="btn pri" data-bizretry>重试</button></div></div>`;
}
/* ================= FM 式谈判单（2026-11-14）=================
   用户：“这个UI做好一点吧”“这种UI”（续约 / 发起报价弹窗截图）“做成类FM的那种感觉吧 现在太简陋了”。
   转会与合同弹窗统一成一张“谈判单”：左栏球员卡（所属俱乐部色渐变、大头像、能力/潜力、关键事实），右栏分节条款
   （步进输入、快捷按钮、分段选择）、图形条（预算占用、薪资结构、对比要价）、对方说的话（体育总监 / 经纪人 / 球员的反馈气泡）。
   外壳仍是 mkDialog（第 4 个参数 "fm"）；这里只有拼装与绑定的小部件，各弹窗的业务在 50-/55- 文件里。 */
/* 星级（2026-11-14 用户：“不应该显示能力和潜力具体数值 应该显示个星级就好了 … 参照下FM”）：别队球员的能力 / 潜力按星级显示，½～5 星。潜力是球探的区间：实心到下限、空心到上限。
   2026-11-15 用户：“身价是正常，但是他这个星星、能力跟潜力就有点怪怪的”——以前 3 星＝我队最强 11 人的平均 CA、一星 9 CA，传奇卡阵容（平均 CA 167.8）让市场 68% 的人只有半星。
   现在是全联赛统一的绝对刻度：ref＝服务端 star_ref（3 星的 CA，iml_ability.STAR_MID＝148），一星＝star_step（14）CA；和我队比强弱另看 squad_ca（mkVsUs）。 */
const starStep = () => (typeof BIZ !== "undefined" && BIZ.market && BIZ.market.star_step) || 3;   // W6-c2：服务端给“一星＝多少 CA”（旧服务端没有：3 点总评）
const starVal = (ov, ref) => (ref == null || ov == null ? null : Math.max(0.5, Math.min(5, Math.round((3 + (ov - ref) / starStep()) * 2) / 2)));
function starsHtml(v, hi = null, cls = "") {
  if (v == null) return `<span class="muted">—</span>`;
  const top = hi != null ? Math.max(v, hi) : v; let h = "";
  for (let i = 1; i <= 5; i++) h += `<i class="${v >= i ? "f" : v >= i - 0.5 ? (top >= i ? "hp" : "h") : top >= i ? "p" : top >= i - 0.5 ? "ph" : "e"}"></i>`;
  return `<span class="rstars ${cls}" title="${top > v ? `${v}～${top} 星` : `${v} 星`}">${h}</span>`;
}
function fmWho(p, { color, crest = "", tag = "", facts = [] } = {}) {
  return `<aside class="fm-who" style="--pc:${color || "var(--club)"}">
    <div class="fm-top">${crest}${tag ? `<span class="fm-tag">${tag}</span>` : ""}</div>
    <div class="fm-face">${pface(p, "lg")}</div>
    <b class="fm-name">${esc(p.name || p.player || "")}</b><small class="fm-sub">${esc(posLabel(p.position) || "")}${p.age != null ? ` · ${p.age} 岁` : ""}</small>
    <div class="fm-ab">${p.stars ? `<span><i>能力</i>${starsHtml(p.stars.ab)}</span><span><i>潜力</i>${starsHtml(p.stars.lo, p.stars.hi, "pot")}</span>`
      : `${p.overall != null ? `<span><i>能力</i>${ovr(p.overall)}</span>` : ""}${p.potential != null ? `<span><i>潜力</i>${ovr(p.potential)}</span>` : ""}`}</div>
    <dl class="fm-facts">${facts.filter(([, v]) => v != null && v !== "" && v !== "—").map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl></aside>`;
}
const fmSheet = (who, main, cls = "") => `<div class="fm-sheet${cls ? ` ${cls}` : ""}">${who}<div class="fm-main">${main}</div></div>`;
const fmSec = (title, inner, side = "") => `<section class="fm-sec">${title ? `<h4><span>${title}</span>${side ? `<em>${side}</em>` : ""}</h4>` : ""}${inner}</section>`;
const fmInl = (label, inner) => `<div class="fm-inl"><span>${label}</span>${inner}</div>`;       // 一行：小标签＋控件（省一行段标题，一屏放得下）
// 对方说的话：tone = "" 中性 / "bad" 拒绝或警告 / "good" 好消息
const fmQuote = (who, text, tone = "") => `<div class="fm-q ${tone}"><i>${svg("person", 1.8)}</i><div><small>${who}</small><p>${text}</p></div></div>`;
// 步进输入：− [数字] 单位 +；min/max 由 input 自己约束
function fmStep(id, val, { step = 1, min = 0, max = null, dec = 0, unit = "" } = {}) {
  return `<div class="fm-step" data-st="${step}" data-dec="${dec}"><button type="button" data-d="-1" aria-label="减少">−</button><input id="${id}" type="number" inputmode="decimal" step="${step}" min="${min}"${max != null ? ` max="${max}"` : ""} value="${val}"><em>${unit}</em><button type="button" data-d="1" aria-label="增加">+</button></div>`;
}
const fmSeg = (name, opts, cur) => `<div class="fm-seg" data-seg="${name}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${String(v) === String(cur) ? "on" : ""}">${l}</button>`).join("")}</div>`;
const fmTiles = (tiles) => `<div class="fm-tiles">${tiles.map(([k, v, c]) => `<div class="fm-tile"><small>${k}</small><b class="num"${c ? ` style="color:${c}"` : ""}>${v}</b></div>`).join("")}</div>`;
// 进度条：base（已有，灰）＋ add（这一笔，彩色）＋ cap 竖线（上限 / 要价 / 身价）；fmMeterSet 每次输入变化时重画
// drive＝对应步进输入框的 id：这根条可以拖动（2026-11-14 用户：“报价条能不能做成那种可以拖动的”），拖到哪里输入框就是多少（对齐步长、受 min/max 约束）
const fmMeter = (id, drive = null) => `<div class="fm-meter${drive ? " drag" : ""}" id="${id}"${drive ? ` data-drive="${drive}"` : ""}><div class="tr"${drive ? ` role="slider" aria-label="拖动调整"` : ""}><i class="b"></i><i class="a"></i><s></s></div><div class="lb"><span></span><b></b></div></div>`;
function fmMeterSet(el, { base = 0, add = 0, cap = null, max = null, label = "", value = "", tone = "", limit = true }) {   // limit=false：cap 只是参考线（如身价），越过不算超限
  if (!el) return;
  const m = Math.max(max || cap || 0, base + add, 1e-9), pb = Math.min(100, base / m * 100);
  const tr = $(".tr", el), a = $(".a", tr), s = $("s", tr);
  $(".b", tr).style.width = `${pb}%`; a.style.left = `${pb}%`; a.style.width = `${Math.max(0, Math.min(100 - pb, add / m * 100))}%`;
  if (cap != null) { s.style.display = ""; s.style.left = `${Math.min(100, cap / m * 100)}%`; } else s.style.display = "none";
  el.classList.toggle("over", limit && cap != null && tone !== "ok" && base + add > cap + 1e-9);
  el.dataset.tone = tone; $(".lb span", el).innerHTML = label; $(".lb b", el).innerHTML = value;
  el.dataset.span = Math.max(max || cap || 0, 1e-9); el.dataset.base = base;        // 拖动的刻度：固定用 max（不随这一笔变），拖动时条不会跳
}
// 绑定一张谈判单里的步进、分段与快捷按钮（[data-fill="id:value"]）；任一变化调 onChange
function fmBind(el, onChange) {
  const ch = () => onChange && onChange();
  $$(".fm-step", el).forEach((w) => { const inp = $("input", w), st = +w.dataset.st, dec = +w.dataset.dec;
    $$("button", w).forEach((b) => b.onclick = () => { const d = +b.dataset.d, cur = +inp.value || 0;          // 对齐到步长：240.8 → +0.5 = 241.0
      let v = (d > 0 ? Math.floor(cur / st + 1e-9) + 1 : Math.ceil(cur / st - 1e-9) - 1) * st;
      if (inp.min !== "") v = Math.max(+inp.min, v); if (inp.max !== "") v = Math.min(+inp.max, v); inp.value = v.toFixed(dec); sound("cursor"); ch(); });
    inp.addEventListener("input", ch); });
  $$(".fm-seg", el).forEach((g) => $$("button", g).forEach((b) => b.onclick = () => { $$("button", g).forEach((x) => x.classList.toggle("on", x === b)); sound("cursor"); ch(); }));
  $$("[data-fill]", el).forEach((b) => b.onclick = () => { const [id, v] = b.dataset.fill.split(":"); const inp = $(`#${id}`, el); if (inp) { inp.value = v; sound("cursor"); ch(); } });
  // 可拖动的条：按下即跳到该位置，按住拖动连续调整；鼠标与触屏都用 pointer 事件（手机 WebView 支持），松手时一声
  $$(".fm-meter[data-drive]", el).forEach((mt) => { const inp = $(`#${mt.dataset.drive}`, el), tr = $(".tr", mt); if (!inp || !tr) return;
    const w = inp.closest(".fm-step"), st = w ? +w.dataset.st || 1 : 1, dec = w ? +w.dataset.dec || 0 : 0;
    const set = (e) => { const r = tr.getBoundingClientRect(), f = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
      let v = Math.round((f * (+mt.dataset.span || 0) - (+mt.dataset.base || 0)) / st) * st;
      if (inp.min !== "") v = Math.max(+inp.min, v); if (inp.max !== "") v = Math.min(+inp.max, v);
      const t = Math.max(0, v).toFixed(dec); if (inp.value !== t) { inp.value = t; ch(); } };
    tr.addEventListener("pointerdown", (e) => { e.preventDefault(); try { tr.setPointerCapture(e.pointerId); } catch (_) {} mt.classList.add("dragging"); set(e); });
    tr.addEventListener("pointermove", (e) => { if (mt.classList.contains("dragging")) set(e); });
    const end = () => { if (mt.classList.contains("dragging")) { mt.classList.remove("dragging"); sound("cursor"); } };
    tr.addEventListener("pointerup", end); tr.addEventListener("pointercancel", end); tr.addEventListener("lostpointercapture", end); });
}
// 报价对比要价的文字（2026-11-14 用户：“给一个拒绝的概率吧 不要低于要价就拒绝 而且这个概率不明着写出来 … 续约和转会都是这样”）：
// 只描述差距，不写会不会被拒、不写概率——低于要价对方也可能接受（服务端 iml_terms.accept_chance / 俱乐部的隐藏底线）
const gapTxt = (r, what) => (r >= 1 ? `达到${what}` : r >= 0.95 ? `接近${what}` : r >= 0.88 ? `比${what}低一些` : r >= 0.8 ? `和${what}差距明显` : `远低于${what}`);
const fmTone = (r) => (r >= 1 ? "ok" : r >= 0.9 ? "mid" : "low");
/* “他的看法”（E334，2026-11-16 用户：“改成类FM的这种”）：FM 的谈判单是边改条款边看到每一项对方满不满意——✓ 满意 / … 还可以谈 / ✕ 不行，
   每项带一句原因和加成百分比，最后一句结论，再给对方的还价（点一下填进去）。数据来自服务端的只读预览（市场 /api/market/terms/preview、
   续约 /api/contract/preview）；只给状态与结论，不写接受概率（用户 2026-11-14 规定隐藏）。预览失败（旧宿主）就整块不显示。 */
const FEED_ICON = { ok: "✓", talk: "…", no: "✕" };
const ADJ_ZH = { role: "定位", club: "俱乐部", years: "年限", expiry: "到期年", gap: "未兑现", relationship: "留队关系", competition: "竞争合同" };
// 2026-11-16 用户：“信息太挤了 看法都在下面谁看得到”——紧凑成两行、放在周薪条正下方：①结论＋每项一个小标签（✓/…/✕ ＋几个字 ＋ +x%，点一下看原因）②还价按钮
// 2026-11-16 用户：“他的看法要放在主要位置 放最下面怎么看 而且有点简陋了”——改成右栏的一整张“看法”卡：大结论（图标＋颜色）＋逐项（标签、百分比、原因）＋还价按钮
const fmFeed = (id) => `<div class="fm-feed" id="${id}" hidden><div class="fd-v"></div><ul class="fd-i"></ul><div class="fd-c"></div></div>`;
const FEED_LABEL = { wage: "周薪", role: "队内定位", club: "俱乐部", years: "合同年限", cap: "周薪上限", expiry: "到期年", gap: "未兑现", relationship: "留队关系", competition: "竞争合同" };
// 2026-11-16 用户：结论用表情——笑脸 / 思考 / 尴尬；“emoji 太丑了”→ 自绘扁平 SVG 脸（和界面的红黄绿同色，不依赖系统 emoji 字体）
const faceSvg = (fill, feat) => `<svg class="fm-face-ic" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14.5" fill="${fill}"/><g fill="none" stroke="#15171b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${feat}</g></svg>`;
const FEED_FACE = {
  yes: faceSvg("var(--win)", `<circle cx="11" cy="13" r=".9" fill="#15171b"/><circle cx="21" cy="13" r=".9" fill="#15171b"/><path d="M9.5 18.5c1.6 3.6 11.4 3.6 13 0"/>`),
  maybe: faceSvg("var(--draw)", `<circle cx="11.5" cy="14" r=".9" fill="#15171b"/><circle cx="21.5" cy="14" r=".9" fill="#15171b"/><path d="M9 9.5l4-1.4M19.5 8.6l4 1.2" stroke-width="1.8"/><path d="M12 21.5h8"/>`),
  no: faceSvg("var(--loss)", `<circle cx="10.5" cy="14" r=".9" fill="#15171b"/><circle cx="19.5" cy="14" r=".9" fill="#15171b"/><path d="M9.5 21c1.4-1.5 2.4-1.5 3.8 0s2.4 1.5 3.8 0 2.4-1.5 3.4 0"/><path d="M25 7.5c1.8 2.2 2.6 3.6 2.6 4.8a2.6 2.6 0 0 1-5.2 0c0-1.2.8-2.6 2.6-4.8z" fill="#bfe6ff" stroke="none"/>`),
};
const FEED_HEAD = { yes: [FEED_FACE.yes, "他愿意签"], maybe: [FEED_FACE.maybe, "还可以谈"], no: [FEED_FACE.no, "差距较大"] };
const fmAdj = (parts) => (parts || []).map((p) => `${ADJ_ZH[p.kind] || p.kind} ${p.sign || "+"}${p.pct}%`).join(" · ");
// 定位卡（2026-11-16 用户：“太拥挤了 没有美感”）：只留四样——名字＋状态标签、一个大价格、一行小字（基础价与加成）、首发占比；其余写进悬停说明
const fmRoleCard = (o) => `<button type="button" class="fm-role${o.on ? " on" : ""}" data-role="${o.r}" title="${esc(`${o.share}${o.tip ? ` · ${o.tip}` : ""}`)}"><span class="rh"><b>${o.name}</b>${o.tags || ""}</span><strong class="rp">${o.price}</strong><small class="rs">${o.sub}</small><small class="rm">${o.share}</small></button>`;
const fmCounterTxt =(c, roleZh) => `${roleZh[c.role] ? roleZh[c.role] + " " : ""}€${c.wage}K${c.years ? ` · ${c.years}年` : ""}`;
function fmFeedSet(el, d, roleZh, pick) {
  if (!el) return; if (!d || d.error || !d.items) { el.hidden = true; return; }
  el.hidden = false; el.dataset.verdict = d.verdict || "";
  const items = d.items.slice(); if (d.over_cap && !items.some(x => x.key === "cap")) items.push({ key: "cap", state: "no", short: "超出周薪上限", text: d.over_cap });
  const head = FEED_HEAD[d.verdict] || ["", d.verdict_text || ""];
  $(".fd-v", el).innerHTML = `<i>${head[0]}</i><b>${esc(d.verdict_text || head[1])}</b>`;
  $(".fd-i", el).innerHTML = items.map((i) => `<li class="${i.state}"><i>${FEED_ICON[i.state] || "·"}</i><div><b>${esc(FEED_LABEL[i.key] || i.short || "")}${i.pct && i.state !== "ok" ? `<em>+${i.pct}%</em>` : ""}</b><span>${esc(i.text || "")}</span></div></li>`).join("");
  const box = $(".fd-c", el), cs = d.verdict === "yes" ? [] : [["还价", d.counter], ["或", d.alt]].filter(([, c]) => c && c.wage);
  box.innerHTML = cs.map(([k, c], n) => `<button type="button" class="chip" data-cn="${n}"><small>${k}</small>${esc(fmCounterTxt(c, roleZh || {}))}</button>`).join("");
  $$("[data-cn]", box).forEach((b) => b.onclick = () => { sound("cursor"); pick && pick(cs[+b.dataset.cn][1]); });
}
// 条款一变就向服务端要一次预览（防抖 250ms；只认最新一次的回复）
// onData（可选，2026-11-17 转会签约界面）：拿到预览后再交给调用方一份（竞争合同对比板读其中 competition 一项的领先 / 落后）
function fmFeedLoader(el, url, payload, roleZh, pick, onData) {
  let timer = 0, seq = 0;
  return () => { clearTimeout(timer); timer = setTimeout(async () => { const mine = ++seq; let r = null;
    try { r = await post(url, payload()); } catch (e) { r = null; }
    if (mine === seq && document.body.contains(el)) { fmFeedSet($(".fm-feed", el), r, roleZh, pick); if (onData) onData(r); } }, 250); };
}
const fmSegVal = (el, name) => { const b = $(`[data-seg="${name}"] button.on`, el); return b ? b.dataset.v : null; };
/* ================= 经营层页面（数据：/api/biz/*；服务端没有这一块时显示规划说明，读取失败时显示重试） ================= */
const KIND = {
  transfer: ["转会", "var(--gold)", "transfer"], injury: ["伤病", "var(--loss)", "med"], board: ["董事会", "var(--blue)", "person"],
  growth: ["成长", "var(--win)", "up"], form: ["状态", "var(--gold)", "up"], finance: ["财务", "var(--gold)", "coin"], match: ["比赛", "var(--ink2)", "ball"], contract: ["合同", "var(--draw)", "doc"],
};
const kindOf = (k) => KIND[k] || ["消息", "var(--ink2)", "bell"];
// E365（2026-11-18 用户：“球员相关的新闻可以显示他的小头像”）：消息带 pid＝单人头像（右下角类别小徽标）；带 people＝最多 3 张叠放头像；都没有才用类别图标。
// people = [{pid, name, note, tone: up/dn/warn, team?}]（iml_biz 只读字段，旧宿主没有就退回原样）
const ibxPeople = (m) => (m.people || []).filter((p) => p && p.pid);
function ibxAv(m, big) {
  const [, col, ic] = kindOf(m.kind), ppl = ibxPeople(m), badge = `<em class="ibk" style="--k:${col}">${svg(ic, 2.2)}</em>`;
  if (m.pid) return `<span class="ibav${big ? " big" : ""}" style="--k:${col}">${pface({ pid: m.pid })}${badge}</span>`;
  if (ppl.length) { const show = ppl.slice(0, ppl.length > 3 ? 2 : 3), more = ppl.length - show.length;
    return `<span class="ibav stack n${show.length + (more ? 1 : 0)}${big ? " big" : ""}" style="--k:${col}">${show.map((p) => pface(p)).join("")}${more ? `<i class="pf ibmore">+${more}</i>` : ""}${badge}</span>`; }
  return `<span class="ico${big ? " big" : ""}" style="color:${col}">${svg(ic)}</span>`;
}
function msgHtml(m, attrs = "") {
  return `<div class="msg${m.unread ? " unread" : ""}" ${attrs}>${ibxAv(m)}<div><p>${esc(m.title)}</p><small>${esc(kindOf(m.kind)[0])} · ${esc(m.when || "")}</small></div></div>`;
}
const later = (txt = "示例数据，暂不能操作") => `data-todo="${esc(txt)}" data-sound="ok"`;
const gaugeColor = (v) => v >= 70 ? "var(--win)" : v >= 45 ? "var(--draw)" : "var(--loss)";

// ---- 主页 · 通知
let ibxKind = "all", ibxSel = null;
// 消息 id 多数是数字，留队关系事件是 "relationship:…" 字符串（iml_finance）——以前一律 +id 变成 NaN，那类消息点不开（E365 修）
const ibxId = (v) => (/^\d+$/.test(String(v)) ? +v : String(v));
// 已读记在本机 localStorage（服务端只按“最近一轮”给 unread；消息 id 稳定，见 iml_biz.inbox）；示例数据不记
const IBX_KEY = "iml-inbox-read";
function ibxRead() { try { return new Set(JSON.parse(localStorage.getItem(IBX_KEY) || "[]")); } catch (e) { return new Set(); } }
function ibxMark(ids) {
  if (!BIZ.inbox || BIZ.inbox.demo || !ids.length) return;
  try { const s = ibxRead(); ids.forEach((i) => s.add(i)); localStorage.setItem(IBX_KEY, JSON.stringify([...s].slice(-400))); } catch (e) { /* 存不了就只在本次会话里已读 */ }
}
// 通知页（2026-11-13 重做）：左侧按未读/更早分组，每条带类别色条、标题、正文摘要；右侧是详情卡（类别色头部、正文、相关页面按钮、上一条/下一条）。
// 数据只有 kind/title/body/when/unread，所以详情里不编造额外字段；按钮只跳到已有页面（转会的拒绝/还价/接受仍是“经营层上线后可用”）。
function ibxRow(x, sel, isNew) {
  const [kn, col] = kindOf(x.kind);
  return `<div class="ibr${sel ? " sel" : ""}${isNew ? " new" : ""}" data-ibx="${x.id}" style="--k:${col}">${ibxAv(x)}<div class="ibt"><b>${esc(x.title)}</b>${x.body ? `<span class="ibp">${esc(x.body)}</span>` : ""}<small><u>${esc(kn)}</u>${esc(x.when || "")}</small></div>${isNew ? `<i class="ibd"></i>` : ""}</div>`;
}
const IBX_LINK = { transfer: [["查看报价", "transfer:2"]], injury: [["球队 · 伤病", "squad:4"]], contract: [["球队 · 合同", "squad:3"]], board: [["董事会", "home:3"]],
  growth: [["成长记录", "training:2"]], form: [["查看阵容", "squad:1"], ["个人训练", "training:1"]], finance: [["财务概览", "finance:0"]], match: [["查看阵容", "squad:1"], ["赛季日程", "season:2"]] };
async function viewInbox(name) {
  const d = await biz("inbox"); if (!d) return viewPlan("home", name);
  const kinds = ["all", ...new Set(d.items.map((m) => m.kind))];
  const list = d.items.filter((m) => ibxKind === "all" || m.kind === ibxKind);
  if (!list.some((m) => m.id === ibxSel)) ibxSel = list.length ? list[0].id : null;
  const m = d.items.find((x) => x.id === ibxSel), fresh = new Set(list.filter((x) => x.unread).map((x) => x.id));   // 进页面时的未读，用于分组（点开后才标已读）
  if (m && m.unread) { m.unread = false; ibxMark([m.id]); }
  const unreadN = d.items.filter((x) => x.unread).length, cnt = (k) => d.items.filter((x) => k === "all" || x.kind === k).length;
  const row = (x) => ibxRow(x, x.id === ibxSel, fresh.has(x.id));
  const newer = list.filter((x) => fresh.has(x.id)), older = list.filter((x) => !fresh.has(x.id));
  const rows = (newer.length ? `<div class="ibg">未读 ${newer.length}</div>${newer.map(row).join("")}` : "") + (older.length ? `<div class="ibg">${newer.length ? "更早" : "全部消息"}</div>${older.map(row).join("")}` : "");
  const idx = m ? list.findIndex((x) => x.id === m.id) : -1, prev = idx > 0 ? list[idx - 1] : null, next = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
  let detail = `<div class="empty-note">选一条消息</div>`;
  if (m) {
    const [kn, col, ic] = kindOf(m.kind), links = IBX_LINK[m.kind] || [];
    const acts = (m.kind === "transfer" ? `<button class="btn" ${later()}>拒绝</button><button class="btn" ${later()}>还价</button><button class="btn" ${later()}>接受</button>` : "")
      + links.map(([txt, go], i) => `<button class="btn${i === 0 && m.kind !== "transfer" ? " pri" : ""}" data-tab="${go}">${esc(txt)} ›</button>`).join("");
    // 详情：单人消息的大头像可点开球员页；多人消息在正文下列“相关球员”（头像＋名字＋这条消息里他的变化），点一行打开球员页
    const ppl = ibxPeople(m), mine = me(), TONE = { up: "tag-up", dn: "tag-dn", warn: "tag-warn" };
    const head = m.pid ? `<span class="ibav big pf-go" style="--k:${col}"${pgo({ pid: m.pid }, mine)}>${pface({ pid: m.pid })}<em class="ibk" style="--k:${col}">${svg(ic, 2.2)}</em></span>` : ibxAv(m, true);
    const who = ppl.length ? `<div class="ibpl"><div class="ibg">相关球员 ${ppl.length}</div>${ppl.map((p) => `<div class="ibpr"${pgo(p, p.team ?? mine)}>${pface(p)}<b>${esc(p.name)}</b>${p.note ? `<span class="${TONE[p.tone] || "tag-up"}">${esc(p.note)}</span>` : ""}<i>›</i></div>`).join("")}</div>` : "";
    detail = `<div class="ibh" style="--k:${col}">${head}<div><small>${esc(kn)} · ${esc(m.when || "")}</small><b>${esc(m.title)}</b></div></div>
      <div class="cb scroll ibb"><p>${esc(m.body || "这条消息没有更多说明。")}</p>${who}</div>
      <div class="iba">${acts}<span class="ibn"><button class="btn" data-ibx="${prev ? prev.id : ""}" ${prev ? "" : "disabled"} aria-label="上一条">‹</button><em>${idx + 1} / ${list.length}</em><button class="btn" data-ibx="${next ? next.id : ""}" ${next ? "" : "disabled"} aria-label="下一条">›</button></span></div>`;
  }
  return `<div class="view v-inbox">
    <div class="card inbox" style="--i:0"><div class="filters">${kinds.map((k) => `<button class="chip${k === ibxKind ? " on" : ""}" data-ibk="${k}">${k === "all" ? "全部" : kindOf(k)[0]}<b>${cnt(k)}</b></button>`).join("")}${unreadN ? `<button class="chip ibread" data-ibread>全部已读</button>` : ""}</div>
      <div class="cb scroll">${rows || `<div class="empty-note">没有消息</div>`}</div></div>
    <div class="card ibd-card" style="--i:1">${detail}</div></div>`;
}
// ---- 球队 · 合同 / 伤病 / 青训
async function squadRows() {
  const [t, x] = await Promise.all([team(me()), biz("squad")]);
  if (!x) return null;
  return [...t.squad, ...t.reserve].map((p) => ({ ...p, ...(x.players[String(p.pid)] || {}) }));
}
/* ---- 合同操作（2026-11-14，M4 批 7）：续约（球员要价、年限、周薪上限）/ 解约（赔偿剩余周薪的一半）。服务端 iml_finance；周薪一律 K / 周。 ---- */
// M6-E2：定位兑现——“主力 · 首发 6/10 ✓”；不足 4 场写“还在观察”。r＝服务端 iml_terms.role_table 的一行（没有许诺的球员为 null）
const roleTag = (r) => !r ? "" : `${ROLE_ZH[r.role]} · ${r.judged ? `参与 ${r.participation ?? r.starts}/${r.games} ${r.met ? "✓" : "✗"}` : `参与 ${r.participation ?? r.starts}/${r.games} · 还在观察`}`;
const roleCls = (r) => !r || !r.judged ? "" : r.met ? "up" : r.gap >= 2 ? "dn" : "warn";
async function ctRenew(pid) {
  const ps = await squadRows(), p = ps && ps.find((x) => String(x.pid) === String(pid)); if (!p) return;
  const sq = await biz("squad"), cur = 2026 + (S.career.season || 1); let years = 3;
  const q = await post("/api/contract/quote", { card: p.pid });                 // M6-E2：每个定位的要价、本季兑现情况
  const quoted = q && !q.error && q.want, roles = quoted ? q.roles : [];
  if (quoted && q.talk && !q.talk.can_offer) {
    const t = q.talk;
    return mkDialog("续约进度", fmSheet(fmWho(p, { facts: [["现周薪", kfmt(p.wage)]] }),
      fmQuote("经纪人", esc(t.text || "等待答复")) + fmSec("", `<p>${t.state === "pending" ? `预计 ${esc(t.reply_on)} 答复，推进日期后查看。` : `本轮谈判已结束${t.cooldown_until ? `，${esc(t.cooldown_until)} 后可再谈` : ""}。`}</p>`)), [{ label: "关闭" }], "fm");
  }
  let role = quoted ? (q.role || "starter") : null;
  const ask = (r = role) => (quoted ? Math.ceil(q.want[r] * (q.duration_by_year?.[String(years)]?.factor || 1) - 1e-9) : p.demand);
  const wageIn = () => Math.max(0, Math.round(+$("#ct-wage").value || 0)), ending = p.until <= cur;
  // FM 式谈判单（2026-11-14 用户：“做成类FM的那种感觉吧”）：经纪人开价、周薪对比要价、年限分段与续到年份、薪资结构条；E2 加定位与兑现
  const who = fmWho(p, { color: tcolor(me()), crest: `<span class="fm-cl">${crest(me(), "sm")}${esc(tname(me()))}</span>`, tag: ending ? "本季到期" : "",
    facts: [["现周薪", kfmt(p.wage)], ["合同到", `${p.until}.06`], ["定位", quoted && q.kept ? roleTag(q.kept) : quoted && q.role ? ROLE_ZH[q.role] : "未定"]] });
  const kept = quoted && q.kept, short = kept && kept.judged && kept.gap > 0;
  const voice = short
    ? fmQuote("经纪人", `你许诺他是<b>${ROLE_ZH[kept.role]}</b>，本季参与折算为 ${kept.participation ?? kept.starts}/${kept.games} 场（替补按⅓计，已知伤缺不计机会）。${kept.gap >= 2 ? "按原来的定位，他不会再降价续约了——要么给更低的定位，要么给足周薪。" : "想按原定位续约，周薪得再高一些（未兑现每差一档 +10%）。"}`, "bad")
    : fmQuote("经纪人", `${ending ? "合同这个赛季就到期了。" : ""}想留下他，${quoted ? `按“${ROLE_ZH[role]}”定位他希望周薪 <b class="gold">${kfmt(ask())}</b> 左右` : `他希望周薪 <b class="gold">${kfmt(p.demand)}</b> 左右`}。`, ending ? "bad" : "");
  const SHARE = { core: "参与 70%+（替补按⅓计）", starter: "参与 50%+（替补按⅓计）", rotation: "参与 20%+（替补按⅓计）", prospect: "参与 10%+（替补按⅓计）" };
  // E334：要价本来就是真实价（到期年 +10%、定位系数、未兑现 +10%/档），这里把它拆开写：基础 = 市场周薪，加成逐项列出
  const card = (r) => { const d = q.detail && q.detail[r];
    const adj = d && d.parts.length ? fmAdj(d.parts) : "";
    return fmRoleCard({ r, on: r === role, name: ROLE_ZH[r], price: kfmt(q.want[r]), share: SHARE[r], tip: adj ? `基础 ${kfmt(d.base)} · ${adj}` : "",
      tags: (q.firm || []).includes(r) ? `<u class="warn">要价不降</u>` : r === q.role ? `<u class="now">现在</u>` : "",
      sub: adj ? `基础 ${kfmt(d.base)} · ${esc(adj.split(" · ")[0])}` : "要价" }); };
  // 2026-11-16 用户：“要在一个屏幕内把所有信息展示出来，不要上下滑动”——两栏：左＝定位＋薪资结构，右＝周薪＋年限＋他的看法
  const main = `<div class="fm-cols three${quoted ? "" : " no-roles"}"><div class="fm-c">${quoted ? fmSec("队内定位", `<div class="fm-roles">${roles.map(card).join("")}</div>`) : ""}${voice}</div>
      <div class="fm-c">${fmSec("新周薪", `<div class="fm-row">${fmStep("ct-wage", ask(), { step: 1, min: 1, unit: "K € / 周" })}
        <span class="fm-quick" id="ct-wq"></span></div>${fmMeter("ct-ask", "ct-wage")}`)}${fmInl("合同年限", `${fmSeg("years", [1, 2, 3, 4, 5].map((y) => [y, `${y}年`]), years)}<small class="fm-note" id="ct-until"></small>`)}${fmSec("", fmMeter("ct-pay"))}</div>
      <div class="fm-c fm-opin">${fmSec("他的看法", fmFeed("ct-feed"))}</div></div>`;
  const el = mkDialog("续约", fmSheet(who, main + fmSec("谈判安排", `<p>${esc(q?.attitude?.text || "愿意商谈续约")}${q?.relationship?.observed ? ` · ${esc(q.relationship.reason)}` : ""} ${q?.talk?.text ? ` · 上次答复：${esc(q.talk.text)}` : ""} · 隔天答复 · 本轮剩余 ${q?.talk?.offers_left ?? 3} 次报价</p>`), "wide"),
    [{ label: "取消" }, { label: "送出报价", pri: true, fn: async () => { const r = await post("/api/contract/renew", { card: p.pid, years, wage: wageIn(), role }); if (mkFail(r)) return false; sound("ok"); await mkAfter(`${p.name} 的续约报价已送出，预计 ${r.reply_on} 答复`); } }], "fm");
  const quick = () => { const w = ask(); $("#ct-wq", el).innerHTML = `<button class="chip sm" data-fill="ct-wage:${w}">按要价</button><button class="chip sm" data-fill="ct-wage:${Math.round(w * 1.1)}">+10%</button>`; };
  const paint = () => { years = +fmSegVal(el, "years") || years; const w = wageIn(), want = ask(), r = w / Math.max(1, want);
    $$(`[data-role]`, el).forEach((b) => { $(".rp", b).textContent = kfmt(ask(b.dataset.role)); });
    const d = w - p.wage;
    $("#ct-until", el).textContent = `续到 ${cur + years - 1}.06 · ${d >= 0 ? "涨薪" : "降薪"} ${kfmt(Math.abs(d))}/周 · 每季${d >= 0 ? "新增" : "节省"} ${money(Math.abs(d) * 52 / 1000, 1)}`;
    fmMeterSet($("#ct-ask", el), { add: w, cap: want, max: want * 1.5, tone: fmTone(r), label: gapTxt(r, quoted ? `${ROLE_ZH[role]}要价` : "他的期望"), value: `${Math.round(r * 100)}%` });
    fmMeterSet($("#ct-pay", el), { base: sq.payroll - p.wage, add: w, cap: sq.cap, max: sq.cap * 1.05, tone: "mid", label: "周薪合计 / 上限", value: `${kfmt(sq.payroll - p.wage + w)} / ${kfmt(sq.cap)}` });
    quick(); fmBind($("#ct-wq", el), paint); feed(); };
  const feed = fmFeedLoader(el, "/api/contract/preview", () => ({ card: p.pid, years: +fmSegVal(el, "years") || years, wage: wageIn(), role }), ROLE_ZH, (c) => applyCounter(c));
  const setRole = (r) => { role = r; $$("[data-role]", el).forEach((x) => x.classList.toggle("on", x.dataset.role === role)); };
  const applyCounter = (c) => { if (c.role && roles.includes(c.role)) setRole(c.role); $("#ct-wage", el).value = c.wage;
    if (c.years) $$('[data-seg="years"] button', el).forEach((x) => x.classList.toggle("on", x.dataset.v === String(c.years))); paint(); };
  fmBind(el, paint);
  $$("[data-role]", el).forEach((b) => b.onclick = () => { setRole(b.dataset.role); sound("cursor"); $("#ct-wage", el).value = ask(); paint(); });
  paint();
}
// E487：约谈不满的球员——答应多上场（兑现加信任、食言更糟）或请他再等等（信任够才听得进去）
async function ctTalk(pid) {
  const [ps, d] = await Promise.all([squadRows(), biz("talks")]), p = ps && ps.find((x) => String(x.pid) === String(pid)), t = d && d.players[String(pid)]; if (!p || !t) return;
  const full = d.open >= d.max_open, off = !!t.blocked;
  const say = async (choice) => { const r = await post("/api/talks/talk", { card: p.pid, choice }); if (mkFail(r)) return false;
    sound(r.result === "refused" ? "back" : "ok"); await mkAfter(""); if (r.result === "refused") toast("他听不进去，对你更不信任了"); };
  const body = `<div class="mk-dl tk"><div class="tk-who">${pface(p)}<b>${esc(p.name)}</b><span class="${t.state === "seeking" ? "dn" : "warn"}">${t.state === "seeking" ? "希望转会" : "留队存疑"}</span><small>满意 <b class="num">${t.satisfaction}</b>　信任 <b class="num">${t.trust}</b></small></div>
    <p>${esc(t.reason)}</p>${off ? `<p class="warn">${esc(t.blocked)}</p>` : `<ul>
    <li><b>答应多上场</b>接下来 ${d.games} 场联赛参与 ${d.need} 场（首发算 1，替补算 ⅓，伤停不算）。做到了他更信任你，做不到会更糟，全队士气也会下降。${full ? `<em class="warn">你已经有 ${d.open} 个承诺没兑现，暂时不能再答应。</em>` : ""}</li>
    <li><b>请他再等等</b>信任 ${d.patience_trust} 以上才听得进去，${t.listens ? "他现在愿意听。" : "他现在不会听。"}</li></ul>`}</div>`;
  mkDialog("约谈", body, off ? [{ label: "关闭" }] : [{ label: "取消" }, { label: "请他再等等", fn: () => say("patience") }, { label: "答应多上场", pri: true, off: full, fn: () => say("promise") }]);
}
async function ctRelease(pid) {
  const ps = await squadRows(), p = ps && ps.find((x) => String(x.pid) === String(pid)); if (!p || p.release_fee == null) return;
  const who = fmWho(p, { color: tcolor(me()), crest: `<span class="fm-cl">${crest(me(), "sm")}${esc(tname(me()))}</span>`, facts: [["周薪", kfmt(p.wage)], ["合同到", `${p.until}.06`], ["身价", money(p.value, 1)]] });
  const main = fmQuote("董事会", `解约要付合同剩余周薪的一半作为赔偿，从转会预算里出。<b>他会立即离队，不能撤销。</b>`, "bad")
    + fmSec("这笔账", fmTiles([["解约赔偿", money(p.release_fee, 1), "var(--loss)"], ["每周省下", kfmt(p.wage), "var(--win)"], ["一季省下", money(p.wage * 52 / 1000, 1), "var(--win)"]]));
  mkDialog("解约", fmSheet(who, main),
    [{ label: "取消" }, { label: `解约 · 付 ${money(p.release_fee, 1)}`, pri: true, warn: true, fn: async () => { const r = await post("/api/contract/release", { card: p.pid }); if (mkFail(r)) return false; sound("ok"); await mkAfter(`已解约 ${r.name}，赔偿 ${money(r.fee, 1)}`); } }], "fm");
}
// E321 青训（2026-11-16 用户定规则）：每季 3 月 15 日青训日，全库真人抽成 16～17 岁新人（服务端 iml_youth）。
// 页面：待揭晓的新人按顺序连播 ytReveal，播完告诉服务端；学员卡片可回放；队伍满时的新人在“等待签约”里签。
function ytArg(r) {      // 服务端给 id / 名称，队色和简称由前端补（同其它页面的 tcode / tcolor）
  // 卡上没有俱乐部（传奇卡、国家队卡）：立牌写我们自己的俱乐部——他进的是我们的青训营（用户不要问号）
  const own = me(), c = r.club && r.club.id ? { ...r.club, code: r.club.code || tcode(r.club.id), c: tcolor(r.club.id) } : { id: own, name: tname(own), code: tcode(own), c: tcolor(own) };
  return { ...r, club: c, nation: r.nation || {} };
}
async function ytPlayPending() {
  const d = await biz("youth"); if (!d || !d.pending_reveal || !d.pending_reveal.length) return;
  for (const r of d.pending_reveal) await ytReveal(ytArg(r));
  await post("/api/youth/revealed", { cards: d.pending_reveal.map((r) => r.pid) }).catch(() => null);
  delete BIZ.youth; quietDraw = true; draw();
}
// 2026-11-26 E401：卡面合成不出（404）时原来 img 只是 visibility:hidden，露出 .ytc-art 的近黑底＝一块黑。现在：先试游戏自带小头像，再不行画一块
// 带位置（或名字首字）的渐变色块，任何情况下都不是黑的。data-pid / data-ph 由调用处给出（避免把字符串拼进 JS 引号里）。
const ART_FAIL = "if(!this.dataset.f){this.dataset.f=1;this.src='/img/player/'+this.dataset.pid+'.png'}else{this.replaceWith(Object.assign(document.createElement('i'),{className:'ytc-ph',textContent:this.dataset.ph||'?'}))}";
async function viewYouth(name) {
  const d = await biz("youth");
  if (!d || d.error) return `<div class="view v-plan" style="grid-template-columns:minmax(0,1fr)">
    <div class="card plan-hero" style="--i:0"><span class="big">${svg("squad", 1.2)}</span><small>暂未开放</small><b>青训</b>
      <p>青训营还没有开放，目前不会产出新人。</p>
      <div><button class="btn" data-ytdemo title="青训出人时的揭晓演出（样例球员，不会进队）">预览出人演出</button></div></div></div>`;
  // 2026-11-16 用户“青训营的 UI 太简陋”：左侧青训营面板（队徽、学员数、下一次青训日倒计时、待揭晓时的卡背堆＋揭晓按钮），
  // 右侧学员卡用真卡面缩略图＋能力→潜力成长条，卡边一抹档位色（同揭晓演出的六档颜色，不写档位名）
  const pend = d.pending_reveal || [], wait = d.waiting || [], ac = d.academy || [], own = me();
  const [nm, nd] = (d.next_day || d.youth_day).slice(5).split("-").map(Number);
  const days = d.days_to == null ? "—" : Math.max(0, d.days_to);
  const side = `<aside class="card yt-side" style="--i:0;--yt-crest:url('/img/emblem/${own}.png')">
      <div class="yt-crest"><img src="/img/emblem/${own}.png" alt="" onerror="this.style.visibility='hidden'"><div><small>ACADEMY</small><b>青训营</b><span>${esc(tname(own))}</span></div></div>
      <div class="yt-stats"><div><span class="num">${ac.length}</span><small>学员</small></div><div><span class="num">${d.new_this_season || 0}</span><small>本季新人</small></div><div><span class="num">${days}</span><small>天后青训日</small></div></div>
      <div class="yt-next">${svg("cal", 1)}<span>下一次青训日</span><b>${nm} 月 ${nd} 日</b><em>${d.intake[0]}～${d.intake[1]} 人</em></div>
      ${wait.length ? `<button class="yt-waitbtn" data-ytwait title="队伍满员时进不了队的新人：签约或放弃"><span class="num">${wait.length}</span><span class="yt-wb-t"><b>等待签约</b><small>队伍满员时进不了队的新人</small></span><i>›</i></button>` : ""}
      ${pend.length
        ? `<button class="yt-cta" data-ytplay><span class="yt-stack">${pend.slice(0, 4).map((_, i) => `<i style="--k:${i};background-image:url('/img/emblem/${own}.png')"></i>`).join("")}</span>
            <span class="yt-cta-t"><b>揭晓新人</b><small>${pend.length} 名新人等待揭晓</small></span></button>`
        : `<p class="yt-note">每个赛季迎来一批 16～17 岁的新人，从球员库里抽出真实球员。按潜力成长，上场越多长得越快。</p>
           <button class="btn sm yt-demo" data-ytdemo title="样例球员，不会进队">预览出人演出</button>`}
    </aside>`;
  const card = (y, i) => {
    // 还没揭晓的新人：只显示卡背（用户要的是开包的惊喜，揭晓前名单上不能先露出名字和卡面）
    if (y.revealed === false) return `<div class="ytc ytc-hid" style="--i:${i}" data-ytplay title="点击揭晓"><div class="ytc-art ytc-back" style="background-image:url('/img/emblem/${own}.png')"></div>
      <div class="ytc-body"><div class="ytc-top"><span class="muted">第 ${y.season} 季新人</span></div><b class="ytc-name">待揭晓</b><small class="muted">点击揭晓这名新人</small></div></div>`;
    const hi = y.potential_range ? y.potential_range[1] : y.potential || y.overall, lo = y.potential_range ? y.potential_range[0] : hi, base = 40;
    const pct = (v) => Math.max(0, Math.min(100, (v - base) / Math.max(1, hi - base) * 100));
    return `<div class="ytc" style="--i:${i};--tc:${YT_TIER_C[y.tier] || "var(--line2)"}">
      <div class="ytc-art"><img src="/img/card/${y.pid}.png" alt="" loading="lazy" data-pid="${y.pid}" data-ph="${esc(posLabel(y.position) || String(y.name || "?").slice(0, 1))}" onerror="${ART_FAIL}"></div>
      <div class="ytc-body">
        <div class="ytc-top">${pos(y.position)}<span title="第 ${y.season} 季入营">${y.age} 岁</span>
          <div class="ytc-acts">${y.reveal ? `<button class="ytc-replay ytc-play" data-yt="${y.pid}" title="揭晓回放" aria-label="揭晓回放">${svg("play", 0.9)}</button>` : ""}<button class="ytc-replay ytc-rel" data-ytrelease="${y.pid}" title="放走这名学员（按合同解约，付剩余周薪的一半）">放走</button></div></div>
        <b class="ytc-name" data-player="${y.pid}">${esc(y.name)}</b>
        <div class="ytc-num"><span><small>能力</small>${ovr(y.overall)}</span><span class="ytc-to">→</span><span><small>潜力</small><span class="num">${lo === hi ? hi : `${lo}–${hi}`}</span></span>${y.up ? `<em class="up">本季 +${y.up}</em>` : ""}</div>
        <div class="ytc-bar"><s style="left:${pct(lo)}%"></s><i style="width:${pct(y.overall)}%"></i></div>
        ${talentChips(y.talent)}      </div></div>`;
  };
  const list = ac.length ? `<div class="ytgrid">${ac.map(card).join("")}</div>`
    : `<div class="yt-empty"><span>${svg("squad", 1.4)}</span><b>还没有青训出身的球员</b><small>青训日到来时，新人会出现在这里</small></div>`;
  return `<div class="view yt-view">${side}<section class="yt-main">
    <div class="card yt-list" style="--i:2"><div class="ch">学员<span class="r">潜力为球探预估，观察越久越准</span></div><div class="cb scroll">${list}</div></div></section></div>`;
}
// 2026-11-17 用户：“等待签约做成二级菜单吧 要按钮进入 不然太占空间了”——左栏按钮打开这个弹窗；签约 / 放弃都在弹窗里，做完原地刷新，没人了自动关。
// 放弃＝点一下变“确认放弃”，3 秒内再点才执行（不再叠第二个弹窗）。成功不弹提示（2026-11-14 用户）。
async function ytWaitOpen() {
  delete BIZ.youth;
  const d = await biz("youth"), wait = (d && d.waiting) || [];
  quietDraw = true; draw();
  if (!wait.length) { $$("#mkdlg").forEach((e) => e.remove()); return; }
  // 2026-11-17 用户“等待签约希望可以点进去看到球员的数据吧”：点一行展开他的卡面、能力→潜力、年龄、天赋方向、各能力组（服务端 iml_youth.waiting_facts）。
  // 还没揭晓的新人不露名字和数据（同学员卡），只给“去揭晓”。
  const tal = (w) => Object.fromEntries((w.talent || []).map((t) => [t.group, t.kind]));
  const det = (w) => { const pr = w.potential_range, t = tal(w);
    return `<div class="yw-det"><div class="yw-art"><img src="/img/card/${w.pid}.png" alt="" loading="lazy" data-pid="${w.pid}" data-ph="${esc(posLabel(w.position) || String(w.name || "?").slice(0, 1))}" onerror="${ART_FAIL}"></div><div class="yw-info">
      <div class="yw-kv"><span><small>能力</small>${ovr(w.overall)}</span><span class="ytc-to">→</span><span><small>潜力</small><b class="num">${pr ? (pr[0] === pr[1] ? pr[1] : `${pr[0]}–${pr[1]}`) : "—"}</b></span><span><small>年龄</small><b class="num">${w.age ?? "—"}</b></span></div>
      ${talentChips(w.talent)}
      <div class="yw-groups">${(w.groups || []).map((g) => `<div class="yw-g ${t[g.group] || ""}"><span>${esc(g.name)}</span><i><s style="width:${Math.max(0, Math.min(100, (g.value - 30) / 69 * 100))}%"></s></i><b class="num">${g.value}</b></div>`).join("")}</div>
    </div></div>`; };
  const row = (w) => w.revealed === false
    ? `<div class="yw-item"><div class="ywait"><span class="muted">第 ${w.season} 季新人</span><b>待揭晓</b><button class="btn sm" data-wplay>去揭晓</button></div></div>`
    : `<div class="yw-item" data-wopen="${w.pid}"><div class="ywait" style="--tc:${YT_TIER_C[w.tier] || "var(--line2)"}">${pos(w.position)}<b title="点开看数据">${esc(w.name)}</b>
      <span class="yw-ovr">${ovr(w.overall)}</span><i class="yw-chev">›</i><button class="btn sm pri" data-wsign="${w.pid}">签约</button><button class="ywait-x" data-wdecl="${w.pid}" title="不花钱，放弃后不能再签">放弃</button></div>${det(w)}</div>`;
  const el = mkDialog(`等待签约 · ${wait.length} 人`, `<p class="dlg-p">点新人看数据。队伍满员先放走一人再签；放弃不花钱，但不能再签。</p>
      <div class="ytw-list">${wait.map(row).join("")}</div>`, [{ label: "关闭" }]);
  $$("[data-wopen] .ywait", el).forEach((r) => r.onclick = (e) => { if (e.target.closest("button")) return; const it = r.parentElement; sound("cursor");
    const open = !it.classList.contains("open"); $$(".yw-item.open", el).forEach((x) => x.classList.remove("open")); it.classList.toggle("open", open); });
  $$("[data-wplay]", el).forEach((b) => b.onclick = () => { $$("#mkdlg").forEach((e) => e.remove()); sound("page"); ytPlayPending(); });
  $$("[data-wsign]", el).forEach((b) => b.onclick = async () => { b.disabled = true; const r = await post("/api/youth/sign", { card: +b.dataset.wsign });
    if (mkFail(r)) { b.disabled = false; return; } sound("ok"); ytWaitOpen(); });
  $$("[data-wdecl]", el).forEach((b) => b.onclick = async () => {
    if (!b.classList.contains("arm")) { sound("cursor"); b.classList.add("arm"); b.textContent = "确认放弃"; setTimeout(() => { if (b.isConnected) { b.classList.remove("arm"); b.textContent = "放弃"; } }, 3000); return; }
    b.disabled = true; const r = await post("/api/youth/decline", { card: +b.dataset.wdecl }); if (mkFail(r)) { b.disabled = false; return; } sound("ok"); ytWaitOpen(); });
}
const YT_TIER_C = ["#9fb2c6", "#3fd68c", "#4ea8ff", "#c86bff", "#f2c14e", "#ffe6a8"];      // signing3d.js TIERS 的颜色（T2～T7）
// 2026-11-17 用户“显示出来”：青训新人的天赋方向（服务端 iml_growth.talent_view，档案 v2 才有）——强项／次强项／弱项三个小标签，名称放 title
// 圆点里用符号不用“强/次/弱”：页面多语言是按文本节点整段替换，单字“次”在词库里已是计数单位（times），会被误译
const TALENT_T = { strong: ["▲", "天赋强项：这组能力扣得少、长得最快"], second: ["△", "次强项：长得比一般快"], weak: ["▼", "弱项：这组能力起点低、长得慢"] };
function talentChips(t, cls = "") {
  if (!Array.isArray(t) || !t.length) return "";
  return `<div class="tal ${cls}">${t.map((x) => `<span class="tal-c ${x.kind}" title="${esc((TALENT_T[x.kind] || ["", ""])[1])}"><i>${(TALENT_T[x.kind] || ["·"])[0]}</i>${esc(x.name)}</span>`).join("")}</div>`;
}
// ---- 主页 · 董事会（E486：目标、奖励、警告、可选解雇；服务端 iml_board）
async function viewBoard(name) {
  const d = await biz("club"); if (!d || !d.board) return viewPlan("home", name);
  // 目标状态（2026-11-14 体验评审 U04）：赛季中只报进度（目前达标 / 仍在竞争 / 落后目标），赛季结束才有“达成 / 未达成”；
  // 早季宽容＝仍在竞争，不是达成。旧服务端的 ok/risk 按进度口径显示，避免把宽容翻成“达成”。
  const b = d.board, ST = { met: ["目前达标", "var(--win)"], chasing: ["仍在竞争", "var(--draw)"], behind: ["落后目标", "var(--loss)"],
    done: ["达成", "var(--win)"], fail: ["未达成", "var(--loss)"], ok: ["目前达标", "var(--win)"], risk: ["仍在竞争", "var(--draw)"] };
  const st = (o) => ST[o.state] || ["—", "var(--ink3)"];
  const isNew = b.active != null;                       // 旧服务端没有这些字段：只显示信任和目标
  const status = !isNew ? null : b.sacked ? ["已被解雇", "var(--loss)"] : !b.active ? ["下季开始考核", "var(--ink3)"]
    : b.under_warning ? [b.sacking ? "警告中 · 不达标会被解雇" : "警告中", "var(--loss)"] : b.trust < 40 ? ["有被警告的风险", "var(--draw)"] : null;
  return `<div class="view bd-view">
    <div class="card plan-hero bd-hero" style="--i:0"><small>董事会信任</small><b class="num" style="color:${gaugeColor(b.trust)}">${b.trust}</b>
      <div class="bar" style="height:6px"><i data-w="${b.trust}" style="--c:${gaugeColor(b.trust)}"></i></div>
      <p>本季目标：<b>${esc(b.target)}</b><br>${b.final ? "最终评价" : "目前评价"}：<b>${esc(b.verdict)}</b></p>
      ${status ? `<span class="bd-tag" style="--c:${status[1]}">${status[0]}</span>` : ""}
      ${isNew ? bdWhy(b) : ""}
      ${b.sacked ? `<button class="btn pri bd-job" data-jobs>看看其他球队的邀请</button>` : ""}
      ${isNew ? `<button class="bd-sw${b.sacking ? " on" : ""}" role="switch" aria-checked="${b.sacking}" data-bdsack="${b.sacking ? 0 : 1}" ${b.sacked || (b.final && b.sacking) ? "disabled" : ""}><span>允许被解雇</span><i></i></button>` : ""}</div>
    <div class="card" style="--i:1"><div class="ch">赛季目标<span class="r">${b.final ? "本季最终结果" : "赛季中为进度，赛季结束才定结果"}</span></div><div class="cb scroll">
      ${b.objectives.map((o) => `<div class="obj"><i style="background:${st(o)[1]}"></i><div><b>${esc(o.text)}</b><span>${esc(o.note || "")}</span></div><em style="color:${st(o)[1]}">${st(o)[0]}</em></div>`).join("")}
      ${isNew ? bdParts(b) + bdReward(b) + bdPast(b) : ""}</div></div></div>`;
}
const BD_RES = { champion: ["夺冠", "var(--gold)"], over: ["超额完成", "var(--win)"], met: ["达标", "var(--win)"], near: ["差一点", "var(--draw)"], fail: ["未达标", "var(--loss)"] };
// 目标怎么来的：工资名次，上季更好时往上抬
function bdWhy(b) {
  const w = b.why; if (!w) return "";
  const text = w.last ? `工资总额排联赛第 ${w.payroll}，上季拿到第 ${w.last} 名，所以目标定得更高。` : w.safe ? `工资总额排联赛第 ${w.payroll}，董事会只要求留在这个级别。` : `目标按工资总额定：你的球队排联赛第 ${w.payroll}。`;
  return `<p class="bd-note">${text}</p>`;
}
const BD_PART = { league: "联赛成绩", cup: "杯赛冠军", ops: "经营盈亏", wage: "薪资占比" };
// 信任逐项加减：赛季中是“照现在结束”的预计，赛季结束是结算
function bdParts(b) {
  if (!b.parts || (b.final && !b.outcome)) return "";
  return `<div class="bd-sec">${b.final ? "信任怎么算的" : "照目前成绩结束，信任会这样变"}</div><div class="bd-parts">${b.parts.map(([k, n]) =>
    `<span><small>${BD_PART[k]}</small><b class="num" style="color:var(--${n > 0 ? "win" : "loss"})">${n > 0 ? "+" : "−"}${Math.abs(n)}</b></span>`).join("")}<span class="sum"><small>信任</small><b class="num">${b.from} → ${b.heading}</b></span></div>`;
}
// 奖励：赛季打完写实际结果，赛季中写各档金额（服务端按俱乐部收入算）
function bdReward(b) {
  const o = b.outcome, w = b.reward;
  const cell = (n, v, col) => `<span><small>${n}</small><b${col ? ` style="color:${col}"` : ' class="num"'}>${v}</b></span>`;
  if (o) return `<div class="bd-sec">${o.open ? "本季结算（暂定）" : "本季结算"}</div><div class="bd-pay">${cell("联赛", BD_RES[o.result][0], BD_RES[o.result][1])}${cell("下季奖励", o.bonus ? `+${money(o.bonus)}` : "—")}</div>`;
  if (!b.active) return `<div class="bd-sec">奖励</div><p class="bd-note">这个赛季已经开打，奖励和警告从第 ${b.since} 赛季开始计算。</p>`;
  if (!w) return "";
  return `<div class="bd-sec">达标奖励 · 计入下季转会预算</div><div class="bd-pay">${[["达标", w.met], ["超额完成", w.over], ["联赛冠军", w.champion], ["每座欧战奖杯", w.cup], ["国内杯冠军", w.dom]].filter((x) => x[1] != null).map(([n, v]) => cell(n, `+${money(v)}`)).join("")}</div>`;
}
function bdPast(b) {
  if (!b.reviews.length) return "";
  return `<div class="bd-sec">历季评价</div>${b.reviews.map((r) => `<div class="obj"><i style="background:${BD_RES[r.result][1]}"></i><div><b>第 ${r.season} 赛季 · 第 ${r.rank} 名</b><span>${BD_RES[r.result][0]} · 信任 ${r.trust}${r.warned ? " · 收到警告" : ""}</span></div><em class="num">${r.bonus ? `+${money(r.bonus)}` : ""}</em></div>`).join("")}`;
}
const bdCloseDlg = () => { const el = $("#mkdlg"); if (el) el.remove(); };
async function bdSack(on) {
  const apply = async () => {
    const r = await post("/api/board/sacking", { on });
    if (!r || r.error) return toast((r && r.error) || "没能保存，请重试");
    delete BIZ.club; sound("ok"); quietDraw = true; draw();
  };
  if (!on) return apply();
  mkDialog("允许被解雇", `<div class="mk-dl"><p>打开后，如果上季收到董事会警告，这季联赛目标又没有达成，你会被解雇。被解雇后可以接受其他球队的邀请，换一支球队继续。</p><small>赛季打完之前可以随时关闭。</small></div>`,
    [{ label: "取消" }, { label: "打开", pri: true, fn: async () => { bdCloseDlg(); await apply(); } }]);
}
// 赛季总结里的结论一行；旧服务端没有 board 时不显示
function srBoard(b) {
  const o = b && b.outcome; if (!o) return "";
  const end = b.sacked || o.sacked;
  const text = o.sacked && o.open ? "等杯赛结束再决定" : end ? "解除你的职务" : `${BD_RES[o.result][0]}${o.bonus ? ` · 奖励 ${money(o.bonus)}` : ""}${o.warned ? " · 警告" : ""}${o.open ? " · 暂定" : ""}`;      // 还在欧战里：奖杯会改变奖励和去留
  return `<div class="sr-bd${end || o.warned ? " bad" : ""}"><span>董事会</span><b>${text}</b></div>`;
}
// 被解雇：接受其他球队的邀请就能继续（50c-jobs.js）
function srSacked() {
  mkDialog("你被解雇了", `<div class="mk-dl"><p>警告之后，球队仍然没有达成赛季目标，董事会决定更换主教练。</p><p>你可以接受其他球队的邀请，继续这段生涯。</p><small>也可以稍后再决定：在“主页 · 董事会”随时查看邀请。</small></div>`,
    [{ label: "稍后再说" }, { label: "看看其他球队的邀请", pri: true, fn: () => { openJobs(); } }]);
}
// ---- 换队执教（E487，服务端 iml_jobs）：被解雇后、或带队打出好成绩后，其他球队的邀请
async function openJobs() {
  let d = await biz("jobs"); if (!d || d.demo) return toast("邀请暂时不可用");
  if (d.kind && !d.drawn) {
    mkDialog("其他球队的邀请", `<div class="mk-dl"><p>正在联系各家俱乐部…</p></div>`, [{ label: "取消" }]);
    const r = await post("/api/jobs/offers", {});
    if (!$("#mkdlg")) return;                             // 等的时候关掉了
    if (!r || r.error) { bdCloseDlg(); return toast((r && r.error) || "操作失败，请重试"); }
    d = BIZ.jobs = r;
  }
  if (!d.offers.length) return mkDialog("其他球队的邀请", `<div class="mk-dl"><p>这个赛季没有球队来邀请你。</p></div>`, [{ label: "知道了", pri: true }]);
  const intro = d.kind === "sacked" ? "这些球队愿意请你执教。选一支，从下个赛季开始带队。" : "你这个赛季的表现引起了更大球队的注意。也可以留下来，不用回复。";
  const el = mkDialog("其他球队的邀请", `<div class="mk-dl"><p>${intro}</p><div class="jb-list scroll">${d.offers.map((o) =>
    `<button class="jb-o" data-job="${o.team}">${crestId(o.team, o.club.code, o.club.c)}<span class="jb-n"><b>${esc(o.club.name)}</b><small>${esc(o.league_name)}</small></span>
      <span class="jb-f"><small>董事会目标</small><b>${esc(o.target)}</b></span><span class="jb-f"><small>转会预算</small><b class="num">${money(o.budget)}</b></span></button>`).join("")}</div></div>`,
    [{ label: d.kind === "sacked" ? "再想想" : "留在现在的球队" }]);
  $$("[data-job]", el).forEach((b) => b.onclick = () => { sound("page"); jobConfirm(d.offers.find((o) => o.team === +b.dataset.job)); });
}
function jobConfirm(o) {
  mkDialog("接受邀请", `<div class="mk-dl"><div class="who">${crestId(o.team, o.club.code, o.club.c)}<div><b>${esc(o.club.name)}</b><small>${esc(o.league_name)}</small></div></div>
    ${o.stars.length ? `<div class="mk-row"><span>核心球员</span><b class="jb-s">${o.stars.map(esc).join(" · ")}</b></div>` : ""}
    <div class="mk-row"><span>董事会目标</span><b>${esc(o.target)}</b></div><div class="mk-row"><span>转会预算</span><b class="num">${money(o.budget)}</b></div>
    <small>现在的球员、预算和设施都留在原来的球队。教练资料、荣誉和赛季继续累计。确认后直接进入下个赛季，不能反悔。</small></div>`,
    [{ label: "返回", fn: () => { openJobs(); } }, { label: "接受邀请", pri: true, fn: (el) => jobTake(o, el) }]);
}
async function jobTake(o, el) {
  $$(".dlg-b button", el).forEach((b) => { b.disabled = true; }); $(".dlg-b .pri", el).textContent = "正在办理交接…";
  let r = null; try { r = await post("/api/jobs/take", { team: o.team }); } catch (e) { /* 断线：下面提示重试，服务端可以接着办 */ }
  if (!r || r.error || !r.ok) { bdCloseDlg(); delete BIZ.jobs; return toast((r && r.error) || NS_ERR[r && r.reason] || "没能完成换队，请再试一次"); }
  sound("ok"); bdCloseDlg(); closeLayer(true); cur = { sec: "home", tab: 0 }; calMonth = null; histRound = null;
  for (const k of Object.keys(BIZ)) delete BIZ[k];
  screen = "game"; await refresh(true);
}
// 赛季总结：好成绩引来的邀请，放在“进入新赛季”上面，不打断
async function jobHint() {
  const d = await biz("jobs"), go = $("#sr-go");
  if (!go || !d || d.demo || d.kind !== "poach" || (d.drawn && !d.offers.length) || $("#sr-job")) return;
  const b = document.createElement("button"); b.className = "sr-exp"; b.id = "sr-job"; b.textContent = "其他球队的邀请 ›";
  b.onclick = () => { sound("page"); openJobs(); };
  go.parentNode.insertBefore(b, go);
}
// 全球新闻：本联赛已结算记录 + 其他联赛按生涯日期存储的模拟赛果。
// 2026-11-15 改版成足球媒体站样式；2026-11-18 E360 重构（用户：“现在的新闻板块太乱了 信息也点不开 有些新闻看不全 而且重点不明了”，选样稿方案 A）：
//   左边频道（要闻 / 我的俱乐部 / 转会 / 各联赛）→ 中间一行一条的标题列表（要闻频道顶上固定“本周要闻”3 条）→ 右边阅读区显示全文与“查看”跳转。
//   窄屏（≤800px 宽）阅读区改为点开后覆盖整块、带返回。转会频道（用户：“把自由球员里的转会新闻放到新闻里”）是一张转会表（样稿方案 B）。
//   不用容器单位（旧 WebView，见 E359）。
let newsCh = "top", newsShown = 18, newsSel = -1, newsXf = "all";
let newsItems = [];                       // 当前这次渲染的新闻（带 _i 下标），阅读区就地换内容时用
const NEWS_PAGE = 18;
document.addEventListener("click", (event) => {
  // 自由球员页的“转会新闻 ›”：直接打开新闻中心的转会频道
  if (event.target.closest("[data-news-xfer]")) { newsCh = "xfer"; newsXf = "all"; sound("page"); openSec("home", 2); return; }
  if (cur.sec !== "home" || cur.tab !== 2) return;
  const ch = event.target.closest("[data-news-ch]");
  if (ch) {
    const v = ch.dataset.newsCh, next = /^\d+$/.test(v) ? Number(v) : v;
    if (next === newsCh) return;
    newsCh = next; newsShown = NEWS_PAGE; newsSel = -1; sound("cursor"); draw(); return;
  }
  if (event.target.closest("[data-news-more]")) { newsShown += NEWS_PAGE; quietDraw = true; draw(); return; }
  const xf = event.target.closest("[data-nxf]");
  if (xf) { if (xf.dataset.nxf !== newsXf) { newsXf = xf.dataset.nxf; sound("cursor"); quietDraw = true; draw(); } return; }
  if (event.target.closest("[data-news-back]")) { const w = $(".nw"); if (w) w.classList.remove("reading"); sound("cursor"); return; }
  const it = event.target.closest("[data-nid]");
  if (it) { newsOpen(+it.dataset.nid); sound("cursor"); }
});
// 选中一条：只换阅读区与高亮，不重读、不重画整页
function newsOpen(i) {
  newsSel = i;
  const n = newsItems.find((x) => x._i === i), rd = $("#nwRead"), w = $(".nw");
  if (rd) { rd.innerHTML = newsReader(n); rd.scrollTop = 0; bindPage(rd); }
  $$(".nw [data-nid]").forEach((b) => b.classList.toggle("on", +b.dataset.nid === i));
  if (w) w.classList.add("reading");
}
// "2026-08-15" -> "8月15日"；非日期格式（旧存档/预览）原样显示
function newsDay(when) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(when || ""));
  return m ? `${Number(m[2])}月${Number(m[3])}日` : String(when || "");
}
function newsGoLabel(go) {
  return go === "review" ? "赛季总结" : go === "season:0" ? "积分榜" : go.startsWith("squad:4") ? "伤病" : go === "squad:5" || go === "training:3" ? "青训" : go.startsWith("training") ? "成长记录"
    : go.startsWith("transfer") ? "转会" : go.startsWith("squad:3") ? "合同" : go.startsWith("squad:") ? "球员" : "赛程";
}
// 栏目标签：[文字, 颜色类]
const NEWS_TAG = {
  champion: ["夺冠", "gold"], title_secured: ["夺冠", "gold"], leader_change: ["榜首", "gold"], leader_gap: ["榜首", "gold"], title_race: ["争冠", "gold"],
  season_review: ["赛季总结", "gold"], standings: ["积分榜", "gold"], rank_up: ["排名", "green"], rank_down: ["排名", "red"],
  upset: ["爆冷", "amber"], top_clash: ["强强对话", "blue"], round_summary: ["本轮综述", "blue"], round_shutouts: ["本轮综述", "blue"],
  big_win: ["大胜", "green"], heavy_loss: ["惨败", "red"], shootout: ["进球大战", "amber"], goals_draw: ["进球大战", "amber"], goalless: ["战报", "blue"],
  win_run: ["连胜", "green"], home_wins: ["连胜", "green"], away_wins: ["连胜", "green"], unbeaten: ["不败", "green"], home_unbeaten: ["不败", "green"],
  clean_run: ["零封", "green"], scoring: ["火力", "green"], attack_form: ["火力", "green"], first_win: ["首胜", "green"], end_winless: ["走出低谷", "green"],
  end_losses: ["止败", "green"], end_drought: ["破荒", "green"], loss_run: ["连败", "red"], winless: ["不胜", "red"], away_winless: ["不胜", "red"],
  conceding: ["防线", "red"], defense_alarm: ["防线", "red"], goal_drought: ["进球荒", "red"], end_unbeaten: ["不败终结", "red"],
  xfer_free: ["自由身", "purple"], xfer_buy: ["转会", "purple"], xfer_big: ["大额转会", "gold"], xfer_xl: ["跨联赛转会", "purple"],
  signing: ["转会", "purple"], sale: ["转会", "purple"], bid_rejected: ["转会", "purple"], talks_failed: ["转会", "purple"],
  injury: ["伤病", "red"], growth: ["成长", "green"], decline: ["成长", "red"], contract: ["合同", "blue"],
};
const NEWS_WEIGHT = {
  champion: 10, title_secured: 9, season_review: 8, leader_change: 8, upset: 7, top_clash: 7, signing: 7, title_race: 6, big_win: 6, heavy_loss: 6, sale: 6,
  injury: 5, shootout: 5, goals_draw: 4, first_win: 5, end_losses: 5, end_unbeaten: 5, win_run: 5, loss_run: 5, rank_up: 4, rank_down: 4, leader_gap: 4,
  xfer_big: 7, xfer_xl: 6, xfer_buy: 3, xfer_free: 2,
  unbeaten: 4, end_winless: 4, end_drought: 4, growth: 3, contract: 3, standings: 1, bid_rejected: 3, talks_failed: 3,
};
const newsScore = (n) => (NEWS_WEIGHT[n.topic] || (n.topic === "result" ? 1 : 2)) + (n.mine ? 3 : 0);
function newsTag(n) {
  const t = NEWS_TAG[n.topic] || ["战报", "blue"];
  return `<b class="nt nt-${t[1]}">${t[0]}</b>`;
}
function newsGoBtn(n) {
  return n.go ? `<button class="btn" ${n.go === "review" ? 'data-act="review"' : `data-tab="${esc(n.go)}"`}>查看${newsGoLabel(n.go)} ›</button>` : "";
}
function newsDate(n) { return `${esc(newsDay(n.when))}${n.fixture ? ` · 第 ${esc(n.fixture)} 轮` : ""}`; }
// 图片区：关联球队的队徽（最多两支，对阵类并排），球队主色渐变；没有关联球队（本轮综述等）用联赛标志
function newsArt(n, size) {
  const ids = (n.teams || []).slice(0, 2);
  const c1 = ids.length ? tcolor(ids[0]) : "#3a3d45", c2 = ids.length > 1 ? tcolor(ids[1]) : c1;
  const marks = ids.length ? ids.map(t => crest(t, size)).join("") : `<span class="cw ${size}"><img src="/img/comp/L${esc(n.league_id)}.png" alt="" onerror="this.remove()"></span>`;
  return `<div class="np-art${ids.length > 1 ? " duo" : ""}" style="--tc:${esc(c1)};--tc2:${esc(c2)}">${marks}</div>`;
}
const newsMeta = (n) => `${esc(n.league || "")}${n.league ? " · " : ""}${newsDate(n)}`;
// 阅读区 / 文章页：全文（正文不截断）＋“查看…”跳转＋相关新闻（同队的其他几条）；窄屏和要闻头版里带“返回”
function newsReader(n) {
  if (!n) return `<div class="empty-note">点左边任意一条新闻查看全文</div>`;
  const ids = new Set((n.teams || []).map(Number));
  const rel = ids.size ? newsItems.filter((x) => x !== n && x._i !== n._i && (x.teams || []).some((t) => ids.has(Number(t)))).slice(0, 3) : [];
  // 返回键（用户：“这个返回键做得直观一点，然后放在左上角吧”）：放在文章大图左上角，箭头＋文字的按钮
  return `<div class="nw-rd-art"><button class="nw-back" data-news-back aria-label="${newsCh === "top" ? "返回头版" : "返回列表"}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>${newsCh === "top" ? "返回头版" : "返回列表"}</button>${newsArt(n, "xl")}</div>
    <div class="nw-rd-b">
      <div class="nw-kick">${newsTag(n)}${n.mine ? `<u>我的俱乐部</u>` : ""}</div>
      <h3>${esc(n.title)}</h3><small class="nw-meta">全球足球讯 · ${newsMeta(n)}</small>
      ${n.body ? `<p>${esc(n.body)}</p>` : ""}<div class="nw-rd-go">${newsGoBtn(n)}</div>
      ${rel.length ? `<div class="nw-rel"><b>相关新闻</b>${rel.map((x) => `<button class="nw-rel-i" data-nid="${x._i}"><span class="nf-k nk-${newsColor(x)}">${newsKicker(x)}</span>${esc(x.title)}<small>${esc(newsDay(x.when))}</small></button>`).join("")}</div>` : ""}</div>`;
}
// 栏目字（新闻站式彩色眉题，不用色块）
const newsKicker = (n) => (NEWS_TAG[n.topic] || ["战报"])[0];
const newsColor = (n) => (NEWS_TAG[n.topic] || [0, "blue"])[1];
// 要闻头版（2026-11-18 用户：“搞点头条啥的 让他像真的新闻网站的UI”）：报头 → 头条大图 + 右侧三条次头条 → “最新消息”带缩略图的两栏信息流；
// 点任何一条打开文章页（盖住头版，带“返回头版”）。其他频道仍是 列表 + 右侧阅读区。
function newsFront(d, rows, latest) {
  const t0 = Date.parse(latest);
  const recent = rows.filter((n) => !(t0 >= 0) || Date.parse(n.when) >= t0 - 7 * 864e5);
  const ranked = (recent.length ? recent : rows).slice().sort((a, b) => newsScore(b) - newsScore(a) || (a.when < b.when ? 1 : -1));
  const hero = ranked[0], side = ranked.slice(1, 4), topSet = new Set([hero, ...side]);
  const rest = rows.filter((n) => !topSet.has(n)), shown = rest.slice(0, newsShown);
  const kick = (n) => `<span class="nf-k nk-${newsColor(n)}">${newsKicker(n)}</span>${n.mine ? `<u class="nf-mine">我的俱乐部</u>` : ""}`;
  const heroHtml = hero ? `<button class="nf-hero${hero.mine ? " mine" : ""}" data-nid="${hero._i}">${newsArt(hero, "xl")}
      <span class="nf-hero-txt"><span class="nf-kicks"><b class="nf-badge">头条</b>${kick(hero)}</span><b class="nf-h1">${esc(hero.title)}</b>
      ${hero.body ? `<span class="nf-lede">${esc(hero.body)}</span>` : ""}<small>${newsMeta(hero)}</small></span></button>` : "";
  const sideHtml = side.map((n) => `<button class="nf-side-i" data-nid="${n._i}"><span class="nf-kicks">${kick(n)}</span><b>${esc(n.title)}</b><small>${newsMeta(n)}</small></button>`).join("");
  const feed = shown.map((n) => `<button class="nf-li${n.mine ? " mine" : ""}" data-nid="${n._i}"><span class="nf-thumb">${newsArt(n, "sm")}</span>
      <span class="nf-t"><span class="nf-kicks">${kick(n)}</span><b>${esc(n.title)}</b><small>${esc(n.league || "")} · ${esc(newsDay(n.when))}</small></span></button>`).join("");
  const more = rest.length > shown.length ? `<button class="btn nw-more" data-news-more="1">显示更多（还有 ${rest.length - shown.length} 条）</button>` : "";
  return `<div class="nw-front scroll"><header class="nf-mast"><b>全球足球</b><span>新闻中心</span><i>第 ${esc(d.season || 1)} 赛季${latest ? ` · ${esc(newsDay(latest))}` : ""}</i></header>
    <section class="nf-top">${heroHtml}<div class="nf-side">${sideHtml}</div></section>
    ${shown.length ? `<h4 class="nf-sec"><span>最新消息</span></h4><div class="nf-feed">${feed}</div>${more}` : ""}
    <footer class="nw-end">${esc(d.note || "仅展示本生涯已结算的比赛及经营记录。")}</footer></div>`;
}
function newsRow(n) {
  return `<button class="nw-li${n.mine ? " mine" : ""}${n._i === newsSel ? " on" : ""}" data-nid="${n._i}">${newsTag(n)}
    <span class="nw-t"><b>${esc(n.title)}</b><small>${esc(n.league || "")}${n.fixture ? ` · 第 ${esc(n.fixture)} 轮` : ""}${n.mine ? ` · <u>我的俱乐部</u>` : ""}</small></span>
    <span class="nw-when">${esc(newsDay(n.when))}</span></button>`;
}
async function viewNews(name) {
  delete BIZ.news; // 每次进入重读，比赛/转会/逐日推进后不显示旧缓存。
  const d = await biz("news");
  if (!d) return viewPlan("home", name);
  const all = (Array.isArray(d.items) ? d.items : []).map((n, i) => ({ ...n, _i: i }));
  newsItems = all;
  const leagues = d.leagues || [];
  const mineCount = all.filter(n => n.mine).length;
  if (newsCh === "mine" && !mineCount) newsCh = "top";
  if (typeof newsCh === "number" && !leagues.some((l) => l.id === newsCh)) newsCh = "top";
  const latest = all.reduce((m, n) => (n.when > m ? n.when : m), "");
  // 频道栏
  const ch = (key, ico, label, count, cls = "") => `<button class="nw-ch${cls ? " " + cls : ""}${newsCh === key ? " on" : ""}" data-news-ch="${key}" aria-pressed="${newsCh === key}">${ico ? `<span class="nw-ico">${ico}</span>` : ""}<span class="nw-nm">${label}</span>${count == null ? "" : `<i>${count}</i>`}</button>`;
  const lgIco = (id) => `<img src="/img/comp/L${esc(id)}.png" alt="" onerror="this.replaceWith(document.createTextNode('◎'))">`;
  const nav = `<div class="nw-brand"><b>新闻中心</b><small>第 ${esc(d.season || 1)} 赛季${latest ? ` · ${esc(newsDay(latest))}` : ""}</small></div>`
    + ch("top", "", "要闻", all.length)
    + (mineCount ? ch("mine", crest(me(), "sm"), "我的俱乐部", mineCount, "mine") : "")
    + ch("xfer", svg("transfer", 1.7), "转会", null)
    + (leagues.length ? `<b class="nw-sec">联赛</b>` : "")
    + leagues.map((l) => ch(l.id, lgIco(l.id), esc(l.name), l.count || 0)).join("");
  let body;
  if (newsCh === "xfer") body = await newsXferView();
  else if (newsCh === "top") {
    const sel = all.find((n) => n._i === newsSel);
    body = all.length ? `${newsFront(d, all, latest)}<aside class="nw-read scroll" id="nwRead">${newsReader(sel)}</aside>`
      : `<div class="nw-front"><div class="empty-note">暂无新闻<br><small>点击继续推进生涯后更新。</small></div></div>`;
  } else {
    const rows = newsCh === "mine" ? all.filter(n => n.mine) : typeof newsCh === "number" ? all.filter(n => Number(n.league_id) === newsCh) : all;
    // 我的俱乐部 / 各联赛：列表（新的在前）＋右侧阅读区；“要闻”走上面的头版
    const rest = rows, shown = rest.slice(0, newsShown);
    if (!rows.some((n) => n._i === newsSel)) newsSel = (shown[0] || {})._i ?? -1;
    const sel = rows.find((n) => n._i === newsSel);
    const more = rest.length > shown.length ? `<button class="btn nw-more" data-news-more="1">显示更多（还有 ${rest.length - shown.length} 条）</button>` : "";
    const list = rows.length
      ? `${shown.map(newsRow).join("")}${more}
         <footer class="nw-end">${esc(d.note || "仅展示本生涯已结算的比赛及经营记录。")}</footer>`
      : `<div class="empty-note">暂无新闻<br><small>${newsCh === "mine" ? "我的俱乐部暂无简讯。" : "该频道尚无已结算简讯。"}点击继续推进生涯后更新。</small></div>`;
    body = `<div class="nw-list scroll">${list}</div><aside class="nw-read scroll" id="nwRead">${newsReader(sel)}</aside>`;
  }
  return `<div class="view" style="grid-template-columns:minmax(0,1fr)"><div class="card nw${newsCh === "xfer" ? " xf" : newsCh === "top" ? " front" : ""}">
    <nav class="nw-nav scroll">${nav}</nav>${body}</div></div>`;
}
// 转会频道（样稿方案 B）：数据 = /api/biz/world 的 news（本联赛本季的转会与自由签约，含我们和跨联赛；服务端只给最近 30 笔）
async function newsXferView() {
  const [w, club] = await Promise.all([biz("world").catch(() => null), biz("club").catch(() => null)]);
  if (!w || w.demo || !Array.isArray(w.news)) return `<div class="nw-xf scroll"><div class="empty-note">转会新闻需要真实赛季数据（新建游戏后可用）</div></div>`;
  for (const [k, v] of Object.entries(w.teams || {})) if (!S.teams[k]) S.teams[k] = v;      // 跨联赛转会的对方球队名
  const cardOf = new Map();                                                                  // 世界球员 id -> 游戏卡（点一行看球员资料）
  for (const c of w.clubs || []) for (const p of c.players || []) if (p.card) cardOf.set(String(p.id), p.card);
  for (const p of w.free || []) if (p.card) cardOf.set(String(p.id), p.card);
  const mine = me(), all = w.news;
  const us = (e) => e.club === mine || e.from === mine;
  const pick = { all: () => true, mine: us, free: (e) => !e.from, xl: (e) => !!e.xl };
  if (!pick[newsXf] || (newsXf === "xl" && !all.some(pick.xl))) newsXf = "all";
  const rows = all.filter(pick[newsXf]);
  const total = all.reduce((a, e) => a + (+e.fee || 0), 0);
  const win = club && !club.demo && club.window;
  const winTxt = win ? ` · ${win.kind === "winter" ? "冬窗" : "夏窗"}${win.open ? `开放中（剩 ${win.days} 天）` : `${win.days} 天后开启`}` : "";
  const big = all.filter((e) => e.fee).sort((a, b) => b.fee - a.fee).slice(0, 3);
  const bigHtml = big.length ? `<div class="nw-big">${big.map((e, i) => `<div class="nw-big-i"><small>${i ? "#" + (i + 1) : "本季最贵"}</small><b>${esc(e.name)}</b>
      <span>${e.from ? esc(tname(e.from) || "") : "自由身"} → ${esc(tname(e.club) || "")}</span><em>${money(e.fee, 1)}</em></div>`).join("")}</div>` : "";
  const chips = [["all", "全部"], ["mine", "我们"], ["free", "自由身"], ...(all.some(pick.xl) ? [["xl", "跨联赛"]] : [])]
    .map(([k, l]) => `<button class="chip${newsXf === k ? " on" : ""}" data-nxf="${k}">${l}</button>`).join("");
  const side = (id) => id ? `${crest(id, "sm")} ${esc(tname(id) || "")}` : `<span class="muted">自由身</span>`;
  const trs = rows.map((e) => { const pid = cardOf.get(String(e.id));
    return `<tr class="${us(e) ? "us" : ""}${pid ? " go-row" : ""}"${pid ? pgo({ pid }, e.club) : ""}><td class="muted">${esc((e.date || "").slice(5).replace("-", "/"))}</td>
      <td class="name">${pid ? pface({ pid }) : ""}<b>${esc(e.name)}</b></td><td>${side(e.from)}</td><td class="c muted">→</td><td>${side(e.club)}</td>
      <td class="n">${e.fee ? `<b class="nw-fee">${money(e.fee, 1)}</b>` : `<span class="muted">免费</span>`}</td></tr>`; }).join("");
  return `<div class="nw-xf scroll"><div class="nw-xf-h"><b>转会</b><span>本季 ${all.length} 笔${all.length >= 30 ? "（最近 30 笔）" : ""} · 总额 ${money(total, 1)}${winTxt}</span></div>
    ${bigHtml}<div class="filters">${chips}</div>
    ${trs ? `<table class="nw-xf-t"><thead><tr><th>日期</th><th>球员</th><th>从</th><th></th><th>到</th><th class="n">转会费</th></tr></thead><tbody>${trs}</tbody></table>`
      : `<div class="empty-note">${all.length ? "这个筛选下没有转会" : "本季还没有转会（转会窗开着时各队每天可能成交）"}</div>`}</div>`;
}
/* 玩家本人 · 教练档案与独立个人钱包。余额及工资只读服务端数据。
   E352 第2批（2026-11-17）：本轮其他场次胜平负竞猜（不含我队比赛，赔率下注时锁定，我队比赛开始即封盘）＋进修课程（一次一门，期满加能力）。
   第3a/3b批：执教能力（成长、开赛熟练度）、转会谈判（要价、工资要求）、青训培养（青训日高档概率）、球队管理（疲劳、连败士气）均已生效，数值由服务端 effects 给出。所有钱数都是服务端算好的整数欧元。
   2026-11-17 用户界面要求（依次）：手机界面＋“我的”放侧栏（10-nav.js，分区不显示标签行）→ 横屏 → 去掉前置摄像头 → 填满、能力只写数字、iOS 风格
   → 折叠屏（参考展开的折叠 iPhone）→“只是做一个外形 … 整个屏幕中间不要分屏，就一个界面 … 首页就是个人信息，右边可以切换竞猜啥的”。
   现在：折叠屏外形（薄边框、钛金属边、上下折痕、顶边按键）里一整块 iOS 深色界面（用户“然后用暗色UI吧”）；右侧竖栏切换 首页（个人信息）/ 钱包 / 竞猜 / 进修。
   样式全在本文件的 <style>（ml.css 另有会话在改，不动）；类名一律 cph- 前缀（fd- 已被 ml.css 赛程详情占用，.ovr / .app 等短名也有全局样式）。 */
const COACH_LEDGER = { salary: "教练周薪", "bet-stake": "竞猜下注", "bet-payout": "竞猜派彩", "bet-refund": "竞猜退款", course: "进修学费" };
const COACH_BET_STATUS = { open: "待开奖", won: "猜中", lost: "未中", void: "已退款" };
const COACH_CLOSED = { "match-started": "本轮比赛已开始，竞猜已封盘", "round-played": "本轮已结束，下一轮开放后可竞猜", "season-over": "赛季已结束", "no-round": "本轮暂无可竞猜场次" };
const COACH_APPS = [["profile", "首页", "home", "#0a84ff"], ["wallet", "钱包", "finance", "#30d158"], ["bet", "竞猜", "season", "#ff9f0a"], ["course", "进修", "training", "#bf5af2"]];
const coachLive = (a) => (a.effects || []).length > 0 && !String(a.effects[0]).startsWith("暂无");      // 服务端对 ≤70 的能力回“暂无加成…”，灰色显示
const coachEuro = (n) => `€${Number(n || 0).toLocaleString("zh-CN")}`;
let coachApp = "profile";
let coachLeague = null, coachMatch = null, coachBetTab = "round";      // 竞猜：选中的联赛 / 比赛 / 本轮或记录（2026-11-17 用户三栏设计）
const CPH_CSS = `<style>
.cph-wrap{display:flex;justify-content:center;align-items:center;min-height:calc(100vh - 60px);padding:6px 0;font-family:-apple-system,"SF Pro Text","PingFang SC","Helvetica Neue","Microsoft YaHei",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.cph{position:relative;width:min(1020px,100%);height:clamp(250px,calc(100vh - 84px),560px);border-radius:38px;padding:7px;background:#121214;box-shadow:0 0 0 1.5px #a7a7ad,0 0 0 3px #3b3b40,0 24px 54px rgba(0,0,0,.55)}
.cph::before,.cph::after{content:"";position:absolute;left:50%;width:30px;height:4px;margin-left:-15px;background:#2a2a2e;border-radius:2px}.cph::before{top:-3px}.cph::after{bottom:-3px}
.cph-key{position:absolute;top:-4px;height:3px;border-radius:2px;background:#a7a7ad}
.cph-scr{height:100%;border-radius:31px;overflow:hidden;display:grid;grid-template-columns:minmax(0,1fr) 56px;background:#000;color:#fff}
.cph-pg{min-height:0;overflow-y:auto;padding:14px 10px 12px 20px;scrollbar-width:none}.cph-pg::-webkit-scrollbar{display:none}
.cph-hd{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:0 2px 9px}
.cph-ttl{font-size:clamp(20px,5.4vh,28px);font-weight:700;letter-spacing:-.015em}.cph-hd small{font-size:11.5px;color:#8e8e93;font-weight:500}
.cph-cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:14px;align-items:start}
.cph-mgrid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:11px}.cph-mgrid .cph-grp{margin-bottom:0}
.cph-rail{display:flex;flex-direction:column;align-items:center;gap:10px;padding:12px 0 10px}
.cph-time{font-size:12px;font-weight:700;text-align:center;line-height:1.15}.cph-time small{display:block;font-size:9px;font-weight:600;color:#8e8e93}
.cph-pill{display:flex;flex-direction:column;gap:6px;padding:5px;border-radius:24px;background:#1c1c1e;border:1px solid #2c2c2e;margin:auto 0}
.cph-rb{position:relative;width:38px;height:38px;border-radius:50%;border:0;display:grid;place-items:center;background:#2c2c2e;box-shadow:none;cursor:pointer;padding:0}
.cph-rb svg{width:20px;height:20px}.cph-rb.cph-on{box-shadow:none}.cph-rb.cph-on svg{color:#fff}
.cph-rb em{position:absolute;right:-4px;top:-4px;min-width:16px;height:16px;padding:0 4px;border-radius:8px;background:#ff453a;color:#fff;font-style:normal;font-size:10px;font-weight:700;display:grid;place-items:center}
.cph-rl{font-size:8.5px;color:#8e8e93;text-align:center;margin-top:1px}
.cph-grp{background:#1c1c1e;border-radius:12px;overflow:hidden;margin-bottom:11px}.cph-cap{font-size:11px;color:#8e8e93;margin:0 4px 5px}
.cph-row{position:relative;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;font-size:13.5px}
.cph-row+.cph-row::before{content:"";position:absolute;top:0;left:12px;right:0;height:1px;background:#38383a}
.cph-row small{display:block;font-size:11px;color:#8e8e93;margin-top:1px}.cph-val{font-weight:600;font-variant-numeric:tabular-nums}
.cph-go{cursor:pointer}.cph-go:active{background:#2c2c2e}.cph-chev{color:#5a5a5e;font-size:16px;margin-left:4px}
.cph-av{width:44px;height:44px;flex:none;border-radius:50%;display:grid;place-items:center;background:linear-gradient(145deg,#ffd60a,#ff9f0a);color:#3a2300}.cph-av svg{width:24px;height:24px}
.cph-num{font-size:26px;font-weight:700;font-variant-numeric:tabular-nums}.cph-big{font-size:clamp(24px,6.4vh,34px);font-weight:700;letter-spacing:-.02em}
.cph-eff{font-size:11px;line-height:1.5;margin-top:1px}.cph-eff.cph-on{color:#30d158}.cph-eff.cph-off{color:#8e8e93}
.cph-tag{display:inline-block;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600;background:#2c2c2e;color:#8e8e93}.cph-tag.cph-ok{background:rgba(48,209,88,.18);color:#30d158}
.cph-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:7px;vertical-align:1px}
.cph-m{padding:10px 12px}
.cph-vs{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:500;margin-bottom:7px}.cph-vs span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cph-vs span:last-child{text-align:right}
.cph-odds{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.cph-odd{background:#2c2c2e;border:1px solid #3a3a3c;border-radius:9px;padding:4px 0;color:#fff;font:inherit;font-size:10.5px;cursor:pointer}.cph-odd b{display:block;font-size:15px;font-variant-numeric:tabular-nums}
.cph-odd.cph-on{background:#0a84ff;border-color:#0a84ff;color:#fff}.cph-odd:disabled{cursor:default;color:#5a5a5e}.cph-odd.cph-on:disabled{color:#fff}
.cph-btn{background:#0a84ff;color:#fff;border:0;border-radius:14px;padding:5px 12px;font:inherit;font-weight:600;font-size:12px;cursor:pointer;white-space:nowrap}.cph-btn:disabled{background:#2c2c2e;color:#5a5a5e;cursor:default}
.cph-prog{height:4px;border-radius:2px;background:#3a3a3c;overflow:hidden;margin:7px 0 4px}.cph-prog i{display:block;height:100%;background:#0a84ff;border-radius:2px}
.cph-note{font-size:11px;color:#8e8e93;line-height:1.55;margin:0 4px 10px}
.cph-fill{display:flex;flex-direction:column;overflow:hidden;padding-bottom:10px}
.cph-bh{display:flex;align-items:center;gap:8px;margin:0 2px 8px;flex:none;min-width:0}
.cph-st{display:flex;align-items:center;gap:0;background:#1c1c1e;border-radius:10px;padding:4px 4px 4px 2px;min-width:0;overflow:hidden;cursor:pointer}
.cph-st span{display:flex;flex-direction:column;align-items:center;padding:0 8px;line-height:1.15;white-space:nowrap}.cph-st span+span{border-left:1px solid #38383a}
.cph-st small{font-size:9.5px;color:#8e8e93}.cph-st b{font-size:12.5px;font-variant-numeric:tabular-nums}
.cph-seg{display:flex;background:#1c1c1e;border-radius:9px;padding:2px;flex:none}.cph-seg button{border:0;background:none;color:#8e8e93;font:inherit;font-size:11.5px;font-weight:600;padding:4px 10px;border-radius:7px;cursor:pointer}.cph-seg button.cph-on{background:#3a3a3c;color:#fff}
.cph-3{flex:1;min-height:0;display:grid;grid-template-columns:62px minmax(0,1fr) minmax(170px,.62fr);gap:8px}
.cph-lg{display:flex!important;align-items:center;justify-content:center;min-height:52px;padding:6px!important}.cph-lg img{width:34px;height:34px;object-fit:contain;filter:drop-shadow(0 1px 2px rgba(0,0,0,.5))}
.cph-lg em{min-width:15px;height:15px;padding:0 4px;border-radius:8px;background:#0a84ff;color:#fff!important;display:grid;place-items:center;font-size:9.5px!important;right:4px!important;bottom:4px!important}.cph-lg i{right:5px!important;top:5px!important;width:6px!important;height:6px!important}
.cph-col{min-height:0;overflow-y:auto;background:#1c1c1e;border-radius:12px;scrollbar-width:none}.cph-col::-webkit-scrollbar{display:none}
.cph-lg{position:relative;display:block;width:100%;text-align:left;border:0;background:none;color:#fff;font:inherit;padding:8px 10px;cursor:pointer;border-bottom:1px solid #2c2c2e}
.cph-lg b{display:block;font-size:13px}.cph-lg small{font-size:10px;color:#8e8e93}.cph-lg.cph-on{background:#2c2c2e}.cph-lg.cph-on::before{content:"";position:absolute;left:0;top:8px;bottom:8px;width:3px;border-radius:2px;background:#0a84ff}
.cph-lg i{position:absolute;right:8px;top:9px;width:7px;height:7px;border-radius:50%}.cph-lg em{position:absolute;right:6px;bottom:7px;font-style:normal;font-size:9.5px;font-weight:700;color:#0a84ff}
.cph-rh{position:sticky;top:0;z-index:1;background:#1c1c1e;padding:7px 11px 6px;font-size:11px;color:#8e8e93;border-bottom:1px solid #2c2c2e}
.cph-fx{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:6px;padding:7px 10px;cursor:pointer;border-bottom:1px solid #2c2c2e;font-size:12.5px}
.cph-fx:last-child{border-bottom:0}.cph-fx.cph-on{background:#2c2c2e}.cph-fx > span{display:flex;align-items:center;gap:6px;min-width:0}.cph-fx > span:last-child{justify-content:flex-end}
.cph-fx b{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cph-fx small{font-size:10px;color:#636366;text-align:center;line-height:1.2}.cph-fx small.cph-mine{color:#0a84ff;font-weight:700}
.cph-cr{display:inline-flex;flex:none}.cph-cr .cw{width:20px;height:20px;font-size:7px}.cph-cr .cw img{width:100%;height:100%;object-fit:contain}
.cph-cr.big .cw{width:44px;height:44px;font-size:12px}
.cph-dt{padding:12px 11px;display:flex;flex-direction:column;gap:10px}
.cph-dt .tm{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;text-align:center;gap:4px}.cph-dt .tm div{display:flex;flex-direction:column;align-items:center;gap:4px;font-size:12px;font-weight:600;min-width:0}
.cph-dt .tm div span:last-child{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cph-pk{display:flex;flex-direction:column;gap:6px}.cph-pk .cph-odd{display:flex;justify-content:space-between;align-items:center;padding:8px 12px;font-size:12.5px;font-weight:600}.cph-pk .cph-odd b{display:inline;font-size:16px}
.cph-hs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px;flex:none}.cph-hs div{background:#1c1c1e;border-radius:12px;padding:8px 11px}.cph-hs small{display:block;font-size:10.5px;color:#8e8e93}.cph-hs b{font-size:18px;font-variant-numeric:tabular-nums}
@media (max-height:460px){.cph{border-radius:32px;padding:6px}.cph-scr{border-radius:26px;grid-template-columns:minmax(0,1fr) 50px}.cph-rl{display:none}
.cph-rb{width:32px;height:32px}.cph-rb svg{width:17px;height:17px}.cph-pill{gap:5px;padding:4px}.cph-rail{padding:9px 0 7px;gap:6px}
.cph-pg{padding:10px 6px 10px 16px}.cph-row{padding:7px 11px;font-size:12.5px}.cph-hd{margin-bottom:6px}.cph-num{font-size:22px}.cph-av{width:38px;height:38px}}
</style>`;
async function viewCoach() {
  const d = await biz("coach");
  if (!d || d.demo) return `<div class="view"><div class="card"><div class="ch">我的</div><div class="cb empty-note">教练档案暂不可用，请稍后重试。</div></div></div>`;
  const app = COACH_APPS.some((a) => a[0] === coachApp) ? coachApp : "profile";
  const today = d.today ? new Date(d.today + "T00:00:00") : null;
  return `${CPH_CSS}<div class="view cph-wrap"><div class="cph"><span class="cph-key" style="right:86px;width:44px"></span><span class="cph-key" style="right:150px;width:30px"></span>
    <div class="cph-scr"><div class="cph-pg${app === "bet" || app === "editor" ? " cph-fill" : ""}">${coachAppScreen(d, app, today)}</div>${coachRail(d, today, app)}</div></div></div>`;
}
function coachRail(d, today, app) {
  const bet = d.betting || {}, open = (bet.bets || []).filter((b) => b.status === "open").length;
  const badge = { bet: open ? open : bet.open ? "!" : "", course: d.course ? "1" : "" };
  return `<div class="cph-rail"><div class="cph-time">${today ? `${today.getMonth() + 1}/${today.getDate()}` : ""}<small>5G</small></div>
    <div class="cph-pill">${COACH_APPS.map(([k, n, ic, c]) => `<div><button class="cph-rb${k === app ? " cph-on" : ""}" data-capp="${k}" title="${n}" style="${k === app ? `background:${c}` : `color:${c}`}">${svg(ic, 1.9)}${badge[k] ? `<em>${badge[k]}</em>` : ""}</button><div class="cph-rl">${n}</div></div>`).join("")}</div></div>`;
}
const coachLabel = (d, k) => (d.attributes.find((a) => a.key === k) || {}).label || k;
function coachAppScreen(d, app, today) {
  if (app === "wallet") return coachWalletApp(d);
  if (app === "bet") return coachBetApp(d);
  if (app === "course") return coachCourseApp(d);
  if (app === "editor") return edPhoneApp(d);          // E462 编辑器（87-editor.js，应用栏图标也由它加进 COACH_APPS）
  return coachProfileApp(d, today);
}
const coachHead = (title, sub) => `<div class="cph-hd"><span class="cph-ttl">${title}</span>${sub ? `<small>${sub}</small>` : ""}</div>`;
function coachProfileApp(d, today) {
  const bet = d.betting || {}, open = (bet.bets || []).filter((b) => b.status === "open").length;
  const wd = !today ? "" : EN ? today.toLocaleDateString(`${LANG}-u-ca-gregory-nu-latn`, { weekday: "short", year: "numeric", month: "short", day: "numeric" }) : `星期${"日一二三四五六"[today.getDay()]} · ${today.getFullYear()}年${today.getMonth() + 1}月${today.getDate()}日`;
  const go = (k, dot, text, val) => `<div class="cph-row cph-go" data-capp="${k}"><span><i class="cph-dot" style="background:${dot}"></i>${text}</span><span class="cph-val" style="color:#8e8e93;font-weight:500">${val || ""}<span class="cph-chev">›</span></span></div>`;
  const news = [d.course ? go("course", "#bf5af2", `进修 ${esc(coachLabel(d, d.course.attribute))}`, `${esc(d.course.ends_on.slice(5))} 结业`) : "",
    open ? go("bet", "#ff9f0a", "竞猜待开奖", `${open} 场`) : bet.open ? go("bet", "#ff9f0a", `第${bet.fixture}轮竞猜开放`, `${bet.matches.length} 场`) : ""].join("");
  const row = (a) => `<div class="cph-row"><div style="min-width:0"><div>${esc(a.label)}</div><div class="cph-eff ${coachLive(a) ? "cph-on" : "cph-off"}">${(a.effects || []).map((x) => `<span>${esc(x)}</span>`).join(" · ") || "—"}</div></div><span class="cph-num">${a.value}</span></div>`;
  return `${coachHead("首页", esc(wd) + " · 游戏日期")}<div class="cph-cols"><div>
      <div class="cph-grp"><div class="cph-row"><div style="display:flex;align-items:center;gap:11px;min-width:0"><span class="cph-av">${svg("person")}</span><div style="min-width:0"><div style="font-weight:600;font-size:15px">${esc(d.name)}</div><small>${esc(tname(d.club))} 主帅 · ${esc(d.hired_on)} 起</small></div></div><div style="text-align:right"><small>综合</small><span class="cph-num" style="color:#ff9f0a">${d.overall}</span></div></div></div>
      <div class="cph-grp"><div class="cph-row cph-go" data-capp="wallet"><div><small style="margin:0">个人钱包</small><span class="cph-big">${coachEuro(d.wallet.balance_eur)}</span></div><span class="cph-chev">›</span></div>
        <div class="cph-row"><span>合同周薪</span><span class="cph-val">${coachEuro(d.weekly_wage_eur)}</span></div><div class="cph-row"><span>下次发薪</span><span class="cph-val">${esc(d.next_pay)}</span></div></div>
      ${news ? `<div class="cph-grp">${news}</div>` : ""}
    </div><div>
      <div class="cph-cap">能力与当前加成</div><div class="cph-grp">${d.attributes.map(row).join("")}</div>
      <p class="cph-note">高于 ${d.effect_base || 70} 的部分才计加成，低于不扣，只作用于我队。想提高能力去“进修”。</p>
    </div></div>`;
}
function coachWalletApp(d) {
  const w = d.wallet;
  const row = (r) => `<div class="cph-row"><div>${esc(COACH_LEDGER[r.kind] || "个人收支")}<small>${esc(r.date)}</small></div><div style="text-align:right"><span class="cph-val" style="color:${r.amount_eur >= 0 ? "#30d158" : "#ff453a"}">${r.amount_eur >= 0 ? "+" : ""}${coachEuro(r.amount_eur)}</span><small>余额 ${coachEuro(r.balance_eur)}</small></div></div>`;
  return `${coachHead("钱包", "游戏内虚拟资金")}<div class="cph-cols"><div>
      <div class="cph-grp" style="padding:11px 12px"><small style="color:#8e8e93;font-size:11px">可用余额</small><div class="cph-big">${coachEuro(w.balance_eur)}</div></div>
      <div class="cph-grp"><div class="cph-row"><span>合同周薪</span><span class="cph-val">${coachEuro(d.weekly_wage_eur)}</span></div><div class="cph-row"><span>下次发薪</span><span class="cph-val">${esc(d.next_pay)}</span></div><div class="cph-row"><span>累计工资</span><span class="cph-val">${coachEuro(w.salary_total_eur)}</span></div><div class="cph-row"><span>结算至</span><span class="cph-val">${esc(d.paid_through)}</span></div></div>
      <p class="cph-note">每 7 个游戏日发薪，俱乐部同步记支出。个人钱包与转会资金分开。</p>
    </div><div>
      <div class="cph-cap">交易记录</div><div class="cph-grp">${w.ledger.map(row).join("") || `<div class="cph-row"><span style="color:#8e8e93">尚未发薪，首笔工资 ${esc(d.next_pay)} 到账</span></div>`}</div>
    </div></div>`;
}
function coachBetApp(d) {
  // 2026-11-17 用户：“左边联赛列表（5 大联赛）· 中间本轮赛程（带队徽，可选比赛）· 右边点中比赛后出现胜负平 · 左上角历史记录（投入、赚了多少、胜率、历史胜负和场次）”
  const bet = d.betting || { matches: [], bets: [], leagues: [] }, picks = bet.picks || { H: "主胜", D: "平局", A: "客胜" };
  const lgs = bet.leagues && bet.leagues.length ? bet.leagues : [{ comp: 0, name: "联赛", own: true, open: bet.open, reason: bet.reason, fixture: bet.fixture, date: null, matches: bet.matches || [] }];
  const st = bet.stats || {}, bal = d.wallet.balance_eur;
  for (const x of lgs) for (const [k, v] of Object.entries(x.teams || {})) if (!S.teams[k]) S.teams[k] = v;      // 其他联赛的队名与颜色（同 67-leagues.js，不覆盖本联赛已有的）
  const openBy = {};
  (bet.bets || []).forEach((b) => { if (b.status === "open") openBy[b.comp || lgs[0].comp] = (openBy[b.comp || lgs[0].comp] || 0) + 1; });
  let lg = lgs.find((x) => x.comp === coachLeague);
  if (!lg) { lg = lgs.find((x) => x.open && x.matches.length) || lgs[0]; coachLeague = lg.comp; }
  let m = lg.matches.find((x) => x.key === coachMatch);
  if (!m) { m = lg.matches.find((x) => !x.my_bet) || lg.matches[0] || null; coachMatch = m ? m.key : null; }
  const signed = (n) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${coachEuro(Math.abs(n || 0))}`;
  const pct = st.win_rate == null ? "—" : `${Math.round(st.win_rate * 100)}%`;
  const strip = `<div class="cph-st" data-cbt="${coachBetTab === "history" ? "round" : "history"}" title="历史记录">
      <span><small>投入</small><b>${coachEuro(st.staked)}</b></span><span><small>盈亏</small><b style="color:${(st.profit || 0) >= 0 ? "#30d158" : "#ff453a"}">${signed(st.profit)}</b></span>
      <span><small>胜率</small><b>${pct}</b></span><span><small>战绩</small><b>${st.won || 0}胜${st.lost || 0}负</b></span></div>`;
  const head = `<div class="cph-bh"><span class="cph-ttl" style="flex:none">竞猜</span>${strip}
      <div class="cph-seg" style="margin-left:auto"><button class="${coachBetTab !== "history" ? "cph-on" : ""}" data-cbt="round">本轮</button><button class="${coachBetTab === "history" ? "cph-on" : ""}" data-cbt="history">记录</button></div>
      <small style="color:#8e8e93;font-size:11px;white-space:nowrap">余额 ${coachEuro(bal)}</small></div>`;
  if (coachBetTab === "history") return head + coachBetHistory(bet, st, picks, signed, pct);
  const md = (iso) => iso ? `${+iso.slice(5, 7)}月${+iso.slice(8, 10)}日` : "";
  // 2026-11-17 用户：“这个不要文字了改成我们赛季里面的标志”——联赛只显示赛季页同款标志（/img/comp/L<编号>.png），名称放 title；图片读不到时退回文字
  const leagueBtn = (x) => `<button class="cph-lg${x.comp === lg.comp ? " cph-on" : ""}" data-clg="${x.comp}" title="${esc(x.name)}${x.fixture ? ` · 第${x.fixture}轮` : ""}${x.own ? " · 本队联赛" : ""}">
      ${(x.logo || x.comp) ? `<img src="/img/comp/L${x.logo || x.comp}.png" alt="${esc(x.name)}" onerror="this.replaceWith(Object.assign(document.createElement('b'),{textContent:this.alt}))">` : `<b>${esc(x.name)}</b>`}
      <i style="background:${x.open ? "#30d158" : "#48484a"}"></i>${openBy[x.comp] ? `<em>${openBy[x.comp]}</em>` : ""}</button>`;
  const side = (tid, right) => right ? `<b>${esc(tname(tid))}</b><span class="cph-cr">${crest(tid)}</span>` : `<span class="cph-cr">${crest(tid)}</span><b>${esc(tname(tid))}</b>`;
  const fx = (x) => `<div class="cph-fx${m && x.key === m.key ? " cph-on" : ""}" data-cmt="${esc(x.key)}"><span>${side(x.home)}</span>
      ${x.my_bet ? `<small class="cph-mine">${esc(picks[x.my_bet.pick])}</small>` : `<small>vs</small>`}<span>${side(x.away, true)}</span></div>`;
  const state = lg.open ? `<span style="color:#30d158">开放中</span>` : esc(COACH_CLOSED[lg.reason] || (lg.reason === "round-due" ? "今日开赛，已封盘" : "暂未开放"));
  const mid = `<div class="cph-col"><div class="cph-rh">${esc(lg.name)}${lg.fixture ? ` · 第${lg.fixture}轮` : ""}${lg.date ? ` · ${md(lg.date)}` : ""} · ${state}</div>
      ${lg.matches.map(fx).join("") || `<div class="cph-fx" style="cursor:default"><small style="grid-column:1/-1">${lg.own ? "本轮没有可竞猜的场次（不含我队比赛）" : "这个联赛本季已没有比赛"}</small></div>`}</div>`;
  let right = `<div class="cph-col"><div class="cph-dt"><small style="color:#8e8e93">在中间选一场比赛</small></div></div>`;
  if (m) {
    const pick = (k) => `<button class="cph-odd${m.my_bet && m.my_bet.pick === k ? " cph-on" : ""}" data-cbet="${esc(m.key)}" data-cpick="${k}" data-codds="${m.odds[k]}" ${!lg.open || m.my_bet ? "disabled" : ""}><span>${esc(picks[k])}</span><b>${Number(m.odds[k]).toFixed(2)}</b></button>`;
    right = `<div class="cph-col"><div class="cph-dt">
        <div class="tm"><div><span class="cph-cr big">${crest(m.home)}</span><span>${esc(tname(m.home))}</span></div><small style="color:#636366">vs</small><div><span class="cph-cr big">${crest(m.away)}</span><span>${esc(tname(m.away))}</span></div></div>
        <small style="text-align:center;color:#8e8e93;font-size:10.5px">${esc(lg.name)} 第${lg.fixture}轮${lg.date ? ` · ${md(lg.date)}` : ""}</small>
        <div class="cph-pk">${["H", "D", "A"].map(pick).join("")}</div>
        ${m.my_bet ? `<small style="text-align:center;color:#0a84ff;font-size:11px">已下注 ${coachEuro(m.my_bet.stake_eur)} · 猜中得 ${coachEuro(Math.floor(m.my_bet.stake_eur * m.my_bet.odds))}</small>`
          : !lg.open ? `<small style="text-align:center;color:#8e8e93;font-size:11px">${state}</small>` : `<small style="text-align:center;color:#8e8e93;font-size:10.5px">单注 ${coachEuro(bet.min_eur)}～${coachEuro(bet.max_eur)} · 赔率下注时锁定</small>`}
      </div></div>`;
  }
  return `${head}<div class="cph-3"><div class="cph-col">${lgs.map(leagueBtn).join("")}</div>${mid}${right}</div>`;
}
function coachBetHistory(bet, st, picks, signed, pct) {
  const row = (b) => {
    const col = b.status === "won" ? "#30d158" : b.status === "lost" ? "#ff453a" : "#ff9f0a";
    return `<div class="cph-row"><div style="min-width:0;display:flex;align-items:center;gap:8px"><span class="cph-cr">${crest(b.home)}</span><div style="min-width:0">${esc(tname(b.home))} vs ${esc(tname(b.away))}${b.score ? ` <b class="cph-val">${b.score[0]}-${b.score[1]}</b>` : ""}
        <small>${esc(b.league || "")} 第${b.fixture}轮 · ${esc(picks[b.pick])} @ ${Number(b.odds).toFixed(2)} · 本金 ${coachEuro(b.stake_eur)}</small></div></div>
      <div style="text-align:right"><span class="cph-val" style="color:${col}">${esc(COACH_BET_STATUS[b.status] || b.status)}</span><small>${b.status === "open" ? `猜中得 ${coachEuro(Math.floor(b.stake_eur * b.odds))}` : b.return_eur ? `+${coachEuro(b.return_eur)}` : coachEuro(0)}</small></div></div>`;
  };
  return `<div class="cph-hs"><div><small>累计投入</small><b>${coachEuro(st.staked)}</b></div><div><small>累计回报</small><b>${coachEuro(st.returned)}</b></div>
      <div><small>净盈亏</small><b style="color:${(st.profit || 0) >= 0 ? "#30d158" : "#ff453a"}">${signed(st.profit)}</b></div>
      <div><small>胜率</small><b>${pct}</b></div><div><small>历史胜负</small><b>${st.won || 0} 胜 ${st.lost || 0} 负${st.void ? ` ${st.void} 退` : ""}</b></div><div><small>历史场次</small><b>${st.count || 0} 场${st.open ? ` · ${st.open} 待开奖` : ""}</b></div></div>
    <div class="cph-col" style="flex:1">${(bet.bets || []).map(row).join("") || `<div class="cph-row"><span style="color:#8e8e93">还没有竞猜记录</span></div>`}</div>`;
}
function coachCourseApp(d) {
  const c = d.course, rule = d.course_rule || {}, bal = d.wallet.balance_eur;
  let cur = `<div class="cph-grp" style="padding:10px 12px"><b>当前没有课程</b><small style="display:block;color:#8e8e93;font-size:11px;margin-top:3px">选一项能力报名，${rule.days} 个游戏日后 +${rule.gain}</small></div>`;
  if (c) {
    const a = new Date(c.started_on + "T00:00:00"), b = new Date(c.ends_on + "T00:00:00"), t = d.today ? new Date(d.today + "T00:00:00") : a;
    const pct = Math.max(0, Math.min(100, (t - a) / Math.max(1, b - a) * 100));
    cur = `<div class="cph-grp" style="padding:10px 12px"><div style="display:flex;justify-content:space-between"><b>${esc(coachLabel(d, c.attribute))}</b><span class="cph-val" style="color:#ff9f0a">${c.from} → ${c.from + c.gain}</span></div><div class="cph-prog"><i style="width:${pct}%"></i></div><small style="color:#8e8e93;font-size:11px">${esc(c.started_on)} 开课 · ${esc(c.ends_on)} 结业</small></div>`;
  }
  const row = (a) => {
    const off = !!c || a.course_capped || bal < a.course_cost_eur;
    const why = c ? "已有进修在进行" : a.course_capped ? `已达上限 ${rule.cap}` : bal < a.course_cost_eur ? "余额不足" : `${rule.days}天后 +${rule.gain}`;
    return `<div class="cph-row"><div>${esc(a.label)} <span class="cph-val" style="color:#ff9f0a">${a.value}</span><small>${esc(why)}</small></div><button class="cph-btn" data-ccourse="${esc(a.key)}" ${off ? "disabled" : ""}>${coachEuro(a.course_cost_eur)}</button></div>`;
  };
  const last = (d.courses_done || [])[0];
  return `${coachHead("进修", `余额 ${coachEuro(bal)}`)}<div class="cph-cols"><div>
      <div class="cph-cap">${c ? "进修中" : "当前课程"}</div>${cur}
      ${last ? `<p class="cph-note">上次进修：${esc(coachLabel(d, last.attribute))} ${last.from} → ${last.to}（${esc(last.done_on)} 结业）</p>` : ""}
      <p class="cph-note">学费从个人钱包支付，不退。一次一门，${rule.days} 个游戏日后 +${rule.gain}，进修上限 ${rule.cap}。</p>
    </div><div>
      <div class="cph-cap">课程</div><div class="cph-grp">${d.attributes.map(row).join("")}</div>
    </div></div>`;
}
function coachRefresh() { $$("#mkdlg").forEach((e) => e.remove()); delete BIZ.coach; quietDraw = true; draw(); }
function coachBind(root) {
  $$("[data-capp]", root).forEach((el) => el.addEventListener("click", (e) => {
    e.stopPropagation(); if (coachApp === el.dataset.capp) return;
    sound("cursor"); coachApp = el.dataset.capp; quietDraw = true; draw();
  }));
  const pick = (sel, fn) => $$(sel, root).forEach((el) => el.addEventListener("click", (e) => { e.stopPropagation(); if (fn(el) === false) return; sound("cursor"); quietDraw = true; draw(); }));
  pick("[data-clg]", (el) => { if (coachLeague === +el.dataset.clg) return false; coachLeague = +el.dataset.clg; coachMatch = null; });
  pick("[data-cmt]", (el) => { if (coachMatch === el.dataset.cmt) return false; coachMatch = el.dataset.cmt; });
  pick("[data-cbt]", (el) => { if (coachBetTab === el.dataset.cbt) return false; coachBetTab = el.dataset.cbt; });
  $$("[data-cbet]", root).forEach((el) => el.addEventListener("click", (e) => {
    e.stopPropagation(); sound("cursor");
    // 比赛可能在本联赛（bet.matches）也可能在别的联赛（bet.leagues[].matches）：2026-11-17 只查前者，点其他联赛的赔率没有任何反应。
    const d = BIZ.coach || {}, bet = d.betting || {};
    const m = [{ matches: bet.matches || [] }, ...(bet.leagues || [])].reduce((hit, lg) => hit || (lg.matches || []).find((x) => x.key === el.dataset.cbet), null);
    if (!m) return toast("这场比赛暂时不能下注，请刷新后再试");
    const k = el.dataset.cpick, odds = +el.dataset.codds, bal = (d.wallet || {}).balance_eur || 0, max = Math.min(bet.max_eur, bal);
    const start = Math.max(bet.min_eur, Math.min(1000, max));
    const box = mkDialog(`竞猜 · ${esc(tname(m.home))} vs ${esc(tname(m.away))}`, `<p class="dlg-p">选择：<b>${esc(bet.picks[k])}</b>　赔率 <b class="num">${odds.toFixed(2)}</b>　可用余额 <b class="num">${coachEuro(bal)}</b></p>
      <label class="dlg-p" style="display:flex;align-items:center;gap:10px">本金 €<input id="cb-stake" type="number" min="${bet.min_eur}" max="${max}" step="100" value="${start}" style="flex:1;font-size:18px;padding:6px 8px"></label>
      <div style="display:flex;gap:6px;margin:6px 0">${[1000, 5000, 10000].filter((v) => v <= max).map((v) => `<button class="chip sm" data-cbq="${v}">${coachEuro(v)}</button>`).join("")}${max >= bet.min_eur ? `<button class="chip sm" data-cbq="${max}">全部 ${coachEuro(max)}</button>` : ""}</div>
      <p class="dlg-p muted" id="cb-ret"></p>`,
      [{ label: "取消" }, { label: "确认下注", pri: true, off: max < bet.min_eur, fn: async (b, close) => {
        const stake = Math.floor(+$("#cb-stake", b).value || 0);
        const r = await post("/api/coach/bet", { match: m.key, pick: k, stake });
        if (mkFail(r)) return false; sound("ok"); close(); coachRefresh(); } }]);
    const inp = $("#cb-stake", box), ret = $("#cb-ret", box), upd = () => { ret.textContent = `猜中可得 ${coachEuro(Math.floor((+inp.value || 0) * odds))}（含本金）`; };
    inp.addEventListener("input", upd); upd();
    $$("[data-cbq]", box).forEach((q) => q.onclick = () => { inp.value = q.dataset.cbq; upd(); });
  }));
  $$("[data-ccourse]", root).forEach((el) => el.addEventListener("click", (e) => {
    e.stopPropagation(); sound("cursor");
    const d = BIZ.coach || {}, a = (d.attributes || []).find((x) => x.key === el.dataset.ccourse), rule = d.course_rule || {};
    if (!a) return;
    mkDialog(`进修 · ${esc(a.label)}`, `<p class="dlg-p">学费 <b class="num">${coachEuro(a.course_cost_eur)}</b>（从个人钱包支付，不退）。为期 ${rule.days} 个游戏日，结业后 ${esc(a.label)} ${a.value} → ${Math.min(rule.cap, a.value + rule.gain)}。进修期间不能再报其他课程。</p>`,
      [{ label: "取消" }, { label: "报名", pri: true, fn: async (b, close) => {
        const r = await post("/api/coach/course", { attribute: a.key });
        if (mkFail(r)) return false; sound("ok"); close(); coachRefresh(); } }]);
  }));
}
// ---- 转会
let mkPos = "全部", mkSel = null, mkLimit = 0; const mkOpt = { budget: false, young: false, top: false, sale: false };
/* 性能（2026-11-14，用户：“优化一下大师联赛的性能，减少卡顿”）：手机上市场最多 400 人。以前点一行就整页重画（几百行 + 入场动画 + 每个元素重新绑事件）；
   现在点行只换右侧详情卡、切换选中样式（mkSelect）；表格一次只画 MK_CHUNK 行，底部“显示更多”再追加（筛选一变就回到第一段）。 */
const MK_CHUNK = 60;
const mkPot = (x) => x.potential_range && x.potential_range[0] !== x.potential_range[1] ? `${x.potential_range[0]}–${x.potential_range[1]}` : x.potential;
// 别队球员一律星级（不露具体数值）；ref＝d.star_ref（2026-11-15 起是全联赛统一刻度里 3 星的 CA，不再随我队变）
const mkStars = (x, ref) => { const r = Array.isArray(x.ca_pot) ? x.ca_pot : [x.ca, x.ca];      // W6-c2：星级读 CA 与球探的 PA 区间
  return { ab: starVal(x.ca, ref), lo: starVal(r[0], ref), hi: starVal(r[1], ref) }; };
// 和我队比（2026-11-15）：星级改成绝对刻度后，“他能不能进我的首发”另用一句话说——d.squad_ca＝我队最强 11 人的平均 CA（旧服务端没有就不显示）
const mkVsUs = (ca, d) => { if (ca == null || !d || d.squad_ca == null) return null; const g = ca - d.squad_ca;
  return g >= 6 ? ["up", "强于你的首发"] : g >= -6 ? ["eq", "和你的首发相当"] : g >= -18 ? ["dn", "略弱于你的首发"] : ["dn2", "明显弱于你的首发"]; };
const mkVsTag = (ca, d) => { const v = mkVsUs(ca, d); return v ? `<span class="mk-vs ${v[0]}">${v[1]}</span>` : ""; };
const mkPrice = (x, budget, real) => x.status === "nfs" ? `<span class="mk-nfs" title="俱乐部不打算出售；只有高到无法拒绝的报价才可能打动他们">非卖品</span>`
  : `${x.status === "listed" ? `<span class="mk-lst" title="俱乐部挂牌出售：更便宜，也更好谈">挂牌</span> ` : ""}<span class="num" style="color:${x.price > budget ? "var(--loss)" : "var(--gold)"}">${money(x.price, real ? 1 : 0)}</span>`;
const mkClubCrest = (c) => c.id ? crestId(c.id, c.code, c.c, "sm") : crestId(0, c.code, c.c, "sm");
/* 其他联赛（2026-11-15 用户：“其他联赛球员的身价/要价”“我们能向其他联赛买人”）：市场里也有西甲/意甲/法甲各队有卡的球员（club.lg / lg_name），
   报价、还价、谈条款和本联赛一样；联赛筛选 mkLg：0＝全部，-1＝本联赛，其他＝联赛 id。 */
let mkLg = 0;
const mkLgTag = (c) => c && c.lg ? `<span class="mk-lg" title="${esc(c.lg_name)}的球队">${esc(c.lg_name)}</span>` : "";
const mkLeagues = (d) => { const m = new Map(); for (const p of d.market) if (p.club && p.club.lg && !m.has(p.club.lg)) m.set(p.club.lg, p.club.lg_name); return [...m]; };
function mkRow(x, d, budget, real) {
  // M6-F1：从阵容深度来时，比我队这个位置最好的人强的标“提升”；主位置不在所选位置、只是能踢的标“能踢”
  const st = mkStars(x, d.star_ref);
  const tags = (mkF.pos && mkF.beat && x.overall > mkF.beat ? ` <span class="mk-up">提升</span>` : "") + (mkF.pos && !mkF.pos.includes(x.position) ? ` <span class="mk-can-t">能踢</span>` : "");
  return `<tr class="go-row${x.id === mkSel ? " sel" : ""}" data-mk="${x.id}"><td>${pos(x.position)}</td><td class="name mk-who" title="${esc(x.name)}">${pfaceGo(x, x.club && x.club.id)}${tags}${d.shortlist.includes(x.id) ? ' <span style="color:var(--gold)">★</span>' : ""}${x.bid && (x.bid.state === "pending" || x.bid.state === "countered") ? ` <span class="mk-bd${x.bid.state === "countered" ? " ctr" : ""}">${x.bid.state === "pending" ? "已报价" : "还价"}</span>` : ""}</td><td><span class="tn">${mkClubCrest(x.club)}<span class="muted" style="font-size:11px">${esc(x.club.name)}</span>${mkLgTag(x.club)}</span></td><td class="n">${x.age}</td><td class="n">${starsHtml(st.ab)}</td><td class="n">${starsHtml(st.lo, st.hi, "pot")}</td><td class="n">${mkPrice(x, budget, real)}</td></tr>`;
}
const mkMoreRow = (left) => left > 0 ? `<tr class="mk-more"><td colspan="7"><button class="btn sm" data-mkmore>显示更多 · 还有 ${left} 人</button></td></tr>` : "";
async function mkSelect(id) {
  const [d, club] = await Promise.all([biz("market"), biz("club")]); if (!d) return;
  mkSel = id;
  $$("#page tr[data-mk]").forEach((tr) => tr.classList.toggle("sel", +tr.dataset.mk === id));
  const old = $("#page .card.detail"); if (!old) return draw();
  const tmp = document.createElement("div"); tmp.innerHTML = mkDetail(d, club).trim();
  const n = tmp.firstElementChild; n.style.animation = "none"; old.replaceWith(n); bindPage(n);
}
async function mkMore() {
  const [d, club] = await Promise.all([biz("market"), biz("club")]); if (!d) return;
  const { list, budget, real } = mkList(d, club), from = mkLimit; mkLimit += MK_CHUNK;
  const body = $("#page .mk-table tbody"); if (!body) return draw();
  const more = body.querySelector(".mk-more"); if (more) more.remove();
  const tmp = document.createElement("tbody");                  // 只给新追加的行绑事件（已有的行不重复绑）
  tmp.innerHTML = list.slice(from, mkLimit).map((x) => mkRow(x, d, budget, real)).join("") + mkMoreRow(list.length - mkLimit);
  bindPage(tmp);
  body.append(...tmp.children);
}
// M6-F1 常用筛选（评审 §8.1：精确位置、最高转会费、最高周薪、年龄区间、关注、名字搜索、清空；为空时给原因与一键放宽）。
// pos：精确位置数组（阵容深度“去市场找”带来，can=true 时“能踢”也算）；beat：我队这个位置最好的人的能力，市场行标“提升”。
const mkF = { pos: null, posName: "", can: true, q: "", fee: "", wage: "", amin: "", amax: "", hmin: "", hmax: "", watch: false, beat: 0 };
let mkMoreOpen = false;
function mkResetFilters() { mkPos = "全部"; mkLg = 0; Object.keys(mkOpt).forEach((k) => { mkOpt[k] = false; }); Object.assign(mkF, { pos: null, posName: "", can: true, q: "", fee: "", wage: "", amin: "", amax: "", hmin: "", hmax: "", watch: false, beat: 0 }); }
// E390（玩家：“特殊语言字符（例如厄德高开头的Ø）现在无法被正常检索（一般应该是输入o即可）”）：名字和搜索词都先去掉变音符号再比较，
// Ø/ø→o、Æ→ae、Œ→oe、ß→ss、Ł→l、Đ/Ð→d、Þ→th、ı→i 这些 NFD 拆不开的字母单独换；输入带变音的原字母也照样能搜到。
const MK_FOLD = { "ø": "o", "æ": "ae", "œ": "oe", "ß": "ss", "ł": "l", "đ": "d", "ð": "d", "þ": "th", "ı": "i" };
const mkFold = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[øæœßłđðþı]/g, (c) => MK_FOLD[c]);
function mkRules(d, budget) {
  const rules = [];
  if (mkLg) { const lg = mkLeagues(d).find(([id]) => id === mkLg); rules.push(["lg", mkLg < 0 ? "本联赛" : lg ? lg[1] : "其他联赛", (p) => mkLg < 0 ? !(p.club && p.club.lg) : p.club && p.club.lg === mkLg]); }
  if (mkPos !== "全部") rules.push(["pos-g", mkPos, (p) => grp(p.position) === mkPos]);
  if (mkF.pos) rules.push(["pos", mkF.posName || mkF.pos.join("/"), (p) => mkF.pos.includes(p.position) || (mkF.can && p.apt && mkF.pos.some((x) => p.apt[x]))]);
  if (mkOpt.top) rules.push(["top", "能力 4 星以上", (p) => (starVal(p.ca, d.star_ref) ?? 0) >= 4]);
  if (mkOpt.budget) rules.push(["budget", "≤ 预算", (p) => p.price <= budget]);
  if (mkOpt.young) rules.push(["young", "≤ 23 岁", (p) => p.age <= 23]);
  if (mkF.fee !== "") rules.push(["fee", `转会费 ≤ €${mkF.fee}M`, (p) => p.price <= +mkF.fee]);
  if (mkF.wage !== "") rules.push(["wage", `周薪 ≤ €${mkF.wage}K`, (p) => p.wage <= +mkF.wage]);
  if (mkF.amin !== "") rules.push(["amin", `${mkF.amin} 岁以上`, (p) => p.age >= +mkF.amin]);
  if (mkF.amax !== "") rules.push(["amax", `${mkF.amax} 岁以下`, (p) => p.age <= +mkF.amax]);
  if (mkOpt.sale) rules.push(["sale", "隐藏非卖品", (p) => p.status !== "nfs"]);                                       // E390：玩家建议“过滤非卖品”
  if (mkF.hmin !== "") rules.push(["hmin", `身高 ≥ ${mkF.hmin}cm`, (p) => p.height != null && p.height >= +mkF.hmin]);   // E390：身高筛选（卡上的身高）
  if (mkF.hmax !== "") rules.push(["hmax", `身高 ≤ ${mkF.hmax}cm`, (p) => p.height != null && p.height <= +mkF.hmax]);
  if (mkF.watch) rules.push(["watch", "只看关注", (p) => d.shortlist.includes(p.id)]);
  if (mkF.q.trim()) { const q = mkFold(mkF.q.trim()); rules.push(["q", `名字含“${mkF.q.trim()}”`, (p) => p._srv || mkFold(p.name).includes(q) || mkFold(p.club && p.club.name).includes(q)]); }
  return rules;
}
/* 升降序（2026-11-15 用户：“顺便做个升降序功能吧”，截图圈了表头 俱乐部 / 年龄 / 能力 / 潜力）：点表头排序，再点同一列反向；换一列从该列的默认方向开始
   （能力 / 潜力 / 要价默认从高到低，位置 / 俱乐部 / 年龄默认从低到高）。能力按 CA、潜力按球探区间上限再下限——和星级同一来源，不额外泄露数值；
   要价排序时非卖品不论方向都排在最后。同值按能力从高到低。k=null＝服务端原顺序。 */
const mkSort = { k: null, dir: 1 };
const MK_SORT_DESC = { ab: true, pot: true, price: true };
const MK_POS_ORD = ["GK", "CB", "LB", "RB", "DMF", "CMF", "LMF", "RMF", "AMF", "LWF", "RWF", "SS", "CF"];
function mkSortBy(k) {
  if (mkSort.k === k) mkSort.dir = -mkSort.dir; else { mkSort.k = k; mkSort.dir = MK_SORT_DESC[k] ? -1 : 1; }
}
function mkSortList(list) {
  const k = mkSort.k, dir = mkSort.dir; if (!k) return list;
  const num = (v) => (v == null || Number.isNaN(+v) ? null : +v);
  const key = {
    pos: (p) => { const i = MK_POS_ORD.indexOf(p.position); return i < 0 ? 99 : i; },
    club: (p) => `${p.club && p.club.lg_name || ""}\u0001${p.club && p.club.name || ""}`,
    age: (p) => num(p.age),
    ab: (p) => num(p.ca),
    pot: (p) => (Array.isArray(p.ca_pot) ? p.ca_pot[1] * 1000 + p.ca_pot[0] : num(p.ca) != null ? p.ca * 1001 : null),
    price: (p) => (p.status === "nfs" ? null : num(p.price)),
  }[k];
  if (!key) return list;
  const tie = (a, b) => (num(b.ca) ?? -1) - (num(a.ca) ?? -1);
  return list.sort((a, b) => {
    const x = key(a), y = key(b);
    if (x == null || y == null) return x == null && y == null ? tie(a, b) : x == null ? 1 : -1;     // 没有值的（非卖品要价等）永远垫底
    const c = typeof x === "string" ? x.localeCompare(y, "zh") : x - y;
    return c ? c * dir : tie(a, b);
  });
}
const mkTh = (k, label, cls = "") => { const on = mkSort.k === k;
  return `<th class="${cls}${cls ? " " : ""}mk-sh${on ? " on" : ""}" data-mksort="${k}" title="点击排序${on ? "，再点反向" : ""}">${label}<i class="mk-ar">${on ? (mkSort.dir > 0 ? "▲" : "▼") : "⇅"}</i></th>`; };
/* 搜索覆盖全部候选（2026-11-29 玩家：“转会页能搜到的球员正好 1000 个，搜不到 K77、维尔茨、厄德高”）：d.market 只下发国内 400 ＋ 外联赛 600 人，
   搜索框以前只在这 1000 人里筛。现在有搜索词时向服务端查一次全量候选（/api/market/search：中文名 / 英文名 / 俱乐部，去变音符号，最多 60 条），
   把列表里没有的命中并进 d.market（带 _srv，无搜索词时不显示）；列表本身仍分页显示，不影响手机流畅度。 */
async function mkSearchSync(d) {
  const q = mkF.q.trim();
  if (!q || !d || d.demo || d._srvQ === q) return;
  let r = null; try { r = await post("/api/market/search", { q }); } catch (e) { r = null; }
  if (!r || !Array.isArray(r.market) || mkF.q.trim() !== q) return;          // 旧宿主没有这个接口 / 输入已变：保持原来的本地筛选
  d.market = d.market.filter((p) => !p._srv);
  const have = new Set(d.market.map((p) => p.id));
  for (const p of r.market) if (!have.has(p.id)) { p._srv = true; d.market.push(p); }
  d._srvQ = q;                                                           // 记在这份数据上：缓存换新后会重新查
}
/* 筛选覆盖全部候选（2026-12-06 用户：“为什么现在我们的转会市场还是只能显示1000人啊”）：d.market 只下发能力最高的约 1000 人，位置 / 联赛 / 年龄 /
   转会费 / 周薪 / 身高 / 非卖品筛选和表头排序以前只在这 1000 人里做，排在后面的人永远筛不出来。现在有这些条件时向服务端查一次全量候选
   （/api/market/query，最多 1000 条，按同一排序取前面的），并进 d.market（带 _q，条件一变就换掉）；页面自己的规则照旧再过一遍，所以结果和原来一致，只是候选变全了。
   星级、只看关注、名字这几条服务端不管（名字走 mkSearchSync）。旧宿主没有这个接口：保持原来的本地筛选。 */
function mkQueryFilt(budget) {
  const f = {}, num = (v) => (v === "" || v == null ? null : +v), min = (a, b) => (a == null ? b : b == null ? a : Math.min(a, b));
  if (mkLg) f.lg = mkLg;
  if (mkPos !== "全部") f.group = mkPos;
  if (mkF.pos) { f.pos = mkF.pos; f.can = !!mkF.can; }
  const fee = min(num(mkF.fee), mkOpt.budget && Number.isFinite(budget) ? budget : null); if (fee != null) f.fee = fee;
  if (num(mkF.wage) != null) f.wage = num(mkF.wage);
  if (num(mkF.amin) != null) f.amin = num(mkF.amin);
  const amax = min(num(mkF.amax), mkOpt.young ? 23 : null); if (amax != null) f.amax = amax;
  if (num(mkF.hmin) != null) f.hmin = num(mkF.hmin);
  if (num(mkF.hmax) != null) f.hmax = num(mkF.hmax);
  if (mkOpt.sale) f.sale = true;
  if (["age", "ab", "pot", "price"].includes(mkSort.k)) { f.sort = mkSort.k; f.dir = mkSort.dir; }
  return Object.keys(f).length ? f : null;
}
async function mkQuerySync(d, club) {
  if (!d || d.demo || !Array.isArray(d.market)) return;
  const budget = d.available != null ? d.available : d.budget != null ? d.budget : club ? club.budget : Infinity;
  const f = mkQueryFilt(budget), key = f ? JSON.stringify(f) : "";
  if (d._qKey === key) return;
  let rows = [];
  if (f) {
    let r = null; try { r = await post("/api/market/query", { filt: f }); } catch (e) { r = null; }
    if (!r || !Array.isArray(r.market)) return;                                            // 旧宿主没有这个接口 / 暂时拒绝：保持本地筛选
    const now = mkQueryFilt(budget); if ((now ? JSON.stringify(now) : "") !== key) return;    // 等待期间条件又变了：丢掉这次结果
    rows = r.market;
  }
  d.market = d.market.filter((p) => !p._q);
  const have = new Set(d.market.map((p) => p.id));
  for (const p of rows) if (!have.has(p.id)) { p._q = true; d.market.push(p); }
  d._qKey = key;
}
/* 2026-12-06 玩家：“周末转会搜不到 / 目前不在转会市场名单里”——从关注列表、他队球员资料点“去转会市场”时，选中的人可能不在下发的 1000 行里，
   列表找不到就退回第一行。这里按卡号补查一次并进 d.market（不是 _srv，清空搜索词也保留）。 */
async function mkEnsureSel(d) {
  if (mkSel == null || !d || d.demo || !Array.isArray(d.market) || d.market.some((p) => p.id === mkSel)) return;
  const r = await post("/api/market/search", { card: mkSel }).catch(() => null);
  const row = r && Array.isArray(r.market) && r.market[0];
  if (!row) return;
  if (row.id !== mkSel && d.market.some((p) => p.id === row.id)) { mkSel = row.id; return; }   // 同一真人的另一版本已在列表
  d.market.push(row); mkSel = row.id;
}
function mkList(d, club) {
  const real = !d.demo, budget = d.available != null ? d.available : d.budget != null ? d.budget : club ? club.budget : Infinity;
  const rules = mkRules(d, budget), list = d.market.filter((p) => (!p._srv || mkF.q.trim()) && rules.every((r) => r[2](p)));
  if (mkSort.k) mkSortList(list);
  else if (mkF.pos && mkF.beat) list.sort((a, b) => (b.overall > mkF.beat) - (a.overall > mkF.beat) || b.overall - a.overall);
  return { list, budget, real, rules };
}
// 结果为空：逐条去掉筛选，告诉玩家去掉哪一条会有多少人，一键放宽
function mkWhyEmpty(d, rules) {
  if (!rules.length) return `<div class="empty-note">${!d.demo && !d.market.length ? "市场暂时没有球员（新生涯开局时才会生成各俱乐部名单）" : "没有符合条件的球员"}</div>`;
  const tries = rules.map((r) => [r, d.market.filter((p) => rules.every((x) => x === r || x[2](p))).length]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return `<div class="mk-empty"><b>没有同时满足这些条件的球员</b>${tries.length ? `<span>去掉一条试试：</span>${tries.map(([r, n]) => `<button class="chip sm" data-mkdrop="${r[0]}">去掉“${esc(r[1])}” · ${n} 人</button>`).join("")}` : ""}<button class="chip sm" data-mkclear>清空筛选</button></div>`;
}
function mkDrop(key) {
  if (key === "lg") mkLg = 0; else if (key === "pos-g") mkPos = "全部"; else if (key === "pos") Object.assign(mkF, { pos: null, posName: "", beat: 0 }); else if (key in mkOpt) mkOpt[key] = false;
  else if (key === "watch") mkF.watch = false; else if (key === "q") mkF.q = ""; else mkF[key] = "";
}
// 搜索框边打边筛：只重画表格行与右侧详情，不整页重画（否则输入框失焦）
async function mkRefilter() {
  const [d, club] = await Promise.all([biz("market"), biz("club")]); if (!d) return;
  await mkSearchSync(d); await mkQuerySync(d, club);
  const { list, budget, real, rules } = mkList(d, club);
  if (!list.some((p) => p.id === mkSel)) mkSel = list.length ? list[0].id : null;
  mkLimit = MK_CHUNK;
  const body = $("#page .mk-table tbody"); if (!body) return draw();
  body.innerHTML = list.slice(0, mkLimit).map((x) => mkRow(x, d, budget, real)).join("") + mkMoreRow(list.length - mkLimit) || `<tr><td colspan="7">${mkWhyEmpty(d, rules)}</td></tr>`;
  bindPage(body);
  const old = $("#page .card.detail"); if (old) { const tmp = document.createElement("div"); tmp.innerHTML = mkDetail(d, club).trim(); const n = tmp.firstElementChild; n.style.animation = "none"; old.replaceWith(n); bindPage(n); }
}
async function viewMarket(name) {
  const [d, club] = await Promise.all([biz("market"), biz("club")]); if (!d) return viewPlan("transfer", name);
  await mkSearchSync(d); await mkQuerySync(d, club); await mkEnsureSel(d);
  const { list, budget, real, rules } = mkList(d, club), win = d.window || null;
  if (!list.some((p) => p.id === mkSel)) mkSel = list.length ? list[0].id : null;
  const at = list.findIndex((p) => p.id === mkSel);
  mkLimit = Math.max(MK_CHUNK, Math.min(list.length, (Math.floor(Math.max(0, at) / MK_CHUNK) + 1) * MK_CHUNK));     // 选中的那一行一定画出来
  const adv = rules.filter((r) => !["lg", "pos-g", "pos", "top", "budget", "young", "sale", "q"].includes(r[0])).length;
  const lgs = mkLeagues(d);
  // 2026-11-16 布局：联赛筛选从两行按钮改成一个下拉（十来个联赛的按钮在手机上要占两行）
  const lgChips = lgs.length ? `<select class="chip mk-lgsel${mkLg ? " on" : ""}" data-mklgsel title="按联赛筛选">${[[0, "全部联赛"], [-1, "本联赛"], ...lgs].map(([id, n]) => `<option value="${id}"${mkLg === id ? " selected" : ""}>${esc(n)}</option>`).join("")}</select>` : "";
  // E360（2026-11-18 用户：“这个夏窗能不能做到下面这里…简化一下…太占空间了”）：从顶栏挪到筛选栏最右，短写“夏窗 1天后 / 夏窗剩 7 天”，全句在悬停提示
  const winName = win ? (win.kind === "winter" ? "冬窗" : "夏窗") : "";
  const winTag = win ? `<span class="mk-win${win.open ? " open" : ""}" title="转会窗口：${winName}${win.open ? `${win.days} 天后关闭` : `${win.days} 天后开启`}">${win.open && EN ? "" : winName}${win.open ? `${EN ? "" : " · "}剩 ${win.days} 天` : ` ${win.days}天后`}</span>` : "";
  return `<div class="view mk-view" style="grid-template-columns:minmax(0,1fr) 250px">
    <div class="card mk-card" style="--i:0"><div class="filters"><span class="mk-seg">${["全部", "GK", "DF", "MF", "FW"].map((g) => `<button class="chip${mkPos === g ? " on" : ""}" data-mkp="${g}">${g}</button>`).join("")}</span>
      ${mkF.pos ? `<button class="chip on mk-posf" data-mkdrop="pos" title="去掉位置筛选">${esc(mkF.posName)} ×</button>` : ""}
      <button class="chip${mkOpt.top ? " on" : ""}" data-mko="top">★4+</button><button class="chip${mkOpt.budget ? " on" : ""}" data-mko="budget">≤ 预算</button><button class="chip${mkOpt.young ? " on" : ""}" data-mko="young">≤ 23 岁</button><button class="chip${mkOpt.sale ? " on" : ""}" data-mko="sale" title="隐藏俱乐部不卖的球员">非卖品 ×</button>
      <button class="chip${adv || mkMoreOpen ? " on" : ""}" data-mkadv><span>筛选</span>${adv ? ` ${adv}` : ""} ▾</button>
      <input class="mk-q" id="mk-q" type="search" placeholder="搜索球员 / 俱乐部" title="搜索球员 / 俱乐部" value="${esc(mkF.q)}">${lgChips}${winTag}</div>
      ${mkMoreOpen ? mkAdvPanel() : ""}
      <div class="cb scroll"><table class="mk-table"><thead><tr>${mkTh("pos", "位置")}<th title="姓名在右侧球员详情里">球员</th>${mkTh("club", "俱乐部")}${mkTh("age", "年龄", "n")}${mkTh("ab", "能力", "n")}${mkTh("pot", "潜力", "n")}${mkTh("price", "要价", "n")}</tr></thead><tbody>
      ${list.slice(0, mkLimit).map((x) => mkRow(x, d, budget, real)).join("") + mkMoreRow(list.length - mkLimit) || `<tr><td colspan="7">${mkWhyEmpty(d, rules)}</td></tr>`}</tbody></table></div></div>
    ${mkDetail(d, club)}</div>`;
}
// 更多筛选：一块浮在表格上方的面板（不占表格高度）——精确位置、最高转会费、最高周薪、年龄区间、只看关注、清空
function mkAdvPanel() {
  const POS = ["GK", "CB", "LB", "RB", "DMF", "CMF", "LMF", "RMF", "AMF", "LWF", "RWF", "SS", "CF"];
  const on = (x) => mkF.pos && mkF.pos.length === 1 && mkF.pos[0] === x;
  return `<div class="mk-adv"><div class="mk-adv-r"><span>精确位置</span><span class="mk-posgrid">${POS.map((x) => `<button class="chip sm${on(x) ? " on" : ""}" data-mkpos="${x}" title="${POS_ZH[x]}">${x}</button>`).join("")}</span></div>
    <div class="mk-adv-r"><span>上限</span><label>转会费 ≤ €<input data-mkf="fee" type="number" inputmode="decimal" value="${esc(mkF.fee)}" placeholder="不限">M</label><label>周薪 ≤ €<input data-mkf="wage" type="number" inputmode="numeric" value="${esc(mkF.wage)}" placeholder="不限">K</label>
      <label>年龄 <input data-mkf="amin" type="number" inputmode="numeric" value="${esc(mkF.amin)}" placeholder="16"> ～ <input data-mkf="amax" type="number" inputmode="numeric" value="${esc(mkF.amax)}" placeholder="40"></label>
      <label>身高 <input data-mkf="hmin" type="number" inputmode="numeric" value="${esc(mkF.hmin)}" placeholder="160"> ～ <input data-mkf="hmax" type="number" inputmode="numeric" value="${esc(mkF.hmax)}" placeholder="205"> cm</label></div>
    <div class="mk-adv-r"><span>其他</span><button class="chip sm${mkF.watch ? " on" : ""}" data-mkwatchf>★ 只看关注</button><label class="mk-can"><input type="checkbox" data-mkcan ${mkF.can ? "checked" : ""}>能踢该位置的也算</label><button class="chip sm" data-mkclear>清空</button><button class="chip sm on" data-mkadv>完成</button></div></div>`;
}
function mkDetail(d, club) {
  const real = !d.demo, budget = d.available != null ? d.available : d.budget != null ? d.budget : club ? club.budget : Infinity, win = d.window || null;
  const p = d.market.find((x) => x.id === mkSel), over = p && p.price > budget, star = p && d.shortlist.includes(p.id);
  const live = p && p.bid && ["pending", "countered", "agreed", "personal"].includes(p.bid.state) ? p.bid : null;   // 正在谈的报价（等待答复 / 对方还价 / M6-E1 和球员谈条款）
  const clubCrest = mkClubCrest, st = p ? mkStars(p, d.star_ref) : null, nfs = p && p.status === "nfs", ref = p ? (nfs ? p.value : p.price) : 0;
  return `<div class="card detail" style="--i:1">${p ? `<div class="ch">球员详情<button class="r" ${real ? `data-mkwatch="${p.id}"` : later()}>${star ? "★ 已关注" : "☆ 关注"}</button></div>
      <div class="who">${pfaceGo(p, p.club && p.club.id, "lg")}<div><b>${esc(p.name)}</b><small>${esc(posLabel(p.position))} · ${p.age} 岁${p.height ? ` · ${p.height}cm` : ""} · ${clubCrest(p.club)} ${esc(p.club.name)}${p.club.lg ? `（${esc(p.club.lg_name)}）` : ""}</small>${p.version ? `<small class="ver" title="${esc(p.version)}">${esc(p.version)}</small>` : ""}</div></div>
      <div class="cb" title="星级是全联赛统一的刻度：3 星＝联赛中游主力，5 星＝世界级；具体能力签下后才知道"><div class="meter mk-st"><span>能力</span>${starsHtml(st.ab)}</div><div class="meter mk-st"><span>潜力</span>${starsHtml(st.lo, st.hi, "pot")}</div>${mkVsTag(p.ca, d)}
      </div>
      <div class="price"><div><small>俱乐部要价${p.status === "listed" ? ` <span class="mk-lst">挂牌</span>` : ""}${club && !nfs ? ` · <span class="${ref > budget ? "dn" : ""}" title="占转会预算">预算 ${Math.round(ref / budget * 100)}%</span>` : ""}</small>${nfs ? `<span class="mk-nfs big" title="一般报价不会考虑，只有高到无法拒绝的报价才可能成交">非卖品</span>` : `<span class="num" data-to="${p.price}" data-pre="€" data-suf="M">${money(p.price, 0)}</span>`}</div><div style="text-align:right"><small>期望周薪</small><span class="num" style="font-size:19px;color:var(--ink)">${kfmt(p.wage)}</span></div></div>
      <div class="acts"><button class="btn" ${real ? `data-mkcmp="${p.id}"` : `data-tab="transfer:1"`}>${real ? "对比" : "球探报告"}</button>${real
        ? (live ? (live.state === "agreed" ? `<button class="btn gold" data-terms="${live.id}">谈个人条款</button>`
            : `<button class="btn" data-tab="transfer:2">${live.state === "pending" ? "已报价 · 等待答复" : live.state === "personal" ? "已开条件 · 等球员答复" : `对方还价 ${money(live.fee, 1)}`}</button>`)
          : !win || !win.open ? `<button class="btn" disabled>窗口关闭</button>` : `<button class="btn gold" data-mkbid="${p.id}">发起报价</button>`)
        : `<button class="btn ${over ? "" : "gold"}" ${over ? "disabled" : later("报价功能在经营层上线后开放")}>${over ? "超出预算" : "发起报价"}</button>`}</div>` : `<div class="empty-note">选一名球员</div>`}</div>`;
}
// 真实联赛的标志 (服务端 career.comp_logo = 竞赛 ID, 游戏里有才给; 图在 /img/comp/L<id>.png)
const lgLogo = () => (S && S.career && S.career.comp_logo ? `<img class="lg-logo" src="/img/comp/L${S.career.comp_logo}.png" alt="">` : "");
const crestId = (id, code, c, cls = "") => `<span class="cw ${cls}${id ? "" : " fb"}">${id ? `<img src="/img/emblem/${id}.png" alt="" onerror="this.parentNode.classList.add('fb')">` : ""}<i style="--c:${c || "#555"}">${esc(code)}</i></span>`;
async function viewScout(name) {
  const d = await biz("market"); if (!d) return viewPlan("transfer", name);
  const sl = d.market.filter((p) => d.shortlist.includes(p.id));
  const note = (p) => (p.ca_pot ? p.ca_pot[1] : 0) - (p.ca || 0) >= 12 ? "年轻、成长空间大，建议尽早签下" : ["up", "eq"].includes((mkVsUs(p.ca, d) || [])[0]) ? "即战力，能直接进首发" : "稳定的轮换人选";
  return `<div class="view" style="grid-template-columns:minmax(0,1fr)"><div class="card"><div class="ch">关注名单<span class="r">${sl.length} 人 · 在“市场”里点 ☆ 加入</span></div>
    <div class="cb scroll"><div class="ycards">${sl.map((p, i) => `<div class="ycard" style="--i:${i}"><div class="yt">${pos(p.position)}<span class="muted">${p.age} 岁</span></div><b>${pfaceGo(p, p.club && p.club.id, "lg")}${esc(p.name)}</b>
      <div class="ypot"><span>能力</span>${starsHtml(mkStars(p, d.star_ref).ab)}<span>潜力</span>${starsHtml(mkStars(p, d.star_ref).lo, mkStars(p, d.star_ref).hi, "pot")}</div><small>${crestId(p.club.id, p.club.code, p.club.c, "sm")} ${esc(p.club.name)} · ${p.status === "nfs" ? '<b class="mk-nfs">非卖品</b>' : `要价 <b style="color:var(--gold)">${money(p.price, 0)}</b>`}</small>
      <small style="color:var(--ink2)">球探：${note(p)}</small><button class="btn sm" data-mkgo="${p.id}">在市场中查看</button></div>`).join("") || `<div class="empty-note">还没有关注的球员</div>`}</div></div></div></div>`;
}
async function viewOffers(name) {
  const [d] = await Promise.all([biz("market"), biz("squad").catch(() => null)]); if (!d) return viewPlan("transfer", name);
  const ST = { pending: ["待答复", "var(--draw)"], accepted: ["已成交", "var(--win)"], rejected: ["已拒绝", "var(--loss)"], expired: ["已过期", "var(--ink3)"] }, real = !d.demo;
  const col = (title, rows, mine) => `<div class="card"><div class="ch">${title}<span class="r">${rows.length} 条</span></div><div class="cb scroll">
    ${rows.map((o) => `<div class="offer">${pos(o.position)}<div><b>${pface(o)}${esc(o.player)}</b><span>${mine ? (real ? "签自" : "向") : "来自"} ${o.clubId ? crestId(o.clubId, String(o.club).slice(0, 3), "#555", "sm") + " " : ""}${esc(o.club)} · ${o.state === "pending" ? `剩 ${esc(o.expires)}` : ""}</span></div><span class="num" style="color:var(--gold);font-size:20px">${money(o.fee, real ? 1 : 0)}</span>
      <em style="color:${(ST[o.state] || ST.expired)[1]}">${(ST[o.state] || ST.expired)[0]}</em>${o.state === "pending" ? (mine ? `<button class="btn sm" ${later()}>撤回</button>` : real ? `<button class="btn sm" data-oact="reject" data-oid="${o.id}">拒绝</button><button class="btn sm pri" data-oact="accept" data-oid="${o.id}">接受</button>` : `<button class="btn sm" ${later()}>拒绝</button><button class="btn sm pri" ${later()}>接受</button>`) : ""}</div>`).join("") || `<div class="empty-note">没有报价</div>`}</div></div>`;
  // 真数据的“我的报价”：每个向别的俱乐部发出的报价，从等待答复到成交 / 还价 / 拒绝
  // M6-E1：俱乐部同意转会费后进入球员段——agreed（去谈个人条款）/ personal（等球员隔天答复）/ collapsed（谈判破裂）
  const OUT = { pending: ["等待答复", "var(--draw)"], countered: ["对方还价", "var(--gold)"], agreed: ["谈个人条款", "var(--gold)"], personal: ["等球员答复", "var(--draw)"], accepted: ["已成交", "var(--win)"], rejected: ["已拒绝", "var(--loss)"], expired: ["已过期", "var(--ink3)"], withdrawn: ["已撤回", "var(--ink3)"], failed: ["没能办成", "var(--loss)"], collapsed: ["谈判破裂", "var(--loss)"] };
  const lastAns = (o) => { const t = o.terms && o.terms.offers.length ? o.terms.offers[o.terms.offers.length - 1] : null; const race = o.terms && o.terms.competition, winner = race && race.offers.find((x) => x.team === race.winner); return winner ? `球员选择加盟 ${winner.club}` : t && t.answer && !t.answer.ok ? t.answer.text : ""; };
  const outRow = (o) => { const st = OUT[o.state] || ["", "var(--ink3)"], talk = o.state === "agreed" || o.state === "personal" || o.state === "collapsed";
    const lostTo = o.state === "collapsed" && o.race && o.race.winner != null;
    const stl = lostTo ? "竞争落败" : st[0];          // 不改共用的 OUT 表，只换这一行的标签
    const sub = talk ?`${o.clubId === 0 ? "自由身 · 不需要转会费" : `${esc(o.club)} 同意 ${money(o.fee, 1)}`}${o.state === "agreed" ? ` · ${esc(o.expires)} · 还能谈 ${o.terms.offers_left} 次` : o.state === "personal" ? ` · ${esc(o.expires)}` : ""}`
      : `向 ${o.clubId ? crestId(o.clubId, String(o.club).slice(0, 3), "#555", "sm") + " " : ""}${esc(o.club)} · 报价 ${money(o.bid, 1)} · 要价 ${money(o.ask, 1)}${o.state === "countered" ? ` · 剩 ${esc(o.expires)}` : o.state === "pending" ? ` · ${esc(o.expires)}` : ""}`;
    const why = talk && lastAns(o) && !lostTo ? `<small class="of-why">${o.state === "collapsed" ? "" : "上次答复："}${esc(lastAns(o))}</small>` : "";
    return `<div class="offer${o.race ? " raced" : ""}">${pos(o.position)}<div><b>${pface(o)}${esc(o.player)}</b><span>${sub}</span>${why}${mkRaceLine(o)}</div><span class="num" style="color:var(--gold);font-size:20px">${money(o.fee, 1)}</span>
      <em style="color:${st[1]}">${stl}</em>${o.state === "pending" || o.state === "personal" ? `<button class="btn sm" data-wd="${o.id}">撤回</button>` : o.state === "countered" ? `<button class="btn sm" data-wd="${o.id}">撤回</button><button class="btn sm pri" data-ctr="${o.id}">接受还价</button>` : o.state === "agreed" ? `<button class="btn sm" data-wd="${o.id}">放弃</button><button class="btn sm pri" data-terms="${o.id}">谈条款</button>` : ""}</div>`; };
  if (!real) return `<div class="view" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr)">${col("收到的报价", d.offers.incoming, false)}${col("发出的报价", d.offers.outgoing, true)}</div>`;
  // 体验评审 U07/U08（批次 C）：一张单列清单——“需要你处理”（对方还价、收到的出价）→“等待答复”→“刚成交”（带查看新援 / 安排上阵）→ 历史折叠。
  // 标题按待办计数，不再对已成交的报价写“答复在下一场比赛后”；矮屏不再出现半边空栏。
  const own = new Map((d.own || []).map((p) => [String(p.pid), p]));
  const out = d.offers.outgoing, inc = d.offers.incoming;
  const reply = [...out.filter((o) => o.state === "agreed" || o.state === "countered"), ...inc.filter((o) => o.state === "pending")];
  const wait = out.filter((o) => o.state === "pending" || o.state === "personal");
  const done = out.filter((o) => o.state === "accepted");
  const lost = out.filter((o) => o.state === "collapsed" && o.race && o.race.winner != null);      // 竞争落败单独一节，不沉到历史里
  const hist = [...out.filter((o) => !["countered", "pending", "accepted", "agreed", "personal"].includes(o.state) && !lost.includes(o)), ...inc.filter((o) => o.state !== "pending")];
  const incRow = (o) => `<div class="offer">${pos(o.position)}<div><b>${pface(o)}${esc(o.player)}</b><span>${o.clubId ? crestId(o.clubId, String(o.club).slice(0, 3), "#555", "sm") + " " : ""}${esc(o.club)} 求购 · ${o.state === "pending" ? `剩 ${esc(o.expires)}` : ""}</span></div><span class="num" style="color:var(--gold);font-size:20px">${money(o.fee, 1)}</span>
    <em style="color:${(ST[o.state] || ST.expired)[1]}">${o.state === "pending" ? "收到出价" : (ST[o.state] || ST.expired)[0]}</em>${o.state === "pending" ? `<button class="btn sm" data-oact="reject" data-oid="${o.id}">拒绝</button><button class="btn sm pri" data-oact="accept" data-oid="${o.id}">接受</button>` : ""}</div>`;
  const doneRow = (o) => { const p = own.get(String(o.pid)), w = BIZ.squad && BIZ.squad.players && BIZ.squad.players[String(o.pid)];
    const where = !p ? "已不在队中" : p.in_squad ? "已在 23 人名单" : "在预备队";
    const role = o.signed ? ROLE_ZH[o.signed.role] : "";
    return `<div class="offer done">${pos(o.position)}<div><b>${pface(o)}${esc(o.player)}</b><span>签自 ${esc(o.club)} · 转会费 ${money(o.fee, 1)}${o.signed ? ` · 周薪 ${kfmt(o.signed.wage)} · ${o.signed.years} 年 · ${role}` : w && w.wage != null ? ` · 周薪 ${kfmt(w.wage)}` : ""} · ${where}</span>${mkRaceLine(o)}</div>
      <em style="color:var(--win)">已成交</em>${p ? `<button class="btn sm" data-player="${esc(o.pid)}">查看新援</button>${p.in_squad ? "" : `<button class="btn sm pri" data-sub="${esc(o.pid)}">安排上阵</button>`}` : ""}</div>`; };
  const sec = (title, rows) => rows ? `<div class="ibg">${title}</div>${rows}` : "";
  const head = [reply.length ? `需回复 <b class="up">${reply.length}</b>` : "", wait.length ? `等待 <b>${wait.length}</b>` : "", done.length ? `已成交 <b>${done.length}</b>` : ""].filter(Boolean).join(" · ") || "没有进行中的报价";
  const body = sec("需要你处理", reply.map((o) => (o.bid !== undefined ? outRow(o) : incRow(o))).join(""))
    + sec("等待答复", wait.map(outRow).join(""))
    + sec("刚成交", done.map(doneRow).join(""))
    + sec("竞争落败", lost.map(outRow).join(""))
    + (hist.length ? `<details class="of-hist"><summary class="ibg">历史 · ${hist.length} 条 ›</summary>${hist.map((o) => (o.bid !== undefined ? outRow(o) : incRow(o))).join("")}</details>` : "");
  return `<div class="view" style="grid-template-columns:minmax(0,1fr)"><div class="card"><div class="ch">报价<span class="r">${head}</span></div>
    <div class="cb scroll">${reply.length + wait.length + done.length + lost.length ? body : `<div class="empty-note">还没有报价。在“市场”里选一名球员点“发起报价”；挂牌出售的球员收到出价也会出现在这里</div>${body}`}</div></div></div>`;
}
async function viewListings(name) {
  const d = await biz("market"); if (!d) return viewPlan("transfer", name);
  const real = !d.demo;
  return `<div class="view" style="grid-template-columns:minmax(0,1fr)"><div class="card"><div class="ch">挂牌出售<span class="r"><button class="btn sm" ${real ? `data-lst="new"` : later()}>挂牌新球员</button></span></div>
    <div class="cb scroll"><table><thead><tr><th>位置</th><th>球员</th><th class="n">能力</th><th class="n">${real ? "身价" : "挂牌价"}</th>${real ? `<th class="n">挂牌价</th>` : ""}<th class="n">感兴趣的俱乐部</th><th class="n">已挂牌</th><th class="c">操作</th></tr></thead><tbody>
    ${d.listings.map((l) => `<tr><td>${pos(l.position)}</td><td class="name">${pface(l)}<b>${esc(l.name)}</b></td><td class="n">${ovr(l.overall)}</td>${real ? `<td class="n"><span class="num muted">${money(l.value, 1)}</span></td>` : ""}<td class="n"><span class="num" style="color:var(--gold)">${money(l.price, real ? 1 : 0)}</span></td><td class="n">${l.interest} 家</td><td class="n muted">${l.days} 天</td><td class="c">${real ? `<button class="btn sm" data-lst="${l.pid}">改价</button> <button class="btn sm" data-unlist="${l.pid}">撤牌</button>` : `<button class="btn sm" ${later()}>改价</button> <button class="btn sm" ${later()}>撤牌</button>`}</td></tr>`).join("") || `<tr><td colspan="${real ? 8 : 7}"><div class="empty-note">没有挂牌球员${real ? "。挂牌后转会窗开着的每一天都有俱乐部可能出价，也可以直接“立即出售”" : ""}</div></td></tr>`}</tbody></table></div></div></div>`;
}
/* ---- 转会操作（2026-11-14，M4 批 6）：签下 / 关注 / 挂牌 / 出售 / 接受或拒绝报价 / 预备队球员上阵。服务端 iml_market；下面只有弹窗和调用。 ---- */
function mkDialog(title, body, actions, cls = "") {          // cls "fm"：FM 式谈判单外观（45-fm-sheet.js）
  $$("#mkdlg").forEach((e) => e.remove());
  const el = document.createElement("div"); el.id = "mkdlg"; el.className = "dlg-back";
  el.innerHTML = `<div class="dlg wide ${cls}" role="dialog" aria-modal="true"><b class="dlg-t">${title}</b>${body}<div class="dlg-b">${actions.map((a, i) => `<button data-i="${i}" class="${a.pri ? "pri" : ""}${a.warn ? " warn" : ""}" ${a.off ? "disabled" : ""}>${a.label}</button>`).join("")}</div></div>`;
  document.body.appendChild(el);
  const close = () => { document.removeEventListener("keydown", onKey); el.remove(); };
  const onKey = (e) => { if (e.key === "Escape") { sound("back"); close(); } };
  document.addEventListener("keydown", onKey);
  el.addEventListener("click", (e) => { if (e.target === el) { sound("back"); close(); } });
  $$(".dlg-b button", el).forEach((b) => b.onclick = async () => { const a = actions[+b.dataset.i]; if (!a.fn) { sound("back"); return close(); } b.disabled = true; const keep = await a.fn(el, close); if (keep === false) b.disabled = false; });
  return el;
}
const mkFail = (r) => { if (!r || r.error || !r.ok) { toast((r && r.error) || "操作失败，请重试"); return true; } return false; };       // 宿主动作成功一律回 {ok:true,…}：空回包（宿主不认识这个动作）也算失败
// 2026-11-14 用户：“这种弹窗能不能全部取消掉”——操作成功不再弹底部提示，结果直接体现在刷新后的页面（报价状态、预算、名单）里；
// msg 参数保留给调用处当说明，不显示。失败提示（mkFail 等）仍然保留，否则按钮没反应时玩家不知道为什么。
async function mkAfter(msg) { $$("#mkdlg").forEach((e) => e.remove()); await refresh(true); }
// 发起报价（FM 式，2026-11-14 用户：“转会不要直接签下，要俱乐部发起报价”）：向球员所在俱乐部报一个转会费，俱乐部两天后答复（M5-D-b）——
// 达到他们的底线就接受并完成转会；略低于底线会还价（在“报价”页接受还价或撤回）；太低直接拒绝并冷却几轮。已承诺给报价的钱不能再用于别的报价。
async function mkBid(card) {
  const d = await biz("market"), p = d && d.market.find((x) => x.id === card); if (!p) return;
  const min = d.limits ? d.limits.min_bid : 0.3, avail = d.available, bal = d.budget, com = Math.max(0, +(bal - avail).toFixed(1));
  const nfs = p.status === "nfs", ref = nfs ? p.value : p.price, what = nfs ? "身价" : "要价";       // 非卖品：没有公开要价，拿身价作参照
  const who = fmWho({ ...p, stars: mkStars(p, d.star_ref) }, { color: p.club.c, crest: `<span class="fm-cl">${crestId(p.club.id, p.club.code, p.club.c, "sm")}${esc(p.club.name)}</span>`,
    tag: nfs ? "非卖品" : p.status === "listed" ? "挂牌出售" : "", facts: [["身价", money(p.value, 1)], ["期望周薪", kfmt(p.wage)], ["版本", esc(p.version || "—")]] });
  const pct = (f) => (ref * f).toFixed(1);
  // 2026-11-17 用户：“发起报价 弹窗 你优化一下吧”——顶部流程条（让人知道俱乐部同意后还有个人条款与可能的竞争合同）；
  // 左＝体育总监的话＋转会费；右＝总投入（转会费＋按期望周薪 3 年估的工资）与预算、竞争风险（/api/market/interest：同一世界里有位置需求、
  // 资金与薪资空间、可能开出竞争合同的球队；只读估算，不抽签，真正开价最多 2 家）。
  const steps = [["报价", "现在"], ["俱乐部答复", "2 天"], ["个人条款", "周薪 · 年限 · 定位"], ["竞争合同", "可能出现"], ["成交", ""]];
  const flow = `<ol class="bd-flow">${steps.map(([t, s], i) => `<li class="${i === 0 ? "on" : ""}${i === 3 ? " race" : ""}"><b>${t}</b>${s ? `<small>${s}</small>` : ""}</li>`).join("")}</ol>`;
  const voice = nfs ? fmQuote(`${esc(p.club.name)} · 体育总监`, `${esc(p.name)} 不在我们的出售名单上——<b>他是非卖品</b>。一般的报价我们不会考虑，也不会还价。`, "bad")
      : fmQuote(`${esc(p.club.name)} · 体育总监`, `${p.status === "listed" ? "我们愿意放他走。" : ""}要价 <b class="gold">${money(p.price, 1)}</b>。${p.seller?.text ? `要价考虑了：${esc(p.seller.text)}。` : ""}低一些我们也会认真考虑，两天内答复。`);
  const feeSec = fmSec("转会费", `<div class="fm-row">${fmStep("mk-fee", Math.min(nfs ? ref * 1.5 : ref, avail).toFixed(1), { step: 0.5, min: (p.price * min).toFixed(1), dec: 1, unit: "M €" })}</div>
        <div class="fm-quick bd-quick">${nfs ? `<button class="chip sm" data-fill="mk-fee:${pct(1)}">身价</button><button class="chip sm" data-fill="mk-fee:${pct(1.5)}">×1.5</button><button class="chip sm" data-fill="mk-fee:${pct(2.5)}">×2.5</button>`
          : `<button class="chip sm" data-fill="mk-fee:${pct(0.85)}">要价 85%</button><button class="chip sm" data-fill="mk-fee:${pct(0.95)}">95%</button><button class="chip sm" data-fill="mk-fee:${pct(1)}">要价</button>`}</div>${fmMeter("mk-vs", "mk-fee")}`);
  const costSec = fmSec("总投入", `<div class="bd-cost"><div><small>转会费</small><b class="num" id="bd-fee"></b></div><i>＋</i><div><small>工资 · 3 年</small><b class="num">${money(p.wage * 52 * 3 / 1000, 1)}</b></div><i>＝</i><div class="t"><small>合计</small><b class="num" id="bd-total"></b></div></div>
      ${fmMeter("mk-bud")}`, `周薪按期望 ${kfmt(p.wage)} 估`);
  const riskSec = fmSec("竞争风险", `<div class="bd-risk" id="bd-risk"><small class="muted">正在估算…</small></div>`);
  const main = `${flow}<div class="fm-cols bd-cols"><div class="fm-c">${voice}${feeSec}</div><div class="fm-c">${costSec}${riskSec}</div></div>`;
  const el = mkDialog("发起报价", fmSheet(who, main, "bd"),
    [{ label: "取消" }, { label: "发出报价", pri: true, fn: async (box) => { const r = await post("/api/market/bid", { card, fee: +$("#mk-fee", box).value }); if (mkFail(r)) return false; sound("ok"); await mkAfter(`已向${p.club.name}报价 ${money(r.fee, 1)}`); } }], "fm");
  // 竞争风险：转会费变了重新估（对手也要付同样的转会费，钱不够的就不来抢）；防抖，只认最新一次
  let rt = 0, rseq = 0;
  const risk = () => { clearTimeout(rt); rt = setTimeout(async () => { const mine = ++rseq; let r = null;
    try { r = await post("/api/market/interest", { card, fee: +$("#mk-fee", el).value || 0 }); } catch (e) { r = null; }
    const box = $("#bd-risk", el); if (mine !== rseq || !box || !document.body.contains(el)) return;
    if (!r || r.error || !Array.isArray(r.clubs)) { box.innerHTML = `<small class="muted">暂时估算不了</small>`; return; }
    const n = r.clubs.length, lv = n === 0 ? "low" : n <= 2 ? "mid" : "high";
    box.dataset.lv = lv;
    box.innerHTML = n === 0 ? `<div class="bd-rh"><em>低</em><span>没有别的俱乐部有能力争夺他</span></div>`
      : `<div class="bd-rh"><em>${lv === "high" ? "高" : "中"}</em><span>另有 <b>${n}</b> 家俱乐部有需要、也付得起</span></div>`
        + `<div class="bd-rc">${r.clubs.slice(0, 6).map((c) => `<span title="${esc(c.club)} · 实力 #${c.rank} · 会给${ROLE_ZH[c.role] || ""}">${crest(c.team, "sm")}<small>${ROLE_ZH[c.role] || ""}</small></span>`).join("")}${n > 6 ? `<small class="muted">+${n - 6}</small>` : ""}</div>`
        + `<small class="bd-rn">俱乐部同意后，其中最多 ${r.max || 2} 家可能开出合同，2～4 天内球员比较后决定去向</small>`; }, 300); };
  const paint = () => { const f = +$("#mk-fee", el).value || 0, r = f / ref;
    fmMeterSet($("#mk-vs", el), nfs ? { add: f, cap: ref, max: ref * 3, limit: false, tone: "mid", label: `身价的 ${Math.round(r * 100)}%（非卖品，没有公开要价）`, value: money(f, 1) }
      : { add: f, cap: ref, max: ref * 1.25, tone: r >= 1 ? "ok" : r >= 0.85 ? "mid" : "low", label: gapTxt(r, what), value: `${Math.round(r * 100)}%` });
    fmMeterSet($("#mk-bud", el), { base: com, add: f, cap: bal, max: bal, tone: f > avail ? "" : "mid", label: f > avail ? "超出可用转会预算" : `报价后可用 · 已承诺 ${money(com, 1)}`, value: money(Math.max(0, avail - f), 1) });
    $("#bd-fee", el).textContent = money(f, 1); $("#bd-total", el).textContent = money(f + p.wage * 52 * 3 / 1000, 1); risk(); };
  fmBind(el, paint); paint();
}
// M6-E1 两段谈判（契约 INDEPENDENT_MASTER_LEAGUE_M6_NEGOTIATION.md；用户定：球员隔天答复）：俱乐部同意转会费后，和球员谈周薪 / 年限 / 队内定位。
// 每个定位旁写他的要价（服务端 iml_terms.hints），并说明他现在的角色与在我队“可信”的最高定位；上次被拒的原因放在顶上。提交后他第二天答复，“继续”会停下。
const ROLE_ZH = { core: "核心", starter: "主力", rotation: "轮换", prospect: "培养" };
/* 竞争合同（E343/E344 的 CPU 竞价，2026-11-17 用户：“优化一下转会签约的UI吧 我们不是做了CPU竞价吗”）：
   谈条款弹窗里一块对比板——第一行我方（随周薪 / 定位 / 年限实时变），下面每家对手：队徽、周薪、定位、年限、实力排名；
   逐项和我方比，对手更好标红、我方更好标绿；右上角倒计时与“领先 / 落后”（服务端预览 competition 一项，不涉及隐藏的接受概率）。
   报价页：竞争中的报价带“竞争 · N 家”与对手队徽；失利写“被 ×× 抢走”并并排两份合同；赢了写“击败 N 家”。 */
const ROLE_LV = { core: 3, starter: 2, rotation: 1, prospect: 0 };
function mkRaceRow(team, label, t, rank, ours, me) {
  const cmp = (a, b, hi = true) => (me || a == null || b == null || a === b ? "" : (hi ? a > b : a < b) ? " up" : " dn");    // up＝对手这一项更好（对我们不利）
  return `<div class="rc-r${me ? " me" : ""}"><span class="rc-t">${crest(team, "sm")}<b>${esc(label)}</b></span>`
    + `<span class="rc-v${cmp(t.wage, ours.wage)}">${kfmt(t.wage)}</span><span class="rc-v${cmp(ROLE_LV[t.role], ROLE_LV[ours.role])}">${ROLE_ZH[t.role] || "—"}</span>`
    + `<span class="rc-v">${t.years}年</span><span class="rc-v${cmp(rank, ours.rank, false)}" title="俱乐部实力排名">${rank ? `#${rank}` : "—"}</span></div>`;
}
// 报价页一行：竞争中＝“竞争 · N 家”＋对手队徽；失利＝被谁抢走＋两份合同并排；成交＝击败 N 家
function mkRaceLine(o) {
  const r = o.race; if (!r || !r.rivals || !r.rivals.length) return "";
  const crests = (list) => list.map((x) => `<i title="${esc(x.club)} · ${kfmt(x.wage)} · ${ROLE_ZH[x.role] || ""} · ${x.years}年">${crest(x.team, "sm")}</i>`).join("");
  const live = r.rivals.filter((x) => x.state === "active");
  if (o.state === "agreed" || o.state === "personal")
    return live.length ? `<div class="of-race live"><em>竞争 · ${live.length} 家</em>${crests(live)}<small>${live.map((x) => esc(x.club)).join("、")}</small></div>` : "";
  if (o.state === "collapsed" && r.winner != null) {
    const w = r.rivals.find((x) => x.team === r.winner), ours = o.terms && o.terms.offers.length ? o.terms.offers[o.terms.offers.length - 1] : null;
    // 对方合同里胜过我方的那几项标红（周薪更高 / 定位更高），一眼看出输在哪
    const beat = (k) => ours && w && (k === "wage" ? w.wage > ours.wage : ROLE_LV[w.role] > ROLE_LV[ours.role]);
    // 两份合同上下对齐成一个小表（对方一行、我方一行），旁边一句“输在 周薪 · 定位”；原来挤在一行、我方是灰色小字看不清
    const cells = (x, mark) => `<span class="${mark && beat("wage") ? "up" : ""}">${kfmt(x.wage)}</span><span class="${mark && beat("role") ? "up" : ""}">${ROLE_ZH[x.role] || "—"}</span><span>${x.years}年</span>`;
    const why = [beat("wage") && "周薪", beat("role") && "定位"].filter(Boolean);
    const cmp = w && ours ? `<div class="of-cmp"><span class="k">${crest(w.team, "sm")}对方</span>${cells(w, true)}<span class="k me">${crest(me(), "sm")}我方</span>${cells(ours, false)}</div>`
      + (why.length ? `<small class="why">输在 ${why.join(" · ")}</small>` : "") : "";
    return `<div class="of-race lost"><em>被抢走</em>${w ? `<i>${crest(w.team, "sm")}</i><b>${esc(w.club)}</b>${w.rank ? `<small>实力第 ${w.rank}</small>` : ""}` : ""}</div>`
      + (cmp ? `<div class="of-lost">${cmp}</div>` : "");
  }
  if (o.state === "accepted") return `<div class="of-race won"><em>击败 ${r.rivals.length} 家</em>${crests(r.rivals)}</div>`;
  return "";
}
function mkRaceBoard(rivals, ours, { when = "", state = "" } = {}) {
  const pill = state ? `<em class="rc-st ${state === "ok" ? "lead" : "trail"}">${state === "ok" ? "领先" : "落后"}</em>` : "";
  return `<div class="rc-head"><span>${pill}${when ? `<small>${esc(when)}</small>` : ""}</span></div>`
    + `<div class="rc-grid"><div class="rc-r h"><span>球队</span><span>周薪</span><span>定位</span><span>年限</span><span>实力</span></div>`
    + mkRaceRow(me(), "我方", ours, ours.rank, ours, true) + rivals.map((o) => mkRaceRow(o.team, o.club, o, o.rank, ours, false)).join("") + `</div>`;
}
async function mkTerms(id) {
  const [d, club] = await Promise.all([biz("market"), biz("club").catch(() => null)]);
  const o = d && d.offers.outgoing.find((x) => x.id === id); if (!o || !o.terms || !o.terms.hints) return toast("这个报价现在不能谈条款");
  const h = o.terms.hints, roles = Object.keys(h.want), last = o.terms.offers.length ? o.terms.offers[o.terms.offers.length - 1] : null;
  let role = roles.includes(h.expects) ? h.expects : roles[0], years = 3;
  const LV = { core: 3, starter: 2, rotation: 1, prospect: 1 }, SHARE = { core: "参与 70%+（替补按⅓计）", starter: "参与 50%+（替补按⅓计）", rotation: "参与 20%+（替补按⅓计）", prospect: "参与 10%+（替补按⅓计）" };
  const race = o.terms.competition, rivals = race && race.offers ? race.offers : [];
  const ourRank = o.race ? o.race.our_rank : null;
  let raceState = "";                                                    // 预览里 competition 一项：ok＝领先 / talk＝落后
  const raceNote = rivals.length ? fmSec(`竞争合同 · ${rivals.length} 家`, `<div class="mk-race" id="mk-race"></div>`, "") : "";
  const replyNote = rivals.length ? `${esc(race.decision_on)} 决定去向` : "他明天答复";
  const used = o.terms.offers.length, total = used + o.terms.offers_left;
  const pips = `<span class="fm-pips" title="还能谈 ${o.terms.offers_left} 次">${Array.from({ length: total }, (_, i) => `<i class="${i < used ? "used" : ""}"></i>`).join("")}</span>${esc(o.expires)}`;
  const who = fmWho({ name: o.player, pid: o.pid, position: o.position, age: o.terms.age, stars: { ab: starVal(o.terms.ca, d.star_ref), lo: null, hi: null } },
    { color: o.clubId ? tcolor(o.clubId) : null, crest: `<span class="fm-cl">${o.clubId ? crestId(o.clubId, String(o.club).slice(0, 3), "#555", "sm") : ""}${esc(o.club)}</span>`,
      tag: o.clubId === 0 ? "自由身" : `已同意 ${money(o.fee, 1)}`, facts: [["现在的角色", ROLE_ZH[h.expects]], ["市场周薪", kfmt(o.terms.market_wage)], ["你队同位置更强", `${h.better} 人`]] });
  const voice = last && last.answer && !last.answer.ok
    ? fmQuote(`经纪人 · 第 ${last.n} 次（${ROLE_ZH[last.role]} · ${kfmt(last.wage)} · ${last.years} 年）`, esc(last.answer.text), "bad")
    : fmQuote("经纪人", o.clubId === 0 ? `我的球员现在是自由身，不需要转会费，想找一个能让他踢上球的地方。给他<b>${ROLE_ZH[h.expects]}</b>左右的角色和合适的待遇，他会认真考虑。` : `我的球员在${esc(o.club)}是<b>${ROLE_ZH[h.expects]}</b>。给他合适的角色和待遇，他会认真考虑。`);
  // E334：定位卡写“基础价”（市场周薪×定位系数）、加成（定位 / 俱乐部…的 +x%）与“稳妥价”（他一定答应的周薪）；周薪框默认填稳妥价
  const ask = (r) => (h.year_wages?.[r]?.[String(years)] ?? (h.roles && h.roles[r] ? h.roles[r].safe : h.want[r]));
  const card = (r) => { const rd = h.roles && h.roles[r], tags = [r === h.expects ? `<u class="now">现在</u>` : ""].join("");     // 2026-11-16 用户：像 FM，定位越高越好——不再有“难以置信”标签与加价
    const adj = rd && rd.parts.length ? fmAdj(rd.parts) : "";
    return fmRoleCard({ r, on: r === role, name: ROLE_ZH[r], tags, price: kfmt(ask(r)), share: SHARE[r], tip: adj ? `基础 ${kfmt(h.want[r])} · ${adj}` : "",
      sub: rd && rd.safe !== rd.base ? `基础 ${kfmt(h.want[r])}${adj ? ` · ${esc(adj.split(" · ")[0])}` : ""}` : "基础价，无加成" }); };
  const lc = last && last.answer && !last.answer.ok ? last.answer : null, counters = lc ? [["他的还价", lc.counter], ["或者", lc.alt]].filter(([, c]) => c && c.wage) : [];
  // 2026-11-16 用户：“要在一个屏幕内把所有信息展示出来，不要上下滑动”——两栏：左＝定位＋薪资结构，右＝（上次还价）＋周薪＋年限＋他的看法
  // 三栏一屏：左＝定位，中＝周薪＋年限＋薪资结构，右＝“他的看法”（经纪人的话＋逐项＋结论＋还价）
  // 有竞争合同时左栏换成对比板（经纪人那句只在上次被拒时保留，一屏放得下）
  const main = `<div class="fm-cols three"><div class="fm-c">${fmSec("队内定位", `<div class="fm-roles${rivals.length ? " row" : ""}">${roles.map(card).join("")}</div>`)}${rivals.length ? (last && last.answer && !last.answer.ok ? voice : "") + raceNote : voice}</div>
      <div class="fm-c">${fmSec("周薪", `<div class="fm-row">${fmStep("mk-wage", ask(role), { step: 1, min: 1, unit: "K € / 周" })}<span class="fm-quick" id="mk-wq"></span></div>${fmMeter("mk-ask", "mk-wage")}`)}${fmInl("合同年限", fmSeg("years", [1, 2, 3, 4, 5].map((y) => [y, `${y}年`]), 3))}${club ? fmSec("", fmMeter("mk-pay")) : ""}</div>
      <div class="fm-c fm-opin">${fmSec("他的看法", `${counters.length ? `<div class="fd-c" id="mk-last">${counters.map(([k, c], n) => `<button type="button" class="chip" data-lc="${n}"><small>上次${k}</small> ${esc(fmCounterTxt(c, ROLE_ZH))}</button>`).join("")}</div>` : ""}${fmFeed("mk-feed")}`)}</div></div>`;
  const el = mkDialog("与球员谈个人条款", fmSheet(who, main, "wide") +`<div class="fm-foot">${pips} · ${replyNote}</div>`,
    [{ label: "取消" }, { label: "开出条件", pri: true, fn: async (box) => {
      const r = await post("/api/market/terms", { bid: id, wage: +$("#mk-wage", box).value, years: +fmSegVal(box, "years"), role });
      if (mkFail(r)) return false; sound("ok"); await mkAfter(""); } }], "fm");
  const quick = () => { const base = h.want[role], w = ask(role); $("#mk-wq", el).innerHTML = [["基础价", base], ...(w !== base ? [["稳妥价", w]] : []), ["110%", Math.round(w * 1.1)]].map(([l, v]) => `<button class="chip sm" data-fill="mk-wage:${v}">${l}</button>`).join(""); };
  const raceBox = $("#mk-race", el);
  const raceDraw = () => { if (!raceBox) return; raceBox.innerHTML = mkRaceBoard(rivals, { wage: +$("#mk-wage", el).value || 0, role, years: +fmSegVal(el, "years") || 3, rank: ourRank }, { when: o.expires, state: raceState }); };
  const feed = fmFeedLoader(el, "/api/market/terms/preview", () => ({ bid: id, wage: +$("#mk-wage", el).value || 0, years: +fmSegVal(el, "years") || 3, role }), ROLE_ZH, (c) => applyCounter(c),
    (r) => { const it = r && r.items ? r.items.find((x) => x.key === "competition") : null; raceState = it ? it.state : ""; raceDraw(); });
  const paint = () => { years = +fmSegVal(el, "years") || 3; const w = +$("#mk-wage", el).value || 0, want = ask(role), r = w / want; raceDraw();
    $$(`[data-role]`, el).forEach((b) => { $(".rp", b).textContent = kfmt(ask(b.dataset.role)); });
    fmMeterSet($("#mk-ask", el), { add: w, cap: want, max: want * 1.5, tone: fmTone(r),
      label: `${gapTxt(r, `${ROLE_ZH[role]}稳妥价`)} · ${kfmt(want)}`, value: `${Math.round(r * 100)}%` });
    if (club) fmMeterSet($("#mk-pay", el), { base: club.weekly_wages, add: w, cap: club.wage_cap, max: club.wage_cap * 1.05, tone: "mid",
      label: "周薪合计 / 上限", value: `${kfmt(club.weekly_wages + w)} / ${kfmt(club.wage_cap)}` });
    quick(); fmBind($("#mk-wq", el), paint); feed(); };
  const setRole = (r) => { role = r; $$("[data-role]", el).forEach((x) => x.classList.toggle("on", x.dataset.role === role)); };
  const applyCounter = (c) => { if (c.role && roles.includes(c.role)) setRole(c.role); $("#mk-wage", el).value = c.wage;
    if (c.years) $$('[data-seg="years"] button', el).forEach((x) => x.classList.toggle("on", x.dataset.v === String(c.years))); paint(); };
  fmBind(el, paint);
  $$("[data-role]", el).forEach((b) => b.onclick = () => { setRole(b.dataset.role); sound("cursor"); $("#mk-wage", el).value = ask(role); paint(); });
  $$("[data-lc]", el).forEach((b) => b.onclick = () => { sound("cursor"); applyCounter(counters[+b.dataset.lc][1]); });
  paint();
}
// 两人比较（M6-F1，评审 §8.1）：市场球员 vs 我队同位置组的人（默认能上场的最好那个，可切换）。只比能力 / 潜力 / 年龄 / 位置 / 周薪 / 身价——
// 不给对方的细项能力值（2026-11-14 用户定的规则：别队球员不展示能力值、技巧和技能），FM 式谈判单外观。
const DP_UNIT = { GK: "GK", CB: "CB", LB: "LB", RB: "RB", DMF: "CM", CMF: "CM", LMF: "LW", LWF: "LW", RMF: "RW", RWF: "RW", AMF: "AM", SS: "ST", CF: "ST" };
async function mkCompare(card) {
  const [d, dp, sq] = await Promise.all([biz("market"), biz("depth").catch(() => null), biz("squad").catch(() => null)]);
  const p = d && d.market.find((x) => x.id === card); if (!p) return;
  const u = dp && dp.units ? dp.units.find((x) => x.unit === DP_UNIT[p.position]) : null;
  const ours = u ? [...u.players, ...u.reserve] : [];
  let pick = ours.find((x) => !x.injured) || ours[0] || null;
  const pot = Array.isArray(p.ca_pot) ? p.ca_pot[1] : null;
  const who = fmWho({ ...p, stars: mkStars(p, d.star_ref) }, { color: p.club.c, crest: `<span class="fm-cl">${crestId(p.club.id, p.club.code, p.club.c, "sm")}${esc(p.club.name)}</span>`,
    facts: [["要价", p.status === "nfs" ? "非卖品" : money(p.price, 1)], ["身价", money(p.value, 1)], ["期望周薪", kfmt(p.wage)]] });
  const sv = (v) => starVal(v, d.star_ref), sfmt = (v) => starsHtml(v);
  const body = () => { const o = pick, oRec = o && sq && sq.players ? sq.players[String(o.pid)] : null, oPot = oRec && oRec.ca_pot ? oRec.ca_pot[1] : null, oCa = oRec ? oRec.ca : null;
    const nat = (apt, x) => (apt && apt[x] === 2 ? "天然" : apt && apt[x] ? "能踢" : "—");
    const line = (k, a, b, { hi = true, fmt = (v) => v } = {}) => { const ok = a != null && b != null, w = ok ? (hi ? a > b : a < b) : null, l = ok ? (hi ? a < b : a > b) : null, m = ok ? Math.max(Math.abs(a), Math.abs(b), 1) : 1;
      return `<div class="cmp-r"><span class="cmp-a${w ? " win" : l ? " lose" : ""}"><b class="num">${a == null ? "—" : fmt(a)}</b><i style="width:${ok ? Math.abs(a) / m * 100 : 0}%"></i></span><em>${k}</em><span class="cmp-b${l ? " win" : w ? " lose" : ""}"><i style="width:${ok ? Math.abs(b) / m * 100 : 0}%"></i><b class="num">${b == null ? "—" : fmt(b)}</b></span></div>`; };
    const chips = ours.length ? `<div class="cmp-pick">${ours.map((x) => `<button type="button" class="chip sm${o && x.pid === o.pid ? " on" : ""}" data-cmp="${x.pid}">${esc(x.name)}${x.injured ? " · 伤" : ""}</button>`).join("")}</div>` : "";
    return fmSec(`对比我队${u ? esc(u.name) : ""}`, `${chips}${o ? `<div class="cmp-head"><b>${esc(p.name)}</b><span>vs</span><b>${esc(o.name)}</b></div>
        ${line("能力", sv(p.ca), sv(oCa), { fmt: sfmt })}${line("潜力", sv(pot), sv(oPot), { fmt: sfmt })}${line("年龄", p.age, o.age, { hi: false })}
        ${line("周薪", p.wage, o.wage, { hi: false, fmt: (v) => kfmt(v) })}${line("身价", p.value, o.value, { fmt: (v) => money(v, 1) })}
        <div class="cmp-r txt"><span class="cmp-a">${posLabel(p.position)} · ${nat(p.apt, p.position)}</span><em>位置</em><span class="cmp-b">${esc(posLabel(o.position))} · ${o.natural ? "天然" : "能踢"}</span></div>` : `<div class="empty-note">我队没有能踢这个位置的人</div>`}`,
      u ? esc(u.rating_zh) : "") + `<small class="fm-note">能力与潜力都按星级比较（全联赛统一刻度）；对方的具体能力要签下后才知道。</small>`; };
  const el = mkDialog("球员对比", fmSheet(who, `<div id="cmp-main">${body()}</div>`), [{ label: "关闭" }, { label: "发起报价", pri: true, off: !(d.window && d.window.open), fn: async () => { $$("#mkdlg").forEach((e) => e.remove()); mkBid(card); return false; } }], "fm");
  const bind = () => $$("[data-cmp]", el).forEach((b) => b.onclick = () => { pick = ours.find((x) => String(x.pid) === b.dataset.cmp); sound("cursor"); $("#cmp-main", el).innerHTML = body(); bind(); });
  bind();
}
function mkListing(own, d) {
  const lo = d.limits ? d.limits.price[0] : 0.5, hi = d.limits ? d.limits.price[1] : 2.5, start = own.listed != null ? own.listed : +(own.value * 1.1).toFixed(1);
  const v = own.value, at = (f) => (v * f).toFixed(1);
  const who = fmWho(own, { color: tcolor(me()), crest: `<span class="fm-cl">${crest(me(), "sm")}${esc(tname(me()))}</span>`, tag: own.listed != null ? `挂牌中 ${money(own.listed, 1)}` : "",
    facts: [["身价", money(v, 1)], ["名单", own.in_squad ? "23 人名单内" : "预备队"], ["立即出售", own.quick_capped ? `${money(own.quick, 1)}（本赛季新签，最多拿回签约费）` : money(own.quick, 1)]] });
  const main = fmQuote("体育总监", `挂得越接近身价，越快有人出价；转会窗开着时每天都可能有俱乐部报价。${own.in_squad ? "他在 23 人名单里，<b>成交前要先换下来</b>。" : ""}`, own.in_squad ? "bad" : "")
    + fmSec("挂牌价", `<div class="fm-row">${fmStep("mk-price", start, { step: 0.5, min: at(lo), max: at(hi), dec: 1, unit: "M €" })}
        <span class="fm-quick"><button class="chip sm" data-fill="mk-price:${at(0.9)}">身价 90%</button><button class="chip sm" data-fill="mk-price:${at(1)}">身价</button><button class="chip sm" data-fill="mk-price:${at(1.3)}">130%</button></span></div>${fmMeter("mk-pv", "mk-price")}`, `身价的 ${lo}～${hi} 倍`)
    + fmSec("市场反应", `<div class="fm-heat" id="mk-heat"></div>`);
  const el = mkDialog(own.listed != null ? "改价" : "挂牌出售", fmSheet(who, main),
    [{ label: "取消" }, { label: "培养外租", off: own.in_squad || !(d.window && d.window.open), fn: async () => { await mkLoan(own); } }, { label: `立即出售 ${money(own.quick, 1)}`, off: own.in_squad, warn: true, fn: async () => { const r = await post("/api/market/sell", { card: own.pid }); if (mkFail(r)) return false; sound("ok"); await mkAfter(`已卖出 ${own.name}，${money(r.fee, 1)}${r.club ? ` · 加盟 ${tname(r.club) || ""}` : ""}`); } },
      { label: "挂牌", pri: true, fn: async (box) => { const r = await post("/api/market/list", { card: own.pid, price: +$("#mk-price", box).value }); if (mkFail(r)) return false; sound("ok"); await mkAfter(`${own.name} 已挂牌 ${money(r.price, 1)}`); } }], "fm");
  // 关注度与服务端 iml_market.interest_chance 同一分档（每周有俱乐部出价的概率）
  const HEAT = [[0.8, 5, "抢手", "几乎每周都有人出价"], [1.0, 4, "热门", "大概两周内会有报价"], [1.2, 3, "一般", "要等几周"], [1.5, 2, "冷门", "很少有人问"], [Infinity, 1, "难卖", "基本没人出价"]];
  const paint = () => { const pr = +$("#mk-price", el).value || 0, r = pr / v, h = HEAT.find(([m]) => r <= m);
    fmMeterSet($("#mk-pv", el), { add: pr, cap: v, max: v * hi, limit: false, tone: r <= 1 ? "ok" : r <= 1.5 ? "mid" : "low", label: "对比身价", value: `${Math.round(r * 100)}%` });
    $("#mk-heat", el).innerHTML = `<span class="fm-bars">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= h[1] ? "on" : ""}"></i>`).join("")}</span><b>${h[2]}</b><small>${h[3]}</small>`; };
  fmBind(el, paint); paint();
}
async function mkListPicker() {
  const d = await biz("market"); if (!d || d.demo) return;
  const own = [...d.own].sort((a, b) => (a.in_squad - b.in_squad) || (b.value - a.value));
  mkDialog("选择要挂牌的球员", `<div class="mk-pick scroll">${own.map((p) => `<button class="mk-pk" data-pk="${p.pid}">${pos(p.position)}${pface(p)}<b>${esc(p.name)}</b>${ovr(p.overall)}<em>${p.listed != null ? "已挂牌" : p.in_squad ? "名单内" : "预备"}</em><span class="num">${money(p.value, 1)}</span></button>`).join("")}</div>`,
    [{ label: "关闭" }, { label: "外租名单", fn: async () => { await mkLoans(d); } }]);
  $$(".mk-pk").forEach((b) => b.onclick = () => { const p = own.find((x) => String(x.pid) === b.dataset.pk); $$("#mkdlg").forEach((e) => e.remove()); sound("cursor"); mkListing(p, d); });
}
async function mkSellFromPlayers(pid) { const d = await biz("market"); const own = d && !d.demo && d.own.find((x) => String(x.pid) === String(pid)); if (own) mkListing(own, d); }
async function mkLoan(own) {
  const r = await post("/api/loan/options", { card: own.pid }); if (mkFail(r)) return;
  const teams = r.destinations || [];
  mkDialog("培养外租", `<div class="cb"><p>${esc(own.name)} · 根据接收队的位置竞争评估出场机会，后续可能变化。</p><p>我方承担全部工资，6月30日归队；转会窗内可召回。出场为独立培养估算，不计入CPU比赛统计。</p>${teams.length ? `<select id="loan-team">${teams.map((t) => `<option value="${t.team}">${esc(tname(t.team) || t.name)} · ${t.role === "start" ? "预计首发" : "预计替补"}</option>`).join("")}</select>` : `<div class="empty-note">暂无有合适培养位置的球队</div>`}</div>`,
    [{ label: "取消" }, { label: "确认外租", pri: true, off: !teams.length, fn: async (box) => { const out = await post("/api/loan/send", { card: own.pid, team: +$("#loan-team", box).value }); if (mkFail(out)) return false; await mkAfter(`${own.name} 已外租培养`); } }]);
}
async function mkLoans(d) {
  const loan = d.loans || { active: [] };
  const el = mkDialog("外租培养名单", `<div class="cb scroll"><p>${esc(loan.note || "")}</p>${loan.active.map((r) => `<div class="fm-row"><b>${esc(r.name)}</b><span>${esc(tname(r.team) || r.club)} · ${r.role === "start" ? "预计首发" : r.role === "sub" ? "预计替补" : "机会减少"}</span><small>培养 ${r.weeks} 周 · 估算首发 ${r.starts} / 替补 ${r.subs} · 属性 +${r.up} / -${r.down} · ${esc(r.end)} 归队</small><button class="btn sm" data-loan-recall="${r.card}" ${d.window && d.window.open ? "" : "disabled"}>召回</button></div>`).join("") || `<div class="empty-note">暂无外租球员</div>`}</div>`, [{ label: "关闭" }]);
  $$("[data-loan-recall]", el).forEach((b) => b.onclick = async () => { const r = await post("/api/loan/recall", { card: +b.dataset.loanRecall }); if (mkFail(r)) return; el.remove(); await mkAfter("球员已归队预备队"); });
}
// mkSubstitute（新援安排上阵，登记与定位）在 58-lineup.js
async function offerAct(kind, id) {
  const r = await post(`/api/market/${kind}`, { offer: id }); if (mkFail(r)) return;
  sound("ok"); await mkAfter(kind === "accept" ? `已卖出 ${r.name}，${money(r.fee, 1)}${r.club ? ` · 加盟 ${tname(r.club) || ""}${r.placed ? (r.placed.starts ? "，打首发" : "，先做替补") : ""}` : ""}` : "已拒绝");   // M8-W3：买家付钱并让他上场
}
/* ================= 联赛球员库（M8-W0 / W1，2026-11-14）=================
   契约 INDEPENDENT_MASTER_LEAGUE_M8_LIVING_LEAGUE.md；数据 GET /api/biz/world（iml_world）：我们这个联赛 20 队每个球员的年龄、位置、能力（有卡才有）、合同到期、
   周薪、身价，以及俱乐部的规模档、转会预算、周薪上限。身价、周薪优先用真实数据，没有的按公式估（不标“估”，用户要求）；没有游戏卡的球员只记录。
   W1 起每个赛季末世界会动：合同到期续约或放走（成为自由球员）、老将退役、俱乐部补员和青训新人；左栏最后一项是自由球员池，名单下方写这支球队最近的变动。
   W2 起转会窗开着时（夏 7/1–8/31、冬 1 月）CPU 球队之间每天可能成交、或签下自由球员；变动里写日期、去向和转会费。
   W3 起我们的买卖也是世界里的交易：买人付给卖方俱乐部，卖人由想要他、付得起的球队出价，成交后他在那支球队上场；CPU 抢先签下我们在报价的人，报价作废。 */
/* 2026-11-15（用户：“其他联赛球员的身价/要价”）：顶部切换四个联赛（西甲/意甲/法甲读 /api/biz/world_<id>，iml_world_leagues）；每个有卡的球员多一列
   “要价”（转会市场同一口径：挂牌更便宜、非卖品不标价），右侧“报价”直接发起（和市场里一样，要转会窗开着）。跨联赛转会在变动里写对方联赛。 */
let wlSel = null, wlSort = "pos", wlLg = 0;
const WL_ASK = (mk) => { const m = new Map(); for (const x of (mk && !mk.demo && mk.market) || []) if (x.source != null) m.set(`${x.club.id}:${x.source}`, x); return m; };
const WL_GRP = { G: ["GK", "门将"], D: ["DF", "后卫"], M: ["MF", "中场"], F: ["FW", "前锋"] };
const WL_SORTS = [["pos", "位置"], ["ovr", "能力"], ["age", "年龄"], ["until", "合同"], ["value", "身价"]];
const WL_CMP = {
  pos: (a, b) => "GDMF".indexOf(a.grp) - "GDMF".indexOf(b.grp) || (b.ovr || 0) - (a.ovr || 0) || b.value - a.value,
  ovr: (a, b) => (b.ovr || 0) - (a.ovr || 0) || b.value - a.value,
  age: (a, b) => a.age - b.age || b.value - a.value,
  until: (a, b) => a.until - b.until || b.value - a.value,
  value: (a, b) => b.value - a.value,
};
const WL_EVT = { retire: "退役", release: "被放走", resign: "续约", sign: "签下自由球员", youth: "青训新人", transfer: "转会" };
// 一条变动：赛季末的写赛季，转会窗里的写日期；转会写“从 A 加盟 B · €nM”，看卖方时写“加盟 B”
const wlEvText = (e, d, yr) => { const when = e.date ? e.date.slice(5).replace("-", "/") : `${yr(e.season - 1)}/${String(e.season + d.start_year).slice(2)}`;
  const out = e.from === wlSel, lgOf = (id) => { const t = (d.tabs || []).find((x) => x.id === id); return t && id !== d.competition ? `（${esc(t.name)}）` : ""; };      // 跨联赛：对方后面写联赛
  const away = e.xl ? lgOf(out ? e.xl[1] : e.xl[0]) : "";
  if (e.kind === "transfer") return `${when} ${out ? `转出：${esc(e.name)} → ${esc(tname(e.club) || "")}${away}` : `转入：${esc(e.name)} ← ${esc(tname(e.from) || "")}${away}`} · ${money(e.fee, 1)}`;
  return `${when} ${WL_EVT[e.kind] || e.kind}：${esc(e.name)}`; };
async function viewWorld(name) {
  const key = wlLg ? `world_${wlLg}` : "world";
  const [d, mk] = await Promise.all([biz(key), biz("market").catch(() => null)]); if (!d || d.demo || !Array.isArray(d.clubs)) { if (wlLg) { wlLg = 0; return viewWorld(name); } return `<div class="view"><div class="card"><div class="empty-note">联赛球员库需要真实赛季数据（新建游戏后可用）</div></div></div>`; }
  for (const [k, v] of Object.entries(d.teams || {})) if (!S.teams[k]) S.teams[k] = v;      // 其他联赛的队名与颜色（不覆盖本联赛已有的）
  const abroad = !!wlLg;
  if ((abroad || wlSel !== 0) && !d.clubs.some((c) => c.id === wlSel)) wlSel = (d.clubs.find((c) => c.mine) || d.clubs[0]).id;
  const free = !abroad && wlSel === 0, yr = (u) => `${d.start_year + u}`, ref = mk && !mk.demo ? mk.star_ref : null;
  const mineSel = !free && (d.clubs.find((x) => x.id === wlSel) || {}).mine;      // 我队显示具体能力；别队按星级（相对我队，FM 式）
  const c = free ? { id: 0, name: "自由球员", players: d.free, n: d.free_n } : d.clubs.find((x) => x.id === wlSel);
  const tier = (t) => ["", "豪门", "强队", "中游", "弱旅"][t] || "";
  const asks = WL_ASK(mk), win = mk && mk.window, canBid = !free && !mineSel && mk && !mk.demo;
  const lgTabs = (d.tabs || []).length > 1 ? `<div class="wl-lgs">${d.tabs.map((t) => `<button class="chip sm${(t.own ? 0 : t.id) === wlLg ? " on" : ""}" data-wllg="${t.own ? 0 : t.id}">${esc(t.name || "本联赛")}</button>`).join("")}</div>` : "";
  const list = lgTabs + d.clubs.map((x) => `<button class="wl-c${x.id === wlSel ? " on" : ""}${x.mine ? " me" : ""}" data-wl="${x.id}">${crest(x.id, "sm")}<span class="wl-n">${esc(tname(x.id) || x.name)}</span><small>${tier(x.tier)}</small></button>`).join("")
    + (abroad ? "" : `<button class="wl-c wl-free${free ? " on" : ""}" data-wl="0"><span class="wl-n">自由球员</span><small>${d.free_n}</small></button>`);
  const askCell = (p) => { const m = canBid && /^\d+$/.test(String(p.id)) ? asks.get(`${c.id}:${p.id}`) : null;
    if (!m) return `<td class="n"><span class="muted">—</span></td><td class="c"></td>`;
    const live = m.bid && ["pending", "countered", "agreed", "personal"].includes(m.bid.state);
    const btn = live ? `<span class="muted" style="font-size:11px">在谈</span>` : win && win.open ? `<button class="btn sm gold" data-mkbid="${m.id}">报价</button>` : `<span class="muted" style="font-size:11px" title="转会窗关闭">窗口关</span>`;
    return `<td class="n">${mkPrice(m, mk.budget, true)}</td><td class="c">${btn}</td>`; };
  // 2026-11-15 用户：“联赛球员里很多无卡的，无卡要去掉”——只列有游戏卡的球员（无卡的只在世界里记录），并配头像；点头像 / 整行打开球员页（我队用球员详情，他队用球探报告）
  const vis = c.players.filter((p) => p.card), who = (p) => ({ pid: p.card });
  const rows = [...vis].sort(WL_CMP[wlSort]).map((p) => { const [cls, zh] = WL_GRP[p.grp] || ["MF", ""];
    return `<tr class="${mineSel ? "" : "go-row"}"${mineSel ? "" : pgo(who(p), free ? "free" : c.id)}><td><span class="pos ${cls}" title="${zh}">${esc(p.pos || cls)}</span></td><td class="name">${pface(who(p))}${p.shirt ? `<i class="wl-sh">${p.shirt}</i>` : ""}<b>${esc(p.name)}</b></td>
      <td class="n">${p.age}</td><td class="n">${mineSel || ref == null || p.ca == null ? (p.ovr ? ovr(p.ovr) : `<span class="muted">—</span>`) : starsHtml(starVal(p.ca, ref))}</td><td class="n">${free ? "—" : yr(p.until)}</td><td class="n">${kfmt(p.wage)}</td><td class="n"><span class="num" style="color:var(--gold)">${money(p.value, 1)}</span></td>${canBid ? askCell(p) : ""}</tr>`; }).join("");     // 估算值不标“估”（用户 2026-11-14）：数据里仍有 est 位，只是不显示
  const ev = (d.log || []).filter((e) => free ? (e.kind === "release" || e.kind === "retire") : (e.club === wlSel || e.from === wlSel)).slice(-8).reverse();
  const evHtml = ev.length ? `<div class="wl-ev"><b>最近变动</b>${ev.map((e) => `<span class="k-${e.kind}">${wlEvText(e, d, yr)}</span>`).join("")}</div>` : "";
  const head = free ? `${c.n} 人（只列身价最高、有游戏卡的 ${vis.length} 人） · 已退休 ${d.retired_n} 人` : `${vis.length} 人 · 阵容总值 ${money(c.squad_value, 0)} · 转会预算 ${money(c.budget, 0)} · 周薪上限 ${kfmt(c.wage_cap)}`;
  return `<div class="view v-world" style="grid-template-columns:176px minmax(0,1fr)">
    <div class="card wl-list scroll" style="--i:0">${list}</div>
    <div class="card" style="--i:1"><div class="ch">${free ? "" : crest(c.id, "sm") + " "}${esc(free ? "自由球员" : tname(c.id) || c.name)}<span class="r">${head}</span></div>
      <div class="filters">${WL_SORTS.map(([k, l]) => `<button class="chip${wlSort === k ? " on" : ""}" data-wls="${k}">${l}</button>`).join("")}${free ? "" : `<button class="chip" data-team="${c.id}">球队资料 ›</button>`}</div>
      <div class="cb scroll"><table class="wl-table${canBid ? " wl-ask" : ""}"><thead><tr><th>位置</th><th>球员</th><th class="n">年龄</th><th class="n">能力</th><th class="n">合同至</th><th class="n">周薪</th><th class="n">身价</th>${canBid ? `<th class="n" title="俱乐部要价（和转会市场同一口径）">要价</th><th class="c"></th>` : ""}</tr></thead><tbody>${rows || `<tr><td colspan="${canBid ? 9 : 7}"><div class="empty-note">${free ? "现在没有自由球员（赛季末合同到期、没被续约的球员会来到这里）" : "没有球员"}</div></td></tr>`}</tbody></table>
      ${evHtml}<div class="wl-note">合同至＝该年 6 月；只列游戏里有卡的球员，点头像或整行看球员资料。要价＝俱乐部开价（报价低于它可能被还价或拒绝）。转会窗开着时各队每天可能有转会，四个联赛之间也会互相买人；我们的买卖也记在这里。</div></div></div></div>`;
}
/* 自由球员（M8-W4）：世界里合同到期没续约、或被放走的球员，有游戏卡的才能签。没有转会费，直接和球员谈周薪/年限/定位（M6 的球员段），
   他第二天答复；不受转会窗限制。E360（2026-11-18）：原右栏“联赛转会新闻”搬到 主页 · 新闻 · 转会 频道，这里列表占满，表头上方一个“转会新闻 ›”链接。 */
let faSort = "ovr";
async function viewFree(name) {
  const d = await biz("market");
  if (!d || d.demo || !Array.isArray(d.free)) return `<div class="view"><div class="card"><div class="empty-note">自由球员需要真实赛季数据（新建游戏后可用）</div></div></div>`;
  const cmp = { ovr: (a, b) => b.overall - a.overall, age: (a, b) => a.age - b.age, wage: (a, b) => a.wage - b.wage, pot: (a, b) => b.potential - a.potential };
  const rows = [...d.free].sort(cmp[faSort]).map((p) => `<tr><td>${pos(p.position)}</td><td class="name">${pfaceGo(p, "free")}<b>${esc(p.name)}</b>${p.last_club ? ` <small class="muted">原 ${esc(p.last_club)}</small>` : ""}</td>
    <td class="n">${p.age}</td><td class="n">${starsHtml(starVal(p.ca, d.star_ref))}</td><td class="n">${starsHtml(starVal(p.ca_pot ? p.ca_pot[1] : null, d.star_ref), null, "pot")}</td><td class="n">${kfmt(p.wage)}</td>
    <td class="c">${p.talks ? (p.talks.state === "agreed" ? `<button class="btn sm gold" data-terms="${p.talks.id}">谈条款</button>` : `<span class="muted">等他答复</span>`) : `<button class="btn sm gold" data-mkfree="${p.pid}">谈合同</button>`}</td></tr>`).join("");
  return `<div class="view" style="grid-template-columns:minmax(0,1fr)">
    <div class="card" style="--i:0">
      <div class="filters">${[["ovr", "能力"], ["pot", "潜力"], ["age", "年龄"], ["wage", "期望周薪"]].map(([k, l]) => `<button class="chip${faSort === k ? " on" : ""}" data-fas="${k}">${l}</button>`).join("")}
        <span class="fa-sum muted">${d.free.length} 人可签 · 不需要转会费 · 任何时候都能谈</span><button class="chip fa-xn" data-news-xfer="1">转会新闻 ›</button></div>
      <div class="cb scroll">${rows ? `<table><thead><tr><th>位置</th><th>球员</th><th class="n">年龄</th><th class="n">能力</th><th class="n">潜力</th><th class="n">期望周薪</th><th class="c"></th></tr></thead><tbody>${rows}</tbody></table>`
        : `<div class="empty-note">现在没有可签的自由球员。赛季末合同到期、没被续约的球员会来到这里；没有游戏卡的球员不能签。</div>`}</div></div></div>`;
}
/* ================= 阵容深度（M6-F1，2026-11-14）=================
   契约 INDEPENDENT_MASTER_LEAGUE_M6_NEGOTIATION.md §3.4；数据 GET /api/biz/depth（iml_depth：按当前阵型的首发位、卡片位置适应、伤停，
   每个位置组给“充足 / 偏薄 / 急需”和一条理由）。FM 式：左边球场上每个位置组一块（颜色＝评级、x/y＝能上场人数 / 阵型需要），
   右边选中位置组的详情——理由、23 人里能踢的人（天然位置 / 能踢）、预备队、“去市场找”（带精确位置筛选进转会市场）。 */
let dpSel = null;
const DP_AT = { ST: [50, 12], LW: [14, 31], AM: [50, 31], RW: [86, 31], CM: [50, 52], LB: [14, 72], CB: [50, 72], RB: [86, 72], GK: [50, 91] };
const DP_C = { ok: "var(--win)", thin: "var(--draw)", need: "var(--loss)", spare: "#ffffff40" };
async function viewDepth(name) {
  const d = await biz("depth"); if (!d || !d.units) return viewPlan("squad", name);
  const units = d.units, worst = units.find((u) => u.rating === "need") || units.find((u) => u.rating === "thin");
  if (!units.some((u) => u.unit === dpSel)) dpSel = (worst || units.find((u) => u.rating !== "spare") || units[0]).unit;
  const avail = (u) => u.players.filter((p) => !p.injured).length;
  const tile = (u) => { const [x, y] = DP_AT[u.unit] || [50, 50];
    return `<button class="dp-tile ${u.rating}${u.unit === dpSel ? " on" : ""}" data-dpu="${u.unit}" style="left:${x}%;top:${y}%;--rc:${DP_C[u.rating]}" title="${esc(u.reason)}">
      <b>${esc(u.name)}</b><span>${u.rating === "spare" ? "" : `<em class="num">${avail(u)}</em>/${u.need} `}<i>${esc(u.rating_zh)}</i></span></button>`; };
  const count = (r) => units.filter((u) => u.rating === r).length;
  return `<div class="view" style="grid-template-columns:minmax(0,1.05fr) minmax(0,1fr)">
    <div class="card dp-pitchcard" style="--i:0"><div class="ch">阵容深度<span class="r">${esc(d.formation || "")} · 首发平均 <b>${Math.round(d.xi_avg)}</b> · <span style="color:var(--loss)">急需 ${count("need")}</span> · <span style="color:var(--draw)">偏薄 ${count("thin")}</span></span></div>
      <div class="dp-pitch"><i class="dp-mid"></i><i class="dp-circ"></i><i class="dp-box t"></i><i class="dp-box b"></i>${units.map(tile).join("")}</div></div>
    <div class="card dp-detail" style="--i:1" id="dp-detail">${dpDetail(units.find((u) => u.unit === dpSel))}</div></div>`;
}
function dpDetail(u) {
  if (!u) return `<div class="empty-note">选一个位置</div>`;
  const row = (p, res) => `<div class="dp-p${p.injured ? " hurt" : ""}" data-player="${esc(p.pid)}">${pface(p)}<b>${esc(p.name)}</b><span class="dp-tags">${p.natural ? `<u class="nat">${esc(posLabel(p.position))}</u>` : `<u>能踢 · ${esc(posLabel(p.position))}</u>`}${p.starter ? `<u class="sx">首发</u>` : ""}${p.injured ? `<u class="inj">伤停</u>` : ""}${res ? `<u>预备队</u>` : ""}</span>${ovr(p.overall)}</div>`;
  const pos = u.positions.map((x) => POS_ZH[x] || x).join(" / ");
  return `<div class="ch"><span class="dp-h" style="--rc:${DP_C[u.rating]}">${esc(u.name)}<i>${esc(u.rating_zh)}</i></span><span class="r">${esc(pos)}${u.need ? ` · 首发 ${u.need} 人` : ""}</span></div>
    <div class="cb dp-body"><div class="dp-why" style="--rc:${DP_C[u.rating]}">${esc(u.reason)}</div>
      <div class="dp-list scroll">${u.players.map((p) => row(p, false)).join("") || `<div class="empty-note">23 人名单里没有能踢这里的人</div>`}${u.reserve.length ? `<div class="ibg">预备队</div>${u.reserve.map((p) => row(p, true)).join("")}` : ""}</div>
      <div class="dp-acts"><button class="btn ${u.rating === "need" || u.rating === "thin" ? "gold" : ""}" data-dpmk="${u.unit}">去市场找${esc(u.name)}</button></div></div>`;
}
const POS_ZH = { GK: "门将", CB: "中卫", LB: "左后卫", RB: "右后卫", DMF: "后腰", CMF: "中前卫", LMF: "左前卫", RMF: "右前卫", AMF: "前腰", LWF: "左边锋", RWF: "右边锋", SS: "影锋", CF: "中锋" };
async function dpPick(unit) {
  dpSel = unit; sound("cursor");
  const d = await biz("depth"); const u = d && d.units.find((x) => x.unit === unit); if (!u) return;
  $$("#page .dp-tile").forEach((t) => t.classList.toggle("on", t.dataset.dpu === unit));
  const box = $("#dp-detail"); if (box) { box.innerHTML = dpDetail(u); bindPage(box); }
}
// “去市场找”：带上这个位置组的精确位置（也算能踢的人）、清掉别的筛选，进转会市场；市场按“比我队这里最好的人强”标出提升
async function dpMarket(unit) {
  const d = await biz("depth"); const u = d && d.units.find((x) => x.unit === unit); if (!u) return;
  mkResetFilters(); mkF.pos = u.positions; mkF.posName = u.name; mkF.can = true;
  const best = u.players.filter((p) => !p.injured)[0];
  mkF.beat = best ? best.overall : 0; mkSel = null; sound("page"); openSec("transfer", 0);
}
/* ================= 阵容助手（M6-F2，2026-11-14）=================
   契约 INDEPENDENT_MASTER_LEAGUE_M6_NEGOTIATION.md §3.6；数据 GET /api/biz/lineup（iml_lineup），写入 POST /api/formation/arrange（整套首发）。
   三块：推荐阵容（按当前阵型、位置适应、疲劳、伤停算整套首发，门将只放门将位，同一真人不重复）、恢复上场阵容（上一场的首发）、
   轮换建议（首发伤停 / 疲劳 / 刚复出，配同位置的休息好的替补，写明原因，可单独保留某人）。
   另外：新援“安排上阵”先给一个建议换下的人和理由（登记与定位，最多两步：看建议 → 确认）。 */
const luOk = (d) => !!(d && !d.demo && d.recommend);
const luDrop = () => { delete BIZ.lineup; delete BIZ.depth; delete BIZ.brief; };
const luFresh = () => { luDrop(); return biz("lineup").catch(() => null); };
const LU_KIND = { injured: ["伤停", "var(--loss)"], tired: ["疲劳", "var(--draw)"], back: ["刚复出", "var(--blue)"] };
const luPlayer = (p, extra = "") => `<div class="lu-p">${pface(p)}<b>${esc(p.name)}</b><span class="lu-pos">${esc(posLabel(p.position))}</span>${p.suspended ? `<u class="inj">红牌停赛</u>` : p.injured ? `<u class="inj">伤停</u>` : p.fatigue >= 60 ? `<u class="tir">疲劳 ${Math.round(p.fatigue)}</u>` : ""}${extra}${ovr(p.overall)}</div>`;
async function luApply(spots) {
  const r = await post("/api/formation/arrange", { spots });
  if (!r || r.error) { toast(String((r && r.error) || "").includes("goalkeeper") ? "门将只能守门，这个阵容不行" : FM_ERR[r && r.reason] || (r && r.error) || "调整失败"); return false; }
  $$("#mkdlg").forEach((e) => e.remove()); luDrop();
  try { await team(me(), true); } catch (e) { /* 下次进页面会重取 */ }
  sound("ok"); quietDraw = true; draw(); return true;
}
// 2026-11-29：首发为空 / 不满 11 人时的“自动选择首发”（阵容页球场上的按钮）：服务端补齐名单并按阵型位置排首发，成功后刷新页面
async function luAuto() {
  const r = await post("/api/formation/autofill", {});
  if (r && !r.error && !Array.isArray(r.spots) && !Object.keys(r).length) return toast("当前版本还不支持这个操作，请更新到最新版本后再试");
  if (!r || r.error) return toast(r && /[一-龥]/.test(r.error || "") ? r.error : r && r.error === "no players" ? "还没有可用的球员" : FM_ERR[r && r.reason] || (r && r.error) || "自动选择失败");
  luDrop(); try { await team(me(), true); } catch (e) { /* 下次进页面会重取 */ }
  sound("ok"); quietDraw = true; draw();
}
// 2026-11-18 用户：“再优化一下这个阵容助手的UI吧 现在太不直观了看着 中间最重要的信息都被挤着了”——
// 换上 / 换下不再分两栏：按位置配成一行“位置 · 换下的人 → 换上的人 · 为什么”（current[i] 与 spots[i] 是同一位置前后的槽位），
// 顶部写平均能力变化并解释“为什么降了还推荐”，应用按钮固定在底部；关闭改成标签栏右侧的 ✕，内容区跟着屏幕高度走。
function luWhy(tab, o, n, role) {
  if (tab === "last") return "上一场就是他首发";
  if (o && o.injured) return "伤停，必须换下";
  if (o && o.suspended) return "红牌停赛，必须换下";
  if (o && o.fatigue >= 50) return `疲劳 ${Math.round(o.fatigue)}，换体能更好的${n && n.position === role ? "同位置" : ""}球员`;
  if (o && n && role && o.position !== role && n.position === role) return `${posLabel(role)} 是他的本职位置，更合适`;
  if (o && n && (n.overall || 0) > (o.overall || 0)) return "能力更高";
  return "按位置适应与体能综合安排";
}
// 换下 / 换上配对：推荐阵容常常连带把场上的人挪位置，严格按“同一位置”配会出现半边空的行，所以按最像的一对来配——
// 同一个站位 → 同一个角色 → 同一条线（后卫 / 中场 / 前锋）→ 剩下的按顺序；行首写换上的人要踢的位置。
function luPairs(tab, x, d) {
  const cur = d.current || [], to = x.spots || [];
  const roles = lastFm && Array.isArray(lastFm.spots) ? lastFm.spots.map((s) => s.role) : [];
  const roleAt = (arr, slot, p) => { const i = arr.indexOf(slot); return (i >= 0 && roles[i]) || p.position; };
  const outs = x.outs.map((o) => ({ p: o, i: cur.indexOf(o.slot), role: roleAt(cur, o.slot, o) }));
  const ins = x.ins.map((n) => ({ p: n, i: to.indexOf(n.slot), role: roleAt(to, n.slot, n) }));
  const line = (r) => (typeof FM_GRP !== "undefined" && FM_GRP[r]) || "m";
  const rows = [], left = new Set(outs);
  for (const test of [(o, n) => o.i >= 0 && o.i === n.i, (o, n) => o.role === n.role, (o, n) => line(o.role) === line(n.role), () => true]) {
    for (const n of ins) {
      if (n.used) continue;
      const o = [...left].find((c) => test(c, n)); if (!o) continue;
      left.delete(o); n.used = true; rows.push({ role: n.role, o: o.p, n: n.p });
    }
  }
  ins.filter((n) => !n.used).forEach((n) => rows.push({ role: n.role, o: null, n: n.p }));
  [...left].forEach((o) => rows.push({ role: o.role, o: o.p, n: null }));
  rows.sort((a, b) => "gdmf".indexOf(line(a.role)) - "gdmf".indexOf(line(b.role)));      // 门将 → 后卫 → 中场 → 前锋
  const side = (p, hint) => p ? luPlayer(p) : `<span class="lu-none">${hint}</span>`;
  return rows.map(({ role, o, n }) => `<div class="lu-pair"><span class="lu-role">${esc(role)}</span>
    <div class="lu-side out">${side(o, "（原位置的人换到别处）")}</div><span class="lu-arw">→</span><div class="lu-side in">${side(n, "（由场上球员换位补上）")}</div>
    <small class="lu-why">${esc(luWhy(tab, o, n, role))}</small></div>`).join("");
}
function luPanel(tab, d, keep) {
  if (tab === "rec" || tab === "last") {
    const x = tab === "rec" ? d.recommend : d.restore;
    if (!x) return `<div class="empty-note">还没有比赛记录，打完一场就能恢复上一场的首发</div>`;
    if (x.same) return `<div class="lu-same">${svg("check", 2.2)}<b>${tab === "rec" ? "现在的首发已经是最合适的安排" : "现在的首发就是上一场的首发"}</b><small>平均能力 ${x.avg_after}</small></div>`;
    const lost = x.missing && x.missing.length ? `<div class="lu-warn">上一场首发中 ${x.missing.map((p) => esc(p.name)).join("、")} 现在不能上场，已由最合适的人顶上</div>` : "";
    const hurt = x.hurt && x.hurt.length ? `<div class="lu-warn">${x.hurt.map((p) => esc(p.name)).join("、")} 伤停但没有更合适的健康球员，仍排在首发</div>` : "";
    const delta = +(x.avg_after - x.avg_before).toFixed(1);
    const note = tab === "last" ? "恢复成上一场比赛的首发"
      : delta < 0 ? "平均能力略降：换下了疲劳 / 位置不合适的球员，场上体能和站位更好"
      : delta > 0 ? "平均能力更高，同时照顾了体能与位置" : "能力不变，体能与位置更合适";
    const n = x.ins.length;
    return `<div class="lu-head"><div class="lu-avg"><small>平均能力</small><b class="num">${x.avg_before}<i>→</i><em class="${delta < 0 ? "dn" : delta > 0 ? "up" : ""}">${x.avg_after}</em></b></div>
        <p>${esc(note)}<br><span>${n ? `换 ${n} 人` : "只调整位置"}${x.moved ? ` · 另有 ${x.moved} 人换位置` : ""}</span></p></div>${lost}${hurt}
      <div class="lu-pairs">${luPairs(tab, x, d)}</div>
      <div class="lu-acts lu-sticky"><button class="btn pri" data-lu-apply="${tab}">${tab === "rec" ? "应用推荐阵容" : "恢复上一场阵容"}</button></div>`;
  }
  const rows = d.rotation;
  if (!rows.length) return `<div class="lu-same">${svg("check", 2.2)}<b>现在不需要轮换</b><small>首发体能正常，也没有伤员</small></div>`;
  const n = rows.filter((r) => r.in && keep.has(r.slot_out)).length;
  return `<div class="lu-rot">${rows.map((r) => { const [kz, kc] = LU_KIND[r.kind]; const on = !!r.in && keep.has(r.slot_out);
    return `<label class="lu-r${r.in ? "" : " none"}" style="--k:${kc}"><input type="checkbox" data-lu-keep="${r.slot_out}" ${on ? "checked" : ""} ${r.in ? "" : "disabled"}>
      <span class="lu-k">${kz}</span><div class="lu-w">${luPlayer(r.out)}<span class="lu-arrow">→</span>${r.in ? luPlayer(r.in) : `<span class="lu-none">没有合适的替补</span>`}</div>
      <small>${esc(r.reason)}</small></label>`; }).join("")}</div>
    <div class="lu-acts"><small class="lu-note">取消勾选＝保留这名首发</small><button class="btn pri" data-lu-apply="rot" ${n ? "" : "disabled"}>接受所选${n ? ` (${n})` : ""}</button></div>`;
}
async function luAssist(tab0) {
  const d = await luFresh(); if (!luOk(d)) return toast(d && d.reason === "short-squad" ? "23 人名单不足 11 人，先从预备队换入球员" : "阵容助手暂时用不了");
  let tab = tab0 || (d.rotation.length ? "rot" : "rec"); const keep = new Set(d.rotation.filter((r) => r.in).map((r) => r.slot_out));
  const tabs = [["rec", "推荐阵容"], ["last", "上一场阵容"], ["rot", `轮换建议${d.rotation.length ? ` <b class="lu-n">${d.rotation.length}</b>` : ""}`]];
  const body = () => `<div class="lu-box"><div class="lu-tabs">${tabs.map(([k, l]) => `<button type="button" data-lu-tab="${k}" class="${k === tab ? "on" : ""}">${l}</button>`).join("")}<span class="lu-fm">${esc(d.formation || "")}</span>
      <button type="button" class="lu-x" data-lu-close aria-label="关闭" title="关闭">✕</button></div>
    <div class="lu-panel scroll" id="lu-panel">${luPanel(tab, d, keep)}</div></div>`;
  const el = mkDialog("阵容助手", body(), [], "fm lu");
  const bind = () => {
    $$("[data-lu-close]", el).forEach((b) => b.onclick = () => { sound("back"); el.remove(); });
    $$("[data-lu-tab]", el).forEach((b) => b.onclick = () => { tab = b.dataset.luTab; sound("cursor"); $(".lu-box", el).outerHTML = body(); bind(); });
    $$("[data-lu-keep]", el).forEach((c) => c.onchange = () => { const s = +c.dataset.luKeep; c.checked ? keep.add(s) : keep.delete(s); sound("cursor"); $("#lu-panel", el).innerHTML = luPanel(tab, d, keep); bind(); });
    $$("[data-lu-apply]", el).forEach((b) => b.onclick = async () => {
      const k = b.dataset.luApply; b.disabled = true;
      const spots = k === "rec" ? d.recommend.spots : k === "last" ? d.restore.spots : d.current.map((s, i) => { const r = d.rotation.find((x) => x.spot === i && x.in && keep.has(x.slot_out)); return r ? r.in.slot : s; });
      if (!(await luApply(spots))) b.disabled = false;
    });
  };
  bind();
}
// 登记与定位：新援在预备队 → 先给建议换下谁（同位置最弱的替补）和理由，确认即换入；也可以从下面选别人
async function mkSubstitute(pid) {
  const [t, lu] = await Promise.all([team(me()), luFresh()]), r = t.reserve.find((x) => String(x.pid) === String(pid)); if (!r) return;
  const nc = luOk(lu) && lu.newcomers[String(pid)], rep = nc && nc.replace, role = nc ? nc.role_zh : "";
  const rows = [...t.squad].sort((a, b) => ((b.group === r.group) - (a.group === r.group)) || (b.starter - a.starter) || (b.overall || 0) - (a.overall || 0));
  const go = async (slot, close) => {
    const res = await post("/api/formation/substitute", { slot, card: r.pid });
    if (res && !res.error) { sound("ok"); luDrop(); await mkAfter(""); return true; }
    toast(FM_ERR[res && res.reason] || (res && res.error) || "换人失败"); return false;
  };
  const sug = rep ? `<div class="lu-sug"><small>建议换下</small><div class="lu-sug-r">${pface(rep)}<b>${esc(rep.name)}</b><span class="lu-pos">${esc(posLabel(rep.position))}</span>${ovr(rep.overall)}</div><small>${esc(rep.reason)}${role ? ` · 他的合同定位是“${esc(role)}”` : ""}</small></div>` : "";
  const el = mkDialog("换下谁？", `<div class="mk-dl"><div class="who">${pface(r, "lg")}${ovr(r.overall)}<div><b>${esc(r.name)}</b><small>${esc(posLabel(r.position))} · 预备队 → 23 人名单${role ? ` · ${esc(role)}` : ""}</small></div></div></div>${sug}
    <div class="mk-pick scroll">${rows.map((p) => `<button class="mk-pk${rep && p.slot === rep.slot ? " rec" : ""}" data-slot="${p.slot}">${pos(p.position, p.group)}${pface(p)}<b>${esc(p.name)}</b>${ovr(p.overall)}<em>${p.starter ? "首发" : "替补"}${rep && p.slot === rep.slot ? " · 建议" : ""}</em></button>`).join("")}</div>`,
    [{ label: "取消" }, ...(rep ? [{ label: `换下 ${esc(rep.name)}`, pri: true, fn: () => go(rep.slot) }] : [])], "sub");
  $$(".mk-pk[data-slot]", el).forEach((b) => b.onclick = async () => { b.disabled = true; if (!(await go(+b.dataset.slot))) b.disabled = false; });
}
/* ================= 赛前简报（M7-G4，2026-11-14）=================
   契约 INDEPENDENT_MASTER_LEAGUE_M7_DEVELOPMENT.md 3.4；数据 GET /api/biz/brief（iml_brief）：最多三条——对手（联赛名次、近五场、主要得分手）、
   我方风险（伤停 / 疲劳 / 位置偏薄）、一项建议（轮换 / 推荐阵容 / 去市场 / 训练）。只写真数据支持的，数据不够就少于三条；每条建议带能直接打开的按钮。
   入口：主页“下一场”横幅右上角的“简报”。 */
const BR_ICON = { rival: "person", risk: "med", advice: "bolt" };
async function openBrief() {
  delete BIZ.brief; const d = await biz("brief").catch(() => null);
  if (!d || d.demo || !Array.isArray(d.items) || !d.fixture) return toast("赛前简报暂时用不了");
  const rows = d.items.map((i, n) => `<div class="br-r k-${i.kind}"><span class="br-ic">${svg(BR_ICON[i.kind] || "check", 2)}</span><div class="br-t"><small>${esc(i.title)}</small><p>${esc(i.text)}</p></div>${i.act ? `<button class="btn sm${i.kind === "advice" ? " pri" : ""}" data-br="${n}">${esc(i.label)}</button>` : ""}</div>`).join("");
  const el = mkDialog(`赛前简报 · 第 ${d.fixture} 轮 vs ${esc(d.opponent.name)}`, `<div class="lu-box"><div class="br-list">${rows || `<div class="empty-note">暂时没有可说的</div>`}</div></div>`, [{ label: "关闭" },
    ...(isMatchDay() && !euroToday() ? [{ label: "模拟", fn: (e, close) => { close(); sound("page"); openSim(); } }, { label: "开始比赛", pri: true, fn: (e, close) => { close(); kickoff(); } }] : [])], "fm lu md");      // E492：比赛日看完简报直接开赛或模拟
  $$("[data-br]", el).forEach((b) => b.onclick = () => {
    const a = d.items[+b.dataset.br].act; $$("#mkdlg").forEach((e) => e.remove()); sound("page");
    if (a.type === "team") openTeam(a.id); else if (a.type === "assist") luAssist(a.tab); else if (a.type === "market") dpMarket(a.unit);
    else if (a.type === "tab") navLink(a.to);
  });
}
// ---- 训练
const LV = { rest: ["休息", 0, "#7d7d87"], recovery: ["恢复", 25, "#4ea8ff"], normal: ["常规", 55, "#34d399"], intense: ["高强度", 90, "#f0566a"] };
const CYCLE = ["normal", "intense", "recovery", "rest"];
let wk = null, focusK = null;
// 真数据（iml_biz.training，带 effects）：日程/重点点一下就写服务端（POST /api/training/plan），下一场比赛开始前生效；示例数据只在本页切换。
// 负荷与风险按服务端同一公式（iml_training.effects：休息 0 / 恢复 0.4 / 常规 1 / 高强度 2，常规周 = 5）
const DAYW = { rest: 0, recovery: 0.4, normal: 1, intense: 2 };
const roundEven = (x) => { const f = Math.floor(x); return x - f === 0.5 ? (f % 2 === 0 ? f : f + 1) : Math.round(x); };   // = Python round()（同样的浮点误差，只有恰好 .5 才取偶）
let trainReal = false;   // 训练页当前是不是服务端真数据（不看 BIZ 缓存：保存后缓存会被清掉再取）
function weekFx(days) {
  const load = Math.round(days.reduce((a, k) => a + DAYW[k], 0) * 100) / 100;
  return { load, risk: Math.max(0.7, Math.min(1.6, 1 + 0.15 * (load - 5))), fatigue: roundEven(2.5 * (load - 5)), bonus: load < 3 ? 0 : load < 7 ? 1 : 2,
    legs: days[days.length - 1] === "rest" || days[days.length - 1] === "recovery" ? "fresh" : days[days.length - 1] === "intense" ? "heavy" : null };
}
const TR_ERR = { "bad-plan": "这个训练计划不行", "bad-individual": "个人训练最多 5 人", "unknown-card": "这名球员不在大师联赛存档里", busy: "正在进入比赛，稍后再改训练" };
async function trainSave(path, body) {
  const r = await post(path, body);
  if (!r || r.error) { toast(TR_ERR[r && r.reason] || (r && r.error) || "保存失败"); wk = null; delete BIZ.training; draw(); return false; }
  delete BIZ.training; return true;
}
const growthTail = (g) => g.cat ? `<span class="${g.n < 0 ? "tag-dn" : "tag-up"}" style="white-space:nowrap">${esc(g.cat_name)} ${g.n < 0 ? "−" + -g.n : "+" + g.n}</span>` : `<span class="num up" style="font-size:16px;text-align:right">${g.to}</span>`;
/* ---- M7-G1（2026-11-14）周计划：三个方案 + 系统建议 + 整季委托 + 日选择菜单 + 结论上移（体验评审 U06 / U09，M7 规划 3.1）----
   服务端（iml_training / iml_biz.training）给 templates / suggest / auto / can_restore / effects.risk_label；示例数据和旧宿主没有这些字段，走原页面。 */
const TR_TIP = { rest: ["休息", "负荷 0 · 体能恢复最多"], recovery: ["恢复", "负荷 0.4 · 轻度恢复"], normal: ["常规", "负荷 1"], intense: ["高强度", "负荷 2 · 受伤风险升高，疲劳多 +1"] };
const TR_RISK = (l) => (l.startsWith("明显低") || l.startsWith("略低") ? "var(--win)" : l.startsWith("与常规") ? "var(--draw)" : "var(--loss)");
function closeTrMenu() { const m = $("#tr-menu"); if (m) m._off && m._off(); }
// 小菜单：贴在按钮旁，items = [{label, hint, on, warn}]，点外面 / Esc 关闭；放不下时翻到按钮上方、内部可滚动
function trMenu(anchor, items, pick) {
  closeTrMenu();
  const m = document.createElement("div"); m.className = "tr-menu"; m.id = "tr-menu"; m.setAttribute("role", "menu");
  m.innerHTML = items.map((it, i) => `<button type="button" role="menuitem" data-i="${i}" class="${it.on ? "on" : ""}${it.warn ? " warn" : ""}"><b>${esc(it.label)}</b>${it.hint ? `<small>${esc(it.hint)}</small>` : ""}${it.on ? `<i>${svg("check", 2.4)}</i>` : ""}</button>`).join("");
  document.body.appendChild(m);
  const r = anchor.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight;
  m.style.left = `${Math.min(Math.max(6, r.left + r.width / 2 - mw / 2), innerWidth - mw - 6)}px`;
  const below = r.bottom + 4, y = below + mh > innerHeight - 6 ? Math.max(6, r.top - mh - 4) : below; m.style.top = `${y}px`;
  const off = () => { document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", key, true); m.remove(); };
  const away = (e) => { if (!m.contains(e.target)) off(); }, key = (e) => { if (e.key === "Escape") { e.stopPropagation(); sound("back"); off(); } };
  m._off = off; document.addEventListener("pointerdown", away, true); document.addEventListener("keydown", key, true);
  $$("button", m).forEach((b) => b.onclick = (e) => { e.stopPropagation(); off(); sound("cursor"); pick(items[+b.dataset.i]); });
}
async function trSavePlan(body) { wk = null; const ok = await trainSave("/api/training/plan", body); if (ok) { quietDraw = true; draw(); } return ok; }
const trTemplate = (k) => trSavePlan({ template: k });
const trAuto = async () => { const d = await biz("training"); if (d) trSavePlan({ auto: !d.auto }); };
const trRestore = () => trSavePlan({ restore: true });
async function trDayMenu(i, anchor) {
  const d = await biz("training"); if (!d || !d.templates) return;
  const days = d.week.filter((x) => x.kind !== "match" && !x.fixed).map((x) => x.kind), cur = days[i];
  const items = Object.keys(TR_TIP).map((k) => ({ k, label: TR_TIP[k][0], hint: TR_TIP[k][1] + (i === 4 ? (k === "intense" ? " · 周五练高强度：赛前状态 −1 档" : k === "rest" || k === "recovery" ? " · 赛前状态 +1 档" : "") : ""), on: k === cur, warn: k === "intense" && i === 4 }));
  trMenu(anchor, items, (it) => { if (it.k === cur) return; const nd = days.slice(); nd[i] = it.k; trSavePlan({ days: nd.map((k) => (k === "intense" ? "high" : k)) }); });
}
async function viewWeek(name) {
  const d = await biz("training"); if (!d) return viewPlan("training", name);
  if (d.demo || !d.templates) return viewWeekOld(d);
  trainReal = true; wk = null;
  // E365（2026-11-18）改版：左 = 我能改的（日程柱状条 + 三个方案 + 建议），右 = 结果（赛前状态/疲劳/受伤三格 + 团队重点 + 成长结算入口）
  const fx = d.effects, cur = fx.template, sg = d.suggest, tpl = (k) => d.templates.find((t) => t.k === k) || { name: k };
  const legs = fx.legs === "fresh" ? ["提升", "var(--win)", "周五恢复/休息：体能好的球员赛前状态 +1 档"] : fx.legs === "heavy" ? ["下滑", "var(--loss)", "周五高强度：全队赛前状态 −1 档"] : ["不变", "var(--ink)", "周五常规训练，赛前状态不变"];
  const fat = fx.fatigue_delta, mini = (days) => days.map((k) => `<s style="height:${Math.max(12, LV[k][1])}%;--c:${LV[k][2]}"></s>`).join("");
  const hint = d.auto ? `<span class="wk-sg auto">委托中 · 下一场按“${esc(tpl(sg.template).name)}”：${esc(sg.reason)}</span>`
    : sg.template !== cur ? `<span class="wk-sg"><span class="wk-sgt">建议“${esc(tpl(sg.template).name)}”：${esc(sg.reason)}</span><button class="chip sm" data-tpl="${sg.template}">采用</button></span>` : `<span class="wk-sg ok">${svg("check", 2.4)}与建议一致：${esc(sg.reason)}</span>`;
  const dcol = (x, i) => {
    if (x.kind === "match") return `<div class="wd match" title="${x.opp ? "vs " + esc(x.opp) : "比赛日"}"><small>${esc(x.day)}</small><span class="wd-m"><b>比赛</b><em>${x.opp ? esc(x.opp) : ""}</em></span><b class="wd-k">比赛日</b></div>`;
    const lv = LV[x.kind], col = `<small>${esc(x.day)}</small><span class="wd-c"><i style="height:${Math.max(6, lv[1])}%;--c:${lv[2]}"></i></span>`;
    return x.fixed ? `<div class="wd fixed" title="固定安排">${col}<b class="wd-k" style="color:${lv[2]}">${lv[0]}</b></div>`
      : `<button class="wd" data-day="${i}" aria-haspopup="menu" title="${esc(TR_TIP[x.kind][1])}">${col}<b class="wd-k" style="color:${lv[2]}">${lv[0]}<span class="wd-dd">▾</span></b></button>`;
  };
  const tile = (label, val, color, tip) => `<div class="wk-t" title="${esc(tip)}"><small>${label}</small><b style="color:${color}">${val}</b></div>`;
  // 成长结算入口：上次结算那轮有几人变化 + 距下次结算（旧宿主没有 to_settle 就不写）
  const last = d.growth[0], lastWhen = last ? last.when.split(" · ").find((s) => s.includes("轮")) || last.when.split(" · ")[0] : "", lastN = last ? new Set(d.growth.filter((g) => g.when === last.when).map((g) => g.name)).size : 0;
  const settle = [last ? `上次${esc(lastWhen.replace(/\s/g, ""))} ${lastN} 人有变化` : "还没有成长记录", d.to_settle ? `距下次结算 <b>${d.to_settle}</b> 轮` : ""].filter(Boolean).join(" · ");
  return `<div class="view wk2" style="grid-template-columns:minmax(0,1.65fr) minmax(0,1fr)">
    <div class="card key wk-card" style="--i:0"><div class="ch">本周日程<span class="r">点一天改强度 · 自动保存，下一场起生效</span></div><div class="cb wk-body">
      <div class="wk-days">${d.week.map(dcol).join("")}</div>
      <div class="wk-tpls">${d.templates.map((t) => `<button class="tp${t.k === cur ? " on" : ""}" data-tpl="${t.k}" title="${esc(t.desc)}">${t.k === sg.template ? `<i>建议</i>` : ""}<span class="tp-m">${mini(t.days)}</span><span class="tp-t"><b>${esc(t.name)}</b><small>${esc(t.desc)}</small></span></button>`).join("")}</div>
      <div class="wk-foot"><div class="wk-hint">${hint}</div><span class="wk-side"><button class="chip sm${d.auto ? " on" : ""}" data-tauto title="每个比赛周按球队疲劳自动选方案；你改动任何一天都会自动关闭">整季委托</button><button class="chip sm" data-trestore ${d.can_restore ? "" : "disabled"} title="回到上一次改之前的一周">恢复上次</button></span></div></div></div>
    <div class="card wk-outc" style="--i:1"><div class="ch">下一场影响</div><div class="cb scroll wk-out">
      <div class="wk-tiles">${tile("赛前状态", legs[0], legs[1], legs[2])}${tile("疲劳", `${fat > 0 ? "+" : fat < 0 ? "−" : "±"}${Math.abs(fat)}`, fat > 0 ? "var(--loss)" : fat < 0 ? "var(--win)" : "var(--ink)", "本周训练给全队带来的疲劳变化（相对常规周）")}${tile("受伤风险", fx.risk_label.startsWith("与常规") ? "正常" : esc(fx.risk_label.replace("于常规", "")), TR_RISK(fx.risk_label), `${fx.risk_label}（×${fx.risk.toFixed(2)}，相对常规周，不是绝对受伤率）`)}</div>
      <div class="wk-sub">团队重点<small>${fx.focus_bonus ? `下场该类 +${fx.focus_bonus}` : "本周强度太低，下场无加成"} · 也决定成长落点</small></div>
      <div class="focus wk-focus">${d.focuses.map((f) => `<button class="fo${f.k === d.focus ? " on" : ""}" data-focus="${f.k}" title="${esc(f.desc)}"><b>${esc(f.name)}</b><small>${esc(f.desc)}</small></button>`).join("")}</div>
      <button class="wk-more" data-tab="training:2"><span>成长：${settle}</span><b>›</b></button></div></div></div>`;
}
function viewWeekOld(d) {
  if (!wk) { wk = d.week.map((x) => ({ ...x })); focusK = d.focus; }
  const real = trainReal = !d.demo, days = wk.filter((x) => x.kind !== "match" && !x.fixed).map((x) => x.kind), fx = weekFx(days);
  const rc = fx.risk > 1.15 ? "var(--loss)" : fx.risk >= 0.95 ? "var(--draw)" : "var(--win)";
  const legs = fx.legs === "fresh" ? ["状态提升", "var(--win)", "周五恢复/休息：体能好的球员赛前状态 +1 档"] : fx.legs === "heavy" ? ["状态下滑", "var(--loss)", "周五高强度：全队赛前状态 −1 档"] : ["状态不变", "var(--ink3)", "周五常规训练，赛前状态不变"];
  const meters = real ? `<div class="meter" style="margin-top:10px"><span>受伤风险</span><b style="color:${rc}">×${fx.risk.toFixed(2)}</b></div>${bar((fx.risk - 0.7) / 0.9 * 100, rc)}
      <div class="meter fs-s" style="margin-top:8px"><span>疲劳 <b style="color:${fx.fatigue > 0 ? "var(--loss)" : "var(--win)"}">${fx.fatigue > 0 ? "+" : ""}${fx.fatigue}</b> · 加成 <b title="团队重点类别下一场的临时加成">${fx.bonus ? "+" + fx.bonus : "无"}</b></span><b style="color:${legs[1]}" title="${legs[2]}">${legs[0]}</b></div>`
    : `<div class="meter" style="margin-top:12px"><span>受伤风险</span><b style="color:${rc}">${fx.risk > 1.15 ? "高" : fx.risk >= 0.95 ? "中" : "低"}</b></div>${bar((fx.risk - 0.7) / 0.9 * 100, rc)}`;
  return `<div class="view" style="grid-template-columns:1fr 1fr;grid-template-rows:auto minmax(0,1fr)">
    <div class="card" style="grid-column:1/3;--i:0"><div class="ch">本周日程<span class="r">点一天切换强度${real ? " · 自动保存，下一场起生效" : ""} · 赛前一天恢复＝赛前状态提升</span></div><div class="cb"><div class="week">
      ${wk.map((x, i) => x.kind === "match" ? `<div class="day match"><small>${esc(x.day)}</small><b>比赛日</b><small>${x.opp ? "vs " + esc(x.opp) : ""}</small></div>`
        : x.fixed ? `<div class="day" style="opacity:.55"><small>${esc(x.day)}</small><b style="color:${LV[x.kind][2]}">${LV[x.kind][0]}</b><div class="bar"><i data-w="0"></i></div></div>`
        : `<button class="day" data-day="${i}"><small>${esc(x.day)}</small><b style="color:${LV[x.kind][2]}">${LV[x.kind][0]}</b><div class="bar"><i data-w="${LV[x.kind][1]}" style="--c:${LV[x.kind][2]}"></i></div></button>`).join("")}</div></div></div>
    <div class="card" style="--i:1"><div class="ch">团队重点</div><div class="cb scroll"><div class="focus">${d.focuses.map((f) => `<button class="fo${f.k === focusK ? " on" : ""}" data-focus="${f.k}"><b>${esc(f.name)}</b><small>${esc(f.desc)}</small></button>`).join("")}</div>
      ${meters}</div></div>
    <div class="card" style="--i:2"><div class="ch">最近成长<button class="r" data-tab="training:2">全部 ›</button></div><div class="cb scroll">
      ${d.growth.slice(0, 5).map((g) => `<div class="gr${g.cat ? " cat" : ""}">${pos(g.position)}<b>${pface(g)}${esc(g.name)}</b>${g.cat ? `<span class="muted fs-s">${esc(g.when.split(" · ")[0])}</span>` : bar((g.to - 60) / 40 * 100, "var(--win)")}${growthTail(g)}</div>`).join("") || `<div class="empty-note">还没有成长记录：每场比赛后按训练计划结算</div>`}</div></div></div>`;
}
const FOCI = ["射门", "传球", "盘带", "防守", "体能", "速度"];
const ifocus = {};
// 个人训练（真数据）：类别 = 游戏自己的 careerplan 十组；点类别在“自动（按团队重点）→ 各类别”之间循环；最多 slots 人
const IND_FIELD = ["SHOOT", "PASS", "DRIBLE", "QUICKNESS", "STRENGTH", "AERIAL", "DEFENCE"], IND_GK = ["GK1", "GK2", "GK3", "QUICKNESS", "STRENGTH", "AERIAL"];
// M7-G2：点培养目标 → 小菜单（自动 + 各目标，门将只有门将目标），不再循环切换
async function trGoalMenu(pid, anchor) {
  const d = await biz("training"); if (!d || d.demo) return;
  const p = d.players.find((x) => String(x.pid) === String(pid)); if (!p) return;
  const keys = p.position === "GK" ? IND_GK : IND_FIELD, name = (k) => (d.goals && d.goals[k]) || (d.categories.find((c) => c.k === k) || {}).name || k;
  const items = [{ k: null, label: "自动", hint: "跟随团队重点", on: !p.individual }, ...keys.map((k) => ({ k, label: name(k), on: p.individual && p.cat === k }))];
  trMenu(anchor, items, async (it) => { if (it.on) return; if (await trainSave("/api/training/individual", { card: p.pid, category: it.k })) { quietDraw = true; draw(); } });
}
async function viewIndividual(name) {
  const d = await biz("training"); if (!d) return viewPlan("training", name);
  if (d.demo) return `<div class="view" style="grid-template-columns:minmax(0,1fr)"><div class="card"><div class="ch">个人训练<span class="r">点训练方向切换 · 进度满了能力 +1</span></div>
    <div class="cb scroll"><table><thead><tr><th>位置</th><th>球员</th><th class="n">能力</th><th>训练方向</th><th style="width:34%">本月进度</th></tr></thead><tbody>
    ${d.players.map((p, i) => `<tr><td>${pos(p.position)}</td><td class="name">${pface(p)}<b>${esc(p.name)}</b></td><td class="n">${ovr(p.overall)}</td><td><button class="chip on" data-ifo="${i}">${esc(ifocus[i] || p.focus)}</button></td><td>${bar(p.progress, "var(--win)")}</td></tr>`).join("")}</tbody></table></div></div></div>`;
  const used = d.players.filter((p) => p.individual).length;
  // 发展（iml_growth，对标 FM）：年龄阶段 + 潜力 + 本季势头；个人训练只决定成长落在哪些能力上，不加速
  const STC = { growth: "var(--win)", peak: "var(--draw)", decline: "var(--loss)" };
  // 潜力是隐藏值：服务端只给球探区间 [低, 高]（球员来得越久越准；衰退期 = 当前能力）
  const potCell = (p) => { const r = p.potential; if (!Array.isArray(r)) return `<span class="muted">—</span>`;
    const up = r[1] > p.overall; return `<span class="num ${up ? "up" : "muted"}" title="球探估计的潜力区间，球员在队时间越长越准">${r[0] === r[1] ? r[0] : `${r[0]}–${r[1]}`}</span>`; };
  const season = (p) => (p.up || p.down) ? `${p.up ? `<span class="up">+${p.up}</span>` : ""}${p.up && p.down ? " " : ""}${p.down ? `<span class="dn">−${p.down}</span>` : ""}` : `<span class="muted">—</span>`;
  return `<div class="view" style="grid-template-columns:minmax(0,1fr)"><div class="card"><div class="ch">个人训练<span class="r">已用 <b>${used}</b> / ${d.slots} · 点目标选方向 · 方向只决定成长落在哪些能力上 · 每 ${d.settle_every || 4} 轮结算一次${d.to_settle ? ` · 距下次结算 <b>${d.to_settle}</b> 轮` : ""}</span></div>
    <div class="cb scroll"><table><thead><tr><th>位置</th><th>球员</th><th class="n">年龄</th><th class="n">能力</th><th class="n" title="球探估计的潜力区间（隐藏值，不是精确数）">潜力</th><th>培养目标</th><th style="width:20%">发展</th><th style="width:14%" title="这个周期已经攒下的成长，下次结算时按整点兑现（预计值）">本期积累</th><th class="n" title="本季能力项变化（+成长 / −衰退）">本季</th></tr></thead><tbody>
    ${d.players.map((p) => `<tr class="go-row" data-player="${p.pid}"><td>${pos(p.position)}</td><td class="name">${pface(p)}<b>${esc(p.name)}</b>${p.reason ? `<small class="tr-why"><span class="tr-rec">${p.recent ? `近期 ${esc(p.recent.text)}（${esc(p.recent.when.split(" · ")[0])}）` : "正在观察"}</span> · <span class="tr-rs ${esc(p.reason.kind)}">${esc(p.reason.text)}</span></small>` : ""}</td><td class="n" title="联赛年龄${p.card_age ? `（卡面 ${p.card_age} 岁）` : ""}">${p.age ?? "—"}</td><td class="n">${ovr(p.overall)}</td>
      <td class="n" style="white-space:nowrap">${potCell(p)}</td>
      <td><button class="chip${p.individual ? " on" : ""}" data-ind="${p.pid}" title="${p.individual ? "个人训练：一半成长落在这一类" : "自动：按团队重点"}">${p.individual ? "" : "自动 · "}${esc(p.goal || p.cat_name)}${p.goal ? " ▾" : ""}</button></td>
      <td title="${esc(p.stage_name || "")}${p.stage === "decline" ? `：每季约 −${p.decline} 项能力点（身体优先）` : ""}"><span style="display:grid;grid-template-columns:auto 1fr;gap:6px;align-items:center"><small style="color:${STC[p.stage] || "var(--ink3)"};white-space:nowrap">${esc(p.stage_name || "")}</small>${bar(p.stage === "decline" ? Math.min(100, p.decline * 3) : p.momentum, STC[p.stage] || "var(--win)")}</span></td>
      <td title="已攒 ${(p.pending || 0).toFixed(2)} 点，下次结算时兑现整点">${p.stage === "decline" ? `<span class="muted fs-s">衰退期</span>` : `<span class="tr-pg"><i style="width:${Math.min(100, Math.round((p.pending || 0) * 100))}%"></i></span><small class="tr-pgn">${(p.pending || 0) >= 0.05 ? "+" + (p.pending).toFixed(1) : "刚结算"}</small>`}</td>
      <td class="n" style="white-space:nowrap">${season(p)}</td></tr>`).join("")}</tbody></table></div></div></div>`;
}
async function viewGrowth(name) {
  const d = await biz("training"); if (!d) return viewPlan("training", name);
  return `<div class="view" style="grid-template-columns:minmax(0,1fr)"><div class="card"><div class="ch">成长记录<span class="r">${d.growth.length} 条</span></div><div class="cb scroll">
    ${d.growth.map((g) => g.changes ? `<div class="grow2 cat">${pos(g.position)}<b>${pface(g)}${esc(g.name)}</b><span class="muted">${esc(g.when)}</span><span style="white-space:normal;text-align:right">${g.changes.map((c) => `<span class="${c.delta < 0 ? "tag-dn" : "tag-up"}" style="display:inline-block;margin:1px 0 1px 3px">${esc(c.name)} ${c.delta < 0 ? "−" + -c.delta : "+" + c.delta}</span>`).join("")}</span></div>`
      : g.cat ? `<div class="grow2 cat">${pos(g.position)}<b>${pface(g)}${esc(g.name)}</b><span class="muted">${esc(g.when)}</span>${growthTail(g)}</div>`
      : `<div class="grow2">${pos(g.position)}<b>${pface(g)}${esc(g.name)}</b><span class="muted">${esc(g.when)}</span><span class="num">${g.from}</span><span class="up">→</span><span class="num up">${g.to}</span><span class="tag-up">+${g.to - g.from}</span></div>`).join("")
      || `<div class="empty-note">还没有成长记录：每场比赛后按训练计划结算</div>`}</div></div></div>`;
}
// ---- 财务
async function viewFinance(name) {
  const [d, club] = await Promise.all([biz("finance"), biz("club")]); if (!d) return viewPlan("finance", name);
  // 体验评审 U13：没有记账记录 ≠ 收支为 0。月份全空、账本为空时说明原因，不画成一个看似完整的零收入赛季
  // 账本为空就是没有记录（服务端会把当月写成 0/0，那不是“真实为 0”）
  const noBook = !d.ledger.length && d.months.every((m) => !m.inc && !m.exp);
  const NO_BOOK = "尚无记账记录：每月 1 日记入转播、赞助与薪资，每场比赛记入门票（开始记账之前的日子没有账目）";   // M5-D-d：按月结算
  // 2026-11-17 用户：“顺手优化一下这个财务概览的UI吧 有点太丑了”——三张卡各答一个问题：
  //   转会资金（多少、被什么占着：一根分段条＋图例）/ 薪资（周薪对上限、占收入比例、董事会）/ 本季经营（盈亏、每月净额小图、构成）。
  // E342：转会预算的大数字＝扣掉“划给周薪”之后的钱（含已承诺给报价的部分）；分段条按总额画三段
  const rsv = club && club.wage_alloc ? club.wage_alloc.reserved : 0, tb = +(d.balance - rsv).toFixed(1);
  const com = club ? Math.max(0, +(club.committed || 0)) : 0, free = Math.max(0, +(tb - com).toFixed(1)), tot = Math.max(1e-9, d.balance);
  const pc = (v) => `${Math.max(0, Math.min(100, v / tot * 100)).toFixed(2)}%`;
  const fund = [["可用于转会", free, "var(--gold)", "现在能报价的钱"], ["报价占用", com, "var(--draw)", "已承诺给在谈报价的钱：报价结束后释放或付出"], ["划给周薪", rsv, "var(--blue)", "划给周薪上限的部分：不能用于转会费；没用掉的周薪空间可以退回"]];
  const fundCard = `<div class="card key fz" style="--i:0"><div class="ch">转会资金</div><div class="cb scroll fz-cb">
      <div class="fz-big"><span class="num" style="color:var(--gold)" data-to="${tb}" data-pre="€" data-suf="M" data-dec="1">${money(tb)}</span><small>转会预算${rsv ? `（总额 ${money(d.balance, 1)}）` : ""}</small></div>
      <div class="fz-stack" role="img" aria-label="资金分配">${fund.filter((f) => f[1] > 0).map((f) => `<i style="width:${pc(f[1])};background:${f[2]}" title="${f[0]} ${money(f[1], 1)}"></i>`).join("")}</div>
      <div class="fz-rows">${fund.filter((f, i) => i === 0 || f[1] > 0).map((f) => `<div class="fz-row" title="${f[3]}"><i style="background:${f[2]}"></i><span>${f[0]}</span><b class="num">${money(f[1], 1)}</b></div>`).join("")}</div>
      <p class="fz-note"><span>赛季中只随转会变动；本季经营结余在赛季结束时计入预算</span>${d.board ? `<br><span title="上赛季结束时董事会的拨款">${esc(d.board.note)}</span>` : ""}</p>
      <div class="fz-foot">${wageAllocBtn(club)}</div></div></div>`;
  // 薪资：周薪条上画出“原上限”和“划拨的上限”两段，余量写清楚；薪资占收入对着董事会 60% 线
  const pay = d.wages.total, cap = d.wages.cap, alloc = club && club.wage_alloc ? club.wage_alloc.alloc : 0, cap0 = cap - alloc;
  const wtop = Math.max(cap, pay) || 1, wp = (v) => `${Math.max(0, Math.min(100, v / wtop * 100)).toFixed(2)}%`, full = pay / (cap || 1);
  const ratio = d.ratio, rTone = ratio == null ? "" : ratio > 0.6 ? "var(--loss)" : ratio > 0.55 ? "var(--draw)" : "var(--win)";
  const wageCard = `<div class="card fz" style="--i:1"><div class="ch">薪资<span class="r"><button class="btn sm" data-tab="finance:1">明细</button></span></div><div class="cb scroll fz-cb">
      <div class="fz-big"><span class="num">${kfmt(pay)}</span><small>每周 · 一季约 ${money(pay * 52 / 1000, 1)}</small></div>
      <div class="fz-wbar${full > 1 ? " over" : full > 0.95 ? " tight" : ""}"><b style="width:${wp(pay)}"></b>${alloc ? `<s style="left:${wp(cap0)};width:${wp(alloc)}" title="划拨来的上限 ${kfmt(alloc)}"></s>` : ""}<em style="left:${wp(cap)}"></em></div>
      <div class="fz-rows">
        <div class="fz-row"><span>周薪上限</span><b class="num">${kfmt(cap)}</b></div>
        ${alloc ? `<div class="fz-row sub"><i style="background:var(--blue)"></i><span>其中由转会预算划拨</span><b class="num">${kfmt(alloc)}</b></div>` : ""}
        <div class="fz-row"><span>周薪余量</span><b class="num" style="color:${full >= 1 ? "var(--loss)" : "var(--win)"}">${kfmt(Math.max(0, cap - pay))}</b></div></div>
      ${ratio == null ? "" : `<div class="fz-gauge" title="本季薪资 ÷ 本季收入；董事会希望不超过 60%"><div class="meter"><span>薪资占收入</span><b style="color:${rTone}">${Math.round(ratio * 100)}%</b></div>
        <div class="fz-gt"><b style="width:${Math.min(100, ratio * 100 / 1.0).toFixed(1)}%;background:${rTone}"></b><em style="left:60%" title="董事会 60% 线"></em></div></div>`}
      ${club ? `<div class="fz-gauge"><div class="meter"><span>董事会满意度</span><b style="color:${gaugeColor(club.board.trust)}">${esc(club.board.verdict)}</b></div>${bar(club.board.trust, gaugeColor(club.board.trust))}</div>` : ""}</div></div>`;
  // 本季经营：盈亏大数字、每月净额（正绿负红，以 0 为基线）、构成
  const nets = d.months.map((m) => (m.inc == null && m.exp == null ? null : +((m.inc || 0) - (m.exp || 0)).toFixed(1)));
  // 0 线随数据移动：全亏的赛季不留半格空白（pmx/qmx＝最大盈利/最大亏损，z＝0 线到顶部的比例）
  const known = nets.filter((v) => v != null), pmx = Math.max(0, ...known), qmx = Math.max(0, ...known.map((v) => -v));
  const nmx = Math.max(0.1, pmx + qmx), z = pmx + qmx > 0 ? pmx / nmx : 0.5;
  const inc = d.ledger.filter((l) => l.v > 0).reduce((a, l) => a + l.v, 0), exp = d.ledger.filter((l) => l.v < 0).reduce((a, l) => a - l.v, 0);
  const lmx = Math.max(1, ...d.ledger.map((l) => Math.abs(l.v)));
  const ops = d.ops, opsTxt = ops == null ? "—" : `${ops >= 0 ? "+" : "−"}${money(Math.abs(ops))}`;
  const opsCard = noBook ? `<div class="card fz" style="--i:2"><div class="ch">本季经营</div><div class="cb"><div class="empty-note">${NO_BOOK}</div></div></div>`
    : `<div class="card fz" style="--i:2"><div class="ch">本季经营<span class="r">€M</span></div><div class="cb scroll fz-cb">
      <div class="fz-big" title="转播、赞助、门票、奖金减去薪资与运营开支；赛季结束时由董事会计入下赛季转会预算（亏损则扣减）"><span class="num" style="color:${ops == null || ops >= 0 ? "var(--win)" : "var(--loss)"}">${opsTxt}</span><small>收入 ${money(inc, 1)} · 支出 ${money(exp, 1)} · 季末计入转会预算</small></div>
      <div class="fz-net" style="--z:${(z * 100).toFixed(1)}%;--zn:${z.toFixed(3)}" title="每月净额（收入 − 支出）">${nets.map((v, i) => `<div class="${v == null ? "na" : v >= 0 ? "up" : "dn"}" title="${esc(d.months[i].m)}${v == null ? "" : ` ${v >= 0 ? "+" : ""}${v}M`}"><i style="height:${v == null ? 0 : Math.max(2, Math.abs(v) / nmx * 100).toFixed(1)}%"></i><small>${esc(String(d.months[i].m).replace("月", ""))}</small></div>`).join("")}</div>
      <div class="fz-led">${d.ledger.map((l) => `<div><span>${esc(l.name)}</span><b class="num ${l.v > 0 ? "up" : "dn"}">${l.v > 0 ? "+" : ""}${l.v}</b><i style="--w:${(Math.abs(l.v) / lmx * 100).toFixed(1)}%;--c:${l.v > 0 ? "var(--win)" : "var(--loss)"}"></i></div>`).join("")}</div></div></div>`;
  return `<div class="view fz-view">${fundCard}${wageCard}${opsCard}</div>`;
}
// E342（2026-11-17 用户：“有很多的转会预算但是周薪预算不能调 就会导致有钱但是签不下人”）：FM 式预算调节——
// 把一部分转会预算划给周薪上限：上限每 +€1K/周，预留一年的这份薪水（€0.052M）不能再用于转会费；没用掉的周薪空间随时可以按同样比例退回。
// 钱不会凭空多出或消失（薪水照常从经营账户付），来回调整不赚不亏。服务端 iml_market.adjust_wage_budget。
const wageAllocBtn = (club) => club && club.wage_alloc ? `<button class="btn sm" style="margin-top:10px;width:100%" data-wagealloc="1">调整周薪预算${club.wage_alloc.alloc ? ` · 已划拨 ${kfmt(club.wage_alloc.alloc)}` : ""}</button>` : "";
async function wageAllocDialog() {
  const club = await biz("club"), a = club && club.wage_alloc; if (!a) return;
  const cap0 = club.wage_cap, pay = club.weekly_wages, lo = cap0 - a.back, hi = cap0 + a.add, avail0 = club.available;
  const main = fmQuote("董事会", `转会预算可以划一部分给周薪：周薪上限每增加 <b>€1K/周</b>，就从转会预算里预留一年的这份薪水 <b>€${a.per_k.toFixed(3)}M</b>，不能再用来付转会费。没用掉的周薪空间随时可以按同样比例退回转会预算。`)
    + fmSec("新的周薪上限", fmStep("wa-cap", cap0, { step: 5, min: lo, max: hi, unit: "K/周" }) + fmMeter("wa-m", "wa-cap"))
    + fmSec("调整后", `<div id="wa-tiles"></div>`)
    + `<p class="muted fs-s" style="margin-top:6px">上限最低 ${kfmt(lo)}（现有周薪 ${kfmt(pay)}，只能退回没用掉的部分）· 最高 ${kfmt(hi)}（可用转会预算 ${money(avail0, 1)}）</p>`;
  const el = mkDialog("调整周薪预算", main, [{ label: "取消" }, { label: "确定", pri: true, fn: async () => {
    const delta = Math.round(+$("#wa-cap", el).value - cap0); if (!delta) { $$("#mkdlg").forEach((e) => e.remove()); return; }
    const r = await post("/api/contract/wage_budget", { delta }); if (mkFail(r)) return false; sound("ok"); delete BIZ.club; delete BIZ.finance; delete BIZ.market; delete BIZ.offers; await mkAfter(""); } }], "fm");
  const upd = () => { const inp = $("#wa-cap", el); let cap = Math.round(+inp.value || cap0); cap = Math.max(lo, Math.min(hi, cap));
    const delta = cap - cap0, avail = avail0 - delta * a.per_k;
    fmMeterSet($("#wa-m", el), { base: 0, add: cap, cap: cap0, max: Math.max(hi, 1), tone: delta ? "ok" : "mid", limit: false, label: delta ? `${delta > 0 ? "+" : "−"}${kfmt(Math.abs(delta))} / 周` : "未调整", value: kfmt(cap) });
    $("#wa-tiles", el).innerHTML = fmTiles([["可用转会预算", money(avail, 1), avail < avail0 ? "var(--loss)" : avail > avail0 ? "var(--win)" : ""], ["周薪空间", kfmt(Math.max(0, cap - pay)), "var(--gold)"], ["为周薪预留", money(a.reserved + delta * a.per_k, 1)]]); };
  fmBind(el, upd); upd();
}
async function viewWages(name) {
  const [d, club] = await Promise.all([biz("finance"), biz("club")]); if (!d) return viewPlan("finance", name);
  const w = d.wages, top = Math.max(0.01, ...w.players.map((p) => p.wage));
  return `<div class="view" style="grid-template-columns:210px minmax(0,1fr)">
    <div class="card plan-hero" style="--i:0;justify-content:flex-start"><small>周薪合计</small><b class="num" style="font-size:40px;color:var(--gold)">${kfmt(w.total)}</b>
      <div class="meter"><span>上限 ${kfmt(w.cap)}</span><b>${Math.round(w.total / w.cap * 100)}%</b></div>${bar(w.total / w.cap * 100, w.total / w.cap > .9 ? "var(--loss)" : "var(--draw)")}
      <p>周薪超过上限后不能再签新球员；卖人或降薪可以腾出空间，也可以把转会预算划一部分给周薪。</p>${wageAllocBtn(club)}</div>
    <div class="card" style="--i:1"><div class="ch">球员周薪<span class="r">${w.players.length} 人</span></div><div class="cb scroll"><table><tbody>
      ${w.players.map((p) => `<tr class="go-row" data-player="${p.pid}"><td>${pos(p.position)}</td><td class="name">${pface(p)}<b>${esc(p.name)}</b></td><td style="width:40%">${bar(p.wage / top * 100, "var(--gold)")}</td><td class="n"><span class="num" style="color:var(--gold)">${kfmt(p.wage)}</span></td><td class="n muted">${p.until}.06</td></tr>`).join("")}</tbody></table></div></div></div>`;
}
async function viewSponsors(name) {
  const d = await biz("finance"); if (!d) return viewPlan("finance", name);
  const total = d.sponsors.reduce((a, s) => a + s.amount, 0);
  return `<div class="view" style="grid-template-columns:minmax(0,1fr)"><div class="card"><div class="ch">赞助合同<span class="r">每季合计 <b style="color:var(--gold)">${money(total)}</b></span></div>
    <div class="cb scroll"><div class="ycards">${d.sponsors.map((s, i) => `<div class="ycard" style="--i:${i}"><div class="yt"><span class="pos MF" style="width:auto;padding:2px 6px">${esc(s.kind)}</span><span class="muted">至 ${s.until}</span></div><b>${esc(s.name)}</b>
      <span class="num" style="font-size:30px;color:var(--gold)">${money(s.amount)}<small style="font-size:12px;color:var(--ink3)"> / 季</small></span><small>奖金条款：${esc(s.bonus)}</small></div>`).join("")}</div></div></div></div>`;
}
// ---- 赛季 · 数据榜 / 荣誉
async function viewStats(name) {
  const d = await biz("stats"); if (!d) return viewPlan("season", name);
  // 2026-11-15 用户：“再优化一下这个数据榜的UI”——行更紧凑（一屏多看几人）、前三名金银铜、名次与数值之间用条形显示相对多少（空着的位置不再浪费）
  // 2026-11-15 用户：“射手榜球员头像点不进去”——整行可点：我队球员开球员详情，他队球员开球探报告
  const row = (i, tid, r, bar, val, tip, kind) => `<tr class="${r.pid ? "go-row " : ""}${tid === me() ? "me" : ""}"${pgo(r, tid, kind, r.n)}><td class="rk">${i + 1}</td><td class="name"><span class="tn" title="${esc(r.name)}">${crest(tid, "sm")}${pface(r)}<b>${esc(r.name)}</b></span></td><td class="sbar"><span><i style="width:${Math.max(4, Math.min(100, bar))}%"></i></span></td><td class="n"${tip ? ` title="${esc(tip)}"` : ""}>${val}</td></tr>`;
  const col = (title, rows, unit, cls) => { const top = Math.max(1, ...rows.map((r) => r.n));
    return `<div class="card st-col ${cls}"><div class="ch">${title}<span class="r">${rows.length ? `第 1 名 ${rows[0].n} ${unit}` : ""}</span></div><div class="cb scroll"><table><tbody>${rows.map((r, i) => row(i, r.team == null ? me() : r.team, r, r.n / top * 100, `<span class="num">${r.n}</span>`, "", cls === "st-g" ? "g" : "a")).join("")}</tbody></table></div></div>`; };
  // E307 C2：评分榜（场均评分，至少 min_apps 场；实测 + 模拟，宿主 iml_ratings）
  const rb = await api("/api/ratings/board").catch(() => null), rated = rb && !rb.error && (rb.rows || []).length ? rb : null;
  const ratingCol = () => `<div class="card st-col st-r"><div class="ch">评分榜<span class="r">场均 · ≥${rated.min_apps} 场</span></div><div class="cb scroll"><table><tbody>${rated.rows.map((r, i) =>
    row(i, r.team, r, (r.avg - 5.5) / 3.5 * 100, rpRt(r.avg), `${r.apps} 场 · 全场最佳 ${r.best} 次`)).join("")}</tbody></table></div></div>`;
  return `<div class="view${rated ? " st3" : ""}" style="grid-template-columns:${rated ? "repeat(3,minmax(0,1fr))" : "minmax(0,1fr) minmax(0,1fr)"}">${col("射手榜", d.scorers, "球", "st-g")}${col("助攻榜", d.assisters, "次", "st-a")}${rated ? ratingCol() : ""}</div>`;
}/* 日程：日历式的赛季赛程。原生赛程没有日期，服务端 (iml_ui.round_date) 按“每周一轮、冬歇两周”排出模拟日期 */
let calMonth = null;
const WEEK = ["一", "二", "三", "四", "五", "六", "日"];
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parseD = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
// 2026-11-18 用户：“欧冠赛程不会显示在我们的日程表”——日程原来只读联赛 S.schedule；现在把 /api/europe 里我队的欧战场次（联赛阶段＋淘汰赛各回合）一起排进来，
// 点已踢的欧战场次打开同一张战报页（eu:<场次>），中立场决赛不写主客。读欧战失败只显示联赛，不挡日程。
const EU_SHORT = { ucl: "欧冠", uel: "欧联" };
async function calEuro() {
  const d = await euTeamsAll().catch(() => null);
  if (!d || d.error || !d.comps) return [];
  const out = [], add = (c, l, label) => { if (!l.mine || !l.date) return;
    out.push({ eu: c.id, id: "eu:" + l.id, date: String(l.date).slice(0, 10), home: l.home, away: l.away, neutral: l.neutral, label: `${EU_SHORT[c.id] || c.name} ${label}`,
      result: l.hg == null ? null : { home_goals: l.hg, away_goals: l.ag } }); };
  for (const c of d.comps) {
    (c.matchdays || []).forEach((md) => md.matches.forEach((l) => add(c, l, `联赛阶段第 ${md.md} 轮`)));
    (c.ko || []).forEach((r) => r.ties.forEach((t) => t.legs.forEach((l, i) => add(c, l, `${EU_STAGE[r.stage] || r.name}${t.legs.length > 1 ? (i ? "次回合" : "首回合") : ""}`))));
  }
  return out;
}
async function viewCalendar() {
  const sch = [...(S.schedule || []).map((f) => ({ ...f, label: `第 ${f.round} 轮` })), ...await calEuro()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (!sch.length) return `<div class="view"><div class="card"><div class="empty-note">没有赛程</div></div></div>`;
  const nextM = sch.find((x) => !x.result), months = [...new Set(sch.map((x) => x.date.slice(0, 7)))];
  if (!calMonth || !months.includes(calMonth)) calMonth = (nextM || sch[sch.length - 1]).date.slice(0, 7);
  const [Y, M] = calMonth.split("-").map(Number), first = new Date(Y, M - 1, 1), days = new Date(Y, M, 0).getDate(), lead = (first.getDay() + 6) % 7;
  const by = {}; sch.forEach((x) => { if (!by[x.date]) by[x.date] = x; });
  const di = dayInfo(), todayKey = di ? ymd(di.today) : "";
  const ha = (f, home) => (f.neutral ? "中" : home ? "主" : "客");
  const cell = (n) => { const key = `${calMonth}-${String(n).padStart(2, "0")}`, f = by[key], td = key === todayKey ? " today" : "";
    if (!f) return `<div class="cd${td}"><i>${n}</i></div>`;
    const home = f.home === me(), opp = home ? f.away : f.home, rs = f.result ? resultOf(f) : null, isNext = nextM && nextM.id === f.id;
    const mine = f.result ? (home ? f.result.home_goals : f.result.away_goals) : null, theirs = f.result ? (home ? f.result.away_goals : f.result.home_goals) : null;
    return `<div class="cd match${f.eu ? ` eu ${euCls({ comp: f.eu })}` : ""}${isNext ? " next" : ""}${rs ? ` ${rs}` : ""}${td}" ${f.result ? `data-fx="${f.id}" data-sound="page"` : `data-team="${opp}"`} title="${esc(f.label)} · ${esc(tname(opp))}"><i>${n}</i>${f.eu ? `<b class="cd-eu">${EU_SHORT[f.eu] || "国内杯"}</b>` : ""}${crest(opp, "sm")}<small>${esc(tname(opp))}</small><em>${f.result ? `${mine}:${theirs}` : ha(f, home)}</em></div>`; };
  const cells = Array.from({ length: lead }, () => `<div class="cd off"></div>`).concat(Array.from({ length: days }, (_, i) => cell(i + 1))).join("");
  const list = sch.filter((x) => x.date.startsWith(calMonth)).map((f) => { const home = f.home === me(), opp = home ? f.away : f.home, rs = f.result ? resultOf(f) : null, d = parseD(f.date);
    return `<div class="fxl${nextM && nextM.id === f.id ? " next" : ""}" ${f.result ? `data-fx="${f.id}" data-sound="page"` : `data-team="${opp}"`}><span class="fs-s">${d.getMonth() + 1}/${d.getDate()} 周${WEEK[(d.getDay() + 6) % 7]}</span>${crest(opp, "sm")}<span>${esc(tname(opp))}${f.eu ? ` <small class="muted">${esc(f.label)}</small>` : ""}${nextM && nextM.id === f.id ? " · 下一场" : ""}</span><span class="num"${rs ? ` style="color:var(--${rs === "W" ? "win" : rs === "L" ? "loss" : "draw"})"` : ""}>${f.result ? `${f.result.home_goals}:${f.result.away_goals}` : ha(f, home)}</span></div>`; }).join("");
  const i = months.indexOf(calMonth);
  return `<div class="view v-cal">
    <div class="card" style="--i:0"><div class="ch cal-h"><button class="cal-nav" data-cal="${i > 0 ? months[i - 1] : ""}" ${i > 0 ? "" : "disabled"} aria-label="上个月">‹</button><b>${Y} 年 ${M} 月</b><button class="cal-nav" data-cal="${i < months.length - 1 ? months[i + 1] : ""}" ${i < months.length - 1 ? "" : "disabled"} aria-label="下个月">›</button>${nextM ? `<button class="cal-today" data-cal="${nextM.date.slice(0, 7)}">回到下一场</button>` : ""}</div>
      <div class="cb cal-cb"><div class="cal-week">${WEEK.map((w) => `<span>${w}</span>`).join("")}</div><div class="cal-grid" style="grid-template-rows:repeat(${Math.ceil((lead + days) / 7)},minmax(0,1fr))">${cells}</div></div></div>
    <div class="card" style="--i:1"><div class="ch">${M} 月赛程<span class="r">${S.career.league_name}</span></div><div class="cb scroll">${list || `<div class="empty-note">这个月没有比赛</div>`}</div><div class="foot-note">模拟排期：每周一轮，冬歇两周</div></div></div>`;
}
// 荣誉页（球队 · 荣誉）见 66-honors-hall.js

// ---- 财务 · 设施（E487：训练基地 / 青训学院，服务端 iml_facilities）
const FC_WHAT = { train: "全队球员成长更快", youth: "青训日更容易出好苗子" };
async function viewFacilities(name) {
  const d = await biz("facilities"); if (!d || !d.items) return viewPlan("finance", name);
  const b = d.build;
  const card = (f, i) => {
    const mine = b && b.kind === f.kind, short = f.cost != null && f.cost > d.available + 1e-9;
    const pct = (n) => (n ? `+${n}%` : "无加成");
    const act = f.next == null ? `<p class="fc-note">已经是最高级</p>`
      : mine ? `<div class="fc-work"><div><span>正在升到 ${b.to} 级</span><b>还要 <span class="num">${b.left}</span> 天</b></div>${bar(Math.round((1 - b.left / Math.max(1, b.total)) * 100), "var(--gold)")}</div>`
      : `<button class="btn pri fc-up" data-fcup="${f.kind}" ${b || short || d.locked ? "disabled" : ""}>升级 · ${money(f.cost, 1)}</button>${b ? `<p class="fc-note">同一时间只能施工一项</p>` : short ? `<p class="fc-note">可用转会预算 ${money(d.available, 1)}，还不够</p>` : ""}`;
    return `<div class="card fc" style="--i:${i}"><div class="ch">${esc(f.name)}<span class="r">${FC_WHAT[f.kind]}</span></div><div class="cb scroll">
      <div class="fc-lv"><b class="num">${f.level}</b><span>级</span><div class="fc-dots">${Array.from({ length: f.top }, (_, n) => `<i class="${n < f.level ? "on" : mine && n === f.level ? "go" : ""}"></i>`).join("")}</div></div>
      <table class="fc-t"><thead><tr><th></th><th class="n">现在</th>${f.next != null ? `<th class="n">升级后</th>` : ""}</tr></thead><tbody>
        <tr><td>${f.kind === "train" ? "成长速度" : "好苗子概率"}</td><td class="n">${pct(f.now)}</td>${f.next != null ? `<td class="n up">${pct(f.next)}</td>` : ""}</tr>
        <tr><td>每月维护</td><td class="n">${f.upkeep ? money(f.upkeep, 1) : "—"}</td>${f.next != null ? `<td class="n">${money(f.upkeep_next, 1)}</td>` : ""}</tr>
        ${f.next != null && !mine ? `<tr><td>工期</td><td class="n"></td><td class="n">${f.days} 天</td></tr>` : ""}</tbody></table>${act}</div></div>`;
  };
  return `<div class="view fc-view">${d.items.map(card).join("")}</div>`;
}
async function fcUp(kind) {
  const d = await biz("facilities"), f = d && d.items.find((x) => x.kind === kind); if (!f || f.next == null) return;
  mkDialog("升级设施", `<div class="mk-dl"><p>${esc(f.name)}升到 ${f.level + 1} 级，从转会预算支付 <b>${money(f.cost, 1)}</b>，${f.days} 天后完工。</p><small>完工后每月维护费 ${money(f.upkeep_next, 1)}，从经营账户支付。</small></div>`,
    [{ label: "取消" }, { label: "开始施工", pri: true, fn: async () => { const r = await post("/api/facilities/upgrade", { kind }); if (mkFail(r)) return false; sound("ok"); await mkAfter(""); } }]);
}
/* ---- 球队 · 荣誉：奖杯展厅 + 联赛名次走势（2026-11-14 重做，用户：“太像表格，没有展厅感”“历史名次要有走势图”） ----
   数据：/api/biz/honors（iml_biz.honors）。real＝俱乐部现实历史（iml_club_history 静态底稿，只有五大联赛球队有）；
   seasons/cabinet＝本生涯（iml_honors_v1）。两者分开计数：现实冠军不算进生涯荣誉，新建游戏也不会清掉现实历史。
   奖杯是我们自己画的通用造型（按赛事类型分 7 种），不是各赛事真实奖杯的样子，也不用 FM 的奖杯图。
   走势图：纵轴＝“总排名”（第 n 级联赛的第 p 名 → (n-1)×色带名次数+p，色带至少 20 名），按级别分色带，所以降级/升级是真的跌下/爬上一个色带；
   级别不明的赛季不画（断线），不猜。本生涯的赛季接在现实历史之后（第 1 季＝2026-27），用球队主色区分。 */
let hallData = null, hallRange = 30, hallPick = -1;

// 赛事 → 奖杯造型
function cupKind(id) {
  if (/top_division/.test(id)) return "league";
  if (/uefa_champions/.test(id)) return "ucl";
  if (/club_world|intercontinental/.test(id)) return "world";
  if (/community_shield|supercopa|supercoppa|supercup|trophee|eva_duarte/.test(id)) return "super";
  if (/league_cup|copa_de_la_liga|ligapokal|coupe_de_la_ligue/.test(id)) return "lcup";
  if (/uefa_|fairs|cup_winners|intertoto/.test(id)) return "euro";
  return "cup";
}
const CUP_METAL = { league: "g", world: "g", ucl: "s", cup: "s", lcup: "s", euro: "s", super: "s" };
const CUP_SHAPE = {
  // 底座（木纹台座）各奖杯共用；以下只画杯身。viewBox 0 0 40 56
  league: `<path d="M9 9h22c0 13-4 20-11 21C13 29 9 22 9 9z"/><rect x="8" y="5" width="24" height="4" rx="1.5"/><circle cx="20" cy="3" r="2"/><rect x="18" y="30" width="4" height="7"/><path d="M13 37h14l2 6H11z"/>`,
  ucl: `<path d="M12 8h16c0 13-3 19-8 20-5-1-8-7-8-20z"/><path d="M12 9C2 4 1 25 14 24" fill="none" stroke-width="2.6"/><path d="M28 9c10-5 11 16-2 15" fill="none" stroke-width="2.6"/><rect x="18.5" y="28" width="3" height="9"/><path d="M13 37h14l2 6H11z"/>`,
  world: `<circle cx="20" cy="14" r="9"/><path d="M11 14h18M20 5c-5 5-5 13 0 18M20 5c5 5 5 13 0 18" fill="none" stroke-width=".9" class="ln"/><path d="M15 22c2 4 3 8 3 14h4c0-6 1-10 3-14z"/><path d="M13 37h14l2 6H11z"/>`,
  cup: `<path d="M11 9h18c0 12-4 18-9 19-5-1-9-7-9-19z"/><path d="M11 11c-7 0-7 10 2 12M29 11c7 0 7 10-2 12" fill="none" stroke-width="2"/><rect x="18" y="28" width="4" height="8"/><path d="M13 36h14l2 7H11z"/>`,
  lcup: `<path d="M13 14h14c0 10-3 14-7 15-4-1-7-5-7-15z"/><path d="M13 16c-5 0-5 7 1 9M27 16c5 0 5 7-1 9" fill="none" stroke-width="1.8"/><rect x="18.5" y="29" width="3" height="7"/><path d="M14 36h12l2 7H12z"/>`,
  euro: `<path d="M15 6h10l3 7c0 10-3 15-6 18h-4c-3-3-6-8-6-18z"/><rect x="14" y="4" width="12" height="3" rx="1"/><rect x="18" y="31" width="4" height="6"/><path d="M13 37h14l2 6H11z"/>`,
  super: `<path d="M11 8h18v12c0 9-9 14-9 14s-9-5-9-14z"/><path d="M20 13l1.6 3.4 3.7.4-2.8 2.5.8 3.6-3.3-1.9-3.3 1.9.8-3.6-2.8-2.5 3.7-.4z" class="ln"/><rect x="18.5" y="33" width="3" height="4"/><path d="M13 37h14l2 6H11z"/>`,
};
const CUP_SIZE = { league: 1, ucl: 1, world: .94, cup: .9, euro: .86, lcup: .8, super: .78 };
// 用户自制奖杯图（2026-11-14 用户：“奖杯我已经在做图片了 到时候接入就好了”）：放 app/img/trophy/<赛事编号>.png
// （编号见 build_iml_club_history.COMP_ZH，本生涯联赛冠军用 career_league.png）；有图就用图，没图退回下面的占位矢量奖杯。
const CAREER_CUP_ART = { 113: "england_top_division", 119: "spain_top_division", 116: "italy_top_division", 122: "france_top_division", 900307: "germany_top_division" };   // 本生涯联赛冠军 → 该联赛真实奖杯图
const trophyArt = (id, kind) => `<span class="tr-art" style="--k:${CUP_SIZE[kind]}"><img src="/img/trophy/${esc(id)}.png" alt="" onload="this.parentNode.classList.add('img')" onerror="this.remove()">${trophySvg(kind)}</span>`;
const trophySvg = (kind) => `<svg class="tr ${CUP_METAL[kind]}" viewBox="0 0 40 56" style="--k:${CUP_SIZE[kind]}"><g class="body">${CUP_SHAPE[kind]}</g><rect x="8" y="43" width="24" height="9" rx="1.5" class="plinth"/><rect x="14" y="46" width="12" height="3" rx=".5" class="plate"/></svg>`;
const HALL_DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <linearGradient id="trG" x1="0" x2="1"><stop offset="0" stop-color="#8a6a1e"/><stop offset=".35" stop-color="#f6d77a"/><stop offset=".55" stop-color="#fff2c2"/><stop offset=".8" stop-color="#c99a2e"/><stop offset="1" stop-color="#7a5a14"/></linearGradient>
  <linearGradient id="trS" x1="0" x2="1"><stop offset="0" stop-color="#6f747d"/><stop offset=".35" stop-color="#d9dde3"/><stop offset=".55" stop-color="#ffffff"/><stop offset=".8" stop-color="#a7adb6"/><stop offset="1" stop-color="#5d626a"/></linearGradient>
  <linearGradient id="trW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a3424"/><stop offset="1" stop-color="#22170f"/></linearGradient></defs></svg>`;

const seasonLabel = (y) => `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
function hallSeries(d) {
  const real = (d.real && d.real.positions) || [];
  const pts = real.map((p) => ({ y: p.year, tier: p.tier, pos: p.position, label: p.season, career: false }));
  const base = pts.length ? Math.max(...pts.map((p) => p.y)) + 1 : 2026;
  (d.seasons || []).forEach((s) => { if (s.rank && !s.running) pts.push({ y: Math.max(base, 2025 + (+s.season || 1)), tier: 1, pos: s.rank, label: `本生涯第 ${s.season} 季`, career: true }); });
  return pts.sort((a, b) => a.y - b.y);
}

function trendSvg(d, W = 420, H = 210) {
  const all = hallSeries(d);
  if (!all.length) return `<div class="empty-note">没有收录历史名次</div>`;
  const maxY = all[all.length - 1].y, minY = hallRange ? Math.max(all[0].y, maxY - hallRange + 1) : all[0].y;
  const pts = all.filter((p) => p.y >= minY).map((p) => (p.tier > 5 ? { ...p, tier: null } : p));   // 第 6 级以下当作不明，不画
  const known = pts.filter((p) => p.tier);
  const tiers = Math.min(5, Math.max(1, ...known.map((p) => p.tier)));     // 一直在顶级就只画一条色带，不留空的“次级”
  const band = Math.max(20, ...known.map((p) => p.pos));                  // 每级色带按 20 名起算（英冠 24 队时放宽）
  const L = 30, R = 8, T = 8, B = 18, span = Math.max(1, maxY - minY);
  const x = (yr) => L + (yr - minY) / span * (W - L - R);
  const yv = (p) => T + ((p.tier - 1) * band + p.pos - .5) / (tiers * band) * (H - T - B);
  const bandH = (H - T - B) / tiers, TIER = ["顶级", "次级", "第3级", "第4级", "第5级"];
  let g = "";
  for (let i = 0; i < tiers; i++) g += `<rect x="${L}" y="${T + i * bandH}" width="${W - L - R}" height="${bandH}" class="band b${i % 2}"/><text x="${L - 4}" y="${T + i * bandH + 11}" class="tl">${TIER[i]}</text>`;
  const step = span > 60 ? 20 : span > 24 ? 10 : 5;
  for (let yr = Math.ceil(minY / step) * step; yr <= maxY; yr += step) g += `<line x1="${x(yr)}" x2="${x(yr)}" y1="${T}" y2="${H - B}" class="vg"/><text x="${x(yr)}" y="${H - 5}" class="xl">${yr}</text>`;
  const firstCareer = pts.find((p) => p.career);
  if (firstCareer) g += `<line x1="${x(firstCareer.y) - 3}" x2="${x(firstCareer.y) - 3}" y1="${T}" y2="${H - B}" class="cl"/><text x="${x(firstCareer.y) - 1}" y="${T + 9}" class="ct" text-anchor="end">本生涯</text>`;
  // 线：相邻赛季、级别已知才连；本生涯另起一段
  let seg = [], lines = "";
  const flush = (career) => { if (seg.length > 1) lines += `<polyline points="${seg.join(" ")}" class="ln${career ? " car" : ""}"/>`; seg = []; };
  pts.forEach((p, i) => {
    const prev = pts[i - 1];
    if (!p.tier || (prev && (p.y - prev.y > 1 || !prev.tier || prev.career !== p.career))) flush(prev && prev.career);
    if (p.tier) seg.push(`${x(p.y).toFixed(1)},${yv(p).toFixed(1)}`);
  });
  flush(pts.length && pts[pts.length - 1].career);
  const dots = known.map((p) => { const champ = p.tier === 1 && p.pos === 1;
    return `<circle cx="${x(p.y).toFixed(1)}" cy="${yv(p).toFixed(1)}" r="${champ ? 3.4 : p.career ? 2.8 : 1.7}" class="${champ ? "champ" : ""}${p.career ? " car" : ""}"><title>${esc(p.label)} · ${TIER[p.tier - 1] || `第${p.tier}级`}第 ${p.pos} 名</title></circle>`; }).join("");
  return `<svg class="trend" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="--club:${tcolor(me())}">${g}${lines}${dots}</svg>`;
}

function trophyDetail(i) {
  const d = hallData; if (!d) return "";
  const h = d.cups[i];
  if (!h) return "";                                          // 2026-11-14 用户：去掉提示小字
  const yrs = [...(h.seasons || []), ...(h.careerSeasons || [])];        // 现实年份在前，本生涯赛季接在后面
  return `<b>${esc(h.name)}</b><em class="num">×${h.count}</em><span>${esc(yrs.join("　") || "年份待核")}</span>`;
}

async function viewHonors(name) {
  const d = await biz("honors"); if (!d) return viewPlan("squad", name);
  const real = d.real;
  // 展柜：现实主要冠军（按联赛→国内杯→欧洲/世界排）＋本生涯联赛冠军（有才放，带“本生涯”绶带）
  const careerTitles = d.seasons.filter((s) => (s.trophies || []).includes("联赛冠军"));
  const cups = (real ? real.honours.map((h) => ({ ...h, kind: cupKind(h.id) })) : []);
  // 2026-11-16 用户：“英超夺冠了 拿的奖杯居然不是英超 拿的我们自己画的奖杯”→“你应该和那个英格兰顶级联赛放在一起啊”：
  // 本生涯联赛冠军按所在联赛归到现实同一座奖杯上（英超→英格兰顶级联赛，次数相加，绶带标本生涯几次）；现实里还没拿过这座（或无现实资料）
  // 时单放一座、用该联赛的真实奖杯图。有升降级后一个生涯可能拿过不同联赛的冠军，各归各的。次级联赛没有奖杯图时仍用占位矢量奖杯。
  const byComp = new Map();
  careerTitles.forEach((s) => { const k = String(s.comp ?? s.league); if (!byComp.has(k)) byComp.set(k, { comp: s.comp, league: s.league, list: [] }); byComp.get(k).list.push(s); });
  [...byComp.values()].reverse().forEach((g) => {
    const art = CAREER_CUP_ART[g.comp], n = g.list.length, labels = g.list.map((s) => `本生涯第 ${s.season} 季`);
    const same = art && cups.find((c) => c.id === art);
    if (same) Object.assign(same, { count: same.count + n, careerN: n, careerSeasons: labels });
    else cups.unshift({ id: art || `career_league_${g.comp}`, art: art || "career_league", name: `${g.league || "联赛"}冠军`, count: n, kind: "league", careerN: n, careerSeasons: labels, seasons: [] });
  });
  // E397（2026-11-26 用户：“欧战夺冠了之后球队里面的欧冠和欧联的奖杯数没有加1啊”）：本生涯欧冠/欧联冠军同样归到现实同一座奖杯上，
  // 现实里没拿过就单放一座（欧冠用 ucl 造型、欧联用 euro 造型），放在联赛冠军之后。
  [["欧冠冠军", "uefa_champions_league", "欧冠", "ucl"], ["欧联冠军", "uefa_europa_league", "欧联杯", "euro"],
    ["足总杯冠军", "england_fa_cup", "足总杯", "cup"], ["国王杯冠军", "spain_copa_del_rey", "国王杯", "cup"], ["意大利杯冠军", "italy_coppa_italia", "意大利杯", "cup"],
    ["德国杯冠军", "germany_dfb_pokal", "德国杯", "cup"], ["法国杯冠军", "france_coupe_de_france", "法国杯", "cup"]].forEach(([title, id, name, kind]) => {
    const won = d.seasons.filter((s) => (s.trophies || []).includes(title));
    if (!won.length) return;
    const n = won.length, labels = won.map((s) => `本生涯第 ${s.season} 季`);
    const same = cups.find((c) => c.id === id);
    if (same) Object.assign(same, { count: same.count + n, careerN: n, careerSeasons: labels });
    else cups.push({ id, art: id, name, count: n, kind, careerN: n, careerSeasons: labels, seasons: [] });
  });
  hallData = { ...d, cups }; hallPick = -1;
  const total = cups.reduce((n, c) => n + c.count, 0);
  const shelf = cups.length ? cups.map((c, i) => `<button class="tro${c.careerN ? " car" : ""}" data-cup="${i}" title="${esc(c.name)}${c.last ? ` · 最近 ${esc(c.last)}` : ""}">${trophyArt(c.art || c.id, c.kind)}${c.careerN ? `<i class="rib">本生涯${c.careerN > 1 || c.count > c.careerN ? ` +${c.careerN}` : ""}</i>` : ""}<b class="num">${c.count}</b><small>${esc(c.name)}</small></button>`).join("")
    : `<div class="hall-empty">${trophySvg("league")}<span>${real ? "展柜还在等第一座主要奖杯" : "这支球队没有收录现实历史资料"}</span></div>`;
  const cab = d.cabinet.map((c) => `<span title="本生涯 · ${esc(c.name)}">${esc(c.name)} <b class="num">${c.count}</b></span>`).join("");
  return `${HALL_DEFS}<div class="view v-hall">
    <div class="card hall" style="--i:0"><div class="ch">荣誉展厅<span class="r">${real ? `${total} 座主要奖杯${real.founded ? ` · ${real.founded} 年建队` : ""}${real.stadium ? ` · ${esc(real.stadium)}` : ""}` : "本生涯"}</span></div>
      <div class="hall-room"><div class="hall-shelf">${shelf}</div></div>
      <div class="hall-detail">${trophyDetail(-1)}</div>
      <div class="hall-career"><i>本生涯</i>${cab}<button class="btn" data-hall-seasons>历届赛季 ›</button></div></div>
    <div class="card hall-trend" style="--i:1"><div class="ch">联赛名次走势<span class="r seg">${[[30, "近30季"], [0, "全部"]].map(([v, t]) => `<button data-trend="${v}" class="${hallRange === v ? "on" : ""}">${t}</button>`).join("")}</span></div>
      <div class="cb trend-box">${trendSvg(hallData)}</div>
      <div class="foot-note"><i class="lg-dot champ"></i>顶级联赛冠军 <i class="lg-dot car"></i>本生涯</div></div></div>`;
}

function hallSeasons() {
  const d = hallData; if (!d) return;
  sound("page");
  openLayer("历届赛季", "本生涯", `<div class="card"><div class="cb scroll"><table><thead><tr><th>赛季</th><th>联赛</th><th class="n">排名</th><th class="n">积分</th><th>冠军</th><th>荣誉</th></tr></thead><tbody>
    ${d.seasons.map((s) => `<tr><td>第 ${s.season} 季</td><td>${esc(s.league)}</td><td class="n">${s.rank ?? "进行中"}</td><td class="n">${s.points ?? "—"}</td><td>${esc(s.champion_name || "—")}</td><td>${esc(s.trophy || "—")}</td></tr>`).join("")}</tbody></table></div></div>`);
}

function drawTrend(root) {
  const box = $(".trend-box", root); if (!box || !hallData) return;
  const W = Math.max(200, box.clientWidth - 12), H = Math.max(120, box.clientHeight - 6);
  box.innerHTML = trendSvg(hallData, W, H);
}
// 展厅里的点击只换局部（详情条 / 走势图），不整页重画
function bindHall(root) {
  $$("[data-cup]", root).forEach((el) => el.addEventListener("click", (e) => {
    e.stopPropagation(); const i = +el.dataset.cup; hallPick = hallPick === i ? -1 : i; sound("cursor");
    $$("[data-cup]", root).forEach((b) => b.classList.toggle("on", +b.dataset.cup === hallPick));
    const box = $(".hall-detail", root); if (box) box.innerHTML = trophyDetail(hallPick);
  }));
  $$("[data-trend]", root).forEach((el) => el.addEventListener("click", (e) => {
    e.stopPropagation(); hallRange = +el.dataset.trend; sound("cursor");
    $$("[data-trend]", root).forEach((b) => b.classList.toggle("on", +b.dataset.trend === hallRange));
    drawTrend(root);
  }));
  if ($(".trend-box", root)) requestAnimationFrame(() => drawTrend(root));       // 按实际框大小重画（像素坐标，字不变形、不留白）
  $$("[data-hall-seasons]", root).forEach((el) => el.addEventListener("click", (e) => { e.stopPropagation(); hallSeasons(); }));
}
// ---- 欧冠 / 欧联赛事标志（UEFA 官网 dark 版 SVG，2026-11-17 用户指定，仅自用不分发）。由 outputs/runs/20261117-E336-uefa-logos/download/*.svg 原样内联，
// 不走 /img 文件（手机宿主对 .svg 的类型未验）。侧栏两个赛事按钮用它，68-europe.js 读 EU_LOGO。
const EU_LOGO = {
  ucl: "<svg width=\"32\" height=\"32\" viewBox=\"0 0 32 32\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\"> <path d=\"M25.1539 27.5825C24.9346 27.5825 24.7483 27.4137 24.7483 27.182C24.7483 26.9531 24.9346 26.784 25.1539 26.784C25.3713 26.784 25.5579 26.9531 25.5579 27.182C25.5579 27.4137 25.3713 27.5825 25.1539 27.5825ZM24.8286 27.182C24.8286 27.3745 24.9714 27.5161 25.1539 27.5161C25.3344 27.5161 25.4776 27.3745 25.4776 27.182C25.4776 26.9934 25.3344 26.8507 25.1539 26.8507C24.9714 26.8507 24.8286 26.9934 24.8286 27.182ZM25.0693 27.214V27.4137H25V26.9531H25.1753C25.284 26.9531 25.3377 26.9934 25.3377 27.084C25.3377 27.1664 25.2859 27.202 25.2187 27.2108L25.3488 27.4137H25.2712L25.1502 27.214H25.0693ZM25.0693 27.1545H25.1533C25.2122 27.1545 25.2653 27.1511 25.2653 27.0801C25.2653 27.0228 25.2134 27.0126 25.1644 27.0126H25.0693V27.1545ZM25.193 18.5927C25.1622 18.656 25.1013 18.6994 25.0314 18.7075C23.4399 18.8927 21.7485 18.6708 21.0966 18.5682C20.0081 17.4783 18.8297 16.266 17.961 15.2067C17.8718 15.098 17.8678 14.9429 17.9496 14.8285C19.1883 13.0979 20.3228 11.7242 20.8026 11.1803C22.1727 10.8809 23.5393 10.616 24.4619 10.5784C24.5316 10.5755 24.5981 10.6077 24.6387 10.6644C25.8283 12.3224 26.6791 13.911 26.952 14.4916C26.4058 15.9622 25.7488 17.4481 25.193 18.5927ZM23.6742 21.3982C22.7971 22.8701 22.1305 23.7577 21.917 24.0273C21.627 24.4375 20.888 25.5062 19.7401 26.5868C19.6667 26.6558 19.5712 26.6957 19.4706 26.7C18.033 26.76 16.6961 26.659 16.1756 26.5451C15.735 26.3626 14.7092 25.9002 13.4965 25.2282C13.3909 25.1698 13.3285 25.0555 13.3366 24.9351C13.3997 23.9931 13.6979 22.6513 13.9619 21.2325C14.6141 20.0846 15.2901 18.775 15.9913 17.6992C16.0652 17.586 16.2037 17.5334 16.3341 17.569C18.4336 18.1435 20.2554 18.5796 20.995 18.7464C22.0075 19.9233 22.989 20.7508 23.6493 21.2636C23.6903 21.2956 23.7009 21.3534 23.6742 21.3982ZM10.9721 23.4437C10.8657 23.5099 10.7301 23.5063 10.628 23.4339C9.71379 22.7851 8.62287 21.9567 7.71448 21.1057C7.17863 20.188 6.76519 19.0132 6.4768 18.013C6.45822 17.9485 6.47243 17.8789 6.51475 17.8269C7.53415 16.571 8.75778 15.5772 9.26912 15.1988C10.4231 15.6977 11.7476 16.1377 12.9061 16.5238C13.0246 16.5633 13.1082 16.6696 13.118 16.7941C13.2815 18.8599 13.659 20.5302 13.76 21.1685C13.3274 21.6318 12.197 22.6818 10.9721 23.4437ZM5.89427 15.3163C5.74313 14.341 5.64351 13.3171 5.63259 12.8481C5.60745 11.7651 5.77935 10.8062 5.97874 9.91806C6.01137 9.77286 6.08678 9.64092 6.19654 9.54006C6.77549 9.00858 7.82284 8.07068 8.48392 7.64584C9.10689 7.24551 10.8383 6.6853 11.5523 6.47732C11.6908 6.43704 11.8382 6.49871 11.9094 6.62409C11.9952 6.77507 12.0852 6.92527 12.1801 7.07298C12.7423 7.94999 13.3617 8.70521 13.6226 9.032C13.2768 10.4082 13.13 11.9511 13.0629 13.2526C13.0566 13.3747 12.9792 13.4817 12.8654 13.5262C11.0586 14.2324 9.69318 14.7849 9.23445 14.9971C7.99334 15.0496 6.81093 15.2615 6.01293 15.4014C5.95641 15.4112 5.90317 15.3728 5.89427 15.3163ZM15.2222 5.72554C17.0799 5.47962 18.7796 5.4434 19.4327 5.46151C20.6215 6.25374 21.7831 7.29906 22.7103 8.2902C22.7754 8.35984 22.7851 8.46445 22.7339 8.5447C22.072 9.58159 21.1099 10.5771 20.6872 11.0107C19.12 11.3824 17.4581 11.9236 16.1095 12.3672C15.9781 12.4103 15.834 12.3614 15.7557 12.2474C14.7323 10.7574 14.0818 9.48057 13.8267 9.00639C14.1035 7.7645 14.4906 6.65844 15.0011 5.86559C15.0506 5.78877 15.1315 5.7374 15.2222 5.72554ZM27.4106 18.0951C27.3773 18.1104 27.3392 18.087 27.3372 18.0503C27.2593 16.521 27.1189 15.0352 27.0455 14.4916C27.0513 13.1708 26.8327 11.8004 26.6149 10.7898C26.6071 10.7532 26.6391 10.7204 26.6758 10.7279C27.923 10.9832 28.3232 11.451 28.3232 11.451C27.663 9.96787 26.7118 8.85026 25.6778 8.00557C24.7939 6.151 23.7767 5.29351 23.7767 5.29351C23.859 5.70368 23.8021 6.16755 23.6563 6.64611C23.6471 6.67671 23.6124 6.69123 23.5838 6.67718C21.8896 5.84732 20.1401 5.46807 19.4633 5.3733C18.452 4.88085 17.3475 4.55499 16.4494 4.30799C16.4254 4.30143 16.419 4.27021 16.4382 4.25428C17.6304 3.26298 18.727 3.01082 18.727 3.01082C16.7856 2.93276 15.1146 3.28453 13.7175 3.82257C11.63 3.65488 10.3002 4.01852 10.3002 4.01852C10.3002 4.01852 10.8768 4.70972 11.1007 5.09444C11.1279 5.14112 11.1137 5.20046 11.0693 5.23121C9.75641 6.14304 8.8143 7.14464 8.44301 7.56152C8.0291 7.61773 7.31244 7.71688 6.68649 7.87145C6.66151 7.87754 6.64043 7.85256 6.65043 7.82867C7.27731 6.33352 7.96055 5.5057 7.96055 5.5057C7.96055 5.5057 3.93197 8.37077 3.16831 13.5192C3.16831 13.5192 3.49979 12.6065 4.62161 11.2233C4.63629 11.2051 4.66502 11.209 4.6747 11.2302C4.99243 11.9349 5.35576 12.5608 5.53844 12.8481C4.92155 13.8425 4.49561 14.9272 4.23346 15.8146C4.22425 15.8456 4.20099 15.8701 4.17085 15.8816C3.23779 16.2362 3 16.5747 3 16.5747C3.14505 17.0709 3.42984 17.5545 3.78989 18.0104C3.82111 18.0499 3.83704 18.0992 3.83485 18.1495C3.73571 20.3466 4.44362 21.7929 4.44362 21.7929C4.60335 21.0255 4.9164 20.2801 5.31173 19.5803C5.32734 19.5525 5.36435 19.5455 5.38948 19.5655C6.31021 20.2979 7.26404 20.938 7.64251 21.1654C7.83799 21.6647 8.39679 22.9601 9.14374 24.2892C9.15951 24.3171 9.14655 24.3526 9.11657 24.3636C8.22223 24.69 7.30447 24.8377 6.46322 24.6323C6.46322 24.6323 7.47778 25.8981 10.6077 26.4379C11.4761 27.4653 12.5328 28.3162 13.7667 28.6121C13.7667 28.6121 13.405 28.2138 13.3157 26.7299C13.3139 26.6999 13.3378 26.6743 13.3681 26.6747C14.1407 26.6865 15.1891 26.7032 16.1486 26.6335C16.4886 26.9021 17.2309 27.491 17.9547 27.8667C17.9906 27.8853 17.9928 27.9362 17.9582 27.9571C16.6858 28.7274 15.8393 28.7946 15.8393 28.7946C21.6027 28.9175 25.0631 25.1545 25.0631 25.1545C24.1138 25.7796 23.0175 26.1684 21.9263 26.4001C21.8895 26.4081 21.8573 26.3753 21.8648 26.3384C22.0676 25.357 22.0108 24.4081 21.9964 24.0735C23.3639 23.7343 24.5569 23.1225 25.4398 22.4974C25.4578 22.4847 25.4815 22.4846 25.4995 22.4972C25.8672 22.753 26.1818 23.0404 26.4958 23.5188C26.4958 23.5188 27.0936 22.6718 27.2995 20.7095C28.7799 18.7748 29 16.7945 29 16.7945C28.6286 17.3761 28.0676 17.7949 27.4106 18.0951Z\" fill=\"white\"/> </svg>",
  uel: "<svg width=\"32\" height=\"32\" viewBox=\"0 0 32 32\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\"> <g clip-path=\"url(#clip0_6027_4392)\"> <path d=\"M12.0662 26.496H19.9444L17.7984 19.8256L22.0862 4.12312L18.9704 2.15869L15.5815 21.4817L11.2616 4.18504L10.6241 6.26206L14.1756 20.0513L12.0662 26.496ZM11.6955 27.6288L10.9311 29.9641H21.0602L20.3088 27.6288H11.6955ZM17.6912 2L12.313 3.49273L15.4337 16.5519L17.6912 2Z\" fill=\"white\"/> <path d=\"M5.79162 21.5932V13.2612L9.95099 9.15466L9.21484 6.68181L3.5 12.324V22.5304L9.75172 28.7024L10.6053 26.3456L5.79162 21.5932Z\" fill=\"#FF6900\"/> <path d=\"M26.1706 21.5932V13.2612L22.0112 9.15466L22.7474 6.68181L28.4622 12.324V22.5304L22.2105 28.7024L21.3569 26.3456L26.1706 21.5932Z\" fill=\"#FF6900\"/> <path d=\"M26.9081 28.9674L26.6002 29.764L26.2924 28.9674H26.1034V29.9641H26.281V29.3663L26.5126 29.9641H26.688L26.9195 29.3663V29.9641H27.0971V28.9674H26.9081ZM25.1899 29.1247H25.5007V29.9641H25.676V29.1247H25.9868V28.9674H25.1899V29.1247Z\" fill=\"white\"/> </g> <defs> <clipPath id=\"clip0_6027_4392\"> <rect width=\"25\" height=\"28\" fill=\"white\" transform=\"translate(3.5 2)\"/> </clipPath> </defs> </svg>",
};
// ---- 赛季 · 联赛（2026-11-15 用户：“基本赛季模拟，同时模拟4大联赛，我选了英超，还可以看到西甲”）
// 英超（本联赛）与西甲 / 意甲 / 法甲并排看：积分榜、每轮赛果、射手/助攻榜、历届冠军。其他联赛由宿主按生涯日期模拟（iml_leagues），这里只读。
let lgpSel = 0, lgpRound = null, lgpBoard = "goal";
document.addEventListener("click", (event) => {
  const t = event.target.closest("[data-lgp]");
  if (!t || cur.sec !== "season" || SECTIONS.season.tabs[cur.tab][1] !== viewLeagues) return;
  const k = t.dataset.lgp, v = t.dataset.v;
  if (k === "league") { lgpSel = Number(v); lgpRound = null; }
  else if (k === "round") lgpRound = Number(v);
  else if (k === "board") lgpBoard = v;
  sound("cursor"); draw();
});
const lgpDate = (iso) => { const m = /^\d{4}-(\d\d)-(\d\d)/.exec(iso || ""); return m ? `${+m[1]} 月 ${+m[2]} 日` : ""; };
async function viewLeagues(name) {
  const key = lgpSel ? `league_${lgpSel}` : "leagues";
  delete BIZ[key]; // 每次进入重读：继续推进后，其他联赛的赛果才会更新
  const d = await biz(key);
  if (!d) return viewPlan("season", name);
  if (d.error) return `<div class="view"><div class="card"><div class="empty-note">读取失败<br><small>${esc(d.error)}</small></div></div></div>`;
  lgpSel = d.id;
  for (const [k, v] of Object.entries(d.teams || {})) if (!S.teams[k]) S.teams[k] = v; // 其他联赛的球队名与颜色（不覆盖本联赛已有的）
  const li = d.league;
  // E323：顶级联赛与次级联赛分两组（level 1 / 2；德甲没有次级联赛，算顶级），组前一个小标签
  const tabBtn = (t) => `<button class="lgp-tab${t.id === d.id ? " on" : ""}" data-lgp="league" data-v="${t.id}" aria-pressed="${t.id === d.id}">${t.logo ? `<img class="lgp-logo" src="/img/comp/L${t.id}.png" alt="">` : ""}<span><b>${esc(t.name)}${t.own ? "<em>我的联赛</em>" : ""}</b><small>${t.complete ? `已结束 · ${esc(tname(t.champion))} 夺冠` : t.round ? `第 ${t.round} / ${t.total} 轮 · ${esc(tname(t.leader))} 领跑` : "未开赛"}</small></span></button>`;
  const lv2 = d.tabs.filter((t) => t.level === 2), lv1 = d.tabs.filter((t) => t.level !== 2);
  const tabs = lv2.length ? `<span class="lgp-grp">顶级</span>${lv1.map(tabBtn).join("")}<span class="lgp-grp">次级</span>${lv2.map(tabBtn).join("")}` : d.tabs.map(tabBtn).join("");
  // 积分榜
  // 2026-11-15 用户“别的联赛的球队资料点不开”：其他联赛的积分榜行也能点开球队资料（/api/team 对其他联赛的球队读它那个联赛的世界）
  const rows = d.table.map((x) => `<tr class="go-row ${d.own && x.team === d.user_team ? "me" : ""}${x.zone ? ` z-${x.zone}` : ""}" data-team="${x.team}"><td class="muted">${x.position}</td><td class="name"><span class="tn">${crest(x.team, "sm")}<span style="font-weight:${d.own && x.team === d.user_team ? 800 : 500}">${esc(tname(x.team))}</span></span></td><td class="n">${x.played}</td><td class="n">${x.won}</td><td class="n">${x.drawn}</td><td class="n">${x.lost}</td><td class="n">${x.gd > 0 ? "+" : ""}${x.gd}</td><td class="n"><span class="num">${x.points}</span></td></tr>`).join("");
  const table = `<div class="card" style="--i:0"><div class="ch">${esc(d.name)} 积分榜<span class="r">第 ${esc(d.season)} 赛季</span></div><div class="cb scroll" style="padding-top:0"><table><thead><tr><th>#</th><th>球队</th><th class="n">赛</th><th class="n">胜</th><th class="n">平</th><th class="n">负</th><th class="n">净</th><th class="n">分</th></tr></thead><tbody>${rows}</tbody></table>${zoneKey(d.zones)}${d.note ? `<div class="foot-note">${esc(d.note)}</div>` : ""}</div></div>`;
  // 每轮赛果（可翻页；最后一页是下一轮的对阵）
  const byRound = new Map(d.rounds.map((r) => [r.round, r]));
  if (d.next) byRound.set(d.next.round, d.next);
  const last = d.next ? d.next.round : d.rounds.length ? d.rounds[0].round : 0;
  if (lgpRound == null || !byRound.has(lgpRound)) lgpRound = d.rounds.length ? d.rounds[0].round : last;
  const rd = byRound.get(lgpRound);
  const fx = rd ? rd.fixtures.map((f) => `<div class="mrow${f.mine ? " mine" : ""}"${d.own && f.hg != null ? ` data-fx="${f.id}" data-sound="page"` : ""}${d.own ? "" : ` style="cursor:default"`}><span>${esc(tname(f.home))}</span>${crest(f.home, "sm")}<span class="sc">${f.hg == null ? "vs" : `${f.hg} - ${f.ag}`}</span>${crest(f.away, "sm")}<span>${esc(tname(f.away))}</span></div>`).join("") : "";
  const results = `<div class="card" style="--i:1"><div class="ch lgp-nav"><button class="cal-nav" data-lgp="round" data-v="${lgpRound - 1}" ${lgpRound > 1 ? "" : "disabled"} aria-label="上一轮">‹</button><b>${rd ? `第 ${rd.round} 轮` : "赛果"}</b><button class="cal-nav" data-lgp="round" data-v="${lgpRound + 1}" ${lgpRound < last ? "" : "disabled"} aria-label="下一轮">›</button><span class="r">${rd ? esc(lgpDate(rd.date)) : ""}${rd && !rd.fixtures.some((f) => f.hg != null) ? " · 尚未开赛" : ""}</span></div><div class="cb scroll">${fx || `<div class="empty-note">还没有赛果<br><small>点击继续推进生涯后，随日期开赛</small></div>`}</div></div>`;
  // 射手 / 助攻 / 历届冠军
  // 2026-11-15 用户：“联赛射手榜头像点不进去、希望有头像并能点进去”——整行可点（我队球员→详情，其他队→球探报告），hint 带上榜里的数
  const lead = (list, unit) => list.length ? `<table class="lgp-lead"><tbody>${list.map((r) => `<tr class="${r.pid ? "go-row " : ""}${r.mine ? "me" : ""}"${pgo(r, r.team, unit === "球" ? "g" : "a", r.n)}><td class="rk">${r.rank}</td><td class="name"><span class="tn">${crest(r.team, "sm")}${pface(r)}<span><b>${esc(r.name)}</b><small>${esc(tname(r.team))}</small></span></span></td><td class="n"><span class="num">${r.n}</span><small>${unit}</small></td></tr>`).join("")}</tbody></table>` : `<div class="empty-note">还没有${unit === "球" ? "进球" : "助攻"}记录</div>`;
  const hist = d.history.length ? d.history.map((h) => `<div class="lgp-h"><i>第 ${h.season} 赛季</i>${crest(h.champion, "sm")}<span><b>${esc(tname(h.champion))}</b><small>${h.points != null ? `${h.points} 分` : ""}${h.runner_up != null ? ` · 亚军 ${esc(tname(h.runner_up))}` : ""}${h.scorer ? ` · 射手王 ${esc(h.scorer.name)} ${h.scorer.n} 球` : ""}</small></span></div>`).join("") : `<div class="empty-note">还没有完整的赛季<br><small>赛季结束后这里记录每届冠军与射手王</small></div>`;
  const mv = (d.moves || []).length ? d.moves.map((m) => `<div class="lgp-m k-${m.kind}"><small>${/^\d{4}-/.test(m.when) ? esc(lgpDate(m.when)) : esc(m.when)}</small><span>${esc(m.text)}</span></div>`).join("") : `<div class="empty-note">还没有转会动态<br><small>转会窗（7～8 月、1 月）里各队会互相买人，赛季末有退役与青训</small></div>`;
  const board = lgpBoard === "assist" ? lead(d.assisters, "次") : lgpBoard === "hist" ? hist : lgpBoard === "moves" ? mv : lead(d.scorers, "球");
  const side = `<div class="card" style="--i:2"><div class="ch lgp-seg">${[["goal", "射手"], ["assist", "助攻"], ["hist", "冠军"], ["moves", "转会"]].map(([k, t]) => `<button class="${lgpBoard === k ? "on" : ""}" data-lgp="board" data-v="${k}">${t}</button>`).join("")}</div><div class="cb scroll">${board}</div></div>`;
  return `<div class="view v-lgp"><div class="lgp-tabs" role="tablist">${tabs}</div>${table}${results}${side}</div>`;
}
// ---- 赛季 · 欧战（E336，2026-11-17 用户：“先做欧战引擎”；同日“做成专门的欧冠主题……就弄个抽奖动画和联赛阶段UI和淘汰赛阶段UI”）
// 页签留在“赛季 · 欧战”，整块换成星空主题（欧冠深蓝 / 欧联橙黑）。左侧竖向主题侧栏（2026-11-17 用户“把上方的顶栏放到侧栏”，手机横屏高度更紧）：
// 欧冠/欧联两个奖杯按钮（即赛事切换）、联赛阶段 / 淘汰赛 / 附加赛、底部重看抽签。对阵树各场之间画连线（euLines，按实际位置量）。
// 联赛阶段：36 队积分榜（1-8 直通 16 强、9-24 附加赛、25-36 出局）＋ 8 个比赛日的赛果。淘汰赛：左右对称的对阵树（16 强→决赛，中间奖杯），
// 附加赛单独一屏；点格子看两回合、加时、点球。抽签动画：我队所在赛事每个抽签节点（联赛阶段 8 个对手、附加赛、16 强）第一次打开时自动播放一次，可重看；
// 抽签结果早已由宿主算好，动画只负责“演”出来。数据来自宿主 GET /api/europe（iml_europe）。下一场欧战比赛的模拟仍走顶栏按钮。
// 素材（用户 AI 生成，放 app/img/eu/）：<赛事>-bg.jpg 背景、<赛事>-emblem.png 徽章、<赛事>-trophy.png 奖杯；缺图时用 CSS 星空与符号兜底（onerror 移除）。
let euSel = null, euMD = null, euMode = null, euLast = null, euScrollKey = "";     // euMode: league | ko（对阵树）| po（附加赛）
const euTimers = [];
document.addEventListener("click", (event) => {
  const t = event.target.closest("[data-eu]");
  if (!t || cur.sec !== "season" || SECTIONS.season.tabs[cur.tab][1] !== viewEurope) return;
  const k = t.dataset.eu, v = t.dataset.v;
  if (k === "comp") { euSel = v; euMD = null; euMode = null; }
  else if (k === "md") euMD = Number(v);
  else if (k === "mode") euMode = v;
  else if (k === "tie") { sound("page"); return euTiePop(v); }
  else if (k === "draw") { sound("page"); return euDraw(); }
  else if (k === "sim") { sound("page"); return openEuroSim(); }
  sound("cursor"); draw();
});
const EU_THEME = { ucl: { cls: "eu-ucl", title: "欧洲冠军杯", en: "CHAMPIONS CUP", glyph: "★" }, uel: { cls: "eu-uel", title: "欧洲联盟杯", en: "EUROPA CUP", glyph: "◆" } };
// 奖杯图：沿用荣誉页已随包的 app/img/trophy（E307 奖杯展览厅素材，用户 2026-11-17“我们不是有欧冠和欧联的奖杯素材了吗”）；头部两个按钮与对阵树中间都用它
const EU_TROPHY = { ucl: "/img/trophy/uefa_champions_league.png", uel: "/img/trophy/uefa_europa_league.png" };
// E487 国内杯（足总杯 / 国王杯 / 意大利杯 / 德国杯 / 法国杯，宿主 iml_dcup）：同一页的第三个赛事按钮，只有淘汰赛、每轮一场；
// 赛事对象带 dom:true、first（首轮：r32 或 r16）、trophy（荣誉页同一张奖杯图）。没有联赛阶段和附加赛，多一屏 32 强
const euTheme = (c) => (c.dom ? { cls: "eu-dom" } : EU_THEME[c.id]);
const DOM_TROPHY = { fac: "england_fa_cup", cdr: "spain_copa_del_rey", cit: "italy_coppa_italia", dfb: "germany_dfb_pokal", cdf: "france_coupe_de_france" };
const euCup = (id) => EU_TROPHY[id] || `/img/trophy/${DOM_TROPHY[id]}.png`;
const euMark = (id) => EU_LOGO[id] || (DOM_TROPHY[id] ? `<img class="eu-dmark" src="${euCup(id)}" alt="">` : "");
const EU_ZONE ={ r16: "直通 16 强", po: "淘汰附加赛", out: "出局" };
const EU_STAGE = { league: "联赛阶段", po: "淘汰附加赛", r32: "32 强", r16: "16 强", qf: "8 强", sf: "半决赛", final: "决赛" };
const EU_REACH = { champion: "冠军", final: "决赛", sf: "半决赛", qf: "8 强", r16: "16 强", po: "附加赛", league: "联赛阶段" };
const EU_R16 = [1, 8, 4, 5, 2, 7, 3, 6];        // 与 iml_europe.R16_ORDER 一致：第 n 场 16 强的种子；第 n 场 8 强＝16 强第 2n-1 与 2n 场胜者
// 已放进 app/img/eu/ 的素材（预览服务器与宿主对缺失图片会回占位图而不是 404，onerror 靠不住，所以只引用登记过的文件）。到图后在这里加名字，如 "ucl-bg"
const EU_ART = new Set(["ucl-bg", "uel-bg"]);     // 2026-11-17 用户 AI 生成：ucl-bg 深蓝夜空＋顶部灯光、uel-bg 橙黑火星＋顶部暖光，均居中裁成 1732×800
const euImg = (c, kind, ext = "png") => (EU_ART.has(`${c}-${kind}`) ? `<img class="eu-${kind}-img" src="/img/eu/${c}-${kind}.${ext}" alt="" onerror="this.remove()">` : "");
function euScore(m) { return m.hg == null ? "vs" : `${m.hg} - ${m.ag}`; }
function euRow(m) {
  const tag = m.mine && m.src === "sim" ? "模拟" : m.mine && m.src === "auto" ? "自动模拟" : "";
  return `<div class="mrow${m.mine ? " mine" : ""}" style="cursor:default"${tag ? ` title="${tag}"` : ""}><span>${esc(tname(m.home))}</span>${crest(m.home, "sm")}<span class="sc">${euScore(m)}</span>${crest(m.away, "sm")}<span>${esc(tname(m.away))}</span></div>`
    + (m.mine && m.scorers && m.scorers.length ? `<div class="eu-goals">${m.scorers.map((g) => `⚽ ${esc(g.name || "")}${g.assist ? `<small>（${esc(g.assist)}）</small>` : ""}`).join("　")}</div>` : "");
}
// 一组对决的完整详情（弹窗用）
function euTie(t) {
  const legs = t.legs.map((l, i) => `<div class="eu-leg"><small>${t.legs.length > 1 ? (i ? "次回合" : "首回合") : EU_STAGE[String(t.id).split("-")[1]] || "决赛"} · ${esc(lgpDate(l.date))}${l.neutral ? " · 中立场" : ""}</small>${euRow(l)}</div>`).join("");
  // et / pens 与 agg 同为 [a 方, b 方]；单场决赛也要写出加时比分
  const extra = [t.et ? `加时 ${esc(tname(t.a))} ${t.et[0]}-${t.et[1]} ${esc(tname(t.b))}` : "", t.pens ? `点球 ${t.pens[0]}-${t.pens[1]}` : ""].filter(Boolean).join(" · ");
  const agg = t.agg && t.legs.length > 1 ? `<div class="eu-agg">总比分 ${esc(tname(t.a))} <b>${t.agg[0]} - ${t.agg[1]}</b> ${esc(tname(t.b))}${extra ? ` · ${extra}` : ""}</div>` : extra ? `<div class="eu-agg">${extra}</div>` : "";
  const win = t.winner ? `<div class="eu-win">${crest(t.winner, "sm")}<b>${esc(tname(t.winner))}</b> ${String(t.id).includes("-final-") ? "夺冠" : "晋级"}</div>` : "";
  return `<div class="eu-tie${t.mine ? " mine" : ""}">${legs}${agg}${win}</div>`;
}
const euRound = (c, st) => (c.ko.find((r) => r.stage === st) || {}).ties || [];
function euFindTie(c, id) { for (const r of c.ko) for (const t of r.ties) if (t.id === id) return [r, t]; return []; }

async function viewEurope(name) {
  let d = null;
  try { d = await api("/api/europe"); } catch (e) { d = null; }
  if (!d) return viewPlan("season", name);
  if (d.error) return `<div class="view"><div class="card"><div class="empty-note">欧战读取失败<br><small>${esc(d.error)}</small></div></div></div>`;
  for (const [k, v] of Object.entries(d.teams || {})) if (!S.teams[k]) S.teams[k] = v;
  euLast = d;
  if (!euSel || !d.comps.some((c) => c.id === euSel)) euSel = (d.next && d.next.comp) || d.own || d.own_dom || "ucl";
  const c = d.comps.find((x) => x.id === euSel), th = euTheme(c);
  const hasPO = euRound(c, "po").length > 0;
  if (!euMode || (euMode === "po" && !hasPO)) euMode = ["league", "po", "r32"].includes(c.stage) ? c.stage : "ko";
  const plan = euDrawPlan(d, c);       // 当前查看赛事最近一次抽签（整届：36 队 / 全部对阵）；欧冠欧联都能重看，自动播放只限我队所在赛事
  const body = euMode === "league" ? euLeague(d, c) : euKO(d, c);
  // 侧栏：奖杯按钮（2026-11-17 用户：“左上角放两个按钮，一个欧冠奖杯一个欧联奖杯”，同日又改到侧栏）＋ 页面切换 ＋ 重看抽签
  const cups = d.comps.map((x) => `<button class="eu-cupbtn ${euTheme(x).cls}${x.id === c.id ? " on" : ""}" data-eu="comp" data-v="${x.id}" aria-pressed="${x.id === c.id}" aria-label="${esc(x.name)}" title="${esc(x.name)}">`
    + `${euMark(x.id)}${d.own === x.id || d.own_dom === x.id ? "<i></i>" : ""}</button>`).join("");     // 2026-11-17 用户：侧栏改用 UEFA 赛事标志（67-eu-logos.js）；同日又要求侧栏去掉全部文字，名字只留在 aria-label / title
  const items = c.dom ? [...(c.first === "r32" ? [["r32", "32 强", EU_ICON.league]] : []), ["ko", "淘汰赛", EU_ICON.ko]] : [["league", "联赛阶段", EU_ICON.league], ["ko", "淘汰赛", EU_ICON.ko], ...(hasPO ? [["po", "附加赛", EU_ICON.po]] : [])];
  const rail = `<nav class="eu-rail"><div class="eu-cups">${cups}</div><i class="eu-rl"></i>`
    + items.map(([k, t, ic]) => `<button class="eu-ri${euMode === k ? " on" : ""}" data-eu="mode" data-v="${k}" aria-pressed="${euMode === k}" aria-label="${t}" title="${t}">${ic}</button>`).join("")
    + (plan ? `<button class="eu-ri eu-rdraw" data-eu="draw" aria-label="重看抽签" title="重看抽签">${EU_ICON.draw}</button>` : "") + `</nav>`;
  if (euMode === "ko") euTimers.push(setTimeout(euLines, 0));
  // 进联赛阶段页（或换赛事）时把积分榜滚到我队那一行；之后点比赛日不再跳
  const sk = `${c.id}:${euMode}`;
  if (euMode === "league" && euScrollKey !== sk) euTimers.push(setTimeout(() => {
    const box = $(".v-eu .eu-tbl .eu-scroll"), row = box && box.querySelector("tr.me");
    if (row) box.scrollTop = Math.max(0, row.offsetTop - box.clientHeight / 2);
  }, 0));
  euScrollKey = sk;
  // 我队所在赛事：这个抽签节点第一次看到时自动播放
  if (plan && (d.own === c.id || d.own_dom === c.id) && !euSeen(plan.key)) euTimers.push(setTimeout(() => { if (!$("#eu-draw") && cur.sec === "season" && SECTIONS.season.tabs[cur.tab][1] === viewEurope) euDraw(); }, 350));
  return `<div class="view v-eu ${th.cls}">${euImg(c.id, "bg", "jpg")}<div class="eu-stars"></div>${rail}<div class="eu-body">${body}</div></div>`;
}

// ---- 联赛阶段：积分榜 + 比赛日
function euLeague(d, c) {
  const rows = c.table.map((x) => `<tr class="go-row eu-z-${x.zone}${x.team === d.team ? " me" : ""}" data-team="${x.team}"><td class="muted">${x.position}</td><td class="name"><span class="tn">${crest(x.team, "sm")}<span>${esc(tname(x.team))}</span>${x.origin ? `<small class="eu-org">${esc(x.origin)}</small>` : ""}</span></td><td class="n">${x.played}</td><td class="n hx">${x.won}</td><td class="n hx">${x.drawn}</td><td class="n hx">${x.lost}</td><td class="n">${x.gd > 0 ? "+" : ""}${x.gd}</td><td class="n"><b>${x.points}</b></td></tr>`).join("");
  const key = `<div class="eu-key">${Object.entries(EU_ZONE).map(([k, v]) => `<span class="eu-z-${k}"><i></i>${v}</span>`).join("")}${d.basis === "strength" ? `<span class="r">首个赛季按实力定资格</span>` : ""}</div>`;
  const mds = c.matchdays, firstOpen = mds.find((m) => m.matches.some((x) => x.hg == null));
  if (euMD == null || !mds[euMD - 1]) euMD = firstOpen ? Math.max(1, firstOpen.md - (firstOpen.matches.some((x) => x.hg != null) ? 0 : 1)) : mds.length;
  const md = mds[euMD - 1], list = [...md.matches.filter((m) => m.mine), ...md.matches.filter((m) => !m.mine)];
  const dots = mds.map((m) => `<button class="${m.md === euMD ? "on" : ""}${m.matches.some((x) => x.mine) ? " me" : ""}${m.matches.every((x) => x.hg != null) ? " done" : ""}" data-eu="md" data-v="${m.md}">${m.md}</button>`).join("");
  return `<div class="eu-glass eu-tbl"><div class="eu-gh">联赛阶段积分榜<span class="r">${esc(c.stage === "league" ? `${firstOpen ? `第 ${firstOpen.md} 比赛日前` : ""}` : "已结束")}</span></div>`
    + `<div class="eu-scroll"><table><thead><tr><th>#</th><th>球队</th><th class="n">赛</th><th class="n hx">胜</th><th class="n hx">平</th><th class="n hx">负</th><th class="n">净</th><th class="n">分</th></tr></thead><tbody>${rows}</tbody></table></div>${key}</div>`
    + `<div class="eu-glass eu-mds"><div class="eu-gh">第 ${euMD} 比赛日<span class="r">${esc(lgpDate(md.date))}</span></div><div class="eu-dots">${dots}</div><div class="eu-scroll">${list.map(euRow).join("")}</div></div>`;
}

// ---- 淘汰赛：对阵树 / 附加赛
const euWinOf = (s) => (s.tie && s.tie.winner) || "待定";
function euSlot(x) { return typeof x === "number" ? `${crest(x, "sm")}<span class="nm">${esc(tname(x))}</span>` : `<i class="eu-q">?</i><span class="nm tbd">${esc(x || "待定")}</span>`; }
// crestOnly：对阵树里只放队徽（放大）＋比分，不写队名（2026-11-17 用户“淘汰赛可以不显示球队名字 就放队徽 可以放大点”）；附加赛一屏仍写名字
function euBox(s, crestOnly = false) {
  const t = s.tie, own = euLast.team;
  const sc = (i) => (t && t.agg ? t.agg[i] : "");
  const res = (x) => (t && t.winner ? (t.winner === x ? " w" : " l") : "");
  const how = t && t.winner ? (t.pens ? "点" : t.et ? "加" : "") : "";
  const slot = (x) => (!crestOnly ? euSlot(x) : typeof x === "number" ? crest(x) : `<i class="eu-q">?</i>${x && x !== "待定" ? `<small class="tbd">${esc(x)}</small>` : ""}`);
  const side = (x, i) => `<div class="${res(x).trim()}">${slot(x)}<b>${sc(i)}${how && t.winner === x ? `<em>${how}</em>` : ""}</b></div>`;
  const mine = (t && t.mine) || s.a === own || s.b === own;
  const label = [s.a, s.b].map((x) => (typeof x === "number" ? tname(x) : x || "待定")).join(" 对 ");
  return `<div class="eu-box${crestOnly ? " co" : ""}${mine ? " me" : ""}${t ? " tap" : ""}" aria-label="${esc(label)}"${s.k ? ` data-k="${s.k}"` : ""}${t ? ` data-eu="tie" data-v="${t.id}"` : ""}>${side(s.a, 0)}${side(s.b, 1)}</div>`;
}
function euKO(d, c) {
  const po = euRound(c, "po");
  if (euMode === "po" && po.length) {
    return `<div class="eu-glass eu-po"><div class="eu-gh">淘汰附加赛<span class="r">联赛阶段 9–24 名两回合，胜者进 16 强</span></div><div class="eu-pog">${po.map((t) => euBox({ tie: t, a: t.a, b: t.b })).join("")}</div></div>`;
  }
  if (euMode === "r32") {
    return `<div class="eu-glass eu-po"><div class="eu-gh">32 强<span class="r">${esc(lgpDate(euRound(c, "r32")[0].legs[0].date))} · 单场淘汰</span></div><div class="eu-pog r32">${euRound(c, "r32").map((t) => euBox({ tie: t, a: t.a, b: t.b })).join("")}</div></div>`;
  }
  const done = c.stage !== "league", seed = (p) => (done ? (c.table.find((r) => r.position === p) || {}).team : null) || `第 ${p} 名`;
  const r16t = euRound(c, "r16");
  const r32t = euRound(c, "r32");
  const r16 = c.dom ? Array.from({ length: 8 }, (_, i) => (r16t[i] ? { tie: r16t[i], a: r16t[i].a, b: r16t[i].b } : { a: euWinOf({ tie: r32t[2 * i] }), b: euWinOf({ tie: r32t[2 * i + 1] }) })) : EU_R16.map((p, i) => (r16t[i] ? { tie: r16t[i], a: r16t[i].a, b: r16t[i].b } : { a: "附加赛胜者", b: seed(p) }));
  const up = (prev, ties, n) => Array.from({ length: n }, (_, i) => (ties[i] ? { tie: ties[i], a: ties[i].a, b: ties[i].b } : { a: euWinOf(prev[2 * i]), b: euWinOf(prev[2 * i + 1]) }));
  const qf = up(r16, euRound(c, "qf"), 4), sf = up(qf, euRound(c, "sf"), 2), fin = up(sf, euRound(c, "final"), 1);
  [["r16", r16], ["qf", qf], ["sf", sf], ["final", fin]].forEach(([st, arr]) => arr.forEach((s, i) => { s.k = `${st}-${i}`; }));     // 连线用的位置键
  const col = (arr, st) => `<div class="eu-col"><div class="eu-ct">${EU_STAGE[st]}</div><div class="eu-cb">${arr.map((s) => euBox(s, true)).join("")}</div></div>`;
  const fl = fin[0].tie && fin[0].tie.legs[0];
  const mid = `<div class="eu-col eu-mid"><div class="eu-ct">决赛${fl ? ` · ${esc(lgpDate(fl.date))}` : ""}</div><div class="eu-cb">`
    // 冠军：队徽放在奖杯上方、金色光晕，不写字（2026-11-17 用户“夺冠的时候把logo放在上边吧 不要字”）；名字留在 title / aria-label
    + (c.champion ? `<div class="eu-champ-crest" title="${esc(tname(c.champion))} 夺冠" aria-label="${esc(tname(c.champion))} 夺冠">${crest(c.champion)}</div>` : "")
    + `<div class="eu-cup"><img src="${euCup(c.id)}" alt=""></div>${euBox(fin[0], true)}</div></div>`;
  const note = c.stage === "league" ? `<div class="eu-note">联赛阶段踢完后抽签：前 8 名等在 16 强，9–24 名先踢附加赛</div>` : "";
  return `<div class="eu-glass eu-br">${note}<div class="eu-tree">${col(r16.slice(0, 4), "r16")}${col(qf.slice(0, 2), "qf")}${col(sf.slice(0, 1), "sf")}${mid}${col(sf.slice(1), "sf")}${col(qf.slice(2), "qf")}${col(r16.slice(4), "r16")}</div></div>`;
}
// 对阵树连线：按各格子的实际位置画折线（16 强第 i 场 → 8 强第 i/2 场 → 半决赛 → 决赛），我队走过的路高亮；尺寸变了重画
function euLines() {
  const tree = $(".v-eu .eu-tree"); if (!tree) return;
  const R = tree.getBoundingClientRect(), get = (k) => tree.querySelector(`[data-k="${k}"]`);
  const paths = { base: [], me: [] };
  const link = (fk, tk, left) => {
    const f = get(fk), t = get(tk); if (!f || !t) return;
    const a = f.getBoundingClientRect(), b = t.getBoundingClientRect();
    const x1 = (left ? a.right : a.left) - R.left, y1 = a.top + a.height / 2 - R.top;
    const x2 = (left ? b.left : b.right) - R.left, y2 = b.top + b.height / 2 - R.top, xm = (x1 + x2) / 2;
    paths[f.classList.contains("me") && t.classList.contains("me") ? "me" : "base"].push(`M${x1.toFixed(1)} ${y1.toFixed(1)}H${xm.toFixed(1)}V${y2.toFixed(1)}H${x2.toFixed(1)}`);
  };
  for (let i = 0; i < 8; i++) link(`r16-${i}`, `qf-${i >> 1}`, i < 4);
  for (let i = 0; i < 4; i++) link(`qf-${i}`, `sf-${i >> 1}`, i < 2);
  for (let i = 0; i < 2; i++) link(`sf-${i}`, "final-0", i < 1);
  const old = tree.querySelector(".eu-lines"); if (old) old.remove();
  tree.insertAdjacentHTML("afterbegin", `<svg class="eu-lines" width="${R.width}" height="${R.height}" aria-hidden="true"><path class="b" d="${paths.base.join("")}"/><path class="m" d="${paths.me.join("")}"/></svg>`);
}
window.addEventListener("resize", () => { if ($(".v-eu .eu-tree")) euLines(); });
// 侧栏图标（无文字，2026-11-17 用户“侧栏的字全部去掉，图标换成更加直观好看的”）：
// 联赛阶段＝带名次圆点、长短递减的排行条；淘汰赛＝两路对阵汇入奖杯；附加赛＝两面盾牌对峙；重看抽签＝装着球的抽签碗
const EU_ICON = {
  league: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="4.5" cy="6" r="1.7" fill="currentColor" stroke="none"/><path d="M9 6h11"/><circle cx="4.5" cy="12" r="1.7" fill="currentColor" stroke="none"/><path d="M9 12h8"/><circle cx="4.5" cy="18" r="1.7" fill="currentColor" stroke="none" opacity=".5"/><path d="M9 18h5" opacity=".5"/></svg>',
  ko: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4h5v5.5h4.5M2 15h5V9.5" opacity=".75"/><path d="M12.5 4.5h8v4a4 4 0 0 1-8 0z" fill="currentColor" fill-opacity=".3"/><path d="M12.5 5.5H11a1.6 1.6 0 0 0 0 3.2h1.6M20.5 5.5H22a1.6 1.6 0 0 1 0 3.2h-1.6M16.5 12.5v3.5M13.5 19h6l-.8-3h-4.4z"/></svg>',
  po: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M2.5 5.5 7 4l4.5 1.5V10c0 3.2-2 5.4-4.5 6.5C4.5 15.4 2.5 13.2 2.5 10z" fill="currentColor" fill-opacity=".3"/><path d="M12.5 9 17 7.5 21.5 9v4.5c0 3.2-2 5.4-4.5 6.5-2.5-1.1-4.5-3.3-4.5-6.5z"/></svg>',
  draw: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><circle cx="8.8" cy="8" r="2.5"/><circle cx="15" cy="7.4" r="2.5" fill="currentColor" fill-opacity=".35"/><circle cx="12.2" cy="3.6" r="1.9"/><path d="M3 11h18l-1.7 7.4a2.4 2.4 0 0 1-2.3 1.8H7a2.4 2.4 0 0 1-2.3-1.8z" fill="currentColor" fill-opacity=".2"/></svg>',
};
function euTiePop(id) {
  const c = euLast && euLast.comps.find((x) => x.id === euSel), [r, t] = c ? euFindTie(c, id) : [];
  if (!t || $("#eu-pop")) return;
  const el = document.createElement("div"); el.id = "eu-pop"; el.className = "dlg-back";
  el.innerHTML = `<div class="dlg eu-pop ${euTheme(c).cls}" role="dialog" aria-modal="true"><b class="dlg-t">${esc(c.name)} · ${esc(r.name)}</b>${euTie(t)}<div class="dlg-b"><button id="eu-pop-x" class="pri">关闭</button></div></div>`;
  document.body.appendChild(el);
  const close = () => { document.removeEventListener("keydown", onKey); el.remove(); };
  const onKey = (ev) => { if (ev.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  el.addEventListener("click", (ev) => { if (ev.target === el || ev.target.id === "eu-pop-x") { sound("back"); close(); } });
}

// ---- 抽签动画
const euSeen = (k) => { try { return localStorage.getItem("eu-draw:" + k) === "1"; } catch (e) { return true; } };
// 整届抽签（2026-11-17 用户：“这个抽签难道只做我们自己组的吗……就像真实电视转播”→“36队全抽”）。结果早已由宿主算好，这里只“演”：
// 联赛阶段＝按第 1～4 档逐个抽出 36 队，每抽出一队揭晓它的 8 个对手（4 档 × 主/客），抽到我队停顿高亮，抽完是 36 队对手总表；
// 附加赛 / 16 强＝8 组对阵逐组抽（先抽出一队，再抽出对手）。最近一次抽签：16 强 > 附加赛 > 联赛阶段。顺序按赛季+赛事定种子，重看一样。
function euRng(key) { let h = 2166136261; for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return () => { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function euShuffle(a, rnd) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function euDrawPlan(d, c) {
  c = c || (d && d.comps.find((x) => x.id === d.own)); if (!c) return null;
  const me = d.team, key = (st) => `${d.season}:${c.id}:${st}`;
  for (const st of c.dom ? [c.first] : ["r16", "po"]) {
    const ties = euRound(c, st);
    if (ties.length) return { key: key(st), comp: c, stage: st, me, ties: euShuffle(ties, euRng(key(st))) };
  }
  if (!c.pots || !c.matchdays.some((md) => md.matches.length)) return null;
  const potOf = {}; c.pots.forEach((p, i) => p.forEach((t) => { potOf[t] = i; }));
  const slots = {};       // 队 → 8 格：第 k 档主场在 2k、客场在 2k+1（同档同主客重复时放到空格）
  const put = (t, o, home) => {
    const s = slots[t] || (slots[t] = Array(8).fill(null)), base = (potOf[o] || 0) * 2, want = base + (home ? 0 : 1);
    const at = s[want] == null ? want : s[base + (home ? 1 : 0)] == null ? base + (home ? 1 : 0) : s.indexOf(null);
    if (at >= 0) s[at] = { team: o, home };
  };
  for (const md of c.matchdays) for (const m of md.matches) { put(m.home, m.away, true); put(m.away, m.home, false); }
  const rnd = euRng(key("league"));
  const order = c.pots.flatMap((p) => euShuffle(p, rnd));
  return { key: key("league"), comp: c, stage: "league", me, order, slots, potOf };
}
const EU_SPEEDS = [1, 2, 4];
function euDraw() {
  const d = euLast, c = d && d.comps.find((x) => x.id === euSel), p = c && euDrawPlan(d, c); if (!p || $("#eu-draw")) return;
  try { localStorage.setItem("eu-draw:" + p.key, "1"); } catch (e) {}
  const th = euTheme(c), me = p.me, league = p.stage === "league";
  const n = league ? p.order.length : p.ties.length;
  const myIdx = league ? p.order.indexOf(me) : p.ties.findIndex((t) => t.a === me || t.b === me);
  let speed = 1, gen = 0, done = 0, finished = false;
  const el = document.createElement("div"); el.id = "eu-draw"; el.className = `eu-draw ${th.cls}${league ? " lg" : " ko"}${n > 8 ? " big" : ""}`;
  const ctl = `<span class="eu-spd">${EU_SPEEDS.map((s) => `<button data-s="${s}" class="${s === 1 ? "on" : ""}">×${s}</button>`).join("")}</span>`
    + (myIdx >= 0 ? `<button class="eu-tome">跳到我队</button>` : "") + `<button class="eu-skip">跳过 ››</button>`;
  const potsHtml = `<div class="eu-pots">${(league ? c.pots : [p.ties.flatMap((t) => [t.a, t.b])]).map((pt, i) => `<div class="eu-pot" data-pot="${i}"><small>${league ? i + 1 : "队"}</small><div>${pt.map((x) => `<i class="eu-ball-s${x === me ? " me" : ""}" data-t="${x}">${crest(x, "sm")}</i>`).join("")}</div></div>`).join("")}</div>`;
  const cur = league
    ? `<div class="eu-cur"><div class="eu-curh"><i class="eu-q">?</i><b>待抽</b><small></small></div><div class="eu-grid"><span></span><span class="h">主</span><span class="h">客</span>${[0, 1, 2, 3].map((k) => `<span class="pn">${k + 1}</span><div class="eu-slot" data-i="${2 * k}"></div><div class="eu-slot" data-i="${2 * k + 1}"></div>`).join("")}</div></div>`
    : `<div class="eu-ties">${p.ties.map((t, i) => `<div class="eu-ktie${t.a === me || t.b === me ? " me" : ""}" data-i="${i}"><span class="s a"><i class="eu-q">?</i></span><em>VS</em><span class="s b"><i class="eu-q">?</i></span></div>`).join("")}</div>`;
  el.innerHTML = `${euImg(c.id, "bg", "jpg")}<div class="eu-stars"></div>`
    + `<div class="eu-dh"><div class="eu-dlogo">${euMark(c.id)}</div><b class="eu-dtitle">${EU_STAGE[p.stage]}抽签</b><span class="eu-prog"><b>0</b> / ${n}</span><span class="eu-dctl">${ctl}</span></div>`
    + `<div class="eu-dbody"><div class="eu-dl">${potsHtml}</div>`
    + `<div class="eu-stage"><div class="eu-spot"></div><div class="eu-orb"><div class="h t"></div><div class="h b"></div><div class="face"></div><div class="burst"></div></div>`
    + `<div class="eu-ribbon"><b>&nbsp;</b><small>&nbsp;</small></div><div class="eu-bowl"><i></i><i></i><i></i><i></i><i></i></div></div>`
    + `<div class="eu-dr-col">${cur}</div></div>`;
  document.body.appendChild(el);
  const $e = (s) => el.querySelector(s), orb = $e(".eu-orb"), face = orb.querySelector(".face"), rib = $e(".eu-ribbon"), prog = $e(".eu-prog b"), skip = $e(".eu-skip");
  const clear = () => { while (euTimers.length) clearTimeout(euTimers.pop()); };
  const close = () => { gen++; clear(); document.removeEventListener("keydown", onKey); el.remove(); };
  const onKey = (ev) => { if (ev.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  const wait = (ms) => new Promise((r) => euTimers.push(setTimeout(r, ms / speed)));
  const ballOut = (t) => { const b = el.querySelector(`.eu-ball-s[data-t="${t}"]`); if (b) b.classList.add("out"); };
  const setProg = (k) => {
    done = Math.max(done, k); prog.textContent = String(done);
    if (done > myIdx) { const tm = el.querySelector(".eu-tome"); if (tm) tm.remove(); }      // 我队已经抽过了，“跳到我队”就收起来
  };
  // 揭晓一个球：升起 → 裂开露出队徽 → 彩带写队名
  const reveal = async (g, team, sub, pot) => {
    el.querySelectorAll(".eu-pot").forEach((x) => x.classList.toggle("hot", Number(x.dataset.pot) === pot));
    orb.classList.add("nt"); orb.classList.remove("open", "rise"); rib.classList.remove("show"); void orb.offsetWidth; orb.classList.remove("nt");     // 合球瞬间完成，不让上一个队徽从缝里露出来
    face.innerHTML = crest(team); orb.classList.add("rise");
    orb.style.animationDuration = `${0.95 / speed}s`;
    await wait(team === me ? 1100 : 750); if (g !== gen) return false;
    orb.classList.add("open"); rib.querySelector("b").textContent = tname(team); rib.querySelector("small").textContent = sub; rib.classList.add("show");
    ballOut(team); sound("cursor");
    return true;
  };
  // 联赛阶段：第 i 支球队的 8 个对手填进右侧格子（instant＝快进/跳过时不做动画）
  const showTeam = async (g, i, instant) => {
    const t = p.order[i], s = p.slots[t] || [], mine = t === me, involvesMe = s.some((o) => o && o.team === me);
    const head = $e(".eu-curh"); head.innerHTML = `${crest(t)}<b>${esc(tname(t))}</b><small>第 ${(p.potOf[t] || 0) + 1} 档</small>`;
    $e(".eu-cur").classList.toggle("mine", mine);
    el.querySelectorAll(".eu-slot").forEach((x) => { x.className = "eu-slot"; x.innerHTML = ""; });
    for (let k = 0; k < 8; k++) {
      const o = s[k], cell = el.querySelector(`.eu-slot[data-i="${k}"]`);
      if (o) { cell.innerHTML = `${crest(o.team, "sm")}<span>${esc(tname(o.team))}</span>`; cell.classList.add("got"); if (o.team === me) cell.classList.add("me"); if (!instant) cell.classList.add("new"); }
      if (!instant) { await wait(85); if (g !== gen) return false; }
    }
    if (!instant && (mine || involvesMe)) sound("ok");
    return true;
  };
  const tieSide = (i, side, team) => {
    const box = el.querySelector(`.eu-ktie[data-i="${i}"] .s.${side}`);
    box.innerHTML = `${crest(team, "sm")}<span>${esc(tname(team))}</span>`; box.classList.add("got");
  };
  const instantUpto = (k) => {      // 前 k 个直接落定（不播动画）
    for (let i = 0; i < k; i++) {
      if (league) ballOut(p.order[i]);
      else { const t = p.ties[i]; tieSide(i, "a", t.a); tieSide(i, "b", t.b); ballOut(t.a); ballOut(t.b); }
    }
    if (league && k > 0) showTeam(gen, k - 1, true);
    setProg(k);
  };
  const run = async (from) => {
    const g = ++gen; clear();
    for (let i = from; i < n; i++) {
      if (league) {
        const t = p.order[i], mine = t === me;
        if (!(await reveal(g, t, `第 ${(p.potOf[t] || 0) + 1} 档`, p.potOf[t]))) return;
        if (!(await showTeam(g, i, false))) return;
        setProg(i + 1);
        await wait(mine ? 2400 : 420); if (g !== gen) return;
      } else {
        const t = p.ties[i], mine = t.a === me || t.b === me;
        el.querySelectorAll(".eu-ktie").forEach((x) => x.classList.toggle("cur", Number(x.dataset.i) === i));
        if (!(await reveal(g, t.a, `第 ${i + 1} 组`, 0))) return; tieSide(i, "a", t.a);
        await wait(380); if (g !== gen) return;
        if (!(await reveal(g, t.b, `对阵 ${tname(t.a)}`, 0))) return; tieSide(i, "b", t.b);
        setProg(i + 1); if (mine) sound("ok");
        await wait(mine ? 2000 : 500); if (g !== gen) return;
      }
    }
    finish();
  };
  // 抽完：联赛阶段换成 36 队对手总表（我队那行高亮并滚到可见）；淘汰赛就是填满的对阵表
  const finish = () => {
    gen++; clear(); finished = true; instantUpto(n); el.classList.add("done");
    el.querySelectorAll(".eu-pot, .eu-ktie").forEach((x) => x.classList.remove("hot", "cur"));
    skip.textContent = "完成"; const tm = $e(".eu-tome"); if (tm) tm.remove(); const sp = $e(".eu-spd"); if (sp) sp.remove();
    if (league) {
      const row = (t) => `<div class="eu-sr${t === me ? " me" : ""}"><span class="pn">${(p.potOf[t] || 0) + 1}</span>${crest(t, "sm")}<b>${esc(tname(t))}</b>`
        + `<span class="ops">${(p.slots[t] || []).map((o, k) => (o ? `<i class="${o.home ? "h" : "a"}${o.team === me ? " me" : ""}${k % 2 ? " gap" : ""}" title="${esc(tname(o.team))}${o.home ? "（主）" : "（客）"}">${crest(o.team, "sm")}</i>` : `<i class="${k % 2 ? "gap" : ""}"></i>`)).join("")}</span></div>`;
      $e(".eu-dbody").innerHTML = `<div class="eu-sum"><div class="eu-sumh">36 队对手一览<small>每档两队：左主场 · 右客场</small></div><div class="eu-sumb">${p.order.slice().sort((a, b) => (p.potOf[a] - p.potOf[b]) || p.order.indexOf(a) - p.order.indexOf(b)).map(row).join("")}</div></div>`;
      const r = $e(".eu-sr.me"); if (r) euTimers.push(setTimeout(() => { const b = $e(".eu-sumb"); b.scrollTop = Math.max(0, r.offsetTop - b.clientHeight / 2); }, 0));
    }
    sound("ok");
  };
  el.querySelectorAll(".eu-spd button").forEach((b) => { b.onclick = () => { speed = Number(b.dataset.s); el.querySelectorAll(".eu-spd button").forEach((x) => x.classList.toggle("on", x === b)); sound("cursor"); }; });
  const tome = $e(".eu-tome"); if (tome) tome.onclick = () => { if (finished || done > myIdx) return; sound("cursor"); gen++; clear(); instantUpto(myIdx); run(myIdx); tome.remove(); };
  skip.onclick = () => { if (finished) { sound("back"); close(); } else finish(); };
  euTimers.push(setTimeout(() => run(0), 450));
}
/* ================= 赛季总结与跨赛季（2026-11-14，M4 批 5）=================
   赛季打完后，顶栏右上角和主页横幅变成“赛季总结”。GET /api/season/summary：最终排名与战绩、领奖台、射手 / 助攻、成长与退步；
   “进入新赛季”＝ POST /api/season/next（宿主 iml_host.next_season：记荣誉、全队长一岁、暑期恢复体能与伤病，再开同一支球队的下一赛季；
   重试不会让球员多长一岁）。荣誉页（球队 · 荣誉）读 /api/biz/honors，历届赛季来自同一份记录。 */
const NS_ERR = { busy: "正在进入比赛，稍后再试", "season-active": "赛季还没有结束", "no-season": "还没有赛季", "no-ml-profile": "还没有大师联赛存档", "rollover-failed": "跨赛季结算失败，请重试", "select-failed": "没能开始新赛季，请重试", sacked: "你已被解雇，请先接受其他球队的邀请" };
async function openSeasonReview() {
  let d = null; try { d = await api("/api/season/summary"); } catch (e) { d = null; }
  if (!d || d.error || !d.team) return toast("赛季总结暂时不可用");
  sound("page");
  const cup = !!d.is_champion, fill = d.teams > 1 ? Math.round((d.teams - d.rank) / (d.teams - 1) * 100) : 100;
  const tone = cup ? "var(--gold)" : d.rank <= 4 ? "var(--win)" : "var(--blue)";
  const lead = (x) => `<div class="sr-r${x.mine ? " me" : ""}" ${x.pid ? `data-player="${esc(x.pid)}"` : ""}>${pface(x)}<b>${esc(x.name)}</b>${x.team != null ? crest(x.team, "sm") : ""}<span class="num">${x.n}</span></div>`;
  const sec = (icon, title, rows, empty) => `<div class="sr-sec"><span>${svg(icon, 1.8)}${title}</span>${rows.length ? rows.join("") : `<div class="sr-none">${empty}</div>`}</div>`;
  const move = (x, up) => `<div class="sr-r" data-player="${esc(x.pid)}">${pface(x)}<b>${esc(x.name)}</b><span class="${up ? "tag-up" : "tag-dn"}">${up ? "+" : "−"}${Math.abs(x.delta)}</span></div>`;
  const fin = d.finance && typeof d.finance.ops === "number" ? d.finance : null;   // E324：本季经营结余 → 转会预算（服务端 iml_finance.season_outlook）
  const exp = d.expiring || [];                                            // 合同本季到期的球员（服务端 iml_finance.expiring）
  const trophies = (d.trophies || []).map((t) => `<span class="sr-tro">${svg("season", 2)}${esc(t)}</span>`).join("");
  // E323 升降级（服务端 iml_rollover.division：已结算＝存档结果，未结算＝按当前积分榜暂定；德甲等无次级联赛时为 null）
  const dv = d.division, dvMine = dv && dv.mine, dvTag = dv && !dv.settled ? (dv.provisional ? "（暂定）" : "（进入新赛季时生效）") : "";
  const dvBanner = dvMine ? `<div class="sr-div ${dvMine.kind === "up" ? "up" : "down"}">${svg(dvMine.kind === "up" ? "up" : "down", 2)}${dvMine.kind === "up" ? `升级至${esc(dvMine.to_name || "")}` : `降级至${esc(dvMine.to_name || "")}`}<small>${dv.settled ? "" : dv.provisional ? "暂定" : "下季生效"}</small></div>` : "";
  const dvCrest = (t) => { const n = ((dv.teams || {})[String(t)] || {}); return `<span class="${t === d.team ? "me" : ""}" data-team="${t}" title="${esc(n.name || tname(t))}">${crest(t, "sm")}</span>`; };
  const dvRows = dv ? (dv.pairs || []).map((p) => `<div class="sr-pr"><em>${esc(p.top_name)} <b class="dn">↓</b></em><span>${p.down.map(dvCrest).join("")}</span><em>${esc(p.second_name)} <b class="up">↑</b></em><span>${p.up.map(dvCrest).join("")}</span></div>`) : [];
  const cab = (d.cabinet || []).filter((c) => c.count).map((c) => `<span title="${esc(c.name)}">${svg("season", 1.6)}<b class="num">${c.count}</b><small>${esc(c.name)}</small></span>`).join("");
  openLayer("赛季总结", `${esc(d.league)} · 第 ${d.season} 赛季`, `<div class="sr">
    <div class="card sr-hero" style="--hc:${tcolor(d.team)}"><div class="cb sr-hb">
      <div class="sr-me">${crest(d.team, "xl")}<div><b>${esc(tname(d.team))}</b><small>${cup ? "联赛冠军" : `联赛第 ${d.rank} 名 / ${d.teams}`}</small></div>
        <span class="ring sr-ring" style="--v:${fill};--c:${tone}" title="最终排名">${cup ? svg("season", 1.6) : `<b class="num">${d.rank}</b>`}</span></div>
      <div class="sr-rec"><span><b class="num">${d.won}</b><small>胜</small></span><span><b class="num">${d.drawn}</b><small>平</small></span><span><b class="num">${d.lost}</b><small>负</small></span><span><b class="num">${d.gf}:${d.ga}</b><small>进失</small></span><span class="pts"><b class="num">${d.points}</b><small>积分</small></span></div>
      <div class="sr-pod" title="领奖台">${(d.podium || []).map((p, i) => `<span class="${p.team === d.team ? "me" : ""}${i === 0 ? " one" : ""}" data-team="${p.team}" title="${esc(p.name)} · ${p.points} 分"><i>${i + 1}</i>${crest(p.team, "sm")}<em class="num">${p.points}</em></span>`).join("")}</div>
      ${trophies ? `<div class="sr-tros">${trophies}</div>` : ""}${dvBanner}</div></div>
    <div class="card"><div class="cb scroll sr-lead">${dvRows.length ? sec("season", `升降级${dvTag}`, dvRows, "") : ""}${sec("ball", "联赛射手", (d.scorers || []).map(lead), "没有进球记录")}${sec("training", "本队射手", (d.my_scorers || []).map((x) => lead(Object.assign({ mine: true, team: d.team }, x))), "本季没有进球")}${sec("person", "联赛助攻", (d.assisters || []).map(lead), "没有助攻记录")}</div></div>
    <div class="sr-side"><div class="card"><div class="cb scroll sr-lead">${sec("up", "进步", (d.grew || []).map((x) => move(x, true)), "没有明显进步")}${sec("shield", "退步", (d.declined || []).map((x) => move(x, false)), "没有人退步")}</div></div>
      <div class="card sr-next">${cab ? `<div class="sr-cab">${cab}</div>` : ""}${srBoard(d.board)}${fin ? `<div class="meter" title="转播、赞助、门票、奖金减去薪资与运营开支；赛季结束时由董事会计入转会预算，亏损则扣减"><span>本季经营结余</span><b class="${fin.ops >= 0 ? "up" : "dn"}">${fin.ops >= 0 ? "+" : "−"}${money(Math.abs(fin.ops))}</b></div><small>${fin.settled ? `已计入转会预算：${money(fin.budget, 1)} → ${money(fin.next_budget, 1)}` : `进入新赛季时计入转会预算：${money(fin.budget, 1)} → ${money(fin.next_budget, 1)}`}</small>` : ""}${exp.length ? `<button class="sr-exp" id="sr-exp" title="合同到期：去续约"><b class="num">${exp.length}</b> 名球员合同到期 ›</button>` : ""}<button class="btn pri" id="sr-go" data-sound="ok">进入第 ${d.next.season} 赛季${d.next.league ? ` · ${esc(d.next.league)}` : ""} ${svg("play", 2)}</button><small>${seasonEnd() ? "" : "跳过余下休赛期 · "}合同 6/30 到期 · 全队长一岁 · 7 月 1 日季前期开始</small></div></div></div>`);
  jobHint();
  if (exp.length) $("#sr-exp").onclick = () => { sound("page"); closeLayer(true); navLink("squad:3"); };
  // 体验评审 U10：确认前按服务端同一套规则（iml_finance.expiring 的 fate）分好组——会离队 / 会自动续约一年，各自列出周薪与原因、顶替的人；
  // 每次点“进入”都重新读一次总结，名单变了（刚续约、刚换人）就按新的分组再确认。旧服务端没有 fate 时按“会离队”显示并注明可能自动续约。
  if (d.board && d.board.sacked) { const g = $("#sr-go"); g.textContent = "看看其他球队的邀请"; g.onclick = () => { sound("page"); openJobs(); }; return; }      // E486
  if (d.board && d.board.outcome && d.board.outcome.sacked && !d.board.outcome.open) { const g = $("#sr-go"); g.textContent = "听取董事会决定"; g.onclick = () => goNext("请稍候…"); return; }      // 不再先确认合同名单
  $("#sr-go").onclick = async () => {
    let sm = d; try { const r = await api("/api/season/summary"); if (r && !r.error && r.team) sm = r; } catch (e) { /* 用页面上的那份 */ }
    const ex = sm.expiring || [], retired = sm.retiring || []; if (!ex.length && !retired.length) return goNext();
    const leave = ex.filter((p) => p.fate !== "extend"), keep = ex.filter((p) => p.fate === "extend"), sum = (a) => a.reduce((t, p) => t + (p.wage || 0), 0);
    const row = (p, note) => `<div class="mk-pk">${pos(p.position)}${pface(p)}<b>${esc(p.name)}</b>${ovr(p.overall)}<em>${esc(note)}</em><span class="num">${kfmt(p.wage)}</span></div>`;
    const grp = (title, rows, foot) => rows ? `<div class="sr-grp"><b>${title}</b>${foot ? `<small>${foot}</small>` : ""}${rows}</div>` : "";
    mkDialog("进入新赛季前确认", `<div class="mk-dl">
      ${retired.length ? `<div class="sr-grp"><b>本季退役 · ${retired.length} 人</b><p>${retired.map((p) => `${esc(p.name)}（${p.age}）`).join("、")}</p><small>旧生涯归档；下季以 16–17 岁青训回到球队，能力与出场记录重新开始。</small></div>` : ""}
      <div class="mk-pick scroll">${grp(`会离队 · ${leave.length} 人`, leave.map((p) => row(p, p.in_squad ? (p.replaced_by ? `由 ${p.replaced_by} 顶替` : "名单内") : "预备队")).join(""), leave.length ? `每周少付 ${kfmt(sum(leave))}${leave.some((p) => p.fate == null) ? " · 名单里没人顶替的会改为自动续约一年" : ""}` : "")}
        ${grp(`会自动续约一年 · ${keep.length} 人`, keep.map((p) => row(p, `续到 ${2026 + (p.extend_until || sm.season + 1)}.06`)).join(""), keep.length ? `原因：23 人名单里没有同位置的预备队员能顶替；周薪不变，合计 ${kfmt(sum(keep))} / 周` : "")}</div>
      ${ex.length ? `<small>想留下谁或改条件，先到“球队 · 合同”续约；确认后按上面的分组处理。</small>` : ""}</div>`,
      [{ label: ex.length ? "去续约" : "返回", fn: () => { $$("#mkdlg").forEach((e) => e.remove()); if (ex.length) { closeLayer(true); navLink("squad:3"); } } }, { label: "确认并进入", pri: true, fn: async () => { $$("#mkdlg").forEach((e) => e.remove()); await goNext(); } }]); };
  async function goNext(busy) {
    const b = $("#sr-go"); if (!b || b.disabled) return; b.disabled = true; const label = b.innerHTML; b.textContent = busy || "正在进入新赛季…";
    const r = await post("/api/season/next", {});
    if (r && r.reason === "sacked") { delete BIZ.club; delete BIZ.inbox; b.innerHTML = label; sound("back"); closeLayer(true); await refresh(true); return srSacked(); }
    if (!r || r.error || !r.ok) { b.disabled = false; b.innerHTML = label; return toast(NS_ERR[r && r.reason] || (r && r.error) || "没能开始新赛季，请重试"); }
    sound("ok"); closeLayer(true); cur = { sec: "home", tab: 0 }; calMonth = null; histRound = null;
    for (const k of Object.keys(BIZ)) delete BIZ[k];
    screen = "game"; await refresh(true);            // 不弹提示（2026-11-14 用户）：谁离队 / 自动续约记在通知里（iml_biz 合同消息）
  }
}

/* ================= 子页面层：战报 / 球队 ================= */
function closeLayer(instant) {
  const l = $(".layer"); if (!l) return;
  if (instant || REDUCED) return l.remove();
  l.classList.add("out"); setTimeout(() => l.remove(), 200);
}
function openLayer(title, right, body) {
  $$(".layer").forEach((l) => l.remove());
  const l = document.createElement("div");
  l.className = "layer";
  l.innerHTML = `<div class="lhead"><button class="back" data-sound="back">${svg("back")}返回</button><h3>${title}</h3><span class="r">${right || ""}</span></div><div class="lbody">${body}</div>`;
  $(".main").appendChild(l);
  $(".back", l).onclick = () => closeLayer();
  bindPage(l); animate(l);
}
// 设置（2026-11-13 用户：左下角“菜单”改成“设置”，菜单暂时放进里面）。目前只有一项：回到开场主菜单（继续 / 新建游戏 / 退出）；以后音效、画面等设置加在这里。
async function openSettings() {
  let df = null; try { df = await api("/api/difficulty"); if (!df || df.error || !Array.isArray(df.levels)) df = null; } catch (e) { df = null; }
  openLayer("设置", "", `<div class="set-wrap">
    <div class="card"><div class="ch">通用</div><div class="cb">
      <button class="mn-it" id="set-menu" style="width:100%"><em>01</em><span class="ic">${svg("grid", 1.8)}</span><div><b>主菜单</b><small>回到开场菜单：继续游戏 / 新建游戏 / 退出</small></div><i class="arr">›</i></button>
      ${df ? `<button class="mn-it" id="set-diff" style="width:100%"><em>02</em><span class="ic">${svg("bolt", 1.8)}</span><div><b>对手难度</b></div><i class="arr">${esc(dfLabel(df))} ›</i></button>` : ""}
      <button class="mn-it" id="set-lang" style="width:100%"><em>${df ? "03" : "02"}</em><span class="ic">${svg("globe", 1.8)}</span><div translate="no"><b>语言 / Language</b></div><i class="arr" translate="no">${esc(langInfo(LANG).name)} ›</i></button>
    </div></div></div>`);
  $("#set-menu").onclick = () => (CUP ? toHub() : toMenu());          // E408：杯赛生涯回大厅
  $("#set-lang").onclick = () => { sound("page"); openLanguage(); };
  if (df) $("#set-diff").onclick = () => { sound("page"); openDifficulty(df); };
}
// 二级菜单：语言（点一种即切换并重新载入；语言名永远用各自的文字写，不参与翻译）
function openLanguage() {
  const rows = LANGS.map((l) => `<button class="df-row${l.code === LANG ? " on" : ""}" data-lang="${l.code}" translate="no" style="white-space:nowrap"><b>${esc(l.name)}</b>${l.code === LANG ? `<span class="df-ck">${svg("check", 2.4)}</span>` : ""}</button>`).join("");
  openLayer("语言 / Language", "", `<div class="set-wrap"><div class="card"><div class="cb scroll"><div class="df-list" id="lang-list">${rows}</div></div></div></div>`);
  const back = $(".layer .back"); if (back) back.onclick = () => openSettings();
  $$("#lang-list .df-row").forEach((row) => row.onclick = () => { if (row.dataset.lang === LANG) return; sound("ok"); setLang(row.dataset.lang); });
}
// 二级菜单：对手难度（只列档位，不带说明小字；点一档即生效，下一场开赛起生效）
function openDifficulty(df) {
  openLayer("对手难度", "", `<div class="set-wrap"><div class="card"><div class="cb scroll"><div class="df-list" id="df-list">${dfRows(df)}</div></div></div></div>`);
  const back = $(".layer .back"); if (back) back.onclick = () => openSettings();     // 音效由 data-sound="back" 播，别再叠一声
  $$("#df-list .df-row").forEach((row) => row.onclick = async () => {
    if (row.dataset.df === df.level) return;
    const r = await post("/api/difficulty", { level: row.dataset.df });
    if (!r || r.error) return toast(FM_ERR[r && r.reason] || (r && r.error) || "调整失败");
    sound("ok"); openDifficulty(r);                  // 成功不弹提示（2026-11-14 用户），面板里已显示新难度
  });
}
async function openReport(id) {
  try { const f = await fixture(id); openLayer("战报", `${esc(tname(f.home))} vs ${esc(tname(f.away))}`, reportBody(f)); }
  catch (e) { toast(`战报读取失败：${e.message}`); }
}
// 球员详情（2026-11-13）：点阵容/球员/替补/合同/伤病里的我方球员打开。只放我们真有的数据：
//   真实 —— /api/team（能力、位置、等级、卡种、号码、首发、出场/进球/助攻）、/api/health（疲劳→体能、伤病剩余场次）、/api/form（状态 A–E）
//   经营层 —— biz("squad")（年龄、潜力、身价、周薪、合同、士气）；还是示例数据时标“示例”
const GRADE_C = { A: "var(--win)", B: "#7bd88f", C: "var(--draw)", D: "#f08a4b", E: "var(--loss)" };
// tid（可选）：球员所在球队；不是我队（或 "free"＝自由球员）时打开他队球员的球探报告（/api/scout，榜单 / 市场 / 联赛球员库都走这里），hint = 榜单里已有的本季进球助攻
async function openPlayer(pid, tid, hint) {
  if (tid === "free") return openRivalPlayer(null, pid, hint || {});
  if (tid != null && tid !== "" && Number(tid) !== me()) return openRivalPlayer(Number(tid), pid, hint || {});
  sound("page");
  let t; try { t = await team(me()); } catch (e) { return toast(`阵容读取失败：${e.message}`); }
  const all = [...t.squad.map((p) => ({ ...p, st: p.starter ? "首发" : "替补" })), ...t.reserve.map((p) => ({ ...p, st: "预备" }))];
  const p = all.find((x) => String(x.pid) === String(pid)); if (!p) return toast("没有找到这名球员");
  const [x, hl, fm, det, trn, rtg] = await Promise.all([biz("squad").catch(() => null), api("/api/health").catch(() => null), api("/api/form").catch(() => null),
    api(`/api/player/${encodeURIComponent(pid)}`).catch(() => null), biz("training").catch(() => null), api(`/api/ratings/player/${encodeURIComponent(pid)}`).catch(() => null)]);
  const rt = rtg && !rtg.error && rtg.apps ? rtg : null;                       // E307 C2：本季评分（实测 + 模拟，宿主 iml_ratings）
  const dev = trn && !trn.demo && Array.isArray(trn.players) ? trn.players.find((r) => String(r.pid) === String(pid)) : null;      // M7-G3：成长三件事分开写
  const d = det && !det.error && det.abilities ? det : null, pf = d ? d.profile || {} : {};
  const b = (x && x.players && x.players[String(pid)]) || {}, demoTag = x && x.demo ? `<i class="pd-demo">示例</i>` : "";
  const h = hl && Array.isArray(hl.players) ? hl.players.find((r) => String(r.pid) === String(pid)) : null;
  const f = fm && Array.isArray(fm.players) ? fm.players.find((r) => String(r.pid) === String(pid)) : null;
  const fit = h ? Math.max(0, Math.round(100 - (h.fatigue || 0))) : b.fitness ?? null, fitTag = h ? "" : demoTag;
  const inj = h ? h.injury : b.injury, injTag = h ? "" : demoTag;
  const injTxt = inj ? (inj.games_left != null ? `还需 ${inj.games_left} 场` : inj.weeks != null ? `约 ${inj.weeks} 周` : "伤停中") : "可以出场";
  const ring = (v, c) => `<div class="pd-ring" style="--v:${v == null ? 0 : v};--c:${c}"><span class="num">${v == null ? "—" : v}</span></div>`;
  const kv = (k, v, tag = "") => `<div class="pd-kv"><span>${k}${tag}</span><b>${v}</b></div>`;
  const perGame = p.apps ? ((p.goals || 0) / p.apps).toFixed(2) : "—";
  // 2026-11-14 用户：“球员详情做成类FM的吧 能力可以做一个五维图之类的”——左身份卡（身体资料直接列出）、中间能力雷达＋最强能力、右侧状态/本季/合同
  const mini = (k, inner, sub, tag = "") => `<div class="pd-mini"><small>${k}${tag}</small>${inner}<em>${sub}</em></div>`;
  const best = d ? pdBest(d, 4) : [];
  // 2026-11-15 用户：“能力图太占位置了 做成缩略图，合同身价、评分也做成小块，点开有二级菜单”——概况只放缩略小块，点开在右侧抽屉里看完整内容
  const hasMoney = b.value != null || b.wage != null, hasDev = !!dev || b.potential != null;
  const sheets = {
    rate: ["近期评分", pdRatings(rt)],
    money: ["合同与成长" + demoTag, (hasMoney ? `<div class="card">${pdMoney(b, p, x)}</div>` : `<div class="card"><div class="empty-note">暂无合同数据</div></div>`) + (hasDev ? `<div class="card"><div class="ch">成长与潜力</div>${dev ? pdDev(dev, f) : ""}${b.potential != null ? `<div class="pd-potrow"><span>当前 ${p.overall ?? "—"}</span><b class="num">潜力 ${b.potential}</b></div>` : ""}</div>` : "")],
  };
  // 类 FM 面板：标题条（名称＋›）＋紧凑内容，整块可点，点开右侧抽屉
  const pan = (key, title, sub, inner) => `<button class="pd-pan" data-sheet="${key}"><div class="pp-h"><b>${title}</b><span>${sub || ""}</span><i>›</i></div><div class="pp-b">${inner}</div></button>`;
  const rrow = (k, v, c) => `<div class="pp-r"><span>${k}</span><b class="num"${c ? ` style="color:${c}"` : ""}>${v}</b></div>`;
  const season = (S && S.career && S.career.season) || 1, left = b.until ? b.until - (2026 + season) + 1 : null;
  const recent = rt ? rt.recent.slice(-6) : [];
  const ratePan = pan("rate", "近期评分", rt ? `${rt.apps} 场${rt.best ? ` · ★${rt.best}` : ""}` : "",
    rt ? `<div class="pp-rate"><div class="pp-avg">${rpRt(rt.avg, true)}<small>场均</small></div><div class="pp-bars">${recent.map((r) => `<div class="pp-bar${r.source === "observed" ? "" : " sim"}"><b class="num">${r.rating.toFixed(1)}</b><span><i style="height:${Math.max(8, Math.round((r.rating - 4) / 6 * 100))}%;background:${pdRCol(r.rating)}"></i></span></div>`).join("")}</div></div>` : `<div class="pp-empty">本季还没有评分</div>`);
  const moneyPan = pan("money", "合同", b.until ? (left != null && left <= 1 ? "本季到期" : left != null ? `剩 ${left} 季` : "") : "",
    hasMoney ? `${rrow("身价", b.value != null ? money(b.value) : "—", "var(--gold)")}${rrow("周薪", b.wage != null ? kfmt(b.wage) : "—", "var(--blue)")}${rrow("合同至", b.until ? `${b.until}.06` : "—", left != null && left <= 1 ? "var(--loss)" : "")}${rrow("潜力", b.potential != null ? b.potential : "未评估")}` : `<div class="pp-empty">暂无合同数据</div>`);
  const tiles = moneyPan;
  const body =`<div class="pd pd2 pd3">
    <div class="card pd-id" style="--i:0">
      ${PD_CARD_BTN(p.pid)}
      <div class="pd-media"><div class="pd-face"><img src="/img/player/${encodeURIComponent(p.pid)}.png" alt="" onerror="this.remove()"></div>
        ${PD_ART}</div>
      <b class="pd-name">${esc(p.name)}</b>
      <div class="pd-tags">${pos(p.position, p.group)}${ovr(p.overall)}${p.shirt ? `<span class="pd-no num">${p.shirt}</span>` : ""}</div>
      <div class="pd-list">${kv("年龄", b.age != null ? `${b.age} 岁` : "—", b.age != null ? demoTag : "")}
        ${d ? `${kv("惯用脚", pf.foot || "—")}${kv("身高体重", `${pf.height || "—"}cm · ${pf.weight || "—"}kg`)}` : ""}
        ${kv("阵容状态", `<span style="color:${p.st === "首发" ? "#fff" : "var(--ink3)"}">${p.st}</span>`)}        <details class="pd-cardinfo"><summary class="pd-kv"><span>卡片资料</span><b>›</b></summary><div>
          <small>联赛年龄随赛季增长，用于成长与合同；卡面资料不会因此改变</small>${d ? kv("卡面年龄", pf.age ?? "—") : ""}${kv("等级", p.level != null ? `${p.level} / ${p.level_limit ?? "—"}` : "—")}${p.kind ? kv("卡种", esc(p.kind)) : ""}</div></details></div>
    </div>
    <div class="pd-mid" style="--i:1">
      <div class="card pd-radar-card pd-rad2"><div class="ch">能力雷达<span class="r">${dev && dev.talent && dev.talent.length ? talentChips(dev.talent, "sm hd") : d ? `${d.position === "GK" ? "门将六项" : "六项综合"} · 满 99` : ""}</span></div>
        <div class="pd-rbody"><div class="pd-radar-box">${pdRadar(d)}</div>
        ${best.length ? `<div class="pd-best"><small>最强能力</small>${best.map((z) => `<span><b class="num" style="color:${abilColor(z.value)}">${z.value}</b>${esc(z.label)}</span>`).join("")}</div>` : ""}</div></div>
      ${pdRatings(rt)}
    </div>    <div class="pd-side pd-side3" style="--i:2">
      <div class="pd-minis">
        ${mini("比赛状态", f ? `<span class="pd-grade num" style="color:${GRADE_C[f.grade] || "var(--ink)"}">${esc(f.grade)}</span>` : `<span class="pd-grade num muted">—</span>`, f ? "本场已定" : "开赛前定")}
        ${mini("体能", ring(fit, gaugeColor(fit ?? 0)), fit == null ? "—" : fit < 70 ? "建议轮换" : "良好", fitTag)}
        ${mini("伤病", `<span class="pd-inj ${inj ? "hurt" : ""}">${svg(inj ? "med" : "check", 2.4)}</span>`, esc(inj ? `${inj.name || inj.kind || "受伤"} · ${injTxt}` : injTxt), injTag)}
        ${mini("士气", ring(b.morale ?? null, gaugeColor(b.morale ?? 0)), b.morale == null ? "暂无" : b.morale >= 70 ? "积极" : b.morale >= 45 ? "一般" : "低落", b.morale != null ? demoTag : "")}
      </div>
      <div class="card pd-season"><div class="pp-h static"><b>本赛季</b></div><div class="pd-nums n5">${[["出场", p.apps ?? 0], ["进球", p.goals ?? 0], ["助攻", p.assists ?? 0], ["场均进球", perGame]].map(([k, v]) => `<div><b class="num">${v}</b><small>${k}</small></div>`).join("")}<div><b>${rt ? rpRt(rt.avg) : `<span class="muted">—</span>`}</b><small>场均评分</small></div></div></div>
      <div class="pd-pans">${tiles}</div>
    </div></div>`;
  const tabs = [["概况", () => body], ["能力", () => pdAbilities(d)], ["位置", () => pdPositions(d)], ["技能", () => pdSkills(d)], ["风格", () => pdStyles(d)]];
  openLayer("球员详情", `${esc(p.name)}${p.shirt ? ` · ${p.shirt} 号` : ""}`,
    `<div class="pd-wrap"><nav class="pd-nav">${tabs.map(([t], i) => `<button class="pd-tab${i === pdTab ? " on" : ""}" data-pdt="${i}">${t}</button>`).join("")}</nav><div class="pd-pane" id="pdpane"></div></div>`);
  const show = (i) => {
    pdTab = i;
    $$(".pd-tab").forEach((b) => b.classList.toggle("on", +b.dataset.pdt === i));
    const pane = $("#pdpane"); if (!pane) return;
    pdSheetClose(true);
    pane.innerHTML = tabs[i][1]();
    bindPage(pane); animate(pane);
    $$("[data-card]", pane).forEach((el) => el.onclick = () => pdFlip(pane, p));
    $$("[data-sheet]", pane).forEach((el) => el.onclick = () => { const s = sheets[el.dataset.sheet]; if (s) pdSheet(s[0], s[1], () => show(1)); });
  };
  $$(".pd-tab").forEach((b) => b.onclick = () => { if (+b.dataset.pdt !== pdTab) sound("cursor"); show(+b.dataset.pdt); });
  show(pdTab < tabs.length ? pdTab : 0);
}
// 球员详情二级菜单（抽屉）：概况里的缩略小块点开后，在 .pd-wrap 里盖一层右侧面板；点遮罩 / × / 切换标签收起。onGo＝面板里的“全部能力 ›”跳转。
function pdSheetClose(instant) {
  const s = $(".pd-sheet"); if (!s) return;
  if (instant || REDUCED) return s.remove();
  s.classList.add("out"); setTimeout(() => s.remove(), 160);
}
function pdSheet(title, html, onGo) {
  pdSheetClose(true); sound("page");
  const wrap = $(".pd-wrap"); if (!wrap) return;
  const s = document.createElement("div");
  s.className = "pd-sheet";
  s.innerHTML = `<div class="pds-bg"></div><div class="pds-panel"><div class="pds-h"><b>${title}</b><button class="pds-x" aria-label="关闭">×</button></div><div class="pds-b">${html}</div></div>`;
  wrap.appendChild(s);
  const close = () => { sound("back"); pdSheetClose(); };
  $(".pds-bg", s).onclick = close; $(".pds-x", s).onclick = close;
  const go = $("[data-pdgo]", s); if (go && onGo) go.onclick = () => { pdSheetClose(true); onGo(); };
  bindPage(s);
}
const pdRCol = (v) => v >= 8 ? "#34d399" : v >= 7 ? "#a3e15f" : v >= 6 ? "#e0b341" : "#f0875a";
// 能力缩略图：不带文字的六边形（两圈刻度＋当前能力多边形）
function pdRadarMini(d) {
  if (!d) return `<span class="muted">—</span>`;
  const ax = pdAxes(d); if (ax.length < 3) return `<span class="muted">—</span>`;
  const c = 50, R = 42, LO = 30, HI = 99, n = ax.length;
  const pt = (i, v) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n, r = R * Math.max(0, Math.min(1, (v - LO) / (HI - LO))); return [c + r * Math.cos(a), c + r * Math.sin(a)]; };
  const poly = (vals) => vals.map((v, i) => pt(i, v).map((z) => z.toFixed(1)).join(",")).join(" ");
  return `<svg class="pd-rmini" viewBox="0 0 100 100"><polygon points="${poly(ax.map(() => HI))}" class="rg out"/><polygon points="${poly(ax.map(() => 65))}" class="rg"/><polygon points="${poly(ax.map((a) => a.value))}" class="rp"/></svg>`;
}
// E307 C2：近期评分（每场一根柱子，高度＝评分，颜色同战报评分徽标；★＝全场最佳；点柱子打开那场战报）。实测比赛与模拟比赛分开标注。
function pdRatings(rt) {
  if (!rt) return `<div class="card"><div class="ch">近期评分</div><div class="empty-note">本季还没有评分</div></div>`;
  const col = (v) => v >= 8 ? "#34d399" : v >= 7 ? "#a3e15f" : v >= 6 ? "#e0b341" : "#f0875a";
  const fid = (r) => { const sc = (S.schedule || []).find((x) => x.round === r.fixture); return sc ? sc.id : null; };
  const bars = rt.recent.map((r) => { const id = fid(r), h = Math.max(6, Math.round((r.rating - 4) / 6 * 100));
    return `<button class="pd-rb"${id ? ` data-fx="${esc(id)}"` : ""} title="第${r.fixture}轮 ${esc(tname(r.opponent))} ${r.score[0]}:${r.score[1]} · ${r.rating.toFixed(1)}${r.source === "observed" ? " · 实测" : " · 模拟"}">
      <b class="num">${r.rating.toFixed(1)}</b><span class="pd-rbw"><i style="height:${h}%;background:${col(r.rating)}${r.source === "observed" ? "" : ";opacity:.75"}"></i></span>${crest(r.opponent, "sm")}${r.best ? `<em>★</em>` : ""}</button>`; }).join("");
  return `<div class="card"><div class="ch">近期评分<span class="r">${rt.apps} 场 · 全场最佳 ${rt.best} 次${rt.observed ? ` · 实测 ${rt.observed} 场` : ""}</span></div>
    <div class="pd-rbars" title="最高 ${rt.high.toFixed(1)} · 最低 ${rt.low.toFixed(1)} · 实色＝实测数据评分，半透明＝模拟评分">${bars}</div></div>`;
}
/* 成长的三件事分开写（M7-G3，体验评审 §9.3）：永久能力（成长/衰退累计，每 4 轮结算）、近期状态（A–E，只影响下一场，不改能力）、
   球探评价（潜力区间，是估计不是保证）。短期进球多不等于能力突涨，短期没进球也不会永久降级；换卡时看“月度/半季”通知里写明哪些能力变了。 */
function pdDev(dev, f) {
  if (!dev) return "";
  const up = dev.up ? `<span class="up">+${dev.up}</span>` : "", down = dev.down ? `<span class="dn">−${dev.down}</span>` : "";
  const pot = Array.isArray(dev.potential) ? (dev.potential[0] === dev.potential[1] ? "已成熟" : `${dev.potential[0]}–${dev.potential[1]}`) : "—";
  const row = (k, v, s, t = "") => `<div class="pd-dv" title="${esc(t)}"><span>${k}</span><b>${v}</b><small>${s}</small></div>`;
  return `<div class="pd-devs">${row("永久能力", up || down ? `本季 ${up}${up && down ? " " : ""}${down}` : "本季无变化", dev.recent ? `最近 ${esc(dev.recent.text)}（${esc(dev.recent.when.split(" · ")[0])}）` : "正在观察", "成长与衰退的累计，每 4 轮结算一次")}
    ${row("近期状态", f ? `状态 ${esc(f.grade)}` : "—", "只影响下一场，不改变能力", "状态 A–E 由体能、近期表现决定")}
    ${row("球探评价", `潜力 ${pot}`, esc(dev.reason ? dev.reason.text : ""), "球探估计的区间，不是保证")}
    ${dev.talent && dev.talent.length ? `<div class="pd-dv" title="青训新人的天赋方向：成长按位置需要×天赋分配"><span>天赋方向</span><b>${talentChips(dev.talent, "sm")}</b><small>强项长得快，弱项长得慢</small></div>` : ""}</div>`;
}
// 球员详情：头像 ⇄ 卡面（2026-11-13）。右上角卡牌图标在原位翻转：小头像翻成宿主 /img/card/<pid>.png（card_art 实时合成，首次几秒，期间显示转圈），
// 再点翻回头像；合成不了就翻回来并提示。切到别的标签再回概况会回到头像。
// 视频卡（2026-11-13）：静态图（m01 缩略图底）先出；再取 <pid>.webm（游戏原生 VP9 视频）+ <pid>.over.png（边框/球员透明层），
// 视频真正开始播放后才淡入盖住静态图；取不到（静态卡、本机没这段视频）就安静地保持静态图。
// 宿主回的 .webm 有两种：VP9 WebM（<video> 播）或 Sofdec MPEG-1 原始流（WebView 不支持，由 mpeg1.js 解码画到 <canvas>），按开头字节区分。
let pdVideoUrl = null, pdMpeg = null;
// 卡面按钮与卡面层（我方球员详情与他队球探报告共用，2026-11-15）
const PD_CARD_BTN = (pid) => `<button class="pd-cardbtn" data-card="${esc(pid)}" aria-label="切换卡面" title="头像 / 卡面"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2.5" width="12" height="19" rx="2"/><path d="M12 7.2l1.3 2.7 2.9.4-2.1 2 .5 2.9-2.6-1.4-2.6 1.4.5-2.9-2.1-2 2.9-.4z"/></svg></button>`;
const PD_ART = `<div class="pd-art"><img alt="" decoding="async"><div class="pd-live"><video muted loop playsinline preload="auto"></video><canvas class="pd-mpeg"></canvas><img class="pd-over" alt=""></div><div class="pd-wait"><i></i></div></div>`;
function pdLive(art, pid) {
  const live = $(".pd-live", art), video = live && $("video", live), canvas = live && $(".pd-mpeg", live), over = live && $(".pd-over", live);
  if (!video || !over) return;
  const base = `/img/card/${encodeURIComponent(pid)}`;
  fetch(`${base}.webm`).then((r) => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then((buf) => {
    if (!art.isConnected) return;
    const bytes = new Uint8Array(buf);
    let shown = 0; const reveal = () => { if (++shown === 2 && art.isConnected) art.classList.add("live"); };
    over.onload = reveal; over.onerror = () => {};    // no overlay -> never show a bare background
    over.src = `${base}.over.png`;
    const visible = art.closest(".pd-id")?.classList.contains("showcard");
    if (pdMpeg) { pdMpeg.pause(); pdMpeg = null; }
    if (bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 1 && window.MPEG1 && canvas) {
      art.classList.add("mpeg");
      try { pdMpeg = MPEG1.play(bytes, canvas, reveal, () => art.classList.remove("live")); } catch (e) { return; }
      if (!visible) pdMpeg.pause();
      return;
    }
    art.classList.remove("mpeg");
    if (pdVideoUrl) URL.revokeObjectURL(pdVideoUrl);
    pdVideoUrl = URL.createObjectURL(new Blob([bytes], { type: "video/webm" }));
    video.addEventListener("playing", reveal, { once: true });
    video.src = pdVideoUrl;
    if (visible) video.play().catch(() => {});
  }).catch(() => {});
}
function pdFlip(pane, p) {
  const id = $(".pd-id", pane), art = $(".pd-art", pane), img = art && $("img", art); if (!id || !img) return;
  const on = !id.classList.contains("showcard");
  const video = $(".pd-live video", art);
  if (video && video.src) on ? video.play().catch(() => {}) : video.pause();
  if (pdMpeg && art.classList.contains("mpeg")) on ? pdMpeg.play() : pdMpeg.pause();
  if (on && !art.dataset.st) {                       // first time: ask the host to render it
    art.dataset.st = "loading"; art.classList.add("loading");
    img.onload = () => { art.dataset.st = "ready"; art.classList.remove("loading"); pdLive(art, p.pid); };
    img.onerror = () => {
      art.dataset.st = ""; art.classList.remove("loading"); id.classList.remove("showcard");
      // 宿主对不能渲染的卡会回一行原因（card_art 的 status: reason (kind)），读出来告诉用户，而不是只说“暂时没有”
      fetch(img.src, { cache: "no-store" }).then((r) => r.text()).then((t) => {
        const m = /^(\w+): (.*) \(kind (\d*)\)$/.exec(t.trim());
        const WHY = { missing_material: "本机游戏资源里缺这张卡的卡面素材", unsupported_rule: "这种卡（类型 " + (m && m[3]) + "）还没有卡面渲染规则", video_required: "这是视频卡面，无法静态渲染", review_required: "这种卡的卡面规则还在核对中" };
        toast(m && WHY[m[1]] ? `${WHY[m[1]]}${m[2] ? "：" + m[2] : ""}` : t.length < 120 && t !== "No card art" ? `卡面渲染失败：${t}` : "这张卡暂时没有可渲染的卡面");
      }).catch(() => toast("这张卡暂时没有可渲染的卡面"));
    };
    img.src = `/img/card/${encodeURIComponent(p.pid)}.png`;
  }
  id.classList.toggle("showcard", on); sound("cursor");
}
// 球员详情的二级页（2026-11-13）：数据全部来自 /api/player/<pid>（iml_player：卡片本身 + Player.bin AI 风格）；取不到时说明原因
let pdTab = 0;
const pdNone = () => `<div class="card"><div class="empty-note">这名球员的详细数据暂时读不到</div></div>`;
const abilColor = (v) => v >= 90 ? "#36d399" : v >= 80 ? "#a3e635" : v >= 70 ? "var(--draw)" : v >= 60 ? "#f08a4b" : "var(--ink3)";
/* 合同与身价（2026-11-14 用户：“这个做好一点吧 感觉可以做一些图形这种”）：四个小块——身价/周薪带“队内排名”条，潜力画“当前→潜力”，
   合同画剩余赛季格（每格一季，最多 5 格）。队内比较只用 biz("squad") 里同一份数据。 */
function pdMoney(b, p, x) {
  const all = Object.values((x && x.players) || {});
  const rank = (k) => b[k] == null ? null : 1 + all.filter((o) => (o[k] || 0) > b[k]).length;
  const max = (k) => Math.max(1, ...all.map((o) => o[k] || 0));
  const blk = (k, v, gfx, sub) => `<div class="pd-mb"><small>${k}</small><div class="mid">${gfx}<em>${sub}</em></div><b class="num">${v}</b></div>`;
  const meter = (v, mx, c) => `<div class="pd-mbar"><i style="width:${Math.max(3, Math.min(100, (v || 0) / mx * 100))}%;background:${c}"></i></div>`;
  const cur = p.overall || 0, pot = b.potential ?? null;
  const potBar = `<div class="pd-pot"><i class="cur" style="width:${Math.max(0, Math.min(100, (cur - 40) / 59 * 100))}%"></i>${pot != null && pot > cur ? `<i class="gain" style="left:${(cur - 40) / 59 * 100}%;width:${(pot - cur) / 59 * 100}%"></i>` : ""}</div>`;
  const season = (S && S.career && S.career.season) || 1, endYear = 2026 + season;        // 第 1 季 = 2026-27，季末 2027.06
  const left = b.until ? b.until - endYear + 1 : null;                                    // 含本季在内还剩几季
  const pips = left == null ? "" : `<div class="pd-pips">${Array.from({ length: 5 }, (_, i) => `<i class="${i < left ? (left <= 1 ? "end" : "on") : ""}"></i>`).join("")}</div>`;
  // 2026-11-14 用户：“要先把身价和周薪展示出来吧 队内对比是次要的”——两个大数字在上，队内排名只是下面一条细条＋小字
  const sml = (k, v, gfx, sub) => `<div class="pd-sml"><small>${k}<b class="num">${v}</b><i>${sub}</i></small>${gfx}</div>`;
  const big = (k, v, mtr, sub, cls) => `<div class="pd-big ${cls}"><small>${k}${sub ? `<i>${sub}</i>` : ""}</small><b class="num">${v}</b>${mtr}</div>`;
  return `<div class="pd-money">
    <div class="pd-bigs">${big("身价", money(b.value), meter(b.value, max("value"), "var(--gold)"), rank("value") ? `队内第 ${rank("value")}` : "", "val")}${big("周薪", kfmt(b.wage), meter(b.wage, max("wage"), "var(--blue)"), rank("wage") ? `队内第 ${rank("wage")}` : "", "wage")}</div>
    <div class="pd-smalls">${sml("潜力", pot ?? "—", potBar, pot == null ? "未评估" : pot > cur ? `+${pot - cur}` : "顶峰")}
    ${sml("合同", b.until ? `${b.until}.06` : "—", pips, left == null ? "" : left <= 1 ? "本季到期" : `剩 ${left} 季`)}</div>
    ${b.role ? `<div class="pd-role ${roleCls(b.role)}">定位：<b>${esc(roleTag(b.role))}</b><small>目标首发 ${Math.round(b.role.target * 100)}% · 没兑现的许诺会让续约更贵</small></div>` : ""}
  </div>`;                                                                                  // M6-E2：许诺的定位与本季首发
}/* 能力雷达（2026-11-14 用户“能力可以做一个五维图之类的”）：把游戏的细项能力归成六个轴（取平均），外场球员 速度/射门/传球/盘带/防守/身体，
   门将 意识/接球/解围/反应/扑救范围/出球。刻度 30–99（eFootball 能力很少低于 40，从 0 画会全挤在外圈）。有临时加减时虚线画原始值。 */
const PD_AXES = {
  field: [["速度", ["速度", "加速"]], ["射门", ["射门", "进攻意识", "头球"]], ["传球", ["地面传球", "空中传球", "弧线", "定位球"]],
    ["盘带", ["盘球", "控球", "紧密控球", "身体控制"]], ["防守", ["防守意识", "抢球", "积极性", "防守参与"]], ["身体", ["身体接触", "脚下力量", "跳跃", "体力"]]],
  gk: [["意识", ["守门意识"]], ["接球", ["接球"]], ["解围", ["解围"]], ["反应", ["扑救反应"]], ["扑救范围", ["扑救范围"]], ["出球", ["地面传球", "空中传球"]]],
};
function pdAxes(d) {
  const items = {}; (d.abilities || []).forEach((g) => g.items.forEach((x) => { items[x.label] = x; }));
  return PD_AXES[d.position === "GK" ? "gk" : "field"].map(([name, keys]) => {
    const xs = keys.map((k) => items[k]).filter(Boolean);
    return xs.length ? { name, value: Math.round(xs.reduce((s, x) => s + x.value, 0) / xs.length), base: Math.round(xs.reduce((s, x) => s + (x.base ?? x.value), 0) / xs.length) } : null;
  }).filter(Boolean);
}
function pdBest(d, n) {
  const gk = d.position === "GK";
  return (d.abilities || []).filter((g) => gk || g.group !== "门将").flatMap((g) => g.items).sort((a, b) => b.value - a.value).slice(0, n);
}
function pdRadar(d) {
  if (!d) return `<div class="empty-note">能力数据暂时读不到</div>`;
  const ax = pdAxes(d); if (ax.length < 3) return `<div class="empty-note">能力数据不足</div>`;
  const W = 210, H = 172, cx = 105, cy = 89, R = 60, LO = 30, HI = 99, n = ax.length;
  const pt = (i, v) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n, r = R * Math.max(0, Math.min(1, (v - LO) / (HI - LO))); return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
  const poly = (vals) => vals.map((v, i) => pt(i, v).map((z) => z.toFixed(1)).join(",")).join(" ");
  let g = "";
  for (const lv of [50, 70, 90, HI]) g += `<polygon points="${poly(ax.map(() => lv))}" class="rg${lv === HI ? " out" : ""}"/>`;
  ax.forEach((_, i) => { const [x, y] = pt(i, HI); g += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="rs"/>`; });
  for (const lv of [50, 70, 90]) { const [, y] = pt(0, lv); g += `<text x="${cx + 3}" y="${(y + 3).toFixed(1)}" class="rt">${lv}</text>`; }
  const mod = ax.some((a) => a.base !== a.value);
  const labels = ax.map((a, i) => { const ang = -Math.PI / 2 + i * 2 * Math.PI / n, lx = cx + (R + 12) * Math.cos(ang), ly = cy + (R + 12) * Math.sin(ang) + (Math.sin(ang) > .5 ? 4 : 0);
    const anchor = Math.abs(Math.cos(ang)) < .2 ? "middle" : Math.cos(ang) > 0 ? "start" : "end";
    return `<text x="${lx.toFixed(1)}" y="${(ly - 2).toFixed(1)}" text-anchor="${anchor}" class="rl">${a.name}</text><text x="${lx.toFixed(1)}" y="${(ly + 10).toFixed(1)}" text-anchor="${anchor}" class="rv" style="fill:${abilColor(a.value)}">${a.value}</text>`; }).join("");
  return `<svg class="pd-radar" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${g}
    ${mod ? `<polygon points="${poly(ax.map((a) => a.base))}" class="rb"/>` : ""}<polygon points="${poly(ax.map((a) => a.value))}" class="rp"/>
    ${ax.map((a, i) => { const [x, y] = pt(i, a.value); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" class="rd"><title>${a.name} ${a.value}</title></circle>`; }).join("")}${labels}</svg>`;
}
function pdAbilities(d) {
  if (!d) return pdNone();
  const gk = d.position === "GK";
  const groups = d.abilities.filter((g) => gk ? true : g.group !== "门将").sort((a, b) => gk ? (a.group === "门将" ? -1 : b.group === "门将" ? 1 : 0) : 0);
  return `<div class="pd-abil2"><div class="card pd-radar-card" style="--i:0"><div class="ch">能力雷达</div><div class="pd-radar-box">${pdRadar(d)}</div></div><div class="pd-abil${gk ? " gk" : ""}">${groups.map((g, gi) => `<div class="card" style="--i:${gi}"><div class="ch">${g.group}<span class="r num">${Math.round(g.items.reduce((s, x) => s + x.value, 0) / g.items.length)}</span></div>
    <div class="pd-alist">${g.items.map((x) => { const dlt = x.value - x.base;
      return `<div class="pd-arow"><span>${x.label}</span>${bar(x.value / 99 * 100, abilColor(x.value))}<b class="num" style="color:${abilColor(x.value)}">${x.value}</b>${dlt ? `<i class="${dlt > 0 ? "up" : "dn"}">${dlt > 0 ? "▲" : "▼"}${Math.abs(dlt)}</i>` : "<i></i>"}</div>`; }).join("")}</div></div>`).join("")}
    ${d.modified ? `<div class="pd-foot">▲▼ 为大师联赛中正在生效的临时加减（状态、伤病恢复等），比赛按加减后的数值进行</div>` : ""}</div></div>`;
}
const PD_SPOT = { GK: [6, 50], CB: [22, 50], LB: [25, 15], RB: [25, 85], DMF: [38, 50], CMF: [52, 50], LMF: [53, 14], RMF: [53, 86], AMF: [66, 50], LWF: [81, 16], RWF: [81, 84], SS: [78, 50], CF: [91, 50] };
function pdPositions(d) {
  if (!d) return pdNone();
  const lvl = (pos) => pos === d.position ? 3 : d.aptitude[pos] || 0;
  const names = (n) => Object.keys(PD_SPOT).filter((k) => k !== d.position && (d.aptitude[k] || 0) === n);
  return `<div class="pd-posv">
    <div class="card" style="--i:0"><div class="ch">位置适应<span class="r">登记位置 <b style="color:#fff">${esc(posLabel(d.position) || "—")}</b></span></div>
      <div class="pitch pd-pitch"><div class="circ"></div><div class="box" style="left:6px"></div><div class="box" style="right:6px"></div>
        ${Object.entries(PD_SPOT).map(([k, [x, y]]) => `<span class="pd-spot l${lvl(k)}" style="left:${x}%;top:${y}%">${posLabel(k)}</span>`).join("")}</div>
      <div class="pd-legend"><span><i class="l3"></i>登记位置</span><span><i class="l2"></i>熟练</span><span><i class="l1"></i>可以胜任</span><span><i class="l0"></i>不擅长</span></div></div>
    <div class="card" style="--i:1"><div class="ch">可踢位置</div><div class="pd-list">
      ${[["登记位置", d.position ? [d.position] : []], ["熟练", names(2)], ["可以胜任", names(1)]].map(([k, v]) => `<div class="pd-kv pd-poskv"><span>${k}</span><b>${v.length ? v.map((s) => pos(s)).join("") : "—"}</b></div>`).join("")}</div>
      <div class="pd-foot">站在熟练位置上能力完整发挥；可以胜任的位置会略有下降，不擅长的位置下降明显。</div></div></div>`;
}
function pdSkills(d) {
  if (!d) return pdNone();
  const block = (title, groups, note) => `<div class="card"><div class="ch">${title}<span class="r">${groups.reduce((s, g) => s + g.items.length, 0)} 个</span></div><div class="cb scroll">
    ${groups.length ? groups.map((g) => `<div class="pd-sg"><small>${g.group}</small><div class="pd-chips">${g.items.map((s) => `<span class="pd-chip">${esc(s.label)}</span>`).join("")}</div></div>`).join("") : `<div class="empty-note">${note}</div>`}</div></div>`;
  return `<div class="pd-skills">${block("固有技能", d.skills.innate, "没有固有技能")}${block("附加技能", d.skills.additional, "还没有学会附加技能（训练可学习）")}</div>`;
}
function pdStyles(d) {
  if (!d) return pdNone();
  const src = d.ai_source === "player-bin" ? "来自游戏球员数据" : "来自卡片数据";
  return `<div class="pd-styles">
    <div class="card" style="--i:0"><div class="ch">球员风格</div><div class="pd-ps">
      <div><small>进攻</small><b>${esc(d.play_style.attack)}</b></div><div><small>防守</small><b>${esc(d.play_style.defense)}</b></div></div>
      <div class="pd-foot">决定球员在场上的跑位和参与方式。</div></div>
    <div class="card" style="--i:1"><div class="ch">AI 比赛风格<span class="r">${d.ai_styles.filter((s) => s.on).length} / 7 · ${src}</span></div>
      <div class="pd-ai">${d.ai_styles.map((s) => `<span class="pd-aichip${s.on ? " on" : ""}">${s.on ? svg("check", 2.6) : ""}${esc(s.label)}</span>`).join("")}</div>
      <div class="pd-foot">由电脑控制时（队友 AI、对手 AI）这名球员倾向的打法。</div></div></div>`;
}

/* ---- 他队资料页（2026-11-14 用户：“看别的球队时候的界面 做成类FM那样的 有很多信息可以看的”） ----
   点任意 [data-team]（积分榜、赛程、战报……）打开；我队仍跳“球队”页。整页换成对方主色，五个标签：
     概况 —— 身份卡（主帅/球场/建队/近况）、六项关键数据（带我队对比）、近期赛果与赛程、积分榜邻近区、核心球员
     阵容 —— 该队实际出场的卡（/api/team 的 served），年龄/潜力/身价/周薪按转会市场同一模型估算；可筛位置、点表头排序
     赛程 —— 全季赛程与比分（点已赛场次看战报）、本季逐轮名次走势
     数据 —— 主客场战绩、赛季之最、与我队交手、队内射手/助攻（CPU 每轮记录，与射手榜同源）
     荣誉 —— 现实奖杯展柜 + 现实联赛名次走势（iml_club_history，只有五大联赛球队有；不算本生涯）
   数据都是真的或明确标“估算”；没有的（如他队合同年限、财务）不编。 */
let cpTab = 0, cpGrp = "全部", cpSort = { k: "pos", d: 1 }, cpCtx = null, cpCupPick = -1;
const CP_TABS = ["概况", "阵容", "赛程", "数据", "荣誉", "转会"];      // 转会（M8-W4）：世界里的预算、转入转出、合同

const cpView = (f, tid) => {                               // 一场比赛从 tid 的角度看
  const home = f.home === tid, r = f.result;
  const v = { f, home, opp: home ? f.away : f.home };
  if (r) { v.gf = home ? r.home_goals : r.away_goals; v.ga = home ? r.away_goals : r.home_goals; v.res = v.gf > v.ga ? "W" : v.gf < v.ga ? "L" : "D"; }
  return v;
};
const cpDate = (d) => d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : "";
const cpAvg = (xs) => xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null;
const cpOne = () => 1;
const cpFix = (v, d = 1) => v == null || isNaN(v) ? "—" : (+v).toFixed(d);

/* 数据卡与小图（他队资料页、我队“球队 · 概况”共用）。2026-11-14 用户：“加一些图形”→“别的球队的概况也显示‘我队’、图例不够直观”：
   参照一律是“联赛平均”（不再拿我队比）；每个小图自带说明——刻度两端写字、图例一行、胜平负条里直接写数、实力写“联赛第几强”。 */
const cpTile = (k, v, sub, gfx, cls = "", attr = "") => `<div class="cp-tile ${cls}"${attr}><div class="cp-tt"><small>${k}</small><b class="num">${v}</b><em title="${sub || ""}">${sub || ""}</em></div>${gfx || ""}</div>`;
// 排名：整条联赛刻度（左＝第 1，右＝第 n），前四绿、降级区红，本队高亮；下方写两端与区间含义
function cpLadder(n, pos) {
  const rel = n >= 16 ? 3 : 0;
  return `<div class="cp-ladder">${Array.from({ length: n }, (_, i) => { const p = i + 1;
    return `<i class="${p <= 4 ? "z1" : p > n - rel ? "z3" : ""}${p === pos ? " it" : ""}" title="第 ${p} 名"></i>`; }).join("")}</div>
    <div class="cp-axis"><span class="z1">前四</span>${rel ? `<span class="z3">降级区</span>` : `<span>第 ${n}</span>`}</div>`;
}
// 胜平负比例条，段里直接写场数
function cpWdl(w = 0, d = 0, l = 0) {
  const all = Math.max(1, w + d + l), seg = (k, v, t) => v ? `<i class="${k}" style="flex:${v / all}" title="${v} 场${t}">${v / all >= .14 ? `${v}${t}` : ""}</i>` : "";
  return `<div class="cp-wdl">${seg("W", w, "胜")}${seg("D", d, "平")}${seg("L", l, "负")}</div>`;
}
// 圆环：中间数字，下面一行小字说明是什么
const cpRing = (v, max, txt, color, cap) => `<div class="cp-ring" style="--v:${Math.max(0, Math.min(1, (v || 0) / max)) * 100}${color ? `;--rc:${color}` : ""}"><span class="num">${txt}</span>${cap ? `<small>${cap}</small>` : ""}</div>`;
// 近 10 场每场进/失球小柱；虚线＝联赛场均。上方一行图例
function cpCols(last, key, cls, ref) {
  const mx = Math.max(3, ...last.map((g) => g[key]));
  return `<div class="cp-cap"><span><i class="sw ${cls}"></i>近 ${last.length} 场</span>${ref != null ? `<span><i class="dash"></i>联赛均 ${cpFix(ref)}</span>` : ""}</div>
    <div class="cp-cols ${cls}">${last.map((g) => `<i style="height:${Math.max(6, g[key] / mx * 100)}%" class="${g[key] ? "" : "z"}" title="第 ${g.f.round} 轮 ${g.gf}-${g.ga}"></i>`).join("")}
    ${ref != null ? `<s style="bottom:${Math.min(100, ref / mx * 100)}%"></s>` : ""}</div>`;
}
// 刻度条：两端写最低/最高，实心点＝本队，竖线＝联赛平均
function cpScale(lo, hi, v, avg, fmt = (x) => Math.round(x)) {
  const pct = (x) => Math.max(0, Math.min(100, (x - lo) / Math.max(1e-6, hi - lo) * 100));
  return `<div class="cp-scale"><div class="cp-cap"><span><i class="sdot"></i>本队</span>${avg != null ? `<span><i class="sbar"></i>联赛均 ${fmt(avg)}</span>` : ""}</div><div class="tr"><i class="fill" style="width:${pct(v)}%"></i>${avg != null ? `<b class="avg" style="left:${pct(avg)}%" title="联赛平均 ${fmt(avg)}"></b>` : ""}<i class="dot" style="left:${pct(v)}%"></i></div>
    <div class="cp-axis"><span>最弱 ${fmt(lo)}</span><span>最强 ${fmt(hi)}</span></div></div>`;
}
// 阵容构成：门/后/中/前 堆叠条（by＝cpOne 按人数，否则按占比）
function cpMix(squad, by) {
  const g = { GK: 0, DF: 0, MF: 0, FW: 0 }; squad.forEach((p) => { const k = p.group || grp(p.position); if (g[k] != null) g[k] += by(p); });
  const all = Object.values(g).reduce((s, x) => s + x, 0) || 1;
  return `<div class="cp-mix">${Object.entries(g).map(([k, v]) => `<i class="${k}" style="flex:${v / all}" title="${k} ${Math.round(v / all * 100)}%"></i>`).join("")}</div><div class="cp-mixl">${Object.entries(g).map(([k, v]) => `<span class="${k}">${k} ${by === cpOne ? v : Math.round(v / all * 100) + "%"}</span>`).join("")}</div>`;
}
// 联赛平均与实力排名（两张概况共用）
function cpLeague() {
  const lg = S.table || [], games = lg.reduce((s, r) => s + (r.played || 0), 0);
  const strs = Object.values(S.teams || {}).map((x) => x.strength).filter(Boolean);
  return { goals: games ? lg.reduce((s, r) => s + (r.gf || 0), 0) / games : null, strs, sMin: Math.min(...strs), sMax: Math.max(...strs), sAvg: cpAvg(strs),
    strengthRank: (tid) => 1 + strs.filter((x) => x > (T(tid).strength || 0)).length };
}
// 普通进度条（预算/薪资空间等）：v / max，超出标红
const cpMeter = (v, max, color) => `<div class="cp-meter"><i style="width:${Math.max(0, Math.min(100, (v || 0) / (max || 1) * 100))}%;${color ? `background:${color}` : ""}"></i></div>`;
/* 球场照片（2026-11-14 用户：“接入一下这些球队的球场图片吧 放到概况里”）：身份卡顶部横幅，队徽压在照片下沿；
   横幅上不放署名（2026-11-14 用户：“图片下面的小字去掉”），出处只在大图里：Wikimedia 照片标作者与许可（多数 CC BY / BY-SA 要求署名），StadiumDB 补图标“许可待核”。点照片看大图与完整出处。 */
const cpPhotos = {};
const cpCredit = (ph) => ph.open ? `摄影 ${esc(ph.author || "佚名")} · ${esc(ph.license || "")}` : `图源 ${esc(ph.provider || "未知")} · 许可待核`;
function cpHero(tid, hist) {
  const ph = hist && hist.photo;
  if (!ph) return crest(tid, "xl");
  cpPhotos[tid] = ph;
  return `<div class="cp-hero" data-cpphoto="${tid}" title="${esc(ph.name)} · 点击看大图"><img src="/${esc(ph.img)}" alt="" onerror="this.parentNode.classList.add('nophoto')">
    <span class="cp-hero-st">${esc(ph.name)}</span>${crest(tid, "lg")}</div>`;
}
function cpPhoto(tid) {
  const ph = cpPhotos[tid]; if (!ph) return;
  sound("open");
  const el = document.createElement("div");
  el.className = "cp-lightbox";
  el.innerHTML = `<figure><img src="/${esc(ph.img)}" alt=""><figcaption><b>${crest(tid, "sm")} ${esc(ph.name)}</b><span>${esc(tname(tid))} 主场</span>
    <small>${cpCredit(ph)}${ph.date ? ` · 摄于 ${esc(ph.date)}` : ""}</small><small class="muted">${esc(ph.provider)}${ph.source ? ` · ${esc(ph.source)}` : ""}</small>
    <small class="muted">建筑参考照片，拍摄时间可能较早，不代表本季看台与赞助标识${ph.open ? "" : "；该图源未列开放许可，分发条件待核"}</small></figcaption></figure>`;
  el.onclick = () => { sound("close"); el.remove(); };
  document.body.appendChild(el);
}
addEventListener("click", (e) => { const el = e.target.closest && e.target.closest("[data-cpphoto]"); if (el) { e.stopPropagation(); cpPhoto(+el.dataset.cpphoto); } });
const cpRes = (g) => `<tr data-fx="${g.f.id}"><td class="cp-rd">${g.f.round}</td><td class="c cp-ha">${g.home ? "主" : "客"}</td><td class="name">${crest(g.opp, "sm")} ${esc(tname(g.opp))}</td><td class="n">${g.res ? `<span class="cp-sc ${g.res}">${g.gf}-${g.ga}</span>` : `<span class="muted">${cpDate(g.f.date)}</span>`}</td></tr>`;

async function openTeam(tid) {
  if (tid === me()) { sound("page"); return openSec("squad", 0, { silent: true }); }
  sound("page");
  let t, hist;
  let mk = null;
  try { [t, hist, mk] = await Promise.all([team(tid, true), clubInfo(tid), biz("market").catch(() => null)]); }
  catch (e) { return toast(`球队资料读取失败：${e.message}`); }
  const games = (t.fixtures || []).map((f) => cpView(f, tid));
  const played = games.filter((g) => g.res), upcoming = games.filter((g) => !g.res);
  const real = !!t.served, xi = t.squad.filter((p) => p.starter);
  const sum = (k) => t.squad.reduce((s, p) => s + (p[k] || 0), 0);
  const ages = t.squad.map((p) => p.age).filter((a) => a != null);
  // ref：星级参照（iml_market.star_ref＝3 星的 CA；2026-11-15 起全联赛统一刻度）；t.foreign＝其他联赛的球队（2026-11-15 用户“别的联赛的球队资料点不开”），排名/积分取它自己联赛的表行 t.row
  cpCtx = { tid, t, hist, real, games, played, upcoming, rr: t.foreign ? t.row || {} : row(tid) || {}, ref: mk && !mk.demo ? mk.star_ref : null,
    n: t.foreign ? t.teams_n || 20 : (S.table || []).length || t.teams_n || 20,
    xiAvg: real ? cpAvg(xi.map((p) => p.overall).filter(Boolean)) : null,
    value: t.squad.some((p) => p.value != null) ? sum("value") : null, wage: t.squad.some((p) => p.wage != null) ? sum("wage") : null,
    age: cpAvg(ages),
    loans: mk && !mk.demo && mk.loans && Array.isArray(mk.loans.active) ? mk.loans.active.filter((r) => +r.team === +tid) : [] };   // E390：从我队租来的人
  cpCupPick = -1;
  const rr = cpCtx.rr;
  openLayer(`${crest(tid, "sm")} ${esc(tname(tid))}`, `${esc(t.league_name || S.career.league_name || "")} · 第 ${rr.position || "—"} 名 · ${rr.points ?? 0} 分`,
    `${HALL_DEFS}<div class="pd-wrap cp" style="--club:${tcolor(tid)};--club-ink:${T(tid).ink || "#fff"}"><nav class="pd-nav">${CP_TABS.map((x, i) => `<button class="pd-tab" data-cpt="${i}">${x}</button>`).join("")}</nav><div class="pd-pane" id="cppane"></div></div>`);
  $$("[data-cpt]").forEach((b) => b.onclick = () => { if (+b.dataset.cpt !== cpTab) sound("cursor"); cpShow(+b.dataset.cpt); });
  cpShow(cpTab < CP_TABS.length ? cpTab : 0);
}

function cpShow(i, quiet) {
  cpTab = i;
  $$("[data-cpt]").forEach((b) => b.classList.toggle("on", +b.dataset.cpt === i));
  const pane = $("#cppane"); if (!pane || !cpCtx) return;
  pane.innerHTML = [cpOverview, cpSquad, cpFixtures, cpStats, cpHonours, cpTransfers][i](cpCtx);
  if (cpCtx.t.foreign) $$("[data-fx]", pane).forEach((el) => { el.removeAttribute("data-fx"); el.style.cursor = "default"; });   // 其他联赛只有比分，没有战报
  bindPage(pane); if (!quiet) animate(pane); else $$(".view > *", pane).forEach((x) => { x.style.animation = "none"; });
  cpBind(pane);
}

function cpBind(pane) {
  const c = cpCtx;
  $$("[data-cpg]", pane).forEach((el) => el.onclick = () => { cpGrp = el.dataset.cpg; sound("cursor"); cpShow(1, true); });
  $$("[data-cps]", pane).forEach((el) => el.onclick = () => { const k = el.dataset.cps; cpSort = { k, d: cpSort.k === k ? -cpSort.d : (k === "pos" || k === "age" ? 1 : -1) }; sound("cursor"); cpShow(1, true); });
  $$("[data-cpgo]", pane).forEach((el) => el.onclick = () => { sound("cursor"); cpShow(+el.dataset.cpgo); });
  $$("[data-cpp]", pane).forEach((el) => el.onclick = (e) => { e.stopPropagation(); openRivalPlayer(c.tid, el.dataset.cpp); });     // 他队球员资料
  $$("[data-cpcup]", pane).forEach((el) => el.onclick = () => {
    const i = +el.dataset.cpcup; cpCupPick = cpCupPick === i ? -1 : i; sound("cursor");
    $$("[data-cpcup]", pane).forEach((b) => b.classList.toggle("on", +b.dataset.cpcup === cpCupPick));
    const box = $(".hall-detail", pane); if (box) box.innerHTML = cpCupDetail(c);
  });
  $$("[data-cptr]", pane).forEach((el) => el.onclick = () => {
    hallRange = +el.dataset.cptr; sound("cursor");
    $$("[data-cptr]", pane).forEach((b) => b.classList.toggle("on", +b.dataset.cptr === hallRange)); cpDrawCharts(pane);
  });
  const nx = $(".cp-fx tr.next", pane); if (nx) { const box = nx.closest(".scroll"); box.scrollTop = Math.max(0, nx.offsetTop - box.clientHeight / 2); }
  requestAnimationFrame(() => cpDrawCharts(pane));
}

// 图按实际框大小画（像素坐标，手机两种尺寸都不变形）
function cpDrawCharts(pane) {
  const c = cpCtx; if (!c) return;
  const pb = $(".cp-posbox", pane);
  if (pb) pb.innerHTML = cpPosSvg(c, Math.max(220, pb.clientWidth - 8), Math.max(100, pb.clientHeight - 4));
  const gb = $(".cp-gbox", pane);
  if (gb) gb.innerHTML = cpGoalsSvg(c, Math.max(220, gb.clientWidth - 8), Math.max(50, gb.clientHeight - 4));
  const hb = $(".cp-hallbox", pane);
  if (hb && c.hist) hb.innerHTML = trendSvg({ real: { positions: c.hist.all_positions || c.hist.positions }, seasons: [] }, Math.max(200, hb.clientWidth - 12), Math.max(120, hb.clientHeight - 6));
}

/* ---------- 概况 ---------- */
// 两张概况共用的前五块：排名 / 积分 / 进球 / 失球 / 实力（参照都是联赛平均）；第六块（身价或人数）由调用方给
function cpCoreTiles(tid, rr, n, played, xiAvg) {
  const L = cpLeague(), gp = (rr.played || 0) || 1, last = played.slice(-10), cs = played.filter((g) => g.ga === 0).length;
  const tb = S.table || [], lead = tb[0], second = tb[1];
  const gap = !lead || !rr.position ? "" : rr.position === 1 ? (second ? `领先第二 ${(rr.points || 0) - (second.points || 0)} 分` : "") : `落后榜首 ${(lead.points || 0) - (rr.points || 0)} 分`;
  const rate = rr.played ? (rr.points || 0) / (3 * rr.played) * 100 : 0, str = T(tid).strength || 0;
  return [
    cpTile("联赛排名", rr.position ? `${rr.position}<span>/${n}</span>` : "—", gap, cpLadder(n, rr.position)),
    cpTile("积分", rr.points ?? 0, `${cpFix((rr.points || 0) / gp, 2)}/场`, `${cpRing(rate, 100, `${Math.round(rate)}%`, null, "得分率")}${cpWdl(rr.won, rr.drawn, rr.lost)}`),
    cpTile("进球", rr.gf ?? 0, `场均 ${cpFix((rr.gf || 0) / gp)}`, last.length ? cpCols(last, "gf", "gf", L.goals) : ""),
    cpTile("失球", rr.ga ?? 0, `场均 ${cpFix((rr.ga || 0) / gp)} · 零封 ${cs}`, last.length ? cpCols(last, "ga", "ga", L.goals) : ""),
    cpTile("球队实力", str || "—", `第${L.strengthRank(tid)}强${xiAvg != null ? ` · 首发 ${cpFix(xiAvg)}` : ""}`, L.strs.length ? cpScale(L.sMin, L.sMax, str, L.sAvg) : ""),
  ].join("");
}
// 他队资料页
function cpOverview(c) {
  const { tid, t, hist, rr, played, upcoming } = c;
  // 六块数据卡：前五块与我队概况共用 cpCoreTiles（参照联赛平均，2026-11-14 用户“别的球队的概况也显示我队”）
  const tiles = cpCoreTiles(tid, rr, c.n, played, c.xiAvg) + (c.value != null ? cpTile("阵容身价 · 估算", money(c.value, 0), `周薪 ${kfmt(c.wage)}`, cpMix(t.squad, (p) => p.value || 0))
    : cpTile("阵容人数", t.squad.length, "游戏自带名单", cpMix(t.squad, cpOne)));
  // 2026-11-14 用户：“把积分榜去掉吧 球队详情这里”——右栏只放核心球员
  const key = [...t.squad].sort((a, b) => (b.overall || 0) - (a.overall || 0) || (b.tier || 0) - (a.tier || 0)).slice(0, 8);   // 2026-11-14 用户：核心球员只显示头像
  const top = (t.scorers || [])[0];
  const res = (g) => `<tr data-fx="${g.f.id}"><td class="cp-rd">${g.f.round}</td><td class="c cp-ha">${g.home ? "主" : "客"}</td><td class="name">${crest(g.opp, "sm")} ${esc(tname(g.opp))}</td><td class="n">${g.res ? `<span class="cp-sc ${g.res}">${g.gf}-${g.ga}</span>` : `<span class="muted">${cpDate(g.f.date)}</span>`}</td></tr>`;
  return `<div class="view cp-ov">
    <div class="card cp-id${hist && hist.photo ? " has-photo" : ""}" style="--i:0">${cpHero(tid, hist)}<b class="cp-name">${esc(tname(tid))}</b><small class="muted">${esc(T(tid).latin || "")}</small>
      ${form(rr.form)}
      <div class="pd-list">
        ${hist && hist.coach ? `<div class="pd-kv cp-coach"><span>主帅</span><b>${coachFace(hist.coach)}${esc(hist.coach.name)}</b></div>` : ""}
        ${hist && hist.stadium && !hist.photo ? `<div class="pd-kv"><span>主场</span><b title="${esc(hist.stadium)}">${esc(hist.stadium)}</b></div>` : ""}
        ${hist && hist.founded ? `<div class="pd-kv"><span>建队</span><b>${hist.founded} 年</b></div>` : ""}
        ${hist && hist.total ? `<div class="pd-kv cp-link" data-cpgo="4"><span>主要奖杯</span><b><em class="cp-gold">${hist.total}</em> 座 ›</b></div>` : ""}
        ${c.age != null ? `<div class="pd-kv"><span>平均年龄</span><b>${cpFix(c.age)} 岁</b></div>` : ""}
      </div></div>
    <div class="cp-mid" style="--i:1">
      <div class="cp-tiles">${tiles}</div>
      <div class="card cp-keycard"><div class="ch">核心球员${top && top.goals ? `<span class="cp-topl">${svg("ball", 1.6)}队内射手 <b>${esc(top.name)}</b> <em>${top.goals} 球${top.assists ? ` · ${top.assists} 助` : ""}</em></span>` : ""}<span class="r cp-link" data-cpgo="1">阵容 ›</span></div>
        <div class="cb cp-keys cp-keys2">${key.map((p) => `<div class="cp-key cp-face" data-cpp="${esc(p.pid)}" title="${esc(p.name)} · ${esc(posLabel(p.position) || p.group || "")}${c.real && p.overall ? " · " + p.overall : ""}">${pface(p)}</div>`).join("")}</div></div>
    </div>
    <div class="cp-side" style="--i:2">
      ${played.length ? `<div class="card"><div class="ch">近期赛果<span class="r cp-link" data-cpgo="2">全部 ›</span></div><div class="cb scroll"><table class="cp-mini">${played.slice(upcoming.length ? -5 : -10).reverse().map(res).join("")}</table></div></div>` : ""}
      ${upcoming.length ? `<div class="card"><div class="ch">接下来<span class="r cp-link" data-cpgo="2">赛程 ›</span></div><div class="cb scroll"><table class="cp-mini">${upcoming.slice(0, played.length ? 5 : 10).map(res).join("")}</table></div></div>` : ""}
    </div></div>`;
}

/* ---------- 阵容 ---------- */
const CP_GO = { GK: 0, DF: 1, MF: 2, FW: 3 };
function cpSquad(c) {
  const { t, real } = c;
  const list = t.squad.filter((p) => cpGrp === "全部" || p.group === cpGrp);
  const key = { pos: (p) => (p.starter ? 0 : 10) + (CP_GO[p.group] ?? 9), ovr: (p) => p.overall || p.tier || 0, age: (p) => p.age ?? 99, pot: (p) => (p.potential || [])[1] || 0, value: (p) => p.value || 0, wage: (p) => p.wage || 0 }[cpSort.k] || (() => 0);
  list.sort((a, b) => (key(a) - key(b)) * cpSort.d || (b.overall || 0) - (a.overall || 0));
  const th = (k, label, cls = "") => `<th class="${cls} cp-sort${cpSort.k === k ? " on" : ""}" data-cps="${k}">${label}${cpSort.k === k ? (cpSort.d > 0 ? " ▲" : " ▼") : ""}</th>`;
  const est = list.some((p) => p.value != null);
  const rows = list.map((p) => {
    const tip = [p.filler ? "补位（库里没有该队这个位置的球员）" : "", p.card_type, p.version].filter(Boolean).join(" · ");
    const pot = p.potential ? (p.potential[0] === p.potential[1] ? p.potential[1] : `${p.potential[0]}-${p.potential[1]}`) : "—";
    return `<tr class="cp-prow${p.starter ? "" : " dim"}" data-cpp="${esc(p.pid)}"${tip ? ` title="${esc(tip)}"` : ""}><td>${pos(p.position, p.group)}</td><td class="name">${pface(p)}<b>${esc(p.name)}</b>${p.card_type ? `<i class="cp-ct">${esc(p.card_type)}</i>` : ""}</td>
      ${real ? `<td class="n">${p.age ?? "—"}</td><td>${c.ref != null ? starsHtml(starVal(p.ca, c.ref)) : ovr(p.overall)}</td><td class="n">${c.ref != null && p.ca_pot ? starsHtml(starVal(p.ca_pot[0], c.ref), starVal(p.ca_pot[1], c.ref), "pot") : pot}</td><td class="n">${p.value != null ? money(p.value) : "—"}</td><td class="n">${p.wage != null ? kfmt(p.wage) : "—"}</td>` : `<td>${stars(p.tier)}</td>`}
      <td class="c cp-st">${p.starter ? "首发" : "替补"}</td></tr>`;
  }).join("");
  const grpN = (g) => g === "全部" ? t.squad.length : t.squad.filter((p) => p.group === g).length;
  // E390（玩家：“租借出去……目标球队里也找不到”）：外租是独立培养估算，不进该队比赛名单；在这里列出来，说明在哪、几号归队、到哪召回
  const lrows = cpGrp !== "全部" ? "" : (c.loans || []).map((r) => `<tr class="cp-prow dim"><td><span class="muted fs-s">租借</span></td><td class="name">${pface({ pid: r.card })}<b>${esc(r.name)}</b> <span class="muted fs-s">${esc(r.end || "")} 归队</span></td>`
    + `<td class="muted fs-s" colspan="${real ? 5 : 1}">从${esc(tname(me()))}外租培养 · 估算首发 ${r.starts ?? 0} / 替补 ${r.subs ?? 0}（不在该队比赛名单）· 召回：球员 → 名单</td><td class="c cp-st">租借</td></tr>`).join("");
  return `<div class="view cp-sq">
    <div class="cp-strip" style="--i:0">
      <div class="seg cp-seg">${["全部", "GK", "DF", "MF", "FW"].map((g) => `<button data-cpg="${g}" class="${cpGrp === g ? "on" : ""}">${g === "全部" ? "全部" : g}<i>${grpN(g)}</i></button>`).join("")}</div>
      <span><small>人数</small><b class="num">${t.squad.length}</b></span>
      ${c.age != null ? `<span><small>平均年龄</small><b class="num">${cpFix(c.age)}</b></span>` : ""}
      ${c.xiAvg != null ? `<span><small>首发均分</small><b class="num">${cpFix(c.xiAvg)}</b></span>` : ""}
      ${c.value != null ? `<span><small>身价 · 估算</small><b class="num">${money(c.value, 0)}</b></span><span><small>周薪合计</small><b class="num">${kfmt(c.wage)}</b></span>` : ""}
    </div>
    <div class="card" style="--i:1"><div class="cb scroll"><table class="cp-sqt"><thead><tr>${th("pos", "位置")}<th>球员</th>
      ${real ? `${th("age", "年龄", "n")}${th("ovr", "总评")}${th("pot", "潜力", "n")}${th("value", "身价", "n")}${th("wage", "周薪", "n")}` : th("ovr", "档位")}<th class="c">阵容</th></tr></thead><tbody>${rows}${lrows}</tbody></table></div>
      <div class="pd-foot">${real ? `按该队本季实际出场的卡显示；总评为满级总评${est ? "；身价、周薪、潜力按转会市场同一模型估算" : ""}` : "该队用游戏自带名单：星级为能力档位，没有精确能力值"}</div></div></div>`;
}

/* ---------- 赛程 ---------- */
function cpFixtures(c) {
  const { games, played } = c;
  const nextId = (c.upcoming[0] || {}).f?.id;
  const rows = games.map((g) => `<tr class="${g.f.id === nextId ? "next" : ""}${g.res ? "" : " dim"}${g.opp === me() ? " me" : ""}"${g.res ? ` data-fx="${g.f.id}"` : ""}>
    <td class="cp-rd">${g.f.round}</td><td class="muted">${cpDate(g.f.date)}</td><td class="c cp-ha">${g.home ? "主" : "客"}</td>
    <td class="name" data-team="${g.opp}">${crest(g.opp, "sm")} ${esc(tname(g.opp))}</td>
    <td class="c">${g.res ? `<span class="cp-sc ${g.res}">${g.gf}-${g.ga}</span>` : g.f.id === nextId ? `<span class="cp-nx">下一场</span>` : "—"}</td></tr>`).join("");
  const tr = c.t.pos_trend || [], ps = tr.map((x) => x.pos).filter(Boolean);
  return `<div class="view cp-fxv">
    <div class="card" style="--i:0"><div class="ch">本季赛程<span class="r">${played.length} / ${games.length} 轮已赛</span></div><div class="cb scroll"><table class="cp-fx">${rows}</table></div></div>
    <div class="cp-charts" style="--i:1">
      <div class="card"><div class="ch">名次走势<span class="r">${ps.length ? `最高 第 ${Math.min(...ps)} 名 · 最低 第 ${Math.max(...ps)} 名` : "开赛后显示"}</span></div><div class="cb cp-posbox"></div></div>
      <div class="card"><div class="ch">每轮进失球<span class="r"><i class="lg-dot" style="background:var(--win)"></i>进 <i class="lg-dot" style="background:var(--loss)"></i>失</span></div><div class="cb cp-gbox"></div></div>
    </div></div>`;
}
function cpPosSvg(c, W, H) {
  const tr = (c.t.pos_trend || []).filter((x) => x.pos), N = c.n, R = c.games.length || 38;
  if (!tr.length) return `<div class="empty-note">开赛后按轮显示名次</div>`;
  const L = 22, Rm = 6, Tm = 6, B = 14;
  const x = (r) => L + (r - 1) / Math.max(1, R - 1) * (W - L - Rm), y = (p) => Tm + (p - 1) / Math.max(1, N - 1) * (H - Tm - B);
  const top = Math.min(4, N), rel = N >= 16 ? 3 : 0;
  let g = `<rect x="${L}" y="${Tm}" width="${W - L - Rm}" height="${y(top + .5) - Tm}" class="z-top"/>`;
  if (rel) g += `<rect x="${L}" y="${y(N - rel + .5)}" width="${W - L - Rm}" height="${H - B - y(N - rel + .5)}" class="z-rel"/>`;
  for (const p of [1, Math.round(N / 2), N]) g += `<text x="${L - 4}" y="${y(p) + 3}" class="tl">${p}</text><line x1="${L}" x2="${W - Rm}" y1="${y(p)}" y2="${y(p)}" class="vg"/>`;
  for (let r = 5; r <= R; r += 5) g += `<text x="${x(r)}" y="${H - 3}" class="xl">${r}</text>`;
  const pts = tr.map((p) => `${x(p.round).toFixed(1)},${y(p.pos).toFixed(1)}`).join(" ");
  const last = tr[tr.length - 1];
  return `<svg class="trend cp-pos" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${g}<polyline points="${pts}" class="ln car"/>
    ${tr.map((p) => `<circle cx="${x(p.round).toFixed(1)}" cy="${y(p.pos).toFixed(1)}" r="${p === last ? 3.4 : 1.8}" class="car"><title>第 ${p.round} 轮后 第 ${p.pos} 名</title></circle>`).join("")}
    <text x="${Math.min(W - Rm - 2, x(last.round) + 6)}" y="${y(last.pos) - 5}" class="ct" text-anchor="${x(last.round) > W - 40 ? "end" : "start"}">第 ${last.pos} 名</text></svg>`;
}
function cpGoalsSvg(c, W, H) {
  const p = c.played; if (!p.length) return `<div class="empty-note">开赛后显示</div>`;
  const R = c.games.length || 38, mx = Math.max(3, ...p.map((g) => Math.max(g.gf, g.ga))), mid = H / 2, bw = Math.max(2, (W - 8) / R - 2);
  const x = (r) => 4 + (r - 1) * (W - 8) / R;
  return `<svg class="trend" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><line x1="0" x2="${W}" y1="${mid}" y2="${mid}" class="vg"/>
    ${p.map((g) => `<g><title>第 ${g.f.round} 轮 ${g.home ? "主" : "客"} vs ${esc(tname(g.opp))} ${g.gf}-${g.ga}</title>${g.gf ? `<rect x="${x(g.f.round).toFixed(1)}" y="${(mid - g.gf / mx * (mid - 2)).toFixed(1)}" width="${bw.toFixed(1)}" height="${(g.gf / mx * (mid - 2)).toFixed(1)}" class="gf"/>` : ""}${g.ga ? `<rect x="${x(g.f.round).toFixed(1)}" y="${mid}" width="${bw.toFixed(1)}" height="${(g.ga / mx * (mid - 2)).toFixed(1)}" class="ga"/>` : ""}</g>`).join("")}</svg>`;
}

/* ---------- 数据 ---------- */
function cpStats(c) {
  const { tid, played, games } = c;
  const line = (gs) => { const w = gs.filter((g) => g.res === "W").length, d = gs.filter((g) => g.res === "D").length, l = gs.length - w - d, gf = gs.reduce((s, g) => s + g.gf, 0), ga = gs.reduce((s, g) => s + g.ga, 0); return { n: gs.length, w, d, l, gf, ga, pts: w * 3 + d }; };
  const split = [["主场", line(played.filter((g) => g.home))], ["客场", line(played.filter((g) => !g.home))], ["总计", line(played)]];
  const streak = (ok) => { let best = 0, cur = 0; for (const g of played) { cur = ok(g) ? cur + 1 : 0; best = Math.max(best, cur); } return best; };
  const pick = (cmp) => played.reduce((b, g) => !b || cmp(g, b) ? g : b, null);
  const big = pick((g, b) => g.gf - g.ga > b.gf - b.ga || (g.gf - g.ga === b.gf - b.ga && g.gf > b.gf));
  const worst = pick((g, b) => g.ga - g.gf > b.ga - b.gf || (g.ga - g.gf === b.ga - b.gf && g.ga > b.ga));
  const most = pick((g, b) => g.gf + g.ga > b.gf + b.ga);
  const gm = (g) => g ? `<b data-fx="${g.f.id}" class="cp-link"><span class="cp-sc ${g.res}">${g.gf}-${g.ga}</span> ${g.home ? "主" : "客"} ${esc(tname(g.opp))}</b>` : "<b>—</b>";
  const kv = (k, v) => `<div class="pd-kv"><span>${k}</span>${v}</div>`;
  const rec = played.length ? [
    kv("最大胜利", big && big.res === "W" ? gm(big) : "<b>—</b>"), kv("最惨失利", worst && worst.res === "L" ? gm(worst) : "<b>—</b>"), kv("进球最多的一场", most && most.gf + most.ga ? gm(most) : "<b>—</b>"),
    kv("最长连胜", `<b>${streak((g) => g.res === "W")} 场</b>`), kv("最长不败", `<b>${streak((g) => g.res !== "L")} 场</b>`),
    kv("零封", `<b>${played.filter((g) => g.ga === 0).length} 场</b>`), kv("未能进球", `<b>${played.filter((g) => g.gf === 0).length} 场</b>`),
  ].join("") : `<div class="empty-note">开赛后统计</div>`;
  const h2h = games.filter((g) => g.opp === me());
  const sc = c.t.scorers || [];
  return `<div class="view cp-stv">
    <div class="cp-col" style="--i:0">
      <div class="card"><div class="ch">主客场战绩</div><div class="cb"><table class="cp-mini"><thead><tr><th></th><th class="n">赛</th><th class="n">胜</th><th class="n">平</th><th class="n">负</th><th class="n">进</th><th class="n">失</th><th class="n">分</th></tr></thead>
        <tbody>${split.map(([k, s]) => `<tr${k === "总计" ? ` class="cp-tot"` : ""}><td>${k}</td><td class="n">${s.n}</td><td class="n">${s.w}</td><td class="n">${s.d}</td><td class="n">${s.l}</td><td class="n">${s.gf}</td><td class="n">${s.ga}</td><td class="n"><b>${s.pts}</b></td></tr>`).join("")}</tbody></table></div></div>
      <div class="card"><div class="ch">与我队交手</div><div class="cb">${h2h.length ? `<table class="cp-mini">${h2h.map((g) => `<tr${g.res ? ` data-fx="${g.f.id}"` : ""}><td class="cp-rd">${g.f.round}</td><td class="muted">${cpDate(g.f.date)}</td><td>${g.home ? `${esc(tname(tid))} 主场` : `${esc(tname(me()))} 主场`}</td><td class="n">${g.res ? `<span class="cp-sc ${g.res === "W" ? "L" : g.res === "L" ? "W" : "D"}">${g.home ? `${g.gf}-${g.ga}` : `${g.ga}-${g.gf}`}</span>` : "未赛"}</td></tr>`).join("")}</table><div class="pd-foot">比分按主队在前；颜色是我队的胜负</div>` : `<div class="empty-note">本季不交手</div>`}</div></div>
    </div>
    <div class="card" style="--i:1"><div class="ch">赛季之最</div><div class="pd-list cp-rec">${rec}</div></div>
    <div class="card" style="--i:2"><div class="ch">队内射手<span class="r">进球 · 助攻</span></div><div class="cb scroll">${sc.length ? `<table class="cp-mini">${sc.map((p, i) => `<tr><td class="cp-rd">${i + 1}</td><td class="name">${pface(p)}<b>${esc(p.name)}</b></td><td class="n"><b class="num">${p.goals}</b></td><td class="n muted">${p.assists}</td></tr>`).join("")}</table>` : `<div class="empty-note">还没有进球记录</div>`}</div></div>
  </div>`;
}

/* ---------- 转会（M8-W4）：这支球队在联赛世界里的钱、本季与上季的转入转出、合同到期顺序。数据 /api/team/<id> 的 world（iml_world.club_info） ---------- */
function cpTransfers(c) {
  const w = c.t.world;
  if (!w) return `<div class="view"><div class="card"><div class="empty-note">联赛世界还没有建立（新建游戏后可用）</div></div></div>`;
  const yr = (u) => w.start_year + u, tier = ["", "豪门", "强队", "中游", "弱旅"][w.tier] || "";
  const tiles = [["转会预算", money(w.budget, 1), "var(--gold)"], ["阵容总值", money(w.squad_value, 0)], ["周薪合计", kfmt(w.payroll)], ["周薪上限", kfmt(w.wage_cap)],
    ["本季转入花费", money(w.spent, 1)], ["本季转出收入", money(w.received, 1)]];
  const KIND = { transfer: "转会", sign: "自由身", youth: "青训", release: "放走", retire: "退役" };
  const mv = w.moves.map((m) => `<div class="cp-mv ${m.dir}"><small>${esc(m.date ? m.date.slice(5).replace("-", "/") : `${yr(m.season - 1)}/${String(yr(m.season)).slice(2)} 季末`)}</small>
    <em>${m.dir === "in" ? "转入" : "转出"}</em><b>${esc(m.name)}</b><span>${m.other ? `${m.dir === "in" ? "来自" : "去"} ${esc(tname(m.other) || "")}` : KIND[m.kind] || ""}</span>
    <i>${m.fee ? money(m.fee, 1) : m.kind === "transfer" ? "" : KIND[m.kind] || ""}</i></div>`).join("");
  const G = { G: "门将", D: "后卫", M: "中场", F: "前锋" };
  const ct = w.contracts.filter((p) => p.card).slice(0, 40).map((p) => `<tr${p.until <= w.season ? ' class="cp-exp"' : ""}><td>${G[p.grp] || ""}</td><td class="name"><b>${esc(p.name)}</b></td>
    <td class="n">${p.age}</td><td class="n">${yr(p.until)}</td><td class="n">${kfmt(p.wage)}</td><td class="n"><span class="num" style="color:var(--gold)">${money(p.value, 1)}</span></td></tr>`).join("");
  return `<div class="view" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr)">
    <div class="card" style="--i:0"><div class="ch">财务<span class="r">${tier} · ${w.n} 人${w.style_label ? ` · ${esc(w.style_label)} · 野心 ${"●".repeat(Math.max(1, Math.round((w.ambition || 0) * 5)))}${"○".repeat(5 - Math.max(1, Math.round((w.ambition || 0) * 5)))}` : ""}</span></div><div class="cb">${fmTiles(tiles)}</div>
      <div class="ch">转入与转出<span class="r">本季与上季</span></div><div class="cb scroll">${mv || '<div class="empty-note">还没有转会记录</div>'}</div></div>
    <div class="card" style="--i:1"><div class="ch">合同<span class="r">按到期先后 · 合同至＝该年 6 月</span></div><div class="cb scroll"><table><thead><tr><th>位置</th><th>球员</th><th class="n">年龄</th><th class="n">合同至</th><th class="n">周薪</th><th class="n">身价</th></tr></thead><tbody>${ct}</tbody></table></div></div></div>`;
}

/* ---------- 荣誉 ---------- */
function cpCupDetail(c) {
  const h = c.hist && c.hist.cabinet && c.hist.cabinet[cpCupPick];
  if (!h) return "";
  return `<b>${esc(h.name)}</b><em class="num">×${h.count}</em><span>${esc((h.seasons || []).join("　") || "年份待核")}</span>`;
}
function cpHonours(c) {
  const h = c.hist;
  if (!h) return `<div class="view"><div class="card"><div class="empty-note">这支球队没有收录现实历史资料（目前只有五大联赛球队有）</div></div></div>`;
  const cab = h.cabinet || [];
  const shelf = cab.length ? cab.map((x, i) => `<button class="tro${i === cpCupPick ? " on" : ""}" data-cpcup="${i}" title="${esc(x.name)}${x.last ? ` · 最近 ${esc(x.last)}` : ""}">${trophyArt(x.art || x.id, cupKind(x.id))}<b class="num">${x.count}</b><small>${esc(x.name)}</small></button>`).join("")
    : `<div class="hall-empty">${trophySvg("league")}<span>展柜还在等第一座主要奖杯</span></div>`;
  return `<div class="view v-hall">
    <div class="card hall" style="--i:0"><div class="ch">荣誉展厅<span class="r">${h.total || 0} 座主要奖杯${h.founded ? ` · ${h.founded} 年建队` : ""}${h.stadium ? ` · ${esc(h.stadium)}` : ""}</span></div>
      <div class="hall-room"><div class="hall-shelf">${shelf}</div></div>
      <div class="hall-detail">${cpCupDetail(c)}</div></div>
    <div class="card hall-trend" style="--i:1"><div class="ch">联赛名次走势<span class="r seg">${[[30, "近30季"], [0, "全部"]].map(([v, t]) => `<button data-cptr="${v}" class="${hallRange === v ? "on" : ""}">${t}</button>`).join("")}</span></div>
      <div class="cb cp-hallbox"></div>
      <div class="foot-note"><i class="lg-dot champ"></i>顶级联赛冠军</div></div></div>`;
}

/* ---- 我队 球队 · 概况（2026-11-14 用户：“那把我的球队的详情页也做好点吧 同样是类FM感”） ----
   “球队”分区的第一个标签（左上角队徽进入、任何地方点我队也到这里）。与他队资料页同一套数据卡，参照线换成“联赛平均”；
   多出我们自己才有的：预算与薪资空间（/api/biz/club）、士气/体能、董事会目标与信任、队内射手（卡上记录）、球员年龄/身价（/api/biz/squad）。 */
async function viewClub() {
  const tid = me();
  const [t, hist, club, sq] = await Promise.all([team(tid, true), clubInfo(tid), biz("club").catch(() => null), biz("squad").catch(() => null)]);
  const all = [...t.squad, ...t.reserve], rr = row(tid) || {}, n = (S.table || []).length || 20, gp = (rr.played || 0) || 1;
  const games = (S.schedule || t.fixtures || []).map((f) => cpView(f, tid)), played = games.filter((g) => g.res), upcoming = games.filter((g) => !g.res);
  const last = played.slice(-10), cs = played.filter((g) => g.ga === 0).length;
  const facts = (sq && sq.players) || {}, demo = sq && sq.demo ? `<i class="pd-demo">示例</i>` : "";
  const fv = (p, k) => (facts[String(p.pid)] || {})[k];
  const ages = all.map((p) => fv(p, "age")).filter((a) => a != null), value = all.reduce((s, p) => s + (fv(p, "value") || 0), 0);
  const xi = t.squad.filter((p) => p.starter && p.overall).map((p) => p.overall);
  const cb = club && !club.error ? club : null, bd = cb && cb.board;
  const tiles = cpCoreTiles(tid, rr, n, played, xi.length ? cpAvg(xi) : null) + (value ? cpTile(`阵容身价${demo}`, money(value, 0), `${all.length} 人 · 均龄 ${cpFix(cpAvg(ages))}`, cpMix(all, (p) => fv(p, "value") || 0))
    : cpTile("阵容人数", all.length, "一线队 + 预备队", cpMix(all, cpOne)));
  // 俱乐部状态：预算 / 周薪占上限 / 士气 / 体能
  const wagePct = cb && cb.wage_cap ? cb.weekly_wages / cb.wage_cap : null;
  const status = cb ? `<div class="card cp-club"><div class="ch">俱乐部状态${cb.demo ? `<i class="pd-demo">示例</i>` : ""}<span class="r cp-link" data-tab="finance:0">财务 ›</span></div><div class="cb">
      <div class="cp-kvbar"><span>转会预算</span><b class="num">${money(cb.budget)}</b></div>
      <div class="cp-kvbar"><span>周薪 / 上限</span><b class="num">${kfmt(cb.weekly_wages)}${cb.wage_cap ? ` <small>/ ${kfmt(cb.wage_cap)}</small>` : ""}</b>${wagePct != null ? cpMeter(cb.weekly_wages, cb.wage_cap, wagePct > .95 ? "var(--loss)" : wagePct > .85 ? "var(--draw)" : "var(--win)") : ""}</div>
      <div class="cp-kvbar"><span>本季收支</span><b class="num" style="color:${(cb.season_net || 0) >= 0 ? "var(--win)" : "var(--loss)"}">${(cb.season_net || 0) >= 0 ? "+" : ""}${money(cb.season_net)}</b></div>
      <div class="cp-rings"><div>${cpRing(cb.morale, 100, cb.morale ?? "—", gaugeColor(cb.morale || 0))}<small>士气</small></div><div>${cpRing(cb.fitness, 100, `${cb.fitness ?? "—"}`, gaugeColor(cb.fitness || 0))}<small>体能</small></div>
        ${bd ? `<div>${cpRing(bd.trust, 100, bd.trust ?? "—", gaugeColor(bd.trust || 0))}<small>董事会信任</small></div>` : ""}</div>@@BOARD@@</div></div>` : "";
  const OBJ = { met: ["达成中", "var(--win)"], done: ["已达成", "var(--win)"], chasing: ["追赶中", "var(--draw)"], behind: ["落后", "var(--loss)"], fail: ["未达成", "var(--loss)"] };
  // 董事会：目标 + 各项目标的状态点（悬停看说明），放在俱乐部状态卡底部
  const board = bd ? `<div class="cp-target cp-link" data-tab="home:3" title="董事会 ›"><small>董事会目标</small><b>${esc(bd.target || "—")}</b><em>${esc(bd.verdict || "")}</em>
      <span class="cp-objs">${(bd.objectives || []).map((o) => { const [lbl, col] = OBJ[o.state] || ["—", "var(--ink3)"]; return `<i style="background:${col}" title="${esc(o.text)} · ${lbl}${o.note ? " · " + esc(o.note) : ""}"></i>`; }).join("")}</span></div>` : "";
  const key = [...all].sort((a, b) => (b.overall || 0) - (a.overall || 0)).slice(0, 5);
  const scorers = [...all].filter((p) => p.goals || p.assists).sort((a, b) => (b.goals || 0) - (a.goals || 0) || (b.assists || 0) - (a.assists || 0)).slice(0, 5);
  const trend = (t.pos_trend || []).map((x) => x.pos).filter(Boolean);
  return `<div class="view cp cp-ov cp-mine">
    <div class="card cp-id${hist && hist.photo ? " has-photo" : ""}" style="--i:0">${cpHero(tid, hist)}<b class="cp-name">${esc(tname(tid))}</b><small class="muted">${esc(S.career.league_name || "")} · 第 ${S.career.season || 1} 季</small>
      ${form(rr.form)}
      <div class="pd-list">
        <div class="pd-kv"><span>主帅</span><b>你</b></div>
        ${hist && hist.stadium && !hist.photo ? `<div class="pd-kv"><span>主场</span><b title="${esc(hist.stadium)}">${esc(hist.stadium)}</b></div>` : ""}
        ${hist && hist.founded ? `<div class="pd-kv"><span>建队</span><b>${hist.founded} 年</b></div>` : ""}
        ${hist && hist.total ? `<div class="pd-kv cp-link" data-tab="squad:6"><span>主要奖杯</span><b><em class="cp-gold">${hist.total}</em> 座 ›</b></div>` : ""}
        ${trend.length ? `<div class="pd-kv"><span>本季最高</span><b>第 ${Math.min(...trend)} 名</b></div>` : ""}
      </div></div>
    <div class="cp-mid" style="--i:1">
      <div class="cp-tiles">${tiles}</div>
      <div class="cp-two${upcoming.length && played.length ? "" : " one"}">
        ${played.length ? `<div class="card"><div class="ch">近期赛果<span class="r cp-link" data-tab="season:1">全部 ›</span></div><div class="cb scroll"><table class="cp-mini">${played.slice(upcoming.length ? -5 : -10).reverse().map(cpRes).join("")}</table></div></div>` : ""}
        ${upcoming.length ? `<div class="card"><div class="ch">接下来<span class="r cp-link" data-tab="season:2">日程 ›</span></div><div class="cb scroll"><table class="cp-mini">${upcoming.slice(0, played.length ? 5 : 10).map(cpRes).join("")}</table></div></div>` : ""}
      </div></div>
    <div class="cp-side" style="--i:2">
      ${status.replace("@@BOARD@@", () => board)}
      <div class="card"><div class="ch">${scorers.length ? "队内射手" : "核心球员"}<span class="r cp-link" data-tab="squad:2">球员 ›</span></div><div class="cb cp-keys">
        ${(scorers.length ? scorers : key).map((p) => `<div class="cp-key" data-player="${esc(p.pid)}">${pface(p)}<b>${esc(p.name)}</b>${scorers.length ? `<em class="cp-ga">${p.goals || 0} 球 · ${p.assists || 0} 助</em>` : `${pos(p.position, p.group)}${ovr(p.overall)}`}</div>`).join("")}</div></div>
    </div></div>`;
}

/* ---- 他队球员资料（2026-11-14 用户：“做别的球队的球员详情 ... 能力值和技巧和技能的那些数据不能展示出来 反正就是类FM”） ----
   像 FM 的球探报告：只给身份、身体资料、可踢位置、球探星级（由总评/潜力换算成半星，不给数字）、本季进球助攻、身价/周薪估算与转会要价。
   不显示：具体能力值、能力雷达、技能、球员风格/AI 风格（后端也不返回这些，见 iml_ui._scout_profile）。 */
const cpStars = (v, lo = 60, hi = 100) => { const n = v == null ? 0 : Math.max(.5, Math.min(5, Math.round((v - lo) / (hi - lo) * 10) / 2));
  return `<span class="cp-st5" title="${n} / 5 星"><i style="width:${n / 5 * 100}%"></i></span>`; };
/* hint === undefined：从球队资料的阵容点进来（用已读好的 cpCtx，返回球队资料）。
   hint 是对象：从榜单 / 市场 / 联赛球员库点头像进来（2026-11-15 用户：“头像点不进去”）——用 /api/scout/<卡号> 现取，返回就是关掉这一层；
   hint = { goals, assists }（榜单里已有的本季数，没有的写 null）；tid 为 null＝自由球员。 */
async function openRivalPlayer(tid, pid, hint) {
  const ext = hint !== undefined;
  let c = cpCtx, p = null;
  if (!ext) { if (!c || c.tid !== tid) return; p = c.t.squad.find((x) => String(x.pid) === String(pid)); if (!p) return; sound("page"); }
  else {
    sound("page");
    const [scout, mk0] = await Promise.all([api(`/api/scout/${encodeURIComponent(pid)}`).catch(() => null), biz("market").catch(() => null)]);
    if (!scout || scout.error) return toast(scout && scout.error === "no-card" ? "这名球员游戏里没有卡，没有可看的资料" : "球员资料读取失败");
    p = scout; c = { tid, real: true, ref: mk0 && !mk0.demo ? mk0.star_ref : null, t: { scorers: [] } };
  }
  const mk = await biz("market").catch(() => null);
  let m = mk && !mk.demo && Array.isArray(mk.market) ? mk.market.find((x) => String(x.pid) === String(pid)) : null;
  // 2026-12-06 玩家：“目前不在转会市场名单里”——市场页只下发约 1000 行，名单外的人这里也找不到。不在就按卡号向服务端全量候选查一次（同一真人任一版本）。
  if (!m && mk && !mk.demo && Array.isArray(mk.market)) {
    const r = await post("/api/market/search", { card: pid }).catch(() => null);
    m = r && Array.isArray(r.market) && r.market[0] || null;
    if (m && !mk.market.some((x) => x.id === m.id)) mk.market.push(m);          // 并进缓存：点“去转会市场”时列表里就有这一行
  }
  const sc = ext ? (hint && (hint.goals != null || hint.assists != null) ? hint : null) : (c.t.scorers || []).find((x) => x.name === p.name) || null;
  const seasonVal = (v) => sc && sc[v] != null ? sc[v] : ext ? "—" : 0;
  const clubTag = tid != null ? `<span class="rp-club" data-cpback="1">${crest(tid, "sm")}${esc(tname(tid))}</span>` : `<span class="rp-club">自由球员</span>`;
  const real = c.real && p.overall != null;
  const pot = p.potential ? p.potential[1] : m ? m.potential : null;
  const kv = (k, v) => `<div class="pd-kv"><span>${k}</span><b>${v}</b></div>`;
  const apt = p.aptitude || (p.position ? { [p.position]: 2 } : {});
  const lvl = (k) => k === p.position ? 3 : apt[k] || 0;
  const natural = Object.keys(PD_SPOT).filter((k) => k !== p.position && apt[k] === 2), can = Object.keys(PD_SPOT).filter((k) => apt[k] === 1);
  const role = ext ? "—" : p.starter ? "主力" : "替补";
  const verdict = !real ? "资料有限" : p.overall >= 92 ? "世界级" : p.overall >= 87 ? "顶级球员" : p.overall >= 82 ? "主力级别" : p.overall >= 76 ? "可靠的轮换" : "阵容补充";
  const growth = real && pot != null ? (pot - p.overall >= 4 ? "还有明显成长空间" : pot > p.overall ? "仍有少许提升" : "已接近巅峰") : "";
  const body = `<div class="pd pd2 rp" style="--club:${tid != null ? tcolor(tid) : "var(--gold)"}">
    <div class="card pd-id" style="--i:0">
      ${real ? PD_CARD_BTN(p.pid) : ""}
      <div class="pd-media"><div class="pd-face"><img src="/img/player/${encodeURIComponent(p.pid)}.png" alt="" onerror="this.remove()"></div>${real ? PD_ART : ""}</div>
      <b class="pd-name">${esc(p.name)}</b>
      <div class="pd-tags">${pos(p.position, p.group)}${clubTag}</div>
      <div class="pd-list">${kv("年龄", p.age != null ? `${p.age} 岁` : "—")}${kv("惯用脚", p.foot || "—")}
        ${kv("身高体重", p.height ? `${p.height}cm · ${p.weight || "—"}kg` : "—")}${ext ? "" : kv("队内角色", role)}${p.card_type ? kv("卡种", esc(p.card_type)) : ""}</div>
    </div>
    <div class="card rp-scout" style="--i:1"><div class="ch">球探报告<span class="r">${real ? "按该队本季实际出场的卡" : "游戏自带名单 · 只有档位"}</span></div>
      <div class="cb">
        <div class="rp-row"><small>当前能力</small>${real ? (c.ref != null ? starsHtml(starVal(p.ca, c.ref)) : cpStars(p.overall)) : stars(p.tier)}<b>${verdict}</b></div>
        ${real ? `<div class="rp-row"><small>潜力</small>${c.ref != null ? starsHtml(starVal(p.ca_pot ? p.ca_pot[0] : null, c.ref), starVal(p.ca_pot ? p.ca_pot[1] : null, c.ref), "pot") : cpStars(pot)}<b>${growth}</b></div>` : ""}
        <div class="rp-pos"><div class="rp-vpitch"><i class="mid"></i><i class="circ"></i><i class="box t"></i><i class="box b"></i>
          ${Object.entries(PD_SPOT).map(([k, [x, y]]) => `<span class="pd-spot l${lvl(k)}" style="left:${y}%;top:${100 - x}%">${k}</span>`).join("")}</div>
          <div class="rp-poslist"><div><small>登记位置</small>${pos(p.position, p.group)}</div>${natural.length ? `<div><small>熟练</small>${natural.map((k) => pos(k)).join("")}</div>` : ""}${can.length ? `<div><small>可以胜任</small>${can.map((k) => pos(k)).join("")}</div>` : ""}
            ${p.aptitude ? "" : `<div class="muted fs-s">其他位置资料未知</div>`}</div></div>
      </div>
      <div class="pd-foot">球探只给星级评估，不提供具体能力值、技能与风格。</div></div>
    <div class="pd-side pd-side2" style="--i:2">
      <div class="card"><div class="ch">本季${tid != null ? ` · ${esc(tname(tid))}` : ""}</div><div class="pd-nums">${[["进球", seasonVal("goals")], ["助攻", seasonVal("assists")], ["角色", role]].map(([k, v]) => `<div><b class="num">${v}</b><small>${k}</small></div>`).join("")}</div></div>
      <div class="card"><div class="ch">身价与转会</div><div class="pd-money">
        <div class="pd-bigs"><div class="pd-big val"><small>身价 · 估算</small><b class="num">${p.value != null ? money(p.value) : m ? money(m.value) : "—"}</b></div>
          <div class="pd-big wage"><small>周薪 · 估算</small><b class="num">${p.wage != null ? kfmt(p.wage) : m ? kfmt(m.wage) : "—"}</b></div></div>
        <div class="rp-mk">${m ? `<span>转会要价 <b class="num">${money(m.price)}</b></span><button class="btn pri sm" data-mkgo="${esc(m.id)}">去转会市场</button>`
          : `<span class="muted">${real ? "目前不在转会市场名单里" : "该队使用游戏自带名单，无法求购"}</span>`}</div></div></div>
    </div></div>`;
  openLayer(`${esc(p.name)}`, `${tid != null ? esc(tname(tid)) : "自由球员"} · ${esc(posLabel(p.position) || "")}`, body);
  // 返回音效由按钮自带的 data-sound="back"（00-core 全局监听）播；这里再 sound("back") 会两声叠在一起（2026-11-15 用户：“返回音效太太太大声了”）
  const back = $(".layer .back"); if (back) back.onclick = () => { if (ext) closeLayer(); else openTeam(tid); };      // 外部入口：回到原来的页面
  $$("[data-cpback]").forEach((el) => el.onclick = () => { sound("back"); openTeam(tid); });
  // 2026-11-15 用户：“别的球队的球员，我们也可以点那个渲染卡面功能”——和我方球员详情同一个翻转（pdFlip → 宿主 /img/card/<卡号>.png，card_art 只按卡号与游戏资源合成，
  // 不看是不是我们的卡）。只在 real（该队实际出场的卡，pid 是卡号）时给；游戏自带名单的 pid 是原生球员号，不是卡，不给按钮。
  const lay = $(".layer"); if (lay) $$("[data-card]", lay).forEach((el) => el.onclick = () => pdFlip(lay, p));
}
/* ---- 青训出人的揭晓演出（2026-11-16，E321；用户：“青训出球员的形式就是抽卡”） ----
   通道 → 大门炸开 → 隧道尽头依次揭晓国家 / 主要位置 / 俱乐部 → 夜场里原卡面亮相（app/signing3d.js：three.js PBR + 辉光，
   贴图 / 球场全景 / 音效都是 CC0 素材，见 app/reveal/CREDIT.txt）。
   青训抽到的是卡库里的真实卡：显示这张卡原本的国家、俱乐部队徽和主要位置；能力值和潜力全程不显示（用户 2026-11-16 定）。
   ytReveal(y) 是唯一入口：y = { name, position, pid?, nation: { name, flag? }, club: { id?, name, code?, c? }, tier? }；返回的 Promise 在玩家点“收下”后完成。
   tier 0..5＝六档效果 T2 职业级 / T3 联赛优秀 / T4 世界级 / T5 超级巨星 / T6 足坛传奇 / T7 历史最伟大（signing3d.js 的 TIERS：颜色、彩带、烟花、光束、欢呼逐档加码），由出人规则给，页面上不出现数字。
   青训的出人规则（多久一次、花费、卡从哪来）还没做：现在只有青训页上的“揭晓回放 / 预览”会调它，服务端上线后在出人那一刻调同一个函数。
   没有 WebGL 时直接显示结果。 */
let ytLive = null;
function ytReveal(y) {
  if (ytLive) return ytLive.done;
  const tier = Math.max(0, Math.min(5, y.tier | 0)), nat = y.nation || {}, club = y.club || {}, el = document.createElement("div"); el.id = "sgn"; el.className = `sgn t${tier}`;
  el.innerHTML = `<div class="sgn-scene"></div><div class="sgn-white"></div>
    <div class="sgn-flat"><small>青训新星</small><b>${esc(y.name)}</b><span>${[posLabel(y.position), nat.name, club.name].filter(Boolean).map(esc).join(" · ")}</span></div>
    <button class="btn pri sgn-go" data-sgn-ok>继续</button>
    <div class="sgn-skip">点按跳过</div>`;      // 用户 2026-11-16：名字写在 3D 台子的底栏上，画面中间不放文字和黑色遮罩，右下角只有“继续”；.sgn-flat 只在没有 WebGL 时显示
  document.body.appendChild(el); void el.offsetWidth; el.classList.add("on");
  const white = $(".sgn-white", el), live = ytLive = { el, show: null };
  let finish; live.done = new Promise((res) => { finish = res; });
  const shown = () => el.classList.add("done");
  const close = () => { if (ytLive !== live) return; ytLive = null; document.removeEventListener("keydown", onKey); if (live.show) live.show.dispose(); el.classList.remove("on"); setTimeout(() => el.remove(), 260); finish(); };
  const skip = () => { if (el.classList.contains("done")) return; if (live.show) live.show.skip(); else shown(); };
  const onKey = (e) => { if (e.key === "Escape" || e.key === "Enter" || e.key === " ") { e.preventDefault(); el.classList.contains("done") ? close() : skip(); } };
  document.addEventListener("keydown", onKey);
  el.addEventListener("click", (e) => { if (e.target.closest("[data-sgn-ok]")) { sound("ok"); close(); } else skip(); });
  (async () => {
    try {
      const { SigningReveal } = await import("/signing3d.js");
      if (ytLive !== live) return;
      const tid = me();
      live.show = new SigningReveal($(".sgn-scene", el), { name: y.name, position: posLabel(y.position), tier,
        nation: { name: nat.name || "", flag: nat.flag || (nat.id ? `/reveal/flags/${nat.id}.png` : null) },      // nat.id＝eFootball 国家 id（profile-catalog countries）；旗帜由 tools/make_reveal_flags.py 按 id 生成
        club: { name: club.name || "", crest: club.id ? `/img/emblem/${club.id}.png` : null, code: club.code || "", color: club.c || "#555" },
        myCrest: `/img/emblem/${tid}.png`, myCode: tcode(tid), myColor: tcolor(tid),
        cardUrl: y.pid ? `/img/card/${encodeURIComponent(y.pid)}.png` : null, faceUrl: y.pid ? faceUrl(y.pid) : null,
        cardLive: y.pid ? { webm: `/img/card/${encodeURIComponent(y.pid)}.webm`, over: `/img/card/${encodeURIComponent(y.pid)}.over.png`, MPEG1: window.MPEG1 } : null,      // 动态卡面（同球员详情 pdLive）
        audio: audio(), reduced: REDUCED, onFlash: (v) => { white.style.opacity = v; }, onDone: shown });
      window.__ytShow = live.show;                        // 调试句柄：__ytShow.freeze = 秒 可定格
      await live.show.load();
      if (ytLive !== live) return live.show.dispose();
      live.show.play();
    } catch (e) {
      console.warn("youth reveal unavailable", e);       // 没有 WebGL：不播演出，直接给结果
      el.classList.add("flat"); shown();
    }
  })();
  return live.done;
}
window.__ytReveal = ytReveal;                             // 调试入口：控制台里用任意数据试播
// 预览（青训规则上线前实机上青训页没有学员）：从转会市场里拿真实的卡当样例，三个档位轮着播；不会进队。
const YT_NAT_ZH = { ENG: "英格兰", FRA: "法国", ESP: "西班牙", GER: "德国", ITA: "意大利", BRA: "巴西", ARG: "阿根廷", POR: "葡萄牙", NED: "荷兰", BEL: "比利时" };
let ytSampleI = 0;
// 固定测试卡（用户 2026-11-16 指定 106763760282015，德克兰·赖斯）：预览宿主里它的静态卡面 / 视频 / 透明层齐全，用来看真实动态卡面
const YT_TEST = { pid: 106763760282015, name: "Declan Rice", position: "CMF", nation: { id: 204, name: "英格兰" }, club: { id: 101, name: "阿森纳", code: "ARS", c: "#e8323c" } };
async function ytPreview() {
  const sc = await api(`/api/scout/${YT_TEST.pid}`).catch(() => null);
  if (sc && sc.name) return ytReveal({ name: sc.name, position: sc.position || YT_TEST.position, pid: YT_TEST.pid, tier: [5, 4, 3, 2, 1, 0][ytSampleI++ % 6], nation: YT_TEST.nation, club: YT_TEST.club });
  return ytPreviewMarket();
}
async function ytPreviewMarket() {
  const d = await biz("market").catch(() => null), pool = d && d.market ? d.market.filter((p) => p.pid && p.club && p.club.id) : [];
  const tier = [5, 4, 3, 2, 1, 0][ytSampleI++ % 6];
  if (!pool.length) return ytReveal({ name: "样例球员", position: "CMF", tier, nation: { name: "英格兰" }, club: { name: "样例俱乐部", code: "DEM", c: "#2d6cdf" } });
  const p = pool[(ytSampleI * 7) % pool.length];
  return ytReveal({ name: p.name, position: p.position, pid: p.pid, tier, nation: { name: YT_NAT_ZH[p.nat] || p.nat || "" }, club: { id: p.club.id, name: p.club.name, code: p.club.code, c: p.club.c } });
}
/* ================= 事件绑定（页面内） ================= */
function bindPage(root) {
  $$("[data-team]", root).forEach((el) => el.addEventListener("click", (e) => { e.stopPropagation(); openTeam(+el.dataset.team); }));
  $$("[data-player]", root).forEach((el) => el.addEventListener("click", (e) => { e.stopPropagation(); const d = el.dataset; openPlayer(d.player, d.pfree ? "free" : d.pteam, d.pg != null || d.pa != null ? { goals: d.pg != null ? +d.pg : null, assists: d.pa != null ? +d.pa : null } : null); }));
  $$("[data-fx]", root).forEach((el) => el.addEventListener("click", () => openReport(el.dataset.fx)));
  $$("[data-go]", root).forEach((el) => el.addEventListener("click", () => openSec(el.dataset.go)));
  $$("[data-pgroup]", root).forEach((el) => el.addEventListener("click", () => { pgroup = el.dataset.pgroup; draw(); }));
  $$("[data-pview]", root).forEach((el) => el.addEventListener("click", () => { setPview(el.dataset.pview); draw(); }));
  $$("[data-round]", root).forEach((el) => el.addEventListener("click", () => { histRound = +el.dataset.round; sound("cursor"); draw(); }));
  $$("[data-rep]", root).forEach((el) => el.addEventListener("click", () => { repSel = el.dataset.rep; sound("cursor"); draw(); }));
  $$(".rp-stats", root).forEach(rpBind);                                       // E307 批次B：战报里的球员数据卡（切队 / 点人看热区）
  $$("[data-act=kickoff]", root).forEach((el) => el.addEventListener("click", () => kickoff()));
  $$("[data-act=day]", root).forEach((el) => el.addEventListener("click", () => advanceDay("day")));      // M5-D：只过一天
  $$("[data-act=offgo]", root).forEach((el) => el.addEventListener("click", () => advanceDay()));         // M5-D-c：休赛期继续（走到 6/30）
  $$("[data-act=review]", root).forEach((el) => el.addEventListener("click", () => { sound("page"); openSeasonReview(); }));
  fmDragBind(root);
  $$(".hm-rank tr.me", root).forEach((tr) => { const box = tr.closest(".cb"); if (box) { const d = tr.getBoundingClientRect().top - box.getBoundingClientRect().top; box.scrollTop = Math.max(0, box.scrollTop + d - (box.clientHeight - tr.offsetHeight) / 2); } });   // 排行榜打开时把我队滚到中间
  $$("[data-fm-open]", root).forEach((el) => el.addEventListener("click", () => { sound("page"); fmPicker(); }));
  // 阵容页右侧表（2026-11-18）：点“位置 / 能力”表头排序；预备队行的“换入”（不触发整行的球员详情）
  $$("[data-ln-sort]", root).forEach((el) => el.addEventListener("click", (e) => { e.stopPropagation(); if (lnSort === el.dataset.lnSort) return; lnSort = el.dataset.lnSort; sound("cursor"); quietDraw = true; draw(); }));
  $$("[data-ln-in]", root).forEach((el) => el.addEventListener("click", (e) => { e.stopPropagation(); sound("open"); mkSubstitute(el.dataset.lnIn); }));
  $$("[data-fm-free]", root).forEach((el) => el.addEventListener("click", () => { fmFree = !fmFree; sound("page"); quietDraw = true; draw(); }));
  $$("[data-fm-restore]", root).forEach((el) => el.addEventListener("click", () => { sound("cursor"); fmRestore(); }));
  $$("[data-cal]", root).forEach((el) => el.addEventListener("click", () => { if (!el.dataset.cal) return; calMonth = el.dataset.cal; sound("cursor"); draw(); }));
  bindHall(root);
  rsBind(root);                                                               // E489 球员页：点人换右侧卡片、筛选、排序
  coachBind(root);                                                             // E352 第2批：我的教练页的竞猜 / 进修按钮
  // 经营层页面
  const on = (sel, fn) => $$(sel, root).forEach((el) => el.addEventListener("click", (e) => { e.stopPropagation(); fn(el); }));
  on("[data-tab]", (el) => navLink(el.dataset.tab));
  on("[data-jobs]", () => { sound("page"); openJobs(); });      // E487：其他球队的邀请
  on("[data-bdsack]", (el) => { sound("page"); bdSack(el.dataset.bdsack === "1"); });      // E486：允许被解雇的开关
  on("[data-todo]", (el) => toast(el.dataset.todo));
  on("[data-hms]", (el) => { hmSide = el.dataset.hms; sound("cursor"); hmSwap(); });
  on("[data-ibk]", (el) => { ibxKind = el.dataset.ibk; sound("cursor"); quietDraw = true; draw(); });
  on("[data-ibread]", () => { const its = BIZ.inbox ? BIZ.inbox.items : []; ibxMark(its.filter((x) => x.unread).map((x) => x.id)); its.forEach((x) => { x.unread = false; }); sound("ok"); if ($(".hm-in")) hmSwap(); else { quietDraw = true; draw(); } });
  on("[data-ibx]", (el) => { ibxSel = ibxId(el.dataset.ibx); if (cur.sec === "home" && cur.tab === 1) { sound("cursor"); quietDraw = true; draw(); } else { ibxKind = "all"; openSec("home", 1); } });
  on("[data-mkbid]", (el) => mkBid(+el.dataset.mkbid));
  on("[data-ct]", (el) => ctRenew(el.dataset.ct));
  on("[data-talk]", (el) => ctTalk(el.dataset.talk));
  on("[data-fcup]", (el) => fcUp(el.dataset.fcup));
  on("[data-rel]", (el) => ctRelease(el.dataset.rel));
  on("[data-wagealloc]", () => { sound("page"); wageAllocDialog(); });          // E342：转会预算 ↔ 周薪上限
  on("[data-wd]", async (el) => { const r = await post("/api/market/withdraw", { bid: +el.dataset.wd }); if (mkFail(r)) return; await mkAfter("已撤回报价"); });
  on("[data-ctr]", async (el) => { const r = await post("/api/market/counter", { bid: +el.dataset.ctr }); if (mkFail(r)) return; sound("ok"); await mkAfter(""); mkTerms(+el.dataset.ctr); });   // M6-E1：接受还价＝转会费谈妥，直接进入和球员谈条款
  on("[data-terms]", (el) => { sound("page"); mkTerms(+el.dataset.terms); });
  on("[data-mkfree]", async (el) => { sound("page"); const r = await post("/api/market/free", { card: +el.dataset.mkfree }); if (mkFail(r)) return;   // M8-W4：和自由球员直接谈条款
    delete BIZ.market; delete BIZ.offers; await mkTerms(r.bid); });
  on("[data-mkwatch]", async (el) => { const r = await post("/api/market/watch", { card: +el.dataset.mkwatch }); if (mkFail(r)) return; delete BIZ.market; delete BIZ.offers; sound("cursor"); quietDraw = true; draw(); });
  on("[data-oact]", (el) => offerAct(el.dataset.oact, +el.dataset.oid));
  on("[data-lst]", async (el) => { if (el.dataset.lst === "new") return mkListPicker(); const d = await biz("market"); const own = d && d.own.find((x) => String(x.pid) === el.dataset.lst); if (own) mkListing(own, d); });
  on("[data-unlist]", async (el) => { const r = await post("/api/market/unlist", { card: +el.dataset.unlist }); if (mkFail(r)) return; await mkAfter("已撤牌"); });
  on("[data-sub]", (el) => mkSubstitute(el.dataset.sub));
  on("[data-yt]", async (el) => { const d = await biz("youth"), y = d && (d.academy || []).find((a) => String(a.pid) === el.dataset.yt); if (y && y.reveal) { sound("page"); ytReveal(ytArg(y.reveal)); } });      // E321：青训揭晓回放
  on("[data-ytplay]", () => { sound("page"); ytPlayPending(); });
  on("[data-ytdemo]", () => { sound("page"); ytPreview(); });
  // 2026-11-17 用户“可以做一个放弃青训球员的功能吧”：等待签约的新人在二级菜单里签约 / 免费放弃（ytWaitOpen）；已入队的学员＝走合同解约（同合同页的解约单）
  on("[data-ytwait]", () => { sound("page"); ytWaitOpen(); });
  on("[data-ytrelease]", (el) => { sound("page"); ctRelease(el.dataset.ytrelease); });
  on("[data-sellp]", (el) => mkSellFromPlayers(el.dataset.sellp));
  on("[data-shirt]", (el) => shirtDialog(+el.dataset.shirt, el.dataset.shirtnm, el.dataset.shirtno));   // E390：改球衣号码
  on("[data-loanrc]", async (el) => { const r = await post("/api/loan/recall", { card: +el.dataset.loanrc }); if (mkFail(r)) return; sound("ok"); await mkAfter("球员已归队预备队"); });   // E390：外租球员在全部球员里召回
  { const lgSel = $("[data-mklgsel]", root); if (lgSel) lgSel.onchange = () => { mkLg = +lgSel.value; sound("cursor"); quietDraw = true; draw(); }; }
  on("[data-mklg]", (el) => { mkLg = +el.dataset.mklg; sound("cursor"); quietDraw = true; draw(); });                // 2026-11-15：按联赛筛选（本联赛 / 西甲 / 意甲 / 法甲）
  on("[data-mkp]", (el) => { mkPos = el.dataset.mkp; sound("cursor"); quietDraw = true; draw(); });               // 筛选：安静重画（不重播入场动画）
  on("[data-mko]", (el) => { mkOpt[el.dataset.mko] = !mkOpt[el.dataset.mko]; sound("cursor"); quietDraw = true; draw(); });
  on("[data-mksort]", (el) => { mkSortBy(el.dataset.mksort); sound("cursor"); quietDraw = true; draw(); });        // 2026-11-15：表头升降序
  on("[data-mk]", (el) => { if (mkSel !== +el.dataset.mk) { sound("cursor"); mkSelect(+el.dataset.mk); } });     // 选行：只换详情卡
  on("[data-mkmore]", () => { sound("cursor"); mkMore(); });
  on("[data-mkgo]", (el) => { mkSel = +el.dataset.mkgo; mkResetFilters(); openSec("transfer", 0); });
  // M6-F1 市场筛选 / 对比 / 阵容深度
  on("[data-mkadv]", () => { mkMoreOpen = !mkMoreOpen; sound("cursor"); quietDraw = true; draw(); });
  on("[data-mkpos]", (el) => { const x = el.dataset.mkpos, one = mkF.pos && mkF.pos.length === 1 && mkF.pos[0] === x;
    Object.assign(mkF, one ? { pos: null, posName: "", beat: 0 } : { pos: [x], posName: POS_ZH[x] || x, beat: 0 }); sound("cursor"); quietDraw = true; draw(); });
  on("[data-mkdrop]", (el) => { mkDrop(el.dataset.mkdrop); sound("cursor"); quietDraw = true; draw(); });
  on("[data-mkclear]", () => { mkResetFilters(); sound("cursor"); quietDraw = true; draw(); });
  on("[data-mkwatchf]", () => { mkF.watch = !mkF.watch; sound("cursor"); quietDraw = true; draw(); });
  on("[data-mkcmp]", (el) => { sound("page"); mkCompare(+el.dataset.mkcmp); });
  on("[data-chg]", () => { repChgOpen = !repChgOpen; sound("cursor"); quietDraw = true; draw(); });                  // M7-G4 本轮变化展开 / 收起
  on("[data-rep-menu]", (el) => repMenu(el));
  on("[data-wllg]", (el) => { wlLg = +el.dataset.wllg; wlSel = null; sound("cursor"); quietDraw = true; draw(); });   // 2026-11-15：联赛球员库切换联赛
  on("[data-wl]", (el) => { wlSel = +el.dataset.wl; sound("cursor"); quietDraw = true; draw(); });
  on("[data-fas]", (el) => { faSort = el.dataset.fas; sound("cursor"); quietDraw = true; draw(); });                  // M8-W4 自由球员排序                  // M8-W0 联赛球员库
  on("[data-wls]", (el) => { wlSort = el.dataset.wls; sound("cursor"); quietDraw = true; draw(); });
  on("[data-brief]",() => { sound("page"); openBrief(); });
  on("[data-ps-sort]", (el) => { const [scope, k] = el.dataset.psSort.split(":");                                       // 2026-11-29 球员页 / 合同页排序（记住上次）
    if (scope === "players") { plSort = psNext(rsOnce || plSort, k); rsOnce = ""; psSave("mlPlayersSort", plSort); }
    sound("cursor"); quietDraw = true; draw(); });
  on("[data-lu-auto]",(el) => { el.disabled = true; luAuto().finally(() => { el.disabled = false; }); });             // 2026-11-29 首发为空时自动选择首发
  on("[data-lu-assist]",(el) => { sound("page"); luAssist(el.dataset.luAssist || undefined); });                  // M6-F2 阵容助手
  on("[data-dpu]", (el) => dpPick(el.dataset.dpu));
  on("[data-dpmk]", (el) => dpMarket(el.dataset.dpmk));
  $$("[data-mkf]", root).forEach((el) => el.addEventListener("change", () => { mkF[el.dataset.mkf] = el.value.trim(); quietDraw = true; draw(); }));     // 数字框失焦 / 回车后才筛
  $$("[data-mkcan]", root).forEach((el) => el.addEventListener("change", () => { mkF.can = el.checked; quietDraw = true; draw(); }));
  const q = $("#mk-q", root); if (q) { let tm = 0; q.addEventListener("input", () => { clearTimeout(tm); tm = setTimeout(() => { mkF.q = q.value; mkRefilter(); }, 220); }); }   // 搜索：只换表格与详情，不重画整页（保住输入焦点）
  const planBody = () => ({ days: wk.filter((x) => x.kind !== "match" && !x.fixed).map((x) => x.kind === "intense" ? "high" : x.kind), focus: focusK });
  const realTraining = () => trainReal;
  on("[data-tpl]", (el) => { sound("cursor"); trTemplate(el.dataset.tpl); });                                   // M7-G1
  on("[data-tauto]", () => { sound("cursor"); trAuto(); });
  on("[data-trestore]", () => { sound("cursor"); trRestore(); });
  on("[data-day]", (el) => { if (trainReal) return trDayMenu(+el.dataset.day, el); const x = wk[+el.dataset.day]; x.kind = CYCLE[(CYCLE.indexOf(x.kind) + 1) % CYCLE.length]; sound("cursor"); if (realTraining()) trainSave("/api/training/plan", planBody()); quietDraw = true; draw(); });
  on("[data-focus]", (el) => { if (realTraining()) { if (!el.classList.contains("on")) { sound("cursor"); trSavePlan({ focus: el.dataset.focus }); } return; } if (focusK === el.dataset.focus) return; focusK = el.dataset.focus; sound("cursor"); quietDraw = true; draw(); });
  on("[data-ind]", async (el) => {
    const d = await biz("training"); if (!d || d.demo) return;
    if (d.goals) return trGoalMenu(el.dataset.ind, el);                       // M7-G2：菜单选目标（旧宿主没有 goals 才循环）
    const p = d.players.find((x) => String(x.pid) === el.dataset.ind); if (!p) return;
    const opts = [null, ...(p.position === "GK" ? IND_GK : IND_FIELD)], at = p.individual ? opts.indexOf(p.cat) : 0;
    const nextCat = opts[(Math.max(0, at) + 1) % opts.length];
    sound("cursor"); el.disabled = true;
    trainSave("/api/training/individual", { card: p.pid, category: nextCat }).then((ok) => { if (ok) { quietDraw = true; draw(); } });
  });
  on("[data-ifo]", (el) => { const i = +el.dataset.ifo, curF = el.textContent; ifocus[i] = FOCI[(FOCI.indexOf(curF) + 1) % FOCI.length]; el.textContent = ifocus[i]; sound("cursor"); });
  const tb = $("#tablebox", root), mr = tb && $("tr.me", tb);
  if (mr) tb.scrollTop = Math.max(0, mr.offsetTop - tb.clientHeight / 2);
}

/* ================= 外壳 ================= */
function tabBadge(sec, i) {
  const ib = BIZ.inbox, mk = BIZ.market || BIZ.offers, sq = BIZ.squad;      // E355：“继续”后主页只重读轻量 offers，报价角标同样来自它
  let n = 0;
  if (sec === "home" && i === 1 && ib) n = ib.items.filter((m) => m.unread).length;
  if (sec === "transfer" && i === 2 && mk) n = mk.offers.incoming.filter((o) => o.state === "pending").length;
  if (sec === "squad" && i === 2 && sq) n = Object.values(sq.players).filter((p) => p.injury).length;      // 伤病并进“球员”（UI 评估第二档）：角标跟到球员标签
  return n ? `<span class="b">${n}</span>` : "";
}
// 顶栏塞不下就依次收：先去掉可选的“冬窗/近况”，还不够再收联赛栏的“第 x / y 轮”，保证最右边的“下一场”按钮完整（真机字体比预览宽）
// E360（2026-11-18 用户：“侧栏顶栏…限制我们的空间”）：二级页签并进顶栏，所以“挤”先表现为页签行放不下（要横向滑动）。
// 依次收数据块，页签仍放不下才让它横向滑动；队徽与“下一场”按钮永远完整。
// 用户（同日看预览后）：联赛与排名合成“联赛标志＋名次”，资金只写金额——这两块已经很小、始终显示；能收的只剩 k1 去转会窗/近况
function fitTop() {
  const t = $(".top"); if (!t) return;
  const steps = ["k1", "k2", "k3"];                          // k2 收紧页签间距，k3 再去掉资金块前的图标和“下一场”的箭头
  t.classList.remove(...steps);
  const sub = $("#subnav", t);
  // 不能只看 scrollWidth（体验评审 U01：根文档宽 740 时按钮右边界仍到 751）：直接量最右侧按钮的真实边界
  const over = () => { const g = t.querySelector(".go"), lim = Math.min(t.getBoundingClientRect().right - (parseFloat(getComputedStyle(t).paddingRight) || 0), innerWidth);
    return (sub && sub.offsetParent !== null && sub.scrollWidth > sub.clientWidth + 1) || t.scrollWidth > t.clientWidth + 1 || (g && g.getBoundingClientRect().right > lim + 0.5); };
  for (const c of steps) { if (!over()) break; t.classList.add(c); }
  fitTabsHint();
}
// 页签行横向滑动时右边缘渐隐，提示右边还有页签（滑到底就不渐隐）
// E365（2026-11-18 用户：“能不能做成可以左右滑动的…特别窄的屏幕会点不到一些界面”）：手指本来就能滑；补上鼠标滚轮/拖动（PC 预览、模拟器），
// 左边也渐隐（提示左边还有页签）
function fitTabsHint() {
  const s = $("#subnav"); if (!s) return;
  s.classList.toggle("more", s.scrollWidth - s.clientWidth - s.scrollLeft > 2);
  s.classList.toggle("less", s.scrollLeft > 2);
  if (s.dataset.hint) return;
  s.dataset.hint = "1"; s.addEventListener("scroll", fitTabsHint, { passive: true });
  s.addEventListener("wheel", (e) => {                      // 竖向滚轮 → 横向滑动（放得下就不拦）
    if (s.scrollWidth <= s.clientWidth + 1) return;
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (!d) return;
    e.preventDefault(); s.scrollLeft += d * (e.deltaMode === 1 ? 32 : 1);
  }, { passive: false });
  let drag = null;                                          // 鼠标按住拖动；拖过 5px 就吞掉松手那一下点击，免得误切页签
  s.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse" || e.button !== 0 || s.scrollWidth <= s.clientWidth + 1) return; drag = { x: e.clientX, l: s.scrollLeft, moved: false }; });
  addEventListener("pointermove", (e) => { if (!drag) return; const dx = e.clientX - drag.x; if (!drag.moved && Math.abs(dx) < 5) return; drag.moved = true; s.classList.add("dragging"); s.scrollLeft = drag.l - dx; });
  addEventListener("pointerup", () => { if (!drag) return; const moved = drag.moved; drag = null; s.classList.remove("dragging");
    if (!moved) return; const eat = (ev) => { ev.stopPropagation(); ev.preventDefault(); };   // 只吞紧跟着的这一次点击（在别处松手就没有点击，下一拍撤掉）
    s.addEventListener("click", eat, { capture: true, once: true }); setTimeout(() => s.removeEventListener("click", eat, { capture: true }), 0); });
}
addEventListener("resize", () => fitTop());
// 球员头像预取：后台把自己阵容的头像排进头像队列的最低优先级（宿主有内存+磁盘缓存，之后各页面秒出）；屏幕上的头像永远先加载。
// 2026-11-14：不再预取整个转会市场（新档时几百张没缓存的头像会占住宿主唯一的 Python 线程，页面数据跟着卡）——市场头像滚到才加载。
const faceSeen = new Set();
function prefetchFaces(pids) {
  const q = [...new Set(pids.filter(Boolean).map(String))].filter((p) => !faceSeen.has(p));
  q.forEach((p) => faceSeen.add(p));
  FACE.low.push(...q); facePump();
}
function prefetchSquadFaces() {
  team(me()).then((t) => prefetchFaces([...t.squad.filter((p) => p.starter), ...t.squad.filter((p) => !p.starter), ...t.reserve.slice(0, 20)].map((p) => p.pid))).catch(() => {});
}
// M6-E1（评审 §8.3）：顶栏写“可用”（余额减去已承诺给报价 / 谈判中的转会费），悬停看三个数
const budgetTip = (c) => { const r = c.wage_alloc ? c.wage_alloc.reserved : 0;          // E342：划给周薪的预留也写进提示
  return c.committed || r ? `财务 · 余额 ${money(c.budget, 1)}${c.committed ? ` · 已承诺 ${money(c.committed, 1)}` : ""}${r ? ` · 划给周薪 ${money(r, 1)}` : ""} · 可用 ${money(c.available, 1)}` : "财务"; };
// 顶栏转会窗块（E360 用户：“太占空间了”）：短写“夏窗 1 天后 / 夏窗剩 7 天”，全句进悬停提示
const winTip = (w) => `${w.kind === "winter" ? "冬窗" : "夏窗"}${w.open ? `${w.days} 天后关闭` : `${w.days} 天后开启`}`;
const winStat = (w) => `<div>${w.open ? (w.kind === "winter" ? "冬窗剩" : "夏窗剩") : w.kind === "winter" ? "冬窗" : "夏窗"}</div><span class="num" style="color:var(--blue)">${w.days}</span><div>${w.open ? "天" : "天后"}</div>`;
async function renderShell() {
  if (CUP) return renderCupShell();          // E408 选秀杯赛：精简外壳（88-cup.js）
  // 性能（2026-11-14）：外壳只等顶栏要的俱乐部和通知；最重的市场与球队数据放到后台读（读完补上标签角标），不再拖慢第一屏
  const [club, inbox] = await Promise.all([biz("club"), biz("inbox")]);
  Promise.all([biz("market"), biz("squad")]).then(() => refreshBadges()).catch(() => {});
  const c = S.career, r = row(me()) || {}, n = S.next;
  document.documentElement.style.setProperty("--club", c.club_color || "#2c3038");
  document.documentElement.style.setProperty("--club-ink", c.club_ink || "#fff");
  const nextTxt = n ? `${n.home === me() ? "主场" : "客场"} · ${esc(tname(n.home === me() ? n.away : n.home))}` : c.finished ? "赛季已结束" : "暂无比赛";
  const unread = inbox ? inbox.items.filter((m) => m.unread).length : 0;
  const win = club && club.window;
  // 顶栏（同原型）：俱乐部斜切色块 / 轮次 / 排名 / 资金 / 转会窗 / 通知 / 下一场；经营数据取不到时资金与转会窗换成积分与近况
  const mid = club
    ? `<div class="stat money jump" data-jump="finance:0" role="button" tabindex="0" title="${club.committed || (club.wage_alloc && club.wage_alloc.reserved) ? "可用资金" : "转会预算"} · ${budgetTip(club)}">${svg("coin")}<span class="num" data-k="top-budget" data-to="${club.available ?? club.budget}">${money(club.available ?? club.budget)}</span></div>
       <div class="stat opt jump" data-jump="season:2" role="button" tabindex="0" title="${winTip(win)} · 查看日程表">${winStat(win)}</div>`
    : `<div class="stat jump" data-jump="season:0" role="button" tabindex="0" title="积分榜"><div>积分</div><span class="num" data-k="top-pts" data-to="${r.points || 0}">${r.points || 0}</span></div><div class="stat opt"><div>近况</div>${form(r.form)}</div>`;
  $("#app").innerHTML = `<div class="app">
    <header class="top">
      <button class="brand" title="${esc(tname(me()))} · 球队：阵容、球员、合同" aria-label="${esc(tname(me()))} · 球队：阵容、球员、合同">${crest(me())}</button>
      <nav class="subnav" id="subnav"></nav><div class="tools" id="tools"></div><div class="fill"></div>
      <div class="stat lgbar jump" data-jump="season:0" role="button" tabindex="0" title="${esc(c.league_name)} · 第 ${c.current_round} / ${c.rounds_total} 轮 · 排名 ${r.position || "—"}（积分榜）" aria-label="${esc(c.league_name)} 排名 ${r.position || "—"}">${lgLogo() || svg("cal")}<span class="num" data-k="top-rank" data-to="${r.position ?? ""}">${r.position || "—"}</span></div>
      ${mid}
      ${inbox ? `<button class="bell" id="bell" title="通知中心" data-sound="open">${svg("bell")}${unread ? `<i>${unread}</i>` : ""}</button>` : ""}
      <button class="simbtn" id="simbtn" title="不亲自上场，直接模拟这场比赛" ${euroToday() || (n && isMatchDay()) ? "" : "disabled"}>${svg("bolt", 1.8)}<span>模拟</span></button>
      <button class="go${euroToday() ? ` eu ${euCls()}` : ""}" data-act="kickoff" ${n || c.finished || euroToday() ? "" : "disabled"}>${goHtml()}</button>
    </header>
    <nav class="rail"><div class="ind" id="rind"></div>
      ${Object.entries(SECTIONS).map(([k, s]) => `<button class="ri" data-sec="${k}">${svg(k, 1.7)}${s.t}</button>`).join("")}
      <div class="sp"></div><button class="ri ri-menu" id="tosettings" title="设置">${svg("gear", 1.7)}设置</button></nav>
    <main class="main"><div class="page" id="page"></div>
      <aside class="drawer" id="drawer"><div class="ch" style="padding:10px">通知中心<button class="r" id="dall">全部 ›</button></div><div class="cb scroll inbox">${inbox ? inbox.items.map((m) => msgHtml(m, `data-ibx="${m.id}" style="cursor:pointer"`)).join("") : ""}</div></aside></main></div>`;
  $$(".ri[data-sec]").forEach((b) => b.onclick = () => openSec(b.dataset.sec));
  // 顶栏数据直达：联赛 → 赛程结果，排名 / 积分 → 积分榜，转会预算 → 财务
  $$(".top .jump").forEach((el) => { const go = () => { sound("page"); navLink(el.dataset.jump); };
    el.onclick = go; el.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } }; });
  $(".brand").onclick = () => openSec("squad");
  $("#tosettings").onclick = () => { sound("open"); openSettings(); };
  fitTop(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTop);
  prefetchSquadFaces();
  $(".go").onclick = () => (euroToday() ? kickoff() : !S.next && S.career.finished ? (offWalk() ? advanceDay() : openSeasonReview()) : kickoff());   // M5-D-c：休赛期先走到 6/30；E341 欧战比赛日和联赛一样直接开球（kickoff 内转欧战）
  $("#simbtn").onclick = () => { if (!$("#simbtn").disabled) { sound("page"); euroToday() ? openEuroSim() : openSim(); } };
  if ($("#bell")) $("#bell").onclick = (e) => { e.stopPropagation(); const d = $("#drawer"); d.classList.toggle("open"); if (!d.classList.contains("open")) sound("close"); };
  $("#dall").onclick = () => { $("#drawer").classList.remove("open"); openSec("home", 1); };
  $$("#drawer [data-ibx]").forEach((el) => el.onclick = () => { ibxSel = ibxId(el.dataset.ibx); ibxKind = "all"; $("#drawer").classList.remove("open"); openSec("home", 1); });
  $$(".top [data-to]").forEach(countUp);
  openSec(cur.sec, cur.tab, { silent: true, redraw: true });
}
document.addEventListener("click", (e) => { const d = $("#drawer"); if (d && d.classList.contains("open") && !e.target.closest("#drawer, #bell")) { d.classList.remove("open"); sound("close"); } });

// 2026-11-13：去掉“退出”按钮。独立大师联赛进入后只能重启游戏回主游戏（切回会让下次从卡3进联赛出新手教程）；
// 面板用手机返回键收起。closePanel 宿主接口仍在，界面不再调用。

/* ================= 没有赛季：选联赛 / 球队开新赛季 ================= */
const pick = { leagues: null, comp: null, team: null, busy: false, error: "", mode: "new", draft: "real", tiers: {} };
// E369：新建游戏可选“真实世界”（原玩法）或“全球梦幻选秀”（九个联赛所有球队各抽 26 人，宿主 iml_fantasy）。档次说明读 /api/fantasy/tier/<队>。
const FD_FLOOR = (pa) => (pa >= 170 ? "超级巨星" : pa >= 155 ? "世界级" : "联赛优秀");
function pickTier(tid) {
  if (pick.tiers[tid] !== undefined) return pick.tiers[tid];
  pick.tiers[tid] = null;
  api(`/api/fantasy/tier/${tid}`).then((t) => { pick.tiers[tid] = t && !t.error ? t : false; if (screen === "pick" && pick.team === tid) drawPick(); }).catch(() => { pick.tiers[tid] = false; });
  return null;
}
function pickDraftNote(tm) {
  // E404：洗牌选秀（宿主 iml_shuffle）。有未完成的选秀时先提示继续
  if (pick.sd && pick.sd.status && pick.sd.status !== "none")
    return `<div class="pk-fd pk-sd"><b>未完成的洗牌选秀</b><span>${esc((pick.leagues || []).flatMap((l) => l.teams).find((x) => x.id === pick.sd.me) ? tzh((pick.leagues || []).flatMap((l) => l.teams).find((x) => x.id === pick.sd.me)) : "")} · ${pick.sd.status === "drafting" ? `第 ${Math.min(pick.sd.round + 1, pick.sd.of)} / ${pick.sd.of} 轮` : "已选完，待开始生涯"}，进度已保存。</span><button class="btn pri" id="psdgo" data-sound="ok">继续选秀 ›</button></div>`;
  if (pick.draft === "shuffle")
    return `<div class="pk-fd"><b>洗牌选秀</b><span>本联赛所有球队一起选秀：600 名真人球员分成和球队数一样多的组，每轮从手上的组里挑 1 人，然后整组传给下一队，共 26 轮（门将 3 / 后卫 8 / 中场 9 / 前锋 6）。所有球队机会均等；其他联赛照常自动分配。选完才开档，中途可以离开、下次继续。</span></div>`;
  if (pick.draft !== "fantasy") return "";
  const t = tm ? pickTier(tm.id) : null;
  const floor = t ? t.floor.map(([pa, n]) => `${FD_FLOOR(pa)}及以上 ×${n}`).join("、") : "";
  return `<div class="pk-fd"><b>全球梦幻选秀</b><span>九个联赛的所有球队同规则各抽 26 人（门将 3 / 后卫 8 / 中场 9 / 前锋 6），年龄 17–23 岁；只抽这一次，不能重抽。${t ? ` 本队档次 <em class="fd-tier t${t.tier}">${esc(t.name)}</em>，保底：${esc(floor)}。` : tm ? " 正在读取本队档次…" : " 选一支球队查看档次与保底。"}弱队抽到顶级潜力的机会明显更小。</span></div>`;
}
async function renderPick() {
  document.documentElement.style.setProperty("--club", "#2c3038");
  if (pick.leagues === null) {
    $("#app").innerHTML = `<div class="loading-screen">正在载入联赛…</div>`;
    try { pick.leagues = (await api("/api/season/options")).leagues || []; } catch (e) { pick.leagues = []; }
    if (pick.leagues.length && pick.comp === null) pick.comp = (pick.leagues.find((l) => l.comp === 113) || pick.leagues[0]).comp;
  }
  if (pick.mode === "new") { try { const v = await api("/api/shuffle"); pick.sd = v && !v.error ? v : null; } catch (e) { pick.sd = null; } }      // E404：未完成的洗牌选秀
  drawPick();
}
function drawPick() {
  const L = pick.leagues || [];
  if (!L.length) {
    $("#app").innerHTML = `<div class="pick"><header><b>独立大师联赛</b><span>还没有赛季</span></header><div class="empty-note">联赛列表暂时不可用</div><footer></footer></div>`;
    return;
  }
  const lg = L.find((l) => l.comp === pick.comp) || L[0], tm = lg.teams.find((x) => x.id === pick.team);
  // 2026-11-13 重做：队徽完整显示（旧规则 .tm span 把队徽外框也拉伸裁掉了）、联赛标志、实力条（相对本联赛最强队）、选中用球队色
  const top = Math.max(1, ...lg.teams.map((x) => x.strength)), low = Math.min(...lg.teams.map((x) => x.strength));
  const pct = (v) => Math.round(25 + 75 * (v - low) / Math.max(1, top - low));
  const code = (x) => esc((x.short || x.latin || "?").slice(0, 3).toUpperCase());
  const emb = (x, cls = "") => `<span class="pk-crest ${cls}"><img src="/img/emblem/${x.id}.png" alt="" onerror="this.parentNode.classList.add('fb')"><i>${code(x)}</i></span>`;
  const logo = (l) => l.logo ? `<img class="pk-lgo" src="/img/comp/L${l.logo}.png" alt="" onerror="this.remove()">` : `<i class="pk-lgo blank"></i>`;
  if (pick.draft === "shuffle") pick.draft = "real";      // 用户 2026-11-27“大师联赛里的去掉吧”：洗牌选秀移到选秀联盟（E408）；未完成的旧会话仍可“继续选秀”
  $("#app").innerHTML = `<div class="pick pk2${pick.mode === "new" && (pick.draft !== "real" || (pick.sd && pick.sd.status && pick.sd.status !== "none")) ? " pk-fdm" : ""}"><header><div class="mn-brand sm"><b>73</b><span>${WORDMARK}</span></div><b class="pk-t">${pick.mode === "new" ? "新建游戏" : "新赛季"}</b><span>选择联赛与执教球队</span>${pick.mode === "new" ? `<span class="pk-mode" role="radiogroup">${[["real", "真实世界"], ["fantasy", "全球梦幻选秀"]].map(([k, n]) => `<button class="${pick.draft === k ? "on" : ""}" data-draft="${k}" role="radio" aria-checked="${pick.draft === k}">${n}</button>`).join("")}</span>` : ""}<button class="btn" id="pback" data-sound="back">‹ 主菜单</button></header>
    ${pick.mode === "new" ? pickDraftNote(tm) : ""}
    <div class="body"><div class="lgs scroll">${L.map((l) => `<button class="lg${l.comp === lg.comp ? " on" : ""}" data-comp="${l.comp}">${logo(l)}<span>${esc(l.name)}</span><i>${l.teams.length}</i></button>`).join("")}</div>
      <div class="tms scroll">${lg.teams.map((x, i) => `<button class="tm${x.id === pick.team ? " on" : ""}" data-tid="${x.id}" style="--i:${Math.min(i, 24)}">${emb(x)}<span class="tn"><b>${esc(tzh(x))}</b><span class="pk-bar"><i style="width:${pct(x.strength)}%"></i></span></span><em class="num" title="实力">${x.strength}</em></button>`).join("")}</div></div>
    <footer>${pick.error ? `<span class="dn">${esc(pick.error)}</span>` : tm ? `<span class="pk-sel">${emb(tm, "sm")}<span><b>${esc(tzh(tm))}</b><small>${logo(lg)}${esc(lg.name)} · 实力 ${tm.strength} · 联赛第 ${lg.teams.indexOf(tm) + 1}</small></span></span>` : `<span class="pk-hint">点一支球队</span>`}
      <button class="btn pri" id="pstart" data-sound="ok" ${tm && !pick.busy ? "" : "disabled"}>${pick.busy ? (pick.draft === "fantasy" && pick.mode === "new" ? "正在为全世界选秀…" : pick.draft === "shuffle" && pick.mode === "new" ? "正在建立选秀池…" : "正在创建…") : pick.draft === "fantasy" && pick.mode === "new" ? "开始选秀 ›" : pick.draft === "shuffle" && pick.mode === "new" ? "开始洗牌选秀 ›" : "开始赛季 ›"}</button></footer></div>`;
  if ($("#psdgo")) $("#psdgo").onclick = () => { if (typeof sdOpen === "function") sdOpen(); };
  $$("[data-draft]").forEach((b) => b.onclick = () => { if (pick.busy) return; pick.draft = b.dataset.draft; pick.error = ""; sound("cursor"); drawPick(); });
  if (tm) { const c = (S && S.teams && S.teams[String(tm.id)] || {}).c; if (c) document.documentElement.style.setProperty("--club", c); }
  $$(".lg").forEach((b) => b.onclick = () => { pick.comp = +b.dataset.comp; pick.team = null; pick.error = ""; sound("cursor"); drawPick(); });
  $$(".tm[data-tid]").forEach((b) => b.onclick = () => { pick.team = +b.dataset.tid; pick.error = ""; sound("cursor"); drawPick(); });
  $("#pstart").onclick = startSeason;
  $("#pback").onclick = toMenu;
}
const PICK_FAIL = { "season-active": "已经有一个赛季在进行", "roster-data-unavailable": "球员名单资源尚未准备好，请更新游戏后重试", "native-roster-incomplete": "本队可用原生球员不足23人，暂时无法执教", "no-ml-profile": "还没有大师联赛存档", busy: "正在进入比赛，稍后再试", "unknown-team": "这支球队暂时不能执教", "archive-failed": "没能归档当前生涯，存档没有改动，请重试", "fantasy-failed": "全球选秀没能完成，存档没有改动，请重试", "bad-mode": "未知的开档模式", "squad-failed": "没能建立本队阵容，请重试或换一支球队" };
async function startSeason() {
  if (pick.busy || pick.team == null) return;
  pick.busy = true; drawPick();
  if (pick.mode === "new" && pick.draft === "shuffle") {        // E404：先建选秀会话，选完（#sd 里“开始生涯”）才开档
    try { pick.error = ""; await sdStart(pick.team, pick.comp); }
    catch (e) { pick.error = e.message; }
    finally { pick.busy = false; if (screen === "pick" && !SD) drawPick(); }
    return;
  }
  try {
    // 新建游戏：POST /api/game/new（宿主 iml_host.new_game：归档当前生涯后开第 1 季）；旧宿主没有这个动作时退回 newSeason
    const fantasy = pick.mode === "new" && pick.draft === "fantasy";
    let r = await post("/api/game/new", fantasy ? { team: pick.team, comp: pick.comp, mode: "fantasy" } : { team: pick.team, comp: pick.comp });
    if (fantasy && r && r.reason === "unknown-action") throw new Error("当前游戏版本还不支持全球梦幻选秀，请更新后重试");
    if (fantasy && r && r.ok && r.mode !== "fantasy") throw new Error("当前游戏版本还不支持全球梦幻选秀：已按真实世界开档");
    if (r && r.reason === "unknown-action") {
      if ((pick.leagues || []).some((l) => l.comp === pick.comp && l.requires_competition))
        throw new Error("当前游戏版本尚未接入所选联赛，请更新后重试");
      const h = host();
      if (!(h && h.newSeason)) throw new Error("（预览）这里由宿主创建赛季");
      r = JSON.parse(h.newSeason(pick.team));
    }
    if (!r || !r.ok) throw new Error(PICK_FAIL[r && r.reason] || (r && r.error) || "没能开始赛季，请重试");
    pick.leagues = null; pick.team = null; cur = { sec: "home", tab: 0 };
    for (const k of Object.keys(BIZ)) delete BIZ[k];
    screen = "game";
    sound("ok");
    await refresh(true);
    if (fantasy && typeof fdOpen === "function") await fdOpen();       // E369：进生涯前揭晓我方 26 人
  } catch (e) { pick.error = e.message; }
  finally { pick.busy = false; if (screen === "pick") drawPick(); }
}

/* ================= 全球梦幻选秀：揭晓我方 26 人（E369，2026-11-18） =================
   规格 outputs/reference/INDEPENDENT_MASTER_LEAGUE_GLOBAL_FANTASY_DRAFT_2026-11-18.md §7。
   阵容在新建生涯时已由宿主一次定好（iml_fantasy：九个联赛所有球队同规则）；这里只读 GET /api/fantasy，翻牌不抽签。
   分 4 批（门将 3 / 后卫 8 / 中场 9 / 前锋 6），批内按档次由低到高翻开（好牌留到最后）。逐张翻（点牌或“下一张”）、揭晓本批、跳过全部。
   进度只记一个数（已翻开几张，POST /api/fantasy/revealed，只增不减）：关掉、重进、重复点都接着同一份结果。
   卡面显示：名字、位置、生涯年龄、当前能力与球探潜力（星级；精确潜力不出现）。世界级档以上单张翻开时播青训同款 3D 揭晓（ytReveal；E385 起含世界级）。
   保底换来的人标“已达成保底”，不冒充自然抽中。 */
let FD = null;
const FD_TIER = ["职业级", "联赛优秀", "世界级", "超级巨星", "足坛传奇", "历史最伟大"];
// E385（用户 2026-11-22“梦幻选秀世界级球员不出动画”）：原门槛 tier>=3 只从超级巨星起播，世界级（tier 2）落进普通翻牌；改为世界级起播 3D 揭晓
const FD_REVEAL_TIER = FD_TIER.indexOf("世界级");
const fdStar = (ca) => Math.max(0.5, Math.min(5, Math.round((3 + (ca - 148) / 14) * 2) / 2));      // 绝对刻度：3 星＝CA148，一星 14 CA（同 iml_ability.STAR_MID/STAR_STEP）
async function fdOpen(force) {
  // E408 2026-11-27 用户：“选秀完成之后进入赛事，居然还有之前梦幻选秀揭晓卡片的环节…取消了吧”——选秀杯赛的阵容在选秀里已经看过，不再揭晓
  if (typeof CUP !== "undefined" && CUP) return false;
  let d;
  try { d = await api("/api/fantasy"); } catch (e) { return false; }
  if (!d || d.mode !== "fantasy" || !(d.cards || []).length) return false;
  if (!force && d.done >= d.cards.length) return false;
  FD = { d, done: Math.min(d.done | 0, d.cards.length), batch: 0, busy: false, saved: d.done | 0 };
  FD.batch = fdBatchOf(FD.done);
  fdDraw();
  return true;
}
function fdBatches() {           // [{grp, name, from, to}] 在 cards 里的区间
  let i = 0;
  return FD.d.batches.map((b) => { const from = i; i += FD.d.cards.filter((c) => c.grp === b.grp).length; return { ...b, from, to: i }; });
}
function fdBatchOf(n) { const B = fdBatches(); const k = B.findIndex((b) => n < b.to); return k < 0 ? B.length - 1 : k; }
function fdCard(c, i) {
  const open = i < FD.done, t = Math.max(0, Math.min(5, c.tier | 0));
  if (!open) return `<button class="fd-c back t${t}" data-fdi="${i}" style="--i:${i}"><span class="fd-bk"><b>73</b><i>${esc(FD.d.batches.find((b) => b.grp === c.grp).name)}</i></span></button>`;
  const lo = fdStar(c.pot[0]), hi = fdStar(c.pot[1]);
  return `<div class="fd-c open t${t}${c.floor ? " fl" : ""}" style="--i:${i}">
    <div class="fd-art"><i class="fd-ini">${esc(initials(c.name))}</i>${c.pid ? `<img src="/img/card/${encodeURIComponent(c.pid)}.png" alt="" onerror="this.replaceWith(Object.assign(document.createElement('img'),{src:'${faceUrl(c.pid)}',className:'fd-face',onerror(){this.remove()}}))">` : ""}</div>
    <div class="fd-info"><b>${esc(c.name)}</b><span>${pos(c.position || "", "")} <em>${c.age} 岁</em></span>
      <div class="fd-st"><span><i>能力</i>${starsHtml(fdStar(c.ca))}</span><span><i>潜力</i>${starsHtml(lo, hi, "pot")}</span></div>
      <small class="fd-tn">${esc(FD_TIER[t])}${c.floor ? ` · <u>已达成保底</u>` : ""}</small></div></div>`;
}
function fdDraw() {
  const d = FD.d, B = fdBatches(), b = B[FD.batch], all = FD.done >= d.cards.length;
  let el = $("#fd");
  if (!el) { el = document.createElement("div"); el.id = "fd"; document.body.appendChild(el); }
  const floor = (d.rules.floor || []).map(([pa, n]) => `${pa >= 170 ? "超级巨星" : pa >= 155 ? "世界级" : "联赛优秀"}及以上 ×${n}`).join("、");
  el.innerHTML = `<div class="fd-top"><div><b>${d.draft === "shuffle" ? (typeof CUP !== "undefined" && CUP ? "选秀杯赛 · 我的阵容" : "洗牌选秀 · 我的阵容") : "全球梦幻选秀"}</b><span>${crest(d.team, "sm")}${esc(tname(d.team))}${d.draft === "shuffle" ? ` · ${d.rules.squad} 人` : ` · 档次 <em class="fd-tier t${d.tier}">${esc(d.tier_name)}</em> · ${d.rules.squad} 人 · 年龄 ${d.rules.age[0]}–${d.rules.age[1]} 岁${floor ? ` · 保底：${esc(floor)}` : ""}`}</span></div>
      <span class="fd-n num">${FD.done}/${d.cards.length}</span></div>
    <nav class="fd-tabs">${B.map((x, k) => `<button class="${k === FD.batch ? "on" : ""}${FD.done >= x.to ? " ok" : ""}" data-fdb="${k}" ${FD.done < x.from && k !== FD.batch ? "disabled" : ""}>${esc(x.name)} <i>${Math.max(0, Math.min(x.to, FD.done) - x.from)}/${x.to - x.from}</i></button>`).join("")}</nav>
    <div class="fd-grid scroll">${d.cards.slice(b.from, b.to).map((c, j) => fdCard(c, b.from + j)).join("")}</div>
    <footer class="fd-ft"><span class="muted">${all ? "全部揭晓！其他球队的阵容可在世界 / 球队 / 球探页查看" : "点牌翻开，好牌在每批最后"}</span>
      <span class="fd-bt">${all ? `<button class="btn pri" data-fdgo data-sound="ok">进入生涯 ›</button>`
        : `<button class="btn" data-fdskip>跳过全部</button><button class="btn" data-fdbatch ${FD.done >= b.to ? "disabled" : ""}>揭晓本批</button><button class="btn pri" data-fdnext>${FD.done >= b.to ? "下一批 ›" : "下一张"}</button>`}</span></footer>`;
  el.classList.add("on");
  $$("[data-fdi]", el).forEach((x) => x.onclick = () => fdFlip(+x.dataset.fdi));
  $$("[data-fdb]", el).forEach((x) => x.onclick = () => { FD.batch = +x.dataset.fdb; sound("cursor"); fdDraw(); });
  const q = (s) => $(s, el);
  if (q("[data-fdnext]")) q("[data-fdnext]").onclick = () => FD.done >= b.to ? (FD.batch = Math.min(B.length - 1, FD.batch + 1), sound("page"), fdDraw()) : fdFlip(FD.done);
  if (q("[data-fdbatch]")) q("[data-fdbatch]").onclick = () => fdTo(b.to, false);
  if (q("[data-fdskip]")) q("[data-fdskip]").onclick = () => fdTo(d.cards.length, false);
  if (q("[data-fdgo]")) q("[data-fdgo]").onclick = fdClose;
}
async function fdFlip(i) {
  if (FD.busy || i !== FD.done) return i > FD.done ? fdFlip(FD.done) : null;     // 只能按顺序翻：点后面的牌也是翻下一张
  const c = FD.d.cards[i];
  if ((c.tier | 0) >= FD_REVEAL_TIER && typeof ytReveal === "function") {        // 世界级及以上：3D 揭晓（同青训）
    FD.busy = true;
    // 国籍与卡上的原俱乐部同青训揭晓；卡上没有俱乐部（国家队卡、传奇卡）时不写我们自己的队徽（用户 2026-11-18），给空俱乐部：3D 台子画 reveal/crest_generic.png 通用队徽
    const club = c.club && c.club.id ? { ...c.club, code: c.club.code || tcode(c.club.id), c: tcolor(c.club.id) } : { name: "", code: "", c: "#555" };
    try { await ytReveal({ name: c.name, position: c.position, pid: c.pid, tier: c.tier, nation: c.nation || {}, club }); }
    catch (e) { /* 演出失败不影响结果 */ }
    FD.busy = false;
  } else sound(c.tier >= 2 ? "ok" : "cursor");
  return fdTo(i + 1, true);
}
async function fdTo(n, one) {
  FD.done = Math.max(FD.done, Math.min(n, FD.d.cards.length));
  if (!one) sound("ok");
  const B = fdBatches();
  if (FD.done >= B[FD.batch].to && FD.done < FD.d.cards.length && !one) FD.batch = fdBatchOf(FD.done);
  fdDraw();
  fdSave();
}
let fdSaving = null;
async function fdSave() {        // 进度写回宿主（失败不要紧：下次进来从已保存的位置接着翻，结果不变）
  if (fdSaving || FD.done <= FD.saved) return;
  const n = FD.done;
  fdSaving = post("/api/fantasy/revealed", { done: n }).then((r) => { if (r && r.ok) FD.saved = Math.max(FD.saved, r.done | 0); }).catch(() => {}).finally(() => { fdSaving = null; if (FD && FD.done > FD.saved) fdSave(); });
}
function fdClose() {
  const el = $("#fd");
  if (el) { el.classList.remove("on"); setTimeout(() => el.remove(), 220); }
  FD = null;
}
window.__fdOpen = fdOpen;                 // 调试 / 回看入口：__fdOpen(true)
/* ================= 编辑器 · 期一：全知视图（E462，2026-12-06）=================
   用户：“如果我们搞一个类似FM的核武的这种工具麻烦吗”→“先出核武方案”→“开工期一”→“编辑器放在‘我的’这里吧”→“编辑器就不能做成手机的UI风格嘛”。
   方案 outputs/reference/IML_EDITOR_PLAN.md。现在是“我的手机”（53-coach.js）里的第 5 个应用：右侧应用栏“编辑器”，iOS 深色风格，左列表右详情（同“竞猜”）。
   只读：真实 CA / PA（其他页面只给球探区间）、合同、周薪、身价、伤病，以及各俱乐部的预算、周薪上限和最缺的位置。
   数据 POST /api/editor/view（iml_editor.view；1.1.x 由覆盖层注册，不改冻结的 iml_host / iml_biz）。行是数组，列名在 d.cols。
   点列表行只换右侧详情、改筛选只换列表（不整页重画：保住滚动位置和搜索框焦点）。样式在本文件的 ED_CSS（类名 edp- 前缀，ml.css 不动）。
   期二（2026-12-06 用户：“编辑器加一些功能吧：修改球员能力值 / 修改玩家球队 周薪 转会费”“能力值是改属性啊 就是改原生属性 射门 加速 速度这种”）：
   我队球员详情里改原生能力（26 项，/api/editor/player|ability|ability/undo，下一场开赛刷新名单后进比赛），
   俱乐部页“我队”里改转会预算和周薪上限（/api/editor/money|money/undo）。每次修改都能单独撤销；新建游戏会把能力修改一起还原。 */
ICON.editor = '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.8"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/>';
if (typeof COACH_APPS !== "undefined" && !COACH_APPS.some((a) => a[0] === "editor")) COACH_APPS.push(["editor", "编辑器", "editor", "#ff453a"]);
let edData = null, edAt = 0, edLoading = null;
const ED_TTL = 60000;                         // 一分钟内重进复用同一份数据（真实存档约 6,500 人、700 KB，读一次要排进宿主唯一的 Python 线程）
const edF = { lg: 0, g: "", st: "", cond: "", q: "", sort: "pa", club: null };
let edTab = "players", edSel = null, edClubSel = null, edLimit = 120;
const ED_G = { G: "GK", D: "DF", M: "MF", F: "FW" };
const ED_GZH = { G: "门将", D: "后卫", M: "中场", F: "前锋" };
const ED_GC = { G: "#ff9f0a", D: "#0a84ff", M: "#30d158", F: "#ff453a" };
const ED_TIER = ["", "豪门", "强队", "中游", "弱旅"];
const ED_CSS = `<style>
.edp-head{display:flex;align-items:center;gap:10px;margin-bottom:8px;flex:none}
.edp-q{flex:1;min-width:90px;max-width:260px;height:28px;border:0;border-radius:9px;background:#1c1c1e;color:#fff;font:inherit;font-size:12.5px;padding:0 10px 0 28px;outline:none;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238e8e93' stroke-width='2.4' stroke-linecap='round'%3E%3Ccircle cx='11' cy='11' r='6.5'/%3E%3Cpath d='M16 16l4.5 4.5'/%3E%3C/svg%3E");background-repeat:no-repeat;background-size:14px;background-position:9px 50%}
.edp-q::placeholder{color:#636366}
.edp-n{font-size:11px;color:#8e8e93;white-space:nowrap}
.edp-fl{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin-bottom:8px;flex:none;align-items:center}.edp-fl::-webkit-scrollbar{display:none}
.edp-ch{flex:none;border:0;border-radius:14px;background:#1c1c1e;color:#d1d1d6;font:inherit;font-size:11.5px;font-weight:600;padding:5px 11px;cursor:pointer;white-space:nowrap}
.edp-ch.cph-on{background:#0a84ff;color:#fff}
.edp-sel{flex:none;display:inline-flex;align-items:center;gap:5px;border:0;border-radius:14px;background:#1c1c1e;color:#d1d1d6;font:inherit;font-size:11.5px;font-weight:600;padding:5px 9px 5px 11px;outline:none;cursor:pointer;white-space:nowrap}.edp-sel.cph-on{background:#0a84ff;color:#fff}
.edp-sel i{font-style:normal;font-size:9px;opacity:.7;transition:transform .15s}.edp-sel.open i{transform:rotate(180deg)}
.edp-menu{position:fixed;z-index:9999;min-width:150px;max-height:280px;overflow-y:auto;background:rgba(44,44,46,.97);border-radius:13px;box-shadow:0 10px 30px rgba(0,0,0,.55);padding:4px 0;
  font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;font-size:13px;color:#fff;scrollbar-width:none;animation:edpMenu .14s ease-out;transform-origin:top left}
.edp-menu::-webkit-scrollbar{display:none}
.edp-menu button{display:flex;align-items:center;gap:8px;width:100%;border:0;background:none;color:inherit;font:inherit;text-align:left;padding:9px 14px;cursor:pointer}
.edp-menu button+button{box-shadow:inset 0 .5px 0 rgba(255,255,255,.1)}
.edp-menu button:active{background:rgba(255,255,255,.1)}
.edp-menu button b{width:14px;flex:none;color:#0a84ff;font-weight:700}
@keyframes edpMenu{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}}
.edp-body{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:12px}
.edp-list,.edp-dt{min-height:0;overflow-y:auto;scrollbar-width:none;border-radius:12px}.edp-list::-webkit-scrollbar,.edp-dt::-webkit-scrollbar{display:none}
.edp-list{background:#1c1c1e}
.edp-r{position:relative;display:flex;align-items:center;gap:10px;padding:8px 12px;cursor:pointer}
.edp-r+.edp-r::before{content:"";position:absolute;top:0;left:56px;right:0;height:1px;background:#38383a}
.edp-r:active,.edp-r.cph-on{background:#2c2c2e}
.edp-pos{flex:none;display:inline-flex;min-width:30px;height:20px;padding:0 4px;border-radius:6px;font-size:10px;font-weight:700;align-items:center;justify-content:center;color:#fff;vertical-align:middle}
.edp-pf{width:34px;height:34px;margin:0}.edp-pf.big{width:52px;height:52px}
.edp-pos.sm{min-width:0;height:15px;padding:0 4px;border-radius:4px;font-size:9px;margin-right:5px;vertical-align:1px}
.edp-nm{flex:1;min-width:0}.edp-nm b{display:block;font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.edp-nm small{display:block;font-size:10.5px;color:#8e8e93;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.edp-ab{flex:none;text-align:right;font-variant-numeric:tabular-nums;line-height:1.15}.edp-ab b{font-size:17px;font-weight:700}.edp-ab small{display:block;font-size:10px;color:#8e8e93}
.edp-hi{color:#ffd60a}.edp-up{color:#30d158}.edp-red{color:#ff453a}
.edp-tg{display:inline-block;margin-left:5px;padding:0 5px;border-radius:5px;font-size:9.5px;font-weight:700;vertical-align:1px}
.edp-tg.me{background:rgba(255,214,10,.18);color:#ffd60a}.edp-tg.fa{background:rgba(48,209,88,.18);color:#30d158}.edp-tg.inj{background:rgba(255,69,58,.2);color:#ff453a}
.edp-more{padding:10px;text-align:center;font-size:12px;color:#0a84ff;cursor:pointer}
.edp-hero{display:flex;align-items:center;gap:11px;padding:4px 4px 10px}
.edp-hero b{display:block;font-size:18px;font-weight:700;line-height:1.2}.edp-hero small{display:block;font-size:11.5px;color:#8e8e93;margin-top:3px}
.edp-tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:8px}
.edp-tiles div{background:#1c1c1e;border-radius:12px;padding:8px 11px}.edp-tiles small{display:block;font-size:10.5px;color:#8e8e93}.edp-tiles b{font-size:22px;font-weight:700;font-variant-numeric:tabular-nums}
.edp-bar{height:5px;border-radius:3px;background:#3a3a3c;margin:2px 4px 12px;overflow:hidden;position:relative}
.edp-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:3px}
.edp-empty{padding:26px 12px;text-align:center;color:#8e8e93;font-size:12.5px;line-height:1.6}
.edp-lnk{color:#0a84ff}
.edp-abg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;background:#38383a;border-radius:12px;overflow:hidden;margin-bottom:8px}
.edp-abr{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:2px 4px;background:#1c1c1e;padding:6px 6px 5px;min-width:0}
.edp-abr>span{flex:1 0 100%;min-width:0;font-size:11.5px;line-height:1.25;color:#c7c7cc;text-align:center;overflow-wrap:anywhere}   /* 2026-12-06 用户：“属性编辑字体显示不全”——名字独占一行，按钮在下一行 */
.edp-abr>small{flex:none;font-size:10px;color:#8e8e93;font-variant-numeric:tabular-nums}
.edp-abr.ch{background:#1f2a3a}
.edp-st{flex:none;width:22px;height:22px;border:0;border-radius:6px;background:#2c2c2e;color:#fff;font:inherit;font-size:14px;line-height:1;cursor:pointer;padding:0}
.edp-st:active{background:#48484a}
.edp-in{flex:none;width:34px;height:22px;border:0;border-radius:6px;background:transparent;color:#fff;font:inherit;font-size:13px;font-weight:700;text-align:center;font-variant-numeric:tabular-nums;padding:0;outline:none;-moz-appearance:textfield}
.edp-in::-webkit-outer-spin-button,.edp-in::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
.edp-in:focus{background:#2c2c2e}
.edp-act{display:flex;gap:8px;margin:0 0 10px;flex-wrap:wrap}
.edp-btn{flex:1;min-width:0;border:0;border-radius:10px;background:#0a84ff;color:#fff;font:inherit;font-size:12.5px;font-weight:600;padding:8px 10px;cursor:pointer}
.edp-btn.sec{background:#2c2c2e;color:#d1d1d6}.edp-btn[disabled]{opacity:.5}
.edp-mi{width:86px;height:26px;border:0;border-radius:8px;background:#2c2c2e;color:#fff;font:inherit;font-size:13px;text-align:right;padding:0 8px;outline:none;font-variant-numeric:tabular-nums}
.edp-msg{font-size:11.5px;margin:0 2px 8px;color:#30d158}.edp-msg.err{color:#ff453a}
.edp-ed{font-size:11.5px;line-height:1.45}.edp-ed small{display:block;color:#8e8e93;font-size:10px}
.edp-ud{flex:none;border:0;background:none;color:#0a84ff;font:inherit;font-size:12px;cursor:pointer;padding:0 0 0 8px}
</style>`;
const edAb = new Map();                         // 我队卡 → /api/editor/player 的回答（能力、CA/PA、修改记录）
let edDraft = {}, edDraftCard = null, edBusy = false, edMsg = null;
const edAbColor = (v) => v >= 90 ? "#30d158" : v >= 80 ? "#a3e635" : v >= 70 ? "#ffd60a" : v >= 60 ? "#ff9f0a" : "#ff453a";
const edWhen = (id) => { const n = parseInt((/^editor:([0-9a-z]+)/.exec(String(id)) || [])[1], 36); if (!n) return ""; const d = new Date(n); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
async function edLoadAb(card) {
  const r = await post("/api/editor/player", { card });
  edAb.set(card, r && !r.error ? r : { error: (r && r.error) || "读取失败" });
  return edAb.get(card);
}
const edMsgHtml = () => edMsg ? `<div class="edp-msg${edMsg.err ? " err" : ""}">${esc(edMsg.text)}</div>` : "";
function edAbHtml(p) {
  const a = edAb.get(p.card);
  if (!a) {
    edLoadAb(p.card).then(() => { if (edData && edSel === p.key) edUpdate({ detail: true, keep: true }); });
    return `<div class="cph-cap">能力值</div><div class="cph-grp"><div class="edp-empty">正在读取能力…</div></div>`;
  }
  if (a.error) return `<div class="cph-cap">能力值</div><div class="cph-grp"><div class="edp-empty">${esc(a.error)}</div></div>`;
  const dr = edDraftCard === p.card ? edDraft : {}, n = Object.keys(dr).length;
  const rows = a.abilities.map((x) => {
    const v = dr[x.i] ?? x.value, ch = v !== x.value;
    return `<div class="edp-abr${ch ? " ch" : ""}"><span>${esc(x.name)}</span>${ch ? `<small>${x.value}→</small>` : ""}<button class="edp-st" data-edab="${x.i}" data-edd="-1">−</button>`
      + `<input class="edp-in" type="number" inputmode="numeric" min="1" max="${a.max}" value="${v}" data-edabin="${x.i}" style="color:${edAbColor(v)}"><button class="edp-st" data-edab="${x.i}" data-edd="1">+</button></div>`;
  }).join("");
  const eds = (a.edits || []).slice(0, 12).map((e) => {
    const txt = Object.entries(e.deltas).map(([i, d]) => `${esc((a.abilities.find((x) => x.i === +i) || {}).name || i)} ${d > 0 ? "+" : ""}${d}`).join("，");
    return `<div class="cph-row"><span class="edp-ed">${txt || "—"}<small>${edWhen(e.id)}</small></span>${e.undone ? `<span class="cph-val">已撤销</span>` : `<button class="edp-ud" data-edabundo="${esc(e.id)}">撤销</button>`}</div>`;
  }).join("");
  return `<div class="cph-cap">能力值（原生属性）</div>${edMsgHtml()}<div class="edp-abg">${rows}</div>
    <div class="edp-act">${n ? `<button class="edp-btn" data-edabsave="1"${edBusy ? " disabled" : ""}>保存 ${n} 项修改</button><button class="edp-btn sec" style="flex:none" data-edabdrop="1">放弃</button>`
      : `<button class="edp-btn sec" data-edaball="5">全部 +5</button><button class="edp-btn sec" data-edaball="-5">全部 −5</button>`}</div>
    ${eds ? `<div class="cph-cap">修改记录</div><div class="cph-grp">${eds}</div>` : ""}
    <p class="cph-note">改的是卡上的原生能力（1～${a.max}），下一场比赛开赛时进比赛；CA 会跟着变，潜力 PA 不变。新建游戏会还原。</p>`;
}
function edMoneyHtml(d) {
  const m = d.money;
  if (!m) return "";
  const eds = (m.edits || []).slice(0, 12).map((e) => {
    const txt = e.kind === "cap" ? `周薪上限 ${e.cap_k > 0 ? "+" : "−"}${kfmt(Math.abs(e.cap_k))}` : `转会预算 ${e.amount > 0 ? "+" : "−"}${money(Math.abs(e.amount), 1)}`;
    return `<div class="cph-row"><span class="edp-ed">${txt}<small>${edWhen(e.id)}</small></span>${e.undone ? `<span class="cph-val">已撤销</span>` : `<button class="edp-ud" data-edmundo="${esc(e.id)}">撤销</button>`}</div>`;
  }).join("");
  return `<div class="cph-cap">我队资金（可修改）</div>${edMsgHtml()}<div class="cph-grp">
      <div class="cph-row"><span>转会预算（M）</span><input class="edp-mi" id="edp-mb" type="number" inputmode="decimal" min="0" step="0.1" value="${m.budget}"></div>
      ${edRow("可用转会资金", money(m.available, 1))}
      <div class="cph-row"><span>周薪上限（K/周）</span><input class="edp-mi" id="edp-mc" type="number" inputmode="numeric" min="0" step="1" value="${m.cap}"></div>
      ${edRow("当前周薪总额", kfmt(m.payroll), m.payroll > m.cap ? "edp-red" : "")}</div>
    <div class="edp-act"><button class="edp-btn" data-edmsave="1"${edBusy ? " disabled" : ""}>保存资金</button></div>
    ${eds ? `<div class="cph-cap">资金修改记录</div><div class="cph-grp">${eds}</div>` : ""}
    <p class="cph-note">调周薪上限时会同时补上它预留的那部分转会预算，所以可用转会资金不变。这些调整不算进赛季收支。</p>`;
}
// 我队那一行用真实资金（iml_finance），不用世界模型里的估算
function edMineMoney(d) { const m = d.money, me = m && (d.clubs || []).find((c) => c.mine); if (me) { me.budget = m.budget; me.wage_cap = m.cap; me.payroll = m.payroll; } }
async function edLoad(force) {
  if (!force && edData && performance.now() - edAt < ED_TTL) return edData;
  if (!edLoading) edLoading = (async () => {
    const r = await post("/api/editor/view", {});
    if (r && !r.error && Array.isArray(r.rows)) {
      const ix = Object.fromEntries(r.cols.map((c, i) => [c, i]));
      r.players = r.rows.map((x) => Object.fromEntries(Object.keys(ix).map((k) => [k, x[ix[k]]])));
      r.byKey = new Map(r.players.map((p) => [p.key, p]));
      r.clubName = Object.fromEntries((r.clubs || []).map((c) => [c.id, c.name]));
      r.lgName = Object.fromEntries((r.leagues || []).map((l) => [l.id, l.name]));
      for (const [k, v] of Object.entries(r.teams || {})) if (S && S.teams && !S.teams[k]) S.teams[k] = v;      // 其他联赛的中文队名与颜色（同联赛球员页）
      edMineMoney(r);
      edData = r;
    } else edData = r && Object.keys(r).length ? r : { error: "当前版本还不支持编辑器，请更新到最新版本", reason: "unknown-action" };
    edAt = performance.now();
    return edData;
  })().finally(() => { edLoading = null; });
  return edLoading;
}
const edClub = (d, id) => id == null ? "" : tname(id) !== `#${id}` ? tname(id) : d.clubName[id] || `#${id}`;
const edThisYear = (d) => d.start_year + d.season;            // 本季结束那年：合同到这一年 6 月 = 本季到期
const edPos = (p, cls = "") => `<span class="edp-pos${cls ? " " + cls : ""}" style="background:${ED_GC[p.grp] || "#636366"}">${esc(p.pos || ED_G[p.grp] || "—")}</span>`;
const edFace = (p, cls = "") => `<i class="pf edp-pf${cls ? " " + cls : ""}">${p.card ? `<img data-face="${esc(p.card)}" alt="">` : ""}</i>`;
function edFilter(d) {
  const q = edF.q.trim().toLowerCase(), y = edThisYear(d);
  return d.players.filter((p) => p.card && (!edF.lg || p.lg === edF.lg) && (!edF.g || p.grp === edF.g) && (!edF.st || p.status === edF.st)
    && (edF.club == null || p.club === edF.club) && (edF.cond !== "young" || (p.age != null && p.age <= 21)) && (edF.cond !== "star" || (p.pa || 0) >= 170)
    && (edF.cond !== "exp" || (p.until != null && p.until <= y)) && (!q || String(p.name).toLowerCase().includes(q) || edClub(d, p.club).toLowerCase().includes(q)));
}
const ED_SORT = { pa: (a, b) => (b.pa ?? 0) - (a.pa ?? 0) || (b.ca ?? 0) - (a.ca ?? 0), ca: (a, b) => (b.ca ?? 0) - (a.ca ?? 0) || (b.pa ?? 0) - (a.pa ?? 0),
  gap: (a, b) => ((b.pa ?? 0) - (b.ca ?? 0)) - ((a.pa ?? 0) - (a.ca ?? 0)) || (b.pa ?? 0) - (a.pa ?? 0), value: (a, b) => (b.value ?? 0) - (a.value ?? 0) };
function edPlayerRow(d, p) {
  const own = p.status === "mine" ? (d.own || {})[String(p.card)] || {} : null, gap = (p.pa ?? 0) - (p.ca ?? 0);
  const where = p.status === "free" ? "自由球员" : edClub(d, p.club);
  const tag = p.status === "mine" ? `<span class="edp-tg me">我队</span>` : p.status === "free" ? `<span class="edp-tg fa">自由</span>` : "";
  const inj = own && own.injury ? `<span class="edp-tg inj">伤</span>` : "";
  // 2026-12-06 用户：“可以把这个位置换成小头像”——左边是球员头像（00-core 的懒加载：滚到附近才取），位置标签挪到第二行最前
  return `<div class="edp-r${p.key === edSel ? " cph-on" : ""}" data-edp="${esc(p.key)}">${edFace(p)}<div class="edp-nm"><b>${esc(p.name)}${tag}${inj}</b><small>${edPos(p, "sm")}${esc(where)} · ${p.age ?? "—"}岁</small></div>
    <div class="edp-ab"><small>CA ${p.ca ?? "—"}${gap > 0 ? ` <span class="edp-up">+${gap}</span>` : ""}</small><b class="${(p.pa || 0) >= 170 ? "edp-hi" : ""}">${p.pa ?? "—"}</b></div></div>`;
}
function edClubRow(d, c) {
  return `<div class="edp-r${c.id === edClubSel ? " cph-on" : ""}" data-edc="${c.id}"><span class="cph-cr">${crest(c.id, "sm")}</span><div class="edp-nm"><b>${esc(edClub(d, c.id))}${c.mine ? `<span class="edp-tg me">我队</span>` : ""}</b>
    <small>${esc(d.lgName[c.lg] || "")} · ${ED_TIER[c.tier] || ""}</small></div><div class="edp-ab"><small>预算</small><b style="font-size:14px">${money(c.budget, 0)}</b></div></div>`;
}
function edListHtml(d) {
  if (edTab === "clubs") {
    const q = edF.q.trim().toLowerCase();
    const cs = (d.clubs || []).filter((c) => (!edF.lg || c.lg === edF.lg) && (!q || edClub(d, c.id).toLowerCase().includes(q)));
    return { html: cs.map((c) => edClubRow(d, c)).join("") || `<div class="edp-empty">没有符合条件的俱乐部</div>`, n: cs.length };
  }
  const all = edFilter(d).sort(ED_SORT[edF.sort] || ED_SORT.pa);
  const more = all.length > edLimit ? `<div class="edp-more" data-edmore="1">再显示 ${Math.min(120, all.length - edLimit)} 人（共 ${all.length} 人）</div>` : "";
  return { html: all.slice(0, edLimit).map((p) => edPlayerRow(d, p)).join("") + more || `<div class="edp-empty">没有符合条件的球员</div>`, n: all.length };
}
const edRow = (k, v, cls = "") => `<div class="cph-row"><span>${k}</span><span class="cph-val ${cls}">${v}</span></div>`;
function edPlayerDetail(d) {
  const p = edSel != null && d.byKey.get(edSel);
  if (!p) return `<div class="edp-empty">在左边选一名球员<br><small>这里显示真实能力 CA 与潜力上限 PA</small></div>`;
  const own = p.status === "mine" ? (d.own || {})[String(p.card)] || {} : null, gap = p.pa != null && p.ca != null ? p.pa - p.ca : null, y = edThisYear(d);
  const pct = (x) => `${Math.max(0, Math.min(100, ((x || 0) - 40) / 160 * 100)).toFixed(1)}%`;      // 40..200 的刻度
  return `<div class="edp-hero">${edFace(p, "big")}<div style="min-width:0"><b>${esc(p.name)}</b><small>${edPos(p)} ${p.status === "free" ? "自由球员" : esc(edClub(d, p.club))} · ${p.age ?? "—"} 岁${p.nat ? ` · ${esc(p.nat)}` : ""}</small></div></div>
    <div class="edp-tiles"><div><small>当前能力 CA</small><b>${p.ca ?? "—"}</b></div><div><small>潜力上限 PA</small><b class="${(p.pa || 0) >= 170 ? "edp-hi" : ""}">${p.pa ?? "—"}</b></div>
      <div><small>还能涨</small><b class="${gap >= 20 ? "edp-up" : ""}">${gap == null ? "—" : gap > 0 ? "+" + gap : gap}</b></div></div>
    <div class="edp-bar"><i style="width:${pct(p.pa)};background:rgba(255,214,10,.35)"></i><i style="width:${pct(p.ca)};background:#0a84ff"></i></div>
    <div class="cph-cap">合同与身价</div><div class="cph-grp">
      ${edRow("合同至", p.until ? `${p.until} 年 6 月${p.until <= y ? "（本季到期）" : ""}` : "—", p.until && p.until <= y ? "edp-red" : "")}
      ${edRow("周薪", kfmt(p.wage))}${edRow("身价", money(p.value, 1))}
      ${p.status !== "free" && p.club != null ? `<div class="cph-row cph-go" data-team="${p.club}"><span>所属俱乐部</span><span class="cph-val" style="display:flex;align-items:center;gap:6px"><span class="cph-cr">${crest(p.club, "sm")}</span>${esc(edClub(d, p.club))} <span class="cph-chev">›</span></span></div>` : ""}</div>
    ${own ? `<div class="cph-cap">我队状态</div><div class="cph-grp">${edRow("伤病", own.injury ? `${esc(own.injury.name)} · 约 ${own.injury.weeks} 场` : "健康", own.injury ? "edp-red" : "edp-up")}
      ${edRow("体能", own.fitness != null ? `${own.fitness}%` : "—")}${edRow("23 人名单", own.in_squad ? "在名单内" : "名单外")}</div>` : ""}
    ${own ? edAbHtml(p) : ""}
    ${p.card ? `<div class="cph-grp"><div class="cph-row cph-go"${pgo({ pid: p.card }, p.status === "free" ? "free" : p.club)}><span class="edp-lnk">查看球员资料</span><span class="cph-chev">›</span></div></div>` : ""}
    <p class="cph-note">CA / PA 是存档里的真实值（其他页面只显示球探区间）。${own ? "" : "现在只能修改我队球员的能力。"}</p>`;
}
function edClubDetail(d) {
  const c = (d.clubs || []).find((x) => x.id === edClubSel);
  if (!c) return `<div class="edp-empty">在左边选一个俱乐部<br><small>这里显示预算、周薪上限和最缺的位置</small></div>`;
  const n = d.players.filter((p) => p.club === c.id && p.card && p.status !== "free").length;
  return `<div class="edp-hero"><span class="cph-cr">${crest(c.id)}</span><div><b>${esc(edClub(d, c.id))}</b><small>${esc(d.lgName[c.lg] || "")} · ${ED_TIER[c.tier] || ""}</small></div></div>
    <div class="edp-tiles"><div><small>转会预算</small><b>${money(c.budget, 0)}</b></div><div><small>阵容总值</small><b>${money(c.squad_value, 0)}</b></div>
      <div><small>最缺</small><b style="color:${ED_GC[c.need] || "#fff"}">${ED_GZH[c.need] || "—"}</b></div></div>
    <div class="cph-grp">${edRow("周薪上限", kfmt(c.wage_cap))}${edRow("周薪总额", kfmt(c.payroll))}${edRow("一线队人数", c.n ?? "—")}</div>
    <div class="cph-grp"><div class="cph-row cph-go" data-edclubp="${c.id}"><span class="edp-lnk">看该队球员（${n} 人）</span><span class="cph-chev">›</span></div>
      <div class="cph-row cph-go" data-team="${c.id}"><span class="edp-lnk">球队资料</span><span class="cph-chev">›</span></div></div>
    ${c.mine ? edMoneyHtml(d) : ""}
    <p class="cph-note">最缺＝转会窗里最想补的位置（人数不够的位置优先，否则是首发最弱的位置）。${c.mine ? "我队的实际资金以上面“我队资金”为准。" : ""}</p>`;
}
// 2026-12-06 用户：“我觉得你把上面这些简化一下把”——一排 13 个按钮收成 5 个下拉框（联赛 / 球员范围 / 位置 / 条件 / 排序），选中的不是默认值时高亮
// 2026-12-06 用户：“这个其实用的不是我们的UI 用的是Android的原生UI”——原生 <select> 弹出系统列表，换成手机风格的自绘菜单（edMenuOpen）
const ED_OPTS = {};
const edSelect = (key, opts) => {
  ED_OPTS[key] = opts;
  const curOpt = opts.find(([v]) => v === edF[key]) || opts[0];
  return `<button class="edp-sel${edF[key] !== opts[0][0] ? " cph-on" : ""}" data-edsel="${key}">${curOpt[1]}<i>▼</i></button>`;
};
function edMenuClose() { const m = document.getElementById("edp-menu"); if (m) m.parentNode.removeChild(m); $$(".edp-sel.open").forEach((x) => x.classList.remove("open")); }
function edMenuOpen(btn) {
  const key = btn.dataset.edsel, opts = ED_OPTS[key]; if (!opts) return;
  const was = btn.classList.contains("open"); edMenuClose(); if (was) return;
  btn.classList.add("open");
  const m = document.createElement("div"); m.id = "edp-menu"; m.className = "edp-menu";
  m.innerHTML = opts.map(([v, l]) => `<button data-edopt="${esc(String(v))}"><b>${v === edF[key] ? "✓" : ""}</b>${l}</button>`).join("");
  m.dataset.key = key;
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = `${Math.max(6, Math.min(r.left, innerWidth - w - 6))}px`;
  m.style.top = `${r.bottom + 6 + h > innerHeight - 6 ? Math.max(6, r.top - 6 - h) : r.bottom + 6}px`;
}
function edFiltersHtml(d) {
  const lg = edSelect("lg", [[0, "全部联赛"], ...d.leagues.filter((l) => l.ready).map((l) => [l.id, esc(l.name || `#${l.id}`)])]);
  if (edTab === "clubs") return lg;
  const club = edF.club != null ? `<button class="edp-ch cph-on" data-edclubx="1">${esc(edClub(d, edF.club))} ✕</button>` : "";
  return `${club}${edSelect("st", [["", "全部球员"], ["mine", "我队"], ["free", "自由球员"]])}${lg}${edSelect("g", [["", "全部位置"], ...Object.entries(ED_GZH)])}
    ${edSelect("cond", [["", "不限条件"], ["young", "≤21 岁"], ["star", "PA≥170"], ["exp", "本季到期"]])}${edSelect("sort", [["pa", "按潜力"], ["ca", "按能力"], ["gap", "按成长空间"], ["value", "按身价"]])}`;
}
// 53-coach.js 的 coachAppScreen 在 app === "editor" 时调这里（同步出 HTML；数据没到就先显示“正在读取”，到了再安静重画）
function edPhoneApp() {
  const d = edData && performance.now() - edAt < ED_TTL ? edData : null;
  if (!d || d.error) {
    if (!d) edLoad().then(() => { if (cur.sec === "me" && coachApp === "editor") { quietDraw = true; draw(); } });
    const msg = !d ? "正在读取存档…" : d.reason === "no-season" ? "编辑器需要真实赛季数据（新建游戏后可用）" : d.reason === "busy" ? "正在进入比赛，稍后再看"
      : /[一-龥]/.test(d.error || "") ? d.error : "编辑器数据暂时不可用";
    return `${ED_CSS}${coachHead("编辑器", "全知视图")}<div class="cph-grp"><div class="edp-empty">${esc(msg)}${d ? `<br><span class="edp-lnk" data-edreload="1" style="cursor:pointer">重试</span>` : ""}</div></div>`;
  }
  if (edClubSel == null) { const me = (d.clubs || []).find((c) => c.mine); if (me) edClubSel = me.id; }       // 俱乐部页默认打开我队（资金在这里改）
  const { html, n } = edListHtml(d);
  return `${ED_CSS}<div class="edp-head"><span class="cph-ttl" style="flex:none">编辑器</span>
      <div class="cph-seg"><button class="${edTab === "players" ? "cph-on" : ""}" data-edtab="players">球员</button><button class="${edTab === "clubs" ? "cph-on" : ""}" data-edtab="clubs">俱乐部</button></div>
      <input class="edp-q" id="edp-q" type="search" placeholder="${edTab === "clubs" ? "搜俱乐部" : "搜球员 / 俱乐部"}" value="${esc(edF.q)}"><span class="edp-n" id="edp-n">${n} ${edTab === "clubs" ? "队" : "人"}</span>
      <span class="edp-lnk" data-edreload="1" style="cursor:pointer;font-size:12px;margin-left:auto" title="重新读取存档">刷新</span></div>
    <div class="edp-fl" id="edp-fl">${edFiltersHtml(d)}</div>
    <div class="edp-body"><div class="edp-list" id="edp-list">${html}</div><div class="edp-dt" id="edp-dt">${edTab === "clubs" ? edClubDetail(d) : edPlayerDetail(d)}</div></div>`;
}
// 局部更新：列表 / 筛选 / 详情各自换，不整页重画
function edUpdate(parts) {
  const d = edData; if (!d || d.error) return;
  if (parts.list) { const el = $("#edp-list"); if (el) { const { html, n } = edListHtml(d); el.innerHTML = html; if (parts.top) el.scrollTop = 0; const c = $("#edp-n"); if (c) c.textContent = `${n} ${edTab === "clubs" ? "队" : "人"}`; } }
  if (parts.filters) { const el = $("#edp-fl"); if (el) el.innerHTML = edFiltersHtml(d); }
  if (parts.detail) { const el = $("#edp-dt"); if (el) { const y = el.scrollTop; el.innerHTML = edTab === "clubs" ? edClubDetail(d) : edPlayerDetail(d); el.scrollTop = parts.keep ? y : 0; bindPage(el); } }
}
document.addEventListener("click", (e) => {
  const el = e.target.closest && e.target.closest("[data-edp],[data-edc],[data-edtab],[data-edmore],[data-edreload],[data-edclubp],[data-edclubx]"); if (!el) return;
  const ds = el.dataset;
  if (ds.edreload) { sound("cursor"); edLoad(true).then(() => { quietDraw = true; draw(); }); return; }
  if (ds.edtab) { if (edTab !== ds.edtab) { edTab = ds.edtab; edF.q = ""; sound("cursor"); quietDraw = true; draw(); } return; }
  sound("cursor");
  if (ds.edp != null) { if (edSel !== ds.edp) edMsg = null; edSel = ds.edp; $$("#edp-list .edp-r.cph-on").forEach((x) => x.classList.remove("cph-on")); el.classList.add("cph-on"); return edUpdate({ detail: true }); }
  if (ds.edc != null) { edMsg = null; edClubSel = +ds.edc; $$("#edp-list .edp-r.cph-on").forEach((x) => x.classList.remove("cph-on")); el.classList.add("cph-on"); return edUpdate({ detail: true }); }
  if (ds.edmore) { edLimit += 120; return edUpdate({ list: true }); }
  if (ds.edclubp) { edF.club = +ds.edclubp; edF.lg = 0; edF.q = ""; edTab = "players"; edLimit = 120; quietDraw = true; return draw(); }
  if (ds.edclubx) { edF.club = null; edLimit = 120; return edUpdate({ list: true, filters: true, top: true }); }
});
document.addEventListener("click", (e) => {
  const t = e.target && e.target.closest ? e.target : null;
  const opt = t && t.closest("#edp-menu [data-edopt]");
  if (opt) {
    const k = opt.closest("#edp-menu").dataset.key; edMenuClose();
    const v = opt.dataset.edopt, val = k === "lg" ? +v : v;
    if (edF[k] !== val) { edF[k] = val; edLimit = 120; sound("cursor"); edUpdate({ list: true, filters: true, top: true }); }
    return;
  }
  const btn = t && t.closest(".edp-sel[data-edsel]");
  if (btn) { sound("cursor"); edMenuOpen(btn); return; }
  if (!(t && t.closest("#edp-menu"))) edMenuClose();
}, true);
addEventListener("resize", edMenuClose);
document.addEventListener("scroll", (e) => { if (!(e.target && e.target.id === "edp-menu")) edMenuClose(); }, true);
// ---- 期二：改能力 / 改资金 ----
function edCurPlayer() { const p = edData && edSel != null && edData.byKey.get(edSel); return p && p.status === "mine" ? p : null; }
function edSetDraft(p, i, v) {
  const a = edAb.get(p.card); if (!a || a.error) return;
  const x = a.abilities.find((y) => y.i === i); if (!x) return;
  if (edDraftCard !== p.card) { edDraft = {}; edDraftCard = p.card; }
  v = Math.max(1, Math.min(a.max, Math.round(v)));
  if (v === x.value) delete edDraft[i]; else edDraft[i] = v;
}
async function edAct(path, body) {
  if (edBusy) return null;
  edBusy = true;
  try { return await post(path, body); } finally { edBusy = false; }
}
function edFail(r) { edMsg = { text: r.error || "修改失败", err: true }; sound("ng"); edUpdate({ detail: true, keep: true }); }
function edAfterAb(p, r, text) {
  edAb.set(p.card, r);
  if (r.ca != null) p.ca = r.ca;
  edMsg = { text }; sound("ok");
  edUpdate({ list: true, detail: true, keep: true });
}
document.addEventListener("click", async (e) => {
  const el = e.target.closest && e.target.closest("[data-edab],[data-edabsave],[data-edabdrop],[data-edaball],[data-edabundo],[data-edmsave],[data-edmundo]"); if (!el) return;
  const ds = el.dataset, p = edCurPlayer();
  if (ds.edab != null && p) {
    const i = +ds.edab, a = edAb.get(p.card), x = a && a.abilities && a.abilities.find((y) => y.i === i); if (!x) return;
    edSetDraft(p, i, ((edDraftCard === p.card ? edDraft[i] : undefined) ?? x.value) + +ds.edd); edMsg = null; return edUpdate({ detail: true, keep: true });
  }
  if (ds.edaball && p) { const a = edAb.get(p.card); if (!a || a.error) return; sound("cursor"); a.abilities.forEach((x) => edSetDraft(p, x.i, ((edDraftCard === p.card ? edDraft[x.i] : undefined) ?? x.value) + +ds.edaball)); edMsg = null; return edUpdate({ detail: true, keep: true }); }
  if (ds.edabdrop) { sound("back"); edDraft = {}; edDraftCard = null; edMsg = null; return edUpdate({ detail: true, keep: true }); }
  if (ds.edabsave && p && edDraftCard === p.card) {
    const values = { ...edDraft }, r = await edAct("/api/editor/ability", { card: p.card, values });
    if (!r) return;
    if (r.error) return edFail(r);
    edDraft = {}; edDraftCard = null;
    return edAfterAb(p, r, r.changed ? `已保存 ${Object.keys(values).length} 项，下一场比赛开赛时生效` : "没有变化");
  }
  if (ds.edabundo && p) {
    const r = await edAct("/api/editor/ability/undo", { card: p.card, id: ds.edabundo });
    if (!r) return;
    if (r.error) return edFail(r);
    if (edDraftCard === p.card) { edDraft = {}; edDraftCard = null; }
    return edAfterAb(p, r, "已撤销这次修改");
  }
  if ((ds.edmsave || ds.edmundo) && edData && edData.money) {
    const m = edData.money;
    let r;
    if (ds.edmsave) {
      const b = parseFloat(($("#edp-mb") || {}).value), c = parseInt(($("#edp-mc") || {}).value, 10), body = {};
      if (Number.isFinite(b) && Math.abs(b - m.budget) >= 0.05) body.budget = b;
      if (Number.isFinite(c) && c !== m.cap) body.cap = c;
      if (!Object.keys(body).length) { edMsg = { text: "没有变化" }; return edUpdate({ detail: true, keep: true }); }
      r = await edAct("/api/editor/money", body);
    } else r = await edAct("/api/editor/money/undo", { id: ds.edmundo });
    if (!r) return;
    if (r.error) return edFail(r);
    const { changed, undone, ...mo } = r;
    edData.money = mo;
    edMineMoney(edData);
    edMsg = { text: ds.edmsave ? "资金已修改" : "已撤销这次修改" }; sound("ok");
    return edUpdate({ list: true, detail: true, keep: true });
  }
});
document.addEventListener("change", (e) => {
  const el = e.target; if (!el || !el.dataset || el.dataset.edabin == null) return;
  const p = edCurPlayer(), v = parseInt(el.value, 10); if (!p || !Number.isFinite(v)) return;
  edSetDraft(p, +el.dataset.edabin, v); edMsg = null; edUpdate({ detail: true, keep: true });
});
let edQTimer = 0;
document.addEventListener("input", (e) => { if (e.target && e.target.id === "edp-q") { edF.q = e.target.value; clearTimeout(edQTimer); edQTimer = setTimeout(() => { edLimit = 120; edUpdate({ list: true, top: true }); }, 180); } });
/* ================= 洗牌选秀（E404 S3，2026-11-27） =================
   规格 outputs/reference/INDEPENDENT_MASTER_LEAGUE_SHUFFLE_DRAFT_2026-11-26.md §3 / §6；宿主 iml_shuffle（GET /api/shuffle，POST /api/shuffle/*）。
   用户 2026-11-27：“你这个UI做的太丑了 能不能适配我们的手机 然后 把选秀做的好看一点”“是不是你没展示别的球队选人的过程”。
   全屏层 #sd（同梦幻选秀揭晓 #fd 的做法：生涯开档前就要显示）：顶栏（轮次 / 位置名额 / 阵容·联赛抽屉 / 菜单）→ 传组条 → 本组卡牌横排
   → 点卡看详情再“选择” → 本轮 20 队同时出手的结算层（我方高亮、被抢的收藏标红）→ 下一组。26 轮后重新选秀（可跳过）→ 完成页 → 开始生涯
   （POST /api/shuffle/finish，成功后同梦幻选秀：进生涯并播 fdOpen 揭晓）。精确潜力不出现（只有球探区间）。 */
let SD = null;
const SD_GRP = { G: "门将", D: "后卫", M: "中场", F: "前锋" };
const SD_ORDER = { G: 0, D: 1, M: 2, F: 3 };
const SD_WHY = { quota: "该位置已满", reserved: "名额留给必需位置", supply: "选了会凑不齐阵容" };
const SD_GCLS = { G: "GK", D: "DF", M: "MF", F: "FW" };

async function sdTeams(comp) {            // 选秀时还没有新生涯：球队名、简称、颜色从联赛列表来
  const map = {};
  const fill = (L) => (L || []).forEach((l) => { if (comp == null || l.comp === comp) l.teams.forEach((t) => { map[t.id] = t; }); });
  fill(pick && pick.leagues);
  if (!Object.keys(map).length) {
    try { fill((await api("/api/season/options")).leagues); } catch (e) { /* 没有就显示 #id */ }
    if (!Object.keys(map).length) try { fill((await api("/api/season/options?all=1")).leagues); } catch (e) { /* */ }
  }
  return map;
}
const sdName = (id) => { const t = SD && SD.teams[id]; return t ? (EN ? t.latin || t.zh : t.zh || t.latin) : tname(id); };
const sdCode = (id) => { const t = SD && SD.teams[id]; return t ? (t.short || t.latin || "?").replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() : tcode(id); };
const sdCrest = (id, cls = "") => `<span class="sd-cr ${cls}"><img src="/img/emblem/${id}.png" alt="" onerror="this.parentNode.classList.add('fb')"><i>${esc(sdCode(id))}</i></span>`;
const sdFlag = (n) => n && n.id ? `<img class="sd-flag" src="/reveal/flags/${n.id}.png" alt="" onerror="this.remove()">` : "";

/* 卡面秒出（用户 2026-11-27“选秀模式 太慢太慢…90%的情况球员卡都加载不出来”→选“先秒出再换无队徽”）：先用随包卡面包的整卡图（?pack=1，
   宿主 Java 直接读，带原俱乐部队徽），看得见的卡再排一条队逐张换成 card_art 现场合成的无队徽卡（宿主存盘缓存，每张只合成一次）；
   视频卡换成它自己视频的清晰帧（sdStillOf）。同一时间只有一个合成请求，不再把手机 Python 堵死。 */
const sdPackUrl = (c) => `/img/card/${encodeURIComponent(c)}.png?pack=1`;
const sdClean = new Map();                 // card(string) -> 无队徽图 URL（同步可查，重画时直接用）
const sdCleanP = new Map(), sdCleanJobs = [], sdIsVideo = new Set();     // sdIsVideo：宿主标了 X-Card-Video 的卡（只有它们才去取视频）
let sdCleanBusy = false;
const sdArtUrl = (c) => sdClean.get(String(c)) || sdStill.get(String(c)) || sdPackUrl(c);
async function sdCleanPump() {
  if (sdCleanBusy) return;
  sdCleanBusy = true;
  try {
    while (sdCleanJobs.length) {
      const j = sdCleanJobs.shift();
      if (!j.want || j.want()) await j.run();
      else { sdCleanP.delete(j.card); j.done(null); }          // 已滑走 / 已关掉的卡不再合成
    }
  } finally { sdCleanBusy = false; }
}
function sdCleanOf(card, urgent, want) {
  card = String(card);
  if (sdCleanP.has(card)) {
    if (urgent) { const k = sdCleanJobs.findIndex((j) => j.card === card); if (k > 0) sdCleanJobs.unshift(sdCleanJobs.splice(k, 1)[0]); }
    return sdCleanP.get(card);
  }
  let done;
  const pr = new Promise((r) => { done = r; });
  const job = { card, want, done, run: () => sdMakeClean(card).catch(() => null).then((u) => { if (u) sdClean.set(card, u); done(u); }) };
  if (urgent) sdCleanJobs.unshift(job); else sdCleanJobs.push(job);
  sdCleanP.set(card, pr);
  if (sdCleanP.size > 160) {
    const k = sdCleanP.keys().next().value, u = sdClean.get(k);
    sdCleanP.delete(k); sdClean.delete(k);
    if (u && u.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(u), 5000);
  }
  sdCleanPump();
  return pr;
}
async function sdMakeClean(card) {
  const r = await fetch(`/img/card/${encodeURIComponent(card)}.png`).catch(() => null);
  if (!r || !r.ok) return null;
  if (r.headers.get("X-Card-Video") === "1") {   // 视频卡：现场合成的底图是糊的小图，换成它自己视频的帧
    sdIsVideo.add(card);
    const still = await sdStillOf(card, true);
    if (still) return still;                     // 取帧失败（解码超时 / 没有透明层）也别停在小头像上：退回现场合成的整卡
  }
  const b = await r.blob();
  return b && b.size > 8 ? URL.createObjectURL(b) : null;
}
function sdArt(p, cls = "") {             // 卡面 → 头像 → 首字母色块，永不全黑（E401）；视频卡另有动态层（sdLive）
  const ini = `<i class="sd-ini">${esc(initials(p.name))}</i>`;
  if (!p.card) return `<div class="sd-art ${cls}">${ini}</div>`;
  return `<div class="sd-art ${cls}" data-sdcard="${p.card}">${ini}<img src="${sdArtUrl(p.card)}" alt="" loading="lazy" onerror="this.onerror=null;if(this.dataset.f){this.remove()}else{this.dataset.f=1;this.className='sd-face';this.src='${faceUrl(p.card)}'}">`
    + `<div class="sd-live"><video muted loop playsinline preload="auto"></video><canvas class="sd-mpeg"></canvas><img class="sd-over" alt=""></div></div>`;
}

/* 动态卡面（用户 2026-11-27“实机的时候这些背景能不能做成动态的而不是静态替换呢”）：同球员详情 pdLive——静态图（游戏的 m01 动态背景截图）先出，
   再取 <card>.webm（游戏原生视频；或 Sofdec MPEG-1，由 mpeg1.js 画到 canvas）＋ <card>.over.png（边框/球员透明层），真正开播才淡入。
   手机发热：卡牌横排只让“看得见”的卡播放，同时最多 SD_LIVE_MAX 张（MPEG-1 软解最多 1 张）；滑出视野即停并释放；详情大卡总是播放。 */
const SD_LIVE_MAX = 3, SD_MPEG_MAX = 1;
const sdVid = new Map();                   // card -> Promise<Uint8Array|null>（同一张卡不重复下载；只留最近 12 张）
const sdPlaying = new Set();               // 正在播放的 .sd-art
const sdSeen = new Set();                  // 当前看得见（≥60%）的卡：名额空出来时从这里补播
let sdObs = null;
function sdBytes(card) {
  if (!sdVid.has(card)) {
    sdVid.set(card, fetch(`/img/card/${encodeURIComponent(card)}.webm`).then((r) => r.ok ? r.arrayBuffer() : null).then((b) => b ? new Uint8Array(b) : null).catch(() => null));
    if (sdVid.size > 12) sdVid.delete(sdVid.keys().next().value);
  }
  return sdVid.get(card);
}
/* 视频卡的静态图：取它自己视频约 0.5 秒处的一帧（VP9 用 <video> 定位；Sofdec MPEG-1 用 mpeg1.js 解码），叠上 .over.png（边框＋球员），
   代替游戏 m01 那张 128px 小图放大出来的糊背景（用户 2026-11-27“能不能用统一找一张视频静态帧呢”）。逐张排队生成，结果按卡缓存（对象 URL，最多 80 张）。 */
const sdStill = new Map();                 // card(string) -> 生成好的静态图 URL（同步可查，重画时直接用）
const sdStillP = new Map();                // card -> Promise<URL|null>
const sdStillJobs = [];                    // 排队中的 {card, run}；选秀大会要用的插到最前（urgent）
let sdStillBusy = false;
const sdImg = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
async function sdStillPump() {
  if (sdStillBusy) return;
  sdStillBusy = true;
  try { while (sdStillJobs.length) await sdStillJobs.shift().run(); } finally { sdStillBusy = false; }
}
function sdStillOf(card, urgent) {
  card = String(card);
  if (sdStillP.has(card)) {
    if (urgent) {                          // 已在排队：提到最前
      const k = sdStillJobs.findIndex((j) => j.card === card);
      if (k > 0) sdStillJobs.unshift(sdStillJobs.splice(k, 1)[0]);
    }
  } else {
    let done;
    const pr = new Promise((r) => { done = r; });
    const job = { card, run: () => sdMakeStill(card).catch(() => null).then((u) => { if (u) sdStill.set(card, u); done(u); }) };
    if (urgent) sdStillJobs.unshift(job); else sdStillJobs.push(job);
    sdStillPump();
    sdStillP.set(card, pr);
    if (sdStillP.size > 80) {
      const k = sdStillP.keys().next().value, u = sdStill.get(k);
      sdStillP.delete(k); sdStill.delete(k);
      if (u) setTimeout(() => URL.revokeObjectURL(u), 5000);
    }
  }
  return sdStillP.get(card);
}
async function sdMakeStill(card) {
  const bytes = await sdBytes(card);
  if (!bytes || bytes.length < 16) return null;                       // 不是视频卡：保持原图
  const over = await sdImg(`/img/card/${encodeURIComponent(card)}.over.png`);
  if (!over) return null;                                              // 没有边框/球员透明层就不换（否则只剩光秃秃的背景）
  const cv = document.createElement("canvas");
  cv.width = over.naturalWidth || 184; cv.height = over.naturalHeight || 256;
  const g = cv.getContext("2d");
  if (bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 1) {           // Sofdec MPEG-1
    if (!window.MPEG1 || !MPEG1.Decoder) return null;
    const dec = new MPEG1.Decoder(bytes), n = Math.max(1, Math.round((dec.fps || 30) * 0.5));
    let f = null, last = null;
    for (let i = 0; i < n && (f = dec.next()); i++) last = f;
    if (!last) return null;
    const t = document.createElement("canvas"); t.width = dec.width; t.height = dec.height;
    const tg = t.getContext("2d"), id = tg.createImageData(dec.width, dec.height);
    dec.rgba(last, id.data); tg.putImageData(id, 0, 0);
    g.drawImage(t, 0, 0, cv.width, cv.height);
  } else {                                                             // VP9 WebM
    const url = URL.createObjectURL(new Blob([bytes], { type: "video/webm" })), v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.preload = "auto";
    try {
      const ok = await new Promise((r) => {
        const to = setTimeout(() => r(false), 4000);
        v.onloadeddata = () => { v.currentTime = Math.min(0.5, (v.duration || 1) / 2); };
        v.onseeked = () => { clearTimeout(to); r(true); };
        v.onerror = () => { clearTimeout(to); r(false); };
        v.src = url;
      });
      if (!ok || !v.videoWidth) return null;
      g.drawImage(v, 0, 0, cv.width, cv.height);
    } finally { v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url); }
  }
  g.drawImage(over, 0, 0, cv.width, cv.height);
  const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
  return blob ? URL.createObjectURL(blob) : null;
}
function sdUseStill(art, urgent) {        // 看得见的卡：卡面包图（带队徽）→ 无队徽卡 / 视频卡的清晰帧
  const card = art && art.dataset.sdcard;
  if (!card || art.dataset.clean) return;
  art.dataset.clean = "1";
  sdCleanOf(card, urgent, () => art.isConnected).then((u) => {
    // 卡面包里没有的卡：包图 404 已退成小头像（img.sd-face）——合成好的卡也要把它换回整卡（用户 2026-11-27“有些球员只显示小头像”）
    const img = u && art.isConnected && $(":scope > img", art);
    if (img && img.getAttribute("src") !== u) { img.onerror = null; img.className = ""; img.src = u; }
    if (!u) delete art.dataset.clean;
    if (sdIsVideo.has(card) && art.isConnected) { art.dataset.video = "1"; if (sdSeen.has(art)) sdLiveFill(); }   // 确认是视频卡才开播
  });
}

function sdLiveStop(art) {
  if (!art || !art._live) return;
  const L = art._live;
  try { if (L.mpeg) L.mpeg.pause(); } catch (e) { /* */ }
  if (L.mpeg) $$(".sd-art[data-mwait]").forEach((a) => a.removeAttribute("data-mwait"));     // 软解名额空了：排队的 MPEG-1 卡可以再试
  const v = $(".sd-live video", art);
  if (v) { v.pause(); v.removeAttribute("src"); v.load(); }
  if (L.url) URL.revokeObjectURL(L.url);
  art.classList.remove("live", "mpeg");
  art._live = null;
  sdPlaying.delete(art);
}
async function sdLiveStart(art, force) {
  if (!art || art._live || !art.isConnected || hostHidden) return;
  const card = art.dataset.sdcard;
  if (!card) return;
  if (!force && sdPlaying.size >= SD_LIVE_MAX) return;
  art._live = { pending: true };
  sdPlaying.add(art);
  const bytes = await sdBytes(card);
  if (!art.isConnected || !art._live) { sdPlaying.delete(art); return; }
  if (!bytes || bytes.length < 16) { art._live = null; sdPlaying.delete(art); art.dataset.static = "1"; sdLiveFill(); return; }      // 静态卡：保持静态图，名额让给其他看得见的卡
  const L = art._live = { pending: false }, live = $(".sd-live", art), over = $(".sd-over", live), canvas = $(".sd-mpeg", live), video = $("video", live);
  let shown = 0; const reveal = () => { if (++shown === 2 && art._live === L) art.classList.add("live"); };
  over.onload = reveal; over.onerror = () => {};             // 没有透明层就不露出光秃秃的背景
  over.src = `/img/card/${encodeURIComponent(card)}.over.png`;
  if (bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 1) {          // Sofdec MPEG-1：软解很吃 CPU，同时只放一张
    const mp = [...sdPlaying].filter((a) => a._live && a._live.mpeg).length;
    if (!window.MPEG1 || !canvas) { sdLiveStop(art); art.dataset.static = "1"; sdLiveFill(); return; }
    if (!force && mp >= SD_MPEG_MAX) { sdLiveStop(art); art.dataset.mwait = "1"; sdLiveFill(); return; }   // 软解名额满：先保持静态，等正在软解的那张停了再试
    art.classList.add("mpeg");
    try { L.mpeg = MPEG1.play(bytes, canvas, reveal, () => art.classList.remove("live")); } catch (e) { sdLiveStop(art); }
    return;
  }
  L.url = URL.createObjectURL(new Blob([bytes], { type: "video/webm" }));
  video.addEventListener("playing", reveal, { once: true });
  video.src = L.url;
  video.play().catch(() => {});
}
document.addEventListener("visibilitychange", () => {      // 切回游戏 / 面板重新可见：浏览器暂停过的动态卡接着播
  if (document.visibilityState !== "visible") return;
  sdPlaying.forEach((a) => { const v = $(".sd-live video", a); if (v && v.src && v.paused) v.play().catch(() => {}); if (a._live && a._live.mpeg) try { a._live.mpeg.play(); } catch (e) { /* */ } });
});
function sdLiveFill() {                    // 名额空出来（静态卡查完 / 卡滑出视野）：补播其余看得见的视频卡。
  if (!sdObs) return;                      // 观察器只在进出视野时通知一次；不补的话，前几张静态卡占过名额后，后面的视频卡会一直静态
  for (const a of sdSeen) {
    if (sdPlaying.size >= SD_LIVE_MAX) break;
    if (a.isConnected && !a._live && a.dataset.video && !a.dataset.static && !a.dataset.mwait) sdLiveStart(a);
  }
}
function sdLiveWatch(el) {                  // 每次重画后：停掉旧的，按可见度重新挑最多 SD_LIVE_MAX 张
  [...sdPlaying].forEach((a) => { if (!a.isConnected) sdLiveStop(a); });
  if (sdObs) sdObs.disconnect();
  sdSeen.clear();
  if (REDUCED || !("IntersectionObserver" in window)) return;
  sdObs = new IntersectionObserver((es) => {
    let freed = false;
    es.forEach((e) => {
      const art = e.target;
      if (e.isIntersecting && e.intersectionRatio >= 0.3) sdUseStill(art);
      if (e.isIntersecting && e.intersectionRatio >= 0.6) { sdSeen.add(art); if (art.dataset.video && !art.dataset.static && !art.dataset.mwait) sdLiveStart(art); }
      else if (!e.isIntersecting || e.intersectionRatio < 0.3) { sdSeen.delete(art); if (art._live) freed = true; sdLiveStop(art); }
    });
    if (freed) sdLiveFill();
  }, { threshold: [0, 0.3, 0.6, 1] });
  $$(".sd-row .sd-art[data-sdcard]", el).forEach((a) => sdObs.observe(a));
  const big = $(".sd-sheet .sd-art[data-sdcard]", el);
  if (big) { sdUseStill(big, true); [...sdPlaying].forEach((a) => { if (a !== big) sdLiveStop(a); }); sdLiveStart(big, true); }      // 详情大卡优先
}
// 小头像（结算层 / 列表）：游戏自己的球员缩略图，取不到时显示首字母（用户 2026-11-27“这个界面能不能做成有小头像的呢”）
const sdFace = (p) => `<span class="sd-fc"><i>${esc(initials(p.name))}</i>${p.card ? `<img class="pk" src="${sdPackUrl(p.card)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</span>`;
function sdCard(p, k = 0) {
  const off = p.pickable === false;       // 2026-11-27 用户：“去掉推荐球员这个功能”——不再有推荐角标 / 排序 / 说明
  return `<button class="sd-c${off ? " off" : ""}" data-sdp="${p.person}" style="--i:${k}">
    ${sdArt(p)}<span class="sd-pos ${SD_GCLS[p.grp] || ""}">${esc(posLabel(p.position || p.role) || "")}</span>
    ${p.bookmarked ? `<span class="sd-bm on">★</span>` : ""}
    <span class="sd-ci"><span class="sd-nmr">${sdFlag(p.nation)}<b>${esc(p.name)}</b></span>
      ${off ? `<span class="sd-why">${SD_WHY[p.reason] || "不可选"}</span>` : ""}</span></button>`;      // 2026-11-27 用户：卡上只要国籍和名字（不显示能力 / 潜力 / 年龄）
}
// 2026-11-27 用户：“每个卡组被签掉的球员不要去掉 要保留在这个界面里 但要把他们的能力潜力等信息去掉 ... 显示为灰色 并在卡面上显示签下该球员的俱乐部”
function sdGoneCard(p, k = 0) {
  return `<div class="sd-c gone" style="--i:${k}" title="${esc(p.name)} · ${esc(sdName(p.team))} 第 ${p.round + 1} 轮签下">
    ${sdArt(p)}<span class="sd-pos ${SD_GCLS[p.grp] || ""}">${esc(posLabel(p.position || p.role) || "")}</span>
    <span class="sd-by">${sdCrest(p.team)}<b>${p.team === SD.v.me ? "你" : esc(sdName(p.team))}</b><small>第 ${p.round + 1} 轮签下</small></span>
    <span class="sd-ci"><span class="sd-nmr">${sdFlag(p.nation)}<b>${esc(p.name)}</b></span></span></div>`;
}

async function sdOpen() {
  let v;
  try { v = await api("/api/shuffle"); } catch (e) { return false; }
  if (!v || !v.status || v.status === "none" || v.error) return false;
  SD = { v, teams: await sdTeams(v.cup ? null : v.comp), drawer: null, sel: null, busy: false, swaps: [], out: null, club: null };
  sdDraw();
  sdPreShow();                              // 打开时先看本轮排在前面的队选人（E404 顺位）
  return true;
}
function sdEl() {
  let el = $("#sd");
  if (!el) { el = document.createElement("div"); el.id = "sd"; document.body.appendChild(el); requestAnimationFrame(() => el.classList.add("on")); }
  return el;
}
function sdNeed() {
  const n = (SD.v.options && SD.v.options.need) || null;
  if (n) return n;
  const have = { G: 0, D: 0, M: 0, F: 0 };
  ((SD.v.summary && SD.v.summary.mine) || []).forEach((p) => { have[p.grp] = (have[p.grp] || 0) + 1; });
  const q = (SD.v.rules && SD.v.rules.quota) || { G: 3, D: 8, M: 9, F: 6 };
  return Object.fromEntries(Object.keys(SD_GRP).map((g) => [g, { have: have[g], quota: q[g] }]));
}
function sdTop() {
  const v = SD.v, r = v.status === "drafting" ? Math.min(v.round + 1, v.of) : v.of, need = sdNeed();
  const title = v.status === "drafting" ? (EN                                        // E435：英文直接写（加粗数字把句子拆成几段，逐段翻译会错成“Matchday … in order”）
      ? `Round <b class="num">${r}</b> / ${v.of}${v.slot ? ` · Pick <b class="num">${v.slot}</b>` : ""}`
      : `第 <b class="num">${r}</b> / ${v.of} 轮${v.slot ? ` · 你是第 <b class="num">${v.slot}</b> 签` : ""}`) : v.status === "redraft" ? "重新选秀" : "选秀完成";
  return `<header class="sd-top">
    <div class="sd-id">${sdCrest(v.me, "sm")}<div><b>洗牌选秀</b><span>${esc(sdName(v.me))}</span></div></div>
    <div class="sd-rd"><span>${title}</span><i class="sd-pg"><i style="width:${Math.round(100 * (v.status === "drafting" ? v.round : v.of) / v.of)}%"></i></i></div>
    <div class="sd-q">${Object.entries(need).map(([g, x]) => `<span class="${x.have >= x.quota ? "ok" : ""}"><i class="${SD_GCLS[g]}"></i>${SD_GRP[g]} <b class="num">${x.have}</b>/${x.quota}</span>`).join("")}</div>
    <div class="sd-btns"><button class="sd-ib${SD.drawer === "mine" ? " on" : ""}" data-sddr="mine">阵容 <b class="num">${((v.summary && v.summary.mine) || []).length}</b></button>
      <button class="sd-ib${SD.drawer === "clubs" ? " on" : ""}" data-sddr="clubs">联赛</button>
      <button class="sd-ib" data-sdmenu>⋯</button></div></header>`;
}
function sdFlow() {
  const f = SD.v.flow;
  if (!f) return "";
  const lost = (f.lost || []).map((x) => `<span class="sd-lost">★ ${esc(sdPname(x.person))} 被${esc(sdName(x.team))}抢走</span>`).join("");
  const head = f.got_from ? `<span class="sd-pass">${sdCrest(f.got_from, "xs")}<b>${esc(sdName(f.got_from))}</b>传来这组<i>→</i>你的上一组交给了${sdCrest(f.gave_to, "xs")}<b>${esc(sdName(f.gave_to))}</b></span>`
    : `<span class="sd-pass">起始组：每轮选 1 人，选完整组传给下一队，你会收到另一组</span>`;
  const n = (f.history || []).length;
  return `<div class="sd-flow">${head}${n ? `<button class="sd-hist" data-sdhist>这组已被拿走 <b class="num">${n}</b> 人 ›</button>` : ""}${lost}</div>`;
}
function sdPname(p) {
  for (const r of Object.values(SD.v.rosters || {})) { const x = r.find((y) => y.person === p); if (x) return x.name; }
  return "#" + p;
}
function sdDrawer() {
  if (!SD.drawer) return "";
  const v = SD.v;
  if (SD.drawer === "mine") {
    // 卡面墙（用户 2026-11-27“阵容界面可不可以做成显示球员卡面的那种 然后范围可以大一点”）：按位置分组，已选的显示卡面，没选的名额画虚线空位
    const mine = [...((v.summary && v.summary.mine) || [])].sort((a, b) => (SD_ORDER[a.grp] - SD_ORDER[b.grp]) || (b.ca - a.ca)), need = sdNeed();
    return `<aside class="sd-dr wide"><h4>我的阵容 <span>${mine.length}/${v.of}</span></h4><div class="sd-sq scroll">${Object.keys(SD_GRP).map((g) => {
      const ps = mine.filter((p) => p.grp === g), q = (need[g] && need[g].quota) || ps.length;
      return `<section><h5><i class="${SD_GCLS[g]}"></i>${SD_GRP[g]}<b class="num">${ps.length}</b>/${q}</h5><div class="sd-sq-g">${ps.map((p) =>
        `<div class="sd-sq-c" title="${esc(p.name)}">${sdArt(p)}<span class="sd-pos ${SD_GCLS[p.grp]}">${esc(posLabel(p.position) || "")}</span></div>`).join("")}${
        Array.from({ length: Math.max(0, q - ps.length) }, () => `<div class="sd-sq-c empty"></div>`).join("")}</div></section>`;
    }).join("")}</div></aside>`;
  }
  if (SD.drawer === "club" && SD.club != null) {
    const r = [...((v.rosters || {})[SD.club] || [])].sort((a, b) => (SD_ORDER[a.grp] - SD_ORDER[b.grp]) || (b.ca - a.ca));
    return `<aside class="sd-dr"><h4><button class="sd-back" data-sddr="clubs">‹</button>${sdCrest(SD.club, "xs")}${esc(sdName(SD.club))} <span>${r.length} 人</span></h4><div class="sd-list scroll">${r.length ? r.map((p) =>
      `<div class="sd-li"><span class="sd-pos ${SD_GCLS[p.grp]}">${esc(posLabel(p.position))}</span>${sdFlag(p.nation)}<b>${esc(p.name)}</b></div>`).join("")
      : `<p class="muted">还没有球员</p>`}</div></aside>`;
  }
  const clubs = [...((v.summary && v.summary.clubs) || [])].sort((a, b) => (b.ca || 0) - (a.ca || 0));
  return `<aside class="sd-dr"><h4>联赛各队 <span>阵容强度</span></h4><div class="sd-list scroll">${clubs.map((c, i) =>
    `<button class="sd-li sd-club${c.mine ? " me" : ""}" data-sdclub="${c.id}"><i class="num">${i + 1}</i>${sdCrest(c.id, "xs")}<b>${esc(sdName(c.id))}</b><span>${c.n} 人</span><em>${c.ca == null ? "—" : starsHtml(fdStar(c.ca))}</em></button>`).join("")}</div></aside>`;
}

function sdDraw() {
  if (!SD) return;
  const el = sdEl(), v = SD.v;
  el.className = `on sd-${v.status}${SD.drawer ? " dr" : ""}`;
  let main = "";
  if (v.status === "drafting") {
    const ps = [...((v.options && v.options.players) || [])].sort((a, b) => (b.pickable - a.pickable) || (b.ca - a.ca));
    const gone = (v.options && v.options.taken) || [];
    // 用户 2026-11-27：传组条和底栏（提示＋自动选完）去掉，卡牌区撑满；“自动选完”仍在右上角菜单里
    // 用户 2026-11-27：“做成像 FM 那样 两列显示”——两排卡（名字/能力叠在卡面底部），可选的在前，本组已被签走的灰卡在后
    main = `<div class="sd-row sd-two scroll-x">${ps.map((p, k) => sdCard(p, k)).join("")}${gone.map((p, k) => sdGoneCard(p, ps.length + k)).join("")}</div>`;
  } else if (v.status === "redraft") main = sdRedraft();
  else main = sdDone();
  [...sdPlaying].forEach(sdLiveStop);       // 重画前释放视频（对象 URL / 解码器）
  el.innerHTML = `${sdTop()}<div class="sd-body">${main}${sdDrawer()}</div>${SD.sel != null ? sdSheet() : ""}${SD.menu ? sdMenu() : ""}${SD.hist ? sdHistSheet() : ""}`;
  sdBind(el);
  sdLiveWatch(el);
}
/* 卡牌行直接拖卡面滑动（用户 2026-11-27“能不能做成滑动卡面 而不是要滑下面那个条”）：手指本来就能拖；鼠标按住拖动＝横滑，拖过 6px 松手不算点卡；
   竖向滚轮也转成横滑。滚动条隐藏（CSS）。 */
function sdDragRow(row) {
  if (!row || row._drag) return;
  row._drag = true;
  let x0 = 0, s0 = 0, moved = false, down = false;
  row.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    down = true; moved = false; x0 = e.clientX; s0 = row.scrollLeft;
  });
  row.addEventListener("pointermove", (e) => {
    if (!down) return;
    const dx = e.clientX - x0;
    if (!moved && Math.abs(dx) > 6) {          // 开始拖了才捕获指针（没拖时普通点击照常落到卡上）
      moved = true; row.classList.add("dragging");
      try { row.setPointerCapture(e.pointerId); } catch (err) { /* */ }
    }
    if (moved) row.scrollLeft = s0 - dx;
  });
  const up = () => {
    if (!down) return;
    down = false;
    if (moved) setTimeout(() => { row.classList.remove("dragging"); moved = false; }, 0);
  };
  row.addEventListener("pointerup", up);
  row.addEventListener("pointercancel", up);
  row.addEventListener("lostpointercapture", up);
  row.addEventListener("click", (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); } }, true);      // 拖完松手不算点卡
  row.addEventListener("dragstart", (e) => e.preventDefault());                                              // 卡面图片不被浏览器拖走
  row.addEventListener("wheel", (e) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    row.scrollLeft += e.deltaY;
    e.preventDefault();
  }, { passive: false });
}

function sdBind(el) {
  $$(".sd-row", el).forEach(sdDragRow);
  $$(".sd-sq .sd-art[data-sdcard]", el).forEach((a) => sdUseStill(a));          // 阵容卡面墙：逐张换成无队徽卡
  $$("[data-sdp]", el).forEach((x) => x.onclick = () => { if (SD.v.status !== "drafting") return; SD.sel = +x.dataset.sdp; sound("open"); sdDraw(); });
  $$("[data-sddr]", el).forEach((x) => x.onclick = () => { const k = x.dataset.sddr; SD.drawer = SD.drawer === k ? null : k; sound("cursor"); sdDraw(); });
  $$("[data-sdclub]", el).forEach((x) => x.onclick = () => { SD.club = +x.dataset.sdclub; SD.drawer = "club"; sound("cursor"); sdDraw(); });
  const q = (s) => $(s, el);
  if (q("[data-sdmenu]")) q("[data-sdmenu]").onclick = () => { SD.menu = !SD.menu; sdDraw(); };
  if (q("[data-sdhist]")) q("[data-sdhist]").onclick = () => { SD.hist = true; sound("open"); sdDraw(); };
  $$("[data-sdx]", el).forEach((x) => x.onclick = (e) => { if (e.target !== x && !x.matches("button")) return; SD.sel = null; SD.menu = false; SD.hist = false; SD.sure = false; sound("close"); sdDraw(); });
  if (q("[data-sdauto]")) q("[data-sdauto]").onclick = () => sdAct("/api/shuffle/auto", {}, "已为你选完剩余轮次");
  if (q("[data-sdpick]")) q("[data-sdpick]").onclick = () => sdPick(+q("[data-sdpick]").dataset.sdpick);
  if (q("[data-sdbm]")) q("[data-sdbm]").onclick = () => sdAct("/api/shuffle/bookmark", { person: +q("[data-sdbm]").dataset.sdbm }, null, true);
  if (q("[data-sdabandon]")) q("[data-sdabandon]").onclick = sdAbandon;
  if (q("[data-sdsure]")) q("[data-sdsure]").onclick = () => { SD.sure = true; sdDraw(); };
  if (q("[data-sdclose]")) q("[data-sdclose]").onclick = sdClose;
  if (SD.v.status === "redraft") sdBindRedraft(el);
  if (q("[data-sdgo]")) q("[data-sdgo]").onclick = sdFinish;
}

function sdSheet() {
  const p = ((SD.v.options && SD.v.options.players) || []).find((x) => x.person === SD.sel);
  if (!p) return "";
  const off = p.pickable === false;
  return `<div class="sd-mask" data-sdx><div class="sd-sheet">
    ${sdArt(p, "big")}
    <div class="sd-det"><span class="sd-pos ${SD_GCLS[p.grp]}">${esc(posLabel(p.position))}</span><b class="sd-nm">${esc(p.name)}</b>
      <span class="sd-sub">${sdFlag(p.nation)}${esc((p.nation && p.nation.name) || "")}${p.club && p.club.name ? ` · ${esc(p.club.name)}` : ""}</span>
      ${off ? `<p class="sd-why big">${SD_WHY[p.reason] || "现在不能选"}</p>` : ""}
      <div class="sd-act"><button class="btn" data-sdbm="${p.person}">${p.bookmarked ? "★ 取消收藏" : "☆ 收藏"}</button>
        <button class="btn" data-sdx>返回</button>
        <button class="btn pri" data-sdpick="${p.person}" ${off || SD.busy ? "disabled" : ""}>选择 ›</button></div></div></div></div>`;
}
function sdMenu() {
  return `<div class="sd-mask" data-sdx><div class="sd-menu">
    ${SD.v.status === "drafting" ? `<button class="btn" data-sdauto>自动选完剩余轮次</button>` : ""}
    <button class="btn" data-sdclose>先离开（进度已保存）</button>
    ${SD.sure ? `<p class="sd-warn">已选的球员都会作废，当前生涯不受影响。确定放弃？</p><button class="btn warn" data-sdabandon>确定放弃</button>` : `<button class="btn warn" data-sdsure>放弃这次选秀</button>`}
    <button class="btn" data-sdx>取消</button></div></div>`;
}
function sdHistSheet() {
  const f = SD.v.flow || {};
  return `<div class="sd-mask" data-sdx><div class="sd-menu wide"><h4>这组在你之前被拿走的人</h4>
    <div class="sd-list">${(f.history || []).map((h) => `<div class="sd-li"><i class="num">R${h.round + 1}</i>${sdCrest(h.team, "xs")}<b>${esc(sdName(h.team))}</b><span>${esc(sdPname(h.person))}</span></div>`).join("")}</div>
    <button class="btn" data-sdx>知道了</button></div></div>`;
}

async function sdAct(path, body, done, quiet) {
  if (SD.busy) return null;
  SD.busy = true;
  let r = null;
  try {
    r = await post(path, body);
    if (!r || r.error) { toast((r && r.error) || "操作没有成功，请重试"); return null; }
    SD.v = r.status ? r : await api("/api/shuffle");
    if (!SD.v.status && r.ok) SD.v = await api("/api/shuffle");
    if (done) toast(done);
    if (!quiet) sound("ok");
    return r;
  } catch (e) { toast("操作没有成功，请重试"); return null; }
  finally { SD.busy = false; sdDraw(); }
}
async function sdPick(person) {
  const before = SD.v.round;
  SD.sel = null;
  const r = await sdAct("/api/shuffle/pick", { person }, null, true);
  if (r && SD.v.last && SD.v.last.round === before) {
    const v = SD.v, last = v.last, by = sdByTeam(last.picks), i = last.order ? last.order.indexOf(v.me) : -1;
    const next = [...(i >= 0 ? last.order.slice(i).map((t) => by[t]) : []), ...(v.pre || [])].filter((p) => p && p.card);
    await sdRoundShow(); await sdPreShow();
  }
}

/* 选秀大会演出（用户 2026-11-27“要做成像NBA2k选秀的那种感觉 每个球员都是一个个球队选择出来的感觉 不要玩家选了就完事了”）：
   每轮 20 队按本轮顺位（宿主 round_order，种子随机、每轮不同）逐个登台——队徽＋“正在选择”（读秒条）→ 卡背翻开亮出球员 → 底部签位条记下这一签。
   用户同日“不能到玩家的顺位再选吗 就是先看动画”：排在我们前面的队先演（宿主已替它们选好，view.pre），然后“轮到你了”回到选人界面；
   我们选完再从我们的签位演到最后一签，接本轮汇总。4 星以上“重磅”、抢走我方收藏、我方自己的签都有专门的特效并停留更久。可 1×/3× 切换（记住选择）或跳过本轮；
   之后照旧出本轮汇总表。减少动效时直接出汇总。只放静态卡面（不开视频），队色从队徽图取平均色。 */
const SD_SHOW_KEY = "ml.sd.show";
const sdShowMode = () => { try { return localStorage.getItem(SD_SHOW_KEY) || "full"; } catch (e) { return "full"; } };
const sdShowSet = (m) => { try { localStorage.setItem(SD_SHOW_KEY, m); } catch (e) { /* */ } };
// 演出速度（用户 2026-11-27“默认就1.5x速吧 可以让玩家自己看 也可以跳过”）：1× / 1.5× / 3× 轮换，默认 1.5×，记住玩家的选择
const SD_SPEEDS = [1, 1.5, 3], SD_SPEED_KEY = "ml.sd.speed";
const sdSpeed = () => { try { const v = parseFloat(localStorage.getItem(SD_SPEED_KEY)); return SD_SPEEDS.includes(v) ? v : 1.5; } catch (e) { return 1.5; } };
const sdSpeedNext = () => { const v = SD_SPEEDS[(SD_SPEEDS.indexOf(sdSpeed()) + 1) % SD_SPEEDS.length]; try { localStorage.setItem(SD_SPEED_KEY, String(v)); } catch (e) { /* */ } return v; };
const sdTc = new Map();                    // team -> 队色（"r,g,b"）
function sdTeamColor(id) {
  if (sdTc.has(id)) return Promise.resolve(sdTc.get(id));
  return new Promise((res) => {
    const img = new Image(), fb = "242,193,78";
    const fin = (c) => { sdTc.set(id, c); res(c); };
    img.onload = () => {
      try {
        const cv = document.createElement("canvas"); cv.width = cv.height = 24;
        const g = cv.getContext("2d"); g.drawImage(img, 0, 0, 24, 24);
        const d = g.getImageData(0, 0, 24, 24).data;
        let r = 0, gg = 0, b = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) {
          const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
          if (d[i + 3] < 200 || mx - mn < 60 || mx < 70) continue;          // 只取鲜艳的像素（白/黑/灰的描边不算）
          r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++;
        }
        fin(n > 12 ? `${Math.round(r / n)},${Math.round(gg / n)},${Math.round(b / n)}` : fb);
      } catch (e) { fin(fb); }
    };
    img.onerror = () => fin(fb);
    img.src = `/img/emblem/${id}.png`;
  });
}
/* o = { round, order: [20 个队，按本轮顺位], picks: {team: 球员}（已知的选择）, from, to: 本次要演的签位区间, turn: 演完后是否接“轮到你了” }。
   from 之前的签位（已选过的）在签位条上直接显示头像。 */
async function sdDraftNight(o) {
  const v = SD.v, me = v.me, order = o.order, n = order.length;
  const lost = new Set(((v.flow && v.flow.lost) || []).filter((x) => x.round === o.round).map((x) => x.person));
  const show = order.slice(o.from, o.to).map((t) => o.picks[t]).filter(Boolean);
  const ready = {};                         // card -> Promise（图加载完或失败）：翻牌前等它，免得翻开只看到首字母
  [...show].reverse().forEach((p) => { if (p.card) ready[p.card] = sdImg(sdArtUrl(p.card)); });          // 只等秒出的图，不等合成
  await Promise.all(order.map((t) => sdTeamColor(t)));
  const lay = document.createElement("div");
  lay.className = "sd-dn";
  lay.innerHTML = `<div class="sd-dn-beam"></div>
    <header class="sd-dn-h"><b>第 ${o.round + 1} 轮</b><span class="sd-dn-k"></span>
      <span class="sd-dn-ctl"><button class="btn sm" data-dnspd></button><button class="btn sm" data-dnskip>${o.turn ? "跳过 ›" : "跳过本轮 ›"}</button></span></header>
    <div class="sd-dn-stage">
      <div class="sd-dn-team"><span class="sd-dn-crest"></span><small class="sd-dn-st"></small><b class="sd-dn-tn"></b></div>
      <div class="sd-dn-card"><div class="sd-dn-flip"><div class="sd-dn-back"><i>73</i><small>DRAFT</small></div><div class="sd-dn-front"></div></div><span class="sd-dn-tag"></span></div>
      <div class="sd-dn-who"></div>
    </div>
    <div class="sd-dn-rail" style="--cols:${order.length > 15 ? Math.ceil(order.length / 2) : order.length}">${order.map((t, i) => { const p = i < o.from ? o.picks[t] : null;
      return `<span class="sd-dn-pip${t === me ? " me" : ""}${p ? " done" : ""}${p && lost.has(p.person) ? " lost" : ""}" data-i="${i}">${sdCrest(t, "xs")}${p ? sdFace(p) : ""}</span>`; }).join("")}</div>`;
  document.body.appendChild(lay);
  requestAnimationFrame(() => lay.classList.add("on"));
  const q = (x) => $(x, lay);
  let skip = false, wake = null;
  const spd = () => sdSpeed(), fast = () => spd() >= 3;
  const spdLabel = () => { const v = spd(); q("[data-dnspd]").textContent = `${v}× ${EN ? (v === 1 ? "Slow" : v === 3 ? "Fast" : "Play") : v === 1 ? "慢放" : v === 3 ? "快进" : "播放"}`;   /* E435：textContent 不经翻译 */ q("[data-dnspd]").classList.toggle("on", v !== 1.5); };
  spdLabel();
  q("[data-dnspd]").onclick = (e) => { e.stopPropagation(); sdSpeedNext(); spdLabel(); sound("cursor"); if (wake) wake(); };
  q("[data-dnskip]").onclick = (e) => { e.stopPropagation(); skip = true; sound("cursor"); if (wake) wake(); };
  const wait = (ms) => new Promise((r) => { const t = setTimeout(() => { wake = null; r(); }, ms / spd()); wake = () => { clearTimeout(t); wake = null; r(); }; });
  const stage = (t) => {
    lay.style.setProperty("--tc", sdTc.get(t) || "242,193,78");
    q(".sd-dn-crest").innerHTML = `<img src="/img/emblem/${t}.png" alt="" onerror="this.remove()"><i>${esc(sdCode(t))}</i>`;
    q(".sd-dn-tn").textContent = sdName(t);
    $$(".sd-dn-pip", lay).forEach((x) => x.classList.toggle("cur", order[+x.dataset.i] === t));
    q(".sd-dn-k").innerHTML = `第 <b class="num">${order.indexOf(t) + 1}</b> / ${n} 签`;
  };
  const head = show.slice(0, 2).map((p) => p.card && ready[p.card]).filter(Boolean);       // 刚打开时解码器还没热：前两签的视频帧先等好（最多 2.5 秒，舞台灯光照常）
  if (head.length) await Promise.race([Promise.all(head), new Promise((r) => setTimeout(r, 2500))]);
  for (let i = o.from; i < o.to && !skip && SD; i++) {
    const t = order[i], p = o.picks[t];
    if (!p) continue;
    const mine = t === me, big = (p.stars || 0) >= 4, stolen = lost.has(p.person);
    stage(t);
    lay.style.setProperty("--clk", `${(mine ? 500 : 650) / (spd() * 1000)}s`);
    lay.style.setProperty("--flip", fast() ? ".22s" : spd() > 1 ? ".4s" : ".55s");
    lay.className = `sd-dn on clock${mine ? " me" : ""}`;
    q(".sd-dn-st").textContent = mine ? "你的签位" : "正在选择…";
    q(".sd-dn-front").innerHTML = sdArt(p).replace(' loading="lazy"', "");          // 翻牌前就要加载好（藏起来的懒加载图不会加载）
    q(".sd-dn-who").innerHTML = "";
    q(".sd-dn-tag").textContent = "";
    if (!fast() || mine || big) sound("cursor");
    await Promise.all([wait(mine ? 500 : 650), p.card && ready[p.card] ? Promise.race([ready[p.card], new Promise((r) => setTimeout(r, 1200))]) : null]);
    if (skip || !SD) break;
    q(".sd-dn-front").innerHTML = sdArt(p).replace(' loading="lazy"', "");          // 等完再放：视频帧静态图好了就直接用它（懒加载在隐藏层里不会加载）
    lay.className = `sd-dn on reveal${mine ? " me" : ""}${big ? " big" : ""}${stolen ? " stolen" : ""}`;
    q(".sd-dn-st").textContent = mine ? "你选择了" : "选择了";
    q(".sd-dn-tag").textContent = stolen ? "抢走了你的收藏！" : mine ? "你的选择" : big ? "重磅签约" : "";
    q(".sd-dn-who").innerHTML = `<span class="sd-pos ${SD_GCLS[p.grp] || ""}">${esc(posLabel(p.position) || "")}</span><b>${esc(p.name)}</b>
      <span class="sd-sub">${sdFlag(p.nation)}${esc((p.nation && p.nation.name) || "")}</span>`;      // 2026-11-27：只要国籍和名字
    const pip = $(`.sd-dn-pip[data-i="${i}"]`, lay);
    if (pip && !pip.classList.contains("done")) { pip.classList.add("done"); if (stolen) pip.classList.add("lost"); pip.insertAdjacentHTML("beforeend", sdFace(p)); }
    if (!fast() || mine || big || stolen) sound(mine || big ? "ok" : stolen ? "ng" : "page");
    await wait(mine ? 1500 : stolen ? 1700 : big ? 1700 : 950);
  }
  if (o.turn && SD && !skip) {               // 轮到我们：队徽登台＋“轮到你了”，然后回到选人界面
    stage(me);
    lay.className = "sd-dn on turn me";
    q(".sd-dn-st").textContent = "轮到你了";
    q(".sd-dn-front").innerHTML = "";
    q(".sd-dn-who").innerHTML = `<b>该你选人了</b><span class="sd-sub">第 ${order.indexOf(me) + 1} 签 · 从本组 ${((v.options && v.options.players) || []).filter((x) => x.pickable).length} 名可选球员中挑一人</span>`;
    q(".sd-dn-tag").textContent = "";
    sound("ok");
    await wait(1300);
  }
  lay.classList.add("out");
  await new Promise((r) => setTimeout(r, 220));
  lay.remove();
}

const sdShowOn = () => !REDUCED && sdShowMode() !== "off";
const sdByTeam = (list) => { const m = {}; (list || []).forEach((p) => { m[p.team] = p; }); return m; };
async function sdPreShow() {                // 本轮排在我们前面的队先选（宿主已替它们选好），演完“轮到你了”
  const v = SD && SD.v;
  if (!v || v.status !== "drafting" || !v.order || !sdShowOn()) return;
  const slot = v.order.indexOf(v.me);
  await sdDraftNight({ round: v.round, order: v.order, picks: sdByTeam(v.pre), from: 0, to: slot, turn: true });
}

async function sdRoundShow() {             // 我们选完：从我们的签位演到最后一签，再出本轮汇总
  const last = SD.v.last;
  if (sdShowOn() && last.order) {
    await sdDraftNight({ round: last.round, order: last.order, picks: sdByTeam(last.picks), from: last.order.indexOf(SD.v.me), to: last.order.length, turn: false });
  }
  if (SD) await sdRoundSummary();
}

/* 本轮汇总：20 张大卡按本轮顺位排两行，卡下只有队徽（我方金框、抢走我方收藏的红框）；不显示名字/小头像/CA（用户 2026-11-27）。
   不再自动关闭：点任意处继续。 */
function sdRoundSummary() {
  return new Promise((done) => {
    const v = SD.v, last = v.last, lost = new Set(((v.flow && v.flow.lost) || []).filter((x) => x.round === last.round).map((x) => x.person));
    const by = sdByTeam(last.picks);
    const picks = (last.order || last.picks.map((p) => p.team)).map((t) => by[t]).filter(Boolean);
    const lay = document.createElement("div");
    lay.className = "sd-rr" + (REDUCED ? " now" : "");
    const f = v.flow;
    // 2026-11-27 用户：“收到什么组”放到上面；30 张卡不必一页塞满，做成上下滑动（卡片按原比例，每行 8 张）
    const flow = f && f.got_from && v.status === "drafting" ? `整组传走 <i>→</i> 你收到 ${sdCrest(f.got_from, "xs")}<b>${esc(sdName(f.got_from))}</b> 的组` : v.status === "drafting" ? "" : "26 轮全部选完";
    lay.innerHTML = `<div class="sd-rr-h"><b>第 ${last.round + 1} 轮</b><span>${picks.length} 支球队的选择</span><span class="sd-rr-f">${flow}</span><span class="muted sd-rr-go">点击继续</span></div>
      <div class="sd-rr-cards">${picks.map((p, i) => `<div class="sd-rr-c${p.team === v.me ? " me" : ""}${lost.has(p.person) ? " lost" : ""}" style="--i:${i}">
        ${sdArt(p)}<span class="sd-rr-tm">${sdCrest(p.team, "xs")}${p.team === v.me ? "<b>你</b>" : lost.has(p.person) ? "<em>收藏</em>" : `<i class="num">${i + 1}</i>`}</span></div>`).join("")}</div>
`;
    document.body.appendChild(lay);
    sound("page");
    let closed = false;
    const close = () => { if (closed) return; closed = true; lay.classList.add("out"); sound("cursor"); setTimeout(() => { lay.remove(); done(); }, REDUCED ? 0 : 260); };
    lay.onclick = close;
  });
}

function sdRedraft() {
  const v = SD.v, mine = [...((v.summary && v.summary.mine) || [])].sort((a, b) => (SD_ORDER[a.grp] - SD_ORDER[b.grp]) || (b.ca - a.ca));
  const max = (v.redraft && v.redraft.max) || 3, outs = new Set(SD.swaps.map((s) => s[0])), ins = new Set(SD.swaps.map((s) => s[1]));
  // 2026-11-27 用户：“剩余球员可以按照 门将后卫中场前锋来筛选的 然后我的球员也可以”——一条筛选同时管两边（换人本来就只能同位置）；点了自己的球员就跟到他的位置
  const g = SD.out ? (mine.find((p) => p.person === SD.out) || {}).grp : SD.rg || null;
  const all = v.leftovers || [];
  const left = [...all].filter((p) => !g || p.grp === g).sort((a, b) => (SD_ORDER[a.grp] - SD_ORDER[b.grp]) || (b.ca - a.ca));
  const mineShown = mine.filter((p) => !g || p.grp === g || outs.has(p.person) || SD.out === p.person);
  const tabs = [[null, "全部", mine.length, all.length], ...Object.keys(SD_GRP).map((k) => [k, SD_GRP[k], mine.filter((p) => p.grp === k).length, all.filter((p) => p.grp === k).length])]
    .map(([k, n, a, b]) => `<button class="chip sm${(g || null) === k ? " on" : ""}" data-sdrg="${k || ""}">${k ? `<i class="sd-gd ${SD_GCLS[k]}"></i>` : ""}${n} <small>${a} · ${b}</small></button>`).join("");
  // 2026-11-27 用户：“这个界面能不能显示球员卡面啊 现在这样子谁看得出来 剩余球员和我的球员是哪张卡”——两边都改成小卡（卡面包图，秒出）
  const mini = (p, attr, on, dim) => `<button class="sd-mc${on ? " on" : ""}${dim ? " dim" : ""}" ${attr}="${p.person}" data-g="${p.grp}" title="${esc(p.name)}">${sdArt(p)}`
    + `<span class="sd-pos ${SD_GCLS[p.grp]}">${esc(posLabel(p.position))}</span><span class="sd-mn">${sdFlag(p.nation)}<b>${esc(p.name)}</b></span></button>`;
  return `<div class="sd-rdf"><p class="sd-rdh">可以换掉最多 <b>${max}</b> 人：先点你的球员，再点右边同位置的剩余球员。已选 <b>${SD.swaps.length}</b>/${max}
      ${SD.swaps.map(([o, n]) => `<span class="sd-sw">${esc((mine.find((p) => p.person === o) || {}).name)} → ${esc(((v.leftovers || []).find((p) => p.person === n) || {}).name)}</span>`).join("")}</p>
    <div class="sd-rgf">${tabs}<span class="muted">我的 · 剩余</span></div>
    <div class="sd-rdc"><section><h4>我的球员</h4><div class="sd-mcs scroll">${mineShown.map((p) => mini(p, "data-sdout", SD.out === p.person || outs.has(p.person), false)).join("")}</div></section>
      <section><h4>剩余球员${g ? `（${SD_GRP[g]}）` : ""}</h4><div class="sd-mcs scroll">${left.map((p) => mini(p, "data-sdin", ins.has(p.person), !SD.out)).join("") || `<p class="muted">先点左边的球员</p>`}</div></section></div>
    <footer class="sd-ft"><button class="btn" data-sdclear ${SD.swaps.length || SD.out ? "" : "disabled"}>清空</button><span></span>
      <button class="btn" data-sdskip>不换了</button><button class="btn pri" data-sdredo ${SD.swaps.length ? "" : "disabled"}>确认换人（${SD.swaps.length}）</button></footer></div>`;
}
function sdBindRedraft(el) {
  const max = (SD.v.redraft && SD.v.redraft.max) || 3;
  $$("[data-sdout]", el).forEach((x) => x.onclick = () => { const p = +x.dataset.sdout; if (SD.swaps.some((s) => s[0] === p)) { SD.swaps = SD.swaps.filter((s) => s[0] !== p); SD.out = null; } else SD.out = SD.out === p ? null : p; sound("cursor"); sdDraw(); });
  $$("[data-sdin]", el).forEach((x) => x.onclick = () => {
    if (!SD.out) return toast("先点左边要换下的球员");
    if (SD.swaps.length >= max) return toast(`最多换 ${max} 人`);
    SD.swaps.push([SD.out, +x.dataset.sdin]); SD.out = null; sound("ok"); sdDraw();
  });
  $$("[data-sdrg]", el).forEach((x) => x.onclick = () => { SD.rg = x.dataset.sdrg || null; SD.out = null; sound("cursor"); sdDraw(); });
  const q = (s) => $(s, el);
  q("[data-sdclear]").onclick = () => { SD.swaps = []; SD.out = null; sdDraw(); };
  q("[data-sdskip]").onclick = () => sdAct("/api/shuffle/skip-redraft", {});
  q("[data-sdredo]").onclick = async () => { const s = SD.swaps; const r = await sdAct("/api/shuffle/redraft", { swaps: s }, "换人完成"); if (r) { SD.swaps = []; SD.out = null; sdDraw(); } };
}

function sdDone() {
  const v = SD.v, mine = [...((v.summary && v.summary.mine) || [])].sort((a, b) => (SD_ORDER[a.grp] - SD_ORDER[b.grp]) || (b.ca - a.ca));
  const clubs = [...((v.summary && v.summary.clubs) || [])].sort((a, b) => (b.ca || 0) - (a.ca || 0)), rank = clubs.findIndex((c) => c.mine) + 1;
  const avg = clubs.length ? Math.round(clubs.reduce((s, c) => s + (c.ca || 0), 0) / clubs.length) : 0, mc = (clubs.find((c) => c.mine) || {}).ca;
  return `<div class="sd-done"><div class="sd-sum"><div><small>阵容强度</small><b>${mc == null ? "—" : starsHtml(fdStar(mc))}</b><span>联赛平均 ${starsHtml(fdStar(avg))}</span></div>
      <div><small>联赛排名</small><b class="num">${rank || "—"}</b><span>/ ${clubs.length} 队</span></div>
      <div><small>最强</small><b>${esc((mine.slice().sort((a, b) => b.ca - a.ca)[0] || {}).name || "—")}</b><span>${mine.length} 人阵容</span></div></div>
    <div class="sd-row sd-two scroll-x">${mine.map((p, k) => sdCard(p, k)).join("")}</div>
    <footer class="sd-ft"><span class="muted">开始后当前生涯会自动保存，回大厅可以切回</span><button class="btn pri" data-sdgo ${SD.busy ? "disabled" : ""}>${SD.busy ? "正在创建生涯…" : "开始生涯 ›"}</button></footer></div>`;
}

async function sdFinish() {
  if (SD.busy) return;
  SD.busy = true; sdDraw();
  let r = null;
  try { r = await post("/api/shuffle/finish", {}); } catch (e) { r = null; }
  if (!r || !r.ok) { SD.busy = false; sdDraw(); return toast((r && (r.error || (PICK_FAIL[r.reason]))) || "没能创建生涯，存档没有改动，请重试"); }
  sdClose();
  if (typeof pick === "object") { pick.leagues = null; pick.team = null; }
  cur = { sec: "home", tab: 0 };
  for (const k of Object.keys(BIZ)) delete BIZ[k];
  screen = "game";
  sound("ok");
  await refresh(true);
  if (typeof CUP !== "undefined" && CUP) { cur = { sec: "season", tab: 0 }; return refresh(true); }      // 选秀杯赛：直接进杯赛页（不再揭晓）
  if (typeof fdOpen === "function") await fdOpen();          // 同梦幻选秀：进生涯前揭晓我方 26 人
}
async function sdAbandon() {
  SD.menu = false; SD.sure = false;
  const r = await post("/api/shuffle/abandon", {});
  if (r && r.error) return toast(r.error);
  sdClose();
  toast("已放弃这次选秀");
  if (screen === "pick" && typeof drawPick === "function") drawPick();
}
function sdClose() {
  [...sdPlaying].forEach(sdLiveStop);
  if (sdObs) { sdObs.disconnect(); sdObs = null; }
  sdSeen.clear();
  const el = $("#sd");
  if (el) { el.classList.remove("on"); setTimeout(() => el.remove(), 220); }
  SD = null;
  if (screen === "pick" && typeof renderPick === "function") renderPick();
}
async function sdStart(team, comp) {          // 新建游戏页“洗牌选秀 → 开始选秀”
  const r = await post("/api/shuffle/start", { team, comp });
  if (!r || r.error) throw new Error((r && r.reason === "unknown-action") ? "当前游戏版本还不支持洗牌选秀，请更新后重试" : (r && r.error) || "没能开始选秀，请重试");
  await sdOpen();
}
window.__sdOpen = sdOpen;                       // 调试入口
window.__sdRound = () => (SD && SD.v.last ? sdRoundShow() : null);     // 调试：重放上一轮结算层
/* ================= E408 选秀杯赛（D4 页面） =================
   方案 outputs/reference/DRAFT_LEAGUE_MODE_2026-11-27.md；宿主 idl_cup（GET /api/cup，POST /api/cup/plan、/api/cup/sim、/api/cup/sim-end，
   开局 POST /api/shuffle/start {team, cup: true, seed}）。用户原则“只做减法”：杯赛生涯只留“杯赛”（概览 / 积分榜 / 季后赛）与“球队”（阵容 / 球员），
   转会、财务、成长、新闻、董事会、日历等入口一律不显示；阵容 / 球员页、开球过场、选秀页、揭晓页全用大师联赛现成的。 */
let CUP = null;                                   // GET /api/cup 的结果；不是杯赛生涯时为 null
const ML_SECTIONS = SECTIONS;
const CUP_SECTIONS = {
  season: { t: "杯赛", tabs: [["概览", viewCupHome], ["积分榜", viewCupTables], ["季后赛", viewCupBracket]] },
  squad:  { t: "球队", tabs: [["阵容", viewLineup], ["球员", viewPlayers]] },
};
const CUP_TABS = CUP_SECTIONS.season.tabs.slice();     // E434：本届开了肉鸽才多出“命运记录”页签（cupSync 里按 CUPR 重排）
const CUP_STAGE = { regular: "常规赛", r1: "季后赛首轮", sf: "分区半决赛", cf: "分区决赛", final: "总决赛" };
const CUP_CONF = { east: "东部", west: "西部" };
const CUP_COL = { r1: "首轮", sf: "分区半决赛", cf: "分区决赛" };     // 对阵图列名（写死成词条，英文模式才能翻译）
let cupNames = null;                              // 30 队跨五个联赛：/api/state 只带本联赛的队名，其余从联赛列表补

async function cupTeamNames() {
  if (!cupNames) {
    cupNames = {};
    try { ((await api("/api/season/options?all=1")).leagues || []).forEach((l) => (l.teams || []).forEach((t) => { cupNames[t.id] = t; })); } catch (e) { /* 读不到就显示 #id */ }
  }
  // 2026-11-29 用户“大选秀杯赛中其他队都没有那个颜色，全是灰色”：外联赛的队以前只补了队名，没有队色（c / ink），tcolor 全落到默认灰。
  if (S && S.teams) Object.entries(cupNames).forEach(([id, t]) => {
    const o = S.teams[id] || (S.teams[id] = { zh: t.zh, latin: t.latin, short: t.short });
    if (!o.c && t.c) o.c = t.c;
    if (!o.ink && t.ink) o.ink = t.ink;
  });
}
// 每次刷新：是不是杯赛生涯决定左栏分区（SECTIONS 换成精简版）
async function cupSync() {
  let v = null;
  if (S && S.career) { try { v = await api("/api/cup"); } catch (e) { v = null; } }
  CUP = v && v.mode === "draft_cup" ? v : null;
  CUPR = null;                                     // E434 肉鸽：只有本届开了才读（CUP.rogue 由 season_view 带上），没开 = 一个请求都不多
  if (CUP && CUP.rogue && CUP.rogue.enabled) { try { const r = await api("/api/cup/rogue"); CUPR = r && r.enabled ? r : null; } catch (e) { CUPR = null; } }
  CUP_SECTIONS.season.tabs = CUPR ? [...CUP_TABS, ["命运记录", viewCupFate]] : CUP_TABS;
  r2Sections();                                    // E434-v2：v2 届的侧栏多出“背包”“商店”两个分区
  SECTIONS = CUP ? CUP_SECTIONS : ML_SECTIONS;
  if (CUP) await cupTeamNames();
}
const cupCross = (id) => /^RS-X-/.test(String(id || ""));          // 2026-11-29：东西两区本轮轮空的两队互踢一场跨区赛
const cupLabel = (n) => !n ? "" : n.stage === "regular" ? `常规赛 第 ${n.round} 轮${cupCross(n.id) ? " · 跨区赛" : ""}` : `${CUP_STAGE[n.stage]}${n.legs === 2 ? (n.leg === 1 ? " · 首回合" : " · 次回合") : ""}`;
function cupMyRow() {
  if (!CUP) return null;
  const conf = CUP.conf.east.includes(CUP.our) ? "east" : "west", rows = CUP.tables[conf] || [];
  const i = rows.findIndex((r) => r.club === CUP.our);
  return { conf, pos: i + 1, row: rows[i] || null };
}
// 一个两回合（或总决赛单场）对决的总比分：[a, b]（含加时）与点球
function cupAgg(t) {
  let a = 0, b = 0;
  (t.legs || []).forEach((l) => { if (l.hg == null) return; if (l.home === t.a) { a += l.hg; b += l.ag; } else { a += l.ag; b += l.hg; } });
  if (t.et) { a += t.et[0]; b += t.et[1]; }
  return { a, b, played: (t.legs || []).some((l) => l.hg != null), pens: t.pens };
}

/* ---- 杯赛生涯的外壳：顶栏只有 分区排名 / 模拟 / 开赛 ---- */
async function renderCupShell() {
  const c = S.career, n = CUP.next, mr = cupMyRow();
  document.documentElement.style.setProperty("--club", c.club_color || "#2c3038");
  document.documentElement.style.setProperty("--club-ink", c.club_ink || "#fff");
  const can = !!n && !CUP.armed, blk = fateBlocked();
  const goTxt = blk ? `<div>${fateBlockMsg()}<small>${n ? `${esc(cupLabel(n))} · 选完才能开赛` : "选完才能开赛"}</small></div>${svg("shield", 2)}` : n ? `${crest(n.opponent)}<div>${esc(cupLabel(n))}<small>${n.is_home ? "主场" : "客场"} · ${esc(tname(n.opponent))}</small></div>${GO_PLAY}`
    : `<div>${CUP.phase === "done" ? "本届已结束" : "已出局"}<small>${CUP.champion ? `冠军 ${esc(tname(CUP.champion))}` : "看看谁夺冠"}</small></div>`;
  $("#app").innerHTML = `<div class="app cup-app">
    <header class="top">
      <button class="brand" title="${esc(tname(me()))} · 球队" aria-label="${esc(tname(me()))} · 球队">${crest(me())}</button>
      <nav class="subnav" id="subnav"></nav><div class="tools" id="tools"></div><div class="fill"></div>
      ${r2TopBar()}
      <div class="stat lgbar jump" data-jump="season:1" role="button" tabindex="0" title="${CUP_CONF[mr.conf]}积分榜">${svg("season")}<div>${CUP_CONF[mr.conf]}</div><span class="num">${mr.pos || "—"}</span></div>
      <div class="stat opt"><div>积分</div><span class="num">${mr.row ? mr.row.pts : 0}</span></div>
      <button class="simbtn${blk ? " blocked" : ""}" id="simbtn" title="${blk ? fateBlockMsg() : "不亲自上场，直接模拟这场比赛"}" ${can ? "" : "disabled"}>${svg("bolt", 1.8)}<span>模拟</span></button>
      <button class="go${blk ? " blocked" : ""}" data-act="kickoff" title="${blk ? fateBlockMsg() : ""}" ${n || blk ? "" : "disabled"}>${goTxt}</button>
    </header>
    <nav class="rail"><div class="ind" id="rind"></div>
      ${Object.entries(SECTIONS).map(([k, s]) => `<button class="ri" data-sec="${k}">${svg(k, 1.7)}${s.t}${r2RailBadge(k)}</button>`).join("")}
      <div class="sp"></div><button class="ri ri-menu" id="tosettings" title="设置">${svg("gear", 1.7)}设置</button></nav>
    <main class="main"><div class="page" id="page"></div></main></div>`;
  $$(".ri[data-sec]").forEach((b) => b.onclick = () => openSec(b.dataset.sec));
  $$(".top .jump").forEach((el) => { el.onclick = () => { sound("page"); navLink(el.dataset.jump); }; });
  $(".brand").onclick = () => openSec("squad");
  $("#tosettings").onclick = () => { sound("open"); openSettings(); };
  $(".go").onclick = () => cupKick();
  $("#simbtn").onclick = () => { if (!$("#simbtn").disabled) cupSim(); };
  fitTop(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTop);
  prefetchSquadFaces();
  if (!SECTIONS[cur.sec]) cur = { sec: "season", tab: 0 };
  openSec(cur.sec, cur.tab, { silent: true, redraw: true });
  fateCheck();                               // E434：有等着我们选的 → 命运时刻；刚输球 → 对方的选择
}
function cupKick() {
  const n = CUP && CUP.next;
  if (fateBlocked()) { sound("back"); return fateOpen(); }      // 后端 pending 时不会放行，界面是唯一的挡板
  if (!n) return;
  kickoff({ home: n.is_home, neutral: false, opponent: n.opponent, label: `选秀杯赛 · ${cupLabel(n)}` });
}
let cupBusy = false;
async function cupSim() {
  if (cupBusy) return;
  if (fateBlocked()) { sound("back"); return fateOpen(); }
  cupBusy = true; sound("page");
  let r = null;
  try { r = await post("/api/cup/sim", {}); } catch (e) { r = null; }
  cupBusy = false;
  if (!r || !r.ok) return toast(r && r.reason === "match-armed" ? "这场比赛已经准备开赛，请进游戏踢完" : "模拟失败，请重试");
  if (!r.report) toast(`模拟结果 ${r.score[0]} : ${r.score[1]}（${{ win: "胜", draw: "平", loss: "负" }[r.result]}）`);
  cupRepHold = !!r.report;   // E435：先看这场的战报，关掉战报再弹命运时刻（肉鸽）
  await refresh(true);       // 模拟也会触发肉鸽：刷新后外壳画完会自己弹出命运时刻
  if (r.report) await cupReport(r.report);
}
// E435：我方模拟的杯赛比赛＝联赛的战报页（宿主 /api/fixture/cup:<场次>，结构同联赛，另带阶段与两回合总比分）；亲自踢的比赛没有战报
let cupRepHold = false;
async function cupReport(fid) {
  delete fxCache[fid];
  await openReport(fid);
  const l = $(".layer");
  const done = () => { if (!cupRepHold) return; cupRepHold = false; fateCheck(); };
  if (!l) return done();                    // 战报没读出来：直接接命运时刻
  const mo = new MutationObserver(() => { if (!l.isConnected) { mo.disconnect(); done(); } });   // 返回、切页、重画都算关掉
  mo.observe(document.body, { childList: true, subtree: true });
}

/* ---- 概览 ---- */
async function viewCupHome() {
  const v = CUP, n = v.next, mr = cupMyRow();
  let main;
  if (n) {
    // 2026-11-29 用户“应该是主场在左边客场在右边的”：左主右客（中立场我方在左）；agg_before 是（我方, 对方），跟着换成主 : 客
    const [L, R] = n.is_home !== false ? [me(), n.opponent] : [n.opponent, me()], ab = n.agg_before;
    const agg = ab ? `<div class="cup-agg">首回合 ${L === me() ? `${ab[0]} : ${ab[1]}` : `${ab[1]} : ${ab[0]}`}</div>` : "";
    main = `<div class="card cup-next" style="--i:0"><div class="ch">下一场<span class="r">${esc(cupLabel(n))}</span></div>
      <div class="cb"><div class="cup-vs">${crest(L, "xl")}<div class="cup-mid"><b>VS</b><em>${n.is_home ? "主场" : "客场"}</em>${agg}</div>${crest(R, "xl")}</div>
        <div class="cup-vsn"><span>${esc(tname(L))}</span><span>${esc(tname(R))}</span></div>
        <div class="cup-acts"><button class="btn${fateBlocked() ? " blocked" : ""}" data-idl="sim" ${v.armed ? "disabled" : ""}>模拟这场</button><button class="btn pri${fateBlocked() ? " blocked" : ""}" data-idl="kick">开始比赛</button></div>${cupBlockNote()}
        ${n.decider && n.stage !== "regular" ? `<p class="cup-note">${n.legs === 1 ? "单场决胜：" : "次回合："}总比分打平进加时，再平点球</p>` : ""}</div></div>`;
  } else if (fateBlocked()) {                 // 肉鸽：晋级后等我们选完，下一轮对手才排出来（这时 next 为空，不是出局）
    main = `<div class="card cup-next" style="--i:0"><div class="ch">命运时刻</div>
      <div class="cb cup-end"><b>先完成命运时刻</b><small>选完才会排出下一场</small>
        <div class="cup-acts"><button class="btn pri" data-idl="fate">去选择</button></div></div></div>`;
  } else {
    const champ = v.champion, won = champ === v.our;
    main = `<div class="card cup-next${won ? " won" : ""}" style="--i:0"><div class="ch">${v.phase === "done" || champ ? "本届结束" : "已出局"}</div>
      <div class="cb cup-end">${champ ? `${crest(champ, "xl")}<b>${won ? "你夺得了选秀杯赛冠军！" : `冠军：${esc(tname(champ))}`}</b>` : `<b>你已被淘汰</b>`}
        <small>${cupSummary(v)}</small>
        <div class="cup-acts"><button class="btn" data-idl="bracket">查看对阵</button><button class="btn pri" data-idl="again">再来一届</button></div></div></div>`;
  }
  const mine = (v.ours || []).slice(-6).reverse().map((m) => { const rs = m.score[0] > m.score[1] ? "W" : m.score[0] < m.score[1] ? "L" : "D";
    return `<div class="fxl"${m.report ? ` data-fx="${esc(m.report)}" data-sound="page" title="${"看战报"}"` : ""}><span class="fs-s">${cupCross(m.match) ? "跨区赛" : CUP_STAGE[m.stage]}</span>${crest(m.opponent, "sm")}<span>${esc(tname(m.opponent))}</span><span class="ha${m.home ? " h" : ""}">${m.home ? "主" : "客"}</span><span class="num" style="color:var(--${rs === "W" ? "win" : rs === "L" ? "loss" : "draw"})">${m.score[0]}:${m.score[1]}</span>${m.src === "sim" ? `<i class="cup-sim">模拟</i>` : ""}</div>`; }).join("");
  const rows = (v.tables[mr.conf] || []).map((r, i) => cupRow(r, i, true)).join("");
  return `<div class="view v-cup">
    <div class="cup-col${CUPR ? " rg" : ""}">${main}${cupRogueStrip()}
      <div class="card" style="--i:1"><div class="ch">我的比赛<span class="r">${(v.ours || []).length} 场${cupOurBye() ? ` · 第 ${cupOurBye()} 轮轮空` : ""}${(v.ours || []).some((m) => m.report) ? `<i class="cup-hint"> · 点模拟的比赛看战报</i>` : ""}</span></div><div class="cb scroll">${mine || `<div class="empty-note">还没有比赛</div>`}</div></div></div>
    <div class="card" style="--i:2"><div class="ch">${CUP_CONF[mr.conf]}积分榜${cupByeNote(mr.conf)}</div><div class="cb scroll" style="padding-top:0">${cupTable(rows, true)}</div></div></div>`;
}
function cupSummary(v) {
  const o = v.ours || [];
  const w = o.filter((m) => m.score[0] > m.score[1]).length, d = o.filter((m) => m.score[0] === m.score[1]).length;
  const far = o.length ? CUP_STAGE[o[o.length - 1].stage] : "常规赛";
  return `${o.length} 场 ${w} 胜 ${d} 平 ${o.length - w - d} 负 · 走到${far}`;
}
// 2026-11-29 用户“为什么会出现CPU踢了5场但是玩家只踢了3场”：每区 15 队，每轮一队轮空——积分榜标出本轮轮空的队，我的比赛写出我方轮空的轮次
const cupByeOf = (c, rd) => (CUP && CUP.byes && CUP.byes[c] && rd != null) ? CUP.byes[c][String(rd)] : null;
const cupIsBye = (club) => CUP && CUP.round != null && ["east", "west"].some((c) => cupByeOf(c, CUP.round) === club);
const cupOurBye = () => { const c = CUP && Object.keys(CUP.byes || {}).find((k) => (CUP.conf[k] || []).includes(CUP.our)); if (!c) return null; const r = Object.keys(CUP.byes[c]).find((k) => CUP.byes[c][k] === CUP.our); return r ? +r : null; };
const cupByeNote = (c) => { const t = cupByeOf(c, CUP && CUP.round); return t != null ? `<span class="r">第 ${CUP.round} 轮 · 轮空：${esc(tname(t))}</span>` : ""; };
const cupRow = (r, i, short) => `<tr class="go-row${r.club === CUP.our ? " me" : ""}${i < 8 ? " cup-z" : ""}" data-team="${r.club}"><td class="muted">${i + 1}</td><td class="name"><span class="tn">${crest(r.club, "sm")}<span>${esc(tname(r.club))}</span>${cupIsBye(r.club) ? `<i class="cup-bye">轮空</i>` : ""}</span></td><td class="n">${r.played}</td>${short ? "" : `<td class="n">${r.w}</td><td class="n">${r.d}</td><td class="n">${r.l}</td><td class="n">${r.gf}:${r.ga}</td>`}<td class="n">${r.gd > 0 ? "+" : ""}${r.gd}</td><td class="n"><span class="num">${r.pts}</span></td></tr>`;
const cupTable = (rows, short) => `<table><thead><tr><th>#</th><th>球队</th><th class="n">赛</th>${short ? "" : `<th class="n">胜</th><th class="n">平</th><th class="n">负</th><th class="n">进:失</th>`}<th class="n">净</th><th class="n">分</th></tr></thead><tbody>${rows}</tbody></table>`;

/* ---- 东西部积分榜 ---- */
async function viewCupTables() {
  return `<div class="view v-cup2">${["east", "west"].map((c, k) => `<div class="card" style="--i:${k}"><div class="ch">${CUP_CONF[c]}${cupByeNote(c)}</div>
    <div class="cb scroll" style="padding-top:0">${cupTable((CUP.tables[c] || []).map((r, i) => cupRow(r, i, false)).join(""), false)}</div></div>`).join("")}</div>`;
}

/* ---- 季后赛对阵：东部 首轮→半决赛→决赛 → 总决赛 ← 西部 ---- */
function cupTie(t) {
  if (!t || t.pending || t.a == null) {
    return `<div class="cup-tie tbd"><div class="cup-tr"><span class="cup-ts">${(t && t.sb) || ""}</span><i>待定</i></div><div class="cup-tr"><span class="cup-ts">${(t && t.sa) || ""}</span><i>待定</i></div></div>`;
  }
  const g = cupAgg(t), me2 = t.a === CUP.our || t.b === CUP.our;
  const side = (id, seed, goals, pk) => `<div class="cup-tr${t.winner === id ? " w" : t.winner != null ? " l" : ""}"><span class="cup-ts">${seed || ""}</span>${crest(id, "sm")}<span class="cup-tn">${esc(tcode(id))}</span><b>${g.played ? goals : ""}${pk != null ? `<small>(${pk})</small>` : ""}</b></div>`;
  return `<div class="cup-tie${me2 ? " me" : ""}" title="${esc(tname(t.a))} vs ${esc(tname(t.b))}">${side(t.b, t.sb, g.b, g.pens && g.pens[1])}${side(t.a, t.sa, g.a, g.pens && g.pens[0])}</div>`;
}
async function viewCupBracket() {
  const b = CUP.bracket;
  const col = (c, i) => `<div class="cup-bc"><small>${CUP_CONF[c]} · ${CUP_COL[["r1", "sf", "cf"][i]]}</small>${b[c].rounds[i].ties.map(cupTie).join("")}</div>`;
  const champ = b.champion ? `<div class="cup-champ">${crest(b.champion, "lg")}<b>${esc(tname(b.champion))}</b><small>冠军</small></div>` : "";
  return `<div class="view v-cupb"><div class="card" style="--i:0"><div class="cb cup-br">
    ${col("east", 0)}${col("east", 1)}${col("east", 2)}
    <div class="cup-bc cup-fin"><small>总决赛</small>${cupTie(b.final)}${champ}</div>
    ${col("west", 2)}${col("west", 1)}${col("west", 0)}</div></div></div>`;
}

/* ---- 设置页：本届 30 队与东西部分组 → 选执教球队 → 开始选秀 ---- */
let cupPlan = null, cupPick = null, cupBusySetup = false, cupConfirm = false, cupArchOk = false;     // cupArchOk：大厅“新的一届”已确认归档，不再问第二次
async function openCupSetup(reroll) {
  screen = "cupsetup"; sound("page");
  if (!cupPlan || reroll) {
    $("#app").innerHTML = `<div class="loading-screen">正在抽选本届 30 支球队…</div>`;
    try { cupPlan = await post("/api/cup/plan", {}); } catch (e) { cupPlan = null; }
    if (!cupPlan || !cupPlan.ok) { cupPlan = null; toast("暂时无法开始选秀杯赛，请重试"); return toHub(); }
    cupPick = null;
  }
  if (!cupNames) await cupTeamNames();
  renderCupSetup();
}
const cupN = (id) => { const t = (cupNames || {})[id] || T(id); return (EN ? t.latin || t.zh : t.zh || t.latin) || `#${id}`; };
function renderCupSetup() {
  const p = cupPlan, conf = (c) => p.conf[c].map((id) => `<button class="cup-club${cupPick === id ? " on" : ""}" data-club="${id}"><span class="cw"><img src="/img/emblem/${id}.png" alt="" onerror="this.parentNode.classList.add('fb')"><i>${esc(String(cupN(id)).slice(0, 2))}</i></span><span>${esc(cupN(id))}</span></button>`).join("");
  $("#app").innerHTML = `<div class="cup-setup">
    <header><div><b>选秀杯赛</b><small>30 支五大联赛球队洗牌选秀 · 东西部各 15 队常规赛 14 场 · 各区前 8 进季后赛（两回合）· 总决赛单场</small>
      <small class="cup-rule">肉鸽规则：每场比赛后抽奖 · 赢了得代币、增益卡或掠夺对手球员的机会，输了可能被扣代币、吃负面卡或被对手换走人 · 代币可以去商店改卡 · AI 球队也一样</small></div>
      <button class="btn" id="cup-back" data-sound="back">返回</button></header>
    <div class="cup-confs">${["east", "west"].map((c) => `<section><h3>${CUP_CONF[c]}</h3><div class="cup-grid">${conf(c)}</div></section>`).join("")}</div>
    <footer><span>${cupPick ? `执教：<b>${esc(cupN(cupPick))}</b>（${CUP_CONF[p.conf.east.includes(cupPick) ? "east" : "west"]}）` : "点一支球队来执教"}</span>
      <button class="btn" id="cup-reroll">换一种分组</button><button class="btn" id="cup-rand">随机执教</button>
      <button class="btn pri" id="cup-go" ${cupPick && !cupBusySetup ? "" : "disabled"}>${cupBusySetup ? "正在准备选秀…" : "开始选秀"}</button></footer>
    ${cupConfirm ? `<div class="mn-modal"><div class="mn-dlg"><b>开始选秀杯赛？</b>
      <p>当前生涯（${esc(tname(me()))}）会被归档，可以随时在“存档”里找回。</p>
      <div class="mn-acts"><button class="btn" data-cc="no" data-sound="back">取消</button><button class="btn pri" data-cc="yes" data-sound="ok">开始</button></div></div></div>` : ""}
  </div>`;
  $$(".cup-club").forEach((b) => b.onclick = () => { sound("cursor"); cupPick = +b.dataset.club; renderCupSetup(); });
  $("#cup-back").onclick = () => { cupArchOk = false; toHub(); };
  $("#cup-reroll").onclick = () => openCupSetup(true);
  $("#cup-rand").onclick = () => { sound("cursor"); const all = [...p.conf.east, ...p.conf.west]; cupPick = all[Math.floor(Math.random() * all.length)]; renderCupSetup(); };
  $("#cup-go").onclick = () => { if (!cupPick) return; if (S && S.career && !cupArchOk) { cupConfirm = true; return renderCupSetup(); } cupStart(); };
  $$("[data-cc]").forEach((b) => b.onclick = () => { cupConfirm = false; if (b.dataset.cc === "yes") return cupStart(); renderCupSetup(); });
}
async function cupStart() {
  cupBusySetup = true; renderCupSetup();
  let r = null;
  try { r = await post("/api/shuffle/start", { team: cupPick, cup: true, seed: cupPlan.seed, rogue: true }); } catch (e) { r = null; }
  cupBusySetup = false;
  if (r && r.reason === "session-exists") { toast("还有一场没选完的选秀，先继续它"); return sdOpen(); }
  if (!r || !r.ok) { renderCupSetup(); return toast((r && r.error) || "没能开始选秀，请重试"); }
  cupPlan = null; cupArchOk = false; fateSeenSet("");
  sound("ok");
  await sdOpen();
}
function cupSaveCard() {
  const mr = cupMyRow(), n = CUP.next;
  return `<div class="mn-sv"><small class="mn-cap">当前存档 · 选秀杯赛</small>
      <div class="mn-club">${crest(me(), "xl")}<div><b>${esc(tname(me()))}</b><span>${CUP_CONF[mr.conf]} · 第 ${mr.pos} 名</span></div></div>
      <div class="mn-stats"><div><small>场次</small><span class="num">${(CUP.ours || []).length}</span></div>
        <div><small>排名</small><span class="num">${mr.pos || "—"}</span></div><div><small>积分</small><span class="num">${mr.row ? mr.row.pts : 0}</span></div>
        <div><small>战绩</small><span class="num sm">${mr.row ? `${mr.row.w}-${mr.row.d}-${mr.row.l}` : "0-0-0"}</span></div></div>
      <div class="mn-next">${n ? `<small>${esc(cupLabel(n))}</small>${crest(n.opponent, "sm")}<b>${esc(tname(n.opponent))}</b><em>${n.is_home ? "主场" : "客场"}</em>` : `<small>${fateBlocked() ? fateBlockMsg() : CUP.champion ? `冠军 ${esc(tname(CUP.champion))}` : CUP.out ? "已出局" : "本届已结束"}</small>`}</div></div>`;
}
// 概览页按钮：模拟 / 开赛 / 查看对阵 / 再来一届（页面每次重画，事件挂在 document 上）
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-idl]");
  if (!b || b.disabled || !CUP) return;
  const k = b.dataset.idl;
  if (k === "sim") return cupSim();
  if (k === "kick") return cupKick();
  if (k === "fate") { sound("open"); return fateOpen(); }
  if (k === "bracket") { sound("cursor"); return openSec("season", 2); }
  if (k === "again") return openCupSetup(true);
});
/* ================= E434 选秀杯赛·肉鸽规则（命运时刻 / 命运记录 / 核心保护） =================
   设计 outputs/reference/DRAFT_CUP_ROGUE_2026-11-27.md；宿主 GET /api/cup/rogue（{enabled:false} = 没开）、POST /api/cup/rogue/choose|reroll|protect，
   开局 POST /api/shuffle/start {…, rogue:true}。用户原则：选项全部明牌（写清谁→哪张卡；2026-11-27 用户“没必要显示这些能力值了啦”：不显示总评数字与 +/−，卡面自己就带着评分），玩家自己挑，不说“随机抽”。
   整个界面只在 CUPR 存在（本届开了肉鸽）时多出东西；没开肉鸽 = 完全是原来的杯赛。
   命运时刻层挂在 body 上（#fate），不在 #app 里，所以杯赛外壳重画 / 轮询刷新都不会把它冲掉；必须选完才能关，但可以“回大厅”（选择已存在宿主里，回来还是这几个）。 */
let CUPR = null;                                  // GET /api/cup/rogue：杯赛没开肉鸽时为 null
let fateSel = [], fateBusy = false, fateMode = null, fateSeenMem = "", fateDrawn = "";     // fateDrawn：已经播过入场动画的这一组选项（点选只改高亮，不重播动画）
const FATE_GRP = { G: "门将", D: "后卫", M: "中场", F: "前锋" };
const FATE_SEEN = "cupRogueSeen";
const fateSeenGet = () => { try { return localStorage.getItem(FATE_SEEN) || fateSeenMem; } catch (e) { return fateSeenMem; } };
const fateSeenSet = (k) => { fateSeenMem = k; try { localStorage.setItem(FATE_SEEN, k); } catch (e) { /* 没有存储：只在本次有效 */ } };
const fateKey = (l) => l ? `${CUP ? CUP.our : ""}|${l.match}|${(l.entries || []).length}` : "";
const r2 = () => !!(CUPR && CUPR.v === 2);                                      // E434-v2：抽奖 / 代币 / 增益卡规则（旧届 v1 保持原样）
const fateBlocked = () => !!(CUPR && (CUPR.pending || (CUPR.v === 2 && CUPR.shop_pending)));
const fateBlockMsg = () => CUPR && !CUPR.pending && CUPR.v === 2 && CUPR.shop_pending ? "先决定商店改卡" : "先完成命运时刻";
const fateName = (p) => (p && p.name) || (CUPR && CUPR.names && CUPR.names[String(p && p.person)]) || "球员";
const fateLabel = (p) => (p && CUPR && CUPR.labels && CUPR.labels[String(p.card)]) || "";       // 卡的版本名（“POTW 26 Dec '24”）：不显示评分时靠它分清改成了哪张
function fateMatchLabel(id) {
  id = String(id || "");
  let m = /^RS-\w+-(\d+)/.exec(id);
  if (m) return `常规赛 第 ${m[1]} 轮`;
  m = /^PO-\w+-(r1|sf|cf)/.exec(id);
  return m ? CUP_STAGE[m[1]] : id;
}
// 一张球员卡：卡面（随包整卡 → 头像 → 首字母，永不空白）＋名字＋位置
function fateCard(p, cap, cls = "") {
  const nm = fateName(p);
  return `<div class="ft-c ${cls}"><small class="ft-cap">${cap}</small>${sdArt({ card: p.card, name: nm })}
    <div class="ft-n"><b>${esc(nm)}</b>${fateLabel(p) ? `<small class="ft-vl">${esc(fateLabel(p))}</small>` : ""}<span><i class="ft-pos ${p.grp}">${FATE_GRP[p.grp] || ""}</i></span></div></div>`;
}
const fateOtherCap = (t) => `<span class="ft-oc">${crest(t, "sm")}<em>对方 ${esc(tname(t))}</em></span>`;
function fatePair(o) {
  const swap = o.type === "swap";
  const left = fateCard(o.out, swap ? "你的" : "现在");
  const right = fateCard(o.in, swap ? fateOtherCap(o.other) : "改成");
  return `<div class="ft-pair">${left}<span class="ft-arr">${swap ? "↔" : "→"}</span>${right}</div>`;
}

/* ---- 命运时刻：选项（三选一 / 平局改卡 / 淘汰赛四选二） ---- */
function fateOpt(o) {
  const on = fateSel.includes(o.id), swap = o.type === "swap";
  return `<button class="ft-o${on ? " on" : ""}${o.delta > 0 ? " up" : o.delta < 0 ? " dn" : ""}" data-fopt="${esc(o.id)}">
    <div class="ft-ot"><span class="ft-ty">${swap ? "交换" : "改卡"}</span>${o.tag === "take_best" ? `<i class="ft-badge">吸收败者</i>` : ""}</div>
    ${fatePair(o)}<span class="ft-ck">${svg("check", 2.6)}</span></button>`;
}
function fatePick() {
  const p = CUPR.pending, m = p.match, opp = m.home === CUP.our ? m.away : m.home, ko = m.stage === "knockout";
  const last = (CUP.ours || [])[(CUP.ours || []).length - 1];
  const title = ko ? "晋级奖励 · 四选二" : p.outcome === "win" ? "赢球三选一" : "平局改卡";
  const sc = !ko && last && last.match === m.id ? `<em class="ft-sc">${last.score[0]} : ${last.score[1]}</em>` : "";
  const need = p.picks, n = p.options.length;
  const how = ko ? "选 2 个" : "选 1 个", key = p.options.map((o) => o.id).join(), stay = key === fateDrawn;
  fateDrawn = key;
  $("#fate").innerHTML = `<header class="ft-top"><div class="ft-ti"><small>命运时刻 · ${esc(fateMatchLabel(m.id))}</small><b>${title}</b></div>
      <div class="ft-vs">${crest(opp, "sm")}<span>${esc(tname(opp))}</span>${sc}</div><div class="fill"></div>
      <button class="btn sm ft-hub" data-fhub>回大厅</button></header>
    <div class="ft-opts n${n}${stay ? " stay" : ""}">${p.options.map(fateOpt).join("")}</div>
    <footer class="ft-foot"><span class="ft-hint">${how}（已选 <b>${fateSel.length}</b> / ${need}）· 看清楚再选，必须选完才能开下一场</span>
      ${p.can_reroll ? `<button class="btn" data-freroll${fateBusy ? " disabled" : ""}>重抽一次<small>剩 ${CUPR.rerolls} 次</small></button>` : CUPR.rerolls > 0 && p.rerolled ? `<span class="ft-used">本场已重抽过</span>` : ""}
      <button class="btn pri" data-fok${fateSel.length === need && !fateBusy ? "" : " disabled"}>${fateBusy ? "正在生效…" : "确认选择"}</button></footer>`;
  $$("#fate [data-fopt]").forEach((b) => b.onclick = () => fateToggle(b.dataset.fopt));
  const rr = $("#fate [data-freroll]"); if (rr) rr.onclick = fateReroll;
  $("#fate [data-fok]").onclick = fateConfirm;
  $("#fate [data-fhub]").onclick = () => { fateClose(); toHub(); };
}
function fateToggle(id) {
  if (fateBusy) return;
  const need = CUPR.pending.picks;
  sound("cursor");
  if (fateSel.includes(id)) fateSel = fateSel.filter((x) => x !== id);
  else { fateSel.push(id); if (fateSel.length > need) fateSel.shift(); }
  fatePick();
}
async function fateReroll() {
  if (fateBusy) return;
  fateBusy = true; fatePick();
  let r = null;
  try { r = await post("/api/cup/rogue/reroll", {}); } catch (e) { r = null; }
  fateBusy = false;
  if (!r || !r.ok) { toast(r && r.reason === "no-reroll" ? "没有重抽次数了" : "重抽失败，请重试"); return fatePick(); }
  sound("ok"); CUPR = Object.assign({}, CUPR, r.rogue); fateSel = [];
  fatePick();
  const box = $("#fate .ft-opts"); if (box) { box.classList.remove("shuf"); void box.offsetWidth; box.classList.add("shuf"); }
}
async function fateConfirm() {
  if (fateBusy || fateSel.length !== CUPR.pending.picks) return;
  fateBusy = true; fatePick();
  let r = null;
  try { r = await post("/api/cup/rogue/choose", { ids: fateSel }); } catch (e) { r = null; }
  fateBusy = false;
  if (!r || !r.ok) {
    const stale = r && r.reason === "stale";
    toast(stale ? "这个选项已经失效，已刷新" : "没能选定，请重试");
    if (stale) { fateSel = []; await cupSync(); if (fateBlocked()) return fatePick(); return fateClose(); }
    return fatePick();
  }
  sound("ok");
  CUPR = Object.assign({}, CUPR, r.rogue);
  const mine = (r.entries || []).filter((e) => e.type !== "declined");     // 选项早就明牌，不再播揭晓动画：关层、刷新、一句话提示
  const say = mine.map((e) => e.type === "swap" ? `${fateName(e.out)} ↔ ${fateName(e.in)}` : `${fateName(e.out)} 换了一张卡`).join("；");
  fateClose();
  toast(`已完成：${say || "阵容已更新"}${(r.skipped || []).length ? `（有 ${(r.skipped || []).length} 项与前一个冲突，已跳过）` : ""}`);
  await refresh(true);
}
/* ---- 输球之后：对方的选择（来自 last.entries） ---- */
function fateLoss(l) {
  fateMode = "loss";
  const our = CUP.our, es = (l.entries || []).filter((e) => e.other === our || e.other === String(our));
  const m = (CUP.ours || [])[(CUP.ours || []).length - 1];
  const body = es.length ? es.map((e) => {
    if (e.type === "swap") return `<div class="ft-o res dn"><div class="ft-ot"><span class="ft-ty">被换走</span></div>
      <div class="ft-pair">${fateCard(e.in, "你失去")}<span class="ft-arr">↔</span>${fateCard(e.out, fateOtherCap(e.team))}</div>
      <p class="ft-tx">${esc(tname(e.team))} 换走了你的 <b>${esc(fateName(e.in))}</b>，换来 <b>${esc(fateName(e.out))}</b></p></div>`;
    if (e.out && e.in) return `<div class="ft-o res"><div class="ft-ot"><span class="ft-ty">对方放弃</span></div>
      <div class="ft-pair">${fateCard(e.in, "你的")}<span class="ft-arr">✕</span>${fateCard(e.out, fateOtherCap(e.team))}</div>
      <p class="ft-tx">${esc(tname(e.team))} 对比了两张卡，觉得不划算，<b>放弃了交换</b></p></div>`;
    return `<div class="ft-o res"><div class="ft-ot"><span class="ft-ty">对方放弃</span></div><p class="ft-tx big">对方这次没能换你的人</p></div>`;
  }).join("") : `<div class="ft-o res"><p class="ft-tx big">对方没有动你的阵容</p></div>`;
  $("#fate").innerHTML = `<header class="ft-top"><div class="ft-ti"><small>命运时刻 · ${esc(fateMatchLabel(l.match))}</small><b>输球的代价</b></div>
      ${m ? `<div class="ft-vs">${crest(m.opponent, "sm")}<span>${esc(tname(m.opponent))}</span><em class="ft-sc">${m.score[0]} : ${m.score[1]}</em></div>` : ""}<div class="fill"></div></header>
    <div class="ft-opts res n${Math.max(1, es.length)}">${body}</div>
    <footer class="ft-foot"><span class="ft-hint">${CUPR.protect ? "" : "赛前在“球队 → 球员”里给一名球员盖上盾牌，输球时他不会被换走"}</span><button class="btn pri" data-fseen>知道了</button></footer>`;
  $("#fate [data-fseen]").onclick = () => { sound("back"); fateSeenSet(fateKey(l)); fateClose(); };
}

/* ---- 打开 / 关闭 / 页面刷新后检查 ---- */
function fateLayer() {
  let el = $("#fate");
  if (!el) { el = document.createElement("div"); el.id = "fate"; el.className = "fate"; document.body.appendChild(el); }
  return el;
}
function fateOpen() {
  if (r2()) return r2Open();
  if (!CUPR || !CUPR.pending || !CUP) return;
  if (fateBusy) return;      // 正在提交：别被刷新打断
  fateLayer();
  if (fateMode !== "pick") { fateMode = "pick"; fateSel = []; sound("open"); }
  fatePick();
}
function fateClose() { const el = $("#fate"); if (el) el.remove(); fateMode = null; fateSel = []; fateDrawn = ""; r2Hold = null; }
function fateCheck() {                                // 杯赛外壳每次画完调用：有等着我们选的 → 命运时刻；刚输球且没看过 → 对方的选择
  if (!CUPR || !CUP) return;
  if (cupRepHold) return;                            // E435：模拟完先看战报，战报层关掉后（cupReport 里）再弹
  if (r2()) return r2Check();
  if (CUPR.pending) return fateOpen();
  const l = CUPR.last;
  if (fateMode === "loss") return;
  if (l && l.outcome === "loss" && (l.entries || []).some((e) => String(e.other) === String(CUP.our)) && fateKey(l) !== fateSeenGet()) { fateLayer(); fateLoss(l); }
}

/* ---- 核心球员保护（盾牌）：球员页每行一个，同时只能一个；输球时对方换不走他 ---- */
document.addEventListener("click", async (e) => {
  const b = e.target.closest && e.target.closest("[data-protect]");
  if (!b || !CUPR) return;
  e.stopPropagation(); e.preventDefault();
  const person = +b.dataset.protect, on = CUPR.protect === person;
  const r = await post("/api/cup/rogue/protect", { person: on ? null : person });
  if (!r || !r.ok) return toast("没能设置核心球员，请重试");
  sound(on ? "back" : "ok");
  CUPR.protect = r.protect == null ? null : r.protect;
  (CUPR.roster || []).forEach((x) => { x.protected = CUPR.protect != null && x.person === CUPR.protect; });
  toast(on ? "已取消核心球员" : "已设为核心球员：这场输了也不会被换走");
  quietDraw = true; draw();
}, true);
const protBtn = (card) => {                           // 球员页行尾：找得到这张卡对应的真人才出盾牌
  const r = CUPR && (CUPR.roster || []).find((x) => String(x.card) === String(card));
  return r ? `<button class="ft-sh${r.protected ? " on" : ""}" data-protect="${r.person}" title="${r.protected ? "核心球员（点击取消）" : "设为核心球员：输球时不会被对方换走"}" aria-label="核心球员">${svg("shield", 2)}</button>` : "";
};

/* ---- 概览：连胜 / 重抽 / 保底 / 核心 ---- */
function cupRogueStrip() {
  const r = CUPR; if (!r) return "";
  if (r.v === 2) return r2Strip();
  const pr = r.protect != null ? (r.roster || []).find((x) => x.person === r.protect) : null;
  const st = r.streak || { w: 0, l: 0 };
  return `<div class="card cup-rg" style="--i:1"><div class="cb">
    <span class="ft-chip${st.w >= 3 ? " hot" : ""}" title="连赢 3 场送 1 次重抽"><small>连胜</small><b>${st.w}</b></span>
    <span class="ft-chip${st.l >= 2 ? " cold" : ""}" title="连输 2 场后，下一次改卡只升不降"><small>连败</small><b>${st.l}</b></span>
    <span class="ft-chip${r.rerolls > 0 ? " hot" : ""}" title="三选一不满意时可以重抽一次"><small>重抽</small><b>${r.rerolls}</b></span>
    <span class="ft-chip${r.pity ? " hot" : ""}" title="连输 2 场后，下一次改卡只升不降"><small>保底</small><b>${r.pity ? "已就绪" : "—"}</b></span>
    <span class="ft-chip ft-core${pr ? " on" : ""}" title="核心球员：输球时不会被对方换走（在“球队 → 球员”里设置）">${svg("shield", 2)}<small>核心</small><b>${pr ? esc(pr.name || "球员") : "未设"}</b></span></div></div>`;
}
const cupBlockNote = () => fateBlocked() ? `<p class="cup-note ft-warn">${fateBlockMsg()}，才能开下一场</p>` : "";

/* ---- 命运记录页签 ---- */
async function viewCupFate() {
  if (r2()) return r2LogView();
  const r = CUPR, log = (r && r.log || []).slice().reverse();
  const row = (e) => {
    const mine = String(e.team) === String(CUP.our) || (e.type === "swap" || e.type === "declined") && String(e.other) === String(CUP.our);
    const ty = e.type === "card" ? "改卡" : e.type === "swap" ? "交换" : "放弃";
    const nm = (p) => p ? esc(fateName(p)) : "—";
    const flow = e.type === "declined" ? `${e.out ? `${nm(e.out)} <span class="ft-ar">✕</span> ${nm(e.in)}` : "对方没能换人"}`
      : e.type === "card" ? `${nm(e.out)}${fateLabel(e.out) ? ` <small class="ft-vl">${esc(fateLabel(e.out))}</small>` : ""} <span class="ft-ar">→</span> ${fateLabel(e.in) ? `<small class="ft-vl">${esc(fateLabel(e.in))}</small>` : nm(e.in)}` : `${nm(e.out)} <span class="ft-ar">↔</span> ${crest(e.other, "sm")}${nm(e.in)}`;
    return `<div class="ft-lg${mine ? " me" : ""}"><span class="ft-lm">${esc(fateMatchLabel(e.match))}</span><span class="ft-lt">${crest(e.team, "sm")}<span>${esc(tname(e.team))}</span></span>
      <span class="ft-ly ${e.type}">${ty}</span><span class="ft-lf">${flow}</span></div>`;
  };
  return `<div class="view" style="grid-template-columns:minmax(0,1fr)"><div class="card"><div class="ch">命运记录<span class="r">${r ? `共 ${r.log_total} 条${r.log_total > log.length ? ` · 显示最近 ${log.length} 条` : ""} · 金边是你的` : ""}</span></div>
    <div class="cb scroll ft-log">${log.length ? log.map(row).join("") : `<div class="empty-note">还没有记录：每场比赛结束后，阵容的变化会记在这里（AI 球队也一样）</div>`}</div></div></div>`;
}

/* ================= E434-v2 抽奖 / 代币 / 增益卡（界面 V4；设计 outputs/reference/DRAFT_CUP_ROGUE_V2_2026-11-29.md §8） =================
   宿主：GET /api/cup/rogue（CUPR.v===2：tokens / bag / effects / pending.results / shop_pending / roster[].effects）、POST /api/cup/rogue/plunder|use_card|shop/reroll|shop/decide|shop/pack。
   用户原则：不显示 CA/总评和 ± 能力变化（卡面自带评分）；增益卡本身写明数值 / 位置 / 技能；已知内容不播动画——只有“抽奖结果事先未知”的结果卡翻牌一次（≤0.5s，点一下跳过）。
   命运时刻仍是 body 上的 #fate；背包 / 商店是另一层 #r2lay（也挂 body）。旧届（v1）一律走上面的原有代码。 */
let r2Hold = null, r2Sel = {}, r2Seen = new Set(), r2Busy = false;     // r2Hold：命运时刻打开期间的结果快照 {key, items}
let r2BagSel = null, r2Person = null, r2Pos = null, r2ShopSel = null;
const R2_NAMES_KEY = "cupRogueNames";
let r2Names = {}, r2Cards = {}, r2Learned = null;
try { const o = JSON.parse(localStorage.getItem(R2_NAMES_KEY) || "{}"); r2Names = o.n || {}; r2Cards = o.c || {}; } catch (e) { /* 没有存储：只在本次有效 */ }
const R2_SKILL = {                                                                    // 技能卡里的技能（idl_rogue_draw.SKILL_POOL）；中文名与 iml_player.SKILL_LABELS 一致（2026-11-29 用户：用之前文档里的标准翻译）
  11: "旋风盘带", 12: "瞬间加速", 13: "磁力脚", 16: "炮弹式头球", 18: "弧线落叶射门", 24: "掠地瞬击", 26: "瞬发射门", 30: "无定型射门", 31: "百折不挠", 36: "急坠传中", 40: "翻盘传球", 41: "到位传球", 42: "无定型传球", 62: "伸脚抢截", 63: "强力抢断", 64: "后防领袖", 66: "空中堡垒", 67: "紧急回防", 70: "进攻号手", 73: "进攻提速", 53: "守门员指挥防守", 54: "门神战吼", 45: "守门员低弹道凌空球", 46: "守门员高弹道凌空球", 48: "守门员长距离投掷", 50: "守门员扑点球",
};
const r2Skill = (id) => R2_SKILL[id] || `技能 ${id}`;
const R2_GK_SKILL = [45, 46, 48, 50, 53, 54];
const R2_POS_ROWS = [["GK"], ["CB", "LB", "RB"], ["DMF", "CMF", "LMF", "RMF", "AMF"], ["LWF", "RWF", "SS", "CF"]];
const R2_ICO = {
  up: '<path d="M12 19V6M6.5 11.5L12 6l5.5 5.5"/>', dn: '<path d="M12 5v13M6.5 12.5L12 18l5.5-5.5"/>',
  aptitude: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.4"/>',
  skill: '<path d="M3.5 6.1h4.1c.5 0 .9.3 1 .8l.5 2.4c1.4.7 3.4 1.3 5.9 1.9 3.6.8 6 2.3 6 4.3v.8H3V6.6c0-.3.2-.5.5-.5z" fill="#fff"/><path d="M2.6 17.1h18.8v.9c0 .5-.4.9-.9.9H3.5c-.5 0-.9-.4-.9-.9z" fill="#fff"/><rect x="4.1" y="18.9" width="2.1" height="1.9" rx=".5" fill="#fff"/><rect x="8.7" y="18.9" width="2.1" height="1.9" rx=".5" fill="#fff"/><rect x="14.3" y="18.9" width="2.1" height="1.9" rx=".5" fill="#fff"/><rect x="18.3" y="18.9" width="2.1" height="1.9" rx=".5" fill="#fff"/><path d="M10.1 11l1.1-1.4M12.3 11.6l1.1-1.4M14.5 12.1l1.1-1.4" stroke="#2a9f4f" stroke-width="1.05" stroke-linecap="round"/>',
  bag: '<path d="M6 8.5h12l1 11.5H5zM9 8.5V7a3 3 0 0 1 6 0v1.5"/>',
  shop: '<path d="M4 9l1.6-5h12.8L20 9M4.5 9v11h15V9M9.5 20v-6h5v6"/><path d="M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9"/>',
};
const r2Svg = (k, w = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${R2_ICO[k] || ICON[k] || ""}</svg>`;
const r2Fmt = (n) => (n > 0 ? "+" : "−") + Math.abs(n);

/* ---- 名字 / 卡面：接口里的名字只给“当前在场”的球员；换走的人、AI 之间的人靠这张本地记忆表（见过的人才有名字） ---- */
function r2Learn() {
  if (!CUPR || r2Learned === CUPR) return;
  r2Learned = CUPR;
  let dirty = false;
  const put = (b) => {
    if (!b || b.person == null) return;
    if (b.name && r2Names[b.person] !== b.name) { r2Names[b.person] = b.name; dirty = true; }
    if (b.card && r2Cards[b.person] !== b.card) { r2Cards[b.person] = b.card; dirty = true; }
  };
  (CUPR.roster || []).forEach(put);
  const pd = CUPR.pending;
  if (pd) (pd.results || []).forEach((r) => { put(r.target); put(r.mine); put(r.theirs); (r.candidates || []).forEach(put); });
  const sp = CUPR.shop_pending;
  if (sp) { put(sp.out); put(sp.in); }
  if (dirty) { try { localStorage.setItem(R2_NAMES_KEY, JSON.stringify({ n: r2Names, c: r2Cards })); } catch (e) { /* 存不了就算了 */ } }
}
const r2Nm = (person) => { r2Learn(); return (CUPR && CUPR.names && CUPR.names[String(person)]) || r2Names[person] || "球员"; };
const r2Lab = (card) => (CUPR && CUPR.labels && CUPR.labels[String(card)]) || "";
const r2Mini = (card, name, cap = "", cls = "") => `<div class="r2-m ${cls}">${cap ? `<small class="r2-cap">${cap}</small>` : ""}${sdArt({ card, name })}<b>${esc(name)}</b>${r2Lab(card) ? `<small class="ft-vl">${esc(r2Lab(card))}</small>` : ""}</div>`;
const r2Other = (t) => `<span class="ft-oc">${crest(t, "sm")}<em>${esc(tname(t))}</em></span>`;

/* ---- 增益卡 / 效果的文字与图标 ---- */
function r2CardInfo(c) {
  if (c.kind === "stat") return { ico: "up", cls: "stat", title: `全属性 ${r2Fmt(c.value)}`, sub: "使用后本届有效" };
  if (c.kind === "aptitude") return { ico: "aptitude", cls: "apt", title: "位置专精", sub: "指定一个位置，熟练度拉满，本届有效" };
  return { ico: "skill", cls: "skill", title: `技能：${r2Skill(c.skill)}`, sub: "使用后本届有效" };
}
function r2FxText(e) {
  if (e.kind === "stat") return `全属性 ${r2Fmt(e.value)}`;
  if (e.kind === "aptitude") return `${posLabel(e.value)} 熟练度拉满`;
  return `技能：${r2Skill(e.value)}`;
}
const r2FxBadge = (e) => {
  const cls = e.kind === "stat" ? (e.value > 0 ? "up" : "dn") : e.kind;
  return `<i class="r2-fx ${cls}" title="${esc(r2FxText(e))} · ${e.matches_left == null ? "本届有效" : `还剩 ${e.matches_left} 场`}">${r2Svg(e.kind === "stat" ? (e.value > 0 ? "up" : "dn") : e.kind, 3)}${e.matches_left == null ? "" : `<b>${e.matches_left}</b>`}</i>`;
};
const r2FxRow = (fx) => (fx || []).length ? `<span class="r2-fxs">${fx.map(r2FxBadge).join("")}</span>` : "";

/* ---- 杯赛球员页 / 阵容页：球员身上的效果角标（图标＋剩余场数）。不去改那两页的渲染，页面画完后按 data-player（卡号）补上 ---- */
function r2Decorate() {
  if (!r2() || !CUP) return;
  const root = $("#app"); if (!root) return;
  const by = new Map((CUPR.roster || []).map((p) => [String(p.card), p]));
  root.querySelectorAll("[data-player]").forEach((el) => {
    const p = by.get(String(el.dataset.player)), fx = p ? p.effects || [] : [];
    const sig = fx.map((e) => `${e.id}:${e.matches_left}`).join();
    if ((el.dataset.r2fx || "") === sig) return;
    el.querySelectorAll(".r2-fxs").forEach((x) => x.remove());
    el.dataset.r2fx = sig;
    if (!fx.length) return;
    const host = el.tagName === "TR" ? el.querySelector("td.name") || el : el;
    host.insertAdjacentHTML("beforeend", r2FxRow(fx));
  });
}
let r2DecoT = 0;
const r2DecoMo = new MutationObserver(() => {
  if (r2DecoT || !r2()) return;
  r2DecoT = setTimeout(() => { r2DecoT = 0; r2DecoMo.disconnect(); try { r2Decorate(); } finally { r2DecoMo.observe(document.body, { childList: true, subtree: true }); } }, 60);
});
r2DecoMo.observe(document.body, { childList: true, subtree: true });

/* ---- 顶栏入口 / 概览条 ---- */
const r2TopBar = () => !r2() ? "" : `<div class="r2-top"><button class="r2-tk" data-r2="shop" title="代币：赢球抽奖得到，可以去商店花掉">${svg("coin", 2)}<b>${CUPR.tokens}</b></button></div>`;
function r2Strip() {
  const r = CUPR, st = r.streak || { w: 0, l: 0 };
  const pr = r.protect != null ? (r.roster || []).find((x) => x.person === r.protect) : null;
  const fx = new Set((r.effects || []).map((e) => e.person)).size;
  return `<div class="card cup-rg" style="--i:1"><div class="cb">
    <button class="ft-chip hot r2-ch" data-r2="shop" title="去商店"><small>代币</small><b>${r.tokens}</b></button>
    <button class="ft-chip r2-ch" data-r2="bag" title="打开背包"><small>背包</small><b>${(r.bag || []).length}/${(r.shop && r.shop.bag_cap) || 8}</b></button>
    <span class="ft-chip${fx ? " hot" : ""}" title="身上带着增益 / 负面效果的球员人数"><small>效果中</small><b>${fx}</b></span>
    <span class="ft-chip${st.l >= 2 ? " cold" : ""}" title="连输 2 场后，下一次负面抽奖更容易“侥幸”"><small>连败</small><b>${st.l}</b></span>
    <span class="ft-chip${r.pity ? " hot" : ""}" title="连输 2 场后，下一次负面抽奖“侥幸”概率提高"><small>保底</small><b>${r.pity ? "已就绪" : "—"}</b></span>
    <span class="ft-chip ft-core${pr ? " on" : ""}" title="核心球员：对方的掠夺不会选中他（在“球队 → 球员”里设置）">${svg("shield", 2)}<small>核心</small><b>${pr ? esc(pr.name || "球员") : "未设"}</b></span></div></div>`;
}
/* ================= 命运时刻 v2 ================= */
const R2_TYPES = ["tokens", "lose_tokens", "lucky", "card", "card_folded", "curse", "curse_fizzled", "curse_capped", "plunder", "plunder_declined", "raid", "raid_declined"];
// 没有 pending 时（刚好全是自动结算的结果，或重进游戏）：从 last.entries 里挑出我们相关的事件
function r2OursOf(l) {
  const our = String(CUP.our);
  return ((l && l.entries) || []).filter((ev) => R2_TYPES.includes(ev.type) && (String(ev.team) === our || (String(ev.other) === our && /^(plunder|raid)/.test(ev.type))));
}
function r2Head() {
  const p = CUPR.pending, l = CUPR.last;
  const m = p ? p.match : null, outcome = p ? p.outcome : l && l.outcome, mid = p ? p.match.id : l && l.match;
  const ko = m ? m.stage !== "regular" : !!(l && l.stage && l.stage !== "regular");
  const ours = CUP.ours || [], last = ours[ours.length - 1];
  const opp = last && String(last.match) === String(mid) ? last : null;
  return { match: mid, outcome, ko, opp: opp ? opp.opponent : m ? (m.home === CUP.our ? m.away : m.home) : null, score: opp ? opp.score : null };
}
function r2Items() {
  const p = CUPR.pending, l = CUPR.last, our = String(CUP.our);
  const out = [];
  if (p) {
    p.results.forEach((r) => out.push({ id: r.id, r, ev: r.event, open: !r.done }));
    ((l && l.entries) || []).filter((ev) => String(ev.team) !== our && String(ev.other) === our && /^(plunder|raid)$/.test(ev.type)).forEach((ev, i) => out.push({ id: `ai${i}`, r: null, ev, open: false }));
  } else if (l) r2OursOf(l).forEach((ev, i) => out.push({ id: `e${ev.n || i}`, r: null, ev, open: false }));
  return out;
}
function r2Open() {
  if (!r2() || !CUP || r2Busy) return;
  r2Learn();
  if (CUPR.pending) return r2FateOpen();
  if (CUPR.shop_pending) return r2Go("shop");
  const l = CUPR.last;
  if (l && r2OursOf(l).length && fateKey(l) !== fateSeenGet()) r2FateOpen();
}
function r2Check() {                                    // 杯赛外壳每次画完：有等着我们处理的 / 刚抽完没看过 → 命运时刻
  if (fateMode === "r2" || r2Busy) return;
  if (CUPR.pending) return r2FateOpen();
  const l = CUPR.last;
  if (l && r2OursOf(l).length && fateKey(l) !== fateSeenGet()) r2FateOpen();
}
function r2FateOpen() {
  r2Learn(); fateLayer();
  const p = CUPR.pending, key = p ? p.id : `last|${fateKey(CUPR.last)}`;
  if (!r2Hold || r2Hold.key !== key) { r2Hold = { key, items: r2Items() }; r2Sel = {}; sound("open"); }
  else if (p) r2Hold.items = r2Items();
  fateMode = "r2";
  r2FateRender();
}
const R2_POOL = { pos: "好运", neg: "厄运", ko: "晋级奖励" };
const R2_OUT = { win: "赢球抽奖", draw: "平局抽奖", loss: "输球抽奖" };
const R2_RAID = { no_gain: "对方觉得不划算", cap: "对方这届的掠夺次数用完了", conflict: "对方已经拿走了你的一个人", invalid: "对方找不到合适的交换" };
function r2Fam(it) {                                    // 把结果 / 事件统一成“家族”
  const t = it.r ? it.r.type : it.ev.type, ev = it.ev, our = String(CUP.our);
  if (!it.r && ev && String(ev.team) !== our) return "theirs";
  if (t === "card_folded") return "card";
  if (/^curse/.test(t)) return "curse";
  if (/^plunder/.test(t)) return "plunder";
  if (/^raid/.test(t)) return "raid";
  return t;
}
function r2ItemHtml(it, k) {
  const r = it.r, ev = it.ev, fam = r2Fam(it);
  let tone = "neu", ty = "", body = "";
  const pool = r ? R2_POOL[r.pool] || "" : "";
  const person = (b, cap, cls) => r2Mini(b.card || r2Cards[b.person], b.name || r2Nm(b.person), cap, cls);
  if (fam === "tokens") {
    tone = "pos"; ty = "代币";
    body = `<div class="r2-big">${svg("coin", 1.8)}<b>+${r ? r.amount : ev.amount}</b></div><p class="r2-tx">代币，可以去商店花掉</p>`;
  } else if (fam === "lose_tokens") {
    tone = "neg"; ty = "扣代币";
    body = `<div class="r2-big dn">${svg("coin", 1.8)}<b>−${ev ? ev.amount : r.amount}</b></div><p class="r2-tx">被扣掉的代币</p>`;
  } else if (fam === "lucky") {
    ty = "侥幸"; body = `<div class="r2-big mute"><b>侥幸</b></div><p class="r2-tx">什么都没发生</p>`;
  } else if (fam === "card") {
    tone = "pos"; ty = "增益卡";
    const c = r ? r.card : ev.card;
    body = `${r2Card(c, { w: 104 })}<p class="r2-tx">${ev && ev.type === "card_folded" ? `背包已满，折成 <b>${ev.tokens}</b> 代币` : "已放入背包，随时可以用"}</p>`;
  } else if (fam === "curse") {
    tone = "neg"; ty = "负面卡";
    const tg = r ? r.target : { person: ev.person }, v = ev && ev.type === "curse" ? ev.value : r ? r.value : null;
    const nm = tg.name || r2Nm(tg.person);
    if (ev && /^curse_/.test(ev.type)) body = `${person(tg, "", "")}<p class="r2-tx">${esc(nm)} 身上的效果已经到头，<b>这次没有生效</b></p>`;
    else body = `<div class="r2-pr">${r2Card({ kind: "stat", value: v }, { w: 84 })}<span class="ft-arr">→</span>${person(tg, "", "")}</div><p class="r2-tx"><b>${esc(nm)}</b> 全属性 <b class="dn">${r2Fmt(v)}</b>（3 场）</p>`;
  } else if (fam === "plunder") {
    tone = "pos"; ty = "掠夺机会";
    if (it.open) {
      const sel = r2Sel[r.id], cs = r.candidates || [];
      tone = "pos open";
      body = `<div class="r2-pl"><div class="r2-tg">${person(r.target, `对方 ${r2Other(r.other)}`, "")}</div>
        <div class="r2-cd"><small>选一名自己的${FATE_GRP[r.target.grp] || ""}去换他</small>
          <div class="r2-cs">${cs.map((c) => `<button class="r2-c${sel === c.person ? " on" : ""}" data-r2cand="${esc(r.id)}" data-r2cp="${c.person}">${sdArt({ card: c.card, name: c.name })}<b>${esc(c.name || r2Nm(c.person))}</b><span class="ft-ck">${svg("check", 2.6)}</span></button>`).join("")}</div>
          <div class="r2-act"><button class="btn pri" data-r2give="${esc(r.id)}"${sel != null && !r2Busy ? "" : " disabled"}>交换</button><button class="btn" data-r2give="${esc(r.id)}" data-none${r2Busy ? " disabled" : ""}>放弃（+${r.decline_tokens} 代币）</button></div></div></div>`;
    } else if (ev && ev.type === "plunder") {
      const g = ((r && r.candidates) || []).find((c) => c.person === ev.gave) || { person: ev.gave }, y = (r && r.target) || { person: ev.got };
      body = `<div class="r2-pr">${person(g, "你交出", "dn")}<span class="ft-arr">↔</span>${person(y, "你换来", "up")}</div><p class="r2-tx">换到了 <b>${esc(y.name || r2Nm(y.person))}</b></p>`;
    } else {
      const y = (r && r.target) || { person: ev.target };
      body = `${person(y, "", "mute")}<p class="r2-tx">放弃了这次掠夺，拿到 <b>${ev.tokens != null ? ev.tokens : r.decline_tokens}</b> 代币</p>`;
    }
  } else if (fam === "raid") {
    tone = "neg"; ty = "对方掠夺";
    const declined = r ? !(ev && ev.type === "raid") && !!r.declined : ev.type === "raid_declined";
    if (declined) {
      const why = R2_RAID[r ? r.reason : ev.reason];
      tone = "neu";
      body = `<div class="r2-big mute"><b>放弃</b></div><p class="r2-tx">对方放弃了掠夺${why ? `<br><small>${why}</small>` : ""}</p>`;
    } else {
      const lost = r ? r.mine : { person: ev.lost }, got = r ? r.theirs : { person: ev.got };
      body = `<div class="r2-pr">${person(lost, "你失去", "dn")}<span class="ft-arr">↔</span>${person(got, r2Other(r ? r.other : ev.other), "up")}</div><p class="r2-tx">对方换走了 <b>${esc(lost.name || r2Nm(lost.person))}</b>，换来 <b>${esc(got.name || r2Nm(got.person))}</b></p>`;
    }
  } else if (fam === "theirs") {                         // AI 赢球后的掠夺落在我们身上：我方失去 ev.got，换来 ev.gave / ev.lost
    tone = "neg"; ty = "对方掠夺";
    const lost = { person: ev.got }, got = { person: ev.type === "raid" ? ev.lost : ev.gave };
    body = `<div class="r2-pr">${person(lost, "你失去", "dn")}<span class="ft-arr">↔</span>${person(got, r2Other(ev.team), "up")}</div><p class="r2-tx">${esc(tname(ev.team))} 换走了 <b>${esc(r2Nm(lost.person))}</b>，换来 <b>${esc(r2Nm(got.person))}</b></p>`;
  }
  return `<div class="r2-res ${tone}${r2Seen.has(it.id) ? "" : " fresh"}" style="--k:${k}"><div class="r2-rh"><span class="r2-ty">${ty}</span>${pool ? `<i class="r2-pool">${pool}</i>` : ""}</div><div class="r2-rb">${body}</div></div>`;
}
function r2FateRender() {
  const h = r2Hold, hd = r2Head(), items = h.items, open = items.filter((i) => i.open).length;
  const title = hd.ko ? "晋级奖励 · 两次抽奖" : R2_OUT[hd.outcome] || "抽奖";
  const fee = (CUPR.last && String(CUPR.last.match) === String(hd.match) && CUPR.last.fee) || 0;      // 每场出场费（宿主已加进代币）
  const sc = hd.score ? `<em class="ft-sc">${hd.score[0]} : ${hd.score[1]}</em>` : "";
  $("#fate").innerHTML = `<header class="ft-top"><div class="ft-ti"><small>命运时刻 · ${esc(fateMatchLabel(hd.match))}</small><b>${title}</b></div>
      ${hd.opp != null ? `<div class="ft-vs">${crest(hd.opp, "sm")}<span>${esc(tname(hd.opp))}</span>${sc}</div>` : ""}<div class="fill"></div>
      <span class="ft-chip hot r2-hdt">${svg("coin", 2)}<small>代币</small><b>${CUPR.tokens}</b></span>
      <button class="btn sm ft-hub" data-fhub>回大厅</button></header>
    <div class="r2-opts n${Math.min(4, Math.max(1, items.length))}">${items.map((it, k) => r2ItemHtml(it, k)).join("")}</div>
    <footer class="ft-foot"><span class="ft-hint">${fee ? `<span class="r2-fee">${svg("coin", 2)}出场费 <b>+${fee}</b></span>` : ""}${open ? `还有 <b>${open}</b> 项要你处理，处理完才能开下一场` : "结果都已生效"}</span>
      <button class="btn pri" data-r2done${open || r2Busy ? " disabled" : ""}>继续</button></footer>`;
  items.forEach((i) => r2Seen.add(i.id));
  const L = $("#fate");
  L.onpointerdown = () => L.classList.add("r2-skip");            // 点一下跳过翻牌
  $$("#fate [data-r2cand]").forEach((b) => b.onclick = () => { sound("cursor"); r2Sel[b.dataset.r2cand] = +b.dataset.r2cp; r2FateRender(); });
  $$("#fate [data-r2give]").forEach((b) => b.onclick = () => r2Give(b.dataset.r2give, b.hasAttribute("data-none")));
  $("#fate [data-r2done]").onclick = r2FateDone;
  $("#fate [data-fhub]").onclick = () => { fateClose(); toHub(); };
}
const R2_ERR = {
  stale: "这个掠夺已经失效，已刷新", "bad-choice": "这个人不能拿去换", "no-pending": "没有等着处理的抽奖了", "not-open": "这一项已经处理过了", "no-such-result": "这一项已经失效",
  "rogue-pending": "先处理命运时刻", "no-card": "背包里已经没有这张卡", "not-ours": "他已经不在你的阵容里", "no-offer": "没有等着决定的改卡", "rogue-v1": "这一届是旧规则",
};
async function r2Give(rid, none) {
  if (r2Busy) return;
  const give = none ? null : r2Sel[rid];
  if (!none && give == null) return;
  r2Busy = true; r2FateRender();
  let r = null;
  try { r = await post("/api/cup/rogue/plunder", { result_id: rid, give }); } catch (e) { r = null; }
  r2Busy = false;
  if (!r || !r.ok) {
    toast(R2_ERR[r && r.reason] || "没能完成，请重试");
    if (r && ["stale", "no-pending", "not-open", "no-such-result"].includes(r.reason)) { await cupSync(); r2Hold = null; if (CUPR && CUPR.pending) return r2FateOpen(); return r2FateDone(true); }
    return r2FateRender();
  }
  sound("ok");
  CUPR = Object.assign({}, CUPR, r.rogue);
  const it = r2Hold.items.find((i) => i.id === rid);
  if (CUPR.pending) { r2Hold.items = r2Items(); r2Learn(); }
  else {
    if (it) { it.ev = r.event; it.open = false; }
    r2Hold.items.forEach((i) => { if (i.open) { i.open = false; i.ev = { type: "plunder_declined", tokens: i.r.decline_tokens }; } });     // 被前一项冲掉的掠夺：已经折成代币
  }
  r2FateRender();
}
async function r2FateDone(force) {
  if (r2Busy) return;
  if (CUPR && CUPR.pending && !force) return r2FateRender();
  if (CUPR && CUPR.last) fateSeenSet(fateKey(CUPR.last));
  sound("back"); fateClose();
  await refresh(true);
}

/* ================= 背包 / 商店（主区域整页：侧栏“杯赛”下面的两个分区，同杯赛一样是页面，不是弹层） =================
   页面状态（所选卡 / 球员 / 位置 / 商店视图）放在下面这些变量里，换页、轮询重画都不丢；页内操作只重画 #r2pg（不整页重画，横向滚动位置保留）。 */
let r2Grp = null, r2ShopView = "home", r2PackCard = null, r2Flip = null, r2Maxed = {};
const r2Bag = () => (CUPR && CUPR.bag) || [];
const r2Cap = () => (CUPR && CUPR.shop && CUPR.shop.bag_cap) || 8;
function r2Sections() {                                  // cupSync 里：v2 届的杯赛多出“背包”“商店”两个分区（侧栏里在“杯赛”下面），别的届不变
  if (r2()) { CUP_SECTIONS.bag = { t: "背包", tabs: [["背包", viewR2Bag]] }; CUP_SECTIONS.shop = { t: "商店", tabs: [["商店", viewR2Shop]] }; }
  else { delete CUP_SECTIONS.bag; delete CUP_SECTIONS.shop; }
}
const r2RailBadge = (k) => k === "bag" && r2() ? `<i class="r2-bdg${r2Bag().length ? "" : " zero"}">${r2Bag().length}/${r2Cap()}</i>` : "";
ICON.bag = R2_ICO.bag; ICON.shop = R2_ICO.shop;          // 侧栏按钮用 svg(k)
const r2Go = (mode) => { if (r2() && CUP) { sound("page"); openSec(mode, 0); } };
const r2Coin = '<i class="r2-coin"></i>';
// 球员小格（卡面 + 名字 + 效果角标 [+ 价格]）
const r2P = (p, sel, extra = "", off = false) => `<button class="r2-p${sel ? " on" : ""}${off ? " off" : ""}" data-r2p="${p.person}"${off ? " disabled" : ""}>${sdArt({ card: p.card, name: p.name || "球员" })}<b>${esc(p.name || "球员")}</b>${r2FxRow(p.effects)}${extra}<span class="ft-ck">${svg("check", 2.6)}</span></button>`;
const r2Seg = (grp, only) => `<div class="r2-seg">${["G", "D", "M", "F"].map((g) => { const n = (CUPR.roster || []).filter((p) => p.grp === g).length; return `<button class="r2-sg${g === grp ? " on" : ""}${only && g !== only ? " off" : ""}" data-r2grp="${g}">${FATE_GRP[g]}<i>${n}</i></button>`; }).join("")}</div>`;
// 页面里滚动区域的位置（横向 / 纵向）：重画 #r2pg 前记下，画完恢复
function r2Re() {
  const pg = $("#r2pg"); if (!pg) return;
  const keep = {}; pg.querySelectorAll("[data-r2sc]").forEach((e) => { keep[e.dataset.r2sc] = [e.scrollLeft, e.scrollTop]; });
  const html = cur.sec === "bag" ? r2BagHtml() : r2ShopHtml();
  pg.innerHTML = html;
  pg.querySelectorAll("[data-r2sc]").forEach((e) => { const k = keep[e.dataset.r2sc]; if (k) { e.scrollLeft = k[0]; e.scrollTop = k[1]; } });
  r2Chrome();
}
function r2Chrome() {                                    // 顶栏代币 / 侧栏背包角标：页内操作后原地更新，不重画外壳
  const tk = $(".r2-tk b"); if (tk && CUPR) tk.textContent = CUPR.tokens;
  const bd = $(".r2-bdg"); if (bd) { bd.textContent = `${r2Bag().length}/${r2Cap()}`; bd.classList.toggle("zero", !r2Bag().length); }
  $$("[data-r2tk]").forEach((t) => { if (CUPR) t.textContent = CUPR.tokens; });
}
const r2PgHead = (title, sub = "") => `<header class="r2-hd"><b>${title}</b>${sub}<span class="fill"></span><span class="r2-bal" title="代币">${r2Coin}<b data-r2tk>${CUPR.tokens}</b><small>代币</small></span></header>`;

/* ---- 增益卡：竖版收藏卡（背包 / 商店 / 命运时刻共用）。c = {kind, value | skill}，o = {w 宽度px, pos 位置专精的目标位置, back 卡背} ---- */
const R2_PIT = { GK: [50, 90], CB: [50, 76], LB: [13, 70], RB: [87, 70], DMF: [50, 62], CMF: [50, 50], LMF: [12, 47], RMF: [88, 47], AMF: [50, 37], LWF: [14, 21], RWF: [86, 21], SS: [50, 27], CF: [50, 12] };   // 竖向半场（进攻朝上）里 13 个位置的 [x%, y%]
const R2_PIT_L = { GK: [8, 50], CB: [22, 50], LB: [25, 13], RB: [25, 87], DMF: [36, 70], CMF: [49, 32], LMF: [48, 8], RMF: [48, 92], AMF: [62, 70], SS: [75, 32], LWF: [82, 9], RWF: [82, 91], CF: [91, 54] };   // 横向球场（GK 在左）里 13 个位置点的 [x%, y%]，错开排布免得字叠在一起
function r2MiniPitch(pos) {
  const dots = Object.entries(R2_PIT).map(([k, [x, y]]) => k === pos ? "" : `<circle cx="${x * .6}" cy="${y * .76}" r="1.6" class="d"/>`).join("");
  const hit = pos && R2_PIT[pos] ? `<circle cx="${R2_PIT[pos][0] * .6}" cy="${R2_PIT[pos][1] * .76}" r="7" class="h0"/><circle cx="${R2_PIT[pos][0] * .6}" cy="${R2_PIT[pos][1] * .76}" r="3.4" class="h"/>` : "";
  return `<svg class="r2-mp${pos ? "" : " all"}" viewBox="0 0 60 76"><rect x="2" y="2" width="56" height="72" rx="2" class="ln"/><path d="M22 2a8 8 0 0 0 16 0" class="ln"/><rect x="14" y="54" width="32" height="20" class="ln"/><rect x="23" y="65" width="14" height="9" class="ln"/>${dots}${hit}</svg>`;
}
// 2026-11-29 用户“我们的技巧技能训练、位置训练还有增能，可以用这个代币的logo啊”：卡面中央改成游戏里训练道具那种绿色圆章（自绘 SVG，按原图样式：
// 技能训练＝球鞋、位置训练＝球场、增能＝€ 形标记）；负面卡用红色圆章
const R2_ITEM = {
  skill: '<path d="M2.8 6.9c0-.8.7-1.4 1.5-1.3l3.6.5c.6.1 1.1.6 1.2 1.2l.5 2.4 4 1.4 5.3 1.1c1.8.4 3.1 2 3.1 3.8v.4c0 .6-.5 1.1-1.1 1.1H3.9c-.6 0-1.1-.5-1.1-1.1z" fill="#fff"/><path d="M4.3 17.9h2.5v2.4H4.3zM9.9 17.9h2.5v2.4H9.9zM15.5 17.9h2.5v2.4h-2.5zM19.9 17.9h1.6v2.4h-1.6z" fill="#fff"/><path d="M10.2 10.6l.9 2.1M12.4 11.3l.9 2.1" stroke="#2a9f4f" stroke-width="1.1" stroke-linecap="round"/>',
  aptitude: '<g fill="none" stroke="#fff" stroke-width="1.7" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="1.6"/><path d="M12 5v14"/><circle cx="12" cy="12" r="2.6"/><path d="M3 9h3v6H3M21 9h-3v6h3"/></g>',
  stat: '<g fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round"><path d="M17.4 7.4a6.6 6.6 0 1 0 0 9.2"/><path d="M5.2 10.4h8.4M5.2 13.6h8.4"/></g>',
};
const r2Item = (kind, neg) => `<i class="r2k-ic${neg ? " neg" : ""}"><svg viewBox="0 0 24 24">${R2_ITEM[kind] || R2_ITEM.stat}</svg></i>`;
function r2Card(c, o = {}) {
  const w = o.w || 96;
  if (o.back) return `<div class="r2k back ${o.cls || ""}" style="--cw:${w}px"><div class="r2k-m"><b class="r2k-q">?</b></div></div>`;
  const neg = c.kind === "stat" && c.value < 0;
  const cls = neg ? "neg" : c.kind === "stat" ? "atr" : c.kind === "aptitude" ? "apt" : "skill";      // 不用 "stat"：顶栏的全局 .stat 样式会套上来（缎带变窄、图标变小）
  let mid, rib;
  if (c.kind === "stat") { mid = `${r2Item("stat", neg)}<b class="r2k-n">${neg ? "−" : "+"}${Math.abs(c.value)}</b>`; rib = "全属性"; }
  else if (c.kind === "aptitude") { mid = `${r2Item("aptitude")}<b class="r2k-sk">${o.pos ? esc(posLabel(o.pos)) : "任选位置"}</b>`; rib = "位置专精"; }
  else { mid = `${r2Item("skill")}<b class="r2k-sk">${esc(r2Skill(c.skill))}</b>`; rib = "技能"; }
  return `<div class="r2k ${cls}${o.cls ? " " + o.cls : ""}" style="--cw:${w}px"><div class="r2k-m">${mid}</div><div class="r2k-r">${rib}</div></div>`;
}
const R2_ONE = (c) => c.kind === "stat" ? `给一名球员全属性 ${r2Fmt(c.value)}，本届一直有效` : c.kind === "aptitude" ? "给一名球员选一个位置，熟练度拉满，本届一直有效" : `给一名球员技能「${r2Skill(c.skill)}」，本届一直有效`;

/* ---- 背包 ---- */
async function viewR2Bag() { r2Learn(); return `<div class="r2-pg" id="r2pg">${r2BagHtml()}</div>`; }
function r2BagHtml() {
  const bag = r2Bag(), cap = r2Cap(), card = bag.find((c) => c.id === r2BagSel) || null;
  if (!card) { r2BagSel = null; r2Person = null; r2Pos = null; }
  const cells = Array.from({ length: cap }, (_, i) => bag[i] ? `<button class="r2-bc${bag[i].id === r2BagSel ? " on" : ""}" data-r2card="${esc(bag[i].id)}">${r2Card(bag[i], { w: 88 })}</button>` : `<div class="r2-bc empty"><i></i></div>`).join("");
  let side = `<div class="r2-hint2">${bag.length ? "点一张卡来使用" : "背包是空的<small>赢球抽奖、商店的卡包里都能得到增益卡</small>"}</div>`;
  if (card) {
    const gk = card.kind === "skill" && R2_GK_SKILL.includes(card.skill), need = card.kind === "aptitude";
    const grp = gk ? "G" : r2Grp || (r2Person != null && (CUPR.roster.find((x) => x.person === r2Person) || {}).grp) || "G";
    const list = (CUPR.roster || []).filter((p) => p.grp === grp);
    const p = r2Person != null ? (CUPR.roster || []).find((x) => x.person === r2Person) : null;
    const ready = !!p && (!need || !!r2Pos);
    side = `<div class="r2-dt"><div class="r2-dl">${r2Card(card, { w: 84, pos: r2Pos })}<p>${esc(R2_ONE(card))}</p></div>
      <div class="r2-dr">${r2Seg(grp, gk ? "G" : null)}
        <div class="r2-strip" data-r2sc="strip">${list.map((q) => r2P(q, q.person === r2Person, "", card.kind === "skill" && (q.skills || []).includes(card.skill))).join("")}</div>
        ${need ? (p ? r2PitchPick(p) : `<div class="r2-pit idle"><small>先选一名球员，再点位置</small></div>`) : ""}
      </div>
      <button class="btn pri r2-go" data-r2use${ready && !r2Busy ? "" : " disabled"}>${r2Busy ? "正在使用…" : ready ? `使用 · ${esc(p.name || "球员")}${need ? ` · ${esc(posLabel(r2Pos))}` : ""}` : need ? "选好球员和位置" : "选一名球员"}</button></div>`;
  }
  return `${r2PgHead(`背包 <em class="r2-cnt">${bag.length}/${cap}</em>`)}<div class="r2-bgb"><div class="r2-bgl">${cells}</div><div class="r2-side">${side}</div></div>`;
}
// 横向迷你球场：13 个位置点（GK 在左、CF 在右）；已是最高熟练度的位置置灰（p.apt 来自宿主读的自有卡底稿，或后端拒绝过一次）
function r2PitchPick(p) {
  const btn = Object.keys(R2_PIT_L).map((k) => { const off = r2Maxed[`${p.person}|${k}`] || ((p.apt || {})[k] >= 2); return `<button class="r2-pb${r2Pos === k ? " on" : ""}${off ? " off" : ""}" data-r2pos="${k}"${off ? ` disabled title="他已经是最高熟练度"` : ""} style="left:${R2_PIT_L[k][0]}%;top:${R2_PIT_L[k][1]}%">${esc(posLabel(k))}</button>`; }).join("");
  return `<div class="r2-pit"><svg viewBox="0 0 100 50" preserveAspectRatio="none"><rect x=".5" y=".5" width="99" height="49" class="ln"/><path d="M99.5 17v16" class="ln"/><rect x="0.5" y="12" width="16" height="26" class="ln"/><rect x=".5" y="2" width="1" height="1" class="ln"/><path d="M50 .5v49" class="ln"/></svg>${btn}</div>`;
}
async function r2Use() {
  if (r2Busy || r2BagSel == null || r2Person == null) return;
  const card = r2Bag().find((c) => c.id === r2BagSel), p = (CUPR.roster || []).find((x) => x.person === r2Person), pos = r2Pos;
  r2Busy = true; r2Re();
  let r = null;
  try { r = await post("/api/cup/rogue/use_card", { card_id: r2BagSel, person: r2Person, position: pos }); } catch (e) { r = null; }
  r2Busy = false;
  if (!r || !r.ok) {
    if (r && r.reason === "refused" && /already maxed/.test(r.detail || "") && pos) r2Maxed[`${r2Person}|${pos}`] = true;
    toast(r ? r2UseErr(r) : "没能使用，请重试"); if (r && r.reason === "no-card") { await cupSync(); r2BagSel = null; }
    return r2Re();
  }
  sound("ok");
  CUPR = Object.assign({}, CUPR, r.rogue);
  const ev = r.event || {};
  toast(`${p ? p.name || "球员" : "球员"}：${r2FxText({ kind: ev.kind || (card && card.kind), value: ev.value })}（本届有效）`);
  r2BagSel = null; r2Person = null; r2Pos = null;
  r2Re();
}

/* ---- 商店 ---- */
async function viewR2Shop() {
  r2Learn();
  if (CUPR.shop_pending) r2ShopView = "compare";
  else if (r2ShopView === "compare") r2ShopView = "home";
  return `<div class="r2-pg r2-sp" id="r2pg">${r2ShopHtml()}</div>`;
}
const r2Price = (p) => ((CUPR.shop || {}).reroll || {})[String(p.person)] || p.reroll_price || 60;
function r2ShopHtml() {
  const sh = CUPR.shop || {}, tk = CUPR.tokens, open = sh.open !== false, sp = CUPR.shop_pending, pack = sh.pack_price || 50;
  const lowest = Math.min(...(CUPR.roster || []).map(r2Price), 9999);
  const warn = !open ? `<p class="r2-warn2">先处理命运时刻，商店才能用</p>` : "";
  if (sp) return r2CompareHtml(sp);
  if (r2ShopView === "predraw") return r2PreDrawHtml();
  if (r2ShopView === "pack" && r2PackCard) {
    const c = r2PackCard, folded = c.folded;
    const fresh = r2Flip === c.id; r2Flip = null;
    return `${r2PgHead("增益卡包")}<div class="r2-rev"><div class="${fresh ? "r2k-flip" : ""}">${r2Card(c, { w: 132 })}</div>
      <p class="r2-tx2">${folded ? `背包已满，这张卡折成了 <b>${folded}</b> 代币` : "已放入背包"}</p>
      <div class="r2-bt"><button class="btn" data-r2back>返回商店</button><button class="btn pri" data-r2buy${r2BuyOff() ? " disabled" : ""}>${r2Coin}${pack} 再来一包</button></div></div>`;
  }
  if (r2ShopView === "pick") {
    const grp = r2Grp || "G", list = (CUPR.roster || []).filter((p) => p.grp === grp), sel = r2ShopSel != null ? (CUPR.roster || []).find((x) => x.person === r2ShopSel) : null;
    return `${r2PgHead("指定改卡", `<small class="r2-sub">选一名球员，抽他的另一张卡；结果先给你看，不满意可以保留原卡（代币不退）</small>`)}
      <div class="r2-pkv">${r2Seg(grp)}<div class="r2-grid" data-r2sc="grid">${list.map((p) => r2P(p, p.person === r2ShopSel, `<em class="r2-price${tk < r2Price(p) ? " no" : ""}">${r2Coin}${r2Price(p)}</em>`)).join("")}</div>
      <div class="r2-bt"><button class="btn" data-r2back>返回商店</button><button class="btn pri" data-r2next${sel && tk >= r2Price(sel) && open ? "" : " disabled"}>${sel ? (tk >= r2Price(sel) ? `选定 ${esc(sel.name || "球员")}` : `${r2Coin}${r2Price(sel)}　<span class="r2-lack">代币不足</span>`) : "先选一名球员"}</button></div></div>`;
  }
  const buyBad = tk < pack, rollBad = tk < lowest;
  return `${r2PgHead("代币商店")}${warn}<div class="r2-prods">
    <div class="r2-prod pack${open ? "" : " off"}"><div class="r2-art fan"><span>${r2Card({}, { w: 84, back: true })}</span><span>${r2Card({}, { w: 84, back: true })}</span><span>${r2Card({}, { w: 84, back: true })}</span></div>
      <b>增益卡包</b><small>随机抽一张增益卡放进背包</small>
      <button class="btn pri r2-buy${buyBad ? " no" : ""}" data-r2buy${r2BuyOff() ? " disabled" : ""}>${buyBad ? `${r2Coin}${pack}　<span class="r2-lack">代币不足</span>` : `${r2Coin}${pack}　购买`}</button>${!buyBad && r2Bag().length >= r2Cap() ? `<small class="r2-warn2">背包已满</small>` : ""}</div>
    <div class="r2-prod roll${open ? "" : " off"}"><div class="r2-art swap"><span>${r2Card({}, { w: 84, back: true, cls: "a" })}</span><i>${r2Svg("up", 2.4)}</i><span>${r2Card({}, { w: 84, back: true, cls: "b" })}</span></div>
      <b>指定改卡</b><small>选一名球员，抽他的另一张卡</small>
      <button class="btn pri r2-buy${rollBad ? " no" : ""}" data-r2prod="roll"${!open || rollBad ? " disabled" : ""}>${rollBad ? `${r2Coin}${lowest} 起　<span class="r2-lack">代币不足</span>` : `${r2Coin}${lowest} 起`}</button></div></div>`;
}
const r2BuyOff = () => r2Busy || CUPR.tokens < ((CUPR.shop || {}).pack_price || 50) || r2Bag().length >= r2Cap() || (CUPR.shop || {}).open === false;
// 改卡对比：左边当前卡，右边卡背“?”→ 抽一次 → 揭晓新卡（卡面 + 版本名，不显示数字）→ 换成新卡 / 保留原卡
function r2CompareHtml(sp) {
  const nm = sp.out.name || sp.in.name || r2Nm(sp.person);
  const fresh = r2Flip === "offer"; r2Flip = null;
  return `${r2PgHead("指定改卡", `<small class="r2-sub"><b>${esc(nm)}</b></small>`)}<div class="r2-cmp"><div class="r2-cc">${r2Mini(sp.out.card, nm, "现在")}</div><span class="ft-arr">→</span>
    <div class="r2-cc${fresh ? " r2k-flip" : ""}">${r2Mini(sp.in.card, nm, "抽到", "up")}</div></div>
    <div class="r2-bt"><button class="btn" data-r2dec="0"${r2Busy ? " disabled" : ""}>保留原卡（代币不退）</button><button class="btn pri" data-r2dec="1"${r2Busy ? " disabled" : ""}>换成新卡</button></div>`;
}
// 选定球员后、还没抽：同一个对比视图，右边是卡背
function r2PreDrawHtml() {
  const p = (CUPR.roster || []).find((x) => x.person === r2ShopSel), tk = CUPR.tokens;
  if (!p) { r2ShopView = "pick"; return r2ShopHtml(); }
  const pr = r2Price(p);
  return `${r2PgHead("指定改卡", `<small class="r2-sub"><b>${esc(p.name || "球员")}</b></small>`)}<div class="r2-cmp"><div class="r2-cc">${r2Mini(p.card, p.name || "球员", "现在")}</div>
    <button class="btn pri r2-draw" data-r2draw${tk >= pr && !r2Busy ? "" : " disabled"}>${tk >= pr ? `抽一次 ${r2Coin}${pr}` : `${r2Coin}${pr}　<span class="r2-lack">代币不足</span>`}</button>
    <div class="r2-cc"><div class="r2-m"><small class="r2-cap">抽到</small>${r2Card({}, { w: 108, back: true })}<b>?</b></div></div></div>
    <div class="r2-bt"><button class="btn" data-r2prod="roll">换一名球员</button></div>`;
}
async function r2Pack() {
  if (r2Busy) return;
  r2Busy = true; r2Re();
  let r = null;
  try { r = await post("/api/cup/rogue/shop/pack", {}); } catch (e) { r = null; }
  r2Busy = false;
  if (!r || !r.ok) { toast(r2ShopErr(r)); return r2Re(); }
  sound("ok");
  CUPR = Object.assign({}, CUPR, r.rogue);
  const ev = r.event || {};
  r2PackCard = Object.assign({ id: `pk${Date.now()}` }, ev.card || {}, ev.type === "card_folded" ? { folded: ev.tokens } : {});
  r2Flip = r2PackCard.id; r2ShopView = "pack";
  r2Re();
}
async function r2Draw() {
  if (r2Busy || r2ShopSel == null) return;
  r2Busy = true; r2Re();
  let r = null;
  try { r = await post("/api/cup/rogue/shop/reroll", { person: r2ShopSel }); } catch (e) { r = null; }
  r2Busy = false;
  if (!r || !r.ok) { toast(r2ShopErr(r)); return r2Re(); }
  sound("ok");
  CUPR = Object.assign({}, CUPR, r.rogue); r2Learn();
  r2ShopView = "compare"; r2Flip = "offer";
  quietDraw = true; await refresh(true);                   // 有待决定的改卡了：外壳的开赛 / 模拟按钮要换成“先决定商店改卡”
}
async function r2Decide(accept) {
  if (r2Busy) return;
  r2Busy = true; r2Re();
  let r = null;
  try { r = await post("/api/cup/rogue/shop/decide", { accept }); } catch (e) { r = null; }
  r2Busy = false;
  if (!r || !r.ok) { toast(r2ShopErr(r)); if (r && r.reason === "no-offer") { quietDraw = true; await refresh(true); return; } return r2Re(); }
  sound(accept ? "ok" : "back");
  CUPR = Object.assign({}, CUPR, r.rogue);
  toast(accept ? "已换成新卡（身上的增益效果保留）" : "保留原卡");
  r2ShopView = "home"; r2ShopSel = null;
  quietDraw = true; await refresh(true);
}
const R2_SHOP_ERR = [[/not enough tokens/, "代币不够"], [/bag is full/, "背包已满，先用掉一张卡"], [/no other version/, "这名球员没有别的版本可抽"], [/cap reached/, "这一届改卡次数已经用完"], [/pending offer/, "先决定上一次的改卡"]];
const r2ShopErr = (r) => (r && r.reason === "refused" && (R2_SHOP_ERR.find(([re]) => re.test(r.detail || "")) || [])[1]) || R2_ERR[r && r.reason] || "没能完成，请重试";
const R2_USE_ERR = [
  [/exceed/, "这名球员身上的属性效果已经叠到上限了"], [/already maxed/, "这个位置他本来就是最高熟练度"], [/position .* already boosted/, "这个位置已经在加成中"],
  [/already has skill/, "他已经会这个技能了"], [/skill .* already boosted/, "这项技能已经在加成中"], [/keeper-only/, "门将专属技能，只能给门将"], [/unknown position/, "先选一个位置"],
];
const r2UseErr = (r) => (r && r.reason === "refused" && (R2_USE_ERR.find(([re]) => re.test(r.detail || "")) || [])[1]) || R2_ERR[r && r.reason] || "不能这样用，请换个球员试试";

// 页内点击（委托）：背包 / 商店页上的所有按钮；侧栏 / 顶栏 / 概览条的 data-r2 入口也在这里
document.addEventListener("click", (e) => {
  if (!r2() || !CUP) return;
  const t = e.target.closest ? e.target.closest("[data-r2],[data-r2card],[data-r2p],[data-r2grp],[data-r2pos],[data-r2use],[data-r2buy],[data-r2prod],[data-r2back],[data-r2next],[data-r2draw],[data-r2dec]") : null;
  if (!t || t.disabled) return;
  const d = t.dataset;
  if (d.r2) return r2Go(d.r2 === "bag" ? "bag" : "shop");
  if (!$("#r2pg")) return;
  const re = () => r2Re();
  if (d.r2card != null) { sound("cursor"); r2BagSel = d.r2card; r2Person = null; r2Pos = null; r2Grp = null; return re(); }
  if (d.r2grp) { sound("cursor"); r2Grp = d.r2grp; if (cur.sec === "bag") { r2Person = null; r2Pos = null; } return re(); }
  if (d.r2p != null) { sound("cursor"); if (cur.sec === "bag") { r2Person = +d.r2p; r2Pos = null; } else r2ShopSel = +d.r2p; return re(); }
  if (d.r2pos) { sound("cursor"); r2Pos = d.r2pos; return re(); }
  if (t.hasAttribute("data-r2use")) return r2Use();
  if (t.hasAttribute("data-r2buy")) return r2Pack();
  if (d.r2prod === "roll") { sound("cursor"); r2ShopView = "pick"; r2ShopSel = null; r2Grp = null; return re(); }
  if (t.hasAttribute("data-r2back")) { sound("back"); r2ShopView = "home"; r2ShopSel = null; r2PackCard = null; return re(); }
  if (t.hasAttribute("data-r2next")) { sound("cursor"); r2ShopView = "predraw"; return re(); }
  if (t.hasAttribute("data-r2draw")) return r2Draw();
  if (d.r2dec != null) return r2Decide(d.r2dec === "1");
});
document.addEventListener("pointerdown", (e) => { const pg = e.target.closest && e.target.closest("#r2pg"); if (pg) pg.classList.add("r2-skip"); }, true);      // 点一下跳过翻牌

/* ================= 命运记录 v2 ================= */
async function r2LogView() {
  r2Learn();
  const r = CUPR, log = (r.log || []).slice().reverse(), our = String(CUP.our), nm = (p) => esc(r2Nm(p));
  const T = {
    tokens: ["代币", (e) => `+${e.amount} 代币`], lose_tokens: ["扣代币", (e) => `−${e.amount} 代币`], lucky: ["侥幸", () => "侥幸，什么都没发生"],
    card: ["增益卡", (e) => esc(r2CardInfo(e.card || {}).title)], card_folded: ["增益卡", (e) => `背包已满，折成 ${e.tokens} 代币`],
    use_card: ["用卡", (e) => `<b>${nm(e.person)}</b> ${esc(r2FxText({ kind: e.kind, value: e.value }))}`],
    curse: ["负面卡", (e) => `<b>${nm(e.person)}</b> 全属性 ${r2Fmt(e.value)}（3 场）`], curse_fizzled: ["负面卡", () => "没有生效"], curse_capped: ["负面卡", () => "已到下限，没有生效"],
    plunder: ["掠夺", (e) => `${nm(e.gave)} <span class="ft-ar">↔</span> ${crest(e.other, "sm")}${nm(e.got)}`], plunder_declined: ["掠夺", (e) => `放弃掠夺，+${e.tokens} 代币`],
    raid: ["掠夺", (e) => `${crest(e.other, "sm")}换走 ${nm(e.lost)} <span class="ft-ar">↔</span> ${nm(e.got)}`], raid_declined: ["掠夺", (e) => `${crest(e.other, "sm")}放弃了掠夺`],
    reroll_accepted: ["改卡", (e) => `<b>${nm(e.person)}</b> 接受了新卡（−${e.price} 代币）`], reroll_rejected: ["改卡", (e) => `<b>${nm(e.person)}</b> 拒绝了新卡（−${e.price} 代币）`],
  };
  const rows = log.filter((e) => T[e.type]).map((e) => {
    const mine = String(e.team) === our || (String(e.other) === our && /^(plunder|raid)/.test(e.type));
    const [ty, fl] = T[e.type];
    return `<div class="ft-lg r2${mine ? " me" : ""}"><span class="ft-lm">${esc(fateMatchLabel(e.match))}</span><span class="ft-lt">${crest(e.team, "sm")}<span>${esc(tname(e.team))}</span></span>
      <span class="ft-ly r2t-${e.type}">${ty}</span><span class="ft-lf">${fl(e)}</span></div>`;
  });
  return `<div class="view" style="grid-template-columns:minmax(0,1fr)"><div class="card"><div class="ch">命运记录<span class="r">共 ${r.log_total} 条${r.log_total > log.length ? ` · 显示最近 ${log.length} 条` : ""} · 金边是你的</span></div>
    <div class="cb scroll ft-log">${rows.length ? rows.join("") : `<div class="empty-note">还没有记录：每场比赛结束后的抽奖会记在这里（AI 球队也一样）</div>`}</div></div></div>`;
}
/* ================= 73efootball 玩法大厅（E405 H1 / E408，2026-11-27） =================
   用户：“以后我们右下角的入口可以做成这样了 聚合型的 而不是只有大师联赛的了”；“这个模式是放在大师联赛下的 应该和大师联赛同级”；
   “这个UI做的精致一点吧 / 如果我选秀杯赛想重新开档呢 / 选秀杯赛应该放在第二个卡片”；
   “把这些小字以及按钮去掉吧 这个按钮有点挡着视野 我们直接点击卡片进去就行了：点大师联赛→主菜单；点选秀杯赛→弹窗，有存档就继续，没有就新建新的一届”。
   右下角入口（MlEntryButton「73efootball」）→ 开场动画 → 本页：大师联赛 / 选秀杯赛 同级两张卡（只有标题与状态行，整张卡可点），其余玩法先灰显。
   两个玩法共用一个运行中的生涯；2026-11-27 用户“为什么选了杯赛之后就不能用大师联赛了呀…不就切个存档就好了吗”：各自有续玩存档位
   （iml_saves 的 ml / cup），在大厅切换时把当前生涯存进去、读出另一个（POST /api/saves/switch）；开新的一届前先存（/api/saves/park）。 */
let hubModes = {};                               // {ml, cup}: 续玩存档位的摘要（null＝没有）
let hubSd = null, hubAsk = null;                 // hubSd：进行中的选秀会话（GET /api/shuffle）；hubAsk：选秀杯赛弹窗
const HUB_CUP_ART = [127, 108, 109, 101, 114, 119, 173, 126, 120, 103, 100, 128, 121, 102, 172, 179, 327, 125];     // 没有杯赛档时卡面队徽墙用的豪门
const hubCrest = (id) => `<img src="/img/emblem/${id}.png" alt="" loading="lazy" onerror="this.remove()">`;
const hubDraftRound = () => `第 ${Math.min((hubSd.round || 0) + 1, hubSd.of || 26)} / ${hubSd.of || 26} 轮`;
// E435：肉鸽等我们选择时 next 为空（不是结束）；被淘汰而本届还没踢完写“已出局”
const hubCupNow = () => `${esc(tname(me()))} · ${CUP.next ? esc(cupLabel(CUP.next)) : CUP.blocked === "rogue-pending" ? "先完成命运时刻" : CUP.champion === CUP.our ? "本届冠军" : CUP.out && !CUP.champion ? "已出局" : "本届已结束"}`;
const parked = (m) => m ? `${esc(m.team_name || (m.team ? tname(m.team) : ""))}${m.league_name ? ` · ${esc(m.league_name)}` : ""}${m.rounds ? ` 第 ${m.round} / ${m.rounds} 轮` : ""}` : "";
async function renderHub() {
  screen = "hub";
  try { const v = await api("/api/shuffle"); hubSd = v && v.status && v.status !== "none" && !v.error ? v : null; } catch (e) { hubSd = null; }
  try { const l = await post("/api/saves/list", {}); hubModes = (l && l.modes) || {}; } catch (e) { hubModes = {}; }
  if (screen !== "hub") return;
  document.documentElement.style.setProperty("--club", "#2c3038");
  const c = S && S.career, cupDraft = !!(hubSd && hubSd.cup), mlLive = !!(c && !CUP), cupLive = !!(CUP || cupDraft);
  const mlArt = mlLive ? `<div class="hb-art hb-solo">${hubCrest(me())}</div>` : `<div class="hb-art hb-solo hb-ico">${svg("ball", 1)}</div>`;
  const mlSaved = !mlLive && hubModes.ml, cupSaved = !CUP && !cupDraftLive() && hubModes.cup;
  const mlStatus = mlLive ? `${esc(tname(me()))} · ${esc(c.league_name)} 第 ${c.current_round} / ${c.rounds_total} 轮` : mlSaved ? `${parked(hubModes.ml)} · 已保存` : "还没有存档";
  const wall = (CUP ? [...CUP.conf.east, ...CUP.conf.west] : HUB_CUP_ART).slice(0, 15);
  const cupStatus = cupDraft ? `新一届选秀进行中 · ${hubDraftRound()}` : CUP ? hubCupNow() : cupSaved ? `${esc(hubModes.cup.team_name || "")} · 已保存` : "还没有进行中的一届";       // 新一届选秀没选完时优先显示它
  $("#app").innerHTML = `<div class="hub">
    <header><button class="mn-hub hb-back" id="hb-exit" data-sound="back">‹ 返回</button><div class="mn-brand"><b><span class="r">7</span>3</b><span>${WORDMARK}</span></div></header>
    <div class="hb-row">
      <div class="hb-card ml${mlLive || mlSaved ? " live" : ""}" data-hub="ml" role="button" tabindex="0" style="--i:0">
        ${mlArt}<span class="hb-tag">经营</span>
        <div class="hb-body"><em>MASTER LEAGUE</em><b>大师联赛</b><div class="hb-st"><i></i>${mlStatus}</div></div></div>
      <div class="hb-card cup${cupLive || cupSaved ? " live" : ""}" data-hub="cup" role="button" tabindex="0" style="--i:1">
        <div class="hb-art hb-wall">${wall.map(hubCrest).join("")}</div><span class="hb-tag">新玩法</span>
        <div class="hb-body"><em>DRAFT CUP</em><b>选秀杯赛</b><div class="hb-st"><i></i>${cupStatus}</div></div></div>
      <div class="hb-card more" data-hub="more" style="--i:2"><div class="hb-body"><span class="hb-plus">${svg("plus", 1.2)}</span><b>更多玩法</b><em>COMING SOON</em></div></div>
    </div>
    ${hubAsk ? `<div class="mn-modal" id="hb-modal"><div class="mn-dlg hb-dlg"><small class="hb-dk">${hubAsk.dk || "DRAFT CUP"}</small><b>${hubAsk.title}</b><p>${hubAsk.text}</p>
      <div class="mn-acts"><button class="btn" data-ha="no" data-sound="back">取消</button>${hubAsk.alt ? `<button class="btn" data-ha="alt" data-sound="ok">${hubAsk.alt}</button>` : ""}<button class="btn pri" data-ha="yes" data-sound="ok">${hubAsk.ok}</button></div></div></div>` : ""}
  </div>`;
  $("#hb-exit").onclick = () => leaveToGame();                     // 已是主存档时直接收起面板；之前没切成时才补切（E439 路线）
  $$(".hb-card[data-hub]").forEach((el) => {
    el.onclick = () => hubGo(el.dataset.hub);
    el.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); hubGo(el.dataset.hub); } };
  });
  if ($("#hb-modal")) $("#hb-modal").onclick = (e) => { if (e.target.id === "hb-modal") { hubAsk = null; sound("back"); renderHub(); } };     // 点空白处关闭
  $$("[data-ha]").forEach((b) => b.onclick = (e) => {
    e.stopPropagation();
    const a = hubAsk; hubAsk = null;
    if (a && b.dataset.ha === "yes") return a.run();
    if (a && b.dataset.ha === "alt") return a.runAlt();
    renderHub();
  });
}
const cupDraftLive = () => !!(hubSd && hubSd.cup);
async function hubPark() {                       // 当前生涯存进它自己的续玩存档位（开另一个模式的新档之前）
  if (!(S && S.career)) return true;
  let r = null;
  try { r = await post("/api/saves/park", {}); } catch (e) { r = null; }
  if (!r || r.error || r.ok === false) { toast(typeof svErr === "function" ? svErr(r) : "没能保存当前生涯，请重试"); renderHub(); return false; }
  return true;
}
async function hubSwitch(to) {                   // 切到另一个模式：当前生涯先存好，再读出那个模式的存档（没有就是空档）
  let r = null;
  try { r = await post("/api/saves/switch", { to }); } catch (e) { r = null; }
  if (!r || r.error || r.ok === false) { sound("back"); toast(typeof svErr === "function" ? svErr(r) : "没能切换存档，请重试"); renderHub(); return null; }
  for (const k of Object.keys(BIZ)) delete BIZ[k];
  await refresh(true);
  return r;
}
// 新的一届：没选完的选秀先放弃；当前生涯先存进它的续玩存档位，开始选秀时才被替换——弹窗里已经说明，设置页不再二次确认（cupArchOk）
async function hubNewCup() {
  if (!CUP && !(await hubPark())) return;
  if (hubSd && hubSd.cup) {
    let r = null;
    try { r = await post("/api/shuffle/abandon", {}); } catch (e) { r = null; }
    if (!r || r.error) { toast((r && r.error) || "没能放弃选秀，请重试"); return renderHub(); }
    hubSd = null;
  }
  cupArchOk = !!(S && S.career);
  openCupSetup(true);
}
function hubContinueCup() { sound("page"); screen = "game"; cur = { sec: "season", tab: 0 }; refresh(true).then(() => typeof fdOpen === "function" && fdOpen()); }
function hubGo(k) {
  if (k === "more") { sound("back"); return toast("更多玩法即将推出"); }
  if (k === "ml" && CUP) {                      // 当前是杯赛：切回大师联赛（杯赛自动保存）
    sound("open");
    hubAsk = { dk: "MASTER LEAGUE", title: "切换到大师联赛？", text: `${hubModes.ml ? `继续 ${parked(hubModes.ml)} 的大师联赛生涯。` : "还没有大师联赛存档，切换后新建一个生涯。"}`
      + `<small>当前这一届选秀杯赛（${esc(tname(me()))}）会自动保存，回到大厅点“选秀杯赛”就能接着踢。</small>`,
      ok: "切换", run: async () => { if (await hubSwitch("ml")) { menuSel = 0; renderMenu(); } } };
    return renderHub();
  }
  if (k === "ml") { sound("page"); menuSel = 0; return renderMenu(); }
  // 选秀杯赛：弹窗——有存档（没选完的新一届选秀 / 进行中的一届）就“继续”或“新的一届”，没有就“开始新的一届”
  sound("open");
  const draft = hubSd && hubSd.cup;
  const arch = S && S.career ? (CUP ? `当前这一届（${esc(tname(me()))}）会被新的一届替换。` : `当前大师联赛生涯（${esc(tname(me()))}）会自动保存，回到大厅点“大师联赛”就能接着玩。`) : "";
  if (draft) {
    hubAsk = { title: "继续这次选秀？", text: `新一届选秀进行到${hubDraftRound()}。<small>选“新的一届”会放弃这次选秀，重新抽选 30 支球队与分组。${arch}</small>`,
      ok: "继续选秀", run: async () => { if (!CUP && !(await hubPark())) return; sound("page"); renderHub(); sdOpen(); }, alt: "新的一届", runAlt: hubNewCup };
  } else if (CUP) {
    hubAsk = { title: "继续选秀杯赛？", text: `${hubCupNow()}<small>选“新的一届”会重新抽选 30 支球队与分组。${arch}</small>`,
      ok: "继续", run: hubContinueCup, alt: "新的一届", runAlt: hubNewCup };
  } else if (hubModes.cup) {                      // 杯赛有保存的一届（当前是大师联赛或空档）：切过去接着踢
    hubAsk = { title: "继续选秀杯赛？", text: `${esc(hubModes.cup.team_name || "")} · 上一届进度已保存<small>${arch}选“新的一届”会重新抽选 30 支球队与分组。</small>`,
      ok: "继续", run: async () => { if (await hubSwitch("cup")) hubContinueCup(); }, alt: "新的一届", runAlt: hubNewCup };
  } else {
    hubAsk = { title: "开始新的一届选秀杯赛？", text: `抽选 30 支五大联赛球队，随机分成东西部，洗牌选秀后开赛。${arch ? `<small>${arch}</small>` : ""}`,
      ok: "开始新的一届", run: hubNewCup };
  }
  renderHub();
}
// 2026-11-29：大师联赛 / 选秀杯赛回大厅时切回主存档（leaveSwitch），大厅的「返回」因此通常不用再切
function toHub() { if (typeof fateClose === "function") fateClose(); sound("back"); menuConfirm = false; exitBlock = false; hubAsk = null; return leaveSwitch(false); }
/* ================= 开球：夜景地球飞入，点光点俯冲；同时调宿主开赛 ================= */
let stadiums = null, kick = null;
// 主队没有球场坐标时，地球落在这个联赛所在国家（按联赛名关键字），而不是固定的非洲某点
const LEAGUE_SPOTS = [[/English|Premier|Championship/i, 52.6, -1.6], [/Scottish/i, 56.2, -4.2], [/Italian|Serie/i, 42.6, 12.6], [/Spanish|LaLiga|La Liga/i, 40.3, -3.7],
  [/Ligue/i, 46.6, 2.4], [/Eredivisie|Dutch/i, 52.2, 5.4], [/Portugal/i, 39.6, -8.0], [/Brasil|Brazil/i, -15.8, -47.9], [/Argentin/i, -34.6, -58.4],
  [/J1|J2|MEIJI|Japan/i, 35.7, 139.7], [/Chile/i, -33.4, -70.6], [/Swiss/i, 46.9, 8.2], [/S[üu]per Lig|Turk/i, 39.9, 32.9], [/Danish/i, 55.9, 10.2],
  [/Belgian/i, 50.7, 4.5], [/Colombia/i, 4.6, -74.1], [/SEALION|Thai/i, 13.75, 100.5], [/American|MLS/i, 39.5, -98.3], [/Korea/i, 37.0, 127.5],
  [/Malaysia/i, 3.1, 101.7], [/Morocc/i, 32.0, -6.5], [/German|Bundesliga/i, 51.1, 10.4]];
function leagueSpot(name) { const m = LEAGUE_SPOTS.find(([re]) => re.test(name || "")); return m ? { lat: m[1], lon: m[2] } : { lat: 48, lon: 8 }; }
// 逐日推进（2026-11-13）：顶栏右上角平时是“继续”，一天一天往下一场比赛日走；到了比赛日才变成“下一场 · 主/客场 + 对手队徽”，点它进赛前。
// 原生赛程没有“今天”，所以今天的日期只存在前端（localStorage，按赛季存），并夹在“上一场比赛日 ~ 下一场比赛日”之间：
// 踢完一场自动落在那场的比赛日，不会出现“今天晚于/早于赛程”的错位；清了存储最多回到上一场比赛日。日子本身目前只是日历前进，周度的训练/伤病结算仍然按轮。
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayKey = () => `ml-day:${S.career.user_team}:${S.career.league_key || S.career.league_name}:${S.career.season ?? ""}`;
// M5-D（2026-11-14）：“今天”改由宿主保存（GET /api/calendar，iml_calendar）。用户选“推进到下一事件”：继续＝一直过到下一个要处理的事
// （比赛日、转会窗开/关、联赛结束、6/30）；2026-11-14 起页面的“继续”一律只过一天（mode day），“过一天”按钮已去掉。宿主没有这个接口（旧包）时退回下面原来的前端逐日逻辑。
let CAL = null;
async function loadCal() { try { const c = await api("/api/calendar"); CAL = c && c.date ? c : null; } catch (e) { CAL = null; } return CAL; }
function dayInfo() {
  if (CAL && S && S.next && CAL.next_match) {
    const today = parseD(CAL.date), nd = parseD(CAL.next_match.date);
    return { today, nd, left: Math.max(0, Math.round((nd - today) / 864e5)), matchDay: !!CAL.match_day, server: true };
  }
  const sch = S && S.schedule || [], nx = sch.find((x) => !x.result);
  if (!nx || !S.next) return null;                                            // 没有排期/赛季结束：保持旧行为（直接“下一场”）
  const nd = parseD(nx.date), played = sch.filter((x) => x.result).map((x) => parseD(x.date)), last = played.length ? new Date(Math.max(...played)) : addDays(nd, -6);
  let today = null; try { const v = localStorage.getItem(dayKey()); if (v) today = parseD(v); } catch (e) { /* 无存储就每次从上一场比赛日起 */ }
  if (!today || isNaN(today)) today = last;
  if (today < last) today = last; if (today > nd) today = nd;
  const left = Math.round((nd - today) / 864e5);
  return { today, nd, left, matchDay: left <= 0 };
}
const isMatchDay = () => { const d = dayInfo(); return !d || d.matchDay; };
// M5-D-c：联赛打完到 6 月 30 日是休赛期——“继续”照常一天天往后走（停在 6/30），到了 6/30 右上角才变“进入新赛季”。旧宿主（无日历）照旧直接“赛季总结”。
const offWalk = () => !!(CAL && S && !S.next && S.career.finished && CAL.phase === "offseason" && !CAL.at_ceiling);
const seasonEnd = () => !!(CAL && S && !S.next && S.career.finished && CAL.at_ceiling && !CAL.europe);   // E336：欧战决赛还没踢，不算赛季结束
// E336 欧战（批次 1 只有模拟）：今天是我队的欧冠/欧联比赛日，顶栏右上角变成“欧冠 · 对手队徽”，点它弹模拟确认窗；联赛比赛照旧
const euroToday = () => !!(CAL && CAL.europe && CAL.europe.today);
const euCls = (e = CAL && CAL.europe) => (!e || e.comp === "ucl" ? "eu-ucl" : e.comp === "uel" ? "eu-uel" : "eu-dom");      // 2026-11-18 用户：欧联的下一场也是欧冠（蓝）样式——按赛事上色：欧冠蓝 / 欧联橙黑
const euLogo = (e) => (e && e.comp ? euMark(e.comp) : "");
// E341：主页“下一场”取联赛和欧战里更早的那场（同一天欧战在前，日历本来就是欧战先踢）
const euroFirst = () => !!(CAL && CAL.europe && (!S.next || !CAL.next_match || parseD(CAL.europe.date) <= parseD(CAL.next_match.date)));
const dateTxt = (d) => `${d.getMonth() + 1}月${d.getDate()}日 周${WEEK[(d.getDay() + 6) % 7]}`;
const GO_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4l12 8-12 8z"/></svg>', GO_FWD = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 5l9 7-9 7zM12 5l9 7-9 7z"/></svg>';
const GO_CUP = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICON.season}</svg>`;
function goHtml() {
  const n = S.next, c = S.career;
  if (euroToday()) { const e = CAL.europe; return `${crest(e.opponent)}<div>${esc(e.label)}<small>${e.neutral ? "中立场" : e.home ? "主场" : "客场"}</small></div>${GO_PLAY}`; }
  if (!n && c.finished && offWalk()) {                                       // 休赛期：继续往 6/30 走，副标题写今天与下一个停点
    const nxt = (CAL.upcoming || []).find((e) => e.stop);
    return `<div>继续<small>${dateTxt(parseD(CAL.date))} · ${nxt ? esc(nxt.text) : "休赛期"}</small></div>${GO_FWD}`;
  }
  if (!n && c.finished && seasonEnd()) return `<div>进入新赛季<small>6月30日 · 明天第 ${(c.season || 1) + 1} 赛季</small></div>${GO_CUP}`;
  if (!n && c.finished) return `<div>赛季总结<small>第 ${c.season || 1} 赛季</small></div>${GO_CUP}`;      // 赛季打完：右上角变成“赛季总结”，点开后可进入新赛季（2026-11-14）
  if (!n) return `<div>下一场<small>暂无比赛</small></div>${GO_PLAY}`;
  const di = dayInfo();
  if (di && !di.matchDay) {
    const nxt = CAL && (CAL.upcoming || []).find((e) => e.stop && e.kind !== "match" && parseD(e.date) < di.nd);   // 比赛前还有要停下的事：写出来
    return `<div>继续<small>${dateTxt(di.today)} · ${nxt ? esc(nxt.text) : `还有 ${di.left} 天比赛`}</small></div>${GO_FWD}`;
  }
  const home = n.home === me();
  return `${crest(home ? n.away : n.home)}<div>下一场<small>${home ? "主场" : "客场"}</small></div>${GO_PLAY}`;
}
let calBusy = false, kickChk = false;
async function advanceDay(mode = "day") {          // 2026-11-14 用户：“继续…不要一次性就跳到下一场比赛 一天一天”——所有“继续”都只过一天
  const off = offWalk(), d = off ? { server: true } : dayInfo(); if (!d || d.matchDay || calBusy) return;
  if (!d.server) {                                                        // 旧宿主：前端逐日
    const nt = addDays(d.today, 1); try { localStorage.setItem(dayKey(), ymd(nt)); } catch (e) { /* 存不了就只在本次有效 */ }
    sound("cursor"); return refreshDay();
  }
  calBusy = true; sound("cursor");
  const r = await post("/api/calendar/advance", { mode }).catch(() => null);
  calBusy = false;
  if (!r || r.error || !r.date) return toast((r && r.error) || "推进失败");
  CAL = r;
  const stop = r.stop, skipped = (r.passed || []).filter((p) => !stop || p.text !== stop.text);
  // 停下的原因：比赛日不提示（按钮自己会变“下一场”）；别的事件给一条提示，途中只记录不停的事（如月初）一并带上
  if (stop && stop.kind !== "match") toast(`${dateTxt(parseD(r.date))} · ${stop.text}`);
  else if (r.moved > 1 && skipped.length) {                               // M5-D-d：途中事件多了（月度财务、伤愈）：只写前两条，其余看日志/通知
    const ts = skipped.filter((p) => p.kind !== "month").map((p) => p.text);
    if (ts.length) toast(`过了 ${r.moved} 天 · ${ts.slice(0, 2).join("、")}${ts.length > 2 ? ` 等 ${ts.length} 件事` : ""}`);
  }
  if (r.moved > 0 || (r.passed || []).length) topSync();
  refreshDay();
}
// M5-D-b：转会窗按日期开关、俱乐部按日期答复报价——过了日子之后经营数据会变。清掉经营缓存（当前页 draw 时重取），
// 顶栏只重画转会窗天数、预算与通知角标（不整壳重建，“继续”保持轻快）。
function topSync() {
  for (const k of ["club", "market", "offers", "inbox", "finance", "squad", "lineup", "depth", "brief", "changes", "youth", "coach"]) delete BIZ[k];
  Promise.all([biz("club"), biz("inbox")]).then(([club, inbox]) => {
    const win = club && club.window, w = $('.top [data-jump="season:2"]'), m = $('.top [data-k="top-budget"]'), dl = $("#drawer .inbox");
    if (dl && inbox) {                                                     // 铃铛抽屉里的通知也换成新的（点击同 renderShell）
      dl.innerHTML = inbox.items.map((x) => msgHtml(x, `data-ibx="${x.id}" style="cursor:pointer"`)).join("");
      $$("[data-ibx]", dl).forEach((el) => el.onclick = () => { ibxSel = ibxId(el.dataset.ibx); ibxKind = "all"; $("#drawer").classList.remove("open"); openSec("home", 1); });
    }
    if (w && win) { w.innerHTML = winStat(win); w.title = `${winTip(win)} · 查看日程表`; }
    if (m && club) {                                                       // M6-E1：顶栏是“可用”，悬停看余额 / 已承诺 / 可用
      const v = club.available ?? club.budget; m.textContent = money(v); m.dataset.to = v;
      // E360（用户：“可用资金的话，就只显示钱”）：顶栏只写金额，“可用资金 / 转会预算”写进悬停提示
      const st = m.closest(".stat"); if (st) st.title = `${club.committed || (club.wage_alloc && club.wage_alloc.reserved) ? "可用资金" : "转会预算"} · ${budgetTip(club)}`;
    }
    refreshBadges(); fitTop();
  }).catch(() => {});
}
// 模拟比赛（2026-11-13 用户：“希望可以出一个模拟比赛的功能，不用我们踢的，直接模拟，要求数据合理一点”）：
// 宿主按双方首发的 CA、球队状态（我方状态箭头与体能、对手近 5 场战绩）和主客场推演整场比分与进球 / 助攻（2026-11-15 起不受对手难度影响，难度只管手动比赛），
// 再走和实际比赛同一条赛季结算（积分榜、出场进球统计、体能伤病成长照常变化）。主页的胜平负概率也来自这同一个模型。
const SIM_ERR = { "match-running": "有一场比赛正在进行", "squad-incomplete": "首发不足 11 人，先去阵容页补齐", "no-season": "赛季已结束", busy: "正在进入比赛，稍后再试", "no-ml-profile": "还没有大师联赛存档" };
// 点“模拟”只弹一个确认窗（用户 2026-11-13：“不要做二级菜单，弹窗问玩家是否要模拟就行了”），确认后直接模拟并打开战报。
function openSim() {
  const f = S && S.next; if (!f || $("#simdlg")) return;
  const el = document.createElement("div"); el.id = "simdlg"; el.className = "dlg-back";
  el.innerHTML = `<div class="dlg" role="dialog" aria-modal="true"><b class="dlg-t">是否模拟这场比赛？</b>
    <div class="dlg-b"><button id="dlg-no">取消</button><button id="dlg-yes" class="pri">模拟</button></div></div>`;
  document.body.appendChild(el);
  const close = () => { document.removeEventListener("keydown", onKey); el.remove(); };
  const onKey = (e) => { if (e.key === "Escape" && !$("#dlg-yes").disabled) close(); };
  document.addEventListener("keydown", onKey);
  el.addEventListener("click", (e) => { if (e.target === el && !$("#dlg-yes").disabled) { sound("back"); close(); } });
  $("#dlg-no").onclick = () => { sound("back"); close(); };
  $("#dlg-yes").onclick = async () => {
    const y = $("#dlg-yes"), n = $("#dlg-no"); if (y.disabled) return; y.disabled = n.disabled = true; y.textContent = "模拟中…";
    mdMark(); const r = await post("/api/sim", {});
    if (r && r.reason === "result-unknown") { close(); await refresh(true); return toast(r.error || "数据暂时不可用"); }
    if (!r || r.error || !r.ok) { y.disabled = n.disabled = false; y.textContent = "模拟"; return toast(SIM_ERR[r && r.reason] || (r && r.error) || "模拟失败"); }   // 只有宿主明确回 ok 才算模拟成功
    sound("ok"); close(); $$(".layer").forEach((l) => l.remove()); screen = "game"; await refresh(true);
    const m = S && S.career ? lastMine() : null; if (m && (!r.fixture || m.round === r.fixture)) openReport(m.id).then(mdAfter);   // 只开这一轮的战报，不会误开上一场
  };
}
// E336：欧战比赛日的模拟确认窗。宿主 POST /api/europe/sim 按 CA 模型踢完这场（双回合次回合打平当场加时/点球），同晚其他比赛一并结算。
const EURO_ERR = { "not-today": "还没到杯赛比赛日", "no-match": "没有要踢的杯赛", "match-running": "有一场比赛正在进行", "squad-incomplete": "首发不足 11 人，先去阵容页补齐", busy: "正在进入比赛，稍后再试" };
async function euTeams() {                       // 欧战对手多半不在本联赛：队名/颜色在 /api/europe 里（没开过欧战页时 S.teams 里没有，会显示 #编号）
  if (!S || !CAL || !CAL.europe || (S.teams && S.teams[CAL.europe.opponent])) return;
  try { const d = await api("/api/europe"); for (const [k, v] of Object.entries((d && d.teams) || {})) if (!S.teams[k]) S.teams[k] = v; } catch (err) { /* 名字缺了就显示编号，不挡比赛 */ }
}
async function openEuroSim() {
  const e = CAL && CAL.europe; if (!e || $("#simdlg")) return;
  await euTeams(); if ($("#simdlg")) return;
  const el = document.createElement("div"); el.id = "simdlg"; el.className = "dlg-back";
  el.innerHTML = `<div class="dlg" role="dialog" aria-modal="true"><b class="dlg-t">是否模拟这场比赛？</b>
    <div class="eu-dlg-note">${esc(e.text)}。${["ucl", "uel"].includes(e.comp) ? "两回合打平：次回合加时、点球由系统决出。" : "单场淘汰：打平时加时、点球由系统决出。"}</div>
    <div class="dlg-b"><button id="dlg-no">取消</button><button id="dlg-yes" class="pri">模拟</button></div></div>`;
  document.body.appendChild(el);
  const close = () => { document.removeEventListener("keydown", onKey); el.remove(); };
  const onKey = (ev) => { if (ev.key === "Escape" && !$("#dlg-yes").disabled) close(); };
  document.addEventListener("keydown", onKey);
  el.addEventListener("click", (ev) => { if (ev.target === el && !$("#dlg-yes").disabled) { sound("back"); close(); } });
  $("#dlg-no").onclick = () => { sound("back"); close(); };
  $("#dlg-yes").onclick = async () => {
    const y = $("#dlg-yes"), n = $("#dlg-no"); if (y.disabled) return; y.disabled = n.disabled = true; y.textContent = "模拟中…";
    const r = await post("/api/europe/sim", {}).catch(() => null);
    if (!r || r.error || !r.ok) { y.disabled = n.disabled = false; y.textContent = "模拟"; return toast(EURO_ERR[r && r.reason] || (r && r.error) || "模拟失败"); }
    sound("ok"); close(); $$(".layer").forEach((l) => l.remove());
    euSel = null; euMode = null; screen = "game"; await refresh(true); await loadCal(); topSync();
    await openEuroReport(r.id ? "eu:" + r.id : null); mdAfter();                       // E341：和联赛一样，模拟完直接打开这场的战报
  };
}
// E341：欧战战报＝联赛的战报页（宿主 /api/fixture/eu:<场次> 给出同结构的比赛，另带赛事名与两回合总比分）。没有场次号就取最近一场；都没有退回欧战页。
async function euTeamsAll() {
  if (!S) return;
  try { const d = await api("/api/europe"); for (const [k, v] of Object.entries((d && d.teams) || {})) if (!S.teams[k]) S.teams[k] = v; return d; } catch (err) { return null; }
}
async function openEuroReport(id) {
  const d = await euTeamsAll();
  const fid = id || (d && d.last);
  if (!fid) { navLink("season:6"); return; }
  delete fxCache[fid];
  await openReport(fid);
}
function refreshDay() {
  const sb = $("#simbtn"); if (sb) sb.disabled = !(euroToday() || (S.next && isMatchDay()));
  const g = $(".go"); if (g) { g.innerHTML = goHtml(); g.classList.toggle("eu", euroToday()); g.classList.remove("eu-ucl", "eu-uel", "eu-dom"); if (euroToday()) g.classList.add(euCls()); g.classList.remove("tick"); void g.offsetWidth; g.classList.add("tick"); fitTop(); }
  quietDraw = true; draw();
}
// cup：欧战比赛日“亲自踢”（E336 批次 2）——和联赛开球同一套过场与同一个宿主开赛作业；宿主按“欧战比赛日到了”把原生对手换成欧战对手，
// 结算进欧战而不是联赛。传入 CAL.europe；球队按主客场/中立场摆好（中立场的决赛我方按主队走）。
async function kickoff(cup, checked) {
  if (!cup && euroToday()) cup = CAL.europe;                                  // E341：欧战比赛日和联赛一样，“开始比赛”直接进开球过场（模拟在顶栏的模拟键）
  if (cup) await euTeams();
  const f = cup ? { home: cup.home || cup.neutral ? me() : cup.opponent, away: cup.home || cup.neutral ? cup.opponent : me(), round: 0 } : S && S.next;
  if (!f || kick) return;
  if (!cup && !isMatchDay()) return advanceDay();
  if (!checked) {                                                             // E492：先查首发伤停 / 停赛，换好再放过场
    if (kickChk) return; kickChk = true;
    let ok = true; try { ok = await mdCheck(() => kickoff(cup, true)); } catch (e) { ok = true; } finally { kickChk = false; }
    if (!ok || kick) return;
  }
  sound("ok"); mdMark();
  // E437：阵容动画的中文字体（得意黑，2.6 MB）趁地球画面这几秒先载入，免得动画开始时先闪一下系统字体再换
  if (document.fonts && document.fonts.load) document.fonts.load('1em "SmileySans"', "阵容").catch(() => {});
  if (!stadiums) { try { stadiums = await (await fetch("/data/stadiums.json")).json(); } catch (e) { stadiums = {}; } }
  const st = cup && cup.neutral ? null : stadiums[String(f.home)], el = $("#kickoff"), k = kick = { earth: null, going: false, comp: cup ? cup.label : `${S.career.league_name} · Round ${f.round}`, opp: f.home === me() ? f.away : f.home, home: f.home, away: f.away };
  try { k.lusPre = lusPrefetch(k); } catch (e) { k.lusPre = null; }   // E437：两队阵容数据趁地球画面先读（对峙画面不用等，解码不抢动画）
  const where = st ? { lat: st.lat, lon: st.lon } : cup ? { lat: 48, lon: 8 } : leagueSpot(S.career.league_key || S.career.league_name);   // no stadium on file: the league's country（欧战：欧洲中部）
  const side = (tid, where) => `<div class="kt ${where}">${where === "home" ? `<div><b>${esc(tname(tid))}</b></div>${crest(tid)}` : `${crest(tid)}<div><b>${esc(tname(tid))}</b></div>`}</div>`;
  el.innerHTML = `<div class="ko2-scene"></div><div class="ko2-scrim"></div><div class="ko2-flash"></div>
    <div class="ko2-top">${cup ? `${cup.comp && euLogo(cup) ? `<i class="eulg ${euCls(cup)}">${euLogo(cup)}</i>` : ""}<b>${esc(cup.label)}</b><span>${cup.neutral ? "中立场" : cup.home ? "主场" : "客场"}</span>` : `${lgLogo()}<b>${esc(S.career.league_name)}</b><span>Round ${f.round} / ${S.career.rounds_total}</span>`}</div>
    <div class="ko2-teams">${side(f.home, "home")}<div class="vsmark">VS</div>${side(f.away, "away")}</div>
    <div class="ko2-pin${st ? "" : " nov"}"><i class="ko2-lead"></i><button class="ko2-hit" data-go-match data-sound="ok" aria-label="进入比赛"></button></div>
    <div class="ko2-venue">${st ? `<b>${esc(st.name)}</b><span>${esc(st.city || "")}${st.en ? ` · ${esc(st.en)}` : ""}${st.cap ? ` · ${(+st.cap).toLocaleString()}` : ""}</span>` : ""}</div>
    <div class="ko2-note" id="ko-note"></div>
    <div class="ko2-bar"><button class="btn" id="ko-cancel" data-sound="back">取消</button></div><div class="ko2-bar go-r"><button class="btn pri" data-go-match data-sound="ok">进入比赛</button></div>
    <div class="ko3-board">${crest(f.home)}<b>${esc(tname(f.home))}</b><i>VS</i><b>${esc(tname(f.away))}</b>${crest(f.away)}</div>
    <div class="ko3-cap" id="ko-cap"></div><div class="ko3-line"><i id="ko-line"></i></div>
    <div class="ko3-xi" id="ko-xi"></div>
    <div class="ko2-black"></div><div class="ko3-white"></div>`;
  el.className = "kickoff"; el.hidden = false; void el.offsetWidth; el.classList.add("on");
  $("#ko-cancel").onclick = () => kickClose(k);
  $$("[data-go-match]", el).forEach((b) => b.onclick = () => kickGo(k));
  const stage = () => { el.classList.add("lock"); [[180, "tm-in"], [520, "vs-in"], [900, "venue-in"]].forEach(([ms, c]) => setTimeout(() => { if (kick === k) el.classList.add(c); }, REDUCED ? 0 : ms)); };
  try {
    const { KickoffEarth } = await import("/kickoff3d.js");
    if (kick !== k) return;
    const pinEl = $(".ko2-pin", el), lead = $(".ko2-lead", el), venue = $(".ko2-venue", el);
    k.earth = new KickoffEarth($(".ko2-scene", el), Object.assign(where, {
      color: getComputedStyle(document.documentElement).getPropertyValue("--club").trim(), onLock: stage,
      onPin: (x, y, on) => { if (!pinEl) return; pinEl.style.transform = `translate(${x}px, ${y}px)`; pinEl.style.opacity = on; lead.style.height = Math.max(0, venue.offsetTop - y - 4) + "px"; } }));
    await k.earth.load(); if (kick !== k) return;
    await k.earth.play(REDUCED ? 1 : 2400);
  } catch (e) {
    console.warn("kickoff earth unavailable", e);       // 没有 WebGL 也能开赛：只是没有地球背景
    ["lock", "tm-in", "vs-in", "venue-in"].forEach((c) => el.classList.add(c));
  }
}
// 宿主约定：startMatch() 开始；进到原生赛前画面后宿主调 MlLeague.matchReady()，失败调 MlLeague.matchFailed("原因")。
// 宿主在等用户进 AI Division 主页时最长约 210 秒，这里的保护时间放到 240 秒，避免宿主还在等时界面先判失败。
// 2026-11-13：开赛过场跟着真实开赛阶段走，不再“俯冲→黑屏→转圈”。阶段来自宿主作业（GET /api/start/status → iml_host.status().stage）；
// 取不到（预览、旧网关）时按实机测得的时长模拟。画面上只讲比赛日的故事（热身 → 更衣室 → 入场 → 开球），不出现技术阶段名。
// 进度是连续的：每段内按该段的典型时长慢慢往前爬（最多爬到下一段前 85%），地球跟着进度连续下降、缓慢环绕，没有停顿；
// 宿主报 matchReady（原生赛前画面已出）时才完成俯冲、白闪、切走。
const KO_STEPS = [["球员正在热身", ["start", "page", "open", "hop"], 3000], ["主教练在更衣室讲话", ["switch"], 5500],
  ["球员入场", ["back", "reenter", "form"], 7500], ["准备开球", ["proceed"], 4000]];   // [字幕, 宿主阶段, 该段典型时长 ms（实机测得）]
const KO_SIM = [0, 3000, 8500, 16000];          // 预览：各段开始的毫秒
function koStep(k, i) {
  if (!k || kick !== k || !k.going || i <= k.step) return;
  k.step = i; k.stepT0 = performance.now();
  const cap = $("#ko-cap");
  if (cap) {
    $$("span", cap).forEach((s) => { s.classList.add("out"); setTimeout(() => s.remove(), 700); });
    const s = document.createElement("span"); s.textContent = KO_STEPS[i][0]; cap.appendChild(s);
    void s.offsetWidth; s.classList.add("in");
  }
  if (i === 1 && !k.lus) koLineup(k);                      // E437：阵容动画在放时不再出底部头像条（动画读不到数据才退回头像条）
}
function koProgress(k) {                          // 0..1, continuous: completed steps + a creep inside the current one
  if (k.step < 0) return 0;
  const n = KO_STEPS.length, dur = KO_STEPS[k.step][2], inStep = Math.min(0.85, (performance.now() - k.stepT0) / dur * 0.85);
  return Math.min(1, (k.step + (k.finishing ? 1 : inStep)) / n);
}
function koLoop(k) {                              // drives the progress line and the globe every frame
  const line = $("#ko-line");
  const frame = () => {
    if (kick !== k || !k.going) return;
    const p = koProgress(k);
    if (line) line.style.transform = `scaleX(${p.toFixed(4)})`;
    if (k.earth && !k.finishing) k.earth.follow(0.12 + p * 0.74);
    k.raf = requestAnimationFrame(frame);
  };
  k.raf = requestAnimationFrame(frame);
}
async function koLineup(k) {
  let t; try { t = await team(me()); } catch (e) { return; }
  if (kick !== k || !k.going) return;
  const xi = t.squad.filter((p) => p.starter).slice(0, 11);
  const box = $("#ko-xi"); if (!box) return;
  box.innerHTML = xi.map((p, i) => `<div class="ko3-p" style="--d:${i}"><i class="pf"><img src="/img/player/${encodeURIComponent(p.pid)}.png" alt="" onerror="this.remove()"></i><span>${esc(short(p.name))}</span></div>`).join("");
  void box.offsetWidth; box.classList.add("in");
}
function koWatch(k) {
  const t0 = performance.now(), names = KO_STEPS.map((s) => s[1]);
  let real = null;                                // null = not known yet, false = simulate, true = host stages
  const tick = async () => {
    if (kick !== k || !k.going) return;
    if (real !== false) {
      try {
        const st = await api("/api/start/status");
        if (st && st.kind === "start" && st.stage) { real = true; const i = names.findIndex((n) => n.includes(st.stage)); if (i >= 0) koStep(k, i); }
        else if (real === null) real = false;
      } catch (e) { if (real === null) real = false; }
    }
    if (real === false) { const ms = performance.now() - t0; KO_SIM.forEach((at, i) => { if (ms >= at) koStep(k, i); }); }
    k.watch = setTimeout(tick, 400);
  };
  tick();
}
function kickGo(k) {
  if (k.going) return; k.going = true; k.step = -1;
  const el = $("#kickoff"); el.classList.add("ko-go"); $("#ko-note").textContent = "";
  koStep(k, 0); koWatch(k); koLoop(k);
  k.lus = lusStart(k, k.comp || "");                       // E437 开赛阵容动画：等原生比赛加载的这段时间放首发介绍
  k.guard = setTimeout(() => matchFailed(k, "开赛超时，请重试"), 240000);
  const h = host();
  if (h && h.startMatch) { try { h.startMatch(); } catch (e) { matchFailed(k, e.message); } }
  else k.fake = setTimeout(() => window.MlLeague.matchReady(), 21000);   // 预览：约 21 s 后当作原生赛前画面已出现
}
function koFinish(k) {                               // the native pre-match screen is up: finish the dive, flash, hand over
  if (!k || kick !== k || k.finishing) return;
  clearTimeout(k.readyCap);
  const el = $("#kickoff");
  koStep(k, KO_STEPS.length - 1); k.finishing = true;
  const line = $("#ko-line"); if (line) line.style.transform = "scaleX(1)";
  el.classList.add("finish");
  const close = () => { kickClose(k); const h = host(); if (h && h.introDone) { try { h.introDone(); } catch (e) { /* 旧宿主没有这个接口：它在 ready 时已自己收起 */ } } };
  if (k.earth && k.earth.suspend) k.earth.suspend(false);    // 阵容动画期间地球停画（91-lineup-show lusEarth），俯冲前恢复
  if (k.earth && !REDUCED) { k.earth.approach(1, 1100).then(() => setTimeout(close, 300)); } else close();
}
// 开赛就绪后右下角的“跳过”（见 matchReady）：点一下就不等动画放完，直接完成俯冲、白闪、交回原生画面。
function koGoButton(k) {
  if (!k || kick !== k || k.finishing) return;
  const el = $("#kickoff"); if (!el || $(".lus-go", el)) return;
  const b = document.createElement("button"); b.type = "button"; b.className = "lus-go";
  b.setAttribute("aria-label", "跳过");
  b.innerHTML = `<span class="chev"><i></i><i></i><i></i></span>`;   // 2026-11-29 用户“做一个透明圆圈图形”“不要有文字 就图形就好了”：半透明圆圈＋箭头
  b.addEventListener("click", (e) => { e.stopPropagation(); if (kick !== k || k.finishing) return; sound("page"); b.classList.remove("in"); koFinish(k); });
  lusGoTint(b, $$(".lus", el).pop());
  el.appendChild(b); void b.offsetWidth; b.classList.add("in");
}
// 跳过牌的字色 / 竖条跟着当前这队走（阵容动画每换一队，lusPlay 也调一次）
function lusGoTint(b, lus) {
  if (!b || !lus) return;
  b.style.setProperty("--gc2", lus.style.getPropertyValue("--c2") || "#14161c");
  b.style.setProperty("--gacc", lus.style.getPropertyValue("--acc") || "#e3263b");
}
function matchFailed(k, msg) {
  if (!k || kick !== k || !k.going) return;
  clearTimeout(k.guard); clearTimeout(k.fake); clearTimeout(k.watch); clearTimeout(k.readyCap); cancelAnimationFrame(k.raf); k.going = false; k.finishing = false;
  const el = $("#kickoff"); el.classList.remove("ko-go", "black", "loading", "finish");
  const cap = $("#ko-cap"); if (cap) cap.innerHTML = "";
  const line = $("#ko-line"); if (line) line.style.transform = "scaleX(0)";
  const box = $("#ko-xi"); if (box) { box.classList.remove("in"); box.innerHTML = ""; }
  if (k.lus) { k.lus.stop(); k.lus = null; }
  $("#ko-note").textContent = msg || "";
  if (k.earth) { if (k.earth.suspend) k.earth.suspend(false); k.earth.undive(REDUCED ? 1 : 700); }
}
function kickClose(k = kick) {
  if (!k || kick !== k) return; kick = null;
  clearTimeout(k.guard); clearTimeout(k.fake); clearTimeout(k.watch); clearTimeout(k.readyCap); cancelAnimationFrame(k.raf);
  if (k.lus) { k.lus.timers.forEach(clearTimeout); lusMusicOff(k.lus); k.lus = null; }   // 出场音乐随交回原生画面淡出
  const el = $("#kickoff"); el.classList.remove("on");
  setTimeout(() => { if (k.earth) k.earth.dispose(); if (!kick) { el.hidden = true; el.innerHTML = ""; el.className = "kickoff"; } }, REDUCED ? 0 : 260);
}
window.MlLeague = {
  simDone,
  // E437：原生赛前画面已出（2026-11-29 用户“做成右上角可以跳过 然后自动识别到了可以开赛界面而且阵容动画播完了就自动关闭吧”）：
  // 阵容动画放完了就直接切走；没放完就等它放完（不再有 14.5 s 截断，动画不会被开赛打断），这期间右下角给“跳过”。
  // 宿主保底见 MlLeaguePanel.READY_GRACE_MS（按整段动画时长留足）。
  matchReady() { const k = kick; if (!k || !k.going || k.ready) return; k.ready = true; clearTimeout(k.guard); clearTimeout(k.watch);
    if (!k.lus || k.lus.done) { koFinish(k); return; }
    koStep(k, KO_STEPS.length - 1); koGoButton(k);
    k.lus.onDone = () => koFinish(k); },
  matchFailed(msg) { matchFailed(kick, msg); },
  refresh() { return refresh(true); },
  // 性能（2026-11-14）：宿主把面板藏起来（开赛后整场比赛都是藏着的）时调用 setHidden(true)：停掉定时刷新、暂停所有 CSS 动画；再显示时恢复并刷新一次
  setHidden(h) {
    hostHidden = !!h;
    // 2026-12-06 玩家：“它会自动弹到这个界面，然后再点强行比赛确实可以玩，但是那个音乐一直会在”——游戏不在 AI Division 页时宿主先把面板收起让玩家去找页面，
    // 出场音乐（循环播放）却还在后台响，玩家在原生界面里一直听得到。面板一收起就淡出；动画本身照旧，再显示时不重新放音乐。
    if (hostHidden && kick && kick.lus) lusMusicOff(kick.lus, 300);
    document.documentElement.classList.toggle("host-hidden", hostHidden);
    if (!hostHidden && screen === "game") refresh();
  },
  // 比赛结算后回到 AI Division：宿主把面板拉回来并调用这里（round = 刚踢的轮次），直接显示这场的战报。
  async postMatch(round) {
    if (kick) kickClose(kick);
    document.querySelectorAll(".intro").forEach((el) => el.remove());   // 赛后直接回经营界面，不放开场动画、不经过主菜单
    screen = "game";
    await refresh(true);
    if (!S || !S.career) return;
    if (CUP && round >= 3000) { cur = { sec: "season", tab: 0 }; openSec("season", 0, { silent: true }); return; }   // E408：踢完选秀杯赛（3000+序号）回杯赛概览
    if (round >= 1000) {                                                // E336 批次 2：踢完的是欧战比赛（宿主给 1000+序号）：回欧战页，不开联赛战报
      await loadCal(); topSync(); euSel = null; euMode = null;
      await openEuroReport(null); mdAfter();                                       // E341：回到主页并打开这场欧战的战报（和联赛一样）
      return;
    }
    const f = lastMine();
    if (f && (!round || f.round === round)) openReport(f.id).then(mdAfter);
  },
};

/* ================= E437 开赛阵容动画（卡牌式首发出场） ================= */
// 2026-11-28 用户：“参照这个网站做一套适配我们73efootball的英超阵容动画吧 在大师联赛啊选秀杯赛这种的html层就好了”，
// 看过第一版后：“我就要网站上那种效果”“而且可以用全身照啊”。按卡牌式首发出场的编排做（素材/字体/配色是我们自己的，不放联赛官方标识）：
//   开场（队名条＋描边队名缩写墙＋闪电＋队徽）→ 浅色阵型板亮号码牌 → 门将 / 后卫 / 中场 / 前锋逐线翻卡（全身照冲出卡框、大号码、名字、
//   右侧队色面板竖排线名；全队能力最高的一张是闪卡）→ 卡片飞回站位变小卡 → 完整首发＋右侧替补名单，停住直到原生赛前画面出现。
// 大师联赛、欧战、选秀杯赛都走 kickoff() → kickGo()，三处共用。全身照＝卡面的球员透明层 /img/card/<pid>.cut.png（card_art part "cut"）；
// 取不到或那张卡的“球员层”自带整块背景（部分特殊卡）就退回头像。颜色由 JS 算好放进 CSS 变量（旧 WebView 不认 color-mix）。
// 2026-11-29 用户：“开场那个地球画面不是有一个主场一个客场的吗 然后我们做一个动画衔接 那个主场队徽和客场队徽 进入一个动画 然后先是左侧那个主场球队的
// 阵容动画 然后再是客场的阵容动画”。顺序：地球画面上的两枚队徽飞到中间对峙（主队色左半 / 客队色右半＋VS）→ 主队整套 → 客队整套 → 停在客队完整首发。
// 原生加载约 20 s，时长见 LUS_T；宿主收到“原生赛前画面已出”后再最多等 16 s 让动画放完（MlLeaguePanel.ready / introDone）。
const LUS_LINES = [["GK", "门将", "Goalkeeper"], ["DF", "后卫", "Defence"], ["MF", "中场", "Midfield"], ["FW", "前锋", "Attack"]];
// 2026-11-29 按出场视频重排：开场 2.3 s → 号码牌按线亮起（门将→后卫→中场→前锋，每线错开 0.24 s，用户“所有按线出现的 不是一个一个出现的”）→ 四条线逐线翻卡（一线 1.8 s＋0.28 s×人数，用户“四条线 每条线一起”）→ 收缩转场 0.65 s → 替补定格 1.3 s；队徽衔接 1.6 s。
// 单队约 15.5 s、两队约 33 s；原生约 20 s 就绪，页面在就绪后最多再等 14.5 s、宿主 16 s（90-kickoff / MlLeaguePanel.READY_GRACE_MS）。
const LUS_T = { vs: 1600, intro: 2300, board: () => 450 + LUS_LINES.length * 240, line: (n) => 1800 + n * 280, collapse: 650, hold: 1300 };
const lusHex = (c) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(c || "").trim()); const n = parseInt(m ? m[1] : "3a3d45", 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const lusMix = (c, to, a) => { const x = lusHex(c), y = lusHex(to); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * a).toString(16).padStart(2, "0")).join(""); };
const lusLum = (c) => { const [r, g, b] = lusHex(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
// 深色模式（2026-11-29 用户“红蓝这种颜色也太亮了 有什么办法适配一下深色模式吗”）：队色先降 25% 饱和度，再朝界面底色 #101014 压 38%，
// 浅色队（白/黄）先压暗一半；仍认得出是哪队的颜色，但不刺眼。点缀色不压（号码牌 / 能力值仍要醒目）。
const lusDesat = (c, a) => { const l = Math.round(lusLum(c) * 255), g = "#" + [l, l, l].map((v) => v.toString(16).padStart(2, "0")).join(""); return lusMix(c, g, a); };
function lusPal(tid) {
  // 2026-11-29 用户“这个色彩的饱和度有点低是咋回事呢”：去饱和 25%→8%、朝底色压暗 38%→20%，队色更鲜，深色主题下仍不刺眼。
  const c0 = tcolor(tid), c1 = lusMix(lusDesat(lusLum(c0) > 0.62 ? lusMix(c0, "#000000", 0.5) : c0, 0.08), "#101014", 0.2), base = c1;
  const ink = T(tid).ink, acc = ink && !/^#?f{6}$/i.test(ink) && lusLum(ink) > 0.35 ? ink : lusMix(base, "#ffffff", 0.7);
  return { base, deep: lusMix(base, "#06070c", 0.55), glow: lusMix(base, "#ffffff", 0.18), acc };
}
function lusSplit(n) {                                      // 拉丁名：名在上（小）姓在下（大）；中文名整名放大
  const s = String(n || "").trim(), w = s.split(/\s+/);
  return w.length > 1 && /^[\x00-ɏ\s.'-]+$/.test(s) ? [w.slice(0, -1).join(" "), w[w.length - 1]] : ["", s];
}
// 球员图：只用这张卡自己的素材（2026-11-29 用户“不能用其他球员卡啊”“这些都可以放上去啊”）。结果 { src, mode } 按 pid 缓存：
//   mode "cut"   球员透明层 <card>_l（含拼贴 / 半身带背景的特殊卡，如 Raya、Rice：不透明面积 ≤80% 都当全身照放，冲出卡顶）
//   null         球员层是整幅海报（>80%，如 Saka），或 Trending 卡（0300/0301）根本没有球员层（手机全部资源包已核：只有 f01 整卡照片＋缩略图＋头像）：
//                退回 128px 头像。（曾试过拿 Trending 卡面照片当“照片卡”，用户看后要求改回头像。）
const lusCutCache = {};
function lusCut(pid) {
  if (lusCutCache[pid]) return lusCutCache[pid];
  const url = `/img/card/${encodeURIComponent(pid)}.cut.png`;
  return lusCutCache[pid] = new Promise((res) => {
    const img = new Image(); let done = false; const end = (v) => { if (!done) { done = true; res(v); } };
    // 2026-11-29 用户看了照片卡（Trending 卡用本卡照片）显示成空卡后：“还不就改回小头像得了吧”——没有球员层 / 整幅海报的一律回头像，不再走照片卡。
    img.onload = () => {
      try {
        // 实测（E437）：干净全身抠图不透明面积约 20～28%；拼贴 / 半身带背景 54～66%（Raya、Rice，用户要放：标 wide，左右裁到卡宽）；整幅海报约 93%（回头像）。
        const c = document.createElement("canvas"), w = c.width = 46, h = c.height = 64, g = c.getContext("2d");
        g.drawImage(img, 0, 0, w, h); const px = g.getImageData(0, 0, w, h).data; let n = 0;
        for (let i = 3; i < px.length; i += 4) if (px[i] > 128) n++;
        const a = n / (w * h);
        end(a <= 0.8 ? { src: url, mode: "cut", wide: a > 0.45 } : null);
      } catch (e) { end({ src: url, mode: "cut" }); }
    };
    img.onerror = () => end(null);
    setTimeout(() => end(null), 6000);
    // 2026-11-29 用户“动画会卡在（队徽对峙）一秒多”“整个动画给人一种掉帧感”：以前 22 张全身层 PNG 都在主线程 drawImage 解码（对峙画面正在播），
    // 有 createImageBitmap 时改为后台线程解码并直接缩到 46×64，主线程只读这 46×64 个像素；旧 WebView 没有就照旧。
    if (window.createImageBitmap && window.fetch) {
      fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(new Error("no cut")))).then((b) => createImageBitmap(b, { resizeWidth: 46, resizeHeight: 64, resizeQuality: "low" }))
        .then((bm) => {
          const c = document.createElement("canvas"), w = c.width = 46, h = c.height = 64, g = c.getContext("2d");
          g.drawImage(bm, 0, 0, w, h); if (bm.close) bm.close(); const px = g.getImageData(0, 0, w, h).data; let n = 0;
          for (let i = 3; i < px.length; i += 4) if (px[i] > 128) n++;
          const a = n / (w * h);
          end(a <= 0.8 ? { src: url, mode: "cut", wide: a > 0.45 } : null);
        }, (e) => { if (e && e.message === "no cut") end(null); else img.src = url; });
    } else img.src = url;
  });
}
// 一队的数据。我方用存档阵型和教练；对手没有存档阵型，按登记位置分线（同阵容页的退路）。首发不足 7 人（读不到阵容）就抛错，这一队跳过。
async function lusData(tid) {
  const mine = tid === me();
  // 2026-11-29 用户（选秀杯赛）“显示的阵容跟他实际上场的阵容是不一样的”：①我方强制重读（开赛前在阵容页 / 别处改过阵容时，页面缓存还是旧名单）；
  // ②首发以存档阵型的 11 个站位为准（同阵容页 viewLineup，也是开赛同步给游戏的那份），不再拿 /api/team 的 starter 标记去筛——两边对不上时
  // 以前会整套退回“按登记位置猜”，连人带阵型都和实际上场的不一样。
  // 2026-11-29 用户“对方球员阵型和球员和实际不一致…在动画里看的是首发但是实际上是替补”：对方也强制重读——页面缓存里的 /api/team 可能是别的轮次读的，
  // 那时 iml_tactics 不把它当本场对手（心情/抖动种子不同）选出别的阵型和首发；对方阵型改用 /api/team 带回的本场实际下发阵型（formation.spots），不再按登记位置猜。
  const [t, myFm, coach] = await Promise.all([team(tid, true), mine ? api("/api/formation").catch(() => null) : null, mine ? biz("coach").catch(() => null) : null]);
  const fm = mine ? myFm : t.formation;
  const bySlot = mine ? new Map(t.squad.map((p) => [p.slot, p])) : new Map(t.squad.map((p, i) => [i, p]));
  let starters = t.squad.filter((p) => p.starter).slice(0, 11), spots = [];
  if (fm && !fm.error && Array.isArray(fm.spots)) {
    spots = fmRepairSpots(fm).spots.map((s) => {
      const p = bySlot.get(s.slot);
      return p && (mine || s.pid == null || String(p.pid) === String(s.pid)) ? { p, ...fmPct(s), g: grp(s.role || "") } : null;
    }).filter(Boolean);
    spots.forEach((o) => { if (!o.g) o.g = grp(o.p.position); });
    if (spots.length >= 7) starters = spots.map((o) => o.p); else spots = [];
  }
  if (starters.length < 7) throw new Error("no lineup " + tid);
  if (spots.length !== starters.length)
    spots = layout(starters).map((o) => ({ p: o.p, ...fmPct({ x: 3 + (o.x - 7) / 79 * 40, y: 12 + (o.y - 16) / 68 * 80 }), g: grp(o.p.position) }));
  // 竖版（2026-11-28 用户：“你不能竖着吗”）：门将在最上、进攻往下，像面对面看球队：右路在画面左边；纵深拉满整块板（门将 19%，最前一线 87%）
  const ys = spots.map((o) => 100 - o.y), y0 = Math.min(...ys), y1 = Math.max(...ys);
  spots.forEach((o) => { o.left = 8 + (100 - o.x) * 0.84; o.top = 19 + ((100 - o.y) - y0) / Math.max(1, y1 - y0) * 68; });
  const top = spots.reduce((a, o) => (o.p.overall || 0) > (a.p.overall || 0) ? o : a, spots[0]); top.shiny = true;   // 闪卡：首发能力最高的一人
  // 国旗（2026-11-29 用户“球员展示的大卡和展示完转会的小卡能不能加上国旗啊”）：/api/nations/<卡号…> 取国家 id，旗图沿用选秀的 /reveal/flags/<id>.png
  // 全身层和国旗同时读（以前先等全身层最多 3.5 s 再等国旗最多 5 s）
  const [cuts, nat] = await Promise.all([
    Promise.all(spots.map((o) => Promise.race([lusCut(o.p.pid), new Promise((r) => setTimeout(() => r(null), 3500))]))),
    Promise.race([api(`/api/nations/${spots.map((o) => o.p.pid).join(",")}`).catch(() => null), new Promise((r) => setTimeout(() => r(null), 5000))])]);
  spots.forEach((o, i) => { const c = cuts[i]; o.cut = c && c.mode === "cut" ? c.src : null; o.wide = !!(c && c.wide); o.photo = null; });
  spots.forEach((o) => { const n = nat && !nat.error ? nat[String(o.p.pid)] : null; o.nat = typeof n === "number" && n > 0 ? n : null; });
  const xi = new Set(starters), bench = t.squad.filter((p) => !xi.has(p)).sort((a, b) => (a.shirt ?? 99) - (b.shirt ?? 99)).slice(0, 12);
  const cname = coach && !coach.demo && coach.name ? String(coach.name) : "";
  return { tid, spots, bench, coach: cname };
}
const lusFlag = (o, cls) => (o.nat ? `<img class="${cls}" src="/reveal/flags/${o.nat}.png" alt="" onerror="this.remove()">` : "");
const lusFig = (o, cls) => o.cut ? `<img class="${cls} cut" src="${o.cut}" alt="">`
  : o.photo ? `<i class="${cls} photo" style="background-image:url('${o.photo}')"></i>`
  : `<img class="${cls} face" src="/img/player/${encodeURIComponent(o.p.pid)}.png" alt="" onerror="this.remove()">`;
function lusCard(o, i, tid) {
  const p = o.p, [first, last] = lusSplit(p.name);
  return `<div class="lus-card g-${o.g}${o.shiny ? " shiny" : ""}${o.cut ? "" : " nocut"}${o.wide ? " wide" : ""}" style="--d:${i}" data-pid="${esc(p.pid)}">
    <div class="lus-cbg"><i class="lus-wm" style="background-image:url(/img/emblem/${tid}.png)"></i><em class="lus-num${lusNum(p).pos ? " pos" : ""}">${esc(lusNum(p).t)}</em><i class="lus-foil"></i></div>
    ${lusFig(o, "lus-fig")}${lusFlag(o, "lus-flag")}
    <div class="lus-nm">${first ? `<small>${esc(first)}</small>` : ""}<b>${esc(last)}</b></div>
    <span class="lus-pos">${esc(posLabel(p.position))}${p.overall ? ` <b>${p.overall}</b>` : ""}</span></div>`;
}
// 闪电条纹理（2026-11-29 用户“侧边的这些条条能不能做成这种闪电条啊 我们现在的线条太单调了”）：几道半透明锯齿闪电带＋一条细闪电线，
// 侧边面板 / 开场队色面板 / 队徽对峙两半共用。lusStart 把它放进 #kickoff 的 --bolt（平时）和 --bolt-hi（闪一下时的亮版）。
const lusBoltSvg = (k) => `url("data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 600' preserveAspectRatio='xMidYMid slice'><g fill='#fff'>"
  + [[.09, "330,0 430,0 330,230 395,218 210,600 105,600 245,330 180,342"], [.06, "520,0 580,0 505,190 545,184 410,470 370,470 450,265 410,272"],
    [.07, "120,0 190,0 115,170 160,162 20,430 0,430 0,330 60,215 25,222"], [.05, "600,330 600,420 545,600 470,600"]]
    .map(([o, p]) => `<polygon fill-opacity='${(o * k).toFixed(3)}' points='${p}'/>`).join("")
  + `</g><polyline points='395,0 300,215 360,205 175,600' fill='none' stroke='#fff' stroke-opacity='${Math.min(1, .16 * k).toFixed(3)}' stroke-width='2'/></svg>`)}")`;
const LUS_BOLT = lusBoltSvg(1.45), LUS_BOLT_HI = lusBoltSvg(3.6);
// 银卡的钻石切面（2026-11-29 用户“这个银卡没有那种钻石的感觉啊 也没有镭射 太亮了太银了”）：抖动网格切成三角，每块随机亮 / 暗一点，固定种子保证每次一样
const LUS_FACET = (() => {
  let seed = 7; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const C = 6, R = 8, pt = [];
  for (let r = 0; r <= R; r++) for (let c = 0; c <= C; c++) pt.push([c / C * 100 + (c % C ? (rnd() - 0.5) * 12 : 0), r / R * 100 + (r % R ? (rnd() - 0.5) * 9 : 0)]);
  const P = (c, r) => pt[r * (C + 1) + c].map((v) => v.toFixed(1)).join(","), tri = [];
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const d = rnd() < 0.5, q = [[P(c, r), P(c + 1, r), d ? P(c + 1, r + 1) : P(c, r + 1)], [d ? P(c, r) : P(c + 1, r), P(c + 1, r + 1), P(c, r + 1)]];
    q.forEach((t) => { const v = rnd(); tri.push(`<polygon points='${t.join(" ")}' fill='${v < 0.5 ? "#000" : "#fff"}' fill-opacity='${(0.03 + Math.abs(v - 0.5) * 0.32).toFixed(3)}'/>`); });
  }
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'>${tri.join("")}</svg>`)}")`;
})();
// 队徽对峙的分界闪电（x%, y%）：两半的切边和中间那道白色闪电用同一组点
const LUS_EDGE = [[56, 0], [48, 30], [52.5, 34], [45.5, 62], [50, 66], [42, 100]];
// 队徽衔接：地球画面上两枚队徽（.ko2-teams 里先主后客）从原位飞到两侧放大，主/客队色半屏从两边切进来，中间劈下一道闪电，白光炸开后砸出 VS。
// 2026-11-29 用户“这个界面也太Low了”：加闪电分界、金属 VS、描边队名缩写水印、队徽光盘＋虚线环、赛事名、暗角、扫光与震屏。
function lusVersus(host, tids, ctl, comp) {
  const src = $$(".ko2-teams .kt .cw", host).map((c) => c.getBoundingClientRect());
  const [h, a] = tids, ph = lusPal(h), pa = lusPal(a), edge = LUS_EDGE.map(([x, y]) => `${x}% ${y}%`).join(", ");
  const clipH = `polygon(0 0, ${edge}, 0 100%)`, clipA = `polygon(${edge}, 100% 100%, 100% 0)`;
  const half = (cls, p, clip, t) => `<div class="${cls}" style="--c1:${p.base};--c2:${p.deep};--c3:${p.glow};-webkit-clip-path:${clip};clip-path:${clip}"><em class="lus-vcode">${esc(tcode(t))}</em></div>`;
  const pts = LUS_EDGE.map((q) => q.join(",")).join(" ");
  const el = document.createElement("div"); el.className = "lus-vs";
  el.innerHTML = half("lus-vh", ph, clipH, h) + half("lus-va", pa, clipA, a)
    + `<svg class="lus-vbolt" viewBox="0 0 100 100" preserveAspectRatio="none"><polyline class="glow" points="${pts}"/><polyline points="${pts}"/></svg>`
    + `<i class="lus-vburst"></i><b class="lus-vsx">VS</b>${comp ? `<div class="lus-vtop">${esc(comp)}</div>` : ""}`
    + tids.map((t, i) => `<div class="lus-vc s${i}"><i class="lus-vring"></i>${crest(t, "lus-vcr")}<span class="lus-vn"><b>${esc(tname(t))}</b><small>${i ? "AWAY · 客场" : "HOME · 主场"}</small></span></div>`).join("");
  host.insertBefore(el, $(".ko2-black", host) || null); ctl.els.push(el);
  const W = innerWidth, H = innerHeight, size = Math.min(H * 0.36, W * 0.2), box = (v, s) => { v.style.left = s.left + "px"; v.style.top = s.top + "px"; v.style.width = s.width + "px"; v.style.height = s.height + "px"; };
  const vcs = $$(".lus-vc", el);
  // 2026-11-29 用户“容易闪烁”“只有一个队徽，而且很小”：以前先摆在地球画面的位置、再改 left/top/width/height 走 CSS transition，
  // 旧 WebView 掉帧时会停在半路（队徽偏小、偏中间）甚至没画出来。改成 FLIP：直接摆到终点，只用 transform 从起点飞过去；动画不跑也停在正确位置。
  vcs.forEach((v, i) => {
    const to = { left: W * (i ? .76 : .24) - size / 2, top: H * .42 - size / 2, width: size, height: size }, r = src[i];
    const from = r && r.width ? r : { left: W * (i ? .7 : .3) - 20, top: H * .5 - 20, width: 40, height: 40 };
    box(v, to);
    if (v.animate && !REDUCED) v.animate([{ transform: `translate(${(from.left - to.left).toFixed(1)}px, ${(from.top - to.top).toFixed(1)}px) scale(${(from.width / size).toFixed(3)})` }, { transform: "none" }],
      { duration: 700, easing: "cubic-bezier(.3, .9, .25, 1)" });
  });
  void el.offsetWidth; el.classList.add("lus-vgo");   // 2026-11-29：原来叫 "go"，和顶栏“下一场”按钮的 .go（带 12px 斜切 clip-path）撞名，左上角被切掉一块
  return el;
}
// 号码牌上的字：有球衣号就用号码；没有（对手球员常没登记号码）就放位置缩写，免得出现空白卡。
// 2026-11-29 用户“‘中锋’‘左边锋’的字体太丑了”：大号描边字配中文会一字一行地竖着叠、笔画发虚；没有号码时改放位置缩写（CF / LWF），和号码同一套数字字体。
const lusNum = (p) => (p.shirt != null && p.shirt !== "" ? { t: String(p.shirt), pos: false } : { t: String(p.position || ""), pos: true });
// 一队的整套（2026-11-29 按用户给的出场视频重排）：
//   开场：左边队徽水印＋主教练；右边圆角队色面板，一列描边缩写从上排到下、中间一个实心，中间的向右滑出、全名从队徽旁滑进来
//   → 阵型板：号码牌从门将到前锋依次亮起；侧边面板很窄（只放竖排位置名），半个队徽骑在面板内侧
//   → 逐线展示：门将、后卫、中场、前锋，每条线的卡一起从各自站位边翻面边放大、并排展示、再一起缩回，站位变成带照片的小卡
//   → 定格：侧边面板展开显示替补。插到最上层（盖住上一段），返回这一队到定格结束的毫秒数。
function lusPlay(k, ctl, d, comp, at) {
  const host = $("#kickoff"), P = lusPal(d.tid), home = d.tid === k.home;
  const code = tcode(d.tid), name = tname(d.tid);
  const order = [];
  LUS_LINES.forEach(([g]) => d.spots.filter((o) => o.g === g).sort((a, b) => a.left - b.left).forEach((o) => order.push(o)));
  d.spots.forEach((o) => { if (order.indexOf(o) < 0) order.push(o); });      // 分不出线的放最后
  order.forEach((o, i) => { o.n = i; const li = LUS_LINES.findIndex((l) => l[0] === o.g); o.li = li < 0 ? LUS_LINES.length : li; });   // li：第几条线（号码牌按线一起亮）
  const el = document.createElement("div");
  el.className = home ? "lus side-l" : "lus"; el.style.cssText = `--c1:${P.base};--c2:${P.deep};--c3:${P.glow};--acc:${P.acc}`;   // 主场面板在左
  const rows = [0, 1, 2, 3, 4, 5, 6].map((i) => `<span${i === 3 ? ' class="mid"' : ""} style="--r:${i}">${esc(code)}</span>`).join("");
  // 2026-11-29 用户“球队的这个小字能不能去掉啊 然后 我的教练这个也去掉”：开场只留队名，不再显示“HOME · 主场 · 赛事”小字和主教练牌
  el.innerHTML = `<div class="lus-intro">
      <div class="lus-ileft">${crest(d.tid, "lus-icrest")}</div>
      <div class="lus-iright"><div class="lus-col">${rows}</div>
        <div class="lus-iname"><b>${esc(name)}</b></div></div>
      ${crest(d.tid, "lus-ipc")}
    </div>
    <div class="lus-stage">
      <div class="lus-pitch">${lusPitchSvg()}
        ${order.map((o) => { const nm = lusNum(o.p); return `<div class="lus-tk g-${o.g}${o.shiny ? " shiny" : ""}${o.wide ? " wide" : ""}" style="left:${o.left.toFixed(1)}%;top:${o.top.toFixed(1)}%;--d:${o.n};--li:${o.li};z-index:${100 + Math.round(o.top)}" data-pid="${esc(o.p.pid)}">
          <div class="lus-tn"><b${nm.pos ? ' class="pos"' : ""}>${esc(nm.t)}</b></div><div class="lus-tm">${lusFig(o, "lus-tfig")}</div>${lusFlag(o, "lus-tfl")}<span>${esc(short(o.p.name))}</span></div>`; }).join("")}
      </div>
      <div class="lus-side"><div class="lus-sbg"></div>${crest(d.tid, "lus-sc")}
        <div class="lus-vlab"></div>
        <div class="lus-subs"><h4>Substitutes <small>替补</small></h4><ol>${d.bench.map((p, i) => { const [f, l] = lusSplit(p.name); return `<li style="--d:${i}"><em>${esc(p.shirt ?? "")}</em><span>${f ? `${esc(f.split(" ")[0])} ` : ""}<b>${esc(l)}</b></span></li>`; }).join("")}</ol></div>
      </div>
    </div>`;
  host.insertBefore(el, $(".ko2-black", host) || null);
  lusGoTint($(".lus-go", host), el);                        // 开赛就绪后的跳过牌换成这一队的颜色
  const prev = ctl.els.slice(); ctl.els.push(el);
  setTimeout(() => prev.forEach((x) => { if (x.isConnected) x.remove(); ctl.els = ctl.els.filter((y) => y !== x); }), 700);   // 新一段开场盖满后撤掉上一段
  lusFitBoard(el, d.spots);                                 // 小卡大小按阵型算到互不遮挡（旧 lusSpread 只推开不缩放，留作参考）
  host.classList.add("lus-on", "lus-intro"); void el.offsetWidth; el.classList.add("s-intro");
  setTimeout(() => { if (k.lus === ctl && !ctl.stopped) lusEarth(k, true); }, 700);   // 开场面板盖满后地球停画（单队、没有队徽对峙时）
  if (REDUCED) { host.classList.remove("lus-intro"); el.classList.add("s-board", "s-full"); $$(".lus-tk", el).forEach((t) => t.classList.add("lit")); return 1500; }
  const vlab = $(".lus-vlab", el);
  let t = LUS_T.intro;
  // 2026-11-29 用户“这个界面到球场界面能不能 直接进行一个向边边的收缩啊 而不是直接跳转界面”：队色面板收缩成侧边窄条，队徽跟到侧边位置，再淡入球场
  at(t, () => { el.classList.add("s-collapse"); lusCollapse(el, LUS_T.collapse); });
  t += LUS_T.collapse;
  at(t, () => { el.classList.add("s-board"); host.classList.remove("lus-intro"); sound("page"); });
  at(t + 600, () => el.classList.remove("s-intro"));          // 球场盖满后再撤开场层
  t += LUS_T.board(order.length);
  at(t, () => el.classList.add("s-show"));
  // 2026-11-29 用户“要的是 四条线 每条线一起啊 门将后卫中场前锋”：一条线的卡一起翻面放大、并排展示、一起缩回
  const lines = LUS_LINES.map((ln) => [ln, order.filter((o) => o.g === ln[0])]);
  const rest = order.filter((o) => !LUS_LINES.some((ln) => ln[0] === o.g));
  if (rest.length) lines.push([["", "", ""], rest]);
  lines.forEach(([ln, line]) => {
    if (!line.length) return;
    const dur = LUS_T.line(line.length);
    at(t, () => { vlab.innerHTML = `<span>${ln[2]}</span><b>${ln[1]}</b>`; vlab.classList.remove("in"); void vlab.offsetWidth; vlab.classList.add("in"); lusFlipLine(el, line, d.tid, dur); });
    t += dur;
  });
  at(t, () => { el.classList.remove("s-show"); vlab.classList.remove("in"); $$(".lus-tk", el).forEach((tk) => tk.classList.add("lit")); el.classList.add("s-full"); sound("page"); });
  return t + LUS_T.hold;
}
// 一条线一起展示：每张卡从自己站位的号码牌开始，边绕竖轴翻面边放大，并排排在场中（左右顺序同站位），停一会儿，再一起缩回各自站位；
// 落地后站位换成带照片的小卡。dur＝这条线总时长：放大 0.75 s（相邻卡错开 80 ms）、停留、缩回 0.6 s。
function lusFlipLine(el, line, tid, dur) {
  const pitch = $(".lus-pitch", el); if (!pitch) return;
  const PW = pitch.clientWidth, PH = pitch.clientHeight, n = line.length, gap = Math.max(10, PW * 0.02);
  // 2026-11-29 用户“两边的卡比中间的略微小一点突出位置感”：越靠两边越小（最外侧 90%），按中心缩放；中间的卡压在两边上面
  const mid = (n - 1) / 2, sc = (i) => (n > 1 ? 1 - 0.1 * Math.abs(i - mid) / mid : 1), S = line.reduce((a, _, i) => a + sc(i), 0);
  const cw = Math.min(PH * 0.72 / 1.38, (PW * 0.94 - gap * (n - 1)) / S), bh = cw * 1.38;   // 全身照冲出卡顶约 3 成，大卡别太高，头不出屏
  const pr = pitch.getBoundingClientRect(), ty = PH * 0.58, xs = [];
  line.reduce((cur, _, i) => { xs.push(cur + cw * sc(i) / 2); return cur + cw * sc(i) + gap; }, PW / 2 - (cw * S + gap * (n - 1)) / 2);
  const T = (x, y, s, a) => `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) perspective(1100px) rotateY(${a}deg) scale(${s.toFixed(3)})`;
  sound("cursor");
  line.forEach((o, i) => {
    const tk = $(`.lus-tk[data-pid="${o.p.pid}"]`, el), tn = tk && $(".lus-tn", tk); if (!tn) return;
    const r = tn.getBoundingClientRect(), sx = r.left + r.width / 2 - pr.left, sy = r.top + r.height / 2 - pr.top, s0 = r.height / bh, tx = xs[i], s1 = sc(i);
    const nm = lusNum(o.p), f = document.createElement("div");
    f.className = "lus-flip"; f.style.width = cw.toFixed(1) + "px"; f.style.height = bh.toFixed(1) + "px"; f.style.setProperty("--cw", cw.toFixed(1) + "px");
    f.style.setProperty("--fd", `${i * 80}ms`); f.style.transform = T(sx, sy, s0, 0); f.style.zIndex = 400 + Math.round(10 - Math.abs(i - mid) * 2);
    f.innerHTML = `<div class="lus-ff"><em${nm.pos ? ' class="pos"' : ""}>${esc(nm.t)}</em><span>${esc(short(o.p.name))}</span></div>${lusCard(o, 0, tid)}`;
    pitch.appendChild(f); tk.classList.add("cur");
    const land = () => { tk.classList.remove("cur"); tk.classList.add("lit"); if (f.isConnected) f.remove(); };
    if (!f.animate) { f.style.transform = T(tx, ty, s1, 180); setTimeout(land, dur - 60); return; }
    const total = dur - 60, grow = 750 / total, back = 1 - 600 / total;   // 2026-11-29 用户“卡片翻出来的动画太快了”：放大 0.42→0.75 s、缩回 0.45→0.6 s
    const a = f.animate([
      { transform: T(sx, sy, s0, 0), offset: 0, easing: "cubic-bezier(.25, .8, .25, 1)" },
      { transform: T(tx, ty, s1, 180), offset: grow },
      { transform: T(tx, ty, s1, 180), offset: back, easing: "cubic-bezier(.55, 0, .45, 1)" },
      { transform: T(sx, sy, s0, 180), offset: 1 }
    ], { duration: total - i * 80, delay: i * 80, fill: "both" });
    a.onfinish = land;
  });
}
// 出场音乐（2026-11-29 用户“开赛首发阵容介绍动画可以独立放音乐吗”；“可以分发啊 毕竟这只是一个mod”→随包带默认曲 app/music/lineup.mp3）：
// 先放玩家自己的 Android/data/<包名>/files/music/lineup.mp3（宿主 /user-music/lineup.mp3 路由；预览读 work/ml-league-ui/user-music/），
// 没有再放随包的 /music/lineup.mp3；都没有就静默跳过。动画停 / 交回原生画面时 0.8 s 淡出。游戏本身的声音这里管不到（同一路媒体音量）。
const LUS_VOL = 0.35;                                       // 2026-11-29 用户“音乐的音量太大了”：1 → 0.35（淡出从这个值往下降）
function lusMusicOn(ctl, srcs = ["/user-music/lineup.mp3", "/music/lineup.mp3"]) {
  if (!srcs.length || ctl.stopped) { ctl.music = null; return; }
  try {
    const a = new Audio(srcs[0]); a.loop = true; a.volume = LUS_VOL; a.preload = "auto"; let next = false;
    const fail = () => { if (next || ctl.music !== a) return; next = true; ctl.music = null; lusMusicOn(ctl, srcs.slice(1)); };   // 没有玩家文件 → 换随包默认曲
    a.addEventListener("error", fail);
    a.addEventListener("playing", () => { if (ctl.music === a) lusGameAudio(true); }, { once: true });   // 音乐真响起来才停游戏声音
    const p = a.play(); if (p && p.catch) p.catch(fail);
    ctl.music = a;
  } catch (e) { ctl.music = null; }
}
// 原生静音（2026-11-29 用户“我们试试原生静音能不能做吧”）：宿主 gameAudio(true/false) 暂停 / 恢复游戏的 CRI 声音输出；旧宿主没有这个接口就跳过。
function lusGameAudio(mute) { const h = host(); if (h && h.gameAudio) { try { h.gameAudio(!!mute); } catch (e) { /* 旧宿主 */ } } }
function lusMusicOff(ctl, ms = 800) {
  const a = ctl && ctl.music; if (!a) return; ctl.music = null;
  lusGameAudio(false);
  const v0 = a.volume, t0 = performance.now();
  const id = setInterval(() => { const f = Math.min(1, (performance.now() - t0) / ms); a.volume = Math.max(0, v0 * (1 - f));
    if (f >= 1) { clearInterval(id); a.pause(); a.removeAttribute("src"); a.load(); } }, 40);
}
// 帧数（2026-11-29 用户“帧数也不高”）：阵容动画盖满屏幕时，后面的 3D 地球还在每帧整屏 WebGL 渲染，和动画抢 GPU。盖住就停画并隐藏画布；
// 交回原生前的俯冲（koFinish）、取消（kickClose）、动画读不到数据退回时恢复。旧 kickoff3d 没有 suspend 就跳过。
function lusEarth(k, on) { if (k && k.earth && k.earth.suspend) { try { k.earth.suspend(on); } catch (e) { /* 地球不可用 */ } } }
// 入口：k＝开赛过场状态（kick，带 home/away），comp＝比赛标签。返回控制器 { stop(), done, onDone }：两队放完（或都读不到）时 done=true 并调 onDone。
// 两队都读不到时退回旧的底部头像条。
// 两队数据在地球画面（等玩家点开赛）时就开始读（90-kickoff kickoff → k.lusPre），不再等点了开赛才读：对峙画面不用等数据，
// 解码也不和对峙 / 主队动画、原生比赛加载抢主线程。
function lusPrefetch(k) {
  const order = [k.home, k.away].filter((t, i, a) => t != null && a.indexOf(t) === i);
  return order.map((tid) => lusData(tid).catch((e) => { console.warn("lineup show: team unavailable", tid, e); return null; }));
}
function lusStart(k, comp) {
  const ctl = { timers: [], els: [], done: false, onDone: null, stopped: false,
    stop() { this.stopped = true; lusEarth(k, false); lusMusicOff(this); this.timers.forEach(clearTimeout); this.timers = []; const h = $("#kickoff"); if (h) h.classList.remove("lus-on", "lus-intro");
      this.els.forEach((el) => { el.classList.add("bye"); setTimeout(() => el.remove(), 350); }); this.els = []; } };
  const live = () => kick === k && k.lus === ctl && !ctl.stopped && k.going;
  const at = (ms, fn) => ctl.timers.push(setTimeout(() => { if (live()) fn(); }, ms));
  const wait = (ms) => new Promise((r) => ctl.timers.push(setTimeout(r, ms)));
  const finish = () => { if (ctl.done) return; ctl.done = true; const f = ctl.onDone; ctl.onDone = null; if (f) f(); };
  const host = $("#kickoff"), order = [k.home, k.away].filter((t, i, a) => t != null && a.indexOf(t) === i), t0 = performance.now();
  if (!host || !order.length) { finish(); return ctl; }
  lusMusicOn(ctl);
  host.style.setProperty("--bolt", LUS_BOLT); host.style.setProperty("--bolt-hi", LUS_BOLT_HI); host.style.setProperty("--facet", LUS_FACET);
  if (order.length === 2 && !REDUCED) { host.classList.add("lus-on", "lus-intro"); lusVersus(host, order, ctl, comp); lusEarth(k, true); }
  const loads = (k.lusPre && k.lusPre.length === order.length) ? k.lusPre : lusPrefetch(k);
  (async () => {
    let shown = 0;
    for (let i = 0; i < order.length; i++) {
      const d = await loads[i]; if (!live()) return;
      if (!d) continue;
      if (!shown) { const left = LUS_T.vs - (performance.now() - t0); if (left > 0 && ctl.els.length) { await wait(left); if (!live()) return; } }
      const dur = lusPlay(k, ctl, d, comp, at); shown++;
      await wait(dur); if (!live()) return;
    }
    if (!shown) { lusEarth(k, false); lusMusicOff(ctl, 300); host.classList.remove("lus-on", "lus-intro"); ctl.els.forEach((el) => el.remove()); ctl.els = []; k.lus = null; if (k.step >= 1) koLineup(k); }
    finish();
  })();
  return ctl;
}
function lusFit(cards, n) {                                   // 卡宽按这一线的人数和可用宽高算（5 人的后卫线也放得下）；卡高 1.38 倍，全身照再冲出卡顶约 16%
  const w = cards.clientWidth || 600, h = cards.clientHeight || 260, gap = Math.max(8, w * 0.02);
  const cw = Math.max(64, Math.min(168, (w - gap * (n - 1)) / n * 0.95, h * 0.84 / 1.38));
  cards.style.setProperty("--cw", cw.toFixed(1) + "px"); cards.style.setProperty("--gap", gap.toFixed(1) + "px");
}
// 防重叠（2026-11-28 用户“球员名字会挡住别的卡面”）：按真实像素检查每两张小卡（卡宽 14.5vh、卡高 18vh，全身照冲出卡顶约 3 成），
// 有重叠就沿重叠较小的方向各推开一半，最多 40 轮；再夹回场地内（顶部留出冲出的头）。只动站位坐标，不改阵型数据。
function lusSpread(el, spots) {
  const pitch = $(".lus-pitch", el), W = pitch && pitch.clientWidth, H = pitch && pitch.clientHeight; if (!W || !H) return;
  const vh = innerHeight / 100, w = 14.5 * vh + 6, h = 18 * vh * 1.1;
  const pts = spots.map((o) => ({ o, x: o.left / 100 * W, y: o.top / 100 * H }));
  for (let it = 0; it < 40; it++) {
    let moved = false;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i], b = pts[j], dx = b.x - a.x, dy = b.y - a.y, ox = w - Math.abs(dx), oy = h - Math.abs(dy);
      if (ox <= 0.5 || oy <= 0.5) continue;
      moved = true;
      if (ox < oy) { const m = (dx >= 0 ? 1 : -1) * ox / 2; a.x -= m; b.x += m; }
      else { const m = (dy >= 0 ? 1 : -1) * oy / 2; a.y -= m; b.y += m; }
    }
    pts.forEach((q) => { q.x = Math.max(w / 2, Math.min(W - w / 2, q.x)); q.y = Math.max(h * 0.74, Math.min(H - h * 0.5, q.y)); });
    if (!moved) break;
  }
  pts.forEach((q) => {
    q.o.left = q.x / W * 100; q.o.top = q.y / H * 100;
    const tk = $(`.lus-tk[data-pid="${q.o.p.pid}"]`, el);
    if (tk) { tk.style.left = q.o.left.toFixed(2) + "%"; tk.style.top = q.o.top.toFixed(2) + "%"; tk.style.zIndex = 200 - Math.round(q.o.top); }
  });
}
// 站位小卡“恰到好处”的大小（2026-11-29 用户“下面的球员好像会被上面的卡挡住 能不能做成这种不会被挡住的恰到好处的大小 而且顺便把越下面的图片图层越高吧”）：
// 站位按阵型比例拉满整块场地，二分找出“任意两张卡（连同冲出卡顶约 3 成的人像）都不重叠”的最大卡高，写进 --mh；小卡的号码、名字、圆角都按 --mh 缩放。
// 横向按替补定格时（侧边面板展开、场地变窄）的宽度算，定格时也不挤；坐标存成场地宽高的百分比。图层：越往下越高（markup 里 z-index＝100＋top%）。
function lusFitBoard(el, spots) {
  const pitch = $(".lus-pitch", el), stage = $(".lus-stage", el), W = pitch && pitch.clientWidth, H = pitch && pitch.clientHeight;
  if (!W || !H || !spots.length) return;
  const vh = innerHeight / 100, Wf = Math.max(W * 0.6, W - Math.max(0, stage.clientWidth * 0.25 - 17 * vh));
    const GAP = 6, UP = 0.2, AR = 14.5 / 18;   // 2026-11-29 用户“还是溢出一点比较帅…向上溢出”：人像探出卡顶约两成，行距留出这部分
  // 2026-11-29 用户“这卡片也太小了吧”“你做成别人这种感觉很难吗”（参考：纽卡 / 阿森纳出场画面）：门将 / 后卫 / 中场 / 前锋固定 4 行等距；
  // 每行按左右顺序等距排开、整行居中（不用阵型真实坐标），卡全部同样大；人像收进卡里，头只探出卡顶约一成（UP），所以行距不用为人像多留空。
  const rowOf = (o) => { const r = LUS_LINES.findIndex((l) => l[0] === o.g); return r < 0 ? LUS_LINES.length - 1 : r; };
  const used = [...new Set(spots.map(rowOf))].sort((a, b) => a - b), nR = used.length;
  const rows = used.map((r) => spots.filter((o) => rowOf(o) === r).sort((a, b) => a.left - b.left));
  const place = (h) => {
    const w = h * AR, yt = h * (0.5 + UP) + GAP, yb = H - h / 2 - GAP, R = nR > 1 ? (yb - yt) / (nR - 1) : 0, at = new Map();
    rows.forEach((row, k) => {
      const n = row.length, step = n > 1 ? Math.min(w * 2.3, (Wf * 0.86 - w) / (n - 1)) : 0;
      row.forEach((o, i) => at.set(o, { x: Wf / 2 + (i - (n - 1) / 2) * step, y: nR > 1 ? yt + k * R : H / 2 }));
    });
    return spots.map((o) => at.get(o));
  };
  const ok = (h) => {
    const w = h * AR, p = place(h);
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++)
      if (Math.abs(p[i].x - p[j].x) < w + GAP && Math.abs(p[i].y - p[j].y) < h * (1 + UP) + GAP) return false;
    return true;
  };
  let lo = 9 * vh, hi = Math.min(24 * vh, H * 0.3), h = lo;
  if (ok(hi)) h = hi;
  else if (ok(lo)) { for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; } h = lo; }
  const pts = place(h);
  el.style.setProperty("--mh", h.toFixed(1) + "px");
  spots.forEach((o, i) => {
    o.left = pts[i].x / Wf * 100; o.top = pts[i].y / H * 100;
    const tk = $(`.lus-tk[data-pid="${o.p.pid}"]`, el);
    if (tk) { tk.style.left = o.left.toFixed(2) + "%"; tk.style.top = o.top.toFixed(2) + "%"; tk.style.zIndex = 100 + Math.round(o.top); }
  });
}
// 梯形球场（2026-11-29 用户“把后面这个球场做成这种梯形的 而且淡化球场线”；改 3D 倾斜后用户“球场背景有点低了 你看门将都到场外了”）：
// 不用 rotateX（透视距离按像素，屏幕越大场地越往下沉），直接在 0～100 坐标里画上窄下宽的平面梯形（顶边宽 72%），preserveAspectRatio=none 铺满场地。
// 底色浅渐变；边线 / 禁区 / 小禁区 / 点球点 / 禁区弧 / 中圈（中线在底边），线条很淡。
function lusPitchSvg() {
  // 2026-11-29 用户“球场不是到中线就没了的 是到中圈再前面一点的”：顶边在 12%（门将骑在顶边上），中线在 64% 配完整中圈，边线一直延伸到底、底部不封边。
  const VT = 12, VH = 64, TW = 0.7, P = (u, v) => { const k = TW + (1 - TW) * (v - VT) / (100 - VT); return `${(50 + (u - 50) * k).toFixed(2)},${v.toFixed(2)}`; };
  const poly = (pts) => pts.map(([u, v]) => P(u, v)).join(" ");
  const box = (u0, v0, u1, v1) => `<polygon points="${poly([[u0, v0], [u1, v0], [u1, v1], [u0, v1]])}"/>`;
  const arc = (cu, cv, ru, rv, a0, a1) => { const pts = []; for (let a = a0; a <= a1 + 0.1; a += 7.5) pts.push([cu + ru * Math.cos(a * Math.PI / 180), cv + rv * Math.sin(a * Math.PI / 180)]); return `<polyline points="${poly(pts)}"/>`; };
  return `<svg class="lus-psvg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="lusPf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#fff" stop-opacity=".02"/></linearGradient></defs>
    <polygon points="${poly([[2, VT], [98, VT], [98, 100], [2, 100]])}" fill="url(#lusPf)"/>
    <g class="ln"><polyline points="${poly([[2, 100], [2, VT], [98, VT], [98, 100]])}"/>${box(30, VT, 70, VT + 15)}${box(41, VT, 59, VT + 5.5)}${arc(50, VT + 10.5, 9, 7.5, 25, 155)}
      <polyline points="${poly([[2, VH], [98, VH]])}"/>${arc(50, VH, 11, 12, 0, 360)}</g>
    <circle cx="${P(50, VT + 10.5).split(",")[0]}" cy="${VT + 10.5}" r=".5" class="sp"/><circle cx="50" cy="${VH}" r=".5" class="sp"/></svg>`;
}
// 开场 → 球场的收缩转场：把开场队色面板钉在当前位置，动画到侧边窄条的位置 / 大小 / 圆角；面板边的队徽移到侧边半队徽的位置并缩放。
// 侧边面板提前就位（s-handoff：不再从屏幕外滑入），球场层淡入时正好盖在收缩完的面板上，看起来是同一块面板。
function lusCollapse(el, dur) {
  const ir = $(".lus-iright", el), side = $(".lus-side", el), ipc = $(".lus-intro .lus-ipc", el), sc = $(".lus-side .lus-sc", el);
  el.classList.add("s-handoff");
  if (!ir || !side || !ir.animate) return;
  const er = el.getBoundingClientRect(), a = ir.getBoundingClientRect(), b = side.getBoundingClientRect();
  const box = (r, rad) => ({ left: `${r.left - er.left}px`, top: `${r.top - er.top}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: rad });
  const r0 = getComputedStyle(ir).borderRadius, A = box(a, r0);
  Object.assign(ir.style, { position: "absolute", margin: "0", left: A.left, top: A.top, width: A.width, height: A.height, animation: "none", transform: "none", transformOrigin: "0 0" });
  const opt = { duration: dur, easing: "cubic-bezier(.65, 0, .25, 1)", fill: "forwards" };
  // 2026-11-29 用户“侧边栏的动画无论是主队还是客队都会出现这样的卡顿”：以前动画 left/top/width/height/圆角，每帧重排并重画整块面板
  // （两层闪电 SVG 底纹按面板大小重新栅格化），手机上一卡一卡。改成只动 transform（平移＋缩放到侧边窄条），全程合成线程。
  const sx = b.width / Math.max(1, a.width), sy = b.height / Math.max(1, a.height);
  ir.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${(b.left - a.left).toFixed(1)}px, ${(b.top - a.top).toFixed(1)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`, opacity: 1 }], opt);
  if (ipc && sc) {
    const c0 = ipc.getBoundingClientRect(), c1 = sc.getBoundingClientRect(), dx = c1.left + c1.width / 2 - (c0.left + c0.width / 2), dy = c1.top + c1.height / 2 - (c0.top + c0.height / 2);
    ipc.style.animation = "none"; ipc.style.opacity = "1"; ipc.style.transform = "translate(-50%, -50%)";
    ipc.animate([{ transform: "translate(-50%, -50%)" }, { transform: `translate(-50%, -50%) translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${(c1.width / Math.max(1, c0.width)).toFixed(3)})` }], opt);
  }
}
/* ================= 比赛日串联（E492，2026-12-24 用户“继续改比赛日流程”）=================
   只把原来的几步接起来，画面不换：
   1. 点“开始比赛”先查首发伤停 / 停赛——以前要等地球和进场动画放起来，宿主才以 blocked 拒绝开赛；现在当场给换人建议，一键换好就开赛；
   2. 赛后（亲自踢 / 模拟）打开的战报左下多一块“接下来”：排名变化、下一场、要不要轮换、继续。平时从赛程点开的战报没有这一块。 */
let mdPrev = null;                                 // 开赛 / 模拟前的联赛名次，赛后比较用
const mdSquad = () => (CUP ? "squad:0" : "squad:1");      // 杯赛生涯的“球队”第一个页签就是阵容
const mdMark = () => { const r = row(me()); mdPrev = !CUP && S && S.next && r ? { round: S.next.round, pos: r.position } : null; };

// true = 可以开赛；false = 已经弹窗或提示，等玩家处理（换好后由 again 重新开赛）
async function mdCheck(again) {
  const d = await luFresh();
  if (d && !d.demo && d.reason === "short-squad") { toast("23 人名单不足 11 人，先从预备队换入球员"); navLink(mdSquad()); return false; }
  if (!luOk(d)) return true;                       // 查不到就不挡，宿主自己还会再查一遍
  const bad = d.rotation.filter((r) => r.kind === "injured"); if (!bad.length) return true;
  const all = bad.every((r) => r.in), toSquad = (el, close) => { close(); sound("page"); navLink(mdSquad()); };
  const rows = bad.map((r) => `<div class="lu-r md-r" style="--k:var(--loss)"><div class="lu-w">${luPlayer(r.out)}<span class="lu-arrow">→</span>${r.in ? luPlayer(r.in) : `<span class="lu-none">没有合适的替补</span>`}</div></div>`).join("");
  mkDialog("首发里有人不能上场", `<div class="lu-box"><div class="lu-rot">${rows}</div></div>`, [{ label: "取消" }, { label: "去阵容页", pri: !all, fn: toSquad },
    ...(all ? [{ label: "换好并开赛", pri: true, fn: async () => {
      const ok = await luApply(d.current.map((s, i) => { const r = bad.find((x) => x.spot === i); return r ? r.in.slot : s; }));
      if (!ok) return false; again();
    } }] : [])], "fm lu md");
  return false;
}

async function mdAfter() {
  const card = $(".layer .v-report .rp-mid"); if (!card || CUP || !S || !S.career) return;
  const lu = await biz("lineup").catch(() => null); if (!card.isConnected || $(".md-next", card)) return;
  const r = row(me()), prev = mdPrev, m = lastMine(); mdPrev = null;
  const lines = [], eu = euroFirst() ? CAL.europe : null, n = S.next;
  if (prev && r && m && m.round === prev.round) {
    const up = prev.pos - r.position;
    lines.push(`<div><small>联赛排名</small><b class="num">${up ? `${prev.pos} → ` : ""}${r.position}</b>${up ? `<i style="color:var(--${up > 0 ? "win" : "loss"})">${up > 0 ? "▲" : "▼"}</i>` : ""}</div>`);
  }
  const nx = eu ? { opp: eu.opponent, home: eu.home, neutral: eu.neutral, d: parseD(eu.date) } : n ? { opp: n.home === me() ? n.away : n.home, home: n.home === me(), d: (dayInfo() || {}).nd } : null;
  if (nx) lines.push(`<div><small>下一场</small>${crest(nx.opp, "sm")}<b>${nx.neutral ? "中立场" : nx.home ? "主场" : "客场"}</b>${nx.d ? `<em>${nx.d.getMonth() + 1}/${nx.d.getDate()}</em>` : ""}</div>`);
  const rot = luOk(lu) ? lu.rotation.length : 0;
  const box = document.createElement("div"); box.className = "md-next";
  box.innerHTML = `${lines.length ? `<div class="md-l">${lines.join("")}</div>` : ""}<div class="md-b">${rot ? `<button class="btn" data-lu-assist="rot">轮换建议 <b class="lu-n">${rot}</b></button>` : ""}<button class="btn pri" data-mdgo>继续</button></div>`;
  card.appendChild(box); bindPage(box);
  $("[data-mdgo]", box).onclick = () => { sound("page"); closeLayer(); if (cur.sec !== "home" || cur.tab) openSec("home", 0, { silent: true, keepLayer: true }); };
}
/* ================= 存档 / 读档 / 导出导入（E367，2026-11-18 用户：“我现在想做一个存档系统”→“按你想的来吧 可以导出”） ================= */
// 宿主 iml_saves：5 个手动槽 + 自动存档（生涯有进度就写）+ 读档前备份（读错了可以读回来）。
// 导出 / 导入走 AndroidMlLeague.exportSave / importSave（系统文件选择器），结果回调 MlLeague.saveTransferDone。
const sv = { list: null, current: null, busy: false, confirm: null, error: "" };
const SV_LABEL = { auto: "自动存档", backup: "读档前备份" };
const SV_FAIL = {
  "no-season": "还没有进行中的生涯", "match-armed": "比赛已经准备开始，踢完这场再存 / 读档", "empty-slot": "这个存档位是空的",
  newer: "这个存档来自更新的游戏版本，请先更新游戏", "bad-file": "存档文件已损坏或不是大师联赛存档", "too-large": "存档文件太大",
  "migration-failed": "存档没能升级到当前版本，当前生涯没有改动", "bad-slot": "这个存档位不能这样操作", busy: "正在进入比赛，稍后再试",
  "no-ml-profile": "还没有大师联赛存档", "no-file": "没有收到文件", "unknown-action": "当前版本还不支持存档，请更新到最新版本",
};
const svErr = (r) => SV_FAIL[r && r.reason] || (r && /[一-龥]/.test(r.error || "") ? r.error : "") || "操作没有完成，请重试";
function svWhen(t) {
  if (!t) return "";
  const d = new Date(t * 1000), p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function svLine(m) {
  if (!m) return "";
  return [m.league_name, `第 ${m.season || 1} 季`, m.rounds ? `第 ${m.round} / ${m.rounds} 轮` : "", m.date || ""].filter(Boolean).map(esc).join(" · ");
}
function svClub(m) {
  const tid = m && m.team;
  return `<div class="sv-club"><span class="cw"><img src="/img/emblem/${tid}.png" alt="" onerror="this.parentNode.classList.add('fb')"><i>${esc(String((m && m.team_name) || "?").slice(0, 3))}</i></span>
    <div><b>${esc((m && m.team_name) || (tid ? tname(tid) : "—"))}</b><small>${svLine(m)}</small></div></div>`;
}
function svRecord(m) {
  if (!m || m.points == null) return "";
  return `<div class="sv-rec"><span><small>排名</small><b class="num">${m.rank || "—"}</b></span><span><small>积分</small><b class="num">${m.points}</b></span><span><small>战绩</small><b class="num">${m.won}-${m.drawn}-${m.lost}</b></span></div>`;
}
async function openSaves() {
  sound("page"); screen = "saves"; sv.confirm = null; sv.error = ""; sv.list = null;
  drawSaves();
  await svReload();
}
async function svReload() {
  const r = await post("/api/saves/list", {});
  if (screen !== "saves") return;
  if (!r || r.error) { sv.list = []; sv.error = svErr(r); } else { sv.list = r.slots || []; sv.current = r.current || null; sv.error = ""; }
  drawSaves();
}
function svCard(x) {
  const h = host(), manual = x.kind === "manual", cur = !!sv.current;
  const title = manual ? `存档 ${x.slot}` : SV_LABEL[x.slot] || x.slot;
  const acts = [];
  if (manual && cur) acts.push(`<button class="btn" data-sv="save" data-slot="${x.slot}">${x.empty ? "保存到这里" : "覆盖保存"}</button>`);
  if (!x.empty && !x.damaged) acts.push(`<button class="btn pri" data-sv="load" data-slot="${x.slot}">读取</button>`);
  if (!x.empty && !x.damaged && h && h.exportSave) acts.push(`<button class="btn" data-sv="export" data-slot="${x.slot}">导出</button>`);
  if (manual && h && h.importSave) acts.push(`<button class="btn" data-sv="import" data-slot="${x.slot}">导入</button>`);
  if (!x.empty && x.slot !== "backup") acts.push(`<button class="btn ghost" data-sv="delete" data-slot="${x.slot}">删除</button>`);
  const body = x.empty ? `<div class="sv-empty">${manual ? "空存档位" : x.slot === "auto" ? "生涯推进后会自动保存在这里" : "读档前会把当时的生涯备份在这里"}</div>`
    : x.damaged ? `<div class="sv-empty dn">存档文件已损坏（${esc(SV_FAIL[x.reason] || x.reason || "")}）</div>`
    : `${svClub(x.summary)}${svRecord(x.summary)}`;
  return `<div class="sv-card${x.empty ? " empty" : ""}${manual ? "" : " sys"}"><div class="sv-hd"><b>${esc(title)}</b><small>${esc(svWhen(x.time))}</small></div>${body}<div class="sv-acts">${acts.join("")}</div></div>`;
}
function svConfirmText(c) {
  const x = (sv.list || []).find((s) => s.slot === c.slot) || {}, name = x.kind === "manual" ? `存档 ${c.slot}` : SV_LABEL[c.slot] || c.slot;
  if (c.act === "save") return { t: `覆盖 ${name}？`, p: `${name}里原来的生涯会被当前生涯替换。`, ok: "覆盖保存" };
  if (c.act === "load") return { t: `读取 ${name}？`, p: `当前生涯会被替换成这个存档。读档前会自动把当前生涯存到“读档前备份”，读错了可以读回来。`, ok: "读取存档" };
  if (c.act === "delete") return { t: `删除 ${name}？`, p: "删除后不能恢复。", ok: "删除" };
  if (c.act === "import") return { t: `导入到 ${name}？`, p: x.empty ? "选择一个 .imlsave 存档文件，导入后在这里读取。" : `${name}里原来的存档会被导入的文件替换。`, ok: "选择文件" };
  return { t: "", p: "", ok: "确定" };
}
function drawSaves() {
  if (screen !== "saves") return;
  const L = sv.list;
  const c = sv.confirm, ct = c ? svConfirmText(c) : null;
  $("#app").innerHTML = `<div class="pick saves"><header><div class="mn-brand sm"><b>73</b><span>${WORDMARK}</span></div><b class="pk-t">存档</b><span>保存、读取、导出你的生涯</span><button class="btn" id="svback" data-sound="back">‹ 主菜单</button></header>
    <div class="sv-now">${sv.current ? `<small class="mn-cap">当前生涯</small>${svClub(sv.current)}` : `<small class="mn-cap">当前没有进行中的生涯</small>`}</div>
    <div class="sv-grid scroll">${L === null ? `<div class="loading-screen">正在读取存档…</div>` : L.length ? L.map(svCard).join("") : ""}</div>
    <footer>${sv.error ? `<span class="dn">${esc(sv.error)}</span>` : `<span class="pk-hint">${sv.busy ? "正在处理…" : "读档、覆盖前都会再确认一次"}</span>`}</footer>
    ${ct ? `<div class="mn-modal"><div class="mn-dlg"><b>${esc(ct.t)}</b><p>${esc(ct.p)}</p>
      <div class="mn-acts"><button class="btn" data-svc="no" data-sound="back">取消</button><button class="btn pri" data-svc="yes" data-sound="ok">${esc(ct.ok)}</button></div></div></div>` : ""}
  </div>`;
  $("#svback").onclick = toMenu;
  $$("[data-sv]").forEach((b) => b.onclick = () => svAsk(b.dataset.sv, b.dataset.slot));
  $$("[data-svc]").forEach((b) => b.onclick = () => { const cc = sv.confirm; sv.confirm = null; if (b.dataset.svc === "yes" && cc) return svDo(cc.act, cc.slot); sound("back"); drawSaves(); });
}
function svAsk(act, slot) {
  if (sv.busy) return;
  const x = (sv.list || []).find((s) => s.slot === slot) || {};
  if (act === "export" || (act === "save" && x.empty)) return svDo(act, slot);
  sound("open"); sv.confirm = { act, slot }; drawSaves();
}
async function svDo(act, slot) {
  if (sv.busy) return;
  const h = host();
  if (act === "export" || act === "import") {
    const fn = act === "export" ? h && h.exportSave : h && h.importSave;
    if (!fn) { toast("（预览）导出 / 导入由游戏里的系统文件选择器完成"); return drawSaves(); }
    sv.busy = true; drawSaves();
    let started = false;
    try { started = !!fn.call(h, slot); } catch (e) { started = false; }
    if (!started) { sv.busy = false; toast("系统文件选择器打不开，请稍后再试"); drawSaves(); }
    return;                                         // 结果由宿主回调 saveTransferDone
  }
  sv.busy = true; drawSaves();
  const r = await post(`/api/saves/${act}`, { slot });
  sv.busy = false;
  if (!r || r.error || r.ok === false) { sound("back"); toast(svErr(r)); return svReload(); }
  sound("ok");
  if (act === "load") {
    toast("存档已读取");
    for (const k of Object.keys(BIZ)) delete BIZ[k];
    cur = { sec: "home", tab: 0 }; screen = "menu";
    await refresh(true);
    return renderMenu();
  }
  toast(act === "save" ? "已保存" : "已删除");
  svReload();
}
function saveTransferDone(kind, raw) {
  sv.busy = false;
  let r = null;
  try { r = typeof raw === "string" ? JSON.parse(raw) : raw; } catch (e) { r = null; }
  if (r && r.cancelled) { if (screen === "saves") drawSaves(); return; }
  if (!r || r.error || r.ok === false) toast(svErr(r));
  else { sound("ok"); toast(kind === "export" ? "存档已导出" : "存档已导入，可以在存档位里读取"); }
  if (screen === "saves") svReload();
}
window.MlLeague.saveTransferDone = saveTransferDone;
/* ================= 开场动画与主菜单（2026-11-13 用户：“先给一个简短又高级的开场动画 73efootball，然后进入主菜单：退出 / 新建游戏 / 继续游戏”） ================= */
// 画面：intro（开场）→ menu（主菜单）→ game（经营界面）| pick（新建游戏选队）。轮询刷新只重画当前画面。
let screen = "intro", menuSel = 0, menuConfirm = false;
const WORDMARK = "EFOOTBALL";
// 2026-11-28 用户：“开场动画用 Google Earth 来做……卫星视角一路向下到球场”。Earth Studio 导出的视频放 app/intro/，
// intro/intro.json 写 {"video":"earth.mp4","credit":"Google Earth"}；没有这个文件、视频放不出来或减少动态效果时，照旧只放下面的文字开场。
// 视频播完停在最后一帧（球场），73 EFOOTBALL 叠在上面；视频途中点一下跳过整个开场。
async function introVideo() {
  if (REDUCED) return null;
  try {
    const ctl = window.AbortController ? new AbortController() : null;
    const tm = setTimeout(() => ctl && ctl.abort(), 1500);
    const r = await fetch("/intro/intro.json", ctl ? { signal: ctl.signal, cache: "no-store" } : { cache: "no-store" });
    clearTimeout(tm);
    if (!r.ok) return null;
    const m = await r.json();
    return m && m.video ? m : null;
  } catch (e) { return null; }
}
function playIntroVideo(m) {   // 结果：“ended” 播完（停在最后一帧）| “skip” 玩家点掉 | “fail” 放不出来
  return new Promise((done) => {
    const el = document.createElement("div");
    el.className = "intro-v";
    el.innerHTML = `<video muted playsinline webkit-playsinline preload="auto"></video>${m.credit ? `<small class="iv-credit">${esc(m.credit)}</small>` : ""}`;
    const v = el.querySelector("video");
    let over = false;
    const fin = (why) => { if (over) return; over = true; clearTimeout(stall); done({ why, el }); };
    v.addEventListener("ended", () => fin("ended"));
    v.addEventListener("error", () => fin("fail"));
    el.addEventListener("pointerdown", () => fin("skip"));
    const stall = setTimeout(() => { if (v.currentTime < 0.05) fin("fail"); }, 2500);   // 旧 WebView 不自动播 / 解不了码：别卡在黑屏
    v.addEventListener("playing", () => el.classList.add("on"), { once: true });
    v.src = "/intro/" + String(m.video).replace(/^\/+/, "");
    document.body.appendChild(el);
    const ld = $(".loading-screen"); if (ld) ld.textContent = "";
    const p = v.play(); if (p && p.catch) p.catch(() => fin("fail"));
  });
}
async function playIntro() {
  const m = await introVideo();
  if (m) {
    const r = await playIntroVideo(m);
    if (r.why !== "ended") { r.el.classList.add("out"); setTimeout(() => r.el.remove(), 450); if (r.why === "skip") return; }
    else return playIntroTitle(r.el);
  }
  return playIntroTitle(null);
}
function playIntroTitle(backdrop) {
  return new Promise((done) => {
    const el = document.createElement("div");
    el.className = "intro" + (backdrop ? " on-video" : "");
    el.innerHTML = `<svg class="in-lines" viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect x="18" y="18" width="364" height="204"/><path d="M200 18v204"/><circle cx="200" cy="120" r="34"/><circle cx="200" cy="120" r="1.5"/>
        <rect x="18" y="72" width="50" height="96"/><rect x="332" y="72" width="50" height="96"/><rect x="18" y="98" width="18" height="44"/><rect x="364" y="98" width="18" height="44"/></svg>
      <div class="in-glow"></div>
      <div class="in-box"><div class="in-mark"><b class="in-73"><span class="r">7</span><span class="w">3</span></b><span class="in-wm">${WORDMARK.split("").map((c, i) => `<i style="--d:${i}">${c}</i>`).join("")}</span></div>
        <div class="in-rule"></div><div class="in-sub">&nbsp;</div></div>
      <i class="in-sweep"></i>`;
    document.body.appendChild(el);
    const ld = $(".loading-screen"); if (ld) ld.textContent = "";      // 开场时不露出底下的“正在载入…”
    let over = false;
    const end = () => {
      if (over) return; over = true; el.classList.add("out"); if (backdrop) backdrop.classList.add("out");
      setTimeout(() => { el.remove(); if (backdrop) backdrop.remove(); done(); }, REDUCED ? 0 : 450);
    };
    el.addEventListener("pointerdown", end);                      // 点一下跳过
    setTimeout(end, REDUCED ? 400 : 2700);
  });
}
const MENU = () => {
  const c = S && S.career;
  return [
    // E408：选秀杯赛和大师联赛同级（大厅进入），共用一个存档位——当前存档是杯赛时，这里不能“继续”
    { k: "continue", t: "继续游戏", s: !c ? "还没有存档" : CUP ? "当前存档是选秀杯赛，请回大厅切换" : `${tname(me())} · ${c.league_name} · 第 ${c.current_round} / ${c.rounds_total} 轮`, ic: "play", off: !c || !!CUP },
    { k: "new", t: "新建游戏", s: "选择联赛与执教球队，开始新的生涯", ic: "plus" },
    { k: "saves", t: "存档", s: "保存、读取、导出导入生涯存档", ic: "doc" },
    // 2026-11-29 用户：“回到主游戏”去掉——大师联赛是大厅的二级页，回主游戏走大厅左上的返回（leaveToGame）
  ];
};
function saveCard() {
  const c = S && S.career;
  if (!S) return `<div class="mn-empty">${svg("doc", 1.5)}<b>数据暂时不可用</b><small>稍后再打开大师联赛</small></div>`;
  if (!c) return `<div class="mn-empty">${svg("ball", 1.5)}<b>还没有存档</b><small>新建游戏，选择一支球队开始你的第一个赛季</small></div>`;
  if (CUP) return `<div class="mn-empty">${svg("season", 1.5)}<b>当前存档是选秀杯赛</b><small>新建大师联赛生涯会把它归档，可以在“存档”里找回</small></div>`;   // E408
  const r = row(me()) || {}, n = S.next, opp = n ? (n.home === me() ? n.away : n.home) : null;
  return `<div class="mn-sv"><small class="mn-cap">当前存档</small>
      <div class="mn-club">${crest(me(), "xl")}<div><b>${esc(tname(me()))}</b><span>${lgLogo()}${esc(c.league_name)} · 第 ${c.season || 1} 季</span></div></div>
      <div class="mn-stats"><div><small>轮次</small><span class="num">${c.current_round}<i>/${c.rounds_total}</i></span></div>
        <div><small>排名</small><span class="num">${r.position || "—"}</span></div><div><small>积分</small><span class="num">${r.points ?? 0}</span></div>
        <div><small>战绩</small><span class="num sm">${r.won ?? 0}-${r.drawn ?? 0}-${r.lost ?? 0}</span></div></div>
      <div class="mn-next">${n ? `<small>下一场</small>${crest(opp, "sm")}<b>${esc(tname(opp))}</b><em>${n.home === me() ? "主场" : "客场"}</em>` : `<small>${c.finished ? "赛季已结束" : "暂无比赛"}</small>`}</div></div>`;
}
function renderMenu() {
  screen = "menu";
  const c = S && S.career;
  document.documentElement.style.setProperty("--club", (c && c.club_color) || "#2c3038");
  document.documentElement.style.setProperty("--club-ink", (c && c.club_ink) || "#fff");
  const items = MENU();
  if (!items[menuSel] || items[menuSel].off) menuSel = Math.max(0, items.findIndex((x) => !x.off));
  $("#app").innerHTML = `<div class="menu">
    <svg class="mn-pitch" viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect x="18" y="18" width="364" height="204"/><path d="M200 18v204"/><circle cx="200" cy="120" r="34"/><rect x="18" y="72" width="50" height="96"/><rect x="332" y="72" width="50" height="96"/></svg>
    <div class="mn-left">
      <button class="mn-back" id="mn-hub" data-sound="back" aria-label="返回 73efootball">${svg("back", 2.2)}</button>
      <div class="mn-brand"><b><span class="r">7</span>3</b><span>${WORDMARK}</span></div>
      <h1>大师联赛</h1><div class="mn-en">MASTER LEAGUE</div>
      <nav class="mn-list">${items.map((x, i) => `<button class="mn-it${i === menuSel ? " on" : ""}" data-menu="${x.k}" data-i="${i}" ${x.off ? "disabled" : ""}><em>0${i + 1}</em><span class="ic">${svg(x.ic, 1.8)}</span><div><b>${x.t}</b><small>${esc(x.s)}</small></div><i class="arr">›</i></button>`).join("")}</nav>
    </div>
    <aside class="mn-save">${saveCard()}</aside>
    <button class="mn-lang" id="mn-lang" translate="no" aria-label="Language">${svg("globe", 1.8)}<span>${esc(langInfo(LANG).name)}</span></button>
    ${menuLang ? `<div class="mn-modal" id="mn-lang-modal" translate="no"><div class="mn-dlg"><b>语言 / Language</b>
      <div class="mn-langs">${LANGS.map((l) => `<button class="mn-lg${l.code === LANG ? " on" : ""}" data-lg="${l.code}">${esc(l.name)}</button>`).join("")}</div></div></div>` : ""}
    ${menuConfirm ? `<div class="mn-modal"><div class="mn-dlg"><b>开始新的生涯？</b>
      <p>当前生涯（${esc(tname(me()))} · 第 ${c.season || 1} 季第 ${c.current_round} 轮）会被归档，赛季、训练、伤病、成长、球探、财务、转会和荣誉记录从头开始。</p>
      <p class="mn-note">全部从头开始：球员能力回到卡面数值，合同重新签订，联赛年龄按卡面重新计算。</p>
      <div class="mn-acts"><button class="btn" data-mc="no" data-sound="back">取消</button><button class="btn pri" data-mc="yes" data-sound="ok">确定新建</button></div></div></div>` : ""}
    ${exitBlock ? `<div class="mn-modal"><div class="mn-dlg"><b>请重新进入游戏</b>
      <p>大师联赛里不能直接退出回到普通游戏。</p>
      <p class="mn-note">想回到普通游戏，请完全关闭游戏后重新启动，重启后会自动回到原来的主存档。</p>
      <div class="mn-acts"><button class="btn pri" data-mx="ok" data-sound="ok">知道了</button></div></div></div>` : ""}
  </div>`;
  $("#mn-lang").onclick = () => { sound("open"); menuLang = true; renderMenu(); };
  $("#mn-hub").onclick = () => toHub();                           // E408：回 73efootball 大厅（2026-11-29 起先切回主存档）
  if (menuLang) {
    const close = () => { menuLang = false; sound("back"); renderMenu(); };
    $("#mn-lang-modal").onclick = (e) => { if (e.target.id === "mn-lang-modal") close(); };            // 点空白处关闭
    $$(".mn-lg").forEach((b) => b.onclick = () => { if (b.dataset.lg === LANG) return close(); sound("ok"); setLang(b.dataset.lg); });
  }
  $$("[data-mx]").forEach((b) => b.onclick = () => { exitBlock = false; renderMenu(); });
  $$(".mn-it").forEach((b) => {
    b.onmouseenter = () => { if (!b.disabled && menuSel !== +b.dataset.i) { menuSel = +b.dataset.i; $$(".mn-it").forEach((x) => x.classList.toggle("on", x === b)); } };
    b.onclick = () => menuGo(b.dataset.menu);
  });
  $$("[data-mc]").forEach((b) => b.onclick = () => { menuConfirm = false; if (b.dataset.mc === "yes") return openNewGame(); sound("back"); renderMenu(); });
}
function menuGo(k) {
  // E369：梦幻选秀没翻完就离开过的生涯，继续游戏时接着揭晓同一份阵容（fdOpen 在不是选秀档 / 已翻完时什么也不做）
  if (k === "continue") { if (!(S && S.career) || CUP) return; sound("page"); screen = "game"; cur = { sec: "home", tab: 0 }; return refresh(true).then(() => typeof fdOpen === "function" && fdOpen()); }
  if (k === "new") { sound("ok"); if (S && S.career) { menuConfirm = true; return renderMenu(); } return openNewGame(); }
  if (k === "saves") return openSaves();
}
// E439（2026-11-29 用户“大师联赛也可以回到正常的主游戏了”）：切回主存档后从卡3进联赛弹新手教程的根因已修（刷新回复补“已有球队”），
// 退出恢复为真正收起面板＋切回主存档（宿主 closePanel → iml_leave）。2026-11-13～28 曾只能弹“请重新进入游戏”。
let exitBlock = false, menuLang = false;      // menuLang：主页右上角“语言”弹层（2026-11-17 用户：主页也要能切换语言）
function tryExit() { leaveToGame(); }
// 2026-11-29 用户：“在73efootball那里做一个返回按钮 返回的时候自动切换主存档（可以加一个进度条）”。
// 面板先不收：POST /api/leave 开始切回，跟着 GET /api/start/status（kind leave，stage page → switch）走进度条，完成后自己 closePanel
// （宿主那时发现已是主存档，立即结束、不再提示）。当前页面不能切（need_user）就交给宿主原来的“收起面板＋提示回比赛页”路线。
let leaveRun = null;
const LEAVE_TXT = { page: "正在确认当前页面…", switch: "正在切回主存档…", ready: "已切回主存档" };
function leaveShow(pct, msg, fail) {
  let el = $("#lv-ov");
  if (!el) {
    el = document.createElement("div"); el.id = "lv-ov"; el.className = "lv-ov";
    el.innerHTML = `<div class="lv-box"><div class="lv-hd">${svg("exit", 1.8)}<b>${leaveRun && leaveRun.hub ? "返回 73efootball" : "返回主游戏"}</b></div><small class="lv-msg"></small>
      <div class="lv-bar"><i></i></div><div class="lv-acts"><button class="btn pri" data-sound="ok">知道了</button></div></div>`;
    document.body.appendChild(el); void el.offsetWidth; el.classList.add("on");
    $(".lv-acts .btn", el).onclick = () => leaveHide();
  }
  $(".lv-bar i", el).style.width = Math.max(4, Math.min(100, pct)).toFixed(1) + "%";
  $(".lv-msg", el).textContent = msg;
  el.classList.toggle("fail", !!fail);
}
function leaveHide() { const el = $("#lv-ov"); if (el) { el.classList.remove("on"); setTimeout(() => el.remove(), 250); } leaveRun = null; }
const leaveFail = (r) => r === "not-on-match-page" ? "没等到「比赛」页，主存档没有切回" : r === "cancelled" ? "比赛开始了，已取消返回"
  : `切回主存档没有完成（${r || "未知原因"}）`;
// 2026-11-29 用户：“大师联赛返回73efootball切换主存档 然后 选秀杯赛返回73efootball也切换主存档 然后 那个 73efootball返回主界面就不用切换存档了”
// （从大师联赛回大厅再进选秀杯赛开赛，用的还是大师联赛的阵容：两个模式共用游戏里的 ML 存档位）。所以：
//   toGame=false（大师联赛 / 选秀杯赛 → 大厅）：切回主存档，完成后进大厅；切不了（不在比赛页等）也进大厅，提示一句；
//   toGame=true（大厅 → 主游戏）：已是主存档时宿主立即完成，直接收起面板、不出进度条；之前没切成时才补切（原 E439 路线）。
// 进度条只在切换超过 LEAVE_QUIET ms 或进入切换阶段时才出现，已是主存档时什么也不显示。
const LEAVE_QUIET = 400;
async function leaveSwitch(toGame) {
  if (leaveRun) return;
  const h = window.AndroidMlLeague, run = leaveRun = { t0: performance.now(), hub: !toGame };
  let shown = false;
  const show = (pct, msg, fail) => { shown = true; leaveShow(pct, msg, fail); };
  const done = () => { leaveHide(); if (toGame) { if (h && h.closePanel) h.closePanel(); } else renderHub(); };
  const stop = (msg) => {                                     // 回大厅时失败不拦人：进大厅并提示；回主游戏时显示原因
    if (!toGame) { leaveHide(); renderHub(); return toast(msg); }
    show(0, msg, true);
  };
  if (!h || !h.closePanel) {                                  // 预览：没有宿主
    if (!toGame) { leaveRun = null; return renderHub(); }
    for (let p = 6; p <= 100; p += 4) { await new Promise((r) => setTimeout(r, 120)); if (leaveRun !== run) return; show(p, p < 20 ? LEAVE_TXT.page : p < 100 ? LEAVE_TXT.switch : "预览：手机上这时会收起面板回到游戏"); }
    return;
  }
  const first = await post("/api/leave", { pageTimeout: 20 });
  if (leaveRun !== run) return;
  if (!first || first.error || first.kind !== "leave") {
    return stop(first && first.kind === "start" ? "比赛正在准备，稍后再返回" : leaveFail(first && (first.reason || first.error)));
  }
  let switchAt = 0;
  for (let st = first; leaveRun === run; ) {
    if (st.kind !== "leave") return stop("比赛正在准备，稍后再返回");
    if (st.state === "ready") {
      if (shown) { show(100, LEAVE_TXT.ready); await new Promise((r) => setTimeout(r, 450)); }
      return leaveRun === run && done();
    }
    if (st.state === "failed") return stop(leaveFail(st.reason));
    if (st.need_user) {                                       // 不在比赛页 / AI Division
      if (toGame) { leaveHide(); if (h.closePanel) h.closePanel(); return; }   // 收起面板，宿主提示“请回到「比赛」页”并接着切回
      return stop("没能切回主存档（当前不在「比赛」页）；请回到「比赛」页后再从大厅进入");
    }
    if (st.stage === "switch" && !switchAt) switchAt = performance.now();
    const t = performance.now() - run.t0;
    // 切回本身约 5 秒（手机实测 4.5 s）：确认页面 6→18%，切回阶段按时间渐近 20→94%，完成跳到 100%
    if (switchAt || t > LEAVE_QUIET) {
      const pct = switchAt ? 20 + 74 * (1 - Math.exp(-(performance.now() - switchAt) / 2600)) : Math.min(18, 6 + t / 150);
      show(pct, switchAt ? LEAVE_TXT.switch : LEAVE_TXT.page);
    }
    if (t > 45000) { if (toGame) { leaveHide(); if (h.closePanel) h.closePanel(); return; } return stop(leaveFail("timeout")); }  // 兜底
    await new Promise((r) => setTimeout(r, shown ? 250 : 100));
    try { st = await api("/api/start/status"); } catch (e) { if (toGame) { leaveHide(); if (h.closePanel) h.closePanel(); return; } return stop(leaveFail("status")); }
  }
}
function leaveToGame() { sound("back"); return leaveSwitch(true); }
function openNewGame() {
  sound("page");
  screen = "pick"; pick.mode = "new"; pick.team = null; pick.error = "";
  renderPick();
}
function toMenu() { sound("back"); menuConfirm = false; exitBlock = false; screen = "menu"; renderMenu(); }
// 主菜单的键盘 / 手柄方向键：上下选择，回车确认，Esc 关掉确认框
document.addEventListener("keydown", (e) => {
  if (screen !== "menu") return;
  if (exitBlock) { if (e.key === "Escape" || e.key === "Enter") { e.preventDefault(); exitBlock = false; renderMenu(); } return; }
  if (menuConfirm) { if (e.key === "Escape") { menuConfirm = false; renderMenu(); } return; }
  const items = MENU(), step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
  if (step) {
    e.preventDefault();
    let i = menuSel;
    for (let n = 0; n < items.length; n++) { i = (i + step + items.length) % items.length; if (!items[i].off) break; }
    menuSel = i; sound("cursor"); $$(".mn-it").forEach((b) => b.classList.toggle("on", +b.dataset.i === menuSel));
  } else if (e.key === "Enter") { e.preventDefault(); menuGo(items[menuSel].k); }
});

/* ================= 刷新：比赛结束回到界面时数据会变；只有内容变了才重画 ================= */
async function refresh(force) {
  let s;
  try { s = await api("/api/state"); } catch (e) { if (!S) $("#app").innerHTML = `<div class="loading-screen">数据暂时不可用：${esc(e.message)}</div>`; return; }
  const j = JSON.stringify(s);
  if (!force && j === lastJson) return;
  const first = !S; lastJson = j; S = s; H = null;
  await cupSync();                             // E408：是不是选秀杯赛生涯（决定左栏分区与外壳）
  if (S && S.career) await loadCal();          // M5-D：宿主保存的“今天”（踢完一场会落到那场的比赛日）
  for (const k of Object.keys(teamCache)) delete teamCache[k];
  for (const k of Object.keys(fxCache)) delete fxCache[k];
  for (const k of Object.keys(BIZ)) delete BIZ[k];
  wk = null;
  try {
    if (screen === "intro" || screen === "pick" || screen === "saves" || screen === "cupsetup") return;       // 开场动画结束后由启动流程进主菜单；选队页、存档页不被轮询打断
    if (screen === "hub") return renderHub();                     // E408：大厅
    if (screen === "menu" || !S.career) return renderMenu();
    // await：renderShell 是异步的，不等它画完，postMatch 打开的战报层会被随后重建的界面冲掉；渲染异常也才进得了下面的 catch
    if (first || force || !$(".app")) await renderShell();
    else if (!$(".layer") && !kick) await renderShell();     // 有子页面或开球层时先不打扰，下次轮询再画
    else lastJson = "";
  } catch (e) {       // 渲染出错不能让页面永远停在“正在载入”：显示原因，并让下次轮询重试
    lastJson = "";
    if (!$(".app")) $("#app").innerHTML = `<div class="loading-screen">界面出错：${esc(e && e.message)}</div>`;
  }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && !hostHidden) refresh(); });
// 性能（2026-11-14）：比赛结束后宿主会主动调 MlLeague.refresh / postMatch，切回界面时也会刷新；轮询只是兜底，从 15 秒放宽到 45 秒（每次都占宿主 Python 线程）
setInterval(() => { if (!document.hidden && !hostHidden && !kick) refresh(); }, 45000);
// 启动：开场动画和读取状态同时进行，两者都完成后进主菜单
(async () => {
  await I18N.ready;                       // 英文模式：先读语言包再画第一屏（中文模式这里是已完成的 Promise）
  // E407：告诉宿主页面语言；启动器“球员中文名”开着时只有中文页面显示中文球员名，其他语言仍用原名
  try { const ul = await post("/api/ui_lang", { lang: LANG }); CN_POS = !!(ul && ul.cn_names) && !EN; } catch (e) { /* 旧宿主没有这个动作：照旧显示原名 */ }
  const intro = playIntro();
  await refresh(true);
  await intro;
  if (screen === "intro") renderHub();          // E408：开场动画之后先进 73efootball 大厅
})();
})();
