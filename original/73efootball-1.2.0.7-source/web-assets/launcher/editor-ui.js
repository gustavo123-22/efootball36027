"use strict";
/* Shared list widgets for the player pages: scope pills, grid/list tiles, filter sheet.
   Layout ideas follow the reference offline pack manager (tabs, card grid, filter sheet). */
(() => {
  const U = window.EditorUI.U, {h, t, tx} = U;
  const W = {};
  window.EditorUI.W = W;

  // Horizontal pill row. Returns {el, set(i), get()}.
  W.pills = (labels, start, onPick) => {
    let cur = start || 0;
    const btns = [], paint = () => btns.forEach((b, i) => b.classList.toggle("on", i === cur));
    labels.forEach((l, i) => {
      const b = h("button", {type: "button", class: "ed-pill", on: {click: () => { cur = i; paint(); onPick(i); }}});
      t(b, l); btns.push(b);
    });
    paint();
    return {el: h("div", {class: "ed-pills"}, btns), set: i => { cur = i; paint(); }, get: () => cur};
  };

  // Search box with a filter button; the button shows a dot while any filter is active.
  W.searchBar = (placeholder, onFilter) => {
    const input = h("input", {type: "search", class: "ed-in", autocomplete: "off"}); U.ph(input, placeholder);
    const btn = h("button", {type: "button", class: "ed-fbtn", "aria-label": "filter", on: {click: onFilter}},
      h("span", {class: "ed-fico"}), h("i", {class: "ed-fdot", hidden: true}));
    return {el: h("div", {class: "ed-search"}, input, btn), input, mark: on => { btn.querySelector(".ed-fdot").hidden = !on; }};
  };

  // Grid / list switch. The choice lives in memory only (WebView DOM storage is off).
  W.viewMode = {grid: true};
  W.viewToggle = onChange => {
    const b = h("button", {type: "button", class: "ed-vbtn", "aria-label": "view"});
    const paint = () => { b.dataset.mode = W.viewMode.grid ? "grid" : "list"; };
    b.onclick = () => { W.viewMode.grid = !W.viewMode.grid; paint(); onChange(); };
    paint(); return b;
  };

  const apply = (el, grid) => { el.className = grid ? "ed-grid" : "ed-list"; };
  W.container = () => h("div", {class: "ed-grid"});
  W.setMode = el => apply(el, W.viewMode.grid);

  // One entry. In grid mode: card art with rating/position badges and the name below.
  // In list mode: the row layout with up to three detail lines.
  W.entry = (p, positions, lines, onClick) => {
    const pos = positions[p.position] || "";
    if (W.viewMode.grid) {
      const badge = h("span", {class: "ed-ovr"}, h("b", {}, p.overall), h("small", {}, pos));
      const art = U.portrait(p, 0); art.classList.add("ed-art");
      const owned = p.owned ? h("i", {class: "ed-own"}, "×" + p.owned) : null;
      const name = h("span", {class: "ed-nm"}, p.name);
      return h("button", {type: "button", class: "ed-tile", on: {click: onClick}}, art, badge, owned, name);
    }
    const body = h("div", {}, h("b", {}, p.name), lines.map(s => { const e = h("small"); e.textContent = tx(s); return e; }));
    return h("button", {type: "button", class: "ed-item", on: {click: onClick}}, U.portrait(p, 48), body);
  };

  // Filter sheet. state = {pos:Set<number>, type:Set<string>, omin:string, omax:string}; returns the new state or null.
  W.emptyFilter = () => ({pos: new Set(), type: new Set(), nat: new Set(), team: new Set(), omin: "", omax: "", ab: {}});
  W.filterActive = f => f.pos.size > 0 || f.type.size > 0 || (f.nat && f.nat.size > 0) || (f.team && f.team.size > 0) || f.omin !== "" || f.omax !== "" || Object.keys(f.ab || {}).length > 0;
  // Nationality / team options. Names come in Chinese and English; a Chinese UI shows Chinese, every other language English.
  const zhUi = () => window.LauncherApi.lang() === "zh-CN";
  W.geoOptions = (rows, counts) => (rows || []).filter(r => counts.get(r.id)).map(r => ({id: r.id, label: zhUi() ? r.zh : r.en, key: (r.zh + " " + r.en).toLowerCase(), n: counts.get(r.id)}))
    .sort((a, b) => b.n - a.n || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0));
  W.countBy = (items, field) => { const m = new Map(); items.forEach(x => { const v = x[field] | 0; m.set(v, (m.get(v) || 0) + 1); }); return m; };
  // abilities (optional): [{label}] in the order of a card's compact `ab` array; adds a "minimum ability" section.
  // geo (optional): {nations: [{id,label,key,n}], teams: [...]}; adds searchable nationality and team sections.
  W.filterSheet = async (positions, types, state, abilities, geo) => {
    const cur = {pos: new Set(state.pos), type: new Set(state.type), nat: new Set(state.nat || []), team: new Set(state.team || []), omin: state.omin, omax: state.omax, ab: Object.assign({}, state.ab || {})};
    const geoSection = (zh, en, options, set, phZh, phEn) => {
      if (!options || !options.length) return null;
      const search = h("input", {type: "text", class: "ed-in", autocomplete: "off"}); search.placeholder = zhUi() ? phZh : phEn;
      const grid = h("div", {class: "ed-chips"}); grid.style.maxHeight = "190px"; grid.style.overflowY = "auto";
      const note = h("small", {class: "ed-note"});
      const paint = () => {
        const q = search.value.trim().toLowerCase(), picked = options.filter(o => set.has(o.id)), rest = options.filter(o => !set.has(o.id) && (!q || o.key.includes(q)));
        const show = picked.concat(rest.slice(0, 80));
        grid.replaceChildren(...show.map(o => { const b = h("button", {type: "button", class: "ed-chipb" + (set.has(o.id) ? " on" : ""), on: {click: () => { if (set.has(o.id)) set.delete(o.id); else set.add(o.id); b.classList.toggle("on"); }}}); b.textContent = o.label + " · " + o.n; return b; }));
        note.textContent = rest.length > 80 ? (zhUi() ? "仅显示前 80 项，输入名称缩小范围" : "First 80 shown. Type a name to narrow down.") : (rest.length || picked.length ? "" : (zhUi() ? "没有匹配项" : "No match"));
      };
      search.addEventListener("input", paint); paint();
      // The list is long: it starts folded (open when something is already picked) and the header says how many are.
      const body = h("div", {}, search, grid, note), head = h("button", {type: "button", class: "ed-geo-head"});
      head.style.cssText = "display:flex;justify-content:space-between;align-items:center;width:100%;background:none;border:0;padding:8px 0;margin:0;font:inherit;font-weight:600;color:inherit;text-align:left;cursor:pointer";
      const shown = () => body.style.display !== "none";
      const title = () => { head.textContent = ""; const l = h("span"), r = h("span"); l.textContent = (zhUi() ? zh : en) + (set.size ? (zhUi() ? "（已选 " : " (") + set.size + (zhUi() ? "）" : " selected)") : ""); r.textContent = shown() ? "▾" : "▸"; head.append(l, r); };
      body.style.display = set.size ? "" : "none";
      head.addEventListener("click", () => { body.style.display = shown() ? "none" : ""; title(); });
      grid.addEventListener("click", () => title());
      title();
      return h("div", {}, head, body);
    };
    for (;;) {
      const chip = (label, on, flip) => { const b = h("button", {type: "button", class: "ed-chipb" + (on ? " on" : ""), on: {click: () => { flip(); b.classList.toggle("on"); }}}); b.textContent = tx(label); return b; };
      const flipIn = (set, v) => () => { if (set.has(v)) set.delete(v); else set.add(v); };
      const posGrid = h("div", {class: "ed-chips"}, positions.map((l, i) => chip(l, cur.pos.has(i), flipIn(cur.pos, i))));
      const typeGrid = types.length ? h("div", {class: "ed-chips"}, types.map(l => chip(l, cur.type.has(l), flipIn(cur.type, l)))) : null;
      const lo = h("input", {type: "number", inputmode: "numeric", class: "ed-in", value: cur.omin, min: 0, max: 130}), hi = h("input", {type: "number", inputmode: "numeric", class: "ed-in", value: cur.omax, min: 0, max: 130});
      U.ph(lo, "最低"); U.ph(hi, "最高");
      const title = k => { const e = h("h4"); t(e, k); return e; };
      let abBox = null;
      if (abilities && abilities.length) {
        const sum = h("summary"); t(sum, "能力值下限");
        const grid = h("div", {class: "ed-abmin"}, abilities.map((a, i) => {
          const inp = h("input", {type: "number", inputmode: "numeric", class: "ed-in", min: 0, max: 130, value: cur.ab[i] == null ? "" : cur.ab[i]});
          inp.addEventListener("input", () => { const v = inp.value.trim(); if (v === "" || isNaN(+v)) delete cur.ab[i]; else cur.ab[i] = +v; });
          const name = h("span"); name.textContent = tx(a.label);
          return h("label", {}, name, inp);
        }));
        abBox = h("details", {class: "ed-fold", open: Object.keys(cur.ab).length > 0}, sum, grid);
      }
      const natBox = geo ? geoSection("国籍", "Nationality", geo.nations, cur.nat, "搜索国籍", "Search nationality") : null;
      const teamBox = geo ? geoSection("球队", "Team", geo.teams, cur.team, "搜索球队", "Search team") : null;
      const body = h("div", {class: "ed-filter"}, title("位置"), posGrid, typeGrid ? title("卡型") : null, typeGrid, natBox, teamBox, title("参考总评"), h("div", {class: "ed-row"}, lo, hi), abBox);
      const go = await U.sheet("筛选", "", [{label: "重置", value: "reset"}, {label: "应用", value: true, kind: "primary"}], body);
      if (go === "reset") { cur.pos.clear(); cur.type.clear(); cur.nat.clear(); cur.team.clear(); cur.omin = cur.omax = ""; cur.ab = {}; continue; }
      if (!go) return null;
      cur.omin = lo.value.trim(); cur.omax = hi.value.trim();
      return cur;
    }
  };
  W.rangeOk = (f, overall) => (f.omin === "" || overall >= +f.omin) && (f.omax === "" || overall <= +f.omax);
})();
