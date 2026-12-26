/* Standalone navigation overlay. Shared editor, images and validators stay intact. */
(() => {
  'use strict';
  const get = id => document.getElementById(id);
  if(new URLSearchParams(location.search).get('nativeInsets')==='host')document.documentElement.dataset.nativeInsets='host';
  document.body.classList.add('diy-lab');
  const shell = document.createElement('div');
  shell.id = 'labRoot';
  shell.innerHTML =
    '<section id="labHome" class="lab-page">' +
    '<div class="lab-home-top"><button id="labExit" aria-label="返回游戏主菜单">‹</button><div class="lab-brand"><span class="lab-eyebrow">DIY</span><h1>制卡工坊</h1></div><button id="labStatusOpen" class="lab-status-link" aria-label="新卡状态"><span class="lab-dot"></span><strong>新卡状态</strong></button></div>' +
    '<p class="lab-subtitle">把想象变成你的专属球员卡</p>' +
    '<button id="labNew" class="lab-create"><span>＋</span> 制作新卡</button>' +
    '<div id="labRecent" class="lab-recent" hidden><div class="lab-sec"><h2>继续编辑</h2></div><div id="labRecentRow" class="lab-recent-row"></div></div>' +
    '<div class="lab-library-heading"><h2 id="labLibraryTitle">我的作品</h2><span id="labCount" class="lab-count"></span><span class="lab-lib-actions"><button id="labImport">导入</button><button id="labManage">管理</button><button id="labTrash">回收站</button></span></div>' +
    '<button id="labRemoveSelected" class="lab-danger" hidden>删除所选</button>' +
    '<input id="labSearch" type="search" placeholder="搜索作品名称" aria-label="搜索作品">' +
    '<div id="labWorks" class="lab-work-grid"></div><nav id="labLibraryPages" aria-label="作品翻页" hidden><button id="labLibraryPrev">上一页</button><span id="labLibraryPage" role="status"></span><button id="labLibraryNext">下一页</button></nav><p id="labHomeNote" role="status">正在加载本地作品…</p>' +
    '<p class="lab-disclaimer">作品与素材保存在本机 · 游戏版本 V16</p></section>' +
    '<section id="labEditor" class="lab-page" hidden>' +
    '<div class="lab-editor-top"><button id="labBack" aria-label="返回作品首页">‹</button><div class="lab-editor-title"><strong id="labTitle">新作品</strong><small id="labSaveState">本地草稿</small></div><button id="labUndo" aria-label="撤销">↶</button><button id="labSaveMenu" class="lab-primary">保存 / 入库</button></div>' +
    '<div id="labCanvas"><div id="labScene" class="lab-scene-tabs"></div><div id="labStageMount"></div><span id="labCanvasHint">单指移动 · 双指缩放旋转 · 图层工具可擦除</span></div>' +
    '<section id="labSheet" hidden><div class="lab-sheet-handle"></div><div class="lab-sheet-head"><strong id="labSheetTitle"></strong><button id="labSheetTall" type="button" aria-label="展开面板" aria-pressed="false"></button><button id="labSheetClose" aria-label="收起工具面板">完成</button></div><div id="labSubnav" hidden></div><div id="labPanelMount"></div></section>' +
    '<nav id="labDock" aria-label="制卡工具"></nav></section>' +
    '<section id="labStatus" class="lab-page" hidden><div class="lab-home-top"><button id="labStatusBack">‹ 返回</button><h1>新卡状态</h1></div><p class="lab-status-notice">资源准备、发卡入库与名单同步分别显示。新资源准备后需完全退出再进入游戏。</p><div id="labStatusList"></div></section>' +
    '<section id="labFaces" class="lab-page" hidden><div class="lab-home-top"><button id="labFacesBack" aria-label="返回">‹</button><div class="lab-brand"><span class="lab-eyebrow">FACE</span><h1>脸模库</h1></div><span id="labFaceSpace" class="lab-count"></span></div><button id="labFaceImport" class="lab-create"><span>＋</span> 导入脸模</button><input id="labFaceFile" type="file" accept=".efp" hidden><p id="labFaceStatus" class="lab-status-notice" role="status"></p><div id="labFaceList" class="lab-face-list"></div></section>' +
    '<section id="labCoach" class="lab-page" hidden><div class="lab-home-top"><button id="labCoachBack" aria-label="返回">‹</button><div class="lab-brand"><span class="lab-eyebrow">COACH</span><h1>教练工坊</h1></div><span id="labCoachCount" class="lab-count"></span><button id="labCoachApply" class="lab-status-link" aria-label="应用到游戏"><strong>应用</strong></button></div><button id="labCoachNew" class="lab-create"><span>＋</span> 新建教练</button><p id="labCoachStatus" class="lab-status-notice" role="status"></p><div id="labCoachList" class="lab-face-list"></div><dialog id="labCoachForm" class="lab-dialog lab-coach-form"></dialog></section>' +
    '<div id="labToast" role="status" aria-live="polite" hidden></div>' +
    '<dialog id="labActions" class="lab-dialog"><h2>保存与导出</h2><p>保存作品后，可检查资源并生成独立球员。</p><button id="labSave" class="lab-primary">保存作品</button><button id="labExportPng">导出当前画面 PNG</button><button id="labExportCard">导出全部作品工程</button><button id="labShareMore">工程备份与导入</button><button id="labGenerate" class="lab-primary">生成 / 入库与状态</button><button id="labActionsClose">返回编辑</button></dialog>' +
    '<dialog id="labDelete" class="lab-dialog"><h2>删除作品？</h2><p id="labDeleteName"></p><p>将永久删除作品及游戏内对应球员，阵容对应位置会清空，锁定球员须先解锁；不返还GP，此操作不可恢复。</p><button id="labDeleteConfirm" class="lab-danger">确认删除</button><button id="labDeleteCancel">取消</button></dialog>';
  document.body.append(shell);
  get('labExit').onclick=async()=>{try{await persist();if(window.AndroidCardDesigner)window.AndroidCardDesigner.closePanel();else toast('已返回作品首页；浏览器可关闭此页');}catch(e){toast(e.message);}};
  let page = 'home', trash = false, deleting = null, currentTool = null, noticeTimer;
  let toolMode = 'artwork', imagePart = 'import', lastArtworkTool = 'images';
  let managing=false,removing=false;const selectedWorks=new Set();
  const LIBRARY_PAGE_SIZE=48;
  let libraryPage=0,libraryFilter='',homeSearchFrame=0;
  const parked = [];
  const homes = new Map();
  function toast(message) {
    get('labToast').textContent = message;
    get('labToast').hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { get('labToast').hidden = true; }, 3200);
  }
  function library() {
    if (!state.diyTestLibrary) state.diyTestLibrary = {schema: 'diy-test-library/v1', trash: {}, updated: {}};
    const v = state.diyTestLibrary;
    if (v.schema !== 'diy-test-library/v1' || !v.trash || !v.updated) throw Error('作品目录版本不匹配，原数据保留');
    return v;
  }
  function name(key) { return state.players[key].diy?.name || '未命名草稿'; }
  let registryRecords=[],registryByUuid=new Map();
  function recordFor(key){return registryByUuid.get(state.players[key]?.diy?.uuid);}
  async function registryVisibility(key,deleted){
    const record=recordFor(key);
    if(!record)return;
    await request(deleted?'/api/generation/delete':'/api/generation/restore',{uuid:record.uuid});
    for(const c of registryRecords)if(c.uuid===record.uuid)c.trashed=deleted;
  }
  async function reconcileRecords(records){
    registryRecords=[...new Map(records.map(c=>[c.uuid,c])).values()];
    registryByUuid=new Map(registryRecords.map(c=>[c.uuid,c]));
    let dirty=false;
    for(const key of Object.keys(state.players)){
      const record=recordFor(key);if(!record)continue;
      if(record.trashed&&!library().trash[key]){library().trash[key]={at:new Date().toISOString()};dirty=true;}
      if(!record.trashed&&library().trash[key]){delete library().trash[key];dirty=true;}
    }
    if(dirty){changed();await persist();}
    if(page==='home')await renderHome();
  }
  async function persist() {
    const expected = revision;
    await save();
    if (savedRevision < expected) throw Error('保存尚未完成，请重试；本次操作未离开当前页面');
  }
  function route(next) {
    page = next;
    document.documentElement.dataset.diyPage = next;
    if(next !== 'home'){cancelThumbnails();cancelAnimationFrame(homeSearchFrame);}
    for (const [id, key] of [['labHome', 'home'], ['labEditor', 'editor'], ['labStatus', 'status'], ['labFaces', 'faces'], ['labCoach', 'coach']])
      get(id).hidden = next !== key;
    if (next !== 'editor') closeSheet();
    window.CardBackgrounds?.paint();
    window.DiyMedia?.clear();
    if(next === 'editor')render();
    window.dispatchEvent(new Event('resize'));
  }
  function park(element) {
    if (!homes.has(element)) {
      const marker = document.createComment('standalone panel home');
      element.before(marker);
      homes.set(element, marker);
    }
    get('labPanelMount').append(element);
    parked.push(element);
  }
  function returnPanels() {
    for (const part of parked.splice(0)) homes.get(part).after(part);
  }
  function closeSheet() {
    returnPanels();
    currentTool = null;
    get('labSubnav').hidden = true;
    get('labSheet').hidden = true;
    get('labEditor').classList.remove('lab-sheet-open');
    for (const b of get('labDock').querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', 'false');
    window.dispatchEvent(new Event('resize'));
  }
  const artworkTools = [
    ['images', '图片', '＋', '图片与构图', 'cardArtworkPanel'],
    ['materials', '添加素材', '▧', '游戏球员素材', 'referenceMaterials'],
    ['background', '背景', '◈', '选择背景', 'backgroundPicker']
  ];
  const playerTools = [
    ['basics', '资料', '♙', '球员资料与模型', 'cardPlayerPanel'],
    ['abilities', '能力', '☷', '基础能力', 'cardPlayerPanel'],
    ['skills', '技能', '✧', '技能与增能', 'cardPlayerPanel']
  ];
  // ===== Player tabs, rebuilt for the phone =====
  // The old panel hid everything in accordions you had to open and hunt through. Here the 資料 tab is one flat form that
  // shows every value, plus an overview strip on all three player tabs. The original controls stay the only source of
  // truth: rows read from them and write back by setting .value and dispatching "change", so validation, undo and
  // saving behave exactly as before.
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const hasState = () => typeof state !== 'undefined' && state && state.players && state.players[player];
  let pf = null, pfDyn = null, pfTimer = 0, overview = null, abilityTabs = null, skillStrip = null, skillCatalog = null;
  const schedulePf = () => { clearTimeout(pfTimer); pfTimer = setTimeout(() => { renderPf(); paintOverview(); paintGroupTabs(); paintSkills(); }, 40); };

  function setSelect(sel, value) {
    if (!sel || sel.disabled || sel.value === value) return;
    if (value !== '' && ![...sel.options].some(o => o.value === value && !o.disabled)) return;
    sel.value = value;
    sel.dispatchEvent(new Event('change', {bubbles: true}));
  }
  function pfChips(sel, label, cls) {
    const box = mk('div', 'lab-pf-chips' + (cls ? ' ' + cls : ''));
    for (const o of sel.options) {
      const b = mk('button', 'lab-pf-chip', o.value === '' ? '沿用模型' : (label ? label(o) : o.textContent));
      b.type = 'button'; b.disabled = sel.disabled || o.disabled;
      b.setAttribute('aria-pressed', String(sel.value === o.value));
      b.onclick = () => setSelect(sel, o.value);
      box.append(b);
    }
    return box;
  }
  function pfRow(label, valueNode, onClick, disabled) {
    const b = mk('button', 'lab-pf-row'); b.type = 'button'; b.disabled = !!disabled;
    const v = mk('span', 'v'); v.append(valueNode);
    b.append(mk('span', 'k', label), v, mk('i', 'c')); b.onclick = onClick; return b;
  }
  const pfVal = (text, empty) => mk('span', empty ? 'empty' : '', text);
  function pfPickDialog() {
    let d = get('labPick');
    if (d) return d;
    d = mk('dialog', 'lab-dialog lab-pick'); d.id = 'labPick';
    d.innerHTML = '<h2></h2><input type="search" aria-label="搜索" placeholder="搜索"><div class="lab-pick-list"></div><button type="button" class="lab-pick-close">关闭</button>';
    d.querySelector('.lab-pick-close').onclick = () => d.close();
    shell.append(d); return d;
  }
  // Searchable list over a <select>; capped so thousands of options never render at once.
  function pfPick(sel, title) {
    const d = pfPickDialog(), list = d.querySelector('.lab-pick-list'), input = d.querySelector('input');
    d.querySelector('h2').textContent = title; input.value = '';
    const draw = () => {
      const q = input.value.trim().toLowerCase(); let shown = 0, total = 0;
      list.replaceChildren();
      for (const o of sel.options) {
        if (o.disabled || (q && !o.textContent.toLowerCase().includes(q))) continue;
        total++; if (shown >= 120) continue; shown++;
        const b = mk('button', 'lab-pick-item', o.value === '' ? '沿用模型' : o.textContent); b.type = 'button';
        b.setAttribute('aria-pressed', String(sel.value === o.value));
        b.onclick = () => { d.close(); setSelect(sel, o.value); };
        list.append(b);
      }
      if (total > shown) list.append(mk('p', 'lab-pick-more', '还有 ' + (total - shown) + ' 项，输入关键词缩小范围'));
      if (!total) list.append(mk('p', 'lab-pick-more', '没有匹配项'));
    };
    input.oninput = draw; draw(); d.showModal();
  }
  function pfPickRow(sel, title) {
    const empty = sel.value === '';
    return pfRow(title, pfVal(empty ? '沿用模型' : (sel.selectedOptions[0]?.textContent || sel.value), empty), () => pfPick(sel, title), sel.disabled);
  }
  // Country / club already have a visual picker; reuse it when it is loaded.
  function pfAffiliation(kind, title) {
    const sel = get('profile-' + kind), btn = document.querySelector('.vp-launch[data-for="profile-' + kind + '"]');
    if (!btn) return pfPickRow(sel, title);
    const empty = sel.value === '', v = mk('span', empty ? 'empty' : '');
    const flag = btn.querySelector('img.vp-flag');
    if (flag && !empty) v.append(flag.cloneNode());
    v.append(document.createTextNode(empty ? '沿用模型' : (btn.textContent.split(' · ').slice(1).join(' · ') || sel.value)));
    return pfRow(title, v, () => btn.click(), sel.disabled || btn.disabled);
  }
  // The visual model search has its own launch button (and the portrait box shows the current model), so use the real one.
  function pfModel() {
    const sel = get('diyModel'), launch = get('vpModelLaunch');
    if (launch) { launch.classList.add('lab-pf-launch'); return launch; }
    const name = get('diyModelPortraitName')?.textContent || sel.selectedOptions[0]?.textContent || '沿用模型';
    return pfRow('外观模型', pfVal(name, false), () => pfPick(sel, '外观模型'), false);
  }
  // The game counts 0-4 (stars) and 0-3 (weak foot) but shows one more, so chips show stored value + 1. Stored values are untouched.
  const plusOne = o => (o.disabled ? '旧版值 ' + o.value : String(Number(o.value) + 1));
  const PF_NEEDED = ['diyName', 'profile-nationality', 'profile-club', 'profile-foot', 'profile-weakAccuracy', 'profile-weakUsage', 'editor-stars', 'editor-position',
    'editor-pitch', 'editor-sleeve', 'editor-boots_id', 'editor-celebration', 'editor-motion_profile', 'editor-boots_color', 'editor-color-label', 'diyModel'];
  function renderPf() {
    if (!pf) return;
    const k = text => mk('p', 'lab-pf-k', text), few = sel => [...sel.options].filter(o => o.value !== '').length <= 6;
    pfDyn.who.replaceChildren(pfAffiliation('nationality', '国籍'), pfAffiliation('club', '俱乐部'));
    pfDyn.model.replaceChildren(pfModel(), ...(get('facePackBox') ? [get('facePackBox')] : []));   // face-pack picker travels with the model row
    pfDyn.body.replaceChildren(k('惯用脚'), pfChips(get('profile-foot'), o => o.textContent.split(' ')[0]),
      k('逆足精度（2–4）'), pfChips(get('profile-weakAccuracy'), plusOne), k('逆足使用频率（2–4）'), pfChips(get('profile-weakUsage'), plusOne));
    pfDyn.pos.replaceChildren(k('球员星级（2–5）'), pfChips(get('editor-stars'), o => (o.disabled ? '旧版值 ' + o.value : plusOne(o) + ' 星')), k('主位置'), pfChips(get('editor-position'), null, 'grid'));
    const sleeve = get('editor-sleeve');
    pfDyn.look.replaceChildren(few(sleeve) ? k('袖长') : mk('span'), ...(few(sleeve) ? [pfChips(sleeve)] : [pfPickRow(sleeve, '袖长')]),
      pfPickRow(get('editor-boots_id'), '球鞋型号'), pfPickRow(get('editor-celebration'), '纪念庆祝'), pfPickRow(get('editor-motion_profile'), '固定动作组合'));
    const bad = ['profile-loadStatus', 'editor-catalog-status'].map(id => get(id)?.textContent || '').filter(s => /失败|错误/.test(s));
    pfDyn.note.textContent = bad.join('；'); pfDyn.note.hidden = !bad.length;
  }
  function ensurePlayerForm() {
    if (pf) return true;
    if (PF_NEEDED.some(id => !get(id))) return false;
    const panel = get('cardPlayerPanel'), basic = get('diyName').closest('.diy-setting-card');
    if (!basic) return false;
    // Rarely changed groups start folded so the form is not one long scroll; the controls inside are unchanged.
    const sec = (title, open, ...kids) => { const s = mk('details', 'lab-pf-sec'); s.open = open; s.append(mk('summary', '', title), ...kids); return s; };
    pfDyn = {who: mk('div'), model: mk('div'), body: mk('div'), pos: mk('div'), look: mk('div'), note: mk('p', 'lab-pf-hint warn')};
    const portrait = get('diyModelPortrait')?.closest('.diy-model-portrait');
    pf = mk('div', 'lab-pf'); pf.id = 'labPlayerForm';
    pf.append(basic, sec('归属与模型', true, pfDyn.who, ...(portrait ? [portrait] : []), pfDyn.model), sec('身体与脚', false, pfDyn.body),
      sec('星级与位置', true, pfDyn.pos, get('editor-pitch'), mk('p', 'lab-pf-hint', '点按球场位置切换适性：不熟练 → 部分熟练 → 完全熟练；主位置固定为完全熟练。')),
      sec('个性化', false, pfDyn.look, get('editor-boots_color').closest('label'), get('editor-color-label').parentElement), pfDyn.note);
    panel.append(pf);
    const watch = new MutationObserver(schedulePf);
    for (const id of ['diyProfileSection', 'diyPositionSection', 'diyModelSection', 'diyPersonalizationSection'])
      if (get(id)) watch.observe(get(id), {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'hidden']});
    if (portrait) watch.observe(portrait, {childList: true, subtree: true, characterData: true});
    renderPf(); return true;
  }

  // Overview strip: always visible at the top of all three player tabs.
  function paintOverview() {
    if (!overview || !hasState()) return;
    const nums = [...document.querySelectorAll('#diyAbilities input[type=number]')].map(i => Number(i.value)).filter(Number.isFinite);
    const avg = nums.length ? Math.round(nums.reduce((a, b) => a + b, 0) / nums.length) : 0;
    const d = state.players[player].diy || {}, p = d.profile || {}, s = d.editorSettings || {}, pe = s.personalization || {};
    const custom = Object.keys(p).length + (s.stars !== undefined) + (s.position !== undefined) + Object.keys(pe).length;
    overview.querySelector('.n').textContent = get('diyName').value.trim() || '未命名球员';
    const chips = overview.querySelector('.chips'); chips.replaceChildren();
    for (const [k, v] of [['等级', `${get('diyLevel').value || 1} / ${get('diyMaxLevel').value || ''}`], ['能力均值', String(avg)], ['技能', get('profile-skillCount')?.textContent || '沿用模型'],
      ['增能', get('diyBoosterSummary')?.textContent || '未启用'], ['已自定义', custom + ' 项']]) {
      const c = mk('span', 'c'); c.append(mk('small', '', k), mk('b', '', v)); chips.append(c);
    }
  }
  function ensureOverview() {
    if (overview) return;
    const panel = get('cardPlayerPanel');
    // Sections are always open in the lab, so the "open one, close the others" accordion is switched off.
    panel.addEventListener('toggle', e => e.stopPropagation(), true);
    overview = mk('div', 'lab-ov'); overview.id = 'labPlayerOverview'; overview.append(mk('b', 'n'), mk('div', 'chips'));
    panel.prepend(overview);
    const status = get('diyPlayerStatus'); if (status) overview.after(status);
    // Bubble phase on purpose: the slider's own handler copies its value into the number box first, then we read it.
    panel.addEventListener('input', () => { paintOverview(); paintGroupTabs(); });
    panel.addEventListener('change', schedulePf, true);
    // The strip is 90px of a ~300px panel: once the panel scrolls it keeps only the name row.
    const mount = get('labPanelMount');
    mount.addEventListener('scroll', () => overview.classList.toggle('slim', mount.scrollTop > 24), {passive: true});
    panel.addEventListener('click', schedulePf, true);
    paintOverview();
  }

  // Abilities: one group at a time instead of 26 rows in a row.
  const bandOf = v => (v >= 100 ? 4 : v >= 90 ? 3 : v >= 80 ? 2 : v >= 70 ? 1 : 0);
  function paintGroupTabs() {
    for (const i of document.querySelectorAll('#diyAbilities input[type=number]')) { const l = i.closest('label'); if (l) l.dataset.band = String(bandOf(Number(i.value))); }
    if (!abilityTabs) return;
    const groups = [...document.querySelectorAll('#diyAbilities .diy-ability-group')];
    [...abilityTabs.children].forEach((b, i) => {
      const nums = [...groups[i].querySelectorAll('input[type=number]')].map(x => Number(x.value)).filter(Number.isFinite);
      b.replaceChildren(mk('span', '', groups[i].querySelector('h4')?.textContent || ''), mk('small', '', nums.length ? String(Math.round(nums.reduce((a, c) => a + c, 0) / nums.length)) : ''));
    });
  }
  function ensureAbilityTabs() {
    if (abilityTabs) { paintGroupTabs(); return; }
    const groups = [...document.querySelectorAll('#diyAbilities .diy-ability-group')];
    if (groups.length < 2) return;
    abilityTabs = mk('div', 'lab-seg'); abilityTabs.id = 'labAbilityTabs';
    const show = n => { groups.forEach((g, k) => { g.hidden = k !== n; }); [...abilityTabs.children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === n))); };
    groups.forEach((g, k) => { const b = mk('button', 'lab-seg-b'); b.type = 'button'; b.onclick = () => show(k); abilityTabs.append(b); });
    get('diyAbilities').before(abilityTabs);
    for (const p of get('diyAbilitySection').querySelectorAll(':scope > p.hint')) { const d = mk('details', 'lab-note'); d.append(mk('summary', '', '说明')); p.replaceWith(d); d.append(p); }
    show(0); paintGroupTabs();
  }

  // Skills: what is selected comes first, the search/grid below only adds or removes.
  function removeSkill(id) {
    const q = get('profile-skillQuery'); if (q.value) { q.value = ''; q.dispatchEvent(new Event('input')); }
    get('profile-skills').querySelector('input[value="' + id + '"]')?.click();
  }
  function paintSkills() {
    if (!skillStrip || !hasState()) return;
    const prof = state.players[player].diy?.profile, ids = prof && Array.isArray(prof.skills) ? prof.skills : null;
    skillStrip.replaceChildren();
    if (ids === null) { skillStrip.append(mk('p', 'lab-sk-empty', '沿用所选模型自带的技能。需要自选时，在下方勾选。')); return; }
    if (!ids.length) { skillStrip.append(mk('p', 'lab-sk-empty', '已清空：不带可编辑技能。')); return; }
    const box = mk('div', 'lab-sk-chips');
    for (const id of ids) {
      const label = skillCatalog?.find(s => s.id === id)?.label || '技能 ' + id;
      const b = mk('button', 'lab-sk-chip', label + '  ×'); b.type = 'button'; b.setAttribute('aria-label', '移除 ' + label); b.onclick = () => removeSkill(id);
      box.append(b);
    }
    skillStrip.append(box);
  }
  function ensureSkillsView() {
    const sec = get('diySkillSection'); if (!sec) return;
    if (!skillStrip) {
      skillStrip = mk('div', 'lab-sk'); skillStrip.id = 'labSkillStrip'; sec.querySelector('summary').after(skillStrip);
      for (const p of sec.querySelectorAll(':scope > p.hint')) { const d = mk('details', 'lab-note'); d.append(mk('summary', '', '说明')); p.replaceWith(d); d.append(p); }
      request('/profile-catalog.json').then(c => { skillCatalog = c.skills; paintSkills(); }).catch(() => {});
    }
    paintSkills();
  }

  function configurePlayer(key) {
    const panel = get('cardPlayerPanel');
    ensureOverview();
    const flat = key === 'basics' && ensurePlayerForm();
    if (key === 'abilities') ensureAbilityTabs();
    if (key === 'skills') ensureSkillsView();
    const selectors = key === 'basics'
      ? (flat ? '#labPlayerForm' : '#diyName,#diyProfileSection,#diyPositionSection,#diyModelSection,#diyModelSearch,#diyModelQuery,#diyPersonalizationSection')
      : key === 'abilities' ? '#diyAbilitySection' : '#diySkillSection,#diyBoosterSection';
    for (const child of panel.children) {
      const visible = child.matches(selectors) || Boolean(child.querySelector(selectors)) || child.id === 'diyPlayerStatus' || child.id === 'labPlayerOverview';
      child.classList.toggle('lab-player-hidden', !visible);
    }
    panel.dataset.labPlayer = key;
    for (const id of key === 'abilities' ? ['diyAbilitySection'] : key === 'skills' ? ['diySkillSection', 'diyBoosterSection'] : [])
      get(id).open = true;
    schedulePf();
  }
  function showImagePart(next) {
    returnPanels();
    imagePart = next;
    const part = next === 'layers' ? get('artTools')
      : next === 'compose' ? document.querySelector('main .controls') : get('cardArtworkPanel');
    if (!part) throw Error('图片工具尚未就绪');
    park(part);
    get('labPanelMount').dataset.imagePart = next;
    for (const b of get('labSubnav').children) b.setAttribute('aria-pressed', String(b.dataset.imagePart === next));
    window.dispatchEvent(new Event('resize'));
  }
  function imageNavigation() {
    get('labSubnav').replaceChildren();
    for (const [key, label] of [['import', '导入图片'], ['compose', '构图调整'], ['layers', '图层操作']]) {
      const b = document.createElement('button');
      b.dataset.imagePart = key;
      b.textContent = label;
      b.onclick = () => showImagePart(key);
      get('labSubnav').append(b);
    }
    get('labSubnav').hidden = false;
    showImagePart(imagePart);
  }
  function renderDock() {
    const dock = get('labDock');
    dock.replaceChildren();
    get('labEditor').dataset.toolMode = toolMode;
    for (const [key, label, icon] of toolMode === 'player' ? playerTools : artworkTools) {
      const b = document.createElement('button');
      b.dataset.tool = key;
      b.setAttribute('aria-pressed', String(currentTool === key));
      const mark = document.createElement('span');
      mark.textContent = icon;
      const title = document.createElement('small');
      title.textContent = label;
      b.append(mark, title);
      b.onclick = () => openTool(key);
      dock.append(b);
    }
    const master = document.createElement('button');
    master.id = 'labModeSwitch';
    master.className = 'lab-mode-switch';
    master.setAttribute('aria-pressed', String(toolMode === 'player'));
    master.setAttribute('aria-label', toolMode === 'player' ? '返回图片与背景工具' : '切换到球员工具');
    master.innerHTML = '<span>' + (toolMode === 'player' ? '▧' : '♙') + '</span><small>' +
      (toolMode === 'player' ? '返回制图' : '球员') + '</small>';
    master.onclick = () => {
      closeSheet();
      toolMode = toolMode === 'player' ? 'artwork' : 'player';
      renderDock();
      openTool(toolMode === 'player' ? 'basics' : lastArtworkTool);
    };
    dock.append(master);
  }
  function openTool(key) {
    if (currentTool === key) { closeSheet(); return; }
    closeSheet();
    const item = (toolMode === 'player' ? playerTools : artworkTools).find(t => t[0] === key);
    if (!item) return;
    const part = get(item[4]);
    if (!part) { toast('工具尚未就绪，请重试'); return; }
    window.cardChooseTool(toolMode === 'player' ? 'player' : key === 'background' ? 'background' : 'canvas');
    if (toolMode === 'player') configurePlayer(key);
    else lastArtworkTool = key;
    if (key === 'images') imageNavigation();
    else {
      park(part);
      if (key === 'background') park(get('suitePicker'));
      delete get('labPanelMount').dataset.imagePart;
    }
    if (key === 'materials') {
      // Keep the existing action outside the scrolling material list.
      park(get('materialAdd'));
      get('labSheetClose').before(get('materialAdd'));
      part.open = true;
      part.dispatchEvent(new Event('toggle'));
    }
    currentTool = key;
    get('labSheetTitle').textContent = item[3];
    get('labSheet').hidden = false;
    get('labEditor').classList.add('lab-sheet-open');
    get('labPanelMount').scrollTop = 0;   // a new tab starts at its top, not wherever the last one was scrolled
    overview?.classList.remove('slim');
    get('labDock').querySelector('[data-tool="' + key + '"]').setAttribute('aria-pressed', 'true');
    window.dispatchEvent(new Event('resize'));
  }
  renderDock();
  function openWork(key) {
    if (!state.players[key] || library().trash[key] || window.DiyRemoved?.has(state.players[key].diy?.uuid)) return;
    player = key;
    scene = 'detail';
    selected = 0;
    get('player').value = key;
    sync();
    toolMode = 'artwork';
    renderDock();
    route('editor');
    closeSheet();
  }
  let renderEpoch = 0;
  let thumbnailObserver=null,thumbnailTail=Promise.resolve();
  function cancelThumbnails(){
    renderEpoch++;
    thumbnailObserver?.disconnect();thumbnailObserver=null;
  }
  function queueThumbnail(element,job,epoch){
    const run=()=>{
      thumbnailTail=thumbnailTail.catch(()=>{}).then(async()=>{
        if(epoch!==renderEpoch||page!=='home'||!element.isConnected)return;
        try{await job();}catch(_){element.classList.add('lab-preview-unavailable');}
      });
    };
    if(!('IntersectionObserver' in window))return run();
    if(!thumbnailObserver)thumbnailObserver=new IntersectionObserver(entries=>{
      for(const entry of entries){
        entry.target._thumbnailVisible=entry.isIntersecting;
        if(entry.isIntersecting)entry.target._loadThumbnail?.();
        else entry.target.querySelector('img')?.removeAttribute('src');
      }
    },{rootMargin:'120px'});
    let pending=false;
    element._loadThumbnail=()=>{
      if(pending||element.querySelector('img')?.hasAttribute('src'))return;
      pending=true;
      thumbnailTail=thumbnailTail.catch(()=>{}).then(async()=>{
        try{if(element._thumbnailVisible&&epoch===renderEpoch&&page==='home'&&element.isConnected)await job();}
        catch(_){element.classList.add('lab-preview-unavailable');}
        finally{pending=false;}
      });
    };
    thumbnailObserver.observe(element);
  }
  async function paintHomeThumbnail(key,image,element,epoch){
    const sources=state.players[key].detail.filter(l=>l.visible).map(l=>l.asset);
    const release=window.DiyMedia?.lease(sources);
    try{
      for(const layer of state.players[key].detail)if(layer.visible)await readyImage(layer.asset);
      if(epoch!==renderEpoch||page!=='home'||!element.isConnected||element._thumbnailVisible===false)return;
      const thumb=document.createElement('canvas');thumb.width=256;thumb.height=360;
      const paint=thumb.getContext('2d');drawScene(paint,key,'detail');
      paint.globalCompositeOperation='destination-over';paint.save();
      paint.scale(thumb.width/512,thumb.height/canvasHeight(key,'detail'));
      window.CardSuites?.drawBase(paint,key,'detail');paint.restore();
      paint.globalCompositeOperation='source-over';paint.save();
      paint.scale(thumb.width/512,thumb.height/canvasHeight(key,'detail'));
      window.CardSuites?.drawFrame(paint,key,'detail');paint.restore();
      image.src=thumb.toDataURL();image.hidden=false;thumb.width=thumb.height=1;
    }catch(_){element.classList.add('lab-preview-unavailable');image.hidden=true;}
    finally{release?.();}
  }
  get('labLibraryPrev').onclick=()=>{libraryPage--;renderHome().then(()=>get('labWorks').scrollIntoView({block:'start'})).catch(e=>toast(e.message));};
  get('labLibraryNext').onclick=()=>{libraryPage++;renderHome().then(()=>get('labWorks').scrollIntoView({block:'start'})).catch(e=>toast(e.message));};
  async function renderHome() {
    if (!state) return;
    cancelThumbnails();
    const epoch = ++renderEpoch, q = get('labSearch').value.trim().toLowerCase(), meta = library();
    const keys = Object.keys(state.players).filter(k => !window.DiyRemoved?.has(state.players[k].diy?.uuid) && Boolean(meta.trash[k]) === trash && name(k).toLowerCase().includes(q));
    document.documentElement.dataset.diyManaging=String(managing);
    get('labManage').textContent=managing?'完成':'删除';get('labManage').setAttribute('aria-label',managing?'完成':'删除作品');get('labManage').dataset.on=managing?'1':'0';get('labRemoveSelected').hidden=!managing;get('labRemoveSelected').textContent='删除所选（'+selectedWorks.size+'）';get('labRemoveSelected').disabled=removing||!selectedWorks.size;
    const authored=new Set(Object.values(state.players).map(p=>p.diy?.uuid));
    const archived=registryRecords.filter(c=>!authored.has(c.uuid)&&!window.DiyRemoved?.has(c.uuid)&&Boolean(c.trashed)===trash&&(c.name||'').toLowerCase().includes(q));
    const filter=String(trash)+':'+q;
    if(filter!==libraryFilter){libraryPage=0;libraryFilter=filter;}
    const items=[...archived.map(record=>({record})),...keys.map(key=>({key}))];
    const pageCount=Math.max(1,Math.ceil(items.length/LIBRARY_PAGE_SIZE));
    libraryPage=Math.max(0,Math.min(libraryPage,pageCount-1));
    const start=libraryPage*LIBRARY_PAGE_SIZE,visible=items.slice(start,start+LIBRARY_PAGE_SIZE);
    get('labLibraryPages').hidden=pageCount===1;
    get('labLibraryPrev').disabled=removing||libraryPage===0;
    get('labLibraryNext').disabled=removing||libraryPage===pageCount-1;
    get('labLibraryPage').textContent=(libraryPage+1)+' / '+pageCount+' · '+(items.length?start+1:0)+'–'+Math.min(start+LIBRARY_PAGE_SIZE,items.length)+' / '+items.length;
    get('labWorks').replaceChildren();
    get('labLibraryTitle').textContent = trash ? '回收站' : '我的作品';
    get('labTrash').textContent = trash ? '返回作品' : '回收站'; get('labTrash').dataset.on = trash ? '1' : '0';
    get('labNew').hidden = trash;
    get('labImport').hidden = trash;
    get('labHomeNote').textContent = keys.length+archived.length ? '点击卡面继续编辑' : trash ? '回收站为空' : q ? '没有匹配的作品' : '从制作新卡开始你的第一张作品';
    get('labCount').textContent = keys.length+archived.length ? String(keys.length+archived.length) : '';
    for(const record of visible.filter(item=>item.record).map(item=>item.record)){
      const card=document.createElement('article');card.className='lab-work';card.dataset.registryUuid=record.uuid;
      const title=document.createElement('strong');title.textContent=(record.name||'已生成作品')+' · '+record.cardId;
      const hint=document.createElement('small');hint.textContent='生成登记保留；编辑工程缺失，可导入原工程备份恢复编辑';
      const action=document.createElement('button');action.textContent=trash?'恢复作品':'移入回收站';
      action.onclick=async()=>{action.disabled=true;try{
        await request(trash?'/api/generation/restore':'/api/generation/delete',{uuid:record.uuid});
        record.trashed=!trash;await renderHome();toast('已更新作品登记；原卡号和素材保留');
      }catch(error){toast('操作未确认：'+error.message+'；请刷新记录核对');action.disabled=false;}};
      card.append(title,hint,action);
      if(managing){
        const remove=document.createElement('button');remove.textContent='永久删除作品及游戏球员';
        remove.onclick=async()=>{
          if(!confirm('永久删除 '+(record.name||record.cardId)+' 及其游戏球员？阵容对应位置会清空，锁定球员须先解锁；不可恢复，不返还GP。'))return;
          remove.disabled=true;
          try{await persist();const result=await request('/api/generation/remove-owned',{uuids:[record.uuid]});
            for(const id of result.removedUuids)window.DiyRemoved.add(id);
            await renderHome();toast(result.message);
          }catch(error){
            try{const result=await request('/api/generation/removed');for(const id of result.removedUuids||[])window.DiyRemoved.add(id);await renderHome();}catch(ignore){}
            toast(error.message);remove.disabled=false;
          }
        };card.append(remove);
      }
      get('labWorks').append(card);
    }
    get('labRecentRow').replaceChildren();
    get('labRecent').hidden = trash || q !== '' || keys.length < 2;
    if(!get('labRecent').hidden)for(const key of keys.slice(-6).reverse()){
      const chip=document.createElement('button');chip.dataset.work=key;chip.className='lab-recent-card';
      chip.setAttribute('aria-label','继续编辑 '+name(key));
      const image=document.createElement('img');image.alt='';
      const title=document.createElement('span');title.textContent=name(key);
      chip.append(image,title);chip.onclick=()=>openWork(key);get('labRecentRow').append(chip);
      queueThumbnail(chip,()=>paintHomeThumbnail(key,image,chip,epoch),epoch);
    }
    for (const key of visible.filter(item=>item.key).map(item=>item.key)) {
      const card = document.createElement('article');
      card.className = 'lab-work';
      card.dataset.work = key;
      card.dataset.state = trash ? 'trash' : 'live';
      const edit = document.createElement('button');
      edit.className = 'lab-work-edit';
      edit.disabled = trash;
      edit.setAttribute('aria-label', '编辑 ' + name(key));
      const preview = document.createElement('div');
      preview.className = 'lab-work-preview';
      const image = document.createElement('img');
      image.alt = name(key);
      preview.append(image);
      const badge = document.createElement('span');
      badge.className = 'lab-work-badge';
      badge.textContent = trash ? '已移入回收站' : '草稿';
      preview.append(badge);
      const title = document.createElement('strong');
      title.textContent = name(key);
      const hint = document.createElement('small');
      hint.textContent = trash ? '身份与素材保留' : '详细卡面 · 点击编辑';
      edit.append(preview, title, hint);
      edit.onclick = () => openWork(key);
      const action = document.createElement('button');
      action.className = 'lab-work-action';
      action.dataset.kind = trash ? 'restore' : 'trash';
      action.setAttribute('aria-label', (trash ? '恢复 ' : '删除 ') + name(key));
      action.textContent = trash ? '恢复作品' : '删除';
      action.onclick = () => {
        if (trash) restore(key);
        else {
          deleting = [key];
          get('labDeleteName').textContent = name(key);
          get('labDelete').showModal();
        }
      };
      if(managing){
        const label=document.createElement('label'),check=document.createElement('input');
        check.type='checkbox';check.className='lab-remove-select';check.checked=selectedWorks.has(key);
        check.disabled=removing||!state.players[key].diy?.uuid;
        check.setAttribute('aria-label','选择删除 '+name(key));
        check.onchange=()=>{if(check.checked)selectedWorks.add(key);else selectedWorks.delete(key);get('labRemoveSelected').textContent='删除所选（'+selectedWorks.size+'）';get('labRemoveSelected').disabled=!selectedWorks.size;};
        label.className='lab-remove-label';label.append(check,document.createTextNode('选择删除'));card.append(label);edit.disabled=true;action.hidden=true;
      }
      card.append(edit, action);
      get('labWorks').append(card);
      queueThumbnail(card,()=>paintHomeThumbnail(key,image,card,epoch),epoch);
    }
  }
  get('labManage').onclick=()=>{if(removing)return;managing=!managing;selectedWorks.clear();renderHome().catch(e=>toast(e.message));};
  // Both the card's trash button and the batch "删除所选" go through the in-page dialog (WebView confirm() is not wired).
  get('labRemoveSelected').onclick=()=>{
    if(removing||!selectedWorks.size)return;
    deleting=[...selectedWorks];
    get('labDeleteName').textContent=deleting.length+' 个作品：'+deleting.map(name).join('、');
    get('labDelete').showModal();
  };
  async function removeOwnedWorks(keys){
    if(removing||!keys.length)return;
    const uuids=keys.map(k=>state.players[k]?.diy?.uuid);
    removing=true;get('labRemoveSelected').disabled=true;
    try{
      await persist();
      const result=await request('/api/generation/remove-owned',{uuids});
      for(const id of result.removedUuids)window.DiyRemoved.add(id);
      selectedWorks.clear();history=[];future=[];managing=false;
      window.DiyMedia?.clear();await renderHome();toast(result.message);
    }catch(e){
      // A lost response does not imply rollback. Reconcile committed tombstones
      // before allowing a retry; never recreate a deleted player from UI state.
      try{const current=await request('/api/generation/removed');for(const id of current.removedUuids)window.DiyRemoved.add(id);await renderHome();}catch(ignore){}
      toast(e.message);
    }finally{removing=false;get('labRemoveSelected').disabled=!selectedWorks.size;}
  }
  async function restore(key) {
    const original = library().trash[key];
    if (!original) return;
    try {
      await registryVisibility(key,false);
      delete library().trash[key];
      changed();
      await persist();
      await renderHome();
      toast('已恢复作品，原身份与素材保持');
    } catch (e) {
      const record=recordFor(key);
      if(record&&!record.trashed)delete library().trash[key];else library().trash[key]=original;
      changed();await renderHome();
      toast('工程保存未确认，请重试保存；作品登记已保留：'+e.message);
    }
  }
  get('labDeleteConfirm').onclick = async () => {
    const keys = (Array.isArray(deleting) ? deleting : []).filter(k => state.players[k]), button = get('labDeleteConfirm');
    if (!keys.length || button.disabled) return;
    button.disabled = true;
    try {
      // Works that were generated into the game (have a uuid) are removed for real; a draft that never reached the
      // game has nothing to remove there and is simply hidden from the library.
      const owned = keys.filter(k => state.players[k].diy?.uuid), local = keys.filter(k => !state.players[k].diy?.uuid);
      for (const key of local) { await registryVisibility(key, true); library().trash[key] = {at: new Date().toISOString()}; }
      if (local.length) { changed(); await persist(); }
      get('labDelete').close(); deleting = [];
      if (owned.length) await removeOwnedWorks(owned); else { await renderHome(); toast('已删除'); }
    } catch (e) {
      for (const key of keys) { const record = recordFor(key); if (!record?.trashed) delete library().trash[key]; }
      changed(); await renderHome();
      toast('操作未全部确认，请刷新记录后重试：' + e.message);
    } finally { button.disabled = false; }
  };
  get('labDeleteCancel').onclick = () => get('labDelete').close();
  async function goHome() {
    try { await persist(); trash = false; route('home'); await renderHome(); }
    catch (e) { toast(e.message); }
  }
  get('labBack').onclick = goHome;
  get('labTrash').onclick = () => { if(removing)return;selectedWorks.clear();trash = !trash; renderHome().catch(e => toast(e.message)); };
  get('labSearch').oninput=()=>{cancelAnimationFrame(homeSearchFrame);homeSearchFrame=requestAnimationFrame(()=>renderHome().catch(e=>toast(e.message)));};
  get('labNew').onclick = () => {
    const before = new Set(Object.keys(state.players)), d = get('diyCreatePlayerDialog');
    get('diyCreatePlayer').click();
    d.addEventListener('close', () => {
      const created = Object.keys(state.players).find(k => !before.has(k));
      if (created) openWork(created);
      renderHome().catch(e => toast(e.message));
    }, {once: true});
  };
  get('labImport').onclick = () => get('importProject').click();
  get('labSheetClose').onclick = closeSheet;
  get('labSheetTall').onclick = () => {
    const tall = get('labEditor').classList.toggle('lab-sheet-tall');
    get('labSheetTall').setAttribute('aria-pressed', String(tall));
    get('labSheetTall').setAttribute('aria-label', tall ? '收起面板' : '展开面板');
    window.dispatchEvent(new Event('resize'));
  };
  get('labUndo').onclick = () => get('undo').click();
  get('labSaveMenu').onclick = () => get('labActions').showModal();
  get('labActionsClose').onclick = () => get('labActions').close();
  get('labSave').onclick = async () => {
    try { await persist(); get('labActions').close(); toast('作品已保存到本机'); }
    catch (e) { toast(e.message); }
  };
  get('labExportPng').onclick = () => { get('labActions').close(); get('export').click(); };
  get('labExportCard').onclick = () => { get('labActions').close(); get('saveProject').click(); };
  get('labShareMore').onclick = () => {
    get('labActions').close();
    closeSheet();
    park(get('cardSharePanel'));
    get('labSheetTitle').textContent = '工程备份与分享';
    get('labSheet').hidden = false;
    get('labEditor').classList.add('lab-sheet-open');
    window.dispatchEvent(new Event('resize'));
  };
  function openGeneration() {
    get('labActions').close(); closeSheet(); route('status');
    get('diyGeneration').classList.remove('lab-player-hidden');
    park(get('diyGeneration')); get('labStatusList').append(get('diyGeneration'));
    get('diyGenerationRefresh').click();
  }
  get('labStatusOpen').onclick = openGeneration;
  get('labGenerate').onclick = openGeneration;
  get('diyImportShortcut').onclick = openGeneration;
  get('labStatusBack').onclick = goHome;
  // Face library page: list / import / remove device face packs (same host APIs as the model-panel picker).
  // Choosing a pack for a card stays in the DIY model panel, which lists exactly this library.
  const deepFaces = new URLSearchParams(location.search).get('page') === 'faces';
  let facePacks = [], faceStorage = null, faceBusy = false, faceArmed = null, faceArmTimer;
  const faceStatus = text => { get('labFaceStatus').textContent = text || ''; };
  function faceBase64(buffer) { let out = ''; const bytes = new Uint8Array(buffer); for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(out); }
  function renderFaces() {
    const list = get('labFaceList'); list.replaceChildren();
    get('labFaceSpace').textContent = faceStorage ? faceStorage.count + ' / ' + faceStorage.maxPacks : '';
    if (!facePacks.length) { const empty = document.createElement('p'); empty.className = 'lab-face-empty'; empty.textContent = faceLoaded ? '还没有脸模' : '正在读取脸模库…'; list.append(empty); return; }
    for (const pack of facePacks) {
      // Three-column grid: preview picture on top, name underneath, a small corner button to remove.
      const card = document.createElement('article'); card.className = 'lab-fc';
      const pic = document.createElement('div'); pic.className = 'lab-fc-pic';
      const letter = document.createElement('span'); letter.textContent = String(pack.name || '?').trim().slice(0, 1).toUpperCase(); pic.append(letter);
      loadFaceThumb(pack).then(url => { if (url && pic.isConnected) { const img = document.createElement('img'); img.alt = ''; img.src = url; letter.replaceWith(img); } });
      if (pack.inUse) { const badge = document.createElement('em'); badge.className = 'lab-fc-use'; badge.textContent = '使用中'; pic.append(badge); }
      const name = document.createElement('strong'); name.textContent = pack.name;
      const del = document.createElement('button'); del.className = 'lab-fc-del'; del.type = 'button';
      del.textContent = faceArmed === pack.key ? '确认' : '✕'; del.classList.toggle('armed', faceArmed === pack.key);
      del.disabled = faceBusy || !!pack.inUse; del.hidden = !!pack.inUse;
      del.setAttribute('aria-label', '删除脸模 ' + pack.name);
      del.onclick = () => removeFace(pack);
      card.append(pic, name, del); list.append(card);
    }
  }
  // Preview pictures: captured on this phone when a .glb was imported (localStorage), else the preview shipped inside an .efp.
  const faceThumbMem = new Map();
  function faceThumbKey(pack) { return 'diyFaceThumb:' + pack.key + ':' + String(pack.manifestHash).slice(0, 16); }
  async function loadFaceThumb(pack) {
    const id = faceThumbKey(pack);
    if (faceThumbMem.has(id)) return faceThumbMem.get(id);
    let url = '';
    try { url = localStorage.getItem(id) || ''; } catch (e) { url = ''; }
    if (!url) {
      try {
        const r = await request('/api/generation/face-preview', {key: pack.key});
        if (r && r.pngBase64) { url = 'data:image/png;base64,' + r.pngBase64; try { localStorage.setItem(id, url); } catch (e) { /* storage full: keep in memory only */ } }
      } catch (e) { url = ''; }
    }
    faceThumbMem.set(id, url);
    return url;
  }
  // E384: the first read often queues behind the editor's other start-up requests (one worker, 16 slots) or is
  // rejected while they run; it used to fall through to "还没有脸模" until an import reloaded the list. Show loading,
  // keep what was already listed, and retry a few times before reporting the error.
  let faceLoaded = false, faceRetry = null;
  async function loadFaces(attempt = 0) {
    clearTimeout(faceRetry);
    if (!faceLoaded) { faceStatus('正在读取脸模库…'); renderFaces(); }
    try { const r = await request('/api/generation/face-list', {}); facePacks = Array.isArray(r.packs) ? r.packs : []; faceStorage = r.storage || null; faceLoaded = true; faceStatus(''); }
    catch (e) {
      if (attempt < 4) { faceStatus('脸模库读取中，稍后自动重试…'); faceRetry = setTimeout(() => loadFaces(attempt + 1), 1500 * (attempt + 1)); return; }
      if (!faceLoaded) { facePacks = []; faceStorage = null; }
      faceStatus('脸模库仅手机端可用，或暂时读取失败：' + e.message);
    }
    renderFaces();
  }
  async function importFace(file) {
    if (!file) return;
    if (file.size > 64 * 1024 * 1024) { faceStatus('脸模文件过大（上限64MB）'); return; }
    faceBusy = true; faceStatus('正在导入并校验…'); renderFaces();
    try { const r = await request('/api/generation/face-import', {dataBase64: faceBase64(await file.arrayBuffer())}); await loadFaces(); faceStatus((r.reused ? '已在脸模库：' : '已导入：') + r.name); }
    catch (e) { faceStatus('导入失败：' + e.message); }
    finally { faceBusy = false; renderFaces(); }
  }
  async function removeFace(pack) {
    // WebView confirm() is not wired in this panel, so deletion is a deliberate second tap.
    if (faceArmed !== pack.key) { faceArmed = pack.key; clearTimeout(faceArmTimer); faceArmTimer = setTimeout(() => { faceArmed = null; renderFaces(); }, 3000); renderFaces(); return; }
    faceArmed = null; clearTimeout(faceArmTimer); faceBusy = true; renderFaces();
    try { await request('/api/generation/face-remove', {key: pack.key}); try { localStorage.removeItem(faceThumbKey(pack)); } catch (e) { /* nothing to clear */ } faceThumbMem.delete(faceThumbKey(pack)); if (window.DiyFacePack?.get()?.key === pack.key) window.DiyFacePack.set(null); await loadFaces(); faceStatus('已删除'); }
    catch (e) { faceStatus('删除失败：' + e.message); }
    finally { faceBusy = false; renderFaces(); }
  }
  function showFaces() { route('faces'); loadFaces(); }
  // The import page (face-import-page.js) previews a .glb in 3D before importing; the plain file picker stays as the fallback.
  get('labFaceImport').onclick = () => { if (window.FaceImportPage) window.FaceImportPage.open(); else get('labFaceFile').click(); };
  window.addEventListener('diy-faces-changed', () => loadFaces());
  get('labFaceFile').onchange = () => { importFace(get('labFaceFile').files[0]); get('labFaceFile').value = ''; };
  get('labFacesBack').onclick = () => { if (deepFaces) window.AndroidCardDesigner?.closePanel(); else goHome(); };
  if (deepFaces) {
    // Opened straight from the launcher tile: show the library at once, never flash the works home.
    page = 'faces'; document.documentElement.dataset.diyPage = 'faces'; get('labHome').hidden = true; get('labFaces').hidden = false; loadFaces();
  }
  // Coach workshop (minimal): list / create / trash coaches and apply them with the next resource generation.
  const deepCoach = new URLSearchParams(location.search).get('page') === 'coach';
  const COACH_LABELS = {possession: '控球游戏', short_counter: '快速反击', long_counter: '长传反击', side_attack: '外侧进攻', long_ball: '长传战术', overload: '超载'};
  let coaches = [], coachInfo = null, coachBusy = false, coachPortrait = '', coachArmed = null, coachArmTimer;
  const coachStatus = text => { get('labCoachStatus').textContent = text || ''; };
  function renderCoaches() {
    const list = get('labCoachList'); list.replaceChildren();
    const live = coaches.filter(c => !c.trashed);
    get('labCoachCount').textContent = live.length ? String(live.length) : '';
    if (!live.length) { const empty = document.createElement('p'); empty.className = 'lab-face-empty'; empty.textContent = '还没有教练'; list.append(empty); return; }
    for (const c of live) {
      const card = document.createElement('article'); card.className = 'lab-face';
      const avatar = document.createElement('div'); avatar.className = 'lab-face-avatar lab-coach-avatar';
      if (c.thumb) { avatar.style.backgroundImage = 'url(' + c.thumb + ')'; avatar.classList.add('has-thumb'); } else avatar.textContent = String(c.name || '?').trim().slice(0, 1).toUpperCase();
      const text = document.createElement('div'); text.className = 'lab-face-text';
      const title = document.createElement('strong'); title.textContent = c.name;
      const meta = document.createElement('small');
      meta.textContent = c.age ? '年龄 ' + c.age + (c.best ? ' · ' + (COACH_LABELS[c.best.key] || c.best.key) + ' ' + c.best.value : '') : String(c.coachId);
      text.append(title, meta);
      const del = document.createElement('button'); del.className = 'lab-face-del'; del.type = 'button'; del.disabled = coachBusy;
      del.textContent = coachArmed === c.uuid ? '确认删除' : '删除';
      del.setAttribute('aria-label', '删除教练 ' + c.name);
      del.onclick = async () => {
        // Deliberate second tap (WebView confirm() is not wired in this panel).
        if (coachArmed !== c.uuid) { coachArmed = c.uuid; clearTimeout(coachArmTimer); coachArmTimer = setTimeout(() => { coachArmed = null; renderCoaches(); }, 3000); renderCoaches(); return; }
        coachArmed = null; clearTimeout(coachArmTimer); coachBusy = true; renderCoaches();
        try { await request('/api/generation/coach-trash', {uuid: c.uuid, trashed: true}); await loadCoaches(); coachStatus('已删除'); } catch (e) { coachStatus('删除失败：' + e.message); } finally { coachBusy = false; renderCoaches(); }
      };
      card.append(avatar, text, del); list.append(card);
    }
  }
  async function loadCoaches() {
    try { const r = await request('/api/generation/coach-list', {}); coaches = r.coaches || []; coachInfo = r; coachStatus(''); }
    catch (e) { coaches = []; coachStatus('教练工坊仅手机端可用，或暂时读取失败：' + e.message); }
    renderCoaches();
  }
  function coachUuid() { if (crypto.randomUUID) return crypto.randomUUID(); const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; const h = [...b].map(x => x.toString(16).padStart(2, '0')).join(''); return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20); }
  function field(label, input) { const l = document.createElement('label'); const s = document.createElement('span'); s.textContent = label; l.append(s, input); return l; }
  function numberInput(min, max, value) { const i = document.createElement('input'); i.type = 'number'; i.min = min; i.max = max; i.value = value; i.inputMode = 'numeric'; return i; }
  function squarePortrait(image, zoom = 1, fx = 0.5, fy = 0.5) {
    // Square crop (zoom >= 1, centre fraction fx/fy of the free range) with rounded corners: the game shows coach portraits as 128x128 rounded tiles.
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    x.beginPath(); x.roundRect(0, 0, 128, 128, 22); x.clip();
    const w = image.naturalWidth, h = image.naturalHeight, side = Math.min(w, h) / Math.max(1, zoom);
    x.drawImage(image, (w - side) * Math.min(1, Math.max(0, fx)), (h - side) * Math.min(1, Math.max(0, fy)), side, side, 0, 0, 128, 128);
    return c;
  }
  function openCoachForm() {
    const dlg = get('labCoachForm'); dlg.replaceChildren(); coachPortrait = '';
    const lim = coachInfo?.limits || {age: [15, 78], tactics: Object.keys(COACH_LABELS), boost1: 15, boost2: 31, link1: 31, link2: 31};
    const head = document.createElement('h2'); head.className = 'lab-coach-title'; head.textContent = '新建教练';
    const pic = document.createElement('button'); pic.type = 'button'; pic.className = 'lab-coach-pic'; pic.textContent = '＋';
    pic.setAttribute('aria-label', '选择头像');
    const file = document.createElement('input'); file.type = 'file'; file.accept = 'image/*'; file.hidden = true;
    pic.onclick = () => file.click();
    // After a photo is chosen the user can drag it inside the square frame and zoom, before saving.
    const adjust = document.createElement('div'); adjust.className = 'lab-coach-adjust'; adjust.hidden = true;
    const stage = document.createElement('canvas'); stage.className = 'lab-coach-stage'; stage.width = stage.height = 128;
    stage.setAttribute('aria-label', '拖动调整头像位置');
    const zoom = document.createElement('input'); zoom.type = 'range'; zoom.min = 1; zoom.max = 4; zoom.step = 0.05; zoom.value = 1;
    const zoomRow = field('缩放', zoom);
    const adjustHint = document.createElement('p'); adjustHint.className = 'hint'; adjustHint.textContent = '拖动图片调整位置，滑块缩放。';
    adjust.append(stage, zoomRow, adjustHint);
    let crop = null;   // {image, fx, fy}
    const redraw = () => {
      if (!crop) return;
      const canvas = squarePortrait(crop.image, Number(zoom.value), crop.fx, crop.fy);
      stage.getContext('2d').clearRect(0, 0, 128, 128); stage.getContext('2d').drawImage(canvas, 0, 0);
      coachPortrait = canvas.toDataURL('image/png'); pic.textContent = ''; pic.style.backgroundImage = 'url(' + coachPortrait + ')';
    };
    zoom.oninput = redraw;
    let drag = null;
    stage.onpointerdown = e => { if (!crop) return; drag = {x: e.clientX, y: e.clientY}; stage.setPointerCapture(e.pointerId); };
    stage.onpointermove = e => {
      if (!drag || !crop) return;
      const rect = stage.getBoundingClientRect(), z = Number(zoom.value);
      const w = crop.image.naturalWidth, h = crop.image.naturalHeight, side = Math.min(w, h) / z;
      // Dragging right moves the picture right, i.e. the crop window left (pixels on screen -> source pixels).
      const k = side / rect.width, dx = (e.clientX - drag.x) * k, dy = (e.clientY - drag.y) * k;
      if (w > side) crop.fx = Math.min(1, Math.max(0, crop.fx - dx / (w - side)));
      if (h > side) crop.fy = Math.min(1, Math.max(0, crop.fy - dy / (h - side)));
      drag = {x: e.clientX, y: e.clientY}; redraw();
    };
    stage.onpointerup = stage.onpointercancel = () => { drag = null; };
    file.onchange = async () => {
      const f = file.files[0]; file.value = ''; if (!f) return;
      try {
        const image = new Image(); image.src = URL.createObjectURL(f); await image.decode(); URL.revokeObjectURL(image.src);
        crop = {image, fx: 0.5, fy: 0.5}; zoom.value = 1; adjust.hidden = false; redraw();
      } catch (e) { coachStatus('图片读取失败：' + e.message); }
    };
    const name = document.createElement('input'); name.type = 'text'; name.maxLength = 40; name.placeholder = '教练姓名';
    // Age is a slider with a live value, not a typed number.
    const age = document.createElement('input'); age.type = 'range'; age.min = lim.age[0]; age.max = lim.age[1]; age.value = 45;
    const ageValue = document.createElement('b'); ageValue.className = 'lab-coach-agev'; ageValue.textContent = age.value; age.oninput = () => { ageValue.textContent = age.value; };
    const tactics = {};
    const sliders = document.createElement('div'); sliders.className = 'lab-coach-sliders';
    for (const key of lim.tactics) {
      const r = document.createElement('input'); r.type = 'range'; r.min = 0; r.max = 100; r.value = 70;
      const v = document.createElement('b'); v.textContent = r.value; r.oninput = () => { v.textContent = r.value; };
      tactics[key] = r; const row = field(COACH_LABELS[key] || key, r); row.append(v); sliders.append(row);
    }
    // Skill slots are picked from the options the game's own coaches carry ("same as X, Y"), never typed as raw ids.
    const slotKeys = ['boost1', 'boost2', 'link1', 'link2'];
    const slotSelect = key => {
      const s = document.createElement('select'); s.append(new Option('无', '0'));
      const options = coachInfo?.abilities?.[key];
      // The client's skill names are not decoded, so an option is described by real coaches who carry it. Never show bare type numbers.
      if (options) for (const o of options) s.append(new Option('和 ' + o.samples.join('、') + (o.count > o.samples.length ? ' 等' : '') + ' 一样（' + o.count + ' 位教练）', String(o.value)));
      return s;
    };
    const slotNote = document.createElement('p'); slotNote.className = 'hint';
    slotNote.textContent = coachInfo?.abilities ? '游戏里没有这些技能的名称，所以改成“和某位真实教练一样”来选；选“无”则不带该技能。' : '未读到游戏教练的技能数据，请关闭后重新打开教练工坊；技能槽暂时只能选“无”。';
    const slots = slotKeys.map(slotSelect);
    const section = text => { const h = document.createElement('h3'); h.className = 'lab-coach-sec'; h.textContent = text; return h; };
    const slotRow = document.createElement('div'); slotRow.className = 'lab-coach-slots';
    ['增能 1', '增能 2', '心有灵犀 1', '心有灵犀 2'].forEach((t, i) => slotRow.append(field(t, slots[i])));
    // Nationality: country names (same ids as the player profile catalog), filtered to the countries the game's coaches use.
    const nation = document.createElement('select'); nation.append(new Option('同模板（不指定）', ''));
    const nationSearch = document.createElement('input'); nationSearch.type = 'search'; nationSearch.placeholder = '搜索国家（英文）';
    let countryNames = new Map();
    const fillNations = () => {
      const q = nationSearch.value.trim().toLowerCase(), keep = nation.value;
      nation.replaceChildren(new Option('同模板（不指定）', ''));
      const entries = (coachInfo?.nationalities || []).map(n => ({n, label: countryNames.get(n.code) || ('编号 ' + n.code)}))
        .sort((a, b) => a.label.localeCompare(b.label));
      for (const {n, label} of entries) {
        const hint = (n.samples || []).slice(0, 2).join('、');
        if (q && !(label + ' ' + hint).toLowerCase().includes(q) && String(n.code) !== keep) continue;
        nation.append(new Option(label + (hint ? ' · ' + hint : ''), String(n.code)));
      }
      nation.value = keep;
    };
    nationSearch.oninput = fillNations; fillNations();
    request('/profile-catalog.json').then(c => { countryNames = new Map((c.countries || []).map(r => [r.id, r.label])); fillNations(); }).catch(() => {});
    const save = document.createElement('button'); save.type = 'button'; save.className = 'lab-primary'; save.textContent = '保存';
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = '取消'; cancel.onclick = () => dlg.close();
    const msg = document.createElement('p'); msg.className = 'hint'; msg.setAttribute('role', 'status');
    save.onclick = async () => {
      const spec = {name: name.value.trim(), age: Number(age.value), tactics: Object.fromEntries(Object.entries(tactics).map(([k, r]) => [k, Number(r.value)])),
        abilities: [Number(slots[0].value), Number(slots[1].value), Number(slots[2].value), Number(slots[3].value) * 2]};
      if (nation.value) spec.nationality = Number(nation.value);
      if (!spec.name) { msg.textContent = '请填写教练姓名'; return; }
      save.disabled = true; msg.textContent = '正在保存…';
      try {
        await request('/api/generation/coach-save', {uuid: coachUuid(), spec, ...(coachPortrait ? {portrait: coachPortrait} : {})});
        dlg.close(); await loadCoaches(); coachStatus('已保存。点右上“应用”让教练进入游戏资源。');
      } catch (e) { msg.textContent = '保存失败：' + e.message; save.disabled = false; }
    };
    const top = document.createElement('div'); top.className = 'lab-coach-top';
    const basic = document.createElement('div'); basic.className = 'lab-coach-basic'; const ageRow = field('年龄', age); ageRow.append(ageValue);
    basic.append(field('姓名', name), ageRow);
    top.append(pic, basic);
    const actions = document.createElement('div'); actions.className = 'lab-coach-actions'; actions.append(cancel, save);
    dlg.append(head, top, adjust, file, section('战术'), sliders, section('技能槽'), slotNote, slotRow, section('国籍'), nationSearch, nation, msg, actions);
    dlg.showModal();
  }
  async function applyCoaches() {
    if (coachBusy) return; coachBusy = true; coachStatus('正在生成资源…');
    try { const r = await request('/api/generation/coach-apply', {}); coachStatus('已应用 ' + (r.coachCount || 0) + ' 位教练。完全退出游戏后重新进入生效。'); }
    catch (e) { coachStatus('应用失败：' + e.message); } finally { coachBusy = false; }
  }
  function showCoach() { route('coach'); loadCoaches(); }
  // The skill pickers need the game's coach data: if the first list read failed or is still pending, read it again before building the form.
  get('labCoachNew').onclick = async () => { if (!coachInfo?.abilities) await loadCoaches(); openCoachForm(); };
  get('labCoachApply').onclick = applyCoaches;
  get('labCoachBack').onclick = () => { if (deepCoach) window.AndroidCardDesigner?.closePanel(); else goHome(); };
  if (deepCoach) {
    page = 'coach'; document.documentElement.dataset.diyPage = 'coach'; get('labHome').hidden = true; get('labCoach').hidden = false; loadCoaches();
  }  window.DiyLab = {
    openWork, openTool, goHome, showFaces, showCoach, refreshHome:renderHome, reconcileRecords, persist, notify:toast,
    async back() {
      const d = [...document.querySelectorAll('dialog[open]')].pop();
      if (d) { d.close(); return; }
      if (!get('labSheet').hidden) { closeSheet(); return; }
      if (page === 'faces' && deepFaces) { window.AndroidCardDesigner?.closePanel(); return; }
      if (page === 'coach' && deepCoach) { window.AndroidCardDesigner?.closePanel(); return; }
      if (page !== 'home') { await goHome(); return; }
      try { await persist(); window.AndroidCardDesigner?.closePanel(); }
      catch (e) { toast(e.message); }
    }
  };
  let attempts = 0;
  const boot = setInterval(() => {
    if (typeof state === 'undefined' || !state || !window.CardSuites?.catalog) {
      if (++attempts > 400) { clearInterval(boot); get('labHomeNote').textContent = '启动资源未就绪，请关闭并重新进入；已有作品保留。'; }
      return;
    }
    clearInterval(boot);
    try {
      library();
      get('diyGeneration').classList.remove('lab-player-hidden');
      const stage = document.querySelector('main > section[data-phone-part="canvas"]');
      if (!stage) throw Error('画布模块未就绪');
      get('labStageMount').append(stage);
      get('suitePicker').querySelector('h2').textContent = '背景套装';
      for (const id of ['smallTab', 'detailTab']) get('labScene').append(get(id));
      const oldSync = sync;
      sync = function () {
        oldSync();
        get('labTitle').textContent = name(player);
        get('labSaveState').textContent = savedRevision >= revision ? '已保存 · 本地草稿' : '正在保存…';
        if (overview || pf) schedulePf();
      };
      new MutationObserver(() => {
        get('labSaveState').textContent = get('saveStatus').textContent;
      }).observe(get('saveStatus'), {childList: true, characterData: true, subtree: true});
      get('diyName').addEventListener('change', () => {
        get('labTitle').textContent = name(player);
      });
      scene = 'detail';
      get('guides').checked = false;
      sync();
      renderHome().catch(e => toast(e.message));
      document.documentElement.dataset.diyLabReady = 'true';
      document.documentElement.classList.remove('lab-boot');
      route(deepFaces ? 'faces' : deepCoach ? 'coach' : 'home');
      reconcileRecords(window.DiyWorkRecords||[]).catch(e=>toast('作品登记同步失败：'+e.message));
    } catch (e) { get('labHomeNote').textContent = '启动失败：' + e.message; }
  }, 50);
})();
