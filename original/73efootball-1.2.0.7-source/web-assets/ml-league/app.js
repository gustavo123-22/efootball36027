"use strict";
// 大师联赛界面。数据全部来自本地服务 (server.py), 服务再从 dt200 / 游戏容器 / 比赛导出读。

const $ = (sel, el = document) => el.querySelector(sel);
// 界面放大了几倍 (R-134, pad.js): 量出来的位置是屏幕像素, 写进 style / scrollTop 的要除以它
const zk = () => (window.UI && UI.z) || 1;
// R-89: 一次性的动效 (入场、切换、弹出、数字滚动) 都用 GSAP 放; CSS 只留循环的 (转圈、扫光、呼吸) 和悬停 / 焦点这种状态过渡。
// 没载到 GSAP、或者系统设了减少动效: motion() 给 null, 调用的地方就直接到位不动
if (window.gsap && window.Flip) gsap.registerPlugin(Flip);
const motion = () => (window.gsap && !UI.reduced ? window.gsap : null);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let state = null;
let lastEvent = 0;
// 服务这次启动的标识。事件编号每次启动从 0 数: 标识变了, lastEvent 也得跟着换, 不然重启后的战报被滤掉
let boot = "";
// 本窗口的 id: 轮询时带上, 关窗口时说再见 —— 窗口全关了服务就退出
const CLIENT = Math.random().toString(36).slice(2) + Date.now().toString(36);
// 资源包版本 (服务端的资源包指纹)。换了 pak 它就变, 图片 URL 跟着变, 浏览器不会拿旧图
let assetsV = "";
// 头像跟着换的卡走 (R-34): 你的人换了变体卡, 用那张卡自己的头像 (卡上的球衣、照片); 卡没有头像服务端退回基础卡的
const img = (kind, key) => {
  if (kind === "face" && state && state.career && state.career.cards) key = state.career.cards[key] || key;
  return `/img/${kind}/${key}.png?v=${assetsV}`;
};
// name: 用户填的联赛名, null = 还没动过 (跟着语言显示默认名)。切语言会整页重画, 不存就被冲掉
const setup = { selected: new Map(), mine: null, query: "", name: null };
// 点了「新建联赛」: 服务端还有当前联赛, 但界面停在开档页, 事件触发的刷新也别把人弹回主页
let setupMode = false;

// 语言：中英写在 app.js 里; 别的语种是社区翻的译文包 (R-108): web/i18n/<代码>.json, 服务端拼成 /i18n.js 先载入,
// 放进去就多一种, 按钮自动轮换。导出英文原文、检查译文用 tools/i18n.py。
// fields: 球员名优先用哪个字段; locale: 日期格式
const NAME_LANGS = {
  zh: { label: "中文", fields: ["cn", "roman"], locale: "zh-CN" },
  en: { label: "EN", fields: ["roman", "cn"], locale: "en-GB" },
};
const LANG_PACKS = window.LANG_PACKS || {};
// 译文包里填错的 locale 会让 toLocaleDateString 直接抛错, 认不出就用英式日期
const okLocale = (l) => { try { return l && Intl.DateTimeFormat.supportedLocalesOf([l]).length ? l : "en-GB"; } catch (e) { return "en-GB"; } };
for (const [code, p] of Object.entries(LANG_PACKS)) {
  if (!NAME_LANGS[code]) NAME_LANGS[code] = { label: p._label || code.toUpperCase(), fields: ["roman", "cn"], locale: okLocale(p._locale || code) };
}
// 译文包里的一条; 没翻、或者带了 <b> 以外的标签 (译文会进 innerHTML) 就当没有, 由调用的地方退回英文
const px = (k) => {
  const v = LANG_PACKS[lang] && LANG_PACKS[lang][k];
  return typeof v === "string" && v.trim() && !/<(?!\/?b>)[A-Za-z\/!?]/.test(v) ? v : undefined;
};
// 游戏里的名字 (技能、AI 打法、能力短名): 中文界面用中文, 别的语种先查译文包 (skill.<英文>…) 再用英文
const gname = (ns, cn, en) => (lang === "zh" ? cn || en : px(ns + "." + en) || en);
// 位置缩写 (R-190): 中英文照游戏 (CB、RMF…), 别的语种查译文包 pos.<缩写> (意大利语 CB = DC、RMF = CLD), 没翻就用英文
const posL = (x) => (x && lang !== "zh" && lang !== "en" && px("pos." + x)) || x || "";
// 悬停给另一种写法: 英文界面看中文, 其他看英文
const galt = (cn, en) => (lang === "en" ? cn : en);
let lang = null;
try { lang = localStorage.getItem("ml-lang"); } catch (e) { /* 无痕等极端情况 */ }
if (!NAME_LANGS[lang]) {
  const nav = (navigator.language || "").toLowerCase();
  lang = Object.keys(NAME_LANGS).find((c) => nav.startsWith(c.toLowerCase())) || "en";
}
// 快速模拟 (R-56): 点「模拟这场」不弹战报 (战报照旧从赛果、历史对局点进去看)。记在本机浏览器里
let fastSim = false;
try { fastSim = localStorage.getItem("ml-fast-sim") === "1"; } catch (e) { /* 同上 */ }

function cardDisplayName(p) {
  for (const f of NAME_LANGS[lang].fields) { if (p.names[f]) return p.names[f]; }
  return p.name;
}
const langToggleHtml = () => `<button class="lang-toggle quiet" data-k="lang" title="切换语言 / Switch language" aria-haspopup="menu" aria-expanded="false">${esc(NAME_LANGS[lang].label)}</button>`;
// 点开菜单选语言 (R-112: 以前点一下轮换一种, 语种多了轮不过来)。菜单挂在 body 上, 选完 / 点外面 / Esc / 重画时关掉。
let langMenuOpener = null;
function setLang(code) {
  if (!NAME_LANGS[code]) { closeLangMenu(); return; }
  if (code !== lang) {
    lang = code;
    try { localStorage.setItem("ml-lang", lang); } catch (e) { /* 无痕等极端情况 */ }
  }
  render();   // 先重画: 菜单项也带 data-k="lang", 手柄 / 键盘的焦点自动回到新按钮上
  closeLangMenu();
  if (!$("#modal").hidden && currentView) currentView.reopen("replace");   // 弹窗 (连同返回按钮) 按新语言原地重画
}
function closeLangMenu(refocus = false) {
  const m = $(".lang-menu");
  if (!m) return;
  m.remove();
  document.querySelectorAll(".lang-toggle").forEach((b) => b.setAttribute("aria-expanded", "false"));
  if (refocus && langMenuOpener && langMenuOpener.isConnected) langMenuOpener.focus({ preventScroll: true });
}
function openLangMenu(btn) {
  if ($(".lang-menu")) { closeLangMenu(); return; }   // 再点就关掉
  langMenuOpener = btn;
  const m = document.createElement("div");
  m.className = "lang-menu";
  m.setAttribute("role", "menu");
  m.innerHTML = Object.entries(NAME_LANGS).map(([c, l]) =>
    `<button role="menuitemradio" aria-checked="${c === lang}" data-k="lang" data-lang="${c}">${esc(l.label)}</button>`).join("")
    // 导出翻译模板 (R-113): 英文原文写进 exe 旁边的 语言包 文件夹, 译者照着翻
    + `<div class="lang-sep" role="separator"></div><button class="act" role="menuitem" data-act="i18n-export">${esc(t("i18n-export"))}</button>`;
  m.addEventListener("click", (e) => { const b = e.target.closest("[data-lang]"); if (b) setLang(b.dataset.lang); });
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect(), k = zk();   // 按钮正下方, 右沿对齐, 别出屏幕 (都换成放大前的像素)
  m.style.top = Math.max(8, Math.min(r.bottom / k + 6, innerHeight / k - m.offsetHeight - 8)) + "px";
  m.style.left = Math.max(8, Math.min(r.right / k - m.offsetWidth, innerWidth / k - m.offsetWidth - 8)) + "px";
  btn.setAttribute("aria-expanded", "true");
  (m.querySelector('[aria-checked="true"]') || m.querySelector("button")).focus({ preventScroll: true });
}
function bindLangToggle() {
  document.querySelectorAll(".lang-toggle").forEach((b) => {
    if (b.dataset.bound) return;
    b.dataset.bound = "1";
    b.addEventListener("click", () => openLangMenu(b));
  });
  if (!bindLangToggle.done) {   // 只绑一次: 点菜单外面关掉, Esc 关掉并回到按钮
    bindLangToggle.done = true;
    document.addEventListener("pointerdown", (e) => { if (!e.target.closest(".lang-menu, .lang-toggle")) closeLangMenu(); });
    // 关了就别再往上传 (R-137): 不然 pad.js 接着当「返回」, 主页上焦点跳回图块
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $(".lang-menu")) { e.stopPropagation(); closeLangMenu(true); } });
  }
}

// 界面文案。t() 找不到当前语种就退回英文、再退回中文, 永远不显示 undefined。
// 中英以外的语种不写在这里, 走译文包 (见 NAME_LANGS 上面)。
const STRINGS = {
  "app-title": { zh: "大师联赛", en: "Master League" },
  "loading-game": { zh: "正在载入游戏数据…", en: "Loading game data…" },
  "loading-dt200": { zh: "正在载入 dt200…", en: "Loading dt200…" },
  "loading-player": { zh: "正在载入球员…", en: "Loading player…" },
  "err-connect": { zh: "连不上本地服务：", en: "Cannot reach local service: " },
  "err-load": { zh: "载入游戏数据失败：", en: "Failed to load game data: " },
  "setup-title": { zh: "新建大师联赛", en: "New Master League" },
  "setup-sub": { zh: "球队、球员、队徽全部取自游戏里的 dt200", en: "Teams, players and emblems all come from the in-game dt200" },
  "league-name": { zh: "联赛名", en: "League name" },
  "league-default": { zh: "大师联赛", en: "Master League" },
  "setup-lifemode": { zh: "世界规则", en: "World rules" },
  "setup-cup": { zh: "国内杯赛", en: "Domestic cup" },
  "setup-cards": { zh: "球员卡", en: "Player cards" },
  "setup-cards-base": { zh: "照游戏", en: "As in game" },
  "setup-cards-var": { zh: "全员变体卡", en: "All variant cards" },
  "setup-cards-note": { zh: "全员变体卡：全世界每个人换成他最新的一张变体卡，能力、技能、样子都用卡上的；周最佳这一类每队最多一张；没有变体卡的用基础卡。", en: "All variant cards: everyone uses their newest variant card (its own stats, skills and looks); at most one Player of the Week-type card per team; players without variants keep their base card." },
  "setup-div2": { zh: "次级联赛", en: "Second division" },
  "setup-div2-note": { zh: "次级联赛：一键选的英超 / 西甲 / 意甲 / 法甲用游戏里的次级联赛，其他按实力挑紧随其后的队；两级之间升降级，次级联赛有升级附加赛。", en: "Second division: Premier League / LaLiga / Serie A / Ligue 1 use their real second tier; otherwise the next-strongest clubs. Promotion, relegation and play-offs between the two." },
  "on": { zh: "开", en: "On" },
  "off": { zh: "关", en: "Off" },
  "comp-CC": { zh: "{l}杯", en: "{l} Cup" },
  "comp-CPO": { zh: "升级附加赛", en: "Promotion play-offs" },
  "cup-after": { zh: "第 {n} 轮之后", en: "After round {n}" },
  "setup-life-classic": { zh: "经典：有青训", en: "Classic: youth intake" },
  "setup-life-reborn": { zh: "转世世界：无青训，全员退役转世", en: "Reborn world: no youth, all retirees reborn" },
  "rw-tag": { zh: "转世世界", en: "Reborn world" },
  "nw-reborn-home": { zh: "{p} 退役后转世，16 岁回到本队（{pos}）", en: "{p} retires and is reborn back home aged 16 ({pos})" },
  "search-teams": { zh: "搜索球队", en: "Search teams" },
  "search-ph": { zh: "队名，中英文都行，比如 阿森纳 / Arsenal", en: "Team name, e.g. Arsenal / 阿森纳" },
  "selected": { zh: "已选", en: "Selected" },
  "teams-u": { zh: "队", en: "teams" },
  "pick-mine": { zh: "点「执教」选你的球队", en: "click Manage to pick your team" },
  "coach": { zh: "执教", en: "Manage" },
  "my-team": { zh: "我的球队", en: "My team" },
  "one-click": { zh: "按游戏联赛一键开档", en: "Start from an in-game league" },
  "one-click-hint": { zh: "照游戏原样填入球队，之后还能增删", en: "Fills in teams as in the game; you can still add or remove" },
  "loading-comps": { zh: "正在读联赛…", en: "Loading leagues…" },
  "comps-fail": { zh: "联赛没读出来", en: "Couldn't load leagues" },
  "stale-server": { zh: "服务可能是旧的：任务管理器里结束 pythonw 后再重开工具", en: "The service may be outdated: kill pythonw in Task Manager, then relaunch" },
  "retry": { zh: "重试", en: "Retry" },
  "custom-pick": { zh: "自选球队", en: "Custom teams" },
  "start-season": { zh: "开始赛季", en: "Start season" },
  "not-found": { zh: "没有找到", en: "No matches" },
  "add": { zh: "加入", en: "Add" },
  "remove": { zh: "移除", en: "Remove" },
  "set-mine": { zh: "设为我的球队", en: "Set as my team" },
  "people": { zh: "人", en: "players" },
  "strength": { zh: "实力", en: "Strength" },
  "from-left": { zh: "从左边搜索并加入球队", en: "Search on the left and add teams" },
  "need-2": { zh: "至少选 2 支队", en: "Pick at least 2 teams" },
  "no-mine": { zh: "还没选你的球队", en: "You haven't picked your team" },
  "rr-rounds": { zh: "双循环 {n} 轮", en: "Double round-robin, {n} rounds" },
  "start-failed": { zh: "开档失败：", en: "Failed to start: " },
  "season": { zh: "第 {n} 赛季", en: "Season {n}" },
  "round-x": { zh: "第 {a} / {b} 轮", en: "Round {a} / {b}" },
  "finished": { zh: "已结束", en: "Finished" },
  "managing": { zh: "执教 {t}", en: "Managing {t}" },
  "new-league": { zh: "新建联赛", en: "New league" },
  "saves": { zh: "存档", en: "Saves" },
  // 关于 (R-102): 署名、版本、官方帖、许可和免责。措辞要和包里实际有什么对得上 (LICENSE 第 6、7 条)
  "about": { zh: "关于", en: "About" },
  "ab-by": { zh: "作者 {a} · 版本 {v}", en: "By {a} · version {v}" },
  "ab-home": { zh: "官方发布帖", en: "Official release thread" },
  "ab-home-none": { zh: "{h} 论坛上的 RBs GameLab 发布帖", en: "The RBs GameLab thread on {h}" },
  "ab-only": { zh: "只从官方帖下载：别处的版本可能被人改过。想分享请发官方帖的链接，不要转载文件。",
    en: "Only download from the official thread: copies found elsewhere may have been tampered with. To share it, post the link to the thread, not the files." },
  "ab-free": { zh: "免费软件，不收费、不接受付费分发。", en: "Freeware. Never sold, never behind a paywall." },
  "ab-license": { zh: "使用许可和免责声明见程序文件夹里的 LICENSE.txt；第三方组件的许可见 THIRD_PARTY_NOTICES.txt 和 licenses 文件夹。",
    en: "License and disclaimer: LICENSE.txt in the program folder. Third-party components: THIRD_PARTY_NOTICES.txt and the licenses folder." },
  "ab-disclaimer": { zh: "本软件是独立的非官方工具，与 Konami 没有任何关系，未获其授权或认可。不含任何游戏文件、素材或数据库，队徽、头像、卡面都从你自己的游戏里读。eFootball™ 是其所有者的商标。",
    en: "An independent, unofficial tool, not affiliated with or endorsed by Konami. It contains no game files, artwork or databases; badges, faces and cards are read from your own installed game. eFootball™ is a trademark of its owner." },
  "ab-offline": { zh: "只在单机 / 离线模式下使用。部分功能会改写游戏数据，比赛统计插件会被游戏加载，联网时可能被当作作弊处理，后果自负。使用前请备份。",
    en: "Offline / single-player use only. Some features write to the game's data and the match-stats plugin is loaded by the game; online, this may be treated as cheating. Use at your own risk and back up first." },
  "ab-credits": { zh: "第二作者 Tom Gibbons：很多灵感和修改思路来自他的文件和文章。界面动画：GSAP。地球仪的陆地轮廓：Natural Earth（公共领域）。",
    en: "Co-author Tom Gibbons: many of the ideas and changes came from his files and articles. Animations: GSAP. Globe land outlines: Natural Earth (public domain)." },
  "ab-translators": { zh: "界面翻译：", en: "Translations: " },
  "i18n-export": { zh: "导出翻译模板", en: "Export translation template" },
  "i18n-exported": { zh: "英文模板已写到 {p}。复制一份改名成语言代码（如 de.json），翻完放回这个文件夹，重开窗口就出现。", en: "English template saved to {p}. Copy it, rename it to your language code (e.g. de.json), translate, put it back in this folder, and reopen the window." },
  "i18n-export-failed": { zh: "导出失败：{e}", en: "Export failed: {e}" },
  // 说明和许可都打在 exe 里 (R-105), 这里打开看
  "ab-docs": { zh: "说明和许可", en: "Guide & licenses" },
  "ab-licenses": { zh: "第三方组件的许可原文", en: "Third-party license texts" },
  "doc-guide": { zh: "使用说明", en: "User guide" },
  "doc-license": { zh: "使用许可和免责声明", en: "License & disclaimer" },
  "doc-notices": { zh: "第三方声明", en: "Third-party notices" },
  // 比赛统计插件 (R-105): 程序里装 / 更新 / 卸载
  "plugin": { zh: "插件", en: "Plugin" },
  "pg-title": { zh: "比赛统计插件", en: "Match-stats plugin" },
  "pg-what": { zh: "装上以后：踢完一场自动记下比分和每个球员的数据；联赛里的转会、新人、成长、伤停排阵、换卡会写进游戏，游戏开着时几秒内生效；游戏不在前台时不会跟着手柄动。不装也能玩，只是比分要手动录入或模拟，游戏里的阵容也不会跟着联赛变。",
    en: "With it, every match you play is recorded automatically (score and every player's stats); transfers, youngsters, growth, injuries and card changes are written into the game within seconds; and the game ignores the controller while it is in the background. Without it you can still play, but you enter or simulate scores and the in-game squads don't follow your career." },
  "pg-risk": { zh: "风险：插件是一个 dxgi.dll，被游戏自己加载进游戏进程。eFootball 是网络游戏，我们没法保证官方不会把这类插件当作弊处理。只在单机 / 离线时使用，要不要装你自己决定。",
    en: "Risk: the plugin is a dxgi.dll that the game loads into its own process. eFootball is an online game and we cannot promise Konami won't treat this kind of plugin as cheating. Use it offline / single-player only; it's your decision." },
  "pg-st-none": { zh: "还没装", en: "Not installed" },
  "pg-st-ok": { zh: "已安装，是最新版", en: "Installed, up to date" },
  "pg-st-old": { zh: "已安装，有新版本", en: "Installed, update available" },
  "pg-st-partial": { zh: "已安装，但开关不全", en: "Installed, but switches are missing" },
  "pg-st-other": { zh: "游戏目录里有别的 dxgi.dll（不是本程序放的）。安装时会把它改名备份，卸载时放回去。",
    en: "The game folder has another dxgi.dll (not ours). Installing renames it as a backup; uninstalling puts it back." },
  "pg-no-game": { zh: "找不到游戏目录", en: "Game folder not found" },
  "pg-no-bundle": { zh: "这个版本没有带插件", en: "This build has no plugin" },
  "pg-running": { zh: "游戏开着：先把游戏完全关掉再装 / 卸插件。", en: "The game is running: quit it completely before installing or removing the plugin." },
  "pg-install": { zh: "安装插件", en: "Install plugin" },
  "pg-update": { zh: "更新插件", en: "Update plugin" },
  "pg-repair": { zh: "修复", en: "Repair" },
  "pg-uninstall": { zh: "卸载插件", en: "Remove plugin" },
  "upd-pill": { zh: "新版本 {v}", en: "New version {v}" },
  "upd-title": { zh: "程序更新", en: "Updates" },
  "upd-current": { zh: "现在的版本：{v}", en: "This version: {v}" },
  "upd-latest": { zh: "最新版本：{v}", en: "Latest version: {v}" },
  "upd-uptodate": { zh: "已经是最新版本。", en: "You have the latest version." },
  "upd-never": { zh: "还没查过。", en: "Not checked yet." },
  "upd-check": { zh: "现在查一下", en: "Check now" },
  "upd-download": { zh: "下载新版本", en: "Download" },
  "upd-downloading": { zh: "正在下载… {p}%", en: "Downloading… {p}%" },
  "upd-apply": { zh: "换成新版本并重启", en: "Restart with the new version" },
  "upd-apply-q": { zh: "关掉现在的程序，换成新版本再打开？存档会接着用。", en: "Close Master League and reopen it with the new version? Your saves carry over." },
  "upd-restarting": { zh: "正在换成新版本，马上回来…", en: "Switching to the new version, back in a moment…" },
  "upd-auto": { zh: "启动时自动查新版本", en: "Check for new versions at startup" },
  "upd-source": { zh: "源码版不能自动更新（用 git 拉新代码）。", en: "The source version can't update itself (pull the new code with git)." },
  "upd-notes": { zh: "更新说明", en: "What's new" },
  "upd-page": { zh: "在网页上看", en: "Open on the web" },
  "upd-what": { zh: "新版本下载到这个程序旁边，核对过文件指纹才用；换版本时存档原样留着。只连 GitHub，不发送任何存档或游戏的信息。",
    en: "The new version is downloaded next to this program and only used if its fingerprint checks out; your saves stay as they are. It only connects to GitHub and sends nothing about your saves or your game." },
  "pg-install-q": { zh: "把插件装进游戏目录？只在单机 / 离线时使用。会顺手让游戏只读 dt200、把下载层的 dt870 合进 dt200（先备份）。", en: "Install the plugin into the game folder? Use it offline / single-player only. It also makes the game read only dt200 and merges the downloaded dt870 into dt200 (backed up first)." },
  // 不读 dt870 + 合并 (R-169)
  "pg-d870-title": { zh: "传奇和变体卡（游戏只读 dt200，dt870 合进 dt200）", en: "Legends and variant cards (the game reads only dt200, with dt870 merged in)" },
  "pg-d870-what": { zh: "官方 dt200 里只有两万多人、几百张变体卡，罗纳尔迪尼奥这些传奇和大部分变体卡都在 Konami 下载的 dt870 里；官方游戏程序又会用 dt870 盖掉联赛写进游戏的阵容。装插件时会给游戏程序改 22 个字节，让它不读 dt870，再把 dt870 合进 dt200。改之前都先备份；要恢复官方原样，用 Steam 的「验证游戏文件完整性」。改过的游戏程序和插件一样，只在单机 / 离线时用。", en: "The official dt200 has only about 20,000 players and a few hundred variant cards; legends like Ronaldinho and most variant cards are in the dt870 Konami downloads, and the official game program lets dt870 override the squads the league writes into the game. Installing changes 22 bytes of the game program so it stops reading dt870, then merges dt870 into dt200. Everything is backed up first; to get the official files back, use Steam's \"Verify integrity of game files\". Like the plugin, use the changed game program offline / single-player only." },
  "pg-exe-new": { zh: "游戏程序：只读 dt200 ✓", en: "Game program: reads only dt200 ✓" },
  "pg-exe-orig": { zh: "游戏程序：还会读 dt870（安装时会改好）", en: "Game program: still reads dt870 (installing fixes it)" },
  "pg-exe-unknown": { zh: "游戏程序：认不出这个版本，没动它（游戏可能更新过）", en: "Game program: unrecognised version, left alone (the game may have been updated)" },
  "pg-exe-partial": { zh: "游戏程序：只改了一半，认不出，没动它", en: "Game program: half-patched and unrecognised, left alone" },
  "pg-merge-ok": { zh: "dt200：已合并 dt870，是最新的 ✓", en: "dt200: dt870 merged, up to date ✓" },
  "pg-merge-stale": { zh: "dt200：dt870 有更新（Konami 推了新卡），要重新合并", en: "dt200: dt870 has been updated (new cards from Konami), merge again" },
  "pg-merge-needed": { zh: "dt200：还没合并 dt870（安装时会合并）", en: "dt200: dt870 not merged yet (installing merges it)" },
  "pg-merge-no_dt870": { zh: "dt200：下载层没有 dt870，先联网进一次游戏让它下载", en: "dt200: no downloaded dt870 yet; start the game online once so it downloads" },
  "pg-redo": { zh: "重做（只读 dt200 + 合并）", en: "Redo (dt200 only + merge)" },
  "pg-st-d870": { zh: "插件正常，但传奇和变体卡要重做一次", en: "Plugin OK, but legends and variant cards need redoing" },
  "pg-toast-d870": { zh: "dt870 有更新或者游戏程序被 Steam 还原了：点页头的「插件」重做一次，传奇和新卡才进得了联赛。", en: "dt870 was updated or Steam restored the game program: click \"Plugin\" at the top and redo it so legends and new cards reach the league." },
  "pg-d870-failed": { zh: "这一步没做成：{w}", en: "This step didn't work: {w}" },
  "pg-uninstall-q": { zh: "卸载插件？游戏会回到原来的样子（联赛存档不受影响）。", en: "Remove the plugin? The game goes back to normal (your careers are not affected)." },
  "pg-done-install": { zh: "插件装好了，下次启动游戏生效", en: "Plugin installed; it takes effect the next time you start the game" },
  "pg-done-uninstall": { zh: "插件卸载了", en: "Plugin removed" },
  "pg-where": { zh: "游戏目录", en: "Game folder" },
  "pg-toast": { zh: "还没装比赛统计插件：点页头的「插件」一键安装，踢完自动结算。", en: "The match-stats plugin isn't installed: click \"Plugin\" at the top to install it and have matches recorded automatically." },
  "pg-toast-old": { zh: "比赛统计插件有新版本：点页头的「插件」更新。", en: "A newer match-stats plugin is available: click \"Plugin\" at the top to update." },
  "continue-save": { zh: "继续已有联赛", en: "Continue a saved league" },
  "save-switch": { zh: "切换到这个", en: "Switch to this" },
  "save-current": { zh: "当前", en: "Current" },
  "save-broken": { zh: "读不了：{e}", en: "Can't read: {e}" },
  "save-line": { zh: "第 {s} 赛季 · 第 {r} / {t} 轮 · {n} 队", en: "Season {s} · Round {r} / {t} · {n} teams" },
  "save-updated": { zh: "上次改动 {d}", en: "Last changed {d}" },
  "no-saves": { zh: "没有别的存档", en: "No other saves" },
  "back-league": { zh: "← 返回当前联赛", en: "← Back to current league" },
  "seasons": { zh: "往季", en: "Past seasons" },
  "no-seasons": { zh: "还没有踢完的赛季", en: "No finished seasons yet" },
  "my-finish": { zh: "我的名次：第 {n}", en: "My finish: #{n}" },
  "final-table": { zh: "最终积分榜", en: "Final standings" },
  "th-season": { zh: "赛季", en: "Season" },
  "match-stats": { zh: "比赛统计", en: "Match stats" },
  "stats-basic-only": { zh: "这场只有基本数据（模拟赛或比赛导出文件不在了）", en: "Basic numbers only (simulated match, or the match export is gone)" },
  "stats-row-hint": { zh: "点球员那一行，展开他这场的全部数据", en: "Click a player's row to see all of his numbers" },
  "succ-of": { zh: "成功 / 尝试", en: "completed / attempted" },
  "sg-attack": { zh: "进攻", en: "Attack" },
  "sg-passing": { zh: "传球", en: "Passing" },
  "sg-possession": { zh: "控球", en: "Possession" },
  "sg-defending": { zh: "防守", en: "Defending" },
  "sg-gk": { zh: "门将", en: "Goalkeeping" },
  "sg-discipline": { zh: "纪律", en: "Discipline" },
  "del-league": { zh: "删除联赛", en: "Delete league" },
  "del-confirm": { zh: "删除当前联赛「{n}」？存档文件会一起删掉，撤销不回来。", en: "Delete the current league '{n}'? The save file goes with it. This cannot be undone." },
  "del-save": { zh: "删除", en: "Delete" },
  "del-save-aria": { zh: "删除存档「{n}」", en: "Delete save '{n}'" },
  "del-save-confirm": { zh: "删除存档「{n}」？存档文件会一起删掉，撤销不回来。", en: "Delete the save '{n}'? The file goes with it. This cannot be undone." },
  "del-save-done": { zh: "已删除「{n}」", en: "Deleted '{n}'" },
  "season-over": { zh: "赛季结束", en: "Season finished" },
  "champion": { zh: "冠军：", en: "Champions: " },
  "pts": { zh: "分", en: "pts" },
  "w-d-l": { zh: "{w} 胜 {d} 平 {l} 负", en: "{w}W {d}D {l}L" },
  "next-match": { zh: "下一场 · 第 {n} 轮", en: "Next match · Round {n}" },
  "vs": { zh: "VS", en: "VS" },
  "play-hint": { zh: "在 eFootball 里开一场友谊赛", en: "Play a friendly in eFootball" },
  "play-hint2": { zh: "踢完选「结束比赛」回主菜单，大约 5 秒后自动结算；联赛窗口开着的话，战报会自己弹出来。", en: "After the match, quit to the main menu; it settles automatically in about 5 seconds. If this window is open, the report pops up by itself." },
  "home-abbr": { zh: "（主）", en: " (home)" },
  "home-side": { zh: "主场", en: "Home" },
  "away-side": { zh: "客场", en: "Away" },
  "tile-next": { zh: "下一场", en: "Next match" },
  "tile-results": { zh: "赛果", en: "Results" },
  "open-table": { zh: "完整积分榜", en: "Full standings" },
  "open-scorers": { zh: "完整射手榜", en: "All scorers" },
  "open-assists": { zh: "完整助攻榜", en: "All assists" },
  "scout-opp": { zh: "看对手阵容", en: "Scout the opponent" },
  "pos-pts": { zh: "第 {p} 名 · {pts} 分", en: "#{p} · {pts} pts" },
  "lead-by": { zh: "领先第二名 {n} 分", en: "{n} pts clear at the top" },
  "behind": { zh: "落后榜首 {n} 分", en: "{n} pts behind the leader" },
  "top-scorer": { zh: "领跑：{n}，{g} 球", en: "Leading: {n}, {g} goals" },
  "top-assister": { zh: "领跑：{n}，{g} 次助攻", en: "Leading: {n}, {g} assists" },
  // 主页按 X 弹出的那一层 (R-137)
  "tile-boards": { zh: "射手 / 助攻", en: "Scorers & assists" },
  "open-boards": { zh: "完整榜单", en: "Full leaderboards" },
  "king-goals": { zh: "射手王：{n}，{g} 球", en: "Top scorer: {n}, {g} goals" },
  "king-assists": { zh: "助攻王：{n}，{g} 次", en: "Top assists: {n}, {g}" },
  "nx-intel": { zh: "对手情报", en: "Scouting report" },
  "nx-lineup": { zh: "我的阵型", en: "My line-up" },
  "nx-form": { zh: "近况", en: "Form" },
  "nx-recent": { zh: "最近 5 场", en: "Last 5 matches" },
  "nx-goals": { zh: "本季进球", en: "Top scorers this season" },
  "nx-goals-none": { zh: "本季还没人进球", en: "No goals yet this season" },
  "nx-met": { zh: "上次交手", en: "Last meeting" },
  "nx-met-none": { zh: "本季还没交过手", en: "Haven't met this season" },
  "nx-none": { zh: "本季还没踢过比赛", en: "No matches played yet this season" },
  // 存档的记忆 (R-162): 交手记录、宿敌、老朋友、里程碑
  "nx-h2h": { zh: "交手记录", en: "Head to head" },
  "nx-h2h-wdl": { zh: "你执教以来 {w} 胜 {d} 平 {l} 负", en: "Under you: W{w} D{d} L{l}" },
  "nx-h2h-none": { zh: "你还没和他们交过手", en: "You haven't faced them yet" },
  "nx-rival": { zh: "为什么是宿敌", en: "Why they're rivals" },
  "nx-old": { zh: "老朋友", en: "Old friends" },
  "rival": { zh: "宿敌", en: "Rival" },
  "rv-ko": { zh: "{s} {c} 淘汰赛交手 {n} 次", en: "{s} {c}: met {n}× in the knockouts" },
  "rv-race": { zh: "{s} 和你争冠", en: "{s}: title race with you" },
  "rv-rout": { zh: "{s} {c} {gf}–{ga}", en: "{s} {c}: {gf}–{ga}" },
  "rv-poach": { zh: "从你这签走了 {p}", en: "Signed {p} from you" },
  "old-apps": { zh: "为你踢过 {a} 场 {g} 球", en: "{a} apps, {g} goals for you" },
  "old-left": { zh: "{s} 从你这走的", en: "Left you in {s}" },
  "old-note": { zh: "老朋友 {p} 这次站在对面。", en: "Old friends on the other side: {p}." },
  "ms-apps": { zh: "为本队第 {n} 场", en: "{n} appearances for the club" },
  "ms-goals": { zh: "为本队第 {n} 球", en: "{n} goals for the club" },
  "ms-goals-1": { zh: "为本队的第一个进球", en: "First goal for the club" },
  "ms-debut": { zh: "新人首秀", en: "Debut" },
  "nt-milestone": { zh: "里程碑", en: "Milestone" },
  "nw-milestone": { zh: "{p}：{m}", en: "{p}: {m}" },
  // 「这场之后」(R-161)
  "af-title": { zh: "这场之后", en: "After the match" },
  "af-open": { zh: "看这场的战报", en: "Open the match report" },
  "af-pos": { zh: "联赛排名", en: "League position" },
  "af-conf": { zh: "董事会信任", en: "Board confidence" },
  "af-mood": { zh: "全队心情", en: "Squad mood" },
  "af-hurt": { zh: "伤停", en: "Injuries & bans" },
  "af-yellow": { zh: "下一场再吃黄牌就停赛", en: "One more booking next match means a ban" },
  // 不败赛季彩蛋 (R-165)
  "ub-kicker": { zh: "不败赛季", en: "Invincible season" },
  "ub-preview": { zh: "预览 · 比分和出场数是编的", en: "Preview · scores and appearances are made up" },
  "dv-unbeaten": { zh: "预览不败专场", en: "Preview the invincible ceremony" },
  "ub-run-title": { zh: "整季，一场未败", en: "A whole season without defeat" },
  "ub-w": { zh: "胜", en: "W" },
  "ub-d": { zh: "平", en: "D" },
  "ub-l": { zh: "负", en: "L" },
  "ub-ring-title": { zh: "{n} 个人，一起走完这一季", en: "{n} players, one unbeaten season" },
  "ub-cap": { zh: "联赛出场 {a} · 进球 {g}", en: "{a} league apps · {g} goals" },
  "ub-xi-title": { zh: "不败的首发", en: "The unbeaten XI" },
  "ub-big": { zh: "不败", en: "Invincible" },
  "ub-stats": { zh: "{w} 胜 {d} 平 0 负 · 进 {gf} 失 {ga} · {p} 分", en: "W{w} D{d} L0 · {gf}–{ga} · {p} pts" },
  "ub-champ": { zh: "而且是冠军", en: "And champions" },
  "ub-shield": { zh: "董事会：到 {s} 为止，你的信任只升不降。", en: "The board: until {s}, your confidence can only go up." },
  "bd-shield": { zh: "不败光环：到 {s} 为止，信任只升不降，不会被解雇。", en: "Invincible aura: until {s}, confidence only goes up and you can't be sacked." },
  "nw-board_shield": { zh: "整季不败。董事会：到 {s} 为止，你的信任只升不降。", en: "A whole season unbeaten. The board: until {s}, your confidence can only go up." },
  "fit-yc": { zh: "黄牌", en: "Yellow" },
  "af-ms": { zh: "里程碑", en: "Milestones" },
  "af-quiet": { zh: "名次、信任度都没动。", en: "Nothing moved." },
  "mk-x-offers": { zh: "给你的报价", en: "Offers for your players" },
  "mk-x-base": { zh: "合同和转会", en: "Contracts & transfers" },
  "mk-x-none": { zh: "现在没有报价", en: "No offers right now" },
  "mk-x-moves": { zh: "本队进出", en: "In & out" },
  "mk-x-moves-none": { zh: "本季还没有进出", en: "No ins or outs this season" },
  "mk-x-loan": { zh: "租借", en: "Loan" },
  "tr-x-grow": { zh: "本季成长", en: "Growth this season" },
  "tr-x-base": { zh: "在练的人", en: "In training" },
  "hn-x-last": { zh: "{s} 颁奖", en: "{s} awards" },
  "hn-x-race": { zh: "本季候选", en: "This season's race" },
  "cups-x-others": { zh: "其他杯赛", en: "Other cups" },
  "lg-x-leaders": { zh: "领头羊", en: "Leaders" },
  "lg-x-boot": { zh: "射手王", en: "Top scorers" },
  "lg-x-unplayed": { zh: "还没开赛", en: "Not started" },
  "nt-x-next": { zh: "接下来的比赛", en: "Coming up" },
  "nt-x-squad": { zh: "这次的名单", en: "Current squad" },
  "nt-x-group": { zh: "小组积分", en: "Group table" },
  "nt-x-windows": { zh: "这季的国际比赛日", en: "International windows this season" },
  "nt-x-tourn": { zh: "接下来的大赛", en: "Upcoming tournaments" },
  "squad-line": { zh: "{a} 人出过场 · 共进 {g} 球", en: "{a} players used · {g} goals" },
  "my-last": { zh: "我的比赛：{h} {s} {a}", en: "My match: {h} {s} {a}" },
  "home": { zh: "主页", en: "Home" },
  "cancel": { zh: "取消", en: "Cancel" },
  "sound-on": { zh: "音效：开", en: "Sound: on" },
  "sound-off": { zh: "音效：关", en: "Sound: off" },
  "hint-ok": { zh: "确认", en: "Select" },
  "hint-back": { zh: "返回", en: "Back" },
  "hint-edit": { zh: "编辑", en: "Edit" },
  "hint-adjust": { zh: "调整", en: "Adjust" },
  "hint-step10": { zh: "±10 格", en: "±10 steps" },
  "hint-done": { zh: "完成", en: "Done" },
  "hint-switch": { zh: "切换栏目", en: "Switch" },
  "hint-tabs": { zh: "切换标签", en: "Tabs" },
  "hint-plan": { zh: "换方案", en: "Plan" },
  "hint-page": { zh: "翻页", en: "Page" },
  // 一屏一页 (R-20): 长页面拆成的标签
  "loading": { zh: "正在载入…", en: "Loading…" },
  "no-data": { zh: "还没有数据", en: "No data yet" },
  "boards": { zh: "数据榜", en: "Leaderboards" },
  "tab-summary": { zh: "概况", en: "Summary" },
  "key-stats": { zh: "主要数据", en: "Key stats" },
  "motm": { zh: "本场最佳", en: "Player of the match" },
  "goals-list": { zh: "进球", en: "Goals" },
  "tab-overview": { zh: "概览", en: "Overview" },
  "tab-skills": { zh: "技能与风格", en: "Skills & style" },
  "tab-profile": { zh: "档案", en: "Profile" },
  "tab-my-games": { zh: "我的比赛", en: "My games" },
  "tab-oneclick": { zh: "一键开档", en: "From a league" },
  "abilities": { zh: "能力值", en: "Abilities" },
  "top-5": { zh: "前五名", en: "Top 5" },
  "hint-game": { zh: "长按回游戏", en: "Hold: back to game" },
  "buff-on": { zh: "你已亲手连胜 {n} 场：这一场对手全队能力 +{d}（连胜暗改）。", en: "You've won {n} in a row: this match the opponent's whole squad gets +{d} to every ability (winning-streak handicap)." },
  "buff-nt": { zh: "你已亲手连胜 {n} 场。这一场是国家队比赛，对手不加强；下一场俱乐部比赛对手全队能力 +{d}（连胜暗改）。", en: "You've won {n} in a row. This is a national-team match, so the opponent gets no handicap; in your next club match the opponent's whole squad gets +{d} (winning-streak handicap)." },
  "buff-soon": { zh: "亲手连胜 {n} 场。再赢 {k} 场之后，对手全队能力会 +{d}（连胜暗改）。", en: "{n} wins in a row. Win {k} more and from then on the opponent's whole squad gets +{d} (winning-streak handicap)." },
  "buff-applied": { zh: "连胜暗改已生效：这一场对手全队能力 +{d}（你已亲手连胜 {n} 场）", en: "Winning-streak handicap is on: the opponent's whole squad is +{d} this match ({n} wins in a row)" },
  "buff-tag": { zh: "对手 +{d}（连胜暗改）", en: "Opponent +{d} (streak handicap)" },
  // 连胜加难的三种加法 (R-181): 更拼 (默认) / 全队 +10 / 关
  "buff-on-fierce": { zh: "你已亲手连胜 {n} 场：这一场对手更拼（体力、侵略性、防守参与、身体对抗加强，技术不变）。踢完你上场的人体能多掉、更容易受伤，记得轮换。", en: "You've won {n} in a row: this opponent will be fired up (stamina, aggression, defensive engagement and physical contact boosted, technique unchanged). Your players who play will tire more and get injured more easily — rotate." },
  "buff-nt-fierce": { zh: "你已亲手连胜 {n} 场。这一场是国家队比赛，对手不加强；下一场俱乐部比赛对手会更拼。", en: "You've won {n} in a row. This is a national-team match, so no handicap; your next club opponent will be fired up." },
  "buff-soon-fierce": { zh: "亲手连胜 {n} 场。再赢 {k} 场之后，对手会更拼：你的人踢完更累、更容易受伤。", en: "{n} wins in a row. Win {k} more and opponents get fired up: your players tire more and get injured more easily." },
  "buff-off-note": { zh: "亲手连胜 {n} 场。连胜加难已关。", en: "{n} wins in a row. The streak handicap is off." },
  "buff-applied-fierce": { zh: "连胜加难已生效：这一场对手更拼（你已亲手连胜 {n} 场）", en: "Streak handicap is on: this opponent is fired up ({n} wins in a row)" },
  "buff-tag-fierce": { zh: "对手更拼（连胜加难）", en: "Opponent fired up (streak handicap)" },
  "buff-mode-fierce": { zh: "加难：更拼", en: "Handicap: fired up" },
  "buff-mode-plus10": { zh: "加难：全队 +10", en: "Handicap: +10" },
  "buff-mode-off": { zh: "加难：关", en: "Handicap: off" },
  "buff-mode-tip": { zh: "连胜 3 场以后怎么给对手加难，点一下换一种", en: "How opponents are boosted after a 3-win streak; click to switch" },
  "buff-mode-done": { zh: "连胜加难改成：{m}", en: "Streak handicap: {m}" },
  "team-rating": { zh: "模拟用：进攻 {a}（其中技能 {as}）· 防守 {d}（其中技能 {ds}）", en: "In simulations: attack {a} (skills {as}) · defence {d} (skills {ds})" },
  "team-rating-w": { zh: "阵容攻防：进攻 {a}（其中技能 {as}）· 防守 {d}（其中技能 {ds}）。模拟看 Elo，这两个数只管伤停、轮换时比全主力差多少", en: "Squad: attack {a} (skills {as}) · defence {d} (skills {ds}). Simulations use Elo; these only measure how much weaker an injured or rotated XI is" },
  "to-game": { zh: "进入游戏", en: "Go to game" },
  "ml-exit": { zh: "退出", en: "Exit" },
  "ml-nav-home": { zh: "主页", en: "Home" },
  "ml-nav-report": { zh: "战报", en: "Report" },
  "ml-last": { zh: "上一场", en: "Last match" },
  "ml-report-go": { zh: "战报 ›", en: "Report ›" },
  "rp-played": { zh: "出场球员", en: "Players used" },
  "ml-nav-squad": { zh: "阵容", en: "Squad" },
  "tm-tier": { zh: "品质", en: "Tier" },
  "tm-reserve": { zh: "库存 {n}", en: "Stock {n}" },
  "tm-reserve-h": { zh: "库存球员", en: "Players in stock" },
  "ml-tap-pin": { zh: "点击光点，进入比赛", en: "Tap the light to enter the match" },
  "ml-entering": { zh: "正在进入比赛…", en: "Entering the match…" },
  "sp-title": { zh: "开始独立大师联赛赛季", en: "Start an Independent Master League season" },
  "sp-sub": { zh: "选一个联赛和你的球队；赛季里的比赛都用你的大师联赛阵容去踢。", en: "Pick a league and your club; every match is played with your Master League squad." },
  "sp-pick": { zh: "先选一支球队", en: "Pick a club first" },
  "sp-start": { zh: "开始赛季", en: "Start season" },
  "sp-fail": { zh: "没能开始赛季，请重试", en: "Could not start the season, try again" },
  "sp-fail-season-active": { zh: "已经有一个赛季在进行", en: "A season is already running" },
  "sp-fail-no-ml-profile": { zh: "还没有大师联赛存档", en: "No Master League save yet" },
  "ml-empty-title": { zh: "还没有独立大师联赛赛季", en: "No Independent Master League season yet" },
  "ml-empty-sub": { zh: "建队和选秀在后续版本开放。", en: "Team building and the draft come in a later version." },
  "ml-h": { zh: "主", en: "H" },
  "ml-a": { zh: "客", en: "A" },
  "game-launching": { zh: "游戏没开，正在通过 Steam 启动 eFootball…", en: "The game isn't running; launching eFootball via Steam…" },
  "game-starting": { zh: "游戏正在启动，等窗口出来再切", en: "The game is starting; switch once its window appears" },
  "game-failed": { zh: "Windows 没让切到游戏，点一下任务栏里的 eFootball", en: "Windows blocked the switch; click eFootball in the taskbar" },
  "game-unsupported": { zh: "只有 Windows 上能切到游戏", en: "Switching to the game only works on Windows" },
  // 真实日历生涯 (R-18)
  "world-title": { zh: "真实日历生涯", en: "Real-calendar career" },
  "world-sub": { zh: "游戏里欧洲 15 个联赛同时开踢，按 2026/27 的真实日历：周末联赛、周中欧冠和杯赛，国家队比赛日停赛；欧洲杯、世界杯到时候自动进行。", en: "All 15 European leagues in the game run at once on the real 2026/27 calendar: league weekends, Champions League and cup midweeks, breaks for international windows. The EURO and World Cup happen when they are due." },
  "world-pick": { zh: "选联赛，再点「执教」", en: "Pick a league, then Manage" },
  "world-start": { zh: "执教{t}，开始 2026/27 赛季", en: "Manage {t} and start 2026/27" },
  "world-creating": { zh: "正在排整个赛季的赛程（15 个联赛、杯赛、欧冠），几秒钟…", en: "Building the whole season (15 leagues, cups, Champions League)…" },
  "world-tag": { zh: "真实日历", en: "Real calendar" },
  "comp-UCL": { zh: "欧冠", en: "Champions League" },
  "comp-FAC": { zh: "足总杯", en: "FA Cup" },
  "comp-EFL": { zh: "联赛杯", en: "League Cup" },
  "comp-CDR": { zh: "国王杯", en: "Copa del Rey" },
  "comp-SCE": { zh: "西班牙超级杯", en: "Supercopa" },
  "comp-CIT": { zh: "意大利杯", en: "Coppa Italia" },
  "comp-CDF": { zh: "法国杯", en: "Coupe de France" },
  "comp-UEL": { zh: "欧联", en: "Europa League" },
  "comp-USC": { zh: "欧洲超级杯", en: "UEFA Super Cup" },
  "comp-KNV": { zh: "荷兰杯", en: "KNVB Cup" },
  "comp-TDP": { zh: "葡萄牙杯", en: "Taça de Portugal" },
  "comp-SUI": { zh: "瑞士杯", en: "Swiss Cup" },
  "comp-TUR": { zh: "土耳其杯", en: "Turkish Cup" },
  "comp-SCO": { zh: "苏格兰杯", en: "Scottish Cup" },
  "comp-DBU": { zh: "丹麦杯", en: "Danish Cup" },
  "comp-BEL": { zh: "比利时杯", en: "Belgian Cup" },
  "comp-CSH": { zh: "社区盾", en: "Community Shield" },
  "comp-SCI": { zh: "意大利超级杯", en: "Supercoppa Italiana" },
  "comp-TDC": { zh: "法国超级杯", en: "Trophée des Champions" },
  "comp-JCS": { zh: "荷兰超级杯", en: "Johan Cruijff Schaal" },
  "comp-STP": { zh: "葡萄牙超级杯", en: "Supertaça" },
  "comp-TSC": { zh: "土耳其超级杯", en: "Turkish Super Cup" },
  "comp-BSC": { zh: "比利时超级杯", en: "Belgian Super Cup" },
  "comp-PO": { zh: "{l}升级附加赛", en: "{l} promotion play-offs" },
  // 美职联季后赛 (R-171): 第 1 季两段各一次 (2026 过渡赛季 / 2027 冲刺赛季), 以后每季一次
  "comp-MC603": { zh: "美职联杯", en: "MLS Cup" },
  "comp-MC603T": { zh: "美职联杯（2026 过渡赛季）", en: "MLS Cup (2026 transition season)" },
  // 一年一季的联赛 (R-171 第 2 段): 阿根廷、哥伦比亚上下半年各一个冠军, 美冠季后赛; 开档那年 8–12 月是过渡赛季
  "comp-MC152T": { zh: "阿根廷联赛冠军（2026 过渡赛季）", en: "Argentine champions (2026 transition season)" },
  "comp-MC152A": { zh: "阿根廷 Apertura 冠军", en: "Torneo Apertura (Argentina)" },
  "comp-MC152C": { zh: "阿根廷 Clausura 冠军", en: "Torneo Clausura (Argentina)" },
  "comp-MC576T": { zh: "哥伦比亚联赛决赛（2026 过渡赛季）", en: "Colombian final (2026 transition season)" },
  "comp-MC576A": { zh: "哥伦比亚 Apertura 决赛", en: "Torneo Apertura final (Colombia)" },
  "comp-MC576C": { zh: "哥伦比亚 Finalización 决赛", en: "Torneo Finalización final (Colombia)" },
  "comp-MC635T": { zh: "美冠季后赛（2026 过渡赛季）", en: "USL Championship play-offs (2026 transition season)" },
  "comp-MC635": { zh: "美冠季后赛", en: "USL Championship play-offs" },
  // 洲际杯赛 (R-171 第 3 段): 解放者杯 / 南美杯 / 南美优胜者杯照年份 (CLI2027…), 亚冠、中北美冠军杯照赛季
  "comp-CLI": { zh: "解放者杯", en: "Copa Libertadores" },
  "comp-SUD": { zh: "南美杯", en: "Copa Sudamericana" },
  "comp-REC": { zh: "南美优胜者杯", en: "Recopa Sudamericana" },
  "comp-ACLE": { zh: "亚冠精英联赛", en: "AFC Champions League Elite" },
  "comp-ACL2": { zh: "亚冠二级联赛", en: "AFC Champions League Two" },
  "comp-CCC": { zh: "中北美冠军杯", en: "CONCACAF Champions Cup" },
  "comp-cont-year": { zh: "{y} {c}", en: "{y} {c}" },
  "cont-cut": { zh: "前 {n} 名出线", en: "Top {n} advance" },
  "cont-sub-CLI": { zh: "南美最高级别的俱乐部杯赛。游戏里有巴西、阿根廷、智利、哥伦比亚的队，按现实名额参加；队少，小组赛缩成 16 队", en: "South America's top club cup. Clubs from Brazil, Argentina, Chile and Colombia enter on real-world slots; with fewer clubs the group stage has 16 teams" },
  "cont-sub-SUD": { zh: "南美第二级别的杯赛：各联赛排在解放者杯名额后面的队参加，解放者杯淘汰的队也会转进来", en: "South America's second club cup: the next clubs in each league, plus Libertadores drop-outs" },
  "cont-sub-REC": { zh: "上一年的解放者杯冠军对南美杯冠军，2 月踢两回合", en: "Last year's Libertadores winners against the Sudamericana winners, two legs in February" },
  "cont-sub-ACLE": { zh: "亚洲最高级别的俱乐部杯赛。游戏里只有东区的日本、韩国、泰国、马来西亚，所以只踢东区 16 队", en: "Asia's top club cup. Only East-region nations are in the game (Japan, Korea, Thailand, Malaysia), so it is the 16-team East region" },
  "cont-sub-ACL2": { zh: "亚洲第二级别的俱乐部杯赛，踢东区的 4 个小组", en: "Asia's second club cup: the four East-region groups" },
  "cont-sub-CCC": { zh: "中北美俱乐部最高赛事。游戏里只有美职联和美冠的队，16 队从十六强开始", en: "The CONCACAF club championship. Only MLS and USL clubs are in the game: 16 teams from the round of 16" },
  "lg-cut-final": { zh: "第 1 名进决赛", en: "Winner goes to the final" },
  "st-CSF": { zh: "分区半决赛", en: "Conference semi-final" },
  "st-CF": { zh: "分区决赛", en: "Conference final" },
  "lg-cut": { zh: "前 {n} 名进季后赛", en: "Top {n} make the play-offs" },
  "comp-PO343": { zh: "法国升降级附加赛", en: "Ligue 1 / Ligue 2 play-offs" },
  "comp-EURO": { zh: "欧洲杯", en: "EURO" },
  "comp-WC": { zh: "世界杯", en: "World Cup" },
  "st-MD": { zh: "联赛阶段第 {n} 轮", en: "League phase MD{n}" },
  "st-PO": { zh: "资格附加赛", en: "Qualifying play-off" },
  "st-wait": { zh: "等抽签", en: "Awaiting draw" },
  "st-KPO": { zh: "淘汰赛附加赛", en: "Knockout play-off" },
  "st-PRE": { zh: "预选轮", en: "Preliminary round" },
  "st-PO1": { zh: "附加赛第一轮", en: "Play-off round 1" },
  "st-PO2": { zh: "附加赛第二轮", en: "Play-off round 2" },
  "by-seed": { zh: "打平，联赛名次高的晋级", en: "Level: higher league finish goes through" },
  "cup-direct": { zh: "联赛第 3 名领先第 4 名超过 14 分，附加赛不踢，第 3 名直接升级", en: "3rd finished more than 14 points clear of 4th: no play-offs, 3rd promoted directly" },
  "st-R1": { zh: "第一轮", en: "First round" },
  "st-R2": { zh: "第二轮", en: "Second round" },
  "st-R3": { zh: "第三轮", en: "Third round" },
  "st-R4": { zh: "第四轮", en: "Fourth round" },
  "st-R5": { zh: "第五轮", en: "Fifth round" },
  "st-R64": { zh: "64 强", en: "Round of 64" },
  "st-R32": { zh: "32 强", en: "Round of 32" },
  "st-R16": { zh: "16 强", en: "Round of 16" },
  "st-QF": { zh: "8 强", en: "Quarter-final" },
  "st-SF": { zh: "半决赛", en: "Semi-final" },
  "st-F": { zh: "决赛", en: "Final" },
  "st-3P": { zh: "三四名决赛", en: "Third-place play-off" },
  "st-G": { zh: "小组赛第 {n} 轮", en: "Group matchday {n}" },
  "st-Q1": { zh: "预选赛第一阶段", en: "First stage" },
  "st-Q2": { zh: "预选赛第二阶段", en: "Second stage" },
  "st-Q3": { zh: "预选赛第三阶段", en: "Third stage" },
  "st-GS": { zh: "小组赛", en: "Group stage" },
  "st-LS": { zh: "联赛阶段", en: "League stage" },
  "leg-1": { zh: "首回合", en: "1st leg" },
  "leg-2": { zh: "次回合", en: "2nd leg" },
  "first-leg": { zh: "首回合 {a}–{b}", en: "1st leg {a}–{b}" },
  "agg": { zh: "总比分 {a}–{b}", en: "Agg. {a}–{b}" },
  "et": { zh: "加时 {a}–{b}", en: "Extra time {a}–{b}" },
  "pens": { zh: "点球 {a}–{b}", en: "Penalties {a}–{b}" },
  "neutral": { zh: "中立场地", en: "Neutral venue" },
  "postponed": { zh: "改期", en: "Rescheduled" },
  "through": { zh: "{t}晋级", en: "{t} through" },
  "decide-title": { zh: "打平了：谁晋级？", en: "Level: who went through?" },
  "decide-sub": { zh: "你在游戏里踢平了（{s}）。点球或加时谁赢了，就点谁；比赛统计里认不出点球大战，所以要你说一声。", en: "You drew in the game ({s}). Click whoever won on penalties or in extra time; the match stats can't tell a shoot-out yet." },
  "decide-win": { zh: "{t} 晋级", en: "{t} went through" },
  "tile-ucl": { zh: "欧冠", en: "Champions League" },
  "tile-uel": { zh: "欧联", en: "Europa League" },
  "tile-cups": { zh: "杯赛", en: "Cups" },
  "tile-leagues": { zh: "各国联赛", en: "Leagues" },
  "tile-national": { zh: "国家队", en: "Internationals" },
  "calendar": { zh: "赛历", en: "Calendar" },
  "calendar-sub": { zh: "你这季的每一场，和中间的国家队比赛日、各项决赛", en: "Every match you have this season, plus international windows and finals" },
  "ev-intl": { zh: "国际比赛日", en: "International window" },
  "ev-final": { zh: "{c}决赛", en: "{c} final" },
  "ev-league_start": { zh: "{c}开赛", en: "{c} starts" },
  "ev-league_end": { zh: "{c}收官", en: "{c} ends" },
  "ev-tournament": { zh: "{y} 年{c}", en: "{c} {y}" },
  "ucl-title": { zh: "欧冠", en: "Champions League" },
  "ucl-sub": { zh: "36 队一张总表，每队 8 场；前 8 直进 16 强，9–24 名打附加赛，25–36 名出局。之后两回合淘汰，决赛单场。", en: "One 36-team table, 8 games each; top 8 go to the round of 16, 9–24 play off, 25–36 are out. Two-legged knockouts, one-off final." },
  "ucl-league": { zh: "联赛阶段", en: "League phase" },
  "ucl-ko": { zh: "淘汰赛", en: "Knockout" },
  "ucl-mine": { zh: "你的联赛阶段 8 场", en: "Your 8 league-phase games" },
  "ucl-replaced": { zh: "真实 2026/27 欧冠有 10 队游戏里没有，换成了：", en: "10 real 2026/27 clubs are not in the game; replaced by:" },
  "ucl-winner": { zh: "{t} 夺得欧冠", en: "{t} won the Champions League" },
  "ucl-not-in": { zh: "你这季没踢欧冠。", en: "You are not in the Champions League this season." },
  "uel-title": { zh: "欧联", en: "Europa League" },
  "uel-sub": { zh: "赛制和欧冠一样：36 队一张总表，每队 8 场，周四踢。名额给各国杯赛冠军和联赛名次，再加欧冠资格附加赛的负者；冠军下季进欧冠。", en: "Same format as the Champions League: one 36-team table, 8 games each, on Thursdays. Places go to domestic cup winners and league finishers, plus the Champions League play-off losers; the winner goes into next season's Champions League." },
  "uel-winner": { zh: "{t} 夺得欧联", en: "{t} won the Europa League" },
  "uel-not-in": { zh: "你这季没踢欧联。", en: "You are not in the Europa League this season." },
  "uel-from-ucl": { zh: "欧冠附加赛输了转来的：", en: "Dropped in from the Champions League play-offs:" },
  "uel-waiting": { zh: "欧冠资格附加赛踢完（8 月底）再凑齐 36 队抽签。已经确定的 {n} 队：", en: "The draw waits for the Champions League play-offs (late August). {n} clubs are already in:" },
  "cups-title": { zh: "杯赛", en: "Cups" },
  "cups-sub": { zh: "只有游戏里有的两级球队参加：前几轮自动跳过，凑不成对就让种子队轮空", en: "Only the two tiers in the game take part: early rounds are skipped, top seeds get byes to even out the draw" },
  "cup-byes": { zh: "轮空：{n} 队", en: "Byes: {n}" },
  "cup-skipped": { zh: "这一轮不用踢（队数不够）", en: "Not needed (too few teams)" },
  "cup-undrawn": { zh: "还没抽签 · {d}", en: "Not drawn yet · {d}" },
  "cup-winner": { zh: "冠军：{t}", en: "Winner: {t}" },
  "leagues-title": { zh: "各国联赛", en: "Leagues" },
  "divs-title": { zh: "各级联赛", en: "Divisions" },
  "cups-sub-custom": { zh: "两级所有球队参加，单场淘汰，平局加时点球，低级别的队主场；凑不成对就让种子队轮空", en: "Every club from both divisions: one-off ties, extra time and penalties, lower-tier side at home; top seeds get byes to even out the draw" },
  "national-title": { zh: "国家队", en: "Internationals" },
  "national-sub": { zh: "欧国联、各洲预选赛和洲际附加赛在国际比赛日踢，欧洲杯、世界杯在夏天；每个窗口按国籍从全世界俱乐部征召", en: "Nations League, qualifiers and the play-off tournament run in the international windows, the EURO and World Cup in summer; every window each nation calls up its best players from clubs worldwide" },
  "ic-NL": { zh: "欧国联 {y}", en: "Nations League {y}" },
  "ic-EQ": { zh: "{y} 欧洲杯预选赛", en: "EURO {y} qualifying" },
  "ic-WQ": { zh: "{y} 世界杯预选赛 · {c}", en: "World Cup {y} qualifying · {c}" },
  "ic-ICP": { zh: "{y} 世界杯洲际附加赛", en: "World Cup {y} play-off tournament" },
  "ics-NL": { zh: "欧国联", en: "Nations League" },
  "ics-EQ": { zh: "欧洲杯预选赛", en: "EURO qualifying" },
  "ics-WQ": { zh: "世预赛 · {c}", en: "WCQ · {c}" },
  "ics-ICP": { zh: "洲际附加赛", en: "Play-off tournament" },
  "conf-UEFA": { zh: "欧洲", en: "Europe" },
  "conf-AFC": { zh: "亚洲", en: "Asia" },
  "conf-CAF": { zh: "非洲", en: "Africa" },
  "conf-CONCACAF": { zh: "中北美", en: "N. & C. America" },
  "conf-CONMEBOL": { zh: "南美", en: "South America" },
  "conf-OFC": { zh: "大洋洲", en: "Oceania" },
  "nst-LP": { zh: "联赛阶段", en: "League phase" },
  "nst-A": { zh: "联赛阶段", en: "League phase" },
  "nst-QF": { zh: "八强", en: "Quarter-finals" },
  "nst-PR": { zh: "升降级附加赛", en: "Promotion/relegation play-offs" },
  "nst-SF": { zh: "半决赛", en: "Semi-finals" },
  "nst-3P": { zh: "三四名决赛", en: "Third-place play-off" },
  "nst-F": { zh: "决赛", en: "Final" },
  "nst-G": { zh: "小组赛", en: "Group stage" },
  "nst-PO": { zh: "附加赛", en: "Play-offs" },
  "nst-POS": { zh: "附加赛半决赛", en: "Play-off semi-finals" },
  "nst-POF": { zh: "附加赛决赛", en: "Play-off finals" },
  "nst-L": { zh: "循环赛", en: "Round robin" },
  "nst-R2": { zh: "第二阶段", en: "Second round" },
  "nst-R3": { zh: "第三阶段", en: "Third round" },
  "nst-R4": { zh: "第四阶段（赛会制）", en: "Fourth round (one venue)" },
  "nst-R5": { zh: "第五阶段", en: "Fifth round" },
  "nst-FR": { zh: "最终轮", en: "Final round" },
  "nst-R32": { zh: "32 强", en: "Round of 32" },
  "nst-R16": { zh: "16 强", en: "Round of 16" },
  "ng-tier": { zh: "{t} 级第 {n} 组", en: "League {t} · Group {n}" },
  "ng-letter": { zh: "{g} 组", en: "Group {g}" },
  "ng-num": { zh: "第 {n} 组", en: "Group {n}" },
  "nat-sched": { zh: "日程", en: "Schedule" },
  "nat-window": { zh: "国际比赛日", en: "International window" },
  "nat-quiet": { zh: "没有正式比赛", en: "No competitive matches" },
  "nat-qualified": { zh: "出线", en: "Qualified" },
  "nat-playoff": { zh: "去洲际附加赛", en: "To the play-off tournament" },
  "nat-progress": { zh: "已踢 {a} / {b} 场", en: "{a} of {b} played" },
  "nat-next": { zh: "下一场 {d}", en: "Next {d}" },
  "nat-skipped": { zh: "读档时这项赛事已经开打了，没有踢；出线按国家队 Elo 补出。", en: "This competition was already under way when the save was loaded, so it wasn't played; qualifiers were filled by national-team Elo." },
  "nat-tbd": { zh: "抽签还没做（等前一阶段踢完）", en: "Not drawn yet (waiting for the previous stage)" },
  "nat-agg": { zh: "总比分 {a}–{b}", en: "Agg. {a}–{b}" },
  "nat-champ": { zh: "冠军 {w}", en: "Winner {w}" },
  "nat-comps": { zh: "国家队赛事", en: "Competitions" },
  "ov-title": { zh: "全部栏目", en: "All sections" },
  "ov-sub": { zh: "方向键选，确认跳过去", en: "Pick one and jump straight to it" },
  "ov-go": { zh: "跳过去", en: "Go" },
  "ov-close": { zh: "关上", en: "Close" },
  "nt-kicker": { zh: "你执教的国家队", en: "Your national team" },
  "nt-note": { zh: "国家队的比赛也是你的下一场：可以进游戏亲手踢（开球时征召名单和首发写进游戏里的这支国家队），也可以模拟。", en: "National-team matches are your matches too: play them in eFootball (the call-up and starting XI are written into this national team at kick-off) or simulate." },
  "nt-next-is": { zh: "下一场 {d}", en: "next match {d}" },
  "nt-callup": { zh: "征召名单", en: "Call-up" },
  "nt-callup-sub": { zh: "从游戏里所有俱乐部按国籍挑，16–26 人；不挑就由 AI 按总评挑。点一下加进来 / 拿掉，保存后这个窗口还没踢的比赛马上换。", en: "Pick 16–26 players of this nationality from every club in the game, or let the AI pick by rating. Click to add or drop; saving applies to this window's remaining matches straight away." },
  "nt-squad": { zh: "名单", en: "Squad" },
  "nt-squad-n": { zh: "{n} / {m} 人", en: "{n} of {m}" },
  "nt-pool": { zh: "能征召的", en: "Eligible" },
  "nt-pool-n": { zh: "共 {n} 人", en: "{n} players" },
  "nt-save": { zh: "保存名单", en: "Save squad" },
  "nt-auto": { zh: "交给 AI 挑", en: "Let the AI pick" },
  "nt-custom": { zh: "现在用的是你挑的名单", en: "Using your squad" },
  "nt-ai": { zh: "现在用的是 AI 挑的名单", en: "Using the AI's squad" },
  "nt-saved": { zh: "名单存好了", en: "Squad saved" },
  "nt-full": { zh: "名单最多 {m} 人", en: "At most {m} players" },
  "nt-resign": { zh: "辞去国家队主帅", en: "Resign" },
  "nt-resign-q": { zh: "辞去{t}主帅？之后要等别的国家队来邀请。", en: "Resign as {t} coach? You'll have to wait for another offer." },
  "nt-accept": { zh: "接受", en: "Accept" },
  "nt-decline": { zh: "拒绝", en: "Decline" },
  "nt-no-job": { zh: "你现在没执教国家队。国家队换帅时，按你的俱乐部的实力会有邀请找上门。", en: "You don't coach a national team. When one changes coach, you may get an offer depending on your club's standing." },
  "nt-offer-why-change": { zh: "换帅，想请你去（{d} 前答复）", en: "Changing coach and wants you (reply by {d})" },
  "nt-offer-why-not_qualified": { zh: "没打进大赛，换帅（{d} 前答复）", en: "Missed the tournament and wants you (reply by {d})" },
  "nt-offer-why-group_exit": { zh: "大赛小组赛出局，换帅（{d} 前答复）", en: "Out in the group stage and wants you (reply by {d})" },
  "todo-nt": { zh: "国家队邀请 {n}", en: "{n} national-team offer(s)" },
  "nw-nt_offer": { zh: "{t} 邀请你出任主帅", en: "{t} want you as their coach" },
  "nw-nt_hired": { zh: "你出任 {t} 主帅", en: "You are the new {t} coach" },
  "nw-nt_left": { zh: "你不再执教 {t}", en: "You are no longer {t} coach" },
  "nt-ntjob": { zh: "国家队", en: "National team" },
  "setup-nt": { zh: "兼任国家队", en: "National team" },
  "setup-nt-none": { zh: "不兼任", en: "None" },
  "setup-nt-pick": { zh: "选一支", en: "Choose" },
  "setup-nt-head": { zh: "选一支国家队", en: "Choose a national team" },
  "setup-nt-hint": { zh: "可以不选：之后国家队换帅时也可能收到邀请", en: "Optional: offers may come later when a nation changes coach" },
  "nat-upcoming": { zh: "接下来", en: "Coming up" },
  "nat-after": { zh: "{s} 赛季之后", en: "after {s}" },
  "nat-none": { zh: "还没办过。", en: "None played yet." },
  "nat-winner": { zh: "冠军 {w} · 亚军 {r}", en: "Winner {w} · runner-up {r}" },
  "season-done": { zh: "{s} 赛季踢完了", en: "The {s} season is over" },
  "ucl-pos": { zh: "第 {p} / 36", en: "{p} / 36" },
  "kickoff": { zh: "开始比赛", en: "Kick off" },
  "ko-note": { zh: "在 eFootball 里开一场友谊赛，两边选{h}和{a}，谁主谁客都行。踢完回主菜单，这边自动结算。", en: "In eFootball, start a friendly with {h} and {a}; either side can be home. Quit to the main menu afterwards and the result settles here automatically." },
  "ko-failed": { zh: "没能切到游戏：{e}", en: "Couldn't switch to the game: {e}" },
  "sim-mine": { zh: "模拟这场", en: "Simulate" },
  "manual-in": { zh: "手动录入", en: "Manual" },
  "top-rated": { zh: "两队评分前三", en: "Top rated" },
  "no-goals": { zh: "没进球", en: "No goals" },
  "manual-why": { zh: "比赛导出没接上时，自己填比分", en: "Enter the score yourself if the match export didn't come through" },
  "next-more": { zh: "更多", en: "More" },
  "next-less": { zh: "收起", en: "Less" },
  "mh": { zh: "主", en: "H" },
  "ma": { zh: "客", en: "A" },
  "ok": { zh: "确定", en: "OK" },
  "need-score": { zh: "两边比分都要填 0–99 的整数", en: "Enter both scores as whole numbers 0–99" },
  "src-played": { zh: "实战", en: "Played" },
  "src-manual": { zh: "手动", en: "Manual" },
  "src-sim": { zh: "模拟", en: "Sim" },
  "results": { zh: "赛果", en: "Results" },
  "no-results": { zh: "还没有比赛结果", en: "No results yet" },
  "round-results": { zh: "第 {n} 轮赛果", en: "Round {n} results" },
  "history": { zh: "历史对局", en: "Match history" },
  "back-to": { zh: "返回 {n}", en: "Back to {n}" },
  "th-player": { zh: "球员", en: "Player" },
  "th-pos": { zh: "位置", en: "Pos" },
  "th-apps": { zh: "出场", en: "Apps" },
  "th-goals": { zh: "进球", en: "Goals" },
  "th-rating": { zh: "平均评分", en: "Avg rating" },
  "standings": { zh: "积分榜", en: "Standings" },
  "th-team": { zh: "球队", en: "Team" },
  "th-p": { zh: "赛", en: "P" },
  "th-w": { zh: "胜", en: "W" },
  "th-d": { zh: "平", en: "D" },
  "th-l": { zh: "负", en: "L" },
  "th-gf": { zh: "进", en: "GF" },
  "th-ga": { zh: "失", en: "GA" },
  "th-gd": { zh: "净", en: "GD" },
  "th-pts": { zh: "分", en: "Pts" },
  "th-form": { zh: "近况", en: "Form" },
  "form-w": { zh: "胜", en: "W" },
  "form-d": { zh: "平", en: "D" },
  "form-l": { zh: "负", en: "L" },
  "scorers": { zh: "射手榜", en: "Top scorers" },
  "th-rating1": { zh: "评分", en: "Rating" },
  "th-shots": { zh: "射门", en: "Shots" },
  "th-passes": { zh: "传球", en: "Passes" },
  "th-tackles": { zh: "抢断", en: "Tackles" },
  "th-int": { zh: "拦截", en: "Interceptions" },
  "th-cards": { zh: "红黄牌", en: "Cards" },
  "tm-stats": { zh: "比赛数据", en: "Match stats" },
  "tm-basic": { zh: "基本信息", en: "Profile" },
  "hp-xi": { zh: "下一场首发", en: "Next XI" },
  "hp-cond": { zh: "体能", en: "Fitness" },
  "hp-yellow": { zh: "再一张黄牌就停赛", en: "One booking from a ban" },
  "hp-yc": { zh: "已 {n} 张", en: "{n} yellows" },
  "hp-league": { zh: "联赛", en: "League" },
  "th-fouls": { zh: "犯规", en: "Fouls" },
  "round-tag": { zh: "第 {n} 轮", en: "Round {n}" },
  "sim-only": { zh: "模拟比分（旧存档，没有球员明细）。", en: "Simulated score (old save, no player detail)." },
  "manual-only": { zh: "手动录入的比分，没有球员数据。", en: "Manually entered score, no player data." },
  "own-goal": { zh: "对方乌龙", en: "Own goal" },
  "manual-sim": { zh: "手动录入：比分是你填的，进球人和球员数据按这个比分模拟。", en: "Entered by hand: the score is yours; scorers and player stats are simulated to fit it." },
  "team-strength": { zh: "实力 {s} · {n} 人", en: "Strength {s} · {n} players" },
  "team-elo": { zh: "Elo {e}（全世界第 {r} / {n}）· 这季基准 {b} · 模拟用 {s}", en: "Elo {e} (#{r} of {n}) · season baseline {b} · used in sims {s}" },
  "odds": { zh: "赛前胜率", en: "Pre-match odds" },
  "unread": { zh: "未读", en: "Unread" },
  "odds-h": { zh: "主胜 {p}", en: "Home {p}" },
  "odds-d": { zh: "平 {p}", en: "Draw {p}" },
  "odds-a": { zh: "客胜 {p}", en: "Away {p}" },
  "th-num": { zh: "#", en: "#" },
  "th-age": { zh: "年龄", en: "Age" },
  "th-ovr": { zh: "总评", en: "Overall" },
  "tag-sub": { zh: "替补", en: "Sub" },
  "unmatched": { zh: "检测到一场比赛（{a}），但对不上下一场赛程：{b}", en: "Spotted a match ({a}) but it doesn't fit the next fixture: {b}" },
  "open-player": { zh: "打开球员页", en: "Open player page" },
  "age-u": { zh: "岁", en: "y/o" },
  "second-nat": { zh: "第二国籍 {n}", en: "2nd nationality: {n}" },
  "ovr-title": { zh: "按主位置现算（显示值），与编辑器一致", en: "Computed for main position (display values), same as the editor" },
  "sec-card": { zh: "球员卡", en: "Player card" },
  "base-card": { zh: "基础卡", en: "Base card" },
  "var-card": { zh: "变体卡", en: "Featured card" },
  "no-material": { zh: "这是变体卡, 但游戏还没把它的卡面下载到本地, 先用头像代替 (联网后在游戏里看一眼这张卡就会下载)", en: "This is a featured card, but the game hasn't downloaded its artwork yet, so the face is shown instead (view the card in-game while online to download it)" },
  "no-history": { zh: "还没有踢过的比赛", en: "No matches played yet" },
  "sec-ovr": { zh: "总评", en: "Overall" },
  "raw-note": { zh: "数据库原始值（裸卡，非升级后）", en: "Raw database values (base card, not levelled)" },
  "scaled-note": { zh: "这批卡存的是放大值，界面显示的是换算后的显示值（与编辑器一致）。", en: "These cards store scaled-up values; display values are shown (same as the editor)." },
  "stored-tip": { zh: "记录值 {v}，已换算为显示值", en: "Stored value {v}, converted to display value" },
  "grp-atk": { zh: "进攻", en: "Attack" },
  "grp-pass": { zh: "传球", en: "Passing" },
  "grp-drib": { zh: "盘带", en: "Dribbling" },
  "grp-def": { zh: "防守", en: "Defending" },
  "grp-body": { zh: "身体", en: "Physical" },
  "grp-gk": { zh: "门将", en: "GK" },
  "sec-pos": { zh: "位置熟练度", en: "Position proficiency" },
  "pos-main": { zh: "主位置", en: "Main position" },
  "pos-a": { zh: "擅长", en: "Proficient" },
  "pos-b": { zh: "可胜任", en: "Capable" },
  "pos-c": { zh: "不能打", en: "Unplayable" },
  "sec-skills": { zh: "技能", en: "Skills" },
  "sec-style": { zh: "风格", en: "Playstyle" },
  "st-atk": { zh: "进攻", en: "Attack" },
  "st-def": { zh: "防守", en: "Defence" },
  "st-ai": { zh: "AI 风格", en: "AI styles" },
  "sec-cond": { zh: "状态", en: "Condition" },
  "form": { zh: "稳定性", en: "Form" },
  "injury": { zh: "伤病抵抗", en: "Injury resistance" },
  "wfu": { zh: "逆足频率", en: "Weak-foot usage" },
  "wfa": { zh: "逆足精度", en: "Weak-foot accuracy" },
  "foot": { zh: "惯用脚", en: "Stronger foot" },
  "hand": { zh: "惯用手", en: "Stronger hand" },
  // 球员概览的资料 (R-198)
  "pf-height": { zh: "身高", en: "Height" },
  "pf-weight": { zh: "体重", en: "Weight" },
  "pf-age": { zh: "年龄", en: "Age" },
  "pf-wf": { zh: "逆足 频率 / 精度", en: "Weak foot use / acc." },
  "sec-league": { zh: "联赛数据", en: "League stats" },
  "no-career": { zh: "还没开档。", en: "No career started." },
  "season-line": { zh: "第 {s} 赛季：出场 {a} · 进球 {g} · 助攻 {as} · 平均评分 {r} · 犯规 {f} · 红黄牌 {c}", en: "Season {s}: {a} apps · {g} goals · {as} assists · avg rating {r} · fouls {f} · cards {c}" },
  "th-assists": { zh: "助攻", en: "Ast" },
  "assisters": { zh: "助攻榜", en: "Top assists" },
  // 球员卡展台和领奖台 (R-19)
  "unit-goals": { zh: "球", en: "goals" },
  "unit-assists": { zh: "助攻", en: "assists" },
  "sc-bigtime": { zh: "Big Time", en: "Big Time" },
  "sc-star": { zh: "联赛球星", en: "League star" },
  "sc-empty": { zh: "这个联赛的球员卡素材本地还没有（游戏联网后在卡面上看一眼就会下载）", en: "No card artwork for this league yet (view the cards in-game while online to download them)" },
  "sc-open": { zh: "打开 {n} 的球员页", en: "Open {n}'s player page" },
  "sc-pick": { zh: "指到一个联赛，看它的 Big Time 球星", en: "Point at a league to see its Big Time stars" },
  "no-apps": { zh: "第 {s} 赛季：还没有出场记录", en: "Season {s}: no appearances yet" },
  "th-round": { zh: "轮", en: "Rd" },
  "th-match": { zh: "比赛", en: "Match" },
  "sec-basic": { zh: "基本信息", en: "Profile" },
  "nm-cn": { zh: "中文名", en: "Chinese name" },
  "nm-roman": { zh: "罗马名", en: "Roman name" },
  "nm-shirt": { zh: "球衣名", en: "Shirt name" },
  "nm-full": { zh: "全名", en: "Full name" },
  "human-id": { zh: "人 ID", en: "Human ID" },
  "hw": { zh: "身高 / 体重", en: "Height / Weight" },
  "cm-kg": { zh: "{h} cm / {w} kg", en: "{h} cm / {w} kg" },
  "club": { zh: "所属俱乐部", en: "Club" },
  "youth": { zh: "青训俱乐部", en: "Youth club" },
  "owner": { zh: "所有权", en: "Owned by" },
  "contract": { zh: "合同到期", en: "Contract until" },
  "loan": { zh: "租借到期", en: "Loan until" },
  "mv": { zh: "市值", en: "Market value" },
  "caps": { zh: "国家队出场", en: "National caps" },
  "teams": { zh: "效力球队", en: "Plays for" },
  "none": { zh: "—", en: "—" },
  "sec-motions": { zh: "动作", en: "Motions" },
  "sec-cardinfo": { zh: "卡片信息", en: "Card info" },
  "base-note": { zh: "基础卡（PID < 2²⁴）。", en: "Base card (PID < 2²⁴)." },
  "kind-num": { zh: "卡种 / 编号", en: "Card type / No." },
  "pack": { zh: "卡包", en: "Pack" },
  "theme": { zh: "主题", en: "Theme" },
  "str-ab": { zh: "强度 STR", en: "Strength STR" },
  "golden": { zh: "金球先生", en: "Ballon d'Or" },
  "special": { zh: "特殊块", en: "Special block" },
  "nt-card": { zh: "国家队卡", en: "National team card" },
  "gk-flag": { zh: "门将标记", en: "GK flag" },
  "yes": { zh: "是", en: "Yes" },
  "no": { zh: "否", en: "No" },
  "sec-app": { zh: "外观", en: "Appearance" },
  "no-app": { zh: "外观表里没有这条记录。", en: "No appearance record." },
  "face-flag": { zh: "真脸标记位（byte58 & 0x04）：", en: "Real-face flag (byte58 & 0x04): " },
  "face-on": { zh: "开", en: "On" },
  "face-off": { zh: "关", en: "Off" },
  "face-note": { zh: "完整判定还要查脸模（RealFace 容器扫描，未做）。", en: "Full check needs a face-model scan (RealFace containers, not done)." },
  // 伤停 (R-21)
  "absent": { zh: "缺阵", en: "Out" },
  "absent-hint": { zh: "游戏不会替你把伤停的人换下：开球前在 eFootball 里调好阵容。带伤或停赛中上场的，赛后会在战报里标出来。", en: "The game won't drop them for you: fix your lineup in eFootball before kickoff. Anyone who plays while injured or suspended is flagged in the match report." },
  "fit-title": { zh: "伤停", en: "Injuries & suspensions" },
  "ingame-on": { zh: "开球时程序会把游戏里两队的阵容按伤停排好：伤停的人坐替补席，对面累了的人也会轮换。你的队只换下伤停的人，累不累你自己排。", en: "At kickoff the program sets both lineups in the game: injured and suspended players go to the bench and tired opponents are rotated. For your team only injured and suspended players are swapped out." },
  "ingame-done": { zh: "游戏里的阵容已经按伤停换好（游戏重读用了 {ms} 毫秒）。", en: "The in-game lineups are set (the game reloaded in {ms} ms)." },
  "ingame-queued": { zh: "阵容已经写进游戏，游戏数据一就绪就会自动重读。", en: "The lineups are written to the game and load as soon as it's ready." },
  "ingame-fail": { zh: "没能把阵容写进游戏：{e}", en: "Couldn't set the in-game lineups: {e}" },
  "ige-noshadow": { zh: "游戏里的比赛统计插件还没准备好。装好或更新插件后，要把游戏完全关掉再开一次，等到主菜单再试。", en: "The match-stats plugin isn't active in the game yet. After installing or updating the plugin, close the game completely, start it again and wait for the main menu." },
  "ige-timeout": { zh: "游戏 {n} 秒没回应（可能还在载入），准备好以后会自己重读。", en: "The game didn't respond within {n} s (it may still be loading); it will reload by itself once it's ready." },
  "ige-mismatch": { zh: "{f} 和游戏正在用的数据库对不上，这次没写。把游戏重开一次就好。", en: "{f} doesn't match the database the game is using, so it wasn't written this time. Restart the game once to fix it." },
  "ige-write": { zh: "写游戏数据库时出错：{e}", en: "Error while writing the game's database: {e}" },
  "th-fit": { zh: "状态", en: "Status" },
  "fit-cond": { zh: "体能", en: "Fitness" },
  "cond-tip": { zh: "体能：每踢一场掉一截，按天恢复。体能低了发挥差、也更容易受伤", en: "Fitness drops after every match and recovers day by day. Tired players perform worse and get injured more easily" },
  "fit-inj": { zh: "伤", en: "Inj" },
  "fit-ban": { zh: "停", en: "Susp" },
  "fit-inj-long": { zh: "受伤", en: "Injured" },
  "fit-ban-long": { zh: "停赛", en: "Suspended" },
  "inj-back": { zh: "预计 {d} 回来", en: "back {d}" },
  "inj-weeks": { zh: "约 {n} 周", en: "about {n} wk" },
  "ban-n": { zh: "停 {n} 场", en: "{n}-match ban" },
  "why-red": { zh: "红牌", en: "Red card" },
  "why-yellow": { zh: "黄牌累计 {n} 张", en: "{n} yellow cards" },
  "fx-inj": { zh: "{p} 受伤：{t}，{w}", en: "{p} injured: {t}, {w}" },
  "fx-ban": { zh: "{p} {why}，{b}", en: "{p}: {why}, {b}" },
  "fx-bad-inj": { zh: "{p} 带伤上场", en: "{p} played while injured" },
  "fx-bad-ban": { zh: "{p} 停赛中上场，这场不算服过", en: "{p} played while suspended, so this match doesn't count toward the ban" },
  "inj-knock": { zh: "挫伤", en: "Knock" },
  "inj-ankle": { zh: "脚踝扭伤", en: "Ankle sprain" },
  "inj-tight": { zh: "肌肉紧张", en: "Muscle tightness" },
  "inj-hamstring": { zh: "腿筋拉伤", en: "Hamstring strain" },
  "inj-calf": { zh: "小腿拉伤", en: "Calf strain" },
  "inj-knee": { zh: "膝盖扭伤", en: "Knee sprain" },
  "inj-ligament": { zh: "韧带撕裂", en: "Ligament tear" },
  "inj-fracture": { zh: "骨折", en: "Fracture" },
  "inj-meniscus": { zh: "半月板损伤", en: "Meniscus injury" },
  "inj-acl": { zh: "十字韧带断裂", en: "ACL rupture" },
  "inj-achilles": { zh: "跟腱断裂", en: "Achilles rupture" },
  // ---- 成长 (R-23)
  "role-prospect": { zh: "新秀", en: "Prospect" },
  "role-regular": { zh: "主力", en: "Regular" },
  "role-star": { zh: "明星", en: "Star" },
  "role-superstar": { zh: "巨星", en: "Superstar" },
  "role-legend": { zh: "传奇", en: "Legend" },
  "tab-growth": { zh: "成长", en: "Growth" },
  "gr-title": { zh: "成长", en: "Growth" },
  "gr-identity": { zh: "身份", en: "Status" },
  "gr-rep": { zh: "声望", en: "Reputation" },
  "gr-next-role": { zh: "下一级「{r}」：声望 {rep}，总评 {o}", en: "Next, {r}: reputation {rep}, overall {o}" },
  "gr-next-age": { zh: "，满 {a} 岁", en: ", aged {a}+" },
  "gr-top": { zh: "已经是最高的身份。换季时声望打六折，得一直踢出来才保得住（传奇不会掉）。", en: "Top status. Reputation shrinks each summer, so it has to be earned again (legends never drop)." },
  "gr-ovr": { zh: "总评", en: "Overall" },
  "gr-pot": { zh: "潜力", en: "Potential" },
  "grade-tip": { zh: "球探对他天花板的评价，S 最高。具体能到多少看不到", en: "Scout's grade for his ceiling, S is best. The exact figure stays hidden" },
  "grade-S": { zh: "世界级的天花板", en: "World-class ceiling" },
  "grade-A": { zh: "能成长为顶级球员", en: "Can become a top player" },
  "grade-B": { zh: "能在高水平联赛立足", en: "Solid top-flight ceiling" },
  "grade-C": { zh: "天花板不高", en: "Limited ceiling" },
  "gr-capped": { zh: "到了瓶颈：经验涨得很慢。淘汰赛、欧冠里打出高分能突破上限。", en: "Plateau: XP barely counts now. A top rating in a knockout or Champions League match can break through." },
  "gr-breaks": { zh: "大场面突破过 {n} 次", en: "{n} big-match breakthroughs" },
  "gr-xp": { zh: "经验", en: "XP" },
  "gr-xp-next": { zh: "再攒 {n} 点经验涨一项能力", en: "{n} more XP to the next ability point" },
  "gr-stage": { zh: "阶段", en: "Stage" },
  "stage-1": { zh: "黄金成长期 · 经验 ×{x}", en: "Golden years · XP ×{x}" },
  "stage-2": { zh: "成长期 · 经验 ×{x}", en: "Developing · XP ×{x}" },
  "stage-3": { zh: "成熟期 · 经验 ×{x}", en: "Maturing · XP ×{x}" },
  "stage-4": { zh: "巅峰期 · 经验 ×{x}", en: "Prime · XP ×{x}" },
  "stage-5": { zh: "巅峰末期 · 经验 ×{x}", en: "Late prime · XP ×{x}" },
  "stage-6": { zh: "老将 · 经验 ×{x}", en: "Veteran · XP ×{x}" },
  "gr-declining": { zh: "每到换季身体能力（速度、爆发、体力…）会往下掉；意识和传球还能慢慢磨。", en: "Physical attributes (speed, acceleration, stamina…) drop every summer; awareness and passing can still improve." },
  "gr-grow-tip": { zh: "联赛里的成长", en: "Growth in this league" },
  "gr-note": { zh: "含联赛里的成长（原值 {o}）", en: "Includes league growth (base {o})" },
  "gr-changes": { zh: "能力变化", en: "Ability changes" },
  "gr-changes-none": { zh: "还没有变化。上场踢比赛攒经验，每 {n} 点经验涨一项能力，按位置挑重要的涨。", en: "No changes yet. Playing earns XP; every {n} XP raises one ability, weighted by position." },
  "gr-season-pts": { zh: "本季 +{n}", en: "This season +{n}" },
  "gr-this-season": { zh: "本季涨了", en: "This season" },
  "gr-learned": { zh: "练成的技能", en: "Learned skills" },
  "learned-tip": { zh: "在联赛里练成的", en: "Learned in this league" },
  "gr-training": { zh: "技能训练", en: "Skill training" },
  "gr-training-now": { zh: "正在练「{k}」", en: "Training {k}" },
  "gr-training-none": { zh: "没在练技能", en: "Not training a skill" },
  "open-training": { zh: "去训练中心", en: "Training centre" },
  // 手动首发 (R-65)
  "tac-title": { zh: "战术", en: "Tactics" },
  "tac-auto": { zh: "自动", en: "Auto" },
  "tac-manual": { zh: "手动", en: "Manual" },
  // 自动轮换保心情 (R-182)
  "tac-rot": { zh: "自动轮换", en: "Auto rotation" },
  "tac-rot-btn": { zh: "自动轮换（保心情）", en: "Auto rotate (keep morale)" },
  "tac-rot-tip": { zh: "每场按体能和心情自动排首发、替补席：累了的歇，好久没上、心情掉了、答应过出场的人优先上，尽量没人闹转会。手动保存首发就退出轮换。", en: "Picks the XI and bench every match from fitness and morale: tired players rest; players short of minutes, unhappy, or promised game time get priority, so nobody asks to leave. Saving a manual lineup turns it off." },
  "tac-rot-done": { zh: "已开自动轮换（{f}）：每场按体能和心情排首发", en: "Auto rotation on ({f}): the XI is picked from fitness and morale every match" },
  "tac-formation": { zh: "阵型", en: "Formation" },
  "tac-open": { zh: "点击调整", en: "Adjust" },
  "tac-adjust": { zh: "调整首发", en: "Adjust lineup" },
  "tac-filled": { zh: "顶替", en: "Deputy" },
  "tac-filled-line": { zh: "{a} 缺阵，由 {b} 顶替", en: "{a} is out, {b} deputises" },
  // 竖着的球场以后左栏窄了 (R-158), 状态条只有一行: 说明留最要紧的一句。伤停那条规则在真有人伤停时由 tac-out-warn 讲 (更具体)
  "tac-note": { zh: "先选一个人，再选另一处，两人互换。", en: "Pick a player, then another spot to swap." },
  "tac-save": { zh: "保存首发", en: "Save lineup" },
  "tac-saved": { zh: "手动首发已保存", en: "Manual lineup saved" },
  "tac-dirty": { zh: "未保存", en: "Unsaved" },
  "tac-auto-back": { zh: "恢复自动", en: "Back to auto" },
  "tac-auto-done": { zh: "已恢复自动排阵", en: "Auto lineup restored" },
  "tac-auto-confirm": { zh: "撤掉手动首发，回到自动排阵？", en: "Drop the manual lineup and go back to auto?" },
  "tac-xi": { zh: "首发", en: "Starting XI" },
  "tac-subs": { zh: "替补席", en: "Substitutes" },
  "tac-reserves": { zh: "预备队", en: "Reserves" },
  "tac-subs-max": { zh: "比赛里最多换 6 人", en: "up to 6 subs per match" },
  "tac-num": { zh: "号", en: "#" },
  "tac-form": { zh: "状态", en: "Form" },
  "tac-req-short": { zh: "转会", en: "Wants out" },
  "tac-ln-GK": { zh: "门将", en: "Goalkeeper" },
  "tac-ln-DEF": { zh: "后卫", en: "Defenders" },
  "tac-ln-MID": { zh: "中场", en: "Midfielders" },
  "tac-ln-FWD": { zh: "前锋", en: "Forwards" },
  // 数字的含义不在这里解释了 (一行写不下): 每个角标自己带 title, 停上去就有
  "tac-pending": { zh: "待换：{n} —— 再选一处交换", en: "Swapping {n}: pick another spot" },
  "tac-out-warn": { zh: "{n} 伤停中：保存以后会自动下首发、进预备队，伤好了回替补席", en: "{n} unavailable: after saving they drop to the reserves and return to the bench when fit" },
  "tac-best": { zh: "一键排阵", en: "Auto-pick" },
  // 首发标签照游戏的比赛计划 (R-195): 菜单用游戏里的叫法
  "tac-m-team": { zh: "球队", en: "Team" },
  "tac-m-subs": { zh: "替补球员", en: "Substitutes" },
  "tac-m-res": { zh: "后备球员", en: "Reserves" },
  "tac-m-best": { zh: "自动配置球员", en: "Auto-select players" },
  "tac-m-form": { zh: "设置阵型", en: "Formation" },
  "tac-done": { zh: "完成", en: "Done" },
  "tac-x-form": { zh: "实时更新评价", en: "Live form" },
  "tac-x-basic": { zh: "基本信息", en: "Basic info" },
  "tac-y": { zh: "球员详细数据", en: "Player details" },
  "tac-left-n": { zh: "剩余球员数：{n}", en: "{n} more" },
  "tac-mode": { zh: "排阵方式", en: "Lineup" },
  "tac-avg": { zh: "首发平均总评", en: "XI average" },
  "tac-sort": { zh: "排序", en: "Sort" },
  "tac-sort-name": { zh: "球员姓名", en: "Name" },
  "tac-sort-pos": { zh: "位置", en: "Position" },
  "tac-sort-ovr": { zh: "整体评价", en: "Overall" },
  "tac-sort-slot": { zh: "签约顺序", en: "Squad order" },
  "tac-sort-order": { zh: "顺序", en: "Order" },
  "tac-filter": { zh: "筛选", en: "Filter" },
  "tac-filter-pos": { zh: "最佳位置", en: "Best position" },
  "tac-filter-hint": { zh: "符合任一选中的位置就显示。", en: "Shows players matching any selected position." },
  "tac-filter-reset": { zh: "重设", en: "Reset" },
  "tac-filter-done": { zh: "完成", en: "Done" },
  "tac-best-desc": { zh: "首发阵容和替补都将按当前阵型自动选择（伤停的人不上）。只改草稿，按完成才保存。", en: "Picks the XI and bench for this formation (injured and suspended players are left out). Only changes the draft; Done saves it." },
  "tac-form-desc": { zh: "选择阵型。指到哪个，球场上先按哪个摆给你看；按确认才换。", en: "Choose a formation. The pitch previews whichever you point at; confirm to switch." },
  "tac-ph-in_possession": { zh: "我们控球时全队怎么踢：打法方案、全队指令、每个人的角色。比赛中改了一秒内生效。", en: "How the team plays with the ball: plan, team instructions and each player's role. Changes apply within a second during a match." },
  "tac-ph-in_transition": { zh: "丢球和抢回球那一刻全队怎么反应。", en: "How the team reacts the moment the ball is lost or won back." },
  "tac-ph-out_of_possession": { zh: "对方控球时的防线、逼抢和每个人的防守任务。", en: "Defensive line, pressing and each player's job when the opponent has the ball." },
  "tac-auto-desc": { zh: "撤掉手动首发，回到自动排阵。", en: "Drop the manual lineup and go back to auto." },
  "tac-room-desc": { zh: "队员的心情、状态、承诺出场和转会要求。", en: "Players' morale, form, promised minutes and transfer requests." },
  "tac-fd-4-4-2": { zh: "两条四人线，攻守平衡；两个前锋互相配合。", en: "Two banks of four, balanced; two strikers work together." },
  "tac-fd-4-3-3": { zh: "三个前锋压上，边锋拉开宽度，适合控球和高位逼抢。", en: "Three forwards high, wingers give width; suits possession and a high press." },
  "tac-fd-4-2-3-1": { zh: "双后腰保护防线，前腰和两个边路支援单前锋。", en: "Two holding midfielders shield the back four; a No. 10 and two wide men support the striker." },
  "tac-fd-3-5-2": { zh: "三中卫，中场人多，两个边翼卫要上下跑。", en: "Three centre-backs and a crowded midfield; the wing-backs cover the whole flank." },
  "tac-fd-5-3-2": { zh: "五个后卫，防守稳固，靠两个前锋打反击。", en: "Five at the back, solid defensively; two strikers lead the counter." },
  "tac-fd-4-5-1": { zh: "中场五人很密，单前锋，偏防守。", en: "A packed five-man midfield behind a lone striker; on the cautious side." },
  "tac-power": { zh: "整体实力", en: "Team strength" },
  "tac-age": { zh: "{n} 岁", en: "Age {n}" },
  "sx-btn": { zh: "首发一键超人", en: "Max out XI" },
  "sx-tip": { zh: "把现在的首发 11 人直接改成：26 项能力全 103、技能全开（门将全开，别的人不开门将技能）。和在修改器里一个个改一样，永久的，以后照常成长。", en: "Edit the current starting XI: 103 in all 26 abilities and every skill (keepers get all; outfielders skip keeper skills). Same as editing each one in the player editor: permanent, and they keep developing as usual." },
  "sx-dirty": { zh: "先保存首发，再一键超人", en: "Save the lineup first" },
  "sx-confirm": { zh: "把现在的首发 11 人改成能力全 103、技能全开？这是直接修改，不能一键撤回。", en: "Set the current XI to 103 in every ability with all skills? This edits them directly and can't be undone in one click." },
  "sx-done": { zh: "{n} 名首发已改成超人", en: "{n} starters maxed out" },
  "sx-applied": { zh: "已写进游戏（重读 {ms} ms）", en: "written into the game (reloaded in {ms} ms)" },
  "sx-later": { zh: "下次开球前写进游戏", en: "goes into the game before the next kick-off" },
  "sx-failed": { zh: "写进游戏失败：{e}（开球前会再写一次）", en: "writing into the game failed: {e} (retried before kick-off)" },
  "tac-best-tip": { zh: "按当前阵型自动排首发和替补席：伤停的不上，累的按模拟的口径扣分，站错线扣熟悉度。只改草稿，满意了再保存。", en: "Pick the XI and bench for this formation: injured and suspended players are left out, tired ones are marked down as in the simulation, off-role picks pay familiarity. Only changes the draft; save when happy." },
  "tac-best-done": { zh: "已按 {f} 排好首发和替补席，还没保存", en: "XI and bench picked for {f}, not saved yet" },
  "tac-leave": { zh: "战术改动还没保存，确定离开？", en: "Your lineup changes aren't saved. Leave anyway?" },
  "tac-leave-yes": { zh: "放弃改动", en: "Discard" },
  "tac-fam-tip": { zh: "错线 {m}", en: "off role {m}" },
  "hint-save": { zh: "保存", en: "Save" },
  "tac-cancel": { zh: "取消", en: "Cancel" },
  "tac-no-res": { zh: "没有预备队员", en: "No reserves" },
  "tac-warn-line": { zh: "{n} 在 {c} 上错线了", en: "{n} is off role at {c}" },
  "tac-err-gk": { zh: "0 号槽必须是门将", en: "Slot 0 must be a goalkeeper" },
  "tac-err-dup": { zh: "{n} 上了两次", en: "{n} is picked twice" },
  "tac-err-out": { zh: "{n} 已经不在队里了", en: "{n} has left the club" },
  "tac-err-size": { zh: "首发必须是 11 个人", en: "The XI must be 11 players" },
  "gr-mentors": { zh: "师从", en: "Mentors" },
  "gr-mentor-n": { zh: "同场 {n} 次", en: "{n} games together" },
  "gr-hist": { zh: "成长记录", en: "Career log" },
  "gr-hist-none": { zh: "还没有记录", en: "Nothing yet" },
  "gh-mentor1": { zh: "开始跟着 {p} 踢球：同场时经验翻倍", en: "Started playing alongside {p}: double XP together" },
  "gh-mentor": { zh: "和 {p} 同场满 {n} 次", en: "{n} games alongside {p}" },
  "gh-role": { zh: "成为{r}", en: "Became {r}" },
  "gh-break": { zh: "大场面打出 {v} 分，潜力突破", en: "Rated {v} on the big stage: potential breakthrough" },
  "gh-skill": { zh: "学会「{k}」", en: "Learned {k}" },
  "gh-decline": { zh: "年龄不饶人：{k}", en: "Age catching up: {k}" },
  "gh-season": { zh: "整季进步 {n} 点", en: "+{n} points over the season" },
  "ge-tag-up": { zh: "进步", en: "Up" },
  "ge-tag-break": { zh: "突破", en: "Breakthrough" },
  "ge-tag-skill": { zh: "技能", en: "Skill" },
  "ge-pt": { zh: "{p} 进步：{k}", en: "{p} improved: {k}" },
  "ge-aura": { zh: "（和 {m} 同场，经验翻倍）", en: " (with {m}: double XP)" },
  "ge-role": { zh: "{p} 成为{r}", en: "{p} is now a {r}" },
  "ge-break": { zh: "{p} 大场面打出 {v} 分，潜力突破", en: "{p} rated {v} on the big stage: potential breakthrough" },
  "ge-skill": { zh: "{p} 练成「{k}」", en: "{p} learned {k}" },
  "ge-skill-m": { zh: "（{m} 手把手教的）", en: " (taught by {m})" },
  "tile-training": { zh: "训练", en: "Training" },
  "tr-title": { zh: "训练中心", en: "Training centre" },
  "tr-slots": { zh: "训练名额 {a}/{b}", en: "Training slots {a}/{b}" },
  "tr-in": { zh: "在练", en: "Training" },
  "tr-hero-n": { zh: "{n} 人在练技能", en: "{n} in skill training" },
  "tr-hero-none": { zh: "还没安排技能训练", en: "No skill training yet" },
  "tr-hero-empty": { zh: "去训练中心给球员挑一个技能练。", en: "Pick a skill for a player in the training centre." },
  "tr-sub": { zh: "每人练一个技能。上场的比赛进度快，没上场也在慢慢练；队友会这个技能、一起上场时学得更快。特殊技能要明星以上才能练，「队长」要满 25 岁。", en: "One skill per player. Matches played count most, the bench still helps, and a teammate who knows the skill speeds it up when you play together. Special skills need Star status or above; Captaincy needs age 25+." },
  "tr-risers": { zh: "本季进步最多", en: "Most improved this season" },
  "tab-train": { zh: "训练", en: "Training" },
  "tab-grow": { zh: "成长榜", en: "Growth" },
  "tab-mentor": { zh: "老带新", en: "Mentoring" },
  "tr-options": { zh: "能练什么", en: "What he can train" },
  "tr-none-left": { zh: "他能练的技能都会了。", en: "He already knows every skill he can train." },
  "tr-special-lock": { zh: "特殊技能要成为明星以后才能练。", en: "Special skills unlock at Star status." },
  "tr-matches": { zh: "上场约 {n} 场", en: "~{n} matches played" },
  "tr-switch": { zh: "换一个会清掉现在的进度", en: "Switching resets current progress" },
  "tr-stop": { zh: "停止训练", en: "Stop training" },
  "tr-full": { zh: "名额满了：先停掉一个人的训练。", en: "All slots in use: stop someone's training first." },
  "tr-started": { zh: "{p} 开始练「{k}」", en: "{p} started training {k}" },
  "tr-stopped": { zh: "{p} 停止训练", en: "{p} stopped training" },
  "tr-mentor-on": { zh: "{m} 会这个技能，一起上场时学得更快", en: "{m} knows this skill: faster when you play together" },
  "tier-minor": { zh: "小技能", en: "Minor" },
  "tier-regular": { zh: "普通技能", en: "Regular" },
  "tier-special": { zh: "特殊技能", en: "Special" },
  "th-role": { zh: "身份", en: "Status" },
  "th-grow": { zh: "成长", en: "Growth" },
  "th-season-pts": { zh: "本季涨点", en: "Pts this season" },
  "th-pot": { zh: "潜力", en: "Pot." },
  "th-xp": { zh: "经验", en: "XP" },
  "th-mentor": { zh: "导师", en: "Mentor" },
  "tr-aura-rule": { zh: "{a} 岁及以下的球员和导师同场，经验 ×{m}。导师是巨星、传奇、队长，或者会「队长」技能的人。新人踢成巨星，就轮到他带下一批。", en: "Players aged {a} or under earn ×{m} XP alongside a mentor: a superstar, a legend, the captain, or anyone with Captaincy. Once a youngster becomes a superstar, he mentors the next group." },
  "tr-mentors": { zh: "队里的导师", en: "Mentors in the squad" },
  "tr-youth": { zh: "新人", en: "Youngsters" },
  "tr-no-mentor": { zh: "还没和导师同场过", en: "No mentor yet" },
  "tr-no-mentors": { zh: "队里还没有导师。", en: "No mentors in the squad yet." },
  "tr-no-youth": { zh: "队里没有 {a} 岁及以下的球员。", en: "No players aged {a} or under." },
  "sg-top": { zh: "全联赛进步最多", en: "Most improved" },
  "sg-mine": { zh: "你的队", en: "Your squad" },
  "pts-n": { zh: "+{n} 点", en: "+{n} pts" },
  "mw-captain": { zh: "队长", en: "Captain" },
  "mw-skill": { zh: "会「队长」技能", en: "Has Captaincy" },
  // ---- 球员的一生 (R-24)
  "tile-news": { zh: "新闻", en: "News" },
  // 底部快讯条 + 手机 (R-82)
  "dock-phone": { zh: "手机", en: "Phone" },
  "dock-alert": { zh: "{n} 件事等你处理", en: "{n} things need you" },
  // 打赏 (R-209): 手机消息第一条、快讯条里隔几条一次、关于页; 点了弹手机样式的小窗
  "kofi-title": { zh: "支持作者", en: "Support the developers" },
  "kofi-msg": { zh: "喜欢这个联赛？可以在 Ko-fi 请 RBs GameLab 或 Tom Gibbons 喝杯咖啡。", en: "Enjoying the league? You can buy RBs GameLab or Tom Gibbons a coffee on Ko-fi." },
  "kofi-ticker": { zh: "喜欢大师联赛？在 Ko-fi 请作者喝杯咖啡", en: "Enjoying Master League? Buy the developers a coffee on Ko-fi" },
  "kofi-body": { zh: "大师联赛是免费软件，是我业余时间一点点做出来的。如果它给你带来了乐趣，可以在 Ko-fi 上请我喝杯咖啡，支持它继续更新。",
    en: "Master League is free software, built bit by bit in my spare time. If it has given you some fun, you can buy me a coffee on Ko-fi to keep the updates coming." },
  // 第二作者 Tom (R-212): 小窗里第二张卡
  "kofi-tom-body": { zh: "Tom Gibbons 做了战术引擎，大师联赛的很多灵感和修改思路也来自他的文件和文章。",
    en: "Tom Gibbons built the tactics engine, and many of the ideas behind Master League come from his files and articles." },
  "kofi-free": { zh: "完全自愿：打赏不会解锁任何功能，不打赏也什么都不少。", en: "Entirely optional: a tip unlocks nothing, and nothing is held back if you don't." },
  "kofi-how": { zh: "银行卡、PayPal 都行，在浏览器里打开", en: "Card or PayPal, opens in your browser" },
  "kofi-open": { zh: "打开 Ko-fi", en: "Open Ko-fi" },
  "kofi-opened": { zh: "已经在浏览器里打开 Ko-fi，谢谢！", en: "Ko-fi is open in your browser. Thank you!" },
  "kofi-btn": { zh: "支持", en: "Support" },
  "ph-msgs": { zh: "消息", en: "Inbox" },
  "ph-news": { zh: "新闻", en: "News" },
  "ph-tr": { zh: "转会", en: "Transfers" },
  "ph-bid": { zh: "<b>{t}</b> 出价 {x} 要买 <b>{p}</b>", en: "<b>{t}</b> bid {x} for <b>{p}</b>" },
  "ph-bid-swap": { zh: "<b>{t}</b> 出价 {x} 要买 <b>{p}</b>（搭上 <b>{s}</b>）", en: "<b>{t}</b> bid {x} for <b>{p}</b> (with <b>{s}</b>)" },
  "ph-bid-loan": { zh: "<b>{t}</b> 想租 <b>{p}</b>（租借费 {x}）", en: "<b>{t}</b> want <b>{p}</b> on loan (fee {x})" },
  "ph-bid-confirm": { zh: "把 {p} 卖给 {t}（{x}）？", en: "Sell {p} to {t} for {x}?" },
  "ph-loan-confirm": { zh: "把 {p} 租给 {t}？", en: "Loan {p} to {t}?" },
  "ph-job-sacked": { zh: "<b>{t}</b> 愿意请你执教（实力 {s}）", en: "<b>{t}</b> are willing to hire you (strength {s})" },
  "ph-job-poach": { zh: "<b>{t}</b> 想挖你过去执教（实力 {s}）", en: "<b>{t}</b> want you as their manager (strength {s})" },
  "ph-nt": { zh: "<b>{t}</b> 国家队请你兼任主教练", en: "<b>{t}</b> want you as national team manager" },
  "ph-req": { zh: "<b>{p}</b> 要求转会", en: "<b>{p}</b> wants to leave" },
  "ph-academy": { zh: "青训营 {n} 个孩子等你挑", en: "{n} academy kids are waiting for you" },
  "ph-retire": { zh: "{n} 个退役的明星等你选去向", en: "{n} retiring stars await your choice" },
  "ph-train": { zh: "训练名额空着 {n} 个", en: "{n} training slots are free" },
  "ph-accept": { zh: "接受", en: "Accept" },
  "ph-reject": { zh: "拒绝", en: "Reject" },
  "ph-detail": { zh: "详情", en: "Details" },
  "ph-go": { zh: "去看", en: "Open" },
  "ph-no-msgs": { zh: "没有要你处理的事", en: "Nothing needs you right now" },
  "ph-no-tr": { zh: "还没有转会", en: "No transfers yet" },
  "ph-all-news": { zh: "全部新闻", en: "All news" },
  "dock-board": { zh: "董事会信任度 {c}，低于警告线", en: "Board confidence {c}, below the warning line" },
  "dk-bid": { zh: "{n} 份报价", en: "{n} bids" },
  "dk-expire": { zh: "{n} 人合同到期", en: "{n} contracts expiring" },
  // 合同到期 + 结束赛季 (R-85)
  "ph-expire": { zh: "<b>{p}</b> 合同这季到期（他要 {w}/年 · {y} 年）", en: "<b>{p}</b>'s contract expires this season (asks {w}/yr · {y} yrs)" },
  "ph-renew": { zh: "续约", en: "Renew" },
  "ph-let-go": { zh: "放走", en: "Let go" },
  "ph-talk": { zh: "谈合同", en: "Negotiate" },
  "ph-ok-renew": { zh: "{p} 续约了：{w}/年 · {y} 年", en: "{p} renewed: {w}/yr · {y} yrs" },
  "ph-ok-go": { zh: "{p} 这季踢完就走", en: "{p} leaves at the end of the season" },
  "todo-expiring": { zh: "{n} 人合同到期", en: "{n} contracts expiring" },
  "se-open": { zh: "结束赛季…", en: "End season…" },
  "se-title": { zh: "结束赛季", en: "End the season" },
  "se-sub": { zh: "确认以后：颁奖、成长结算、退役和新人、合同到期的人离队、董事会评估、换帅、开夏窗、排 {n} 的赛程。确认了就回不到这个赛季。", en: "Confirming runs the awards, growth, retirements and newcomers, departures of expired contracts, the board review, managerial changes, the summer window and the {n} fixtures. There's no going back." },
  "se-contracts": { zh: "合同到期", en: "Expiring contracts" },
  "se-none": { zh: "没有合同到期的人", en: "No contracts expire this season" },
  "se-must": { zh: "必须定", en: "Decide" },
  "se-fringe": { zh: "不选就放走", en: "Leaves if you do nothing" },
  "se-terms": { zh: "现在 {a}/年 → 他要 {b}/年 · {y} 年", en: "Now {a}/yr → asks {b}/yr · {y} yrs" },
  "se-renewed": { zh: "续约", en: "Renew" },
  "se-gone": { zh: "放走", en: "Leaving" },
  "se-undo": { zh: "撤回", en: "Undo" },
  "se-req": { zh: "提了转会要求，不肯续", en: "Wants out, won't renew" },
  "se-retire": { zh: "{n} 个退役的明星还没选去向（不选就按默认）", en: "{n} retiring stars have no choice yet (defaults apply)" },
  "se-go-retire": { zh: "去选", en: "Choose" },
  "se-blockers": { zh: "还有 {n} 个主力 / 明星没定：续约还是放走", en: "{n} key players still need a decision: renew or let go" },
  "se-ready": { zh: "都定好了，可以结束赛季", en: "All set, you can end the season" },
  "se-confirm": { zh: "确认结束赛季", en: "End season" },
  "se-confirm-q": { zh: "确定结束 {s} 赛季？之后不能再回到这个赛季。", en: "End the {s} season? You can't come back to it." },
  "dk-job": { zh: "{n} 家球队请你", en: "{n} job offers" },
  "dk-request": { zh: "{n} 人要求转会", en: "{n} want to leave" },
  "dk-academy": { zh: "青训营 {n} 人", en: "{n} academy kids" },
  "dk-retire": { zh: "{n} 人退役去向", en: "{n} retirements" },
  "news-title": { zh: "新闻", en: "News" },
  "news-none": { zh: "还没有新闻。", en: "No news yet." },
  "news-unread": { zh: "{n} 条未读", en: "{n} unread" },
  "news-all": { zh: "全部新闻", en: "All news" },
  "news-count": { zh: "{n} 条", en: "{n} items" },
  "news-hint": { zh: "告别赛季、退役、青训新人、你的人升身份和练成技能都会写在这里。", en: "Farewells, retirements, academy graduates, and your players' promotions and new skills show up here." },
  "nw-farewell": { zh: "{p} 宣布这是职业生涯最后一个赛季（{a} 岁）", en: "{p} announces this will be his final season (aged {a})" },
  "nw-retired": { zh: "{p} 挂靴退役（{a} 岁）", en: "{p} has retired (aged {a})" },
  "nw-left": { zh: "{p} 离开了欧洲顶级联赛（{a} 岁）", en: "{p} has left the European top flight (aged {a})" },
  "nw-youth": { zh: "青训营：{p}（{a} 岁，{pos}）升入一线队，接过 {o} 的号码", en: "Academy: {p} ({a}, {pos}) joins the first team, taking {o}'s number" },
  "nw-signing": { zh: "{p}（{a} 岁，{pos}）加盟，接过 {o} 的号码", en: "{p} ({a}, {pos}) has signed, taking {o}'s number" },
  "nw-wonderkid": { zh: "{t} 的青训出了一个天才：{p}（{a} 岁，{pos}）", en: "{t}'s academy has produced a gem: {p} ({a}, {pos})" },
  "nw-grow_role": { zh: "{p} 成为{r}", en: "{p} is now a {r}" },
  "nw-grow_break": { zh: "{p} 大场面打出 {v} 分，潜力突破", en: "{p} rated {v} on the big stage: potential breakthrough" },
  "nw-grow_skill": { zh: "{p} 练成「{k}」", en: "{p} learned {k}" },
  "nw-grow_pos": { zh: "{p} 练成新位置：{k}", en: "{p} can now play {k}" },
  "nw-academy": { zh: "青训营来了 {n} 个孩子，夏窗关之前挑谁提拔进一线队", en: "{n} youngsters arrive at the academy — promote any before the summer window shuts" },
  "tr-pos-name": { zh: "{p}（{l}）", en: "{p} ({l})" },
  "apt-1": { zh: "能踢", en: "competent" },
  "apt-2": { zh: "擅长", en: "natural" },
  "tr-pos-title": { zh: "位置训练", en: "Position training" },
  "tr-pos-note": { zh: "和技能训练共用名额。一次升一级：不会 → 能踢 → 擅长；和主位置不在一条线的慢一些；同场有这个位置的队友学得快。练成后排首发、写进游戏都算他会踢。", en: "Shares slots with skill training. One step at a time: unfamiliar → competent → natural; positions outside his line take longer, and a teammate who plays there speeds it up. Once learned it counts for line-ups and is written into the game." },
  "tr-pos-now": { zh: "现在：{a}", en: "Now: {a}" },
  "tr-ab-title": { zh: "能力训练", en: "Attribute training" },
  "tr-ab-note": { zh: "和技能、位置训练共用名额。挑一项一直练：攒够进度就 +1，接着练下一点，练到 99 自动停；越高越难练。30 岁以后练身体能力只有一半，总评到了潜力只剩四分之一；同场有这项 {m} 以上的队友快三成。涨的点算进总评，模拟和写进游戏都用上。", en: "Shares slots with skill and position training. Pick one attribute and keep at it: each time the bar fills it goes up by 1 and the next point begins, stopping by itself at 99; higher values take longer. Physical attributes train at half speed from age 30, and only a quarter once he reaches his potential; a teammate on the pitch with {m}+ in it speeds things up by 30%. Points count toward his overall, in simulations and in the game." },
  "tr-ab-opt": { zh: "{v} → {n}", en: "{v} → {n}" },
  "tr-ab-sub": { zh: "+1 约 {n} 场", en: "+1 in ~{n} matches" },
  "tr-ab-gained": { zh: "这次已经练了 +{n}", en: "+{n} so far" },
  "ge-ab": { zh: "{p} 练{k} +1{v}", en: "{p} trained {k} +1{v}" },
  "ge-ab-to": { zh: "（到 {v}）", en: " (now {v})" },
  "gh-ab": { zh: "能力训练：{k} +{n}", en: "Attribute training: {k} +{n}" },
  "nw-grow_ab": { zh: "{p} 的{k}练到了 99", en: "{p} has trained {k} to 99" },
  "tab-academy": { zh: "青训营", en: "Academy" },
  "tab-room": { zh: "更衣室", en: "Dressing room" },
  "rm-chem": { zh: "团队默契 {x}%", en: "Team chemistry {x}%" },
  "rm-chem-note": { zh: "首发每个人和这支队一起踢满 {n} 场就磨合好了。默契不满时模拟里首发每人总评最多 −{p}（一口气换一半首发大约 −1.5）。", en: "A starter is fully settled after {n} matches with the club. Below 100%, each starter loses up to {p} overall in simulations (swap half the XI at once and it's about −1.5)." },
  "rm-note": { zh: "上场会高兴，坐板凳会不满（主力最在乎）；输赢全队都受影响。心情折成状态：模拟时总评最多 ±{f}。低于 {r} 会要求转会、不和你续约。谈话承诺出场：之后 {g} 场里让他上 {n} 场算守住，不然食言扣得更多。", en: "Playing time pleases, the bench frustrates (regulars most); results move everyone. Mood becomes form: up to ±{f} overall in simulations. Below {r} a player asks to leave and won't renew. Promise playing time: give him {n} of the next {g} matches or the broken promise hurts more." },
  "rm-mood": { zh: "心情", en: "Mood" },
  "rm-form": { zh: "状态", en: "Form" },
  "rm-games": { zh: "磨合", en: "Settled" },
  "rm-request": { zh: "要求转会", en: "Wants out" },
  "rm-cfg-error": { zh: "调参台 config/morale.json 有问题，用的出厂数：{e}", en: "config/morale.json has a problem, using built-in defaults: {e}" },
  "rm-promise": { zh: "承诺出场", en: "Promise minutes" },
  "rm-let-go": { zh: "放他走", en: "Let him go" },
  "rm-refuse": { zh: "不放", en: "Refuse" },
  "rm-sulk": { zh: "消极", en: "Sulking" },
  "rm-wait": { zh: "等你回话 {n}/{m}", en: "Awaiting reply {n}/{m}" },
  "rm-listed": { zh: "挂牌中", en: "Listed" },
  "rm-req-note": { zh: "提了转会要求的人等你回话：「放他走」= 平价挂牌，他安心了，每场心情回升；「承诺出场」先稳住他；「不放」、拒掉买他的报价、或者 {w} 场都不理，他就消极 —— 模拟里总评再 −{f}，训练进度 ×{t}。转会窗开着时，别的球队会主动来问他。", en: "Players who asked to leave await your reply: \"Let him go\" lists him at par and his mood recovers each match; \"Promise minutes\" calms him for now; refusing, turning down a bid for him, or ignoring him for {w} matches makes him sulk — a further −{f} overall in simulations and training progress ×{t}. While a window is open, other clubs come asking for him." },
  "rm-ok-refuse": { zh: "你拒绝放 {p} 走，他开始消极（心情 {m}）", en: "You refused to let {p} go; he's sulking (mood {m})" },
  "rm-ok-let-go": { zh: "{p} 挂牌了（平价），转会日有球队来要人会给你报价", en: "{p} is listed at par; clubs will bid on transfer days" },
  "mkw-no_request": { zh: "他没提转会要求，或者已经在闹了。", en: "He hasn't asked to leave, or he is already sulking." },
  "rm-promised": { zh: "承诺中 {p}/{n}", en: "Promised {p}/{n}" },
  "rm-promise-used": { zh: "这季谈过了", en: "Talked this season" },
  "rm-ok": { zh: "{p}：心情变好了（{m}）", en: "{p}: mood lifted ({m})" },
  "rm-empty": { zh: "踢完第一场以后开始记心情。", en: "Moods are tracked from your first match." },
  "rl-core": { zh: "主力", en: "Starter" },
  "rl-rotation": { zh: "轮换", en: "Rotation" },
  "rl-fringe": { zh: "边缘", en: "Fringe" },
  "mkw-unhappy": { zh: "他提了转会要求，不和你续约。", en: "He has asked to leave and won't renew." },
  "mkw-promised": { zh: "这季已经和他谈过了。", en: "You've already talked to him this season." },
  "pc-renew-refuse": { zh: "他提了转会要求，不和你续约（先让他多上场、心情好起来）。", en: "He has asked to leave and won't renew (give him minutes first)." },
  "nw-mood_request": { zh: "{p} 对出场时间不满，要求转会", en: "{p} is unhappy with his playing time and asks to leave" },
  "nw-mood_settled": { zh: "{p} 撤回了转会要求", en: "{p} withdraws his transfer request" },
  // 开季的混乱 (R-181)
  "nw-pre_tour": { zh: "{p} 踢完夏天的大赛回来，开季体能只有 {c}", en: "{p} is back from the summer tournament with fitness at {c}" },
  "nw-pre_inj": { zh: "{p} 季前训练受伤（{k}），开季缺阵约 {n} 天", en: "{p} picked up a knock in pre-season ({k}), out for about {n} days" },
  "nw-mood_kept": { zh: "你兑现了给 {p} 的出场承诺", en: "You kept your promise of minutes to {p}" },
  "nw-mood_sulk-ignored": { zh: "{p} 提了转会要求一直没等到回话，开始消极", en: "{p} got no answer to his transfer request and is now sulking" },
  "nw-mood_sulk-refused": { zh: "你拒绝放 {p} 走，他开始消极", en: "You refused to let {p} go — he is sulking" },
  "nw-mood_sulk-bid": { zh: "你拒掉了 {t} 对 {p} 的报价，他很不满，开始消极", en: "You turned down {t}'s bid for {p} — he is unhappy and sulking" },
  "nw-mood_broke": { zh: "你没兑现给 {p} 的出场承诺，他很失望", en: "You broke your promise of minutes to {p} — he's bitter" },
  "nt-mood": { zh: "更衣室", en: "Dressing room" },
  "ac-head": { zh: "这个夏窗来的孩子", en: "This summer's intake" },
  "ac-note": { zh: "每个夏窗开的时候青训营来 {n} 个 16–18 岁的孩子。提拔进一线队签 3 季青训合同；夏窗关了还没提拔的就走了。潜力评价看天花板：S 最高。", en: "Each summer window {n} youngsters aged 16–18 arrive. Promoting one signs a 3-season academy contract; anyone not promoted by the end of the window leaves. Potential grade is the ceiling: S is the best." },
  "ac-closed": { zh: "夏窗关着：下个夏窗开的时候来新的一批。", en: "Summer window closed: the next intake arrives when it opens." },
  "ac-empty": { zh: "这批都处理完了。", en: "No one left in this intake." },
  "ac-promote": { zh: "提拔", en: "Promote" },
  "ac-ok": { zh: "{p} 提拔进一线队了", en: "{p} promoted to the first team" },
  "ac-squad": { zh: "一线队 {a} / {b} 人", en: "First team {a} / {b}" },
  "tag-farewell": { zh: "告别赛季", en: "Final season" },
  "nt-farewell": { zh: "告别", en: "Farewell" },
  "nt-retired": { zh: "退役", en: "Retired" },
  "nt-left": { zh: "离开", en: "Left" },
  "nt-youth": { zh: "青训", en: "Academy" },
  "nt-signing": { zh: "新援", en: "Signing" },
  "nt-wonderkid": { zh: "天才", en: "Wonderkid" },
  "nt-reborn": { zh: "转世", en: "Reincarnation" },
  "nw-reborn": { zh: "{o} 的转世 {p} 加入 {t} 青训营（{a} 岁，{pos}）", en: "{o}'s reincarnation {p} joins the {t} academy ({a}, {pos})" },
  "tag-reborn-of": { zh: "{p} 的转世", en: "Reincarnation of {p}" },
  "tag-reborn-as": { zh: "转世为 {p}", en: "Reborn as {p}" },
  "nw-reborn-back": { zh: "{p} 退役后转世，回到 {t} 青训营（{a} 岁，{pos}）", en: "{p} retires and is reborn at the {t} academy ({a}, {pos})" },
  "tag-reborn-back": { zh: "转世 · {s} 回到 {t}（{w} 在 {wt} 退役）", en: "Reborn · back at {t} in {s} (retired at {wt} in {w})" },
  "tag-retired": { zh: "{s} 退役", en: "Retired {s}" },
  "tag-left": { zh: "{s} 离开", en: "Left {s}" },
  "tag-youth": { zh: "青训出身", en: "Academy graduate" },
  "tag-signing": { zh: "外面签来", en: "Signed from outside" },
  "tag-new-youth": { zh: "青训", en: "Academy" },
  "tag-new-signing": { zh: "新援", en: "New" },
  "gr-gtype": { zh: "成长类型", en: "Growth type" },
  "gt-early": { zh: "早熟：涨得早，也老得早", en: "Early bloomer: peaks early, declines early" },
  "gt-normal": { zh: "正常", en: "Normal" },
  "gt-late": { zh: "晚熟：大器晚成，老得也晚", en: "Late bloomer: peaks late, lasts longer" },
  "sl-title": { zh: "人员变动", en: "Squad turnover" },
  "sl-counts": { zh: "全世界 {r} 人退役、{l} 人离开、{n} 名新人", en: "Worldwide: {r} retired, {l} left, {n} newcomers" },
  "sl-counts-rw": { zh: "全世界 {r} 人退役、{b} 人转世回来", en: "Worldwide: {r} retired, {b} reborn" },
  "sl-out": { zh: "你的队走了", en: "Your departures" },
  "sl-in": { zh: "你的队来了", en: "Your arrivals" },
  // ---- 转会和合同 (R-25)
  "tile-market": { zh: "转会", en: "Transfers" },
  "mk-title": { zh: "转会市场", en: "Transfer market" },
  "mk-open": { zh: "窗口开着", en: "Window open" },
  "mk-open-days": { zh: "开窗中 · 剩 {n} 天", en: "Open · {n} days left" },
  "mk-open-last": { zh: "开窗中 · 最后一天", en: "Open · last day" },
  "mk-open-round": { zh: "开窗中 · 到第 {n} 轮", en: "Open · until round {n}" },
  "win-chip-summer": { zh: "夏窗开着", en: "Summer window open" },
  "win-chip-winter": { zh: "冬窗开着", en: "Winter window open" },
  "mk-days": { zh: "剩 {n} 天", en: "{n} days left" },
  "mk-last": { zh: "最后一天", en: "last day" },
  "mk-until": { zh: "到第 {n} 轮", en: "until round {n}" },
  "mk-closed": { zh: "窗口关着", en: "Window closed" },
  "mk-window-open": { zh: "转会窗口开着，到 {d}", en: "Transfer window open until {d}" },
  "mk-window-open-r": { zh: "转会窗口开着，到第 {n} 轮", en: "Transfer window open until round {n}" },
  "mk-window-closed": { zh: "转会窗口关着", en: "Transfer window closed" },
  "mk-window-when": { zh: "夏窗：赛季开始到 9 月 1 日；冬窗：1 月", en: "Summer: season start to 1 September · Winter: January" },
  "mk-money": { zh: "账上 {c} · 工资 {w} / 预算 {b}（每年）· 一季收入 {r}", en: "Balance {c} · wages {w} / budget {b} a year · revenue {r} a season" },
  "mk-money-short": { zh: "账上 {c} · 工资 {w} / 预算 {b}（每年）", en: "Balance {c} · wages {w} / budget {b} a year" },
  "mk-f-ok": { zh: "只看愿意来的", en: "Only players willing to join" },
  "mk-no-way": { zh: "不愿来", en: "Won't join" },
  "mk-bids-n": { zh: "有 {n} 家报价等你回", en: "{n} offers waiting for your answer" },
  "mk-exp-n": { zh: "{n} 份合同这季踢完到期，不续就走", en: "{n} contracts expire at the end of this season — renew or lose them" },
  "mk-latest": { zh: "最近的转会", en: "Latest transfers" },
  "mk-exp-title": { zh: "这季到期的合同", en: "Contracts expiring" },
  "mk-hint": { zh: "开窗时 AI 各队会互相买人卖人，也会给你的人报价。买人、续约、解约都在球员页的「合同」里。", en: "While the window is open, AI clubs buy and sell among themselves and make offers for your players. Buying, renewing and releasing are on each player's Contract tab." },
  "tab-mk-search": { zh: "找人", en: "Find players" },
  "tab-mk-mine": { zh: "我的合同", en: "My contracts" },
  "tab-mk-bids": { zh: "报价", en: "Offers" },
  "tab-mk-free": { zh: "自由身", en: "Free agents" },
  "tab-mk-log": { zh: "转会动态", en: "Transfer news" },
  "th-value": { zh: "身价", en: "Value" },
  "th-wage": { zh: "年薪", en: "Wage" },
  "th-contract": { zh: "合同到", en: "Contract" },
  "th-club": { zh: "球队", en: "Club" },
  "mk-f-all": { zh: "全部", en: "All" },
  "mk-f-GK": { zh: "门将", en: "GK" },
  "mk-f-DEF": { zh: "后卫", en: "Defenders" },
  "mk-f-MID": { zh: "中场", en: "Midfielders" },
  "mk-f-FWD": { zh: "前锋", en: "Forwards" },
  "mk-f-min": { zh: "最低总评", en: "Min overall" },
  "mk-f-age": { zh: "最大年龄", en: "Max age" },
  "mk-f-value": { zh: "最高身价（百万欧）", en: "Max value (€M)" },
  "mk-f-name": { zh: "名字", en: "Name" },
  "mk-f-go": { zh: "找", en: "Search" },
  // 找人 (R-86)
  "mk-f-filters": { zh: "筛选", en: "Filters" },
  "mk-f-reset": { zh: "重置", en: "Reset" },
  "mk-fp-done": { zh: "完成", en: "Done" },
  "mk-fp-clear": { zh: "去掉这个条件", en: "Remove this filter" },
  "mk-f-line": { zh: "位置", en: "Position" },
  "mk-f-pos": { zh: "具体位置", en: "Exact position" },
  "mk-f-ages": { zh: "年龄", en: "Age" },
  "mk-f-ovrs": { zh: "总评", en: "Overall" },
  "mk-f-money": { zh: "身价 ≤（百万）", en: "Value ≤ (€M)" },
  "mk-f-wage": { zh: "年薪 ≤（百万）", en: "Wage ≤ (€M)" },
  "mk-f-role": { zh: "身份", en: "Status" },
  "mk-f-src": { zh: "来源", en: "Source" },
  "mk-src-club": { zh: "俱乐部", en: "Clubs" },
  "mk-src-free": { zh: "自由身", en: "Free agents" },
  "mk-src-legend": { zh: "传奇", en: "Legends" },
  "mk-src-nt": { zh: "无俱乐部国脚", en: "Clubless internationals" },
  "mk-f-kind": { zh: "有这类卡", en: "Has a card of" },
  "mk-f-club": { zh: "俱乐部", en: "Club" },
  "mk-f-nat": { zh: "国籍", en: "Nationality" },
  "mk-f-league": { zh: "联赛", en: "League" },
  "mk-f-any": { zh: "不限", en: "Any" },
  "mk-f-exp": { zh: "合同这季到期", en: "Contract expiring" },
  "mk-f-listed": { zh: "挂牌中", en: "Listed" },
  "mk-f-loan": { zh: "可租借", en: "Loanable" },
  "mk-f-more": { zh: "条件", en: "Conditions" },
  "mk-f-sort": { zh: "排序", en: "Sort" },
  "mk-s-ovr": { zh: "总评高", en: "Overall" },
  "mk-s-value": { zh: "身价低", en: "Cheapest" },
  "mk-s-age": { zh: "年轻", en: "Youngest" },
  "mk-found": { zh: "找到 {n} 人", en: "{n} found" },
  "mk-found-cap": { zh: "（显示前 50 个）", en: " (showing 50)" },
  "mk-pick-back": { zh: "← 回到结果", en: "← Back to results" },
  "mk-pick-nat": { zh: "选国籍", en: "Pick a nationality" },
  "mk-pick-league": { zh: "选联赛", en: "Pick a league" },
  // 没有俱乐部的国脚 (R-87)
  "mk-nt-free": { zh: "没有俱乐部的国脚", en: "Internationals without a club" },
  "mk-nt-free-note": { zh: "游戏给没授权的国家队生成的球员，任何俱乐部都没有。只有你能签：不要转会费，按他要的工资签。", en: "Players the game generated for unlicensed national teams; no club has them. Only you can sign them: no fee, just his wage." },
  "mk-nt-club": { zh: "无俱乐部 · {t}", en: "No club · {t}" },
  "mk-tag-gen": { zh: "游戏生成", en: "Generated" },
  "mk-legend-free": { zh: "传奇", en: "Legends" },
  "mk-legend-free-note": { zh: "游戏里只剩变体卡的球员（退役传奇等），这个世界里没有他们。只有你能签：不要转会费，按他要的工资签。年龄是卡上的，没人签就不变；这里列总评前 150 个，其余的用「找人」搜。", en: "Players the game only has variant cards for (retired legends and others); nobody in this world has them. Only you can sign them: no fee, just his wage. Age is the card's and stays put until someone signs him; the top 150 are listed here, find the rest with Search." },
  "mk-legend-club": { zh: "无俱乐部 · 传奇", en: "No club · Legend" },
  "mk-tag-legend": { zh: "传奇", en: "Legend" },
  "mk-pick-confed": { zh: "选大洲", en: "Pick a continent" },
  "mk-pick-in": { zh: "选国籍 · {c}", en: "Nationality · {c}" },
  "mk-pick-up": { zh: "← 回到大洲", en: "← Back to continents" },
  "mk-pick-all": { zh: "整个{c}", en: "All of {c}" },
  "cf-UEFA": { zh: "欧洲", en: "Europe" },
  "cf-CONMEBOL": { zh: "南美洲", en: "South America" },
  "cf-CONCACAF": { zh: "中北美洲及加勒比", en: "North & Central America" },
  "cf-AFC": { zh: "亚洲", en: "Asia" },
  "cf-CAF": { zh: "非洲", en: "Africa" },
  "cf-OFC": { zh: "大洋洲", en: "Oceania" },
  "cf-OTHER": { zh: "其他", en: "Other" },
  "mk-none": { zh: "没找到合适的人。", en: "No players found." },
  "mk-search-hint": { zh: "点头像进球员页，在「合同」里出价", en: "Click a face to open the player and make an offer on his Contract tab" },
  "mk-bid-line": { zh: "{t} 出价 {f} 求购 {p}", en: "{t} offer {f} for {p}" },
  "mk-accept": { zh: "接受", en: "Accept" },
  "mk-reject": { zh: "拒绝", en: "Reject" },
  "mk-st-accepted": { zh: "已接受", en: "Accepted" },
  "mk-st-rejected": { zh: "已拒绝", en: "Rejected" },
  "mk-st-expired": { zh: "已过期", en: "Expired" },
  "mk-no-bids": { zh: "还没有报价。", en: "No offers yet." },
  "mk-bids-until": { zh: "报价开到关窗（{d}）为止，对方开价时就把钱留好了", en: "Offers stay open until the window closes ({d}); the club sets the money aside when it bids" },
  "mk-bids-until-r": { zh: "报价开到关窗（第 {n} 轮）为止，对方开价时就把钱留好了", en: "Offers stay open until the window closes (round {n}); the club sets the money aside when it bids" },
  "mk-no-free": { zh: "现在没有自由身。赛季末合同到期没续的人会出现在这里。", en: "No free agents right now. Players whose contracts run out appear here at season end." },
  "mk-no-log": { zh: "还没有转会。", en: "No transfers yet." },
  "mk-log-buy": { zh: "{p}：{a} → {b}，{f}", en: "{p}: {a} → {b}, {f}" },
  "mk-log-free": { zh: "{p} 以自由身加盟 {b}", en: "{p} joined {b} on a free" },
  "mk-log-expire": { zh: "{p} 合同到期离开 {a}", en: "{p} left {a} as his contract ran out" },
  "mk-log-release": { zh: "{p} 被 {a} 解约", en: "{p} was released by {a}" },
  "mk-free-agent": { zh: "自由身", en: "Free agent" },
  "tab-contract": { zh: "合同", en: "Contract" },
  // 变体卡 (R-34)
  "tab-cards": { zh: "变体卡", en: "Cards" },
  "vc-note": { zh: "选一张卡给他用：位置、技能、逆足、惯用脚、身高体重、打法风格、动作和样子都换成这张卡的，练成的位置和技能留着；能力、年龄、成长还是联赛里的他（总评 {o}）。游戏开着就马上写进去，不然下次开球前写。",
    en: "Pick a card for him. Positions, skills, weak foot, preferred foot, height and weight, playing style, animations and look all come from the card, and positions and skills he has trained stay; his abilities, age and growth stay his league ones (overall {o}). It goes into the game right away if the game is running, otherwise before the next kick-off." },
  "vc-now": { zh: "正在用：{k}", en: "Using: {k}" },
  "vc-current": { zh: "正在用", en: "In use" },
  "vc-orig": { zh: "原来的卡", en: "original" },
  "vc-card-ovr": { zh: "卡面原本 {n}", en: "Card rated {n}" },
  "vc-applied": { zh: "换卡写进游戏了（重读 {ms} ms）", en: "Card written into the game (reloaded in {ms} ms)" },
  "vc-later": { zh: "换好了，下次开球前写进游戏", en: "Card changed; it goes into the game before the next kick-off" },
  "vc-failed": { zh: "换好了，但写进游戏失败：{e}（开球前会再写一次）", en: "Card changed, but writing it into the game failed: {e} (it will be retried before kick-off)" },
  "vc-kind-base": { zh: "基础卡", en: "Base card" },
  "vc-kind-0000": { zh: "标准卡", en: "Standard" },
  "vc-kind-0100": { zh: "传奇", en: "Legendary" },
  "vc-kind-0300": { zh: "周最佳", en: "POTW" },
  "vc-kind-0301": { zh: "月最佳", en: "POTM" },
  "vc-kind-0302": { zh: "赛季最佳", en: "POTS" },
  "vc-kind-0400": { zh: "活动企划", en: "Event" },
  "vc-kind-0500": { zh: "俱乐部赛季", en: "Club season" },
  "vc-kind-0501": { zh: "Big Time", en: "Big Time" },
  "vc-kind-0600": { zh: "Selection", en: "Selection" },
  "vc-kind-0601": { zh: "Show Time", en: "Show Time" },
  "pc-value": { zh: "身价", en: "Value" },
  "pc-wage": { zh: "年薪", en: "Wage" },
  "pc-contract": { zh: "合同踢到", en: "Contract until" },
  "pc-left": { zh: "这季踢完还剩 {n} 季", en: "{n} more seasons after this one" },
  "pc-expiring": { zh: "这季踢完到期", en: "Expires at the end of this season" },
  "pc-club": { zh: "现在", en: "Club" },
  "pc-bid-title": { zh: "出价", en: "Make an offer" },
  "pc-sign-title": { zh: "签下这个自由身", en: "Sign this free agent" },
  "pc-renew-title": { zh: "续约", en: "Renew contract" },
  "pc-fee": { zh: "转会费（百万欧）", en: "Fee (€M)" },
  "pc-offer-wage": { zh: "年薪（百万欧）", en: "Wage (€M a year)" },
  "pc-years": { zh: "签几季", en: "Seasons" },
  "pc-ask": { zh: "对方要价 {f}，他要年薪 {w}。", en: "The club wants {f}; he wants {w} a year." },
  "pc-renew-ask": { zh: "他要年薪 {w}。", en: "He asks {w} a year." },
  "pc-go-bid": { zh: "出价", en: "Make offer" },
  "pc-go-sign": { zh: "签下", en: "Sign" },
  "pc-go-renew": { zh: "续约", en: "Renew" },
  "pc-release": { zh: "解约", en: "Release" },
  "pc-release-note": { zh: "解约要赔剩下工资的一半，他成了自由身。", en: "Releasing costs half his remaining wages; he becomes a free agent." },
  "pc-release-confirm": { zh: "确定和 {p} 解约？要赔 {x}。", en: "Release {p}? It costs about {x}." },
  "pc-unwilling": { zh: "他不愿意去比现在明显弱的队。", en: "He won't drop to a clearly weaker club." },
  "pc-window-closed": { zh: "转会窗口关着，开窗才能买人。", en: "The transfer window is closed." },
  "mk-ok-buy": { zh: "成交！", en: "Deal done!" },
  "mk-ok-sold": { zh: "成交：卖了 {x}。", en: "Deal: sold for {x}." },
  "mk-ok-renew": { zh: "续约了。", en: "Contract renewed." },
  "mk-ok-release": { zh: "解约了，赔了 {x}。", en: "Released; paid {x}." },
  "mk-ok-accept": { zh: "卖了。", en: "Sold." },
  "mkw-fee": { zh: "对方不卖：要价 {x}。", en: "Rejected: the club wants {x}." },
  "mkw-wage": { zh: "他不签：要年薪 {x}。", en: "He refuses: he wants {x} a year." },
  "mkw-unwilling": { zh: "他不愿意去比现在明显弱的队。", en: "He won't drop to a clearly weaker club." },
  "mkw-cash": { zh: "账上的钱不够。", en: "Not enough money." },
  "mkw-number": { zh: "填的数字不对。", en: "That number doesn't look right." },
  "mkw-buyer_cash": { zh: "对方已经买不起了，这份报价作废。", en: "They can't afford it anymore — this bid is void." },
  "mkw-buyer_wage": { zh: "对方工资满了，这份报价作废。", en: "Their wage bill is full — this bid is void." },
  "mkw-wage_budget": { zh: "签了工资会超预算太多。", en: "That would blow the wage budget." },
  "mkw-window": { zh: "转会窗口关着。", en: "The transfer window is closed." },
  "mkw-squad": { zh: "一队最多 40 人，满了。", en: "Squad is full (40)." },
  "mkw-who": { zh: "不行。", en: "Not possible." },
  "mkw-counter": { zh: "对方还价：{x}（{m}）。", en: "They come back with {x} ({m})." },
  "mkw-walked": { zh: "谈崩了：对方 30 天内不再谈这个人。", en: "Talks broke down: no more talks about him for 30 days." },
  "mkw-on_loan": { zh: "他在租借中，不能买。", en: "He's on loan and can't be bought." },
  "mkw-not_loanable": { zh: "他是那队的主力，不外租。", en: "He's a key player there — not available on loan." },
  "mkw-loan_max": { zh: "一季最多租 3 个人。", en: "You can loan in at most 3 players a season." },
  "mkw-lender_short": { zh: "那队人手不够，不外租。", en: "They're short of players and won't loan him out." },
  "mkw-mode": { zh: "不行。", en: "Not possible." },
  "mkw-swap_max": { zh: "一笔最多搭 {n} 个人。", en: "At most {n} players per deal." },
  "mkw-swap_who": { zh: "搭的人不行（租借中的人不能搭）。", en: "That player can't be included (players on loan can't)." },
  "mkw-swap_unwilling": { zh: "搭的人不愿意去那队。", en: "A player you offered won't join them." },
  "mkw-swap_squad": { zh: "对方人满了，搭不进去。", en: "Their squad is full." },
  "mkw-counter-swap": { zh: "对方还价：整份要 {x}，你搭的人作价 {v}，还要现金 {c}（{m}）。", en: "They come back: {x} in total — your players count {v}, so {c} in cash ({m})." },
  "pc-swap-title": { zh: "拿人抵转会费", en: "Include players" },
  "pc-swap-note": { zh: "最多搭 {n} 个你的人，对方按它眼里的价值作价（它缺这个位置就值得多），和现金加起来算一份报价。解约金只收现金。", en: "Offer up to {n} of your players as part of the fee. They're valued as the other club sees them (more if it needs that position) and added to the cash. Release clauses are cash only." },
  "pc-swap-sum": { zh: "作价合计 {v} · 现金 {c} · 整份 {t}", en: "Players {v} · cash {c} · total {t}" },
  "pc-swap-no": { zh: "不愿去", en: "Won't go" },
  "pc-talking-swap": { zh: "在谈：对方现在要整份 {f}（你搭的人作价 {v}，还要现金 {c}；{m}）。", en: "In talks: they want {f} in total (your players count {v}, so {c} in cash; {m})." },
  "mk-log-swap": { zh: "{p}：{a} → {b}，交换作价 {f}", en: "{p}: {a} → {b}, part-exchange valued {f}" },
  "mk-ok-swap": { zh: "成交！付了现金 {c}，搭过去 {n} 人。", en: "Deal done! Paid {c} in cash plus {n} player(s)." },
  "mk-mood-high": { zh: "耐心还足", en: "patient" },
  "mk-mood-mid": { zh: "有点不耐烦", en: "getting impatient" },
  "mk-mood-low": { zh: "快没耐心了", en: "nearly out of patience" },
  "mk-counter": { zh: "还价", en: "Counter" },
  "mk-counter-ph": { zh: "你要多少", en: "Your price" },
  "mk-h-ai": { zh: "对方", en: "them" },
  "mk-h-you": { zh: "你", en: "you" },
  "mk-st-walked": { zh: "谈崩了", en: "Walked away" },
  "mk-bid-loan-line": { zh: "{t} 想租 {p}：租借费 {f}，他们付 {s} 工资{b}", en: "{t} want {p} on loan: fee {f}, they pay {s} of his wages{b}" },
  "mk-loan-buy-opt": { zh: "，可选择买断 {x}", en: ", option to buy for {x}" },
  "mk-loan-buy-must": { zh: "，到期强制买断 {x}", en: ", obligation to buy for {x}" },
  "mk-ok-loan": { zh: "租来了：你付 {s} 的工资。", en: "Loan agreed: you pay {s} of his wages." },
  "mk-ok-loanbuy": { zh: "买断了，他留下了。", en: "Bought outright — he stays." },
  "mk-ok-list": { zh: "挂牌了：转会日有球队来要人会给你报价。", en: "Listed: clubs will make offers on transfer days." },
  "mk-ok-unlist": { zh: "撤牌了。", en: "Taken off the list." },
  "mk-tag-listed": { zh: "挂牌", en: "Listed" },
  "mk-tag-loan": { zh: "租借", en: "On loan" },
  // 合同页聊天 (R-147)
  "ct-mood": { zh: "心情", en: "Mood" },
  "ct-mood-high": { zh: "很开心", en: "Happy" },
  "ct-mood-ok": { zh: "还行", en: "Content" },
  "ct-mood-meh": { zh: "有点不满", en: "Uneasy" },
  "ct-mood-low": { zh: "不开心", en: "Unhappy" },
  "ct-mood-out": { zh: "想走", en: "Wants out" },
  "ct-st-req": { zh: "要求转会", en: "Transfer request" },
  "ct-st-sulk": { zh: "消极", en: "Sulking" },
  "ct-st-promise": { zh: "承诺出场 {p}/{need}（{n}/{g} 场）", en: "Promised minutes {p}/{need} ({n}/{g} games)" },
  "ct-st-bench": { zh: "连坐 {n} 场", en: "Benched {n} in a row" },
  "ct-why-leave": { zh: "他为什么想走", en: "Why he wants out" },
  "ct-why-now": { zh: "什么在影响他的心情", en: "What's weighing on him" },
  "ct-why-good": { zh: "他满意的", en: "What he likes" },
  "ct-pin": { zh: "现在的合同", en: "Current contract" },
  "ct-pin-none": { zh: "没有合同", en: "No contract" },
  "ct-why-none": { zh: "最近没什么让他不满的。", en: "Nothing has bothered him lately." },
  "ct-why-later": { zh: "你的队踢一场以后才看得出来。", en: "Shows up after your team's next match." },
  "ct-why-time-neg": { zh: "坐板凳", en: "Sitting on the bench" },
  "ct-why-time-pos": { zh: "上场时间够", en: "Getting minutes" },
  "ct-why-result-neg": { zh: "球队成绩差", en: "Team results" },
  "ct-why-result-pos": { zh: "球队在赢球", en: "Team is winning" },
  "ct-why-perf-neg": { zh: "自己踢得不好", en: "His own form" },
  "ct-why-perf-pos": { zh: "自己踢得好", en: "Playing well" },
  "ct-why-wage-neg": { zh: "工资比队友低", en: "Paid less than teammates" },
  "ct-why-wage-pos": { zh: "工资比队友高", en: "Paid more than teammates" },
  "ct-why-listed-neg": { zh: "被你挂牌了", en: "You listed him" },
  "ct-why-listed-pos": { zh: "你挂牌放他走", en: "You listed him as he asked" },
  "ct-why-leader-neg": { zh: "更衣室大佬不高兴", en: "Dressing-room leaders unhappy" },
  "ct-why-leader-pos": { zh: "更衣室气氛好", en: "Good dressing room" },
  "ct-why-circle-neg": { zh: "老乡提了转会", en: "A compatriot wants out" },
  "ct-why-circle-pos": { zh: "老乡们都好", en: "Compatriots settled" },
  "ct-why-promise-neg": { zh: "你食言了", en: "You broke a promise" },
  "ct-why-promise-pos": { zh: "你说到做到", en: "You kept your promise" },
  "ct-today": { zh: "今天", en: "Today" },
  "ct-send": { zh: "发送", en: "Send" },
  "ct-q-renew": { zh: "续约", en: "Renew" },
  "ct-q-promise": { zh: "承诺出场", en: "Promise minutes" },
  "ct-q-list": { zh: "挂牌", en: "List" },
  "ct-q-refuse": { zh: "不放你走", en: "Refuse to sell" },
  "ct-q-release": { zh: "解约", en: "Release" },
  "ct-q-number": { zh: "号码", en: "Shirt number" },
  "tm-starters": { zh: "首发", en: "Starting XI" },
  "tm-bench": { zh: "替补", en: "Substitutes" },
  "ct-number": { zh: "球衣号码", en: "Shirt number" },
  "ct-number-note": { zh: "他现在穿 {n} 号。换成哪个号（1–99）？那个号有队友穿着就两人对换。", en: "He wears number {n}. Which number (1–99)? If a teammate has it, they swap." },
  "ct-me-number": { zh: "下场开始你穿 {n} 号吧。", en: "From the next game, you'll wear number {n}." },
  "ct-p-number_ok": { zh: "{n} 号？好，我喜欢这个号。", en: "Number {n}? Great, I like it." },
  "ct-p-number_same": { zh: "老板，我现在就是 {n} 号啊。", en: "Boss, I already wear number {n}." },
  "ct-sys-number_swap": { zh: "{o} 换成了 {n} 号。", en: "{o} now wears number {n}." },
  "mkw-number": { zh: "号码要在 1–99 之间。", en: "The number has to be between 1 and 99." },
  "ct-renew-ask": { zh: "他要年薪 {w}（解约金 2.5 倍）。给少了他会还价，低得太多他会翻脸，这季就不谈了。", en: "He wants {w} a year (2.5× clause). Offer less and he haggles; insult him and talks are off for the season." },
  "ct-no-renew-req": { zh: "他提了转会要求，现在不谈续约。", en: "He has asked to leave and won't talk about a new deal." },
  "ct-no-renew-walked": { zh: "这季谈崩了，他不再和你谈续约。", en: "Talks broke down; no renewal this season." },
  "ct-promise-note": { zh: "答应他出场时间：接下来 5 场里至少上 3 场。做到了他更高兴，做不到会更失望。一季只能答应一次。", en: "Promise him minutes: at least 3 of the next 5 games. Keep it and he's happier; break it and it's worse. Once a season." },
  "ct-no-promise": { zh: "这季已经答应过他了。", en: "You've already promised him this season." },
  "ct-refuse-note": { zh: "明说不放他走：他心情会掉一截，开始消极（训练慢、比赛状态差）。", en: "Tell him he's not leaving: his mood drops and he starts sulking (slower training, worse form)." },
  "ct-release-note": { zh: "解约要赔剩下工资的一半：{x}。他成了自由身。", en: "Releasing him costs half his remaining wages: {x}. He becomes a free agent." },
  "ct-op-sulk": { zh: "……", en: "…" },
  "ct-op-req": { zh: "我的转会要求你考虑得怎么样了？", en: "Have you thought about my transfer request?" },
  "ct-op-exp": { zh: "老板，我的合同这季就到期了，我们聊聊？", en: "Boss, my contract runs out this season. Can we talk?" },
  "ct-op-low": { zh: "老板，最近我不太开心。", en: "Boss, I'm not happy at the moment." },
  "ct-op-mid": { zh: "老板，找我有事？", en: "Boss, you wanted to see me?" },
  "ct-op-high": { zh: "最近感觉很好，谢谢老板！", en: "Feeling great lately, thanks boss!" },
  "ct-me-renew": { zh: "续约 {y} 季，年薪 {w}，解约金 {b} 倍身价。", en: "{y} more seasons at {w} a year, release clause {b}× value." },
  "ct-p-renew_deal": { zh: "成交！{y} 季，年薪 {w}。谢谢老板信任。", en: "Deal! {y} seasons at {w}. Thanks for the trust, boss." },
  "ct-p-renew_counter": { zh: "这个数我接受不了。{w}，我们就签。", en: "I can't accept that. Make it {w} and we sign." },
  "ct-p-renew_walk": { zh: "你这是在侮辱我。这季别再谈了。", en: "That's an insult. We're done talking this season." },
  "ct-p-renew_closed": { zh: "我说过了，这季不谈了。", en: "I told you, not this season." },
  "ct-p-renew_req": { zh: "我已经说了想走，现在不谈续约。", en: "I've told you I want to leave. I'm not signing anything." },
  "ct-sys-renew_budget": { zh: "签不了：签了工资会超出预算。", en: "Can't sign: it would break the wage budget." },
  "ct-me-promise": { zh: "接下来我会给你出场时间。", en: "You'll get your minutes from now on." },
  "ct-p-promise_ok": { zh: "好，我等着看你说到做到。", en: "OK. I'll hold you to that." },
  "ct-p-promise_dup": { zh: "这季你已经答应过我一次了。", en: "You already promised me that this season." },
  "ct-me-refuse": { zh: "我不会放你走。", en: "You're not leaving." },
  "ct-p-refused": { zh: "……那我也没什么好说的了。", en: "…Then I've nothing more to say." },
  "ct-me-list": { zh: "我把你挂牌了（{mode}）。", en: "I've put you on the market ({mode})." },
  "ct-p-list_hurt": { zh: "你要卖我？……我明白了。", en: "You're selling me? …I see." },
  "ct-p-list_req": { zh: "谢谢，你理解我。", en: "Thank you for understanding." },
  "ct-p-list_loan": { zh: "去别的地方踢踢也好。", en: "Playing somewhere else for a while could be good." },
  "ct-me-unlist": { zh: "我把你撤牌了。", en: "I've taken you off the market." },
  "ct-p-unlist_ok": { zh: "太好了，我还想留在这儿。", en: "Great, I want to stay here." },
  "ct-p-unlist_req": { zh: "为什么？我想走。", en: "Why? I want to leave." },
  "ct-me-release": { zh: "我们解约吧（赔 {pay}）。", en: "Let's end your contract (paying {pay})." },
  "ct-p-release_bye": { zh: "好吧。祝球队好运。", en: "Fine. Good luck to the team." },
  "ct-me-let_go": { zh: "合同到期就让你走。", en: "You can go when your contract runs out." },
  "ct-p-let_go_ok": { zh: "明白。这些年谢谢了。", en: "Understood. Thanks for everything." },
  "ct-p-request": { zh: "老板，我想走。在这儿我待不下去了。", en: "Boss, I want to leave. I can't stay here." },
  "ct-p-settled": { zh: "之前说想走的事，算了吧。我现在挺好。", en: "Forget what I said about leaving. I'm fine now." },
  "ct-p-sulk_ignored": { zh: "我等了你好几场，你一句话都没有。", en: "I waited for games and you said nothing." },
  "ct-p-kept": { zh: "你说到做到，谢谢。", en: "You kept your word. Thanks." },
  "ct-p-broke": { zh: "你答应我的出场时间呢？", en: "What happened to the minutes you promised me?" },
  "ct-p-bench": { zh: "我已经连着 {n} 场没上了。", en: "I haven't played in {n} games." },
  "rp-sub-on": { zh: "↑ 替补上场", en: "↑ Sub on" },
  "rp-sub-off": { zh: "↓ 换下", en: "↓ Subbed off" },
  "mk-c-expiring": { zh: "到期", en: "Expiring" },
  "mk-c-left": { zh: "还剩 {n} 季", en: "{n} more" },
  "mk-c-last": { zh: "最后一季", en: "Final season" },
  "mk-c-x-on": { zh: "合同信息", en: "Contract" },
  "mk-c-x-off": { zh: "收起", en: "Hide" },
  "mk-tag-request": { zh: "要求转会·身价受压", en: "Wants out · cut price" },
  "tab-mk-loans": { zh: "租借", en: "Loans" },
  "tab-mk-fin": { zh: "财政", en: "Finances" },
  "fin-sum": { zh: "本季收支", en: "This season" },
  "fin-book": { zh: "账本", en: "Ledger" },
  "fin-item": { zh: "项目", en: "Item" },
  "fin-now": { zh: "到现在", en: "So far" },
  "fin-est": { zh: "赛季末结账（估）", en: "Season-end (est.)" },
  "fin-last": { zh: "上季", en: "Last season" },
  "fin-net": { zh: "合计", en: "Net" },
  "fin-cost": { zh: "球队开支（工资 + 转会费摊销）{c}，占一季收入 {r} 的 {p}%（欧足联的线是 {l}%）", en: "Squad cost (wages + transfer amortisation) {c}: {p}% of {r} revenue (UEFA limit {l}%)" },
  "fin-note": { zh: "门票、转播、商业、名次奖金、员工和设施、工资在赛季末一起结；买卖球员、租借费、解约、董事会奖金、欧战奖金（参赛、每场胜平、晋级、夺冠）当场进出。估算按现在的名次（第 {p}）、收入和工资。", en: "Tickets, TV, commercial, prize money, staff, facilities and wages are settled at season end; transfers, loan fees, releases, board bonuses and UEFA prize money (entry, each win or draw, each round reached, the title) move money straight away. Estimate uses your current position ({p}), revenue and wages." },
  "fin-empty": { zh: "还没有账。买卖球员、赛季末结账以后会记在这里。", en: "Nothing yet. Transfers and the season-end settlement are recorded here." },
  "fin-k-tickets": { zh: "门票", en: "Matchday" },
  "fin-k-tv": { zh: "转播", en: "Broadcasting" },
  "fin-k-commercial": { zh: "商业（赞助、周边）", en: "Commercial" },
  "fin-k-prize": { zh: "联赛名次奖金", en: "League prize money" },
  "fin-k-euro": { zh: "欧战奖金", en: "UEFA prize money" },
  "rt-title": { zh: "退役的明星：去向你来定", en: "Retiring stars: you decide" },
  "rt-note": { zh: "开下一季时生效。转世：本人 16 岁回到效力最久的队的青训；考教练证：几季后成为传奇教练，能请进你的教练组。", en: "Takes effect when the next season starts. Reborn: he returns aged 16 to the academy of the club he served longest. Coaching: after a few seasons he becomes a legend coach you can hire." },
  "rt-reborn": { zh: "转世回青训", en: "Reborn to academy" },
  "rt-coach": { zh: "去考教练证", en: "Coaching badge" },
  "rt-default": { zh: "不选的话：{w}", en: "If you don't choose: {w}" },
  "rt-chosen": { zh: "已选好，开下一季时生效", en: "Chosen; applies when the next season starts" },
  "todo-cap": { zh: "待处理", en: "To do" },
  "todo-n": { zh: "{n} 件待处理", en: "{n} to deal with" },
  "todo-bids": { zh: "{n} 份报价等你回", en: "{n} offer(s) to answer" },
  "todo-offers": { zh: "{n} 家球队请你执教", en: "{n} job offer(s)" },
  "todo-academy": { zh: "青训营 {n} 人等你挑", en: "{n} academy prospect(s) to pick" },
  "mk-offer-btn": { zh: "出价", en: "Bid" },
  "working": { zh: "处理中…", en: "Working…" },
  "working-season": { zh: "正在换季：颁奖、退役和新人、合同到期、开夏窗、排新赛季的赛程…", en: "Starting the new season: awards, retirements and newcomers, contracts, the summer window, fixtures…" },
  "ahead-label": { zh: "连续模拟", en: "Simulate ahead" },
  "ahead-n5": { zh: "5 场", en: "5 matches" },
  "ahead-month": { zh: "到月底", en: "To month end" },
  "ahead-season": { zh: "到这季踢完", en: "To season end" },
  "ahead-running": { zh: "连续模拟中：已经踢了 {n} 场", en: "Simulating: {n} played so far" },
  "ahead-stop": { zh: "停下", en: "Stop" },
  "ahead-r-done": { zh: "连续模拟完了：踢了 {n} 场", en: "Done: {n} matches simulated" },
  "ahead-r-stopped": { zh: "停下了：踢了 {n} 场", en: "Stopped after {n} matches" },
  "ahead-r-season_end": { zh: "这季你的比赛都踢完了（这次 {n} 场）", en: "Your season is over ({n} matches this run)" },
  "ahead-r-bids": { zh: "有球队给你的球员报价，先停下（踢了 {n} 场）", en: "A club made an offer for one of your players; stopped after {n}" },
  "ahead-r-offers": { zh: "有球队想请你执教，先停下（踢了 {n} 场）", en: "A club wants you as manager; stopped after {n}" },
  "ahead-r-sacked": { zh: "你被解雇了（踢了 {n} 场）", en: "You were sacked (after {n} matches)" },
  "ahead-r-decide": { zh: "有一场要你定谁晋级（踢了 {n} 场）", en: "A tie needs your decision (after {n} matches)" },
  "ahead-r-switched": { zh: "存档换了，停下（踢了 {n} 场）", en: "Save changed; stopped after {n}" },
  "ahead-error": { zh: "连续模拟出错：{e}", en: "Simulating ahead failed: {e}" },
  "fast-sim-on": { zh: "不弹战报：开", en: "Skip report: on" },
  "fast-sim-off": { zh: "不弹战报：关", en: "Skip report: off" },
  "fx-hot": { zh: "{n} 连胜", en: "{n} wins in a row" },
  "fx-ub": { zh: "不败 {n} 场", en: "Unbeaten in {n}" },
  "fx-inv": { zh: "不败赛季 ×{n}", en: "Invincible season ×{n}" },
  "nw-invincible": { zh: "{t} 在{l}整季不败：{w} 胜 {d} 平，进 {gf} 失 {ga}", en: "{t} went the whole {l} season unbeaten: {w} wins, {d} draws, {gf}–{ga}" },
  "rc-invincible": { zh: "不败赛季", en: "Invincible seasons" },
  "rc-inv-line": { zh: "{s} · {l} · {w} 胜 {d} 平 · {pts} 分", en: "{s} · {l} · W{w} D{d} · {pts} pts" },
  "new-season-meta": { zh: "新赛季还没开踢", en: "Season not started" },
  "fin-k-bonus": { zh: "董事会奖金", en: "Board bonus" },
  "fin-k-sell": { zh: "卖人", en: "Player sales" },
  "fin-k-buy": { zh: "买人", en: "Player purchases" },
  "fin-k-loan_fee": { zh: "租借费", en: "Loan fees" },
  "fin-k-release": { zh: "解约赔偿", en: "Release payouts" },
  "fin-k-wages": { zh: "工资", en: "Wages" },
  "fin-k-staff": { zh: "员工", en: "Staff" },
  "fin-k-facilities": { zh: "设施", en: "Facilities" },
  "fin-wf-title": { zh: "赛季末账上（估）", en: "Balance at season end (est.)" },
  "fin-wf-sub": { zh: "不再买卖的话，结账后账上约 {e}（名次奖金按现在第 {p} 名算）", en: "With no more transfers, about {e} after the season-end settlement (prize money at your current position, {p})" },
  "fin-wf-start": { zh: "现在", en: "Now" },
  "fin-wf-end": { zh: "赛季末", en: "Season end" },
  "fin-wf-after": { zh: "之后账上 {c}", en: "Balance after: {c}" },
  "fin-wf-k-commercial": { zh: "商业", en: "Commercial" },
  "fin-wf-k-prize": { zh: "名次奖金", en: "Prize money" },
  "fin-wage-title": { zh: "工资（每年）", en: "Wages (per year)" },
  "fin-wage-budget": { zh: "预算 {b}", en: "Budget {b}" },
  "fin-wage-cap": { zh: "上限 {c}", en: "Limit {c}" },
  "fin-wage-ok": { zh: "在预算内，还能加 {r}/年 的工资", en: "Within budget: room for {r} a year more" },
  "fin-wage-over": { zh: "超预算 {o}，还能加 {r}/年 的工资", en: "{o} over budget: room for {r} a year more" },
  "fin-wage-full": { zh: "超过上限 {o}：签人、续约、租借会被拒，先卖人或放人", en: "{o} over the limit: signings, renewals and loans will be refused until you sell or release someone" },
  "fin-wage-note": { zh: "工资不按月扣，赛季末结账时一次付清一整年。签人、续约、租借、提拔之后，工资总额不能超过预算的 {x} 倍（上限）。", en: "Wages aren't paid monthly: the whole year is paid at the season-end settlement. After a signing, renewal, loan or promotion the wage bill can't exceed {x}× the budget (the limit)." },
  "mk-loan-in-title": { zh: "租来的人", en: "Loaned in" },
  "mk-loan-out-title": { zh: "租出去的人", en: "Loaned out" },
  "mk-no-loans": { zh: "没有租借。租人在球员页的「合同」里；把人租出去在自己球员的「合同」里挂租借牌。", en: "No loans. Loan players in from their Contract tab; list your own for loan on theirs." },
  "th-clause": { zh: "解约金", en: "Clause" },
  "pc-clause": { zh: "解约金", en: "Release clause" },
  "pc-clause-note": { zh: "出到解约金就不用和俱乐部谈，直接和他签。", en: "Offer the release clause and you skip the club and deal with him directly." },
  "pc-go-clause": { zh: "按解约金买 {x}", en: "Pay the clause {x}" },
  "pc-beta": { zh: "新合同的解约金", en: "New release clause" },
  "pc-beta-note": { zh: "解约金是身价的几倍：定得越高越不容易被挖走，但他要的工资越高（超过 2 倍后每高 1 倍工资 +8%）。", en: "Clause as a multiple of value: higher is harder to poach, but he asks more wages (+8% per 1× above 2×)." },
  "pc-talking": { zh: "在谈：对方现在要价 {f}（{m}）。", en: "In talks: they now want {f} ({m})." },
  "pc-walked": { zh: "和对方谈崩了，{d}之前不能再谈（出到解约金除外）。", en: "Talks broke down — none until {d} (except paying the clause)." },
  "pc-walked-soon": { zh: "30 天内", en: "30 days from now" },
  "pc-loan-title": { zh: "租借", en: "Loan" },
  "pc-loan-note": { zh: "租借费 {f}（半季 {h}）；工资按两队实力分担，他比你队首发平均越强你付得越多。", en: "Loan fee {f} ({h} for half a season); wages are shared by strength — the better he is than your XI, the more you pay." },
  "pc-loan-half": { zh: "租半季（到冬窗）", en: "Half season (to winter)" },
  "pc-loan-full": { zh: "租一季", en: "Full season" },
  "pc-loan-buy-none": { zh: "不带买断", en: "No option" },
  "pc-loan-buy-option": { zh: "选择性买断 {x}", en: "Option to buy {x}" },
  "pc-loan-buy-must": { zh: "强制买断 {x}", en: "Obligation to buy {x}" },
  "pc-go-loan": { zh: "申请租借", en: "Request loan" },
  "pc-on-loan": { zh: "{a} → {b}，{w}还（借入的队付 {s} 工资）", en: "{a} → {b}, back {w} (borrower pays {s} of wages)" },
  "pc-loan-end-winter": { zh: "{s} 冬窗", en: "in the {s} winter window" },
  "pc-loan-end-end": { zh: "{s} 赛季末", en: "at the end of {s}" },
  "pc-go-loanbuy": { zh: "行使买断 {x}", en: "Buy him for {x}" },
  "pc-list-title": { zh: "挂牌", en: "Transfer list" },
  "pc-list-note": { zh: "挂牌后，窗口开着的每个转会日都可能有球队来报价（一个窗口最多 3 家），报价在转会市场的「报价」里。", en: "While the window is open, clubs may make offers on any transfer day (up to 3 a window); they show under Offers." },
  "pc-list-none": { zh: "不挂牌", en: "Not listed" },
  "pc-list-discount": { zh: "折扣（身价 × 0.8）", en: "Discount (value × 0.8)" },
  "pc-list-par": { zh: "平价（身价 × 1.0）", en: "At value" },
  "pc-list-premium": { zh: "溢价（身价 × 1.2）", en: "Premium (value × 1.2)" },
  "pc-list-loan": { zh: "租借挂牌", en: "Loan list" },
  "pc-go-list": { zh: "确定", en: "Apply" },
  "nw-loan": { zh: "{p} 从 {a} 租借加盟 {b}（租借费 {f}）", en: "{p} joins {b} on loan from {a} (fee {f})" },
  "nw-loan_back": { zh: "{p} 租借到期回到 {b}", en: "{p} returns to {b} as his loan ends" },
  "nw-bid-loan": { zh: "{t} 想租借 {p}", en: "{t} want {p} on loan" },
  "nw-transfer-clause": { zh: "{p}：{a} → {b}，触发解约金 {f}", en: "{p}: {a} → {b}, release clause {f} triggered" },
  "nt-loan": { zh: "租借", en: "Loan" },
  "mk-log-clause": { zh: "{p}：{a} → {b}，解约金 {f}", en: "{p}: {a} → {b}, release clause {f}" },
  "mk-log-loan": { zh: "{p} 从 {a} 租借到 {b}（租借费 {f}）", en: "{p} loaned from {a} to {b} (fee {f})" },
  "mk-log-loan_back": { zh: "{p} 租借到期从 {a} 回到 {b}", en: "{p} back from {a} to {b} as his loan ends" },
  "mk-log-loan_buy": { zh: "{p}：{a} → {b}，租借买断 {f}", en: "{p}: {a} → {b}, bought after loan for {f}" },
  "nw-transfer": { zh: "{p}：{a} → {b}（{f}）", en: "{p}: {a} → {b} ({f})" },
  "nw-bid": { zh: "{t} 出价 {f} 求购 {p}", en: "{t} offer {f} for {p}" },
  "nw-bid-swap": { zh: "{t} 出价 {f} 求购 {p}，其中搭上 {s} 抵一部分", en: "{t} offer {f} for {p}, with {s} included as part-exchange" },
  "nw-bid-wk": { zh: "豪门 {t} 看上了你的小将 {p}，出价 {f}", en: "{t} are chasing your youngster {p} with a {f} bid" },
  "nw-transfer-wk": { zh: "豪门 {b} 从 {a} 签下 {n} 岁的好苗子 {p}（{f}）", en: "{b} sign {n}-year-old prospect {p} from {a} ({f})" },
  "mk-bid-swap": { zh: "其中搭上 {p}（作价 {v}），现金 {c}", en: "includes {p} (valued {v}); cash {c}" },
  "mk-bid-wk": { zh: "豪门看上小将", en: "Big club interest" },
  "nw-expired": { zh: "{p} 合同到期离队", en: "{p} leaves as his contract runs out" },
  "nt-transfer": { zh: "转会", en: "Transfer" },
  "nt-bid": { zh: "报价", en: "Offer" },
  "nt-expired": { zh: "到期", en: "Expired" },
  "nw-warn_expire": { zh: "{p} 的合同这季踢完到期，还没续约", en: "{p}'s contract runs out at the end of this season — not renewed yet" },
  "nw-warn_loan": { zh: "{p} 的租借快到期了（{a} → {b}）", en: "{p}'s loan spell is about to end ({a} → {b})" },
  "nw-warn_clause": { zh: "{p} 的解约金只有 {f}，已低于身价，当心被触发", en: "{p}'s release clause is only {f}, below his market value" },
  "nw-bid_missed": { zh: "{t} 出价 {f} 求购 {p}，你没回，报价作废了", en: "Unanswered {f} offer from {t} for {p} has expired" },
  "nt-warn": { zh: "预警", en: "Warning" },
  // ---- 董事会 (R-26)
  "tile-board": { zh: "董事会", en: "Board" },
  "bd-title": { zh: "董事会", en: "The board" },
  "bd-conf": { zh: "信任度", en: "Confidence" },
  "bd-conf-line": { zh: "董事会信任度 {c} / 100", en: "Board confidence {c} / 100" },
  "bd-goal": { zh: "本季目标", en: "Season objective" },
  "bd-goal-title": { zh: "联赛夺冠", en: "Win the league" },
  "bd-goal-top4": { zh: "联赛前 {t}", en: "Finish in the top {t}" },
  "bd-goal-tophalf": { zh: "联赛前 {t}", en: "Finish in the top {t}" },
  "bd-goal-mid": { zh: "联赛前 {t}", en: "Finish in the top {t}" },
  "bd-goal-survive": { zh: "保级（前 {t}）", en: "Avoid relegation (top {t})" },
  "bd-ucl-goal": { zh: "欧冠联赛阶段前 {t}", en: "Champions League league phase: top {t}" },
  "bd-now": { zh: "现在第 {p}", en: "Currently {p}" },
  "bd-now-none": { zh: "还没开踢", en: "Not started yet" },
  "bd-on-track": { zh: "达标", en: "On track" },
  "bd-off-track": { zh: "落后 {n} 名", en: "{n} places short" },
  "bd-expected": { zh: "按实力你的队在联赛里排第 {e}（共 {n} 队）。", en: "On paper your squad ranks {e} of {n} in the league." },
  "bd-rules": { zh: "每场赢了加、输了扣（赢强队、输弱队更多）；联赛踢到 1/4、1/2、3/4 时董事会看一次排名；赛季末按目标评估。信任度低于 {w} 会收到警告；赛季末低于 {s}、又连着两季没达标就被解雇（差得太多或者保级失败，一季就走人）；1/2、3/4 那次看排名时信任度低于 {s}、又落后目标太多，赛季中就下课（中途接手的这季不会）；高于 {p} 又达标会有强队来挖你。", en: "Wins raise confidence and defeats lower it (more for upsets); the board reviews the table at 1/4, 1/2 and 3/4 of the league season and judges the objective at season end. Below {w} you get a warning; below {s} at season end after two missed objectives in a row you are sacked (one season is enough if you miss by a mile or get relegated); below {s} and well off the objective at the 1/2 or 3/4 review, you are sacked mid-season (not in a season you took over mid-way); above {p} with the objective met, bigger clubs come for you." },
  "bd-strike": { zh: "上季没达标：这季再不达标，信任度又低于 {s}，就会被解雇；1/2、3/4 那次看排名时还落后，赛季中就可能下课。", en: "You missed last season's objective. Miss this one too with confidence below {s} and you will be sacked; still behind at the 1/2 or 3/4 review and you may go mid-season." },
  "bd-last": { zh: "上季：第 {p}（目标 {t}），信任度 {d}", en: "Last season: finished {p} (target {t}), confidence {d}" },
  "bd-bonus": { zh: "，奖金 {b}", en: ", bonus {b}" },
  "bd-offers": { zh: "工作机会", en: "Job offers" },
  "bd-no-offers": { zh: "现在没有。信任度高于 75 又达标的话，赛季末会有强队来挖你。", en: "None right now. Meet the objective with confidence above 75 and bigger clubs will call at season end." },
  "bd-offer-poach": { zh: "{t} 想请你去执教（实力 {s}，你现在 {m}）", en: "{t} want you as their manager (strength {s}, yours {m})" },
  "bd-offer-sacked": { zh: "{t} 愿意请你（实力 {s}）", en: "{t} are willing to hire you (strength {s})" },
  "bd-accept": { zh: "接受", en: "Accept" },
  "bd-accept-confirm": { zh: "离开 {a}，去执教 {b}？", en: "Leave {a} to manage {b}?" },
  "bd-poach-hint": { zh: "夏窗关之前都可以跳槽；不理就作废。", en: "You can move until the summer window closes; otherwise the offers lapse." },
  "bd-sacked": { zh: "你被解雇了", en: "You have been sacked" },
  "bd-sacked-sub-mid": { zh: "{t} 的董事会等不到赛季末了：排第 {p}，目标第 {g}。挑一家愿意请你的球队接着带（选了才能继续踢比赛；中途接手的这季董事会不会炒你）。", en: "The {t} board could not wait for the end of the season: {p} in the table against an objective of {g}. Pick one of the clubs willing to hire you to carry on (you can't play until you do; a club you take over mid-season won't sack you this season)." },
  "bd-sacked-sub": { zh: "{t} 的董事会对上季的成绩失去了信心。挑一家愿意请你的球队接着带（选了才能继续踢比赛）。", en: "The {t} board lost faith after last season. Pick one of the clubs willing to hire you to carry on (you can't play until you do)." },
  "nw-board_check": { zh: "董事会：联赛第 {p}（目标前 {t}），信任度 {c}", en: "Board: {p} in the league (target top {t}), confidence {c}" },
  "nw-board_warn": { zh: "董事会警告：联赛第 {p}，目标是前 {t}，信任度只剩 {c}", en: "Board warning: {p} in the league against a top-{t} target; confidence down to {c}" },
  "nw-verdict": { zh: "赛季评估：第 {p}（目标前 {t}），{r}，信任度 {c}", en: "Season review: finished {p} (target top {t}), {r}, confidence {c}" },
  "nw-verdict-met": { zh: "达标", en: "objective met" },
  "nw-ultimatum": { zh: "董事会最后通牒：这季再不达标就走人（信任度 {c}）", en: "Board ultimatum: miss the objective again this season and you are out (confidence {c})" },
  "nw-verdict-miss": { zh: "没达标", en: "objective missed" },
  "nw-sacked-mid": { zh: "赛季中下课：你被 {t} 解雇了（排第 {p}，目标第 {g}）", en: "Sacked mid-season by {t} ({p} in the table, objective {g})" },
  "nw-sacked": { zh: "你被 {t} 解雇了", en: "You have been sacked by {t}" },
  "nw-offer": { zh: "{t} 想请你当主教练", en: "{t} want you as manager" },
  "nw-hired": { zh: "你成了 {t} 的主教练", en: "You are the new {t} manager" },
  "nt-board": { zh: "董事会", en: "Board" },
  "nt-sacked": { zh: "解雇", en: "Sacked" },
  "nt-offer": { zh: "工作", en: "Offer" },
  "sl-board": { zh: "董事会评估：第 {p}（目标前 {t}）", en: "Board review: finished {p} (target top {t})" },
  // ---- 荣誉和历史 (R-27)
  "tile-honors": { zh: "荣誉", en: "Honours" },
  "hn-title": { zh: "荣誉", en: "Honours" },
  "hn-race": { zh: "年度最佳候选", en: "Player of the Year race" },
  "hn-race-eu": { zh: "欧洲年度最佳候选", en: "European Player of the Year race" },
  "hn-race-note": { zh: "按本季到现在的数据现算；冠军分赛季末才加。", en: "Worked out live from this season so far; trophy points are added at season end." },
  "hn-race-lead": { zh: "{p} 领跑，{s} 分", en: "{p} leads on {s} points" },
  "hn-race-empty": { zh: "踢几场以后这里会排出候选。", en: "The race takes shape after a few matches." },
  "hn-boot-race": { zh: "金靴榜", en: "Golden Boot race" },
  "hn-last": { zh: "上季年度最佳：{p}", en: "Last season: {p}" },
  "hn-first": { zh: "第一季踢完颁奖。", en: "The first awards come at the end of this season." },
  "hn-open": { zh: "荣誉室", en: "Honours" },
  "hn-hof-n": { zh: "名人堂 {n} 人", en: "{n} in the Hall of Fame" },
  "hn-tab-race": { zh: "本季", en: "This season" },
  "hn-tab-awards": { zh: "颁奖", en: "Awards" },
  "hn-tab-seasons": { zh: "历届", en: "Roll of honour" },
  "hn-tab-hof": { zh: "名人堂", en: "Hall of Fame" },
  "hn-tab-coaches": { zh: "教练", en: "Coaches" },
  "hn-tab-records": { zh: "纪录", en: "Records" },
  "hn-no-awards": { zh: "还没有颁过奖。赛季踢完、开始下一赛季时颁发。", en: "No awards yet. They are handed out when you start the next season." },
  "hn-score-rule": { zh: "评分 = 表现（平均表现分 − 6）× 10 + 进球 × 位置系数 + 助攻 × 0.7 + 零封 + 冠军 + 名气（总评 − 78）× 0.6。要踢够联赛 {e}% 的场次。", en: "Score = form (avg rating − 6) × 10 + goals × position weight + assists × 0.7 + clean sheets + trophies + star power (overall − 78) × 0.6. Needs {e}% of league games." },
  "hn-score-rule-eu": { zh: "欧洲年度最佳看全部赛事，要踢 {g} 场以上；欧洲金靴 = 联赛进球 × 联赛系数（英西意法 ×2、其他顶级 ×1.5、次级 ×1）。", en: "The European award counts all competitions (at least {g} games); the European Golden Shoe = league goals × league weight (England/Spain/Italy/France ×2, other top flights ×1.5, second tiers ×1)." },
  "aw-poty": { zh: "年度最佳球员", en: "Player of the Year" },
  "aw-poty-eu": { zh: "欧洲年度最佳", en: "European Player of the Year" },
  "aw-poty-2": { zh: "年度最佳第二", en: "Player of the Year runner-up" },
  "aw-poty-3": { zh: "年度最佳第三", en: "Player of the Year, third" },
  "aw-lpoty": { zh: "联赛最佳球员", en: "League Player of the Year" },
  "aw-boot": { zh: "金靴", en: "Golden Boot" },
  "aw-eboot": { zh: "欧洲金靴", en: "European Golden Shoe" },
  "aw-assist": { zh: "助攻王", en: "Top assists" },
  "aw-glove": { zh: "最佳门将", en: "Golden Glove" },
  "aw-young": { zh: "最佳年轻球员", en: "Young Player of the Year" },
  "aw-xi": { zh: "赛季最佳阵容", en: "Team of the Season" },
  "aw-ucl_poty": { zh: "欧冠最佳球员", en: "Champions League Player of the Season" },
  "aw-ucl_boot": { zh: "欧冠金靴", en: "Champions League top scorer" },
  "aw-nat_boot": { zh: "大赛金靴", en: "Tournament top scorer" },
  "aw-title": { zh: "联赛冠军", en: "League title" },
  "aw-cup": { zh: "杯赛冠军", en: "Cup winner" },
  "aw-ucl": { zh: "欧冠冠军", en: "Champions League winner" },
  "aw-nat": { zh: "大赛冠军", en: "International title" },
  "hp-form": { zh: "表现", en: "Form" },
  "hp-att": { zh: "进球助攻", en: "Goals & assists" },
  "hp-def": { zh: "零封", en: "Clean sheets" },
  "hp-tro": { zh: "冠军", en: "Trophies" },
  "hp-star": { zh: "名气", en: "Star power" },
  "hp-form-s": { zh: "表现", en: "Form" },
  "hp-att-s": { zh: "攻", en: "G+A" },
  "hp-def-s": { zh: "守", en: "CS" },
  "hp-tro-s": { zh: "冠", en: "Tr" },
  "hp-star-s": { zh: "名", en: "Star" },
  "th-score": { zh: "评分", en: "Score" },
  "th-cs": { zh: "零封", en: "CS" },
  "unit-pts": { zh: "分", en: "pts" },
  // 伤停的天数、停赛的场数, 紧跟在数字后面 (3天 / 3d)
  "unit-day": { zh: "天", en: "d" },
  "unit-match": { zh: "场", en: "m" },
  "hn-winner": { zh: "冠军", en: "Champions" },
  "hn-leagues": { zh: "各联赛", en: "Around the leagues" },
  "hof-tag": { zh: "名人堂", en: "Hall of Fame" },
  "hof-in": { zh: "{s} 入选 · {n} 分", en: "Inducted {s} · {n} pts" },
  "hof-rule": { zh: "人走的时候（退役，或 31 岁以后离开）够 {n} 分入选：奖项、冠军、生涯进球和出场、巅峰身份；dt200 里的老将另算开档前的生涯。", en: "Players qualify when they leave (retire, or leave after 31) with {n} points: awards, trophies, career goals and games, peak status; veterans from the game's own database also get credit for their career before this save." },
  "hof-none": { zh: "还没有人入选。明星退役、拿过大奖的人走的时候会进来。", en: "Nobody yet. Stars and award winners get in when they retire." },
  "hof-now": { zh: "现在退役的话：{n} 分（够 {l} 入选）", en: "If he retired now: {n} pts ({l} needed)" },
  "hof-b-awards": { zh: "奖项", en: "Awards" },
  "hof-b-trophies": { zh: "冠军", en: "Trophies" },
  "hof-b-goals": { zh: "进球", en: "Goals" },
  "hof-b-apps": { zh: "出场", en: "Games" },
  "hof-b-role": { zh: "身份", en: "Status" },
  "hof-b-legacy": { zh: "开档前", en: "Before this save" },
  "hof-main": { zh: "主队", en: "Club" },
  "co-you": { zh: "你", en: "You" },
  "co-head": { zh: "主教练", en: "Manager" },
  "co-line": { zh: "主教练：{c}", en: "Manager: {c}" },
  "co-legend-tag": { zh: "传奇教练", en: "Legend coach" },
  "co-staff": { zh: "你的教练组", en: "Your coaching staff" },
  "co-pool": { zh: "候选传奇", en: "Legends looking for work" },
  "co-heads": { zh: "执教中的传奇", en: "Legends in charge" },
  "co-hire": { zh: "请进教练组", en: "Hire" },
  "co-release": { zh: "请走", en: "Let go" },
  "co-hire-confirm": { zh: "请 {p} 进你的教练组？", en: "Bring {p} onto your staff?" },
  "co-release-confirm": { zh: "请走 {p}？他在练的训练名额会少一个。", en: "Let {p} go? You lose one training slot." },
  "co-ok-hire": { zh: "{p} 加入了你的教练组。", en: "{p} joins your staff." },
  "co-ok-release": { zh: "{p} 离开了教练组。", en: "{p} has left your staff." },
  "co-slots": { zh: "训练名额 {a}（基础 {b} + 教练组 {c}）", en: "Training slots {a} (base {b} + staff {c})" },
  "co-rule": { zh: "每个传奇助教：训练名额 +1；练他会的技能算有人带（×{m}）；他那条线 {a} 岁以下的人场上没有导师时由他带（经验 ×{x}）。最多 {n} 人，换队时跟你走。", en: "Each legend on your staff adds a training slot, counts as a mentor for skills he had (×{m}), and mentors under-{a}s in his line when no mentor is on the pitch (×{x} experience). Up to {n}; they follow you if you change clubs." },
  "co-pool-rule": { zh: "退役的名人堂成员、巨星、明星有人去考教练证（一季），之后 AI 俱乐部换帅时会请他们；执教的球队实力上限 = 72 + 威望 × 0.5。你的队出身的随时能请，别的要你的队实力不低于他的上限 {g} 以上。", en: "Some retired Hall of Famers and stars take a one-season coaching course; afterwards AI clubs hire them when they change managers (club strength limit = 72 + prestige × 0.5). Your own former players will always come; others need your strength within {g} of their limit." },
  "co-empty-staff": { zh: "还没请人。", en: "Nobody yet." },
  "co-empty-pool": { zh: "现在没有候选。传奇退役后会出现在这里。", en: "None right now. Retired legends appear here." },
  "co-empty-heads": { zh: "还没有传奇当上主教练。", en: "No legend manages a club yet." },
  "co-st-pool": { zh: "等工作", en: "Available" },
  "co-st-badge": { zh: "考证中（{s} 起）", en: "On the course (from {s})" },
  "co-st-head": { zh: "执教 {t}", en: "Manages {t}" },
  "co-st-staff": { zh: "你的教练组", en: "On your staff" },
  "co-st-off": { zh: "不干了", en: "Out of the game" },
  "co-pr": { zh: "威望 {p} · 上限 {c}", en: "Prestige {p} · limit {c}" },
  "co-why-unwilling": { zh: "嫌你的队不够格", en: "Thinks your club is too small" },
  "co-why-full": { zh: "教练组满了", en: "Staff is full" },
  "co-why-busy": { zh: "在别处执教", en: "Busy elsewhere" },
  "co-why-already": { zh: "已经在你的教练组", en: "Already on your staff" },
  "co-why-who": { zh: "请不了", en: "Not available" },
  "co-since": { zh: "{s} 上任", en: "since {s}" },
  "rc-scorers": { zh: "历史射手榜", en: "All-time top scorers" },
  "rc-apps": { zh: "历史出场榜", en: "Most appearances" },
  "rc-season": { zh: "单季联赛进球纪录", en: "Single-season league goals record" },
  "rc-season-line": { zh: "{p} · {n} 球（{s}）", en: "{p} · {n} goals ({s})" },
  "rc-trophies": { zh: "冠军榜", en: "Trophy table" },
  "rc-none": { zh: "踢完一季以后开始记。", en: "Records start after the first season." },
  "th-titles": { zh: "联赛", en: "League" },
  "th-cups": { zh: "杯赛", en: "Cups" },
  "th-ucl": { zh: "欧冠", en: "UCL" },
  "tab-honors": { zh: "荣誉", en: "Honours" },
  "ph-career": { zh: "这个存档里的生涯", en: "Career in this save" },
  "ph-line": { zh: "{s} 季 · {a} 场 · {g} 球 · {as} 助攻", en: "{s} seasons · {a} games · {g} goals · {as} assists" },
  "ph-peak": { zh: "巅峰总评 {o}", en: "Peak overall {o}" },
  "ph-clubs": { zh: "效力过", en: "Clubs" },
  "ph-seasons-n": { zh: "{n} 季", en: "{n} seasons" },
  "ph-now": { zh: "本季年度评分 {s}", en: "This season's score {s}" },
  "ph-list": { zh: "奖项和冠军", en: "Awards and trophies" },
  "ph-list-none": { zh: "还没拿过。", en: "Nothing yet." },
  "ph-coach": { zh: "教练生涯", en: "Coaching" },
  "tm-trophies": { zh: "荣誉室：联赛冠军 ×{a} · 杯赛 ×{b} · 欧冠 ×{c}", en: "Trophies: league ×{a} · cups ×{b} · Champions League ×{c}" },
  "tm-inv": { zh: " · 不败赛季 ×{n}", en: " · invincible season ×{n}" },
  "tm-legends": { zh: "俱乐部传奇", en: "Club legends" },
  "sl-honors": { zh: "年度最佳 {p} · 金靴 {b}（{n} 球）", en: "Player of the Year {p} · Golden Boot {b} ({n})" },
  "sl-honors-eu": { zh: "欧洲年度最佳 {p}", en: "European Player of the Year {p}" },
  "nw-award": { zh: "{p} 获得{a}", en: "{p} wins the {a}" },
  "nw-award-n": { zh: "{p} 以 {n} 球获得{a}", en: "{p} wins the {a} with {n} goals" },
  "nw-hof": { zh: "{p} 入选名人堂（{n} 分）", en: "{p} enters the Hall of Fame ({n} pts)" },
  "nw-coach_badge": { zh: "{p} 挂靴，开始考教练证", en: "{p} hangs up his boots and starts his coaching badges" },
  "nw-coach_hired": { zh: "传奇 {p} 出任 {t} 主教练", en: "Legend {p} takes charge of {t}" },
  "nw-coach_after_you": { zh: "你走后，{c} 接手 {t}", en: "{c} takes over {t} after your exit" },
  "nw-staff_in": { zh: "{p} 加入你的教练组", en: "{p} joins your coaching staff" },
  "nt-award": { zh: "颁奖", en: "Award" },
  "nt-hof": { zh: "名人堂", en: "Hall of Fame" },
  "nt-upset": { zh: "爆冷", en: "Upset" },
  "nw-upset": { zh: "{c}：{w} {s} {l}，赛前胜率只有 {p}", en: "{c}: {w} beat {l} {s} with only a {p} chance before kick-off" },
  "pre-odds": { zh: "赛前胜率 主 {h} · 平 {d} · 客 {a}", en: "Before kick-off: home {h} · draw {d} · away {a}" },
  "nt-coach": { zh: "教练", en: "Coach" },
  // ---- 颁奖典礼和动效 (R-28)
  "cer-kicker": { zh: "{s} · 颁奖典礼", en: "{s} · Awards night" },
  "cer-next": { zh: "下一项", en: "Next" },
  "cer-skip": { zh: "跳过", en: "Skip" },
  "cer-go": { zh: "进入新赛季", en: "On to the new season" },
  "cer-close": { zh: "关闭", en: "Close" },
  "cer-champ-title": { zh: "{t} 夺得联赛冠军", en: "{t} are the champions" },
  "cer-ucl": { zh: "欧冠冠军", en: "Champions League winners" },
  "cer-mine-kicker": { zh: "你的赛季", en: "Your season" },
  "cer-mine-title": { zh: "{t} 排名第 {p}", en: "{t} finish in position {p}" },
  "cer-board": { zh: "董事会：目标前 {t}，{r}", en: "Board: target top {t}, {r}" },
  "cer-bonus": { zh: "奖金 {b}", en: "bonus {b}" },
  "cer-sacked": { zh: "董事会决定解雇你。", en: "The board has decided to sack you." },
  "cer-up": { zh: "升级", en: "Promoted" },
  "cer-down": { zh: "降级", en: "Relegated" },
  "cer-awards": { zh: "赛季奖项", en: "Season awards" },
  "cer-hof": { zh: "名人堂新成员", en: "New Hall of Famers" },
  "cer-legacy": { zh: "传奇的下一站", en: "Where the legends go next" },
  "cer-coach": { zh: "出任 {t} 主教练", en: "takes charge of {t}" },
  "cer-farewell": { zh: "告别 {t}", en: "says goodbye to {t}" },
  "cer-new-kicker": { zh: "新赛季", en: "A new season" },
  "cer-new-sub": { zh: "转会窗口开了，董事会定了新目标。去主页看看下一场。", en: "The transfer window is open and the board has new objectives. Your next match is on the home screen." },
  "cer-replay-end": { zh: "这一季的颁奖到此结束。", en: "That's the end of this season's awards." },
  "cer-replay": { zh: "回放颁奖典礼", en: "Replay the ceremony" },
  "nt-retired": { zh: "退役", en: "Retired" },
  "mv-up": { zh: "比上一轮升了 {n} 名", en: "Up {n} since the last round" },
  "mv-down": { zh: "比上一轮降了 {n} 名", en: "Down {n} since the last round" },
  "hn-season-end": { zh: "开始下一赛季时颁奖：现在领跑年度最佳的是 {p}。", en: "Awards are presented when you start the next season. {p} leads the Player of the Year race." },
  // 开发者模式 (R-30)
  "dv-btn": { zh: "开发者", en: "Developer" },
  "dv-btn-running": { zh: "开发者 · 快进中", en: "Developer · running" },
  "dv-title": { zh: "开发者模式", en: "Developer mode" },
  "dv-kicker": { zh: "快进几季，看各系统的数合不合适", en: "Fast-forward a few seasons and check the numbers" },
  "dv-tab-run": { zh: "快进", en: "Fast-forward" },
  "dv-g-match": { zh: "比赛", en: "Matches" },
  "dv-g-pop": { zh: "人口", en: "Population" },
  "dv-g-abil": { zh: "能力", en: "Ability" },
  "dv-g-money": { zh: "转会和钱", en: "Transfers & money" },
  "dv-g-mine": { zh: "你的队", en: "Your team" },
  "dv-g-hon": { zh: "荣誉", en: "Honours" },
  "dv-g-time": { zh: "用时", en: "Timing" },
  "dv-from": { zh: "从当前存档拷一份：{n}", en: "Copies the current save: {n}" },
  "dv-seasons": { zh: "快进几季", en: "Seasons to simulate" },
  "dv-n": { zh: "{n} 季", en: "{n} seasons" },
  "dv-n1": { zh: "1 季", en: "1 season" },
  "dv-start": { zh: "开始快进", en: "Start" },
  "dv-stop": { zh: "停下", en: "Stop" },
  "dv-stopping": { zh: "这一场踢完就停…", en: "Stopping after this match…" },
  "dv-copy-note": { zh: "只动副本 {f}，原存档一点不动。关了窗口也会跑完；跑完右下角会提示。", en: "Only the copy {f} changes; your save is untouched. It keeps running if you close the window, and you'll get a notice when it's done." },
  "dv-running": { zh: "第 {i} / {n} 季 · {s}", en: "Season {i} of {n} · {s}" },
  "dv-round": { zh: "第 {r} 轮", en: "Round {r}" },
  "dv-elapsed": { zh: "已用 {a}", en: "{a} elapsed" },
  "dv-eta": { zh: "估计还要 {b}", en: "about {b} left" },
  "dv-last-done": { zh: "上次快进跑完 {d} / {n} 季，用了 {a}。", en: "Last run finished {d} of {n} seasons in {a}." },
  "dv-last-stopped": { zh: "上次快进停在 {d} / {n} 季（跑完的季都在副本里）。", en: "Last run stopped after {d} of {n} seasons (finished seasons are kept in the copy)." },
  "dv-last-error": { zh: "上次快进出错：{e}", en: "Last run failed: {e}" },
  "dv-open-copy": { zh: "切到这个存档", en: "Switch to this save" },
  "dv-on-copy": { zh: "你现在就在这个副本上。在这里再快进一次会再拷一份，体检接着往后记。", en: "You're on this copy now. Running again makes another copy and the report carries on." },
  "dv-see-report": { zh: "看体检报告", en: "See the report" },
  "dv-auto-title": { zh: "托管你的队", en: "Autopilot for your team" },
  "dv-auto-1": { zh: "你的每场比赛都模拟（和「模拟这场」一样）；挂着要你定谁晋级的淘汰赛，按实力抽。", en: "Every match of yours is simulated (same as Simulate). A knockout tie waiting for your decision is drawn by strength." },
  "dv-auto-2": { zh: "你的人合同到期，照 AI 的规矩续：30 岁以下的主力九成、替补七成、33 岁以上一半，工资要在预算里。", en: "Expiring contracts are renewed by the AI rule: 90% for regulars under 30, 70% for fringe players, 50% for 33+, within the wage budget." },
  "dv-auto-3": { zh: "被解雇就接实力最强的那份工作；被挖角不走；AI 的报价不理；不买人、不练技能、不请助教。", en: "Sacked: takes the strongest job offered. Poaching offers and AI bids are ignored. No signings, training or staff." },
  "dv-auto-4": { zh: "不写进游戏、不碰 dt200。", en: "Nothing is written into the game or dt200." },
  "dv-events": { zh: "托管做了什么", en: "What autopilot did" },
  "dv-no-events": { zh: "还没有要托管拿主意的事。", en: "Nothing needed a decision yet." },
  "dv-ev-hired-mid": { zh: "第 {s} 季赛季中被解雇，接了 {t}", en: "Season {s}: sacked mid-season, took over {t}" },
  "dv-ev-hired": { zh: "第 {s} 季开季被解雇，接了 {t}", en: "Season {s}: sacked, took over {t}" },
  "dv-ev-decide": { zh: "第 {s} 季：{w} 淘汰 {l}（按实力抽）", en: "Season {s}: {w} beat {l} (drawn by strength)" },
  "dv-no-report": { zh: "还没有体检报告：在「快进」里跑几季。", en: "No report yet. Run a few seasons under Fast-forward." },
  "dv-report-of": { zh: "体检报告：{n}", en: "Report: {n}" },
  "dv-th-metric": { zh: "指标", en: "Metric" },
  "dv-th-ref": { zh: "参考", en: "Target" },
  "dv-flag": { zh: "超出参考", en: "outside target" },
  "dv-done-toast": { zh: "开发者模拟跑完了：{d} / {n} 季。去「开发者」看体检报告。", en: "Developer run finished: {d} of {n} seasons. The report is under Developer." },
  "dv-err-toast": { zh: "开发者模拟出错：{e}", en: "Developer run failed: {e}" },
  "dv-rank": { zh: "实力第 {n}", en: "#{n} by strength" },
  "dv-sacked": { zh: "被解雇", en: "Sacked" },
  "dv-poached": { zh: "{n} 家来挖", en: "{n} offers" },
  "dv-pts": { zh: "{n} 分", en: "{n} pts" },
  "dv-goals": { zh: "{n} 球", en: "{n} goals" },
  "dv-sec": { zh: "{n} 秒", en: "{n} s" },
  "dv-min": { zh: "{m} 分 {s} 秒", en: "{m}m {s}s" },
  "dv-note-match": { zh: "这季所有赛事的比赛（模拟的和你亲手踢的）。参考值是现实联赛的大概：场均 2.3–3.2 球、主胜四成多；受伤按规则设计时定的每队每场约 0.13 人（FitConfig）。",
    en: "Every match this season in all competitions. Targets are rough real-league figures: 2.3–3.2 goals a game, home sides win just over 40%. Injuries follow the design rate of about 0.13 per team per match (FitConfig)." },
  "dv-note-pop": { zh: "赛季末、换季之前的世界。「dt200」列是开档时游戏里原样的阵容；各年龄段人数在它的 ±5% 以内算稳（R-24 校准的标准）。退役、离开、新人是换季时的数。",
    en: "The world at the end of each season, before rollover. The dt200 column is the game's original squads; each age band within ±5% of it counts as stable (the R-24 standard). Retired, left and newcomers are counted at rollover." },
  "dv-note-abil": { zh: "成长和衰退之后全世界的总评。各年龄段平均总评离 dt200 原样 ±2 以内、80+ 和 85+ 的人数离它 ±15% 以内算稳；一路涨是成长太快（潜力给多了），一路掉是太慢。",
    en: "Overall ratings after growth and decline. Stable means each age band within ±2 of the dt200 average and the 80+ and 85+ counts within ±15% of it. Steady climbs mean growth is too fast (potential too generous); steady falls mean too slow." },
  "dv-note-money": { zh: "转会日志和各队的账（AI 俱乐部账上超过半季收入的部分每季拿一半投进设施）。「实力漂移」：收入、董事会目标、球员愿不愿意来、工作机会用的「实力」是开季按阵容算的（第一季是 dt200 的）；这里按同一个公式（首发平均总评）算赛季末的阵容，差得多说明这些系统看到的实力过时了。",
    en: "Transfer log and club finances (each season AI clubs put half of any cash above half a season's revenue into facilities). Strength drift: revenue, board targets, player willingness and job offers use the strength worked out from each squad at the start of the season (dt200's in the first season). This compares it with the squad at season end (same formula, starting XI average); a big gap means those systems see stale strength." },
  "dv-note-mine": { zh: "托管下你的队。名次没达到目标的标「!」。", en: "Your team on autopilot. A position below target is marked \"!\"." },
  "dv-note-hon": { zh: "换季时发的奖。名人堂每季新进 5–15 人是设计时希望的（R-27）。", en: "Awards at each rollover. The design hopes for 5–15 new Hall of Famers a season (R-27)." },
  "dv-note-time": { zh: "在这台电脑上一季要跑多久、存档多大。", en: "How long a season takes on this computer, and how big the save gets." },
  "dv-m_n": { zh: "场数（所有赛事）", en: "Matches (all competitions)" },
  "dv-m_goals": { zh: "场均进球", en: "Goals per match" },
  "dv-m_home": { zh: "主胜", en: "Home wins" },
  "dv-m_draw": { zh: "平局", en: "Draws" },
  "dv-m_away": { zh: "客胜", en: "Away wins" },
  "dv-m_inj": { zh: "每队每场受伤", en: "Injuries per team per match" },
  "dv-m_inj_long": { zh: "重伤（6 周以上）", en: "Long injuries (6+ weeks)" },
  "dv-m_bans": { zh: "停赛", en: "Suspensions" },
  "dv-m_fav": { zh: "实力第一的队夺冠", en: "Favourites who won the league" },
  "dv-m_dog": { zh: "冷门赢球（分出胜负里赛前胜率低的一方赢）", en: "Underdog wins (lower pre-match chance won)" },
  "dv-m_upsets": { zh: "大冷门（赢的一方赛前胜率不到 15%）", en: "Big upsets (winner under 15% before kick-off)" },
  "dv-m_shots": { zh: "模拟赛每队场均射门", en: "Shots per team (simulated)" },
  "dv-m_champ": { zh: "你那个联赛的冠军", en: "Your league's champion" },
  "dv-m_boot": { zh: "你那个联赛的射手王", en: "Your league's top scorer" },
  "dv-p_n": { zh: "世界上的球员", en: "Players in the world" },
  "dv-p_ret": { zh: "退役", en: "Retired" },
  "dv-p_left": { zh: "离开", en: "Left the world" },
  "dv-p_new": { zh: "新人", en: "Newcomers" },
  "dv-p_reborn": { zh: "转世回来的明星", en: "Reborn stars" },
  "dv-p_regen": { zh: "新人占比", en: "Share of newgens" },
  "dv-p_vessels": { zh: "新容器还剩", en: "Fresh vessels left" },
  "dv-p_age": { zh: "{b} 岁人数", en: "Players aged {b}" },
  "dv-a_avg": { zh: "平均总评", en: "Average overall" },
  "dv-a_age": { zh: "{b} 岁平均总评", en: "Avg overall, aged {b}" },
  "dv-a_top100": { zh: "前 100 平均", en: "Top-100 average" },
  "dv-a_n80": { zh: "80 分以上", en: "Rated 80+" },
  "dv-a_n85": { zh: "85 分以上", en: "Rated 85+" },
  "dv-a_n90": { zh: "90 分以上", en: "Rated 90+" },
  "dv-a_best": { zh: "最强的人", en: "Best player" },
  "dv-a_star": { zh: "明星", en: "Stars" },
  "dv-a_super": { zh: "巨星", en: "Superstars" },
  "dv-a_legend": { zh: "传奇", en: "Legends" },
  "dv-k_buys": { zh: "转会", en: "Transfers" },
  "dv-k_fees": { zh: "转会费总额", en: "Total fees" },
  "dv-k_top": { zh: "最贵的一笔", en: "Record fee" },
  "dv-k_free": { zh: "签自由身", en: "Free signings" },
  "dv-k_clause": { zh: "解约金触发", en: "Release clauses paid" },
  "dv-k_loans": { zh: "新租借", en: "New loans" },
  "dv-k_loan_back": { zh: "租借到期回母队", en: "Loans ended" },
  "dv-k_expire": { zh: "合同到期走人", en: "Contracts run out" },
  "dv-k_youth": { zh: "招青训补人", en: "Youth call-ups" },
  "dv-k_invest": { zh: "AI 投进设施", en: "AI spent on facilities" },
  "dv-k_cash_med": { zh: "各队账上中位数", en: "Median club cash" },
  "dv-k_cash_min": { zh: "账上最少", en: "Lowest club cash" },
  "dv-k_debt": { zh: "欠钱的队", en: "Clubs in debt" },
  "dv-k_wage_med": { zh: "工资 / 预算（中位数）", en: "Wages ÷ budget (median)" },
  "dv-k_wage_max": { zh: "工资 / 预算（最高）", en: "Wages ÷ budget (max)" },
  "dv-k_drift": { zh: "实力漂移（平均差几分）", en: "Strength drift (average gap)" },
  "dv-k_drift_n": { zh: "差 3 分以上的队", en: "Clubs off by 3+" },
  "dv-k_drift_top": { zh: "差得最多", en: "Largest drift" },
  "dv-u_team": { zh: "执教", en: "Managing" },
  "dv-u_pos": { zh: "名次 / 目标", en: "Position / target" },
  "dv-u_conf": { zh: "信任度", en: "Board confidence" },
  "dv-u_delta": { zh: "赛季评估", en: "Season review" },
  "dv-u_bonus": { zh: "奖金", en: "Bonus" },
  "dv-u_job": { zh: "解雇 / 挖角", en: "Sacked / offers" },
  "dv-u_hired": { zh: "托管换到", en: "Autopilot moved to" },
  "dv-u_size": { zh: "阵容人数", en: "Squad size" },
  "dv-u_xi": { zh: "首发平均总评", en: "Starting XI average" },
  "dv-u_renew": { zh: "托管续约", en: "Autopilot renewals" },
  "dv-h_poty": { zh: "年度最佳", en: "Player of the Year" },
  "dv-h_boot": { zh: "金靴", en: "Golden Boot" },
  "dv-h_hof": { zh: "新进名人堂", en: "New Hall of Famers" },
  "dv-h_hof_top": { zh: "名人堂分最高", en: "Top Hall of Fame score" },
  "dv-h_lc": { zh: "执教中的传奇", en: "Legends coaching" },
  "dv-h_pool": { zh: "教练候选", en: "Coach candidates" },
  "dv-t_sim": { zh: "模拟", en: "Simulation" },
  "dv-t_roll": { zh: "换季", en: "Season rollover" },
  "dv-t_size": { zh: "存档", en: "Save size" },
  // 内置修改器 (R-61)
  "tab-edit": { zh: "修改", en: "Edit" },
  "ed-note": { zh: "只能改你的队的人。能力、潜力、年龄、主位置改完以后接着长；别的不再变。游戏开着就马上写进去，不然下次开球前写。",
    en: "Only your own players can be edited. Abilities, potential, age and main position keep developing afterwards; the rest stays fixed. It goes into the game right away if the game is running, otherwise before the next kick-off." },
  "ed-sec-ab": { zh: "能力", en: "Abilities" },
  "ed-pot": { zh: "潜力", en: "Potential" },
  "ed-age": { zh: "年龄", en: "Age" },
  "ed-sec-pos": { zh: "位置", en: "Position" },
  "ed-pos": { zh: "主位置", en: "Main position" },
  "ed-sec-profile": { zh: "档案", en: "Profile" },
  "ed-height": { zh: "身高（cm）", en: "Height (cm)" },
  "ed-weight": { zh: "体重（kg）", en: "Weight (kg)" },
  "ed-nat": { zh: "国籍", en: "Nationality" },
  "ed-nat2": { zh: "第二国籍", en: "Second nationality" },
  "ed-left": { zh: "左", en: "Left" },
  "ed-right": { zh: "右", en: "Right" },
  "ed-revert-profile": { zh: "档案恢复原版", en: "Reset profile" },
  "ed-sec-style": { zh: "风格", en: "Style" },
  "ed-sec-contract": { zh: "合同", en: "Contract" },
  "ed-face-locked": { zh: "他有真脸：游戏里脸、头发、胡子、装备都照真脸模型，只有体型能改。", en: "He has a real face: in-game his face, hair, facial hair and equipment come from the face model — only the body can be changed." },
  "ed-save": { zh: "保存修改", en: "Save changes" },
  "ed-clear": { zh: "清空", en: "Clear" },
  "ed-clear-min": { zh: "已是最小，再按左清空", en: "At min — press left again to clear" },
  "ed-nochange": { zh: "什么都没改。", en: "Nothing changed." },
  "ed-applied": { zh: "改好了，写进游戏了（重读 {ms} ms）", en: "Saved and written into the game (reloaded in {ms} ms)" },
  "ed-later": { zh: "改好了，下次开球前写进游戏", en: "Saved; it goes into the game before the next kick-off" },
  "ed-failed": { zh: "改好了，但写进游戏失败：{e}（开球前会再写一次）", en: "Saved, but writing it into the game failed: {e} (it will be retried before kick-off)" },
  // 场上指令 (R-130)
  "mi-title": { zh: "场上指令", en: "Match Instructions" },
  "mi-kicker": { zh: "场上指令 · 比赛中实时改", en: "Match instructions · live in the match" },
  "mi-phase-in_possession": { zh: "控球时", en: "In Possession" },
  "mi-phase-in_transition": { zh: "攻守转换", en: "In Transition" },
  "mi-phase-out_of_possession": { zh: "无球时", en: "Out of Possession" },
  "mi-st-match": { zh: "比赛进行中 · 改了一秒内生效", en: "Match on · changes land within a second" },
  "mi-st-menu": { zh: "等你开一场比赛", en: "Waiting for a match" },
  "mi-st-no_game": { zh: "eFootball 没在运行", en: "eFootball isn't running" },
  "mi-st-no_access": { zh: "打不开游戏进程", en: "Can't open the game process" },
  "mi-st-nowin": { zh: "只能在 Windows 上连游戏", en: "Needs Windows to reach the game" },
  "mi-st-no_engine": { zh: "游戏里没有战术引擎", en: "The tactics engine isn't installed" },
  "mi-st-bad_engine": { zh: "战术引擎对不上, 不写", en: "Tactics engine doesn't match; not writing" },
  "mi-st-readonly": { zh: "试玩模式: 只读", en: "Trial mode: read-only" },
  "mi-why-nowin": { zh: "场上指令要在 Windows 上连游戏。指令照样能排, 存进这支队的方案。", en: "The board needs Windows to reach the game. You can still plan; it is saved to this team's plan." },
  "mi-why-no_game": { zh: "eFootball 没开。指令照样能排, 下一场开球时写进去。", en: "eFootball isn't running. You can still plan; it goes in at the next kick-off." },
  "mi-why-no_access": { zh: "打不开游戏进程 (权限不够?)。游戏是用管理员身份开的话, 大师联赛也要用管理员身份开。", en: "Can't open the game process (permissions?). If the game runs as administrator, run Master League as administrator too." },
  "mi-why-no_engine": { zh: "游戏里还没有战术引擎 (实验性)。比赛统计插件开游戏时装它, 开关是游戏根目录的", en: "The game has no tactics engine yet (experimental). The match-stats plugin installs it when the game starts; the switch is the file in the game folder named" },
  "mi-why-no_engine-2": { zh: "(开门时已经放好; 不见了就再放一个空文件)。把游戏完全关掉再开。", en: "(placed when you unlocked; if it's gone, create an empty one). Quit the game completely and start it again." },
  "mi-why-installing": { zh: "插件正在游戏里装战术引擎 (开游戏后几秒)…", en: "The plugin is installing the tactics engine in the game (a few seconds after launch)…" },
  "mi-why-bad_engine": { zh: "游戏里的战术引擎和这一版对不上 ({w}), 为了安全一个字节都不写。", en: "The engine in the game doesn't match this version ({w}); nothing is written, to be safe." },
  "mi-why-readonly": { zh: "试玩模式 (--saves) 只看不写游戏。", en: "Trial mode (--saves) reads the game but never writes it." },
  "mi-why-menu": { zh: "现在改的存进方案 {p}, 开球时自动写进游戏。", en: "Changes go into plan {p} and are written into the game at kick-off." },
  "mi-why-menu-off": { zh: "现在改的存进方案 {p}。开球自动套用关着: 开球后点「现在套用」。", en: "Changes go into plan {p}. Apply at kick-off is off: press Apply now after kick-off." },
  "mi-why-unarmed": { zh: "这场还没套用你的方案。", en: "Your plan isn't applied in this match yet." },
  "mi-why-v1": { zh: "游戏里是引擎 v1: 有球无球分不开, 大部分卡片要 v2 (关掉游戏重新运行安装就会升级)。", en: "The game has engine v1: it can't tell the phases apart, and most cards need v2 (close the game and run the installer again)." },
  "mi-enable-off": { zh: "引擎总开关关着, 指令写进去也不起作用。", en: "The engine's master switch is off; instructions have no effect." },
  "mi-enable": { zh: "打开", en: "Turn on" },
  "mi-no-bp": { zh: "没找到游戏里的阵型常数 (basePosition), 写在它里面的几项这次没写, 别的照写。", en: "The game's shape constants (basePosition) weren't found, so the settings kept there weren't written this time; the rest were." },
  "mi-engine-v": { zh: "引擎 v{v}", en: "Engine v{v}" },
  "mi-written": { zh: "{t} 已写入 · 读回一致", en: "Written {t} · read back OK" },
  "mi-write-fail": { zh: "写入失败: {e}", en: "Write failed: {e}" },
  "mi-live": { zh: "实时", en: "Live" },
  "mi-paused": { zh: "死球", en: "Stoppage" },
  "mi-frozen": { zh: "暂停中", en: "Paused" },
  "mi-plan-xi": { zh: "阵型 (没在比赛里)", en: "Formation (no match)" },
  "mi-no-team": { zh: "先开一个联赛, 或者开一场比赛", en: "Start a career or a match first" },
  "mi-side": { zh: "改哪一边", en: "Edit side" },
  "mi-team": { zh: "全队指令", en: "Team instructions" },
  "mi-shape-in": { zh: "有球时的站位", en: "Shape with the ball" },
  "mi-shape-out": { zh: "无球时的站位", en: "Shape without the ball" },
  "mi-drag-hint": { zh: "拖动球员改站位 · 拖到队友身上两人换站位 · 点一下改他的角色和指令, 再点一下或点空地回到全队指令", en: "Drag a player to move him · drop him on a team-mate to swap · click him for his role and instructions; click him again or the grass to go back to team instructions" },
  "mi-role": { zh: "角色", en: "Roles" },
  "mi-role-in": { zh: "控球时", en: "In possession" },
  "mi-role-out": { zh: "无球时", en: "Out of possession" },
  "mi-role-basic": { zh: "Basic", en: "Basic" },
  "mi-role-none": { zh: "无", en: "None" },
  "mi-role-note": { zh: "eFootball 自己的角色, 只列游戏里 {p} 能选的。这里用站位和跑动 (前插多少、盯人松紧) 演出角色的意思, 比赛中马上生效; 不改他拿球以后怎么处理, 也不改游戏存的风格 (那是赛前在修改器里改的)。", en: "eFootball's own roles, only those the game allows for a {p}. Here the role is played through where he stands and how he moves (forward runs, marking), live in the match; it doesn't change what he does on the ball or the style stored in the game (that is set pre-match in the editor)." },
  "mi-gk-fixed": { zh: "门将不动: 引擎从不挪门将。", en: "The keeper stays put: the engine never moves him." },
  "mi-limit": { zh: "只动守位的人: 正在盯人、逼抢、前插的人按自己的目标走。门将和你正控制的人不动。", en: "Only players holding position move; marking, pressing and running players follow their own targets. The keeper and the player you control stay put." },
  "mi-limit2": { zh: "守位、补位和区域盯人的跟着阵型走; 正在逼抢、前插的人按自己的目标走。门将和你正控制的人不动。", en: "Players holding position, covering or marking zonally follow the shape; pressing and running players follow their own targets. The keeper and the player you control stay put." },
  "mi-on": { zh: "开", en: "On" },
  "mi-off": { zh: "关", en: "Off" },
  "mi-tweaked": { zh: "已调整", en: "Tweaked" },
  "mi-new": { zh: "新", en: "New" },
  "mi-new-why": { zh: "做好了, 还没在比赛里实测", en: "Built, not yet tested in a match" },
  "mi-locked": { zh: "暂不可用", en: "Instruction unavailable" },
  "mi-needs-v2": { zh: "要更新的引擎", en: "Needs a newer engine" },
  "mi-locked-why": { zh: "暂不可用: 游戏里的机制找到了, 还没做成指令。", en: "Instruction unavailable: the game's mechanism is decoded but not built yet." },
  "mi-unavail-why": { zh: "暂不可用: 游戏里没有能改这件事的机制。", en: "Instruction unavailable: the game has no mechanism for this." },
  "mi-code-why": { zh: "暂不可用: 这条要战术引擎以外的游戏代码, 场上指令暂时设不了。", en: "Instruction unavailable: it needs game code beyond the tactics engine, so the board can't set it yet." },
  "mi-code-note": { zh: "要战术引擎以外的游戏代码, 场上指令暂时设不了。", en: "Needs game code beyond the tactics engine; the board can't set it yet." },
  "mi-n-locked": { zh: "{n} 条, 都暂不可用", en: "{n} instructions, all unavailable" },
  "mi-cat-error": { zh: "指令目录读不了 ({e}), 场上指令先空着。", en: "The instruction catalogue could not be read ({e}); the board is empty for now." },
  "mi-v2-why": { zh: "这条要更新的战术引擎: 无球时的那些要 v2; 拿球以后的 (传球冒险、长短、射门、传中、盘带) 要插件装的引擎 —— 游戏根目录放 tactics.on, 重开游戏。", en: "This needs a newer tactics engine: out-of-possession items need v2; on-the-ball items (passing risk and length, shooting, crossing, dribbling) need the plugin's engine: put tactics.on in the game folder and restart the game." },
  "mi-both-v1": { zh: "(引擎 v1: 有球无球都算)", en: "(Engine v1: with and without the ball)" },
  "mi-handed": { zh: "左右还没校准: 开球后按阵型自动校准。", en: "Left and right aren't calibrated yet; it calibrates from the formation after kick-off." },
  "mi-src-pos": { zh: "按位置", en: "By position" },
  "mi-src-player": { zh: "按人", en: "By player" },
  "mi-plan": { zh: "方案", en: "Plan" },
  "mi-apply-to": { zh: "应用到", en: "Apply to" },
  "mi-apply-pos": { zh: "这个位置 ({p})", en: "Position ({p})" },
  "mi-apply-player": { zh: "这名球员", en: "Player" },
  "mi-reg": { zh: "登记 {p}", en: "registered {p}" },
  "mi-gk-note": { zh: "门将: 引擎从不移动门将, 位置类的指令对他不起作用。", en: "Goalkeeper: the engine never moves the keeper, so positional instructions don't affect him." },
  "mi-cursor": { zh: "你正控制着他: 这时引擎不动他, 换人控制后照常。", en: "You are controlling him: the engine leaves him alone until you switch player." },
  "mi-none-player": { zh: "这个阶段没有个人指令。", en: "No player instructions in this phase." },
  "mi-undo": { zh: "撤销", en: "Undo" },
  "mi-undo-empty": { zh: "没有可以撤销的", en: "Nothing to undo" },
  "mi-reset-team": { zh: "重置全队指令", en: "Reset team instructions" },
  "mi-reset-pos": { zh: "重置这个位置", en: "Reset this position" },
  "mi-reset-player": { zh: "重置这名球员", en: "Reset this player" },
  "mi-reset-all": { zh: "全部重置", en: "Reset everything" },
  "mi-reset-confirm": { zh: "把方案 {p} 的全部指令 (全队、各位置、各球员) 都重置吗? 撤销能找回来。", en: "Reset every instruction in plan {p} (team, positions and players)? Undo brings it back." },
  "mi-auto-on": { zh: "开球自动套用: 开", en: "Apply at kick-off: On" },
  "mi-auto-off": { zh: "开球自动套用: 关", en: "Apply at kick-off: Off" },
  "mi-apply-now": { zh: "现在套用", en: "Apply now" },
  "mi-role-0": { zh: "门将", en: "GK" },
  "mi-role-1": { zh: "中卫", en: "CB" },
  "mi-role-2": { zh: "边卫", en: "FB" },
  "mi-role-3": { zh: "后腰", en: "DM" },
  "mi-role-4": { zh: "中场", en: "CM" },
  "mi-role-5": { zh: "边前卫", en: "WM" },
  "mi-role-6": { zh: "前腰", en: "AM" },
  "mi-role-7": { zh: "影锋", en: "SS" },
  "mi-role-8": { zh: "边锋", en: "W" },
  "mi-role-9": { zh: "中锋", en: "CF" },
  // 停用 (总开关)、等比赛读稳、引擎对不上的原因、预设打法
  "mi-kill": { zh: "全部停用", en: "Stop all" },
  "mi-kill-confirm": { zh: "停用场上指令? 写进游戏的行全部写回中性, 引擎总开关关掉, 游戏照原样踢; 游戏重开也一直停着, 直到你点「恢复」。指令都留着。", en: "Stop match instructions? Every row written into the game goes back to neutral and the engine's master switch is turned off, so the game plays as stock; it stays off across relaunches until you press Resume. Your instructions are kept." },
  "mi-resume": { zh: "恢复", en: "Resume" },
  "mi-killed": { zh: "已停用: 什么都不写, 引擎总开关关着, 游戏照原样踢。你的指令都留着。", en: "Stopped: nothing is written and the engine is switched off, so the game plays as stock. Your instructions are kept." },
  "mi-st-killed": { zh: "已停用", en: "Stopped" },
  "mi-hold-pending": { zh: "正在认这场比赛 (两队是谁、阵型)… 认清楚了才写。", en: "Reading the match (which teams, the shape)… nothing is written until it reads cleanly." },
  "mi-hold-no_side": { zh: "等手柄认出你的队 (几秒; 认不出就按你的存档球队)…", en: "Waiting for your pad to show which team is yours (a few seconds; then your career team is used)…" },
  "mi-hold-no_roles": { zh: "阵型角色还没读到 (回放 / 加载中)… 读到了马上写。", en: "The formation roles aren't readable yet (replay or loading)… written as soon as they are." },
  "mi-bad-game_build": { zh: "游戏更新过了 (现在 {g}, exe 里的引擎是给 {e} 做的), 一个字节都不写。改用插件装的引擎: 游戏根目录放一个 tactics.on, 把游戏完全关掉再开。", en: "The game has been updated (now {g}, the engine in the exe was built for {e}); nothing is written. Use the plugin's engine instead: put a file named tactics.on in the game folder and restart the game." },
  "mi-bad-hooks": { zh: "游戏里装引擎的那几处代码和这一版对不上 (别的 mod 改过, 或者装的是别的引擎), 为了安全一个字节都不写。", en: "The game's code at the engine's hook sites doesn't match this version (another mod changed it, or a different engine is installed); nothing is written, to be safe." },
  "mi-bad-cave": { zh: "游戏里的引擎代码和这一版不一样, 为了安全一个字节都不写。重新运行安装器。", en: "The engine code in the game differs from this version; nothing is written, to be safe. Run the installer again." },
  "mi-bad-table": { zh: "游戏里的战术表看着不对 (被别的东西写过?), 为了安全一个字节都不写。重开游戏试试。", en: "The tactic table in the game looks wrong (written by something else?); nothing is written, to be safe. Try relaunching the game." },
  "mi-bad-version": { zh: "游戏里的引擎版本不认得, 为了安全一个字节都不写。", en: "The engine version in the game is unknown; nothing is written, to be safe." },
  "mi-bad-section": { zh: "游戏里引擎那一节读不到, 为了安全一个字节都不写。", en: "The engine's section in the game can't be read; nothing is written, to be safe." },
  "mi-presets": { zh: "预设打法", en: "Presets" },
  "mi-ai": { zh: "对手教练", en: "Opponent manager" },
  "mi-ai-on": { zh: "开着", en: "On" },
  "mi-ai-off": { zh: "关着", en: "Off" },
  "mi-ai-turn-on": { zh: "让对手教练上场", en: "Let the opponent's manager react" },
  "mi-ai-turn-off": { zh: "关掉", en: "Turn off" },
  "mi-ai-intro": { zh: "电脑那一队的教练看着你怎么踢, 比赛中自己改他们的战术: 防线、宽度、压迫、前插、谁打哪一侧。每次改都写着为什么。", en: "The CPU side's manager watches how you play and changes their tactics during the match: line, width, pressing, runs, which flank to attack. Every change says why." },
  "mi-ai-style": { zh: "风格", en: "Style" },
  "mi-ai-style-cautious": { zh: "稳", en: "Cautious" },
  "mi-ai-style-balanced": { zh: "平衡", en: "Balanced" },
  "mi-ai-style-bold": { zh: "敢冒险", en: "Bold" },
  "mi-ai-length": { zh: "比赛时长", en: "Match length" },
  "mi-ai-min": { zh: "{n} 分钟", en: "{n} min" },
  "mi-ai-managing": { zh: "在管 {t} · 大约第 {m} 分钟", en: "Managing {t} · about {m}'" },
  "mi-ai-managing-nomin": { zh: "在管 {t}", en: "Managing {t}" },
  "mi-ai-wait": { zh: "开球后先看 45 秒再动。", en: "Watches for 45 seconds after kick-off before changing anything." },
  "mi-ai-two": { zh: "两边都是人在踢, 这场没有电脑那一队。", en: "Both teams are human this match: there is no CPU side to manage." },
  "mi-ai-menu": { zh: "比赛开始后接管电脑那一队。", en: "Takes over the CPU side once the match starts." },
  "mi-ai-active": { zh: "现在的调整", en: "Current changes" },
  "mi-ai-none": { zh: "还没改什么 —— 照原样踢。", en: "No changes yet: playing as normal." },
  "mi-ai-considering": { zh: "在考虑", en: "Considering" },
  "mi-ai-log": { zh: "记录", en: "Log" },
  "mi-ai-sees": { zh: "它看到的", en: "What it sees" },
  "mi-ai-s-line": { zh: "你的防线在中线后 {m} 米", en: "your line {m} m behind halfway" },
  "mi-ai-s-line-up": { zh: "你的防线压过中线 {m} 米", en: "your line {m} m past halfway" },
  "mi-ai-s-width": { zh: "你防守宽 {m} 米", en: "your defensive width {m} m" },
  "mi-ai-s-fb": { zh: "你的{s}后卫进攻时在中线前 {m} 米", en: "your {s}-back {m} m past halfway when attacking" },
  "mi-ai-s-fb-back": { zh: "你的{s}后卫进攻时在中线后 {m} 米", en: "your {s}-back {m} m behind halfway when attacking" },
  "mi-ai-s-poss": { zh: "你控球 {p}%", en: "your possession {p}%" },
  "mi-ai-s-score": { zh: "比分 {a}-{b}, 射门 {c}-{d}", en: "score {a}-{b}, shots {c}-{d}" },
  "mi-ai-since": { zh: "第 {m} 分钟起", en: "since {m}'" },
  "mi-ai-limit": { zh: "只改站位、宽度、防线、压迫、前插和盯人; 拿球以后传不传中、传什么球还是游戏自己定。", en: "It changes positioning, width, line, pressing, runs and marking; what players do on the ball (when to cross, which pass) is still the game's own decision." },
  "mi-preset-loaded": { zh: "「{n}」放进方案 {p} 了 (撤销能退回去)", en: "{n} loaded into plan {p} (Undo brings the old one back)" },
};
const t = (k) => (STRINGS[k] && (STRINGS[k][lang] || px(k) || STRINGS[k].en || STRINGS[k].zh)) || k;
const tf = (k, o) => t(k).replace(/\{(\w+)\}/g, (_, m) => o[m]);
const AB_GROUP_EN = { "进攻": "grp-atk", "传球": "grp-pass", "盘带": "grp-drib", "防守": "grp-def", "身体": "grp-body", "门将": "grp-gk" };
// 服务端错误翻译（后端只说中文，前端收到熟面孔就翻; 其他语种按英文去译文包里找 err.<英文>）
const ERR_EN = { "还没有存档": "No career yet", "赛季已经结束": "Season finished", "游戏数据还在载入": "Game data still loading", "没有这场比赛": "No such fixture", "库里没有这个球员": "Player not in database", "比分要填 0-99 的整数": "Scores must be whole numbers 0–99", "这场已经结算过了": "That match has already been settled", "没有这个存档": "No such save", "存档读不了": "Can't read that save", "首发必须是 11 个人": "The XI must be 11 players", "有人上了两次": "Someone is picked twice", "有人已经不在队里了": "Someone has left the club", "0 号槽必须是门将": "Slot 0 must be a goalkeeper", "首发名单不对": "Bad lineup data" };
const terr = (m) => (lang === "zh" || !ERR_EN[m] ? m : px("err." + ERR_EN[m]) || ERR_EN[m]);
// 写进游戏失败的原因 (ingame.py, 后端只说中文、还带技术细节): 几种常见的换成能照着做的话, 每种语言都翻;
// 好几条用「; 」连着的逐条换, 认不出的原样留着 (R-116)
function igErr(e) {
  return String(e || "").split("; ").map((m) => {
    let x;
    if (/^没有影子 dt200/.test(m)) return t("ige-noshadow");
    if ((x = m.match(/^宿主 (\d+) 秒没回话/))) return tf("ige-timeout", { n: x[1] });
    if ((x = m.match(/^(\S+) 长度和影子里的对不上/))) return tf("ige-mismatch", { f: x[1] });
    if ((x = m.match(/^(?:(\S+) 没写进去|阵容没写进去|成长没写进 Player\.bin): (.*)$/))) return tf("ige-write", { e: x[2] });
    return m;
  }).join(" ");
}

async function api(path, body) {
  const opt = body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  const r = await fetch(path, opt);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(terr(j.error || r.statusText));
  return j;
}

// ok: 成功的提示 (签人、续约、保存…), 前面画一个勾 (R-88)
const TOAST_OK = `<svg class="toast-ok" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M7 12.5l3.2 3.2L17 9"/></svg>`;
function toast(msg, ms = 6000, ok = false) {
  const t = $("#toast");
  t.textContent = "";
  t.hidden = false;
  t.classList.toggle("ok", !!ok);
  const M = motion();
  if (M) M.fromTo(t, { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.26, ease: "power3.out", overwrite: true, clearProps: "transform,opacity" });
  requestAnimationFrame(() => {   // 先显出来再写字: 读屏只念「显示着的 live 区域里变了的字」
    t.innerHTML = (ok ? TOAST_OK : "") + `<span>${esc(msg)}</span>`;
    const G = ok && motion();
    if (G) {
      G.from($(".toast-ok circle", t), { strokeDashoffset: 63, duration: 0.4, ease: "power3.out" });
      G.from($(".toast-ok path", t), { strokeDashoffset: 16, duration: 0.28, delay: 0.26, ease: "power3.out" });
    }
  });
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), ms);
}

const fxOf = (tid) => (state && state.fx && state.fx[tid]) || null;
function fxClass(tid) {
  const e = fxOf(tid);
  if (!e) return "";
  return (e.w >= 5 ? " fx-blaze" : e.w ? " fx-hot" : "") + (e.ub ? " fx-ub" : "");
}
// 积分榜那一格的小标签: 连胜 / 不败场数 (文字写出来, 不只靠颜色)
const fxTags = (tid) => {
  const e = fxOf(tid);
  if (!e) return "";
  return (e.ub && e.ub > (e.w || 0) ? `<span class="fit-tag fx-tag ub">${esc(tf("fx-ub", { n: e.ub }))}</span>` : "")
    + (e.w ? `<span class="fit-tag fx-tag hot">${esc(tf("fx-hot", { n: e.w }))}</span>` : "");
};
// 队徽包里没有的球队 (包里只有 176 队): 画一块球队色的盾牌, 写队名缩写, 不留空位。onerror 只触发一次 (换成 data: 地址后不会再失败)
function crestFallback(img, tid) {
  img.onerror = null;
  const tm = (typeof state === "object" && state && state.teams && state.teams[tid]) || {};
  const c = /^#[0-9a-f]{3,8}$/i.test(tm.c || "") ? tm.c : "#3a3f48", ink = /^#[0-9a-f]{3,8}$/i.test(tm.ink || "") ? tm.ink : "#ffffff";
  const code = String(tm.short || tm.latin || tid).replace(/[^A-Za-z0-9]/g, "").slice(0, 3).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 72"><path d="M6 5h52v30c0 17-12 27-26 33C18 62 6 52 6 35z" fill="${c}" stroke="rgba(255,255,255,.6)" stroke-width="3"/>`
    + `<path d="M6 5h52v13H6z" fill="rgba(0,0,0,.22)"/><text x="32" y="46" font-size="${code.length > 2 ? 17 : 21}" font-weight="800" text-anchor="middle" fill="${ink}" font-family="sans-serif">${code}</text></svg>`;
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
window.crestFallback = crestFallback;
const emblem = (tid, cls = "") => `<img class="emb ${cls}${fxClass(tid)}" src="${img("emblem", tid)}" onerror="crestFallback(this,${Number(tid) || 0})" alt="">`;
// 联赛 / 赛事标志 (R-136): 游戏里有的 (ui/Data/Symbol/EmblemLC, 按联赛 ID) 画图, 像队徽一样; 没有的 (欧冠、欧联、各国杯赛…, 没授权)
// 画一块写缩写的圆角方块, 一样大小。深色看不清的标志 (瑞士、丹超) 服务端已经垫好浅色底。server.py 的 comp_logo_id 同一套对应
function compLogoId(code) {
  if (!code || !isWorld()) return null;           // 自选联赛的「L0 / L1」是自己的级别, 不是游戏的联赛 ID (emb_0001 是世俱杯)
  const m = /^L(\d+)$/.exec(code);
  const id = m ? Number(m[1]) : /^N-EURO\d{4}$/.test(code) ? 200 : /^N-WC\d{4}$/.test(code) ? 164 : null;
  return id != null && (state.comp_logo_ids || []).includes(id) ? id : null;
}
const compImg = (code) => `/img/comp/${code}.png?v=${assetsV}`;
// 赛事标志 (R-138): 游戏里没有的 21 项杯赛 / 超级杯, 服务端从维基取图缓存后走同一个 /img/comp。
// 和 tourlogos.LOGOS 一一对应 (tests/test_tourlogos.py 锁住)。先画文字块, 图异步到了再盖上; 取不到就一直用文字块。
const TOUR_LOGOS = new Set(["UCL", "UEL", "USC", "FAC", "EFL", "CSH", "CDR", "SCE", "CIT", "SCI", "CDF", "TDC", "KNV", "JCS", "TDP", "STP", "BEL", "BSC", "TUR", "TSC", "SUI", "DBU",
  "CLI", "SUD", "REC", "ACLE", "ACL2", "CCC"]);
// 洲际杯赛照年份的一届 (CLI2027) 用杯赛本身的标志、简称 (R-171 第 3 段)
const CONT_YEAR_RE = /^(CLI|SUD|REC)(\d{4})$/;
const logoCode = (code) => { const m = CONT_YEAR_RE.exec(code || ""); return m ? m[1] : code; };
const hasTourLogo = (code) => TOUR_LOGOS.has(logoCode(code)) && (!state.tour_logos || state.tour_logos.includes(logoCode(code)));
function tourOk(el) { const w = el.closest(".comp-wrap"); if (w) w.classList.add("has-logo"); }
function tourErr(el) {
  const n = +(el.dataset.try || 0);
  if (n >= 3) { el.remove(); return; }
  el.dataset.try = n + 1;
  setTimeout(() => { if (el.isConnected) el.src = `${compImg(el.dataset.code)}&r=${n + 1}`; }, 900 * (n + 1));
}
const COMP_SHORT = { UCL: ["欧冠", "UCL"], UEL: ["欧联", "UEL"], USC: ["超级杯", "USC"], FAC: ["足总杯", "FA Cup"], EFL: ["联赛杯", "EFL Cup"],
  CDR: ["国王杯", "Copa"], SCE: ["西超杯", "Supercopa"], CIT: ["意大利杯", "Coppa"], SCI: ["意超杯", "Supercoppa"], CDF: ["法国杯", "CdF"],
  TDC: ["法超杯", "TdC"], KNV: ["荷兰杯", "KNVB"], JCS: ["荷超杯", "JCS"], TDP: ["葡萄牙杯", "Taça"], STP: ["葡超杯", "Supertaça"],
  SUI: ["瑞士杯", "Swiss Cup"], TUR: ["土耳其杯", "TR Cup"], TSC: ["土超杯", "TR SC"], BEL: ["比利时杯", "BE Cup"], BSC: ["比超杯", "BE SC"],
  DBU: ["丹麦杯", "DBU Cup"], SCO: ["苏格兰杯", "SC Cup"], CSH: ["社区盾", "Shield"], CC: ["杯赛", "Cup"], CPO: ["附加赛", "Play-offs"],
  CLI: ["解放者杯", "Libertadores"], SUD: ["南美杯", "Sudamericana"], REC: ["优胜者杯", "Recopa"], ACLE: ["亚冠", "ACL Elite"],
  ACL2: ["亚冠二级", "ACL Two"], CCC: ["中北美冠军杯", "CONCACAF CC"] };
function compShort(code) {
  const x = COMP_SHORT[logoCode(code)] || (/^PO/.test(code || "") ? COMP_SHORT.CPO : null);
  if (x) return lang === "zh" ? x[0] : x[1];
  const m = /^N-(NL|EQ|WQ|ICP|EURO|WC)/.exec(code || "");
  if (m) return { NL: ["欧国联", "UNL"], EQ: ["欧预赛", "EQ"], WQ: ["世预赛", "WQ"], ICP: ["洲际杯", "ICP"], EURO: ["欧洲杯", "EURO"], WC: ["世界杯", "WC"] }[m[1]][lang === "zh" ? 0 : 1];
  return compName(code);
}
// size: xs (一行字里) / sm / tab (各国联赛页的标签) / head (页头) / on-tile (主页图块)。
// 别叫 tile: 会和图块本身的 .tile 撞, LB / RB、焦点切换栏目都按 .tile 找图块 (R-137 修的 bug)
const compBadge = (code, size = "sm") => (compLogoId(code) != null
  ? `<img class="comp-logo ${size}" src="${compImg(code)}" alt="" title="${esc(compName(code))}">`
  : hasTourLogo(code) ? `<span class="comp-wrap ${size}" title="${esc(compName(code))}"><span class="comp-abbr ${size}">${esc(compShort(code))}</span><img class="comp-logo ${size} comp-tour" src="${compImg(logoCode(code))}" loading="lazy" decoding="async" alt="" data-code="${esc(logoCode(code))}" onload="tourOk(this)" onerror="tourErr(this)"></span>` : `<span class="comp-abbr ${size}" title="${esc(compName(code))}">${esc(compShort(code))}</span>`);
// 背景光晕的图: 队 ID, 或者 "c:赛事代码" (有标志的联赛 / 赛事)
const bgSrc = (id) => (typeof id === "string" && id.startsWith("c:") ? compImg(id.slice(2)) : img("emblem", id));
const leagueBg = () => (compLogoId("L" + state.career.league) != null ? "c:L" + state.career.league : null);
// 长表格用的懒加载队徽 (R-127): 找人一百多行, 屏幕外的先不取、解码不占主线程。
// 开球动画、颁奖这些按时间揭开的地方别用 (藏着的时候不加载, 揭开才冒出来)
const emblemLazy = (tid) => emblem(tid).replace("<img ", '<img loading="lazy" decoding="async" ');
// 没有头像 (新人、游戏没下载的脸): 换成他所在球队的队徽 (R-43); 连队都不知道才留空
function noFace(el, team) {
  el.onerror = () => el.classList.add("missing");
  if (team) {
    el.classList.add("face-emb");
    // 内边距按头像自己多大算 (CSS 的百分比内边距按外层的宽度算, 放在宽的一行里队徽会被挤成一个大圆)
    el.style.padding = Math.max(2, Math.round((el.clientWidth || 32) * 0.12)) + "px";
    el.src = img("emblem", team);
  } else el.onerror();
}
const faceErr = (team) => `onerror="noFace(this, ${Number(team) || 0})"`;
const face = (pid, team) => `<img class="face clickable" tabindex="0" data-pid="${pid}"${team ? ` data-team="${team}"` : ""} src="${img("face", pid)}" loading="lazy" decoding="async" ${faceErr(team)} title="${t("open-player")}" role="button" aria-label="${esc(t("open-player"))}">`;
// 游戏球员卡 (R-19): 服务端合成的静态卡面 + 左上队徽 + 底部名字; data-live 让 cards.js 叠上动态层。
// c: { card: 查卡面用的 PID (球员本人或某张卡), name, roman, team: 队徽用的球队, still: 静态卡的图 }
// 没有卡面素材时退成头像卡: 队徽色光打底, 脸居中 (和球员页基础卡的头像卡一个意思); 连脸图都没有就放队徽。
// open: 点了进球员页 (data-pid); 展台两侧的卡点了是转到它, 不进球员页
function gameCard(c, { live = "hover", open = true, extra = "" } = {}) {
  const name = esc(dispPlayer(c).main);
  const attrs = open ? ` tabindex="0" role="button" data-pid="${c.pid}"${c.team ? ` data-team="${c.team}"` : ""} aria-label="${esc(tf("sc-open", { n: dispPlayer(c).main }))}"` : "";
  return `<div class="gcard${c.still ? "" : " noart"}" data-card="${c.card}" data-live="${live}"${attrs}${extra}>
    ${c.still ? `<img class="gcard-still" src="${c.still}" alt="" onerror="this.parentElement.classList.add('noart')">` : ""}
    <div class="gcard-face" aria-hidden="true">${c.team ? `<img class="gcard-glow" src="${img("emblem", c.team)}" alt="">` : ""}
      <img class="gcard-portrait" src="${img("face", c.pid)}" onerror="this.classList.add('missing')" alt="">
      ${c.team ? `<img class="gcard-mark" src="${img("emblem", c.team)}" alt="">` : ""}</div>
    ${c.team ? `<img class="gcard-emb" src="${img("emblem", c.team)}" onerror="this.classList.add('missing')" alt="">` : ""}
    <div class="gcard-name">${name}</div>
  </div>`;
}

const teamName = (tid) => {
  const info = state && state.teams && state.teams[tid];
  if (!info) return String(tid);
  return lang === "zh" ? info.zh : info.latin;
};
// 开档搜索里的球队有名无 state：主副名按语言摆
const dispTeam = (t) => (lang === "zh" ? { main: t.zh, sub: t.latin } : { main: t.latin, sub: t.zh });
// 球员简报只有 name + roman：英文模式优先罗马名
const dispPlayer = (p) => ({ main: lang === "zh" ? p.name : p.roman || p.name });
function ratingBadge(r) {
  if (r === null || r === undefined) return `<span class="rating r-na">-</span>`;
  const cls = r >= 7 ? "r-hi" : r >= 6 ? "r-mid" : "r-lo";
  return `<span class="rating ${cls}">${Number(r).toFixed(1)}</span>`;
}
const sourceTag = (s) => ({ played: t("src-played"), manual: t("src-manual"), sim: t("src-sim") }[s] || s);

async function refresh() {
  try {
    state = await api("/api/state");
  } catch (e) {
    $("#app").innerHTML = `<div class="error">${t("err-connect")}${esc(e.message)}</div>`;
    return;
  }
  if (state.boot !== boot) {
    boot = state.boot || "";
    lastEvent = state.event_id ?? 0;
  }
  if (assetsV && state.assets !== assetsV && window.Cards) Cards.reset();   // 换了资源包: 卡面分层按新的取
  assetsV = state.assets || "";
  render();
  if (state.ahead && state.ahead.running) {   // 刷新 / 重开窗口时连续模拟还在跑: 接着看进度
    busy = true;
    aheadPoll();
  }
}

function render() {
  document.title = t("app-title");
  const app = $("#app");
  if (state.loading) {
    app.innerHTML = `<div class="loading">${t("loading-dt200")}</div>`;
    setTimeout(refresh, 1000);
    return;
  }
  if (state.error) {
    app.innerHTML = `<div class="error">${t("err-load")}${esc(state.error)}</div>`;
    return;
  }
  // 用手柄 / 键盘时重画 (结算、切语言) 不能把焦点弄丢: 记下是谁, 画完找回来
  const key = UI.mode !== "pointer" && $("#modal").hidden && $("#confirm").hidden ? focusKey(document.activeElement) : null;
  if (!state.career) renderEmpty();   // 手机版: 没有赛季 (或还没建大师联赛存档) 时只给提示, 不走 PC 的开档页
  else if (setupMode) renderSetup();
  else renderMain();
  const el = key && $(key, $("#app"));
  if (el) UI.focus(el, true);
  renderDock();
  if (phoneOpen()) phoneLoad();
  closeLangMenu();   // 语言菜单挂在 body 上, 别飘在新页面上 (R-112)
}

// ------------------------------------------------------------ 开档
// 一屏一页 (R-20): 四种开法各一个标签 (继续存档 / 真实日历 / 一键开档 / 自选球队), L1 / R1 或点标签换, 不再往下翻
let setupHost = null;    // 开档页的标签宿主 (它画在 #app 里, 不是弹页)
let setupTab = "world";  // 上次停在哪个标签, 切语言重画时保持
let setupSaves = null;   // 当前以外的存档; 有才出「继续已有联赛」标签
function setupTabs() {
  const tabs = [];
  if (setupSaves && setupSaves.length) {
    tabs.push({ k: "saves", label: t("continue-save"), html: () => fillPanel(`<div class="list">${savesListHtml(setupSaves)}</div>`),
      after: (pane) => bindSaveButtons(pane) });
  }
  tabs.push({ k: "world", label: t("world-title"), after: () => loadWorldLeagues(), html: () => `<div class="cols world-cols" data-nav-sides>
    <section class="panel fill"><h2 class="panel-head">${t("world-title")} <span class="muted">${t("world-pick")}</span></h2>
      <p class="world-sub">${t("world-sub")}</p><div class="start-row lifemode-row">${segHtml("setup-lifemode", [["classic", t("setup-life-classic")], ["reborn", t("setup-life-reborn")]], "classic", t("setup-lifemode"))}
        ${cardsSeg()}</div>
      <div class="start-row nt-row" id="world-nt">${worldNtRow()}</div>${scroller(`<div class="md-list" id="world-leagues" data-nav-group="wl"><span class="muted">${t("loading-comps")}</span></div>`)}</section>
    <section class="panel fill"><h2 class="panel-head" id="world-team-head"></h2>${scroller(`<div class="list" id="world-teams"></div>`)}</section></div>` });
  tabs.push({ k: "comp", label: t("tab-oneclick"), after: () => { setupGlobe(); loadCompetitions(); }, html: () => `<section class="panel fill comp-bar">
      <h2 class="panel-head">${t("one-click")} <span class="muted">${t("one-click-hint")}</span></h2>
      <div class="comp-stage">
        <div class="comp-globe" aria-hidden="true"><canvas></canvas><div class="globe-pin"><span></span></div></div>
        <div class="showcase" id="showcase"><div class="sc-deck"></div><div class="sc-cap" aria-live="polite"><div class="sc-kicker">${t("sc-pick")}</div></div></div>
        <div class="comp-grid scroller" id="comp-grid"><span class="muted">${t("loading-comps")}</span></div>
      </div>
      <div class="comp-err" id="comp-err" hidden></div></section>` });
  tabs.push({ k: "custom", label: t("custom-pick"), after: bindCustomPane, html: () => `<div class="cols custom-cols" data-nav-sides>
    <section class="panel fill">
      <h2 class="panel-head">${t("custom-pick")}</h2>
      <div class="field"><label for="league-name">${t("league-name")}</label><input id="league-name" value="${esc(setup.name ?? t("league-default"))}"></div>
      <div class="field"><label for="team-q">${t("search-teams")}</label><input id="team-q" placeholder="${t("search-ph")}"></div>
      ${scroller(`<div class="list" id="team-results"></div>`)}
    </section>
    <section class="panel fill">
      <h2 class="panel-head">${t("selected")} <span id="sel-count">0</span> ${t("teams-u")} <span class="muted">${t("pick-mine")}</span></h2>
      ${scroller(`<div class="list" id="team-selected"></div>`)}
      <div class="start-row lifemode-row">${segHtml("setup-lifemode", [["classic", t("setup-life-classic")], ["reborn", t("setup-life-reborn")]], "classic", t("setup-lifemode"))}
        ${cardsSeg()}</div>
      <div class="start-row lifemode-row">${segHtml("setup-cup", [["1", t("on")], ["0", t("off")]], "1", t("setup-cup"))}
        ${segHtml("setup-div2", [["0", t("off")], ["1", t("on")]], "0", t("setup-div2"))}</div>
      <p class="muted setup-div2-note">${t("setup-div2-note")}</p>
      <div class="start-row">
        <button class="primary" id="start">${t("start-season")}</button>
        <span class="muted" id="start-hint"></span>
      </div>
    </section></div>` });
  return tabs;
}

function renderSetup() {
  if (setupHost) setupTab = setupHost.ui.tab || setupTab;
  $("#app").innerHTML = `
  <div class="hub setup-page">
    <div class="backdrop" aria-hidden="true"><div class="bd"></div><div class="bd"></div></div>
    <header class="hub-top">
      <div>${state.career ? `<button class="pill" id="back-league" data-sound="back">${t("back-league")}</button>` : ""}</div>
      <nav class="hub-util">${updPill()}<button class="quiet" data-act="plugin">${t("plugin")}</button><button class="quiet" data-act="about">${t("about")}</button>${langToggleHtml()}<span class="clock"></span></nav>
    </header>
    ${pageHead(t("setup-title"), "", t("setup-sub"))}
    <div class="tabs-slot"></div>
    <div class="page-body"></div>
  </div>`;
  const host = (setupHost = { root: $(".setup-page"), tabs: setupTabs(), ui: { tab: setupTab } });
  if (!host.tabs.some((x) => x.k === host.ui.tab)) host.ui.tab = "world";
  $(".tabs-slot", host.root).outerHTML = tabsHtml(host.tabs, host.ui.tab);
  const back = $("#back-league");
  if (back) back.addEventListener("click", () => { setupMode = false; render(); });
  bindLangToggle();
  bdTeam = null;
  tickClock();
  setBackdrop(setup.mine);
  renderTab(host, host.ui.tab);
  loadSaves();
}

// 自选球队那一页: 搜索框、联赛名、开始按钮 (标签画出来之后再接线)
function bindCustomPane(pane) {
  const q = $("#team-q", pane);
  q.value = setup.query;
  q.addEventListener("input", () => {
    setup.query = q.value;
    clearTimeout(renderSetup.t);
    renderSetup.t = setTimeout(searchTeams, 200);
  });
  $("#league-name", pane).addEventListener("input", (e) => (setup.name = e.target.value));
  $("#start", pane).addEventListener("click", startCareer);
  searchTeams();
  renderSelected();
}

// 真实日历生涯 (R-18) 开档: 左边选联赛 (手柄走到哪个就亮哪个), 右边在那个联赛里选执教的球队
let worldLeagues = null, worldPick = null, worldNations = null, worldNation = null;
// 兼任国家队 (R-71): 一行「兼任国家队: 不兼任 [选一支]」; 点了右边换成国家队列表, 选了再回到球队
function worldNtRow() {
  const n = worldNation && (worldNations || []).find((x) => x.id === worldNation);
  return `<span class="seg-cap">${t("setup-nt")}</span>${n ? `${emblem(n.id, "sm")} <b>${esc(lang === "zh" ? n.zh : n.latin)}</b>` : `<span class="muted">${t("setup-nt-none")}</span>`}
    <button class="pill quiet-pill" id="world-nt-pick">${t("setup-nt-pick")}</button>${n ? `<button class="pill ghost" id="world-nt-clear">${t("setup-nt-none")}</button>` : ""}`;
}
function bindWorldNt() {
  const row = $("#world-nt");
  if (!row) return;
  row.innerHTML = worldNtRow();
  $("#world-nt-pick").addEventListener("click", () => {
    const list = $("#world-teams");
    if (!list || !worldNations) return;
    $("#world-team-head").innerHTML = `${t("setup-nt-head")} <span class="muted">${t("setup-nt-hint")}</span>`;
    list.innerHTML = worldNations.map((n) => `<div class="pick">${emblem(n.id, "md")}<div class="grow"><div>${esc(lang === "zh" ? n.zh : n.latin)}</div>
      <div class="muted">${esc(t("conf-" + n.confed))} · ${t("strength")} ${n.strength}</div></div>
      <button class="pill" data-wnation="${n.id}">${t("setup-nt-pick")}</button></div>`).join("");
    list.closest(".scroller").scrollTop = 0;
    list.querySelectorAll("button[data-wnation]").forEach((b) => b.addEventListener("click", () => {
      worldNation = Number(b.dataset.wnation);
      bindWorldNt();
      pickWorld(worldPick, true);
      if (UI.mode !== "pointer") UI.focus($("#world-nt-pick"), true);
    }));
    UI.prepScrollers(list.closest(".page-body"));
    if (UI.mode !== "pointer") UI.focusDefault(list);
  });
  const clr = $("#world-nt-clear");
  if (clr) clr.addEventListener("click", () => { worldNation = null; bindWorldNt(); });
}
async function loadWorldLeagues() {
  const box = $("#world-leagues");
  if (!box) return;
  try {
    if (!worldLeagues) {
      const r = await api("/api/world/leagues");
      worldLeagues = r.leagues;
      worldNations = r.nations || [];
    }
  } catch (e) {
    if ($("#world-leagues") === box) box.innerHTML = `<span class="comp-err">${esc(e.message)}</span>`;
    return;
  }
  if ($("#world-leagues") !== box) return;
  if (!worldLeagues.some((l) => l.id === worldPick)) worldPick = worldLeagues[0] ? worldLeagues[0].id : null;
  box.innerHTML = worldLeagues.map((l) => `<button class="md-item${worldPick === l.id ? " on" : ""}" data-wl="${l.id}"${worldPick === l.id ? " data-nav-default" : ""}>
    <span class="md-text"><span class="md-main">${esc(lang === "zh" ? l.zh : l.en)}</span></span><span class="md-sub">${l.teams.length} ${t("teams-u")}</span></button>`).join("");
  box.querySelectorAll("button[data-wl]").forEach((b) => {
    b.addEventListener("focus", () => pickWorld(Number(b.dataset.wl)));
    b.addEventListener("click", () => {
      pickWorld(Number(b.dataset.wl));
      if (UI.mode !== "pointer") UI.focusDefault($("#world-teams"));   // ✕ 进右边的球队
    });
  });
  pickWorld(worldPick, true);
  bindWorldNt();
  // 第一次打开时联赛是现读的, 标签页画好时列表还空着, 焦点先停在了标签上: 读到了就放进列表
  const a = document.activeElement;
  if (UI.mode !== "pointer" && (!a || a === document.body || a.matches(".tab"))) UI.focusDefault(box);
}
function pickWorld(id, force = false) {
  const list = $("#world-teams");
  if (!list || (id === worldPick && !force)) return;
  worldPick = id;
  document.querySelectorAll("#world-leagues .md-item").forEach((b) => {
    const on = Number(b.dataset.wl) === id;
    b.classList.toggle("on", on);
    b.toggleAttribute("data-nav-default", on);
  });
  const lg = worldLeagues.find((l) => l.id === id);
  $("#world-team-head").innerHTML = lg ? `${esc(lang === "zh" ? lg.zh : lg.en)} <span class="muted">${t("world-pick")}</span>` : "";
  list.innerHTML = lg ? lg.teams.map((team) => `<div class="pick">${emblem(team.id, "md")}
      <div class="grow"><div>${esc(dispTeam(team).main)}</div><div class="muted">${esc(dispTeam(team).sub)} · ${t("strength")} ${team.strength}</div></div>
      <button class="primary" data-wmine="${team.id}" title="${esc(tf("world-start", { t: dispTeam(team).main }))}">${t("coach")}</button></div>`).join("") : "";
  list.closest(".scroller").scrollTop = 0;
  list.querySelectorAll("button[data-wmine]").forEach((b) => b.addEventListener("click", async () => {
    toast(t("world-creating"), 15000);
    setupMode = false;
    await act("/api/world/new", { user_team: Number(b.dataset.wmine), reborn_world: segVal("setup-lifemode") === "reborn", nation: worldNation,
      variants: segVal("setup-cards") === "1" });     // 全员变体卡 (R-96)
    $("#toast").hidden = true;
  }));
  UI.prepScrollers(list.closest(".page-body"));
}

// 开档页的「继续已有联赛」: 只列当前以外的存档 (当前的有「返回当前联赛」), 一个都没有就不出这个标签
async function loadSaves() {
  const host = setupHost;
  let careers;
  try {
    ({ careers } = await api("/api/careers"));
  } catch (e) {
    return;   // 列不出来不挡开档
  }
  const others = careers.filter((c) => !c.active);
  const had = !!(setupSaves && setupSaves.length);
  setupSaves = others;
  if (setupHost !== host || !host.root.isConnected || had === !!others.length) return;   // 切语言重画了 / 标签没变
  host.tabs = setupTabs();
  if (!host.tabs.some((x) => x.k === host.ui.tab)) return renderSetup();
  $(".tabs-bar", host.root).outerHTML = tabsHtml(host.tabs, host.ui.tab);
  syncTabKeys();
}

const fmtTime = (sec) => new Date(sec * 1000).toLocaleString(NAME_LANGS[lang].locale, { dateStyle: "short", timeStyle: "short" });

function savesListHtml(careers) {
  return careers.map((c) => {
    if (c.error) {
      return `<div class="pick"><div class="grow"><div>${esc(c.file)}</div><div class="muted">${tf("save-broken", { e: esc(c.error) })}</div></div></div>`;
    }
    const tm = c.user_team;
    const tmName = (lang === "zh" ? tm.zh : tm.latin) || tm.zh || String(tm.id);
    const progress = c.mode === "world" ? `${t("world-tag")} · ${esc(c.season_label)} · ${tf("round-x", { a: c.round || "–", b: c.rounds_total })}`
      : c.finished ? `${tf("season", { n: c.season })} · ${t("finished")}`
      : tf("save-line", { s: c.season, r: c.round, t: c.rounds_total, n: c.teams });
    return `<div class="pick ${c.active ? "sel" : ""}">${emblem(tm.id, "md")}
      <div class="grow"><div>${esc(c.name)} <span class="muted">${tf("managing", { t: esc(tmName) })}</span></div>
        <div class="muted">${progress}${c.reborn_world ? ` · ${t("rw-tag")}` : ""} · ${tf("save-updated", { d: fmtTime(c.updated) })}</div></div>
      ${c.active ? `<span class="tag">${t("save-current")}</span>` : `<button data-load="${esc(c.file)}">${t("save-switch")}</button>
        <button class="ghost danger" data-del="${esc(c.file)}" data-name="${esc(`${c.name} · ${tmName} · ${c.season_label || tf("season", { n: c.season })}`)}" aria-label="${esc(tf("del-save-aria", { n: c.name }))}">${t("del-save")}</button>`}
    </div>`;
  }).join("");
}

function bindSaveButtons(root) {
  root.querySelectorAll("button[data-load]").forEach((b) => b.addEventListener("click", async () => {
    closeModal();
    setupMode = false;
    await act("/api/career/load", { file: b.dataset.load });
  }));
  // 删别的存档 (R-73): 以前只能删当前的。红字、要确认; 删完原地刷新这张列表
  root.querySelectorAll("button[data-del]").forEach((b) => b.addEventListener("click", async (e) => {
    e.stopPropagation();
    if (!(await askConfirm(tf("del-save-confirm", { n: b.dataset.name }), t("del-save"), true))) return;
    try {
      state = await api("/api/career/delete", { file: b.dataset.del });
      toast(tf("del-save-done", { n: b.dataset.name }));
    } catch (err) {
      return toast(err.message);
    }
    if (!$("#modal").hidden) openSaves("replace");
    else { setupSaves = null; renderSetup(); }
  }));
}

async function openSaves(nav = "push") {
  const seq = ++openSeq;
  let r;
  try {
    r = await api("/api/careers");
  } catch (e) {
    return toast(e.message);
  }
  if (seq !== openSeq) return;
  delete $("#modal").dataset.player;
  const others = r.careers.some((c) => !c.active);
  // 按钮在 after 里接: 页面切换动画 (View Transitions) 里新页面是晚一帧才画上的, openModal 一返回就去找按钮会扑空
  openModal(glowHtml(state.career && state.career.user_team) + pageHead(t("saves"))
    + pageBody(fillPanel(`<div class="list">${savesListHtml(r.careers)}</div>${others ? "" : `<div class="empty">${t("no-saves")}</div>`}`
      // 新建 / 删除联赛 (R-57): 以前在主页页头和日常按钮挤在一起, 现在放在存档这里; 删除放最后、红色、还要确认
      + `<div class="hero-actions saves-actions"><button class="pill" data-act="new-league">${t("new-league")}</button>
         ${state.career ? `<button class="pill danger" data-act="del-league">${t("del-league")}</button>` : ""}</div>`)),
  false, { label: () => t("saves"), reopen: (n) => openSaves(n), after: (root) => bindSaveButtons(root) }, nav);
}

const DOC_LABEL = { "使用说明.txt": "doc-guide", "README_EN.txt": "doc-guide", "LICENSE.txt": "doc-license", "THIRD_PARTY_NOTICES.txt": "doc-notices" };

function docsHtml(docs) {   // 关于页里的「说明和许可」(R-105): 说明按界面语言只出一份, 第三方许可原文列在下面
  const guide = lang === "zh" ? "使用说明.txt" : "README_EN.txt";
  const main = docs.filter((d) => d.main && (DOC_LABEL[d.path] !== "doc-guide" || d.path === guide || !docs.some((x) => x.path === guide)));
  const rest = docs.filter((d) => !d.main);
  return `<div class="ab-docs"><b>${t("ab-docs")}</b>
    <div class="hero-actions">${main.map((d) => `<button class="pill" data-act="doc" data-path="${esc(d.path)}">${t(DOC_LABEL[d.path])}</button>`).join("")}</div>
    ${rest.length ? `<details class="ab-lic"><summary class="muted">${t("ab-licenses")} (${rest.length})</summary>
      <div class="ab-lic-list">${rest.map((d) => `<button class="quiet" data-act="doc" data-path="${esc(d.path)}">${esc(d.path)}</button>`).join("")}</div></details>` : ""}</div>`;
}

async function openDoc(path, nav = "push") {   // 一份说明 / 许可的全文
  const seq = ++openSeq;
  let r;
  try {
    r = await api("/api/doc?path=" + encodeURIComponent(path));
  } catch (e) {
    return toast(e.message);
  }
  if (seq !== openSeq) return;
  delete $("#modal").dataset.player;
  const title = DOC_LABEL[path] ? t(DOC_LABEL[path]) : path;
  openModal(pageHead(title, "", DOC_LABEL[path] ? path : "") + pageBody(fillPanel(`<pre class="doc-text">${esc(r.text)}</pre>`)), false,
    { label: () => title, reopen: (n) => openDoc(path, n) }, nav);
}

function pluginStateText(s) {
  if (!s.game) return t("pg-no-game");
  if (s.installed !== "ours") return t("pg-st-none");
  if (!s.active) return t("pg-st-partial");
  if (s.current && s.dt870 && s.dt870.need) return t("pg-st-d870");
  return t(s.current || !s.bundled ? "pg-st-ok" : "pg-st-old");
}

function pluginD870Html(s) {   // 不读 dt870 + 合并 (R-169): 两行状态
  const d = s.dt870;
  if (!s.game || !d) return "";
  const line = (key) => `<li>${esc(t(key))}</li>`;
  const rows = [d.exe !== "no_exe" ? line("pg-exe-" + d.exe) : "", d.merge !== "no_dt200" ? line("pg-merge-" + d.merge) : ""].join("");
  return `<h2 class="panel-head sub-head">${t("pg-d870-title")}</h2><ul class="pg-d870">${rows}</ul><p class="muted">${t("pg-d870-what")}</p>`;
}

async function openPlugin(nav = "push") {   // 比赛统计插件 (R-105): 状态 + 安装 / 更新 / 卸载
  const seq = ++openSeq;
  let s;
  try {
    s = await api("/api/plugin");
  } catch (e) {
    return toast(e.message);
  }
  if (seq !== openSeq) return;
  delete $("#modal").dataset.player;
  const label = s.installed !== "ours" ? "pg-install" : !s.active ? "pg-repair" : !s.current ? "pg-update" : s.dt870 && s.dt870.need ? "pg-redo" : "pg-update";
  const body = fillPanel(`<div class="ab-page pg-page">
    <div class="ab-home"><b>${esc(pluginStateText(s))}</b>
      <div class="muted">${s.game ? `${t("pg-where")}: ${esc(s.game)}` : ""}${s.version ? ` · ${esc(s.version)}` : ""}</div></div>
    ${s.installed === "other" ? `<p class="ab-warn">${t("pg-st-other")}</p>` : ""}
    ${s.running ? `<p class="ab-warn">${t("pg-running")}</p>` : ""}
    ${!s.bundled ? `<p class="ab-warn">${t("pg-no-bundle")}</p>` : ""}
    <p>${t("pg-what")}</p>
    <p class="muted">${t("pg-risk")}</p>
    ${pluginD870Html(s)}
    <div class="hero-actions">
      <button class="pill" data-act="pg-install" ${s.can_install ? "" : "disabled"}>${t(label)}</button>
      <button class="pill danger" data-act="pg-uninstall" ${s.can_uninstall ? "" : "disabled"}>${t("pg-uninstall")}</button>
    </div></div>`);
  openModal(glowHtml(state.career && state.career.user_team) + pageHead(t("pg-title")) + pageBody(body), false,
    { label: () => t("plugin"), reopen: (n) => openPlugin(n) }, nav);
}

async function pluginAct(kind) {
  const install = kind === "install";
  if (!(await askConfirm(t(install ? "pg-install-q" : "pg-uninstall-q"), t(install ? "pg-install" : "pg-uninstall"), !install))) return;
  try {
    const r = await api("/api/plugin/" + kind, {});
    toast(t(install ? "pg-done-install" : "pg-done-uninstall"), 6000, true);
    const done = (r && r.dt870_done) || {};
    const fail = [done.exe, done.merge].filter((x) => typeof x === "string" && x.startsWith("failed: "));
    if (fail.length) toast(tf("pg-d870-failed", { w: fail.map((x) => x.slice(8)).join("; ") }), 12000);
  } catch (e) {
    toast(e.message, 10000);
  }
  openPlugin("replace");
}

// ---- 程序自己更新 (R-178): 页头的「新版本」、更新窗口 (更新说明、下载进度、换版本重启)
const updPill = () => (state.update ? `<button class="pill upd-pill" data-act="update">${esc(tf("upd-pill", { v: state.update.version }))}</button>` : "");

function mdLite(text) {   // 更新说明 (Markdown 的一小部分: 标题、列表、粗体、代码)
  const inline = (x) => esc(x).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>");
  const out = [];
  let list = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.trimEnd();
    let m;
    if ((m = line.match(/^(#{1,4})\s+(.*)$/))) { close(); out.push(`<h3 class="upd-h${m[1].length}">${inline(m[2])}</h3>`); }
    else if ((m = line.match(/^\s*[-*]\s+(.*)$/))) { if (list !== "ul") { close(); out.push("<ul>"); list = "ul"; } out.push(`<li>${inline(m[1])}</li>`); }
    else if ((m = line.match(/^\s*\d+\.\s+(.*)$/))) { if (list !== "ol") { close(); out.push("<ol>"); list = "ol"; } out.push(`<li>${inline(m[1])}</li>`); }
    else if (!line.trim()) close();
    else { close(); out.push(`<p>${inline(line)}</p>`); }
  }
  close();
  return out.join("");
}

let updTimer = null;
async function openUpdate(nav = "push") {
  const seq = ++openSeq;
  let s;
  try {
    s = await api("/api/update");
  } catch (e) {
    return toast(e.message);
  }
  if (seq !== openSeq) return;
  delete $("#modal").dataset.player;
  const dl = s.download || {};
  const pct = dl.total ? Math.floor((100 * dl.done) / dl.total) : 0;
  const head = s.available ? tf("upd-latest", { v: s.latest }) : s.latest || s.checked ? t("upd-uptodate") : t("upd-never");
  const act = !s.available ? `<button class="pill" data-act="upd-check">${t("upd-check")}</button>`
    : !s.can_apply ? `<p class="ab-warn">${t("upd-source")}</p>`
    : dl.state === "ready" ? `<button class="pill" data-act="upd-apply">${t("upd-apply")}</button>`
    : dl.state === "downloading" ? `<div class="upd-prog"><i style="width:${pct}%"></i></div><div class="muted">${tf("upd-downloading", { p: pct })}</div>`
    : `<button class="pill" data-act="upd-download">${t("upd-download")}</button>`;
  const body = fillPanel(`<div class="ab-page upd-page">
    <div class="ab-home"><b>${esc(head)}</b><div class="muted">${esc(tf("upd-current", { v: s.current }))}</div></div>
    ${s.error ? `<p class="ab-warn">${esc(s.error)}</p>` : ""}
    ${dl.state === "failed" && dl.error ? `<p class="ab-warn">${esc(dl.error)}</p>` : ""}
    <div class="hero-actions">${act}${s.available ? `<a class="pill quiet" href="${esc(s.page)}" target="_blank" rel="noopener">${t("upd-page")}</a>` : ""}</div>
    ${s.available && s.notes ? `<h2 class="panel-head sub-head">${t("upd-notes")}</h2><div class="upd-notes">${mdLite(s.notes)}</div>` : ""}
    <label class="upd-auto"><input type="checkbox" data-act="upd-auto" ${s.enabled ? "checked" : ""}> ${t("upd-auto")}</label>
    <p class="muted">${t("upd-what")}</p></div>`);
  openModal(pageHead(t("upd-title")) + pageBody(body), false, { label: () => t("upd-title"), reopen: (n) => openUpdate(n) }, nav);
  clearTimeout(updTimer);
  if (dl.state === "downloading") updTimer = setTimeout(() => { if (seq === openSeq) openUpdate("replace"); }, 700);
}

async function updateAct(kind, body = {}) {
  try {
    await api("/api/update/" + kind, body);
  } catch (e) {
    toast(e.message, 10000);
  }
  if (kind !== "settings") openUpdate("replace");
}

async function updateApply() {
  if (!(await askConfirm(t("upd-apply-q"), t("upd-apply")))) return;
  let r;
  try {
    r = await api("/api/update/apply", {});
  } catch (e) {
    return toast(e.message, 10000);
  }
  openModal(pageBody(fillPanel(`<div class="ab-page"><b>${t("upd-restarting")}</b></div>`)), false, null, "replace");
  const want = r && r.version;
  for (let i = 0; i < 240; i++) {            // 最多等 2 分钟: 旧的存完盘退出, 新的起来
    await new Promise((res) => setTimeout(res, 500));
    try {
      const a = await (await fetch("/api/about", { cache: "no-store" })).json();
      if (!want || a.version === want || a.version === want + ".0") return location.reload();
    } catch (e) { /* 还在换 */ }
  }
  location.reload();
}

let pluginNoticeShown = false;
async function noticePlugin() {   // 启动时说一次: 带了插件但没装 / 装的是旧的
  if (pluginNoticeShown) return;
  pluginNoticeShown = true;
  try {
    const s = await api("/api/plugin");
    if (!s.game || !s.bundled || s.running) return;
    if (s.installed !== "ours") toast(t("pg-toast"), 10000);
    else if (!s.current) toast(t("pg-toast-old"), 10000);
    else if (s.dt870 && s.dt870.need) toast(t("pg-toast-d870"), 10000);
  } catch (e) { /* 老服务没有这个接口 */ }
}

async function openAbout(nav = "push") {   // 关于 (R-102): 署名、版本、官方发布帖 (version.py), 许可和免责
  const seq = ++openSeq;
  let a, docs = [];
  try {
    [a, { docs }] = await Promise.all([api("/api/about"), api("/api/docs").catch(() => ({ docs: [] }))]);
  } catch (e) {
    return toast(e.message);
  }
  if (seq !== openSeq) return;
  delete $("#modal").dataset.player;
  const home = a.home_url
    ? `<a class="ab-link" href="${esc(a.home_url)}" target="_blank" rel="noopener noreferrer">${esc(a.home_url)}</a>`
    : `<span>${esc(tf("ab-home-none", { h: a.home_name }))}</span>`;
  const body = fillPanel(`<div class="ab-page">
    <div class="ab-name">${esc(lang === "zh" ? a.name_zh : a.name)}</div>
    <div class="ab-by">${esc(tf("ab-by", { a: a.author, v: a.version }))}</div>
    <div class="ab-home"><b>${t("ab-home")}</b><div class="muted">${home}</div></div>
    <div class="ab-home ab-kofi"><div class="grow"><b>${t("kofi-title")}</b><div class="muted">${esc(t("kofi-msg"))}</div></div>
      <button class="pill compact" data-act="kofi"><span class="kofi-ico" aria-hidden="true">☕</span>${esc(t("kofi-btn"))}</button></div>
    <p class="ab-warn">${t("ab-only")}</p>
    <p>${t("ab-free")}</p>
    <p class="muted">${t("ab-disclaimer")}</p>
    <p class="muted">${t("ab-offline")}</p>
    <p class="muted">${t("ab-credits")}</p>
    <p class="muted">${esc(t("ab-translators") + translatorList())}</p>
    ${docs.length ? docsHtml(docs) : `<p class="muted">${t("ab-license")}</p>`}</div>`);
  openModal(glowHtml(state.career && state.career.user_team) + pageHead(t("about"), "", a.author) + pageBody(body), false,
    { label: () => t("about"), reopen: (n) => openAbout(n) }, nav);
}

// 译者署名: 每个译文包自己的 _translator (exe 旁边的语言包也算), 关于页自动列出, 不用改代码
function translatorList() {
  const names = Object.entries(LANG_PACKS).filter(([, p]) => p._translator)
    .map(([code, p]) => `${p._name || code}: ${p._translator}`);
  if (!names.length) return lang === "zh" ? "暂无" : "none yet";
  return names.join(lang === "zh" ? "，" : ", ") + (lang === "zh" ? "。" : ".");
}

async function loadCompetitions() {
  const grid = $("#comp-grid");
  grid.innerHTML = `<span class="muted">${t("loading-comps")}</span>`;
  let competitions;
  try {
    ({ competitions } = await api("/api/competitions"));
  } catch (e) {
    if ($("#comp-grid") !== grid) return;   // 切语言重渲染了，老请求别碰新 DOM
    // 404 not found 基本就是旧服务进程没退：页面是新的，后端还是老的
    const hint = e.message === "not found" ? `（${t("stale-server")}）` : "";
    grid.innerHTML = `<span class="comp-err">${t("comps-fail")}：${esc(e.message)}${esc(hint)}</span> <button id="comp-retry">${t("retry")}</button>`;
    $("#comp-retry").addEventListener("click", loadCompetitions);
    return;
  }
  if ($("#comp-grid") !== grid) return;
  grid.innerHTML = competitions.map((c) => {
    const name = lang === "zh" ? c.zh : c.en;
    const ok = c.playable >= 2;
    const geo = c.geo ? ` data-lat="${c.geo.lat}" data-lon="${c.geo.lon}" data-country="${esc(c.geo.country)}"` : "";
    return `<button class="comp" data-cid="${c.id}" data-name="${esc(name)}"${geo} ${ok ? "" : "disabled"}><span>${esc(name)}</span><span class="n">${c.total} ${t("teams-u")}</span></button>`;
  }).join("");
  grid.querySelectorAll("button.comp").forEach((b) => {
    b.addEventListener("click", () => { previewLeague(b); oneClickLeague(b); });
    b.addEventListener("focus", () => previewLeague(b));
    b.addEventListener("pointerenter", () => previewLeague(b));
  });
  // 一进来就亮一个联赛 (上次看的那个, 没有就第一个), 展台不空着
  const first = grid.querySelector(`button.comp[data-cid="${previewCid}"]:not([disabled])`) || grid.querySelector("button.comp:not([disabled])");
  if (first) setTimeout(() => { if (first.isConnected && !grid.querySelector(".comp.on")) previewLeague(first); }, 500);
}

// ------------------------------------------------------------ 联赛展台 (R-19)
// 指到哪个联赛: 地球仪飞过去锁定那个国家, 展台从地球仪那边发来这个联赛的 Big Time 卡 (一人一张, 按总评排;
// 不够 5 张用联赛里的头牌补)。看得见的几张都在动 (cards.js), 每 5 秒转下一张; 点两侧的转过去, 点正中的进球员页。
// 转: 鼠标点、键盘 ← → (焦点在正中那张上时)、手柄 L1 / R1。
let previewCid = null;
const showcaseCache = new Map();   // 联赛 ID -> Promise<[卡]>
let deck = null;                   // { cid, name, cards, at, el, box, timer, hover }
function previewLeague(btn) {
  pickerFly(btn);
  document.querySelectorAll("#comp-grid .comp.on").forEach((b) => b.classList.remove("on"));
  btn.classList.add("on");
  previewCid = Number(btn.dataset.cid);
  clearTimeout(previewLeague.t);   // 连着往下走时不每一格都发一手牌
  previewLeague.t = setTimeout(() => showcase(previewCid, btn.dataset.name), 160);
}

async function showcase(cid, name) {
  const box = $("#showcase");
  if (!box || (deck && deck.cid === cid && deck.box === box)) return;
  if (!showcaseCache.has(cid)) {
    showcaseCache.set(cid, api(`/api/showcase/${cid}`).then((r) => r.cards).catch(() => { showcaseCache.delete(cid); return []; }));
  }
  const token = (showcase.token = {});
  const cards = await showcaseCache.get(cid);
  if (showcase.token !== token || $("#showcase") !== box) return;   // 等的时候又指了别的 / 页面重画了
  dealDeck(box, cid, name, cards);
}

// 两侧的位置 (离正中几张): 横移 (卡宽的倍数)、下沉 px、缩放、旋转、亮度、透明度
const DECK_SLOTS = [[0, 0, 1, 0, 1, 1], [0.58, 14, 0.8, 6, 0.5, 1], [0.92, 34, 0.64, 11, 0.3, 1], [1.1, 50, 0.52, 15, 0.2, 0]];
function dealDeck(box, cid, name, cards) {
  if (deck) clearInterval(deck.timer);
  const old = box.querySelector(".sc-deck");
  if (old) {
    old.classList.add("out");
    setTimeout(() => old.remove(), 320);
  }
  const el = document.createElement("div");
  el.className = "sc-deck deal";
  el.innerHTML = cards.map((c, i) => gameCard({ pid: c.pid, card: c.vid || c.pid, name: c.name, roman: c.roman,
    team: c.club.id || null, still: c.vid ? img("card", c.vid) : null }, { live: "off", open: false, extra: ` data-i="${i}"` })).join("");
  box.prepend(el);
  const me = (deck = { cid, name, cards, at: 0, el, box, timer: 0, hover: false });
  layoutDeck();
  captionDeck();
  // 先摆在地球仪那边 (.deal), 下一帧撤掉, 按顺序一张张飞到自己的位置
  requestAnimationFrame(() => requestAnimationFrame(() => {
    el.classList.replace("deal", "dealing");
    setTimeout(() => el.classList.remove("dealing"), 900);
  }));
  el.addEventListener("click", (e) => {
    const card = e.target.closest(".gcard");
    if (!card || deck !== me) return;
    const i = Number(card.dataset.i);
    if (i === me.at) openPlayer(cards[i].pid, cards[i].club.id || null);
    else turnDeck(i - me.at, true);
  });
  el.addEventListener("keydown", (e) => {   // 焦点在正中那张上: ← → 转 (不让 pad.js 拿去移焦点)
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    e.stopPropagation();
    turnDeck(e.key === "ArrowLeft" ? -1 : 1);
  });
  box.onpointerenter = () => (me.hover = true);
  box.onpointerleave = () => (me.hover = false);
  me.timer = setInterval(() => {
    if (deck !== me || !el.isConnected) return clearInterval(me.timer);
    if (UI.reduced || me.hover || !document.hasFocus() || el.contains(document.activeElement)) return;
    turnDeck(1, false, true);
  }, 5200);
}

function layoutDeck() {
  const n = deck.cards.length;
  deck.el.querySelectorAll(".gcard").forEach((card, i) => {
    let k = i - deck.at;
    if (n >= 3) {                        // 三张以上转圈: 两侧对称
      k = ((k % n) + n) % n;
      if (k > n / 2) k -= n;
    }
    const a = Math.min(Math.abs(k), 3), sg = Math.sign(k);
    const [x, y, s, r, b, o] = DECK_SLOTS[a];
    for (const [p, v] of [["--x", sg * x], ["--y", y + "px"], ["--s", s], ["--r", sg * r + "deg"], ["--b", b], ["--o", o], ["--d", a], ["z-index", 10 - a]]) {
      card.style.setProperty(p, v);
    }
    card.dataset.live = a <= 2 ? "always" : "off";   // 看得见的都动, 转到看不见的位置就停
    if (k === 0) {
      card.tabIndex = 0;
      card.setAttribute("role", "button");
      card.setAttribute("aria-label", tf("sc-open", { n: dispPlayer(deck.cards[i]).main }));
    } else {
      card.tabIndex = -1;
      card.removeAttribute("role");
      card.removeAttribute("aria-label");
    }
    card.setAttribute("aria-hidden", k === 0 ? "false" : "true");
  });
}

function captionDeck() {
  const cap = deck.box.querySelector(".sc-cap");
  const c = deck.cards[deck.at];
  if (!c) {
    cap.innerHTML = `<div class="sc-kicker">${esc(deck.name)}</div><div class="sc-empty">${t("sc-empty")}</div>`;
    return;
  }
  const club = c.club.id ? `${emblem(c.club.id, "sm")}<span>${esc(lang === "zh" ? c.club.zh : c.club.latin)}</span>` : "";
  cap.innerHTML = `<div class="sc-kicker">${c.bigtime ? t("sc-bigtime") : t("sc-star")}<span class="sc-count">${deck.at + 1} / ${deck.cards.length}</span></div>
    <div class="sc-name">${esc(dispPlayer(c).main)}</div>
    <div class="sc-meta">${club}${c.pack ? `<span class="sc-pack">${esc(c.pack)}</span>` : ""}</div>`;
  const M = motion();
  if (M) M.from(cap.children, { opacity: 0, duration: 0.3, ease: "power3.out", clearProps: "opacity" });
}

function turnDeck(d, pointer = false, auto = false) {
  if (!deck || !deck.el.isConnected || deck.cards.length < 2) return UI.sound("edge");
  const n = deck.cards.length;
  const had = deck.el.contains(document.activeElement);
  deck.at = n >= 3 ? (((deck.at + d) % n) + n) % n : Math.max(0, Math.min(n - 1, deck.at + d));
  layoutDeck();
  captionDeck();
  if (!auto) UI.sound("move");
  if (had && !pointer) UI.focus(deck.el.querySelector(`.gcard[data-i="${deck.at}"]`), true);
}

// 一键开档的地球仪 (R-17): 平时慢慢转; 指到 / 焦点到哪个联赛, 镜头就飞过去锁定那个国家, 从上一个联赛拉一条航线过来
let picker = null;   // { globe, at: 当前锁定的 geo, pin }
function setupGlobe() {
  const cv = $(".comp-globe canvas");
  if (!cv || !window.Globe) return;
  const pin = $(".comp-globe .globe-pin");
  const me = { at: null, pin };
  me.globe = Globe.create(cv, { colors: globeColors(), reduced: UI.reduced, bare: true, onFrame: (g) => {
    if (!me.at) return;
    const q = g.project(me.at.lat, me.at.lon, 0.1);
    pin.style.transform = `translate(${q.x}px, ${q.y}px) translate(-50%, -100%)`;
    pin.classList.toggle("off", !q.visible);
  } });
  me.globe.set({ lat: 30, lon: 10, dist: 4.3, cy: 0.5 });   // 整个球都在框里
  me.globe.drift(5);
  picker = me;
}
function pickerFly(btn) {
  const me = picker;
  if (!me || btn.dataset.lat === undefined) return;
  const geo = { lat: Number(btn.dataset.lat), lon: Number(btn.dataset.lon), country: btn.dataset.country };
  if (me.at && me.at.country === geo.country) {   // 同一国的另一级联赛: 只换名字
    $("span", me.pin).textContent = btn.dataset.name;
    return;
  }
  const g = me.globe, from = me.at;
  me.at = geo;
  me.pin.classList.remove("on");   // 飞的路上不挂牌子, 到了再亮
  g.drift(0);
  g.clearLocks();
  g.clearArcs();
  if (from) g.arc(from, geo, 900);
  const far = from ? Globe.angle(from, geo) : 60;
  g.flyTo({ lat: geo.lat, lon: geo.lon, dist: 3.95 }, 900 + Math.min(far, 140) * 5, { hump: far > 45 ? 0.5 : 0.1 }).then(() => {
    if (me.at !== geo || picker !== me) return;   // 半路又指了别的
    g.lock(geo.lat, geo.lon, { radius: 7, ring: 3 });
    $("span", me.pin).textContent = btn.dataset.name;
    me.pin.classList.add("on");
  });
}

async function oneClickLeague(btn) {
  const cid = Number(btn.dataset.cid);
  const name = btn.dataset.name;
  btn.disabled = true;
  try {
    const { teams } = await api(`/api/competitions/${cid}/teams`);
    if ($("#comp-grid") === null) return;
    setup.selected.clear();
    for (const team of teams) setup.selected.set(team.id, team);
    setup.mine = null;
    setup.name = name;
    setup.cid = cid;                 // 次级联赛 (R-94): 英超 / 西甲 / 意甲 / 法甲用游戏里的次级联赛
    // 球队填好了, 翻到「自选球队」那一页选执教的队、开赛季 (以前是往下翻到页底)
    if (setupHost) renderTab(setupHost, "custom", 1);
  } catch (e) {
    const err = $("#comp-err");
    if (err) { err.textContent = `${t("comps-fail")}：${e.message}`; err.hidden = false; }
  } finally {
    if (btn.isConnected) btn.disabled = false;
  }
}

async function searchTeams() {
  const seq = (searchTeams.seq = (searchTeams.seq || 0) + 1);
  const { teams } = await api("/api/teams?q=" + encodeURIComponent(setup.query));
  if (seq !== searchTeams.seq || !$("#team-results")) return;   // 打字快时旧请求晚回来, 丢掉, 别盖住新结果; 换了标签也不画
  $("#team-results").innerHTML = teams.map((team) => `
    <div class="pick ${setup.selected.has(team.id) ? "sel" : ""}" data-id="${team.id}">
      ${emblem(team.id, "md")}
      <div class="grow"><div>${esc(dispTeam(team).main)}</div><div class="muted">${esc(dispTeam(team).sub)} · ${team.size} ${t("people")} · ${t("strength")} ${team.strength}</div></div>
      <button data-add="${team.id}">${setup.selected.has(team.id) ? t("remove") : t("add")}</button>
    </div>`).join("") || `<div class="empty">${t("not-found")}</div>`;
  $("#team-results").querySelectorAll("button[data-add]").forEach((b) =>
    b.addEventListener("click", () => {
      const team = teams.find((x) => x.id === Number(b.dataset.add));
      if (setup.selected.has(team.id)) setup.selected.delete(team.id);
      else setup.selected.set(team.id, team);
      if (!setup.selected.has(setup.mine)) setup.mine = null;
      searchTeams();
      renderSelected();
    }));
}

function renderSelected() {
  setBackdrop(setup.mine);   // 选了执教的球队, 背景就亮起它的队徽
  if (!$("#team-selected")) return;
  const had = $("#team-selected").contains(document.activeElement) ? focusKey(document.activeElement) : null;
  const list = [...setup.selected.values()].sort((a, b) => b.strength - a.strength);
  $("#sel-count").textContent = list.length;
  $("#team-selected").innerHTML = list.map((team, i) => `
    <div class="pick ${setup.mine === team.id ? "sel" : ""}">
      <button class="mine-toggle" data-mine="${team.id}" aria-pressed="${setup.mine === team.id}" title="${t("set-mine")}"${(setup.mine ? setup.mine === team.id : i === 0) ? " data-nav-default" : ""}>${setup.mine === team.id ? t("my-team") : t("coach")}</button>
      ${emblem(team.id, "md")}
      <div class="grow"><div>${esc(dispTeam(team).main)}</div><div class="muted">${t("strength")} ${team.strength}</div></div>
      <button class="quiet" data-del="${team.id}">${t("remove")}</button>
    </div>`).join("") || `<div class="empty">${t("from-left")}</div>`;
  $("#team-selected").querySelectorAll("button[data-mine]").forEach((b) =>
    b.addEventListener("click", () => { setup.mine = Number(b.dataset.mine); renderSelected(); }));
  $("#team-selected").querySelectorAll("button[data-del]").forEach((b) =>
    b.addEventListener("click", () => { setup.selected.delete(Number(b.dataset.del)); searchTeams(); renderSelected(); }));
  const n = list.length;
  const rounds = n < 2 ? 0 : (n % 2 ? n : n - 1) * 2;
  $("#start-hint").textContent = n < 2 ? t("need-2") : !setup.mine ? t("no-mine") : tf("rr-rounds", { n: rounds });
  $("#start").disabled = n < 2 || !setup.mine;
  UI.prepScrollers($("#team-selected").closest(".page-body"));
  // 手柄点了「执教」: 那一行重画了, 焦点放回同一个按钮 (不然掉到页面外, 下一下不知道去哪)
  const back = had && UI.mode !== "pointer" && ($(had, $("#team-selected")) || $("#start:not(:disabled)"));
  if (back) UI.focus(back, true);
}

// 开档的「球员卡」开关 (R-96): 照游戏 / 全员变体卡。说明放在按钮的 title 里 (开档页一屏装下, 不另占一行)
function cardsSeg() {
  return segHtml("setup-cards", [["0", t("setup-cards-base")], ["1", t("setup-cards-var")]], "0", t("setup-cards"),
    `title="${esc(t("setup-cards-note"))}"`);
}

async function startCareer() {
  try {
    state = await api("/api/career/new", {
      league_name: $("#league-name").value,
      teams: [...setup.selected.keys()],
      user_team: setup.mine,
      reborn_world: segVal("setup-lifemode") === "reborn",
      variants: segVal("setup-cards") === "1",          // 全员变体卡 (R-96)
      cup: segVal("setup-cup") !== "0",                 // 国内杯赛 (R-94)
      lower: segVal("setup-div2") === "1",              // 次级联赛 (R-94)
      league_cid: setup.cid ?? null,
    });
    setupMode = false;
    setup.name = null;
    render();
  } catch (e) {
    toast(t("start-failed") + e.message);
  }
}

// ------------------------------------------------------------ 主页: PS5 式中枢
// 上面一排图块 (栏目), 下面是选中栏目的详情, 背景是选中栏目的队徽光晕。
// 手柄 / 键盘: 左右换栏目 (L1 / R1 也行), 往下是详情里的按钮和列表, ✕ 打开完整页面, ○ 回来。
let hubKey = "next";      // 选中的栏目, 重画时保持
let hubEntered = false;   // 图块入场动画只在打开窗口时放一次

const formLetter = (x) => (x === "W" ? t("form-w") : x === "D" ? t("form-d") : t("form-l"));
const formHtml = (form) => `<span class="form">${form.map((x) => `<span class="${x}">${formLetter(x)}</span>`).join("")}</span>`;
const oppOf = (f) => (f.home === state.career.user_team ? f.away : f.home);
const myRow = () => state.table.find((r) => r.team === state.career.user_team);
const myLastFixture = () => {
  const lr = state.last_round;
  const mine = state.career.user_team;
  return (lr && lr.fixtures.find((f) => f.home === mine || f.away === mine)) || null;
};
// 页面背景: 和主页一样的队徽光晕。bg = 一支队, 或 [主队, 客队] (战报: 左右各一团)
const glowHtml = (bg) => {
  const ids = (Array.isArray(bg) ? bg : [bg]).filter((x) => x != null);
  if (!ids.length) return "";
  return `<div class="backdrop page-bd${ids.length > 1 ? " duo" : ""}" data-bg="${ids.join(",")}" aria-hidden="true">${ids.map((tid, i) =>
    `<div class="bd on side-${i}">${glowImg(bgSrc(tid))}<img class="mark" src="${bgSrc(tid)}" alt=""></div>`).join("")}</div>`;
};
// 背景队徽光晕 (.bd .glow) 先糊好再显示 (R-128): 原来是 CSS blur(72px) 盖在大半屏上, 页面切换时每一帧显卡都要重新模糊一遍,
// 高分屏 + 164Hz 掉帧。现在载入后在 160px 的小画布上模糊一次 (糊到这个程度, 小图放大和原图模糊看不出差别), 换回这张 img 的 src。
// R-129: 模糊半径按盒子大小算 (盒子 × 0.0952: 84vh 的盒子在 900 高的窗口里正好 72px), 糊好的图就和盒子多大无关,
// 每个队只糊一次 (glowBaked), 之后的页面一出来就是糊好的 (glowImg), 不会在页面滑进来的半路才换图。
// 盒子四边各放出 3 倍半径 (原来模糊会溢出盒子), CSS 的 .baked 按 --gs 放大、去掉 filter
const GLOW_B = 0.0952, GLOW_M = 3 * GLOW_B, GLOW_PX = 160;
const glowBaked = new Map();                     // 队徽图的地址 -> 糊好的 data URL
const glowImg = (src) => (glowBaked.has(src) ? `<img class="glow baked" src="${glowBaked.get(src)}" alt="">` : `<img class="glow" src="${src}" alt="">`);
function bakeGlow(im) {
  if (im.classList.contains("baked") || !im.naturalWidth) return;
  const key = im.getAttribute("src");
  let url = glowBaked.get(key);
  if (!url) {
    try {
      const u = GLOW_PX / (1 + 2 * GLOW_M);         // 盒子边长在画布上是多少像素
      const fit = Math.min(1 / im.naturalWidth, 1 / im.naturalHeight), dw = im.naturalWidth * fit * u, dh = im.naturalHeight * fit * u;
      const c = document.createElement("canvas");
      c.width = c.height = GLOW_PX;
      const ctx = c.getContext("2d");
      ctx.filter = `blur(${(GLOW_B * u).toFixed(2)}px) saturate(1.7)`;
      ctx.drawImage(im, GLOW_M * u + (u - dw) / 2, GLOW_M * u + (u - dh) / 2, dw, dh);
      url = c.toDataURL();                      // 先出图, 出不来就什么都不改 (照旧 CSS 模糊)
    } catch (err) {
      return;
    }
    glowBaked.set(key, url);
  }
  im.classList.add("baked");
  im.src = url;
}
document.addEventListener("load", (e) => {
  const im = e.target;
  if (im instanceof HTMLImageElement && im.classList.contains("glow") && im.closest(".bd")) bakeGlow(im);
}, true);
// 换标签时换背景 (数据榜换到助攻榜 -> 助攻王的队): 新的一层淡入盖上去, 旧的等它盖满再拿掉
function swapGlow(root, bg) {
  const old = root && root.querySelector(".page-bd:not(.leaving)");
  const html = glowHtml(bg);
  if (!old || !html) return;
  const ids = (Array.isArray(bg) ? bg : [bg]).filter((x) => x != null).join(",");
  if (old.dataset.bg === ids) return;
  old.classList.add("leaving");
  old.insertAdjacentHTML("afterend", html);
  const M = motion();
  if (M) M.from(old.nextElementSibling.querySelectorAll(".bd"), { opacity: 0, duration: 0.7, ease: "power3.out", clearProps: "opacity" });
  setTimeout(() => old.remove(), 750);
}
// 页头: 宋体大标题压在最上面, 下面一行粉色的出处 (哪个队 / 哪一季), 再下面是说明。
// R-69 起出处放到标题下面 (以前在标题上方当小眉标, 标题被压下去一行)
const pageHead = (title, kicker = "", meta = "") => `<header class="page-head">
  <h1 class="page-title">${title}</h1>${kicker ? `<div class="page-ctx">${kicker}</div>` : ""}${meta ? `<div class="hero-meta">${meta}</div>` : ""}</header>`;

// ------------------------------------------------------------ 一屏一页 (R-20)
// 页面自己不滚, 像主机游戏的菜单一样一屏装下: 页头固定, 下面的 .page-body 占满剩下的高度,
// 长列表装进 .scroller 只在自己的面板里滚 (焦点走到哪滚到哪, LT / RT 翻一屏, Home / End 到头到尾)。
// 内容多的页面分成几个标签 (tabs), L1 / R1 (LB / RB, 键盘 Q / E) 或点标签换。
const pageBody = (inner, cls = "") => `<div class="page-body${cls ? " " + cls : ""}">${inner}</div>`;
const scroller = (inner, cls = "") => `<div class="scroller${cls ? " " + cls : ""}">${inner}</div>`;
// 一块占满剩余高度的面板: 标题固定在上面, 内容在下面滚
const fillPanel = (inner, head = "", cls = "") => `<section class="panel fill${cls ? " " + cls : ""}">${head}${scroller(inner)}</section>`;
// 把一行滚到它所在列表的正中 (只动那个列表; scrollIntoView 会连 overflow:hidden 的外层一起滚, 页面会错位)
function centerIn(el) {
  const sc = el && el.closest(".scroller");
  if (!sc) return;
  const a = el.getBoundingClientRect(), b = sc.getBoundingClientRect();
  sc.scrollTop += (a.top - b.top - (b.height - a.height) / 2) / zk();
}
// 积分榜这类: 一打开就把我的那一行摆到中间 (退回来时按原来的滚动位置, 不再挪)
const centerMine = (root, restored) => { if (!restored) centerIn(root.querySelector("tr.mine, .row.mine")); };
// 页面里每个列表滚到哪了: 进下一层前记下, 退回来照原样摆
const scrollState = (root) => [...root.querySelectorAll(".scroller")].map((s) => s.scrollTop);
function restoreScrolls(root, list) {
  root.querySelectorAll(".scroller").forEach((s, i) => { if (list && list[i] != null) s.scrollTop = list[i]; });
}

// 标签。host = { root: 页面根元素, tabs: [{ k, label, html() -> 字符串或 Promise, after(pane, restored) }], ui: { tab } }
// 弹页的 host 就是 currentView; 开档页 (画在 #app 里) 是 setupHost。只有一页时不画标签条
function tabsHtml(tabs, on) {
  if (tabs.length < 2) return "";
  return `<div class="tabs-bar"><kbd class="tab-key" data-side="l" aria-hidden="true" hidden></kbd>
    <nav class="tabs" role="tablist" data-nav-group="tabs">${tabs.map((x) => `<button class="tab${x.k === on ? " on" : ""}" role="tab" aria-selected="${x.k === on}" data-tab="${esc(x.k)}" data-nav-skip>${x.label}</button>`).join("")}</nav>
    <kbd class="tab-key" data-side="r" aria-hidden="true" hidden></kbd></div>`;
}
// 标签条两头的按键提示: 手柄 L1 / R1 (Xbox LB / RB), 键盘 Q / E; 用鼠标时不显示
function syncTabKeys() {
  const tac = !!tacHost();   // 战术页换标签是 LT / RT (R-145)
  const g = UI.mode === "pad" && UI.padKind ? (UI.padKind === "ps" ? (tac ? ["L2", "R2"] : ["L1", "R1"]) : tac ? ["LT", "RT"] : ["LB", "RB"])
    : UI.mode === "key" ? (tac ? ["PgUp", "PgDn"] : ["Q", "E"]) : null;
  document.querySelectorAll(".tab-key").forEach((k) => {
    k.textContent = g ? g[k.dataset.side === "l" ? 0 : 1] : "";
    k.hidden = !g;   // R-81: 战术页里 LB / RB 也是换标签 (以前首发标签里是跳栏, 标签条一换到更衣室就变样)
  });
}
function tabHost() {
  if (confirmDone || kick || cer) return null;
  if (!$("#modal").hidden) return currentView && currentView.tabs && currentView.tabs.length > 1 ? currentView : null;
  return setupHost && setupHost.root.isConnected && setupHost.tabs.length > 1 ? setupHost : null;
}
// 自己滚的条 (滚动条藏着), 哪头还有东西那头就淡出: 标签条、主页图块横着 (more-l / more-r), 主页左栏竖着 (more-t / more-b), R-70。
// 每个元素只挂一次滚动监听; 窗口大小变了统一重算
function edgeFade(el, axis = "x") {
  if (!el) return;
  if (!el.edgeFade) {
    el.edgeFade = axis === "x"
      ? () => { el.classList.toggle("more-l", el.scrollLeft > 2); el.classList.toggle("more-r", el.scrollLeft + el.clientWidth < el.scrollWidth - 2); }
      : () => { el.classList.toggle("more-t", el.scrollTop > 2); el.classList.toggle("more-b", el.scrollTop + el.clientHeight < el.scrollHeight - 12); };   // 竖着留 12px: 最后一段的下边距不算「还有字」
    el.dataset.fade = axis;
    el.addEventListener("scroll", el.edgeFade, { passive: true });
  }
  el.edgeFade();
}
addEventListener("resize", () => document.querySelectorAll("[data-fade]").forEach((el) => el.edgeFade && el.edgeFade()));
// 画某个标签: 标签条跟着亮、内容从换的方向滑进来 (dir: 1 从右, -1 从左, 0 不动)。
// restore = 退回来 / 原地重画时的 { scrolls, focus }: 滚动和焦点照原样
async function renderTab(host, k, dir = 0, restore = null) {
  const tab = host.tabs.find((x) => x.k === k) || host.tabs[0];
  host.ui.tab = tab.k;
  const body = host.root.querySelector(".page-body");
  const bar = host.root.querySelector(".tabs");
  if (!body) return;
  if (bar) {
    bar.querySelectorAll(".tab").forEach((b) => {
      const on = b.dataset.tab === tab.k;
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", on);
    });
    const btn = bar.querySelector(".tab.on");
    if (btn) {   // 标签多 (15 个联赛) 时标签条自己横着滚, 当前的那个一直看得见
      const a = btn.getBoundingClientRect(), b = bar.getBoundingClientRect();
      const k = zk(), m = 56 * k;
      if (a.left < b.left + m) bar.scrollBy({ left: (a.left - b.left - m) / k, behavior: UI.reduced ? "auto" : "smooth" });
      else if (a.right > b.right - m) bar.scrollBy({ left: (a.right - b.right + m) / k, behavior: UI.reduced ? "auto" : "smooth" });
    }
    edgeFade(bar);   // 哪边还藏着标签, 那边就淡出
  }
  const onBar = !!bar && bar.contains(document.activeElement);
  const token = (host.token = {});
  const pane = document.createElement("div");
  pane.className = "pane";
  pane.setAttribute("role", "tabpanel");
  body.replaceChildren(pane);
  const M = dir && motion();
  if (M) M.from(pane, { x: dir > 0 ? 36 : -36, opacity: 0, duration: 0.3, ease: "power3.out", clearProps: "transform,opacity" });
  let html = tab.html();
  if (html && typeof html.then === "function") {
    pane.innerHTML = `<div class="loading">${t("loading")}</div>`;
    try {
      html = await html;
    } catch (e) {
      html = `<section class="panel"><div class="error">${esc(e.message)}</div></section>`;
    }
    if (host.token !== token || !pane.isConnected) return;   // 等的时候又换了标签 / 页面换了
  }
  pane.innerHTML = html;
  enterFx(pane);
  if (tab.after) tab.after(pane, !!restore);
  UI.prepScrollers(pane);
  if (restore && restore.scrolls) restoreScrolls(pane, restore.scrolls);
  renderHints();
  if (UI.mode === "pointer" || onBar) return;
  const el = restore && restore.focus && $(restore.focus, host.root);
  if (el && !el.matches("[data-nav-skip]")) return UI.focus(el, true);
  UI.focusDefault(pane);
  // 这一页没有能点的 (球员概览、档案): 焦点停在当前标签上, 左右直接翻页, 不会掉到页面外面
  const tabBtn = bar && bar.querySelector(".tab.on");
  if (tabBtn && !pane.contains(document.activeElement)) UI.focus(tabBtn, true);
}
// L1 / R1: 往左 / 右一个标签, 到头轻轻顶一下 (不绕回, 和主页图块一样)
function stepTab(host, d) {
  const i = host.tabs.findIndex((x) => x.k === host.ui.tab);
  const next = host.tabs[i + d];
  if (!next) return UI.sound("edge");
  UI.sound("move");
  const bar = host.root.querySelector(".tabs");
  const onBar = !!bar && bar.contains(document.activeElement);
  renderTab(host, next.k, d);
  if (onBar && UI.mode !== "pointer") UI.focus($(`.tab[data-tab="${CSS.escape(next.k)}"]`, bar), true);
}
// 焦点 (或鼠标点) 到了哪个标签就换到哪个: 手柄停在标签条上左右走就是翻页
function selectTabEl(el) {
  const host = tabHost();
  if (!host || !host.root.contains(el) || el.dataset.tab === host.ui.tab) return;
  const i = host.tabs.findIndex((x) => x.k === host.ui.tab), j = host.tabs.findIndex((x) => x.k === el.dataset.tab);
  if (j >= 0) renderTab(host, el.dataset.tab, Math.sign(j - i));
}

// 左右两栏 (像主机的设置页): 左边一列条目, 右边是选中那条的内容。
// 手柄在左边上下走右边跟着换; ✕ / → 进右边, ← 回到左边选中的那条。鼠标点左边的条目换。
// items: [{ label, sub, badge }] (都是 HTML); 选中的是第几个记在 ui[key] 里, 退回这页时还是它
function mdHtml(items, sel, head = "") {
  return `<div class="split" data-nav-sides>
    <section class="panel fill md-side">${head}${scroller(`<div class="md-list" data-nav-group="md">${items.map((x, i) => `<button class="md-item${i === sel ? " on" : ""}" data-md="${i}"${i === sel ? " data-nav-default" : ""}>
      <span class="md-text"><span class="md-main">${x.label}</span>${x.sub ? `<span class="md-sub">${x.sub}</span>` : ""}</span>${x.badge || ""}</button>`).join("")}</div>`)}</section>
    <section class="panel fill md-detail"></section></div>`;
}
function bindMd(pane, ui, key, count, detail, restored, def = 0) {
  const list = pane.querySelector(".md-list"), box = pane.querySelector(".md-detail");
  if (!list || !box || !count) return;
  const pick = (i) => {
    if (box.dataset.i === String(i)) return;
    ui[key] = i;
    list.querySelectorAll(".md-item").forEach((b) => {
      const on = b.dataset.md === String(i);
      b.classList.toggle("on", on);
      b.toggleAttribute("data-nav-default", on);
    });
    box.dataset.i = i;
    box.innerHTML = detail(i);
    const M = motion();
    if (M) M.from(box.children, { opacity: 0, duration: 0.22, ease: "power3.out", clearProps: "opacity" });
    UI.prepScrollers(box);
  };
  pick(Math.min(ui[key] ?? def, count - 1));
  list.addEventListener("focusin", (e) => { const b = e.target.closest(".md-item"); if (b) pick(Number(b.dataset.md)); });
  list.addEventListener("click", (e) => {
    const b = e.target.closest(".md-item");
    if (!b) return;
    pick(Number(b.dataset.md));
    if (UI.mode !== "pointer") UI.focusDefault(box);
  });
  if (!restored) centerIn(list.querySelector(".md-item.on"));
}
// 我那一场的比分 + 胜平负 (左栏条目右边的小标)
function myResultBadge(fixtures) {
  const mine = state.career.user_team;
  const f = fixtures.find((x) => x.home === mine || x.away === mine);
  if (!f || !f.result) return "";
  const home = f.home === mine;
  const my = home ? f.result.home_goals : f.result.away_goals, op = home ? f.result.away_goals : f.result.home_goals;
  return `<span class="md-res"><span class="n">${my}–${op}</span>${formHtml([my > op ? "W" : my < op ? "L" : "D"])}</span>`;
}
const leagueKicker = () => (isWorld() ? `${compBadge("L" + state.career.league, "xs")}${esc(leagueName(state.career.league))} · ${esc(state.career.season_label)}`
  : `${esc(state.career.league_name)} · ${tf("season", { n: state.career.season })}`);

// ------------------------------------------------------------ 真实日历生涯 (R-18) 的名字和日期
const isWorld = () => !!(state && state.career && state.career.mode === "world");
const leagueName = (cid) => {
  const l = state && state.world && state.world.leagues[String(cid)];
  return l ? (lang === "zh" ? l.zh : l.en) : String(cid);
};
const EURO = ["UCL", "UEL"];                       // 欧冠、欧联 (R-50) 共用一个页面
const euroKey = (cid) => (cid === "UEL" ? "uel" : "ucl");
// 国家队赛事 (R-71): N-NL2026 / N-EQ2028 / N-WQ2030 / N-WQ2030-AFC / N-ICP2030 / N-EURO2028 / N-WC2030
const INTL_RE = /^N-(NL|EQ|WQ|ICP|EURO|WC)(\d{4})(?:-([A-Z]+))?$/;
function intlName(cid, short = false) {
  const m = INTL_RE.exec(cid || "");
  if (!m) return cid;
  const [, k, y, conf] = m;
  const p = short ? "ics-" : "ic-";
  if (k === "NL") return short ? t("ics-NL") : tf("ic-NL", { y: `${y}/${String((+y + 1) % 100).padStart(2, "0")}` });
  if (k === "EQ") return short ? t("ics-EQ") : tf("ic-EQ", { y });
  if (k === "WQ") return tf(p + "WQ", { y, c: t("conf-" + (conf || "UEFA")) });
  if (k === "ICP") return short ? t("ics-ICP") : tf("ic-ICP", { y });
  return tf("ev-tournament", { y, c: t("comp-" + k) });
}
function compName(comp) {
  if (!comp) return "";
  if (comp.startsWith("N-")) return intlName(comp);
  const cy = CONT_YEAR_RE.exec(comp);
  if (cy) return tf("comp-cont-year", { c: t("comp-" + cy[1]), y: cy[2] });     // 洲际杯赛照年份的一届: 2027 解放者杯
  if (comp[0] === "L") return leagueName(comp.slice(1));
  if (comp === "PO343") return t("comp-PO343");
  if (comp === "CC") return tf("comp-CC", { l: state.career.league_name });     // 自选联赛 (R-94)
  if (comp === "CPO") return t("comp-CPO");
  if (comp.startsWith("PO")) return tf("comp-PO", { l: leagueName(comp.slice(2)) });
  return t("comp-" + comp);
}
function stageName(f) {
  const st = f.stage || "";
  if (f.comp && f.comp.startsWith("N-")) {
    const nm = t("nst-" + st);
    return f.round && !f.tie ? `${nm} · ${tf("round-tag", { n: f.round })}` : nm;
  }
  if (f.comp && f.comp[0] === "L") return tf("round-tag", { n: f.round });
  if (st.startsWith("MD")) return tf("st-MD", { n: st.slice(2) });
  if (/^G\d$/.test(st)) return tf("st-G", { n: st.slice(1) });
  return t("st-" + st);
}
const fxLabel = (f) => (f.comp ? `${compName(f.comp)} · ${stageName(f)}${f.leg ? ` · ${t("leg-" + f.leg)}` : ""}` : tf("round-tag", { n: f.round }));
// 格式器按语言缓存: toLocaleDateString 每次都新建一个, 新闻页几百行时光它就十几毫秒
const dateFmts = new Map();
function fmtDate(iso, withDay = true) {
  if (!iso) return "";
  const loc = NAME_LANGS[lang].locale, key = loc + (withDay ? "|d" : "");
  let f = dateFmts.get(key);
  if (!f) dateFmts.set(key, f = new Intl.DateTimeFormat(loc, withDay ? { month: "short", day: "numeric", weekday: "short" } : { month: "short", day: "numeric" }));
  return f.format(new Date(iso + "T12:00:00"));
}
// 淘汰赛那一行下面的小字: 首回合比分 / 总比分 / 加时 / 点球 / 中立场地 / 改期
function tieNote(f) {
  const bits = [];
  if (f.first_leg && !f.result) bits.push(tf("first-leg", { a: f.first_leg[1], b: f.first_leg[0] }));
  if (f.et) bits.push(tf("et", { a: f.et[0], b: f.et[1] }));
  if (f.pens) bits.push(tf("pens", { a: f.pens[0], b: f.pens[1] }));
  if (f.leg === 2 && f.agg && f.result) bits.push(tf("agg", { a: f.agg[0], b: f.agg[1] }));
  if (f.tie_winner && f.result && (f.leg === 2 || !f.leg)) bits.push(tf("through", { t: esc(teamName(f.tie_winner)) }));
  if (f.neutral) bits.push(t("neutral"));
  if (f.postponed) bits.push(t("postponed"));
  return bits.join(" · ");
}
const tileEmb = (tid) => `<img class="t-emb" src="${img("emblem", tid)}" onerror="this.classList.add('missing')" alt="">`;
const tileFace = (p) => `<img class="t-face" src="${img("face", p.pid)}" ${faceErr(p.team)} alt="">`;

// ---- 数变了就滚过去 (R-28): 图块上的数 (名次、信任度、账上的钱、未读新闻、欧冠名次) 记住上次给人看到的值,
// 主页露出来时从旧值滚到新值, 角上冒一个「+2」「▲3」说明变了多少。结算时主页是在战报后面重画的, 那时不播 (holdCounts),
// 等战报 / 典礼关了、主页露出来再播。
const lastCounts = new Map();
let holdCounts = false;
const COUNT_FMT = { i: (v) => String(Math.round(v)), money: (v) => money(v) };
// low: 越小越好 (名次): 变小是「升」
const countNum = (key, v, fmt = "i", cls = "t-num", low = false) =>
  `<span class="${cls}" data-count="${key}" data-v="${v}" data-fmt="${fmt}"${low ? " data-low" : ""}>${COUNT_FMT[fmt](v)}</span>`;
function playCounts() {
  if (holdCounts || !$("#modal").hidden || cer || kick) return;
  let moved = false;
  document.querySelectorAll("#app [data-count]").forEach((el) => {
    const k = el.dataset.count, v = Number(el.dataset.v), fmt = COUNT_FMT[el.dataset.fmt] || COUNT_FMT.i;
    const was = lastCounts.get(k);
    lastCounts.set(k, v);
    if (was === undefined || fmt(was) === fmt(v) || !motion()) return;
    moved = true;
    const low = el.hasAttribute("data-low"), d = v - was;
    el.textContent = fmt(was);
    const o = { v: was };
    gsap.to(o, { v, duration: 0.9, ease: "power2.out", onUpdate: () => { el.textContent = fmt(o.v); } });
    const host = el.closest(".tile-face");
    if (!host) return;
    const chip = document.createElement("span");
    chip.className = "count-delta " + ((low ? d < 0 : d > 0) ? "up" : "down");
    chip.textContent = low ? `${d < 0 ? "▲" : "▼"}${Math.abs(d)}` : `${d > 0 ? "+" : "−"}${el.dataset.fmt === "money" ? money(Math.abs(d)) : Math.round(Math.abs(d))}`;
    host.append(chip);
    gsap.to(chip, { keyframes: { "0%": { opacity: 0, y: 8, scale: 0.8 }, "12%": { opacity: 1, y: 0, scale: 1 }, "75%": { opacity: 1 }, "100%": { opacity: 0, y: -6 } },
      duration: 2.8, ease: "none", onComplete: () => chip.remove() });
  });
  if (moved) UI.sound("tick");
}
// 积分榜的升降 (比上一轮): 三角 + 名次数, 不只靠颜色
const moveHtml = (m) => (!m ? "" : `<span class="mv ${m > 0 ? "up" : "down"}" title="${esc(tf(m > 0 ? "mv-up" : "mv-down", { n: Math.abs(m) }))}"><i></i>${Math.abs(m)}</span>`);

// 每个栏目: k 键, cap 图块下的名字, tile 图块画面, hero 详情, open 打开完整页面, bg 背景用哪支队的队徽
function hubSections() {
  const c = state.career;
  const mine = c.user_team;
  const out = [];
  if (c.finished || state.next) {
    out.push({ k: "next", cap: c.finished ? t("season-over") : t("tile-next"),
      tile: () => tileEmb(c.finished ? state.table[0].team : oppOf(state.next)), hero: heroNext,
      open: () => (c.finished ? openStandings() : openTeam(oppOf(state.next))),
      bg: () => (c.finished ? state.table[0].team : oppOf(state.next)) });
  }
  // 「赛果」图块并进「积分榜」(R-136): 积分榜的详情里按 X 赛果弹出来
  out.push({ k: "table", cap: t("standings"), tile: tileTable, hero: heroTable, open: () => openStandings(), bg: () => leagueBg() ?? state.table[0].team });
  if (state.market) {   // 转会和合同 (R-25)
    out.push({ k: "market", cap: t("tile-market"), hero: heroMarket, open: () => openMarket(), bg: () => mine,
      live: !!state.market.window,
      tile: () => `${countNum("cash", state.market.cash, "money", "t-money")}<span class="t-sub${state.market.window ? " live" : ""}">${esc(state.market.window ? windowLeft(state.market.window) : t("mk-closed"))}</span>` });
  }
  if (isWorld()) out.push(...worldSections());
  else out.push(...customSections());
  // 射手榜、助攻榜合成一个图块 (R-137): 右边射手榜的领奖台, 按 X 助攻榜盖上来
  const lead = (state.scorers || [])[0] || (state.assisters || [])[0];
  if (lead) {
    out.push({ k: "boards", cap: t("tile-boards"), tile: () => tileFace(lead), hero: heroBoards,
      open: () => openBoard(boardsField()), bg: () => lead.team });
  }
  if (state.honors) {   // 荣誉和历史 (R-27): 年度最佳候选的领跑者 (还没有就放上季的年度最佳)
    const hn = state.honors, face0 = hn.race[0] || (hn.last && hn.last.poty);
    out.push({ k: "honors", cap: t("tile-honors"), hero: heroHonors, open: () => openHonors(), bg: () => (face0 ? face0.team : mine),
      tile: () => (face0 ? tileFace(face0) : `<span class="t-word">${esc(t("tile-honors"))}</span>`) });
  }
  // 本队: 新赛季还没人出场也要有 (以前踢第一场之前这个图块不见了)
  // 「本队」图块去掉了 (R-135): 左上角的队徽、「下一场」对阵里的队徽都进球队页 (号码、年龄、身价、体能、出场进球助攻评分都在)
  if (state.training) {   // 成长 (R-23): 训练中心
    out.push({ k: "training", cap: t("tile-training"), hero: heroTraining, open: () => openTraining(), bg: () => mine,
      tile: () => `<span class="t-num">${state.training.used}<i>/</i>${state.training.slots}</span><span class="t-sub">${esc(t("tr-in"))}</span>` });
  }
  // 角标 (R-57): 要你处理的事在图块右上角写个数 (给你球员的报价、请你执教的球队、青训营等你挑的孩子)
  const todo = state.todo || {};
  const badge = { market: todo.bids, board: todo.offers, training: todo.academy };
  for (const x of out) if (badge[x.k]) x.badge = badge[x.k];
  // 按常用程度排 (R-57): 一屏看得见 8 个, 天天用的放前面; 没列到的排在最后, 保持原来的先后
  const order = HUB_ORDER.reduce((m, k, i) => m.set(k, i), new Map());
  // 手机版 M3 只开主页和积分榜两个图块; 转会、训练、荣誉、射手榜等到 M4 再放开 (加进下面的集合即可)
  return out.filter((x) => M3_TILES.has(x.k)).map((x, i) => [x, order.has(x.k) ? order.get(x.k) : 100 + i]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
}
const M3_TILES = new Set(["next", "table"]);
const HUB_ORDER = ["next", "market", "training", "table", "ucl", "uel", "cups",
  "boards", "honors", "leagues", "national"];

// 真实日历生涯的图块: 欧冠 / 杯赛 (你在踢的) / 各国联赛 / 国家队 (赛历并进积分榜, R-144)
function worldSections() {
  const c = state.career, mine = c.user_team;
  const out = [];
  for (const cid of EURO) {
    const u = c.comps.find((x) => x.comp === cid);
    if (!u) continue;
    const k = euroKey(cid);
    out.push({ k, cap: t("tile-" + k), bg: () => mine, open: () => openEuro(cid), hero: () => heroEuro(cid),
      // 欧冠 / 欧联: 游戏里没有标志 (没授权), 用维基的 (R-140), 取不到画缩写方块; 名次 / 阶段写在下面。
      // 欧冠的标志本身是圆角方块, 铺满整块图块 (R-145), 名次在详情大标题里; 欧联的是竖的, 照旧
      tile: () => (cid === "UCL" ? compBadge(cid, "on-tile tile-full") : `${compBadge(cid, "on-tile")}<span class="t-sub">${u.position && u.stage === "league" && state.last_round ? `${u.position} / 36`
        : esc(u.stage && u.stage !== "league" && u.stage !== "done" ? t("st-" + u.stage) : t("ucl-league"))}</span>`) });
  }
  const cups = c.comps.filter((x) => x.comp[0] !== "L" && !EURO.includes(x.comp));
  if (cups.length) {
    const live = cups.find((x) => x.alive) || cups[0];
    out.push({ k: "cups", cap: t("tile-cups"), bg: () => mine, open: () => openCups(live.comp), hero: () => heroCups(cups),
      tile: () => `${compBadge(live.comp, "on-tile")}<span class="t-sub">${live.stage ? esc(t("st-" + live.stage)) : ""}</span>` });
  }
  out.push({ k: "leagues", cap: t("tile-leagues"), bg: () => state.table[0].team, open: () => openLeagues(), hero: heroLeagues,
    tile: () => `<span class="t-num">15</span><span class="t-sub">${esc(t("tile-leagues"))}</span>` });
  out.push({ k: "national", cap: t("tile-national"), bg: () => mine, open: () => openNational(), hero: heroNational,
    tile: () => { const k = Math.floor((c.season - 1) / 2), code = `N-${k % 2 ? "WC" : "EURO"}${2028 + 2 * k}`;
      return compLogoId(code) != null ? `${compBadge(code, "on-tile")}<span class="t-sub">${2028 + 2 * k}</span>`
        : `<span class="t-num">${2028 + 2 * k}</span><span class="t-sub">${esc(t(k % 2 ? "comp-WC" : "comp-EURO"))}</span>`; } });
  return out;
}
// 自选联赛的图块 (R-94): 杯赛 (有杯赛 / 你进了附加赛)、各级联赛 (有次级联赛)
function customSections() {
  const c = state.career, mine = c.user_team, out = [];
  const cups = c.comps || [];
  if (cups.length) {
    const live = cups.find((x) => x.alive) || cups[0];
    out.push({ k: "cups", cap: t("tile-cups"), bg: () => mine, open: () => openCups(live.comp), hero: () => heroCups(cups),
      tile: () => `<span class="t-word">${esc(compName(live.comp))}</span><span class="t-sub">${live.stage ? esc(t("st-" + live.stage)) : ""}</span>` });
  }
  if (state.world && state.world.leagues) {
    out.push({ k: "leagues", cap: leaguesTitle(), bg: () => state.table[0].team, open: () => openLeagues(c.div), hero: heroLeagues,
      tile: () => `<span class="t-num">${Object.keys(state.world.leagues).length}</span><span class="t-sub">${esc(leaguesTitle())}</span>` });
  }
  return out;
}
// 主页详情 (R-20): 左边一栏字和按钮 (.hero-info), 右边一块预览面板 (.hero-side) 占满剩下的高度, 内容多就在面板里滚。
// 整个主页一屏装下, 不再往下翻
// 左上角队徽的简要窗口 (R-136): 手柄 / 键盘停上去 (或鼠标指着) 就弹出, 移开就收起 —— 下一场的首发 (位置、名字、总评、体能),
// 再吃一张黄牌就停赛的人 (按赛事, 黄牌各算各的)。按 A / 点击照旧进球队页
function hubPop() {
  const tc = state.next && state.next.tactics;
  const xi = (tc && !tc.nation && tc.xi) || [];
  const yw = state.yellow_watch || [];
  if (!xi.length && !yw.length) return "";
  const li = xi.map((p) => `<li><i class="hp-pos">${esc(posL(p.code || p.position))}</i><b class="hp-nm">${esc(dispPlayer(p).main)}</b>`
    + `<i class="hp-ovr">${p.overall ?? ""}</i><i class="hp-cond${(p.cond ?? 100) < 70 ? " low" : ""}">${p.cond != null ? Math.round(p.cond) : ""}</i></li>`).join("");
  const warn = yw.map((x) => `<li><b class="hp-nm">${esc(dispPlayer(x).main)}</b><i class="hp-comp">${esc(x.comp === "L" ? t("hp-league") : compName(x.comp))}</i>`
    + `<i class="hp-yc">${esc(tf("hp-yc", { n: x.yellows }))}</i></li>`).join("");
  return `<div class="hub-pop" role="tooltip">${xi.length ? `<div class="hp-h">${t("hp-xi")}<i>${esc(tc.formation)}</i><i class="hp-th">${t("th-ovr")}</i><i class="hp-th">${t("hp-cond")}</i></div><ul class="hp-list">${li}</ul>` : ""}`
    + `${yw.length ? `<div class="hp-h warn">${t("hp-yellow")}</div><ul class="hp-list warn">${warn}</ul>` : ""}</div>`;
}
const heroInfo = (inner, wide = false) => `<div class="hero-info${wide ? " wide" : ""}">${inner}</div>`;
const heroSide = (inner) => `<div class="hero-side">${inner}</div>`;
// 主页详情右边的两层 (R-137): base 平时看, alt 按 X (或点按钮) 从右边盖上来; 只有一层就不做弹出。按钮放在左边的按钮那一排
const sideFlip = (key, base, alt, off, on) => (base && alt ? heroSide(flipHtml(key, base, alt, off, on)) : base || alt ? heroSide(base || alt) : "");
const sideBtn = (key, base, alt, off, on) => (base && alt ? flipBtn(key, off, on) : "");
// 一层: 标题 + 自己滚的面板
const xPanel = (head, body, cls = "") => `<h2 class="panel-head flip-head">${head}</h2><div class="hero-panel scroller${cls ? " " + cls : ""}">${body}</div>`;
const xEmpty = (key) => `<div class="empty">${t(key)}</div>`;

// 射手榜 / 助攻榜的一层 (R-137): 领奖台三张动态卡 + 第 4–8 名; 主页「射手 / 助攻」和欧冠 / 欧联都用它。
// 盖住的那层卡不动 (live = off), flipSet 换层时跟着换
const boardPanel = (rows, field, live = "always") => `<h2 class="panel-head flip-head">${t(field === "goals" ? "scorers" : "assisters")}</h2>`
  + `<div class="board-hero">${podiumHtml(rows, field, live)}${rows.length > 3 ? `<div class="hero-panel scroller">${scorersTable(rows.slice(3, 8), field, true, 3)}</div>` : ""}</div>`;
function boardSide(key, scorers, assisters) {
  if (!scorers.length || !assisters.length) return heroSide(scorers.length ? boardPanel(scorers, "goals") : boardPanel(assisters, "assists"));
  const o = flipOpen.has(key);
  return heroSide(flipHtml(key, boardPanel(scorers, "goals", o ? "off" : "always"), boardPanel(assisters, "assists", o ? "always" : "off"), t("assisters"), t("scorers")));
}
const boardBtn = (key, scorers, assisters) => (scorers.length && assisters.length ? flipBtn(key, t("assisters"), t("scorers")) : "");
// 「完整榜单」打开的是现在看的那个标签
const boardsField = () => (flipOpen.has("hub-boards") || !(state.scorers || []).length ? "assists" : "goals");
function heroBoards() {
  const sc = state.scorers || [], as = state.assisters || [];
  const king = (p, field) => tf(field === "goals" ? "king-goals" : "king-assists", { n: esc(dispPlayer(p).main), g: p[field] });
  return heroInfo(`<div class="hero-kicker">${t("scorers")} · ${t("assisters")}</div>
    <h1 class="hero-title">${sc[0] ? king(sc[0], "goals") : king(as[0], "assists")}</h1>
    ${sc[0] && as[0] ? `<div class="hero-meta">${king(as[0], "assists")}</div>` : ""}
    <div class="hero-actions"><button class="pill pad-dup" data-act="open-boards">${t("open-boards")}</button>${boardBtn("hub-boards", sc, as)}</div>`)
    + boardSide("hub-boards", sc, as);
}
function heroEuro(cid) {
  const u = state.career.comps.find((x) => x.comp === cid);
  const k = euroKey(cid);
  const b = (state.euro_boards || {})[cid] || { scorers: [], assisters: [] };
  const any = b.scorers.length || b.assisters.length;   // 还没进球: 不画右边
  return heroInfo(`<div class="hero-kicker">${t(k + "-title")} · ${esc(state.career.season_label)}</div>
    <h1 class="hero-title">${u && u.position && u.stage === "league" ? tf("ucl-pos", { p: u.position }) : esc(u && u.stage && u.stage !== "league" ? (u.stage === "done" ? t("finished") : t("st-" + u.stage)) : t("ucl-league"))}</h1>
    <p class="hero-note">${t(k + "-sub")}</p>
    <div class="hero-actions"><button class="pill pad-dup" data-act="open-ucl" data-comp="${cid}">${t(k + "-title")}</button>${boardBtn("hub-euro-" + cid, b.scorers, b.assisters)}</div>`, !any)
    + (any ? boardSide("hub-euro-" + cid, b.scorers, b.assisters) : "");
}
// 自选联赛没有 2026/27 这种赛季名 (R-94 杯赛、两级联赛的页面也用)
const seasonTag = () => (isWorld() ? state.career.season_label : tf("season", { n: state.career.season }));
const CONT_CODES = new Set(["CLI", "SUD", "REC", "ACLE", "ACL2", "CCC"]);      // 洲际杯赛 (R-171 第 3 段): 页头说明各有一句
const cupsSub = (cid) => (CONT_CODES.has(logoCode(cid || "")) ? t("cont-sub-" + logoCode(cid)) : t(isWorld() ? "cups-sub" : "cups-sub-custom"));
const leaguesTitle = () => t(isWorld() ? "leagues-title" : "divs-title");
// 杯赛 (R-137): 右边正在踢的杯赛这一轮的对阵, 按 X 其余杯赛这一轮的对阵
function heroCups(cups) {
  const tileCup = cups.find((x) => x.alive) || cups[0];   // 图块按 A 进的那个杯赛 (sections 里一样挑)
  const rounds = state.cup_rounds || {};
  const have = cups.filter((x) => rounds[x.comp]);
  const live = have.find((x) => x.alive) || have[0];
  const head = (cid) => `${compBadge(cid, "xs")}${esc(compName(cid))} <span class="muted">${esc(t("st-" + rounds[cid].key))}</span>`;
  const ties = (cid) => rounds[cid].ties.map(tieBlock).join("");
  const base = live ? xPanel(head(live.comp), ties(live.comp)) : "";
  const others = have.filter((x) => x !== live);
  const alt = others.length ? xPanel(t("cups-x-others"), others.map((x) => `<h3 class="panel-head sub-head">${head(x.comp)}</h3>${ties(x.comp)}`).join("")) : "";
  const off = t("cups-x-others"), on = live ? compName(live.comp) : "";
  return heroInfo(`<div class="hero-kicker">${t("cups-title")} · ${esc(seasonTag())}</div>
    <h1 class="hero-title">${cups.map((x) => esc(compName(x.comp))).join(" · ")}</h1>
    <p class="hero-note">${cupsSub()}</p>
    <div class="hero-actions">${cups.map((x) => `<button class="pill${x === tileCup ? " pad-dup" : ""}" data-act="open-cup" data-cup="${x.comp}">${esc(compName(x.comp))}${x.stage ? ` · ${esc(t("st-" + x.stage))}` : ""}</button>`).join("")}${sideBtn("hub-cups", base, alt, off, on)}</div>`, !base)
    + sideFlip("hub-cups", base, alt, off, on);
}
// 赛历上我的一场: 日子、赛事、对手、主客, 踢完的写比分; first = 还没踢的第一场, 焦点默认在它
function calFxRow(f, today, first = false) {
  const club = state.career.user_team, mine = [f.home, f.away].includes(club) ? club : ntState().nation ?? club;   // 你执教的国家队的场次 (R-71)
  const home = f.home === mine, opp = home ? f.away : f.home, r = f.result;
  let res = "";
  if (r) {
    const my = home ? r.home_goals : r.away_goals, op = home ? r.away_goals : r.home_goals;
    res = `<span class="cal-s">${my}–${op}</span>${formHtml([my > op ? "W" : my < op ? "L" : "D"])}`;
  }
  const where = f.neutral ? t("neutral") : t(home ? "home-side" : "away-side");
  const now = !r && f.date === today;
  return `<div class="cal-row fx${now ? " today" : ""}" tabindex="0" role="button" data-fixture="${esc(f.id)}"${first ? " data-nav-default" : ""}>
      <span class="cal-d">${esc(fmtDate(f.date))}</span><span class="cal-c">${f.comp ? compBadge(f.comp, "xs") : ""}${esc(fxLabel(f))}</span>
      <span class="cal-m">${emblem(opp)}<span>${esc(teamName(opp))}</span><span class="muted">${esc(where)}</span></span>
      <span class="cal-r">${res}</span></div>`;
}
// 各国联赛 (R-137): 右边每个联赛的领头羊, 按 X 每个联赛的射手王; 点一行进那个联赛
function heroLeagues() {
  const order = Object.keys((state.world && state.world.leagues) || {});
  const rows = [...(state.leaders || [])].sort((a, b) => order.indexOf(a.comp.slice(1)) - order.indexOf(b.comp.slice(1)));
  const lg = (x) => `${isWorld() ? compBadge(x.comp, "sm") : ""}<span class="lx-name">${esc(leagueName(x.comp.slice(1)))}</span>`;
  const row = (x, inner) => `<div class="tr-row lx-row click" tabindex="0" role="button" data-act="open-leagues" data-lid="${esc(x.comp.slice(1))}">${lg(x)}${inner}</div>`;
  const none = `<span class="lx-who muted">${t("lg-x-unplayed")}</span>`;
  const lead = rows.map((x) => row(x, x.team != null && x.played
    ? `<span class="lx-who">${emblem(x.team, "sm")}<span>${esc(teamName(x.team))}</span></span><span class="n">${x.points}</span>` : none)).join("");
  const boot = rows.map((x) => row(x, x.scorer
    ? `<span class="lx-who"><img class="face" src="${img("face", x.scorer.pid)}" loading="lazy" ${faceErr(x.scorer.team)} alt=""><span>${pname(x.scorer)}</span>${emblem(x.scorer.team, "sm")}</span><span class="n">${x.scorer.goals}</span>`
    : none)).join("");
  const base = rows.length ? xPanel(t("lg-x-leaders"), lead, "lx") : "";
  const alt = rows.some((x) => x.scorer) ? xPanel(t("lg-x-boot"), boot, "lx") : "";
  return heroInfo(`<div class="hero-kicker">${leaguesTitle()}</div>
    <h1 class="hero-title">${isWorld() ? t("tile-leagues") : leaguesTitle()}</h1>
    <p class="hero-note">${isWorld() ? t("world-sub") : t("setup-div2-note")}</p>
    <div class="hero-actions"><button class="pill pad-dup" data-act="open-leagues">${leaguesTitle()}</button>${sideBtn("hub-leagues", base, alt, t("lg-x-boot"), t("lg-x-leaders"))}</div>`, !(base || alt))
    + sideFlip("hub-leagues", base, alt, t("lg-x-boot"), t("lg-x-leaders"));
}
// ------------------------------------------------------------ 执教国家队 (R-71)
// 主页国家队栏目: 你执教的那支 (下一场、征召名单、辞职) / 没执教时挂着的邀请 (接受、拒绝)
const ntState = () => state.nt || {};
const ntName = (tid) => teamName(tid);
function ntOffersHtml() {
  const offers = ntState().offers || [];
  if (!offers.length) return "";
  return `<div class="nt-offers">${offers.map((o) => `<div class="pick">${emblem(o.nation, "md")}
    <div class="grow"><div><b>${esc(ntName(o.nation))}</b></div><div class="muted">${esc(tf("nt-offer-why-" + (o.why || "change"), { d: fmtDate(o.until, false) }))}</div></div>
    <button class="pill primary" data-act="nt-accept" data-nation="${o.nation}">${t("nt-accept")}</button>
    <button class="pill ghost" data-act="nt-decline" data-nation="${o.nation}">${t("nt-decline")}</button></div>`).join("")}</div>`;
}
// 国家队 (R-137): 执教时右边接下来的比赛 + 这次的名单, 按 X 你在的小组的积分; 没执教时这季的国际比赛日, 按 X 接下来的大赛
function ntSides(nid) {
  const h = state.nt_hub || {};
  if (nid == null) {
    const win = (h.windows || []).map((w) => `<div class="cal-row ev intl"><span class="cal-d">${esc(dateRange(w.date, w.end))}</span><span class="cal-c">${w.comps.map((cid) => esc(intlName(cid, true))).filter((x, i, a) => a.indexOf(x) === i).join("、") || esc(t("nat-quiet"))}</span></div>`).join("");
    const up = (h.upcoming || []).map((x) => `<div class="cal-row ev tournament"><span class="cal-d">${esc(dateRange(x.date, x.end))}</span><span class="cal-c">${esc(tf("ev-tournament", { y: x.year, c: t("comp-" + x.kind) }))}</span></div>`).join("");
    return [win ? xPanel(t("nt-x-windows"), `<div class="cal">${win}</div>`) : "", up ? xPanel(t("nt-x-tourn"), `<div class="cal">${up}</div>`) : "", t("nt-x-tourn"), t("nt-x-windows")];
  }
  const fx = (h.fixtures || []).map((f) => calFxRow(f)).join("");
  const sq = (h.squad || []).map((p) => `<div class="tr-row nt-sq">${face(p.pid, nid)}<span class="nt-pos">${esc(posL(p.position))}</span><span class="grow">${pname(p)}</span><span class="n">${p.overall ?? ""}</span></div>`).join("");
  const base = fx || sq ? xPanel(fx ? t("nt-x-next") : t("nt-x-squad"), `${fx ? `<div class="cal">${fx}</div>` : ""}${fx && sq ? `<h3 class="panel-head sub-head">${t("nt-x-squad")}</h3>` : ""}${sq}`) : "";
  const g = h.group;
  const alt = g ? xPanel(`${esc(intlName(g.id))} <span class="muted">${esc(intlGroupName(g.kind, g.group))}</span>`, intlTableHtml(g.rows, ntName)) : "";
  return [base, alt, t("nt-x-group"), fx ? t("nt-x-next") : t("nt-x-squad")];
}
function heroNational() {
  const nid = ntState().nation;
  const [base, alt, off, on] = ntSides(nid);
  const side = !!(base || alt);
  if (nid == null) {
    return heroInfo(`<div class="hero-kicker">${t("national-title")}</div>
      <h1 class="hero-title">${t("tile-national")}</h1>
      <p class="hero-note">${t("national-sub")}</p>
      ${ntOffersHtml() || `<p class="hero-note">${t("nt-no-job")}</p>`}
      <div class="hero-actions"><button class="pill pad-dup" data-act="open-national">${t("nat-comps")}</button>${sideBtn("hub-nt", base, alt, off, on)}</div>`, !side)
      + sideFlip("hub-nt", base, alt, off, on);
  }
  const next = (state.next && [state.next.home, state.next.away].includes(nid)) ? state.next : null;
  return heroInfo(`<div class="hero-kicker">${t("nt-kicker")}</div>
    <div class="hero-champ">${emblem(nid, "lg")}<div><h1 class="hero-title">${esc(ntName(nid))}</h1>
      <div class="hero-meta">Elo <span class="n">${(state.teams[nid] || {}).elo ?? "-"}</span>${next ? ` · ${esc(tf("nt-next-is", { d: fmtDate(next.date, false) }))}` : ""}</div></div></div>
    <p class="hero-note">${t("nt-note")}</p>
    <div class="hero-actions">
      <button class="pill primary" data-act="open-callup">${t("nt-callup")}</button>
      <button class="pill pad-dup" data-act="open-national">${t("nat-comps")}</button>
      <button class="pill ghost" data-act="nt-resign">${t("nt-resign")}</button>${sideBtn("hub-nt", base, alt, off, on)}
    </div>${ntOffersHtml()}`, !side) + sideFlip("hub-nt", base, alt, off, on);
}

// 征召页: 左边这次的名单 (按线分组, 点一下拿掉), 右边能征召的人 (点一下加进来); 底下保存 / 交给 AI 挑
async function openCallup(nav = "push") {
  const seq = ++openSeq;
  let v;
  try {
    v = await api("/api/world/nt");
  } catch (e) {
    return toast(e.message);
  }
  if (seq !== openSeq) return;
  if (v.nation == null) return toast(t("nt-no-job"));
  delete $("#modal").dataset.player;
  const byPid = new Map([...v.pool, ...v.squad].map((p) => [p.pid, p]));
  const pick = new Set(v.squad.map((p) => p.pid));
  const start = [...pick].sort().join(",");
  const LINE = { GK: "GK", CB: "DEF", LB: "DEF", RB: "DEF", DMF: "MID", CMF: "MID", LMF: "MID", RMF: "MID", AMF: "MID", LWF: "FWD", RWF: "FWD", SS: "FWD", CF: "FWD" };
  const lines = ["GK", "DEF", "MID", "FWD"];
  const row = (p, inList) => `<button class="md-item cu-row${inList ? " on" : ""}" data-pid="${p.pid}" data-cu="${inList ? "out" : "in"}">
    <img class="face" src="${img("face", p.pid)}" loading="lazy" ${faceErr(p.club || v.nation)} alt=""><span class="md-text"><span class="md-main">${pname(p)}</span><span class="md-sub">${esc(posL(p.position))} · ${esc(String(p.age ?? "-"))} ${t("age-u")}${p.club ? ` · ${esc(teamName(p.club))}` : ""}</span></span>
    <span class="num">${p.overall ?? ""}</span></button>`;
  const group = (ps, inList) => lines.map((ln) => {
    const xs = ps.filter((p) => (LINE[p.position] || "MID") === ln);
    return xs.length ? `<div class="tac-linehead">${esc(t("tac-ln-" + ln))} · ${xs.length}</div>${xs.map((p) => row(p, inList)).join("")}` : "";
  }).join("");
  const body = () => {
    const mine = [...pick].map((pid) => byPid.get(pid)).filter(Boolean).sort((a, b) => (b.overall || 0) - (a.overall || 0));
    const rest = v.pool.filter((p) => !pick.has(p.pid));
    const n = pick.size, ok = n >= 16 && n <= v.size, changed = [...pick].sort().join(",") !== start;
    return `<div class="cols nt-cols" data-nav-sides>
      ${fillPanel(`<div class="md-list" data-nav-group="cu-in">${group(mine, true)}</div>`, `<h2 class="panel-head">${t("nt-squad")} <span class="muted">${esc(tf("nt-squad-n", { n, m: v.size }))}</span></h2>`)}
      ${fillPanel(`<div class="md-list" data-nav-group="cu-pool">${group(rest, false)}</div>`, `<h2 class="panel-head">${t("nt-pool")} <span class="muted">${esc(tf("nt-pool-n", { n: v.pool_size }))}</span></h2>`)}
    </div>
    <div class="tac-bar nt-bar"><span class="muted">${esc(v.custom ? t("nt-custom") : t("nt-ai"))}</span>
      <span class="tac-btns"><button class="pill primary" id="cu-save"${ok && changed ? "" : " disabled"}>${t("nt-save")}</button>
      <button class="pill ghost" id="cu-ai">${t("nt-auto")}</button></span></div>`;
  };
  const head = glowHtml(v.nation) + pageHead(t("nt-callup"), esc(ntName(v.nation)), t("nt-callup-sub"));
  const wire = () => {
    const box = $("#modal .cu-body");
    if (!box) return;
    box.querySelectorAll("button[data-cu]").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      const pid = Number(b.dataset.pid);
      if (b.dataset.cu === "out") pick.delete(pid);
      else if (pick.size < v.size) pick.add(pid);
      else return toast(tf("nt-full", { m: v.size }));
      const keep = b.dataset.cu === "out" ? "cu-in" : "cu-pool";
      box.innerHTML = body();
      wire();
      UI.prepScrollers(box);
      const again = box.querySelector(`[data-nav-group="${keep}"] button`);
      if (again && UI.mode !== "pointer") UI.focus(again, true);
    }));
    $("#cu-save").addEventListener("click", async () => {
      try {
        state = await api("/api/nt/callup", { pids: [...pick] });
        toast(t("nt-saved"));
        openCallup("replace");
      } catch (e) { toast(e.message); }
    });
    $("#cu-ai").addEventListener("click", async () => {
      try {
        state = await api("/api/nt/callup", { pids: null });
        openCallup("replace");
      } catch (e) { toast(e.message); }
    });
  };
  // 页面换上去是下一帧 (View Transitions): 按钮在 after 里接线
  openModal(head + pageBody(body(), "cu-body"), true,
    { label: () => t("nt-callup"), reopen: (n) => openCallup(n), after: () => wire() }, nav);
}

// 淘汰赛你亲手踢平了: 谁晋级
function heroDecide() {
  const p = state.career.pending;
  const last = p.fixtures[p.fixtures.length - 1];
  const score = p.fixtures.length > 1 && last.agg ? tf("agg", { a: last.agg[0], b: last.agg[1] })
    : `${last.result ? last.result.home_goals : 0}–${last.result ? last.result.away_goals : 0}`;
  return heroInfo(`<div class="hero-kicker">${esc(fxLabel(last))}</div>
    <h1 class="hero-title">${t("decide-title")}</h1>
    <p class="hero-note">${tf("decide-sub", { s: esc(score) })}</p>
    <div class="hero-actions">${[p.a, p.b].map((tid) => `<button class="pill${tid === state.career.user_team ? " primary" : ""}" data-act="decide" data-tie="${esc(p.id)}" data-winner="${tid}">${emblem(tid)} ${esc(tf("decide-win", { t: teamName(tid) }))}</button>`).join("")}</div>`, true);
}

// 待处理 (R-57): 下一场下面一行, 每件事一个按钮, 点了直接去处理的地方; 没事就不出这一行
function todoRow() {
  const td = state.todo || {};
  const items = [];
  if (td.bids) items.push(`<button class="pill todo-pill" data-act="open-market" data-tab="bids">${esc(tf("todo-bids", { n: td.bids }))}</button>`);
  if (td.offers) items.push(`<button class="pill todo-pill" data-act="todo-board">${esc(tf("todo-offers", { n: td.offers }))}</button>`);
  if (td.academy) items.push(`<button class="pill todo-pill" data-act="open-training" data-tab="academy">${esc(tf("todo-academy", { n: td.academy }))}</button>`);
  if (td.expiring) items.push(`<button class="pill todo-pill" data-act="ph-open-msgs">${esc(tf("todo-expiring", { n: td.expiring }))}</button>`);
  const nto = (ntState().offers || []).length;
  if (nto) items.push(`<button class="pill todo-pill" data-act="todo-national">${esc(tf("todo-nt", { n: nto }))}</button>`);
  if (!items.length) return "";
  return `<div class="todo-row"><span class="todo-cap">${t("todo-cap")}</span>${items.join("")}</div>`;
}

// 连续模拟 (R-56): 下一场按钮下面一行。跑着的时候换成进度和「停下」, 每 400 毫秒问一次服务端, 停了就整页重拉
let aheadTimer = null;
function aheadRow() {
  const a = state.ahead;
  if (a && a.running) {
    const where = a.today ? ` · ${fmtDate(a.today, false)}` : a.round ? ` · ${tf("round-tag", { n: a.round })}` : "";
    return `<div class="ahead-row running" aria-live="polite"><span class="ahead-spin" aria-hidden="true"></span>
      <span>${esc(tf("ahead-running", { n: a.done }))}${esc(where)}</span>
      <button class="pill" data-act="ahead-stop">${t("ahead-stop")}</button></div>`;
  }
  const opts = [["n", 5, t("ahead-n5")], ...(isWorld() ? [["month", 0, t("ahead-month")]] : []), ["season", 0, t("ahead-season")]];
  return `<div class="ahead-row"><span class="ahead-cap">${t("ahead-label")}</span>
    ${opts.map(([m, n, label]) => `<button class="pill quiet-pill" data-act="ahead-go" data-mode="${m}" data-n="${n}">${esc(label)}</button>`).join("")}
    <span class="dl-sep"></span>
    <button class="pill quiet-pill" data-act="fast-sim" aria-pressed="${fastSim}">${t(fastSim ? "fast-sim-on" : "fast-sim-off")}</button></div>`;
}
async function aheadStart(mode, n) {
  if (busy) return;
  try {
    const res = await api("/api/ahead/start", { mode, n });
    state = res.state;
    render();
    busy = true;                                // 跑着的时候别的结算按钮不响应 (服务端也会拦)
    aheadPoll();
  } catch (e) {
    toast(e.message);
  }
}
function aheadPoll() {
  clearTimeout(aheadTimer);
  aheadTimer = setTimeout(async () => {
    let a;
    try {
      a = await api("/api/ahead");
    } catch (e) {
      return aheadPoll();
    }
    if (a.running) {
      state.ahead = a;
      const row = $("#hero .ahead-row");
      if (row) row.outerHTML = aheadRow();      // 只换这一行, 不整页重画 (焦点、滚动都不动)
      return aheadPoll();
    }
    busy = false;
    await refresh();                            // 停了: 比分、积分榜、新闻都变了, 整页重拉
    toast(a.error ? tf("ahead-error", { e: a.error }) : tf("ahead-r-" + (a.reason || "done"), { n: a.done }));
  }, 400);
}

// 赛前胜率 (R-52): 按两队 Elo 算的主胜 / 平 / 客胜, 一根分三段的条, 每段写着百分比 (不只靠颜色)
function oddsBar(o) {
  if (!o) return "";
  const pct = (x) => `${Math.round(x * 100)}%`;
  // 段太窄写不下「主胜 12%」(R-70: 以前两头被裁成「ome 12」): 窄了只写数, 再窄就不写; 整句一直留给读屏和悬停
  const seg = (k, x) => {
    const full = esc(tf("odds-" + k, { p: pct(x) }));
    const shown = x >= 0.2 ? full : x >= 0.08 ? `<span aria-hidden="true">${pct(x)}</span><span class="sr-only">${full}</span>` : `<span class="sr-only">${full}</span>`;
    return `<span class="odds-seg ${k}" style="flex-grow:${Math.max(x, 0.04)}" title="${full}">${shown}</span>`;
  };
  return `<div class="odds" aria-label="${esc(t("odds"))}"><span class="odds-cap">${t("odds")}</span><div class="odds-bar">${seg("h", o[0])}${seg("d", o[1])}${seg("a", o[2])}</div></div>`;
}

// 转会窗口 (R-51): 开着的时候剩几天 / 到第几轮
function windowLeft(w, short = false) {
  if (w.round) return tf(short ? "mk-until" : "mk-open-round", { n: w.round });
  const today = state.career.today;
  if (!w.date || !today) return short ? "" : t("mk-open");
  const n = Math.round((new Date(w.date + "T12:00:00") - new Date(today + "T12:00:00")) / 864e5);
  return n <= 1 ? t(short ? "mk-last" : "mk-open-last") : tf(short ? "mk-days" : "mk-open-days", { n });
}
const winChip = () => (state.market && state.market.window
  ? `<button class="win-chip" data-act="open-market"><span class="win-dot" aria-hidden="true"></span>${esc(t(state.market.window.kind === "winter" ? "win-chip-winter" : "win-chip-summer"))}<b>${esc(windowLeft(state.market.window, true))}</b></button>`
  : "");

// 欧战进程 (R-51): 欧冠、欧联现在到哪一步, 你踢不踢都列; 点进去是那项赛事
// 没有赛季: 选联赛和球队开一个新赛季 (左: 联赛, 右: 球队按实力排; 选定后「开始赛季」)。选项取不到时退回一句提示。
const seasonPick = { leagues: null, comp: null, team: null, busy: false, error: "" };
async function renderEmpty() {
  if (seasonPick.leagues === null) {
    $("#app").innerHTML = `<div class="hub ml"><div class="mx-empty"><span>${t("loading-dt200")}</span></div></div>`;
    try { seasonPick.leagues = (await api("/api/season/options")).leagues || []; } catch (e) { seasonPick.leagues = []; }
    if (seasonPick.leagues.length && seasonPick.comp === null) seasonPick.comp = (seasonPick.leagues.find((l) => l.comp === 113) || seasonPick.leagues[0]).comp;
  }
  drawSeasonPick();
}
function drawSeasonPick() {
  const L = seasonPick.leagues || [];
  if (!L.length) {
    $("#app").innerHTML = `<div class="hub ml"><div class="mx-empty"><b>${t("ml-empty-title")}</b><span>${t("ml-empty-sub")}</span>
      <button class="pill" data-act="exit" data-sound="back">${t("ml-exit")}</button></div></div>`;
    return;
  }
  const lg = L.find((l) => l.comp === seasonPick.comp) || L[0];
  const team = lg.teams.find((x) => x.id === seasonPick.team) || null;
  const nm = (x) => (lang === "zh" ? x.zh : x.latin);
  $("#app").innerHTML = `<div class="hub ml"><div class="sp">
    <header class="sp-head"><div><b>${t("sp-title")}</b><span>${t("sp-sub")}</span></div><button class="pill" data-act="exit" data-sound="back">${t("ml-exit")}</button></header>
    <div class="sp-body">
      <div class="sp-leagues scroller">${L.map((l) => `<button class="sp-lg${l.comp === lg.comp ? " on" : ""}" data-act="sp-league" data-comp="${l.comp}">${esc(l.name)}<i>${l.teams.length}</i></button>`).join("")}</div>
      <div class="sp-teams scroller">${lg.teams.map((x) => `<button class="sp-tm${x.id === seasonPick.team ? " on" : ""}" data-act="sp-team" data-team-id="${x.id}">${emblem(x.id, "sm")}<span>${esc(nm(x))}</span><b>${x.strength}</b></button>`).join("")}</div>
    </div>
    <footer class="sp-foot"><span>${seasonPick.error ? esc(seasonPick.error) : team ? esc(nm(team)) : t("sp-pick")}</span>
      <button class="mx-go" data-act="sp-start" data-sound="ok" ${team && !seasonPick.busy ? "" : "disabled"}>${t("sp-start")}</button></footer>
  </div></div>`;
}

// 上一场卡: 结果标签 (胜/平/负, 以我方为准) + 两行记分 (队徽 队名 进球), 输的一方淡一点, 底下写主客场和轮次
function lastCard(last, lr, mine) {
  const mineHome = last.home === mine;
  const gf = mineHome ? lr.home_goals : lr.away_goals, ga = mineHome ? lr.away_goals : lr.home_goals;
  const k = gf > ga ? "w" : gf < ga ? "l" : "d";
  const row = (tid, g, other) => `<div class="mx-lrow${g < other ? " lose" : ""}${tid === mine ? " me" : ""}">${emblem(tid, "sm")}<span>${esc(teamName(tid))}</span><b>${g}</b></div>`;
  return `<div class="mx-lres ${k}">${t("ub-" + k)}</div>
    <div class="mx-lboard">${row(last.home, lr.home_goals, lr.away_goals)}${row(last.away, lr.away_goals, lr.home_goals)}</div>
    <div class="mx-lfoot"><span>${t(mineHome ? "home-side" : "away-side")} · ${tf("round-tag", { n: last.round })}</span><i>${t("ml-report-go")}</i></div>`;
}

// 侧边栏 (主页 / 阵容 / 历史对局 / 积分榜 / 战报): 子页面开着时它也在, 点一项 = 清掉返回栈直接换到那一页; sideOn 是当前亮着的那项。
// 从主页别处进的根页面 (点上一场卡 = 战报, 点自己队徽 = 阵容…) 由点击分发先猜好 sidePending, openModal 画根页面时点亮
let sideOn = "home", sidePending = null;
function setSide(k) {
  sideOn = k;
  for (const b of document.querySelectorAll(".mx-item[data-side]")) b.classList.toggle("on", b.dataset.side === k);
}
function sideGo(k) {
  if (tacLeaveGuard(() => sideGo(k))) return;
  const m = $("#modal");
  if (k === "home") return closeModal();
  if (k === sideOn && !m.hidden && !backStack.length) return;
  if (!m.hidden && currentView && currentView.leave) currentView.leave();
  backStack.length = 0;
  currentView = null;      // 不把正开着的页面压进返回栈
  sidePending = k;
  const last = myLastFixture();
  if (k === "squad") openTeam(state.career.user_team);
  else if (k === "history") openHistory();
  else if (k === "table") openStandings();
  else if (k === "report" && last) openReport(last.id);
}

// 主页的赛前胜率: 三个带字的数 (主胜 / 平 / 客胜) 压在一条细线上, 最可能的那个提亮。PC 的 oddsBar 把字塞进 16px 的色块, 手机上看不清
function oddsLine(o) {
  if (!o) return "";
  const top = o.indexOf(Math.max(...o));
  const pct = (x) => `${Math.round(x * 100)}%`;
  const lab = (k, i) => { const [a, b] = tf("odds-" + k, { p: "\u0001" }).split("\u0001"); return `<span${i === top ? ' class="top"' : ""} title="${esc(tf("odds-" + k, { p: pct(o[i]) }))}"><em>${esc((a || "").trim())}</em><b>${pct(o[i])}</b><em>${esc((b || "").trim())}</em></span>`; };
  return `<div class="mx-odds" aria-label="${esc(t("odds"))}"><div class="mx-ol">${lab("h", 0)}${lab("d", 1)}${lab("a", 2)}</div>
    <div class="mx-ob">${o.map((x, i) => `<i${i === top ? ' class="top"' : ""} style="flex:${Math.max(x, 0.03)}"></i>`).join("")}</div></div>`;
}

function renderMain() {
  // 手机版 M3 主页 (PES 大师联赛主页的结构): 球队色顶栏 + 居中队徽 + 两侧导航; 左 "上轮战报 / 下一场" 两张卡, 右 积分榜前十; 底部接下来几场。
  // 原 PC 版的图块 + 详情 (hubSections / heroNext 等) 先留在文件里不用, M4 再按需接回。
  const c = state.career;
  const mine = c.user_team;
  const round = c.finished ? t("finished") : tf("round-x", { a: c.current_round, b: c.rounds_total });
  const club = c.club_color || "#b3101c";
  document.documentElement.style.setProperty("--club", club);
  document.documentElement.style.setProperty("--club-ink", c.club_ink || "#ffffff");
  const me = myRow();
  const f = state.next;
  const last = typeof myLastFixture === "function" ? myLastFixture() : null;
  const lr = last && last.result;
  const sideBox = (tid, where) => {
    const r = state.table.find((x) => x.team === tid);
    return `<div class="mx-sidebox ${where}" data-team="${tid}" tabindex="0" role="button">${emblem(tid, "xl")}
      <div class="mx-name">${esc(teamName(tid))}</div>
      <div class="mx-meta">${t(where === "home" ? "home-side" : "away-side")} · ${t("strength")} <b>${state.teams[tid]?.strength ?? "-"}</b></div>
      ${r && r.played ? `<div class="mx-meta">${tf("pos-pts", { p: r.position, pts: r.points })}</div>` : ""}
      ${r && r.form ? formHtml(r.form) : ""}</div>`;
  };
  const rows = state.table.slice(0, 11);
  const inTop = rows.some((r) => r.team === mine);
  const board = (inTop ? rows : [...rows.slice(0, 10), me]).map((r) => `<div class="bd-row${r.team === mine ? " mine" : ""}" data-team="${r.team}" tabindex="0" role="button">
      <i>${r.position}</i>${emblem(r.team, "sm")}<span class="bd-name">${esc(teamName(r.team))}</span><b>${r.points}</b></div>`).join("");
  const ups = (state.upcoming && state.upcoming.length ? state.upcoming : f ? [f] : []).slice(0, 4);
  const strip = ups.map((u, i) => `<div class="fx-chip${i === 0 ? " first" : ""}" data-team="${oppOf(u)}" tabindex="0" role="button">
      <span class="fx-r">${i === 0 ? t("tile-next") : tf("round-tag", { n: u.round })}</span>${emblem(oppOf(u), "sm")}
      <span class="fx-n">${esc(teamName(oppOf(u)))}</span><i>${t(u.home === mine ? "ml-h" : "ml-a")}</i></div>`).join("");
  // 侧边栏一直在 (子页面只盖住右边): 点哪项直接换到哪页, 见 sideGo
  const side = [["home", t("ml-nav-home"), ""], ["squad", t("ml-nav-squad"), ""], ["history", t("history"), ""], ["table", t("standings"), ""],
    ["report", t("ml-nav-report"), last ? "" : "disabled"]];
  $("#app").innerHTML = `
  <div class="hub ml">
    <div class="mx-body">
      <nav class="mx-side"><div class="mx-brand" data-team="${mine}" tabindex="0" role="button">${emblem(mine, "xl")}<b>${esc(teamName(mine))}</b><span>${esc(c.league_name)}</span><span>${tf("season", { n: c.season })}</span></div><div class="mx-nav">${side.map((x) => `<button class="mx-item${x[0] === sideOn ? " on" : ""}" data-side="${x[0]}" ${x[2]}>${x[1]}</button>`).join("")}</div><button class="mx-item exit" data-act="exit" data-sound="back">${t("ml-exit")}</button></nav>
      <div class="mx-content">
        <div class="mx-main">
          <div class="mx-cards">
            <section class="mx-card last"${last ? ` data-fixture="${last.id}" tabindex="0" role="button"` : ""}>
              <div class="mx-label">${t("ml-last")}</div>
              ${lr ? lastCard(last, lr, mine) : `<div class="mx-lastmeta">${t("no-results")}</div>`}
            </section>
            <section class="mx-card next"${f ? ` style="--hc:${esc(state.teams[f.home]?.c || "#444")};--ac:${esc(state.teams[f.away]?.c || "#444")}"` : ""}>
              ${f ? `<span class="mx-wm home" aria-hidden="true">${emblem(f.home)}</span><span class="mx-wm away" aria-hidden="true">${emblem(f.away)}</span>` : ""}
              <div class="mx-label">${f ? tf("next-match", { n: f.round }) : t("season-over")}<span class="mx-venue" id="mx-venue"></span></div>
              ${f ? `<div class="mx-vsrow">${sideBox(f.home, "home")}<div class="mx-vs">${t("vs")}</div>${sideBox(f.away, "away")}</div>
                ${oddsLine(f.odds)}
                <button class="mx-go" data-act="kickoff" data-sound="ok">${t("kickoff")}</button>` : ""}
            </section>
          </div>
          <aside class="mx-board"><div class="mx-label">${t("standings")}<span class="mx-round">${esc(round)}</span></div>${board}</aside>
        </div>
        <footer class="mx-strip">${strip}</footer>
      </div>
    </div>
  </div>`;  hubEntered = true;
  if (f) stadiumOf(f.home).then((st) => { const v = $("#mx-venue"); if (v && st) v.textContent = st.name; });
  bdTeam = null;
  bindLangToggle();
}
// 从图块往下进详情时先落在第一个按钮上 (详情是一个导航组: 回来时回到上次停的地方);
// 预览面板一打开就把我的那一行摆到中间
function prepHero() {
  const hero = $("#hero");
  if (!hero) return;
  // 手柄时藏着的 (和 A / X 重复的, R-145) 不当落脚点
  const bs = [...hero.querySelectorAll(".hero-actions button:not(:disabled)")];
  const b = bs.find((x) => !x.matches(".pad-dup, .flip-btn")) || bs[0];
  if (b && !hero.querySelector("[data-nav-default]")) b.setAttribute("data-nav-default", "");
  centerIn(hero.querySelector(".hero-side tr.mine, .hero-side .row.mine"));
  edgeFade(hero.querySelector(".hero-info"), "y");
  edgeFade(hero.querySelector(".af-body"), "y");   // 「这场之后」(R-161) 矮窗口放不下: 底下淡出
  UI.prepScrollers(hero);
  renderHints();
}

// 你的队这季踢完退役的明星 (R-58): 赛季踢完、开新赛季之前, 主页右边一栏, 每人选「转世回青训 / 去考教练证」, 点了就存;
// 不选就照 R-27 的比例 (写着默认去哪)
function retireSide() {
  const list = state.retire || [];
  if (!list.length) return "";
  const mine = state.career.user_team;
  return heroSide(`<div class="hero-panel scroller"><h2 class="panel-head">${t("rt-title")}</h2><p class="muted">${t("rt-note")}</p>
    ${list.map((x) => `<div class="retire-row">${face(x.pid, mine)}<div class="grow"><div>${pname(x)}${x.hof ? `<span class="fit-tag hof">${t("hof-tag")}</span>` : ""}</div>
      <div class="muted">${x.choice ? t("rt-chosen") : esc(tf("rt-default", { w: t("rt-" + x.default) }))}</div>
      ${segHtml("rt-" + x.pid, [["reborn", t("rt-reborn")], ["coach", t("rt-coach")]], x.choice || x.default)}</div></div>`).join("")}</div>`);
}
document.addEventListener("change", async (e) => {
  const box = e.target;
  if (!box.id || !box.id.startsWith("rt-") || !box.classList.contains("seg")) return;
  const pid = Number(box.id.slice(3)), choice = box.dataset.value;
  try {
    await api("/api/retire/choose", { pid, choice });
    const x = (state.retire || []).find((r) => r.pid === pid);
    if (x) x.choice = choice;
    const note = box.closest(".retire-row").querySelector(".muted");
    if (note) note.textContent = t("rt-chosen");
  } catch (err) {
    toast(err.message);
  }
});

// 赛季踢完、还没开下一季: 告诉人下一步会颁奖, 现在谁领跑
const awardsTeaser = () => (state.honors && state.honors.race[0]
  ? `<p class="hero-note">${tf("hn-season-end", { p: `<b>${pname(state.honors.race[0])}</b>` })}</p>` : "");


function tileTable() {
  const me = myRow();
  // 有联赛标志 (R-136): 图块上画标志 (像「下一场」画队徽), 名次写在下面
  if (isWorld() && compLogoId("L" + state.career.league) != null) {
    return `${compBadge("L" + state.career.league, "on-tile")}<span class="t-sub">${me.played ? `${me.position} / ${state.table.length}` : `– / ${state.table.length}`}</span>`;
  }
  if (!me.played) return `<span class="t-num dim">–</span><span class="t-sub">/ ${state.table.length}</span>`;   // 还没开踢: 名次没意义
  return `${countNum("pos-" + state.career.season, me.position, "i", "t-num", true)}<span class="t-sub">/ ${state.table.length}</span>`;
}

function heroNext() {
  const c = state.career;
  if (state.board && state.board.sacked) return heroSacked();
  if (c.pending) return heroDecide();             // 淘汰赛你亲手踢平了 (真实日历; 自选联赛的杯赛 / 附加赛 R-94)
  if (isWorld() && c.finished) {
    const champ = state.table[0];
    return heroInfo(`<div class="hero-kicker">${tf("season-done", { s: esc(c.season_label) })}</div>
      <div class="hero-champ">${emblem(champ.team, "lg")}<div>
        <h1 class="hero-title">${esc(leagueName(c.league))} · ${t("champion")}${esc(teamName(champ.team))}</h1>
        <div class="hero-meta">${champ.points} ${t("pts")} · ${tf("w-d-l", { w: champ.won, d: champ.drawn, l: champ.lost })}</div></div></div>
      <div class="hero-actions">
        <button class="pill primary" data-act="season-end">${t("se-open")}</button>
        <button class="pill" data-act="open-ucl">${t("ucl-title")}</button>
        <button class="pill pad-dup" data-act="open-table">${t("final-table")}</button>
      </div>${awardsTeaser()}`, !retireSide()) + retireSide();
  }
  if (c.finished) {
    const champ = state.table[0];
    return heroInfo(`<div class="hero-kicker">${t("season-over")} · ${tf("season", { n: c.season })}</div>
      <div class="hero-champ">${emblem(champ.team, "lg")}<div>
        <h1 class="hero-title">${t("champion")}${esc(teamName(champ.team))}</h1>
        <div class="hero-meta">${champ.points} ${t("pts")} · ${tf("w-d-l", { w: champ.won, d: champ.drawn, l: champ.lost })}</div></div></div>
      <div class="hero-actions">
        <button class="pill primary" data-act="season-end">${t("se-open")}</button>
        <button class="pill pad-dup" data-act="open-table">${t("final-table")}</button>
      </div>${awardsTeaser()}`, !retireSide()) + retireSide();
  }
  const f = state.next;
  const absent = f.absent || {};
  // 从图块往下进来先落在主队 (第一个队徽) 上, 再往下才是客队、「开始比赛」(R-135: 原来直接跳到「开始比赛」, 队徽要倒回去才选得到)
  const side = (tid, where) => {
    const r = state.table.find((x) => x.team === tid);
    return `<div class="side" tabindex="0" role="button" data-team="${tid}"${tid === f.home ? " data-nav-default" : ""}>${emblem(tid, "lg")}<div>
      <div class="nm">${esc(teamName(tid))}${fxTags(tid)}${tid !== c.user_team && f.intel && f.intel.memory && f.intel.memory.rival ? rivalTag() : ""}</div>
      <div class="hero-meta">${t(where)} · ${t("strength")} <span class="n">${state.teams[tid]?.strength ?? "-"}</span>${state.teams[tid]?.elo ? ` · Elo <span class="n">${state.teams[tid].elo}</span>` : ""}${r ? (r.played ? ` · ${tf("pos-pts", { p: r.position, pts: r.points })} ${formHtml(r.form)}` : ` · ${t("new-season-meta")}`) : ""}</div>
      ${absentLine(absent[tid === f.home ? "home" : "away"])}</div></div>`;
  };
  const mineOut = (absent[f.home === c.user_team ? "home" : "away"] || []).length > 0;
  // 右边 (R-137): 平时阵型预览, 按 X 对手情报盖上来
  const tac = tacticsSide(f), intel = intelPanel(f);
  const tacSide = sideFlip("hub-next", tac, intel, t("nx-intel"), t("nx-lineup"));
  const note = isWorld() || f.comp ? tieNote(f) : "";
  // 对阵横着排 (主队 VS 客队), 按钮紧跟在对阵下面, 说明放最后: 窗口矮的时候被挤掉的是说明, 不是「开始比赛」
  return heroInfo(`<div class="hero-kicker">${f.comp ? compBadge(f.comp, "xs") : ""}${isWorld() ? `${esc(fxLabel(f))} · ${esc(fmtDate(f.date))}` : f.comp ? esc(fxLabel(f)) : tf("next-match", { n: f.round })}</div>${note ? `<div class="hero-meta tie-note">${note}</div>` : ""}
    <div class="matchup">${side(f.home, "home-side")}<div class="vs">${t("vs")}</div>${side(f.away, "away-side")}</div>
    ${oddsBar(f.odds)}
    <div class="hero-actions">
      <button class="pill primary" data-act="kickoff">${t("kickoff")}</button>
      ${sideBtn("hub-next", tac, intel, t("nx-intel"), t("nx-lineup"))}
    </div>
    ${todoRow()}`, !tacSide) + afterPanel() + tacSide;
}

// 「下一场」的次要操作 (手动录入比分、连续模拟、不弹战报) 平时收着 (R-69): 头版只留开始比赛和模拟这场。
// 只记在这个窗口里, 刷新就收回去; 连续模拟跑着的时候进度条照样露在外面
let nextMore = false;

// 手动首发 (R-65): 位置 -> 哪条线 (和 league/life.py 的 LINES 一致, 预览分组 / 错线提示用)
const TAC_LINE_OF = { GK: "GK", CB: "DEF", LB: "DEF", RB: "DEF", DMF: "MID", CMF: "MID", LMF: "MID", RMF: "MID", AMF: "MID", LWF: "FWD", RWF: "FWD", SS: "FWD", CF: "FWD" };
// 站位: 预设名 -> 11 个 [x, y] 百分比 (左上 0,0, 右下 100,100; 下标和 league/tactics.py PRESETS 的槽位顺序对齐)
const TAC_PITCH = {
  "4-4-2": [[50, 88], [83, 69], [64, 72], [36, 72], [17, 69], [85, 44], [64, 47], [36, 47], [15, 44], [38, 20], [62, 20]],
  "4-3-3": [[50, 88], [83, 69], [64, 72], [36, 72], [17, 69], [50, 54], [33, 45], [67, 45], [16, 21], [50, 17], [84, 21]],
  "4-2-3-1": [[50, 88], [83, 69], [64, 72], [36, 72], [17, 69], [39, 55], [61, 55], [17, 36], [50, 41], [83, 36], [50, 16]],
  "3-5-2": [[50, 88], [27, 70], [50, 72], [73, 70], [12, 44], [34, 48], [50, 57], [66, 48], [88, 44], [38, 20], [62, 20]],
  "5-3-2": [[50, 88], [11, 63], [31, 71], [50, 72], [69, 71], [89, 63], [31, 46], [50, 53], [69, 46], [38, 20], [62, 20]],
  "4-5-1": [[50, 88], [83, 69], [64, 72], [36, 72], [17, 69], [13, 43], [34, 47], [50, 55], [66, 47], [87, 43], [50, 16]],
};
// 首发的球场 (战术页、主页预览) 竖着画、往上攻 (R-158), 直接用上面的坐标; 场上指令那三个标签横着画 (MI_PITCH_L), 画的时候转过来
// 球场上的一张球员卡 (预览和调整页共用): 总评 + 槽位, 脸, 名字
// 和服务端 tactics.malus 同值 (R-66): 前端只管显示打折预览, 真正的扣分在后端 apply 里。test_web 锁死。
const TAC_FAM = { SAME: 0, LINE: -2, NEAR: -6, FAR: -12, GK: -30 };
const TAC_BENCH_N = 12;
function tacMalus(got, want) {
  if (got === want) return TAC_FAM.SAME;
  if (got === "GK" || want === "GK") return TAC_FAM.GK;
  const lg = TAC_LINE_OF[got] || "MID", lw = TAC_LINE_OF[want] || "MID";
  if (lg === lw) return TAC_FAM.LINE;
  const pair = lg < lw ? lg + lw : lw + lg;
  return (pair === "DEFMID" || pair === "FWDMID") ? TAC_FAM.NEAR : TAC_FAM.FAR;
}

function tacCard(p, code, team, dot = "", badges = "") {
  return `<span class="tac-ovr">${p.overall ?? ""}<i>${esc(posL(code))}</i></span>`
    + `<img class="face" src="${img("face", p.pid)}" loading="lazy" ${faceErr(team)} alt="">`
    + `<span class="tac-nm">${pname(p)}</span>${dot}${badges ? `<span class="tac-badges">${badges}</span>` : ""}`;
}
// 「下一场」右侧的战术预览: 阵型 + 自动 / 手动 + 球场站位 (顶替的人描边, 下面写谁替了谁)。整块是一个焦点, 手柄移过来按确认进调整页。
// 只给面板, 外面由 sideFlip 包 (R-137: 和对手情报两层)
function tacticsSide(f) {
  const tc = f.tactics;
  if (!tc || !tc.xi || !tc.xi.length) return "";
  const mine = tc.nation ?? state.career.user_team;
  const coords = TAC_PITCH[tc.formation] || TAC_PITCH["4-4-2"];
  const outName = {};
  for (const k of ["home", "away"]) for (const x of (f.absent || {})[k] || []) outName[x.pid] = x;
  const filled = tc.xi.filter((p) => p.manual_pid).map((p) => {
    const a = outName[p.manual_pid];
    return `<div class="tac-sub">${esc(tf("tac-filled-line", { a: a ? dispPlayer(a).main : "?", b: dispPlayer(p).main }))}</div>`;
  }).join("");
  const nt = tc.nation != null;            // 你执教的国家队 (R-71): 点了进征召页
  return (`<div class="hero-panel tac-side" tabindex="0" role="button" data-act="${nt ? "open-callup" : "open-tactics"}" aria-label="${esc(t(nt ? "nt-callup" : "tac-adjust"))}">
    <h2 class="panel-head">${esc(tc.formation)} <span class="tag">${t(tc.mode === "manual" ? "tac-manual" : tc.mode === "rot" ? "tac-rot" : "tac-auto")}</span><span class="muted tac-open">${t(nt ? "nt-callup" : "tac-open")}</span></h2>
    <div class="tac-prev-wrap"><div class="tac-pitch prev">${MI_PITCH_P}${tc.xi.map((p, i) => {
      const [x, y] = coords[i] || [50, 50];
      const off = (p.fam ?? 0) < 0;   // 错线才描金 (R-68): overall 还扣了体能, 不能拿 base 比
      const cut = p.base != null && p.overall != null && p.overall < p.base;
      const tip = `${dispPlayer(p).main} · ${posL(p.position)} · ${cut ? `${p.base}→${p.overall}` : (p.overall ?? "")}${off ? ` (${tf("tac-fam-tip", { m: p.fam })})` : ""}${p.manual_pid ? " · " + t("tac-filled") : ""}`;
      // 竖着画、往上攻 (R-158): 和战术页的首发同一个方向
      return `<span class="tac-slot${p.manual_pid ? " dep" : ""}${off ? " warn" : ""}" style="left:${x}%;top:${y}%" title="${esc(tip)}">${tacCard(p, p.code, mine)}</span>`;
    }).join("")}</div></div>${filled}</div>`);
}
// 「下一场」按 X 的对手情报 (R-137): 排名和近况、最近 5 场 (所有赛事)、本季进球前三、本季上次交手
function intelPanel(f) {
  const x = f.intel;
  if (!x) return "";
  const opp = x.team;
  const row = state.table.find((r) => r.team === opp);
  const wdl = (fx) => { const r = fx.result, a = fx.home === opp ? r.home_goals : r.away_goals, b = fx.home === opp ? r.away_goals : r.home_goals; return a > b ? "W" : a < b ? "L" : "D"; };
  const line = (k, v) => `<div class="ix-line"><span>${k}</span>${v}</div>`;
  const goals = x.scorers.map((p) => `<div class="tr-row">${face(p.pid, opp)}<div class="grow">${pname(p)} <span class="muted">${esc(posL(p.position))}</span></div><span class="n">${p.goals}</span></div>`).join("");
  return xPanel(`${emblem(opp, "sm")}${esc(teamName(opp))} <span class="muted">${t("nx-intel")}</span>`,
    (row && row.played ? line(isWorld() ? leagueName(state.career.league) : t("standings"), `<b class="n">${tf("pos-pts", { p: row.position, pts: row.points })}</b>`) : "")
    + (x.recent.length ? line(t("nx-form"), formHtml([...x.recent].reverse().map(wdl))) : "")
    + `<h3 class="panel-head sub-head">${t("nx-recent")}</h3>${x.recent.length ? `<div class="results">${resultsRows(x.recent)}</div>` : xEmpty("nx-none")}`
    + `<h3 class="panel-head sub-head">${t("nx-goals")}</h3>${goals || xEmpty("nx-goals-none")}`
    + (x.memory ? memoryIntel(x.memory, opp)
      : `<h3 class="panel-head sub-head">${t("nx-met")}</h3>${x.met ? `<div class="results">${resultsRows([x.met])}</div>` : xEmpty("nx-met-none")}`), "intel");
}

// ---- 存档的记忆 (R-162)
// 第几季的名字: 真实日历 2026/27 (本季、往季归档里有), 自选联赛「第 n 季」
function seasonName(s) {
  const c = state.career;
  if (s === c.season) return seasonTag();
  const h = (c.history || []).find((x) => x.season === s);
  return h && h.label ? h.label : tf("season", { n: s });
}
// 以后某一季的名字 (R-165 不败光环到哪季): 真实日历按本季的年份往后推, 自选联赛「第 n 季」
function seasonAt(s) {
  const m = isWorld() && /^(\d{4})\//.exec(state.career.season_label || "");
  if (!m) return seasonName(s);
  const y = Number(m[1]) + s - state.career.season;
  return `${y}/${String((y + 1) % 100).padStart(2, "0")}`;
}
const meetComp = (comp) => (comp ? compName(comp) : state.career.league_name || "");
const rivalTag = () => `<span class="fit-tag rival">${t("rival")}</span>`;
// 对手情报里记忆的那几块: 交手记录 (你执教以来, 跨赛季; 本季的点了进战报)、宿敌的理由、老朋友
function memoryIntel(m, opp) {
  const h = m.h2h, n = h.w + h.d + h.l;
  const meet = (x) => {
    const score = `${emblem(x.my, "sm")}<b class="n">${x.gf}–${x.ga}</b>${x.pens ? `<span class="muted">(${x.pens[0]}–${x.pens[1]})</span>` : ""}${emblem(x.opp, "sm")}`;
    const at = x.fid ? ` tabindex="0" role="button" data-fixture="${esc(x.fid)}"` : "";
    return `<div class="ix-line meet${x.fid ? " click" : ""}"${at}><span>${esc(seasonName(x.s))} · ${x.comp ? compBadge(x.comp, "xs") : ""}${esc(meetComp(x.comp))}</span><span class="meet-s">${score}${formHtml([x.gf > x.ga ? "W" : x.gf < x.ga ? "L" : "D"])}</span></div>`;
  };
  let out = `<h3 class="panel-head sub-head">${t("nx-h2h")}</h3>`
    + (n ? `<div class="ix-line"><span>${esc(tf("nx-h2h-wdl", h))}</span></div>${h.last.map(meet).join("")}` : xEmpty("nx-h2h-none"));
  if (m.rival) {
    const sep = lang === "zh" ? "、" : ", ";
    const why = (w) => w.k === "ko" ? tf("rv-ko", { s: esc(seasonName(w.s)), c: esc(meetComp(w.comp)), n: w.n })
      : w.k === "race" ? tf("rv-race", { s: esc(seasonName(w.s)) })
      : w.k === "rout" ? tf("rv-rout", { s: esc(seasonName(w.s)), c: esc(meetComp(w.comp)), gf: w.gf, ga: w.ga })
      : tf("rv-poach", { p: w.p.map((p) => esc(dispPlayer(p).main)).join(sep) });
    out += `<h3 class="panel-head sub-head">${t("nx-rival")} ${rivalTag()}</h3>${m.rival.why.map((w) => `<div class="ix-line"><span>${why(w)}</span></div>`).join("")}`;
  }
  if (m.old.length) {
    out += `<h3 class="panel-head sub-head">${t("nx-old")}</h3>` + m.old.map((p) => `<div class="tr-row">${face(p.pid, opp)}<div class="grow">${pname(p)}</div>`
      + `<span class="muted">${esc(p.apps ? tf("old-apps", { a: p.apps, g: p.goals }) : tf("old-left", { s: seasonName(p.left) }))}</span></div>`).join("");
  }
  return out;
}
// 「下一场」左边一句: 为你踢过的人这次站在对面 (R-162)
function oldNote(f) {
  const m = f.intel && f.intel.memory;
  if (!m || !m.old.length) return "";
  const names = m.old.slice(0, 3).map((p) => `<b>${esc(dispPlayer(p).main)}</b>`).join(lang === "zh" ? "、" : ", ");
  return `<p class="hero-note">${tf("old-note", { p: names })}</p>`;
}
const msText = (m) => (m.what === "apps" ? tf("ms-apps", { n: m.n }) : m.what === "debut" ? t("ms-debut") : m.n === 1 ? t("ms-goals-1") : tf("ms-goals", { n: m.n }));

// 「这场之后」(R-161): 上一场带来了什么 —— 名次、信任度、心情、伤停、里程碑。放在「下一场」中间 (左边对阵、右边竖着的阵容单之间, R-158 空出来的地方)。
// 整块一个焦点, 按 A / 点击进这场的战报; 里面的头像不单独可点 (焦点不往里钻)
function afterPanel() {
  const a = state.after;
  if (!a || !a.fixture) return "";
  const f = a.fixture;
  const delta = (b, x, low = false) => {
    if (b == null || x == null || b === x) return "";
    const up = low ? x < b : x > b;
    return `<span class="af-d ${up ? "up" : "down"}">${low ? (up ? "▲" : "▼") : x > b ? "+" : "−"}${Math.abs(x - b)}</span>`;
  };
  const line = (k, v) => `<div class="ix-line"><span>${k}</span><span class="af-v">${v}</span></div>`;
  const who = (p, tail) => `<div class="af-p"><img class="face" src="${img("face", p.pid)}" loading="lazy" ${faceErr(a.team)} alt="">`
    + `<span class="af-nm">${esc(dispPlayer(p).main)}</span><span class="af-t">${tail}</span></div>`;
  let body = "";
  if (a.pos && a.pos[1] != null) body += line(t("af-pos"), `<b class="n">${a.pos[1]}</b>${delta(a.pos[0], a.pos[1], true)}`);
  if (a.conf) {
    const [b, x] = a.conf.map(Math.round);
    body += line(t("af-conf"), `<b class="n">${x}</b>${delta(b, x)}`);
  }
  if (a.team_mood) {
    const [b, x] = a.team_mood.map(Math.round);
    body += line(t("af-mood"), `<b class="n">${x}</b>${delta(b, x)}`);
    body += a.mood.map((p) => who(p, `${Math.round(p.b)} → <b class="n">${Math.round(p.a)}</b>`)).join("");
  }
  const hurt = a.inj.map((p) => who(p, p.fit && p.fit.inj ? `<span class="fit-tag inj">${t("fit-inj")}</span>${esc(injWhen(p.fit.inj))}` : `<span class="fit-tag inj">${t("fit-inj")}</span>`))
    .concat(a.bans.map((p) => who(p, `<span class="fit-tag ban">${t("fit-ban")}</span>${esc(banText(p))}`)));
  if (hurt.length) body += `<h3 class="panel-head sub-head">${t("af-hurt")}</h3>${hurt.join("")}`;
  // 下一场再吃一张黄牌就停赛的人 (R-164): 只看下一场那项赛事的黄牌 (各项赛事分开算, 自选联赛只有 "L"); 下一场是国家队的就不列
  const nx = state.next;
  const yel = nx && [nx.home, nx.away].includes(state.career.user_team)
    ? (state.yellow_watch || []).filter((x) => x.comp === (nx.comp || "L")) : [];
  if (yel.length) body += `<h3 class="panel-head sub-head">${t("af-yellow")}</h3>${yel.map((p) => who(p, `<span class="fit-tag ban">${t("fit-yc")}</span>${esc(tf("hp-yc", { n: p.yellows }))}`)).join("")}`;
  if (a.ms.length) body += `<h3 class="panel-head sub-head">${t("af-ms")}</h3>${a.ms.map((m) => who(m, esc(msText(m)))).join("")}`;
  const when = isWorld() ? `${esc(fxLabel(f))} · ${esc(fmtDate(f.date, false))}` : f.comp ? esc(fxLabel(f)) : tf("round-tag", { n: f.round });
  return `<div class="hero-after"><div class="hero-panel af-panel" tabindex="0" role="button" data-fixture="${esc(f.id)}" aria-label="${esc(t("af-open"))}">
    <h2 class="panel-head">${t("af-title")}</h2>
    <div class="af-head">${f.comp ? compBadge(f.comp, "xs") : ""}<span>${when}</span></div>
    <div class="af-score">${emblem(a.team)}<b class="n">${a.gf}–${a.ga}</b>${a.pens ? `<span class="muted">(${a.pens[0]}–${a.pens[1]})</span>` : ""}${emblem(a.opp)}${formHtml([a.gf > a.ga ? "W" : a.gf < a.ga ? "L" : "D"])}${a.rival ? rivalTag() : ""}</div>
    <div class="af-body">${body || `<p class="muted">${t("af-quiet")}</p>`}</div></div></div>`;
}

// 游戏里的阵容 (R-22): 宿主开着影子 dt200 时, 开球会把两队伤停的人在游戏里换下去 (写完游戏重读);
// 没开时只能提醒你自己在游戏里调
function ingameNote(f, absent, mineOut) {
  const ig = state.ingame || {};
  if (!ig.enabled) return mineOut ? `<p class="hero-note">${t("absent-hint")}</p>` : "";
  const last = ig.last && ig.last.fixture === f.id ? ig.last : null;
  if (last && (last.changed || []).length) {
    return `<p class="hero-note">${last.reload_ms != null ? tf("ingame-done", { ms: last.reload_ms }) : t("ingame-queued")}</p>`;
  }
  if (last && last.error) return `<p class="hero-note buff">${esc(tf("ingame-fail", { e: igErr(last.error) }))}</p>`;
  return (absent.home || []).length + (absent.away || []).length ? `<p class="hero-note">${t("ingame-on")}</p>` : "";
}

// 连胜暗改 (R-16): 规则和进度明着写在「下一场」里, 不再悄悄加
// R-181: 三种加法 (更拼 / +10 / 关), 说明后面一个按钮点一下换一种
function buffNote() {
  const c = state.career, rule = c.buff_rule;
  if (!rule || !c.streak) return "";
  const m = rule.mode || "fierce", fx = m === "fierce" ? "-fierce" : "";   // 没给就按服务端的默认 (BUFF.DEFAULT_MODE)
  const btn = ` <button class="pill compact quiet-pill" data-act="buff-mode" title="${esc(t("buff-mode-tip"))}">${t("buff-mode-" + m)}</button>`;
  if (m === "off") return `<p class="hero-note">${tf("buff-off-note", { n: c.streak })}${btn}</p>`;
  // buff_next: 下一场真的加不加 (服务端按 league/buff.opponent 算); 你带国家队踢的不加, 不能只看连胜数
  if (c.streak >= rule.threshold) {
    return c.buff_next ? `<p class="hero-note buff">${tf("buff-on" + fx, { n: c.streak, d: rule.delta })}${btn}</p>`
      : `<p class="hero-note">${tf("buff-nt" + fx, { n: c.streak, d: rule.delta })}${btn}</p>`;
  }
  return `<p class="hero-note">${tf("buff-soon" + fx, { n: c.streak, k: rule.threshold - c.streak, d: rule.delta })}${btn}</p>`;
}
async function buffMode() {
  const rule = state.career.buff_rule;
  if (busy || !rule) return;
  const modes = rule.modes || ["fierce", "plus10", "off"];
  const next = modes[(modes.indexOf(rule.mode) + 1) % modes.length];
  busy = true;
  try {
    const r = await api("/api/opts/streak", { mode: next });
    state = r.state;
    render();
    toast(tf("buff-mode-done", { m: t("buff-mode-" + next) }), 3000, true);
  } catch (e) {
    toast(e.message);
  } finally {
    busy = false;
  }
}


function heroTable() {
  const me = myRow();
  const top = state.table[0], second = state.table[1];
  const gap = me.position === 1 ? tf("lead-by", { n: me.points - (second ? second.points : 0) }) : tf("behind", { n: top.points - me.points });
  const N = 6;   // 预览: 前 6 名, 我不在里面就在后面补我那一行
  const rows = state.table.slice(0, N);
  if (me.position > N) {
    if (me.position > N + 1) rows.push(null);
    rows.push(me);
  }
  return heroInfo(`<div class="hero-kicker">${t("standings")}</div>
    <h1 class="hero-title">${esc(teamName(me.team))} · ${tf("pos-pts", { p: me.position, pts: me.points })}</h1>
    <div class="hero-meta">${gap}</div>
    <div class="hero-actions"><button class="pill pad-dup" data-act="open-table">${t("open-table")}</button>${state.last_round ? `<button class="pill" data-act="history">${t("history")}</button>` : ""}${isWorld() ? `<button class="pill" data-act="calendar">${t("calendar")}</button>` : ""}
      ${state.last_round ? flipBtn("hub-table", t("results"), t("standings")) : ""}</div>
    ${lastResultLine()}`)
    + heroSide(state.last_round ? flipHtml("hub-table", `<div class="hero-panel scroller">${standingsTable(rows)}</div>`, resultsPanel(), t("results"), t("standings"))
      : `<div class="hero-panel scroller">${standingsTable(rows)}</div>`);
}
// 积分榜上弹出的赛果 (R-136, 原来「赛果」图块的那块): 最近一轮, 标题写哪一轮
function resultsPanel() {
  const lr = state.last_round;
  const lab = lr.comp ? `${esc(compName(lr.comp))} · ${esc(stageName(lr))}` : tf("round-results", { n: lr.round });
  return `<h2 class="panel-head flip-head">${lr.comp ? compBadge(lr.comp, "xs") : ""}${lab}</h2><div class="hero-panel results scroller">${resultsRows(lr.fixtures)}</div>`;
}
// 我上一场的比分 (原来「赛果」图块的标题): 积分榜详情里一行
function lastResultLine() {
  const f = myLastFixture(), r = f && f.result;
  return r ? `<p class="hero-note">${t("tile-results")}：${esc(teamName(f.home))} <b class="n">${r.home_goals}–${r.away_goals}</b> ${esc(teamName(f.away))}</p>` : "";
}



// 换栏目: 图块立刻变, 详情和背景等停下来再画 (连着按的时候不一格一格重画)
function selectTile(k) {
  if (k === hubKey) return;
  hubKey = k;
  for (const key of [...flipOpen]) if (key.startsWith("hub-")) flipOpen.delete(key);   // 换栏目: 主页上的弹出层收回 (R-136)
  document.querySelectorAll(".tile").forEach((el) => {
    const on = el.dataset.k === k;
    el.classList.toggle("on", on);
    el.setAttribute("aria-selected", on);
    el.toggleAttribute("data-nav-default", on);
  });
  clearTimeout(selectTile.timer);
  selectTile.timer = setTimeout(showHero, 60);
}
function showHero() {
  selectTile.timer = 0;
  const sec = hubSections().find((x) => x.k === hubKey);
  const hero = $("#hero");
  if (!sec || !hero) return;
  const inside = hero.contains(document.activeElement) ? focusKey(document.activeElement) : null;
  hero.innerHTML = sec.hero();
  const M = motion();
  if (M) {
    const fx = { x: 20, opacity: 0, duration: 0.36, ease: "power3.out", clearProps: "transform,opacity" };
    M.from(hero.children, { ...fx, stagger: 0.06 });
    const info = $(".hero-info", hero);
    if (info) M.from(info.children, { ...fx, stagger: (i) => Math.min(i, 3) * 0.03 });
  }
  enterFx(hero);
  prepHero();
  setBackdrop(sec.bg());
  if (inside) {
    const el = $(inside, hero);
    if (el) UI.focus(el, true);
    else UI.focusDefault(hero);
  }
}
// 换栏目后详情还在等着画时就要离开图块那一排: 先画完 (在图块之间左右走不用, 照样等停下来再画)
function flushHero(dir) {
  if (!selectTile.timer) return;
  if ((dir === "left" || dir === "right") && document.activeElement && document.activeElement.matches(".tile")) return;
  clearTimeout(selectTile.timer);
  showHero();
}
function hubStep(d) {
  const tiles = [...document.querySelectorAll(".tile")];
  if (!tiles.length) return UI.sound("edge");
  const i = tiles.findIndex((x) => x.dataset.k === hubKey);
  const next = tiles[(i + d + tiles.length) % tiles.length];     // 到头绕到另一头 (R-72)
  selectTile(next.dataset.k);
  UI.focus(next);
}
// LT / RT (PgUp / PgDn) 在图块上: 一次翻一屏 (屏幕上露出几个跳几个, 留一个接上); 已经在头 / 尾就绕到另一头 (R-72)
function tilesPage(d) {
  const cur = document.activeElement;
  if (!cur || !cur.matches || !cur.matches(".tile") || !$("#modal").hidden || ovOpen()) return false;
  const tiles = [...document.querySelectorAll(".tile")];
  const box = $(".tiles").getBoundingClientRect();
  const seen = tiles.filter((x) => { const r = x.getBoundingClientRect(); return r.left >= box.left - 2 && r.right <= box.right + 2; }).length;
  const i = tiles.indexOf(cur), last = tiles.length - 1;
  const j = d > 0 ? (i === last ? 0 : Math.min(last, i + Math.max(1, seen - 1))) : (i === 0 ? last : Math.max(0, i - Math.max(1, seen - 1)));
  UI.focus(tiles[j]);
  return true;
}
function tilesEdge(d) {
  const cur = document.activeElement;
  if (!cur || !cur.matches || !cur.matches(".tile") || !$("#modal").hidden || ovOpen()) return false;
  const tiles = [...document.querySelectorAll(".tile")];
  UI.focus(tiles[d > 0 ? tiles.length - 1 : 0]);
  return true;
}

// 全部栏目 (R-72): View 键 / Tab / 顶栏按钮, 主页上叠一层所有图块的网格, 方向键选、确认跳过去、返回关上
const ovOpen = () => { const o = $("#overview"); return !!o && !o.hidden; };
function openOverview() {
  const o = $("#overview");
  const secs = hubSections();
  o.innerHTML = `<div class="ov-box" role="dialog" aria-modal="true" aria-labelledby="ov-title">
    <h2 class="ov-title" id="ov-title">${t("ov-title")} <span class="muted">${esc(t("ov-sub"))}</span></h2>
    <div class="ov-grid" data-nav-group="ov">${secs.map((x) => `<button class="ov-item${x.k === hubKey ? " on" : ""}${x.live ? " live" : ""}" data-ov="${x.k}"${x.k === hubKey ? " data-nav-default" : ""}>
      <span class="tile-face">${x.tile()}${x.badge ? `<span class="tile-badge" aria-label="${esc(tf("todo-n", { n: x.badge }))}">${x.badge}</span>` : ""}</span>
      <span class="ov-cap">${esc(x.cap)}</span></button>`).join("")}</div></div>`;
  o.hidden = false;
  const M = motion();
  if (M) {
    M.from(o, { opacity: 0, duration: 0.18, ease: "power2.out", clearProps: "opacity" });
    M.from($(".ov-box", o), { opacity: 0, scale: 0.95, duration: 0.22, ease: "power3.out", clearProps: "transform,opacity" });
    M.from(o.querySelectorAll(".ov-item"), { y: 14, opacity: 0, duration: 0.3, ease: "power3.out", stagger: 0.018, delay: 0.04, clearProps: "transform,opacity" });
  }
  o.querySelectorAll("[data-ov]").forEach((b) => b.addEventListener("click", () => ovGo(b.dataset.ov)));
  if (UI.mode !== "pointer") UI.focusDefault(o);
  UI.sound("ok");
  renderHints();
}
function closeOverview(back = true) {
  const o = $("#overview");
  if (!o || o.hidden) return;
  o.hidden = true;
  o.innerHTML = "";
  if (back) {
    UI.sound("back");
    const tile = $(".tile.on");
    if (tile && UI.mode !== "pointer") UI.focus(tile, true);
  }
  renderHints();
}
function ovGo(k) {
  closeOverview(false);
  selectTile(k);
  const tile = $(`.tile[data-k="${CSS.escape(k)}"]`);
  if (!tile) return;
  if (UI.mode !== "pointer") UI.focus(tile, true);
  else tile.scrollIntoView({ behavior: UI.reduced ? "auto" : "smooth", block: "nearest", inline: "center" });
}

// 背景: 两层轮流, 新的一层载好再淡入, 旧的淡出
let bdTeam = null, bdSide = 0;
function setBackdrop(tid, instant = false) {
  const layers = $("#app").querySelectorAll(".backdrop .bd");
  if (layers.length < 2 || tid === bdTeam) return;
  bdTeam = tid;
  if (tid == null) {
    layers.forEach((l) => l.classList.remove("on"));
    return;
  }
  bdSide = 1 - bdSide;
  const on = layers[bdSide], off = layers[1 - bdSide];
  const src = bgSrc(tid);
  on.innerHTML = `${glowImg(src)}<img class="mark" src="${src}" alt="">`;
  const show = () => {
    if (instant) on.style.transition = "none";
    on.classList.add("on");
    off.classList.remove("on");
    if (instant) requestAnimationFrame(() => (on.style.transition = ""));
  };
  const im = on.querySelector("img");
  if (im.complete) show();
  else im.onload = im.onerror = show;
}

function tickClock() {
  const now = new Date().toLocaleTimeString(NAME_LANGS[lang].locale, { hour: "2-digit", minute: "2-digit" });
  document.querySelectorAll(".clock").forEach((el) => (el.textContent = now));
}
setInterval(tickClock, 15000);

function resultsRows(fixtures) {
  const mine = state.career.user_team;
  return fixtures.map((f) => {
    const r = f.result;
    const isMine = f.home === mine || f.away === mine;
    return `<div class="row ${isMine ? "mine" : ""}" tabindex="0" role="button" data-fixture="${f.id}">
      <div class="h">${esc(teamName(f.home))} ${emblem(f.home)}</div>
      <div class="s">${r ? `${r.home_goals} - ${r.away_goals}` : "-"}</div>
      <div class="a">${emblem(f.away)} ${esc(teamName(f.away))}${r && r.source !== "sim" ? `<span class="tag">${sourceTag(r.source)}</span>` : ""}</div>
    </div>`;
  }).join("");
}


// rows 里的 null = 中间省掉了几名 (主页预览: 前几名 + 我的那一行)。
// focusMine: 完整页面里手柄一进来就停在我的那一行
function standingsTable(rows, focusMine = false) {
  const mine = state.career.user_team;
  return `<table class="standings">
    <tr><th class="pos">#</th><th>${t("th-team")}</th><th class="num">${t("th-p")}</th><th class="num">${t("th-w")}</th><th class="num">${t("th-d")}</th><th class="num">${t("th-l")}</th>
      <th class="num">${t("th-gf")}</th><th class="num">${t("th-ga")}</th><th class="num">${t("th-gd")}</th><th class="num">${t("th-pts")}</th><th>${t("th-form")}</th></tr>
    ${rows.map((r) => (r ? `<tr class="click ${r.team === mine ? "mine" : ""}" tabindex="0" data-team="${r.team}"${focusMine && r.team === mine ? " data-nav-default" : ""}>
      <td class="pos">${r.position}</td><td><div class="teamcell">${emblem(r.team)}<span role="link" title="${esc(teamName(r.team))}">${esc(teamName(r.team))}</span>${moveHtml(r.move)}${fxTags(r.team)}</div></td>
      <td class="num">${r.played}</td><td class="num">${r.won}</td><td class="num">${r.drawn}</td><td class="num">${r.lost}</td>
      <td class="num">${r.gf}</td><td class="num">${r.ga}</td><td class="num">${r.gd > 0 ? "+" : ""}${r.gd}</td>
      <td class="num"><b>${r.points}</b></td><td>${formHtml(r.form || [])}</td>
    </tr>` : `<tr class="gap"><td colspan="11">⋯</td></tr>`)).join("")}
  </table>`;
}

// 射手榜 / 助攻榜共用: field 是加粗的那一列, 另一项淡一点跟在后面。
// compact: 窄栏里球队并进球员那一格当第二行, 省一列。from: 第一行是第几名减一 (领奖台下面接着列时用)
function scorersTable(rows, field = "goals", compact = false, from = 0) {
  const other = field === "goals" ? "assists" : "goals";
  const head = (k) => t(k === "goals" ? "th-goals" : "th-assists");
  const mine = state.career.user_team;
  const who = (p) => compact
    ? `<td><div>${esc(dispPlayer(p).main)}</div><div class="teamline">${emblem(p.team, "sm")}${esc(teamName(p.team))}</div></td>`
    : `<td>${esc(dispPlayer(p).main)}</td><td><div class="teamcell">${emblem(p.team)}${esc(teamName(p.team))}</div></td>`;
  return `<table${compact ? ' class="compact"' : ""}>
    <tr><th class="pos">#</th><th></th><th>${t("th-player")}</th>${compact ? "" : `<th>${t("th-team")}</th>`}<th class="num">${head(field)}</th><th class="num">${head(other)}</th></tr>
    ${rows.map((p, i) => `<tr${p.team === mine ? ' class="mine"' : ""}><td class="pos">${from + i + 1}</td><td>${face(p.pid, p.team)}</td>${who(p)}
      <td class="num"><b>${p[field] || 0}</b></td><td class="num muted">${p[other] || ""}</td></tr>`).join("")}
  </table>`;
}

// 榜单 / 领奖台上的一张卡。卡面按球员挑 (/img/pcard/: 他本人的卡, 基础卡就挑同一个人的 Big Time 等, 见 GameData.display_card),
// 没有素材是头像卡。你的人换了卡 (R-34) 就直接按那张卡取: 地址和分层缓存都跟着变, 不会还是浏览器缓存的旧卡
function boardCard(p, opts) {
  const card = (state.career && state.career.cards && state.career.cards[p.pid]) || p.pid;
  return gameCard({ pid: p.pid, card, name: p.name, roman: p.roman, team: p.team, still: img("pcard", card) }, opts);
}

// 领奖台 (R-19): 榜单前三名用游戏球员卡站成 2-1-3, 第一名大一号, 三张都在动。
// live: 放在弹出层里被盖住的那层给 "off" (R-137); data-flive 标出这些卡, 换层时 flipSet 跟着开 / 关
function podiumHtml(rows, field, live = "always") {
  const other = field === "goals" ? "assists" : "goals";
  const unit = (k) => t(k === "goals" ? "unit-goals" : "unit-assists");
  const mine = state.career.user_team;
  const top = rows.slice(0, 3).map((p, i) => ({ p, i }));
  const order = [top[1], top[0], top[2]].filter(Boolean);
  return `<div class="podium">${order.map(({ p, i }) => `
    <figure class="pod r${i + 1}${p.team === mine ? " mine" : ""}">
      ${boardCard(p, { live, extra: " data-flive" })}
      <figcaption>
        <div class="pod-line"><span class="pod-rank">${i + 1}</span><b class="pod-num">${p[field] || 0}</b><span class="pod-unit">${unit(field)}</span>${p[other] ? `<span class="pod-other">${p[other]} ${unit(other)}</span>` : ""}</div>
        <div class="pod-name">${esc(dispPlayer(p).main)}</div>
        <div class="pod-team">${emblem(p.team, "sm")}<span>${esc(teamName(p.team))}</span></div>
      </figcaption>
    </figure>`).join("")}</div>`;
}

// ------------------------------------------------------------ 完整页面 (一屏一页, R-20)
// 积分榜 / 历史对局 / 赛历 (R-144): 一页三个标签, LB / RB 换; 自选联赛没有日历, 只有前两个
function openStandings(nav = "push", tab = "table") {
  openSeq++;
  delete $("#modal").dataset.player;
  const me = myRow(), top = state.table[0];
  const meta = `${esc(teamName(top.team))} ${tf("pos-pts", { p: 1, pts: top.points })}${me.team === top.team ? "" : ` · ${esc(teamName(me.team))} ${tf("pos-pts", { p: me.position, pts: me.points })}`}`;
  // R-136: 和主页一样, 按 X (或点「赛果」) 最近一轮的赛果从右边滑出来盖住积分榜, B 收回
  if (nav === "push") flipOpen.delete("page-table");
  const view = { label: () => t("standings"), reopen: (n) => openStandings(n), ui: { tab } };
  const tabs = [{ k: "table", label: t("standings"), html: tableTab, after: centerMine },
    historyTab(view)];
  if (isWorld()) tabs.push(calendarTab());
  view.tabs = tabs;
  openModal(glowHtml(leagueBg() ?? top.team) + pageHead(t("standings"), leagueKicker(), meta), true, view, nav);
}
function tableTab() {
  const lr = state.last_round;
  const head = lr ? `<div class="tm-bar">${flipBtn("page-table", t("results"), t("standings"))}</div>` : "";
  const body = lr ? flipHtml("page-table", scroller(standingsTable(state.table, true)), resultsPanel(), t("results"), t("standings"), "page-flip")
    : scroller(standingsTable(state.table, true));
  return `<section class="panel fill">${head}${body}</section>`;
}
const openHistory = (nav = "push") => openStandings(nav, "history");
const openCalendar = (nav = "push") => openStandings(nav, isWorld() ? "calendar" : "table");

// 射手榜、助攻榜是一页的两个标签: 左边领奖台, 右边整张表 (在自己的面板里滚)
function openBoard(field, nav = "push") {
  openSeq++;
  delete $("#modal").dataset.player;
  const boards = [["goals", "scorers", state.scorers || []], ["assists", "assisters", state.assisters || []]]
    .filter(([k, , rows]) => rows.length || k === field);
  const tabs = boards.map(([k, title, rows]) => ({ k, label: t(title),
    html: () => (rows.length ? `<div class="cols board-cols" data-nav-sides><section class="podium-stage">${podiumHtml(rows, k)}</section>${fillPanel(scorersTable(rows, k))}</div>`
      : `<section class="panel"><div class="empty">${t("no-data")}</div></section>`),
    after: (pane) => { if (rows[0]) swapGlow($("#modal-body"), rows[0].team); } }));
  const lead = (field === "goals" ? state.scorers : state.assisters || [])[0];
  openModal(glowHtml(lead && lead.team) + pageHead(t("boards"), leagueKicker()), true,
    { label: () => t("boards"), reopen: (n) => openBoard(field, n), tabs, ui: { tab: field } }, nav);
}


// 历史对局 (积分榜页的标签, R-144): 左边踢过的轮次 (最近的在上), 右边那一轮的赛果。切到这个标签才去要
function historyTab(view) {   // view.ui 由 openModal 换成新的 (带上退回时记的), 用时再取
  let rounds = [];
  const label = (r) => (r.comp ? `${esc(compName(r.comp))} · ${esc(stageName(r))}` : tf("round-tag", { n: r.round }));
  return { k: "history", label: t("history"),
    html: async () => {
      rounds = (await api("/api/history")).rounds;
      const items = rounds.map((r) => ({ label: label(r), sub: r.date ? esc(fmtDate(r.date)) : "", badge: myResultBadge(r.fixtures) }));
      return rounds.length ? mdHtml(items, Math.min(view.ui.round ?? 0, rounds.length - 1)) : `<section class="panel"><div class="empty">${t("no-history")}</div></section>`;
    },
    after: (pane, restored) => bindMd(pane, view.ui, "round", rounds.length, (i) => `<h2 class="panel-head">${label(rounds[i])}${rounds[i].date ? ` <span class="muted">${esc(fmtDate(rounds[i].date))}</span>` : ""}</h2>
      ${scroller(`<div class="results">${resultsRows(rounds[i].fixtures)}</div>`)}`, restored) };
}

// 往季: 一个赛季一个标签 (最近的在前), 左边最终积分榜, 右边射手 / 助攻前五
async function openSeasons(nav = "push") {
  const seq = ++openSeq;
  let s;
  try {
    s = await api("/api/seasons");
  } catch (e) {
    return toast(e.message);
  }
  if (seq !== openSeq) return;
  delete $("#modal").dataset.player;
  const list = [...s.seasons].reverse();
  const pane = (x) => `<div class="season-head">${emblem(x.champion, "md")}
      <div><div class="st">${x.league ? `${esc(leagueName(x.league))} · ` : ""}${tf("season", { n: x.season })} · ${t("champion")}${esc(teamName(x.champion))}</div>
        ${x.user_position ? `<div class="muted">${x.user_team != null && x.user_team !== state.career.user_team ? `${emblem(x.user_team, "sm")} ${esc(teamName(x.user_team))} · ` : ""}${tf("my-finish", { n: x.user_position })}</div>` : ""}</div></div>
    <div class="cols season-cols" data-nav-sides>
      ${fillPanel(standingsTable(x.table), `<h2 class="panel-head">${t("final-table")}</h2>`)}
      ${fillPanel(`${x.scorers.length ? `<h2 class="panel-head">${t("scorers")} <span class="muted">${t("top-5")}</span></h2>${scorersTable(x.scorers.slice(0, 5))}` : ""}
        ${(x.assisters || []).length ? `<h2 class="panel-head">${t("assisters")} <span class="muted">${t("top-5")}</span></h2>${scorersTable(x.assisters.slice(0, 5), "assists")}` : ""}
        ${seasonHonorsHtml(x.honors)}
        ${x.board ? `<h2 class="panel-head sub-head">${tf("sl-board", { p: x.board.position, t: x.board.target })} <span class="muted">${t(x.board.met ? "nw-verdict-met" : "nw-verdict-miss")} · ${t("bd-conf")} ${Math.round(x.board.conf)}</span></h2>` : ""}
        ${seasonGrowthHtml(x.growth)}${seasonLifeHtml(x.life)}`)}
    </div>`;
  const tabs = list.map((x) => ({ k: String(x.season), label: tf("season", { n: x.season }), html: () => pane(x),
    after: () => swapGlow($("#modal-body"), x.champion) }));
  openModal(glowHtml(list.length ? list[0].champion : state.career.user_team) + pageHead(t("seasons"), isWorld() ? "" : esc(state.career.league_name))
    + (list.length ? "" : pageBody(`<section class="panel"><div class="empty">${t("no-seasons")}</div></section>`)), true,
  { label: () => t("seasons"), reopen: (n) => openSeasons(n), tabs: list.length ? tabs : null }, nav);
}

// ------------------------------------------------------------ 真实日历生涯 (R-18) 的页面: 赛历、欧冠、杯赛、各国联赛、国家队
const monthTitle = (k) => new Date(k + "-15T12:00:00").toLocaleDateString(NAME_LANGS[lang].locale, { year: "numeric", month: "long" });
const dateRange = (a, b) => (b && b !== a ? `${fmtDate(a, false)} – ${fmtDate(b, false)}` : fmtDate(a));

function eventLabel(e) {
  if (e.kind === "intl") return `${t("ev-intl")}${e.comps && e.comps.length ? ` · ${e.comps.map((x) => intlName(x, true)).join("、")}` : ""}`;
  if (e.kind === "tournament") return tf("ev-tournament", { y: e.year, c: t("comp-" + e.comp) });
  return tf("ev-" + e.kind, { c: compName(e.comp) });
}

// 赛历 (积分榜页的标签, 只有真实日历, R-144): 整季我的每一场和国家队比赛日、决赛一条列表, 月份当小标题;
// 焦点和滚动停在还没踢的第一场 (以前一个月一个标签, LB / RB 让给了页面的标签)
function calendarTab() {
  return { k: "calendar", label: t("calendar"),
    html: async () => {
      const cal = await api("/api/world/calendar");
      const items = cal.fixtures.map((f) => ({ date: f.date, f })).concat(cal.events.map((e) => ({ date: e.date, e })));
      items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.e ? -1 : 1));
      if (!items.length) return `<section class="panel"><div class="empty">${t("no-data")}</div></section>`;
      const next = items.find((it) => it.f && !it.f.result);
      let month = "";
      const rows = items.map((it) => {
        const k = it.date.slice(0, 7), head = k !== month ? `<h3 class="cal-month">${esc(monthTitle(k))}</h3>` : "";
        month = k;
        if (it.f) return head + calFxRow(it.f, cal.today, it === next);
        const e = it.e;
        return head + `<div class="cal-row ev ${e.kind}"><span class="cal-d">${esc(dateRange(e.date, e.end))}</span><span class="cal-c">${esc(eventLabel(e))}</span></div>`;
      });
      return fillPanel(`<div class="cal">${rows.join("")}</div>`, `<h2 class="panel-head">${esc(state.career.season_label)} <span class="muted">${t("calendar-sub")}</span></h2>`);
    },
    after: (pane, restored) => { if (!restored) centerIn(pane.querySelector(".cal-row[data-nav-default]")); } };
}

// 一对淘汰赛: 每一回合一行 (点进战报), 下面一行总比分 / 谁晋级 / 怎么定的
function tieBlock(tie) {
  const bits = [];
  if (tie.legs.length > 1 && tie.agg) bits.push(`${esc(teamName(tie.a))} ${tie.agg[0]}–${tie.agg[1]} ${esc(teamName(tie.b))}`);
  if (tie.winner) bits.push(tf("through", { t: esc(teamName(tie.winner)) }));
  if (tie.decided_by === "seed") bits.push(t("by-seed"));
  if (tie.pending) bits.push(t("decide-title"));
  return `<div class="tie"><div class="results">${resultsRows(tie.legs)}</div>${bits.length ? `<div class="tie-sum">${bits.join(" · ")}</div>` : ""}</div>`;
}

function uclTable(rows, focusMine = false) {
  const mine = state.career.user_team;
  return `<table class="ucl-table">
    <tr><th class="pos">#</th><th>${t("th-team")}</th><th class="num">${t("th-p")}</th><th class="num">${t("th-w")}</th><th class="num">${t("th-d")}</th><th class="num">${t("th-l")}</th>
      <th class="num">${t("th-gf")}</th><th class="num">${t("th-ga")}</th><th class="num">${t("th-gd")}</th><th class="num">${t("th-pts")}</th></tr>
    ${rows.map((r) => `<tr class="click z-${r.zone}${r.team === mine ? " mine" : ""}" tabindex="0" data-team="${r.team}"${focusMine && r.team === mine ? " data-nav-default" : ""}>
      <td class="pos"><span class="zone-dot"></span>${r.position}</td><td><div class="teamcell">${emblem(r.team)}<span role="link">${esc(teamName(r.team))}</span></div></td>
      <td class="num">${r.played}</td><td class="num">${r.won}</td><td class="num">${r.drawn}</td><td class="num">${r.lost}</td>
      <td class="num">${r.gf}</td><td class="num">${r.ga}</td><td class="num">${r.gd > 0 ? "+" : ""}${r.gd}</td><td class="num"><b>${r.points}</b></td></tr>`).join("")}
  </table>`;
}

// 冠军横幅 (欧冠、杯赛踢完了): 标签页顶上一条
const winnerBanner = (tid, text) => `<section class="panel winner"><div class="hero-champ">${emblem(tid, "md")}<h2 class="st">${esc(text)}</h2></div></section>`;

// 淘汰赛那一页: 左边各轮 (最近的在上), 右边这一轮的每一对。我在里面踢的那一轮带个粉点
function koPane(rounds, winner) {
  const mine = state.career.user_team;
  return (winner ? winnerBanner(winner.tid, winner.text) : "")
    + mdHtml(rounds.map((r) => ({ label: esc(t("st-" + r.key)), sub: r.date ? esc(fmtDate(r.date, false)) : r.after != null ? esc(tf("cup-after", { n: r.after })) : "",
      badge: (r.ties || []).some((x) => x.legs.some((f) => f.home === mine || f.away === mine)) ? `<span class="md-dot" aria-label="${esc(teamName(mine))}"></span>` : "" })), 0);
}
function koRound(r) {
  const mine = state.career.user_team;
  const when = r.date ? fmtDate(r.date, false) : r.after != null ? tf("cup-after", { n: r.after }) : "";
  const head = `<h2 class="panel-head">${esc(t("st-" + r.key))}${when ? ` <span class="muted">${esc(when)}</span>` : ""}</h2>`;
  if (r.drawn === false) return head + `<div class="empty">${esc(tf("cup-undrawn", { d: r.date ? fmtDate(r.date) : when }))}</div>`;
  if (r.skipped) return head + `<div class="empty">${t(r.direct ? "cup-direct" : "cup-skipped")}</div>`;
  if (r.groups) {             // 洲际杯赛的小组赛 / 联赛阶段 (R-171 第 3 段): 各组积分榜 + 我在这一阶段的比赛
    const cut = (g) => ` <span class="muted">${esc(tf("cont-cut", { n: g.cut }))}</span>`;
    const tabs = r.groups.length === 1 && r.groups[0].key === "L"
      ? `<h2 class="panel-head sub-head">${cut(r.groups[0])}</h2>${standingsTable(r.groups[0].table, true)}`
      : `<div class="nat-groups">${r.groups.map((g) => `<div class="nat-group"><h3>${esc(tf("ng-letter", { g: g.key }))}${cut(g)}</h3>${intlTableHtml(g.table, teamName)}</div>`).join("")}</div>`;
    return head + scroller(tabs + (r.mine && r.mine.length ? `<h2 class="panel-head sub-head">${t("tab-my-games")}</h2><div class="results">${resultsRows(r.mine)}</div>` : ""));
  }
  return head + scroller((r.ties || []).map(tieBlock).join("")
    + (r.byes && r.byes.length ? `<div class="muted cup-byes">${esc(tf("cup-byes", { n: r.byes.length }))}${r.byes.includes(mine) ? ` · ${esc(teamName(mine))}` : ""}</div>` : ""));
}

// 欧冠 / 欧联 (R-50): 「联赛阶段」(36 队总表 + 我的 8 场并排) 和「淘汰赛」两个标签
async function openEuro(cid = "UCL", nav = "push") {
  const seq = ++openSeq;
  let u;
  try {
    u = await api("/api/world/comp/" + cid);
  } catch (e) {
    return toast(e.message);
  }
  if (seq !== openSeq) return;
  delete $("#modal").dataset.player;
  const k = euroKey(cid);
  const mine = state.career.user_team;
  const inIt = u.table.some((r) => r.team === mine);
  const chips = (head, tags) => `<h2 class="panel-head sub-head">${head}</h2><div class="chips">${tags.join("")}</div>`;
  const teamTag = (x) => `<span class="tag">${esc(teamName(x))}</span>`;
  const replaced = u.replaced && u.replaced.length ? chips(t("ucl-replaced"), u.replaced.map((x) =>
    `<span class="tag">${esc(x.name)} → ${esc(teamName(x.by))}</span>`)) : "";
  const fromUcl = u.from_ucl && u.from_ucl.length ? chips(t("uel-from-ucl"), u.from_ucl.map(teamTag)) : "";
  const view = { label: () => t(k + "-title"), reopen: (n) => openEuro(cid, n), tabs: [], ui: {} };
  if (u.table.length) {
    view.tabs.push({ k: "league", label: t("ucl-league"), after: centerMine, html: () => `<div class="cols ucl-cols" data-nav-sides>
      ${fillPanel(uclTable(u.table, inIt))}
      ${fillPanel((u.mine.length ? `<div class="results">${resultsRows(u.mine)}</div>` : `<div class="empty">${t(k + "-not-in")}</div>`) + replaced + fromUcl,
        `<h2 class="panel-head">${t("tab-my-games")}</h2>`)}</div>` });
  }
  const rounds = [...u.rounds].reverse();
  if (rounds.length || u.winner) {
    view.tabs.push({ k: "ko", label: t("ucl-ko"), html: () => koPane(rounds, u.winner ? { tid: u.winner, text: tf(k + "-winner", { t: teamName(u.winner) }) } : null),
      after: (pane, restored) => bindMd(pane, view.ui, "round", rounds.length, (i) => koRound(rounds[i]), restored) });
  }
  const stage = (state.career.comps.find((x) => x.comp === cid) || {}).stage;
  view.ui.tab = rounds.length && stage && stage !== "league" ? "ko" : view.tabs.length ? view.tabs[0].k : null;
  // 欧联还在等欧冠附加赛 (8 月): 列出已经确定的队
  const waiting = u.direct && u.direct.length ? chips(esc(tf("uel-waiting", { n: u.direct.length })), u.direct.map(teamTag)) : "";
  const empty = view.tabs.length ? "" : pageBody(`<section class="panel">${waiting || `<div class="empty">${t(k + "-not-in")}</div>`}</section>`);
  if (!view.tabs.length) view.tabs = null;
  // 页头和各国联赛、杯赛一样 (R-140): 大的赛事标志 + 名字, 下面「赛季」和说明
  const head = `<header class="team-head lg-head">${compBadge(cid, "head")}<div><div class="tname">${esc(t(k + "-title"))}</div>
    <div class="page-ctx">${esc(state.career.season_label)}</div><div class="page-ctx muted">${t(k + "-sub")}</div></div></header>`;
  openModal(glowHtml(u.winner || (u.table[0] && u.table[0].team) || mine) + head + empty, true, view, nav);
}

// 杯赛: 一个杯一个标签 (点哪个杯进来就停在哪个), 每个杯里左边各轮、右边这一轮的对阵
async function openCups(cid, nav = "push") {
  const seq = ++openSeq;
  let list;
  try {
    list = (await api("/api/world/comps")).comps.filter((x) => x.comp[0] !== "L" && !EURO.includes(x.comp));
  } catch (e) {
    return toast(e.message);
  }
  if (seq !== openSeq) return;
  if (!list.length) return toast(t("no-data"));
  delete $("#modal").dataset.player;
  const mine = state.career.user_team;
  const got = new Map();
  const view = { label: () => t("cups-title"), reopen: (n) => openCups(view.ui.tab, n), ui: { tab: cid || list[0].comp } };
  // 和各国联赛一样 (R-140): 标签上放杯赛标志, 页头一个大的跟着标签换
  view.tabs = list.map((x) => ({ k: x.comp, label: `${compBadge(x.comp, "tab")}${esc(compName(x.comp))}`,
    html: async () => {
      if (!got.has(x.comp)) got.set(x.comp, await api("/api/world/comp/" + encodeURIComponent(x.comp)));
      const cup = got.get(x.comp);
      return koPane([...cup.rounds].reverse(), cup.winner ? { tid: cup.winner, text: tf("cup-winner", { t: teamName(cup.winner) }) } : null);
    },
    after: (pane, restored) => {
      const cup = got.get(x.comp);
      const rounds = [...cup.rounds].reverse();
      const live = rounds.findIndex((r) => r.drawn && !r.skipped);   // 默认停在最近抽过签的那一轮
      bindMd(pane, view.ui, "round-" + x.comp, rounds.length, (i) => koRound(rounds[i]), restored, Math.max(0, live));
      swapGlow($("#modal-body"), cup.winner || mine);
      const head = $("#modal .lg-head");
      if (head) head.outerHTML = cupsHead(x.comp);
    } }));
  openModal(glowHtml(mine) + cupsHead(view.ui.tab), true, view, nav);
}

// 杯赛页的页头 (R-140): 和各国联赛一样 —— 大的杯赛标志 + 杯赛名, 下面一行「杯赛 · 赛季」和说明
const cupsHead = (cid) => `<header class="team-head lg-head">${compBadge(cid, "head")}<div><div class="tname">${esc(compName(cid))}</div>
  <div class="page-ctx">${t("cups-title")} · ${esc(seasonTag())}</div><div class="page-ctx muted">${cupsSub(cid)}</div></div></header>`;
// 各国联赛: 15 个联赛各一个标签, 左边积分榜, 右边上一轮赛果和下一轮对阵
// 各国联赛的页头 (R-137): 大的联赛标志 (和球队页的队徽一样大) + 联赛名, 下面一行「各国联赛 · 赛季」
const leaguesHead = (x) => `<header class="team-head lg-head">${compBadge("L" + x, "head")}<div><div class="tname">${esc(leagueName(x))}</div>
  <div class="page-ctx">${leaguesTitle()} · ${esc(seasonTag())}</div></div></header>`;
function openLeagues(cid, nav = "push") {
  openSeq++;
  delete $("#modal").dataset.player;
  const got = new Map();
  const view = { label: () => leaguesTitle(), reopen: (n) => openLeagues(view.ui.tab, n),
    ui: { tab: String(cid ?? (isWorld() ? state.career.league : state.career.div ?? 0)) } };
  // 联赛标志 (R-137): 标签上放大 (原来 18px 看不清), 页头一个大的跟着标签换
  view.tabs = Object.keys(state.world.leagues).map((x) => ({ k: String(x), label: `${isWorld() ? compBadge("L" + x, "tab") : ""}${esc(leagueName(x))}`,
    html: async () => {
      if (!got.has(x)) got.set(x, await api("/api/world/comp/L" + x));
      const v = got.get(x);
      const side = (v.last ? `<h2 class="panel-head">${tf("round-results", { n: v.last.round })}</h2><div class="results">${resultsRows(v.last.fixtures)}</div>` : "")
        + (v.next ? `<h2 class="panel-head sub-head">${tf("round-tag", { n: v.next.round })}${v.next.fixtures[0] && v.next.fixtures[0].date ? ` <span class="muted">${esc(fmtDate(v.next.fixtures[0].date))}</span>` : ""}</h2><div class="results">${resultsRows(v.next.fixtures)}</div>` : "");
      // 分区、分段的联赛 (美职联, R-171): 这一段的名字 + 东西区两张表
      const L = (o) => (lang === "zh" ? o.zh : o.en);
      // 一年一季的联赛 (R-171 第 2 段): 年季 · 这一段; 韩国分组赛的上下组没有「前几名」, 哥伦比亚四队小组是第 1 名进决赛
      const cut = (g) => (!g.cut ? "" : ` <span class="muted">${esc(g.cut === 1 ? t("lg-cut-final") : tf("lg-cut", { n: g.cut }))}</span>`);
      const phaseHead = v.phase ? `<h2 class="panel-head">${esc(L(v.phase))}</h2>` : "";
      const main = v.groups && v.groups.length
        ? `${phaseHead}${v.groups.map((g) => `<h2 class="panel-head sub-head">${esc(L(g))}${cut(g)}</h2>${standingsTable(g.table, true)}`).join("")}`
        : `${phaseHead}${standingsTable(v.table, true)}`;
      return `<div class="cols league-cols" data-nav-sides>${fillPanel(main)}${side ? fillPanel(side) : ""}</div>`;
    },
    after: (pane, restored) => {
      const v = got.get(x);
      if (v && v.table[0]) swapGlow($("#modal-body"), isWorld() && compLogoId("L" + x) != null ? "c:L" + x : v.table[0].team);   // 有标志就用联赛标志 (R-136)
      const head = $("#modal .lg-head");
      if (head) head.outerHTML = leaguesHead(x);
      centerMine(pane, restored);
    } }));
  openModal(glowHtml(state.career.user_team) + (isWorld() ? leaguesHead(view.ui.tab) : pageHead(leaguesTitle(), esc(seasonTag()))), true, view, nav);
}

// 国家队大赛: 「接下来」一个标签, 办过的每一届一个标签 (左边小组积分, 右边淘汰赛)
// 国家队 (R-71): 日程 (这季每个国际比赛日在踢什么 + 接下来的大赛) | 每项赛事一页 (积分榜、淘汰赛、谁出线) | 踢完的大赛
function intlGroupName(kind, g) {
  if (/^[A-D]\d$/.test(g) && (kind === "nl" || kind === "swissq")) return tf("ng-tier", { t: g[0], n: g.slice(1) });
  if (/^\d+$/.test(g)) return tf("ng-num", { n: g });
  if (g === "L") return t("nst-L");
  return tf("ng-letter", { g });
}
function intlTableHtml(rows, nm) {
  return `<table class="compact"><tr><th class="pos">#</th><th>${t("th-team")}</th><th class="num">${t("th-p")}</th><th class="num">${t("th-gd")}</th><th class="num">${t("th-pts")}</th></tr>${rows.map((x) =>
    `<tr><td class="pos">${x.position}</td><td><div class="teamcell">${emblem(x.team)}${esc(nm(x.team))}</div></td><td class="num">${x.played}</td>
      <td class="num">${x.gd > 0 ? "+" : ""}${x.gd}</td><td class="num"><b>${x.points}</b></td></tr>`).join("")}</table>`;
}
function intlTieHtml(tie, nm) {
  const legs = tie.legs || [];
  const played = legs.length && legs.every((l) => l.hg != null);
  const last = legs[legs.length - 1] || {};
  let agg = null;
  if (legs.length > 1 && played) {
    const goals = (l, side) => (l.home === side ? l.hg : l.ag) + (l.et ? (l.home === side ? l.et[0] : l.et[1]) : 0);
    agg = tf("nat-agg", { a: legs.reduce((s, l) => s + goals(l, tie.a), 0), b: legs.reduce((s, l) => s + goals(l, tie.b), 0) });
  }
  const extra = [agg, last.et ? tf("et", { a: last.et[0], b: last.et[1] }) : null, last.pens ? tf("pens", { a: last.pens[0], b: last.pens[1] }) : null]
    .filter(Boolean).join(" · ");
  const side = (tid, cls) => `<div class="${cls}${tie.winner === tid ? " won" : ""}">${cls === "h" ? `${esc(nm(tid))} ${emblem(tid)}` : `${emblem(tid)} ${esc(nm(tid))}`}</div>`;
  const mid = played ? esc(legs.map((l) => `${l.hg}-${l.ag}`).join(", ")) : `<span class="muted">${esc(legs[0] ? fmtDate(legs[0].date, false) : "")}</span>`;
  const open = played && last.id ? ` tabindex="0" role="button" data-fixture="${esc(last.id)}"` : "";
  return `<div class="row"${open}>${side(tie.a, "h")}<div class="s">${mid}</div>${side(tie.b, "a")}</div>${extra ? `<div class="tie-sum">${esc(extra)}</div>` : ""}`;
}
function intlOutHtml(x, nm) {
  const o = x.out || {};
  const chips = (ids) => `<div class="chips nat-out">${ids.map((tid) => `<span class="skill">${emblem(tid, "sm")} ${esc(nm(tid))}</span>`).join("")}</div>`;
  let h = "";
  if (o.winner != null) h += `<h2 class="panel-head sub-head">${esc(tf("nat-champ", { w: nm(o.winner) }))}</h2>`;
  if (o.qualified && o.qualified.length) h += `<h2 class="panel-head sub-head">${t("nat-qualified")} <span class="muted">${o.qualified.length}</span></h2>${chips(o.qualified)}`;
  if (o.playoff != null) h += `<h2 class="panel-head sub-head">${t("nat-playoff")}</h2>${chips([o.playoff])}`;
  return h;
}
function intlCompHtml(x, nm) {
  const head = `<h2 class="panel-head">${esc(intlName(x.id))}</h2>`;
  if (x.status === "skipped") return fillPanel(`<p class="world-sub">${t("nat-skipped")}</p>${intlOutHtml(x, nm)}`, head);
  const groups = x.stages.filter((st) => st.type === "groups");
  const kos = x.stages.filter((st) => st.type === "ko");
  const left = groups.length ? groups.map((st) => `<h2 class="panel-head sub-head">${t("nst-" + st.key)} <span class="muted">${esc(tf("nat-progress", { a: st.played, b: st.total }))}${st.next ? ` · ${esc(tf("nat-next", { d: fmtDate(st.next, false) }))}` : ""}</span></h2>
    <div class="nat-groups">${Object.entries(st.tables).map(([g, rows]) => `<div class="nat-group"><h3>${esc(intlGroupName(x.kind, g))}</h3>${intlTableHtml(rows, nm)}</div>`).join("")}</div>`).join("")
    : `<div class="empty">${t("nat-tbd")}</div>`;
  const right = kos.map((st) => `<h2 class="panel-head sub-head">${t("nst-" + st.key)}</h2><div class="results">${st.ties.map((tie) => intlTieHtml(tie, nm)).join("")}</div>`).join("")
    + intlOutHtml(x, nm);
  if (!groups.length) return fillPanel(right || `<div class="empty">${t("nat-tbd")}</div>`, head);   // 只有淘汰赛 (洲际附加赛、大洋洲): 一块
  return `<div class="cols nat-cols" data-nav-sides>${fillPanel(left, head)}
    ${fillPanel(right || `<div class="empty">${t("nat-tbd")}</div>`, `<h2 class="panel-head">${t("ucl-ko")}</h2>`)}</div>`;
}
async function openNational(nav = "push") {
  const seq = ++openSeq;
  let v;
  try {
    v = await api("/api/world/national");
  } catch (e) {
    return toast(e.message);
  }
  if (seq !== openSeq) return;
  delete $("#modal").dataset.player;
  const nm = (tid) => { const n = v.names[String(tid)]; return n ? (lang === "zh" ? n.zh : n.latin) || String(tid) : teamName(tid); };
  const sched = (v.windows || []).map((w) =>
    `<div class="cal-row ev intl"><span class="cal-d">${esc(dateRange(w.date, w.end))}</span><span class="cal-c">${w.comps.map((cid) => esc(intlName(cid))).join("、") || esc(t("nat-quiet"))}</span><span class="cal-m muted">${esc(t("nat-window"))}</span><span class="cal-r"></span></div>`).join("");
  const tabs = [{ k: "up", label: t("nat-sched"), html: () => fillPanel(`<div class="cal">${sched}${v.upcoming.map((x) =>
    `<div class="cal-row ev tournament"><span class="cal-d">${esc(dateRange(x.date, x.end))}</span><span class="cal-c">${esc(tf("ev-tournament", { y: x.year, c: t("comp-" + x.kind) }))}</span><span class="cal-m muted">${esc(tf("nat-after", { s: x.after_season }))}</span></div>`).join("")}</div>`
    + (v.done.length || (v.comps || []).length ? "" : `<div class="empty">${t("nat-none")}</div>`)) }];
  (v.comps || []).forEach((x) => tabs.push({ k: x.id, label: esc(x.kind === "final" ? intlName(x.id) : intlName(x.id, true)), html: () => intlCompHtml(x, nm) }));
  v.done.forEach((r, i) => {
    const groups = Object.entries(r.tables).map(([g, rows]) => `<div class="nat-group"><h3>${esc(g)}</h3><table class="compact">${rows.map((x) =>
      `<tr><td class="pos">${x.position}</td><td><div class="teamcell">${emblem(x.team)}${esc(nm(x.team))}</div></td><td class="num">${x.points}</td><td class="num">${x.gd > 0 ? "+" : ""}${x.gd}</td></tr>`).join("")}</table></div>`).join("");
    const ko = r.knockout.map((m) => `<div class="row"><div class="h">${esc(nm(m.home))} ${emblem(m.home)}</div><div class="s">${m.hg} - ${m.ag}</div>
      <div class="a">${emblem(m.away)} ${esc(nm(m.away))} <span class="muted">${esc(t("st-" + m.stage))}${m.et ? ` · ${esc(tf("et", { a: m.et[0], b: m.et[1] }))}` : ""}${m.pens ? ` · ${esc(tf("pens", { a: m.pens[0], b: m.pens[1] }))}` : ""}</span></div></div>`).join("");
    const title = tf("ev-tournament", { y: r.year, c: t("comp-" + r.kind) });
    tabs.push({ k: "d" + i, label: esc(title), html: () => `<div class="cols nat-cols" data-nav-sides>
      ${fillPanel(`<div class="nat-groups">${groups}</div>`, `<h2 class="panel-head">${esc(title)} <span class="muted">${esc(tf("nat-winner", { w: nm(r.winner), r: nm(r.runner_up) }))}</span></h2>`)}
      ${fillPanel(`<div class="results nat-ko">${ko}</div>`, `<h2 class="panel-head">${t("ucl-ko")}</h2>`)}</div>` });
  });
  // 一打开停在正在踢的那项 (下一场最早的); 没有就停在日程
  const live = (v.comps || []).filter((x) => x.status === "active")
    .map((x) => ({ id: x.id, next: x.stages.map((st) => st.next).filter(Boolean).sort()[0] || "9999" }))
    .sort((a, b) => (a.next < b.next ? -1 : 1))[0];
  openModal(glowHtml(state.career.user_team) + pageHead(t("national-title"), "", t("national-sub")), true,
    { label: () => t("national-title"), reopen: (n) => openNational(n), tabs, ui: { tab: live ? live.id : "up" } }, nav);
}

// ------------------------------------------------------------ 开球 (R-17): 地球仪运镜 + 对阵亮相, 然后切进游戏
// 远处的地球转过来, 镜头推进锁定主队所在国; 两队不在一国就拉一条航线飞到客队那边; 对阵亮相, 最后冲进去切到 eFootball。
// 游戏里的比赛还得自己开 (插件动不了游戏菜单), 所以对阵下面写明开哪两队。
// ✕ / A / 回车随时直接进游戏, ○ / B / Esc 取消。减少动效: 不运镜, 直接停在终点画面。
const globeColors = () => {
  const css = getComputedStyle(document.documentElement);
  const color = (v) => css.getPropertyValue(v).trim();
  return { land: color("--globe-land"), ocean: color("--globe-ocean"), oceanHi: color("--globe-ocean-hi"),
    atmo: color("--globe-atmo"), accent: color("--accent"), space: color("--globe-space") };
};
const geoName = (g) => (lang === "zh" ? g.zh : g.country);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let kick = null;   // 正在放的开球: { globe, places, pins, skipped, going, closed, focus }

// 两队按所在国分组: 同一国就一个落点, 上面并排两个队徽
function kickPlaces(f) {
  const places = [];
  for (const tid of [f.home, f.away]) {
    const g = state.teams[tid] && state.teams[tid].geo;
    if (!g) continue;
    const hit = places.find((p) => p.geo.country === g.country);
    if (hit) hit.teams.push(tid);
    else places.push({ geo: g, teams: [tid] });
  }
  return places;
}

function kickoffHtml(f, places) {
  const side = (tid, where) => {
    const g = state.teams[tid] && state.teams[tid].geo;
    const txt = `<div class="ko-txt"><div class="nm">${esc(teamName(tid))}</div>
      <div class="meta">${t(where === "home" ? "home-side" : "away-side")}${g ? ` · ${esc(geoName(g))}` : ""}</div></div>`;
    return `<div class="ko-team ${where}">${where === "home" ? txt + emblem(tid) : emblem(tid) + txt}</div>`;
  };
  const c = state.career;
  return `<canvas class="ko-globe" aria-hidden="true"></canvas>
    <div class="ko-pins" aria-hidden="true">${places.map((p) => `<div class="ko-pin"><div class="ko-pin-in">
      <span class="ko-embs">${p.teams.map((tid) => emblem(tid)).join("")}</span><span class="ko-place">${esc(geoName(p.geo))}</span></div></div>`).join("")}</div>
    <div class="ko-scrim" aria-hidden="true"></div>
    <div class="ko-bar ko-top"><span class="hero-kicker">${f.comp ? `${esc(fxLabel(f))} · ${esc(fmtDate(f.date))}` : `${esc(c.league_name)} · ${tf("round-x", { a: f.round, b: c.rounds_total })}`}</span></div>
    <div class="ko-card" role="dialog" aria-modal="true" aria-labelledby="ko-vs">
      ${side(f.home, "home")}<div class="ko-vs" id="ko-vs"><span class="ko-burst" aria-hidden="true"></span>${t("vs")}</div>${side(f.away, "away")}
      <p class="ko-note" id="ko-note">${tf("ko-note", { h: `<b>${esc(teamName(f.home))}</b>`, a: `<b>${esc(teamName(f.away))}</b>` })}</p>
    </div>
    <div class="ko-bar ko-bottom"><button class="pill primary" id="ko-go" data-nav-default>${t("to-game")}</button>
      <button class="pill ghost" id="ko-cancel" data-sound="back">${t("cancel")}</button></div>
    <div class="ko-flash" aria-hidden="true"></div><div class="ko-black" aria-hidden="true"></div>`;
}

// 开球 (手机版, 简化): 夜景地球飞到主队球场落点 + 脉冲标记, 上面叠两队队徽/队名/VS 和球场名; 底下「进入游戏」「取消」。
// 约 2.2 秒飞入后停住, 不自动进游戏 (点「进入游戏」才调原生开赛)。原来的双地球仪弧线动画 (Globe) 不再用。
let stadiumsCache = null;
async function stadiumOf(tid) {
  if (!stadiumsCache) {
    try { stadiumsCache = await (await fetch("/data/stadiums.json")).json(); } catch (e) { stadiumsCache = {}; }
  }
  return stadiumsCache[String(tid)] || null;
}
async function kickoff() {
  const f = state.next;
  if (!f || kick) return;
  const el = $("#kickoff");
  const me = { closed: false, going: false, earth: null, focus: focusKey(document.activeElement) };
  kick = me;
  const st = await stadiumOf(f.home);
  if (kick !== me) return;
  const c = state.career;
  const team = (tid, where) => `<div class="tm ${where}">${where === "home" ? `<div><b>${esc(teamName(tid))}</b><span>${t("home-side")}</span></div>${emblem(tid, "lg")}` : `${emblem(tid, "lg")}<div><b>${esc(teamName(tid))}</b><span>${t("away-side")}</span></div>`}</div>`;
  el.innerHTML = `<div class="ko2-scene"></div><div class="ko2-scrim"></div><div class="ko2-flash"></div>
    <div class="ko2-top">${esc(c.league_name)} · ${tf("round-x", { a: f.round, b: c.rounds_total })}</div>
    <div class="ko2-teams">${team(f.home, "home")}<div class="vsmark">${t("vs")}</div>${team(f.away, "away")}</div>
    ${st ? `<div class="ko2-pin"><i class="ko2-lead"></i><button class="ko2-hit" id="ko-go" data-sound="ok" aria-label="${esc(t("to-game"))}"></button></div>
      <div class="ko2-venue"><b>${esc(st.name)}</b><span>${esc(st.city)} · ${esc(st.en)} · ${st.cap.toLocaleString()}</span></div>`
      : `<div class="ko2-tip show"><button class="pill primary" id="ko-go" data-sound="ok">${t("to-game")}</button></div>`}
    <div class="ko2-note" id="ko-note"></div>
    <div class="ko2-bar"><button class="pill" id="ko-cancel" data-sound="back">${t("cancel")}</button></div>
    <div class="ko2-black"></div>
    <div class="ko2-load"><i></i><span>${t("ml-entering")}</span></div>`;
  el.className = "kickoff ko2";
  el.hidden = false;
  $("#ko-go").addEventListener("click", () => kickGo(me));
  $("#ko-cancel").addEventListener("click", () => kickClose(me));
  void el.offsetWidth;
  el.classList.add("on");
  try {
    const { KickoffEarth } = await import("/kickoff3d.js");
    if (kick !== me) return;
    const club = getComputedStyle(document.documentElement).getPropertyValue("--club").trim() || "#e8323c";
    const pinEl = $(".ko2-pin", el), lead = $(".ko2-lead", el), venue = $(".ko2-venue", el);
    // 节奏: 地球飞入 -> 落点锁定 (闪一下, 光柱立起, 引线伸出) -> 队徽从两侧滑入 -> VS 落下 -> 球场名
    const stage = () => {
      el.classList.add("lock");
      const at = (ms, cls) => setTimeout(() => { if (kick === me) el.classList.add(cls); }, UI.reduced ? 0 : ms);
      at(180, "tm-in"); at(520, "vs-in"); at(900, "venue-in");
    };
    me.earth = new KickoffEarth($(".ko2-scene", el), Object.assign(st ? { lat: st.lat, lon: st.lon } : { lat: 24, lon: 10 }, {
      color: club, onLock: stage,
      onPin: (x, y, on) => {
        if (!pinEl) return;
        pinEl.style.transform = `translate(${x}px, ${y}px)`;
        pinEl.style.opacity = on;
        lead.style.height = Math.max(0, venue.offsetTop - y - 4) + "px";
      },
    }));
    await me.earth.load();
    if (kick !== me) return;
    await me.earth.play(UI.reduced ? 1 : 2400);
  } catch (e) {
    console.warn("kickoff earth unavailable", e);
    ["lock", "tm-in", "vs-in", "venue-in"].forEach((cls) => el.classList.add(cls));   // 没有 WebGL 也能开赛: 只是没有地球背景
  }
}

// 点落点光点 (或没有球场时的「进入游戏」按钮): 镜头俯冲进球场、界面渐黑转「正在进入比赛」, 同时调原生开赛——
// 宿主在后台跳到 AI Division 主页并 proceed, 这段等待就由这个俯冲动画顶上。
// 宿主约定: window.AndroidMlLeague.startMatch() 开始; 完成后宿主调 window.MlLeague.matchReady() (界面直接收起, 露出原生赛前画面),
// 失败调 window.MlLeague.matchFailed("原因") (镜头退回、可再点)。25 秒没回话按失败处理。
async function kickGo(me) {
  if (me.going || me.closed) return;
  me.going = true;
  const el = $("#kickoff");
  el.classList.add("go");
  $("#ko-note").textContent = "";
  if (me.earth) me.earth.dive(UI.reduced ? 1 : 2800);   // 慢慢压下去; 转黑从 60% 开始, 转圈在落到底之后
  const at = (ms, cls) => setTimeout(() => { if (kick === me && me.going) el.classList.add(cls); }, UI.reduced ? 0 : ms);
  at(1700, "black"); at(2800, "loading");
  me.guard = setTimeout(() => matchFailed(me, "开赛超时，请重试"), 25000);
  if (window.AndroidMlLeague && window.AndroidMlLeague.startMatch) {
    try { window.AndroidMlLeague.startMatch(); } catch (e) { matchFailed(me, e.message); }
  } else {
    // 电脑预览: 没有宿主, 演示一遍“等待 -> 失败退回”的路径
    me.fake = setTimeout(() => matchFailed(me, "(预览) 手机上这里会等原生开赛完成，再由宿主通知"), 6500);
  }
}
function matchFailed(me, msg) {
  if (!me || me.closed || !me.going) return;
  clearTimeout(me.guard); clearTimeout(me.fake);
  me.going = false;
  const el = $("#kickoff");
  el.classList.remove("go", "black", "loading");
  $("#ko-note").textContent = msg || "";
  if (me.earth) me.earth.undive(UI.reduced ? 1 : 700);
}
window.MlLeague = {
  matchReady() { const me = kick; if (!me || !me.going) return; clearTimeout(me.guard); clearTimeout(me.fake); kickClose(me); },
  matchFailed(msg) { matchFailed(kick, msg); },
};

function kickClose(me = kick) {
  if (!me || me.closed) return;
  me.closed = true;
  if (kick === me) kick = null;
  const el = $("#kickoff");
  const fin = () => {
    if (me.earth) me.earth.dispose();
    if (kick) return;
    el.hidden = true;
    el.innerHTML = "";
    el.className = "kickoff";
  };
  el.classList.remove("on");
  setTimeout(fin, UI.reduced ? 0 : 260);
}
// ------------------------------------------------------------ 操作 (主页按钮都走 data-act, 一处分发)
const ACTIONS = {
  // 语言菜单里的「导出翻译模板」 (R-113): 服务端把英文原文写进 语言包 文件夹, 提示路径
  "i18n-export": async () => {
    closeLangMenu();
    try {
      const r = await api("/api/i18n/export", {});
      toast(tf("i18n-exported", { p: r.folder }), 12000, true);
    } catch (e) {
      toast(tf("i18n-export-failed", { e: e.message }));
    }
  },
  // 带上这场的 id: 服务端只结算它, 别的请求 (连点、另一个窗口) 晚到了会被拒, 不会顺手结算下一轮
  sim: () => act("/api/match/simulate", { fixture: state.next.id }, !fastSim),
  "ahead-go": (b) => aheadStart(b.dataset.mode, Number(b.dataset.n) || 5),
  "ahead-stop": async () => {
    try {
      await api("/api/ahead/stop", {});
    } catch (e) {
      toast(e.message);
    }
  },
  "next-more": () => { nextMore = !nextMore; render(); },
  "fast-sim": () => {
    fastSim = !fastSim;
    try { localStorage.setItem("ml-fast-sim", fastSim ? "1" : "0"); } catch (e) { /* 无痕窗口 */ }
    render();
  },
  manual: () => {
    const h = $("#mh").value.trim(), a = $("#ma").value.trim();
    if (!/^\d{1,2}$/.test(h) || !/^\d{1,2}$/.test(a)) return toast(t("need-score"));
    act("/api/match/manual", { fixture: state.next.id, home_goals: Number(h), away_goals: Number(a) }, true);
  },
  // 换季: 结算完放颁奖典礼 (R-28), 典礼放完回到主页, 新赛季的数字在图块上滚到位
  // 换季 (R-85): 只从「结束赛季」页确认过来; 服务端也要 confirm, 还有必须定的人没定就不换
  "season-end": () => openSeasonEnd(),
  "new-season": () => openSeasonEnd(),
  "se-confirm": async () => {
    const s = state.career.season, label = state.career.season_label || tf("season", { n: s });
    if (!(await askConfirm(tf("se-confirm-q", { s: label }), t("se-confirm")))) return;
    if (!$("#modal").hidden) closeModal();
    hubKey = "next";
    holdCounts = true;
    await act("/api/season/new", { confirm: true }, false, t("working-season"));
    if (state.career && state.career.season === s + 1) return ceremony(s);
    holdCounts = false;
    playCounts();
  },
  "se-renew": (b) => seasonExpire(b, "renew"),
  "se-go": (b) => seasonExpire(b, "go"),
  "se-undo": (b) => seasonExpire(b, "undo"),
  "se-retire": () => { if (!$("#modal").hidden) closeModal(); selectTile("next"); },
  "exp-talk": (b) => { if (phoneOpen()) closePhone(true); openPlayer(Number(b.dataset.pid), state.career.user_team, "push", "contract"); },
  ceremony: (b) => ceremony(Number(b.dataset.season), true),
  seasons: () => openSeasons(),
  saves: () => openSaves(),
  about: () => openAbout(),
  plugin: () => openPlugin(),
  "pg-install": () => pluginAct("install"),
  update: () => openUpdate(),
  "upd-check": () => updateAct("check"),
  "upd-download": () => updateAct("download"),
  "upd-apply": () => updateApply(),
  "upd-auto": (el) => updateAct("settings", { enabled: el.checked }),
  "pg-uninstall": () => pluginAct("uninstall"),
  doc: (b) => openDoc(b.dataset.path),
  // 不用确认: 开档页有「返回当前联赛」, 开了新联赛旧的也能从「存档」切回来
  "new-league": () => {
    closeModal();                     // 现在从「存档」页点进来 (R-57): 先把弹页关了
    setupMode = true;
    setup.selected.clear();
    setup.mine = null;
    setup.name = null;
    renderSetup();
  },
  "del-league": async () => {
    if (!(await askConfirm(tf("del-confirm", { n: state.career.league_name }), t("del-league"), true))) return;
    try {
      state = await api("/api/career/delete", {});
      closeModal();
      setupMode = false;
      setup.selected.clear();
      setup.mine = null;
      setup.name = null;
      renderSetup();
    } catch (e) {
      toast(e.message);
    }
  },
  history: () => openHistory(),
  calendar: () => openCalendar(),
  "open-table": () => openStandings(),
  "open-scorers": () => openBoard("goals"),
  "open-assists": () => openBoard("assists"),
  "open-boards": () => openBoard(boardsField()),
  "open-ucl": (b) => openEuro(b.dataset.comp || "UCL"),
  "open-cup": (b) => openCups(b.dataset.cup),
  "open-leagues": (b) => openLeagues(b.dataset.lid),   // 主页各国联赛右边的一行 (R-137): 直接进那个联赛
  "open-national": () => openNational(),
  "open-callup": () => openCallup(),
  overview: () => (ovOpen() ? closeOverview() : openOverview()),
  "nt-accept": (b) => act("/api/nt/accept", { nation: Number(b.dataset.nation) }),
  "nt-decline": (b) => act("/api/nt/decline", { nation: Number(b.dataset.nation) }),
  "nt-resign": async () => {
    if (await askConfirm(tf("nt-resign-q", { t: teamName(ntState().nation) }), t("nt-resign"), true)) act("/api/nt/resign", {});
  },
  // 场上指令 (R-130)
  "mi-apply-to": (b) => { mi.applyTo = b.dataset.to; miRerender(); },
  "mi-plan": (b) => { if (mi.v.plan !== b.dataset.plan) miPost("/api/instructions/preset", { action: "select", plan: b.dataset.plan }); },
  "mi-side": (b) => miPost("/api/instructions/set", { side: Number(b.dataset.side) }, false),
  "mi-undo": () => {
    const prev = mi.undo.pop();
    if (!prev) return toast(t("mi-undo-empty"));
    miPost("/api/instructions/set", { values: prev }, false);
  },
  "mi-reset": (b) => {
    const p = mi.sel && miPlayer(mi.sel.s), scope = b.dataset.scope;
    miPost("/api/instructions/reset", scope === "team" || !p ? { scope: "team" } : { scope, key: scope === "player" ? p.pid : p.s });
  },
  "mi-reset-all": async () => {
    if (!(await askConfirm(tf("mi-reset-confirm", { p: mi.v.plan }), t("mi-reset-all"), true))) return;
    miPost("/api/instructions/reset", { scope: "all" });
  },
  "mi-auto": () => miPost("/api/instructions/preset", { action: "auto", on: !mi.v.auto }, false),
  "mi-apply": () => miPost("/api/instructions/preset", { action: "apply" }, false),
  "mi-enable": () => miPost("/api/instructions/enable", {}, false),
  "mi-role": (b) => {
    const p = mi.sel && miPlayer(mi.sel.s);
    if (p) miPost("/api/instructions/set", { scope: "role", key: p.s, phase: b.dataset.ph, value: b.dataset.rid });
  },
  "mi-kill": async () => {
    if (!(await askConfirm(t("mi-kill-confirm"), t("mi-kill"), true))) return;
    miPost("/api/instructions/kill", { on: true }, false);
  },
  "mi-resume": () => miPost("/api/instructions/kill", { on: false }, false),
  "mi-ai-toggle": () => miPost("/api/instructions/ai", { on: !(mi.v.ai && mi.v.ai.settings.on) }, false),
  "mi-ai-style": (b) => miPost("/api/instructions/ai", { style: b.dataset.style }, false),
  "mi-ai-length": (b) => miPost("/api/instructions/ai", { length: Number(b.dataset.len) }, false),
  "mi-preset": async (b) => {
    const x = (mi.v.presets || []).find((y) => y.id === b.dataset.preset);
    await miPost("/api/instructions/preset", { action: "load", preset: b.dataset.preset });
    if (x) toast(tf("mi-preset-loaded", { n: miL(x.label), p: mi.v.plan }), 3000);
  },
  "mi-locked": (b) => toast(t({ v2: "mi-v2-why", code: "mi-code-why", unavailable: "mi-unavail-why" }[b.dataset.why] || "mi-locked-why")),
  "mi-fold": (b) => {
    const k = b.dataset.card;
    if (mi.open.has(k)) mi.open.delete(k);
    else mi.open.add(k);
    miRerender();
  },
  "open-training": (b) => openTraining("push", b.dataset.train ? Number(b.dataset.train) : null, b.dataset.tab || null),
  // 「下一场」的阵型预览进战术页 (R-134: 主页不再单独有「战术」图块); 比赛进行中 (开过门才知道) 直接停在「控球时」
  flip: (b) => {   // 弹出层的开关按钮 (R-136)
    const f = document.querySelector(`.flip[data-flip="${b.dataset.key}"]`);
    if (f) flipSet(f, !f.classList.contains("on"));
  },
  "open-tactics": () => openTactics("push", false, (state.instructions || {}).in_match ? "in_possession" : null),
  "tac-sel": (b) => tacSelect(b.dataset.spot),
  "tac-cancel": () => { if (tacPage) { tacPage.sel = null; openTactics("replace", true); } },
  // 比赛计划 (R-195)
  "tac-lv": (b) => tacGo(b.dataset.v),
  "tac-form-ok": (b) => {
    const P = tacPage;
    if (!P) return;
    if (P.formation !== b.dataset.v) { P.formation = b.dataset.v; P.xi = tacRemap(P.formBaseXi, tacCodes(P), new Map(P.tr.squad.map((p) => [p.pid, p]))); }
    P.lv = "tactics";
    tacRedraw('[data-k="t-form"]');
  },
  "tac-tab": async (b) => {
    const h = tabHost();
    if (!h) return;
    const i = h.tabs.findIndex((x) => x.k === h.ui.tab), j = h.tabs.findIndex((x) => x.k === b.dataset.v);
    if (j < 0) return;
    await renderTab(h, b.dataset.v, Math.sign(j - i));
    if (UI.mode !== "pointer") UI.focusDefault(h.root.querySelector(".pane"));
  },
  "tac-tab-back": () => tacTabBack(),
  "tac-x": () => { if (tacPage) { tacPage.formOn = !tacPage.formOn; openTactics("replace", true); } },
  "tac-y": () => { const P = tacPage; const f = P && tacFk(P, tacCtx(P)); if (f && f.pid != null) openPlayer(f.pid, state.career.user_team); },
  "tac-done": () => tacDone(),
  "tac-ovl": (b) => { if (tacPage) { tacPage.overlay = b.dataset.v; tacRedraw("#tac-ovl [data-nav-default]"); } },
  "tac-ovl-close": () => { const P = tacPage; if (P && P.overlay) { const k = P.overlay; P.overlay = null; tacRedraw(`[data-k="r-${k}"]`); } },
  "tac-sort": (b) => { const P = tacPage; if (!P) return; P.sort = { k: b.dataset.v, asc: P.sort ? P.sort.asc : true }; P.overlay = null; tacRedraw('[data-k="r-sort"]'); },
  "tac-sort-ord": () => { const P = tacPage; if (!P) return; P.sort = { k: (P.sort && P.sort.k) || "ovr", asc: !(P.sort ? P.sort.asc : true) }; openTactics("replace", true); },
  "tac-fpos": (b) => { const P = tacPage; if (!P) return; const s = new Set(P.posF || []); s.has(b.dataset.v) ? s.delete(b.dataset.v) : s.add(b.dataset.v); P.posF = [...s]; openTactics("replace", true); },
  "tac-fpos-reset": () => { if (tacPage) { tacPage.posF = []; openTactics("replace", true); } },
  "tac-best": () => tacPickBest(),
  // 首发一键超人 (R-101): 已保存的首发 11 人走修改器改掉 -> 存盘; 游戏开着就马上写进去 (服务端等游戏重读完才回), 然后重开战术页拿新总评
  superxi: async () => {
    if (busy) return;
    if (!(await askConfirm(t("sx-confirm"), t("sx-btn"), true))) return;
    busy = true;
    let r;
    try {
      r = await api("/api/superxi", {});
    } catch (e) {
      busy = false;
      return toast(e.message);
    }
    busy = false;
    await refresh();
    const g = r.ingame;
    toast(`${tf("sx-done", { n: r.n })} · ${ingameTail(g)}`);
    if (tacPage) { tacPage = null; openTactics("replace"); }
  },
  "tac-save": () => tacSave(),
  "tac-auto": () => tacAuto(),
  "tac-rot": () => tacRot(),
  "buff-mode": () => buffMode(),
  "todo-board": () => openPhone("board"),
  "todo-national": () => selectTile("national"),
  // 找人列表里的「出价」(R-57): 直接打开这个人的合同标签 (以前要先进球员页再换标签)
  "mk-offer": (b) => openPlayer(Number(b.dataset.offer), b.dataset.team ? Number(b.dataset.team) : null, "push", "contract"),
  "open-news": () => openNews(),
  "open-honors": (b) => openHonors("push", b.dataset.tab || null),
  "hn-hire": (b) => staffAct(b, true),
  "hn-release": (b) => staffAct(b, false),
  "open-market": (b) => openMarket("push", b.dataset.tab || null),
  "bd-accept": async (b) => {
    const team = Number(b.dataset.team);
    if (!(await askConfirm(tf("bd-accept-confirm", { a: teamName(state.career.user_team), b: teamName(team) }), t("bd-accept")))) return;
    await act("/api/board/accept", { team });
  },
  "mk-buy": (b) => mkAct("/api/market/buy", { pid: Number(b.dataset.pid), fee: Number(b.dataset.fee || ($("#mk-fee") || {}).value || 0),
    wage: Number($("#mk-wage").value), years: Number(segVal("mk-years")), beta: mkBeta(), swap: b.dataset.fee ? [] : mkSwaps() },
    (r) => (r.swap && r.swap.length ? tf("mk-ok-swap", { c: money(r.fee), n: r.swap.length }) : t("mk-ok-buy"))),
  "mk-renew": (b) => (b.closest(".ct-compose") ? ctAct : mkAct)("/api/market/renew", { pid: Number(b.dataset.pid), wage: Number($("#mk-wage").value),
    years: Number(segVal("mk-years")), beta: mkBeta() }, () => t("mk-ok-renew")),
  // 合同页聊天 (R-147): 承诺出场、不放他走
  "ct-promise": (b) => ctAct("/api/morale/promise", { pid: Number(b.dataset.pid) }),
  "ct-number": (b) => ctAct("/api/player/number", { pid: Number(b.dataset.pid), n: Number(($("#ct-num") || {}).value) }),
  "ct-refuse": (b) => ctAct("/api/morale/refuse", { pid: Number(b.dataset.pid) }),
  // 租借、挂牌、还价 (R-44)
  "mk-loan": (b) => mkAct("/api/market/loan", { pid: Number(b.dataset.pid), half: segVal("mk-loan-half") === "1",
    buy: segVal("mk-loan-buy") }, (r) => tf("mk-ok-loan", { s: pctOf(r.split) })),
  "mk-loanbuy": (b) => mkAct("/api/market/loanbuy", { pid: Number(b.dataset.pid) }, () => t("mk-ok-loanbuy")),
  "mk-list": (b) => {
    const mode = segVal("mk-list");
    (b.closest(".ct-compose") ? ctAct : mkAct)("/api/market/list", { pid: Number(b.dataset.pid), mode }, () => t(mode ? "mk-ok-list" : "mk-ok-unlist"));
  },
  "mk-counter": (b) => mkAct("/api/market/bid", { id: Number(b.dataset.id), counter: Number(($("#mk-c-" + b.dataset.id) || {}).value || 0) },
    (r) => tf("mk-ok-sold", { x: money(r.fee) })),
  "mk-release": async (b) => {
    if (!(await askConfirm(tf("pc-release-confirm", { p: b.dataset.who, x: money(Number(b.dataset.cost)) }), t("pc-release"), true))) return;
    (b.closest(".ct-compose") ? ctAct : mkAct)("/api/market/release", { pid: Number(b.dataset.pid) }, (r) => tf("mk-ok-release", { x: money(r.paid) }));
  },
  "mk-bid": (b) => mkAct("/api/market/bid", { id: Number(b.dataset.id), accept: !!b.dataset.yes }, () => t(b.dataset.yes ? "mk-ok-accept" : "mk-st-rejected")),
  "train-start": (b) => trainAct("/api/training/start", { pid: Number(b.dataset.train), skill: b.dataset.skill, pos: b.dataset.pos, ab: b.dataset.ab },
    tf("tr-started", { p: b.dataset.who, k: b.dataset.name || b.querySelector(".tr-opt-name").textContent })),
  "train-stop": (b) => trainAct("/api/training/stop", { pid: Number(b.dataset.train) }, tf("tr-stopped", { p: b.dataset.who })),
  "rm-promise": (b) => (currentView && currentView.tac && tacPage ? tacPromise(Number(b.dataset.pid), b.dataset.who)
    : mkAct("/api/morale/promise", { pid: Number(b.dataset.pid) }, (r) => tf("rm-ok", { p: b.dataset.who, m: Math.round(r.mood) }))),
  "rm-refuse": (b) => roomAct("/api/morale/refuse", { pid: Number(b.dataset.pid) }, (r) => tf("rm-ok-refuse", { p: b.dataset.who, m: Math.round(r.mood) })),
  "rm-let-go": (b) => roomAct("/api/market/list", { pid: Number(b.dataset.pid), mode: "par" }, () => tf("rm-ok-let-go", { p: b.dataset.who })),
  phone: () => togglePhone(),
  "ph-tab": (b) => phoneTab(b.dataset.tab),
  "ph-go": (b) => phoneGo(b.dataset.go),
  "ph-open-msgs": () => openPhone("msgs"),
  "ph-ticker": () => openPhone(state.phone && state.phone.n ? "msgs" : "news"),
  kofi: () => openKofi(),
  "kofi-go": () => kofiGo(),
  "kofi-tom": () => kofiGo("tom"),
  "ph-bid-yes": async (b) => {   // 手机里接受报价: 人会走, 先问一句 (X / Y 一按就卖人太容易手滑)
    const loan = b.dataset.kind === "loan";
    if (!(await askConfirm(tf(loan ? "ph-loan-confirm" : "ph-bid-confirm", { p: b.dataset.who, t: teamName(Number(b.dataset.buyer)), x: b.dataset.fee }), t("ph-accept")))) return;
    mkAct("/api/market/bid", { id: Number(b.dataset.id), accept: true }, () => t("mk-ok-accept"));
  },
  "ac-promote": (b) => mkAct("/api/academy/promote", { pid: Number(b.dataset.pid) }, () => tf("ac-ok", { p: b.dataset.who })),
  decide: (b) => act("/api/world/decide", { tie: b.dataset.tie, winner: Number(b.dataset.winner) }),
  kickoff: () => kickoff(),
  // 换卡 (R-34): 存盘; 游戏开着就马上写进去 (服务端等游戏重读完才回), 然后原地重画球员页, 停在「变体卡」
  "card-pick": async (b) => {
    if (busy) return;
    busy = true;
    const pid = Number(b.dataset.owner);
    let r;
    try {
      r = await api("/api/card", { pid, vid: Number(b.dataset.vid) });
    } catch (e) {
      busy = false;
      return toast(e.message);
    }
    busy = false;
    const g = r.ingame;
    toast(!g ? t("vc-later") : g.error ? tf("vc-failed", { e: igErr(g.error) }) : tf("vc-applied", { ms: g.reload_ms ?? "-" }));
    await refresh();   // state.career.cards 跟着变, 榜单 / 领奖台上他的卡换成新的
    if (currentView && currentView.ui) currentView.ui.tab = "cards";
    openPlayer(pid, null, "replace");
  },
  // 内置修改器 (R-61): 保存整份改动; 存盘后游戏开着就马上写进去, 然后原地重画球员页, 停在「修改」
  "ed-clear": (b) => {
    const row = b.closest(".ed-arow");
    const el = row && row.querySelector("input.ed-range");
    if (el) edSetNull(el, true);
  },
  "ed-save": async (b) => {
    if (busy) return;
    const patch = collectEditPatch();
    if (!patch || !Object.keys(patch).length) return toast(t("ed-nochange"));
    await edSavePatch(Number(b.dataset.pid), patch);
  },
  // 档案恢复原版: 名字、国籍、身体、惯用手脚、状态、逆足、出场、金球的改动全撤掉 (能力不撤: 改过的和练出来的混在一起分不开了)
  "ed-revert-profile": (b) => edSavePatch(Number(b.dataset.pid),
    { names: { full: "", cn: "", shirt: "", roman: "" }, nat: null, nat2: null, height: null, weight: null,
      foot: null, hand: null, form: null, injury: null, wfa: null, wfu: null, caps: null, golden: null }),
  home: () => { if (!tacLeaveGuard(closeModal)) closeModal(); },
  // 开发者模式 (R-30)
  dev: () => openDev(),
  // 预览不败专场 (R-165): 拿现在的阵容编一个整季不败, 只放那四幕
  "dv-unbeaten": async () => {
    let d;
    try {
      d = await api("/api/dev/unbeaten");
    } catch (e) {
      return toast(e.message);
    }
    ceremony(null, true, d);
  },
  "dv-run": async () => {
    try {
      await api("/api/dev/run", { seasons: dvSeasons });
    } catch (e) {
      return toast(e.message);
    }
    await refresh();      // 页头的「开发者」变成「快进中」
    openDev("replace", "run");
  },
  "dv-stop": async () => {
    try {
      await api("/api/dev/stop", {});
    } catch (e) {
      toast(e.message);
    }
    if (currentView && currentView.dev) openDev("replace", "run");
  },
  "dv-open": async (b) => {
    closeModal();
    setupMode = false;
    await act("/api/career/load", { file: b.dataset.file });
  },
  "dv-report": () => {
    const v = currentView;
    if (v && v.tabs && v.tabs[1]) renderTab(v, v.tabs[1].k, 1);
  },
  // 进入游戏: 游戏开着就切过去, 没开就让服务通过 Steam 启动 (switcher.py)
  // 退出独立大师联赛 (手机版): 由原生外壳关掉这一层并切回主档位; 电脑预览里只提示
  exit: () => {
    if (window.AndroidMlLeague && window.AndroidMlLeague.closePanel) window.AndroidMlLeague.closePanel();
    else toast("(preview) exit");
  },
  // 开新赛季 (手机版): 选联赛 / 球队 / 开始。开始走宿主 AndroidMlLeague.newSeason(team) -> Python iml_new_season
  "sp-league": (b) => { seasonPick.comp = Number(b.dataset.comp); seasonPick.team = null; seasonPick.error = ""; drawSeasonPick(); },
  "sp-team": (b) => { seasonPick.team = Number(b.dataset.teamId); seasonPick.error = ""; drawSeasonPick(); },
  "sp-start": async () => {
    if (seasonPick.busy || seasonPick.team === null) return;
    seasonPick.busy = true; drawSeasonPick();
    try {
      if (!(window.AndroidMlLeague && window.AndroidMlLeague.newSeason)) throw new Error("(preview) new season");
      const r = JSON.parse(window.AndroidMlLeague.newSeason(seasonPick.team));
      if (!r.ok) throw new Error(STRINGS["sp-fail-" + r.reason] ? t("sp-fail-" + r.reason) : t("sp-fail"));
      seasonPick.leagues = null; seasonPick.team = null;
      await refresh();
    } catch (e) {
      seasonPick.error = e.message;
    } finally {
      seasonPick.busy = false;
      if (!state.career) drawSeasonPick();
    }
  },
  game: async () => {
    let r;
    try {
      r = await api("/api/switch/game", {});
    } catch (e) {
      return toast(e.message);
    }
    const msg = { launched: "game-launching", starting: "game-starting", failed: "game-failed", unsupported: "game-unsupported" }[r.result];
    if (msg) toast(t(msg));
  },
  sound: (b) => {
    UI.setSound(!UI.soundOn);
    b.textContent = t(UI.soundOn ? "sound-on" : "sound-off");
    b.setAttribute("aria-pressed", UI.soundOn);
  },
};

// 一个操作没回来之前不接下一个: 以前连点「模拟这场」会一口气结算两场
let busy = false;
// 「处理中」(R-56): 一个请求 0.4 秒还没回来, 屏幕底部出一条带转圈的提示 (换季要几秒, 以前只是按钮全灰、像卡住了)
function working(text) {
  let el = null;
  const timer = setTimeout(() => {
    el = document.createElement("div");
    el.className = "working";
    el.setAttribute("role", "status");
    el.innerHTML = `<span class="ahead-spin" aria-hidden="true"></span><span>${esc(text || t("working"))}</span>`;
    document.body.append(el);
  }, 400);
  return () => { clearTimeout(timer); if (el) el.remove(); };
}

async function act(path, body, showReport, busyText) {
  if (busy) return;
  busy = true;
  document.querySelectorAll("#app button").forEach((b) => (b.disabled = true));
  const fid = state.next && state.next.id;
  const done = working(busyText);
  try {
    state = await api(path, body);
    lastEvent = state.event_id;
    boot = state.boot || boot;
    if (showReport && fid) holdCounts = true;   // 主页的数等战报关了再滚
    render();
    if (showReport && fid) openReport(fid);
  } catch (e) {
    toast(e.message);
    await refresh();   // 按钮还锁着, 页面也可能是旧的 (别的窗口刚结算过): 按服务端现状重画
  } finally {
    done();
    busy = false;
  }
}

// 确认框 (代替浏览器自带的 confirm: 那个手柄按不了)。默认停在「取消」: 手快连按 ✕ 也不会误删
let confirmDone = null;
function askConfirm(msg, yes, danger = false) {
  return new Promise((resolve) => {
    const box = $("#confirm"), y = $("#confirm-yes"), n = $("#confirm-no");
    const before = document.activeElement;
    $("#confirm-msg").textContent = msg;
    y.textContent = yes;
    n.textContent = t("cancel");
    y.classList.toggle("danger", danger);
    box.hidden = false;
    const M = motion();
    if (M) {
      M.from(box, { opacity: 0, duration: 0.16, ease: "power2.out", clearProps: "opacity" });
      M.from($(".confirm-box", box), { opacity: 0, scale: 0.95, duration: 0.24, ease: "power3.out", clearProps: "transform,opacity" });
    }
    confirmDone = (ok) => {
      box.hidden = true;
      confirmDone = null;
      if (before && before.isConnected && UI.mode !== "pointer") UI.focus(before, true);
      resolve(ok);
    };
    UI.focus(n, true);
  });
}
$("#confirm-yes").addEventListener("click", () => confirmDone && confirmDone(true));
$("#confirm-no").addEventListener("click", () => confirmDone && confirmDone(false));
$("#confirm").addEventListener("click", (e) => { if (e.target.id === "confirm" && confirmDone) confirmDone(false); });

// 手柄按键提示 (右下角): 只在用手柄时出现。只列这一页用得上的键: 有标签才有 L1 / R1, 有长列表才有 L2 / R2
// ------------------------------------------------------------ 底部快讯条 + 手机 (R-82)
// 快讯条: 每个页面最底下一条 (用的是页面底部本来就空着的那 58px, 不挤任何页面)。左边手机按钮 (要处理几件)、
// 中间滚动的快讯 (有要处理的事先说这个, 后面接和你有关的新闻)、右边按键提示。开球、颁奖、开档页时只留按键提示。
let dockSig = "";
let dockN = null;     // 上次手机按钮上的数 (变多了就跳一下, R-88)
let dockRot = null;   // 减少动效: 不滚, 几秒换一条
const DOCK_KINDS = ["expire", "bid", "job", "request", "academy", "retire"];
const KOFI_EVERY = 5;    // 快讯条里每 5 条插一条打赏 (R-209)
// 和 version.KOFI_URLS 同一份 (R-212 加了 Tom 的); 服务端打不开浏览器时页面自己开
const KOFI_URLS = { rbs: "https://ko-fi.com/rbsgamelab", tom: "https://ko-fi.com/tjgg260" };
function renderDock() {
  const dock = $("#dock");
  if (!dock) return;
  const ph = state && state.career && !setupMode ? state.phone : null;
  const bare = !ph || !!kick || !!cer;
  dock.classList.toggle("bare", bare);
  const btn = $(".dock-phone", dock), tk = $(".dock-ticker", dock);
  btn.hidden = tk.hidden = bare;
  if (bare) {
    clearInterval(dockRot);
    dockRot = null;
    dockSig = "";
    return;
  }
  // 键帽写在按钮上 (手柄 R3、键盘 P; 用鼠标时不写), 不占右边提示条的地方 —— 那里要留给滚动的快讯
  const cap = UI.mode === "pad" && UI.padKind ? "R3" : UI.mode === "key" ? "P" : "";
  const more = dockN != null && ph.n > dockN;
  dockN = ph.n;
  btn.innerHTML = `<span class="dock-ico" aria-hidden="true"></span>${esc(t("dock-phone"))}${ph.n ? `<span class="n">${ph.n}</span>` : ""}${cap ? `<kbd>${cap}</kbd>` : ""}`;
  const M = more && motion();
  if (M) {
    M.fromTo($(".n", btn), { scale: 0.4 }, { scale: 1, duration: 0.45, ease: "back.out(3)", clearProps: "transform" });
    M.to($(".dock-ico", btn), { keyframes: { rotation: [0, -14, 14, -14, 14, -6, 0], easeEach: "sine.inOut" }, duration: 0.6, clearProps: "transform" });
  }
  btn.setAttribute("aria-label", t("dock-phone") + (ph.n ? ` · ${ph.n}` : ""));
  const items = [];
  if (ph.n) {
    const parts = DOCK_KINDS.filter((k) => (ph.kinds || {})[k]).map((k) => tf("dk-" + k, { n: ph.kinds[k] }));
    items.push(`<span class="dock-item alert">${esc(tf("dock-alert", { n: ph.n }))}${parts.length ? ` · ${esc(parts.join(" · "))}` : ""}</span>`);
  }
  const bd = state.board;
  if (bd && !bd.sacked && bd.conf < bd.warn) items.push(`<span class="dock-item alert">${esc(tf("dock-board", { c: Math.round(bd.conf) }))}</span>`);
  for (const x of ph.ticker || []) items.push(`<span class="dock-item">${x.team ? emblem(x.team, "sm") : ""}<span>${newsText(x)}</span></span>`);
  // 打赏 (R-209): 每 KOFI_EVERY 条插一条; 不够这么多条就在最后放一条 (快讯条循环滚, 等于每圈一次)
  if (items.length) {
    const kofi = `<span class="dock-item kofi" data-act="kofi"><span class="kofi-ico" aria-hidden="true">☕</span><span>${esc(t("kofi-ticker"))}</span></span>`;
    for (let i = KOFI_EVERY; i < items.length; i += KOFI_EVERY + 1) items.splice(i, 0, kofi);
    if (items[items.length - 1] !== kofi) items.push(kofi);
  }
  const sig = `${lang}|${UI.reduced}|${items.join("")}`;
  if (sig === dockSig) return;
  dockSig = sig;
  clearInterval(dockRot);
  dockRot = null;
  if (!items.length) { tk.innerHTML = ""; return; }
  if (UI.reduced) {
    let i = 0;
    const show = () => { tk.innerHTML = `<div class="dock-track still" data-act="ph-ticker">${items[i % items.length]}</div>`; i++; };
    show();
    if (items.length > 1) dockRot = setInterval(show, 5000);
    return;
  }
  // 两份一样的接在一起往左滚, 滚过一份正好接上; 速度一定 (每秒 60px), 越长滚得越久
  const run = items.join(`<span class="dock-sep" aria-hidden="true">·</span>`) + `<span class="dock-sep" aria-hidden="true">·</span>`;
  tk.innerHTML = `<div class="dock-track" data-act="ph-ticker"><span class="dock-run">${run}</span><span class="dock-run" aria-hidden="true">${run}</span></div>`;
  requestAnimationFrame(() => {
    const r = tk.querySelector(".dock-run"), tr = tk.querySelector(".dock-track");
    if (r && tr) tr.style.setProperty("--dock-dur", Math.max(20, r.offsetWidth / 60).toFixed(1) + "s");
  });
}

// 手机: 从右下角弹出来, 盖在当前页面上一层 (焦点只在手机里走, B / Esc / R3 关上, 点手机外面也关上)。
// 三个应用: 消息 (要你回应的, 就地处理) / 新闻 / 转会, LB / RB 换
let phone = null;   // { tab, data, back: 打开前焦点在哪, seq }
let phoneCache = null;   // 上次拉到的手机数据: 再打开时先拿它画, 后台再刷新
const phoneOpen = () => !!phone && !$("#phone").hidden;
const phoneTabs = () => ["msgs", ...(state && state.board ? ["board"] : []), "news", "tr"];
function togglePhone() {
  if (phoneOpen()) closePhone();
  else openPhone();
}
function openPhone(tab) {
  if (!state || !state.phone || setupMode || confirmDone || kick || cer) return UI.sound("edge");
  if (ovOpen()) closeOverview();
  if (phone && phone.kofi) $("#phone").innerHTML = "";   // 打赏小窗开着: 换回手机, 外壳重画
  const back = phone ? phone.back : document.activeElement;
  phone = { tab: tab || (state.phone.n ? "msgs" : "news"), data: phone ? phone.data : phoneCache, back, seq: 0 };
  $("#phone").hidden = false;
  const M = motion();
  if (M) M.from("#phone", { opacity: 0, duration: 0.16, ease: "power2.out", clearProps: "opacity" });
  UI.sound("ok");
  renderPhone(true);
  phoneLoad(true);
}
function closePhone(quiet = false) {
  if (!phone) return;
  const back = phone.back;
  phone = null;
  const el = $("#phone");
  el.hidden = true;
  el.innerHTML = "";
  if (!quiet) UI.sound("back");
  if (UI.mode !== "pointer") {
    if (back && back.isConnected && back !== document.body) UI.focus(back, true);
    else UI.focusDefault();
  }
  renderHints();
}
async function phoneLoad(first = false) {
  if (!phone || phone.kofi) return;
  const seq = ++phone.seq;
  let d;
  try {
    d = await api("/api/phone");
  } catch (e) {
    return toast(e.message);
  }
  if (!phone || seq !== phone.seq) return;
  phone.data = phoneCache = d;
  renderPhone(first);
  if (phone.tab === "news") phoneSeen();
}
// 看了新闻: 标已读 (快讯条、手机标签上的数跟着清)
async function phoneSeen() {
  const d = phone && phone.data;
  if (!d || !d.news.length || d.news[0].id <= d.seen) return;
  const top = d.news[0].id;
  d.seen = top;
  try {
    state = await api("/api/news/seen", { id: top });
    render();
  } catch (e) { /* 标已读失败不要紧 */ }
}
function phoneTab(k) {
  if (!phone || !phoneTabs().includes(k)) return;
  if (phone.tab === k) return;
  const tabs = phoneTabs();
  const dir = Math.sign(tabs.indexOf(k) - tabs.indexOf(phone.tab));
  phone.tab = k;
  UI.sound("move");
  renderPhone(true, dir);
  if (k === "news") phoneSeen();
}
function phoneStep(d) {
  if (!phone) return;
  if (phone.kofi) return UI.sound("edge");
  const tabs = phoneTabs();
  const i = tabs.indexOf(phone.tab) + d;
  if (i < 0 || i >= tabs.length) return UI.sound("edge");
  phoneTab(tabs[i]);
}
// 「去看」: 关上手机, 去处理的地方
function phoneGo(go) {
  if (go === "board") return phoneTab("board");
  if (go === "news") return openNews("push", { phone: true });   // 手机先不关: 新闻页从手机长出来 (openModal 的 fx.phone)
  closePhone(true);
  if (go === "table") return openStandings();
  if (go === "seasons") return openSeasons();
  const toHub = () => { if (!$("#modal").hidden && !tacLeaveGuard(closeModal)) closeModal(); };
  if (go === "bids") return openMarket("push", "bids");
  if (go === "academy") return openTraining("push", null, "academy");
  if (go === "training") return openTraining();
  if (go === "room") {
    const toRoom = () => { if (currentView && currentView.tac) renderTab(currentView, "room", 0); };
    if (currentView && currentView.tac && !$("#modal").hidden) return toRoom();
    return openTactics().then(toRoom);
  }
  toHub();
  if (go === "national") return selectTile("national");
  if (go === "retire") return selectTile("next");
}
const phFace = (pid, team) => `<img class="face" src="${img("face", pid)}" loading="lazy" ${faceErr(team)} alt="">`;
let phRowKey = "";   // 正在画的那条消息是谁 (phoneMsgs 每条先设好): 刷新前后对得上「哪行是新来的、哪行没了」(R-88)
const phMsgKey = (m) => `${m.k}:${m.id ?? m.pid ?? (m.p && m.p.pid) ?? m.team ?? ""}`;
const phRow = (lead, text, btns, cls = "") => `<div class="row ph-msg${cls}" data-mk="${esc(phRowKey)}" data-flip-id="${esc(phRowKey)}">${lead}<div class="grow">${text}</div>${btns ? `<div class="ph-acts">${btns}</div>` : ""}</div>`;
const phBtn = (label, act, data = "", cls = "") => `<button class="pill compact${cls}" data-act="${act}"${data}>${esc(label)}</button>`;
function phoneMsgs(d) {
  const rows = [];
  for (const m of d.msgs) {
    phRowKey = phMsgKey(m);
    if (m.k === "bid") {
      const who = pname(m.p), fee = money(m.fee);
      rows.push(phRow(phFace(m.p.pid, m.buyer), tf(m.kind === "loan" ? "ph-bid-loan" : m.swap_p ? "ph-bid-swap" : "ph-bid",
        { t: esc(teamName(m.buyer)), p: who, x: esc(fee), s: m.swap_p ? pname(m.swap_p) : "" }),
        phBtn(t("ph-accept"), "ph-bid-yes", ` data-id="${m.id}" data-kind="${esc(m.kind)}" data-buyer="${m.buyer}" data-who="${who}" data-fee="${esc(fee)}"`, " primary")
        + phBtn(t("ph-reject"), "mk-bid", ` data-id="${m.id}"`)
        + phBtn(t("ph-detail"), "ph-go", ` data-go="bids"`, " ghost")));
    } else if (m.k === "job") {
      const s = state.teams && state.teams[m.team] ? state.teams[m.team].strength : "-";
      rows.push(phRow(emblem(m.team, "md"), tf(m.kind === "poach" ? "ph-job-poach" : "ph-job-sacked", { t: esc(teamName(m.team)), s }),
        phBtn(t("ph-accept"), "bd-accept", ` data-team="${m.team}"`, " primary") + phBtn(t("ph-go"), "ph-go", ` data-go="board"`, " ghost")));
    } else if (m.k === "request") {
      const who = pname(m.p);
      const tag = m.sulk ? `<span class="fit-tag inj">${t("rm-sulk")}</span>` : m.listed ? `<span class="fit-tag">${t("rm-listed")}</span>`
        : `<span class="fit-tag ban">${tf("rm-wait", { n: m.wait || 0, m: m.need })}</span>`;
      rows.push(phRow(phFace(m.p.pid, state.career.user_team), `${tf("ph-req", { p: who })} ${tag}`,
        m.sulk || m.listed ? phBtn(t("ph-go"), "ph-go", ` data-go="room"`, " ghost")
          : phBtn(t("rm-let-go"), "rm-let-go", ` data-pid="${m.p.pid}" data-who="${who}"`) + phBtn(t("rm-refuse"), "rm-refuse", ` data-pid="${m.p.pid}" data-who="${who}"`)));
    } else if (m.k === "expire") {   // 合同这季到期 (R-85): 一键续 / 放走 / 谈合同; 最后 5 场标红
      const who = pname(m.p);
      rows.push(phRow(phFace(m.p.pid, state.career.user_team), tf("ph-expire", { p: who, w: esc(money(m.ask_wage)), y: m.ask_years })
        + (m.request ? ` <span class="fit-tag inj">${t("se-req")}</span>` : m.must ? ` <span class="fit-tag ban">${t("se-must")}</span>` : ""),
        (m.request ? "" : phBtn(t("ph-renew"), "se-renew", ` data-pid="${m.p.pid}" data-who="${who}"`, " primary"))
        + phBtn(t("ph-let-go"), "se-go", ` data-pid="${m.p.pid}" data-who="${who}"`)
        + phBtn(t("ph-talk"), "exp-talk", ` data-pid="${m.p.pid}"`, " ghost"), m.urgent ? " urgent" : ""));
    } else if (m.k === "academy" || m.k === "retire" || m.k === "train") {
      const go = { academy: "academy", retire: "retire", train: "training" }[m.k];
      rows.push(phRow("", esc(tf("ph-" + m.k, { n: m.n })),
        phBtn(t("ph-go"), "ph-go", ` data-go="${go}"`), m.k === "train" ? " quiet" : ""));
    }
  }
  for (const o of ntState().offers || []) {   // 执教国家队的邀请 (R-71)
    phRowKey = `nt:${o.nation}`;
    rows.splice(0, 0, phRow(emblem(o.nation, "md"), tf("ph-nt", { t: esc(ntName(o.nation)) }),
      phBtn(t("nt-accept"), "nt-accept", ` data-nation="${o.nation}"`, " primary") + phBtn(t("nt-decline"), "nt-decline", ` data-nation="${o.nation}"`)));
  }
  phRowKey = "kofi";   // 打赏 (R-209): 固定在第一条, 淡一点, 不算进要处理的数
  const kofi = phRow(`<span class="kofi-ico lead" aria-hidden="true">☕</span>`, esc(t("kofi-msg")), phBtn(t("kofi-btn"), "kofi"), " quiet kofi");
  return kofi + (rows.length ? rows.join("") : `<div class="empty">${t("ph-no-msgs")}</div>`);
}

// 打赏小窗 (R-209): 借手机的外壳 (#phone + .ph-frame), 没有标签; B / Esc / R3 / 点外面关上, 和手机一样。
// 开档页、关于页也能开 (不要存档), 所以不走 openPhone
function openKofi() {
  if (confirmDone || kick || cer) return UI.sound("edge");
  if (ovOpen()) closeOverview();
  const el = $("#phone");
  const back = phone ? phone.back : document.activeElement;
  phone = { tab: "kofi", kofi: true, data: null, back, seq: 0 };
  el.hidden = false;
  UI.sound("ok");
  const c = state && state.career;
  const when = c ? (c.today ? fmtDate(c.today) : c.season_label || "") : "";
  el.innerHTML = `<div class="ph-frame ph-kofi"><div class="ph-status"><span>${esc(when)}</span><span>Ko-fi</span></div>
    <h2 class="ph-title" id="phone-title"><span class="kofi-ico" aria-hidden="true">☕</span>${esc(t("kofi-title"))}</h2>
    <div class="ph-body scroller"><div class="ph-card kofi-card">
      <div class="kofi-cup" aria-hidden="true">☕</div>
      <h3 class="ph-h">RBs GameLab</h3>
      <p class="ph-note">${esc(t("kofi-body"))}</p>
      <div class="ph-btns"><button class="pill primary" data-act="kofi-go">${esc(t("kofi-open"))}</button></div>
      <p class="ph-note muted">${esc(KOFI_URLS.rbs.replace(/^https:\/\//, ""))} · ${esc(t("kofi-how"))}</p>
    </div><div class="ph-card kofi-card">
      <h3 class="ph-h">Tom Gibbons</h3>
      <p class="ph-note">${esc(t("kofi-tom-body"))}</p>
      <div class="ph-btns"><button class="pill primary" data-act="kofi-tom">${esc(t("kofi-open"))}</button></div>
      <p class="ph-note muted">${esc(KOFI_URLS.tom.replace(/^https:\/\//, ""))} · ${esc(t("kofi-how"))}</p>
    </div><p class="ph-note kofi-free">${esc(t("kofi-free"))}</p></div></div>`;
  const G = motion(), frame = $(".ph-frame", el);
  if (G) {
    G.from(frame, { scale: 0.25, autoAlpha: 0, transformOrigin: "100% 100%", duration: 0.45, ease: "back.out(1.5)", clearProps: "transform,opacity,visibility,transformOrigin" });
    G.from(el.querySelectorAll(".kofi-card > *, .kofi-free"), { y: 14, autoAlpha: 0, duration: 0.32, ease: "power3.out", stagger: 0.04, delay: 0.09, clearProps: "all" });
  }
  if (UI.mode !== "pointer") UI.focus($('[data-act="kofi-go"]', el), true);
  renderHints();
}
// 用默认浏览器开 (那边可能登着 PayPal); 服务端开不了 (局域网看板、没浏览器) 就在这个窗口里开
async function kofiGo(who = "rbs") {
  let ok = false;
  try {
    const r = await fetch(who === "tom" ? "/api/open/kofi/tom" : "/api/open/kofi", { method: "POST" });
    ok = r.ok;
  } catch (e) { /* 走下面 */ }
  if (!ok) window.open(KOFI_URLS[who] || KOFI_URLS.rbs, "_blank", "noopener");
  toast(t("kofi-opened"));
}
function phoneBoard() {
  const b = state.board;
  if (!b) return `<div class="empty">${t("loading")}</div>`;
  const offers = offerRows(b);
  if (b.sacked) {
    return `<div class="ph-card"><h3 class="ph-h">${t("bd-sacked")}</h3>
      <p class="ph-note">${b.sacked_mid ? tf("bd-sacked-sub-mid", { t: esc(teamName(state.career.user_team)), p: b.position ?? "-", g: (b.target || {}).league ?? "-" })
        : tf("bd-sacked-sub", { t: esc(teamName(state.career.user_team)) })}</p></div>${offers}`;
  }
  const tg = b.target || {};
  const gap = b.position && tg.league ? b.position - tg.league : null;
  const track = gap == null ? t("bd-now-none") : `${tf("bd-now", { p: b.position })} · ${gap <= 0 ? t("bd-on-track") : tf("bd-off-track", { n: gap })}`;
  const last = b.last ? tf("bd-last", { p: b.last.position, t: b.last.target, d: b.last.conf }) + (b.last.bonus ? tf("bd-bonus", { b: money(b.last.bonus) }) : "") : "";
  return `<div class="ph-card"><h3 class="ph-h${b.conf < b.warn ? " warn" : ""}">${tf("bd-conf-line", { c: Math.round(b.conf) })}</h3>${confBar(b)}
      ${b.shield ? `<p class="ph-note buff">${esc(tf("bd-shield", { s: b.shield.label || seasonAt(b.shield.to) }))}</p>` : ""}
      <p class="ph-note">${t("bd-goal")}：<b>${goalText(tg)}</b> · ${track}${tg.ucl ? ` · ${tf("bd-ucl-goal", { t: tg.ucl })}${b.ucl_position ? ` (${b.ucl_position})` : ""}` : ""}</p>
      ${b.strikes ? `<p class="ph-note buff">${tf("bd-strike", { s: b.sack })}</p>` : ""}
      ${last ? `<p class="ph-note">${last}</p>` : ""}
      <div class="ph-btns">${phBtn(t("standings"), "ph-go", ` data-go="table"`)}${state.career.history.length ? phBtn(t("seasons"), "ph-go", ` data-go="seasons"`) : ""}</div></div>
    <h3 class="ph-sub">${t("bd-offers")}</h3>${offers || `<div class="empty">${t("bd-no-offers")}</div>`}${offers ? `<p class="ph-note">${t("bd-poach-hint")}</p>` : ""}
    <p class="ph-note muted">${tf("bd-expected", { e: tg.expected ?? "-", n: tg.n ?? "-" })} ${tf("bd-rules", { w: b.warn, s: b.sack, p: b.poach })}</p>`;
}
function phoneNews(d) {
  const top = `<div class="ph-more">${phBtn(t("ph-all-news"), "ph-go", ` data-go="news"`)}</div>`;
  if (!d.news.length) return top + `<div class="empty">${t("news-none")}</div>`;
  return top + d.news.map((x) => `<div class="ph-news${x.id > d.seen ? " unread" : ""}">${x.p ? phFace(x.p.pid, x.team) : x.team ? emblem(x.team, "md") : `<span class="face-gap"></span>`}
    <div class="grow"><div class="ph-when">${newsWhen(x)}</div><div>${newsText(x)}</div></div></div>`).join("");
}
function phoneTransfers(d) {
  if (!d.transfers.length) return `<div class="empty">${t("ph-no-tr")}</div>`;
  return d.transfers.map((x) => `<div class="ph-news">${phFace(x.p.pid, x.to)}<div class="grow"><div class="ph-when">${esc(x.label || "")}</div><div>${mkLogText(x)}</div></div></div>`).join("");
}
// 手机外壳只在打开时画一次 (入场动画只放这一回); 之后切应用、刷新数据只换状态栏、标签和内容 ——
// 以前每次整个重画, 切个标签整部手机跟着重新滑上来一遍, 看着很僵 (R-84)。
// 选中的标签底下那块白色滑过去 (.ph-ind), 内容从切过去的方向滑进来; 同一个应用里刷新数据不动画、滚动位置留着
function renderPhone(focusFirst = false, dir = 0) {
  const el = $("#phone");
  if (!phone || !el || phone.kofi) return;
  const d = phone.data, c = state.career, ph = state.phone || {};
  const keep = !focusFirst && UI.mode !== "pointer" && el.contains(document.activeElement) ? focusKey(document.activeElement) : null;
  const bd = state.board;
  const bdWarn = bd && !bd.sacked && (bd.conf < bd.warn || bd.strikes) ? "!" : 0;
  const tabs = [["msgs", t("ph-msgs"), ph.n], ...(bd ? [["board", t("tile-board"), bdWarn]] : []), ["news", t("ph-news"), ph.unread], ["tr", t("ph-tr"), 0]];
  const when = c.today ? fmtDate(c.today) : c.season_label || "";
  const body = phone.tab === "board" ? phoneBoard() : !d ? `<div class="empty">${t("loading")}</div>`
    : phone.tab === "msgs" ? phoneMsgs(d) : phone.tab === "news" ? phoneNews(d) : phoneTransfers(d);
  let frame = el.querySelector(".ph-frame");
  const first = !frame;
  if (first) {
    el.innerHTML = `<div class="ph-frame"><div class="ph-status"></div><h2 class="ph-title" id="phone-title"></h2>
      <nav class="ph-tabs" role="tablist" data-nav-group="ph-tabs"><span class="ph-ind" aria-hidden="true"></span></nav><div class="ph-body scroller"></div></div>`;
    frame = el.querySelector(".ph-frame");
  }
  $(".ph-status", frame).innerHTML = `<span>${esc(when)}</span><span>${state.market ? money(state.market.cash) : ""}</span>`;
  $(".ph-title", frame).innerHTML = `${emblem(c.user_team, "sm")}${esc(teamName(c.user_team))}`;
  const nav = $(".ph-tabs", frame);
  nav.querySelectorAll(".ph-tab").forEach((x) => x.remove());
  nav.insertAdjacentHTML("beforeend", tabs.map(([k, label, n]) => `<button class="ph-tab${phone.tab === k ? " on" : ""}" role="tab"
    aria-selected="${phone.tab === k}" data-act="ph-tab" data-tab="${k}"${phone.tab === k ? " data-nav-default" : ""}>${esc(label)}${n ? `<span class="n">${n}</span>` : ""}</button>`).join(""));
  // 内容: 换一块新的 (切应用时带方向的滑入); 同一个应用里刷新就原地换, 滚到哪还在哪
  const old = $(".ph-body", frame);
  const same = old.dataset.tab === phone.tab;
  const top = same ? old.scrollTop : 0;
  const prevRows = same ? new Map([...old.querySelectorAll("[data-mk]")].map((el) => [el.dataset.mk, { el, r: el.getBoundingClientRect() }])) : null;
  const flipState = same && window.gsap && window.Flip && prevRows.size ? Flip.getState(old.querySelectorAll("[data-mk]")) : null;   // R-89
  const pane = document.createElement("div");
  pane.className = "ph-body scroller";
  pane.dataset.tab = phone.tab;
  if (phone.tab === "news" || phone.tab === "tr") {   // 新闻、转会是纯文字: 整块能拿焦点, 上下键滚它 (data-scroll-focus, R-20)
    pane.tabIndex = 0;
    pane.dataset.scrollFocus = "";
  }
  pane.innerHTML = body;
  old.replaceWith(pane);
  pane.scrollTop = top;
  phoneInd(nav, !first && dir !== 0);
  phoneMotion(frame, pane, first, prevRows, dir, flipState);
  if (UI.mode !== "pointer") {
    const again = keep && $(keep, el);
    const firstEl = el.querySelector(".ph-body button, .ph-body[tabindex]") || el.querySelector(".ph-tab.on");
    UI.focus(again || firstEl, true);
  }
  renderHints();
}
// 手机的弹性 (R-88, 照 Telegram): 打开时从快讯条的手机按钮那里弹出来、消息一行行升上来;
// 同一个应用里刷新: 新来的消息弹进来, 处理掉的淡出, 其余的从原来的位置滑到新位置 (FLIP)。减少动效时都不动
// R-89: GSAP —— 弹出用 back.out 的回弹、一行行升上来用 stagger、刷新时换位置用 Flip (新来的走 onEnter)、处理掉的影子用 gsap.to
function phoneMotion(frame, pane, first, prevRows, dir, flipState) {
  const G = motion();
  if (!G) return;
  if (first) {
    const b = $(".dock-phone"), fr = frame.getBoundingClientRect();
    let origin = "100% 100%";
    if (b && !b.hidden) {
      const br = b.getBoundingClientRect();
      origin = `${(br.left + br.width / 2 - fr.left) / zk()}px ${(br.top + br.height / 2 - fr.top) / zk()}px`;
    }
    G.from(frame, { scale: 0.25, autoAlpha: 0, transformOrigin: origin, duration: 0.45, ease: "back.out(1.5)", clearProps: "transform,opacity,visibility,transformOrigin" });
  }
  if (dir) {                               // 切应用: 整块带方向滑进来 (R-84), 行不另外动
    G.from(pane, { x: dir * 28, opacity: 0, duration: 0.26, ease: "power3.out", clearProps: "transform,opacity" });
    return;
  }
  const rows = [...pane.querySelectorAll(".ph-msg, .ph-news")].slice(0, 8);
  if (!prevRows || !prevRows.size) {       // 原来没有行 (刚打开、载入中、原来是空的): 一行行升上来
    G.from(rows, { y: 14, autoAlpha: 0, duration: 0.32, ease: "power3.out", stagger: 0.04, delay: first ? 0.09 : 0, clearProps: "all" });
    return;
  }
  if (flipState) {
    // 同一条 (data-flip-id 对得上) 从原来的位置滑到新位置; 新来的带回弹弹进来
    Flip.from(flipState, {
      targets: pane.querySelectorAll("[data-mk]"), duration: 0.32, ease: "power3.out",
      onEnter: (els) => G.fromTo(els, { autoAlpha: 0, scale: 0.86, y: 10 },
        { autoAlpha: 1, scale: 1, y: 0, duration: 0.45, ease: "back.out(1.8)", clearProps: "transform,opacity,visibility" }),
    });
  }
  const now = new Set([...pane.querySelectorAll("[data-mk]")].map((el) => el.dataset.mk));
  for (const [k, { el, r }] of prevRows) {   // 处理掉的: 原地留个影子淡出
    if (now.has(k)) continue;
    const ghost = el.cloneNode(true);
    ghost.classList.add("ph-ghost");
    ghost.removeAttribute("data-flip-id");
    Object.assign(ghost.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
    document.body.appendChild(ghost);
    G.to(ghost, { autoAlpha: 0, x: 24, scale: 0.97, duration: 0.26, ease: "power2.in", onComplete: () => ghost.remove() });
  }
}
// 选中标签底下的白块: 挪到选中的那个下面 (切应用时滑过去, 其余时候直接到位)
function phoneInd(nav, animate) {
  const ind = $(".ph-ind", nav), on = $(".ph-tab.on", nav);
  if (!ind || !on) return;
  const to = { x: on.offsetLeft, width: on.offsetWidth };
  const G = animate && motion();
  if (G) G.to(ind, { ...to, duration: 0.36, ease: "back.out(1.3)", overwrite: true });
  else if (window.gsap) gsap.set(ind, { ...to, overwrite: true });
  else Object.assign(ind.style, { width: to.width + "px", transform: `translateX(${to.x}px)` });
}
// 点手机外面 (那层暗色): 关上
document.addEventListener("click", (e) => { if (phoneOpen() && e.target === $("#phone")) closePhone(); });

// ------------------------------------------------------------ 结束赛季 (R-85)
// 赛季踢完以后「下一场」那块是「结束赛季…」, 点进这一页: 合同到期的人逐个定 (主力 / 轮换 / 明星以上必须定, 边缘不选就放走),
// 退役去向的入口, 确认以后会发生什么; 「确认结束赛季」必须定的都定了才能按, 按了再问一句
async function openSeasonEnd(nav = "push") {
  const seq = ++openSeq;
  let v;
  try {
    v = await api("/api/season/end");
  } catch (e) {
    return toast(e.message);
  }
  if (seq !== openSeq) return;
  delete $("#modal").dataset.player;
  const mine = state.career.user_team;
  const row = (r) => {
    const who = pname(r);
    const tag = r.request ? `<span class="fit-tag inj">${t("se-req")}</span>` : r.must ? (r.gone ? "" : `<span class="fit-tag ban">${t("se-must")}</span>`)
      : `<span class="fit-tag">${t("se-fringe")}</span>`;
    const acts = r.gone ? `<span class="fit-tag inj">${t("se-gone")}</span>${phBtn(t("se-undo"), "se-undo", ` data-pid="${r.pid}" data-who="${who}"`, " ghost")}`
      : (r.request ? "" : phBtn(`${t("se-renewed")} · ${money(r.ask_wage)}`, "se-renew", ` data-pid="${r.pid}" data-who="${who}"`, " primary"))
        + phBtn(t("ph-let-go"), "se-go", ` data-pid="${r.pid}" data-who="${who}"`) + phBtn(t("ph-talk"), "exp-talk", ` data-pid="${r.pid}"`, " ghost");
    return `<div class="row se-row${r.must && !r.gone ? " must" : ""}${r.gone ? " gone" : ""}">${phFace(r.pid, mine)}
      <div class="grow"><div><b>${who}</b> <span class="muted">${esc(posL(r.position))} · ${r.age ?? ""} · ${r.overall ?? ""}</span> ${tag}</div>
        <div class="muted">${tf("se-terms", { a: money(r.wage_now), b: money(r.ask_wage), y: r.ask_years })}</div></div>
      <div class="se-acts">${acts}</div></div>`;
  };
  const left = fillPanel(v.expiring.length ? v.expiring.map(row).join("") : `<div class="empty">${t("se-none")}</div>`,
    `<h2 class="panel-head">${t("se-contracts")} <span class="muted">${v.expiring.length}</span></h2>`);
  const ready = !v.blockers;
  const right = fillPanel(`<p class="hero-note">${tf("se-sub", { n: v.next_label || tf("season", { n: v.season + 1 }) })}</p>
    ${v.retire_open ? `<div class="row se-row">${esc(tf("se-retire", { n: v.retire_open }))}<div class="se-acts">${phBtn(t("se-go-retire"), "se-retire")}</div></div>` : ""}
    <p class="se-state ${ready ? "ok" : "warn"}" aria-live="polite">${esc(ready ? t("se-ready") : tf("se-blockers", { n: v.blockers }))}</p>
    <div class="hero-actions"><button class="pill primary" data-act="se-confirm"${ready && v.finished && !v.sacked ? "" : " disabled"}>${t("se-confirm")}</button></div>`,
    `<h2 class="panel-head">${esc(v.label || tf("season", { n: v.season }))}</h2>`);
  openModal(glowHtml(mine) + pageHead(t("se-title"), leagueKicker()) + pageBody(`<div class="cols se-cols" data-nav-sides>${left}${right}</div>`),
    false, { label: () => t("se-title"), reopen: (x) => openSeasonEnd(x) }, nav);
}
async function seasonExpire(b, choice) {
  if (busy) return;
  busy = true;
  const who = b.dataset.who || "";
  try {
    const r = await api("/api/season/expire", { pid: Number(b.dataset.pid), choice });
    state = r.state;
    render();
    const res = r.result || {};
    if (res.ok) {
      if (choice === "renew") toast(tf("ph-ok-renew", { p: who, w: money(res.wage), y: res.years }), 3000, true);
      else if (choice === "go") toast(tf("ph-ok-go", { p: who }), 3000, true);
      if (currentView && !$("#modal").hidden) currentView.reopen("replace");
    } else {
      toast(mkWhy(res), 5000);
    }
  } catch (e) {
    toast(e.message);
  } finally {
    busy = false;
  }
}

// ------------------------------------------------------------ 弹出层 (R-136)
// 一块地方两层: 平时看 base; 按 X (□) 或点「看…」的按钮, alt 从右边滑出来正好盖住 base (和手机一样的弹法), B (○) / 再按 X 收回。
// 球队页的比赛数据、积分榜上的赛果、欧冠的助攻榜都用它。开着的按 key 记住, 重画 (轮询、换语言) 以后照样开着
const flipOpen = new Set();
const flipHtml = (key, base, alt, off, on, cls = "") => {
  const o = flipOpen.has(key);
  return `<div class="flip${cls ? " " + cls : ""}${o ? " on" : ""}" data-flip="${key}" data-off="${esc(off)}" data-on="${esc(on)}">`
    + `<div class="flip-base"${o ? " inert" : ""}>${base}</div><div class="flip-alt"${o ? "" : " hidden"}>${alt}</div></div>`;
};
// 开关按钮 (鼠标用; 手柄 / 键盘按 X): 写的是按了会看到什么
const flipBtn = (key, off, on) => `<button class="pill compact flip-btn" data-act="flip" data-key="${key}" aria-pressed="${flipOpen.has(key)}">${esc(flipOpen.has(key) ? on : off)}</button>`;
function flipFind() {
  const layer = !$("#modal").hidden ? $("#modal") : $("#app");
  const all = [...layer.querySelectorAll(".flip")].filter((f) => f.getClientRects().length);
  const el = document.activeElement;
  return all.find((f) => el && f.contains(el)) || all[0] || null;
}
function flipSet(f, open) {
  const key = f.dataset.flip, base = f.querySelector(":scope > .flip-base"), alt = f.querySelector(":scope > .flip-alt");
  if (open === f.classList.contains("on")) return;
  const hadFocus = base.contains(document.activeElement) || alt.contains(document.activeElement);
  if (open) flipOpen.add(key);
  else flipOpen.delete(key);
  f.classList.toggle("on", open);
  base.inert = open;
  // 领奖台的动态卡 (R-137): 看得见的那层动, 盖住的那层停下 (不在后台解码视频)
  for (const [layer, on] of [[base, !open], [alt, open]]) layer.querySelectorAll(".gcard[data-flive]").forEach((g) => { g.dataset.live = on ? "always" : "off"; });
  document.querySelectorAll(`.flip-btn[data-key="${key}"]`).forEach((b) => {
    b.textContent = open ? f.dataset.on : f.dataset.off;
    b.setAttribute("aria-pressed", open);
  });
  const G = motion();
  if (open) {
    alt.hidden = false;
    alt.inert = false;
    if (G) G.fromTo(alt, { xPercent: 100, autoAlpha: 0 }, { xPercent: 0, autoAlpha: 1, duration: 0.34, ease: "power3.out", clearProps: "transform,opacity,visibility" });
  } else {
    alt.inert = true;
    const done = () => { if (!f.classList.contains("on")) alt.hidden = true; };
    if (G) G.to(alt, { xPercent: 100, autoAlpha: 0, duration: 0.24, ease: "power2.in", clearProps: "transform,opacity,visibility", onComplete: done });
    else done();
  }
  if (hadFocus && UI.mode !== "pointer") {   // 焦点跟着到看得见的那一层
    const to = (open ? alt : base).querySelector('button:not([disabled]), [tabindex="0"]');
    if (to) UI.focus(to, true);
  }
  UI.sound(open ? "ok" : "back");
  renderHints();
}

// ------------------------------------------------------------ X / Y 快捷键 (R-80)
// 按焦点在哪定: 列表的一行里有按钮 -> Y = 第一个、X = 第二个 (不用先往右走到按钮上);
// 没有就看这一页: 有弹出层 X 开 / 关它; 战术页 Y = 一键排阵、X = 恢复自动。都没有就顶一下。
// 主页上 X 只管弹出层 (R-137: 有的栏目 X 开始比赛、有的弹出, 很怪), 开始比赛、模拟这场只在「下一场」里按按钮
const FACE_ROW = "tr, .row, .tr-row, .news-row, .tac-row, .mk-row, .mk-btile";
function faceAction(which) {
  if (confirmDone || kick || cer || ovOpen()) return null;
  if (mkPicking && mkPicking.open) return which === "y" ? { label: t("mk-f-reset"), run: () => mkFpReset() } : null;   // 转会筛选面板 (R-197): Y 重置
  const inPage = !$("#modal").hidden;
  const ph = phoneOpen();
  const layer = ph ? $("#phone") : inPage ? $("#modal") : $("#app");
  const el = document.activeElement;
  const row = el && el !== document.body && layer.contains(el) ? el.closest(FACE_ROW) : null;
  if (row && layer.contains(row)) {
    const btns = [...row.querySelectorAll("button[data-act]:not([disabled])")].filter((b) => b !== row && b.offsetParent !== null);
    const b = btns[which === "y" ? 0 : 1];
    if (b) return { label: b.textContent.replace(/\s+/g, " ").trim(), run: () => b.click() };
    if (btns.length) return null;   // 这一行只有一个按钮: X 没东西, 不落到整页的操作上 (免得以为是这一行的)
  }
  if (ph) return null;
  const cc = which === "x" && el && el.closest && el.closest(".mk-ccard");   // 我的合同的卡 (R-146): X 翻焦点这张
  if (cc && layer.contains(cc)) return { label: t(cc.classList.contains("on") ? "mk-c-x-off" : "mk-c-x-on"), run: () => mkCardFlip(cc) };
  const fl = which === "x" && flipFind();      // 这一页有弹出层 (R-136): X 开 / 关它
  if (fl) return { label: fl.classList.contains("on") ? fl.dataset.on : fl.dataset.off, run: () => flipSet(fl, !fl.classList.contains("on")) };
  if (!inPage) return null;
  if (inPage && tacOnLineup()) {
    const P = tacPage;   // 比赛计划 (R-195): 和游戏一样
    if (P && P.overlay) return which !== "y" ? null : P.overlay === "sort" ? { label: t("tac-sort-order"), run: () => ACTIONS["tac-sort-ord"]() }
      : { label: t("tac-filter-reset"), run: () => ACTIONS["tac-fpos-reset"]() };
    if (which === "x") return { label: t(P && P.formOn ? "tac-x-basic" : "tac-x-form"), run: () => ACTIONS["tac-x"]() };
    const tp = el && el.dataset && el.dataset.tp;
    return tp ? { label: t("tac-y"), run: () => openPlayer(Number(tp), state.career.user_team) } : null;
  }
  return null;
}
function faceAct(which) {
  const a = faceAction(which);
  if (!a) return UI.sound("edge");
  if (!(which === "x" && (flipFind() || (document.activeElement && document.activeElement.closest(".mk-ccard"))))) UI.sound("ok");   // 弹出层自己出声 (开 / 关不一样)
  a.run();
}
// 焦点换了 (换了一行), 提示条上的 X / Y 跟着换; 一帧里只画一次
let hintsRaf = 0;
document.addEventListener("focusin", () => {
  if (UI.mode === "pointer" || hintsRaf) return;
  hintsRaf = requestAnimationFrame(() => { hintsRaf = 0; renderHints(); });
});

function renderHints() {
  syncTabKeys();
  const h = $("#hints");
  const keys = UI.mode === "key";           // 键盘也给提示条 (R-57): 以前只有接手柄才出, 键盘的快捷键哪里都没写
  if (!keys && (UI.mode !== "pad" || !UI.padKind)) {
    h.hidden = true;
    return;
  }
  const g = keys ? { ok: "Enter", back: "Esc", l: "Q", r: "E", l2: "PgUp", r2: "PgDn", view: "Tab", x: "X", y: "Y" }
    : UI.padKind === "ps" ? { ok: "✕", back: "○", l: "L1", r: "R1", l2: "L2", r2: "R2", view: "Create", x: "□", y: "△" }
    : { ok: "A", back: "B", l: "LB", r: "RB", l2: "LT", r2: "RT", view: "View", x: "X", y: "Y" };
  if (phoneOpen()) {   // 手机 (R-82): 确认 / 关上 / 换应用 + 这一行的 X / Y
    const fy = faceAction("y"), fx = faceAction("x");
    h.innerHTML = `<span><kbd class="round">${g.ok}</kbd>${t("hint-ok")}</span><span><kbd class="round">${g.back}</kbd>${t("hint-back")}</span>
      ${fy ? `<span class="hint-face"><kbd class="round">${g.y}</kbd>${esc(fy.label)}</span>` : ""}${fx ? `<span class="hint-face"><kbd class="round">${g.x}</kbd>${esc(fx.label)}</span>` : ""}
      ${phone.kofi ? "" : `<span><kbd>${g.l}</kbd><kbd>${g.r}</kbd>${t("hint-tabs")}</span>`}`;
    h.hidden = false;
    return;
  }
  if (ovOpen()) {   // 全部栏目 (R-72): 选中跳过去 / 关上
    h.innerHTML = `<span><kbd class="round">${g.ok}</kbd>${t("ov-go")}</span><span><kbd class="round">${g.back}</kbd>${t("ov-close")}</span>`;
    h.hidden = false;
    return;
  }
  if (kick) {   // 开球时只有两个键
    h.innerHTML = `<span><kbd class="round">${g.ok}</kbd>${t("to-game")}</span><span><kbd class="round">${g.back}</kbd>${t("cancel")}</span>`;
    h.hidden = false;
    return;
  }
  if (cer) {    // 颁奖典礼: 下一项 / 跳过
    h.innerHTML = `<span><kbd class="round">${g.ok}</kbd>${t("cer-next")}</span><span><kbd class="round">${g.back}</kbd>${t("cer-skip")}</span>`;
    h.hidden = false;
    return;
  }
  if (!keys && UI.editing) {   // 手柄在编辑数字框 / 滑动条 (R-126): 方向键调数、LT / RT 一次十格、A / B 完成
    h.innerHTML = `<span><kbd>✛</kbd>${t("hint-adjust")}</span><span><kbd>${g.l2}</kbd><kbd>${g.r2}</kbd>${t("hint-step10")}</span>
      <span><kbd class="round">${g.ok}</kbd><kbd class="round">${g.back}</kbd>${t("hint-done")}</span>`;
    h.hidden = false;
    return;
  }
  const inPage = !$("#modal").hidden;
  const layer = inPage ? $("#modal") : $("#app");
  const tac = !!tacHost();   // 战术页 (R-145): LT / RT 换标签, 阶段标签里 LB / RB 换方案
  const shoulder = tac ? (tacPlanTab() ? "hint-plan" : null) : tabHost() ? "hint-tabs" : !inPage && $(".tile") ? "hint-switch" : null;
  const long = [...layer.querySelectorAll(".scroller")].some((s) => s.scrollHeight > s.clientHeight + 1);
  const fy = faceAction("y"), fx = faceAction("x");
  // 停在数字框 / 滑动条上: A 是「编辑」(按了才调数, R-126); 键盘在框里直接打字, 照旧写「确认」
  const onValue = !keys && document.activeElement && document.activeElement.matches('input[type="number"], input[type="range"]');
  h.innerHTML = `<span><kbd class="round">${g.ok}</kbd>${t(onValue ? "hint-edit" : "hint-ok")}</span><span><kbd class="round">${g.back}</kbd>${t("hint-back")}</span>
    ${fy ? `<span class="hint-face"><kbd class="round">${g.y}</kbd>${esc(fy.label)}</span>` : ""}${fx ? `<span class="hint-face"><kbd class="round">${g.x}</kbd>${esc(fx.label)}</span>` : ""}
    ${shoulder ? `<span><kbd>${g.l}</kbd><kbd>${g.r}</kbd>${t(shoulder)}</span>` : ""}
    ${tac ? "" : long || (!inPage && $(".tile")) ? `<span><kbd>${g.l2}</kbd><kbd>${g.r2}</kbd>${t("hint-page")}</span>` : ""}
    ${!inPage && $(".tile") ? `<span><kbd>${g.view}</kbd>${t("ov-title")}</span>` : ""}
    ${!keys && tacOnLineup() ? `<span><kbd>${UI.padKind === "ps" ? "Options" : "Menu"}</kbd>${t("hint-save")}</span>` : ""}
    ${UI.padKind === "xbox" && !keys ? `<span><kbd>Xbox</kbd>${t("hint-game")}</span>` : ""}`;
  h.hidden = false;
}

// 焦点的「身份」: 重画之后按它找回同一个元素 (手柄操作时重画不能把焦点弄丢)
function focusKey(el) {
  if (!el || el === document.body || !el.dataset) return null;
  if (el.id) return "#" + CSS.escape(el.id);
  // 分段按钮 (阵型这类, R-145): 自己没身份, 按所在那排的 id + 值找; 以前换了阵型焦点丢了, 落到门将身上
  const seg = el.dataset.segV !== undefined && el.closest(".seg[id]");
  if (seg) return `#${CSS.escape(seg.id)} [data-seg-v="${CSS.escape(el.dataset.segV)}"]`;
  for (const a of ["k", "spot", "act", "fixture", "pid", "team", "load", "cid", "add", "mine", "del", "tab", "md", "wl", "dvn"]) {
    const v = el.dataset[a];
    if (v !== undefined) return `${el.tagName.toLowerCase()}[data-${a}="${CSS.escape(v)}"]`;
  }
  return null;
}

// ------------------------------------------------------------ 页面 (全屏, 盖在主页上)
// 页面里再点开别的 (球队 -> 球员、历史对局 -> 战报、往季 -> 球队…) 就把当前这页压栈:
// ← 返回 / × / Esc / ○ 退回上一层, 退到底回主页。
// 每页一个 view: { label: () => 返回按钮上的名字, reopen: (nav) => 重新打开这页 }。
// nav: "push" 压栈打开 (默认) / "replace" 原地重画 (切语言、球员页载完) / "back" 退回来 (不压栈, 恢复滚动和焦点)
// 切换用 View Transitions: 进页放大淡入, 退回缩小淡出; 点的是队徽 / 比分 / 头像时, 它会飞到新页面里对应的位置。
const backStack = [];   // [{ view, scroll, opened, focus }]
let currentView = null;
let backTo = null;      // 正在退回的那层: 它的滚动位置、展开过的折叠块、焦点
let openSeq = 0;        // 每次开页面 +1: 慢请求回来时已经点开了别的, 就别再盖上去
let hubFocus = null;    // 从主页进来时焦点在哪, 回主页时放回去

// 这页展开着的 <details> 序号 (往季的「最终积分榜」): 退回来要照原样展开, 不然滚动位置也对不上
const openedDetails = () => [...document.querySelectorAll("#modal-body details")].flatMap((d, i) => (d.open ? [i] : []));

// 最近一次点 (或 ✕) 的东西: 开新页面时拿它的队徽 / 比分 / 头像做形变
let activated = null;
document.addEventListener("click", (e) => { activated = (e.target.closest && e.target.closest("[data-pid], [data-fixture], [data-team]")) || null; }, true);
function morphSource() {
  const el = activated;
  activated = null;
  if (!el || !el.isConnected) return null;
  if (el.matches("[data-pid]")) return el.matches(".face") ? el : null;
  if (el.matches("[data-fixture]")) return el.querySelector(".s");
  return el.querySelector(".emb");
}

// 页面里画出来就要放一次的入场 (R-89): 积分榜的升降淡入、领奖台二一三站上来、「模拟这场」后的战报 (两队从两边进来, 比分一个个砸下来)
function enterFx(root) {
  const M = motion();
  if (!M || !root) return;
  const mv = root.querySelectorAll(".mv");
  if (mv.length) M.from(mv, { opacity: 0, duration: 0.6, delay: 0.2, ease: "power3.out", clearProps: "opacity" });
  root.querySelectorAll(".podium:not(.cer-podium) .pod").forEach((el) => M.from(el, { y: 28, opacity: 0, duration: 0.55, ease: "expo.out",
    delay: el.classList.contains("r1") ? 0.06 : el.classList.contains("r3") ? 0.12 : 0, clearProps: "transform,opacity" }));
  const rh = root.querySelector(".report-head.reveal");
  if (rh) {
    rh.classList.remove("reveal");
    const side = { opacity: 0, duration: 0.55, ease: "power3.out", clearProps: "transform,opacity" };
    M.timeline()
      .from($(".team.home", rh), { ...side, x: -40 }, 0)
      .from($(".team.away", rh), { ...side, x: 40 }, 0)
      .from(rh.querySelectorAll(".score i"), { opacity: 0, duration: 0.3, ease: "power3.out", clearProps: "opacity" }, 0.2)
      .from(rh.querySelectorAll(".score .d"), { yPercent: -45, scale: 1.3, opacity: 0, filter: "blur(4px)", duration: 0.55, ease: "expo.out",
        stagger: 0.22, clearProps: "transform,opacity,filter" }, 0.3);
  }
}

// view 还可以带: tabs (标签页, 见 renderTab)、ui (这页自己的小状态: 在哪个标签、左栏选中第几个, 退回来照原样)、
// after(页面主体, restored) 画完之后接线 (没有标签的页面用)
// fx.phone: 从手机里打开的 (「全部新闻」): 手机先开着, 换页动画里新页从手机长出来, 手机在那一刻才关; 返回时焦点回到开手机之前的地方
function openModal(html, wide = false, view = null, nav = "push", fx = null) {
  if (typeof nav !== "string") nav = "push";   // 直接当点击回调用时第一个参数是事件
  if (ovOpen()) closeOverview(false);
  const m = $("#modal");
  if (!m.hidden && currentView && currentView.leave) currentView.leave();   // 离开前记下自己的小状态 (进 ui, 退回来照原样)
  const fromPhone = !!(fx && fx.phone && phoneOpen());
  const was = fromPhone && phone.back && phone.back.isConnected ? phone.back : document.activeElement;
  const here = { scroll: m.scrollTop, scrolls: scrollState($("#modal-body")), opened: openedDetails(), focus: focusKey(was),
    ui: currentView && currentView.ui ? { ...currentView.ui } : null };
  if (m.hidden) {
    backStack.length = 0;
    hubFocus = focusKey(was);
  } else if (nav === "push" && currentView) {
    backStack.push({ view: currentView, ...here });
  }
  const restore = nav === "back" ? backTo : nav === "replace" ? here : null;
  if (view) {
    view.ui = { ...(view.ui || {}), ...((restore && restore.ui) || {}) };
    view.root = $("#modal-body");
    if (view.tabs && !view.tabs.length) view.tabs = null;
  }
  currentView = view;
  const tabbed = !!(view && view.tabs);
  const prev = backStack[backStack.length - 1];
  const apply = () => {
    if (fromPhone) closePhone(true);
    if (nav === "push") UI.sound("page");   // 打开 / 深入一个页面: 翻页音 (返回由返回按钮的 data-sound 播取消音)
    const body = $("#modal-body");
    if (nav === "push" && !prev) { setSide(sidePending || ""); sidePending = null; }   // 根页面: 侧边栏点亮对应项 (不是侧边栏里的页面就都不亮)
    body.innerHTML = `<div class="page-top${prev ? "" : " root"}"><button class="pill" id="modal-back" data-sound="back" data-nav-skip>← ${esc(tf("back-to", { n: prev ? prev.view.label() : t("home") }))}</button>
      ${prev ? `<button class="pill ghost" data-act="home" data-sound="back" data-nav-skip>${t("home")}</button>` : ""}</div>` + html
      + (tabbed ? (view.hideTabs ? "" : tabsHtml(view.tabs, view.ui.tab)) + pageBody("", "tabbed") : "");
    tickClock();
    enterFx(body);
    bindLangToggle();   // 球员页页头有语言按钮
    $("#modal-back").addEventListener("click", goBack);
    $(".modal-box").classList.toggle("wide", wide);
    m.hidden = false;
    const details = document.querySelectorAll("#modal-body details");
    for (const i of (restore && restore.opened) || []) if (details[i]) details[i].open = true;
    m.scrollTop = restore ? restore.scroll || 0 : 0;
    // 原地重画 (球员页载完、切语言) 时焦点在返回按钮上不算数: 放到内容里
    const keep = restore && restore.focus && !(nav === "replace" && /modal-back|data-act="(home|game)"/.test(restore.focus)) ? restore : null;
    if (tabbed) {   // 标签页自己管内容、滚动和焦点
      renderTab(view, view.ui.tab, 0, restore ? { scrolls: restore.scrolls, focus: keep && keep.focus } : null);
      return;
    }
    const main = body.querySelector(".page-body");
    if (view && view.after && main) view.after(main, !!restore);
    UI.prepScrollers(body);
    if (restore) restoreScrolls(body, restore.scrolls);
    renderHints();
    if (UI.mode !== "pointer") {
      const el = keep && $(keep.focus, body);
      if (el) UI.focus(el, true);
      else UI.focusDefault(m);
    }
  };
  if (nav === "replace") return apply();
  UI.transition(apply, { dir: nav === "back" ? "back" : "forward", from: nav === "push" && !fromPhone ? morphSource() : null,
    to: () => $("#modal-body .morph-target"), grow: fromPhone ? { layer: $("#phone"), box: ".ph-frame" } : null });
}
function goBack() {
  if (tacLeaveGuard(goBack)) return;
  const prev = backStack.pop();
  if (!prev) return closeModal();
  backTo = prev;
  prev.view.reopen("back");
}
function closeModal() {
  const m = $("#modal");
  backStack.length = 0;
  currentView = null;
  setSide("home");
  openSeq++;              // 还在路上的请求回来也别再把页面打开
  delete m.dataset.player;
  if (location.hash) history.replaceState(null, "", location.pathname);
  if (m.hidden) return;
  UI.transition(() => {
    m.hidden = true;
    holdCounts = false;
    playCounts();
    renderHints();
    if (UI.mode !== "pointer") {
      const el = hubFocus && $(hubFocus, $("#app"));
      if (el) UI.focus(el, true);
      else UI.focusDefault($("#app"));
    }
  }, { dir: "back" });
}

// ------------------------------------------------------------ 比赛统计 (战报)
// 统计的键和中文名来自 efootball-re 宿主的 LABELS (服务端随战报发 stat_names); 这里只管分组和顺序。
// tests/test_web.py 锁住: 这里的键和 LABELS 一一对应, 不多不少不重复。
const STAT_GROUPS = [
  { id: "sg-attack", keys: ["goals", "assists", "penalty_goals", "penalties_taken", "finesse_goals", "chip_shots", "shots", "shots_on_target",
    "shots_a", "shots_b", "shots_c", "offsides", "corners"] },
  { id: "sg-passing", keys: ["passes", "passes_completed", "ground_passes", "ground_passes_completed",
    "through_passes", "through_passes_completed", "lofted_passes", "lofted_passes_completed",
    "lofted_through_passes", "lofted_through_passes_completed", "crosses", "crosses_completed",
    "low_passes", "low_passes_completed", "high_passes", "high_passes_completed",
    "into_space_passes", "into_space_passes_completed",
    "passes_group_a", "passes_group_a_completed", "passes_group_a_part",
    "passes_group_b", "passes_group_b_completed", "passes_group_b_part",
    "passes_group_c", "passes_group_c_completed", "passes_group_c_part",
    "lofted_through_extra_a", "lofted_through_extra_b"] },
  { id: "sg-possession", keys: ["possession_time", "possessions", "possessions_retained", "ball_receptions",
    "ball_touches", "sprints", "possession_lost", "passes_intercepted",
    "passes_intercepted_a", "passes_intercepted_b", "passes_intercepted_c", "passes_intercepted_d"] },
  { id: "sg-defending", keys: ["tackles", "tackles_won", "interceptions",
    "interceptions_a", "interceptions_b", "interceptions_c", "interceptions_d",
    "ball_recoveries", "recoveries_a", "recoveries_b", "recoveries_c", "duels", "duels_won", "offsides_won"] },
  { id: "sg-gk", keys: ["saves", "saves_alt", "saves_a", "saves_b", "gk_shots_faced", "gk_shots_on_target_faced"] },
  { id: "sg-discipline", keys: ["fouls", "yellow_cards", "red_cards"] },
];
let statNames = {};   // 英文键 -> 中文名 (openReport 从服务端拿)
// 英文界面: 键名本身就是英文 (lofted_through_passes -> Lofted through passes), 不另维护一张表
const statLabel = (k) => (lang === "zh" && statNames[k]) || px("stat." + k) || (k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, " "));
// 「X」和「X_completed」合成一行「成功/尝试」
const statRows = (keys) => keys.filter((k) => !k.endsWith("_completed"))
  .map((k) => ({ key: k, done: keys.includes(k + "_completed") ? k + "_completed" : null }));
// 控球时长: 宿主单位是 1/48 秒
const statValue = (k, v) => (k === "possession_time" ? `${Math.floor(v / 48 / 60)}:${String(Math.round(v / 48) % 60).padStart(2, "0")}` : String(v));
const statCell = (row, s) => {
  const a = s[row.key] || 0;
  if (!row.done) return a ? statValue(row.key, a) : "";
  return a ? `${s[row.done] || 0}/${a}` : "";
};
// 细分项 (A/B/C 类、其中一部分、另一计数) 缩进显示, 不和主项抢眼
const isSubStat = (k) => /_(a|b|c|d|part|alt|extra_a|extra_b)$/.test(k);

// 一行两队对比: 左主右客, 中间是名字和占比条
function mstatRow(row, hs, as) {
  const a = hs[row.key] || 0, b = as[row.key] || 0;
  const pa = a + b ? Math.round((100 * a) / (a + b)) : 50;
  const pct = row.key === "possession_time" && a + b ? ` (${pa}% / ${100 - pa}%)` : "";
  return `<div class="mstat ${isSubStat(row.key) ? "sub" : ""}">
    <b class="l${a > b ? " lead" : ""}">${statCell(row, hs)}</b>
    <div class="mid"><span>${esc(statLabel(row.key))}${row.done ? ` <i class="muted">${t("succ-of")}</i>` : ""}${pct}</span>
      <div class="bar"><i style="width:${pa}%"></i></div></div>
    <b class="r${b > a ? " lead" : ""}">${statCell(row, as)}</b></div>`;
}

// 比赛统计 (完整 76 项): 六组分到三栏里 (哪栏短放哪栏), 一屏看完, 不再一长条往下拉
function matchStatsHtml(f, r) {
  const hs = (r.team_stats || {})[f.home] || {}, as = (r.team_stats || {})[f.away] || {};
  const blocks = STAT_GROUPS.map((g) => {
    const rows = statRows(g.keys).filter((row) => hs[row.key] || as[row.key]);
    return rows.length ? { n: rows.length + 1.5, html: `<div class="mstat-block"><div class="mstat-group">${t(g.id)}</div>${rows.map((row) => mstatRow(row, hs, as)).join("")}</div>` } : null;
  }).filter(Boolean);
  if (!blocks.length) return "";
  const cols = [0, 1, 2].map(() => ({ n: 0, html: "" }));
  for (const b of blocks) {
    const c = cols.reduce((x, y) => (y.n < x.n ? y : x));
    c.n += b.n;
    c.html += b.html;
  }
  return `<div class="mstats-cols">${cols.filter((c) => c.html).map((c) => `<div class="mstats">${c.html}</div>`).join("")}</div>`;
}

// 概况页的主要数据: 从完整统计里挑十来项
const KEY_STATS = ["possession_time", "shots", "shots_on_target", "passes", "tackles", "interceptions", "saves", "corners", "offsides", "fouls", "yellow_cards", "red_cards"];
function keyStatsHtml(f, r) {
  const hs = (r.team_stats || {})[f.home] || {}, as = (r.team_stats || {})[f.away] || {};
  const rows = statRows(STAT_GROUPS.flatMap((g) => g.keys)).filter((row) => KEY_STATS.includes(row.key) && (hs[row.key] || as[row.key]));
  rows.sort((x, y) => KEY_STATS.indexOf(x.key) - KEY_STATS.indexOf(y.key));
  return rows.length ? `<div class="mstats">${rows.map((row) => mstatRow(row, hs, as)).join("")}</div>` : "";
}

function playerStatsHtml(s) {
  return STAT_GROUPS.map((g) => {
    const chips = statRows(g.keys).filter((row) => s[row.key])
      .map((row) => `<span class="motion ${isSubStat(row.key) ? "sub" : ""}">${esc(statLabel(row.key))} <b>${statCell(row, s)}</b></span>`);
    return chips.length ? `<div class="pstat-group"><span class="muted">${t(g.id)}</span>${chips.join("")}</div>` : "";
  }).join("");
}

// 红黄牌画成小牌子 (CSS), 不用 emoji
function cardsBadge(p) {
  const one = (n, cls) => (n ? `<i class="bk ${cls}"></i>${n > 1 ? `<span class="bkn">×${n}</span>` : ""}` : "");
  return one(p.yellow_cards, "y") + one(p.red_cards, "r");
}

// ------------------------------------------------------------ 伤停 (R-21)
// 伤是红色小胶囊、停赛是黄色 (和红黄牌一个意思), 胶囊里都有字, 不只靠颜色; 体能数字低了变橙 / 红
const injType = (x) => t("inj-" + x.type);
// 还要多久: 真实日历写哪天回来, 自选联赛没有日期, 写大约几周
const injWhen = (x) => (x.back ? tf("inj-back", { d: fmtDate(x.back, false) }) : tf("inj-weeks", { n: Math.max(1, Math.ceil((x.days || 0) / 7)) }));
const banText = (b) => `${b.comp && b.comp !== "L" ? `${esc(compName(b.comp))} · ` : ""}${tf("ban-n", { n: b.left })}`;
const condHtml = (c) => `<span class="cond${c < 70 ? " low" : c < 85 ? " mid" : ""}" title="${t("cond-tip")}">${c}</span>`;
// 缺阵名单里的一个人: 名字 + 伤 / 停 (悬停看伤情、停几场)
const fitTag = (x) => (x.why === "inj"
  ? `<span class="fit-tag inj" title="${esc(injType(x))} · ${esc(injWhen(x))}">${t("fit-inj")}</span>`
  : `<span class="fit-tag ban" title="${esc(banText(x))}">${t("fit-ban")}</span>`);
// 球队页、本队表格的「状态」一格: 伤了只写伤情, 不然写体能, 有停赛再跟上
function fitCell(st) {
  if (!st) return "";
  if (st.inj) return `<span class="fit-tag inj">${t("fit-inj")} · ${esc(injWhen(st.inj))}</span>`;
  return condHtml(st.cond) + (st.bans || []).map((b) => `<span class="fit-tag ban">${banText(b)}</span>`).join("");
}
// 「下一场」每队名下一行: 缺阵的前三个, 多了写 +N
function absentLine(list) {
  if (!list || !list.length) return "";
  const names = list.slice(0, 3).map((x) => `${esc(dispPlayer(x).main)}${fitTag(x)}`).join(lang === "zh" ? "、" : ", ");
  return `<div class="absent">${t("absent")} ${names}${list.length > 3 ? ` <span class="n">+${list.length - 3}</span>` : ""}</div>`;
}
// 战报: 这场谁伤了、谁要停赛、谁带伤 / 停赛中上了场
function fitEventsHtml(fit) {
  if (!fit) return "";
  const who = (x) => `<b>${esc(dispPlayer(x).main)}</b>`;
  const line = (x, tag, text, cls = "") => `<div class="fit-ev${cls}">${emblem(x.team, "sm")}${tag}<span>${text}</span></div>`;
  const lines = [
    ...(fit.inj || []).map((x) => line(x, `<span class="fit-tag inj">${t("fit-inj")}</span>`, tf("fx-inj", { p: who(x), t: esc(injType(x)), w: esc(injWhen(x)) }))),
    ...(fit.ban || []).map((x) => line(x, `<span class="fit-tag ban">${t("fit-ban")}</span>`,
      tf("fx-ban", { p: who(x), why: x.why === "red" ? t("why-red") : tf("why-yellow", { n: x.yellows }), b: banText(x) }))),
    ...(fit.bad || []).map((x) => line(x, "", tf(x.why === "inj" ? "fx-bad-inj" : "fx-bad-ban", { p: who(x) }), " bad")),
  ];
  return lines.length ? `<h2 class="panel-head sub-head">${t("fit-title")}</h2><div class="fit-evs">${lines.join("")}</div>` : "";
}

// ------------------------------------------------------------ 成长 (R-23)
// 身份是一枚小徽章 (字 + 颜色, 不只靠颜色); 潜力是球探给的字母 (S 最高), 真实上限不给看
const roleTag = (r) => (r ? `<span class="role-tag ${r}">${t("role-" + r)}</span>` : "");
const gradeTag = (g) => (g ? `<span class="grade g${g}" title="${esc(t("grade-tip"))}">${g}</span>` : "");
function gdelta(v) {
  const n = Math.round((v || 0) * 10) / 10;
  return n ? `<span class="gdelta ${n > 0 ? "up" : "down"}" title="${esc(t("gr-grow-tip"))}">${n > 0 ? "+" : ""}${n}</span>` : "";
}
const gbar = (v, max) => `<span class="gbar"><i style="width:${max ? Math.max(0, Math.min(100, (100 * v) / max)).toFixed(1) : 0}%"></i></span>`;
const pct = (x) => Math.floor((100 * x.prog) / x.need);
// 能力短名 (Finish / LowPass…): 中文界面显示中文名, 英文界面就用短名 (和球员页能力表一样)
// 能力短名的英文 (中文从服务端 state.ab_names 来)
const AB_EN = { OffAware: "Offensive Awareness", BallCtrl: "Ball Control", Dribble: "Dribbling", TightPoss: "Tight Possession",
  LowPass: "Low Pass", LoftPass: "Lofted Pass", Finish: "Finishing", Header: "Heading", SetPiece: "Set Piece Taking", Curl: "Curl",
  DefAware: "Defensive Awareness", Tackle: "Tackling", Aggress: "Aggression", DefEngage: "Defensive Engagement",
  GKAware: "GK Awareness", GKCatch: "GK Catching", GKReflex: "GK Reflexes", GKParry: "GK Parrying", GKReach: "GK Reach",
  Speed: "Speed", Accel: "Acceleration", KickPow: "Kicking Power", Jump: "Jump", Physical: "Physical Contact", Balance: "Balance", Stamina: "Stamina" };
const abName = (k) => (lang === "zh" ? state && state.ab_names && state.ab_names[k] : px("ab." + k) || AB_EN[k]) || k;
// ["Finish", "Finish", "Speed"] -> 射门 +2、速度 +1
function gainText(keys, sign = "+") {
  const n = {};
  for (const k of keys || []) n[k] = (n[k] || 0) + 1;
  return Object.entries(n).map(([k, c]) => `${esc(abName(k))} ${sign}${c}`).join(lang === "zh" ? "、" : ", ");
}
const countsToKeys = (d) => Object.entries(d || {}).flatMap(([k, n]) => Array(n).fill(k));
const seasonOf = (x) => (x.label ? esc(x.label) : tf("season", { n: x.s }));
// 年龄阶段跟着经验倍数走 (倍数是服务端按 GrowthConfig.age_xp 给的)
const stageOf = (f) => (f >= 1.6 ? 1 : f >= 1.3 ? 2 : f >= 1 ? 3 : f >= 0.6 ? 4 : f >= 0.3 ? 5 : 6);
// 在练的 / 练成的: 技能给名字, 位置训练 (R-48) 给「RWF（擅长）」
const skillName = (x) => (x.ab ? esc(abName(x.ab)) : x.pos && !x.skill ? esc(tf("tr-pos-name", { p: posL(x.pos), l: t("apt-" + x.lvl) })) : esc(gname("skill", x.skill_cn, x.skill)));
const pname = (x) => esc(dispPlayer(x).main);
const ROLE_ORDER = ["prospect", "regular", "star", "superstar", "legend"];

// ------------------------------------------------------------ 董事会 (R-26)
const goalText = (tgt) => (!tgt || !tgt.league ? "" : tf("bd-goal-" + tgt.label, { t: tgt.league }));
function confBar(b) {
  const pct = Math.max(0, Math.min(100, b.conf));
  return `<div class="conf-bar" title="${esc(t("bd-conf"))}"><i style="width:${pct}%" class="${b.conf < b.sack ? "low" : b.conf < b.warn ? "mid" : ""}"></i>
    <span class="mark" style="left:${b.sack}%"></span><span class="mark" style="left:${b.warn}%"></span><span class="mark hi" style="left:${b.poach}%"></span></div>`;
}
function offerRows(b) {
  return (b.offers || []).map((o) => `<div class="tr-row">${emblem(o.team, "md")}<div class="grow">${tf(o.kind === "sacked" ? "bd-offer-sacked" : "bd-offer-poach",
    { t: `<b>${esc(teamName(o.team))}</b>`, s: o.strength.toFixed(1), m: b.mine_strength.toFixed(1) })}</div>
    <button class="pill${o.kind === "sacked" ? " primary" : ""}" data-act="bd-accept" data-team="${o.team}">${t("bd-accept")}</button></div>`).join("");
}
function heroSacked() {
  const b = state.board;
  return heroInfo(`<div class="hero-kicker">${t("bd-title")}</div>
    <h1 class="hero-title">${t("bd-sacked")}</h1>
    <p class="hero-note">${b.sacked_mid ? tf("bd-sacked-sub-mid", { t: esc(teamName(state.career.user_team)), p: b.position ?? "-", g: (b.target || {}).league ?? "-" })
      : tf("bd-sacked-sub", { t: esc(teamName(state.career.user_team)) })}</p>`)
    + heroSide(`<div class="hero-panel scroller"><h2 class="panel-head">${t("bd-offers")}</h2>${offerRows(b)}</div>`);
}

// ------------------------------------------------------------ 荣誉和历史 (R-27)
const HN_PARTS = ["form", "att", "def", "tro", "star"];
const fmtScore = (x) => (x == null ? "-" : Number(x).toFixed(1));
const partsText = (parts) => HN_PARTS.filter((k) => parts && parts[k]).map((k) => `${t("hp-" + k)} ${parts[k] > 0 ? "+" : ""}${parts[k]}`).join(" · ");
// 一个奖 / 冠军叫什么: 年度最佳分名次; 真实日历里联赛级的奖带联赛名, 杯赛带赛事名, 大赛带大赛名
function awardLabel(e, world) {
  const k = e.a || e.k;   // 新闻那条的 k 是新闻种类 ("award"), 奖项在 a 里; 荣誉页的条目只有 k
  if (k === "poty") return e.x > 1 ? t("aw-poty-" + e.x) : t(world ? "aw-poty-eu" : "aw-poty");
  const base = t("aw-" + k);
  if (!world || e.x == null) return base;
  if (k === "cup") return compName(e.x);
  if (k === "nat" || k === "nat_boot") return `${t("comp-" + e.x)} · ${base}`;
  return `${leagueName(e.x)} · ${base}`;
}
// 年度评分领奖台 (R-19 的领奖台, 数字换成评分)
function scorePodium(rows) {
  const mine = state.career.user_team;
  const top = rows.slice(0, 3).map((p, i) => ({ p, i }));
  const order = [top[1], top[0], top[2]].filter(Boolean);
  return `<div class="podium">${order.map(({ p, i }) => `
    <figure class="pod r${i + 1}${p.team === mine ? " mine" : ""}">
      ${boardCard(p, { live: "always" })}
      <figcaption>
        <div class="pod-line"><span class="pod-rank">${i + 1}</span><b class="pod-num">${fmtScore(p.score)}</b><span class="pod-unit">${t("unit-pts")}</span></div>
        <div class="pod-name">${esc(dispPlayer(p).main)}</div>
        <div class="pod-team">${emblem(p.team, "sm")}<span>${esc(teamName(p.team))}</span></div>
      </figcaption>
    </figure>`).join("")}</div>`;
}
// 年度评分表: 每一项都写出来 (每个数字都有出处)
// 窄栏: 球队并进球员那一格; 各项用短表头 (悬停看全名)
function raceTable(rows, from = 0) {
  const mine = state.career.user_team;
  return `<table class="compact race"><tr><th class="pos">#</th><th></th><th>${t("th-player")}</th><th class="num">${t("th-apps")}</th>
    <th class="num">${t("th-goals")}</th><th class="num">${t("th-assists")}</th>${HN_PARTS.map((k) => `<th class="num" title="${esc(t("hp-" + k))}">${t("hp-" + k + "-s")}</th>`).join("")}<th class="num">${t("th-score")}</th></tr>
    ${rows.map((p, i) => `<tr class="click${p.team === mine ? " mine" : ""}" tabindex="0" data-pid="${p.pid}"><td class="pos">${from + i + 1}</td><td>${face(p.pid, p.team)}</td>
      <td><div role="link">${pname(p)}</div><div class="teamline">${emblem(p.team, "sm")}${esc(teamName(p.team))}</div></td><td class="num">${p.apps ?? ""}</td><td class="num">${p.goals ?? ""}</td><td class="num">${p.assists ?? ""}</td>
      ${HN_PARTS.map((k) => `<td class="num muted">${p.parts && p.parts[k] ? p.parts[k] : ""}</td>`).join("")}<td class="num"><b>${fmtScore(p.score)}</b></td></tr>`).join("")}</table>`;
}
function bootTable(rows) {
  const mine = state.career.user_team;
  return `<table><tr><th class="pos">#</th><th></th><th>${t("th-player")}</th><th class="num">${t("th-goals")}</th><th class="num">${t("th-apps")}</th></tr>
    ${rows.map((p, i) => `<tr${p.team === mine ? ' class="mine"' : ""}><td class="pos">${i + 1}</td><td>${face(p.pid, p.team)}</td>
      <td><div>${pname(p)}</div><div class="teamline">${emblem(p.team, "sm")}${esc(teamName(p.team))}</div></td>
      <td class="num"><b>${p.goals}</b>${p.weighted != null && p.weighted !== p.goals ? ` <span class="muted">(${p.weighted})</span>` : ""}</td><td class="num muted">${p.apps ?? ""}</td></tr>`).join("")}</table>`;
}
// 一个奖一行: 头像、奖名、谁、数
function awardRow(label, p, val) {
  if (!p) return "";
  return `<div class="aw-row click${p.team === state.career.user_team ? " mine" : ""}" tabindex="0" role="button" data-pid="${p.pid}" data-team="${p.team}">${face(p.pid, p.team)}<div class="grow"><div class="aw-name">${label}</div>
    <div>${pname(p)} <span class="teamline">${emblem(p.team, "sm")}${esc(teamName(p.team))}</span></div></div><span class="n">${val}</span></div>`;
}
// 最佳阵容: 4-3-3 从前锋排到门将
function xiHtml(xi) {
  const by = (ln) => xi.filter((p) => p.line === ln);
  return `<div class="xi">${["FWD", "MID", "DEF", "GK"].map((ln) => `<div class="xi-row">${by(ln).map((p) => `<div class="xi-p${p.team === state.career.user_team ? " mine" : ""}">
    ${face(p.pid, p.team)}<span class="xi-name">${pname(p)}</span><span class="xi-team">${emblem(p.team, "sm")}</span></div>`).join("")}</div>`).join("")}</div>`;
}
// 一季的颁奖: 左边年度最佳领奖台 (真实日历: 欧洲的), 右边其余奖项和最佳阵容
function awardsHtml(s, world) {
  const podium = world && s.europe ? s.europe.poty : s.poty;
  const g = (p) => (p ? `${p.goals} ${t("unit-goals")}` : "");
  const lines = [];
  if (world && s.europe) {
    const e = s.europe;
    lines.push(awardRow(t("aw-eboot"), e.eboot[0], e.eboot[0] ? `${e.eboot[0].goals} · ${e.eboot[0].weighted}` : ""));
    lines.push(awardRow(t("aw-ucl_poty"), e.ucl_poty[0], e.ucl_poty[0] && fmtScore(e.ucl_poty[0].score)));
    lines.push(awardRow(t("aw-ucl_boot"), e.ucl_boot[0], g(e.ucl_boot[0])));
    for (const n of s.nat || []) lines.push(awardRow(`${t("comp-" + n.kind)} · ${t("aw-nat_boot")}`, n.boot[0], g(n.boot[0])));
    lines.push(`<h2 class="panel-head sub-head">${esc(leagueName(s.league))}</h2>`);
    lines.push(awardRow(t("aw-lpoty"), s.poty[0], s.poty[0] && fmtScore(s.poty[0].score)));
  }
  lines.push(awardRow(t("aw-boot"), s.boot[0], g(s.boot[0])));
  lines.push(awardRow(t("aw-assist"), s.assist[0], s.assist[0] ? `${s.assist[0].assists} ${t("unit-assists")}` : ""));
  lines.push(awardRow(t("aw-glove"), s.glove[0], s.glove[0] ? `${s.glove[0].cs} ${t("th-cs")}` : ""));
  lines.push(awardRow(t("aw-young"), s.young[0], s.young[0] && fmtScore(s.young[0].score)));
  const leagues = world && s.leagues ? `<h2 class="panel-head sub-head">${t("hn-leagues")}</h2><table><tr><th></th><th>${t("hn-winner")}</th><th>${t("aw-lpoty")}</th><th>${t("aw-boot")}</th></tr>
    ${Object.entries(s.leagues).map(([cid, x]) => `<tr><td>${esc(leagueName(cid))}</td><td>${x.champion != null ? `<div class="teamcell">${emblem(x.champion)}${esc(teamName(x.champion))}</div>` : ""}</td>
      <td>${x.poty ? `${pname(x.poty)} <span class="muted">${fmtScore(x.poty.score)}</span>` : ""}</td><td>${x.boot ? `${pname(x.boot)} <span class="muted">${x.boot.goals}</span>` : ""}</td></tr>`).join("")}</table>` : "";
  const top = podium[0];
  const head = `<h2 class="panel-head">${t(world ? "aw-poty-eu" : "aw-poty")} <span class="muted">${top ? esc(partsText(top.parts)) : ""}</span></h2>`;
  return `<div class="cols board-cols" data-nav-sides><section class="podium-stage">${head}${podium.length ? scorePodium(podium) : `<div class="empty">${t("no-data")}</div>`}</section>
    ${fillPanel(`${lines.join("")}<h2 class="panel-head sub-head">${t("aw-xi")}</h2>${xiHtml(s.xi)}${leagues}`,
      `<h2 class="panel-head">${esc(s.label || tf("season", { n: s.season }))}
        <button class="pill compact" data-act="ceremony" data-season="${s.season}">${t("cer-replay")}</button></h2>`)}</div>`;
}
// 历届: 一季一行
function rollHtml(seasons, world) {
  return `<table><tr><th class="num">${t("th-season")}</th>${world ? `<th>${t("aw-poty-eu")}</th>` : ""}<th>${t(world ? "aw-lpoty" : "aw-poty")}</th>
    <th>${t("aw-boot")}</th><th>${t("hn-winner")}</th></tr>
    ${seasons.map((s) => { const eu = s.europe && s.europe.poty[0], p = s.poty[0], b = s.boot[0];
      return `<tr><td class="num">${esc(s.label || s.season)}</td>${world ? `<td>${eu ? `${face(eu.pid, eu.team)} ${pname(eu)}` : ""}</td>` : ""}
      <td>${p ? `${face(p.pid, p.team)} ${pname(p)}` : ""}</td><td>${b ? `${pname(b)} <span class="muted">${b.goals}</span>` : ""}</td>
      <td>${s.champion != null ? `<div class="teamcell">${emblem(s.champion)}${esc(teamName(s.champion))}</div>` : ""}</td></tr>`; }).join("")}</table>`;
}
const HOF_BITS = ["awards", "trophies", "goals", "apps", "role", "legacy"];
const bitsText = (b) => HOF_BITS.filter((k) => b && b[k]).map((k) => `${t("hof-b-" + k)} ${b[k]}`).join(" · ");
function coachStatus(x) {
  if (!x) return "";
  if (x.status === "head") return tf("co-st-head", { t: esc(teamName(x.team)) });
  if (x.status === "badge") return tf("co-st-badge", { s: esc(x.ready_label) });
  return t("co-st-" + x.status);
}
function hofHtml(h) {
  const rule = `<p class="hero-note">${tf("hof-rule", { n: h.rules.hof_line })}</p>`;
  if (!h.hof.length) return fillPanel(`${rule}<div class="empty">${t("hof-none")}</div>`);
  return fillPanel(`${rule}<table><tr><th></th><th>${t("th-player")}</th><th>${t("th-pos")}</th><th>${t("hof-main")}</th><th>${t("th-season")}</th>
      <th class="num">${t("unit-pts")}</th><th></th><th>${t("nt-coach")}</th></tr>
    ${h.hof.map((x) => `<tr class="click" tabindex="0" data-pid="${x.pid}"><td>${face(x.pid, x.team)}</td><td><span role="link">${pname(x)}</span></td><td>${esc(posL(x.pos))}</td>
      <td><div class="teamcell">${emblem(x.team)}${esc(teamName(x.team))}</div></td><td>${esc(x.label)}</td><td class="num"><b>${fmtScore(x.pts)}</b></td>
      <td class="muted">${esc(bitsText(x.bits))}</td><td class="muted">${x.coach ? coachStatus(x.coach) : ""}</td></tr>`).join("")}</table>`);
}
function legendLine(x, extra = "") {
  return `<div class="tr-row click" tabindex="0" role="button" data-pid="${x.pid}">${face(x.pid, x.main)}<div class="grow"><div>${pname(x)} <span class="muted">${esc(posL(x.position))}</span>${x.hof ? `<span class="fit-tag hof">${t("hof-tag")}</span>` : ""}</div>
    <div class="muted">${emblem(x.main, "sm")} ${esc(teamName(x.main))} · ${tf("co-pr", { p: fmtScore(x.pr), c: x.ceiling })} · ${coachStatus(x)}</div></div>${extra}</div>`;
}
function coachesHtml(co) {
  const staff = co.staff.map((x) => legendLine(x, `<button class="pill" data-act="hn-release" data-pid="${x.pid}" data-who="${pname(x)}">${t("co-release")}</button>`)
    + (x.skills.length ? `<div class="chips co-skills">${x.skills.map((k) => `<span class="skill">${esc(gname("skill", k.cn, k.en))}</span>`).join("")}</div>` : "")).join("");
  const pool = co.pool.map((x) => legendLine(x, x.why ? `<span class="muted co-why">${t("co-why-" + x.why)}</span>`
    : `<button class="pill primary" data-act="hn-hire" data-pid="${x.pid}" data-who="${pname(x)}">${t("co-hire")}</button>`)).join("");
  const heads = co.head.map((x) => `<div class="tr-row click" tabindex="0" role="button" data-pid="${x.pid}">${face(x.pid, x.team)}<div class="grow"><div>${pname(x)}${x.hof ? `<span class="fit-tag hof">${t("hof-tag")}</span>` : ""}</div>
    <div class="muted">${emblem(x.team, "sm")} ${esc(teamName(x.team))} · ${tf("co-since", { s: esc(x.since_label || "") })}</div></div></div>`).join("");
  const left = `<p class="hero-note">${tf("co-rule", { m: co.mentor_skill, a: co.aura_age, x: co.aura, n: co.max })}</p>
    <p><b class="n">${tf("co-slots", { a: co.slots, b: co.base_slots, c: co.staff.length })}</b></p>
    ${staff || `<div class="empty">${t("co-empty-staff")}</div>`}`;
  const right = `<p class="hero-note">${tf("co-pool-rule", { g: co.gap })}</p>${pool || `<div class="empty">${t("co-empty-pool")}</div>`}
    <h2 class="panel-head sub-head">${t("co-heads")}</h2>${heads || `<div class="empty">${t("co-empty-heads")}</div>`}`;
  return `<div class="cols" data-nav-sides>${fillPanel(left, `<h2 class="panel-head">${t("co-staff")} <span class="muted">${co.staff.length} / ${co.max}</span></h2>`)}
    ${fillPanel(right, `<h2 class="panel-head">${t("co-pool")}</h2>`)}</div>`;
}
function recordsHtml(h) {
  const r = h.records;
  const tbl = (rows, key) => `<table><tr><th class="pos">#</th><th></th><th>${t("th-player")}</th><th class="num">${t("th-goals")}</th><th class="num">${t("th-apps")}</th><th class="num">${t("th-assists")}</th></tr>
    ${rows.map((p, i) => `<tr><td class="pos">${i + 1}</td><td>${face(p.pid)}</td><td>${pname(p)}</td><td class="num">${key === "goals" ? `<b>${p.goals}</b>` : p.goals}</td>
      <td class="num">${key === "apps" ? `<b>${p.apps}</b>` : p.apps}</td><td class="num muted">${p.assists || ""}</td></tr>`).join("")}</table>`;
  if (!r.scorers.length && !h.trophies.length) return `<section class="panel"><div class="empty">${t("rc-none")}</div></section>`;
  const sb = r.season;
  const left = `${sb ? `<div class="aw-row">${face(sb.pid, sb.team)}<div class="grow"><div class="aw-name">${t("rc-season")}</div>
      <div>${tf("rc-season-line", { p: pname(sb), n: sb.goals, s: esc(sb.label) })} <span class="teamline">${emblem(sb.team, "sm")}${esc(teamName(sb.team))}</span></div></div></div>` : ""}
    <h2 class="panel-head sub-head">${t("rc-scorers")}</h2>${tbl(r.scorers, "goals")}<h2 class="panel-head sub-head">${t("rc-apps")}</h2>${tbl(r.apps, "apps")}`;
  const world = h.europe;
  const inv = (h.invincible || []).length ? `<h2 class="panel-head sub-head">${t("rc-invincible")}</h2>${h.invincible.map((x) => `<div class="tr-row click" tabindex="0" role="button" data-team="${x.team}">
      ${emblem(x.team)}<div class="grow"><div>${esc(teamName(x.team))}</div><div class="muted">${esc(tf("rc-inv-line", { s: x.label, l: x.league != null ? leagueName(x.league) : state.career.league_name || "", w: x.won, d: x.drawn, pts: x.points }))}</div></div></div>`).join("")}` : "";
  const right = `${inv}<table><tr><th></th><th>${t("th-team")}</th><th class="num">${t("th-titles")}</th>${world ? `<th class="num">${t("th-cups")}</th><th class="num">${t("th-ucl")}</th>` : ""}</tr>
    ${h.trophies.map((x, i) => `<tr${x.team === state.career.user_team ? ' class="mine"' : ""}><td class="pos">${i + 1}</td><td><div class="teamcell">${emblem(x.team)}${esc(teamName(x.team))}</div></td>
      <td class="num">${x.title || ""}</td>${world ? `<td class="num">${x.cup || ""}</td><td class="num">${x.ucl || ""}</td>` : ""}</tr>`).join("")}</table>`;
  return `<div class="cols" data-nav-sides>${fillPanel(left, `<h2 class="panel-head">${t("hn-tab-records")}</h2>`)}${fillPanel(right, `<h2 class="panel-head">${t("rc-trophies")}</h2>`)}</div>`;
}
function raceHtml(h) {
  const rows = h.race.poty;
  const note = `<p class="hero-note">${t("hn-race-note")} ${tf("hn-score-rule", { e: Math.round(h.rules.elig * 100) })}${h.europe ? " " + tf("hn-score-rule-eu", { g: h.rules.europe_games }) : ""}</p>`;
  if (!rows.length) return `<section class="panel">${note}<div class="empty">${t("hn-race-empty")}</div></section>`;
  return `<div class="cols board-cols" data-nav-sides><section class="podium-stage"><h2 class="panel-head">${t(h.europe ? "hn-race-eu" : "hn-race")}</h2>${scorePodium(rows)}</section>
    ${fillPanel(`${note}${raceTable(rows)}<h2 class="panel-head sub-head">${t("hn-boot-race")}</h2>${bootTable(h.race.boot)}`)}</div>`;
}
async function openHonors(nav = "push", tab = null) {
  const seq = ++openSeq;
  let h;
  try {
    h = await api("/api/honors");
  } catch (e) {
    return toast(e.message);
  }
  if (seq !== openSeq) return;
  delete $("#modal").dataset.player;
  const mine = state.career.user_team, latest = h.seasons[0];
  const lead = (h.race.poty[0] || {}).team;
  const view = { label: () => t("hn-title"), reopen: (n) => openHonors(n), ui: { tab: tab || (h.race.poty.length || !latest ? "race" : "awards") } };
  const none = `<section class="panel"><div class="empty">${t("hn-no-awards")}</div></section>`;
  view.tabs = [
    { k: "race", label: t("hn-tab-race"), html: () => raceHtml(h), after: () => { if (lead != null) swapGlow($("#modal-body"), lead); } },
    { k: "awards", label: t("hn-tab-awards"), html: () => (latest ? awardsHtml(latest, h.europe) : none),
      after: () => { const w = latest && ((latest.europe || latest).poty[0] || {}).team; if (w != null) swapGlow($("#modal-body"), w); } },
    { k: "seasons", label: t("hn-tab-seasons"), html: () => (h.seasons.length ? fillPanel(rollHtml(h.seasons, h.europe)) : none) },
    { k: "hof", label: t("hn-tab-hof"), html: () => hofHtml(h) },
    { k: "coaches", label: t("hn-tab-coaches"), html: () => coachesHtml(h.coaches) },
    { k: "records", label: t("hn-tab-records"), html: () => recordsHtml(h) },
  ];
  const meta = [h.hof.length ? tf("hn-hof-n", { n: h.hof.length }) : "", latest && (latest.europe || latest).poty[0]
    ? tf("hn-last", { p: pname((latest.europe || latest).poty[0]) }) : t("hn-first")].filter(Boolean).join(" · ");
  openModal(glowHtml(lead ?? mine) + pageHead(t("hn-title"), leagueKicker(), meta), true, view, nav);
}
// 主页「荣誉」: 年度最佳候选前五和评分; 上季的年度最佳; 名人堂几人
function heroHonors() {
  const b = state.honors, lead = b.race[0];
  const rows = b.race.map((p, i) => `<div class="tr-row">${face(p.pid, p.team)}<div class="grow"><div>${i + 1}. ${pname(p)} <span class="muted">${esc(teamName(p.team))}</span></div>
    <div class="muted">${esc(partsText(p.parts))}</div></div><span class="n">${fmtScore(p.score)}</span></div>`).join("");
  const boot = b.boot.map((p) => `<div class="tr-row">${face(p.pid, p.team)}<div class="grow">${pname(p)} <span class="muted">${esc(teamName(p.team))}</span></div><span class="n">${p.goals}</span></div>`).join("");
  const base = `<div class="hero-panel scroller"><h2 class="panel-head">${t(b.europe ? "hn-race-eu" : "hn-race")}</h2>${rows || `<div class="empty">${t("hn-race-empty")}</div>`}
      ${boot ? `<h2 class="panel-head sub-head">${t("hn-boot-race")}</h2>${boot}` : ""}</div>`;
  // 按 X (R-137): 上季颁奖, 每个奖的得主
  const aw = (b.last && b.last.awards) || [];
  const val = (a) => (a.v === "score" ? fmtScore(a.p.score) : a.v === "goals" ? `${a.p.goals} ${t("unit-goals")}` : a.v === "assists" ? `${a.p.assists} ${t("unit-assists")}` : `${a.p[a.v]} ${t("th-cs")}`);
  const lastHead = b.last ? tf("hn-x-last", { s: b.last.label || tf("season", { n: b.last.season }) }) : "";
  const alt = aw.length ? xPanel(lastHead, aw.map((a) => awardRow(t(a.k), a.p, val(a))).join("")) : "";
  return heroInfo(`<div class="hero-kicker">${t("hn-title")}</div>
    <h1 class="hero-title">${lead ? tf("hn-race-lead", { p: pname(lead), s: fmtScore(lead.score) }) : t(b.europe ? "hn-race-eu" : "hn-race")}</h1>
    <div class="hero-meta">${[b.last && b.last.poty ? tf("hn-last", { p: pname(b.last.poty) }) : t("hn-first"), b.hof ? tf("hn-hof-n", { n: b.hof }) : ""].filter(Boolean).join(" · ")}</div>
    <div class="hero-actions"><button class="pill pad-dup" data-act="open-honors">${t("hn-open")}</button>
      <button class="pill" data-act="open-honors" data-tab="hof">${t("hn-tab-hof")}</button><button class="pill" data-act="open-honors" data-tab="coaches">${t("hn-tab-coaches")}</button>${sideBtn("hub-honors", base, alt, lastHead, t("hn-x-race"))}</div>
    <p class="hero-note">${t("hn-race-note")}</p>`)
    + sideFlip("hub-honors", base, alt, lastHead, t("hn-x-race"));
}
async function staffAct(b, hire) {
  if (busy) return;
  const who = b.dataset.who;
  // 请人随时能请走, 不用确认; 请走会停掉多出来的训练, 要确认
  if (!hire && !(await askConfirm(tf("co-release-confirm", { p: who }), t("co-release"), true))) return;
  busy = true;
  try {
    const r = await api("/api/honors/staff", { pid: Number(b.dataset.pid), hire });
    state = r.state;
    render();
    if (r.result && r.result.ok) toast(tf(hire ? "co-ok-hire" : "co-ok-release", { p: who }), 3000);
    else toast(t("co-why-" + ((r.result || {}).why || "who")));
    if (currentView) currentView.reopen("replace");
  } catch (e) {
    toast(e.message);
  } finally {
    busy = false;
  }
}
// 球员页「荣誉」: 左边这个存档里的生涯和名人堂, 右边奖项和冠军、教练生涯
function playerHonorsHtml(p) {
  const h = p.honors, world = isWorld();
  const c = h.career;
  const clubs = c ? c.clubs.map(([tid, n]) => `<div class="tr-row">${emblem(tid, "md")}<div class="grow">${esc(teamName(tid))}</div><span class="n">${tf("ph-seasons-n", { n })}</span></div>`).join("") : "";
  const hof = h.hof ? `<div class="hof-card"><span class="fit-tag hof">${t("hof-tag")}</span> <b>${tf("hof-in", { s: esc(h.hof.label), n: fmtScore(h.hof.pts) })}</b>
      <div class="muted">${esc(bitsText(h.hof.bits))}</div></div>`
    : h.hof_now ? `<p class="muted">${tf("hof-now", { n: fmtScore(h.hof_now.pts), l: h.hof_line })} · ${esc(bitsText(h.hof_now.bits))}</p>` : "";
  const left = `${hof}${c ? `<div class="gr-line"><span>${t("ph-career")}</span><b class="n">${tf("ph-line", { s: c.seasons, a: c.apps, g: c.goals, as: c.assists })}</b></div>
      ${c.peak_ovr ? `<div class="gr-line"><span></span><span>${tf("ph-peak", { o: c.peak_ovr })}${c.peak_role ? roleTag(c.peak_role) : ""}</span></div>` : ""}` : ""}
    ${h.now ? `<div class="gr-line"><span></span><span>${tf("ph-now", { s: fmtScore(h.now.score) })} <span class="muted">${esc(partsText(h.now.parts))}</span></span></div>` : ""}
    ${clubs ? `<h2 class="panel-head sub-head">${t("ph-clubs")}</h2>${clubs}` : ""}`;
  const list = h.list.map((e) => `<div class="tr-row"><span class="fit-tag ${TROPHY_KINDS.includes(e.k) ? "up" : "hof"}">${esc(e.label)}</span>
    <div class="grow">${esc(awardLabel(e, world))}</div>${e.team != null ? `${emblem(e.team, "sm")}<span class="muted">${esc(teamName(e.team))}</span>` : ""}</div>`).join("");
  const btn = !h.coach ? "" : h.coach.status === "staff"
    ? `<button class="pill" data-act="hn-release" data-pid="${p.pid}" data-who="${esc(cardDisplayName(p))}">${t("co-release")}</button>`
    : h.coach.why === null ? `<button class="pill primary" data-act="hn-hire" data-pid="${p.pid}" data-who="${esc(cardDisplayName(p))}">${t("co-hire")}</button>`
    : h.coach.why ? `<span class="muted co-why">${t("co-why-" + h.coach.why)}</span>` : "";
  const co = h.coach ? `<h2 class="panel-head sub-head">${t("ph-coach")}</h2><div class="tr-row"><div class="grow">${coachStatus(h.coach)}
      <div class="muted">${tf("co-pr", { p: fmtScore(h.coach.pr), c: h.coach.ceiling })}</div></div>${btn}</div>
    ${(h.coach.hist || []).map(([label, tid]) => `<div class="tr-row"><span class="fit-tag">${esc(label)}</span>
      <div class="grow">${tid === -1 ? t("co-st-staff") : `${emblem(tid, "sm")} ${esc(teamName(tid))}`}</div></div>`).join("")}` : "";
  return `<div class="cols" data-nav-sides>${fillPanel(left || `<div class="empty">${t("ph-list-none")}</div>`, `<h2 class="panel-head">${t("ph-career")}</h2>`)}
    ${fillPanel(`${list || `<div class="empty">${t("ph-list-none")}</div>`}${co}`, `<h2 class="panel-head">${t("ph-list")}</h2>`)}</div>`;
}
const TROPHY_KINDS = ["title", "cup", "ucl", "nat"];
// 球队页页头: 主教练 (你 / 传奇 / dt200 的教练)、荣誉室、俱乐部传奇
function teamHonorsLine(team) {
  const co = team.coach;
  const who = !co ? "" : co.k === "you" ? t("co-you") : co.k === "L" ? `${pname(co)}<span class="fit-tag learn">${t("co-legend-tag")}</span>`
    : esc(lang === "zh" ? co.name : co.roman || co.name);
  const tr = team.trophies;
  const legends = (team.legends || []).map((x) => `<span class="leg">${face(x.pid, team.id)}${pname(x)}</span>`).join("");
  return `${co ? `<div class="hero-meta">${tf("co-line", { c: who })}</div>` : ""}
    ${tr && (tr.title || tr.cup || tr.ucl || tr.inv) ? `<div class="hero-meta">${tf("tm-trophies", { a: tr.title, b: tr.cup, c: tr.ucl })}${tr.inv ? esc(tf("tm-inv", { n: tr.inv })) : ""}</div>` : ""}
    ${legends ? `<div class="hero-meta legends">${t("tm-legends")}：${legends}</div>` : ""}`;
}
// 往季页: 这季的年度最佳和金靴
function seasonHonorsHtml(h) {
  if (!h) return "";
  const line = h.poty ? tf("sl-honors", { p: pname(h.poty), b: h.boot ? pname(h.boot) : "-", n: h.boot ? h.boot.goals : 0 }) : "";
  const eu = h.europe ? tf("sl-honors-eu", { p: pname(h.europe) }) : "";
  return line || eu ? `<h2 class="panel-head sub-head">${t("hn-tab-awards")} <span class="muted">${[eu, line].filter(Boolean).join(" · ")}</span></h2>` : "";
}

// ------------------------------------------------------------ 赛季颁奖典礼 (R-28)
// 换季时整屏放一遍刚踢完那季的故事: 冠军 → 你的赛季 (名次、董事会) → 年度最佳 (第三、第二、第一依次揭晓) → 其他奖项
// → 最佳阵容 (从门将往前一个个站上球场) → 名人堂 → 传奇的下一站 → 新赛季。荣誉页「颁奖」能回放。
// ✕ / A / 回车 / 点一下: 这一幕还在揭晓就直接揭完, 揭完了就下一幕; ○ / B / Esc: 跳到最后一幕。每幕停一会儿自己往下走。
let cer = null;   // 正在放的典礼: { d, steps, i, timers, revealed, focus, closed, replay }
const CER_HOLD = { champion: 4800, mine: 5600, poty: 7600, awards: 6000, xi: 6600, hof: 6000, legacy: 5600,
  "ub-run": 2600, "ub-ring": 1200, "ub-xi": 2400, "ub-wall": 5600 };   // 不败专场 (R-165): 时间线放完以后再停多久
const cerName = (tid) => {
  const n = cer && cer.d.names && cer.d.names[tid];
  return n ? (lang === "zh" ? n.zh : n.latin || n.zh) : teamName(tid);
};
// 典礼里的头像不能点 (点了会在典礼下面开球员页)
const cerFace = (pid, cls = "", team = 0) => `<img class="face ${cls}" src="${img("face", pid)}" ${faceErr(team)} alt="">`;
function cerAwards(d) {
  const hn = d.honors, out = [];
  const add = (label, p, val, unit, dec = 0) => { if (p) out.push({ label, p, val, unit, dec }); };
  if (d.world && hn.europe) {
    const e = hn.europe;
    add(t("aw-eboot"), e.eboot[0], e.eboot[0] && e.eboot[0].goals, t("unit-goals"));
    add(t("aw-ucl_poty"), e.ucl_poty[0], e.ucl_poty[0] && e.ucl_poty[0].score, t("unit-pts"), 1);
    add(t("aw-ucl_boot"), e.ucl_boot[0], e.ucl_boot[0] && e.ucl_boot[0].goals, t("unit-goals"));
    add(`${esc(leagueName(hn.league))} · ${t("aw-lpoty")}`, hn.poty[0], hn.poty[0] && hn.poty[0].score, t("unit-pts"), 1);
  }
  add(t("aw-boot"), hn.boot[0], hn.boot[0] && hn.boot[0].goals, t("unit-goals"));
  add(t("aw-assist"), hn.assist[0], hn.assist[0] && hn.assist[0].assists, t("unit-assists"));
  add(t("aw-glove"), hn.glove[0], hn.glove[0] && hn.glove[0].cs, t("th-cs"));
  add(t("aw-young"), hn.young[0], hn.young[0] && hn.young[0].score, t("unit-pts"), 1);
  for (const n of hn.nat || []) add(`${t("comp-" + n.kind)} · ${t("aw-nat_boot")}`, n.boot[0], n.boot[0] && n.boot[0].goals, t("unit-goals"));
  return out;
}
const cerPoty = (d) => (d.honors ? ((d.world && d.honors.europe ? d.honors.europe.poty : d.honors.poty) || []) : []);
function cerSteps(d) {
  // 不败专场 (R-165) 放在最前面; 上过场的人太少 (不到 6 个) 卡环转不起来, 跳过那一幕
  const steps = d.unbeaten ? UB_STEPS.filter((k) => k !== "ub-ring" || d.unbeaten.players.length >= 6) : [];
  if (d.preview) return steps;          // 开发者页的预览: 只放不败那四幕, 放完就关
  steps.push("champion");
  if (d.position) steps.push("mine");
  if (cerPoty(d).length) steps.push("poty");
  if (d.honors && cerAwards(d).length) steps.push("awards");
  if (d.honors && d.honors.xi && d.honors.xi.length === 11) steps.push("xi");
  if (d.hof.length) steps.push("hof");
  if (d.coaches.length || d.farewell.length) steps.push("legacy");
  steps.push("next");
  return steps;
}
const cerSeason = (d) => (d.label || tf("season", { n: d.season }));
const cerLeague = (d) => (d.world ? leagueName(d.league) : state.career.league_name);
// 一个会滚的数: data-to 终值, data-dec 小数位 (揭晓时从 0 滚上去)
const cerNum = (v, dec = 0, cls = "n") => `<b class="${cls}" data-to="${v}" data-dec="${dec}">${Number(0).toFixed(dec)}</b>`;
// ------------------------------------------------------------ 不败专场 (R-165)
// 你的队联赛整季不败: 典礼最前面四幕 —— 不败之路 (每场一格点亮) → 3D 卡环 (这季上过场的人) → 首发登场 (出场最多的 11 人按位置走上来)
// → 卡墙 (所有人的卡飞进来拼成墙, 「不败」砸下来)。每幕一条 GSAP 时间线 (UB_FX), 放完按 CER_HOLD 再停一会儿往下走;
// 按 A 一下子放到底, 减少动效时直接摆好最后的样子。环上、墙上、首发的卡是静态卡面 (几十个视频解码器会卡), 只有卡环正中那张在动
const UB_STEPS = ["ub-run", "ub-ring", "ub-xi", "ub-wall"];
const ubCard = (p, live = "off") => boardCard(p, { live, open: false });
const ubKick = (d) => `<div class="hero-kicker ub-kick">${d.preview ? `${t("ub-preview")}` : `${t("ub-kicker")} · ${esc(cerLeague(d))} · ${esc(cerSeason(d))}`}</div>`;
const ubHead = (d, title) => `${ubKick(d)}<h1 class="cer-title ub-title">${title}</h1>`;
function ubStepHtml(k, d) {
  const u = d.unbeaten, name = (p) => esc(dispPlayer(p).main);
  if (k === "ub-run") {
    return ubHead(d, t("ub-run-title"))
      + `<div class="ub-road" style="--cols:${Math.ceil(u.run.length / 2)}">${u.run.map((r) => `<div class="ub-tile ${r.gf > r.ga ? "w" : "d"}">${emblem(r.opp, "sm")}<b>${r.gf}–${r.ga}</b></div>`).join("")}</div>
      <div class="ub-tally"><div class="w"><b class="n" data-k="w">0</b><span>${t("ub-w")}</span></div><div class="d"><b class="n" data-k="d">0</b><span>${t("ub-d")}</span></div>
        <div class="l"><b class="n">0</b><span>${t("ub-l")}</span></div></div>`;
  }
  if (k === "ub-ring") {
    return ubHead(d, esc(tf("ub-ring-title", { n: u.players.length })))
      + `<div class="ub-ring-stage"><div class="ub-ring">${u.players.map((p, i) => `<div class="ub-rc" data-i="${i}">${ubCard(p)}</div>`).join("")}</div>
      <div class="ub-hero">${u.players.slice(0, 3).map((p, i) => `<figure class="ub-hc">${ubCard(p, i ? "off" : "always")}
        <figcaption><b>${name(p)}</b><span>${esc(tf("ub-cap", { a: p.apps, g: p.goals }))}</span></figcaption></figure>`).join("")}</div></div>`;
  }
  if (k === "ub-xi") {
    const ids = new Set(u.xi.map((p) => p.pid));
    const rest = u.players.filter((p) => !ids.has(p.pid)).slice(0, 20);   // 两边各最多 10 个, 再多一屏放不下
    const half = Math.ceil(rest.length / 2);
    const bench = (rows, side) => `<div class="ub-bench ${side}">${rows.map((p) => `<div class="ub-sub">${cerFace(p.pid, "", d.user_team)}<span>${name(p)}</span></div>`).join("")}</div>`;
    // 球场从上到下: 前锋、中场、后卫、门将; data-line 是登场的先后 (门将先)
    const lines = ["FWD", "MID", "DEF", "GK"].map((ln, i) => `<div class="ub-line" data-line="${3 - i}">${u.xi.filter((p) => p.slot === ln).map((p) => `<div class="ub-xc">${ubCard(p)}</div>`).join("")}</div>`);
    return ubHead(d, t("ub-xi-title")) + `<div class="ub-xi">${bench(rest.slice(0, half), "l")}<div class="ub-pitch">${lines.join("")}<span class="ub-sweep" aria-hidden="true"></span></div>${bench(rest.slice(half), "r")}</div>`;
  }
  return `${ubKick(d)}
    <div class="ub-wall-stage"><div class="ub-wall">${u.players.map((p) => `<div class="ub-wc">${ubCard(p)}</div>`).join("")}</div><span class="ub-sweep" aria-hidden="true"></span><span class="ub-veil" aria-hidden="true"></span>
      <div class="ub-slam"><div class="ub-big">${t("ub-big")}</div>
        <div class="ub-stats">${esc(tf("ub-stats", { w: u.won, d: u.drawn, gf: u.gf, ga: u.ga, p: u.points }))}${u.champion ? ` · <b>${t("ub-champ")}</b>` : ""}</div>
        <div class="ub-shield">${esc(tf("ub-shield", { s: u.shield_label || tf("season", { n: u.shield_to }) }))}</div></div></div>`;
}
// 金光从左扫到右 (首发登场、卡墙收尾)
const ubSweep = (tl, el, at) => tl.fromTo(el, { xPercent: -160, opacity: 1 }, { xPercent: 260, duration: 1.2, ease: "power2.inOut" }, at).set(el, { opacity: 0 });
// 每幕的时间线: (这一幕的元素) -> gsap 时间线; tl.fin 放到底时补上的终态 (计数、谁亮着); el._loops 一直转的 (卡环), 这一幕走了才停
const UB_FX = {
  "ub-run"(step) {
    const tl = gsap.timeline();
    const tiles = [...step.querySelectorAll(".ub-tile")];
    const w = step.querySelector('[data-k="w"]'), dr = step.querySelector('[data-k="d"]'), loss = step.querySelector(".ub-tally .l");
    const count = () => {
      w.textContent = step.querySelectorAll(".ub-tile.w.lit").length;
      dr.textContent = step.querySelectorAll(".ub-tile.d.lit").length;
    };
    const gap = Math.min(0.13, 4.4 / Math.max(1, tiles.length));
    tl.from(step.querySelector(".ub-title"), { y: 30, opacity: 0, duration: 0.6, ease: "power3.out" })
      .from(step.querySelector(".ub-tally"), { y: 16, opacity: 0, duration: 0.4 }, 0.25);
    tiles.forEach((el, i) => tl.to(el, { opacity: 1, scale: 1, duration: 0.34, ease: "back.out(2.4)", onStart: () => { el.classList.add("lit"); count(); } }, 0.7 + i * gap));
    tl.call(() => { loss.classList.add("on"); UI.sound("fanfare"); }, null, ">+0.15")
      .fromTo(loss, { scale: 1 }, { scale: 1.5, duration: 0.32, ease: "power2.out", yoyo: true, repeat: 1 }, "<");
    tl.fin = () => { tiles.forEach((el) => el.classList.add("lit")); count(); loss.classList.add("on"); };
    return tl;
  },
  "ub-ring"(step) {
    const tl = gsap.timeline();
    const ring = step.querySelector(".ub-ring"), cards = [...ring.children], n = cards.length;
    const cw = cards[0].offsetWidth || 104;
    const r = Math.min(560, Math.max(260, (n * (cw + 18)) / (2 * Math.PI)));   // 一圈刚好排开, 太多人就叠一点
    cards.forEach((el, i) => { el.style.transform = `translate(-50%, -50%) rotateY(${(360 / n) * i}deg) translateZ(${r}px)`; });
    gsap.set(ring, { rotationX: -9 });
    const spin = gsap.to(ring, { rotationY: "-=360", duration: Math.max(28, n * 1.3), ease: "none", repeat: -1 });
    step._loops = [spin];
    const heroes = [...step.querySelectorAll(".ub-hc")];
    const live = (i) => heroes.forEach((h, j) => { const g = h.querySelector(".gcard"); if (g) g.dataset.live = j === i ? "always" : "off"; });
    tl.from(step.querySelector(".ub-title"), { y: 30, opacity: 0, duration: 0.6, ease: "power3.out" })
      .from(ring, { scale: 0.25, opacity: 0, duration: 1.8, ease: "power3.out" }, 0.1);
    heroes.forEach((h, i) => {
      const at = 1.3 + i * 3;
      if (i) tl.to(heroes[i - 1], { opacity: 0, scale: 0.88, y: -20, duration: 0.45, ease: "power2.in" }, at - 0.35);
      tl.call(() => live(i), null, at)
        .fromTo(h, { opacity: 0, scale: 0.7, y: 40 }, { opacity: 1, scale: 1, y: 0, duration: 0.7, ease: "back.out(1.6)", onStart: () => UI.sound("reveal") }, at);
    });
    tl.fin = () => live(heroes.length - 1);
    return tl;
  },
  "ub-xi"(step) {
    const tl = gsap.timeline();
    tl.from(step.querySelector(".ub-title"), { y: 30, opacity: 0, duration: 0.6, ease: "power3.out" });
    [...step.querySelectorAll(".ub-line")].sort((a, b) => a.dataset.line - b.dataset.line).forEach((ln, i) =>
      tl.from(ln.children, { y: 240, opacity: 0, rotationX: 60, duration: 0.75, ease: "power3.out", stagger: 0.09, onStart: () => UI.sound("lock") }, 0.5 + i * 0.75));
    tl.from(step.querySelectorAll(".ub-bench.l .ub-sub"), { x: -60, opacity: 0, duration: 0.4, stagger: 0.05 }, ">-0.2")
      .from(step.querySelectorAll(".ub-bench.r .ub-sub"), { x: 60, opacity: 0, duration: 0.4, stagger: 0.05 }, "<");
    ubSweep(tl, step.querySelector(".ub-pitch .ub-sweep"), ">-0.1");
    return tl;
  },
  "ub-wall"(step) {
    const tl = gsap.timeline();
    const stage = step.querySelector(".ub-wall-stage"), wall = step.querySelector(".ub-wall");
    tl.from(wall.children, { x: () => gsap.utils.random(-950, 950), y: () => gsap.utils.random(-650, 650), rotation: () => gsap.utils.random(-140, 140),
      scale: 0.3, opacity: 0, duration: 1.1, ease: "power3.out", stagger: { each: 0.035, from: "random" } }, 0.15)
      .to(wall, { opacity: 0.34, duration: 0.5 }, ">-0.05")
      .to(step.querySelector(".ub-veil"), { opacity: 1, duration: 0.5 }, "<")      // 字后面压一块暗的, 战绩和董事会那句才看得清
      .fromTo(step.querySelector(".ub-big"), { scale: 3.4, opacity: 0, filter: "blur(16px)" },
        { scale: 1, opacity: 1, filter: "blur(0px)", duration: 0.55, ease: "expo.out", onStart: () => UI.sound("fanfare") }, "<0.1")
      .to(stage, { keyframes: [{ x: -16 }, { x: 13 }, { x: -9 }, { x: 5 }, { x: 0 }], duration: 0.36, ease: "none" }, "<0.42");
    ubSweep(tl, stage.querySelector(".ub-sweep"), "<0.05");
    tl.from(step.querySelector(".ub-stats"), { y: 20, opacity: 0, duration: 0.5, ease: "power3.out" }, "<0.35")
      .from(step.querySelector(".ub-shield"), { y: 14, opacity: 0, duration: 0.5, ease: "power3.out" }, ">0.1");
    return tl;
  },
};

// 一幕的内容。rv + data-at: 这一幕开始后多少毫秒揭晓 (data-snd: 揭晓时的音效)
function cerStepHtml(k, d) {
  if (UB_FX[k]) return ubStepHtml(k, d);
  const hn = d.honors, mine = d.user_team;
  if (k === "champion") {
    const ch = d.champion;
    const extra = [d.ucl != null ? [d.ucl, t("cer-ucl")] : null, ...d.national.map((n) => [n.winner, `${n.year} ${t("comp-" + n.kind)}`])].filter(Boolean);
    return `<div class="cer-trophy rv" data-at="150" data-snd="fanfare">${emblem(ch.team, "xl")}<span class="cer-burst" aria-hidden="true"></span></div>
      <div class="hero-kicker">${esc(cerLeague(d))} · ${esc(cerSeason(d))}</div>
      <h1 class="cer-title rv" data-at="500">${tf("cer-champ-title", { t: esc(cerName(ch.team)) })}</h1>
      <div class="cer-meta rv" data-at="900">${cerNum(ch.points)} ${t("pts")} · ${tf("w-d-l", { w: ch.won, d: ch.drawn, l: ch.lost })}</div>
      ${extra.map(([tid, what], i) => `<div class="cer-sub rv" data-at="${1700 + i * 450}">${emblem(tid, "md")}<span>${esc(what)} · <b>${esc(cerName(tid))}</b></span></div>`).join("")}`;
  }
  if (k === "mine") {
    const b = d.board, sb = state.board || { sack: 20, warn: 35, poach: 75 };
    const before = b ? Math.max(0, Math.min(100, b.conf - b.delta)) : null;
    const mv = d.moves && (d.moves.up.includes(mine) ? "up" : d.moves.down.includes(mine) ? "down" : null);
    return `<div class="hero-kicker">${t("cer-mine-kicker")} · ${esc(cerSeason(d))}</div>
      <div class="cer-mine-head rv" data-at="150">${emblem(mine, "lg")}<div class="cer-pos">${cerNum(d.position, 0, "")}<span>/ ${d.n}</span></div></div>
      <h1 class="cer-title rv" data-at="400">${tf("cer-mine-title", { t: esc(cerName(mine)), p: d.position })}</h1>
      ${mv ? `<div class="cer-sub rv" data-at="800"><span class="fit-tag ${mv === "up" ? "up" : "inj"}">${t("cer-" + mv)}</span></div>` : ""}
      ${b ? `<div class="cer-board rv" data-at="1100" data-snd="${b.met ? "reveal" : ""}">
        <div class="cer-verdict ${b.met ? "met" : "miss"}">${tf("cer-board", { t: b.target, r: t(b.met ? "nw-verdict-met" : "nw-verdict-miss") })}</div>
        <div class="conf-bar cer-conf"><i class="${b.conf < sb.sack ? "low" : b.conf < sb.warn ? "mid" : ""}" style="width:${before}%" data-w="${Math.max(0, Math.min(100, b.conf))}"></i>
          <span class="mark" style="left:${sb.sack}%"></span><span class="mark" style="left:${sb.warn}%"></span><span class="mark hi" style="left:${sb.poach}%"></span></div>
        <div class="cer-meta">${t("bd-conf")} ${cerNum(b.conf, 1)} <span class="cer-delta ${b.delta >= 0 ? "up" : "down"}">${b.delta >= 0 ? "+" : "−"}${Math.abs(b.delta)}</span>
          ${b.bonus ? ` · ${tf("cer-bonus", { b: money(b.bonus) })}` : ""}</div>
        ${b.sacked ? `<div class="cer-sacked">${t("cer-sacked")}</div>` : ""}</div>` : ""}`;
  }
  if (k === "poty") {
    const rows = cerPoty(d).slice(0, 3);
    const order = [[rows[1], 2], [rows[0], 1], [rows[2], 3]].filter(([p]) => p);
    const at = { 3: 500, 2: 1700, 1: 3100 };
    return `<div class="hero-kicker">${esc(cerSeason(d))}</div>
      <h1 class="cer-title">${t(d.world && d.honors.europe ? "aw-poty-eu" : "aw-poty")}</h1>
      <div class="podium cer-podium">${order.map(([p, r]) => `<figure class="pod r${r}${p.team === mine ? " mine" : ""} rv" data-at="${at[r]}" data-snd="${r === 1 ? "fanfare" : "reveal"}">
        ${boardCard(p, { live: "always", open: false })}
        <figcaption><div class="pod-line"><span class="pod-rank">${r}</span>${cerNum(p.score, 1, "pod-num")}<span class="pod-unit">${t("unit-pts")}</span></div>
          <div class="pod-name">${esc(dispPlayer(p).main)}</div><div class="pod-team">${emblem(p.team, "sm")}<span>${esc(cerName(p.team))}</span></div></figcaption></figure>`).join("")}</div>
      ${rows[0] ? `<div class="cer-meta rv" data-at="4000">${esc(partsText(rows[0].parts))}</div>` : ""}`;
  }
  if (k === "awards") {
    return `<div class="hero-kicker">${esc(cerSeason(d))}</div><h1 class="cer-title">${t("cer-awards")}</h1>
      <div class="cer-awards">${cerAwards(d).map((a, i) => `<div class="cer-aw${a.p.team === mine ? " mine" : ""} rv" data-at="${250 + i * 220}"${i === 0 ? ' data-snd="reveal"' : ""}>
        <div class="aw-name">${a.label}</div>${cerFace(a.p.pid, "", a.p.team || a.team)}<div class="cer-aw-who">${esc(dispPlayer(a.p).main)}</div>
        <div class="teamline">${emblem(a.p.team, "sm")}${esc(cerName(a.p.team))}</div>
        <div class="val">${cerNum(a.val, a.dec, "")} <span class="unit">${a.unit}</span></div></div>`).join("")}</div>`;
  }
  if (k === "xi") {
    const xi = hn.xi;
    const lines = ["FWD", "MID", "DEF", "GK"].map((ln) => xi.filter((p) => p.line === ln));
    const order = [...xi].sort((a, b) => ["GK", "DEF", "MID", "FWD"].indexOf(a.line) - ["GK", "DEF", "MID", "FWD"].indexOf(b.line));
    const at = (p) => 300 + order.indexOf(p) * 190;
    return `<div class="hero-kicker">${esc(cerSeason(d))}</div><h1 class="cer-title">${t("aw-xi")}</h1>
      <div class="cer-pitch">${lines.map((row) => `<div class="cer-line">${row.map((p) => `<div class="cer-xi-p${p.team === mine ? " mine" : ""} rv" data-at="${at(p)}">
        ${cerFace(p.pid, "", p.team)}<span class="nm">${esc(dispPlayer(p).main)}</span><span class="tm">${emblem(p.team, "sm")}</span></div>`).join("")}</div>`).join("")}</div>`;
  }
  if (k === "hof") {
    return `<div class="hero-kicker">${esc(cerSeason(d))}</div><h1 class="cer-title">${t("cer-hof")}</h1>
      <div class="cer-hofs">${d.hof.slice(0, 5).map((x, i) => `<div class="cer-hof-c rv" data-at="${400 + i * 800}" data-snd="${i === 0 ? "fanfare" : "reveal"}">
        <span class="fit-tag hof">${t("hof-tag")}</span>${cerFace(x.pid, "", x.team)}<div class="cer-aw-who">${esc(dispPlayer(x).main)}</div>
        <div class="teamline">${emblem(x.team, "sm")}${esc(cerName(x.team))} · ${esc(posL(x.pos))}</div>
        <div class="pts">${cerNum(x.pts, 1, "")}</div><div class="muted cer-bits">${esc(bitsText(x.bits))}</div></div>`).join("")}</div>`;
  }
  if (k === "legacy") {
    const rows = [...d.coaches.map((x) => ({ x, txt: tf("cer-coach", { t: `<b>${esc(cerName(x.team))}</b>` }), tag: `<span class="fit-tag learn">${t("co-legend-tag")}</span>` })),
      ...d.farewell.map((x) => ({ x, txt: tf("cer-farewell", { t: `<b>${esc(cerName(x.team))}</b>` }), tag: `<span class="fit-tag inj">${t("nt-retired")}</span>` }))];
    return `<div class="hero-kicker">${esc(cerSeason(d))}</div><h1 class="cer-title">${t("cer-legacy")}</h1>
      <div class="cer-legacy">${rows.slice(0, 8).map((r, i) => `<div class="cer-row rv" data-at="${300 + i * 260}">${cerFace(r.x.pid, "", r.x.team)}
        <div class="grow"><div><b>${esc(dispPlayer(r.x).main)}</b> ${r.tag}</div><div class="muted">${r.txt}</div></div>${emblem(r.x.team, "md")}</div>`).join("")}</div>`;
  }
  const next = d.next_label || tf("season", { n: d.season + 1 });
  return `<div class="hero-kicker">${esc(cerLeague(d))}${cer && cer.replay ? "" : ` · ${t("cer-new-kicker")}`}</div>
    <h1 class="cer-title cer-big rv" data-at="100">${esc(cer && cer.replay ? cerSeason(d) : next)}</h1>
    <p class="cer-meta rv" data-at="400">${t(cer && cer.replay ? "cer-replay-end" : "cer-new-sub")}</p>`;
}
// 数从 0 (或 from) 滚到终值; 揭完 (fin) 时直接给终值
function countUp(el, to, dec = 0, dur = 1000, from = 0) {
  const show = (v) => { el.textContent = Number(v).toFixed(dec); };
  const M = motion();
  if (!M || el.dataset.fin) return show(to);
  const o = { v: from };
  show(from);
  const tw = M.to(o, { v: to, duration: dur / 1000, ease: "power2.out", onUpdate() {
    if (el.dataset.fin) { tw.kill(); show(to); } else show(o.v);
  } });
}
function cerReveal(el, now = false) {
  if (el.classList.contains("in")) return;
  if (now) el.classList.add("now");
  el.classList.add("in");
  if (!now && el.dataset.snd) UI.sound(el.dataset.snd);
  const burst = !now && $(".cer-burst", el), M = burst && motion();
  if (M) M.to(burst, { keyframes: { "0%": { opacity: 0, scale: 0.4 }, "30%": { opacity: 1 }, "100%": { opacity: 0, scale: 1.5 } }, duration: 1.6, delay: 0.35, ease: "power3.out" });
  for (const n of [el, ...el.querySelectorAll("[data-to]")]) {
    if (n.dataset.to === undefined) continue;
    if (now) n.dataset.fin = "1";
    countUp(n, Number(n.dataset.to), Number(n.dataset.dec || 0));
  }
  el.querySelectorAll("[data-w]").forEach((bar) => requestAnimationFrame(() => { bar.style.width = bar.dataset.w + "%"; }));
}
function cerClear(me) {
  me.timers.forEach(clearTimeout);
  me.timers = [];
  if (me.tl) { me.tl.kill(); me.tl = null; }   // 不败专场那几幕的时间线 (R-165)
}
// 一幕走了 / 典礼关了: 这一幕一直转的东西 (不败专场的卡环) 停掉
const cerStopLoops = (step) => { if (step && step._loops) { step._loops.forEach((x) => x.kill()); step._loops = null; } };
// 放第 i 幕: 旧的一幕往上淡出, 新的从下面进来; 按 data-at 一个个揭晓, 揭完停一会儿自己往下走
function cerShow(me, i) {
  cerClear(me);
  me.i = i;
  me.revealed = false;
  const el = $("#ceremony"), k = me.steps[i];
  const stage = $(".cer-stage", el);
  const old = stage.querySelector(".cer-step:not(.out)");
  const M = motion();
  if (old) {
    old.classList.add("out");
    if (M) M.to(old, { opacity: 0, y: -14, scale: 0.985, duration: 0.28, ease: "power3.out" });
    setTimeout(() => { cerStopLoops(old); old.remove(); }, M ? 280 : 0);
  }
  stage.insertAdjacentHTML("beforeend", `<div class="cer-step k-${k}" aria-live="polite">${cerStepHtml(k, me.d)}</div>`);
  const step = stage.lastElementChild;
  if (M) M.from(step, { opacity: 0, y: 22, scale: 0.985, duration: 0.5, ease: "power3.out", clearProps: "transform,opacity" });
  el.querySelectorAll(".cer-prog i").forEach((b, j) => { b.classList.toggle("on", j === i); b.classList.toggle("done", j < i); });
  const last = k === "next";
  $("#cer-next", el).textContent = t(last ? (me.replay ? "cer-close" : "cer-go") : "cer-next");
  $("#cer-skip", el).hidden = last;
  const bg = UB_FX[k] ? me.d.user_team : { champion: me.d.champion.team, mine: me.d.user_team }[k];
  if (bg != null) swapGlow(el, bg);
  // 不败专场 (R-165): 这一幕是一条时间线, 放完再停 CER_HOLD; 减少动效直接放到底
  if (UB_FX[k]) {
    const tl = me.tl = UB_FX[k](step);
    if (!M) { tl.progress(1); if (tl.fin) tl.fin(); cerStopLoops(step); }
    const end = M ? tl.duration() * 1000 : 0;
    me.timers.push(setTimeout(() => { me.revealed = true; }, end));
    me.timers.push(setTimeout(() => cerNext(me), end + CER_HOLD[k]));
    return;
  }
  const items = [...step.querySelectorAll("[data-at]")];
  let end = 0;
  for (const it of items) {
    const at = UI.reduced ? 0 : Number(it.dataset.at);
    end = Math.max(end, at);
    me.timers.push(setTimeout(() => cerReveal(it), at));
  }
  me.timers.push(setTimeout(() => { me.revealed = true; }, UI.reduced ? 0 : end + 700));
  if (!last) me.timers.push(setTimeout(() => cerNext(me), (UI.reduced ? 0 : end) + (CER_HOLD[k] || 5000) - Math.min(end, 2500)));
}
function cerNext(me = cer) {
  if (!me || me.closed) return;
  const step = $("#ceremony .cer-step:not(.out)");
  if (!me.revealed && step) {        // 还在揭晓: 先一下子揭完, 停在这一幕
    if (me.tl) { me.tl.progress(1); if (me.tl.fin) me.tl.fin(); }   // 不败专场: 时间线放到底 (R-165)
    cerClear(me);
    step.querySelectorAll("[data-at]").forEach((it) => cerReveal(it, true));
    me.revealed = true;
    if (me.steps[me.i] !== "next") me.timers.push(setTimeout(() => cerNext(me), 4000));
    return;
  }
  if (me.i >= me.steps.length - 1) return cerClose(me);
  cerShow(me, me.i + 1);
}
function cerSkip(me = cer) {
  if (!me || me.closed) return;
  if (me.i >= me.steps.length - 1) return cerClose(me);
  UI.sound("back");
  cerShow(me, me.steps.length - 1);
}
async function ceremony(season, replay = false, data = null) {
  if (cer) return;
  let d = data;                          // data: 已经拿好的 (开发者页预览不败专场, R-165)
  try {
    d = d || await api("/api/ceremony" + (season ? `?season=${season}` : ""));
  } catch (e) {
    holdCounts = false;
    playCounts();
    return toast(e.message);
  }
  const el = $("#ceremony");
  const me = cer = { d, steps: cerSteps(d), i: 0, timers: [], revealed: false, closed: false, replay, focus: focusKey(document.activeElement) };
  if (phoneOpen()) closePhone(true);
  renderDock();   // 颁奖典礼时快讯条只留按键提示 (R-82)
  el.innerHTML = `${glowHtml(d.champion.team)}
    <div class="cer-top"><span class="hero-kicker">${tf("cer-kicker", { s: esc(cerSeason(d)) })}</span>
      <div class="cer-prog" aria-hidden="true">${me.steps.map(() => "<i></i>").join("")}</div></div>
    <div class="cer-stage" role="dialog" aria-modal="true" aria-label="${esc(tf("cer-kicker", { s: cerSeason(d) }))}"></div>
    <div class="cer-bottom"><button class="pill primary" id="cer-next" data-nav-default></button>
      <button class="pill ghost" id="cer-skip" data-sound="back">${t("cer-skip")}</button></div>`;
  el.hidden = false;
  $("#cer-next", el).addEventListener("click", () => cerNext(me));
  $("#cer-skip", el).addEventListener("click", () => cerSkip(me));
  $(".cer-stage", el).addEventListener("click", (e) => { if (!e.target.closest("button")) cerNext(me); });
  void el.offsetWidth;
  el.classList.add("on");
  renderHints();
  UI.focus($("#cer-next", el), true);
  cerShow(me, 0);
}
function cerClose(me = cer) {
  if (!me || me.closed) return;
  me.closed = true;
  cerClear(me);
  const el = $("#ceremony");
  el.querySelectorAll(".cer-step").forEach(cerStopLoops);
  const fin = () => {
    if (cer === me) cer = null;
    renderDock();
    el.hidden = true;
    el.innerHTML = "";
    el.classList.remove("on");
    renderHints();
    const layer = !$("#modal").hidden ? $("#modal") : $("#app");
    const f = me.focus && $(me.focus, layer);
    if (f) UI.focus(f, true);
    else UI.focusDefault(layer);
    holdCounts = false;
    playCounts();
  };
  if (UI.reduced) return fin();
  el.classList.remove("on");
  setTimeout(fin, 320);
}

// ------------------------------------------------------------ 转会和合同 (R-25)
const money = (x) => (x == null ? "-" : "€" + (Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2)) + "M");
const windowText = (w) => (!w ? t("mk-window-closed") : w.date ? tf("mk-window-open", { d: esc(fmtDate(w.date, false)) }) : tf("mk-window-open-r", { n: w.round }));
// 窗口关着时, 什么时候开放一句副标题里说 (R-69: 以前整句带括号塞进大标题, 占三行)
const windowWhen = (w) => (w ? "" : `${t("mk-window-when")} · `);
const moneyLine = (m) => tf("mk-money", { c: money(m.cash), w: money(m.wage_bill), b: money(m.wage_budget), r: money(m.revenue) });
const clubName = (tid) => (tid == null ? t("mk-free-agent") : esc(teamName(tid)));
function mkLogText(x) {
  const p = `<b>${pname(x.p)}</b>`;
  if (x.kind === "buy") return tf("mk-log-buy", { p, a: clubName(x.from), b: clubName(x.to), f: money(x.fee) });
  if (["clause", "loan", "loan_back", "loan_buy", "swap"].includes(x.kind)) return tf("mk-log-" + x.kind, { p, a: clubName(x.from), b: clubName(x.to), f: money(x.fee) });
  if (x.kind === "free") return tf("mk-log-free", { p, b: clubName(x.to) });
  if (x.kind === "expire") return tf("mk-log-expire", { p, a: clubName(x.from) });
  return tf("mk-log-release", { p, a: clubName(x.from) });
}
function heroMarket() {
  const m = state.market;
  const rows = (m.latest || []).map((x) => `<div class="tr-row">${face(x.p.pid, x.to)}<div class="grow">${mkLogText(x)}</div></div>`).join("");
  const exp = (m.exp || []).map((x) => `<div class="tr-row">${face(x.pid, state.career.user_team)}<div class="grow">${pname(x)} <span class="muted">${esc(posL(x.position))} · ${x.overall ?? ""}</span></div></div>`).join("");
  const base = `<div class="hero-panel scroller">${exp ? `<h2 class="panel-head">${t("mk-exp-title")}</h2>${exp}` : ""}
      ${rows ? `<h2 class="panel-head${exp ? " sub-head" : ""}">${t("mk-latest")}</h2>${rows}` : ""}
      ${exp || rows ? "" : `<div class="empty">${t("mk-no-log")}</div>`}</div>`;
  // 按 X (R-137): 给你的报价 (还没回的) + 本队的进出
  const mine = state.career.user_team;
  const offers = (m.offers || []).map((b) => `<div class="tr-row">${face(b.p.pid, mine)}<div class="grow">${tf("mk-bid-line", { t: `${emblem(b.buyer, "sm")} ${esc(teamName(b.buyer))}`,
    f: `<b>${money(b.kind === "loan" && b.loan ? b.loan.fee : b.fee)}</b>`, p: `<b>${pname(b.p)}</b>` })}${b.kind === "loan" ? ` <span class="tag">${t("mk-x-loan")}</span>` : ""}</div></div>`).join("");
  const moves = (m.moves || []).map((x) => `<div class="tr-row">${face(x.p.pid, x.to ?? x.from)}<div class="grow">${mkLogText(x)}</div></div>`).join("");
  const alt = m.offers ? xPanel(t("mk-x-offers"), `${offers || xEmpty("mk-x-none")}<h3 class="panel-head sub-head">${t("mk-x-moves")}</h3>${moves || xEmpty("mk-x-moves-none")}`) : "";
  return heroInfo(`<div class="hero-kicker">${t("mk-title")}</div>
    <h1 class="hero-title">${windowText(m.window)}</h1>
    <div class="hero-meta">${windowWhen(m.window)}${moneyLine(m)}</div>
    <div class="hero-actions"><button class="pill pad-dup" data-act="open-market">${t("mk-title")}</button>
      ${m.bids ? `<button class="pill" data-act="open-market" data-tab="bids">${tf("mk-bids-n", { n: m.bids })}</button>` : ""}${sideBtn("hub-market", base, alt, t("mk-x-offers"), t("mk-x-base"))}</div>
    ${m.expiring ? `<p class="hero-note buff">${tf("mk-exp-n", { n: m.expiring })}</p>` : ""}
    <p class="hero-note">${t("mk-hint")}</p>`)
    + sideFlip("hub-market", base, alt, t("mk-x-offers"), t("mk-x-base"));
}
// offer: 每行最后一个「出价」按钮, 直接进这个人的合同标签 (找人、自由身两个列表用, R-57)
// 找人的条件 (R-86): 这次打开程序期间记着, 离开转会页再回来还在
const MK_POS = { GK: ["GK"], DEF: ["CB", "LB", "RB"], MID: ["DMF", "CMF", "LMF", "RMF", "AMF"], FWD: ["LWF", "RWF", "SS", "CF"] };
const MK_ROLES = ["prospect", "regular", "star", "superstar", "legend"];
const MK_CONFEDS = ["UEFA", "CONMEBOL", "CONCACAF", "AFC", "CAF", "OFC", "OTHER"];
// 来源 / 卡种 (R-168): 俱乐部 / 自由身 / 传奇 / 没有俱乐部的国脚; 有这类卡的人 (他任何一张卡是这类就算)
const MK_SRCS = ["", "club", "free", "legend", "nt"];
const MK_KINDS = ["", "0501", "0601", "0100", "0302", "0301", "0300", "0500", "0400", "0600"];
const mkFilterDefault = () => ({ line: "", pos: "", role: "", nat: "", natName: "", confed: "", league: 0, sort: "ovr", omin: 70, omax: null, amin: null, amax: 35,
  value: null, wage: null, q: "", ok: true, exp: false, listed: false, loan: false, src: "", kind: "", club: "" });
let mkFilter = mkFilterDefault();
let mkSearchSeq = 0;
let mkPicking = null;            // 筛选面板开着 (R-197): 面板的状态 { open, k, confed, facets }
let mkPickClose = () => false;   // 关上那张列表 (B 键先关它)
let mkFpReset = () => false;     // 筛选面板开着: Y 重置 (R-197)
// 我的合同 (R-146): 一页游戏球员卡, 这季到期的角上标「到期」; 焦点那张按 X 翻出合同信息 (焦点一走翻回, B 也收回), 鼠标停上去就显示。
// R-148 卡是动的: 看得见的那些动 (data-live="seen"), 滚出列表可见区的停下、放掉解码器
function mkCards(rows) {
  if (!rows.length) return `<div class="empty">${t("mk-none")}</div>`;
  const season = state.career.season;
  const kv = (k, v) => `<div class="mk-ckv"><span>${k}</span><b>${v}</b></div>`;
  return `<div class="mk-cards">${rows.map((r) => {
    const left = r.end != null ? r.end - season : null;
    const tags = [r.request ? `<span class="fit-tag inj">${t("mk-tag-request")}</span>` : "",
      r.listed ? `<span class="tag">${t("mk-tag-listed")}</span>` : "", r.loan ? `<span class="tag">${t("mk-tag-loan")}</span>` : ""].join("");
    return `<div class="mk-ccard${r.expiring ? " expiring" : ""}">${boardCard(r, { live: "seen" })}
      ${r.expiring ? `<span class="mk-cflag">${t("mk-c-expiring")}</span>` : ""}
      <div class="mk-cinfo" aria-hidden="true"><div class="mk-cname"><b>${pname(r)}</b><span class="muted">${esc(posL(r.position))} · ${r.age ?? ""} · ${r.overall ?? ""}</span></div>
        ${tags ? `<div class="mk-ctags">${tags}</div>` : ""}
        <div class="mk-ckvs">${kv(t("th-contract"), `${esc(r.end_label || "–")}${left != null ? ` <i>${esc(left > 0 ? tf("mk-c-left", { n: left }) : t("mk-c-last"))}</i>` : ""}`)}
        ${kv(t("th-wage"), money(r.wage))}${kv(t("th-value"), money(r.value))}${r.clause != null ? kv(t("th-clause"), money(r.clause)) : ""}</div></div></div>`;
  }).join("")}</div>`;
}
// 一张可翻的球员卡 (R-154, 和「我的合同」同一套: X / 鼠标停上去盖一层信息, A 进球员页)。
// o: { team 卡上的队徽, num 右上角号码, flag 右上角标 (有号码时在号码下面), sub 名字下面那行, tags, kvs [[名, 值 html]…], cls }
function infoCard(r, o = {}) {
  const kv = ([k, v]) => `<div class="mk-ckv"><span>${k}</span><b>${v}</b></div>`;
  return `<div class="mk-ccard${o.cls ? " " + o.cls : ""}">${boardCard({ pid: r.pid, name: r.name, roman: r.roman, team: o.team !== undefined ? o.team : r.team }, { live: "seen" })}
    ${o.num != null ? `<span class="mk-cnum">${esc(String(o.num))}</span>` : ""}${o.flag ? `<span class="mk-cflag">${o.flag}</span>` : ""}
    <div class="mk-cinfo" aria-hidden="true"><div class="mk-cname"><b>${pname(r)}</b><span class="muted">${o.sub ?? `${esc(posL(r.position))} · ${r.age ?? ""} · ${r.overall ?? ""}`}</span></div>
      ${o.tags ? `<div class="mk-ctags">${o.tags}</div>` : ""}
      <div class="mk-ckvs">${(o.kvs || []).map(kv).join("")}</div></div></div>`;
}
const cardGrid = (cards) => `<div class="mk-cards">${cards}</div>`;
// 找人 / 自由身的卡 (R-154): 翻开是俱乐部、身价、要的工资、合同; 角上挂牌 / 到期; 不肯来的变暗
function mkPlayerCard(r) {
  const club = r.nt != null ? `${emblemLazy(r.nt)}${esc(tf("mk-nt-club", { t: teamName(r.nt) }))}` : r.legend ? esc(t("mk-legend-club"))
    : `${r.team != null ? emblemLazy(r.team) : ""}${clubName(r.team)}`;
  const tags = [r.nt != null ? `<span class="tag">${t("mk-tag-gen")}</span>` : "", r.legend ? `<span class="tag">${t("mk-tag-legend")}</span>` : "",
    r.role && r.role !== "regular" ? roleTag(r.role) : "",
    r.listed || r.ai_listed ? `<span class="tag">${t("mk-tag-listed")}</span>` : "", r.loan ? `<span class="tag">${t("mk-tag-loan")}</span>` : "",
    r.request ? `<span class="tag">${t("mk-tag-request")}</span>` : "", r.willing === false ? `<span class="tag">${t("mk-no-way")}</span>` : ""].join("");
  return infoCard(r, { team: r.team ?? r.nt ?? null, cls: r.willing === false ? "unwilling" : "",
    flag: r.listed || r.ai_listed ? t("mk-tag-listed") : r.expiring ? t("mk-c-expiring") : "", tags,
    kvs: [[t("th-club"), `<span class="mk-cclub">${club}</span>`], [t("th-value"), money(r.value)], [t("th-wage"), money(r.ask_wage ?? r.wage)],
      [t("th-contract"), esc(r.end_label || "–")]] });
}
const mkPlayerCards = (rows) => (rows.length ? cardGrid(rows.map(mkPlayerCard).join("")) : `<div class="empty">${t("mk-none")}</div>`);
function mkCardFlip(cc, on = !cc.classList.contains("on")) {
  cc.classList.toggle("on", on);
  cc.querySelector(".mk-cinfo").setAttribute("aria-hidden", String(!on));
  UI.sound(on ? "ok" : "back");
  renderHints();
}
// 焦点离开翻开的那张: 翻回去
document.addEventListener("focusin", (e) => {
  document.querySelectorAll(".mk-ccard.on").forEach((c) => { if (!c.contains(e.target)) mkCardFlip(c, false); });
});
function mkTable(rows, withClub = true, offer = false, clause = true) {
  if (!rows.length) return `<div class="empty">${t("mk-none")}</div>`;
  return `<table><tr><th></th><th>${t("th-player")}</th>${withClub ? `<th>${t("th-club")}</th>` : ""}<th>${t("th-pos")}</th><th class="num">${t("th-age")}</th>
    <th class="num">${t("th-ovr")}</th><th class="num">${t("th-value")}</th><th class="num">${t("th-wage")}</th>${clause ? `<th class="num">${t("th-clause")}</th>` : ""}<th class="num">${t("th-contract")}</th>${offer ? "<th></th>" : ""}</tr>
    ${mkRows(rows, withClub, offer, clause)}</table>`;
}
// mkTable 的行 (找人的结果先画前一截, 剩下的下一帧接在后面, R-127)
function mkRows(rows, withClub = true, offer = false, clause = true) {
  const mine = state.career.user_team;
  const tags = (r) => (r.listed || r.ai_listed ? `<span class="tag">${t("mk-tag-listed")}</span>` : "") + (r.loan ? `<span class="tag">${t("mk-tag-loan")}</span>` : "") + (r.request ? `<span class="tag">${t("mk-tag-request")}</span>` : "");
  return `${rows.map((r) => `<tr${r.expiring && r.team === mine ? ' class="mine"' : r.willing === false ? ' class="bench"' : ""}><td>${face(r.pid, r.team ?? r.nt)}</td><td>${pname(r)}${r.nt != null ? `<span class="tag">${t("mk-tag-gen")}</span>` : ""}${r.legend ? `<span class="tag">${t("mk-tag-legend")}</span>` : ""}${r.role && r.role !== "regular" ? roleTag(r.role) : ""}${tags(r)}${r.willing === false ? `<span class="tag">${t("mk-no-way")}</span>` : ""}</td>
      ${withClub ? `<td><div class="teamcell">${r.nt != null ? `${emblemLazy(r.nt)}${esc(tf("mk-nt-club", { t: teamName(r.nt) }))}`
        : r.legend ? esc(t("mk-legend-club")) : `${r.team != null ? emblemLazy(r.team) : ""}${clubName(r.team)}`}</div></td>` : ""}<td>${esc(posL(r.position))}</td>
      <td class="num">${r.age ?? ""}</td><td class="num">${r.overall ?? ""}</td><td class="num">${money(r.value)}</td><td class="num">${money(r.ask_wage ?? r.wage)}</td>
      ${clause ? `<td class="num">${r.clause != null ? money(r.clause) : ""}</td>` : ""}
      <td class="num">${r.expiring ? `<span class="fit-tag ban">${esc(r.end_label || "")}</span>` : esc(r.end_label || "")}</td>
      ${offer ? `<td class="num">${r.team === mine ? "" : `<button class="pill mk-offer" data-act="mk-offer" data-offer="${r.pid}" data-team="${r.team ?? ""}">${t("mk-offer-btn")}</button>`}</td>` : ""}</tr>`).join("")}`;
}
// 找人的查询串 (R-127: 打开转会页时和 /api/market 同时发, 找人标签接着用这一个请求, 不再等页面画完才发)
const mkSearchQs = (F, facets = false) => String(new URLSearchParams({ line: F.line, pos: F.pos, role: F.role, nat: F.nat, confed: F.confed || "", league: F.league || "", sort: F.sort,
  min: F.omin ?? "", max: F.omax ?? "", amin: F.amin ?? "", age: F.amax ?? "", value: F.value ?? "", wage: F.wage ?? "",
  q: F.q || "", ok: F.ok ? "1" : "0", exp: F.exp ? "1" : "0", listed: F.listed ? "1" : "0", loan: F.loan ? "1" : "0",
  src: F.src || "", kind: F.kind || "", club: F.club || "", facets: facets ? "1" : "0" }));
let mkPrefetch = null;            // { qs, p }: 打开转会页时先发出去的找人请求
const MK_FIRST_ROWS = 25;         // 找人结果先画这么多行 (一屏多一点), 剩下的下一帧再接上 (R-129: 一共最多 50 行)
// 转会市场: 找人 / 我的合同 / 报价 / 自由身 / 转会动态
async function openMarket(nav = "push", tab = null) {
  const seq = ++openSeq;
  let m;
  if ((tab || "search") === "search") {        // 找人标签要的结果和转会页一起要 (R-127)
    const qs = mkSearchQs(mkFilter);
    const p = api("/api/market/search?" + qs);
    p.catch(() => {});                        // 没人接 (页面没开成) 也不报未处理的错; 接的人自己处理
    mkPrefetch = { qs, p };
  }
  try {
    m = await api("/api/market");
  } catch (e) {
    return toast(e.message);
  }
  if (seq !== openSeq) return;
  delete $("#modal").dataset.player;
  const mine = state.career.user_team;
  const view = { label: () => t("mk-title"), reopen: (n) => openMarket(n), ui: { tab: tab || "search" }, market: true };   // market: 点人进合同标签 (R-146)
  const lines = ["", "GK", "DEF", "MID", "FWD"];
  // 找人 (R-86; R-197 学游戏「后备球员」里筛选的做法, 样式是我们的): 结果铺满, 上面一条 (找到几个人、名字、排序、「筛选」),
  // 下面一排已选的条件 (点了去掉)。「筛选」打开一块面板: 左边条件列表, 每条写着现在选了什么; 焦点停在哪条右边就是哪条的选项;
  // 改了马上找, 底下「完成 · 找到 n 人」; Y 重置, B 一层层退 (国家 -> 大洲 -> 条件列表 -> 关上)
  const F = mkFilter;
  const chip = (f, v, label) => `<button type="button" class="mk-chip${String(F[f]) === String(v) ? " on" : ""}" data-f="${f}" data-v="${esc(String(v))}" aria-pressed="${String(F[f]) === String(v)}">${esc(label)}</button>`;
  const flag = (f, label) => `<button type="button" class="mk-chip${F[f] ? " on" : ""}" data-flag="${f}" aria-pressed="${!!F[f]}">${esc(label)}</button>`;
  const numIn = (f, lo, hi, step = 1) => `<input type="number" data-num="${f}" value="${F[f] ?? ""}" min="${lo}" max="${hi}" data-pad-step="${step}" placeholder="${esc(t("mk-f-any"))}">`;
  const CONDS = () => ["line", "age", "ovr", "value", "wage", "role", "src", "kind", "nat", ...(isWorld() ? ["league"] : []), "more", "club"];
  const COND_LABEL = { line: "mk-f-line", age: "mk-f-ages", ovr: "mk-f-ovrs", value: "mk-f-money", wage: "mk-f-wage", role: "mk-f-role", src: "mk-f-src",
    kind: "mk-f-kind", nat: "mk-f-nat", league: "mk-f-league", more: "mk-f-more", club: "mk-f-club" };
  const COND_FIELDS = { line: ["line", "pos"], age: ["amin", "amax"], ovr: ["omin", "omax"], value: ["value"], wage: ["wage"], role: ["role"], src: ["src"],
    kind: ["kind"], nat: ["nat", "natName", "confed"], league: ["league"], more: ["ok", "exp", "listed", "loan"], club: ["club"] };
  const rng = (a, b) => (a == null && b == null ? "" : a != null && b != null ? `${a}–${b}` : a != null ? `≥ ${a}` : `≤ ${b}`);
  // 这一条现在选了什么 ("" = 不限)
  const condVal = (k) => ({
    line: () => (F.pos ? posL(F.pos) : F.line ? t("mk-f-" + F.line) : ""),
    age: () => rng(F.amin, F.amax), ovr: () => rng(F.omin, F.omax),
    value: () => (F.value != null ? `≤ ${F.value}` : ""), wage: () => (F.wage != null ? `≤ ${F.wage}` : ""),
    role: () => (F.role ? t("role-" + F.role) : ""), src: () => (F.src ? t("mk-src-" + F.src) : ""), kind: () => (F.kind ? cardKindName(F.kind) : ""),
    nat: () => (F.nat ? F.natName || F.nat : F.confed ? tf("mk-pick-all", { c: t("cf-" + F.confed) }) : ""),
    league: () => (F.league ? leagueName(F.league) : ""),
    more: () => ["ok", "exp", "listed", "loan"].filter((f) => F[f]).map((f) => t("mk-f-" + f)).join(lang === "zh" ? "、" : ", "),
    club: () => F.club || "",
  }[k] || (() => ""))();
  // 去掉一条 = 不限 (不是回到默认: 默认总评 ≥70、年龄 ≤35、只看愿意来的)
  const condClear = (k) => { for (const f of COND_FIELDS[k]) F[f] = ["ok", "exp", "listed", "loan"].includes(f) ? false : f === "league" ? 0 : ["amin", "amax", "omin", "omax", "value", "wage"].includes(f) ? null : ""; };
  const activeConds = () => CONDS().filter((k) => condVal(k));
  const tagsHtml = () => {
    const on = activeConds();
    return on.map((k) => `<button type="button" class="mk-tag" data-mk-clear="${k}" title="${esc(t("mk-fp-clear"))}"><span>${esc(t(COND_LABEL[k]))}</span>${esc(condVal(k))}<i aria-hidden="true">✕</i></button>`).join("")
      + (on.length ? `<button type="button" class="pill compact ghost" data-mk-reset>${t("mk-f-reset")}</button>` : "");
  };
  const searchHtml = () => `<section class="panel fill mk-res">
      <div class="mk-bar"><h2 class="panel-head mk-count">${t("tab-mk-search")} <span class="muted">${t("mk-search-hint")}</span></h2>
        <form class="mk-name" onsubmit="return false"><input type="text" data-num="q" value="${esc(F.q || "")}" placeholder="${esc(t("mk-f-name"))}"><button type="submit" class="pill compact">${t("mk-f-go")}</button></form>
        ${segHtml("mk-sort", [["ovr", t("mk-s-ovr")], ["value", t("mk-s-value")], ["age", t("mk-s-age")]], F.sort)}
        <button type="button" class="pill mk-fbtn" data-mk-fopen>${t("mk-f-filters")}${activeConds().length ? ` <span class="n">${activeConds().length}</span>` : ""}</button></div>
      <div class="mk-tags">${tagsHtml()}</div>
      ${scroller(`<div class="mk-results"><div class="muted">${t("loading")}</div></div>`)}
      <div class="mk-fp" hidden></div></section>`;
  const bindSearch = (pane) => {
    let timer = 0, total = null;
    const box = () => pane.querySelector(".mk-results");
    const fp = { open: false, k: "line", confed: null, facets: null };
    const panel = () => pane.querySelector(".mk-fp");
    const run = async (facets = false) => {
      const qs = mkSearchQs(F, facets);
      const pre = mkPrefetch && mkPrefetch.qs === qs ? mkPrefetch.p : null;   // 打开时已经发出去的那个 (条件一样才用)
      mkPrefetch = null;
      const seq = ++mkSearchSeq;
      try {
        const r = await (pre || api("/api/market/search?" + qs));
        await UI.settled(pane);                  // 进页 / 换标签的动画放完再画结果 (R-128): 中途塞一百多行, 滑进来那一下掉帧
        if (seq !== mkSearchSeq || !pane.isConnected) return r;
        total = r.total;
        // 先画前 MK_FIRST_ROWS 行 (一屏多一点), 剩下的每帧接 MK_FIRST_ROWS 行: 一百多行连头像队徽一次排版, 打开那一下会顿
        box().innerHTML = mkPlayerCards(r.rows.slice(0, MK_FIRST_ROWS));
        pane.querySelector(".mk-count").innerHTML = `${esc(tf("mk-found", { n: r.total }))}${r.total > r.rows.length ? `<span class="muted">${esc(t("mk-found-cap"))}</span>` : ""}`;
        const done = pane.querySelector("[data-mk-done]");
        if (done) done.textContent = `${t("mk-fp-done")} · ${tf("mk-found", { n: r.total })}`;
        const more = (from) => {
          if (from >= r.rows.length) return;
          requestAnimationFrame(() => setTimeout(() => {
            const body = seq === mkSearchSeq && pane.isConnected && box() && box().querySelector(".mk-cards");
            if (!body) return;                     // 换了条件 / 关了页面: 不接了
            body.insertAdjacentHTML("beforeend", r.rows.slice(from, from + MK_FIRST_ROWS).map(mkPlayerCard).join(""));
            UI.prepScrollers(pane);
            more(from + MK_FIRST_ROWS);
          }, 0));
        };
        more(MK_FIRST_ROWS);
        UI.prepScrollers(pane);
        return r;
      } catch (e) {
        if (box()) box().innerHTML = `<div class="error">${esc(e.message)}</div>`;
        return null;
      }
    };
    const soon = () => { clearTimeout(timer); timer = setTimeout(() => run(), 250); };
    const redraw = (focus = null) => { if (!pane.isConnected || !currentView || !currentView.tabs) return; const k = focus || focusKey(document.activeElement); renderTab(currentView, "search", 0).then(() => { const el = k && $(k, pane); if (el && UI.mode !== "pointer") UI.focus(el, true); }); };

    // ---- 筛选面板
    const pickRow = (v, label, n, on, attr = "data-pick-v") => `<button type="button" class="mk-pick${on ? " on" : ""}" ${attr}="${esc(v)}" data-pick-label="${esc(label)}">${esc(label)}${n != null ? `<span class="muted">${n}</span>` : ""}</button>`;
    const editorHtml = (k) => {
      const head = `<h3 class="panel-head sub-head">${t(COND_LABEL[k])}</h3>`;
      if (k === "line") {
        const pos = MK_POS[F.line] || [];
        return head + `<div class="mk-chips">${["", "GK", "DEF", "MID", "FWD"].map((x) => chip("line", x, t(x ? "mk-f-" + x : "mk-f-all"))).join("")}</div>`
          + (pos.length > 1 ? `<h3 class="panel-head sub-head">${t("mk-f-pos")}</h3><div class="mk-chips">${chip("pos", "", t("mk-f-all"))}${pos.map((x) => chip("pos", x, posL(x))).join("")}</div>` : "");
      }
      if (k === "age") return head + `<div class="mk-range">${numIn("amin", 15, 45)}<span>–</span>${numIn("amax", 15, 45)}</div>`;
      if (k === "ovr") return head + `<div class="mk-range">${numIn("omin", 40, 150)}<span>–</span>${numIn("omax", 40, 150)}</div>`;
      if (k === "value") return head + `<div class="mk-range">${numIn("value", 0, 100000, 5)}</div>`;
      if (k === "wage") return head + `<div class="mk-range">${numIn("wage", 0, 1000, 1)}</div>`;
      if (k === "role") return head + `<div class="mk-chips">${chip("role", "", t("mk-f-all"))}${MK_ROLES.map((r) => chip("role", r, t("role-" + r))).join("")}</div>`;
      if (k === "src") return head + `<div class="mk-chips">${MK_SRCS.map((s) => chip("src", s, t(s ? "mk-src-" + s : "mk-f-all"))).join("")}</div>`;
      if (k === "kind") return head + `<div class="mk-chips">${MK_KINDS.map((x) => chip("kind", x, x ? cardKindName(x) : t("mk-f-any"))).join("")}</div>`;
      if (k === "more") return head + `<div class="mk-chips">${flag("ok", t("mk-f-ok"))}${flag("exp", t("mk-f-exp"))}${flag("listed", t("mk-f-listed"))}${flag("loan", t("mk-f-loan"))}</div>`;
      if (k === "club") return head + `<form class="mk-name" onsubmit="return false"><input type="text" data-num="club" value="${esc(F.club || "")}"><button type="submit" class="pill compact">${t("mk-f-go")}</button></form>`;
      const r = fp.facets;
      if (!r) return head + `<div class="muted">${t("loading")}</div>`;
      if (k === "league") {
        return head + `<div class="mk-picklist">${pickRow("", t("mk-f-any"), null, !F.league)}${r.leagues.map((x) => pickRow(String(x.id), leagueName(x.id), x.n, F.league === x.id)).join("")}</div>`;
      }
      if (!fp.confed) {   // 国籍: 先挑大洲 (每洲几个人), 再挑这个洲的国家, 头一项是「整个某洲」
        const sums = {};
        for (const x of r.nats) sums[x.confed] = (sums[x.confed] || 0) + x.n;
        return `<h3 class="panel-head sub-head">${t("mk-pick-confed")}</h3><div class="mk-picklist">${pickRow("", t("mk-f-any"), null, !F.nat && !F.confed)}`
          + MK_CONFEDS.filter((c) => sums[c]).map((c) => pickRow(c, t("cf-" + c), sums[c], F.confed === c || (F.nat && r.nats.some((x) => x.nat === F.nat && x.confed === c)), "data-pick-cf")).join("") + `</div>`;
      }
      const list = r.nats.filter((x) => x.confed === fp.confed), cname = t("cf-" + fp.confed);
      return `<div class="mk-fp-sub"><button type="button" class="pill compact ghost" data-pick-up>${t("mk-pick-up")}</button><h3 class="panel-head sub-head">${esc(tf("mk-pick-in", { c: cname }))}</h3></div>`
        + `<div class="mk-picklist">${pickRow("@" + fp.confed, tf("mk-pick-all", { c: cname }), list.reduce((a, x) => a + x.n, 0), F.confed === fp.confed && !F.nat)}`
        + list.map((x) => pickRow(x.nat, x.team != null ? teamName(x.team) : x.nat, x.n, F.nat === x.nat)).join("") + `</div>`;
    };
    const condRow = (k) => `<button type="button" class="mk-cond${fp.k === k ? " on" : ""}" data-mk-cond="${k}"><span>${t(COND_LABEL[k])}</span><b>${esc(condVal(k) || t("mk-f-any"))}</b><i aria-hidden="true">›</i></button>`;
    const drawList = () => { const l = panel().querySelector(".mk-fp-list"); if (l) l.innerHTML = CONDS().map(condRow).join(""); };
    const drawEditor = () => { const e = panel().querySelector(".mk-fp-edit"); if (e) { e.innerHTML = editorHtml(fp.k); UI.prepScrollers(e); } };
    const needFacets = (k) => (k === "nat" || k === "league");
    const loadFacets = async () => {
      fp.facets = null;
      drawEditor();
      const r = await run(true);
      if (!fp.open || !r) return;
      fp.facets = r;
      if (needFacets(fp.k)) drawEditor();
    };
    const pick = (k) => {   // 焦点停到这一条: 右边换成它的选项 (和游戏一样, 不用先按确认)
      if (fp.k === k) return;
      fp.k = k;
      fp.confed = k === "nat" ? F.confed || (F.nat && fp.facets && (fp.facets.nats.find((x) => x.nat === F.nat) || {}).confed) || null : null;
      panel().querySelectorAll("[data-mk-cond]").forEach((b) => b.classList.toggle("on", b.dataset.mkCond === k));
      if (needFacets(k) && !fp.facets) loadFacets(); else drawEditor();
    };
    // 条件改了: 马上找 (数字框等一下), 左边那条的值跟着变; chips 那种整块重画, 焦点放回同一个
    const changed = (num = false) => {
      if (num) soon(); else run();
      if (needFacets(fp.k) === false) fp.facets = null;   // 别的条件变了, 国籍 / 联赛的人数要重拿
      drawList();
      if (!num) { const k = focusKey(document.activeElement); drawEditor(); const el = k && $(k, panel()); if (el && UI.mode !== "pointer") UI.focus(el, true); }
    };
    const openFp = (k = null) => {
      fp.open = true;
      fp.k = k || fp.k;
      fp.confed = null;
      mkPicking = fp;
      const p = panel();
      p.innerHTML = `<div class="mk-fpanel panel" role="dialog" aria-label="${esc(t("mk-f-filters"))}">
        <div class="mk-fp-head"><h2 class="panel-head">${t("mk-f-filters")}</h2><button type="button" class="pill compact ghost" data-mk-reset>${t("mk-f-reset")}</button></div>
        <div class="mk-fp-body"><div class="mk-fp-list" data-nav-group="mk-fp-list">${CONDS().map(condRow).join("")}</div>
          <div class="mk-fp-edit scroller" data-nav-group="mk-fp-edit"></div></div>
        <div class="mk-fp-foot"><button type="button" class="pill primary" data-mk-done>${t("mk-fp-done")}${total != null ? ` · ${esc(tf("mk-found", { n: total }))}` : ""}</button></div></div>`;
      p.hidden = false;
      for (const el of pane.querySelectorAll(".mk-bar, .mk-tags, .mk-res > .scroller")) el.inert = true;
      if (needFacets(fp.k)) loadFacets(); else drawEditor();
      UI.sound("ok");
      if (UI.mode !== "pointer") UI.focus(p.querySelector(`[data-mk-cond="${fp.k}"]`), true);
    };
    const closeFp = () => {
      fp.open = false;
      mkPicking = null;
      panel().hidden = true;
      panel().innerHTML = "";
      redraw('[data-mk-fopen]');   // 上面那条的已选条件、计数跟着变
    };
    mkPickClose = () => {   // B: 国家 -> 大洲 -> 条件列表 -> 关上
      if (!fp.open || !pane.isConnected) { mkPicking = null; return false; }   // 面板开着时换了标签: 早没了
      UI.sound("back");
      const p = panel(), inEdit = p.querySelector(".mk-fp-edit").contains(document.activeElement);
      if (inEdit && fp.k === "nat" && fp.confed) {
        const from = fp.confed;
        fp.confed = null;
        drawEditor();
        const el = p.querySelector(`[data-pick-cf="${from}"]`);
        if (el && UI.mode !== "pointer") UI.focus(el, true);
        return true;
      }
      if (inEdit) { UI.focus(p.querySelector(`[data-mk-cond="${fp.k}"]`), true); return true; }
      closeFp();
      return true;
    };
    mkFpReset = () => { if (!fp.open || !pane.isConnected) return false; Object.assign(F, mkFilterDefault()); fp.confed = null; fp.facets = null; changed(); return true; };

    pane.addEventListener("focusin", (e) => { const b = e.target.closest && e.target.closest("[data-mk-cond]"); if (b && fp.open) pick(b.dataset.mkCond); });
    pane.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b || !pane.contains(b)) return;
      const d = b.dataset;
      if (d.mkFopen !== undefined) return openFp();
      if (d.mkClear) { condClear(d.mkClear); return redraw(); }
      if (d.mkReset !== undefined) { if (fp.open) return mkFpReset(); mkFilter = mkFilterDefault(); return currentView.reopen("replace"); }
      if (!fp.open || !panel().contains(b)) return;
      if (d.mkDone !== undefined) return closeFp();
      if (d.mkCond) {   // 按确认: 进右边的选项
        pick(d.mkCond);
        if (UI.mode !== "pointer") { const el = panel().querySelector(".mk-fp-edit .on, .mk-fp-edit button, .mk-fp-edit input"); if (el) UI.focus(el, true); }
        return;
      }
      if (d.f) { F[d.f] = d.v; if (d.f === "line") F.pos = ""; return changed(); }
      if (d.flag) { F[d.flag] = !F[d.flag]; return changed(); }
      if (d.pickUp !== undefined) return mkPickClose();
      if (d.pickCf !== undefined) {
        if (!d.pickCf) { F.nat = ""; F.natName = ""; F.confed = ""; return changed(); }
        fp.confed = d.pickCf;
        UI.sound("move");
        drawEditor();
        if (UI.mode !== "pointer") UI.focus(panel().querySelector(".mk-fp-edit .mk-pick.on") || panel().querySelector(".mk-fp-edit .mk-pick"), true);
        return;
      }
      if (d.pickV !== undefined) {
        const v = d.pickV;
        if (fp.k === "league") F.league = Number(v) || 0;
        else if (!v) { F.nat = ""; F.natName = ""; F.confed = ""; }
        else if (v[0] === "@") { F.confed = v.slice(1); F.nat = ""; F.natName = ""; }
        else { F.nat = v; F.natName = d.pickLabel || ""; F.confed = ""; }
        return changed();
      }
    });
    const TEXT = ["q", "club"];                  // 文字框: 按「找」或回车才找, 别的数字框改了就找
    pane.addEventListener("input", (e) => {
      const el = e.target;
      if (!el.matches || !el.matches("input[data-num]")) return;
      const f = el.dataset.num;
      F[f] = TEXT.includes(f) ? el.value : el.value === "" ? null : Number(el.value);
      if (!TEXT.includes(f)) changed(true);
    });
    pane.addEventListener("submit", (e) => { if (e.target.closest(".mk-fp")) changed(); else run(); });
    pane.addEventListener("change", (e) => { if (e.target && e.target.id === "mk-sort") { F.sort = e.target.dataset.value; run(); } });
    run();
  };
  const mineHtml = () => fillPanel(mkCards([...m.mine].sort((a, b) => (a.end ?? 99) - (b.end ?? 99) || (b.overall ?? 0) - (a.overall ?? 0))),
    `<h2 class="panel-head">${t("tab-mk-mine")} <span class="muted">${moneyLine(m)}</span></h2>`);
  // 报价 (R-44): 转会报价能还价 (对方耐心给个大概), 租借报价看条款接受或拒绝
  const bidRow = (b) => {
    const who = `${emblem(b.buyer, "sm")} ${esc(teamName(b.buyer))}`;
    const loan = b.kind === "loan" && b.loan;
    const text = loan
      ? tf("mk-bid-loan-line", { t: who, p: `<b>${pname(b.p)}</b>`, f: `<b>${money(b.loan.fee)}</b>`, s: pctOf(b.loan.split),
        b: b.loan.buy ? tf(b.loan.must ? "mk-loan-buy-must" : "mk-loan-buy-opt", { x: money(b.loan.buy) }) : "" })
      : tf("mk-bid-line", { t: who, f: `<b>${money(b.fee)}</b>`, p: `<b>${pname(b.p)}</b>` })
        + (b.swap_p ? `<div class="muted">${tf("mk-bid-swap", { p: `<b>${pname(b.swap_p)}</b>`, v: money(b.swap_v),
          c: money(Math.max(0, b.fee - b.swap_v)) })}</div>` : "")
        + (b.wk ? ` <span class="fit-tag up">${t("mk-bid-wk")}</span>` : "");
    const hist = !loan && b.hist && b.hist.length > 1
      ? `<div class="muted mk-hist">${b.hist.map(([w, x]) => `${t(w === "ai" ? "mk-h-ai" : "mk-h-you")} ${money(x)}`).join(" → ")}</div>` : "";
    const mood = b.mood ? ` <span class="fit-tag ${{ high: "up", mid: "ban", low: "inj" }[b.mood]}">${t("mk-mood-" + b.mood)}</span>` : "";
    const acts = b.status !== "open" ? `<span class="fit-tag">${t("mk-st-" + b.status)}</span>`
      : `<button class="pill primary" data-act="mk-bid" data-id="${b.id}" data-yes="1">${t("mk-accept")}</button>
        ${loan ? "" : `<input class="mk-counter" type="number" step="0.1" min="0" data-pad-step="1" id="mk-c-${b.id}" value="${(b.fee * 1.2).toFixed(1)}" aria-label="${t("mk-counter-ph")}">
        <button class="pill" data-act="mk-counter" data-id="${b.id}">${t("mk-counter")}</button>`}
        <button class="pill" data-act="mk-bid" data-id="${b.id}">${t("mk-reject")}</button>`;
    return `<div class="mk-btile mk-bid${b.status === "open" ? " unread" : ""}"><div class="mk-btile-card">${boardCard({ pid: b.pid, name: b.p.name, roman: b.p.roman, team: mine }, { live: "seen" })}</div>
      <div class="mk-btile-body"><div class="mk-btile-text">${text}${mood}${hist}</div><div class="mk-btile-acts">${acts}</div></div></div>`;
  };
  const bidsHtml = () => fillPanel(m.bids.length ? `<div class="mk-btiles">${m.bids.map(bidRow).join("")}</div>` : `<div class="empty">${t("mk-no-bids")}</div>`,
    `<h2 class="panel-head">${t("tab-mk-bids")}${m.window ? ` <span class="muted">${m.window.date
      ? tf("mk-bids-until", { d: esc(fmtDate(m.window.date, false)) }) : tf("mk-bids-until-r", { n: m.window.round })}</span>` : ""}</h2>`);
  const loansIn = m.mine.filter((r) => r.loan && r.loan.to === mine);
  const loansHtml = () => fillPanel(loansIn.length || m.loans_out.length
    ? `${loansIn.length ? `<h2 class="panel-head sub-head">${t("mk-loan-in-title")}</h2>${mkTable(loansIn, false)}` : ""}
       ${m.loans_out.length ? `<h2 class="panel-head sub-head">${t("mk-loan-out-title")}</h2>${mkTable(m.loans_out)}` : ""}`
    : `<div class="empty">${t("mk-no-loans")}</div>`, `<h2 class="panel-head">${t("tab-mk-loans")}</h2>`);
  const freeHtml = () => fillPanel((m.free.length ? mkPlayerCards(m.free) : `<div class="empty">${t("mk-no-free")}</div>`)
    + ((m.nt_free || []).length ? `<h2 class="panel-head sub-head">${t("mk-nt-free")} <span class="muted">${m.nt_free.length}</span></h2>
      <p class="muted mk-nt-note">${t("mk-nt-free-note")}</p>${mkPlayerCards(m.nt_free)}` : "")
    + ((m.legend_free || []).length ? `<h2 class="panel-head sub-head">${t("mk-legend-free")} <span class="muted">${m.legend_total ?? m.legend_free.length}</span></h2>
      <p class="muted mk-nt-note">${t("mk-legend-free-note")}</p>${mkPlayerCards(m.legend_free)}` : ""), `<h2 class="panel-head">${t("tab-mk-free")}</h2>`);
  const logHtml = () => fillPanel(m.log.length ? m.log.map((x) => `<div class="news-row"><span class="news-when">${esc(x.label || "")}</span>${face(x.p.pid, x.to)}
      <div class="grow">${mkLogText(x)}</div></div>`).join("") : `<div class="empty">${t("mk-no-log")}</div>`, `<h2 class="panel-head">${t("tab-mk-log")}</h2>`);
  // 财政 (R-46): 左边各项 (到现在 / 赛季末估算 / 上季), 右边账本
  const fin = m.finance;
  const sgn = (x) => (x ? `<span class="${x < 0 ? "neg" : "pos"}">${x < 0 ? "−" : "+"}${money(Math.abs(x))}</span>` : `<span class="muted">-</span>`);
  // 两张图 (R-125): 左边瀑布图「账上现在 -> 结账各项 -> 赛季末」, 右边工资条「工资 / 预算 / 签人上限」。下面的表就是它们的数字版
  const finWaterfall = () => {
    const steps = fin.keys.filter((k) => fin.est[k]).map((k) => ({ k, x: fin.est[k] }));
    steps.sort((a, b) => (b.x > 0) - (a.x > 0));                  // 进账在前、出账在后 (各自保持原来的顺序)
    let run = fin.cash;
    const cols = [{ k: "start", total: true, a: 0, b: run, prev: null }];
    for (const s of steps) cols.push({ k: s.k, x: s.x, a: run, b: (run += s.x), prev: run - s.x });
    cols.push({ k: "end", total: true, a: 0, b: run, prev: run });
    const lo = Math.min(0, ...cols.flatMap((c) => [c.a, c.b])), hi = Math.max(...cols.flatMap((c) => [c.a, c.b]));
    const y = (v) => ((100 * (v - lo)) / (hi - lo || 1)).toFixed(2) + "%";
    const name = (k) => (k === "start" || k === "end" ? t("fin-wf-" + k) : STRINGS["fin-wf-k-" + k] ? t("fin-wf-k-" + k) : t("fin-k-" + k));
    const val = (c) => (c.total ? money(c.b) : `${c.x < 0 ? "−" : "+"}${money(Math.abs(c.x))}`);
    const plot = cols.map((c) => {
      const kind = c.total ? "tot" : c.x > 0 ? "in" : "out";
      return `<div class="wf-col ${kind}${c.k === "end" ? " end" : ""}" style="--lo:${y(Math.min(c.a, c.b))};--hi:${y(Math.max(c.a, c.b))}${c.prev != null ? `;--c:${y(c.prev)}` : ""}"
        data-name="${esc(name(c.k))}" data-val="${esc(val(c))}" data-after="${esc(c.total ? "" : tf("fin-wf-after", { c: money(c.b) }))}">
        ${c.prev != null ? `<i class="wf-link"></i>` : ""}<b class="wf-bar"></b><span class="wf-val num">${val(c)}</span></div>`;
    }).join("");
    const axis = cols.map((c) => `<span>${esc(name(c.k))}</span>`).join("");
    return `<div class="fin-wf"><h2 class="panel-head">${t("fin-wf-title")} <span class="muted">${tf("fin-wf-sub", { e: money(run), p: fin.pos ?? "-" })}</span></h2>
      <div class="wf-plot" style="--n:${cols.length}"><i class="wf-zero" style="bottom:${y(0)}"></i>${plot}<div class="wf-tip" hidden></div></div>
      <div class="wf-axis" style="--n:${cols.length}">${axis}</div></div>`;
  };
  const finWages = () => {
    const bill = fin.wage_bill, bud = fin.wage_budget, cap = fin.wage_cap;
    const top = Math.max(cap, bill) * 1.08;
    const x = (v) => ((100 * v) / top).toFixed(2) + "%";
    const st = bill > cap ? "bad" : bill > bud ? "warn" : "ok";
    const room = money(Math.max(0, cap - bill));
    const line = st === "bad" ? tf("fin-wage-full", { o: money(bill - cap) })
      : st === "warn" ? tf("fin-wage-over", { o: money(bill - bud), r: room }) : tf("fin-wage-ok", { r: room });
    const ico = { ok: "✓", warn: "!", bad: "×" }[st];
    return `<div class="fin-wage st-${st}"><h2 class="panel-head">${t("fin-wage-title")}</h2>
      <div class="fin-wage-big num">${money(bill)}</div>
      <div class="fin-meter-lab above"><span style="right:calc(100% - ${x(cap)})">${tf("fin-wage-cap", { c: money(cap) })}</span></div>
      <div class="fin-meter" role="img" aria-label="${esc(`${t("fin-wage-title")} ${money(bill)} · ${tf("fin-wage-budget", { b: money(bud) })} · ${tf("fin-wage-cap", { c: money(cap) })}`)}">
        <b class="fin-meter-fill" style="width:${x(bill)}"></b><i class="fin-tick" style="left:${x(bud)}"></i><i class="fin-tick cap" style="left:${x(cap)}"></i></div>
      <div class="fin-meter-lab below"><span style="right:calc(100% - ${x(bud)})">${tf("fin-wage-budget", { b: money(bud) })}</span></div>
      <p class="fin-wage-state"><span class="fin-ico" aria-hidden="true">${ico}</span>${line}</p>
      <p class="muted fin-wage-note">${tf("fin-wage-note", { x: fin.wage_cap_x })}</p></div>`;
  };
  // 瀑布图的悬停: 这一项、多少、之后账上多少 (数字本来就标在柱子上, 这里多给「之后账上」)
  const bindFin = (pane) => {
    const plot = pane.querySelector(".wf-plot");
    const tip = plot && plot.querySelector(".wf-tip");
    if (!tip) return;
    const show = (col) => {
      const rows = [col.dataset.val, col.dataset.name, col.dataset.after].filter(Boolean);
      tip.replaceChildren(...rows.map((s, i) => Object.assign(document.createElement(i ? "span" : "b"), { textContent: s })));
      tip.hidden = false;
      const p = plot.getBoundingClientRect(), r = col.getBoundingClientRect(), w = tip.offsetWidth, k = zk();
      const bar = col.querySelector(".wf-bar").getBoundingClientRect();     // 贴在柱子 (连数字) 上面, 不盖住标题
      tip.style.left = Math.max(0, Math.min(p.width / k - w, (r.left - p.left + r.width / 2) / k - w / 2)) + "px";
      tip.style.top = (bar.top - p.top) / k - 24 + "px";
      plot.querySelectorAll(".wf-col.on").forEach((c) => c.classList.remove("on"));
      col.classList.add("on");
    };
    plot.addEventListener("pointerover", (e) => { const col = e.target.closest(".wf-col"); if (col) show(col); });
    plot.addEventListener("pointerleave", () => { tip.hidden = true; plot.querySelectorAll(".wf-col.on").forEach((c) => c.classList.remove("on")); });
  };
  const finHtml = () => {
    const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
    const rows = fin.keys.filter((k) => fin.now[k] || fin.est[k] || (fin.last && fin.last[k]))
      .map((k) => `<tr><td>${t("fin-k-" + k)}</td><td class="num">${sgn(fin.now[k])}</td><td class="num">${sgn(fin.est[k])}</td>${fin.last ? `<td class="num">${sgn(fin.last[k])}</td>` : ""}</tr>`).join("");
    const table = `<table class="fin-table"><tr><th>${t("fin-item")}</th><th class="num">${t("fin-now")}</th><th class="num">${t("fin-est")}</th>${fin.last ? `<th class="num">${t("fin-last")}</th>` : ""}</tr>${rows}
      <tr class="fin-total"><td>${t("fin-net")}</td><td class="num">${sgn(sum(fin.now))}</td><td class="num">${sgn(fin.est_net)}</td>${fin.last ? `<td class="num">${sgn(sum(fin.last))}</td>` : ""}</tr></table>
      <p class="muted">${tf("fin-note", { p: fin.pos ?? "-" })}</p>
      ${fin.revenue ? `<p class="${fin.cost > fin.cost_share * fin.revenue ? "neg" : "muted"}">${tf("fin-cost", { c: money(fin.cost), r: money(fin.revenue),
        p: Math.round((100 * fin.cost) / fin.revenue), l: Math.round(100 * fin.cost_share) })}</p>` : ""}`;
    const book = fin.items.length ? fin.items.map((x) => `<div class="news-row"><span class="news-when">${esc(x.label || "")}</span>${x.p ? face(x.p.pid, mine) : ""}
      <div class="grow">${t("fin-k-" + x.k)}${x.p ? ` · ${pname(x.p)}` : ""}</div><b class="num">${sgn(x.x)}</b></div>`).join("") : `<div class="empty">${t("fin-empty")}</div>`;
    const charts = fin.wage_cap != null ? `<section class="panel fin-charts">${finWaterfall()}${finWages()}</section>` : "";
    return `${charts}<div class="cols">${fillPanel(table, `<h2 class="panel-head">${t("fin-sum")} <span class="muted">${moneyLine(m)}</span></h2>`)}
      ${fillPanel(book, `<h2 class="panel-head">${t("fin-book")}</h2>`)}</div>`;
  };
  view.tabs = [
    { k: "search", label: t("tab-mk-search"), html: searchHtml, after: bindSearch },
    { k: "mine", label: t("tab-mk-mine"), html: mineHtml },
    { k: "bids", label: t("tab-mk-bids") + (m.bids.some((b) => b.status === "open") ? ` <span class="n">${m.bids.filter((b) => b.status === "open").length}</span>` : ""), html: bidsHtml },
    { k: "loans", label: t("tab-mk-loans") + (loansIn.length + m.loans_out.length ? ` <span class="n">${loansIn.length + m.loans_out.length}</span>` : ""), html: loansHtml },
    { k: "free", label: t("tab-mk-free"), html: freeHtml },
    { k: "log", label: t("tab-mk-log"), html: logHtml },
    ...(fin ? [{ k: "fin", label: t("tab-mk-fin"), html: finHtml, after: bindFin }] : []),
  ];
  openModal(glowHtml(mine) + pageHead(t("mk-title"), esc(teamName(mine)), `${windowText(m.window)} · ${windowWhen(m.window)}${moneyLine(m)}`), true, view, nav);
}
// 球员页「合同」: 身价、合同、解约金; 别人的人出价 (还价、按解约金买)、租借 / 自由身签下 / 你的人续约 (定解约金)、挂牌、解约 (R-44)
function playerContractHtml(p) {
  const q = p.market;
  if (!q) return `<section class="panel"><div class="empty">${t("no-career")}</div></section>`;
  if (q.chat) return chatContractHtml(p);       // 你的人 (租来的除外): 和他聊 (R-147)
  const mine = state.career.user_team;
  const kv = (k, v) => `<div class="kv2"><span>${k}</span><b>${v}</b></div>`;
  const ln = q.loan;
  const loanWhen = (l) => (l && l.end_label ? tf("pc-loan-end-" + l.end_label.w, { s: esc(l.end_label.s) }) : "");
  const info = `<div class="kvgrid one">${kv(t("pc-club"), q.free ? t("mk-free-agent") : `${emblem(q.team, "sm")} ${esc(teamName(q.team))}`)}
    ${kv(t("pc-value"), money(q.value))}${q.contract ? kv(t("pc-wage"), money(q.contract[1])) : ""}
    ${q.contract ? kv(t("pc-contract"), `${esc(q.end_label || "")} · <span class="muted">${q.years_left > 0 ? tf("pc-left", { n: q.years_left }) : t("pc-expiring")}</span>`) : ""}
    ${q.clause != null ? kv(t("pc-clause"), money(q.clause)) : ""}
    ${ln ? kv(t("pc-loan-title"), tf("pc-on-loan", { a: clubName(ln.from), b: clubName(ln.to), w: loanWhen(ln), s: pctOf(ln.split) })) : ""}
    ${q.listed ? kv(t("pc-list-title"), t("pc-list-" + q.listed.mode)) : ""}</div>`;
  const years = (d) => segHtml("mk-years", [1, 2, 3, 4, 5].map((n) => [n, String(n)]), d, t("pc-years"));
  // 新合同的解约金倍数: 一改他要的工资跟着变 (document 上的 change 监听)
  const bq = q.beta;
  const wageAt = (base, beta) => (base * (1 + bq.k * Math.max(0, beta - 2))).toFixed(2);
  const betaSel = (base) => segHtml("mk-beta", [1.5, 2, 2.5, 3, 3.5].map((b) => [b, b + "×"]), bq.default, t("pc-beta"), `data-base="${base}" data-k="${bq.k}"`);
  let form;
  if (q.mine) {
    const loanedIn = ln && ln.to === mine;
    const listSel = segHtml("mk-list", ["", "discount", "par", "premium", "loan"].map((mode) => [mode, t(mode ? "pc-list-" + mode : "pc-list-none")]),
      q.listed ? q.listed.mode : "");
    form = loanedIn
      ? `<h2 class="panel-head">${t("pc-loan-title")}</h2><p class="muted">${tf("pc-on-loan", { a: clubName(ln.from), b: clubName(ln.to), w: loanWhen(ln), s: pctOf(ln.split) })}</p>
        ${ln.buy && !ln.must ? `<div class="mk-form"><button class="pill primary" data-act="mk-loanbuy" data-pid="${p.pid}">${tf("pc-go-loanbuy", { x: money(ln.buy) })}</button></div>` : ""}`
      : `<h2 class="panel-head">${t("pc-renew-title")}</h2>${q.renew_refuse ? `<p class="hero-note buff">${t("pc-renew-refuse")}</p>` : ""}<p class="muted">${tf("pc-renew-ask", { w: money(Number(wageAt(q.renew_wage, bq.default))) })} ${t("pc-beta-note")}</p>
      <div class="mk-form"><label>${t("pc-offer-wage")} <input id="mk-wage" type="number" step="0.01" min="0" data-pad-step="0.1" value="${wageAt(q.renew_wage, bq.default)}"></label>${years(3)}${betaSel(q.renew_wage)}
        <button class="pill primary" data-act="mk-renew" data-pid="${p.pid}">${t("pc-go-renew")}</button></div>
      <h2 class="panel-head sub-head">${t("pc-list-title")}</h2><p class="muted">${t("pc-list-note")}</p>
      <div class="mk-form">${listSel}<button class="pill" data-act="mk-list" data-pid="${p.pid}">${t("pc-go-list")}</button></div>
      <h2 class="panel-head sub-head">${t("pc-release")}</h2><p class="muted">${t("pc-release-note")}</p>
      <div class="mk-form"><button class="pill danger" data-act="mk-release" data-pid="${p.pid}" data-who="${pname(p)}"
        data-cost="${q.contract ? (0.5 * q.contract[1] * (q.years_left + 1)).toFixed(2) : 0}">${t("pc-release")}</button></div>`;
  } else {
    const status = q.walked ? `<p class="hero-note buff">${tf("pc-walked", { d: q.walked_label ? esc(fmtDate(q.walked_label, false)) : t("pc-walked-soon") })}</p>`
      : q.talking && q.swap_value ? `<p class="hero-note">${tf("pc-talking-swap", { f: `<b>${money(q.fee)}</b>`, v: money(q.swap_value),
        c: money(Math.max(0, q.fee - q.swap_value)), m: t("mk-mood-" + q.mood) })}</p>`
      : q.talking ? `<p class="hero-note">${tf("pc-talking", { f: `<b>${money(q.fee)}</b>`, m: t("mk-mood-" + q.mood) })}</p>` : "";
    const picked = new Set(q.swap || []);
    const swap = q.swap_opts && q.swap_opts.length ? `<h2 class="panel-head sub-head">${t("pc-swap-title")}</h2>
      <p class="muted">${tf("pc-swap-note", { n: q.swap_max })}</p>
      <div class="mk-swaps" data-nav-group="swap">${q.swap_opts.slice(0, 24).map((x) => `<label class="mk-swap-row${x.willing ? "" : " bench"}">
        <input type="checkbox" class="mk-swap" value="${x.pid}" data-v="${x.value}" data-no="${x.willing ? 0 : 1}"${picked.has(x.pid) ? " checked" : ""}${x.willing ? "" : " disabled"}>
        ${face(x.pid, mine)}<span class="grow">${pname(x.p)} <span class="muted">${esc(posL(x.p.position))}</span></span>
        <b class="num">${x.willing ? money(x.value) : t("pc-swap-no")}</b></label>`).join("")}</div>
      <p class="muted" id="mk-swap-sum" data-max="${q.swap_max}"></p>` : "";
    const clause = !q.free && q.clause != null ? `<p class="muted">${t("pc-clause-note")}</p>
      <div class="mk-form"><button class="pill" data-act="mk-buy" data-pid="${p.pid}" data-fee="${q.clause}" ${q.window ? "" : "disabled"}>${tf("pc-go-clause", { x: money(q.clause) })}</button></div>` : "";
    const loan = q.loanable ? `<h2 class="panel-head sub-head">${t("pc-loan-title")}</h2>
      <p class="muted">${tf("pc-loan-note", { f: money(q.loan_fee), h: money(q.loan_half_fee) })}</p>
      <div class="mk-form">${segHtml("mk-loan-half", [["0", t("pc-loan-full")], ["1", t("pc-loan-half")]], "0")}
        ${segHtml("mk-loan-buy", [["", t("pc-loan-buy-none")], ["option", tf("pc-loan-buy-option", { x: money(q.loan_option) })],
          ["must", tf("pc-loan-buy-must", { x: money(q.loan_must) })]], "")}
        <button class="pill" data-act="mk-loan" data-pid="${p.pid}" ${q.window ? "" : "disabled"}>${t("pc-go-loan")}</button></div>` : "";
    form = `<h2 class="panel-head">${t(q.free ? "pc-sign-title" : "pc-bid-title")}</h2>
      <p class="muted">${tf("pc-ask", { f: money(q.fee), w: money(Number(wageAt(q.wage, bq.default))) })}</p>${status}
      ${q.window ? "" : `<p class="hero-note buff">${t("pc-window-closed")}</p>`}${q.willing ? "" : `<p class="hero-note buff">${t("pc-unwilling")}</p>`}
      <div class="mk-form">${q.free ? "" : `<label>${t("pc-fee")} <input id="mk-fee" type="number" step="0.1" min="0" data-pad-step="1" value="${q.fee}"></label>`}
        <label>${t("pc-offer-wage")} <input id="mk-wage" type="number" step="0.01" min="0" data-pad-step="0.1" value="${wageAt(q.wage, bq.default)}"></label>${years(3)}${betaSel(q.wage)}
        <button class="pill primary" data-act="mk-buy" data-pid="${p.pid}" ${q.window ? "" : "disabled"}>${t(q.free ? "pc-go-sign" : "pc-go-bid")}</button></div>
      ${swap}${clause}${loan}
      <p class="muted">${tf("mk-money-short", { c: money(q.cash), w: money(q.wage_bill), b: money(q.wage_budget) })}</p>`;
  }
  return `<div class="cols contract-cols" data-nav-sides>${fillPanel(info, `<h2 class="panel-head">${t("tab-contract")}</h2>`)}
    ${fillPanel(form + `<p class="mk-msg" id="mk-msg" role="status"></p>`)}</div>`;
}
// ------------------------------------------------------------ 合同页 = 和你的人聊天 (R-147)
// 左边: 他的球员卡、心情、他为什么想走 (心情最近几场的来源)、合同几项; 右边: Telegram 那样的聊天 (他在左、你在右),
// 输入栏的位置是一排快捷回复 (续约 / 承诺出场 / 挂牌 / 不放人 / 解约), 选一个在上面调条件, 发送 = 你的一条消息, 他回你。
const CT_WHY = ["time", "result", "perf", "wage", "listed", "leader", "circle", "promise"];
const CT_SAID = new Set(["counter", "walked", "unhappy", "wage_budget", "promised", "number_same"]);   // 这些结果聊天里有他的回话, 不再弹提示
let ctMode = { pid: null, mode: "renew" };
const ctMoodWord = (m) => t(m >= 65 ? "ct-mood-high" : m >= 50 ? "ct-mood-ok" : m >= 40 ? "ct-mood-meh" : m >= 25 ? "ct-mood-low" : "ct-mood-out");
function ctText(m) {
  const a = { w: m.w != null ? money(m.w) : "", y: m.y ?? "", b: m.b ?? "", n: m.n ?? "", pay: m.pay != null ? money(m.pay) : "",
    mode: m.mode ? t("pc-list-" + m.mode) : "", o: (lang === "zh" ? m.ocn || m.o : m.o || m.ocn) || "" };
  const k = `ct-${m.by}-${m.k}`;
  return STRINGS[k] ? esc(tf(k, a)) : esc(m.k);
}
// 分隔条: 赛季 + 日子 (真实日历) / 第几轮
const ctDay = (m) => `${esc(m.season || "")}${m.date ? ` · ${esc(fmtDate(m.date))}` : m.round ? ` · ${esc(tf("round-tag", { n: m.round }))}` : ""}`;
function chatContractHtml(p) {
  const q = p.market, ch = q.chat, mine = state.career.user_team;
  if (ctMode.pid !== p.pid) ctMode = { pid: p.pid, mode: "renew" };
  const name = cardDisplayName(p);
  // 左栏
  const mood = ch.mood;
  const why = Object.entries(ch.why || {}).filter(([k]) => CT_WHY.includes(k));
  const bad = why.filter(([, v]) => v <= -0.3).sort((a, b) => a[1] - b[1]);
  const good = why.filter(([, v]) => v >= 0.3).sort((a, b) => b[1] - a[1]);
  const top = Math.max(1, ...why.map(([, v]) => Math.abs(v)));
  const whyRow = ([k, v]) => `<div class="ct-why ${v < 0 ? "neg" : "pos"}"><span>${esc(t(`ct-why-${k}-${v < 0 ? "neg" : "pos"}`))}</span>
    <i style="--w:${Math.round((Math.abs(v) / top) * 100)}%"></i></div>`;
  const tags = [ch.req ? `<span class="fit-tag inj">${t("ct-st-req")}</span>` : "", ch.sulk ? `<span class="fit-tag inj">${t("ct-st-sulk")}</span>` : "",
    ch.promise ? `<span class="fit-tag up">${esc(tf("ct-st-promise", { p: ch.promise.p, need: ch.promise.need, n: ch.promise.n, g: ch.promise.games }))}</span>` : "",
    q.years_left === 0 ? `<span class="fit-tag ban">${t("mk-c-expiring")}</span>` : "",
    ch.bench >= 2 ? `<span class="fit-tag">${esc(tf("ct-st-bench", { n: ch.bench }))}</span>` : "",
    q.listed ? `<span class="tag">${esc(t("pc-list-" + q.listed.mode))}</span>` : ""].join("");
  const side = `<div class="ct-card">${boardCard({ pid: p.pid, name, roman: name, team: mine }, { live: "always", open: false })}</div>
    ${mood != null ? `<div class="ct-mood"><div class="ct-mood-head"><span>${t("ct-mood")}</span><b class="n">${Math.round(mood)}</b><span class="muted">${ctMoodWord(mood)}</span></div>
      <div class="ct-meter"><i style="--w:${Math.round(mood)}%" class="${mood < 25 ? "out" : mood < 40 ? "low" : mood < 65 ? "" : "high"}"></i></div></div>` : ""}
    ${tags ? `<div class="ct-tags">${tags}</div>` : ""}
    ${mood != null ? `<h3 class="panel-head sub-head">${t(bad.length || ch.req ? "ct-why-leave" : "ct-why-now")}</h3>
      ${bad.length ? bad.map(whyRow).join("") : `<p class="muted">${t(why.length ? "ct-why-none" : "ct-why-later")}</p>`}
      ${good.length ? `<h3 class="panel-head sub-head">${t("ct-why-good")}</h3>${good.map(whyRow).join("")}` : ""}` : ""}`;
  // 置顶条 (Telegram 的置顶消息): 现在的合同, 谈的时候一直看得见 (原来在左栏最底下, 要滚才看到)
  const pinKv = (k, v, cls = "") => `<span class="ct-pin-kv${cls}"><span>${k}</span><b>${v}</b></span>`;
  const pin = `<div class="ct-pin"><span class="ct-pin-title">${t("ct-pin")}</span><div class="ct-pin-row">${q.contract
    ? pinKv(t("pc-wage"), money(q.contract[1]))
      + pinKv(t("pc-contract"), `${esc(q.end_label || "")} <span class="muted">${q.years_left > 0 ? tf("pc-left", { n: q.years_left }) : t("pc-expiring")}</span>`, q.years_left > 0 ? "" : " warn")
    : pinKv("", t("ct-pin-none"))}${q.clause != null ? pinKv(t("pc-clause"), money(q.clause)) : ""}${pinKv(t("pc-value"), money(q.value))}</div></div>`;
  // 消息: 赛季 / 日子变了插一条分隔
  let last = "";
  const rows = [];
  for (const m of ch.msgs) {
    const day = ctDay(m);
    if (day !== last) rows.push(`<div class="ct-day"><span>${day}</span></div>`);
    last = day;
    rows.push(m.by === "sys" ? `<div class="ct-sys">${ctText(m)}</div>` : `<div class="ct-msg ${m.by === "me" ? "me" : "him"}"><div class="ct-bubble">${ctText(m)}</div></div>`);
  }
  if (ch.opener) {
    rows.push(`<div class="ct-day"><span>${esc(ch.season)} · ${t("ct-today")}</span></div>`);
    rows.push(`<div class="ct-msg him"><div class="ct-bubble">${esc(t("ct-op-" + ch.opener))}</div></div>`);
  }
  const status = ch.sulk ? t("ct-st-sulk") : ch.req ? t("ct-st-req") : mood != null ? `${t("ct-mood")} ${Math.round(mood)} · ${ctMoodWord(mood)}` : "";
  const chat = `<section class="panel fill ct-chat">
    <header class="ct-head"><img class="face" src="${img("face", p.pid)}" ${faceErr(mine)} alt=""><div class="grow"><b>${esc(name)}</b><div class="muted">${esc(status)}</div></div></header>
    ${pin}
    ${scroller(`<div class="ct-msgs">${rows.join("")}</div>`, "ct-scroll")}
    <div class="ct-compose" data-pid="${p.pid}">${ctComposeHtml(p)}</div></section>`;
  return `<div class="cols ct-cols" data-nav-sides>${fillPanel(side, "", "ct-side")}${chat}</div>`;
}
// 输入栏: 上面是选中那项的条件, 下面一排快捷回复
function ctComposeHtml(p) {
  const q = p.market, ch = q.chat, mode = ctMode.mode, bq = q.beta;
  const wageAt = (base, beta) => (base * (1 + bq.k * Math.max(0, beta - 2))).toFixed(2);
  const send = (act, label, extra = "", cls = "primary") => `<button class="pill ${cls} ct-send" data-act="${act}" data-pid="${p.pid}"${extra}>${label}</button>`;
  const note = (k, a) => `<p class="muted ct-note">${esc(tf(k, a || {}))}</p>`;
  let form = "", go = "";
  if (mode === "renew") {
    form = ch.req ? note("ct-no-renew-req") : ch.talk && ch.talk.walked ? note("ct-no-renew-walked")
      : `${note("ct-renew-ask", { w: money(Number(wageAt(q.renew_wage, bq.default))) })}
        <div class="mk-form"><label>${t("pc-offer-wage")} <input id="mk-wage" type="number" step="0.01" min="0" data-pad-step="0.1" value="${wageAt(q.renew_wage, bq.default)}"></label>
        ${segHtml("mk-years", [1, 2, 3, 4, 5].map((n) => [n, String(n)]), 3, t("pc-years"))}
        ${segHtml("mk-beta", [1.5, 2, 2.5, 3, 3.5].map((b) => [b, b + "×"]), bq.default, t("pc-beta"), `data-base="${q.renew_wage}" data-k="${bq.k}"`)}</div>`;
    if (!ch.req && !(ch.talk && ch.talk.walked)) go = send("mk-renew", t("ct-send"));
  } else if (mode === "promise") {
    form = ch.mood == null ? note("ct-why-later") : ch.promised ? note("ct-no-promise") : note("ct-promise-note");
    if (ch.mood != null && !ch.promised) go = send("ct-promise", t("ct-send"));
  } else if (mode === "list") {
    form = `${note("pc-list-note")}<div class="mk-form">${segHtml("mk-list", ["", "discount", "par", "premium", "loan"].map((m) => [m, t(m ? "pc-list-" + m : "pc-list-none")]),
      q.listed ? q.listed.mode : "")}</div>`;
    go = send("mk-list", t("ct-send"));
  } else if (mode === "refuse") {
    form = note("ct-refuse-note");
    go = send("ct-refuse", t("ct-send"));
  } else if (mode === "number") {             // 换球衣号码 (R-154): 那个号有队友穿就两人对换
    const cur = p.shirt_number;
    form = `${note("ct-number-note", { n: cur ?? "–" })}<div class="mk-form"><label>${t("ct-number")} <input id="ct-num" type="number" min="1" max="99" step="1" data-pad-step="1" value="${cur ?? ""}"></label></div>`;
    go = send("ct-number", t("ct-send"));
  } else if (mode === "release") {
    const cost = q.contract ? (0.5 * q.contract[1] * (q.years_left + 1)).toFixed(2) : 0;
    form = note("ct-release-note", { x: money(Number(cost)) });
    go = send("mk-release", t("pc-release"), ` data-who="${pname(p)}" data-cost="${cost}"`, "danger");
  }
  const modes = ["renew", "promise", "list", "number", ...(ch.req && !ch.sulk ? ["refuse"] : []), "release"];
  // 进这一页焦点落在选中的那个快捷回复上 (以前落到左栏)
  return `<div class="ct-form">${form}</div>
    <div class="ct-bar"><div class="ct-quick" role="radiogroup">${modes.map((m) => `<button type="button" class="ct-q${m === mode ? " on" : ""}" role="radio" aria-checked="${m === mode}" data-ct="${m}"${m === mode ? " data-nav-default" : ""}>${t("ct-q-" + m)}</button>`).join("")}</div>${go}</div>`;
}
// 快捷回复: 换上面的条件 (不发请求)
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-ct]");
  const box = b && b.closest(".ct-compose");
  if (!box || !currentView) return;
  ctMode = { pid: Number(box.dataset.pid), mode: b.dataset.ct };
  const p = currentView.player;
  if (!p) return;
  box.innerHTML = ctComposeHtml(p);
  UI.prepScrollers(box);
  const again = box.querySelector(`[data-ct="${CSS.escape(b.dataset.ct)}"]`);
  if (again && UI.mode !== "pointer") UI.focus(again, true);
  UI.sound("move");
});
// 聊天的发送: 结果聊天里有他的回话 (还价、谈崩…), 原地重画就看到; 别的失败 (没钱解约) 才弹提示
async function ctAct(path, body) {
  if (busy) return;
  busy = true;
  try {
    const r = await api(path, body);
    if (r.state) {
      state = r.state;
      render();
    }
    if (currentView) currentView.reopen("replace");
    if (r.result && !r.result.ok && !CT_SAID.has(r.result.why)) toast(mkWhy(r.result));
  } catch (e) {
    toast(e.message);
  } finally {
    busy = false;
  }
}
// 进来 / 重画: 聊天滚到最新那条 (重画时的滚动位置恢复在 after 之后, 下一帧再滚)
function ctAfter(pane) {
  const sc = pane.querySelector(".ct-scroll");
  if (!sc) return;
  const end = () => { sc.scrollTop = sc.scrollHeight; };
  end();
  requestAnimationFrame(end);
}
const mkWhy = (r) => (r.why === "counter" && r.swap_value
  ? tf("mkw-counter-swap", { x: money(r.ask), v: money(r.swap_value), c: money(r.cash_ask), m: r.mood ? t("mk-mood-" + r.mood) : "" })
  : tf("mkw-" + r.why, { x: money(r.ask ?? r.fee), n: 2, m: r.mood ? t("mk-mood-" + r.mood) : "" }));
const mkSwaps = () => [...document.querySelectorAll(".mk-swap:checked")].map((x) => Number(x.value));
// 分段选择 (R-57): 代替 <select> —— 一排胶囊, 手柄左右走、A 选 (下拉框手柄选不了)。值在容器的 data-value 上, segVal 读;
// 选了在容器上发一个 change (和 select 一样, 解约金倍数改了工资跟着变靠它)
function segHtml(id, opts, value, cap = "", attrs = "") {
  return `<span class="seg-field">${cap ? `<span class="seg-cap">${esc(cap)}</span>` : ""}<span class="seg" id="${id}" role="radiogroup" data-value="${esc(String(value))}"${attrs ? " " + attrs : ""}>${
    opts.map(([v, label]) => `<button type="button" role="radio" aria-checked="${String(v) === String(value)}" data-seg-v="${esc(String(v))}">${esc(label)}</button>`).join("")}</span></span>`;
}
const segVal = (id) => { const el = $("#" + id); return el ? el.dataset.value : undefined; };
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-seg-v]");
  if (!b) return;
  const box = b.closest(".seg");
  box.dataset.value = b.dataset.segV;
  box.querySelectorAll("[data-seg-v]").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
  box.dispatchEvent(new Event("change", { bubbles: true }));
});
// 搭人抵价 (R-47): 勾了谁、现金多少, 合计跟着变; 勾满了其余的变灰
function mkSwapSum() {
  const box = $("#mk-swap-sum");
  if (!box) return;
  const on = [...document.querySelectorAll(".mk-swap")];
  const v = on.filter((x) => x.checked).reduce((a, x) => a + Number(x.dataset.v), 0);
  const cash = Number(($("#mk-fee") || {}).value || 0);
  const full = on.filter((x) => x.checked).length >= Number(box.dataset.max);
  on.forEach((x) => { x.disabled = x.dataset.no === "1" || (!x.checked && full); });
  box.textContent = tf("pc-swap-sum", { v: money(v), c: money(cash), t: money(v + cash) });
}
// 换阵型: 槽位标签换一套 (R-65), 11 个人按熟悉度重新对号入座 (R-68, tacRemap)
document.addEventListener("change", (e) => {
  const box = e.target;
  if (!box || box.id !== "tac-formation" || !tacPage) return;
  const P = tacPage;
  P.formation = box.dataset.value;
  P.xi = tacRemap(P.xi, tacCodes(P), new Map(P.tr.squad.map((p) => [p.pid, p])));
  P.sel = null;
  openTactics("replace", true);
});
document.addEventListener("change", (e) => { if (e.target && (e.target.classList.contains("mk-swap") || e.target.id === "mk-fee")) mkSwapSum(); });
document.addEventListener("input", (e) => { if (e.target && e.target.id === "mk-fee") mkSwapSum(); });
const mkBeta = () => Number(segVal("mk-beta") || 0) || null;
// 解约金倍数一改, 他要的工资跟着变 (R-44): 基准 × (1 + k × (β − 2)), β 不到 2 不打折
document.addEventListener("change", (e) => {
  const sel = e.target;
  if (!sel || sel.id !== "mk-beta") return;
  const w = $("#mk-wage");
  if (w) w.value = (Number(sel.dataset.base) * (1 + Number(sel.dataset.k) * Math.max(0, Number(sel.dataset.value) - 2))).toFixed(2);
});
async function mkAct(path, body, okText) {
  if (busy) return;
  busy = true;
  try {
    const r = await api(path, body);
    const msg = $("#mk-msg");
    if (r.result && r.result.ok) {
      state = r.state;
      render();
      toast(okText(r.result), 3000, true);
      if (currentView) currentView.reopen("replace");
    } else if (r.result && (r.result.why === "counter" || r.result.why === "walked")) {
      // 还价、谈崩 (R-44): 不是出错 —— 页面按新的报价 / 冷却重画, 对方怎么回的弹出来
      state = r.state;
      render();
      toast(mkWhy(r.result), 5000);
      if (currentView) currentView.reopen("replace");
    } else if (msg) {
      msg.textContent = "";
      msg.innerHTML = mkWhy(r.result || {});
    } else {
      toast(mkWhy(r.result || {}));
    }
  } catch (e) {
    toast(e.message);
  } finally {
    busy = false;
  }
}

// ------------------------------------------------------------ 球员的一生 (R-24): 新闻、身份标签
const posName = (x) => esc(posL(x));
function newsText(x) {
  const who = x.p ? `<b>${pname(x.p)}</b>` : "";
  switch (x.k) {
    case "farewell": return tf("nw-farewell", { p: who, a: x.age ?? "-" });
    case "retired": return tf("nw-retired", { p: who, a: x.age ?? "-" });
    case "left": return tf("nw-left", { p: who, a: x.age ?? "-" });
    case "youth": return tf("nw-youth", { p: who, a: x.age ?? (x.p && x.p.age), pos: posName(x.pos), o: x.out_p ? pname(x.out_p) : "" });
    case "signing": return tf("nw-signing", { p: who, a: x.age ?? (x.p && x.p.age), pos: posName(x.pos), o: x.out_p ? pname(x.out_p) : "" });
    case "wonderkid": return tf("nw-wonderkid", { t: esc(teamName(x.team)), p: who, a: x.age ?? "-", pos: posName(x.pos) });
    // 转世 (R-42): 他本人回到青训; 老存档 (R-33) 的是一个新人「X 的转世」, 带 of_p
    case "reborn": if (!x.of_p && x.from === x.team) return tf("nw-reborn-home", { p: who, pos: posName(x.pos) });
      if (!x.of_p) return tf("nw-reborn-back", { p: who, t: esc(teamName(x.team)), a: x.age ?? 16, pos: posName(x.pos) });
      return tf("nw-reborn", { o: x.of_p ? `<b>${pname(x.of_p)}</b>` : "?", p: who, t: esc(teamName(x.team)),
      a: x.p ? x.p.age : "-", pos: posName(x.p && x.p.position) });
    case "grow_role": return tf("nw-grow_role", { p: who, r: t("role-" + x.role) });
    case "grow_break": return tf("nw-grow_break", { p: who, v: x.perf });
    case "grow_skill": return tf("nw-grow_skill", { p: who, k: skillName(x) });
    case "grow_pos": return tf("nw-grow_pos", { p: who, k: skillName(x) });
    case "grow_ab": return tf("nw-grow_ab", { p: who, k: skillName(x) });
    case "academy": return tf("nw-academy", { n: x.n });
    case "mood_request": case "mood_settled": case "mood_kept": case "mood_broke": return tf("nw-" + x.k, { p: who });
    case "pre_tour": return tf("nw-pre_tour", { p: who, c: Math.round(x.cond) });
    case "pre_inj": return tf("nw-pre_inj", { p: who, k: t("inj-" + x.type), n: x.days });
    case "mood_sulk": return tf("nw-mood_sulk-" + (x.why || "ignored"), { p: who, t: x.buyer != null ? esc(teamName(x.buyer)) : "" });
    case "transfer": return x.kind === "free" ? tf("mk-log-free", { p: who, b: clubName(x.team) })
      : x.kind === "clause" ? tf("nw-transfer-clause", { p: who, a: clubName(x.from), b: clubName(x.team), f: money(x.fee) })
      : x.kind === "swap" ? tf("mk-log-swap", { p: who, a: clubName(x.from), b: clubName(x.team), f: money(x.fee) })
      : x.wk ? tf("nw-transfer-wk", { p: who, a: clubName(x.from), b: clubName(x.team), f: money(x.fee), n: x.age ?? "-" })
      : tf("nw-transfer", { p: who, a: clubName(x.from), b: clubName(x.team), f: money(x.fee) });
    case "bid": return x.loan ? tf("nw-bid-loan", { t: esc(teamName(x.team)), p: who })
      : tf(x.wk ? "nw-bid-wk" : x.swap_p ? "nw-bid-swap" : "nw-bid", { t: esc(teamName(x.team)), f: money(x.fee), p: who, s: x.swap_p ? pname(x.swap_p) : "" });
    case "loan": return tf("nw-loan", { p: who, a: clubName(x.from), b: clubName(x.team), f: money(x.fee) });
    case "loan_back": return tf("nw-loan_back", { p: who, b: clubName(x.team) });
    case "expired": return tf("nw-expired", { p: who });
    case "warn_expire": return tf("nw-warn_expire", { p: who });
    case "warn_loan": return tf("nw-warn_loan", { p: who, a: clubName(x.from), b: clubName(x.team) });
    case "warn_clause": return tf("nw-warn_clause", { p: who, f: money(x.fee) });
    case "bid_missed": return tf("nw-bid_missed", { t: esc(teamName(x.team)), f: money(x.fee), p: who });
    case "board_check": case "board_warn": return tf("nw-" + x.k, { p: x.pos, t: x.target, c: Math.round(x.conf) });
    case "ultimatum": return tf("nw-ultimatum", { c: Math.round(x.conf) });
    case "verdict": return tf("nw-verdict", { p: x.position, t: x.target, r: t(x.met ? "nw-verdict-met" : "nw-verdict-miss"), c: Math.round(x.conf) });
    case "sacked": if (x.mid) return tf("nw-sacked-mid", { t: esc(teamName(x.team)), p: x.pos, g: x.target });
    // falls through
    case "offer": case "hired": return tf("nw-" + x.k, { t: esc(teamName(x.team)) });
    case "award": return x.n ? tf("nw-award-n", { p: who, a: esc(awardLabel(x, isWorld())), n: x.n }) : tf("nw-award", { p: who, a: esc(awardLabel(x, isWorld())) });
    case "hof": return tf("nw-hof", { p: who, n: fmtScore(x.pts) });
    case "invincible":
      return tf("nw-invincible", { t: `<b>${esc(teamName(x.team))}</b>`, l: esc(x.league != null ? leagueName(x.league) : state.career.league_name || ""),
        w: x.won, d: x.drawn, gf: x.gf, ga: x.ga });
    case "upset": {   // 比分按赢的一方在前写
      const s = x.team === x.home ? `${x.hg}-${x.ag}` : `${x.ag}-${x.hg}`;
      return tf("nw-upset", { c: esc(compName(x.comp)), w: `<b>${esc(teamName(x.team))}</b>`, l: esc(teamName(x.lose)), s, p: pctOf(x.prob) });
    }
    case "coach_badge": case "staff_in": return tf("nw-" + x.k, { p: who });
    case "nt_offer": case "nt_hired": case "nt_left": return tf("nw-" + x.k, { t: `<b>${esc(teamName(x.team))}</b>` });
    case "coach_hired": return tf("nw-coach_hired", { p: who, t: esc(teamName(x.team)) });
    case "coach_after_you": return tf("nw-coach_after_you", { c: `<b>${esc(x.coach ? (lang === "zh" ? x.coach.name : x.coach.roman || x.coach.name) : "?")}</b>`, t: esc(teamName(x.team)) });
    case "milestone": return tf("nw-milestone", { p: who, m: esc(msText(x)) });   // R-162
    case "board_shield": return tf("nw-board_shield", { s: esc(seasonAt(x.to)) });   // R-165
    default: return esc(x.k);
  }
}
const NEWS_TAG = { farewell: ["nt-farewell", "ban"], retired: ["nt-retired", "inj"], left: ["nt-left", "inj"], youth: ["nt-youth", "up"],
  signing: ["nt-signing", "up"], wonderkid: ["nt-wonderkid", "learn"], reborn: ["nt-reborn", "brk"], grow_role: ["ge-tag-up", "up"], grow_break: ["ge-tag-break", "brk"], grow_skill: ["ge-tag-skill", "learn"], grow_pos: ["tr-pos-title", "learn"], grow_ab: ["tr-ab-title", "learn"], academy: ["nt-youth", "up"],
  mood_request: ["nt-mood", "inj"], mood_sulk: ["nt-mood", "inj"], mood_settled: ["nt-mood", "up"], mood_kept: ["nt-mood", "up"], mood_broke: ["nt-mood", "inj"],
  transfer: ["nt-transfer", "up"], bid: ["nt-bid", "ban"], expired: ["nt-expired", "inj"],
  warn_expire: ["nt-warn", "ban"], warn_loan: ["nt-warn", "ban"], warn_clause: ["nt-warn", "ban"], bid_missed: ["nt-bid", ""],
  board_check: ["nt-board", ""], board_warn: ["nt-board", "ban"], ultimatum: ["nt-board", "inj"], verdict: ["nt-board", "up"], sacked: ["nt-sacked", "inj"], offer: ["nt-offer", "learn"],
  hired: ["nt-offer", "up"], award: ["nt-award", "hof"], hof: ["nt-hof", "hof"], coach_badge: ["nt-coach", "learn"], coach_hired: ["nt-coach", "learn"],
  coach_after_you: ["nt-coach", ""], staff_in: ["nt-coach", "up"], upset: ["nt-upset", "brk"], loan: ["nt-loan", "up"], loan_back: ["nt-loan", ""],
  nt_offer: ["nt-ntjob", "learn"], nt_hired: ["nt-ntjob", "up"], nt_left: ["nt-ntjob", ""], milestone: ["nt-milestone", "hof"], board_shield: ["nt-board", "hof"] };
const newsWhen = (x) => (x.date ? esc(fmtDate(x.date, false)) : x.round ? tf("round-tag", { n: x.round }) : "");
function newsRow(x, seen) {
  const [k, cls] = NEWS_TAG[x.k] || ["news-title", ""];
  const label = t(k);
  // 爆冷那条点了进战报 (data-fixture, 和赛程行一样)
  return `<div class="news-row${x.id > seen ? " unread" : ""}"${x.fid ? ` tabindex="0" role="button" data-fixture="${esc(x.fid)}"` : ""}>
    <span class="news-when">${x.id > seen ? `<span class="news-dot"></span><span class="sr-only">${t("unread")} · </span>` : ""}${newsWhen(x)}</span>${x.p ? face(x.p.pid, x.team) : `<span class="face-gap"></span>`}
    <div class="grow"><div class="teamline">${x.team ? emblem(x.team, "sm") + esc(teamName(x.team)) : ""}</div><div>${newsText(x)}</div></div>
    <span class="fit-tag ${cls}">${esc(label)}</span></div>`;
}
// 新闻页: 按赛季分组 (最新的在上); 打开就算都看过了。
// 只展开最近一季; 往季每季折成一行 (<details>), 点开才画。展开着的季也不一次画完 (一季几百条, 全画出来进页、返回、换页拍照片都慢):
// 先画 NEWS_FIRST 条, 剩下的趁浏览器空闲每次补 NEWS_CHUNK 条, 流式往下接 (newsStream)。
// 离开时 (leave) 记下每季画到看得见的第几条; 返回时先同步画够这么多 (滚动位置、焦点才对得上), 再接着流。
// fx.phone: 从手机「全部新闻」进来 (新页从手机长出来, 见 openModal)
const NEWS_FIRST = 40, NEWS_CHUNK = 25;
const newsIdle = window.requestIdleCallback || ((f) => setTimeout(() => f({ timeRemaining: () => 8, didTimeout: false }), 16));
const newsSecEl = (v, i) => v.root && v.root.querySelector(`.news-season-body[data-ns="${i}"]`);
function newsFill(v, i, upto) {
  const sec = v.secs[i], el = newsSecEl(v, i);
  const end = Math.min(upto, sec.items.length);
  if (!el || sec.done >= end) return;
  el.insertAdjacentHTML("beforeend", sec.items.slice(sec.done, end).map((x) => newsRow(x, v.seen)).join(""));
  sec.done = end;
}
// 一季开始显示: 先同步画 n 条, 剩下的排进流里
function newsShow(v, i, n = NEWS_FIRST) {
  v.active.add(i);
  newsFill(v, i, Math.max(n, NEWS_FIRST));
  newsStream(v);
}
function newsStream(v) {
  if (v.streaming) return;
  v.streaming = true;
  const step = (dl) => {
    if (!currentView || currentView.news !== v || !v.root || !v.root.isConnected) { v.streaming = false; return; }   // 换页了: 停
    let more = false;
    for (const i of v.active) {
      const sec = v.secs[i];
      while (sec.done < sec.items.length && (dl.didTimeout || dl.timeRemaining() > 3)) {
        newsFill(v, i, sec.done + NEWS_CHUNK);
        if (dl.didTimeout) break;   // 等太久才轮到: 补一块就让出来
      }
      if (sec.done < sec.items.length) more = true;
    }
    if (more) newsIdle(step, { timeout: 250 });
    else v.streaming = false;
  };
  newsIdle(step, { timeout: 250 });
}
const newsSeasonOpen = (d) => {
  const v = currentView && currentView.news;
  if (v && v.root && v.root.contains(d)) newsShow(v, Number(d.dataset.ns));
};
// 点标题那一下就先画好头几条 (toggle 事件晚一拍才来, 等它的话会先闪一帧空的); toggle 兜底 (返回时 openModal 直接设 open 的)
document.addEventListener("click", (e) => {
  const sm = e.target.closest && e.target.closest("details.news-season > summary");
  if (sm && !sm.parentElement.open) newsSeasonOpen(sm.parentElement);
}, true);
document.addEventListener("toggle", (e) => {
  if (e.target.matches && e.target.matches("details.news-season") && e.target.open) newsSeasonOpen(e.target);
}, true);
async function openNews(nav = "push", fx = null) {
  const seq = ++openSeq;
  let n;
  try {
    n = await api("/api/news");
  } catch (e) {
    return toast(e.message);
  }
  if (seq !== openSeq) return;
  if (fx && fx.phone && !phoneOpen()) return;   // 等数据的时候手机被关了: 不打开
  delete $("#modal").dataset.player;
  const groups = [];
  for (const x of n.items) {
    const key = x.label || tf("season", { n: x.s });
    if (!groups.length || groups[groups.length - 1].key !== key) groups.push({ key, items: [] });
    groups[groups.length - 1].items.push(x);
  }
  const v = { secs: groups.map((g) => ({ items: g.items, done: 0 })), seen: n.seen, active: new Set(), root: null, streaming: false };
  const past = (g, i) => `<details class="news-season" data-ns="${i}"><summary class="panel-head sub-head">${esc(g.key)}
    <span class="muted">${tf("news-count", { n: g.items.length })}</span></summary><div class="news-season-body" data-ns="${i}"></div></details>`;
  const body = groups.length ? `<h2 class="panel-head sub-head">${esc(groups[0].key)}</h2><div class="news-season-body" data-ns="0"></div>`
      + groups.slice(1).map((g, i) => past(g, i + 1)).join("")
    : `<div class="empty">${t("news-none")}</div>`;
  const view = { label: () => t("news-title"), reopen: (x) => openNews(x), news: v };
  view.after = (main) => {
    v.root = main;
    const need = (view.ui && view.ui.newsNeed) || {};
    if (groups.length) newsShow(v, 0, need[0]);
    main.querySelectorAll("details.news-season[open]").forEach((d) => newsShow(v, Number(d.dataset.ns), need[d.dataset.ns]));
  };
  // 离开时: 每个展开着的季, 画到看得见的最后一条再多几条 (返回时先同步画这么多)
  view.leave = () => {
    const sc = v.root && v.root.querySelector(".scroller");
    if (!sc) return;
    const bottom = sc.getBoundingClientRect().bottom, need = {};
    for (const i of v.active) {
      const el = newsSecEl(v, i);
      if (!el) continue;
      let k = 0;
      for (const row of el.children) { if (row.getBoundingClientRect().top >= bottom) break; k += 1; }
      need[i] = k + 8;
    }
    view.ui = { ...(view.ui || {}), newsNeed: need };
  };
  openModal(glowHtml(state.career.user_team) + pageHead(t("news-title"), leagueKicker(), n.items.length ? t("news-hint") : "")
    + pageBody(fillPanel(body)), false, view, nav, fx);
  if (n.items.length && n.items[0].id > n.seen) {
    try {
      state = await api("/api/news/seen", { id: n.items[0].id });
      render();
    } catch (e) { /* 标已读失败不要紧 */ }
  }
}
// 球员页页头: 告别赛季 / 已经退役、离开 / 青训出身、外面签来
function lifeTags(p) {
  const out = [];
  if (p.leaving === "r") out.push(`<span class="fit-tag ban">${t("tag-farewell")}</span>`);
  if (p.gone) out.push(`<span class="fit-tag inj">${tf(p.gone.why === "l" ? "tag-left" : "tag-retired", { s: p.gone.label || tf("season", { n: p.gone.s }) })}</span>`);
  if (p.regen) out.push(`<span class="fit-tag up">${t(p.regen.kind === "youth" ? "tag-youth" : "tag-signing")}</span>`);
  // 转世 (R-42): 他本人回来的, 写哪季回到哪队、当初在哪退役
  const rb = p.reborn;
  if (rb) {
    const nm = (c) => (c ? esc(lang === "zh" ? c.zh : c.latin) : "?");
    out.push(`<span class="fit-tag brk">${tf("tag-reborn-back", { s: rb.label || tf("season", { n: rb.s }), t: nm(rb.team),
      w: rb.was.label || tf("season", { n: rb.was.s }), wt: nm(rb.was.team) })}</span>`);
  }
  // 转世 (R-33 老存档): 小妖写「X 的转世」, X 写「转世为 Y」, 点了去对方的球员页
  for (const [k, q] of [["tag-reborn-of", p.reborn_of], ["tag-reborn-as", p.reborn_as]]) {
    if (q) out.push(`<span class="fit-tag brk clickable" tabindex="0" role="button" data-pid="${q.pid}">${tf(k, { p: pname(q) })}</span>`);
  }
  const hn = p.honors;   // 荣誉 (R-27): 名人堂、传奇教练
  if (hn && hn.hof) out.push(`<span class="fit-tag hof">${t("hof-tag")}</span>`);
  if (hn && hn.coach && (hn.coach.status === "head" || hn.coach.status === "staff")) out.push(`<span class="fit-tag learn">${coachStatus(hn.coach)}</span>`);
  return out.join("");
}

// 战报「成长」: 你的队每个人涨了什么 (和谁同场翻倍); 两队谁升了身份、谁突破、谁练成了技能
function growEventsHtml(list) {
  if (!list || !list.length) return "";
  const mine = state.career.user_team;
  const line = (x, tag, text) => `<div class="fit-ev">${emblem(x.team, "sm")}${tag}<span>${text}</span></div>`;
  const tag = (k, cls) => `<span class="fit-tag ${cls}">${t(k)}</span>`;
  const lines = [];
  for (const x of [...list].sort((a, b) => (b.team === mine) - (a.team === mine))) {
    const who = `<b>${pname(x)}</b>`;
    if (x.k === "pt" && x.team === mine) {
      lines.push(line(x, tag("ge-tag-up", "up"), tf("ge-pt", { p: who, k: gainText(x.gain) }) + (x.aura_p ? tf("ge-aura", { m: pname(x.aura_p) }) : "")));
    } else if (x.k === "role") {
      lines.push(line(x, roleTag(x.role), tf("ge-role", { p: who, r: t("role-" + x.role) })));
    } else if (x.k === "break") {
      lines.push(line(x, tag("ge-tag-break", "brk"), tf("ge-break", { p: who, v: x.perf })));
    } else if (x.k === "skill") {
      lines.push(line(x, tag("ge-tag-skill", "learn"), tf("ge-skill", { p: who, k: skillName(x) }) + (x.mentor_p ? tf("ge-skill-m", { m: pname(x.mentor_p) }) : "")));
    } else if (x.k === "pos") {
      lines.push(line(x, tag("tr-pos-title", "learn"), tf("nw-grow_pos", { p: who, k: skillName(x) })));
    } else if (x.k === "ab") {
      lines.push(line(x, tag("tr-ab-title", "learn"), tf("ge-ab", { p: who, k: skillName(x), v: x.to != null ? tf("ge-ab-to", { v: x.to }) : "" })));
    }
  }
  return lines.length ? `<h2 class="panel-head sub-head">${t("gr-title")}</h2><div class="fit-evs">${lines.join("")}</div>` : "";
}

// 成长记录的一条
function histText(x) {
  const who = x.name ? `<b>${pname(x)}</b>` : "";
  if (x.k === "mentor") return x.n === 1 ? tf("gh-mentor1", { p: who }) : tf("gh-mentor", { p: who, n: x.n });
  if (x.k === "role") return tf("gh-role", { r: roleTag(x.role) });
  if (x.k === "break") return tf("gh-break", { v: x.perf });
  if (x.k === "skill") return tf("gh-skill", { k: `<b>${skillName(x)}</b>` });
  if (x.k === "pos") return tf("nw-grow_pos", { p: "", k: `<b>${skillName(x)}</b>` });
  if (x.k === "ab") return tf("gh-ab", { k: `<b>${skillName(x)}</b>`, n: x.n });
  if (x.k === "decline") return tf("gh-decline", { k: gainText(x.keys, "-") });
  if (x.k === "season") return tf("gh-season", { n: x.points }) + (x.d ? ` <span class="muted">${gainText(countsToKeys(x.d))}</span>` : "");
  return esc(x.k);
}

// 球员页「成长」: 左边身份、总评、潜力、经验和年龄阶段; 中间能力变化和技能 (你的人还有训练); 右边师从和成长记录
function playerGrowthHtml(p) {
  const g = p.growth;
  if (!g) return `<section class="panel"><div class="empty">${t("no-career")}</div></section>`;
  const next = g.next_role
    ? `${gbar(g.rep, g.next_rep)}<div class="muted">${tf("gr-next-role", { r: t("role-" + g.next_role), rep: g.next_rep, o: g.next_ovr })}${g.next_age ? tf("gr-next-age", { a: g.next_age }) : ""}</div>`
    : `<div class="muted">${t("gr-top")}</div>`;
  const left = `<div class="gr-role">${roleTag(g.role)}</div>
    <div class="gr-block"><div class="gr-line"><span>${t("gr-rep")}</span><b class="n">${g.rep}</b></div>${next}</div>
    <div class="gr-block"><div class="gr-line"><span>${t("gr-ovr")}</span><b class="n">${Math.round(g.ovr0)} → ${Math.round(g.ovr)}</b>${gdelta(g.ovr - g.ovr0)}</div></div>
    <div class="gr-block"><div class="gr-line"><span>${t("gr-pot")}</span>${gradeTag(g.grade)}<b>${t("grade-" + g.grade)}</b></div>
      ${g.capped ? `<div class="muted warn">${t("gr-capped")}</div>` : ""}${g.brk ? `<div class="muted">${tf("gr-breaks", { n: g.brk })}</div>` : ""}</div>
    <div class="gr-block"><div class="gr-line"><span>${t("gr-xp")}</span><b class="n">${g.xp} / ${g.xp_need}</b></div>${gbar(g.xp, g.xp_need)}
      <div class="muted">${tf("gr-xp-next", { n: Math.max(1, Math.ceil(g.xp_need - g.xp)) })}</div></div>
    <div class="gr-block"><div class="gr-line"><span>${t("gr-stage")}</span><b>${tf("stage-" + stageOf(g.age_xp), { x: g.age_xp })}</b></div>
      ${g.gtype ? `<div class="gr-line"><span>${t("gr-gtype")}</span><b>${t("gt-" + g.gtype)}</b></div>` : ""}
      ${g.declining ? `<div class="muted warn">${t("gr-declining")}</div>` : ""}</div>`;
  const changed = (p.abilities || []).filter((a) => a.delta).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const rows = changed.map((a) => `<div class="arow"><span>${esc(gname("ab", a.cn, a.en))}</span>
    <span><span class="muted">${a.base} →</span> <b class="${abCls(a.value)}">${a.value}</b>${gdelta(a.delta)}</span></div>`).join("");
  const season = Object.entries(g.season_d || {}).sort((a, b) => b[1] - a[1]);
  const learned = (p.skills || []).filter((s) => s.learned);
  const tr = g.training;
  const train = !g.mine ? "" : `<h2 class="panel-head sub-head">${t("gr-training")}</h2>
    ${tr ? `<div class="gr-line"><span>${tf("gr-training-now", { k: skillName(tr) })}</span><b class="n">${Math.floor(tr.prog)} / ${tr.need}</b></div>${gbar(tr.prog, tr.need)}`
      : `<div class="muted">${t("gr-training-none")}</div>`}
    <div class="hero-actions compact"><button class="pill" data-act="open-training" data-train="${p.pid}">${t("open-training")}</button></div>`;
  const mid = `${rows ? `<div class="gr-abil">${rows}</div>` : `<div class="empty">${tf("gr-changes-none", { n: g.xp_need })}</div>`}
    ${season.length ? `<h2 class="panel-head sub-head">${t("gr-this-season")}</h2><div class="chips">${season.map(([k, n]) => `<span class="motion">${esc(abName(k))} <b>+${n}</b></span>`).join("")}</div>` : ""}
    ${learned.length ? `<h2 class="panel-head sub-head">${t("gr-learned")}</h2><div class="chips">${learned.map((s) => `<span class="skill learned" title="${esc(t("learned-tip"))}">${esc(gname("skill", s.cn, s.en))}</span>`).join("")}</div>` : ""}
    ${train}`;
  const mentors = (g.mentors || []).map((m) => `<div class="gr-mentor">${face(m.pid)}<span>${pname(m)}</span><span class="muted">${tf("gr-mentor-n", { n: m.times })}</span></div>`).join("");
  const hist = (g.hist || []).map((x) => `<div class="gh"><span class="gh-s">${seasonOf(x)}</span><span>${histText(x)}</span></div>`).join("");
  const right = `${mentors ? `<div class="gr-mentors">${mentors}</div><h2 class="panel-head sub-head">${t("gr-hist")}</h2>` : ""}
    ${hist ? `<div class="gh-list">${hist}</div>` : `<div class="empty">${t("gr-hist-none")}</div>`}`;
  return `<div class="cols growth-cols" data-nav-sides>${fillPanel(left, `<h2 class="panel-head">${t("gr-identity")}</h2>`)}
    ${fillPanel(mid, `<h2 class="panel-head">${t("gr-changes")}${g.season_points ? ` <span class="muted">${tf("gr-season-pts", { n: g.season_points })}</span>` : ""}</h2>`)}
    ${fillPanel(right, `<h2 class="panel-head">${t(mentors ? "gr-mentors" : "gr-hist")}</h2>`)}</div>`;
}

// ------------------------------------------------------------ 训练中心 (R-23)
// 三个标签: 技能训练 (左边全队, 右边这个人的成长和能练的技能) / 成长榜 / 老带新
async function openTraining(nav = "push", focusPid = null, tab = null) {
  const seq = ++openSeq;
  let tr;
  try {
    tr = await api("/api/training");
  } catch (e) {
    return toast(e.message);
  }
  if (seq !== openSeq) return;
  delete $("#modal").dataset.player;
  const mine = state.career.user_team;
  // 年轻的在上 (训练场先看新人); 顺序不随开练 / 停练变, 原地重画时还停在同一个人上
  const rows = [...tr.squad].sort((a, b) => (a.age ?? 99) - (b.age ?? 99) || (b.overall ?? 0) - (a.overall ?? 0) || a.pid - b.pid);
  const opts = new Map();   // 这次打开页面里拿过的「能练的技能」
  const fillOpts = async (r) => {
    const box = () => document.querySelector(`.tr-opts[data-opts="${r.pid}"]`);
    let o = opts.get(r.pid);
    if (!o) {
      try {
        o = await api("/api/training/options/" + r.pid);
      } catch (e) {
        const el = box();
        if (el) el.innerHTML = `<div class="error">${esc(e.message)}</div>`;
        return;
      }
      opts.set(r.pid, o);
    }
    const el = box();
    if (!el) return;
    const full = !r.training && tr.used >= tr.slots;
    const locked = ROLE_ORDER.indexOf(r.role) < ROLE_ORDER.indexOf("star") ? `<div class="muted">${t("tr-special-lock")}</div>` : "";
    // 位置训练 (R-48): 现在会踢哪些位置, 能练的下一级
    const aptNow = Object.entries(o.apt || {}).filter(([k, v]) => v > 0 && k !== o.main).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(posL(k))} ${t("apt-" + v)}`).join(" · ");
    const posHtml = o.positions && o.positions.length ? `<div class="tr-group"><h4>${t("tr-pos-title")} <span class="muted">${tf("tr-pos-now", { a: esc(posL(o.main)) + (aptNow ? " · " + aptNow : "") })}</span></h4>
      <div class="tr-grid">${o.positions.map((x) => {
        const on = r.training && r.training.pos === x.pos;
        return `<button class="tr-opt${on ? " on" : ""}" data-act="train-start" data-train="${r.pid}" data-pos="${esc(x.pos)}" data-who="${pname(r)}"${full || on ? " disabled" : ""}>
          <span class="tr-opt-name">${esc(tf("tr-pos-name", { p: posL(x.pos), l: t("apt-" + x.lvl) }))}</span><span class="tr-opt-sub">${tf("tr-matches", { n: x.matches })}</span></button>`;
      }).join("")}</div><div class="muted">${t("tr-pos-note")}</div></div>` : "";
    // 能力训练 (R-74): 按球员页的分组, 每项「现值 → 下一点」和涨 1 点大约几场
    const abGroups = [];
    for (const x of o.abilities || []) {
      let grp = abGroups.find((g) => g.k === x.group);
      if (!grp) abGroups.push((grp = { k: x.group, xs: [] }));
      grp.xs.push(x);
    }
    const abHtml = abGroups.length ? `<div class="tr-group"><h4>${t("tr-ab-title")}</h4>${abGroups.map((g) => `<div class="tr-sub muted">${esc(AB_GROUP_EN[g.k] ? t(AB_GROUP_EN[g.k]) : g.k || "")}</div>
      <div class="tr-grid">${g.xs.map((x) => {
        const on = r.training && r.training.ab === x.key;
        return `<button class="tr-opt${on ? " on" : ""}" data-act="train-start" data-train="${r.pid}" data-ab="${esc(x.key)}" data-name="${esc(abName(x.key))}" data-who="${pname(r)}"${full || on ? " disabled" : ""}>
          <span class="tr-opt-name">${esc(abName(x.key))}${x.cur != null ? ` <span class="n">${tf("tr-ab-opt", { v: x.cur, n: x.cur + 1 })}</span>` : ""}</span><span class="tr-opt-sub">${tf("tr-ab-sub", { n: x.matches })}</span></button>`;
      }).join("")}</div>`).join("")}<div class="muted">${tf("tr-ab-note", { m: o.ab_mentor_min ?? 85 })}</div></div>` : "";
    if (!o.options.length && !posHtml && !abHtml) {
      el.innerHTML = `<div class="empty">${t("tr-none-left")}</div>`;
      return;
    }
    el.innerHTML = (full ? `<div class="muted warn">${t("tr-full")}</div>` : "") + abHtml + posHtml + ["minor", "regular", "special"].map((tier) => {
      const xs = o.options.filter((x) => x.tier === tier);
      return xs.length ? `<div class="tr-group"><h4>${t("tier-" + tier)}</h4><div class="tr-grid">${xs.map((x) => {
        const on = r.training && r.training.skill === x.en;
        return `<button class="tr-opt${on ? " on" : ""}" data-act="train-start" data-train="${r.pid}" data-skill="${esc(x.en)}" data-who="${pname(r)}"${full || on ? " disabled" : ""}>
          <span class="tr-opt-name">${esc(gname("skill", x.cn, x.en))}</span><span class="tr-opt-sub">${tf("tr-matches", { n: x.matches })}</span></button>`;
      }).join("")}</div></div>` : "";
    }).join("") + locked;
    UI.prepScrollers(el.closest(".md-detail") || el);
  };
  const detail = (i) => {
    const r = rows[i], now = r.training;
    setTimeout(() => fillOpts(r), 0);
    return `<h2 class="panel-head">${t("tab-train")} <span class="muted">${tf("tr-slots", { a: tr.used, b: tr.slots })}</span></h2>
      ${scroller(`<div class="tr-head">${face(r.pid, mine)}<div class="grow"><div class="tr-name">${pname(r)}${roleTag(r.role)}</div>
          <div class="muted">${esc(posL(r.position))} · ${r.age ?? "-"} ${t("age-u")} · ${t("th-ovr")} <b class="n">${r.overall ?? "-"}</b>${gdelta(r.grow)} · ${t("gr-pot")} ${gradeTag(r.grade)}</div></div></div>
        <div class="gr-line"><span>${t("gr-xp")}</span><b class="n">${r.xp} / ${r.xp_need}</b>${r.season_points ? `<span class="muted">${tf("gr-season-pts", { n: r.season_points })}</span>` : ""}</div>${gbar(r.xp, r.xp_need)}
        ${now ? `<div class="tr-now"><div class="gr-line"><span>${tf("gr-training-now", { k: skillName(now) })}</span><b class="n">${Math.floor(now.prog)} / ${now.need}</b></div>${gbar(now.prog, now.need)}
          ${now.ab && now.n ? `<div class="muted">${tf("tr-ab-gained", { n: now.n })}</div>` : ""}
          ${now.mentor ? `<div class="muted">${tf("tr-mentor-on", { m: pname(now.mentor) })}</div>` : ""}
          <div class="hero-actions compact"><button class="pill" data-act="train-stop" data-train="${r.pid}" data-who="${pname(r)}">${t("tr-stop")}</button></div></div>` : ""}
        <h2 class="panel-head sub-head">${t("tr-options")}${now ? ` <span class="muted">${t("tr-switch")}</span>` : ""}</h2>
        <div class="tr-opts" data-opts="${r.pid}"><div class="muted">${t("loading")}</div></div>`)}`;
  };
  const items = rows.map((r) => ({ label: `${pname(r)}${roleTag(r.role)}`,
    sub: `${esc(posL(r.position))} · ${r.age ?? "-"} ${t("age-u")} · ${t("gr-pot")} ${r.grade}`,
    badge: r.training ? `<span class="md-res tr-badge"><span class="n">${pct(r.training)}%</span></span>`
      : r.season_points ? `<span class="md-res"><span class="n up">${tf("pts-n", { n: r.season_points })}</span></span>` : "" }));
  const view = { label: () => t("tr-title"), reopen: (n) => openTraining(n), ui: { tab: tab || "train" } };
  if (focusPid != null) {
    const i = rows.findIndex((r) => r.pid === focusPid);
    if (i >= 0) view.ui.who = i;
  }
  view.tabs = [
    { k: "train", label: t("tab-train"), html: () => (rows.length ? mdHtml(items, 0) : `<section class="panel"><div class="empty">${t("no-data")}</div></section>`),
      after: (pane, restored) => bindMd(pane, view.ui, "who", rows.length, detail, restored) },
    { k: "grow", label: t("tab-grow"), html: () => fillPanel(growTable(rows)) },
    { k: "mentor", label: t("tab-mentor"), html: () => mentorHtml(rows, tr) },
    ...(tr.academy ? [{ k: "academy", label: t("tab-academy") + (tr.academy.list.length && tr.academy.open ? ` <span class="n">${tr.academy.list.length}</span>` : ""),
      html: () => academyHtml(tr.academy) }] : []),
  ];
  openModal(glowHtml(mine) + pageHead(t("tr-title"), esc(teamName(mine)), tf("tr-slots", { a: tr.used, b: tr.slots })), true, view, nav);
}

// ------------------------------------------------------------ 手动首发 (R-65)
// 左边球场站位 (点卡就是选槽位), 右边这个槽位换谁上 (同线的在前)。草稿只活在 tacPage 里, 点保存才进存档;
// 从球员页退回来时还停在同一个槽位、草稿还在
let tacPage = null;   // { tr, formation, xi, bench, sel }
// 和服务端 validate 同一口径 (服务端是最终裁决): 硬错拦保存, 错线只标出来
function tacValidate(xi, codes, byPid) {
  const errors = [], warns = new Set();
  if (xi.length !== 11 || xi.some((x) => x == null)) errors.push(t("tac-err-size"));
  const seen = new Set();
  xi.forEach((pid, i) => {
    const p = byPid.get(pid);
    if (!p) {
      if (pid != null) errors.push(tf("tac-err-out", { n: "#" + pid }));
      return;
    }
    if (seen.has(pid)) errors.push(tf("tac-err-dup", { n: dispPlayer(p).main }));
    seen.add(pid);
    if (i === 0) { if (p.position !== "GK") errors.push(t("tac-err-gk")); }
    else if ((TAC_LINE_OF[p.position] || "MID") !== (TAC_LINE_OF[codes[i]] || "MID")) warns.add(i);
  });
  return { errors, warns };
}
// compact: 首发名单那一栏窄, 只写「伤 / 停」, 天数场数放 title (R-68 审查: 以前长标签把名字挤成「P..」)
const tacOutTag = (p, compact = false) => {
  const o = p.out;
  if (!o) return "";
  const [cls, word, full] = o.why === "inj" ? ["inj", t("fit-inj"), `${t("fit-inj")} · ${o.days}${t("unit-day")}`]
    : ["ban", t("fit-ban"), `${t("fit-ban")} · ${o.left}${t("unit-match")}`];
  return `<span class="fit-tag ${cls}"${compact ? ` title="${esc(full)}"` : ""}>${esc(compact ? word : full)}</span>`;
};
// 两步交换 (R-66): 选中 A (待换高亮) 再选 B, 两处互换。预备队没有固定槽位, 对方掉进预备池; 预备之间只换待选。
// R-68: 选中以后每个能换的位置直接标出「换过来是多少」(比现在高绿、低红、错线带 ⚠), 不用一个个悬停去看
function tacBench(P) {
  const inXi = new Set(P.xi);
  const seen = new Set(inXi), out = [];
  const byPid = new Map(P.tr.squad.map((p) => [p.pid, p]));
  for (const pid of P.bench || []) {
    if (byPid.has(pid) && !seen.has(pid)) { seen.add(pid); out.push(pid); }
  }
  // 补满替补席时跳过伤停的人 (R-135): 他们在预备队里等伤好, 好了服务端放回替补席
  const rest = P.tr.squad.filter((p) => !seen.has(p.pid) && !p.out).sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99));
  while (out.length < TAC_BENCH_N && rest.length) { const p = rest.shift(); seen.add(p.pid); out.push(p.pid); }
  P.bench = out.slice(0, TAC_BENCH_N);
  return P.bench;
}
function tacSpotPid(P, spot) {
  if (!spot) return null;
  if (spot.startsWith("xi:")) return P.xi[Number(spot.slice(3))] ?? null;
  if (spot.startsWith("sub:")) return P.bench[Number(spot.slice(4))] ?? null;
  if (spot.startsWith("res:")) return Number(spot.slice(4));
  return null;
}
function tacSpotOf(P, pid) {
  const i = P.xi.indexOf(pid);
  if (i >= 0) return { t: "xi", i };
  const j = P.bench.indexOf(pid);
  if (j >= 0) return { t: "sub", j };
  return { t: "res" };
}
function tacSwap(P, a, b) {
  const A = tacSpotOf(P, a), B = tacSpotOf(P, b);
  if (A.t === "xi" && B.t === "xi") { const t = P.xi[A.i]; P.xi[A.i] = P.xi[B.i]; P.xi[B.i] = t; }
  else if (A.t === "sub" && B.t === "sub") { const t = P.bench[A.j]; P.bench[A.j] = P.bench[B.j]; P.bench[B.j] = t; }
  else {
    if (A.t === "xi") P.xi[A.i] = b; else if (A.t === "sub") P.bench[A.j] = b;
    if (B.t === "xi") P.xi[B.i] = a; else if (B.t === "sub") P.bench[B.j] = a;
  }
  tacBench(P);
}
const tacCodes = (P) => P.tr.preset_slots[P.formation] || P.tr.slots;
// 改没改: 和打开页面时的样子比 (P.orig; 自动阵容打开时已经对好号位, 见 openTactics)
const tacDirty = (P) => P.formation !== P.orig.formation || P.xi.join(",") !== P.orig.xi || P.bench.join(",") !== P.orig.bench;
function tacSelect(spot) {
  const P = tacPage;
  if (!P || !spot) return;
  tacBench(P);
  const pid = tacSpotPid(P, spot);
  if (pid == null) return;
  if (P.sel == null || P.sel === pid) {
    P.sel = P.sel === pid ? null : pid;
    P.fk = { pid };
    // 后备网格盖着球场 (R-195): 拿起一个人就收回根菜单, 焦点落到球场上他最合适的位置
    if (P.sel != null && spot.startsWith("res:")) {
      const p = P.tr.squad.find((x) => x.pid === pid), codes = tacCodes(P);
      let best = 0;
      codes.forEach((c, i) => { if (tacMalus(p.position, c) > tacMalus(p.position, codes[best])) best = i; });
      P.lv = "root";
      return tacRedraw(`[data-spot="xi:${best}"]`);
    }
  } else if (tacSpotOf(P, P.sel).t === "res" && tacSpotOf(P, pid).t === "res") P.sel = pid;
  else {
    const pair = [P.sel, pid];
    const before = tacRects(pair);
    P.fk = { pid: P.sel };
    tacSwap(P, P.sel, pid);
    P.sel = null;
    return openTactics("replace", true).then(() => requestAnimationFrame(() => tacArc(pair, before)));
  }
  openTactics("replace", true);
}
// 交换的两个人 (R-88): 换之前量一下位置, 重画以后从原来的位置沿弧线走到新位置 (一个往上拱、一个往下拱, 交叉而过)。
// 球场卡自己靠 transform 定位, 所以动的是 translate 这个属性, 两样叠在一起不打架; R-89 起由 GSAP 推进度
const tacRects = (pids) => new Map(pids.map((pid) => { const el = $(`#modal [data-tp="${pid}"]`); return [pid, el ? el.getBoundingClientRect() : null]; }));
function tacArc(pids, before) {
  const G = motion();
  if (!G) return;
  pids.forEach((pid, i) => {
    const el = $(`#modal [data-tp="${pid}"]`), a = before.get(pid);
    if (!el || !a) return;
    const b = el.getBoundingClientRect();
    const k = zk(), dx = (a.left + a.width / 2 - (b.left + b.width / 2)) / k, dy = (a.top + a.height / 2 - (b.top + b.height / 2)) / k;
    if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
    const lift = Math.min(60, Math.hypot(dx, dy) * 0.25) * (i ? 1 : -1);
    // 控制点取在中点再拱 2 倍, 曲线正好经过「中点拱 lift」那一点
    const cx = dx / 2, cy = dy / 2 + lift * 2, o = { k: 0 };
    el.style.translate = `${dx}px ${dy}px`;
    G.to(o, { k: 1, duration: 0.42, ease: "power2.inOut",
      onUpdate() { const k = o.k, u = 1 - k; el.style.translate = `${u * u * dx + 2 * u * k * cx}px ${u * u * dy + 2 * u * k * cy}px`; },
      onComplete() { el.style.translate = ""; } });
  });
}
const tacPopcount = (x) => { let n = 0; for (; x; x &= x - 1) n++; return n; };
// 换阵型 (R-68): 门将不动, 其余 10 人重新对号入座, 熟悉度扣得最少 (10 人 1024 种状态, 直接动态规划求最优);
// 扣得一样多时尽量留在原来的号位
function tacRemap(xi, codes, byPid) {
  if (xi.length !== 11) return xi;
  const L = xi.slice(1), n = L.length, N = 1 << n;
  const score = (k, i) => { const p = byPid.get(L[k]); return (p ? tacMalus(p.position, codes[i + 1]) : -99) + (k === i ? 0.01 : 0); };
  const dp = new Float64Array(N).fill(-Infinity), from = new Int8Array(N).fill(-1);
  dp[0] = 0;
  for (let mask = 0; mask < N; mask++) {
    if (dp[mask] === -Infinity) continue;
    const i = tacPopcount(mask);
    if (i >= n) continue;
    for (let k = 0; k < n; k++) {
      if (mask & (1 << k)) continue;
      const nm = mask | (1 << k), v = dp[mask] + score(k, i);
      if (v > dp[nm]) { dp[nm] = v; from[nm] = k; }
    }
  }
  const out = new Array(n);
  for (let mask = N - 1, i = n - 1; i >= 0; i--) { const k = from[mask]; out[i] = L[k]; mask ^= 1 << k; }
  return [xi[0], ...out];
}
// 一键排阵 (R-68): 能上的人 (伤停的不算) 按「总评 + 熟悉度 − 体能扣分」从高到低对号入座, 门将槽只放门将;
// 替补席 = 最好的替补门将 + 其余能上的人里最强的。只改草稿, 要保存才算。
// 体能扣分和模拟同一口径 (fitness.FitConfig 的 perf_line / perf_k, test_web 锁死): 累了的人模拟里也是这么打折的
const TAC_PERF = { line: 90, k: 0.15 };
const tacFresh = (p) => (p.overall ?? 0) - TAC_PERF.k * Math.max(0, TAC_PERF.line - (p.cond ?? 100));
function tacBest(P, codes) {
  const pool = P.tr.squad.filter((p) => !p.out && p.overall != null);
  const pairs = [];
  for (const p of pool) codes.forEach((c, i) => { if ((i === 0) === (p.position === "GK")) pairs.push([tacFresh(p) + tacMalus(p.position, c), p.cond ?? 100, p.pid, i]); });
  pairs.sort((a, b) => b[0] - a[0] || b[1] - a[1] || a[2] - b[2]);
  const xi = new Array(11).fill(null), used = new Set();
  for (const [, , pid, i] of pairs) if (xi[i] == null && !used.has(pid)) { xi[i] = pid; used.add(pid); }
  const byOvr = [...P.tr.squad].sort((a, b) => tacFresh(b) - tacFresh(a) || a.pid - b.pid);
  for (let i = 0; i < 11; i++) {        // 能上的人凑不齐 (门将全伤了之类): 空位随便补, 保存时照样拦 / 警告
    if (xi[i] != null) continue;
    const p = byOvr.find((q) => !used.has(q.pid) && !q.out) || byOvr.find((q) => !used.has(q.pid));
    if (p) { xi[i] = p.pid; used.add(p.pid); }
  }
  const left = byOvr.filter((p) => !used.has(p.pid) && !p.out);
  const gk = left.find((p) => p.position === "GK");
  return { xi, bench: [...(gk ? [gk] : []), ...left.filter((p) => p !== gk)].map((p) => p.pid).slice(0, TAC_BENCH_N) };
}
function tacPickBest() {
  const P = tacPage;
  if (!P) return;
  const r = tacBest(P, tacCodes(P));
  P.xi = r.xi;
  P.bench = r.bench;
  P.sel = null;
  tacBench(P);
  openTactics("replace", true);
  toast(tf("tac-best-done", { f: P.formation }), 3000);
}
// LB / RB: 跳到左栏 / 右栏第一处 (R-66)
// 改了没保存就离开战术页: 先问一句 (R-68), 放弃才扔草稿。then: 确认以后接着做的事 (返回 / 回主页)
function tacLeaveGuard(then) {
  if (!(currentView && currentView.tac && tacPage && !$("#modal").hidden && tacDirty(tacPage))) return false;
  askConfirm(t("tac-leave"), t("tac-leave-yes"), true).then((ok) => {
    if (!ok) return;
    tacPage = null;
    then();
  });
  return true;
}
// R-145: 战术页 LT / RT 换标签 (不翻页); 控球时 / 攻守转换 / 无球时里 LB / RB 换方案 A / B / C (三个阶段共用一套), 到头顶一下
const TAC_PHASES = ["in_possession", "in_transition", "out_of_possession"];
const tacHost = () => { const h = tabHost(); return h && h.tac ? h : null; };
const tacPlanTab = () => { const h = tacHost(); return !!(h && TAC_PHASES.includes(h.ui.tab) && mi && mi.v && mi.v.plans); };
function tacPlanStep(d) {
  const ks = ["A", "B", "C"], k = ks[ks.indexOf(mi.v.plan) + d];
  if (!k) return UI.sound("edge");
  UI.sound("move");
  miPost("/api/instructions/preset", { action: "select", plan: k });
}
function tacOnLineup() {   // 战术页的首发标签开着 (提示条 / 标签条在页面载完前也会问, 所以用函数声明)
  return !!(currentView && currentView.tac && !$("#modal").hidden && (!currentView.ui || currentView.ui.tab === "lineup"));
}

// ---- 首发标签照游戏的「比赛计划」做 (R-195)
// 2026-10-28 在游戏里一页页点过 (见 DESIGN §195): 左栏是一层层的菜单 (根 → 战术 → 阵型 / 球队 / 替补球员 / 后备球员),
// 中间球场, 右栏「完成」+ 整体实力 + 跟着焦点变的那一块 (球员大卡、名单预览、说明)。B 一层层往回退, 最外层 = 完成。
// 拿着一个人 (选中待换) 时: 右栏两张卡叠着、整体实力先算好「换过去是多少」、球场上他能踢的位置亮绿底、菜单里战术 / 球队 / 自动配置变灰。
// 球场只画自家半场 (上沿是中线、中圈的下半, 下面是禁区); 站位表 TAC_PITCH 是整块竖场的坐标 (前锋 y≈16, 门将 y≈88), 拉到这块半场上
const tacGpAt = ([x, y]) => [Math.round((3 + x * 0.94) * 10) / 10, Math.round((18 + (y - 16) * 0.94) * 10) / 10];
const TAC_GP_PITCH = `<svg class="gp-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><g vector-effect="non-scaling-stroke">`
  + `<path d="M0.5 0.5H99.5V99.5H0.5Z"/><path d="M36 0.5A14 17 0 0 0 64 0.5"/>`
  + `<path d="M21 99.5V79H79V99.5"/><path d="M37 99.5V92.5H63V99.5"/><path d="M41 79A9 7 0 0 1 59 79"/></g></svg>`;
const TAC_POS_ORDER = ["GK", "CB", "LB", "RB", "DMF", "CMF", "LMF", "RMF", "AMF", "LWF", "RWF", "SS", "CF"];
// 卡上的图: 游戏卡面的上半截 (脸); 这个人没有卡面素材就是头像
const tacCardOf = (pid) => (state.career.cards && state.career.cards[pid]) || pid;
const tacGpArt = (p, team) => `<span class="gp-art"><img class="gp-still" src="${img("pcard", tacCardOf(p.pid))}" alt="" loading="lazy" decoding="async" onerror="this.parentElement.classList.add('noart')">`
  + `<img class="gp-face" src="${img("face", p.pid)}" alt="" loading="lazy" decoding="async" ${faceErr(team)}></span>`;
// 游戏按 X 在卡上换成「实时更新评价」的字母 (A 最好)。我们用状态值 (form, 和名单里的箭头同一个数)
const tacGrade = (f) => (f == null ? null : f >= 1.5 ? "A" : f >= 0.5 ? "B" : f > -0.5 ? "C" : f > -1.5 ? "D" : "E");
const tacModeKey = (P) => (P.tr.mode === "manual" ? "tac-manual" : P.tr.mode === "rot" ? "tac-rot" : "tac-auto");
const tacFaceKey = (k) => (UI.mode === "key" ? k.toUpperCase() : UI.padKind === "ps" ? { x: "□", y: "△", b: "○" }[k] : k.toUpperCase());

// 这一页画的时候要的东西 (每次现算: 草稿一改都变)
function tacCtx(P) {
  const byPid = new Map(P.tr.squad.map((p) => [p.pid, p]));
  const bench = tacBench(P);
  const dirty = tacDirty(P);
  const inXi = new Set(P.xi), inBench = new Set(bench);
  const pos = new Set(P.posF || []);
  const sortK = (P.sort && P.sort.k) || "ovr", asc = P.sort ? P.sort.asc : true;
  const key = { ovr: (p) => p.overall ?? 0, slot: (p) => p.slot ?? 999, pos: (p) => TAC_POS_ORDER.indexOf(p.position), name: (p) => dispPlayer(p).main };
  const reserves = P.tr.squad.filter((p) => !inXi.has(p.pid) && !inBench.has(p.pid) && (!pos.size || pos.has(p.position)))
    .sort((a, b) => { const x = key[sortK](a), y = key[sortK](b); const c = typeof x === "string" ? x.localeCompare(y) : x - y; return (asc ? c : -c) || a.pid - b.pid; });
  const resAll = P.tr.squad.filter((p) => !inXi.has(p.pid) && !inBench.has(p.pid)).length;
  return { mine: state.career.user_team, byPid, codes: tacCodes(P), bench, dirty, live: P.tr.mode === "manual" || dirty, reserves, resAll,
    room: new Map((P.tr.room ? P.tr.room.list : []).map((r) => [r.pid, r])) };
}
// 首发 11 人显示的总评加起来 (fam: 扣不扣位置熟悉度)
const tacSum = (C, xi, codes, fam) => xi.reduce((a, pid, i) => { const p = C.byPid.get(pid); return a + (p && p.overall != null ? p.overall + (fam ? tacMalus(p.position, codes[i]) : 0) : 0); }, 0);

// 一张卡 (球场上、替补 / 后备网格里同一个样子): 卡面上半截 + 左上总评和位置 + 名字条; 焦点四角括号
function tacGpCard(P, C, p, spot, code, extra = "") {
  const m = code && C.live ? tacMalus(p.position, code) : 0;
  const g = P.formOn ? tacGrade(p.form) : null;
  const r = C.room.get(p.pid);
  const off = code && p.position !== code ? `<span class="tac-pos off">${esc(posL(p.position))}</span>` : "";
  const mood = r && r.mood != null && r.mood < 45 ? `<span class="tac-mdot ${r.mood < (P.tr.room.request ?? 25) ? "bad" : "warn"}" title="${r.mood}"></span>` : "";
  const req = r && r.request ? `<span class="fit-tag inj">${t(r.sulk ? "rm-sulk" : "tac-req-short")}</span>` : "";
  const out = p.out ? `<span class="tac-dot ${p.out.why === "inj" ? "inj" : "ban"}" title="${esc(p.out.why === "inj"
    ? `${t("fit-inj")} · ${p.out.days}${t("unit-day")}` : `${t("fit-ban")} · ${p.out.left}${t("unit-match")}`)}"></span>` : "";
  const st = spot === "xi:0" && p.position !== "GK" ? " bad" : m < 0 ? " warn" : "";
  const held = P.sel === p.pid ? " pending" : "";
  return `<button class="gp-card${st}${held}" data-act="tac-sel" data-spot="${spot}" data-tp="${p.pid}"${extra}`
    + ` title="${esc(`${dispPlayer(p).main} · ${posL(p.position)} · ${p.overall ?? ""}${m < 0 ? `→${p.overall + m}` : ""}`)}">`
    + `${tacGpArt(p, C.mine)}<span class="gp-ovr">${p.overall == null ? "" : p.overall + m}<i>${esc(posL(code || p.position))}</i></span>`
    + (g ? `<span class="gp-grade g${g}">${g}</span>` : "") + out
    + (off || mood || req ? `<span class="tac-badges">${off}${mood}${req}</span>` : "")
    + `<span class="gp-nm">${pname(p)}</span><span class="gp-br" aria-hidden="true"></span></button>`;
}

// 左栏: 根菜单, 或者进了哪一层就是那一层 (标题 + 列表 / 卡片网格)
function tacLeftHtml(P, C) {
  const lv = P.lv || "root", hold = P.sel != null;
  const title = (k) => `<h2 class="gp-title">${esc(t(k))}</h2>`;
  let first = true;   // 这一层第一个能按的是默认焦点
  const def = (dis) => { if (dis || !first) return ""; first = false; return " data-nav-default"; };
  const item = (k, label, act, more = "", dis = false) => `<button class="gp-mi" data-k="${k}" data-act="${act}"${more}${dis ? " disabled" : ""}${def(dis)}><span>${esc(label)}</span><i class="gp-chev" aria-hidden="true"></i></button>`;
  if (lv === "tactics") {
    return title("tac-title") + `<div class="gp-mlist">${item("t-form", t("tac-m-form"), "tac-lv", ' data-v="formation"')}`
      + (gate.open && mi ? MI_PHASES.map((ph) => item("t-" + ph, t("mi-phase-" + ph), "tac-tab", ` data-v="${ph}"`)).join("") : "") + `</div>`;
  }
  if (lv === "formation") {
    return title("tac-formation") + `<div class="gp-mlist">${P.tr.presets.map((n) => `<button class="gp-mi${n === P.formation ? " on" : ""}" data-k="f-${esc(n)}" data-act="tac-form-ok" data-v="${esc(n)}"${n === P.formation ? " data-nav-default" : ""}>`
      + `<span>${esc(n)}</span>${n === P.formBase ? `<i class="gp-check" aria-hidden="true">✓</i>` : ""}</button>`).join("")}</div>`;
  }
  if (lv === "team") {
    return title("tac-m-team") + `<div class="gp-mlist">`
      + item("k-rot", t("tac-rot-btn"), "tac-rot", "", P.tr.mode === "rot" && P.formation === P.tr.formation)
      + item("k-auto", t("tac-auto-back"), "tac-auto", "", P.tr.mode === "auto")
      + item("k-sx", t("sx-btn"), "superxi", "", C.dirty)
      + (P.tr.room ? item("k-room", t("tab-room"), "tac-tab", ' data-v="room"') : "") + `</div>`;
  }
  if (lv === "subs") {
    return title("tac-m-subs") + scroller(`<div class="gp-grid c2">${C.bench.map((pid, j) => { const p = C.byPid.get(pid); return p ? tacGpCard(P, C, p, `sub:${j}`, null, j === 0 ? " data-nav-default" : "") : ""; }).join("")}</div>`, "gp-scroll");
  }
  if (lv === "res") {
    return title("tac-m-res") + `<div class="gp-res"><div class="gp-tools">`
      + `<button class="gp-round${P.sort && (P.sort.k !== "ovr" || !P.sort.asc) ? " on" : ""}" data-k="r-sort" data-act="tac-ovl" data-v="sort" title="${esc(t("tac-sort"))}" aria-label="${esc(t("tac-sort"))}">`
      + `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4v14m0 0-3-3m3 3 3-3M12 6h9M12 11h7M12 16h5"/></svg></button>`
      + `<button class="gp-round${(P.posF || []).length ? " on" : ""}" data-k="r-filter" data-act="tac-ovl" data-v="filter" title="${esc(t("tac-filter"))}" aria-label="${esc(t("tac-filter"))}">`
      + `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16l-6 7v6l-4 2v-8z"/></svg></button></div>`
      + scroller(C.reserves.length ? `<div class="gp-grid c5">${C.reserves.map((p, i) => tacGpCard(P, C, p, `res:${p.pid}`, null, i === 0 ? " data-nav-default" : "")).join("")}</div>` : `<div class="empty">${t("tac-no-res")}</div>`, "gp-scroll") + `</div>`;
  }
  const mb = (k, label, act, more = "", dis = false) => `<button class="gp-mbtn" data-k="${k}" data-act="${act}"${more}${dis ? " disabled" : ""}>${esc(label)}</button>`;
  return `<div class="gp-coach"><img class="gp-portrait" src="${img("emblem", C.mine)}" onerror="this.classList.add('missing')" alt=""></div>`
    + mb("m-tactics", t("tac-title"), "tac-lv", ' data-v="tactics"', hold)
    + `<div class="gp-teamtag"><span class="tag">${t(tacModeKey(P))}</span>${C.dirty ? `<span class="fit-tag ban">${t("tac-dirty")}</span>` : ""}</div>`
    + `<div class="gp-mlist root">${mb("m-team", t("tac-m-team"), "tac-lv", ' data-v="team"', hold)}${mb("m-subs", t("tac-m-subs"), "tac-lv", ' data-v="subs"')}`
    + `${mb("m-res", t("tac-m-res"), "tac-lv", ' data-v="res"')}${mb("m-best", t("tac-m-best"), "tac-best", "", hold)}</div>`;
}

// 球场: 卡、拿着人时他能踢的位置 (熟悉度不扣或只扣同一条线的那一点) 亮绿底、左下阵型、右下排阵方式; 下面 X / Y 两个键
function tacBoardHtml(P, C) {
  const coords = TAC_PITCH[P.formation] || TAC_PITCH["4-4-2"];
  const held = P.sel != null ? C.byPid.get(P.sel) : null;
  const zones = held ? C.codes.map((code, i) => {
    const m = tacMalus(held.position, code);
    if (m < TAC_FAM.LINE) return "";
    const [x, y] = tacGpAt(coords[i] || [50, 50]);
    return `<span class="gp-zone${m === 0 ? " best" : ""}" style="left:${x}%;top:${y}%"></span>`;
  }).join("") : "";
  const cards = P.xi.map((pid, i) => {
    const p = C.byPid.get(pid);
    const [x, y] = tacGpAt(coords[i] || [50, 50]);
    return p ? tacGpCard(P, C, p, `xi:${i}`, C.codes[i], `${i === 0 && (P.lv || "root") === "root" ? " data-nav-default" : ""} style="left:${x}%;top:${y}%"`) : "";
  }).join("");
  const v = tacValidate(P.xi, C.codes, C.byPid);
  const outXi = P.xi.map((pid) => C.byPid.get(pid)).filter((p) => p && p.out);
  // 游戏没有提示条; 我们留着报错 / 伤停 / 待换 (鼠标用户没有 B 键, 要个取消)
  const status = held ? `<span class="tac-st">${tf("tac-pending", { n: pname(held) })}</span><button class="pill compact" data-act="tac-cancel" data-sound="back" data-nav-skip>${t("tac-cancel")}</button>`
    : v.errors.length ? `<span class="tac-st">${esc(v.errors[0])}</span>`
    : outXi.length ? `<span class="tac-st">${tf("tac-out-warn", { n: outXi.map((p) => pname(p)).join(lang === "zh" ? "、" : ", ") })}</span>` : "";
  const cls = held ? " pend" : v.errors.length ? " err" : outXi.length ? " warn" : "";
  const fy = tacFk(P, C).pid != null;
  return `<div class="gp-wrap"><div class="gp-pitch${held ? " selecting" : ""}">${TAC_GP_PITCH}${zones}${cards}`
    + `<span class="gp-form">${esc(P.formation)}</span><span class="gp-mode">${t(tacModeKey(P))}</span>`
    + (status ? `<div class="tac-status${cls}" aria-live="polite">${status}</div>` : "") + `</div></div>`
    + `<div class="gp-keys"><button class="gp-key" data-act="tac-x" data-nav-skip><kbd>${tacFaceKey("x")}</kbd>${t(P.formOn ? "tac-x-basic" : "tac-x-form")}</button>`
    + `<button class="gp-key" id="tac-ykey" data-act="tac-y" data-nav-skip${fy ? "" : " disabled"}><kbd>${tacFaceKey("y")}</kbd>${t("tac-y")}</button></div>`;
}

// 焦点还没落到哪 (刚进一层、用鼠标): 和游戏一样当作停在这一层的第一项上
function tacFk(P, C) {
  if (P.fk) return P.fk;
  const lv = P.lv || "root";
  const first = lv === "subs" ? C.bench[0] : lv === "res" ? C.reserves[0] && C.reserves[0].pid : lv === "root" ? P.xi[0] : null;
  if (first != null) return { pid: first };
  return { k: lv === "tactics" ? "t-form" : lv === "team" ? "k-rot" : lv === "formation" ? "f-" + P.formation : "" };
}
// 右栏: 完成 + 整体实力 + 跟着焦点的那一块
function tacSideHtml(P, C) {
  const fk = tacFk(P, C);
  const now = tacSum(C, P.xi, C.codes, C.live);
  let power = `<b class="n">${now}</b>`;
  // 拿着人、焦点在另一个人上: 先算换过去以后是多少 (两边都扣熟悉度比, 箭头标升降)
  if (P.sel != null && fk.pid != null && fk.pid !== P.sel) {
    const Q = { tr: P.tr, xi: [...P.xi], bench: [...P.bench] };
    tacSwap(Q, P.sel, fk.pid);
    const after = tacSum(C, Q.xi, C.codes, true), before = tacSum(C, P.xi, C.codes, true);
    if (after !== before) power = `<b class="n">${after}</b><i class="${after > before ? "up" : "down"}" aria-label="${after > before ? "+" : "−"}${Math.abs(after - before)}">${after > before ? "↑" : "↓"}</i>`;
  }
  const big = (pid, live = "always") => { const p = C.byPid.get(pid); return p ? gameCard({ pid: p.pid, card: tacCardOf(p.pid), name: p.name, roman: p.roman, team: C.mine, still: img("pcard", tacCardOf(p.pid)) }, { live, open: false }) : ""; };
  const rows = (list) => `<div class="gp-rows">${list.map(([a, b]) => `<div class="gp-row"><span>${a}</span><b>${b}</b></div>`).join("")}</div>`;
  const desc = (k) => `<p class="gp-desc">${esc(t(k))}</p>`;
  let body = "";
  if (fk.pid != null && C.byPid.has(fk.pid)) {
    const p = C.byPid.get(fk.pid);
    const g = tacGrade(p.form);
    const info = `<div class="tac-finfo"><span class="tac-pos">${esc(posL(p.position))}</span>${p.age != null ? `<span>${tf("tac-age", { n: p.age })}</span>` : ""}`
      + `<span class="tac-condbar${(p.cond ?? 100) < 40 ? " low" : ""}" title="${p.cond ?? ""}"><i style="width:${Math.max(0, Math.min(100, p.cond ?? 0))}%"></i></span>`
      + (g ? `<span class="gp-grade sm g${g}">${g}</span>` : "") + (p.out ? tacOutTag(p) : "") + `</div>`;
    const stack = P.sel != null && P.sel !== fk.pid ? `<div class="gp-held">${big(P.sel, "off")}</div>` : "";
    body = `<div class="gp-fname">${pname(p)}</div><div class="tac-focus${stack ? " stacked" : ""}">${stack}<div class="tac-fcard">${big(fk.pid)}</div></div>${info}`;
  } else if (fk.k === "m-subs" || fk.k === "m-res") {
    const list = fk.k === "m-subs" ? C.bench.map((pid) => C.byPid.get(pid)).filter(Boolean) : C.reserves;
    body = `<div class="gp-fname">${t(fk.k === "m-subs" ? "tac-m-subs" : "tac-m-res")}</div>`
      + `<div class="gp-rows">${list.slice(0, 8).map((p) => `<div class="gp-row"><span class="tac-pos">${esc(posL(p.position))}</span><b>${pname(p)}</b></div>`).join("")}</div>`
      + (list.length > 8 ? `<div class="gp-more">${tf("tac-left-n", { n: list.length - 8 })}</div>` : "");
  } else if (fk.k === "m-tactics") {
    body = `<div class="gp-fname">${t("tac-title")}</div>` + rows([[t("tac-formation"), esc(P.formation)], [t("tac-mode"), t(tacModeKey(P))]]);
  } else if (fk.k === "m-team") {
    const xs = P.xi.map((pid) => C.byPid.get(pid)).filter((p) => p && p.overall != null);
    body = `<div class="gp-fname">${esc(teamName(C.mine))}</div>` + rows([[t("tac-mode"), t(tacModeKey(P))],
      [t("tac-avg"), xs.length ? (xs.reduce((a, p) => a + p.overall, 0) / xs.length).toFixed(1) : "-"], [t("tac-m-subs"), C.bench.length], [t("tac-m-res"), C.resAll]]);
  } else if (fk.k && fk.k.startsWith("f-")) {
    body = desc("tac-fd-" + fk.k.slice(2));
  } else {
    const D = { "m-best": "tac-best-desc", "t-form": "tac-form-desc", "t-in_possession": "tac-ph-in_possession", "t-in_transition": "tac-ph-in_transition", "t-out_of_possession": "tac-ph-out_of_possession", "k-rot": "tac-rot-tip", "k-auto": "tac-auto-desc", "k-sx": "sx-tip", "k-room": "tac-room-desc" };
    if (D[fk.k]) body = desc(D[fk.k]);
  }
  return `<button class="gp-done" data-act="tac-done" data-nav-skip><kbd>${UI.mode === "key" ? "Esc" : tacFaceKey("b")}</kbd>${t("tac-done")}</button>`
    + `<div class="tac-power"><span>${t("tac-power")}</span><div class="gp-pow">${power}</div></div><div class="gp-side-body">${body}</div>`;
}

// 后备球员的排序 / 筛选 (游戏: 排序从右边滑出, Y 换升降; 筛选在中间, 这里只做「最佳位置」)
function tacOvlHtml(P) {
  if (P.overlay === "sort") {
    const s = P.sort || { k: "ovr", asc: true };
    return `<div class="gp-ovl sort" id="tac-ovl" data-nav-group="tac-ovl"><div class="gp-ovl-head"><h2 class="gp-title">${t("tac-sort")}</h2><span class="gp-ord">${s.asc ? "↑" : "↓"}</span></div>`
      + `<div class="gp-mlist">${[["name", "tac-sort-name"], ["pos", "tac-sort-pos"], ["ovr", "tac-sort-ovr"], ["slot", "tac-sort-slot"]].map(([k, l]) =>
        `<button class="gp-opt${s.k === k ? " on" : ""}" data-k="s-${k}" data-act="tac-sort" data-v="${k}"${s.k === k ? " data-nav-default" : ""}><span>${t(l)}</span>${s.k === k ? `<i class="gp-check" aria-hidden="true">✓</i>` : ""}</button>`).join("")}</div>`
      + `<div class="gp-ovl-foot"><button class="gp-key" data-act="tac-ovl-close" data-sound="back"><kbd>${UI.mode === "key" ? "Esc" : tacFaceKey("b")}</kbd>${t("tac-cancel")}</button>`
      + `<button class="gp-key" data-act="tac-sort-ord"><kbd>${tacFaceKey("y")}</kbd>${t("tac-sort-order")}</button></div></div>`;
  }
  if (P.overlay === "filter") {
    const on = new Set(P.posF || []);
    return `<div class="gp-ovl filter" id="tac-ovl" data-nav-group="tac-ovl"><div class="gp-ovl-head"><h2 class="gp-title">${t("tac-filter-pos")}</h2>`
      + `<button class="gp-key" data-act="tac-fpos-reset"${on.size ? "" : " disabled"}><kbd>${tacFaceKey("y")}</kbd>${t("tac-filter-reset")}</button></div><p class="gp-desc">${t("tac-filter-hint")}</p>`
      + `<div class="gp-pos">${TAC_POS_ORDER.map((c, i) => `<button class="gp-opt${on.has(c) ? " on" : ""}" data-k="p-${c}" data-act="tac-fpos" data-v="${c}" aria-pressed="${on.has(c)}"${i === 0 ? " data-nav-default" : ""}>`
        + `<i class="gp-radio" aria-hidden="true"></i><span>${esc(posL(c))}</span></button>`).join("")}</div>`
      + `<div class="gp-ovl-foot"><button class="gp-opt gp-wide" data-k="p-done" data-act="tac-ovl-close"><span>${t("tac-filter-done")}</span></button></div></div>`;
  }
  return "";
}

// 从战术 / 球队菜单进的那几页 (场上指令三个阶段、更衣室) 头上: 「‹ 战术」退回菜单 + 这一页的名字 (R-196)
const tacSubHead = (back, title) => `<div class="tac-subhead"><button class="gp-back" data-act="tac-tab-back" data-sound="back">‹ ${esc(t(back))}</button><h2 class="gp-title">${esc(title)}</h2></div>`;
// B / 「‹ 战术」: 从这几页回到首发, 左栏停在打开它的那一项
function tacTabBack() {
  const h = tacHost();
  if (!h || !tacPage || h.ui.tab === "lineup") return false;
  const from = h.ui.tab;
  tacPage.lv = from === "room" ? "team" : "tactics";
  tacPage.fk = null;
  Promise.resolve(renderTab(h, "lineup", -1)).then(() => {
    const el = $(`#modal [data-k="${from === "room" ? "k-room" : "t-" + from}"]`);
    if (el && UI.mode !== "pointer") UI.focus(el, true);
  });
  return true;
}
function tacPlanHtml(P) {
  const C = tacCtx(P);
  const lv = P.lv || "root", ovl = P.overlay ? " inert" : "";
  return `<div class="tac-plan lv-${lv}${P.overlay ? " ovl" : ""}" data-nav-sides>`
    + `<section class="panel tac-menu" id="tac-menu" data-nav-group="tac-menu"${ovl}>${tacLeftHtml(P, C)}</section>`
    + `<section class="panel tac-board" id="tac-left" data-nav-group="tac-xi"${ovl}>${tacBoardHtml(P, C)}</section>`
    + `<section class="panel tac-rside" id="tac-right"${ovl}>${tacSideHtml(P, C)}</section>${tacOvlHtml(P)}</div>`;
}

// 局部重画 (焦点不在那一块里时用, 不打断手柄): 左栏 / 球场 / 右栏
function tacPatch(...parts) {
  const P = tacPage, plan = $("#modal .tac-plan");
  if (!P || !plan) return;
  const C = tacCtx(P);
  plan.className = `tac-plan lv-${P.lv || "root"}${P.overlay ? " ovl" : ""}`;
  if (parts.includes("left")) { $("#tac-menu").innerHTML = tacLeftHtml(P, C); UI.prepScrollers && UI.prepScrollers($("#tac-menu")); }
  if (parts.includes("board")) $("#tac-left").innerHTML = tacBoardHtml(P, C);
  if (parts.includes("side")) $("#tac-right").innerHTML = tacSideHtml(P, C);
}
// 整页原地重画以后把焦点放到 sel 上 (换层的时候: 进去落在第一项, 退出来落回打开它的那一项)
async function tacRedraw(sel) {
  await openTactics("replace", true);
  if (!sel || UI.mode === "pointer") return;
  requestAnimationFrame(() => { const el = $(`#modal ${sel}`); if (el) UI.focus(el, true); });
}
const TAC_LV_FIRST = { tactics: '[data-k="t-form"]', team: ".gp-mlist .gp-mi:not([disabled])", subs: '[data-spot="sub:0"]', res: ".gp-grid .gp-card", formation: null };
const TAC_LV_OPENER = { tactics: '[data-k="m-tactics"]', team: '[data-k="m-team"]', subs: '[data-k="m-subs"]', res: '[data-k="m-res"]', formation: '[data-k="t-form"]' };
function tacGo(lv) {
  const P = tacPage;
  if (!P) return;
  if (lv === "formation") { P.formBase = P.formation; P.formBaseXi = [...P.xi]; }
  P.lv = lv;
  P.fk = null;
  tacRedraw(lv === "formation" ? `[data-k="f-${CSS.escape(P.formation)}"]` : TAC_LV_FIRST[lv]);
}
// B: 关排序 / 筛选 > 放下拿着的人 > 退一层 (阵型没确认就退回原来的) > 最外层 = 完成。不是首发标签返回 false
function tacBack() {
  const P = tacPage;
  if (!P || !tacOnLineup()) return false;
  if (P.overlay) { const k = P.overlay; P.overlay = null; tacRedraw(`[data-k="r-${k === "sort" ? "sort" : "filter"}"]`); return true; }
  if (P.sel != null) { const s = tacSpotOf(P, P.sel); P.sel = null; tacRedraw(s.t === "xi" ? `[data-spot="xi:${s.i}"]` : s.t === "sub" ? `[data-spot="sub:${s.j}"]` : null); return true; }
  const lv = P.lv || "root";
  if (lv === "formation") {
    P.formation = P.formBase;
    P.xi = P.formBaseXi;
    P.lv = "tactics";
    tacRedraw(TAC_LV_OPENER.formation);
    return true;
  }
  if (lv !== "root") { P.lv = "root"; P.fk = null; tacRedraw(TAC_LV_OPENER[lv]); return true; }
  tacDone();
  return true;
}
// 完成 (游戏的 B): 改过就保存, 然后离开
async function tacDone() {
  const P = tacPage;
  if (!P) return;
  if (tacDirty(P)) {
    await tacSave();
    if (tacPage) return;   // 没存成 (报错): 留在页面上
  }
  tacPage = null;
  goBack();
}
// 焦点 / 鼠标指到哪, 右栏跟着换; 阵型列表里指到哪个就先按哪个摆; 拿着人从替补 / 后备网格移到球场上, 左栏收回根菜单
function tacFocusFollow(e) {
  const P = tacPage;
  if (!P || !currentView || !currentView.tac || !tacOnLineup()) return;
  const el = e.target && e.target.closest && e.target.closest("#modal .tac-plan [data-tp], #modal .tac-plan [data-k]");
  if (!el || el.closest("#tac-ovl")) return;
  const fk = el.dataset.tp ? { pid: Number(el.dataset.tp) } : { k: el.dataset.k };
  if (P.fk && P.fk.pid === fk.pid && P.fk.k === fk.k) return;
  P.fk = fk;
  const parts = ["side"];
  if (fk.k && fk.k.startsWith("f-") && (P.lv === "formation") && P.formation !== fk.k.slice(2)) {
    P.formation = fk.k.slice(2);
    P.xi = tacRemap(P.formBaseXi, tacCodes(P), new Map(P.tr.squad.map((p) => [p.pid, p])));
    parts.push("board");
    for (const b of document.querySelectorAll("#tac-menu .gp-mi")) b.classList.toggle("on", b === el);
  }
  if ((P.lv === "subs" || P.lv === "res") && el.closest(".gp-pitch") && e.type === "focusin") { P.lv = "root"; parts.push("left"); }
  tacPatch(...parts);
  const y = $("#tac-ykey");
  if (y) y.disabled = fk.pid == null;
}
document.addEventListener("focusin", tacFocusFollow);
document.addEventListener("mouseover", tacFocusFollow);
async function openTactics(nav = "push", reuse = false, tab = null) {
  const seq = ++openSeq;
  // 场上指令的状态和目录跟着一起拿 (开过门才拿, R-133); 拿不到就只有首发和更衣室
  const miSt = gate.open ? api(`/api/instructions/state${mi ? "" : "?catalog=1"}`).catch(() => null) : null;
  if (!(reuse && tacPage)) {
    try {
      const tr = await api("/api/tactics");
      if (seq !== openSeq) return;
      let xi = tr.xi.length ? [...tr.xi] : [...tr.squad].sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99)).slice(0, 11).map((p) => p.pid);
      // 自动阵容按建队的槽位摆, 和显示的阵型常对不上 (R-66 的老问题): 打开时先对好号位 (R-68), 算作没改动 ——
      // 以前一动一个人, 全队突然冒出一片错线
      if (tr.mode !== "manual") xi = tacRemap(xi, tr.preset_slots[tr.formation] || tr.slots, new Map(tr.squad.map((p) => [p.pid, p])));
      tacPage = { tr, formation: tr.formation, xi, bench: [...(tr.subs || [])], sel: null };
      tacBench(tacPage);
      tacPage.orig = { formation: tr.formation, xi: xi.join(","), bench: tacPage.bench.join(",") };
    } catch (e) {
      return toast(e.message);
    }
  } else if (seq !== openSeq) return;
  const st = await miSt;
  if (seq !== openSeq) return;
  if (st) miInit(st);
  delete $("#modal").dataset.player;
  const mine = state.career.user_team;
  const P = tacPage;
  const reqN = P.tr.room ? P.tr.room.list.filter((r) => r.request).length : 0;
  // 场上指令 (R-130) 的三个标签: 开过门才有 (R-133); 比赛进行中打开就停在「控球时」
  const withMi = !!(gate.open && mi);
  const first = tab || (withMi && mi.v.status === "match" ? "in_possession" : "lineup");
  const view = { label: () => t("tac-title"), reopen: (n) => openTactics(n, true, view.ui.tab), ui: { tab: first }, tac: true, mi: withMi,
    hideTabs: true,   // R-196: 没有标签条, 也不用 LT / RT; 三个阶段在「战术」菜单里, 更衣室在「球队」菜单里
    tabs: [
      { k: "lineup", label: t("tac-xi"), html: () => tacPlanHtml(P) },
      ...(withMi ? MI_PHASES.map((ph) => ({ k: ph, label: t("mi-phase-" + ph), html: () => tacSubHead("tac-title", t("mi-phase-" + ph)) + miBoardHtml(ph) })) : []),
      ...(P.tr.room ? [{ k: "room", label: t("tab-room") + (reqN ? ` <span class="n">${reqN}</span>` : ""), html: () => tacSubHead("tac-m-team", t("tab-room")) + roomHtml(P.tr.room) }] : []),
    ] };
  openModal(glowHtml(mine) + pageHead(t("tac-title"), esc(teamName(mine)), withMi ? `<span id="mi-status">${miStatusHtml()}</span>` : ""), true, view, nav);
  if (withMi) miPoll();
}
// 更衣室里的操作 (R-79): 在战术页里就只换底数据、草稿保留 (同承诺出场), 不然走 mkAct
function roomAct(path, body, okText) {
  return currentView && currentView.tac && tacPage ? tacRoomAct(path, body, okText) : mkAct(path, body, okText);
}
function tacPromise(pid, who) {   // 战术页内承诺 (R-67)
  return tacRoomAct("/api/morale/promise", { pid }, (r) => tf("rm-ok", { p: who, m: Math.round(r.mood) }));
}
async function tacRoomAct(path, body, okText) {   // 战术页内的更衣室操作: 成功后只换底数据, 草稿保留
  if (busy || !tacPage) return;
  busy = true;
  try {
    const r = await api(path, body);
    if (r.result && r.result.ok) {
      state = r.state;
      tacPage.tr = await api("/api/tactics");
      render();
      toast(okText(r.result), 3000, true);
      openTactics("replace", true);
    } else {
      toast(mkWhy(r.result || {}));
    }
  } catch (e) {
    toast(e.message);
  } finally {
    busy = false;
  }
}
// 存完以后写进游戏没有 (首发超人、战术页共用): 游戏没开 -> 开球前写; 写失败 -> 说原因
function ingameTail(g) {
  return !g ? t("sx-later") : g.error ? tf("sx-failed", { e: igErr(g.error) }) : tf("sx-applied", { ms: g.reload_ms ?? "-" });
}
async function tacSave() {
  if (busy || !tacPage) return;
  const P = tacPage, byPid = new Map(P.tr.squad.map((p) => [p.pid, p]));
  if (!tacDirty(P)) return UI.sound("edge");
  const v = tacValidate(P.xi, tacCodes(P), byPid);
  if (v.errors.length) return toast(v.errors[0]);
  busy = true;
  try {
    const r = await api("/api/tactics", { formation: P.formation, xi: P.xi, bench: P.bench });
    state = r.state;
    render();
    const w = (r.result && r.result.warns) || [];
    toast(w.length ? w.map((x) => { const p = byPid.get(P.xi[x.slot]); return tf("tac-warn-line", { n: p ? dispPlayer(p).main : "?", c: x.want }); }).join("；") : `${t("tac-saved")} · ${ingameTail(r.ingame)}`, w.length || (r.ingame && r.ingame.error) ? 6000 : 3000,
      !w.length && !(r.ingame && r.ingame.error));   // 写进游戏失败不打勾 (R-116)
    tacPage = null;
    if (currentView) currentView.reopen("replace");
  } catch (e) {
    toast(e.message);
  } finally {
    busy = false;
  }
}
// 自动轮换 (R-182): 用现在选的阵型开; 首发每场由服务端按体能和心情现排, 草稿扔掉
async function tacRot() {
  if (busy || !tacPage) return;
  const P = tacPage;
  if (tacDirty(P) && !(await askConfirm(t("tac-leave"), t("tac-leave-yes"), true))) return;
  busy = true;
  try {
    const r = await api("/api/tactics/rotate", { formation: P.formation });
    state = r.state;
    render();
    toast(`${tf("tac-rot-done", { f: P.formation })} · ${ingameTail(r.ingame)}`, 4000, !(r.ingame && r.ingame.error));
    tacPage = null;
    if (currentView) currentView.reopen("replace");
  } catch (e) {
    toast(e.message);
  } finally {
    busy = false;
  }
}
async function tacAuto() {
  if (busy || !tacPage) return;
  if (!(await askConfirm(t("tac-auto-confirm"), t("tac-auto-back"), true))) return;
  busy = true;
  try {
    const r = await api("/api/tactics/auto", {});
    state = r.state;
    render();
    toast(`${t("tac-auto-done")} · ${ingameTail(r.ingame)}`, 3000);
    tacPage = null;
    if (currentView) currentView.reopen("replace");
  } catch (e) {
    toast(e.message);
  } finally {
    busy = false;
  }
}

// 更衣室 (R-49, R-67 起嵌在战术页底): 默契条、每个人的心情 / 状态 / 磨合, 承诺出场
function roomHtml(a) {
  const mine = state.career.user_team;
  const moodCls = (m) => (m < a.request ? "inj" : m < 45 ? "ban" : m >= 65 ? "up" : "");
  const sgnF = (x) => (Math.abs(x) < 0.05 ? `<span class="muted">0</span>` : `<span class="gdelta ${x > 0 ? "up" : "down"}">${x > 0 ? "+" : "−"}${Math.abs(x).toFixed(1)}</span>`);
  const promiseAct = (r) => (r.promise ? `<span class="fit-tag">${tf("rm-promised", { p: r.promise.p, n: a.promise_need })}</span>`
    : r.promised ? `<span class="muted">${t("rm-promise-used")}</span>`
    : `<button class="pill" data-act="rm-promise" data-pid="${r.pid}" data-who="${pname(r)}">${t("rm-promise")}</button>`);
  // 提了转会要求 (R-79): 放他走 / 不放 (挂了牌、消极了就不再给按钮)
  const reqAct = (r) => (!r.request || r.listed || r.sulk ? ""
    : `<button class="pill" data-act="rm-let-go" data-pid="${r.pid}" data-who="${pname(r)}">${t("rm-let-go")}</button> `
      + `<button class="pill" data-act="rm-refuse" data-pid="${r.pid}" data-who="${pname(r)}">${t("rm-refuse")}</button> `);
  const act = (r) => reqAct(r) + promiseAct(r);
  const reqTags = (r) => (!r.request ? "" : `<span class="fit-tag inj">${t("rm-request")}</span>`
    + (r.sulk ? `<span class="fit-tag inj">${t("rm-sulk")}</span>` : r.listed ? `<span class="fit-tag">${t("rm-listed")}</span>`
      : r.promise ? "" : `<span class="fit-tag ban">${tf("rm-wait", { n: r.wait || 0, m: a.req_wait })}</span>`));
  const list = a.list.length ? `<table><tr><th></th><th>${t("th-player")}</th><th>${t("th-pos")}</th><th>${t("th-role")}</th><th class="num">${t("rm-mood")}</th>
    <th class="num">${t("rm-form")}</th><th class="num">${t("rm-games")}</th><th></th></tr>
    ${a.list.map((r) => `<tr${r.request ? ' class="mine"' : ""}><td>${face(r.pid, mine)}</td><td>${pname(r)}${reqTags(r)}</td>
      <td>${esc(posL(r.position))}</td><td>${t("rl-" + r.squad_role)}</td>
      <td class="num"><span class="fit-tag ${moodCls(r.mood)}">${r.mood}</span></td><td class="num">${sgnF(r.form)}</td>
      <td class="num">${Math.min(r.games, a.chem_games)}/${a.chem_games}</td><td class="num">${act(r)}</td></tr>`).join("")}</table>` : `<div class="empty">${t("rm-empty")}</div>`;
  const pctC = Math.round(a.chem * 100);
  return `${a.cfg_error ? `<p class="hero-note buff">${tf("rm-cfg-error", { e: esc(a.cfg_error) })}</p>` : ""}
    <p class="hero-note tr-rule">${tf("rm-note", { f: a.form_max, r: a.request, g: a.promise_games, n: a.promise_need })}</p>
    ${a.list.some((r) => r.request) ? `<p class="hero-note tr-rule">${tf("rm-req-note", { w: a.req_wait, f: a.sulk_form, t: a.sulk_train })}</p>` : ""}
    ${fillPanel(list, `<h2 class="panel-head">${t("tab-room")} · ${tf("rm-chem", { x: pctC })} <span class="muted">${tf("rm-chem-note", { n: a.chem_games, p: a.chem_pen })}</span></h2>${gbar(pctC, 100)}`)}`;
}

// 青训营 (R-48): 这个夏窗来的孩子, 挑谁提拔
function academyHtml(a) {
  const mine = state.career.user_team;
  const list = a.list.length ? `<table><tr><th></th><th>${t("th-player")}</th><th>${t("th-pos")}</th><th class="num">${t("th-age")}</th><th class="num">${t("th-ovr")}</th><th class="num">${t("th-pot")}</th><th></th></tr>
    ${a.list.map((r) => `<tr><td>${face(r.pid, mine)}</td><td>${pname(r)}</td><td>${esc(posL(r.position))}</td><td class="num">${r.age ?? ""}</td><td class="num">${r.overall ?? ""}</td>
      <td class="num">${gradeTag(r.grade)}</td><td class="num"><button class="pill primary" data-act="ac-promote" data-pid="${r.pid}" data-who="${pname(r)}"${a.open && a.squad < a.max ? "" : " disabled"}>${t("ac-promote")}</button></td></tr>`).join("")}</table>`
    : `<div class="empty">${t(a.open ? "ac-empty" : "ac-closed")}</div>`;
  return `<p class="hero-note tr-rule">${tf("ac-note", { n: a.n })}</p>
    ${fillPanel(list, `<h2 class="panel-head">${t("ac-head")} <span class="muted">${tf("ac-squad", { a: a.squad, b: a.max })}</span></h2>`)}`;
}

// 成长榜: 全队按联赛里涨了多少排
function growTable(rows) {
  const mine = state.career.user_team;
  const sorted = [...rows].sort((a, b) => b.grow - a.grow || b.season_points - a.season_points);
  return `<table><tr><th></th><th>${t("th-player")}</th><th>${t("th-pos")}</th><th class="num">${t("th-age")}</th><th>${t("th-role")}</th><th class="num">${t("th-ovr")}</th>
    <th class="num">${t("th-grow")}</th><th class="num">${t("th-season-pts")}</th><th class="num">${t("th-pot")}</th><th>${t("th-xp")}</th><th>${t("tr-in")}</th></tr>
    ${sorted.map((r) => `<tr><td>${face(r.pid, mine)}</td><td>${pname(r)}</td><td>${esc(posL(r.position))}</td><td class="num">${r.age ?? ""}</td><td>${roleTag(r.role)}</td>
      <td class="num">${r.overall ?? ""}</td><td class="num">${gdelta(r.grow) || `<span class="muted">–</span>`}</td><td class="num">${r.season_points ? "+" + r.season_points : ""}</td>
      <td class="num">${gradeTag(r.grade)}</td><td class="xpcell">${gbar(r.xp, r.xp_need)}</td>
      <td>${r.training ? `${skillName(r.training)} <span class="muted">${pct(r.training)}%</span>` : ""}</td></tr>`).join("")}</table>`;
}

// 老带新: 左边队里的导师, 右边新人跟着谁踢、踢了几场、这季涨了多少
function mentorHtml(rows, tr) {
  const mine = state.career.user_team;
  const mentors = rows.filter((r) => r.mentor).sort((a, b) => ROLE_ORDER.indexOf(b.role) - ROLE_ORDER.indexOf(a.role));
  const youth = rows.filter((r) => (r.age ?? 99) <= tr.aura_age).sort((a, b) => b.mentor_times - a.mentor_times || a.age - b.age);
  // 为什么能带人: 巨星 / 传奇写身份, 不然写「队长」或「会队长技能」
  const why = (r) => (r.mentor === "role" ? roleTag(r.role) : `<span class="tag">${t("mw-" + r.mentor)}</span>`);
  const left = mentors.length ? `<div class="gr-mentors">${mentors.map((r) => `<div class="gr-mentor">${face(r.pid, mine)}<span>${pname(r)}</span>${why(r)}</div>`).join("")}</div>`
    : `<div class="empty">${t("tr-no-mentors")}</div>`;
  const right = youth.length ? `<table><tr><th></th><th>${t("th-player")}</th><th class="num">${t("th-age")}</th><th>${t("th-mentor")}</th><th class="num">${t("th-season-pts")}</th><th class="num">${t("th-pot")}</th></tr>
    ${youth.map((r) => `<tr><td>${face(r.pid, mine)}</td><td>${pname(r)}${roleTag(r.role)}</td><td class="num">${r.age}</td>
      <td>${r.mentors.length ? `${pname(r.mentors[0])} <span class="muted">${tf("gr-mentor-n", { n: r.mentor_times })}</span>` : `<span class="muted">${t("tr-no-mentor")}</span>`}</td>
      <td class="num">${r.season_points ? "+" + r.season_points : ""}</td><td class="num">${gradeTag(r.grade)}</td></tr>`).join("")}</table>`
    : `<div class="empty">${tf("tr-no-youth", { a: tr.aura_age })}</div>`;
  return `<p class="hero-note tr-rule">${tf("tr-aura-rule", { a: tr.aura_age, m: tr.aura_mult })}</p>
    <div class="cols mentor-cols" data-nav-sides>${fillPanel(left, `<h2 class="panel-head">${t("tr-mentors")}</h2>`)}${fillPanel(right, `<h2 class="panel-head">${t("tr-youth")}</h2>`)}</div>`;
}

// 主页「训练」: 在练的人和进度, 这季你的队进步最多的三个人
function heroTraining() {
  const tr = state.training, mine = state.career.user_team;
  const rows = tr.list.map((x) => `<div class="tr-row">${face(x.pid, mine)}<div class="grow"><div>${pname(x)} <span class="muted">${skillName(x)}</span></div>${gbar(x.prog, x.need)}</div><span class="n">${pct(x)}%</span></div>`).join("");
  const risers = tr.risers.map((x) => `<div class="tr-row">${face(x.pid, mine)}<div class="grow">${pname(x)}${roleTag(x.role)}</div><span class="n up">${tf("pts-n", { n: x.ps })}</span></div>`).join("");
  const base = `<div class="hero-panel scroller">${rows ? `<h2 class="panel-head">${t("tr-in")}</h2>${rows}` : ""}
      ${risers ? `<h2 class="panel-head${rows ? " sub-head" : ""}">${t("tr-risers")}</h2>${risers}` : ""}
      ${rows || risers ? "" : `<div class="empty">${t("tr-hero-empty")}</div>`}</div>`;
  // 按 X (R-137): 青训营; 转世世界没有青训营, 换成全队本季成长榜
  const ac = tr.academy;
  const kids = ac ? ac.list.map((r) => `<div class="tr-row">${face(r.pid, mine)}<div class="grow">${pname(r)} <span class="muted">${esc(posL(r.position))} · ${r.age ?? ""}</span></div>${gradeTag(r.grade)}<span class="n">${r.overall ?? ""}</span></div>`).join("") : "";
  const grow = (tr.grow || []).map((x) => `<div class="tr-row">${face(x.pid, mine)}<div class="grow">${pname(x)}${roleTag(x.role)}</div><span class="n up">${tf("pts-n", { n: x.ps })}</span></div>`).join("");
  const off = t(ac ? "tab-academy" : "tr-x-grow");
  const alt = ac ? xPanel(`${t("tab-academy")} <span class="muted">${tf("ac-squad", { a: ac.squad, b: ac.max })}</span>`, kids || xEmpty(ac.open ? "ac-empty" : "ac-closed"))
    : tr.grow ? xPanel(t("tr-x-grow"), grow || xEmpty("tr-hero-empty")) : "";
  return heroInfo(`<div class="hero-kicker">${t("tr-title")}</div>
    <h1 class="hero-title">${tr.used ? tf("tr-hero-n", { n: tr.used }) : t("tr-hero-none")}</h1>
    <div class="hero-meta">${tf("tr-slots", { a: tr.used, b: tr.slots })}</div>
    <div class="hero-actions"><button class="pill pad-dup" data-act="open-training">${t("tr-title")}</button>${sideBtn("hub-training", base, alt, off, t("tr-x-base"))}</div>
    <p class="hero-note">${t("tr-sub")}</p>`)
    + sideFlip("hub-training", base, alt, off, t("tr-x-base"));
}

// 开练 / 停练: 存档改完原地重画 (训练中心停在同一个人上), 主页图块也跟着变
async function trainAct(path, body, msg) {
  if (busy) return;
  busy = true;
  try {
    state = await api(path, body);
    lastEvent = state.event_id;
    render();
    if (currentView) currentView.reopen("replace");
    if (msg) toast(msg, 3000);
  } catch (e) {
    toast(e.message);
  } finally {
    busy = false;
  }
}

// 往季的人员变动 (R-24): 全世界退役 / 离开 / 新人各多少, 你的队走了谁、来了谁
function seasonLifeHtml(l) {
  if (!l) return "";
  const row = (x) => `<div class="tr-row">${face(x.pid)}<div class="grow">${pname(x)} <span class="muted">${esc(posL(x.position))} · ${x.age ?? "-"}</span></div></div>`;
  return `<h2 class="panel-head sub-head">${t("sl-title")}</h2><div class="muted">${tf(l.reborn && !l.new ? "sl-counts-rw" : "sl-counts", { r: l.retired, l: l.left, n: l.new, b: l.reborn || 0 })}</div>
    ${l.mine_out.length ? `<h4 class="sl-h">${t("sl-out")}</h4>${l.mine_out.map(row).join("")}` : ""}
    ${l.mine_in.length ? `<h4 class="sl-h">${t("sl-in")}</h4>${l.mine_in.map(row).join("")}` : ""}`;
}

// 往季的成长: 全联赛进步最多的五个, 你的队每个涨了的人, 你的人练成 / 自学的技能和老将的衰退
function seasonGrowthHtml(g) {
  if (!g) return "";
  const row = (x, extra = "") => `<div class="tr-row">${face(x.pid)}<div class="grow"><div>${pname(x)}${roleTag(x.role)}</div>${extra}</div><span class="n up">${tf("pts-n", { n: x.ps })}</span></div>`;
  const top = g.top.slice(0, 5).map((x) => row(x)).join("");
  const mine = g.mine.map((x) => row(x, `<div class="muted">${gainText(countsToKeys(x.d))}</div>`)).join("");
  const ev = g.events.map((e) => `<div class="fit-ev">${e.k === "skill" ? `<span class="fit-tag learn">${t("ge-tag-skill")}</span>${tf("ge-skill", { p: `<b>${pname(e)}</b>`, k: skillName(e) })}`
    : e.k === "pos" ? `<span class="fit-tag learn">${t("tr-pos-title")}</span>${tf("nw-grow_pos", { p: `<b>${pname(e)}</b>`, k: skillName(e) })}`
    : `<span class="fit-tag inj">${t("gr-stage")}</span>${pname(e)} · ${gainText(e.lost, "-")}`}</div>`).join("");
  return `${top ? `<h2 class="panel-head sub-head">${t("sg-top")}</h2>${top}` : ""}
    ${mine || ev ? `<h2 class="panel-head sub-head">${t("sg-mine")}</h2>${mine}${ev ? `<div class="fit-evs">${ev}</div>` : ""}` : ""}`;
}

function playerRows(players) {
  return `<table><tr><th></th><th>${t("th-player")}</th><th>${t("th-pos")}</th><th class="num">${t("th-rating1")}</th><th class="num">${t("th-goals")}</th><th class="num">${t("th-shots")}</th>
    <th class="num">${t("th-passes")}</th><th class="num">${t("th-tackles")}</th><th class="num">${t("th-int")}</th><th class="num">${t("th-cards")}</th></tr>
    ${players.map((p) => {
      // 红黄牌以完整统计为准: 旧宿主的导出 actions 里没有牌, 存档里记成了 0, 原始计数里有
      const cards = p.stats ? { yellow_cards: p.stats.yellow_cards || 0, red_cards: p.stats.red_cards || 0 } : p;
      // 换人 (实踢的导出、R-149 模拟赛都有): 替补上场 / 被换下
      const sub = p.sub === "on" ? `<span class="tag sub-on">${t("rp-sub-on")}</span>` : p.sub === "off" ? `<span class="tag">${t("rp-sub-off")}</span>` : "";
      return `<tr class="prow" tabindex="0" aria-expanded="false" title="${t("stats-row-hint")}"><td>${face(p.pid, p.team)}</td><td>${esc(dispPlayer(p).main)}${sub}</td><td>${esc(posL(p.position))}</td>
      <td class="num">${ratingBadge(p.rating)}</td><td class="num">${p.goals || ""}</td>
      <td class="num">${p.shots ? `${p.shots_on_target}/${p.shots}` : ""}</td>
      <td class="num">${p.passes ? `${p.passes_completed}/${p.passes}` : ""}</td>
      <td class="num">${p.tackles || ""}</td><td class="num">${p.interceptions || ""}</td><td class="num">${cardsBadge(cards)}</td></tr>
      <tr class="pdetail" hidden><td colspan="10">${playerStatsHtml(p.stats || {})}</td></tr>`;
    }).join("")}
  </table>`;
}

function leanReport(f, players, scorerList) {
  const col = (tid) => {
    const ast = players.filter((p) => p.team === tid && p.assists > 0).map((p) => `<div>${esc(dispPlayer(p).main)}${p.assists > 1 ? `<span class="x">×${p.assists}</span>` : ""}</div>`).join("");
    return `<div class="rp-col">${scorerList(tid) || `<div class="muted">${t("no-goals")}</div>`}${ast ? `<div class="rp-ast"><em>${t("th-assists")}</em>${ast}</div>` : ""}</div>`;
  };
  const goals = `<div class="scorers"><div class="sc-team">${emblem(f.home, "sm")}${esc(teamName(f.home))}</div><div class="sc-team">${emblem(f.away, "sm")}${esc(teamName(f.away))}</div>${col(f.home)}${col(f.away)}</div>`;
  if (!players.length) return `<div class="cols rp-one">${fillPanel(goals, `<h2 class="panel-head">${t("goals-list")}</h2>`)}</div>`;
  const rows = players.map((p) => {
    const hot = p.goals || p.assists;
    const sub = p.sub === "on" ? `<span class="tag sub-on">${t("rp-sub-on")}</span>` : "";
    return `<tr class="${hot ? "hot" : ""}"><td class="rp-pos">${esc(posL(p.position))}</td><td>${esc(dispPlayer(p).main)}${sub}</td><td class="num">${p.goals || ""}</td><td class="num">${p.assists || ""}</td></tr>`;
  }).join("");
  const roster = `<table class="rp-table"><tr><th>${t("th-pos")}</th><th>${t("th-player")}</th><th class="num">${t("th-goals")}</th><th class="num">${t("th-assists")}</th></tr>${rows}</table>`;
  const mineTid = players[0].team;
  return `<div class="cols report-sum" data-nav-sides>${fillPanel(goals, `<h2 class="panel-head">${t("goals-list")}</h2>`)}
    ${fillPanel(roster, `<h2 class="panel-head">${emblem(mineTid, "sm")}${esc(teamName(mineTid))} · ${t("rp-played")}</h2>`)}</div>`;
}

// 战报: 页头是比分 (两队可点进球队页), 下面分标签 —— 概况 (进球、本场最佳、主要数据) / 比赛统计 / 两队各一页球员
async function openReport(fid, nav = "push") {
  const seq = ++openSeq;
  let f;
  try {
    f = await api("/api/fixture/" + encodeURIComponent(fid));
  } catch (e) {
    holdCounts = false;          // 战报没开成: 主页的数别一直憋着不滚
    playCounts();
    return toast(e.message);
  }
  if (seq !== openSeq) return;
  delete $("#modal").dataset.player;
  statNames = f.stat_names || statNames;
  const r = f.result;
  const mine = state.career.user_team;
  // 「模拟这场」后自己打开的战报: 比分一个个砸下来 (点比分进来的已经有比分飞过来的形变, 不再叠一层)
  const reveal = r && nav === "push" && !UI.reduced && !(activated && activated.isConnected && activated.matches("[data-fixture]"));
  if (reveal) setTimeout(() => UI.sound("lock"), 700);
  // 比分压在最上面, 哪一轮 / 怎么来的放比分下面 (R-69, 和页头一样不在标题上方加小眉标)
  const head = glowHtml([f.home, f.away]) + `<div class="report-head${reveal ? " reveal" : ""}">
      <div class="team home" tabindex="0" role="button" data-team="${f.home}"><span>${esc(teamName(f.home))}</span>${emblem(f.home, "lg")}</div>
      <div class="score morph-target">${r ? `<span class="d">${r.home_goals}</span><i>–</i><span class="d">${r.away_goals}</span>` : t("vs")}</div>
      <div class="team away" tabindex="0" role="button" data-team="${f.away}">${emblem(f.away, "lg")}<span>${esc(teamName(f.away))}</span></div>
    </div><div class="report-kicker">${f.comp ? `${compBadge(f.comp, "xs")}${esc(fxLabel(f))} · ${esc(fmtDate(f.date))}` : tf("round-tag", { n: f.round })}${r ? ` · ${sourceTag(r.source)}` : ""}${f.buff ? ` · <span class="buff-tag">${f.buff.mode === "fierce" ? t("buff-tag-fierce") : tf("buff-tag", { d: f.buff.delta })}</span>` : ""}</div>${f.comp && tieNote(f) ? `<div class="report-tie">${tieNote(f)}</div>` : ""}${r && r.pre ? preOddsHtml(r) : ""}`;
  const score = r ? `${r.home_goals}-${r.away_goals}` : "VS";
  const view = { label: () => `${teamName(f.home)} ${score} ${teamName(f.away)}`, reopen: (n) => openReport(fid, n), tabs: [] };
  if (!r) {
    openModal(head + pageBody(`<section class="panel"><div class="empty">${t("no-results")}</div></section>`), true, { ...view, tabs: null }, nav);
    return;
  }
  const players = r.players || [];
  // 对方送的乌龙 (R-174): 记分牌比球员进球多出来的, 不知道是谁踢进的, 记在占便宜的那一队下面
  const ogFor = (tid) => (r.own_goals || [0, 0])[tid === f.home ? 0 : 1] || 0;
  const scorerList = (tid) => r.scorers.filter((s) => s.team === tid).map((s) => `<div>${esc(dispPlayer(s).main)}${s.goals > 1 ? `<span class="x">×${s.goals}</span>` : ""}</div>`).join("")
    + (ogFor(tid) ? `<div class="muted">${t("own-goal")}${ogFor(tid) > 1 ? `<span class="x">×${ogFor(tid)}</span>` : ""}</div>` : "");
  const best = players.filter((p) => p.rating != null).sort((a, b) => b.rating - a.rating)[0];
  const motm = best ? `<div class="motm">${face(best.pid, best.team)}<div class="grow"><div class="hero-kicker">${t("motm")}</div>
      <div class="motm-name">${esc(dispPlayer(best).main)}</div><div class="teamline">${emblem(best.team, "sm")}${esc(teamName(best.team))} · ${esc(posL(best.position))}</div></div>${ratingBadge(best.rating)}</div>` : "";
  // 概况 (R-69): 进球按主客两栏、对着两队队名; 本场最佳下面是两队评分前三 —— 以前下半屏空着
  const topRated = (tid) => players.filter((p) => p.team === tid && p.rating != null && p !== best).sort((a, b) => b.rating - a.rating).slice(0, 3)
    .map((p) => `<div class="top-row">${face(p.pid, p.team)}<span class="grow">${esc(dispPlayer(p).main)} <span class="muted">${esc(posL(p.position))}</span></span>${ratingBadge(p.rating)}</div>`).join("");
  const tops = players.some((p) => p.rating != null) ? `<h3 class="sum-sub">${t("top-rated")}</h3><div class="sum-two">
      <div>${topRated(f.home) || `<div class="muted">–</div>`}</div><div>${topRated(f.away) || `<div class="muted">–</div>`}</div></div>` : "";
  // 手机版 (M3): 原生结算只给进球 / 助攻 / 出场, 没有评分和全套数据 —— 一页放下: 左边进球和助攻, 右边我方出场名单; 不再分“概况 / 两队”三个标签 (对方球员本来就没有)
  if (!r.full_stats && !players.some((p) => p.rating != null)) {
    view.tabs.push({ k: "sum", label: t("tab-summary"), html: () => leanReport(f, players, scorerList) });
    openModal(head, true, view, nav);
    return;
  }
  const keys = keyStatsHtml(f, r);
  const basic = r.full_stats ? "" : ` <span class="muted">${t("stats-basic-only")}</span>`;
  view.tabs.push({ k: "sum", label: t("tab-summary"), html: () => `<div class="cols report-sum" data-nav-sides>
    ${fillPanel(`<div class="scorers"><div class="sc-team">${emblem(f.home, "sm")}${esc(teamName(f.home))}</div><div class="sc-team">${emblem(f.away, "sm")}${esc(teamName(f.away))}</div>
      <div>${scorerList(f.home) || `<div class="muted">${t("no-goals")}</div>`}</div><div>${scorerList(f.away) || `<div class="muted">${t("no-goals")}</div>`}</div></div>${motm}${tops}
      ${players.length ? (r.source === "manual" ? `<div class="muted manual-note">${t("manual-sim")}</div>` : "") : `<div class="empty">${r.source === "sim" ? t("sim-only") : t("manual-only")}</div>`}${fitEventsHtml(r.fit)}${growEventsHtml(r.grow)}`, `<h2 class="panel-head">${t("goals-list")}</h2>`)}
    ${keys ? fillPanel(keys, `<h2 class="panel-head">${t("key-stats")}${basic}</h2>`) : ""}</div>` });
  const stats = matchStatsHtml(f, r);
  if (stats) view.tabs.push({ k: "stats", label: t("match-stats"), html: () => fillPanel(stats, `<h2 class="panel-head">${t("match-stats")}${basic}</h2>`) });
  if (players.length) {
    const side = (tid) => players.filter((p) => p.team === tid).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    const first = f.away === mine ? f.away : f.home;   // 我的队排前面
    for (const tid of [first, first === f.home ? f.away : f.home]) {
      view.tabs.push({ k: "t" + tid, label: `${emblem(tid, "sm")}${esc(teamName(tid))}`,
        html: () => fillPanel(playerRows(side(tid)), `<h2 class="panel-head">${emblem(tid)}${esc(teamName(tid))} <span class="muted">${t("stats-row-hint")}</span></h2>`),
        // 点球员那一行 (头像除外, 头像进球员页) 展开 / 收起他这场的全部数据
        after: (pane) => pane.querySelectorAll("tr.prow").forEach((tr) => tr.addEventListener("click", (e) => {
          if (e.target.closest("[data-pid]")) return;
          tr.nextElementSibling.hidden = !tr.nextElementSibling.hidden;
          tr.setAttribute("aria-expanded", !tr.nextElementSibling.hidden);
          UI.prepScrollers(pane);
        })) });
    }
  }
  openModal(head, true, view, nav);
}

// 战报页头下面: 赛前胜平负的概率 (模型算的, R-39); 赢的一方赛前不到 15% 标「爆冷」
const pctOf = (x) => `${Math.round(x * 100)}%`;
function preOddsHtml(r) {
  const [h, d, a] = r.pre;
  const win = r.home_goals > r.away_goals ? h : r.away_goals > r.home_goals ? a : null;
  return `<div class="report-pre">${tf("pre-odds", { h: pctOf(h), d: pctOf(d), a: pctOf(a) })}${win != null && win < UPSET_P ? ` <span class="fit-tag brk">${t("nt-upset")}</span>` : ""}</div>`;
}
const UPSET_P = 0.15;   // 和 league/sim.py 的 UPSET_P 一样

// 球队页 (手机版 M3): 我的队 = 独立大师联赛存档里的真实球员卡 (首发 / 替补 / 库存); 别的队 = 原生名单 (只有位置和品质档, 没有精确能力值)。
// 原 PC 版 (合同、身价、状态、荣誉) 留在下面 openTeamPc, M4 经营层再按需接回。
async function openTeam(tid, nav = "push") {
  if (!Number.isFinite(tid)) return;
  const seq = ++openSeq;
  let team;
  try {
    team = await api("/api/team/" + tid);
  } catch (e) {
    return toast(e.message);
  }
  if (seq !== openSeq) return;
  delete $("#modal").dataset.player;
  const tn = dispTeam(team);
  const view = { label: () => dispTeam(team).main, reopen: (n) => openTeam(tid, n), tabs: [] };
  const stars = (n) => `<span class="tier" title="${esc(t("tm-tier"))}">${"★".repeat(Math.max(1, Math.min(5, (n || 0) + 1)))}</span>`;
  const nameCell = (p) => `${esc(dispPlayer(p).main)}${p.kind ? `<span class="tag">${esc(p.kind)}</span>` : ""}`;
  const table = (rows) => {
    if (!rows.length) return `<div class="empty">–</div>`;
    return team.mine
      ? `<table class="rp-table sq-table sq-mine"><tr><th class="num">${t("th-num")}</th><th>${t("th-pos")}</th><th>${t("th-player")}</th><th class="num">${t("th-ovr")}</th><th class="num">${t("th-apps")}</th><th class="num">${t("th-goals")}</th><th class="num">${t("th-assists")}</th></tr>`
        + rows.map((p) => `<tr class="${p.goals || p.assists ? "hot" : ""}"><td class="num">${p.shirt ?? ""}</td><td class="rp-pos">${esc(posL(p.position))}</td><td>${nameCell(p)}</td><td class="num sq-ovr">${p.overall ?? "–"}</td><td class="num">${p.apps || ""}</td><td class="num">${p.goals || ""}</td><td class="num">${p.assists || ""}</td></tr>`).join("") + "</table>"
      : `<table class="rp-table sq-table"><tr><th>${t("th-pos")}</th><th>${t("th-player")}</th><th class="num">${t("tm-tier")}</th></tr>`
        + rows.map((p) => `<tr><td class="rp-pos">${esc(posL(p.position))}</td><td>${nameCell(p)}</td><td class="num">${stars(p.tier)}</td></tr>`).join("") + "</table>";
  };
  const panel = (rows, label) => fillPanel(table(rows), `<h2 class="panel-head">${label} <span class="muted">${rows.length}</span></h2>`);
  const xi = team.squad.filter((p) => p.starter), bench = team.squad.filter((p) => !p.starter);
  view.tabs.push({ k: "squad", label: t("ml-nav-squad"), html: () => `<div class="cols report-sum" data-nav-sides>${panel(xi, t("tm-starters"))}${panel(bench, t("tm-bench"))}</div>` });
  if (team.reserve && team.reserve.length) view.tabs.push({ k: "reserve", label: tf("tm-reserve", { n: team.reserve.length }), html: () => `<div class="cols rp-one">${panel(team.reserve, t("tm-reserve-h"))}</div>` });
  openModal(glowHtml(tid) + pageHead(`${emblem(tid, "sm")} ${esc(tn.main)}`, esc(tn.sub), tf("team-strength", { s: team.strength ?? "-", n: team.squad.length + (team.reserve ? team.reserve.length : 0) })), true, view, nav);
}
// 球队页: 页头队徽和实力, 下面整队名单在一块面板里滚
async function openTeamPc(tid, nav = "push") {
  if (!Number.isFinite(tid)) return;   // 日志里出现过 /api/team/NaN
  const seq = ++openSeq;
  let team;
  try {
    team = await api("/api/team/" + tid);
  } catch (e) {
    return toast(e.message);
  }
  if (seq !== openSeq) return;
  delete $("#modal").dataset.player;
  const tn = dispTeam(team);
  const view = { label: () => dispTeam(team).main, reopen: (n) => openTeam(tid, n) };
  // R-136: 一下子看不过来 —— 平时右边只有位置、年龄、总评、身价、状态; 按 X (或点「比赛数据」) 出场、进球、助攻、评分、犯规、红黄牌
  // 从右边滑出来正好盖住这几列, B 收回。号码、头像、名字一直在左边 (三张表行高一样, 对得齐)
  if (nav === "push") flipOpen.delete("team-stats");   // 换了一支队: 先看基本信息
  const hasVal = team.squad.some((p) => p.value != null);
  const trc = (p) => (p.starter ? "<tr>" : '<tr class="bench">');
  const fixed = `<table class="tm-fixed"><tr><th class="num">${t("th-num")}</th><th></th><th>${t("th-player")}</th></tr>`
    + team.squad.map((p) => `${trc(p)}<td class="num">${p.shirt_number}</td><td>${face(p.pid, tid)}</td>
      <td class="tm-name">${esc(dispPlayer(p).main)}${p.role && p.role !== "regular" ? roleTag(p.role) : ""}${p.regen ? `<span class="fit-tag up">${t(p.regen === "youth" ? "tag-new-youth" : "tag-new-signing")}</span>` : ""}${p.leaving === "r" ? `<span class="fit-tag ban">${t("tag-farewell")}</span>` : ""}${p.card ? `<span class="fit-tag brk">${esc(cardKindName(p.card.kind))}</span>` : ""}${p.slot === 11 ? `<span class="tag">${t("tag-sub")}</span>` : ""}</td></tr>`).join("") + "</table>";
  const basic = `<table><tr><th>${t("th-pos")}</th><th class="num">${t("th-age")}</th><th class="num">${t("th-ovr")}</th>${hasVal ? `<th class="num">${t("th-value")}</th>` : ""}<th>${t("th-fit")}</th></tr>`
    + team.squad.map((p) => `${trc(p)}<td>${esc(posL(p.position))}</td><td class="num">${p.age ?? ""}</td><td class="num">${p.overall ?? ""}${gdelta(p.grow)}</td>${hasVal ? `<td class="num">${p.value != null ? money(p.value) : ""}</td>` : ""}<td class="fit">${fitCell(p.fit)}</td></tr>`).join("") + "</table>";
  const stats = `<table><tr><th class="num">${t("th-apps")}</th><th class="num">${t("th-goals")}</th><th class="num">${t("th-assists")}</th><th class="num">${t("th-rating")}</th><th class="num">${t("th-fouls")}</th><th class="num">${t("th-cards")}</th></tr>`
    + team.squad.map((p) => `${trc(p)}<td class="num">${p.apps || ""}</td><td class="num">${p.goals || ""}</td><td class="num">${p.assists || ""}</td><td class="num">${p.avg_rating ? ratingBadge(p.avg_rating) : ""}</td><td class="num">${p.fouls || ""}</td><td class="num">${cardsBadge(p)}</td></tr>`).join("") + "</table>";
  // 你的队 (R-154): 首发、替补两段球员卡 (和「我的合同」一样), 角上号码, X 翻开看身价、状态、这季数据; 别的队照旧是表
  const mineTeam = tid === state.career.user_team;
  const tmCard = (p) => infoCard(p, { team: tid, num: p.shirt_number, cls: p.starter ? "" : "bench",
    flag: p.leaving === "r" ? t("tag-farewell") : "",
    sub: `${esc(posL(p.position))} · ${p.age ?? ""} · ${p.overall ?? ""}${gdelta(p.grow)}`,
    tags: [p.role && p.role !== "regular" ? roleTag(p.role) : "", p.regen ? `<span class="fit-tag up">${t(p.regen === "youth" ? "tag-new-youth" : "tag-new-signing")}</span>` : "",
      p.card ? `<span class="fit-tag brk">${esc(cardKindName(p.card.kind))}</span>` : "", p.slot === 11 ? `<span class="tag">${t("tag-sub")}</span>` : ""].join(""),
    kvs: [[t("th-fit"), fitCell(p.fit) || "–"], ...(hasVal ? [[t("th-value"), p.value != null ? money(p.value) : "–"]] : []),
      [t("th-rating"), p.avg_rating ? ratingBadge(p.avg_rating) : "–"], [t("th-apps"), p.apps || 0], [`${t("th-goals")} · ${t("th-assists")}`, `${p.goals || 0} · ${p.assists || 0}`]] });
  const tmSec = (rows, head) => (rows.length ? `<h2 class="panel-head sub-head">${head} <span class="muted">${rows.length}</span></h2>${cardGrid(rows.map(tmCard).join(""))}` : "");
  const body = mineTeam
    ? fillPanel(tmSec(team.squad.filter((p) => p.starter), t("tm-starters")) + tmSec(team.squad.filter((p) => !p.starter), t("tm-bench")))
    : fillPanel(`<div class="tm-split">${fixed}${flipHtml("team-stats", basic, stats, t("tm-stats"), t("tm-basic"), "tm-flip")}</div>`,
      `<div class="tm-bar">${flipBtn("team-stats", t("tm-stats"), t("tm-basic"))}</div>`);
  openModal(`${glowHtml(tid)}<div class="team-head">
      ${emblem(tid, `lg morph-target${team.trophies && team.trophies.inv && !fxOf(tid) ? " fx-inv" : ""}`)}<div><div class="tname">${esc(tn.main)}</div>
      <div class="hero-meta">${esc(tn.sub)} · ${tf("team-strength", { s: team.strength ?? "-", n: team.squad.length })}</div>
      ${team.elo ? `<div class="hero-meta">${esc(tf("team-elo", { e: team.elo.now, r: team.elo.rank, n: team.elo.of, b: team.elo.base, s: team.elo.sim }))}</div>` : ""}
      ${team.rating ? `<div class="hero-meta">${tf(team.elo ? "team-rating-w" : "team-rating", { a: team.rating.attack.toFixed(1), as: "+" + (team.rating.attack_skill + team.rating.team_skill).toFixed(1),
        d: team.rating.defense.toFixed(1), ds: "+" + (team.rating.defense_skill + team.rating.team_skill).toFixed(1) })}</div>` : ""}
      ${teamHonorsLine(team)}</div></div>`
    + pageBody(body), true, view, nav);
}

// ------------------------------------------------------------ 球员页
// 页头是头像、名字和总评; 下面五个标签: 概览 (卡、能力值、雷达和位置) / 技能与风格 / 联赛数据 / 档案 / 外观
const POS_GRID = [["LWF", "SS", "CF", "RWF"], ["LMF", "DMF", "CMF", "AMF", "RMF"], ["LB", "CB", "RB"], ["GK"]];
const abCls = (v) => (v >= 90 ? "ab-gold" : v >= 80 ? "ab-green" : v >= 70 ? "ab-orange" : "");

async function openPlayer(pid, team, nav = "push", tab = null) {
  const seq = ++openSeq;
  const view = { label: () => t("loading-player"), reopen: (n) => openPlayer(pid, team, n), ui: tab ? { tab } : {} };
  // 记下这页是谁 (点他自己的头像不再重进)。不能叫 data-pid / data-team: 页面里的点击委托按 closest("[data-team]") 找,
  // 会找到弹页本身, 以前看过一次球员页之后, 在别的页面随便点一下空白处就会打开那支球队
  $("#modal").dataset.player = pid;
  // 新开的先放「正在载入」占位 (压栈就在这一步), 载完原地换掉; 退回 / 切语言不放占位, 不然滚动位置被短内容清零。
  // 占位里的头像和载完的页头头像在同一个位置: 点的头像先飞到这里, 换内容时它不动
  if (nav === "push") {
    openModal(`${glowHtml(team)}<div class="player-head"><img class="face morph-target" src="${img("face", pid)}" ${faceErr(team)} alt="">
      <div class="grow"><div class="muted">${t("loading-player")}</div></div></div>`, true, view, "push");
    nav = "replace";
  }
  let p;
  try {
    p = await api("/api/player/" + pid + (team ? `?team=${team}` : ""));
  } catch (e) {
    if (seq === openSeq) openModal(`<div class="error">${esc(e.message)}</div>`, true, view, nav);
    return;
  }
  if (seq !== openSeq) return;
  view.label = () => cardDisplayName(p);
  view.player = p;                               // 合同页的聊天换快捷回复时要 (R-147)
  view.tabs = playerTabs(p);
  openModal(playerHtml(p), true, view, nav);
}

// 球风 (比赛风格) 的中文名 (R-198): 游戏数据里只有英文; 叫法和场上指令里能换的那套一致 (match_instructions/catalog.json),
// 那里没有的 (防守型边后卫、门将、新的防守风格) 是我们照着意思译的。英文界面 / 译文包走 px("ps.<英文名>")
const PS_ZH = { Basic: "基础", "Goal Poacher": "抢点前锋", "Dummy Runner": "诱饵跑位", "Fox in the Box": "禁区之狐", "Prolific Winger": "得分型边锋",
  "Classic No. 10": "古典10号", "Hole Player": "插上型中场", "Box-to-Box": "全能中场", "Anchor Man": "拖后中场", "The Destroyer": "破坏者",
  "Extra Frontman": "前插中卫", "Attacking Full-back": "进攻型边后卫", "Defensive Full-back": "防守型边后卫", "Deep-Lying Forward": "回撤型前锋",
  "Creative Playmaker": "创造型组织者", "Build Up": "出球后卫", "Attacking GK": "进攻型门将", "Defensive GK": "防守型门将", "Roaming Flank": "游弋边路",
  "Cross Specialist": "传中专家", "Orchestrator": "节拍器", "Full-back Finisher": "终结型边后卫", "Target Man": "支点前锋",
  "Front Line Pressure": "前场压迫", "Front Line Poacher": "前场抢断", "Attack Outlet": "反击出口", "All-action Defender": "全能防守",
  "Pass Disruptor": "传球拦截", "Covering Role": "补位", "High Line Master": "高位防线", "Sweeper GK": "清道夫门将",
  // 编辑器那边加了括号的是按游戏日文名推的英文 (efootball_core.DEF_ONLY_STYLE_ID)
  "(Press Back)": "回追压迫", "(Hard Marker)": "紧逼盯人", "(Deep Line Defender)": "深防线后卫", "(Build Up GK)": "出球门将", "(Advanced GK)": "前压门将" };
const psName = (en) => (!en ? "" : lang === "zh" ? PS_ZH[en] || en : px("ps." + en) || en);
// 稳定性、伤病抵抗、逆足频率 / 精度这几档 (服务端给英文)
const VAL_ZH = { Inconsistent: "不稳定", Standard: "一般", Unwavering: "稳定", Low: "低", Medium: "中", High: "高", "Very High": "很高",
  "Almost Never": "几乎不用", Rarely: "很少", Occasionally: "有时", Regularly: "经常" };
const valName = (en) => (!en ? "" : lang === "zh" ? VAL_ZH[en] || en : px("val." + en) || en);
const sideName = (s) => (s ? s.split(" ")[lang === "zh" ? 0 : 1] || s : "");   // 服务端给「右 Right」
// 名字下面的两个风格标 (游戏球员详情的样子): 进攻 / 防守; 两个一样 (门将) 只写一个
function psTags(p) {
  const tag = (k, v) => (v ? `<span class="ps-tag ${k}" title="${esc(galt(PS_ZH[v] || v, v))}"><i>${t(k === "atk" ? "st-atk" : k === "def" ? "st-def" : "sec-style")}</i>${esc(psName(v))}</span>` : "");
  if (p.att_style && p.att_style === p.def_style) return tag("one", p.att_style);   // 破坏者、门将: 进攻防守是同一个, 不标进攻 / 防守
  return tag("atk", p.att_style) + tag("def", p.def_style);
}
// 概览三栏上面一条资料 (游戏球员详情那一排): 身高体重年龄、惯用脚、逆足、稳定性、伤病抵抗、AI 风格
function playerFactsHtml(p) {
  const kv = (k, v) => `<div class="pf"><span>${k}</span><b>${v}</b></div>`;
  const ai = p.ai_styles.map((s) => `<span class="skill" title="${esc(galt(s.cn, s.en))}">${esc(gname("ai", s.cn, s.en))}</span>`).join("");
  return `<div class="pfacts">${kv(t("pf-height"), `${p.height ?? "–"}<i>cm</i>`)}${kv(t("pf-weight"), `${p.weight ?? "–"}<i>kg</i>`)}${kv(t("pf-age"), p.age ?? "–")}`
    + `${kv(t("foot"), esc(sideName(p.foot)))}${kv(t("pf-wf"), `${esc(valName(p.wfu))} / ${esc(valName(p.wfa))}`)}${kv(t("form"), esc(valName(p.form)))}${kv(t("injury"), esc(valName(p.injury)))}`
    + `${kv(t("st-ai"), ai ? `<span class="chips">${ai}</span>` : `<span class="muted">${t("none")}</span>`)}</div>`;
}

function playerHtml(p) {
  const nat2 = p.nationality2 && p.nationality2 !== "(无)" ? tf("second-nat", { n: p.nationality2 }) : "";
  const meta = [p.position, p.age + " " + t("age-u"), p.nationality || "", nat2, p.names.shirt || ""].filter(Boolean).join(" · ");
  const sub = lang === "zh" ? p.names.roman : p.names.cn;
  // 伤停 (R-21): 伤了 / 停赛中就在名字下面写出来
  const st = p.fit;
  const fit = !st ? "" : st.inj ? `<span class="fit-tag inj">${t("fit-inj-long")} · ${esc(injType(st.inj))} · ${esc(injWhen(st.inj))}</span>`
    : (st.bans || []).map((b) => `<span class="fit-tag ban">${t("fit-ban-long")} · ${banText(b)}</span>`).join("");
  return `${glowHtml((p.emblem || p.clubs.club || {}).id)}
  <div class="player-head">
    <img class="face morph-target" src="${img("face", p.pid)}" ${faceErr((p.emblem || p.clubs.club || {}).id)} alt="">
    <div class="grow">
      <div class="pname">${esc(cardDisplayName(p))} <span class="muted">${esc(sub || "")}</span></div>
      <div class="muted">${esc(meta)}${p.growth ? roleTag(p.growth.role) : ""}${lifeTags(p)}${fit}</div>
      ${p.att_style || p.def_style ? `<div class="ps-tags">${psTags(p)}</div>` : ""}
    </div>
    ${langToggleHtml()}
    <div class="ovr ${abCls(p.overall ?? 0)}" title="${t("ovr-title")}">${p.overall ?? "?"}</div>
  </div>`;
}

function playerTabs(p) {
  const byCn = Object.fromEntries(p.abilities.map((a) => [a.cn, a]));
  const [skills, style] = playerSkillsHtml(p);
  return [
    { k: "overview", label: t("tab-overview"), after: () => drawRadar(p.radar), html: () => `${playerFactsHtml(p)}<div class="cols player-cols" data-nav-sides>
      <section class="panel pcard-col">${playerCardHtml(p)}</section>
      ${fillPanel(playerAbilityHtml(p, byCn), `<h2 class="panel-head">${t("sec-ovr")} ${p.overall ?? "?"} <span class="muted">${p.overall_base != null && p.abilities.some((a) => a.delta)
        ? tf("gr-note", { o: p.overall_base }) : t("raw-note")}</span></h2>`)}
      ${fillPanel(playerPosHtml(p))}</div>` },
    ...(p.growth ? [{ k: "growth", label: t("tab-growth"), html: () => playerGrowthHtml(p) }] : []),
    ...(p.market ? [{ k: "contract", label: t("tab-contract"), html: () => playerContractHtml(p), after: (pane) => { mkSwapSum(); ctAfter(pane); } }] : []),
    ...(p.cards && p.cards.length ? [{ k: "cards", label: `${t("tab-cards")} <span class="n">${p.cards.length}</span>`, html: () => playerCardsHtml(p) }] : []),
    ...(p.growth && p.growth.mine ? [{ k: "edit", label: t("tab-edit"), html: () => playerEditHtml(p) }] : []),
    ...(p.honors ? [{ k: "honors", label: t("tab-honors"), html: () => playerHonorsHtml(p) }] : []),
    { k: "skills", label: t("tab-skills"), html: () => `<div class="cols skills-cols" data-nav-sides>
      ${fillPanel(skills, `<h2 class="panel-head">${t("sec-skills")} <span class="muted">${p.skills.length} / ${p.skills_total}</span></h2>`)}${fillPanel(style)}</div>` },
    { k: "league", label: t("sec-league"), html: () => playerLeagueHtml(p) },
    { k: "profile", label: t("tab-profile"), html: () => `<div class="cols profile-cols" data-nav-sides>${fillPanel(playerBasicHtml(p))}${fillPanel(playerCardInfoHtml(p))}</div>` },
    { k: "look", label: t("sec-app"), html: () => fillPanel(playerAppearanceHtml(p), `<h2 class="panel-head">${t("sec-app")}</h2>`) },
  ];
}

// ------------------------------------------------------------ 内置修改器 (R-61)
// 只有你的队的人有这个标签 (p.growth.mine)。整份一次保存: 没动过的项不发 (data-orig 比对),
// 动过的整组发 (后端 ap/sk/ai/motions/face 都是整份换)。下拉一律用 seg (R-57 手柄规则),
// 187 个国籍太多做不成分段, 用带提示的文本框, 后端校验。
// 修改器滑动条: 代替数字框。手柄左右直调、LT/RT 大步 (pad.js), 鼠标拖、键盘方向键原生可用。
// value 先按 step 对齐并夹进 [min, max], data-orig 存同一个数 —— 后端值万一对不齐也不会一打开就"被改过"。
const edDec = (step) => (String(step).split(".")[1] || "").length;
function edSnap(v, min, max, step) {
  const n = Number(v);
  const c = Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
  return Number((Math.round(c / step) * step).toFixed(edDec(step)));
}
// 空值 (身高/体重/出场/解约金/无合同年薪): data-ed-null="1" 表示空, 显示"—"; 动一下条就解除;
// × 按钮 / 手柄在最小处再按左回到空。clearable 才有 × (年薪不能清空: 空只是"没填")。
function edSlider(label, o) {
  const empty = o.val === "" || o.val === null || o.val === undefined;
  const v = empty ? o.min : edSnap(o.val, o.min, o.max, o.step);
  const pct = o.max > o.min ? ((v - o.min) / (o.max - o.min)) * 100 : 0;
  const clear = o.clearable ? `<button type="button" class="ed-clear" data-act="ed-clear" aria-label="${t("ed-clear")}" title="${t("ed-clear")}">×</button>` : "";
  const title = o.clearable ? ` title="${t("ed-clear-min")}"` : "";
  return `<div class="ed-arow${empty ? " is-null" : ""}"><span>${esc(label)}</span>`
    + `<input type="range" class="ed-range" min="${o.min}" max="${o.max}" step="${o.step}" value="${v}" data-orig="${empty ? "" : v}" data-pad-step="${o.padStep || o.step}" style="--p: ${pct}%"${o.attrs ? " " + o.attrs : ""}${o.dis ? " disabled" : ""}${empty ? ' data-ed-null="1"' : ""}${o.clearable ? ' data-ed-clearable="1"' : ""}${title}>`
    + `<output class="ed-val">${empty ? "—" : v.toFixed(edDec(o.step))}</output>${clear}</div>`;
}
function edPaintRange(el, nulled) {
  const row = el.closest(".ed-arow");
  const out = row && row.querySelector(".ed-val");
  if (out) out.textContent = nulled ? "—" : Number(el.value).toFixed(edDec(Number(el.step) || 1));
  const p = Number(el.max) > Number(el.min) ? ((Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min))) * 100 : 0;
  el.style.setProperty("--p", (nulled ? 0 : p) + "%");
  if (row) row.classList.toggle("is-null", !!nulled);
}
function edSetNull(el, nulled) {
  if (nulled) el.dataset.edNull = "1"; else delete el.dataset.edNull;
  edPaintRange(el, nulled);
}
document.addEventListener("input", (e) => {
  const el = e.target;
  if (el && el.matches && el.matches("input.ed-range")) edSetNull(el, false);
});
document.addEventListener("ed-clear-range", (e) => {
  const el = e.target;
  if (el && el.matches && el.matches("input.ed-range[data-ed-clearable]")) edSetNull(el, true);
});
// 修改器八段折叠: 默认只展开能力, 开过哪些记在 edOpen 里, 重画不丢。
const edOpen = new Set(["ab"]);
const edSec = (key, title, body) => body ? `<details class="ed-sec" data-sec="${key}"${edOpen.has(key) ? " open" : ""}><summary class="ed-sec-head">${title}</summary><div class="ed-sec-body">${body}</div></details>` : "";
document.addEventListener("toggle", (e) => {
  const d = e.target;
  if (d && d.matches && d.matches("details.ed-sec")) {
    if (d.open) edOpen.add(d.dataset.sec); else edOpen.delete(d.dataset.sec);
  }
}, true);
async function playerEditHtml(p) {
  let E;
  try {
    E = await api("/api/edit/enums");
  } catch (e) {
    return `<section class="panel"><div class="error">${esc(e.message)}</div></section>`;
  }
  const byCn = Object.fromEntries(p.abilities.map((a) => [a.cn, a]));
  const saveBtn = `<div class="ed-save-row"><button class="pill primary" data-act="ed-save" data-pid="${p.pid}">${t("ed-save")}</button></div>`;
  // ---- 能力: 26 项按六组排, 和概览同一套分组
  const abGroups = p.groups.map((g) => `
    <div class="agroup"><h4>${esc(t(AB_GROUP_EN[g.label] || g.label))}</h4>
      ${g.keys.map((k) => {
        const a = byCn[k];
        return edSlider(gname("ab", a.cn, a.en), { min: 40, max: 103, step: 1, val: a.value, attrs: 'data-ed-ab="' + esc(a.en) + '"' });
      }).join("")}
    </div>`).join("");
  const abSec = `
    ${edSlider(t("ed-pot"), { min: 40, max: 99, step: 1, val: p.growth.pot, attrs: 'id="ed-pot"' })}
    ${edSlider(t("ed-age"), { min: 15, max: 50, step: 1, val: p.age, attrs: 'id="ed-age"' })}
    <div class="agroups">${abGroups}</div>`;
  // ---- 位置: 主位置 + 13 个熟练度 (GK 没有独立的适性段, 后端存着、写游戏时跳过)
  const aptSeg = (pos) => {
    const cur = p.aptitudes[pos] ?? (pos === p.position ? 2 : 0);
    return segHtml(`ed-ap-${pos}`, [[0, t("pos-c")], [1, t("pos-b")], [2, t("pos-a")]], cur, posL(pos), `data-orig="${cur}"`);
  };
  const posSec = `
    <div class="mk-form">${segHtml("ed-pos", E.positions.map((x) => [x, posL(x)]), p.position, t("ed-pos"), `data-orig="${esc(p.position)}"`)}</div>
    <div class="ed-ap">${E.positions.map(aptSeg).join("")}</div>`;
  // ---- 技能: 67 个全列出来打勾
  const owned = new Set(p.skills.map((s) => s.en));
  const skSec = `
    <div class="ed-checks">${E.skills.map((s) => {
      const on = owned.has(s.en);
      return `<label class="ed-check" title="${esc(galt(s.cn, s.en))}"><input type="checkbox" data-ed-sk="${esc(s.en)}"${on ? " checked" : ""} data-orig="${on ? 1 : 0}">${esc(gname("skill", s.cn, s.en))}</label>`;
    }).join("")}</div>`;
  // ---- 档案
  const fh = (v) => (v === "Left" || v === "Right" ? v : String(v || "").includes("左") ? "Left" : "Right");
  const natList = (id, extra = "") => `<datalist id="${id}">${extra}${E.nats.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>`;
  const profSec = `
    <div class="mk-form"><label>${t("nm-cn")} <input data-ed-name="cn" value="${esc(p.names.cn || "")}" data-orig="${esc(p.names.cn || "")}" maxlength="60"></label>
      <label>${t("nm-roman")} <input data-ed-name="roman" value="${esc(p.names.roman || "")}" data-orig="${esc(p.names.roman || "")}" maxlength="60"></label>
      <label>${t("nm-shirt")} <input data-ed-name="shirt" value="${esc(p.names.shirt || "")}" data-orig="${esc(p.names.shirt || "")}" maxlength="60"></label>
      <label>${t("nm-full")} <input data-ed-name="full" value="${esc(p.names.full || "")}" data-orig="${esc(p.names.full || "")}" maxlength="60"></label></div>
    <div class="mk-form"><label>${t("ed-nat")} <input data-ed-nat list="ed-nats" value="${esc(p.nationality || "")}" data-orig="${esc(p.nationality || "")}"></label>${natList("ed-nats")}
      <label>${t("ed-nat2")} <input data-ed-nat2 list="ed-nats2" value="${esc(p.nationality2 || "")}" data-orig="${esc(p.nationality2 || "")}" placeholder="(无)"></label>${natList("ed-nats2", `<option value="(无)">`)}</div>
    <div class="mk-form">${edSlider(t("ed-height"), { min: 150, max: 220, step: 1, val: p.height ?? "", attrs: "data-ed-height", clearable: true })}
      ${edSlider(t("ed-weight"), { min: 40, max: 120, step: 1, val: p.weight ?? "", attrs: "data-ed-weight", clearable: true })}
      ${segHtml("ed-foot", [["Left", t("ed-left")], ["Right", t("ed-right")]], fh(p.foot), t("foot"), `data-orig="${fh(p.foot)}"`)}
      ${segHtml("ed-hand", [["Left", t("ed-left")], ["Right", t("ed-right")]], fh(p.hand), t("hand"), `data-orig="${fh(p.hand)}"`)}</div>
    <div class="mk-form">${segHtml("ed-form", E.forms.map((x) => [x, x]), p.form, t("form"), `data-orig="${esc(p.form)}"`)}
      ${segHtml("ed-injury", E.injuries.map((x) => [x, x]), p.injury, t("injury"), `data-orig="${esc(p.injury)}"`)}
      ${segHtml("ed-wfa", E.wfas.map((x) => [x, x]), p.wfa, t("wfa"), `data-orig="${esc(p.wfa)}"`)}
      ${segHtml("ed-wfu", E.wfus.map((x) => [x, x]), p.wfu, t("wfu"), `data-orig="${esc(p.wfu)}"`)}
      ${edSlider(t("caps"), { min: 0, max: 999, step: 1, val: p.caps ?? "", attrs: "data-ed-caps", clearable: true })}
      <label class="ed-check"><input type="checkbox" data-ed-golden${p.golden_ball ? " checked" : ""} data-orig="${p.golden_ball ? 1 : 0}">${t("golden")}</label></div>
    <div class="ed-save-row"><button class="pill" data-act="ed-revert-profile" data-pid="${p.pid}">${t("ed-revert-profile")}</button></div>`;
  // ---- 风格: 主风格、副风格、AI 风格
  const aiOwned = new Set(p.ai_styles.map((s) => s.en));
  const styleSec = `
    <div class="mk-form">${segHtml("ed-att", E.att_styles.map((x) => [x, x]), p.att_style || "", t("st-atk"), `data-orig="${esc(p.att_style || "")}"`)}
      ${segHtml("ed-df", E.def_styles.map((x) => [x, x]), p.def_style || "", t("st-def"), `data-orig="${esc(p.def_style || "")}"`)}</div>
    <div class="ed-checks">${E.ai.map((s) => {
      const on = aiOwned.has(s.en);
      return `<label class="ed-check" title="${esc(galt(s.cn, s.en))}"><input type="checkbox" data-ed-ai="${esc(s.en)}"${on ? " checked" : ""} data-orig="${on ? 1 : 0}">${esc(gname("ai", s.cn, s.en))}</label>`;
    }).join("")}</div>`;
  // ---- 动作: 显示值, 范围后端给
  const moRange = Object.fromEntries(E.motions.map((m) => [m.name, m]));
  const moSec = `
    <div class="mk-form">${p.motions.map((m) => {
      const r = moRange[m.name] || { lo: 1, hi: 99 };
      const label = motionName(m.name);
      return edSlider(label, { min: r.lo, max: r.hi, step: 1, val: m.value, attrs: 'data-ed-mo="' + esc(m.name) + '"' });
    }).join("")}</div>`;
  // ---- 合同: 年限、年薪、解约金 (空 = 去掉)
  let ctSec = "";
  if (p.market) {
    const q = p.market;
    const years = q.contract ? q.years_left + 1 : 3;
    const wage = q.contract ? q.contract[1] : (q.renew_wage ?? "");
    const clause = q.clause ?? "";
    const wageMax = Math.max(30, Math.ceil(Number(wage || 0) * 2));
    const clauseMax = Math.max(500, Math.ceil(Number(clause || 0) * 2));
    ctSec = `
      <div class="mk-form">${segHtml("ed-years", [1, 2, 3, 4, 5].map((n) => [n, String(n)]), years, t("pc-years"), `data-orig="${years}"`)}
        ${edSlider(t("pc-offer-wage"), { min: 0, max: wageMax, step: 0.01, padStep: 0.1, val: wage, attrs: 'id="ed-wage"' })}
        ${edSlider(t("pc-clause"), { min: 0, max: clauseMax, step: 0.1, padStep: 1, val: clause, attrs: 'id="ed-clause"', clearable: true })}</div>`;
  }
  // ---- 外观: 有真脸的人只有体型能改 (R-152: 别的游戏里照真脸模型, 关真脸位也没用)
  let faceSec = "";
  if (p.appearance.found) {
    const real = !!p.appearance.face_flag;
    const groups = p.appearance.groups.map((g) => {
      const locked = real && g.key !== "appearance_cat_body";
      return `<div class="app-group"><h4>${esc(appCatName(g))}</h4>
       <div class="ed-face-grid">${g.fields.map((f) => {
        const r = E.apps[f.name] || [0, 99];
        return edSlider(appFieldName(f.name), { min: r[0], max: r[1], step: 1, val: f.value, attrs: 'data-ed-face="' + esc(f.name) + '" title="' + esc(f.name) + '"', dis: locked });
      }).join("")}</div></div>`;
    }).join("");
    faceSec = `${real ? `<p class="muted">${t("ed-face-locked")}</p>` : ""}${groups}`;
  }
  return fillPanel(`<p class="hero-note">${t("ed-note")}</p>${saveBtn}${edSec("ab", t("ed-sec-ab"), abSec)}${edSec("pos", t("ed-sec-pos"), posSec)}${edSec("sk", t("sec-skills"), skSec)}${edSec("prof", t("ed-sec-profile"), profSec)}${edSec("style", t("ed-sec-style"), styleSec)}${edSec("mo", t("sec-motions"), moSec)}${edSec("ct", t("ed-sec-contract"), ctSec)}${edSec("face", t("sec-app"), faceSec)}${saveBtn}`,
    `<h2 class="panel-head">${t("tab-edit")}</h2>`);
}

// 收整份改动: 和 data-orig 一样的不发; ap/sk/ai/motions/face 动了就整组发 (后端整份换)
function collectEditPatch() {
  const patch = {};
  const segChanged = (id) => {
    const el = document.getElementById(id);
    return el && el.dataset.value !== el.dataset.orig ? el.dataset.value : undefined;
  };
  const numChanged = (el, allowNull) => {
    if (!el) return undefined;
    if (el.dataset.edNull === "1") return el.dataset.orig === "" ? undefined : (allowNull ? null : undefined);
    const raw = el.value.trim(), orig = el.dataset.orig;
    if (raw === orig) return undefined;
    if (raw === "") return allowNull ? null : undefined;
    const v = Number(raw);
    return Number.isFinite(v) ? v : undefined;
  };
  const ab = {};
  document.querySelectorAll("[data-ed-ab]").forEach((x) => {
    const v = numChanged(x, false);
    if (v !== undefined && Number.isInteger(v)) ab[x.dataset.edAb] = v;
  });
  if (Object.keys(ab).length) patch.ab = ab;
  const pot = numChanged($("#ed-pot"), false);
  if (pot !== undefined && Number.isInteger(pot)) patch.pot = pot;
  const age = numChanged($("#ed-age"), false);
  if (age !== undefined && Number.isInteger(age)) patch.age = age;
  const pos = segChanged("ed-pos");
  if (pos !== undefined) patch.pos = pos;
  const ap = {}, apOrig = {};
  document.querySelectorAll('[id^="ed-ap-"]').forEach((el) => {
    ap[el.id.slice(6)] = Number(el.dataset.value);
    apOrig[el.id.slice(6)] = Number(el.dataset.orig);
  });
  if (Object.keys(ap).length && JSON.stringify(ap) !== JSON.stringify(apOrig)) patch.ap = ap;
  const skNow = [...document.querySelectorAll("[data-ed-sk]")].filter((x) => x.checked).map((x) => x.dataset.edSk).sort();
  const skOrig = [...document.querySelectorAll("[data-ed-sk]")].filter((x) => x.dataset.orig === "1").map((x) => x.dataset.edSk).sort();
  if (skNow.join("|") !== skOrig.join("|")) patch.sk = skNow;
  const names = {};
  document.querySelectorAll("[data-ed-name]").forEach((x) => {
    const v = x.value.trim();
    if (v !== x.dataset.orig) names[x.dataset.edName] = v;
  });
  if (Object.keys(names).length) patch.names = names;
  for (const [sel, key] of [["[data-ed-nat]", "nat"], ["[data-ed-nat2]", "nat2"]]) {
    const x = document.querySelector(sel);
    if (x && x.value.trim() !== x.dataset.orig) patch[key] = x.value.trim();
  }
  for (const [sel, key] of [["[data-ed-height]", "height"], ["[data-ed-weight]", "weight"], ["[data-ed-caps]", "caps"]]) {
    const v = numChanged(document.querySelector(sel), true);
    if (v !== undefined && (v === null || Number.isInteger(v))) patch[key] = v;
  }
  for (const [id, key] of [["ed-foot", "foot"], ["ed-hand", "hand"], ["ed-form", "form"], ["ed-injury", "injury"],
      ["ed-wfa", "wfa"], ["ed-wfu", "wfu"], ["ed-att", "att"], ["ed-df", "df"]]) {
    const v = segChanged(id);
    if (v !== undefined) patch[key] = v;
  }
  const aiNow = [...document.querySelectorAll("[data-ed-ai]")].filter((x) => x.checked).map((x) => x.dataset.edAi).sort();
  const aiOrig = [...document.querySelectorAll("[data-ed-ai]")].filter((x) => x.dataset.orig === "1").map((x) => x.dataset.edAi).sort();
  if (aiNow.join("|") !== aiOrig.join("|")) patch.ai = aiNow;
  const mo = {}, moOrig = {};
  document.querySelectorAll("[data-ed-mo]").forEach((x) => {
    if (x.value.trim() === "" || !Number.isInteger(Number(x.value))) return;
    mo[x.dataset.edMo] = Number(x.value);
    moOrig[x.dataset.edMo] = Number(x.dataset.orig);
  });
  if (Object.keys(mo).length && JSON.stringify(mo) !== JSON.stringify(moOrig)) patch.motions = mo;
  const ct = {};
  const years = segChanged("ed-years");
  if (years !== undefined) ct.years = Number(years);
  const wage = numChanged($("#ed-wage"), false);
  if (wage !== undefined) ct.wage = wage;
  const clause = numChanged($("#ed-clause"), true);
  if (clause !== undefined) ct.clause = clause;
  if (Object.keys(ct).length) patch.contract = ct;
  const face = {}, faceOrig = {};
  document.querySelectorAll("[data-ed-face]").forEach((x) => {   // 锁着的 (真脸球员体型以外) 不发
    if (x.disabled || x.value.trim() === "" || !Number.isInteger(Number(x.value))) return;
    face[x.dataset.edFace] = Number(x.value);
    faceOrig[x.dataset.edFace] = Number(x.dataset.orig);
  });
  if (Object.keys(face).length && JSON.stringify(face) !== JSON.stringify(faceOrig)) patch.face = face;
  const golden = document.querySelector("[data-ed-golden]");
  if (golden && (golden.checked ? "1" : "0") !== golden.dataset.orig) patch.golden = golden.checked;
  return patch;
}

async function edSavePatch(pid, patch) {
  if (busy) return;
  busy = true;
  let r;
  try {
    r = await api("/api/player/edit", { pid, patch });
  } catch (e) {
    busy = false;
    return toast(e.message);
  }
  busy = false;
  const g = r.ingame;
  toast(!g ? t("ed-later") : g.error ? tf("ed-failed", { e: igErr(g.error) }) : tf("ed-applied", { ms: g.reload_ms ?? "-" }));
  await refresh();
  if (currentView && currentView.ui) currentView.ui.tab = "edit";
  openPlayer(pid, null, "replace");
}

// 变体卡 (R-34): 你的人的每张卡 (有卡面素材的显示卡面, 没有的显示卡种), 选一张给他用
const cardKindName = (k) => (!k ? t("vc-kind-base") : STRINGS["vc-kind-" + k] ? t("vc-kind-" + k) : k);
function playerCardsHtml(p) {
  const cur = p.cards.find((x) => x.current);
  const items = p.cards.map((x) => `<button class="vcard${x.current ? " on" : ""}" data-act="card-pick" data-owner="${p.pid}" data-vid="${x.vid}"${x.current ? " disabled" : ""}>
      <span class="vcard-art"><span class="vcard-ph">${esc(cardKindName(x.kind))}</span>${x.art ? `<img src="${img("card", x.vid)}" loading="lazy" onload="this.classList.add('in')" onerror="this.remove()" alt="">` : ""}</span>
      <span class="vcard-kind">${esc(cardKindName(x.kind))}${x.base ? ` <span class="muted">· ${t("vc-orig")}</span>` : ""}</span>
      <span class="vcard-pack">${esc(x.pack || "")}</span>
      <span class="vcard-ovr">${tf("vc-card-ovr", { n: x.overall ?? "-" })}${x.current ? ` <span class="tag">${t("vc-current")}</span>` : ""}</span></button>`).join("");
  return fillPanel(`<p class="hero-note vc-note">${tf("vc-note", { o: p.overall ?? "-" })}</p><div class="vcard-grid">${items}</div>`,
    `<h2 class="panel-head">${t("tab-cards")} <span class="muted">${tf("vc-now", { k: esc(cardKindName(cur && cur.kind)) })}</span></h2>`);
}

function playerCardHtml(p) {
  const emb = p.emblem || p.clubs.club;   // 后端已按所在球队算好，clubs.club 只是兜底
  const clubId = emb.id;
  const clubTitle = esc(lang === "zh" ? emb.zh : emb.latin);
  const faceCard = `
    <div class="pcard-fallback">
      <div class="pcard-face-wrap">
        <img class="pcard-face" src="${img("face", p.pid)}" ${faceErr(clubId)} alt="">
        ${clubId ? `<img class="pcard-emblem" src="${img("emblem", clubId)}" onerror="this.classList.add('missing')" title="${clubTitle}" alt="">` : ""}
      </div>
      <div class="pcard-ovr ${abCls(p.overall ?? 0)}">${p.overall ?? "?"}</div>
      <div class="pcard-pos">${esc(posL(p.position))}</div>
      <div class="pcard-name">${esc(cardDisplayName(p))}</div>
    </div>`;
  // 换了卡 (R-34) 就画换上的那张: 卡面地址和分层缓存都按它取, 不然还是原来那张 (p.card 是服务端的 card_brief, kind 为空 = 换回了基础卡)
  const vid = p.card ? p.card.vid : p.pid;
  if (p.card ? !p.card.kind : p.is_base) {
    return `<h2 class="panel-head">${t("sec-card")}</h2><div class="pcard">${faceCard}</div>
      <div class="muted">PID ${p.pid} · ${t("base-card")}</div>`;
  }
  return `<h2 class="panel-head">${t("sec-card")}</h2>
  <div class="pcard">
    <div class="pcard-art-wrap gcard" style="--w:240px" data-card="${vid}" data-live="always">
      <img class="pcard-img gcard-still" src="${img("card", vid)}" alt="${t("sec-card")}"
        onerror="this.parentElement.dataset.live='off';this.parentElement.hidden=true;this.parentElement.nextElementSibling.hidden=false">
      ${clubId ? `<img class="pcard-art-emblem" src="${img("emblem", clubId)}" onerror="this.classList.add('missing')" title="${clubTitle}" alt="">` : ""}
      <div class="pcard-art-name">${esc(cardDisplayName(p))}</div>
    </div>
    <div hidden><div class="pcard-ribbon">${t("var-card")}${p.card && p.card.pack ? " · " + esc(p.card.pack) : ""}</div>${faceCard}<div class="pcard-note">${t("no-material")}</div></div>
  </div>
  <div class="muted">PID ${p.pid} · ${t("var-card")}${p.card && p.card.pack ? " · " + esc(p.card.pack) : ""}</div>`;
}

// 能力值: 六组排成三栏
function playerAbilityHtml(p, byCn) {
  const groups = p.groups.map((g) => `
    <div class="agroup"><h4>${esc(t(AB_GROUP_EN[g.label] || g.label))}</h4>
      ${g.keys.map((k) => {
        const a = byCn[k];
        const tip = a.stored !== a.value ? ` title="${tf("stored-tip", { v: a.stored })}"` : "";
        const label = gname("ab", a.cn, a.en);
        return `<div class="arow"${tip}><span>${esc(label)}</span><span><b class="${abCls(a.value)}">${a.value}</b>${gdelta(a.delta)}</span></div>`;
      }).join("")}
    </div>`).join("");
  return `<div class="agroups">${groups}</div>
  ${p.abilities_scaled ? `<div class="muted">${t("scaled-note")}</div>` : ""}`;
}

// 雷达图和位置熟练度 (概览页右栏)
function playerPosHtml(p) {
  const cells = POS_GRID.map((row) => `<div class="pos-row">${row.map((pos) => {
    const main = pos === p.position;
    const apt = main ? 2 : (p.aptitudes[pos] ?? 0);
    const cls = main ? "pos-main" : apt === 2 ? "pos-a" : apt === 1 ? "pos-b" : "pos-c";
    const mark = main ? "★" : apt === 2 ? "A" : apt === 1 ? "B" : "–";
    const tip = main ? t("pos-main") : apt === 2 ? t("pos-a") : apt === 1 ? t("pos-b") : t("pos-c");
    return `<span class="pos ${cls}" title="${tip}">${esc(posL(pos))} ${mark}</span>`;
  }).join("")}</div>`).join("");
  // 格子里只有字母, 第一次看的人要个图例
  const legend = [["pos-main", "★ " + t("pos-main")], ["pos-a", "A " + t("pos-a")], ["pos-b", "B " + t("pos-b")], ["pos-c", t("pos-c")]]
    .map(([cls, label]) => `<span><i class="pos ${cls}"></i>${label}</span>`).join("");
  return `<canvas id="radar" width="230" height="190"></canvas>
  <h2 class="panel-head">${t("sec-pos")}</h2>${cells}<div class="pos-legend">${legend}</div>`;
}

// 技能 (左栏) 和风格、状态 (右栏)
function playerSkillsHtml(p) {
  const skillChip = (s) => {
    const main = gname("skill", s.cn, s.en);
    const sub = galt(s.cn, s.en);
    return `<span class="skill${s.showtime ? " st" : ""}${s.learned ? " learned" : ""}" title="${esc(sub)}${s.showtime ? " (ShowTime)" : ""}${s.learned ? " · " + esc(t("learned-tip")) : ""}">${esc(main)}</span>`;
  };
  const aiChip = (s) => `<span class="skill" title="${esc(galt(s.cn, s.en))}">${esc(gname("ai", s.cn, s.en))}</span>`;
  const skills = p.skills.length ? p.skills.map(skillChip).join("") : `<span class="muted">${t("none")}</span>`;
  const ai = p.ai_styles.length ? p.ai_styles.map(aiChip).join("") : t("none");
  const na = t("none");
  return [`<div class="chips">${skills}</div>`,
    `<h2 class="panel-head">${t("sec-style")}</h2>
  <div class="kv"><span>${t("st-atk")}</span><b>${esc(psName(p.att_style) || na)}</b><span>${t("st-def")}</span><b>${esc(psName(p.def_style) || na)}</b></div>
  <div class="kv"><span>${t("st-ai")}</span><span class="chips">${ai}</span></div>
  <h2 class="panel-head sub-head">${t("sec-cond")}</h2>
  <div class="kv"><span>${t("form")}</span><b>${esc(valName(p.form))}</b><span>${t("injury")}</span><b>${esc(valName(p.injury))}</b></div>
  <div class="kv"><span>${t("wfu")}</span><b>${esc(valName(p.wfu))}</b><span>${t("wfa")}</span><b>${esc(valName(p.wfa))}</b></div>
  <div class="kv"><span>${t("foot")}</span><b>${esc(sideName(p.foot))}</b><span>${t("hand")}</span><b>${esc(sideName(p.hand))}</b></div>`];
}

function playerPastHtml(past) {
  if (!past || !past.length) return "";
  return `<table><tr><th class="num">${t("th-season")}</th><th>${t("th-team")}</th><th class="num">${t("th-apps")}</th>
    <th class="num">${t("th-goals")}</th><th class="num">${t("th-assists")}</th><th class="num">${t("th-rating")}</th><th class="num">${t("th-fouls")}</th><th class="num">${t("th-cards")}</th></tr>
    ${past.map((s) => `<tr><td class="num">${s.season}</td><td><div class="teamcell">${emblem(s.team)}${esc(teamName(s.team))}</div></td>
      <td class="num">${s.apps}</td><td class="num">${s.goals || ""}</td><td class="num">${s.assists || ""}</td><td class="num">${s.avg_rating ? ratingBadge(s.avg_rating) : ""}</td>
      <td class="num">${s.fouls || ""}</td><td class="num">${cardsBadge(s)}</td></tr>`).join("")}</table>`;
}

// 联赛数据: 左边本季每一场, 右边往季 (有的话)
function playerLeagueHtml(p) {
  if (!p.league) return `<section class="panel"><h2 class="panel-head">${t("sec-league")}</h2><div class="muted">${t("no-career")}</div></section>`;
  const tot = p.league.totals;
  const totals = tot
    ? tf("season-line", { s: p.league.season, a: tot.apps, g: tot.goals, as: tot.assists || 0,
        r: tot.avg_rating ? Number(tot.avg_rating).toFixed(1) : "-", f: tot.fouls ?? 0, c: cardsBadge(tot) || "-" })
    : tf("no-apps", { s: p.league.season });
  const cond = p.fit ? ` · ${t("fit-cond")} ${condHtml(p.fit.cond)}` : "";
  const rows = p.league.matches.map((m) =>
    `<tr><td class="num">${m.round}</td><td>${esc(teamName(m.home))} ${m.hg} - ${m.ag} ${esc(teamName(m.away))}</td>
     <td class="num">${m.goals || ""}</td><td class="num">${m.assists || ""}</td><td class="num">${m.rating ? ratingBadge(m.rating) : ""}</td><td class="num">${m.fouls || ""}</td><td class="num">${cardsBadge(m)}</td></tr>`).join("");
  const now = fillPanel(rows ? `<table><tr><th class="num">${t("th-round")}</th><th>${t("th-match")}</th><th class="num">${t("th-goals")}</th><th class="num">${t("th-assists")}</th><th class="num">${t("th-rating1")}</th><th class="num">${t("th-fouls")}</th><th class="num">${t("th-cards")}</th></tr>${rows}</table>` : "",
    `<h2 class="panel-head">${t("sec-league")}</h2><div class="totals">${totals}${cond}</div>`);
  const past = playerPastHtml(p.league.past);
  return past ? `<div class="cols league-p-cols" data-nav-sides>${now}${fillPanel(past, `<h2 class="panel-head">${t("seasons")}</h2>`)}</div>` : now;
}

const motionName = (n) => (lang === "zh" ? n : px("motion." + MOTION_EN[n]) || MOTION_EN[n] || n);
const MOTION_EN = { "盘带动作": "Dribbling move", "任意球姿态": "Free-kick stance", "点球姿态": "Penalty stance", "角球姿态": "Corner stance", "盘带前倾": "Dribbling lean", "盘带摆臂": "Dribbling arm swing", "跑动前倾": "Running lean", "跑动摆臂": "Running arm swing", "庆祝动作1": "Celebration 1" };

function playerBasicHtml(p) {
  const club = (c) => {
    if (!c.id) return t("none");
    const n = dispTeam(c);
    return `${esc(n.main)} <span class="muted">${esc(n.sub)}</span>`;
  };
  const kv = (k, v) => `<div class="kv2"><span>${k}</span><b>${v}</b></div>`;
  const na = t("none");
  return `<h2 class="panel-head">${t("sec-basic")}</h2><div class="kvgrid">
    ${kv(t("nm-cn"), esc(p.names.cn || na))}${kv(t("nm-roman"), esc(p.names.roman || na))}
    ${kv(t("nm-shirt"), esc(p.names.shirt || na))}${kv(t("nm-full"), esc(p.names.full || na))}
    ${kv(t("human-id"), p.base_id)}${kv(t("hw"), tf("cm-kg", { h: p.height, w: p.weight }))}
    ${kv(t("club"), club(p.clubs.club))}${kv(t("youth"), club(p.clubs.youth))}
    ${kv(t("owner"), club(p.clubs.owner))}${kv(t("contract"), esc(p.contract_end || na))}
    ${kv(t("loan"), esc(p.loan_end || na))}${kv(t("mv"), p.market_value)}${kv(t("caps"), p.caps)}
    ${kv(t("teams"), p.teams.length ? p.teams.map((tm) => `${emblem(tm.id)} ${esc(dispTeam(tm).main)}`).join(" · ") : na)}
  </div>
  <h2 class="panel-head sub-head">${t("sec-motions")}</h2><div class="chips">${p.motions.map((m) => `<span class="motion" title="${esc(galt(m.name, MOTION_EN[m.name] || m.name))}">${esc(motionName(m.name))} ${m.value}</span>`).join("")}</div>`;
}

function playerCardInfoHtml(p) {
  // 完整的卡片信息在 card_info (R-143); p.card 是 card_brief (只有 vid / kind / pack), 以前读它的 special_block 报错, 整个标签空着
  const c = p.card_info;
  if (!c) return `<h2 class="panel-head">${t("sec-cardinfo")}</h2><div class="muted">${t("base-note")}</div>`;
  const yn = (b) => (b ? t("yes") : t("no"));
  const rows = [
    c.vid_rule ? [t("kind-num"), `${c.kind} / ${c.number}`] : null,
    [t("pack"), esc(c.pack || t("none"))],
    [t("theme"), c.theme], [t("str-ab"), `${c.str_a} / ${c.str_b}`],
    [t("golden"), yn(c.golden_ball)],
    [t("special"), (c.special_block || []).join(" / ")],
    [t("nt-card"), yn(c.nt)], [t("gk-flag"), yn(c.gk_flag)],
  ].filter(Boolean).map(([k, v]) => `<div class="kv2"><span>${k}</span><b>${v}</b></div>`).join("");
  return `<h2 class="panel-head">${t("sec-cardinfo")}</h2><div class="kvgrid one">${rows}</div>`;
}

const appCatName = (g) => (lang === "zh" ? g.label : px("appcat." + APP_CAT_EN[g.key]) || APP_CAT_EN[g.key] || g.label);
const APP_CAT_EN = { "appearance_cat_body": "Body", "appearance_cat_equip": "Equipment", "appearance_cat_face": "Face", "appearance_cat_eyes": "Eyes", "appearance_cat_eyebrows": "Eyebrows", "appearance_cat_nose": "Nose", "appearance_cat_mouth": "Mouth", "appearance_cat_ears": "Ears", "appearance_cat_hair": "Hair", "appearance_cat_facialhair": "Facial hair" };
// 外观字段名要么纯英文 ("Jawline")，要么 "中文 + 英文" ("颈长 Neck Length")：英文模式去中文前缀即可
const appFieldName = (n) => {
  if (lang === "zh") return n;
  return n.replace(/^[一-鿿·、\s]+/, "") || n;
};

// 外观: 以前每组折起来要一个个点开, 现在各组直接摊开排成几栏 (整页有自己的滚动区)
function playerAppearanceHtml(p) {
  if (!p.appearance.found) return `<div class="muted">${t("no-app")}</div>`;
  const groups = p.appearance.groups.map((g) =>
    `<div class="app-group"><h4>${esc(appCatName(g))} <span class="muted">${g.fields.length}</span></h4>
     <div class="chips">${g.fields.map((f) => `<span class="motion" title="${esc(f.name)}">${esc(appFieldName(f.name))} ${f.value}</span>`).join("")}</div></div>`).join("");
  return `<div class="app-flag">${t("face-flag")}<b>${p.appearance.face_flag ? t("face-on") : t("face-off")}</b>
    <span class="muted">${t("face-note")}</span></div><div class="app-groups">${groups}</div>`;
}

function drawRadar(radar) {
  const cv = $("#radar");
  if (!cv || !radar) return;
  // 画布像素跟着屏幕像素 (高分屏、界面放大 R-134), 不然放大后发糊; 画的时候还按 230×190 的坐标
  const s = Math.min(3, (window.devicePixelRatio || 1) * zk());
  cv.style.width = "230px";
  cv.style.height = "190px";
  cv.width = Math.round(230 * s);
  cv.height = Math.round(190 * s);
  const ctx = cv.getContext("2d");
  ctx.scale(s, s);
  const css = getComputedStyle(document.documentElement);
  const color = (v) => css.getPropertyValue(v).trim();
  const cx = 115, cy = 98, R = 68;
  const pt = (r, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 3;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  };
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.strokeStyle = color("--fill-hi");
  ctx.lineWidth = 1;
  for (const f of [1 / 3, 2 / 3, 1]) {
    ctx.beginPath();
    radar.forEach((_, i) => {
      const [x, y] = pt(R * f, i);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
  }
  ctx.fillStyle = color("--ink-2");
  ctx.font = `600 11px ${color("--font-ui")}`;
  ctx.textAlign = "center";
  radar.forEach((d, i) => {
    const [x0, y0] = pt(R, i);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x0, y0);
    ctx.stroke();
    const [lx, ly] = pt(R + 16, i);
    ctx.fillText(d.axis, lx, ly + 4);
  });
  ctx.beginPath();
  radar.forEach((d, i) => {
    const [x, y] = pt(R * d.value, i);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = color("--accent");
  ctx.globalAlpha = 0.22;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = color("--accent");
  ctx.lineWidth = 2;
  ctx.stroke();
}

// ------------------------------------------------------------ 场上指令 (R-130)
// 比赛进行中切出来 (或用局域网里的手机, --lan) 改全队战术和个人指令: 写进游戏里的战术表, 一秒内生效 (match_instructions/*.py)。
// 三个标签 = 三个阶段 (控球时 / 攻守转换 / 无球时)。左边是场上的实时站位, 点一个人改他的个人指令 (按位置或按人);
// 右边是指令卡片, 按 match_instructions/catalog.json 画, 引擎做不到的锁着 (「暂不可用」)。滑杆是一排档位: 手柄 / 键盘左右走、A 选,
// 鼠标和手指可以直接拖; 选项是一排胶囊 (R-57 的分段选择)。B 先退回全队指令, 再退出页面。
const MI_PHASES = ["in_possession", "in_transition", "out_of_possession"];
let mi = null;          // { cat, idx, v: 最近一次的状态, sel: { s } | null, applyTo, undo: [], busy }
let miTimer = null;
let miSolo = false;     // 局域网里的手机 / 平板 (--lan): 只有场上指令, 没有主页和别的页面

const miL = (x) => (x ? (lang === "zh" ? x.zh || x.en : x.en || x.zh) || "" : "");
const miMatch = () => (mi && mi.v.match) || null;
function miMine() {
  const m = miMatch();
  if (m) return m.teams[m.side];
  const p = mi && mi.v.plan_xi;
  return p ? { index: null, tid: p.tid, zh: p.zh, latin: p.latin, players: p.players, you: true } : null;
}
const miOpp = () => { const m = miMatch(); return m ? m.teams[1 - m.side] : null; };
const miTeamName = (tm) => (tm && (lang === "zh" ? tm.zh : tm.latin)) || (tm && tm.tid ? teamName(tm.tid) : t("mi-title"));
const miVersion = () => (mi && mi.v.engine && mi.v.status !== "no_engine" && mi.v.engine.version) || null;
const miPlayer = (s) => { const m = miMine(); return m ? m.players.find((p) => p.s === s) || null : null; };
const miPos = (p) => (p ? posL(p.pos) || t("mi-role-" + (p.role ?? 4)) : "");
const miName = (p) => (p ? (lang === "zh" ? p.name : p.roman || p.name) || "#" + (p.s + 1) : "");
// 球场上只写姓 (「达约·于帕梅卡诺」-> 于帕梅卡诺, Kylian Mbappé -> Mbappé), 全名在选中后的页头
const miShort = (p) => { const n = miName(p), parts = n.split(/[·・\s]+/).filter(Boolean); return parts.length > 1 ? parts[parts.length - 1] : n; };
const miDefault = (x) => (mi.v.live && mi.v.live[x.id] != null ? mi.v.live[x.id] : x.control.default);
// 一条指令现在的值和它从哪来: team (全队) / player (按人) / position (按位置) / null (默认)
function miValue(x) {
  const v = mi.v.values;
  if (x.scope === "team") return x.id in v.team ? [v.team[x.id], "team"] : [miDefault(x), null];
  const p = mi.sel && miPlayer(mi.sel.s);
  if (!p) return [miDefault(x), null];
  const byPid = p.pid && v.players[String(p.pid)];
  if (byPid && x.id in byPid) return [byPid[x.id], "player"];
  const byPos = v.positions[String(p.s)];
  if (byPos && x.id in byPos) return [byPos[x.id], "position"];
  return [miDefault(x), null];
}
// ok = 能改; locked = 暂不可用 (目录里是 decoded / unavailable, 或者要战术引擎以外的代码); v2 = 游戏里的引擎是 v1, 这条要 v2
function miState(x) {
  if (!x.runnable) return "locked";
  const ver = miVersion();
  return ver && (x.engine || 1) > ver ? "v2" : "ok";
}
const miIsChoice = (c) => c.type === "choice" || c.type === "options";
const miInPhase = (x, phase) => x.phase === phase || (x.phase === "both" && phase !== "in_transition");
// 控件的值 -> 目录 mapping 的键 (和 catalog.key_of 一样: -2 -> "-2", 0.5 -> "0.5")
const miKey = (v) => (typeof v === "number" ? String(Number(v.toFixed(6))) : typeof v === "boolean" ? (v ? "on" : "off") : String(v));
const miVizAt = (x, v) => { const m = x && x.viz_map; return m && miKey(v) in m ? m[miKey(v)] : 0; };
const miSlug = (k) => String(k).toLowerCase().replace(/[^a-z0-9]+/g, "-");
const MI_FOLD = 4;      // 全锁着的卡片超过这么多条就先收起来 (比如 eFootball 自带的那一大堆开关)
function miPlayerTweaked(p) {
  const v = mi.v.values, a = v.positions[String(p.s)], b = p.pid && v.players[String(p.pid)];
  return !!((a && Object.keys(a).length) || (b && Object.keys(b).length));
}
function miNotches(c) {
  const n = Math.round((c.max - c.min) / c.step), dec = (String(c.step).split(".")[1] || "").length;
  return Array.from({ length: n + 1 }, (_, i) => Number((c.min + i * c.step).toFixed(dec)));
}
function miValText(x, v) {
  const c = x.control;
  if (miIsChoice(c)) { const o = c.options.find((y) => String(y.value) === String(v)); return o ? miL(o.label) : String(v); }
  if (c.type === "toggle") return t(v ? "mi-on" : "mi-off");
  const stopAt = (a) => (c.stops || []).find((s) => Math.abs(s.at - a) < 1e-9);
  const stop = stopAt(v);
  if (stop && (!c.unit || v === 0)) return miL(stop.label);      // -2..2 的档直接说「偏宽」; 0 米就是「标准」
  if (c.mirror && v) {                                           // 左右那种 (+ = 往左): 写「4 m · 往左」, 不写正负号
    const end = stopAt(v > 0 ? c.max : c.min);
    return `${Math.abs(v)} m${end ? " · " + miL(end.label) : ""}`;
  }
  const sign = c.min < 0 && v ? (v > 0 ? "+" : "−") : "";
  const num = c.unit === "x" ? "×" + Number(v).toFixed(1) : `${sign}${Math.abs(v)}${c.unit === "m" ? " m" : ""}`;
  return stop ? `${num} · ${miL(stop.label)}` : num;
}
// 滑杆上一个值的位置 (0..100%); mirror 的滑杆反着画 (目录里 + 是往左, 画出来左边还是左)
const miFrac = (c, v) => ((c.mirror ? c.max - v : v - c.min) / (c.max - c.min)) * 100;
const miVisNotches = (c) => (c.mirror ? miNotches(c).reverse() : miNotches(c));
// 球场坐标 (往前 u, 往右 v, 米; 你的队往上攻) -> 在球场框里的百分比位置
// 横着的球场 (你的队往右攻, 左路在上面, 和游戏的 Game Plan 一样): 往前 u -> 横坐标, 往右 v -> 纵坐标
const miXYL = (u, v) => `left:${Math.max(2, Math.min(98, ((u + 52.5) / 105) * 100)).toFixed(2)}%;top:${Math.max(5, Math.min(95, ((v + 34) / 68) * 100)).toFixed(2)}%`;
const miUV = (el, ev) => {
  const r = el.getBoundingClientRect();
  return [Math.max(-51, Math.min(51, ((ev.clientX - r.left) / r.width) * 105 - 52.5)), Math.max(-33, Math.min(33, ((ev.clientY - r.top) / r.height) * 68 - 34))];
};
const MI_PITCH_L = `<svg class="tac-svg" viewBox="0 0 105 68" preserveAspectRatio="none" aria-hidden="true"><g vector-effect="non-scaling-stroke">`
  + `<rect x="1.5" y="1.5" width="102" height="65"/><line x1="52.5" y1="1.5" x2="52.5" y2="66.5"/><circle cx="52.5" cy="34" r="9.15"/><circle cx="52.5" cy="34" r=".6" class="dot"/>`
  + `<rect x="1.5" y="13.85" width="16.5" height="40.3"/><rect x="1.5" y="24.85" width="5.5" height="18.3"/><circle cx="12.5" cy="34" r=".6" class="dot"/>`
  + `<rect x="87" y="13.85" width="16.5" height="40.3"/><rect x="98" y="24.85" width="5.5" height="18.3"/><circle cx="92.5" cy="34" r=".6" class="dot"/></g></svg>`;
// 竖着的球场 (R-158): 首发标签用它 —— 自家球门在下、往上进攻, 和站位表 TAC_PITCH 的坐标同向, 不用转。
// 几何就是 MI_PITCH_L 转 90°(x/y 对调), viewBox 和 CSS 的 aspect-ratio 68/105 一致, 所以中圈是正圆, 不用再拿 HTML 画 (R-81 那个补丁不需要了)
const MI_PITCH_P = `<svg class="tac-svg" viewBox="0 0 68 105" preserveAspectRatio="none" aria-hidden="true"><g vector-effect="non-scaling-stroke">`
  + `<rect x="1.5" y="1.5" width="65" height="102"/><line x1="1.5" y1="52.5" x2="66.5" y2="52.5"/><circle cx="34" cy="52.5" r="9.15"/><circle cx="34" cy="52.5" r=".6" class="dot"/>`
  + `<rect x="13.85" y="1.5" width="40.3" height="16.5"/><rect x="24.85" y="1.5" width="18.3" height="5.5"/><circle cx="34" cy="12.5" r=".6" class="dot"/>`
  + `<rect x="13.85" y="87" width="40.3" height="16.5"/><rect x="24.85" y="98" width="18.3" height="5.5"/><circle cx="34" cy="92.5" r=".6" class="dot"/></g></svg>`;
const miShapeOf = (phase) => (phase === "out_of_possession" ? "out" : "in");     // 「攻守转换」没有自己的站位, 画有球时的
// 这个人这一边 (in / out) 的角色; Basic (没选) -> null
function miRoleOf(p, ph) {
  const id = ph === "out" ? p.rout : p.rin;
  return (mi.roles && (mi.roles[ph] || []).find((r) => r.id === id)) || null;
}

// ---- 画
function miStatusHtml() {
  const v = mi.v, e = v.engine || {};
  const bits = [v.killed ? `<span class="mi-state killed"><i></i>${esc(t("mi-st-killed"))}</span>`
    : `<span class="mi-state ${esc(v.status)}"><i></i>${esc(t("mi-st-" + v.status))}</span>`];
  if (e.version && v.status !== "no_engine") bits.push(esc(tf("mi-engine-v", { v: e.version })));
  if (v.readonly) bits.push(esc(t("mi-st-readonly")));
  if (v.last && v.last.ok && v.last.writes) bits.push(esc(tf("mi-written", { t: v.last.time })));
  if (v.last && !v.last.ok) bits.push(`<span class="mi-err">${esc(tf("mi-write-fail", { e: v.last.error }))}</span>`);
  return bits.join(`<span class="mi-sep">·</span>`);
}
// 卡片上方的一句提醒 (最要紧的那一条), 能处理的带按钮
function miBanner() {
  const v = mi.v, e = v.engine || {};
  const box = (text, btn = "", cls = "") => `<div class="mi-banner${cls ? " " + cls : ""}"><span>${text}</span>${btn}</div>`;
  if (v.cat_error) return box(esc(tf("mi-cat-error", { e: v.cat_error })), "", "warn");
  if (v.killed) return box(esc(t("mi-killed")), `<button class="pill primary" data-act="mi-resume">${t("mi-resume")}</button>`, "warn");
  if (["nowin", "no_game", "no_access"].includes(v.status)) {
    return box(esc(t("mi-why-" + v.status)));   // R-145: 不再带「进入游戏」(页顶有, 手柄长按 Xbox 键也行)
  }
  if (v.status === "no_engine" && e.why === "installing") return box(esc(t("mi-why-installing")));
  if (v.status === "no_engine") return box(`${esc(t("mi-why-no_engine"))} <code>tactics.on</code> ${esc(t("mi-why-no_engine-2"))}`, "", "warn");
  if (v.status === "bad_engine") {
    const k = "mi-bad-" + (e.why || "");
    return box(esc(STRINGS[k] ? tf(k, { g: e.game_build || "?", e: e.engine_build || "?" }) : tf("mi-why-bad_engine", { w: e.why || "?" })), "", "warn");
  }
  if (v.readonly) return box(esc(t("mi-why-readonly")));
  if (e.enable === 0) return box(esc(t("mi-enable-off")), `<button class="pill" data-act="mi-enable">${t("mi-enable")}</button>`, "warn");
  if (v.last && v.last.warn === "no_bp") return box(esc(t("mi-no-bp")), "", "warn");
  if (v.status === "menu") return box(esc(tf(v.auto ? "mi-why-menu" : "mi-why-menu-off", { p: v.plan })));
  if (v.status === "match" && v.hold && v.tweaks) return box(esc(t("mi-hold-" + v.hold)));
  if (v.status === "match" && !v.armed && v.tweaks) return box(esc(t("mi-why-unarmed")), `<button class="pill primary" data-act="mi-apply">${t("mi-apply-now")}</button>`);
  if (v.status === "match" && e.version === 1) return box(esc(t("mi-why-v1")));
  return "";
}
function miDotHtml(p, ph) {
  const on = !!(mi.sel && mi.sel.s === p.s);
  const at = p[ph] || (p.u != null ? [p.u, p.v] : null);
  const cls = ["mi-dot", p.gk ? "gk" : "", p.cursor ? "cursor" : "", on ? "sel" : "", miPlayerTweaked(p) ? "tweaked" : "", at ? "" : "nopos",
    p.pid ? "" : "noface"].filter(Boolean).join(" ");
  // 和战术页的球员卡一个样子 (R-66): 脸 + 左上角位置 + 下面的姓 + 角色 (有球时写角色, 无球时写他的活儿)
  const mine = miMine(), role = miRoleOf(p, ph);
  const face = p.pid ? `<img class="face" src="${img("face", p.pid)}" loading="lazy" ${faceErr(mine && mine.tid)} alt="">` : "";
  const rl = role ? `<span class="mi-rl">${esc(miL(role.label))}</span>` : "";
  return `<button type="button" class="${cls}" id="mi-p-${p.s}" data-mis="${p.s}" style="${at ? miXYL(at[0], at[1]) : ""}" aria-pressed="${on}"
    aria-label="${esc(miPos(p) + " " + miName(p) + (role ? " · " + miL(role.label) : ""))}">${face}<span class="mi-pos">${esc(miPos(p))}</span><span class="mi-nm">${esc(miShort(p))}</span>${rl}</button>`;
}
function miPitchHtml(phase) {
  const mine = miMine(), m = miMatch(), ph = miShapeOf(phase);
  const head = mine ? `${mine.tid ? emblem(mine.tid) : ""}<span>${esc(miTeamName(mine))}</span>` : esc(t("mi-no-team"));
  const side = m && m.ambiguous ? `<div class="mi-side"><span class="seg-cap">${t("mi-side")}</span><span class="seg" role="radiogroup">${m.teams.map((tm) =>
    `<button type="button" role="radio" id="mi-side-${tm.index}" data-act="mi-side" data-side="${tm.index}" aria-checked="${tm.you}">${esc(miTeamName(tm))}</button>`).join("")}</span></div>` : "";
  const state = m ? `<span class="mi-live${m.open_play ? " on" : ""}"><i></i>${t(m.frozen ? "mi-frozen" : m.open_play ? "mi-live" : "mi-paused")}</span>` : `<span class="muted">${t("mi-plan-xi")}</span>`;
  return `<section class="panel mi-pitch-panel">
    <div class="mi-pitch-head"><h2 class="panel-head">${head}<span class="muted mi-shape-cap">${esc(t(ph === "out" ? "mi-shape-out" : "mi-shape-in"))}</span></h2>${state}</div>${side}
    <div class="mi-pitch-wrap"><div class="mi-pitch tac-pitch land" id="mi-pitch" data-nav-group="mi-pitch" data-ph="${ph}">${MI_PITCH_L}${mine ? mine.players.map((p) => miDotHtml(p, ph)).join("") : ""}</div></div>
    <div class="mi-pitch-foot"><span class="muted" title="${esc(t("mi-drag-hint"))}">${esc(t("mi-drag-hint"))}</span></div>
  </section>`;
}
// 选中一个人: 最上面一张「角色」卡 —— eFootball 自己的两种角色 (控球时 / 无球时), 只列游戏里这个位置能选的
function miRoleCardHtml(p) {
  if (p.gk || !mi.roles) return "";
  const ok = !mi.v.killed, where = p.slot_pos || p.pos || "";
  const row = (ph) => {
    const rs = (mi.roles[ph] || []).filter((r) => r.positions.includes(where));
    if (!rs.length) return "";
    const cur = miRoleOf(p, ph);
    const btn = (id, label, on) => `<button type="button" role="radio" id="mi-r-${ph}-${esc(id)}" data-act="mi-role" data-ph="${ph}" data-rid="${esc(id)}"
      aria-checked="${on}"${ok ? "" : " disabled"}>${esc(label)}</button>`;
    return `<div class="mi-role-row"><span class="seg-cap">${t(ph === "out" ? "mi-role-out" : "mi-role-in")}</span>
      <span class="seg mi-seg" role="radiogroup" aria-label="${esc(t(ph === "out" ? "mi-role-out" : "mi-role-in"))}">${btn("basic", t(ph === "out" ? "mi-role-none" : "mi-role-basic"), !cur)}${rs.map((r) => btn(r.id, miL(r.label), !!(cur && cur.id === r.id))).join("")}</span>
      ${cur ? `<p class="mi-help">${esc(miL(cur.help))}</p>` : ""}</div>`;
  };
  const rows = row("in") + row("out");
  if (!rows) return "";
  const tweaked = !!(miRoleOf(p, "in") || miRoleOf(p, "out"));
  return `<section class="mi-card mi-role-card${tweaked ? " tweaked" : ""}" id="mi-g-role"><header class="mi-card-head"><h3>${t("mi-role")}</h3>
    ${tweaked ? `<span class="mi-chip on">${t("mi-tweaked")}</span>` : ""}</header>${rows}
    <p class="mi-help muted">${esc(tf("mi-role-note", { p: where }))}</p></section>`;
}
function miSliderHtml(x, val, ok) {
  const c = x.control, ns = miVisNotches(c);
  const pos = (v) => miFrac(c, v);
  const d = miDefault(x), a = Math.min(pos(d), pos(val)), b = Math.max(pos(d), pos(val));
  return `<div class="mi-slider${ok ? "" : " off"}" data-mislider="${esc(x.id)}">
    <div class="mi-track" aria-hidden="true"><i class="mi-fill" style="left:${a}%;width:${b - a}%"></i><i class="mi-zero" style="left:${pos(d)}%"></i></div>
    <div class="mi-notches" role="radiogroup" aria-label="${esc(miL(x.label))}">${ns.map((v, k) => {
      const on = Math.abs(v - val) < 1e-9;
      return `<button type="button" role="radio" class="mi-notch${on ? " on" : ""}" id="mi-n-${esc(x.id)}-${k}" data-mii="${esc(x.id)}" data-miv="${v}"
        aria-checked="${on}" aria-label="${esc(miValText(x, v))}" style="left:${pos(v)}%"${ok ? "" : " disabled"}></button>`;
    }).join("")}</div>
    <div class="mi-stops" aria-hidden="true">${(c.stops || []).filter((s) => s.at === c.min || s.at === c.max || Math.abs(s.at - c.default) < 1e-9)
      .sort((p, q) => pos(p.at) - pos(q.at)).map((s) => `<span style="left:${pos(s.at)}%">${esc(miL(s.label))}</span>`).join("")}</div>
  </div>`;
}
function miNote(x) {
  const ver = miVersion();
  const notes = [];
  if (ver === 1 && x.inonly) notes.push(t("mi-both-v1"));
  if (x.lateral && mi.v.handed && !mi.v.handed.auto) notes.push(t("mi-handed"));
  return notes.length ? `<span class="mi-note">${esc(notes.join(" "))}</span>` : "";
}
// named: 卡片上有几条 (每条写自己的名字); chip: 这条锁着、卡片别的能改时, 名字旁边挂一个「暂不可用」
function miCtlHtml(x, named, chipped = false) {
  const st = miState(x), ok = st === "ok";
  if (!ok) {   // 锁着的: 只写有哪些选项 (一行灰字) 和说明 (就是锁着的原因), 不画一排按不动的按钮
    const c = x.control, stops = c.stops || [];
    const what = miIsChoice(c) ? c.options.map((o) => miL(o.label)).join(" · ")
      : c.type === "slider" ? (stops.length ? [stops[0], stops[stops.length - 1]].map((s) => miL(s.label)).join(" … ") : `${c.min} … ${c.max}`)
      : `${t("mi-on")} / ${t("mi-off")}`;
    const chip = named && chipped ? `<span class="mi-chip lock mini"><i class="mi-lock" aria-hidden="true"></i>${t(st === "v2" ? "mi-needs-v2" : "mi-locked")}</span>` : "";
    const code = st === "locked" && x.lock === "code" ? `<p class="mi-why">${esc(t("mi-code-note"))}</p>` : "";
    return `<div class="mi-ctl off" data-mic="${esc(x.id)}">${named ? `<div class="mi-ctl-head"><span class="mi-ctl-name">${esc(miL(x.label))}</span>${chip}</div>` : ""}
      <p class="mi-opts">${esc(what)}</p><p class="mi-help">${esc(miL(x.help))}</p>${code}</div>`;
  }
  const [val, src] = miValue(x);
  const chip = src === "player" || src === "position" ? `<span class="mi-src">${t(src === "player" ? "mi-src-player" : "mi-src-pos")}</span>` : "";
  const head = `<div class="mi-ctl-head">${named ? `<span class="mi-ctl-name">${esc(miL(x.label))}</span>` : ""}<span class="mi-val">${esc(miValText(x, val))}</span>${chip}</div>`;
  const c = x.control;
  let ctl;
  if (c.type === "slider") ctl = miSliderHtml(x, val, ok);
  else if (miIsChoice(c)) {
    ctl = `<span class="seg mi-seg" role="radiogroup" aria-label="${esc(miL(x.label))}">${c.options.map((o) => `<button type="button" role="radio"
      id="mi-o-${esc(x.id)}-${esc(String(o.value))}" data-mii="${esc(x.id)}" data-miv="${esc(String(o.value))}" aria-checked="${String(o.value) === String(val)}"${ok ? "" : " disabled"}>${esc(miL(o.label))}</button>`).join("")}</span>`;
  } else {
    ctl = `<button type="button" class="pill mi-toggle" id="mi-t-${esc(x.id)}" data-mii="${esc(x.id)}" data-miv="${val ? "false" : "true"}" aria-pressed="${!!val}"${ok ? "" : " disabled"}>${t(val ? "mi-on" : "mi-off")}</button>`;
  }
  return `<div class="mi-ctl${ok ? "" : " off"}" data-mic="${esc(x.id)}">${head}${ctl}<p class="mi-help">${esc(miL(x.help))}${ok ? miNote(x) : ""}</p></div>`;
}
// 卡片上的小图, 和左边的球场一个方向 (你的队往上攻): 宽度 (阵型收紧 / 拉开的样子, 圈是原来的、点是调过的) 和
// 两根线 (压迫线、防线; 画的是自家半场到对方半场一截, 鼠标 / 手指能直接上下拖)
const MI_TEMPLATE = [[-28, -22], [-33, -8], [-33, 8], [-28, 22], [-13, -12], [-21, 0], [-13, 12], [4, -23], [8, 0], [4, 23]];
const MI_LTOP = 20, MI_LSPAN = 60;   // 两根线那张图: 从往前 20 米 (y = 0) 画到往后 40 米 (y = 60)
const miLY = (u) => (MI_LTOP - u).toFixed(2);
const miLDy = (u) => (MI_LTOP - u < 6 ? 5 : -1.4);    // 线贴着上边时, 名字写在线下面 (不然被裁掉)
function miVizHtml(g) {
  const wide = g.items.find((x) => x.viz === "width" && miState(x) === "ok");
  if (wide) {
    const W = miVizAt(wide, miValue(wide)[0]) || 1, mine = miMine();
    let pts = mine ? mine.players.filter((p) => !p.gk && p.u != null) : [];
    if (pts.length < 5) pts = MI_TEMPLATE.map(([u, v]) => ({ u, v }));
    const c = pts.reduce((a, p) => a + p.v, 0) / pts.length;
    const us = pts.map((p) => p.u), lo = Math.min(...us) - 4, hi = Math.max(...us) + 4;
    const y = (u) => (((hi - u) / (hi - lo || 1)) * 40 + 5).toFixed(2);
    const dot = (p, w, cls) => `<circle class="${cls}" cx="${(34 + Math.max(-33, Math.min(33, c + w * (p.v - c)))).toFixed(2)}" cy="${y(p.u)}" r="2"/>`;
    return `<svg class="mi-viz" viewBox="0 0 68 50" aria-hidden="true"><rect class="mi-viz-pitch" x="0.5" y="0.5" width="67" height="49" rx="2"/>
      ${pts.map((p) => dot(p, 1, "was")).join("")}${pts.map((p) => dot(p, W, "now")).join("")}</svg>`;
  }
  const front = g.items.find((x) => x.viz === "engagement"), back = g.items.find((x) => x.viz === "line");
  if (front || back) {
    const at = (x) => (x && miState(x) === "ok" ? miVizAt(x, miValue(x)[0]) : 0);     // 这一档是几米
    const fm = at(front), bm = at(back);
    const line = (u, x, cls) => `<g class="mi-vline ${cls}${miState(x) === "ok" ? "" : " off"}" data-miline="${esc(x.id)}">
      <line x1="2" x2="66" y1="${miLY(u)}" y2="${miLY(u)}"/><text x="3" y="${miLY(u)}" dy="${miLDy(u)}">${esc(miL(x.label))}</text></g>`;
    return `<svg class="mi-viz lines" viewBox="0 0 68 ${MI_LSPAN}" data-miviz="lines" aria-hidden="true">
      <rect class="mi-viz-pitch" x="0.5" y="0.5" width="67" height="${MI_LSPAN - 1}" rx="2"/><line class="mi-viz-half" x1="0" x2="68" y1="${miLY(0)}" y2="${miLY(0)}"/>
      <circle class="mi-viz-half" cx="34" cy="${miLY(0)}" r="9.15" fill="none"/>
      ${front ? line(8 + fm, front, "front") : ""}${back ? line(-28 + fm + bm, back, "back") : ""}</svg>`;
  }
  return "";
}
// 一张卡片: 能改的在前、要 v2 的其次、暂不可用的最后 (灰字写选项和说明); 全锁着的卡片整张灰, 条目多的先收起来
function miCardHtml(g) {
  const rank = { ok: 0, v2: 1, locked: 2 };
  const items = g.items.map((x) => [x, miState(x)]).sort((a, b) => rank[a[1]] - rank[b[1]]);
  const usable = items.filter(([, s]) => s === "ok").map(([x]) => x);
  const locked = !usable.length;
  const tweaked = usable.some((x) => miValue(x)[1] !== null);
  const fresh = usable.some((x) => x.status === "built");
  const glabel = mi.cat.groups && mi.cat.groups[g.k] ? miL(mi.cat.groups[g.k]) : "";
  const title = g.items.length > 1 && glabel ? glabel : miL(g.items[0].label);
  const lockOf = items.map(([x, s]) => (s === "v2" ? "v2" : x.lock || "decoded"));
  const why = lockOf.includes("v2") ? "v2" : lockOf.every((w) => w === lockOf[0]) ? lockOf[0] : "decoded";
  const chips = (tweaked ? `<span class="mi-chip on">${t("mi-tweaked")}</span>` : "")
    + (fresh ? `<span class="mi-chip new" title="${esc(t("mi-new-why"))}">${t("mi-new")}</span>` : "")
    + (locked ? `<span class="mi-chip lock"><i class="mi-lock" aria-hidden="true"></i>${t(why === "v2" ? "mi-needs-v2" : "mi-locked")}</span>` : "");
  const slug = miSlug(g.k), fold = locked && g.items.length > MI_FOLD, folded = fold && !mi.open.has(g.k);
  const head = fold
    ? `<button type="button" class="mi-card-head mi-fold" id="mi-f-${slug}" data-act="mi-fold" data-card="${esc(g.k)}" aria-expanded="${!folded}">
        <h3>${esc(title)}</h3>${chips}<i class="mi-caret" aria-hidden="true"></i><span class="mi-count">${esc(tf("mi-n-locked", { n: g.items.length }))}</span></button>`
    : `<header class="mi-card-head"><h3>${esc(title)}</h3>${chips}</header>`;
  const body = folded ? "" : (locked ? "" : miVizHtml(g)) + items.map(([x]) => miCtlHtml(x, g.items.length > 1, !locked)).join("");
  const note = locked && !fold ? ` tabindex="0" role="note" aria-disabled="true" data-act="mi-locked" data-why="${why}"` : "";
  return `<section class="mi-card${locked ? " locked" : ""}${tweaked ? " tweaked" : ""}${folded ? " folded" : ""}" id="mi-g-${slug}"${note}>${head}${body}</section>`;
}
function miCardsHead(p, phase) {
  if (!p) {
    const plans = `<span class="seg mi-plans" role="radiogroup" aria-label="${esc(t("mi-plan"))}">${["A", "B", "C"].map((k) => `<button type="button" role="radio"
      id="mi-plan-${k}" data-act="mi-plan" data-plan="${k}" aria-checked="${mi.v.plan === k}">${t("mi-plan")} ${k}${mi.v.plans[k] ? `<span class="n">${mi.v.plans[k]}</span>` : ""}</button>`).join("")}</span>`;
    // 预设打法: 点一下整份放进正在用的方案 (撤销能退回去)
    const ps = mi.v.presets || [];
    const presets = ps.length ? `<div class="mi-presets"><span class="seg-cap">${t("mi-presets")}</span>${ps.map((x) => `<button type="button" class="pill ghost"
      id="mi-preset-${esc(x.id)}" data-act="mi-preset" data-preset="${esc(x.id)}" title="${esc(miL(x.help))}"${mi.v.killed ? " disabled" : ""}>${esc(miL(x.label))}</button>`).join("")}</div>` : "";
    return `<div class="mi-head"><h2 class="panel-head">${t("mi-team")} <span class="muted">${esc(t("mi-phase-" + phase))}</span></h2>${plans}</div>${presets}${miBanner()}`;
  }
  const mine = miMine();
  const apply = `<span class="seg-field"><span class="seg-cap">${t("mi-apply-to")}</span><span class="seg" role="radiogroup">
    <button type="button" role="radio" id="mi-to-position" data-act="mi-apply-to" data-to="position" aria-checked="${mi.applyTo !== "player"}">${esc(tf("mi-apply-pos", { p: miPos(p) }))}</button>
    <button type="button" role="radio" id="mi-to-player" data-act="mi-apply-to" data-to="player" aria-checked="${mi.applyTo === "player"}"${p.pid ? "" : " disabled"}>${t("mi-apply-player")}</button></span></span>`;
  const note = p.gk ? t("mi-gk-note") : p.cursor ? t("mi-cursor") : "";
  return `<div class="mi-head player">${p.pid ? `<img class="face" src="${img("face", p.pid)}" ${faceErr(mine && mine.tid)} alt="">` : ""}
    <div class="mi-who"><b>${esc(miName(p))}</b><span class="muted">${esc(miPos(p))}${p.reg && p.reg !== p.pos ? ` · ${esc(tf("mi-reg", { p: posL(p.reg) }))}` : ""} · ${esc(t("mi-phase-" + phase))}</span></div>${apply}</div>
    ${note ? `<div class="mi-banner"><span>${esc(note)}</span></div>` : miBanner()}`;
}
function miActionsHtml(p) {
  const reset = p ? `<button class="pill ghost" data-act="mi-reset" data-scope="${mi.applyTo === "player" && p.pid ? "player" : "position"}">${t(mi.applyTo === "player" && p.pid ? "mi-reset-player" : "mi-reset-pos")}</button>`
    : `<button class="pill ghost" data-act="mi-reset" data-scope="team">${t("mi-reset-team")}</button>`;
  return `<div class="mi-actions"><button class="pill ghost" data-act="mi-undo"${mi.undo.length ? "" : " disabled"}>${t("mi-undo")}</button>${reset}
    <span class="dl-sep"></span><button class="pill ghost" data-act="mi-auto" aria-pressed="${!!mi.v.auto}">${t(mi.v.auto ? "mi-auto-on" : "mi-auto-off")}</button>
    <button class="pill ghost danger" data-act="mi-reset-all">${t("mi-reset-all")}</button>
    ${mi.v.killed ? `<button class="pill ghost" id="mi-killbtn" data-act="mi-resume">${t("mi-resume")}</button>`
    : `<button class="pill ghost danger" id="mi-killbtn" data-act="mi-kill">${t("mi-kill")}</button>`}</div>`;
}
function miBoardHtml(phase) {
  const p = mi.sel && miPlayer(mi.sel.s);
  const list = mi.cat.instructions.filter((x) => !x.hidden && x.scope === (p ? "player" : "team") && miInPhase(x, phase));
  const groups = [];
  for (const x of list) {
    const k = x.card || x.group;
    let g = groups.find((y) => y.k === k);
    if (!g) groups.push((g = { k, items: [] }));
    g.items.push(x);
  }
  // 有能改的卡片在前, 整张锁着的在后 (各自照目录的顺序)
  const live = groups.filter((g) => g.items.some((x) => miState(x) !== "locked"));
  const sorted = [...live, ...groups.filter((g) => !live.includes(g))];
  const cards = sorted.length ? sorted.map(miCardHtml).join("") : `<div class="empty">${t(p ? "mi-none-player" : "no-data")}</div>`;
  const role = p ? miRoleCardHtml(p) : miAiCardHtml();
  return `<div class="mi-grid">${miPitchHtml(phase)}<section class="panel fill mi-cards-panel">${miCardsHead(p, phase)}${scroller(`<div class="mi-cards">${role}${cards}</div>`)}${miActionsHtml(p)}</section></div>`;
}

// 对手教练 (R-131): 球队那一页最上面一张卡 —— 开关、风格、比赛时长, 在管哪一队、第几分钟, 现在的调整 (带原因) 和记录
function miAiCardHtml() {
  const ai = mi.v.ai;
  if (!ai) return "";
  const s = ai.settings, on = !!s.on, dis = mi.v.killed || mi.v.readonly ? " disabled" : "";
  const seg = (cap, act, key, opts, cur, lab) => `<div class="mi-role-row"><span class="seg-cap">${t(cap)}</span><span class="seg mi-seg" role="radiogroup" aria-label="${esc(t(cap))}">${opts.map((o) =>
    `<button type="button" role="radio" id="mi-ai-${act}-${o}" data-act="mi-ai-${act}" data-${key}="${o}" aria-checked="${cur === o}"${dis}>${esc(lab(o))}</button>`).join("")}</span></div>`;
  const head = `<header class="mi-card-head"><h3>${t("mi-ai")}</h3><span class="mi-chip${on ? " on" : ""}">${t(on ? "mi-ai-on" : "mi-ai-off")}</span></header>`;
  const toggle = `<button type="button" class="pill${on ? " ghost" : " primary"}" id="mi-ai-toggle" data-act="mi-ai-toggle"${dis}>${t(on ? "mi-ai-turn-off" : "mi-ai-turn-on")}</button>`;
  if (!on) return `<section class="mi-card mi-ai-card" id="mi-g-ai">${head}<p class="mi-help">${esc(t("mi-ai-intro"))}</p>${toggle}</section>`;
  const av = ai.available;
  const team = av && av.team ? miTeamName(av.team) : "";
  const where = av === false ? t("mi-ai-two") : av == null ? t("mi-ai-menu")
    : ai.minute != null ? tf("mi-ai-managing", { t: team || "CPU", m: ai.minute }) : tf("mi-ai-managing-nomin", { t: team || "CPU" });
  const act = ai.active.length ? ai.active.map((a) => `<li class="mi-ai-move"><b>${esc(miL(a.title))}</b>${a.since != null ? ` <span class="muted">${esc(tf("mi-ai-since", { m: a.since }))}</span>` : ""}<p class="mi-help">${esc(miL(a.why))}</p></li>`).join("")
    : `<li class="muted">${esc(t(av && ai.minute != null && ai.minute < 7 ? "mi-ai-wait" : "mi-ai-none"))}</li>`;
  const se = ai.sees || {}, m0 = (v) => Math.round(v);
  const seen = [se.h_line != null && tf(se.h_line < 0 ? "mi-ai-s-line" : "mi-ai-s-line-up", { m: m0(Math.abs(se.h_line)) }),
    se.h_width != null && tf("mi-ai-s-width", { m: m0(se.h_width) }),
    ...["left", "right"].map((f) => se["h_fb_" + f] != null && tf(se["h_fb_" + f] < 0 ? "mi-ai-s-fb-back" : "mi-ai-s-fb",
      { s: lang === "zh" ? (f === "left" ? "左" : "右") : f, m: m0(Math.abs(se["h_fb_" + f])) })),
    se.a_poss != null && tf("mi-ai-s-poss", { p: m0(100 * (1 - se.a_poss)) }),
    se.goals && se.goals[0] != null && tf("mi-ai-s-score", { a: se.goals[0], b: se.goals[1], c: se.shots[0], d: se.shots[1] })].filter(Boolean);
  const sees = seen.length ? `<p class="mi-help"><span class="seg-cap">${t("mi-ai-sees")}</span> ${esc(seen.join(" · "))}</p>` : "";
  const cons = ai.considering.length ? `<p class="mi-help"><span class="seg-cap">${t("mi-ai-considering")}</span> ${ai.considering.map((c) => esc(miL(c.title))).join(" · ")}</p>` : "";
  const log = ai.log.length ? `<details class="mi-ai-log"><summary>${t("mi-ai-log")} (${ai.log.length})</summary><ul>${ai.log.slice(0, 8).map((e) =>
    `<li>${e.minute != null ? `${e.minute}' ` : ""}${e.on ? "+" : "−"} ${esc(miL((ai.titles || {})[e.id] || { en: e.id, zh: e.id }))}: ${esc(miL(e.why))}</li>`).join("")}</ul></details>` : "";
  return `<section class="mi-card mi-ai-card tweaked" id="mi-g-ai">${head}<p class="mi-help">${esc(where)}</p>
    ${sees}<h4 class="mi-ai-sub">${t("mi-ai-active")}</h4><ul class="mi-ai-moves">${act}</ul>${cons}${log}
    ${seg("mi-ai-style", "style", "style", ai.styles, s.style, (o) => t("mi-ai-style-" + o))}
    ${seg("mi-ai-length", "length", "len", [5, 10, 15, 20], s.length, (o) => tf("mi-ai-min", { n: o }))}
    <p class="mi-help muted">${esc(t("mi-ai-limit"))}</p>${toggle}</section>`;
}

// ---- 打开 / 刷新
function miInit(st) {
  const cat = st.catalog || (mi && mi.cat);
  mi = { cat, idx: Object.fromEntries(cat.instructions.map((x) => [x.id, x])), v: st, sel: mi ? mi.sel : null, roles: st.roles || (mi && mi.roles) || null,
    applyTo: mi ? mi.applyTo : "position", undo: mi ? mi.undo : [], busy: false, open: mi ? mi.open : new Set() };
}
async function openInstructions(nav = "push", tab = null) {
  if (!miSolo) return openTactics(nav, false, tab || "in_possession");   // R-134: 并进战术页, 停在场上指令的标签
  const seq = ++openSeq;
  let st;
  try {
    st = await api("/api/instructions/state?catalog=1");
  } catch (e) {
    return toast(e.message);
  }
  if (seq !== openSeq) return;
  delete $("#modal").dataset.player;
  miInit(st);
  const mine = miMine();
  const view = { label: () => t("mi-title"), reopen: (n) => openInstructions(n), mi: true, ui: { tab: tab || "in_possession" } };
  view.tabs = MI_PHASES.map((ph) => ({ k: ph, label: t("mi-phase-" + ph), html: () => miBoardHtml(ph) }));
  const title = mine ? esc(miTeamName(mine)) : t("mi-title");
  const bg = mine && mine.tid ? mine.tid : state && state.career ? state.career.user_team : null;
  // 页头带语言按钮: 局域网里的手机没有主页, 只能在这里换语言
  openModal(glowHtml(bg) + pageHead(title, t("mi-kicker"), `<span id="mi-status">${miStatusHtml()}</span>${langToggleHtml()}`), true, view, nav);
  miPoll();
}
const miSig = (v) => JSON.stringify([v.status, v.key, v.rev, v.plan, v.armed, v.auto, v.readonly, v.killed, v.hold, v.engine && v.engine.version, v.engine && v.engine.enable,
  v.last && v.last.time, v.last && v.last.ok, v.handed, v.match && [v.match.side, v.match.ambiguous, v.match.open_play, v.match.frozen,
    v.match.teams.map((tm) => tm.players.map((p) => [p.pid, p.pos, p.role, p.in, p.out, p.rin, p.rout]))],
  v.plan_xi && v.plan_xi.players.map((p) => [p.pid, p.in, p.out, p.rin, p.rout]),
  v.ai && [v.ai.settings, v.ai.minute, v.ai.available, v.ai.active.map((a) => a.id), v.ai.considering.map((c) => c.id), v.ai.log.length,
    Object.entries(v.ai.sees || {}).map(([k, x]) => (Array.isArray(x) ? x.join("-") : Math.round(x * (k === "a_poss" ? 100 : 1))))]]);
// 选中的人、焦点、各块滚到哪都照旧, 整个标签重画 (值变了、换了人、状态变了)
function miRerender() {
  const v = currentView;
  if (!v || !v.mi || $("#modal").hidden) return;
  if (mi.sel && !miPlayer(mi.sel.s)) mi.sel = null;
  const body = $("#modal-body .page-body");
  if (MI_PHASES.includes(v.ui.tab)) renderTab(v, v.ui.tab, 0, { scrolls: body ? scrollState(body) : null, focus: focusKey(document.activeElement) });
  const s = $("#mi-status");
  if (s) s.innerHTML = miStatusHtml();
}
// 只挪小点 (比赛中每半秒): 不重画, 焦点和滚动都不动
function miMove(st) {
  const m = st.match;
  if (!m) return;
  for (const tm of m.teams) {
    if (!tm.you) continue;
    for (const p of tm.players) {
      const el = $("#mi-p-" + p.s);
      if (el) el.classList.toggle("cursor", !!p.cursor);
    }
  }
  const live = $("#mi-pitch") && $(".mi-live");
  if (live) live.classList.toggle("on", !!m.open_play);
}
function miApply(st) {
  const changed = miSig(st) !== miSig(mi.v);
  mi.v = st;
  if (changed) miRerender();
  else miMove(st);
}
function miPoll() {
  clearTimeout(miTimer);
  miTimer = setTimeout(async () => {
    const v = currentView;
    if (!v || !v.mi || $("#modal").hidden) return;
    let st;
    try {
      st = await api("/api/instructions/state");
    } catch (e) {
      return miPoll();
    }
    if (currentView !== v || mi.busy) return miPoll();
    miApply(st);
    miPoll();
  }, document.hidden ? 2000 : 500);
}

// ---- 改
async function miPost(path, body, undoable = true) {
  if (mi.busy) return;
  mi.busy = true;
  const before = JSON.parse(JSON.stringify(mi.v.values));
  let st;
  try {
    st = await api(path, body);
  } catch (e) {
    mi.busy = false;
    return toast(e.message);
  }
  mi.busy = false;
  if (undoable && JSON.stringify(before) !== JSON.stringify(st.values)) {
    mi.undo.push(before);
    if (mi.undo.length > 40) mi.undo.shift();
  }
  const lastBefore = mi.v.last && mi.v.last.time;
  mi.v = st;
  miRerender();
  if (st.last && !st.last.ok && st.last.time !== lastBefore) toast(tf("mi-write-fail", { e: st.last.error }));
}
function miChange(id, value) {
  const x = mi && mi.idx[id];
  if (!x || miState(x) !== "ok") return;
  if (x.scope === "team") return miPost("/api/instructions/set", { scope: "team", id, value });
  const p = mi.sel && miPlayer(mi.sel.s);
  if (!p) return;
  const byPlayer = mi.applyTo === "player" && p.pid;
  miPost("/api/instructions/set", byPlayer ? { scope: "player", key: p.pid, id, value } : { scope: "position", key: p.s, id, value });
}
function miParse(x, raw) {
  if (x.control.type === "slider") return Number(raw);
  if (x.control.type === "toggle") return raw === "true";
  const o = (x.control.options || []).find((y) => String(y.value) === raw);     // 选项的值可以是数
  return o ? o.value : raw;
}
// 拖到哪个人身上: 指针落在他的脸 (圆) 上, 或者离脸中心 26 像素以内
function miHit(o, ev) {
  const f = o.querySelector(".face") || o, r = f.getBoundingClientRect();
  return Math.hypot(ev.clientX - (r.left + r.width / 2), ev.clientY - (r.top + r.height / 2)) < Math.max(26, r.width / 2);
}
function miSelect(s) {
  mi.sel = mi.sel && mi.sel.s === s ? null : { s };
  miRerender();
}
// ○ / B / Esc: 选着人时先退回全队指令 (局域网手机上也不离开场上指令)
function miBack() {
  if (!currentView || !currentView.mi || $("#modal").hidden) return false;
  if (mi.sel && MI_PHASES.includes(currentView.ui.tab)) {
    const s = mi.sel.s;
    mi.sel = null;
    miRerender();
    const dot = $("#mi-p-" + s);
    if (dot && UI.mode !== "pointer") UI.focus(dot, true);
    return true;
  }
  return miSolo;
}
// 拖滑杆 (鼠标 / 手指): 边拖边预览, 松手才写; 手柄 / 键盘的「点」(detail = 0) 走下面的点击
function miPreview(sl, x, v) {
  sl.querySelectorAll(".mi-notch").forEach((b) => {
    const on = Math.abs(Number(b.dataset.miv) - v) < 1e-9;
    b.classList.toggle("on", on);
    b.setAttribute("aria-checked", on);
  });
  const c = x.control, pos = (u) => miFrac(c, u), d = miDefault(x);
  const fill = sl.querySelector(".mi-fill");
  if (fill) fill.style.cssText = `left:${Math.min(pos(d), pos(v))}%;width:${Math.abs(pos(v) - pos(d))}%`;
  const val = sl.closest(".mi-ctl") && sl.closest(".mi-ctl").querySelector(".mi-val");
  if (val) val.textContent = miValText(x, v);
}
function miDrag(e, el, pick, preview, commit) {
  e.preventDefault();
  el.setPointerCapture(e.pointerId);
  let v = pick(e);
  preview(v);
  const move = (ev) => { const nv = pick(ev); if (nv !== v) { v = nv; preview(v); UI.sound("move"); } };
  const up = () => {
    el.removeEventListener("pointermove", move);
    el.removeEventListener("pointerup", up);
    el.removeEventListener("pointercancel", up);
    commit(v);
  };
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
}
document.addEventListener("pointerdown", (e) => {
  if (!mi || e.button !== 0 || !e.target.closest) return;
  const dot = e.target.closest("#mi-pitch [data-mis]");
  if (dot && !dot.classList.contains("gk") && !mi.v.killed) {
    const pitch = $("#mi-pitch"), ph = pitch.dataset.ph, s = Number(dot.dataset.mis), x0 = e.clientX, y0 = e.clientY;
    let moved = false;
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      if (!moved) { moved = true; dot.classList.add("dragging"); }
      const [u, v] = miUV(pitch, ev);
      dot.style.cssText = miXYL(u, v);
      for (const o of pitch.querySelectorAll("[data-mis]")) o.classList.toggle("drop", o !== dot && !o.classList.contains("gk") && miHit(o, ev));
    };
    const up = (ev) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (!moved) return;                          // 没拖动: 交给下面的 click (选这个人)
      mi.dragged = Date.now();
      dot.classList.remove("dragging");
      const target = [...pitch.querySelectorAll("[data-mis]")].find((o) => o !== dot && !o.classList.contains("gk") && miHit(o, ev));
      if (target) miPost("/api/instructions/swap", { a: s, b: Number(target.dataset.mis) });
      else { const [u, v] = miUV(pitch, ev); miPost("/api/instructions/place", { phase: ph, slot: s, u: Number(u.toFixed(1)), v: Number(v.toFixed(1)) }); }
    };
    // 听整个窗口: 拖得快的时候指针一下就离开了小圆, 只听小圆会漏掉
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return;
  }
  const sl = e.target.closest(".mi-slider:not(.off)");
  if (sl) {
    const x = mi.idx[sl.dataset.mislider];
    if (!x) return;
    const ns = miVisNotches(x.control);          // 照画出来的顺序 (mirror 的滑杆反过来)
    const pick = (ev) => {
      const r = sl.querySelector(".mi-notches").getBoundingClientRect();
      return ns[Math.round(Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)) * (ns.length - 1))];
    };
    return miDrag(e, sl, pick, (v) => miPreview(sl, x, v), (v) => { if (v !== miValue(x)[0]) miChange(x.id, v); });
  }
  const viz = e.target.closest("svg[data-miviz=lines]");
  if (viz) {     // 两根线: 拖离手指最近的那根能改的 (第一根 = 压迫线 = 整个阵型, 第二根 = 防线, 叠在它上面)
    const r = viz.getBoundingClientRect();
    const uAt = (ev) => MI_LTOP - ((ev.clientY - r.top) / r.height) * MI_LSPAN;
    const lines = [...viz.querySelectorAll(".mi-vline:not(.off)")].map((gl) => ({ gl, x: mi.idx[gl.dataset.miline] })).filter((l) => l.x);
    if (!lines.length) return;
    const u0 = uAt(e), at = (l) => MI_LTOP - Number(l.gl.querySelector("line").getAttribute("y1"));
    const l = lines.sort((a, b) => Math.abs(at(a) - u0) - Math.abs(at(b) - u0))[0];
    const front = mi.cat.instructions.find((y) => y.viz === "engagement");
    const base = l.x === front ? 8 : -28 + (front && miState(front) === "ok" ? miVizAt(front, miValue(front)[0]) : 0);
    const ns = miNotches(l.x.control), m = (v) => miVizAt(l.x, v);            // 每一档是几米 (目录的 mapping)
    const pick = (ev) => { const want = uAt(ev) - base; return ns.reduce((a, b) => (Math.abs(m(b) - want) < Math.abs(m(a) - want) ? b : a)); };
    const ln = l.gl.querySelector("line"), tx = l.gl.querySelector("text");
    const preview = (v) => {
      const y = miLY(base + m(v));
      ln.setAttribute("y1", y);
      ln.setAttribute("y2", y);
      tx.setAttribute("y", y);
      tx.setAttribute("dy", miLDy(base + m(v)));
      const sl = document.querySelector(`[data-mislider="${CSS.escape(l.x.id)}"]`);
      if (sl) miPreview(sl, l.x, v);
    };
    return miDrag(e, viz, pick, preview, (v) => { if (v !== miValue(l.x)[0]) miChange(l.x.id, v); });
  }
}, true);
document.addEventListener("click", (e) => {
  if (!mi || !e.target.closest) return;
  const dot = e.target.closest("[data-mis]");
  if (dot) {
    if (mi.dragged && Date.now() - mi.dragged < 400) return;      // 刚拖完松手, 不算点
    if (dot.classList.contains("gk") && e.detail) toast(t("mi-gk-fixed"), 2500);
    return miSelect(Number(dot.dataset.mis));
  }
  // 点球场上的空草地: 回到全队指令 (R-134: 原来球场下面的「全队指令」按钮去掉了)
  if (mi.sel && e.target.closest("#mi-pitch") && !(mi.dragged && Date.now() - mi.dragged < 400)) {   // 拖完松在空地上不算点
    mi.sel = null;
    return miRerender();
  }
  const b = e.target.closest("[data-mii]");
  if (!b || b.disabled) return;
  if (b.classList.contains("mi-notch") && e.detail !== 0) return;   // 鼠标 / 手指在滑杆上走 pointerdown 那条路
  const x = mi.idx[b.dataset.mii];
  if (x) miChange(x.id, miParse(x, b.dataset.miv));
});

// 局域网里的手机 (--lan): /api/state 只给本机 (403 board-only), 那就只开场上指令
async function miSoloBoot() {
  let r;
  try {
    r = await fetch("/api/state");
  } catch (e) {
    return false;
  }
  if (r.status !== 403) return false;
  miSolo = true;
  document.documentElement.dataset.solo = "1";
  document.title = t("mi-title");
  $("#app").innerHTML = "";
  await openInstructions();
  return true;
}

// ------------------------------------------------------------ 事件轮询 (踢完一场自动结算、重画主页)
// ------------------------------------------------------------ 开发者模式 (R-30): 把存档的副本快进几季, 每季一份体检
// 第一个标签是「快进」(选几季、开始 / 停下、进度、托管规则), 后面每组体检一个标签: 一行一个数, 一列一季, 最前面是参考值和 dt200 原样
const DV_SEASONS = [1, 3, 5, 10];
let dvSeasons = 3;
let dvTimer = null;
const dvTeam = (rep, tid) => { const x = rep && rep.teams[String(tid)]; return x ? (lang === "zh" ? x.zh : x.latin) : teamName(tid); };
const dvClock = (s) => (s == null ? "–" : s < 60 ? tf("dv-sec", { n: Math.round(s) }) : tf("dv-min", { m: Math.floor(s / 60), s: Math.round(s % 60) }));
// 一个人那格后面跟的数: 转会费是钱, 名人堂是分, 射手是球, 最强的人是总评
const DV_N = { k_top: (n) => money(n), h_hof_top: (n) => tf("dv-pts", { n: n.toFixed(1) }), m_boot: (n) => tf("dv-goals", { n }), h_boot: (n) => tf("dv-goals", { n }) };
const DV_TEXT = new Set(["t", "champ", "drift", "job", "p"]);   // 字多的格子: 左对齐, 太长截断 (悬停看全)
function dvLabel(k) {
  const i = k.indexOf(":");   // 年龄段: p_age:21–23
  return i < 0 ? t("dv-" + k) : tf("dv-" + k.slice(0, i), { b: k.slice(i + 1) });
}
function dvCell(r, v, rep) {
  if (v == null) return "–";
  switch (r.fmt) {
    case "i": return String(Math.round(v));
    case "f1": return Number(v).toFixed(1);
    case "f2": return Number(v).toFixed(2);
    case "s1": return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1);
    case "pct": return Math.round(v * 100) + "%";
    case "m": return money(v);
    case "sec": return esc(tf("dv-sec", { n: v.toFixed(1) }));
    case "mb": return v.toFixed(1) + " MB";
    case "t": return esc(dvTeam(rep, v));
    case "frac": case "pos": return v[1] == null ? String(v[0]) : `${v[0]} / ${v[1]}`;
    case "champ": return `${esc(dvTeam(rep, v.team))} <span class="muted">${esc(tf("dv-rank", { n: v.rank }))}</span>`;
    case "drift": return `${esc(dvTeam(rep, v.team))} <span class="muted">${v.base.toFixed(1)}→${v.now.toFixed(1)}</span>`;
    case "job": return v.sacked ? esc(t("dv-sacked")) : v.offers ? esc(tf("dv-poached", { n: v.offers })) : "–";
    case "p": { const n = v.n == null ? "" : (DV_N[r.k] || String)(v.n); return `${pname(v)}${n ? ` <span class="muted">${esc(n)}</span>` : ""}`; }
    default: return esc(String(v));
  }
}
function dvTable(rep, g) {
  const head = `<tr><th>${t("dv-th-metric")}</th><th class="num">${t("dv-th-ref")}</th><th class="num">dt200</th>${rep.cols.map((c) => `<th class="num">${esc(c.label)}</th>`).join("")}</tr>`;
  const rows = g.rows.map((r) => {
    const cls = DV_TEXT.has(r.fmt) ? "dv-text" : "num";
    const cell = (v, bad) => `<td class="${cls}${bad ? " bad" : ""}">${dvCell(r, v, rep)}${bad ? `<b class="dv-flag" title="${esc(t("dv-flag"))}">!</b>` : ""}</td>`;
    return `<tr><td class="dv-lbl">${esc(dvLabel(r.k))}</td><td class="num muted">${esc(r.ref || "")}</td>${cell(r.base, false)}${r.v.map((v, i) => cell(v, r.bad[i])).join("")}</tr>`;
  }).join("");
  return `<table class="dv-table">${head}${rows}</table>`;
}
function dvEventText(e, rep) {
  return e.k === "hired" ? tf(e.mid ? "dv-ev-hired-mid" : "dv-ev-hired", { s: e.s, t: dvTeam(rep, e.to) }) : tf("dv-ev-decide", { s: e.s, w: dvTeam(rep, e.winner), l: dvTeam(rep, e.loser) });
}
function dvRunHtml(d) {
  const j = d.job, rep = d.report, cur = d.current;
  let left;
  if (j && j.running) {
    const p = j.progress || {};
    const where = p.today ? fmtDate(p.today) : p.round ? tf("dv-round", { r: p.round }) : "";
    left = `<h2 class="panel-head">${esc(tf("dv-running", { i: Math.min((p.i || 0) + 1, j.n), n: j.n, s: p.label || "" }))}${where ? ` <span class="muted">${esc(where)}</span>` : ""}</h2>
      <span class="gbar dv-bar"><i style="width:${Math.round(j.overall * 100)}%"></i></span>
      <p class="dv-clock">${esc(tf("dv-elapsed", { a: dvClock(j.elapsed) }))}${j.eta != null ? " · " + esc(tf("dv-eta", { b: dvClock(j.eta) })) : ""}</p>
      <div class="hero-actions"><button class="pill" data-act="dv-stop"${j.stopped ? " disabled" : ""}>${t(j.stopped ? "dv-stopping" : "dv-stop")}</button></div>
      <p class="hero-note">${esc(tf("dv-copy-note", { f: j.file }))}</p>`;
  } else {
    const last = !j ? "" : j.error ? tf("dv-last-error", { e: j.error }) : j.stopped ? tf("dv-last-stopped", { d: j.done, n: j.n })
      : tf("dv-last-done", { d: j.done, n: j.n, a: dvClock(j.elapsed) });
    left = `<h2 class="panel-head">${t("dv-seasons")}</h2>
      <div class="chips" role="group">${DV_SEASONS.map((n) => `<button type="button" data-dvn="${n}" aria-pressed="${n === dvSeasons}">${esc(n === 1 ? t("dv-n1") : tf("dv-n", { n }))}</button>`).join("")}</div>
      <div class="hero-actions"><button class="pill primary" data-act="dv-run">${t("dv-start")}</button>
        ${j && !j.active && j.done ? `<button class="pill" data-act="dv-open" data-file="${esc(j.file)}">${t("dv-open-copy")}</button>` : ""}
        ${rep ? `<button class="pill" data-act="dv-report">${t("dv-see-report")}</button>` : ""}
        <button class="pill" data-act="dv-unbeaten">${t("dv-unbeaten")}</button></div>
      ${cur ? `<p class="hero-note">${esc(tf("dv-from", { n: cur.name }))}</p>` : ""}
      ${last ? `<p class="hero-note${j.error ? " error" : ""}">${esc(last)}</p>` : ""}
      ${j && j.active ? `<p class="hero-note">${t("dv-on-copy")}</p>` : ""}`;
  }
  const evs = rep ? rep.runs.flatMap((r) => r.events) : j ? j.events : [];
  const evHtml = evs.length ? evs.map((e) => `<div class="tr-row"><div class="grow">${esc(dvEventText(e, rep))}</div></div>`).join("") : `<div class="empty">${t("dv-no-events")}</div>`;
  return `<div class="cols" data-nav-sides>${fillPanel(left)}
    ${fillPanel(`<ul class="dv-rules">${[1, 2, 3, 4].map((i) => `<li>${t("dv-auto-" + i)}</li>`).join("")}</ul>
      <h2 class="panel-head sub-head">${t("dv-events")}</h2>${evHtml}`, `<h2 class="panel-head">${t("dv-auto-title")}</h2>`)}</div>`;
}
function bindDevRun(pane) {
  pane.querySelectorAll("[data-dvn]").forEach((b) => b.addEventListener("click", () => {
    dvSeasons = Number(b.dataset.dvn);
    pane.querySelectorAll("[data-dvn]").forEach((x) => x.setAttribute("aria-pressed", x === b));
  }));
}
async function openDev(nav = "push", tab = null) {
  const seq = ++openSeq;
  let d;
  try {
    d = await api("/api/dev");
  } catch (e) {
    return toast(e.message);
  }
  if (seq !== openSeq) return;
  delete $("#modal").dataset.player;
  const rep = d.report;
  const view = { label: () => t("dv-title"), reopen: (n) => openDev(n), dev: d, cols: rep ? rep.cols.length : 0, ui: { tab: tab || "run" } };
  view.tabs = [{ k: "run", label: t("dv-tab-run"), html: () => dvRunHtml(view.dev), after: bindDevRun }].concat((rep ? rep.groups : []).map((g) => ({
    k: g.k, label: t("dv-g-" + g.k),
    html: () => `<p class="hero-note dv-note">${t("dv-note-" + g.k)}</p>` + fillPanel(dvTable(rep, g)),
    after: (pane) => pane.querySelectorAll("td.dv-text").forEach((td) => (td.title = td.textContent)) })));
  const meta = rep ? tf("dv-report-of", { n: rep.name }) : t("dv-no-report");
  // 原地重画会沿用上一次停的标签 (openModal 的 restore.ui): 点名要哪个标签就先改掉它
  if (tab && nav === "replace" && currentView && currentView.ui) currentView.ui.tab = tab;
  openModal(glowHtml(state.career && state.career.user_team) + pageHead(t("dv-title"), t("dv-kicker"), esc(meta)), true, view, nav);
  if (d.job && d.job.running) devWatch();
}
// 快进中: 开发者页开着就每 1.5 秒看一眼。跑完一季 (报告多一列) / 跑完了: 整页重画; 不然只重画「快进」标签里的进度
function devWatch() {
  clearTimeout(dvTimer);
  dvTimer = setTimeout(async () => {
    const v = currentView;
    if (!v || !v.dev || $("#modal").hidden) return;
    let d;
    try {
      d = await api("/api/dev");
    } catch (e) {
      return devWatch();
    }
    if (currentView !== v) return;
    if (!d.job || !d.job.running || (d.report ? d.report.cols.length : 0) !== v.cols) return openDev("replace", v.ui.tab);
    v.dev = d;
    const body = $("#modal-body .page-body");
    if (v.ui.tab === "run" && body) renderTab(v, "run", 0, { scrolls: scrollState(body), focus: focusKey(document.activeElement) });
    devWatch();
  }, 1500);
}

async function pollEvents() {
  try {
    const r = await api(`/api/events?since=${lastEvent}&client=${CLIENT}&boot=${boot}`);
    const events = r.events;
    lastEvent = r.event_id;
    boot = r.boot || boot;   // 服务重启过: 它这次按 since=0 全给了, 编号也换成新的
    if (events.length) {
      const applied = events.filter((e) => e.type === "match_applied").pop();
      const unmatched = events.filter((e) => e.type === "unmatched").pop();
      const buffed = events.filter((e) => e.type === "buffed").pop();
      if (buffed) {
        UI.sound("notify");
        toast(buffed.mode === "fierce" ? tf("buff-applied-fierce", { n: buffed.streak }) : tf("buff-applied", { d: buffed.delta, n: buffed.streak }), 12000);
        await refresh();
      }
      if (events.some((e) => e.type === "assets_changed")) await refresh();  // 换了 pak: 按新版本重画
      const devDone = events.filter((e) => e.type === "dev_done").pop();
      if (devDone) {   // 开发者模式快进跑完 (R-30): 提示一下, 页头的「快进中」换回来, 开发者页开着就重画
        UI.sound("notify");
        toast(devDone.error ? tf("dv-err-toast", { e: devDone.error }) : tf("dv-done-toast", { d: devDone.done, n: devDone.n }), 10000);
        await refresh();
        if (currentView && currentView.dev) openDev("replace");
      }
      if (applied && applied.played) {   // 亲手踢的 (R-161): 自己弹战报, 主页的数等战报关了再滚 (和「模拟这场」一样)
        // 先开战报, 主页在战报后面一起刷新 (R-202): 以前先等 /api/state 画完主页再开战报, 刚结算完服务端在补算别的比赛,
        // 那一下要等好几秒 —— 先看到「下一场和谁打」, 战报过一会儿才弹。弹窗开着时重画主页不动焦点 (render 里判断了)
        holdCounts = true;
        UI.sound("notify");
        const report = openReport(applied.fixture);
        await refresh();
        await report;
      } else if (applied) {   // 踢完一场: 重画主页, 名次、信任度滚到新值
        await refresh();
        UI.sound("notify");
      } else if (unmatched) {
        toast(tf("unmatched", { a: unmatched.teams.join(lang === "zh" ? " 对 " : " vs "), b: unmatched.expected }), 12000);
      }
    }
  } catch (e) {
    /* 服务重启中, 下一轮再试 */
  }
  setTimeout(pollEvents, 2000);
}

// ------------------------------------------------------------ 接线: 点击分发、手柄 / 键盘回调
// ← 返回 / Esc / ○ 退一层 (退到底回主页); 「主页」/ PS 键 / Home 一步回主页

// 主页选中图块: 焦点到哪个图块就选哪个 (手柄、键盘、鼠标都一样); 标签也一样, 焦点到哪个标签就翻到哪一页
document.addEventListener("focusin", (e) => {
  if (!e.target.matches) return;
  if (e.target.matches(".tile")) selectTile(e.target.dataset.k);
  else if (e.target.matches(".tab")) selectTabEl(e.target);
});
// 鼠标点图块: 第一下只是选中, 已经选中的再点才打开; 回车 / ✕ (detail = 0) 直接打开
let tileWasOn = false;
document.addEventListener("pointerdown", (e) => {
  const tile = e.target.closest && e.target.closest(".tile");
  tileWasOn = !!(tile && tile.classList.contains("on"));
}, true);

// 一处分发: data-act 按钮、图块、战报行、球队 (头像在下面单独处理)
document.addEventListener("click", (e) => {
  const sd = e.target.closest(".mx-item[data-side]");
  if (sd) { if (!sd.disabled) sideGo(sd.dataset.side); return; }
  // 主页上别处进的页面该亮侧边栏哪一项 (只在它成为根页面时用, 见 openModal)
  const hit = e.target.closest("[data-act], [data-fixture], [data-team]");
  const lastFx = state && state.career ? myLastFixture() : null;
  sidePending = !hit ? null : hit.dataset.act === "history" ? "history" : hit.dataset.act === "open-table" ? "table"
    : hit.dataset.act ? null : hit.dataset.fixture != null ? (lastFx && String(lastFx.id) === hit.dataset.fixture ? "report" : null)
    : state && state.career && Number(hit.dataset.team) === state.career.user_team ? "squad" : null;
  const actEl = e.target.closest("[data-act]");
  if (actEl) {
    if (!actEl.disabled && ACTIONS[actEl.dataset.act]) ACTIONS[actEl.dataset.act](actEl);
    return;
  }
  const tile = e.target.closest(".tile");
  if (tile) {
    if (e.detail === 0 || tileWasOn) { const sec = hubSections().find((x) => x.k === tile.dataset.k); if (sec) sec.open(); }
    return;
  }
  const tab = e.target.closest(".tab");
  if (tab) {
    selectTabEl(tab);
    // ✕ / 回车按在标签上: 进这一页的内容
    if (e.detail === 0 && UI.mode !== "pointer") { const host = tabHost(); if (host) UI.focusDefault(host.root.querySelector(".pane")); }
    return;
  }
  if (e.target.closest("[data-pid]")) return;
  const fx = e.target.closest("[data-fixture]");
  if (fx) return openReport(fx.dataset.fixture);
  const tm = e.target.closest("[data-team]");
  if (tm) openTeam(Number(tm.dataset.team));
});

$("#overview").addEventListener("click", (e) => { if (e.target.id === "overview") closeOverview(); });   // 点网格外面关上
UI.layer(() => ($(".lang-menu") || (!$("#confirm").hidden ? $("#confirm") : phoneOpen() ? $("#phone") : ovOpen() ? $("#overview") : cer ? $("#ceremony") : kick ? $("#kickoff") : !$("#modal").hidden ? $("#modal") : $("#app"))));
UI.on({
  back() {
    if ($(".lang-menu")) return closeLangMenu(true);   // 语言菜单 (R-137): B 关掉, 焦点回到语言按钮
    if (confirmDone) return confirmDone(false);
    if (phoneOpen()) return closePhone();
    if (mkPicking && mkPickClose()) return;
    if (ovOpen()) return closeOverview();
    if (cer) return cerSkip();
    if (kick) return kickClose();
    if (tacBack()) return;   // 比赛计划 (R-195): 关排序 / 放下人 / 退一层 / 完成
    if (miBack()) return;   // 场上指令选着人: 先退回全队指令
    if (tacTabBack()) return;   // 战术页里的场上指令 / 更衣室: 回到首发的菜单 (R-196)
    const cc = $(".mk-ccard.on");   // 我的合同翻开的卡 (R-146): 先翻回去
    if (cc) return mkCardFlip(cc, false);
    const fl = flipFind();  // 弹出层开着 (R-136): 先收回
    if (fl && fl.classList.contains("on")) return flipSet(fl, false);
    if (!$("#modal").hidden) return goBack();
    const tile = $(".tile.on");   // 主页: 回到选中的图块
    if (tile && document.activeElement !== tile) UI.focus(tile, true);
  },
  home() {
    if (phoneOpen()) closePhone(true);
    if (ovOpen()) return closeOverview();
    if (cer) return cerClose();
    if (kick) return kickClose();
    if (!confirmDone && !tacLeaveGuard(closeModal)) closeModal();
  },
  // L1 / R1 (键盘 Q / E): 页面里换标签, 主页换栏目; 没有标签的页面没东西可换, 顶一下
  shoulder(d) {
    if (confirmDone || kick || cer) return;
    if (phoneOpen()) return phoneStep(d);
    if (tacPlanTab()) return tacPlanStep(d);   // R-145: 战术三个阶段的标签里 LB / RB 换方案
    if (tacHost()) return UI.sound("edge");     // R-196: 战术页没有标签条, 不换标签
    const host = tabHost();
    if (host) return stepTab(host, d);
    if ($("#modal").hidden && $(".tile")) return hubStep(d);
    UI.sound("edge");
  },
  menu() {
    if (phoneOpen()) return;
    if (!confirmDone && tacOnLineup()) return tacSave();   // 战术页: Start / Options = 保存 (R-68)
    const b = $(".hub-util button:not([disabled])");
    if (b && $("#modal").hidden && !confirmDone && !kick && !cer) UI.focus(b);
  },
  input: () => { renderHints(); renderDock(); },
  face: faceAct,                // R-80: X / Y (PS □ / △) = 这一行 / 这一页的快捷操作
  phone: togglePhone,           // R-82: R3 / P 开关手机
  beforeMove: flushHero,
  // R-128: 页面切换掉帧了, 记进服务日志 (哪一页、几帧、屏幕刷新率), 以后说卡就翻日志。不等回话、出错不管
  perf: (st) => { fetch("/api/perf", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(Object.assign({ page: $("#modal").hidden ? "home" : String((currentView && currentView.label && currentView.label()) || "") }, st)) }).catch(() => {}); },
  // View 键 / Tab (R-72): 主页上开关「全部栏目」; 页面里、开球、颁奖时不管 (Tab 照常走焦点)
  view() {
    if (phoneOpen()) return true;
    if (ovOpen()) { closeOverview(); return true; }
    if (confirmDone || kick || cer || !$("#modal").hidden || !$(".tile")) return false;
    openOverview();
    return true;
  },
  pageTiles: (d) => (tacHost() ? (UI.sound("edge"), true) : tilesPage(d)),   // 战术页没有标签可换 (R-196)
  edgeTiles: tilesEdge,
});

// 点任何头像都进球员页（阵容表、战报、射手榜、球队弹窗里都有头像）
// 已经在看这人就不再重进，免得闪一下像自动刷新
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-pid]");
  if (!el || e.target.closest("[data-act]")) return;   // 行里的按钮 (请进教练组) 不进球员页
  if (!$("#modal").hidden && Number(el.dataset.pid) === Number($("#modal").dataset.player)) return;
  // 转会市场里 (页面的每个标签、主页「转会」栏目) 点人: 直接停在合同标签 (R-146)
  const market = $("#modal").hidden ? hubKey === "market" && !!el.closest("#hero") : !!(currentView && currentView.market);
  openPlayer(Number(el.dataset.pid), el.dataset.team || null, "push", market ? "contract" : null);
});

// ------------------------------------------------------------ 场上指令的门 (R-133, match_instructions/gate.py)
// 没开门时场上指令不存在。在窗口里 (不在输入框里) 敲第一条指令 -> 「404」页; 在那页上敲第二条 -> 「进入404请刷新重试」;
// 再敲第三条 -> 没有字的密码框, 输对 -> 开门, 进场上指令; 以后一直开着。指令先按服务给的加盐校验值在本地比对, 对上了才发给服务再核。
const gate = { open: false, step: 0, s: "", h: "", n: 0, buf: "", busy: false };
async function gateHint() {
  try {
    const r = await fetch("/api/gate");
    Object.assign(gate, { step: 0, h: "", n: 0, buf: "" }, r.ok ? await r.json() : {});
  } catch (e) {
    /* 服务还没起来: 下次打开页面再拿 */
  }
}
async function gatePost(body) {
  try {
    const r = await fetch("/api/gate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return r.ok ? await r.json() : null;
  } catch (e) {
    return null;
  }
}
async function gateSha(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function gatePage(html) {
  let el = $("#gate");
  if (!el) {
    el = document.createElement("div");
    el.id = "gate";
    el.className = "gate-page";
    document.body.appendChild(el);
  }
  el.innerHTML = html;
  return el;
}
function gateClose() {
  const el = $("#gate");
  if (el) el.remove();
  gatePost({ step: 0 }).then(gateHint);
}
async function gateTyped(key) {
  gate.buf = (gate.buf + key).slice(-gate.n);
  if (gate.busy || gate.buf.length !== gate.n || !window.crypto || !crypto.subtle) return;
  const step = gate.step, code = gate.buf;
  if ((await gateSha(`${gate.s}:${step}:${code}`)) !== gate.h || step !== gate.step) return;
  gate.busy = true;
  const r = await gatePost({ step, code });
  gate.busy = false;
  if (!r) return gateClose();
  Object.assign(gate, { step: r.step || 0, h: r.h || "", n: r.n || 0, s: r.s || gate.s, buf: "" });
  if (step === 1) gatePage(`<div class="gate-404"><b>404</b><span>Not Found</span></div>`);
  else if (step === 2) gatePage(`<div class="gate-404"><span>进入404请刷新重试</span></div>`);
  else gateAsk();
}
function gateAsk() {
  const el = gatePage(`<form class="gate-pw" autocomplete="off"><input type="password" spellcheck="false" aria-label="·"></form>`);
  const input = $("input", el);
  input.focus();
  $("form", el).addEventListener("submit", async (e) => {
    e.preventDefault();
    if (gate.busy || !input.value) return;
    gate.busy = true;
    const r = await gatePost({ step: 4, pw: input.value });
    gate.busy = false;
    input.value = "";
    if (r && r.open) {
      el.remove();
      gate.open = true;
      await refresh();            // 主页多出场上指令的图块
      return openInstructions();
    }
    const m = motion();           // 错了: 不说话, 抖一下 (错 5 次服务关 15 分钟)
    if (m) m.fromTo(input, { x: -8 }, { x: 0, duration: 0.4, ease: "elastic.out(1, 0.3)", overwrite: true });
  });
}
addEventListener("keydown", (e) => {   // capture: 404 页开着时按键不给 pad.js (Esc 关掉、从头来)
  if (gate.open || !gate.step) return;
  if ($("#gate")) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopImmediatePropagation();
      return gateClose();
    }
    if (e.target instanceof HTMLElement && e.target.closest(".gate-pw")) return;   // 在输密码
    e.stopImmediatePropagation();
    if (e.key.length === 1) e.preventDefault();
  } else if (e.target instanceof HTMLElement && e.target.matches("input, textarea, select, [contenteditable]")) {
    return;
  }
  if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey && gate.n) gateTyped(e.key);
}, true);

// 关窗口 (或刷新) 时告诉服务; 刷新的话新页面几秒内就会连上, 服务不会退
window.addEventListener("pagehide", () => navigator.sendBeacon("/api/bye?client=" + CLIENT));

(async () => {
  if (location.hash === "#instructions" && (await miSoloBoot())) return;   // 局域网里的手机 (R-130, --lan): 只有场上指令
  await refresh();
  const tile = $(".tile.on");            // 刚打开: 焦点先放在选中的图块上 (R-57), 第一下方向键就是在走, 不是「落位」
  if (tile && document.activeElement === document.body) UI.focus(tile, true);
  if (window.Globe) Globe.prewarm();   // 地球仪的点阵先在空闲时算好, 点「开始比赛」时不卡
  pollEvents();
  noticePlugin();
  await gateHint();
  // 直接打开场上指令 (R-130): http://127.0.0.1:8765/#instructions —— 开过门才有 (R-133)
  if (location.hash === "#instructions" && gate.open) openInstructions();
})();
