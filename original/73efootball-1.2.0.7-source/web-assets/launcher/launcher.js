"use strict";
/* Launcher UI. Talks to the host only through AndroidLauncher.call(id, action, json);
   every reply arrives as Launcher.deliver(id, json). Display text is translated by the host (UiStrings). */
(() => {
  const $ = id => document.getElementById(id);
  const pending = new Map();
  const words = new Map();
  let seq = 0, busy = false, resState = "", needRestart = false, info = {gameEntered: false, version: "", language: "zh-CN"}, view = "home";
  const handlers = {};
  // How far the status bar / display cutout reaches into the page (CSS px, pushed by the host).
  function applyInsets(top, right, left) {
    const s = document.documentElement.style;
    s.setProperty("--safe-top", (Number(top) || 0) + "px");
    s.setProperty("--safe-right", (Number(right) || 0) + "px");
    s.setProperty("--safe-left", (Number(left) || 0) + "px");
  }

  window.Launcher = {
    deliver(id, json) {
      const p = pending.get(id); if (!p) return; pending.delete(id);
      try { const v = JSON.parse(json); v && v.error ? p.reject(new Error(v.error)) : p.resolve(v); } catch (e) { p.reject(e); }
    },
    progress(text) { setProgress(text); },
    insets(top, right, left) { applyInsets(top, right, left); },
    event(name, data) { if (handlers[name]) handlers[name](data || {}); },
    back() {
      if (!$("dlp").hidden) { hidePanel(true); return true; }   // back = keep downloading in the background
      if (!$("scrim").hidden) { closeSheet(false); return true; }
      if (busy) return true;
      if (view === "players" && window.EditorUI && window.EditorUI.back()) return true;
      if (view !== "home") { show("home"); return true; }
      return false;
    }
  };

  // Text that is composed at run time is translated by the host in batches; listeners re-apply it afterwards.
  const pendingTx = new Set(), textListeners = [];
  let txTimer = 0;
  function needText(s) {
    if (!s || words.has(s) || info.language === "zh-CN" || (info.language !== "en" && window.UiLocalization.t(s) !== s)) return;
    pendingTx.add(s);
    if (!txTimer) txTimer = setTimeout(async () => {
      const list = [...pendingTx]; pendingTx.clear(); txTimer = 0;
      await translate(list); textListeners.forEach(f => f());
    }, 0);
  }

  function call(action, args) {
    return new Promise((resolve, reject) => {
      const id = String(++seq); pending.set(id, {resolve, reject});
      try { AndroidLauncher.call(id, action, JSON.stringify(args || {})); } catch (e) { pending.delete(id); reject(e); }
    });
  }
  // words: host (Java UiStrings) answers for texts the page dictionary leaves in Chinese.  Java holds the English for
  // the launcher's own texts and falls back to English for every other language, so no language is left in Chinese.
  const CJK = /[㐀-鿿]/;
  const t = s => {
    if (info.language === "zh-CN") return s;
    const local = window.UiLocalization.t(s);
    if (local !== s && info.language !== "en") return local;
    const host = words.get(s);
    return host && host !== s ? host : local;
  };
  function applyLanguage(code) { window.UiLocalization.setLanguage(code); window.UiLocalization.applyDocument(); }

  async function translate(list) {
    if (info.language === "zh-CN") return;
    const need = [...new Set(list)].filter(s => s && !words.has(s)
      && (info.language === "en" || (CJK.test(s) && window.UiLocalization.t(s) === s)));
    if (!need.length) return;
    try { const r = await call("translate", {items: need}); need.forEach((s, i) => words.set(s, r.items[i] || s)); }
    catch (e) { need.forEach(s => words.set(s, s)); }
  }
  async function applyText() {
    const nodes = [...document.querySelectorAll("[data-t]")];
    nodes.forEach(n => { n.dataset.t = n.dataset.t.replace(/\\n/g, "\n"); });
    // E377: also every text this script shows later (sheets, notices, download / update panels), listed by
    // work/tools/launcher_texts.py in launcher-texts.js, so they are translated before they are first shown
    await translate(nodes.map(n => n.dataset.t).concat(window.LauncherTexts || []).concat(["语言 / Language", "离线游戏 · 本地存档", "管理本机进度。导入前会保留备份。", "存档管理器", "取消", "确认", "知道了", "返回", "稍后", "进入游戏"]));
    nodes.forEach(n => {
      const s = t(n.dataset.t);
      // Tiles are short labels: break at the separator instead of mid-word.
      n.textContent = n.parentElement.classList.contains("tile") ? s.replace(/\s·\s/, "\n").replace(/（/, "\n（") : s;
    });
    $("lang").textContent = t("语言 / Language");
    $("title").textContent = "73efootball";
    $("subtitle").textContent = "UI ideas by @berwtproxy";
    $("about-version").textContent = info.versionLabel || t("版本信息暂不可用");
    $("about-language-value").textContent = (window.UiLocalization.locales.find(x => x.code === info.language) || {}).name || info.language;
    paintCnNames();
  }
  function paintCnNames() {
    const on = !!info.cnNames, el = $("about-cn-names");
    if (!el) return;
    el.setAttribute("aria-pressed", on ? "true" : "false");
    $("about-cn-names-value").textContent = t(on ? "开" : "关");
  }

  // E376 stable / beta update channel.  Same wording as GatewayBootActivity.TRACK_TO_*.
  async function switchTrack() {
    if (busy) return;
    const toBeta = info.updateTrack !== "beta";
    const text = toBeta
      ? "测试版会比正式版更早收到新功能和新资源，但可能有问题。存档会保留，有问题请导出错误日志反馈。确定切换？"
      : "切回正式版后，只有正式版的版本号超过你现在装的测试版时才会提示更新；在那之前你会继续使用当前版本。确定切换？";
    if (!await confirmSheet(toBeta ? "切换到测试版" : "切换到正式版", text, "确认切换")) return;
    work(async () => {
      info.updateTrack = (await call("setUpdateTrack", {track: toBeta ? "beta" : "stable"})).updateTrack;
      return t(info.updateTrack === "beta" ? "已切换到测试版，正在检查更新…" : "已切换到正式版。");
    });
  }

  function setStatus(text) { $("status").textContent = text || ""; }
  function setProgress(text) {
    $("progress").textContent = text || "";
    if (busy) armStuck();   // any sign of life restarts the "looks stuck" timer
  }

  // Results and errors appear as a toast above the dock: the strip at the top scrolls out of view on long pages.
  let toastTimer = 0;
  function report(text, isError) {
    setProgress("");
    const el = $("toast");
    clearTimeout(toastTimer);
    if (!text) { el.hidden = true; return; }
    el.textContent = text; el.classList.toggle("err", !!isError); el.hidden = false;
    toastTimer = setTimeout(() => { el.hidden = true; }, Math.min(12000, (isError ? 6000 : 3500) + text.length * 40));
  }

  // The resource import can sit silent for a while; surface the known workaround once nothing has moved for a bit.
  let stuckTimer = 0, watchStuck = false;
  function armStuck() { clearTimeout(stuckTimer); $("stuck").hidden = true; if (watchStuck) stuckTimer = setTimeout(() => { if (busy) $("stuck").hidden = false; }, 15000); }
  function disarmStuck() { clearTimeout(stuckTimer); stuckTimer = 0; watchStuck = false; $("stuck").hidden = true; }

  // The control that started the current job shows a spinner instead of dimming with everything else.
  let trigger = null;
  function setBusy(on) {
    const wasBusy = busy;
    busy = on; $("meter").classList.toggle("busy", on);
    if (on && !wasBusy) { armStuck(); if (trigger && trigger.isConnected) trigger.classList.add("loading"); }
    if (!on) { disarmStuck(); document.querySelectorAll(".loading").forEach(b => b.classList.remove("loading")); trigger = null; }
    document.querySelectorAll("#draw-count input").forEach(input => { input.disabled = on || info.gameEntered; });
    $("draw-hint").hidden = !info.gameEntered;
    // The players page manages its own button states.
    document.querySelectorAll(".page:not(#players) button").forEach(b => { b.disabled = on || (info.gameEntered && b.closest("#saves")); });
    document.querySelectorAll("#dock button, #lang").forEach(b => { b.disabled = on; });
  }
  async function work(fn, opts) {
    if (busy) return;
    setBusy(true); setProgress(t("正在处理，请稍候…"));
    try { const msg = await fn(); if (opts && opts.status) { setStatus(msg); report(""); } else report(msg || ""); }
    catch (e) { if (opts && opts.status) setStatus(t("存档读取未完成，请返回后重试。")); report(e.message || t("操作未完成，请重试。"), true); }
    finally { setBusy(false); }
  }

  function sheet(title, body, buttons, extra) {
    return new Promise(resolve => {
      $("sheet-title").textContent = title; $("sheet-body").textContent = body || "";
      const ex = $("sheet-extra"); ex.replaceChildren(); if (extra) ex.appendChild(extra);
      const row = $("sheet-actions"); row.replaceChildren();
      buttons.forEach(b => {
        const el = document.createElement("button"); el.type = "button"; el.className = "btn" + (b.kind ? " " + b.kind : ""); el.textContent = b.label;
        el.addEventListener("click", () => { closeSheet(b.value); });
        row.appendChild(el);
      });
      sheet.resolve = resolve; $("scrim").hidden = false;
    });
  }
  function closeSheet(value) { $("scrim").hidden = true; const r = sheet.resolve; sheet.resolve = null; if (r) r(value); }
  // `ok` names the action; `danger` marks it as destructive so it does not look like a routine confirmation.
  const confirmSheet = (title, body, ok, danger) => sheet(t(title), t(body), [{label: t("取消"), value: false}, {label: t(ok || "确认"), value: true, kind: danger ? "danger" : "primary"}]);
  const notice = (body) => sheet("73efootball", t(body), [{label: t("知道了"), value: true, kind: "primary"}]);

  function show(next) {
    if (next === "storage") next = "saves"; // Old in-session links still land on storage management.
    // A result or error from an earlier action belongs to that action, not to the page you just opened. Leave it alone
    // while something is still running (that message is live), otherwise clear it.
    if (next !== view && !busy) setProgress("");
    view = next;
    document.querySelectorAll(".page").forEach(p => { p.hidden = p.id !== next; });
    document.querySelectorAll("#dock button").forEach(b => b.classList.toggle("on", b.dataset.page === next));
    applyText(); setBusy(false);
    if (next === "players" && window.EditorUI) window.EditorUI.enter();
    if (window.EditorUI && window.EditorUI.chrome) window.EditorUI.chrome();
    if (next === "saves") loadSummary(); else refreshStatus();
    if (next === "home") renderHome();
  }

  // Home: save summary (read-only, skipped once the game is running), recent players, shortcuts.
  let summaryBusy = false;
  function paintHomeRecent() {
    const S = window.EditorUI && window.EditorUI.Store, box = $("home-recent"), row = $("home-recent-row");
    if (!S || !box) return;
    const items = S.recent.slice(0, 8);
    box.hidden = items.length === 0; row.replaceChildren();
    items.forEach(e => {
      const b = document.createElement("button"); b.type = "button"; b.className = "home-recent-card"; b.setAttribute("aria-label", e.name);
      const art = window.EditorUI.U.portrait({id: e.id, portrait_revision: 0}, 0); art.classList.add("ed-art");
      const ovr = document.createElement("span"); ovr.className = "hr-ovr"; ovr.textContent = String(e.overall || "");
      const nm = document.createElement("span"); nm.className = "hr-nm"; nm.textContent = e.name;
      b.append(art, ovr, nm);
      b.addEventListener("click", () => { if (busy) return; show("players"); window.EditorUI.openEntry(e); });
      row.appendChild(b);
    });
  }
  async function renderHome() {
    const S = window.EditorUI && window.EditorUI.Store;
    if (S) { await S.load(); paintHomeRecent(); }
    // E448: the save summary starts Python; never before the resources are ready (it would read the old bundle).
    if (info.gameEntered || summaryBusy) return;
    if (!resState) await refreshStatus();
    if (needRestart || resState !== "ready" || view !== "home") { $("home-sum").hidden = true; return; }
    summaryBusy = true;
    try { const r = await call("summary"); if (view === "home") { $("home-sum-text").textContent = r.text || ""; $("home-sum").hidden = !r.text; } }
    catch (e) { $("home-sum").hidden = true; }
    finally { summaryBusy = false; }
  }
  async function refreshStatus() {
    try {
      const r = await call("inspect"); if (view !== "saves") setStatus(r.text);
      const prev = resState; resState = r.state || (r.ready ? "ready" : "missing");
      if (prev && prev !== "ready" && resState === "ready" && view === "home") setTimeout(renderHome, 0);   // resources just became ready
      // The download card shows only while something has to be fetched ("adapt" / "refresh" need nothing), and only for online builds
      // (older APKs keep their own flow).  "update" is the small delta of an app update, "missing" the full first install.
      const need = resState === "update" ? (r.needBytes || 0) : (r.bytes || 0);
      $("download-res").hidden = resState === "ready" || resState === "adapt" || resState === "refresh" || !r.online;
      $("download-res-title").textContent = t(resState === "update" ? "更新资源" : "下载资源");
      $("check-update").hidden = !r.online; $("check-update2").hidden = !r.online;
      if (r.ready && r.online && !upd.checked) { upd.checked = true; setTimeout(() => checkUpdate(false), 1200); }   // once per launch, quietly
      dl.bytes = need;
      if (need) $("download-res-sub").textContent = t("约") + " " + fmtBytes(need) + " · " + t("在线下载，或导入资源包");
    } catch (e) { resState = "missing"; setStatus(t("资源缺失 · 请安装配套离线资源包后重试。")); }
  }

  // ---- 1.0.1 resource download: choice sheet + detailed progress panel (speed / time left from "resProgress" events)
  const dl = {samples: [], phase: "", dismissed: false, running: false};
  function fmtBytes(n) { return n >= 1e9 ? (n / 1e9).toFixed(2) + " GB" : (n / 1e6).toFixed(n >= 1e8 ? 0 : 1) + " MB"; }
  function fmtTime(s) {
    if (!isFinite(s) || s < 0) return "—";
    if (s < 60) return Math.max(1, Math.round(s)) + " " + t("秒");
    const m = Math.round(s / 60); return m < 60 ? m + " " + t("分钟") : Math.floor(m / 60) + " " + t("小时") + " " + (m % 60) + " " + t("分钟");
  }
  const isDownloadPhase = p => p === "download" || p.indexOf("pack ") === 0;
  function showPanel() { dl.dismissed = false; $("dlp").hidden = false; $("progress").classList.remove("tap"); }
  function hidePanel(dismissed) { $("dlp").hidden = true; dl.dismissed = !!dismissed; $("progress").classList.toggle("tap", dl.running && !!dismissed); }
  function resetPanel(title) {
    dl.samples = []; dl.phase = "";
    $("dlp-title").textContent = t(title || "下载资源");
    $("dlp-phase").textContent = t("正在连接…"); $("dlp-pct").textContent = "0"; $("dlp-bar").style.width = "0%";
    ["dlp-done", "dlp-speed", "dlp-eta"].forEach(id => { $(id).textContent = "—"; });
    $("dlp-pause").disabled = false; $("dlp-pause").textContent = t("暂停");
  }
  handlers.resProgress = d => {
    if (!dl.running) return;
    if (isDownloadPhase(d.phase) && $("dlp").hidden && !dl.dismissed) showPanel();   // "进入游戏" that has to download
    if (d.phase !== dl.phase) { dl.phase = d.phase; dl.samples = []; }
    const now = Number(d.t) || Date.now(), done = Number(d.done) || 0, total = Number(d.total) || 0;
    dl.samples.push([now, done]);
    while (dl.samples.length > 2 && now - dl.samples[0][0] > 6000) dl.samples.shift();
    const first = dl.samples[0], span = (now - first[0]) / 1000, rate = span > 0.8 ? (done - first[1]) / span : 0;
    const pct = total ? Math.min(100, Math.floor(done * 100 / total)) : 0;
    $("dlp-phase").textContent = d.label || "";
    $("dlp-pct").textContent = String(pct); $("dlp-bar").style.width = pct + "%";
    const doneEl = $("dlp-done"); doneEl.textContent = total ? fmtBytes(done) : "—";   // total on its own small line: fits a 375px phone
    if (total) { const of = document.createElement("span"); of.className = "of"; of.textContent = "/ " + fmtBytes(total); doneEl.appendChild(of); }
    $("dlp-speed").textContent = rate <= 0 ? "—" : rate >= 1e7 ? Math.round(rate / 1e6) + " MB/s" : fmtBytes(rate) + "/s";   // whole MB/s from 10 up: fits the narrow cell
    $("dlp-eta").textContent = rate > 0 && total ? fmtTime((total - done) / rate) : "—";
  };

  function choiceCard(value, icon, title, sub, rec) {
    const b = document.createElement("button"); b.type = "button"; b.className = "dl-choice" + (rec ? " rec" : "");
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icon + "</svg>";
    const txt = document.createElement("span"); const bt = document.createElement("b"); bt.textContent = t(title);
    const sm = document.createElement("small"); sm.textContent = t(sub); txt.append(bt, sm); b.appendChild(txt);
    b.addEventListener("click", () => closeSheet(value));
    return b;
  }
  // E377: the player picks the download route (GitHub itself or a proxy from the channel); the others stay as
  // automatic fallbacks.  Manual pack: QQ 闪传 for the Chinese UI, gofile for every other language.
  function routeLabel(r, i) {
    return r.host === "github.com" ? t("GitHub 直连") : t("加速线路") + " " + i + " · " + r.host;
  }
  // Route buttons (shared by resource downloads and, E387, APK update patches).  Empty box when there is no choice.
  function routePicker(list, route, onPick) {
    const routes = document.createElement("div"); routes.className = "dl-routes";
    if (!list || list.length < 2) return routes;
    const head = document.createElement("small"); head.textContent = t("下载线路（慢的话可以换一条试试）：");
    routes.appendChild(head);
    let proxy = 0;
    list.forEach(r => {
      const b = document.createElement("button"); b.type = "button"; b.className = "dl-route";
      b.textContent = routeLabel(r, r.host === "github.com" ? 0 : ++proxy);
      b.setAttribute("aria-pressed", String(r.id === route));
      b.addEventListener("click", () => {
        onPick(r.id); routes.querySelectorAll(".dl-route").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      });
      routes.appendChild(b);
    });
    return routes;
  }
  async function openDownload() {
    if (busy) return;
    let opts = {routes: [], route: "", links: []};
    try { opts = await call("downloadOptions"); } catch (e) { /* offline: online card still tries the channel order */ }
    const box = document.createElement("div"); box.className = "dl-choices";
    const size = dl.bytes ? t("约") + " " + fmtBytes(dl.bytes) + t("，") : "";
    const online = choiceCard("online", '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>', "在线下载（GitHub）", "自动下载并导入，建议使用 Wi-Fi。可以暂停，断线后接着下载。", true);
    if (size) online.querySelector("small").textContent = size + t("自动下载并导入，建议使用 Wi-Fi。可以暂停，断线后接着下载。");
    let route = opts.route || "";
    const routes = routePicker(opts.routes, route, id => { route = id; });
    const zh = info.language === "zh-CN", kind = zh ? "qq" : "gofile";
    const manual = zh
      ? choiceCard("manual", '<path d="M10 14 21 3M15 3h6v6M19 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6"/>', "离线资源包（QQ 闪传）", "用 QQ 闪传下载资源包（分卷要全部下载），下载好后回到这里点「导入已下载的资源包」。")
      : choiceCard("manual", '<path d="M10 14 21 3M15 3h6v6M19 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6"/>', "离线资源包（gofile）", "用浏览器从 gofile 下载资源包（分卷要全部下载），下载好后回到这里点「导入已下载的资源包」。");
    box.append(online);
    if (routes.childElementCount) box.append(routes);
    box.append(manual,
      choiceCard("import", '<path d="M4 20h16M12 16V4M7 9l5-5 5 5"/>', "导入已下载的资源包", "从手机里选择资源包文件（有多个分卷时一次全部选上）。"));
    const pick = await sheet(t("下载资源"), t("选择获取资源的方式："), [{label: t("取消"), value: false}], box);
    if (pick === "online") startDownload(false, route);
    else if (pick === "manual") call("openPackLink", {kind}).catch(e => report(e.message, true));
    else if (pick === "import") call("resourcePackPick").catch(e => report(e.message, true));
  }
  // Fallback only: a finished download that still needs the app restarted offers a one-tap restart.
  async function restartPrompt() {
    if (await sheet("73efootball", t("资源已更新，需要重启 App 才能生效。存档不受影响。"), [{label: t("稍后"), value: false}, {label: t("立即重启"), value: true, kind: "primary"}]))
      call("restartApp").catch(e => report(e.message, true));
  }
  async function startDownload(update, route) {
    if (busy) return;
    trigger = update ? $("res-update") : $("download-res"); setBusy(true); setProgress(t("正在连接…"));
    resetPanel(update ? "更新资源" : "下载资源"); dl.running = true; showPanel();
    try {
      const r = await call(update ? "updateResources" : "downloadResources", route ? {route} : {});
      dl.running = false; hidePanel(false);
      if (r.paused) report(update ? t("已暂停更新。已下载的部分会保留，下次点「资源更新」会接着下载；现在仍可用当前资源进入游戏。") : (r.message || ""));
      else if (r.restart) { needRestart = true; restartPrompt(); }
      else if (update) report(t("资源已更新，可以进入游戏了。"));
      else report(t(r.result === "CACHED" ? "资源已经完整，无需下载。" : "资源已准备好，可以进入游戏了。"));
      if (update && !r.paused) { upd.info = null; paintUpdate(); }
    } catch (e) { dl.running = false; hidePanel(false); report(e.message || t("资源下载未完成，请重试。已下载的部分会保留。"), true); }
    finally { dl.running = false; setBusy(false); refreshStatus(); if (update) refreshVersion(); }
  }

  // ---- 1.0.1 optional resource update: checked quietly once per launch; never applied unless the player taps 立即更新.
  // "进入游戏" keeps using the installed resources.  The changelog comes from changelog.json on GitHub Pages (plain data,
  // rendered with textContent only).
  const upd = {info: null, checked: false, changelog: null};
  const pick = v => v && typeof v === "object" ? ((/^zh/i.test(info.language || "zh") ? v.zh : (v.en || v.zh)) || "") : String(v == null ? "" : v);
  function tagCmp(a, b) {   // "2026.11.21" < "2026.11.21.2" < "2026.11.25"; numeric per dot-separated part
    const x = String(a || "").split(/[._-]/), y = String(b || "").split(/[._-]/);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      if (x[i] === undefined) return -1; if (y[i] === undefined) return 1;
      const m = Number(x[i]), n = Number(y[i]);
      const c = isFinite(m) && isFinite(n) ? m - n : x[i].localeCompare(y[i]);
      if (c) return c < 0 ? -1 : 1;
    }
    return 0;
  }
  function paintUpdate() {
    const u = upd.info;
    $("res-update").hidden = !u;
    if (u) $("res-update-sub").textContent = t("资源") + " " + u.tag + " · " + t("约") + " " + fmtBytes(u.bytes);   // short: fits 375px
  }
  async function refreshVersion() {
    try { const r = await call("info"); info = Object.assign(info, r); $("ver").textContent = (info.versionLabel || "").replace(/^73efootball\s*\/\s*/, ""); } catch (e) { /* keep */ }
  }
  async function checkUpdate(manual) {
    if (manual && busy) return;
    if (manual) setProgress(t("正在检查资源更新…"));
    let r;
    try { r = await call("checkResourceUpdate", {fresh: !!manual}); } catch (e) { if (manual) report(e.message, true); return; }
    upd.checked = true;
    upd.info = r.available && r.ready ? r : null; paintUpdate();
    if (!manual) return;
    if (r.offline) report(t("无法连接更新服务器，请检查网络后重试。"), true);
    else if (!r.available) report(t("资源已是最新") + (r.currentTag ? " · " + r.currentTag : ""));
    else if (!r.ready) report(t("请先点「下载资源」，会直接下载最新资源。"));
    else { setProgress(""); openUpdate(); }
  }
  function changelogBox(u) {
    const box = document.createElement("div"); box.className = "upd-log";
    const note = text => { const p = document.createElement("p"); p.className = "upd-note"; p.textContent = text; box.appendChild(p); };
    if (!upd.changelog) { note(t("暂时无法获取更新日志，不影响更新。")); return box; }
    const rels = (upd.changelog.releases || []).filter(r => r && r.type === "resources" && r.resources
      && (!r.version || r.version === u.appVersion) && tagCmp(r.resources, u.currentTag) > 0 && tagCmp(r.resources, u.tag) <= 0);
    if (!rels.length) { note(t("这次更新没有附带说明。")); return box; }
    rels.forEach(r => {
      const h = document.createElement("div"); h.className = "upd-h";
      const b = document.createElement("b"); b.textContent = t("资源") + " " + r.resources;
      const s = document.createElement("small"); s.textContent = [r.date, pick(r.title)].filter(Boolean).join(" · ");
      h.append(b, s); box.appendChild(h);
      const ul = document.createElement("ul");
      (r.items || []).forEach(it => { const li = document.createElement("li"); li.textContent = pick(it); if (li.textContent) ul.appendChild(li); });
      box.appendChild(ul);
    });
    return box;
  }
  // ---- 1.0.1 APK update, in launcher style.  The offer comes from the native update check ("appUpdate" event, or
  // appUpdateInfo at start-up if the page loaded later).  Install permission is asked before anything downloads; after
  // the player comes back from Settings ("resumed") the update continues by itself, reusing what was downloaded.
  const appUpd = {info: null, shown: false, waitingPermission: false};
  function paintAppUpdate() {
    const u = appUpd.info, on = !!(u && u.available);
    $("app-update").hidden = !on;
    if (!on) return;
    $("app-update-title").textContent = t(u.beta ? "App 有新测试版" : "App 有新版本") + " " + u.version;
    $("app-update-sub").textContent = u.prepared ? t("已下载好，点一下直接安装")
      : (u.patch ? t("更新包约") : t("安装包约")) + " " + fmtBytes(u.bytes);   // short: fits 375px
  }
  function receiveAppUpdate(d) {
    appUpd.info = d && d.available ? d : null; paintAppUpdate();
    if (appUpd.info && appUpd.info.prompt && !appUpd.shown && !busy) { appUpd.shown = true; openAppUpdate(); }
  }
  handlers.appUpdate = receiveAppUpdate;
  handlers.resumed = () => {
    if (!appUpd.waitingPermission) return;
    appUpd.waitingPermission = false; startAppUpdate();
  };
  async function openAppUpdate() {
    const u = appUpd.info; if (!u || busy) return;
    const box = document.createElement("div"); box.className = "upd-log";
    const notes = String(u.notes || "").split("\n").map(s => s.trim()).filter(Boolean);
    const head = notes.length > 1 && !/^[·•\-]/.test(notes[0]) ? notes.shift() : "";
    if (head) { const h = document.createElement("div"); h.className = "upd-h"; const b = document.createElement("b"); b.textContent = head; h.appendChild(b); box.appendChild(h); }
    if (notes.length) {
      const ul = document.createElement("ul");
      notes.forEach(n => { const li = document.createElement("li"); li.textContent = n.replace(/^[·•\-]\s*/, ""); ul.appendChild(li); });
      box.appendChild(ul);
    } else if (!head) { const p = document.createElement("p"); p.className = "upd-note"; p.textContent = t("有新版本可以更新。"); box.appendChild(p); }
    // E387: the patch's download routes (GitHub direct / proxies); not needed once it is downloaded and rebuilt
    let route = u.route || "";
    if (u.patch && !u.prepared) { const r = routePicker(u.routes, route, id => { route = id; }); if (r.childElementCount) box.appendChild(r); }
    if (!u.required) {
      const skip = document.createElement("button"); skip.type = "button"; skip.className = "upd-skip"; skip.textContent = t("此版本不再提示");
      skip.addEventListener("click", () => closeSheet("skip")); box.appendChild(skip);
    }
    const size = u.prepared ? t("新版本已下载好，可以直接安装。")
      : (u.patch ? t("更新包大小：约") : t("安装包大小：约")) + " " + fmtBytes(u.bytes) + (u.patch ? "" : t("（用浏览器下载）"));
    const body = size + "\n" + t("覆盖安装即可，存档与已下载的资源都会保留。");
    const title = t(u.beta ? "发现新测试版" : "发现新版本") + " " + u.version;
    const buttons = u.required ? [{label: t("立即更新"), value: true, kind: "primary"}]
      : [{label: t("稍后"), value: false}, {label: t(u.patch || u.prepared ? "立即更新" : "下载更新"), value: true, kind: "primary"}];
    const pick = await sheet(title, body, buttons, box);
    if (pick === "skip") {
      try { await call("appUpdateSkip"); } catch (e) { /* only a preference */ }
      u.prompt = false; report(t("这个版本不会再自动提示。需要时可以在首页点「App 有新版本」更新。"));
    } else if (pick) { if (route) u.route = route; startAppUpdate(route); }
  }
  async function askInstallPermission() {
    const go = await sheet(t("允许安装更新"), t("第一次在 App 里更新，需要允许 73efootball「安装未知应用」。\n点「去设置」打开开关，再返回这里，会自动继续更新，不会重新下载。"),
      [{label: t("取消"), value: false}, {label: t("去设置"), value: true, kind: "primary"}]);
    if (!go) return;
    appUpd.waitingPermission = true;
    try { await call("openInstallSettings"); } catch (e) { appUpd.waitingPermission = false; report(e.message, true); }
  }
  async function startAppUpdate(route) {
    if (busy || !appUpd.info) return;
    trigger = $("app-update"); setBusy(true); setProgress(t("正在准备更新…"));
    resetPanel("更新 App"); dl.running = true; showPanel();
    let r = null;
    try { r = await call("appUpdateStart", route ? {route} : {}); }
    catch (e) { r = {error: e.message}; }
    finally { dl.running = false; hidePanel(false); setBusy(false); setProgress(""); }
    if (r.error) report(r.error, true);
    else if (r.needPermission) askInstallPermission();
    else if (r.browser) report(t("已用浏览器打开完整安装包下载，下载完成后点开安装即可，存档和资源都会保留。"));
    else if (r.paused) report(t("已暂停。已下载的部分会保留，下次点「立即更新」会接着下载。"));
    else if (r.failed) {
      const full = await sheet(t("更新没有完成"), r.message || "", [{label: t("稍后"), value: false}, {label: t("下载完整安装包"), value: true, kind: "primary"}]);
      if (full) call("appUpdateFull").catch(e => report(e.message, true));
    } else if (r.installing) {
      appUpd.info.prepared = true; paintAppUpdate();
      report(t("请在系统安装界面点「更新」。装好后重新打开 73efootball，存档和资源都会保留。"));
    }
  }

  // ---- 1.0.2 "检查更新": one entry (home + 关于) -> sheet with the current state and three choices.
  async function openCheckSheet() {
    if (busy) return;
    const beta = info.updateTrack === "beta", track = t(beta ? "测试版" : "正式版");
    const box = document.createElement("div"); box.className = "dl-choices";
    box.append(
      choiceCard("app", '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 7v7M9 11.5l3 3 3-3"/>', "检查 App 更新",
        "有新版本时提示更新，存档和已下载的资源都会保留。"),
      choiceCard("res", '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/>', "检查资源更新",
        "新球员、卡面等，可以先看更新日志再决定。"));
    if (info.betaAvailable) box.append(choiceCard("track", '<path d="M4 7h11M4 7l3-3M4 7l3 3M20 17H9M20 17l-3-3M20 17l-3 3"/>', "切换更新通道",
      t("当前：") + track + t("。测试版更早收到新内容，可能有问题。")));
    const state = (info.versionLabel || "").replace(/^73efootball\s*\/\s*/, "") + " · " + track;
    const pick = await sheet(t("检查更新"), state, [{label: t("关闭"), value: false}], box);
    if (pick === "app") checkAppManual();
    else if (pick === "res") checkUpdate(true);
    else if (pick === "track") switchTrack();
  }
  async function checkAppManual() {
    if (busy) return;
    setProgress(t("正在检查 App 更新…"));
    let r;
    try { r = await call("checkAppUpdate"); } catch (e) { report(e.message, true); return; }
    setProgress("");
    if (r.offline) report(t("无法连接更新服务器，请检查网络后重试。"), true);
    else if (!r.available) report(t("App 已是最新") + (r.current ? " · " + r.current : ""));
    else { appUpd.info = r; appUpd.shown = true; paintAppUpdate(); openAppUpdate(); }
  }

  async function openUpdate() {
    const u = upd.info; if (!u || busy) return;
    if (!upd.changelog) { setProgress(t("正在获取更新日志…")); try { upd.changelog = (await call("changelog")).changelog; } catch (e) { /* shown in the sheet */ } setProgress(""); }
    const body = t("资源") + " " + (u.currentTag || "?") + " → " + u.tag + "\n" + t("需要下载") + " " + u.files + " " + t("个文件，约") + " " + fmtBytes(u.bytes) + t("。不更新也可以照常进入游戏。");
    const go = await sheet(t("资源更新"), body, [{label: t("稍后"), value: false}, {label: t("立即更新"), value: true, kind: "primary"}], changelogBox(u));
    if (go) startDownload(true);
  }
  async function loadSummary() {
    if (info.gameEntered) { setStatus(t("游戏已经进入，请先关闭游戏并重新打开。")); setBusy(false); return; }
    setStatus(t("正在读取存档…"));
    work(async () => (await call("summary")).text, {status: true});
  }

  async function prepare(repair) {
    if (busy) return;
    watchStuck = true;
    setBusy(true); setProgress(t("正在检查本地资源…"));
    resetPanel("下载资源"); dl.running = true; dl.dismissed = false;   // the panel opens by itself if a download starts
    try {
      const r = await call("prepare", {repair});
      dl.running = false; hidePanel(false);
      if (r.installed) {
        const go = await sheet(t("资源导入完成"), t("资源已保存到主游戏，后续覆盖更新只需下载有变化的部分。请保留主游戏数据，不要清除数据或卸载。"),
          [{label: t("稍后"), value: false}, {label: t("进入游戏"), value: true, kind: "primary"}]);
        if (!go) { setBusy(false); setProgress(""); return; }
      }
      await call("launch");
    } catch (e) { dl.running = false; hidePanel(false); setBusy(false); report(e.message || t("准备未完成，请重试。已有存档保留。"), true); }
  }

  async function cleanStorage() {
    if (info.gameEntered) { notice("请完全退出游戏并重新打开，在进入游戏前清理。"); return; }
    if (busy) return;
    setBusy(true); setProgress(t("正在处理，请稍候…"));
    try {
      const r = await call("storagePreview");
      setBusy(false); report(r.message || "");
      if (r.recovery) {
        if (await confirmSheet("恢复中断的清理", "上次清理未结束。将恢复尚未确认删除的暂存数据，或完成上次已确认的删除，再重新扫描。", "确认"))
          work(async () => (await call("storageRecover")).message);
        return;
      }
      if (!await sheet(t("存储占用与清理预览"), r.text, [{label: t("返回"), value: false}, {label: t("选择清理项目"), value: true, kind: "primary"}])) return;
      const list = document.createElement("div"), boxes = [];
      r.groups.forEach(g => {
        const row = document.createElement("label"); row.className = "pick" + (g.selected ? " on" : "");
        const box = document.createElement("input"); box.type = "checkbox"; box.checked = !!g.selected; boxes.push([g.id, box]);
        box.addEventListener("change", () => row.classList.toggle("on", box.checked));
        const name = document.createElement("span"); name.textContent = g.label;
        row.append(box, name); list.appendChild(row);
      });
      if (!await sheet(t("选择清理项目"), "", [{label: t("取消"), value: false}, {label: t("确认清理"), value: true, kind: "primary"}], list)) return;
      const ids = boxes.filter(([, b]) => b.checked).map(([id]) => id);
      if (ids.includes("backups") && !await confirmSheet("永久删除全部历史备份？", "将删除全部历史发布备份（包括最新一份）及已确认闲置的恢复副本。之后不能用这些备份回滚；当前发布资源、作品和存档保留。此操作不可撤销。", "确认清理", true)) return;
      work(async () => (await call("storageClean", {token: r.token, ids})).message);
    } catch (e) { setBusy(false); report(e.message || t("操作未完成，请重试。"), true); }
  }

  async function dedupe() {
    if (busy) return;
    setBusy(true); setProgress(t("正在处理，请稍候…"));
    try {
      const r = await call("dedupePreview"); setBusy(false); report(r.count ? "" : r.text);
      if (r.count && await confirmSheet("清理重复球员预览", r.text, "确认清理", true)) work(async () => (await call("dedupeDelete", {token: r.token})).message);
    } catch (e) { setBusy(false); report(e.message || t("操作未完成，请重试。"), true); }
  }

  handlers.message = d => { setBusy(false); report(d.text); };
  // E376 manual resource pack: player picks every part (.zip.001 …) at once; Java sorts and verifies them.
  handlers.packPicked = async d => {
    const text = t("已选择 ") + d.count + t(" 个文件。将逐个校验后导入资源，约需几分钟；存档不受影响。分卷资源包请确认已全部选上。");
    if (await confirmSheet("导入资源包", text, "开始导入")) {
      watchStuck = true;
      work(async () => (await call("resourcePackImport")).message);
    } else call("resourcePackCancel").catch(() => {});
  };
  handlers.importPicked = async () => {
    if (await confirmSheet("导入存档", "将替换当前进度，导入前自动备份；资源文件保留。确定导入？", "确认导入", true)) work(async () => (await call("importCommit")).message);
    else call("importCancel").catch(() => {});
  };

  function bind() {
    // Remember which row/button started the next job so it can show the spinner; clicks inside the sheet do not count.
    document.addEventListener("click", e => { if (!busy && !e.target.closest(".sheet")) trigger = e.target.closest(".row, .launch"); }, true);
    $("toast").addEventListener("click", () => report(""));
    $("native-launcher").addEventListener("click", () => { if (!busy) call("nativeLauncher").catch(e => report(e.message, true)); });
    $("native-editor").addEventListener("click", () => call("openPanel", {name: "editor"}).catch(e => report(e.message, true)));
    $("enter").addEventListener("click", () => prepare(false));
    $("download-res").addEventListener("click", openDownload);
    $("res-update").addEventListener("click", openUpdate);
    $("app-update").addEventListener("click", () => { const u = appUpd.info; if (u && u.prepared) startAppUpdate(); else openAppUpdate(); });
    $("check-update").addEventListener("click", openCheckSheet);
    $("check-update2").addEventListener("click", openCheckSheet);
    $("dlp-bg").addEventListener("click", () => hidePanel(true));
    $("dlp-pause").addEventListener("click", () => {
      $("dlp-pause").disabled = true; $("dlp-pause").textContent = t("正在暂停…");
      call("cancelDownload").catch(() => {});
    });
    $("progress").addEventListener("click", () => { if (dl.running && $("dlp").hidden) showPanel(); });
    document.querySelectorAll('#draw-count input').forEach(input => input.addEventListener('change', () => work(async () => {
      try { const saved = await call('setDrawCount', {count: Number(input.value)}); info.drawCount = saved.drawCount; }
      finally { document.querySelectorAll('#draw-count input').forEach(radio => { radio.checked = Number(radio.value) === (info.drawCount || 30); }); }
    })));
    $("repair").addEventListener("click", async () => { if (await confirmSheet("修复资源", "仅在资源异常时使用，将完整校验并修复资源。存档保留；缺失文件可能需要离线资源包。", "修复资源")) prepare(true); });
    document.querySelectorAll("#dock button").forEach(b => b.addEventListener("click", () => {
      if (busy) return;
      if (b.dataset.page !== view) show(b.dataset.page);
      else if (view === "players" && window.EditorUI && window.EditorUI.home) window.EditorUI.home();   // re-tap: step back inside the players page
    }));
    $("repair2").addEventListener("click", () => $("repair").click());
    $("import-pack").addEventListener("click", () => {
      if (info.gameEntered) { notice("请关闭游戏并重新打开，再导入资源包。"); return; }
      if (!busy) call("resourcePackPick").catch(e => report(e.message, true));
    });
    $("open-designer").addEventListener("click", () => info.gameEntered ? notice("请关闭游戏并重新打开，再使用制卡器。") : call("openPanel", {name: "designer"}));
    $("open-faces").addEventListener("click", () => info.gameEntered ? notice("请关闭游戏并重新打开，再使用制卡器。") : call("openPanel", {name: "faces"}).catch(e => report(e.message, true)));
    $("open-coach").addEventListener("click", () => info.gameEntered ? notice("请关闭游戏并重新打开，再使用制卡器。") : call("openPanel", {name: "coach"}).catch(e => report(e.message, true)));
    $("open-storage").addEventListener("click", cleanStorage);
    $("export-diy").addEventListener("click", () => work(async () => {
      if (info.gameEntered) throw Error(t("请关闭游戏并重新打开，再使用制卡器。"));
      await call("openPanel", {name: "designerExport"});
      return t("正在整理全部 DIY 作品，请在工坊中选择备份保存位置。");
    }));
    $("about-tg").addEventListener("click", () => call("openLink", {url: "https://t.me/efootball_73"}).catch(e => report(e.message, true)));
    $("about-language").addEventListener("click", () => $("lang").click());
    $("about-native").addEventListener("click", () => $("native-launcher").click());
    // E407: Chinese player names in the game and the Master League; applied when the game is entered (default off)
    $("about-cn-names").addEventListener("click", async () => {
      if (busy) return;
      try {
        const r = await call("setCnNames", {enabled: !info.cnNames});
        info.cnNames = !!r.cnNames; paintCnNames();
        report(t("下次进入游戏时生效"));
      } catch (e) { report(e.message, true); }
    });
    $("export-diagnostics").addEventListener("click", () => work(async () => (await call("exportDiagnostics")).message));
    $("max-level").addEventListener("click", async () => {
      if (await confirmSheet("未满级球员升级并加点", "仅将未满级的已持有球员（含储备）升至等级上限，并按位置重新自动分配能力点，覆盖这些球员原有手动加点；已满级球员完全跳过，保留现有加点和剩余点数。技能、增能与阵容保留。操作前自动备份。", "确认"))
        work(async () => (await call("maxLevel")).message);
    });
    $("dedupe").addEventListener("click", dedupe);
    $("export").addEventListener("click", () => work(async () => (await call("exportSave")).message));
    $("import").addEventListener("click", () => call("importPick").catch(e => report(e.message, true)));
    document.querySelectorAll(".quick").forEach(b => b.addEventListener("click", () => { if (!busy) show(b.dataset.go); }));
    if (window.EditorUI && window.EditorUI.Store) window.EditorUI.Store.onChange(paintHomeRecent);
    $("lang").addEventListener("click", async () => {
      if (busy) return;
      const list = document.createElement("div");
      window.UiLocalization.locales.forEach(({code, name}) => {
        const row = document.createElement("button"); row.type = "button"; row.className = "pick" + (info.language === code ? " on" : ""); row.textContent = name;
        row.addEventListener("click", async () => { closeSheet(true); try { const reply = await call("setLanguage", {code}); info.language = reply.language || code; applyLanguage(info.language); words.clear(); pendingTx.clear(); await applyText(); textListeners.forEach(f => f()); view === "saves" ? loadSummary() : refreshStatus(); } catch (e) { report(e.message, true); } });
        list.appendChild(row);
      });
      await sheet("语言 / Language", "", [{label: t("取消"), value: false}], list);
    });
    $("scrim").addEventListener("click", e => { if (e.target === $("scrim")) closeSheet(false); });
  }

  // Shared with the player editor modules (editor-*.js).
  window.LauncherApi = {
    call, sheet, closeSheet, confirmSheet, notice,
    cache: words, need: needText, onText: f => textListeners.push(f),
    lang: () => info.language, gameEntered: () => info.gameEntered,
    progress: setProgress,
    meter: on => $("meter").classList.toggle("busy", !!on)
  };

  // Browser preview: with no Android host, load the stand-in bridge that lives outside the APK assets.
  function loadMock() {
    return new Promise(resolve => {
      const s = document.createElement("script"); s.src = "../../../../preview/mock-bridge.js";
      s.onload = s.onerror = () => resolve(); document.head.appendChild(s);
    });
  }

  (async () => {
    if (typeof AndroidLauncher === "undefined") await loadMock();
    try { if (typeof AndroidLauncher.insets === "function") { const p = String(AndroidLauncher.insets()).split(",").map(Number); applyInsets(p[0], p[1], p[2]); } } catch (e) { /* the host pushes it later */ }
    bind();
    try { info = Object.assign(info, await call("info")); } catch (e) { /* keep defaults */ }
    document.querySelectorAll('#draw-count input').forEach(radio => { radio.checked = Number(radio.value) === (info.drawCount || 30); });
    $("ver").textContent = (info.versionLabel || "").replace(/^73efootball\s*\/\s*/, "");
    applyLanguage(info.language);
    await applyText(); show("home");
    window.LauncherStartup.ready();
    call("appUpdateInfo").then(d => { if (!appUpd.info) receiveAppUpdate(d); }).catch(() => { /* no offer yet */ });
  })().catch(error => window.LauncherStartup.fail(error && error.message));
})();
