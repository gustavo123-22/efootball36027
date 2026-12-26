"use strict";
/* Players page. Two sibling tabs ("my players" / "full database") and a detail view that is pushed on top of the
   list and has its own back bar. Every way out of a view goes through goBack(), so the visible back button, the
   system back key and a re-tap on the dock all behave the same. */
(() => {
  const {h, t, tx} = window.EditorUI.U, U = window.EditorUI.U, C = window.EditorCore, W = window.EditorUI.W, Store = window.EditorUI.Store;
  const PAGE = 60;
  const root = () => document.getElementById("ed-root");
  let data = null, view = "list", labels = new Map(), shownCount = 0, visible = [], timer = 0;
  const S = {query: "", scope: 0, order: 0};
  let listEl, countEl, moreEl, qEl, orderEl, markEl, recentEl, F = W.emptyFilter();
  let panes = null, seg = null, segBtns = null, catalogApi = null, detailApi = null, catalogCount = null, leaving = false;
  const scrolls = {};

  const searchLabel = p => { let s = labels.get(p); if (!s) { s = `${p.name} ${p.name_en || ""} ${p.id} ${p.serial} ${window.EditorUI.plans(p)}`; labels.set(p, s); } return s; };
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  function filter() {
    S.query = qEl.value; S.order = +orderEl.value; markEl(W.filterActive(F));
    visible = data.players.filter(p => C.matches(S.query, searchLabel(p), S.scope, !!p.current_squad, !!p.in_squad, !!p.warehouse)
      && (S.scope !== 5 || Store.isFav(p.id)) && (!F.pos.size || F.pos.has(p.position)) && (!F.type.size || F.type.has(p.card_type_label)) && (!F.nat.size || F.nat.has(p.nation | 0)) && (!F.team.size || F.team.has(p.team | 0)) && W.rangeOk(F, p.overall));
    visible.sort((a, b) => {
      let c = S.order === 1 ? b.overall - a.overall : S.order === 2 ? b.level - a.level : 0;
      if (!c) c = cmp(a.name, b.name); if (!c) c = cmp(a.id, b.id); return c || a.serial - b.serial;
    });
    shownCount = 0; W.setMode(listEl); listEl.replaceChildren(); more();
    countEl.textContent = tx(visible.length ? `显示 ${visible.length} / ${data.players.length} 人 · 按卡片实例区分` : "未找到球员，请调整关键词或筛选");
  }
  function more() {
    const names = data.schema.positions || [];
    visible.slice(shownCount, shownCount + PAGE).forEach(p => {
      const l1 = h("small"), l2 = h("small"), l3 = h("small"), plans = window.EditorUI.plans(p);
      l1.textContent = tx(`${p.id} · 实例 ${p.serial}`); l2.textContent = tx(plans);
      l3.textContent = tx(`${names[p.position] || ""} · Lv. ${p.level} · 满级参考总评 ${p.overall} · 附加技能 ${(p.additional_skills || []).length} / 10 · 增能 ${U.diffValue("boosters", p.boosters || [], data.schema)}`);
      listEl.append(W.entry(p, names, [l1.textContent, l2.textContent, l3.textContent], () => open(p)));
    });
    shownCount = Math.min(visible.length, shownCount + PAGE); moreEl.hidden = shownCount >= visible.length;
  }

  // ---- structure: tab bar + three panes, built once per load ----
  function shell() {
    segBtns = {
      list: h("button", {type: "button", class: "ed-segb", on: {click: () => switchTab("list")}}),
      catalog: h("button", {type: "button", class: "ed-segb", on: {click: () => switchTab("catalog")}})
    };
    seg = h("div", {class: "ed-seg"}, segBtns.list, segBtns.catalog);
    panes = {list: h("div"), catalog: h("div", {hidden: true}), detail: h("div", {hidden: true})};
    root().replaceChildren(seg, panes.list, panes.catalog, panes.detail);
    catalogApi = null; detailApi = null; catalogCount = null;
  }
  function paintSeg() {
    if (!segBtns) return;
    const label = (btn, src, on) => { btn.dataset.src = src; btn.textContent = tx(src); btn.classList.toggle("on", on); };
    label(segBtns.list, `我的球员${data ? " · " + data.players.length : ""}`, view === "list");
    label(segBtns.catalog, `全数据库${catalogCount != null ? " · " + catalogCount : ""}`, view === "catalog");
  }
  // The launcher header is hidden while a player is open so the back bar is the first thing on screen.
  function chrome() {
    const players = document.getElementById("players");
    document.body.classList.toggle("ed-deep", !!players && !players.hidden && view === "detail");
  }
  window.EditorUI.chrome = chrome;

  function setView(next) {
    scrolls[view] = window.scrollY;
    view = next;
    Object.entries(panes).forEach(([k, e]) => { e.hidden = k !== next; });
    seg.hidden = next === "detail";
    paintSeg(); chrome();
    if (next === "list") U.refresh(root());
    const y = next === "detail" ? 0 : (scrolls[next] || 0);
    requestAnimationFrame(() => window.scrollTo(0, y));
  }

  // ---- data ----
  async function fetchList() {
    data = await U.api("list");
    if (window.EditorUI.compare) window.EditorUI.compare.setSchema(data.schema);
    labels = new Map();
  }
  async function load() {
    await Store.load();
    await U.run("正在读取本地存档…", async () => { await fetchList(); shell(); buildList(); filter(); view = "list"; setView("list"); });
  }
  // Re-read the owned list (and the database tab's owned counts). Never call this from inside U.run: the lock is not re-entrant.
  async function refreshData() {
    await U.run("正在读取本地存档…", async () => { await fetchList(); buildList(); filter(); paintSeg(); });
    if (catalogApi) { try { await catalogApi.reload(); } catch (e) { /* the list is already fresh; the tab refreshes on its next open */ } }
  }

  function buildList() {
    // Undo lives next to the search box as an icon (it was a full row of text); it is greyed out when there is nothing to undo.
    const undoEl = h("button", {type: "button", class: "ed-iconbtn ed-undo", "aria-label": "撤销上次编辑", on: {click: undo}}, h("span", {class: "ed-undo-ic"}));
    undoEl.disabled = !data.has_undo; undoEl.title = tx("撤销上次编辑");
    const sb = W.searchBar("名字 / 卡片ID / 比赛计划（空格组合搜索）", async () => {
      const types = [...new Set(data.players.map(p => p.card_type_label).filter(Boolean))].sort();
      const geo = {nations: W.geoOptions(data.schema.nations, W.countBy(data.players, "nation")), teams: W.geoOptions(data.schema.teams, W.countBy(data.players, "team"))};
      const next = await W.filterSheet(data.schema.positions || [], types, F, null, geo); if (next) { F = next; filter(); }
    });
    qEl = sb.input; qEl.value = S.query; markEl = sb.mark;
    const sel = (ls, v) => { const s = h("select", {class: "ed-in"}, ls.map((l, i) => { const o = h("option", {value: i}); o.textContent = tx(l); return o; })); s.value = v; return s; };
    const pills = W.pills(["全部持有", "当前比赛计划", "所有比赛计划内", "储备球员", "未编入计划", "收藏"], S.scope, i => { S.scope = i; filter(); });
    orderEl = sel(["按名称排序", "按满级参考总评降序", "按等级降序"], S.order);
    countEl = h("p", {class: "ed-note"}); listEl = W.container();
    moreEl = h("button", {type: "button", class: "ed-btn wide", hidden: true, on: {click: more}}); t(moreEl, "显示更多");
    qEl.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(filter, 120); }); orderEl.addEventListener("change", filter);
    recentEl = h("div", {class: "ed-recent", hidden: true});
    panes.list.replaceChildren(recentEl, h("div", {class: "ed-searchrow"}, sb.el, undoEl), pills.el,
      h("div", {class: "ed-bar"}, countEl, orderEl, W.viewToggle(filter)), listEl, moreEl);
    paintRecent();
  }

  // ---- opening things ----
  async function open(p) {
    if (!p.editable) { U.toast("此球员参数格式暂未支持，已保留原数据"); return; }
    await U.run("正在读取本地存档…", async () => {
      const r = await U.api("detail", {id: p.id, serial: p.serial});
      detailApi = window.EditorUI.detail(r.player, data.schema, {saved: onSaved});
      panes.detail.replaceChildren(topbar(r.player), detailApi.el);
      setView("detail");
    });
  }
  function topbar(pl) {
    const names = data.schema.positions || [];
    const label = h("span"); t(label, "返回");
    const back = h("button", {type: "button", class: "ed-back", on: {click: goBack}}, h("span", {class: "ed-chev"}), label);
    const sub = h("small"); sub.textContent = tx([names[pl.position], pl.card_type_label, `Lv. ${pl.level} / ${pl.level_limit}`].filter(Boolean).join(" · "));
    return h("div", {class: "ed-topbar"}, back, h("div", {class: "ed-tt"}, h("b", {}, pl.name || ""), sub));
  }
  async function showCatalog() {
    if (!data) return;
    if (!catalogApi) {
      let api = null;
      await U.run("正在读取全数据库…", async () => {
        const c = window.EditorUI.catalog(data.schema, {added: onAdded, onCount: n => { catalogCount = n; paintSeg(); }});
        panes.catalog.replaceChildren(c.el);
        await c.open();
        api = c;
      });
      if (!api) { panes.catalog.replaceChildren(); return; }
      catalogApi = api;
    }
    setView("catalog");
  }
  async function switchTab(next) {
    if (!data || next === view) return;
    if (next === "list") await goBack(); else await showCatalog();
  }

  // ---- leaving ----
  async function confirmLeave() {
    if (view !== "detail" || !detailApi || !detailApi.dirty()) return true;
    // Dismissing the question (system back, tap outside) resolves to false, which must mean "keep editing", never "discard".
    const leave = await U.sheet("放弃未保存的修改？", "这名球员有尚未保存的修改，离开后会丢失。", [{label: "放弃修改", value: true}, {label: "继续编辑", value: false, kind: "primary"}]);
    return leave === true;
  }
  async function goBack() {
    if (leaving || !data) return;
    leaving = true;
    try {
      if (view === "detail") {
        if (!(await confirmLeave())) return;
        detailApi = null; panes.detail.replaceChildren(); setView("list");
      } else if (view === "catalog") setView("list");
    } finally { leaving = false; }
  }
  async function onSaved() {
    detailApi = null; panes.detail.replaceChildren(); setView("list");
    await refreshData();
  }
  async function onAdded(toList) {
    const y = window.scrollY;
    if (toList) setView("list");
    await refreshData();
    if (!toList) requestAnimationFrame(() => window.scrollTo(0, y));
  }
  async function undo() {
    if (!data.has_undo) { U.toast("暂无可撤销记录"); return; }
    const ok = await U.sheet("撤销上次编辑？", "仅恢复上次编辑的球员实例；编辑后的新比赛进度会触发保护。", [{label: "取消", value: false}, {label: "确认撤销", value: true, kind: "primary"}]);
    if (!ok) return;
    await U.run("正在恢复上次编辑…", async () => { await U.api("undo"); });
    await refreshData();
  }

  function paintRecent() {
    if (!recentEl) return;
    recentEl.replaceChildren();
    const items = Store.recent.slice(0, 8);
    recentEl.hidden = items.length === 0;
    if (!items.length) return;
    const head = h("p", {class: "ed-recent-h"}); t(head, "最近查看");
    const row = h("div", {class: "ed-recent-row"}, items.map(e => {
      const art = U.portrait({id: e.id, portrait_revision: 0}, 0); art.classList.add("ed-art");
      return h("button", {type: "button", class: "ed-recent-card", "aria-label": e.name, on: {click: () => window.EditorUI.openEntry(e)}},
        art, h("span", {class: "ed-ovr"}, h("b", {}, e.overall)), h("span", {class: "ed-nm"}, e.name));
    }));
    recentEl.append(head, row);
  }
  Store.onChange(paintRecent);

  // ---- entry points used by the launcher ----
  // Jump to a player from anywhere (home page, recent strips). The launcher has already switched to this page.
  window.EditorUI.openEntry = async entry => {
    for (let i = 0; i < 80 && !data; i++) await new Promise(r => setTimeout(r, 100));
    if (!data || !(await confirmLeave())) return;
    if (view === "detail") { detailApi = null; panes.detail.replaceChildren(); setView("list"); }
    if (entry.kind === "owned") {
      const p = data.players.find(x => x.id === entry.id && x.serial === entry.serial);
      if (p) { await open(p); return; }
    }
    await showCatalog();
    if (catalogApi) await catalogApi.focusCard(entry.id);
  };
  window.EditorUI.enter = () => {
    const api = window.LauncherApi;
    if (api.gameEntered()) {
      root().replaceChildren(); const n = h("p", {class: "ed-note"}); t(n, "请关闭游戏并重新打开，再编辑球员。"); root().append(n);
      data = null; panes = null; detailApi = null; catalogApi = null; view = "list"; chrome(); return;
    }
    if (!data) load(); else U.refresh(root());
  };
  // true = handled here; false = the launcher should carry on (go home).
  window.EditorUI.back = () => { if (!data || view === "list") return false; goBack(); return true; };
  // Re-tapping the players icon on the dock: one step back each time, scroll to top once at the list.
  window.EditorUI.home = () => { if (!data) return; if (view === "list") window.scrollTo({top: 0, behavior: "smooth"}); else goBack(); };
  document.addEventListener("DOMContentLoaded", () => window.LauncherApi.onText(() => { U.refresh(root()); paintSeg(); }));
})();
