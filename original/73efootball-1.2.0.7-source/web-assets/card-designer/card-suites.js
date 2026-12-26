/* Curated full-area native movie suites, paired with original small-card art. */
(() => {
  let catalog=null,page=0,selecting=false;
  const get=id=>document.getElementById(id),panel=get('backgroundPicker');
  const picker=document.createElement('div');picker.id='suitePicker';
  picker.innerHTML=`<h2>精选卡面 · 小框配套</h2><div class="suite-filters"><select id="suiteSeries" aria-label="套装系列"><option value="">全部系列</option><option>ST</option><option>BT</option><option>Epic</option><option>Legend</option></select><input id="suiteSearch" type="text" placeholder="编号 / 球员姓名 / ID" aria-label="搜索套装"></div><div class="row"><button id="videoToggle" aria-pressed="true">动态预览：开</button><span id="suiteSelection" class="status" role="status">正在读取…</span></div><div id="suiteGallery"></div><div class="suite-pager"><button id="suitePrevious">上一页</button><span id="suitePage"></span><button id="suiteNext">下一页</button></div><p class="hint">点一款，同时应用配套小框和详情。有独立小框的套装会显示缩略图；其余继承原生小框。只播放当前卡面，后台自动暂停。</p>`;panel.prepend(picker);
  const dateLabel=(id)=>{const label=document.createElement('label');label.textContent='卡面日期';const input=document.createElement('input');input.id=id;input.type='text';input.maxLength=12;input.placeholder="留空沿用套装日期";label.append(input);const hint=document.createElement('span');hint.className='hint';hint.textContent="格式：19 Jun '00；留空使用套装原日期。";label.append(hint);return {label,input};};
  const suiteDate=dateLabel('suiteCardDate');let playerDate=null;picker.append(suiteDate.label);
  const datePattern=/(?:0?[1-9]|[12][0-9]|3[01]) (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) '[0-9]{2}$/;
  function refreshDate(){if(!state?.players?.[player])return;const value=window.CardPackage?.cardDate?.()||'',suite=state?.players?.[player]?.cardSuite;for(const input of [suiteDate.input,playerDate?.input].filter(Boolean)){input.value=value;const match=suite?.donorVariation?.match(datePattern);input.placeholder=match?`套装默认：${match[0]}`:"留空沿用套装日期";}}
  function setDate(input){try{window.CardPackage.setCardDate(input.value.trim());refreshDate();}catch(e){const status=document.getElementById('diyPlayerStatus');if(status)status.textContent=e.message;refreshDate();}}
  function attachPlayerDate(){if(playerDate)return;const host=document.getElementById('cardPlayerPanel');if(!host)return;playerDate=dateLabel('diyCardDate');host.append(playerDate.label);playerDate.input.onchange=()=>setDate(playerDate.input);refreshDate();}
  suiteDate.input.onchange=()=>setDate(suiteDate.input);window.addEventListener('card-package-ready',attachPlayerDate,{once:true});if(window.CardPackage)attachPlayerDate();
  refreshDate();
  const health=document.createElement('p');health.id='suiteResourceHealth';health.className='status';health.setAttribute('role','status');
  const retry=document.createElement('button');retry.id='suiteResourceRetry';retry.textContent='重新加载卡面';retry.onclick=()=>{for(const [src,im] of images)if(!im.complete||!im.naturalWidth)images.delete(src);list();render();};picker.append(health,retry);
  const selectable=s=>!(['30','31','32','33'].includes(String(s.nativeType).toLowerCase().replace(/^0x/,''))||/trending|potw/i.test(s.series||''))&&CardBackgrounds.resolve(s.appearance.detail.background)?.selectableBackground!==false;
  function list(){if(!catalog)return;const q=get('suiteSearch').value.trim().toLowerCase(),series=get('suiteSeries').value;let missing=0;
    health.textContent='';
    const seen=new Set();const all=catalog.suites.filter(s=>{if(!selectable(s)||series&&s.series!==series||q&&![s.id,s.reviewNo,s.donorName,s.donorPlayerId,s.donorVariation].some(v=>String(v??'').toLowerCase().includes(q)))return false;const a=CardBackgrounds.resolve(s.appearance.detail.background),key=a.videoSha256||a.pixel_sha256||a.src;if(seen.has(key))return false;seen.add(key);return true;});
    const pages=Math.max(1,Math.ceil(all.length/12));page=Math.min(page,pages-1);get('suiteGallery').replaceChildren();
    for(const s of all.slice(page*12,page*12+12)){
      const b=document.createElement('button');b.className='suite-tile';b.dataset.suite=s.id;
      const art=document.createElement('div');art.className='suite-tile-art';
      for(const kind of ['detail','small']){const id=s.appearance[kind].background;if(kind==='small'&&s.smallMode==='native-inherited'&&!id)continue;const a=CardBackgrounds.resolve(id);const im=document.createElement('img');im.alt=kind==='small'?'原版配套小框':'详情卡面';im.className=kind==='small'?'suite-small':'suite-bg';im.loading='lazy';im.onerror=()=>{if(!b.isConnected)return;im.hidden=true;b.dataset.resource='missing';missing++;health.textContent=`本页 ${missing} 张图片缺失或损坏。请重试；若全部缺失，需更新完整资源包，准备游戏资源不会修复编辑器图片。`;};art.append(im);if(a?.src)im.src=a.src;else queueMicrotask(()=>im.onerror());}
      const mark=document.createElement('span');mark.textContent=(s.reviewNo||s.id)+' · '+(CardBackgrounds.resolve(s.appearance.detail.background)?.videoSrc?'动态':'静态')+(s.smallMode==='native-inherited'?' · 原生小框':'');mark.className='suite-mark';art.append(mark);
      const title=document.createElement('strong');title.textContent=s.series+' · '+s.variant;
      const name=document.createElement('span');name.textContent=s.displayName||s.donorName;
      const id=document.createElement('small');id.textContent=s.donorPlayerId;b.append(art,title,name,id);b.onclick=async()=>{if(selecting)return;selecting=true;const who=player,before=revision;b.disabled=true;try{get('suiteSelection').textContent='正在校验配套图片…';await ensure(s,{retry:true});if(player!==who||revision!==before)throw Error('作品已变化，请重新选择套装');apply(s.id);}catch(e){health.textContent=e.message;selection();}finally{selecting=false;b.disabled=false;}};get('suiteGallery').append(b);
    }
    get('suitePage').textContent=`${page+1} / ${pages} · ${all.length}套`;get('suitePrevious').disabled=page===0;get('suiteNext').disabled=page===pages-1;selection();
  }
  // E378: the suite gallery can render before the work picker has moved `player` onto an existing work (imported
  // project without the old default slot, or a work just moved to the trash): show "no suite" instead of throwing
  // "Cannot read properties of undefined (reading 'cardSuite')".
  function selection(){if(!state)return;const s=state.players?.[player]?.cardSuite;get('suiteSelection').textContent=s?`${s.reviewNo||''} ${s.id} · 小框/详情已配套`:'选择背景，自动配套小框';for(const b of get('suiteGallery').children)b.setAttribute('aria-pressed',String(b.dataset.suite===s?.id));}
  function apply(id){const s=catalog?.suites.find(v=>v.id===id);if(!s||!state?.players?.[player])return;snapshot();const p=state.players[player];p.cardSuite=copy(s);p.cardSuite.sourceVersion=catalog.sourceVersion;p.appearance=copy(s.appearance);p.detailCanvasHeight=720;changed();sync();}
  async function ensure(s,options={}){for(const cfg of Object.values(s.appearance||{}))for(const id of new Set(Object.values(cfg).filter(Boolean))){const a=CardBackgrounds.resolve(id);if(!a?.src)throw Error('套装图片目录缺失：'+id);await readyImage(a.src,options);}}
  for(const id of ['suiteSeries','suiteSearch'])get(id).addEventListener(id==='suiteSeries'?'change':'input',()=>{page=0;list();});
  get('suitePrevious').onclick=()=>{page--;list();};get('suiteNext').onclick=()=>{page++;list();};
  get('videoToggle').onclick=()=>{const value=!CardBackgrounds.playing;CardBackgrounds.setPlaying(value);get('videoToggle').textContent='动态预览：'+(value?'开':'关');get('videoToggle').setAttribute('aria-pressed',String(value));};
  const oldSync=sync;sync=function(){oldSync();selection();refreshDate();};
  const stable=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b))):x);
  // A work saved by an older build keeps its own copy of the suite (BT-295 gained a native small frame in V26).
  // Saving validates every work against the shipped catalogue, so one stale copy blocks all saving. Re-pair each work
  // whose suite id is still registered with the current catalogue entry (suite + paired backgrounds, as apply() does);
  // unregistered ids are left untouched for the native validator to report.
  function upgrade(project){if(!catalog)return [];const changed=[];for(const [key,p] of Object.entries(project?.players||{})){const s=p?.cardSuite;if(!s)continue;const known=catalog.suites.find(v=>v.id===s.id);if(!known)continue;const want={...copy(known),sourceVersion:catalog.sourceVersion};if(stable(want)===stable(s)&&stable(known.appearance)===stable(p.appearance))continue;p.cardSuite=want;p.appearance=copy(known.appearance);changed.push(key);}return changed;}
  window.CardSuites={apply,ensure,selectable,upgrade,drawBase:(c,w,k)=>CardBackgrounds.draw(c,w,k,'background'),drawFrame:(c,w,k)=>CardBackgrounds.draw(c,w,k,'frame'),refreshDate,ready:null,get catalog(){return catalog;},async validate(s){await this.ready;const known=catalog.suites.find(v=>v.id===s?.id);if(!known||stable({...known,sourceVersion:catalog.sourceVersion})!==stable(s))throw Error('套装与精选目录不匹配，请重新选择');return s;}};
  CardSuites.ready=(async()=>{await CardBackgrounds.ready;catalog=await request('/card-suites.json');list();render();})();
  CardSuites.ready.catch(e=>get('suiteSelection').textContent=e.message);
})();
