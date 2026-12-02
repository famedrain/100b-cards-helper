// ==UserScript==
// @name         100B 抽卡与存档助手
// @namespace    local.100b
// @version      4.3
// @match        https://100bcards.com/*
// @grant        none
// @run-at       document-start
// ==/UserScript==
(() => {
  'use strict';
  if(window.top!==window || window.__cardsHelperBoot) return;
  window.__cardsHelperBoot=true;
  const fallbackKey='100b-original-on-next-load';
  try{
    const reason=sessionStorage.getItem(fallbackKey);
    if(reason||sessionStorage.getItem('100b-skip-once')){
      sessionStorage.removeItem(fallbackKey);
      sessionStorage.removeItem('100b-skip-once');
      if(reason)onReady(()=>showNotice('已打开原版游戏。助手启动失败，刷新可重试。',reason));
      return;
    }
    // Verify the reload flag can be written before interrupting the native page.
    sessionStorage.setItem(fallbackKey,'');
    sessionStorage.removeItem(fallbackKey);
  }catch(error){
    onReady(()=>showNotice('已打开原版游戏。浏览器禁止助手存取会话设置。',error.message));
    return;
  }

  function onReady(callback){
    if(document.body)callback();
    else document.addEventListener('DOMContentLoaded',callback,{once:true});
  }
  function showNotice(message,reason){
    const notice=document.createElement('aside');
    notice.style.cssText='position:fixed;top:8px;right:8px;z-index:99999;padding:10px;background:#292622;color:#fff;border-radius:8px;font:14px system-ui;max-width:calc(100vw - 16px)';
    notice.textContent=message;
    notice.title=reason;
    document.body.append(notice);
  }
  if(document.getElementById('pouch')){
    onReady(()=>showNotice('已打开原版游戏。助手需要在文档开始时运行。','检查油猴的 @run-at document-start 设置'));
    return;
  }

  function openOriginal(error){
    console.warn('100B helper startup failed',error);
    sessionStorage.setItem(fallbackKey,error.message||'助手未能加载');
    location.reload();
  }
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),8000);
  window.stop();
  (async()=>{
    try {
      const response=await fetch(location.origin+'/',{cache:'no-cache',signal:controller.signal});
      if(!response.ok)throw Error('游戏首页返回 HTTP '+response.status);
      const page=await response.text();
      clearTimeout(timeout);
      const doc=new DOMParser().parseFromString(page,'text/html');
      const game=[...doc.scripts].find(s=>s.textContent.includes('function finishPack(){'));
      if(!game)throw Error('无法识别此游戏版本');
      const anchor='  const rect=pouch.getBoundingClientRect();';
      const from=game.textContent.indexOf('function finishPack(){');
      const at=game.textContent.indexOf(anchor,from);
      const end=game.textContent.indexOf('function updateBinderCount()',from);
      const tail=game.textContent.lastIndexOf('})();');
      if(at<0||at>end||end<0||tail<end||!game.textContent.slice(from,at).includes('storeSave();counters();'))throw Error('本页结算结构已更新，请先更新助手');
      let source=game.textContent;
      const hooks=[
        ['(motion.matches?240:760)*(1-from)','helperDuration((motion.matches?240:760)*(1-from))'],
        ['},motion.matches?45:470);','},helperDuration(motion.matches?45:470));'],
        ['{duration:220,easing:', '{duration:helperDuration(220),easing:'],
        ['revealTimers.push(setTimeout(run,ms))','revealTimers.push(setTimeout(run,helperDuration(ms)))'],
        ['const present=()=>{','const present=()=>{if(helperSpeed>1){urSplash.classList.remove("go");beat.classList.remove("go");clearTransientFx();dimTo(0);}'],
        ['(now-pack3d.flyStart)/430','(now-pack3d.flyStart)/helperDuration(430)'],
        ['(now-pack3d.flyStart)/420','(now-pack3d.flyStart)/helperDuration(420)'],
        ['function levelUpDialog(){','function levelUpDialog(){if(helperQuiet()){helperDismissLevel();return;}'],
        ['function levelUpFx(){','function levelUpFx(){if(helperQuiet())return;'],
        ['function nextBanner(){','function nextBanner(){if(helperQuiet()){bannerQueue.length=0;return;}'],
        ['function showTrophyText(item,src){','function showTrophyText(item,src){if(helperQuiet())return;']
      ];
      const fastBranch=`
        const helperBatch=helperQuick||helperPlayback;
        if(helperBatch)helperBatch.cards=[person,...revealQueue];
        if(helperQuick){
          pending=null;opening=false;revealQueue=[];pouch.removeAttribute('aria-busy');
          setTear(0);chargeQueue.length=0;shownFromSave();renderLevel();syncCurrentPack();checkTrophies();return;
        }
      `;
      source=source.slice(0,at)+fastBranch+source.slice(at,tail)+'\n('+workbench.toString()+')();\n'+source.slice(tail);
      for(const [before,after] of hooks){
        if(!source.includes(before))throw Error('游戏版本已更新，助手需适配');
        source=source.replace(before,after);
      }
      const helpers=`
        let helperQuick=null,helperPlayback=null,helperSpeed=1;
        function helperDuration(ms){return ms/helperSpeed;}
        function helperQuiet(){return localStorage.getItem('100b-helper-quiet')==='1';}
        function helperDismissLevel(){
          levelFrom=levelDialogFrom=levelDialogTo=null;
          levelDialog.classList.remove('in');
          levelDialog.hidden=true;
          blockForLevel(false);
        }
      `;
      game.textContent=source.replace('(()=>{','(()=>{\n'+helpers);
      for(const style of doc.querySelectorAll('style')){
        style.textContent=style.textContent.replace(/([^{}]+)\{([^{}]+)\}/g,(rule,selector,body)=>{
          if(!/\.(?:card|flash|ur-splash|ur-rays|beat-pulse|dim|frame|pool|aura)\b/.test(selector))return rule;
          const synced=body.replace(/((?:animation|transition)(?:-duration|-delay)?\s*:\s*)([^;]+)/g,
            (_,property,value)=>property+value.replace(/(?:\d*\.\d+|\d+)m?s\b/g,time=>'calc('+time+' / var(--helper-speed, 1))'));
          return selector+'{'+synced+'}';
        });
      }
      const base=doc.createElement('base');base.href=location.origin+'/';doc.head.prepend(base);
      const scripts=[...doc.scripts].map(original=>{
        const marker=doc.createComment('game script');
        original.replaceWith(marker);
        return {marker,original};
      });
      const html=document.adoptNode(doc.documentElement);
      if(document.documentElement)document.documentElement.replaceWith(html);
      else document.append(html);
      for(const {marker,original} of scripts){
        const script=document.createElement('script');
        for(const attr of original.attributes)script.setAttribute(attr.name,attr.value);
        script.textContent=original.textContent;
        marker.replaceWith(script);
      }
      if(!document.getElementById('cardsHelper')?.shadowRoot?.querySelector('nav button')){
        throw Error('浏览器未能运行助手或游戏已更新');
      }
    }catch(error){
      openOriginal(error.name==='AbortError'?Error('读取游戏首页超时'):error);
    }finally{
      clearTimeout(timeout);
    }
  })();

  function workbench(){
    const gameKey='human-archive-pixel-2';
    const languageKey='archive-lang';
    const metaKey='100b-helper-library-v3';
    const slotsKey='100b-helper-slots-v3';
    const undoKey='100b-helper-undo-v4';
    const quietKey='100b-helper-quiet';
    const emptyMeta=()=>({origins:{},log:[]});
    const read=(key,fallback)=>JSON.parse(localStorage.getItem(key)||'null')??fallback;
    const put=(key,value)=>value===null?localStorage.removeItem(key):localStorage.setItem(key,value);
    const slots=()=>new Map(Object.entries(read(slotsKey,{})));
    let meta=read(metaKey,emptyMeta()),undoStack=read(undoKey,[]);
    let run=null,timer=0,activeTab=0,lastResult=null;
    const roster=new Map(HISTORICAL_ROWS.filter(row=>!retiredHistoricalIds.has(row[0])).map(row=>[row[0],row]));

    const host=document.createElement('div');
    host.id='cardsHelper';
    document.body.append(host);
    const ui=host.attachShadow({mode:'open'});
    ui.innerHTML=`<style>
      :host{all:initial;position:fixed;z-index:99999;right:max(8px,env(safe-area-inset-right));top:max(8px,env(safe-area-inset-top));font:14px/1.45 system-ui,sans-serif;color:#f6f2ec;color-scheme:dark}
      *{box-sizing:border-box}
      details,dialog{background:#292622;color:inherit;border:1px solid #70695c;border-radius:12px;box-shadow:0 4px 18px #0005}
      details[open]{width:min(424px,calc(100vw - 16px))}
      summary{padding:10px 14px;cursor:pointer;font-weight:650}
      article{padding:0 12px 12px;max-height:calc(90vh - 40px);max-height:calc(90dvh - 40px);overflow:auto}
      nav,.row,.toolbar{display:flex;align-items:center;gap:7px;flex-wrap:wrap}nav button{flex:1}
      .toolbar{justify-content:space-between;margin-bottom:8px}
      button,input,select{min-width:0;max-width:100%;min-height:38px;border:1px solid #777065;background:#403b34;color:inherit;border-radius:7px;padding:6px 9px;font:inherit}
      button{cursor:pointer}button[aria-pressed=true],button.primary{background:#75532e}button:disabled{opacity:.55;cursor:default}
      label{display:block;margin:6px 0;color:#ecdac0} label>*{width:100%;margin-top:3px}input[type=checkbox]{width:auto;min-height:0;margin:0 6px 0 0}
      section[hidden],label[hidden]{display:none}
      .box{padding:10px;border:1px solid #62584a;border-radius:9px;margin-top:9px}
      h3{font-size:15px;margin:0 0 6px}p,output,small,td{overflow-wrap:anywhere}
      output{display:block;white-space:pre-line;margin:8px 0;min-height:20px;color:#f2dfbb}
      table{width:100%;border-collapse:collapse;table-layout:fixed;margin:8px 0}td,th{text-align:left;padding:7px 4px;border-bottom:1px solid #50493e} td:last-child,th:last-child{text-align:right;width:48%}
      td .row{justify-content:flex-end;gap:4px}td button{padding-inline:6px;min-height:34px}
      .qty{width:5ch;min-width:48px;text-align:center;padding-inline:3px;appearance:textfield}
      .qty::-webkit-inner-spin-button,.qty::-webkit-outer-spin-button{appearance:none;margin:0}
      td .stock-controls{display:grid;grid-template-columns:max-content max-content max-content;justify-content:end}
      .slot-name,.new-name{width:100%}.slot-name{font-weight:600}
      .decision{margin:8px 0;padding:10px;border:1px solid #aa885a;border-radius:8px;background:#3d3024;white-space:pre-line}
      .decision[hidden]{display:none}.decision .row{margin-top:8px}
      small{display:block;color:#cfc2b1} .toolbar small{display:inline}
      dialog{padding:16px;width:min(620px,calc(100vw - 24px));max-height:85vh;max-height:85dvh;overflow:auto}
      dialog::backdrop{background:#0008}.results{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin:10px 0}
      .tile{overflow:hidden;text-align:left;display:flex;flex-direction:column;gap:4px}
      .tile canvas{width:100%;height:auto;aspect-ratio:336/176;border-radius:4px}.tile strong{overflow-wrap:anywhere}.tile[data-tier="SSR"]{border-color:#e1ae4f}.tile[data-tier="UR"]{border-color:#cc9cf8}
      @media(max-width:350px){td:last-child,th:last-child{width:52%}td button{padding-inline:4px}}
    </style><details><summary>抽卡助手</summary><article><div class="toolbar"></div><nav></nav><output role="status"></output></article></details>`;
    const panel=ui.querySelector('details'),article=ui.querySelector('article');
    const status=ui.querySelector('output'),toolbar=ui.querySelector('.toolbar');
    const tabs=[],panels=[];
    const decision=element('div',article);
    decision.className='decision';
    decision.hidden=true;
    status.after(decision);
    const decisionText=element('div',decision);
    const decisionButtons=row(decision);
    let resolveDecision;
    const agree=action(decisionButtons,'确认',()=>answer(true));
    const dismiss=action(decisionButtons,'取消',()=>answer(false));
    function answer(value){
      decision.hidden=true;
      const resolve=resolveDecision;
      resolveDecision=null;
      resolve?.(value);
    }
    function approve(message,verb='确认'){
      if(resolveDecision)throw Error('请先处理面板中的确认事项');
      panel.open=true;
      decisionText.textContent=message;
      agree.textContent=verb;
      decision.hidden=false;
      dismiss.focus();
      return new Promise(resolve=>{resolveDecision=resolve;});
    }
    function element(tag,parent,text){
      const item=document.createElement(tag);
      if(text!==undefined)item.textContent=text;
      parent.append(item);
      return item;
    }
    function note(text){status.textContent=text;}
    function action(parent,text,fn){
      const button=element('button',parent,text);
      button.type='button';
      button.onclick=async()=>{try{await fn();}catch(error){note(error.message);}};
      return button;
    }
    function row(parent){const result=element('div',parent);result.className='row';return result;}
    function box(parent,title){
      const section=element('section',parent);
      section.className='box';
      element('h3',section,title);
      return section;
    }
    function field(parent,title,type){
      const label=element('label',parent,title);
      const input=element(type==='select'?'select':'input',label);
      if(type!=='select')input.type=type;
      return input;
    }
    function choices(select,entries){
      const previous=select.value;
      select.replaceChildren(...entries.map(([value,label])=>new Option(label,value)));
      if(entries.some(([value])=>String(value)===previous))select.value=previous;
    }
    function table(parent,left,right){
      const table=element('table',parent), header=element('tr',element('thead',table));
      element('th',header,left).scope='col';
      element('th',header,right).scope='col';
      return element('tbody',table);
    }
    function tab(label){
      const index=tabs.length;
      const section=element('section',article);
      panels.push(section);
      tabs.push(action(ui.querySelector('nav'),label,()=>activate(index)));
      return section;
    }
    function activate(index){
      activeTab=index;
      panels.forEach((section,i)=>{
        section.hidden=i!==index;
        tabs[i].setAttribute('aria-pressed',String(i===index));
      });
      refresh();
    }
    const warehouse=tab('仓库'),drawPage=tab('抽卡'),peoplePage=tab('名人'),files=tab('存档');

    const quietLabel=element('label',toolbar);
    const quiet=element('input',quietLabel);
    quiet.type='checkbox';
    quiet.checked=helperQuiet();
    quietLabel.append('免打扰');
    quiet.onchange=()=>{
      localStorage.setItem(quietKey,quiet.checked?'1':'0');
      if(quiet.checked){
        helperDismissLevel();
        clearTrophyText();
        bannerQueue.length=0;
        trophyBanner.classList.remove('in');
        trophyBanner.hidden=true;
      }
    };
    const undoButton=action(toolbar,'撤销',undo);

    function assertIdle(){
      if(resolveDecision)throw Error('请先处理面板中的确认事项');
      if(run||opening||grip||swapping||chestBusy)throw Error('请先结束当前开包或领奖');
    }
    function snapshotSave(){
      return {raw:JSON.stringify(save),language:localStorage.getItem(languageKey),meta};
    }
    function storeUndo(next){
      localStorage.setItem(undoKey,JSON.stringify(next));
      undoStack=next;
      updateUndo();
    }
    function pushUndo(entry){storeUndo([...undoStack,entry].slice(-20));}
    function updateUndo(){
      const entry=undoStack.at(-1);
      const old=!entry&&localStorage.getItem('100b-helper-undo-v1')!==null;
      undoButton.textContent=entry?'撤销：'+entry.title:old?'恢复旧备份':'撤销';
      undoButton.disabled=!entry&&!old;
    }
    function commit(){
      storeSave();
      if(storageIssue)throw Error('存档写入失败，请检查浏览器存储空间');
      syncCurrentPack();
      counters();
      refresh();
    }
    function persistMeta(){localStorage.setItem(metaKey,JSON.stringify(meta));}
    function applySnapshot(snapshot){
      const data=JSON.parse(snapshot.raw);
      if(data!==null&&(!Array.isArray(data.keys)||!data.packs||!data.level))throw Error('无法识别存档');
      const incoming=snapshot.meta||emptyMeta();
      if(!incoming.origins||!Array.isArray(incoming.log))throw Error('无法识别助手记录');
      const previous=snapshotSave();
      try{
        put(gameKey,snapshot.raw);
        put(languageKey,snapshot.language??null);
        localStorage.setItem(metaKey,JSON.stringify(incoming));
      }catch(error){
        put(gameKey,previous.raw);
        put(languageKey,previous.language);
        localStorage.setItem(metaKey,JSON.stringify(previous.meta));
        throw error;
      }
    }
    async function replaceSave(snapshot,title){
      assertIdle();
      const data=JSON.parse(snapshot.raw);
      if(!await approve(title+'\n'+describe(data||{})+'\n替换当前进度？可通过顶部撤销。','替换进度'))return;
      assertIdle();
      const previous=undoStack;
      pushUndo({type:'save',title,before:snapshotSave()});
      try{applySnapshot(snapshot);}catch(error){storeUndo(previous);throw error;}
      location.reload();
    }
    async function undo(){
      assertIdle();
      const entry=undoStack.at(-1);
      if(!entry){
        const old=read('100b-helper-undo-v1',null);
        if(old)await replaceSave(old,'恢复旧备份');
        return;
      }
      if(entry.type==='save'){
        if(!await approve('撤销「'+entry.title+'」会恢复当时的整份进度。','恢复进度'))return;
        assertIdle();
        if(undoStack.at(-1)!==entry)throw Error('最新操作已变化，请重新撤销');
        const previous=undoStack;
        storeUndo(previous.slice(0,-1));
        try{applySnapshot(entry.before);}catch(error){storeUndo(previous);throw error;}
        location.reload();
        return;
      }
      if(entry.type==='slot'){
        const book=slots();
        if(entry.before)book.set(entry.name,entry.before);
        else book.delete(entry.name);
        localStorage.setItem(slotsKey,JSON.stringify(Object.fromEntries(book)));
      }
      if(entry.type==='rename'){
        const book=slots();
        const snapshot=book.get(entry.name);
        if(!snapshot||book.has(entry.previousName))throw Error('存档名称已变化，无法撤销这次改名');
        book.delete(entry.name);
        book.set(entry.previousName,snapshot);
        localStorage.setItem(slotsKey,JSON.stringify(Object.fromEntries(book)));
      }
      if(entry.type==='pack'){
        const count=(save.packs[entry.key]||0)-entry.delta;
        if(!Number.isSafeInteger(count)||count<0)throw Error('发放的卡包已被消耗，当前库存不足以撤销');
        setStock(entry.key,count);
        commit();
      }
      if(entry.type==='cards'){
        const keys=new Set(entry.keys.filter(key=>meta.origins[key]==='助手补入'));
        save.keys=save.keys.filter(key=>!keys.has(key));
        save.favorites=save.favorites.filter(key=>!keys.has(key));
        save.gifted=save.gifted.filter(key=>!keys.has(key));
        for(const key of keys){
          delete meta.origins[key];
          delete save.cardWishes[key];
          delete save.nameOverrides[key];
          delete save.pastLives[key];
        }
        commit();
        persistMeta();
      }
      storeUndo(undoStack.slice(0,-1));
      refresh();
      note('已撤销「'+entry.title+'」');
    }

    const packLabel=key=>packKind(key).name+' · '+packCards(key)+'张';
    const catalog=new Set();
    for(const [kind,info] of Object.entries(PACK_KINDS)){
      const sizes=kind==='base'||info.famous?[1]:info.shelf==='normal'?[3,5]:info.shelf==='blue'?[3]:kind==='mega'?[10]:[1];
      for(const size of sizes)catalog.add(kind+':'+size);
    }
    function packCategory(key){
      const kind=key.split(':')[0],info=packKind(key);
      if(info.famous)return '名人';
      if(kind==='past'||kind==='namesake')return '姓名';
      if(kind==='base')return '基础';
      if(['blue','purple','gold'].includes(info.shelf))return '稀有';
      if(info.groups||info.filter?.countries||info.filter?.profiles||info.filter?.places)return '地区';
      return '主题';
    }
    const stockHead=element('p',warehouse);
    const stockRows=table(warehouse,'卡包与库存','调整数量');
    const addBox=box(warehouse,'添加卡包');
    const category=field(addBox,'分类','select');
    choices(category,['名人','姓名','稀有','地区','主题','基础','全部'].map(value=>[value,value]));
    const packSearch=field(addBox,'搜索包名','search');
    const newPack=field(addBox,'卡包','select');
    function filterCatalog(){
      const query=packSearch.value.trim().toLowerCase();
      choices(newPack,[...catalog].filter(key=>(category.value==='全部'||packCategory(key)===category.value)&&
        (packLabel(key)+key).toLowerCase().includes(query)).map(key=>[key,packLabel(key)]));
      addButton.disabled=!newPack.value;
    }
    category.onchange=packSearch.oninput=filterCatalog;
    const addButton=action(addBox,'添加到库存',()=>{
      const key=newPack.value;
      if(!catalog.has(key))return;
      editStock(key,(save.packs[key]||0)+1);
    });
    function setStock(key,count){
      if(count){save.packs[key]=count;return;}
      delete save.packs[key];
      if(save.pending?.pack===key){parkPending();pastName='';}
    }
    function editStock(key,count){
      assertIdle();
      if(!validPackKey(key)||!Number.isSafeInteger(count)||count<0)throw Error('库存数量无效');
      const before=save.packs[key]||0,delta=count-before;
      if(!delta)return;
      const title=packLabel(key)+' '+(delta>0?'+':'')+delta;
      pushUndo({type:'pack',title,key,delta});
      setStock(key,count);
      commit();
      note(packLabel(key)+'　'+before+' → '+count);
    }
    const stockInputs=new Map();
    function renderStock(){
      const keys=ownedPacks(),present=new Set(keys);
      stockHead.textContent='已有 '+keys.length+' 种卡包';
      for(const [key,entry] of stockInputs){
        if(present.has(key))continue;
        entry.tr.remove();
        stockInputs.delete(key);
      }
      for(const [index,key] of keys.entries()){
        let entry=stockInputs.get(key);
        if(!entry){
          const tr=element('tr',stockRows);
          element('td',tr,packLabel(key));
          const controls=row(element('td',tr));
          controls.classList.add('stock-controls');
          action(controls,'−10',()=>editStock(key,Math.max(0,(save.packs[key]||0)-10)));
          const input=element('input',controls);
          input.className='qty';
          input.type='text';
          input.inputMode='numeric';
          input.setAttribute('aria-label',packLabel(key)+'库存数量');
          input.onkeydown=event=>{if(event.key==='Enter')input.blur();};
          input.onchange=()=>{
            try{
              if(!/^\d+$/.test(input.value.trim()))throw Error('库存数量需为非负整数');
              editStock(key,Number(input.value));
            }catch(error){note(error.message);}
            input.value=save.packs[key]||0;
          };
          action(controls,'+10',()=>editStock(key,(save.packs[key]||0)+10));
          entry={tr,input};
          stockInputs.set(key,entry);
        }
        if(stockRows.children[index]!==entry.tr)stockRows.insertBefore(entry.tr,stockRows.children[index]||null);
        if(ui.activeElement!==entry.input)entry.input.value=save.packs[key];
      }
    }

    const automatic=box(drawPage,'自动养号');
    element('small',automatic,'领取到期奖励并使用现有卡包，领完会等下一轮。');
    const autoActions=row(automatic);
    const autoStart=action(autoActions,'开始养号',()=>start('auto'));
    const autoStop=action(autoActions,'停止养号',()=>requestStop('auto'));
    const autoStatus=element('p',automatic,'尚未开始');

    const manual=box(drawPage,'手动批量开包');
    const manualPack=field(manual,'使用库存','select');
    const amount=field(manual,'开包数量','number');
    Object.assign(amount,{min:1,value:10,step:1});
    const playback=field(manual,'开包方式','select');
    choices(playback,[['animation','连播动画'],['quick','快速结算']]);
    const speed=field(manual,'连播倍速','select');
    choices(speed,[['1','1×'],['2','2×'],['4','4×']]);
    playback.onchange=()=>{speed.parentElement.hidden=playback.value==='quick';};
    const manualActions=row(manual);
    const manualStart=action(manualActions,'开始批量开包',()=>start('manual'));
    const manualStop=action(manualActions,'停止开包',()=>requestStop('manual'));
    const reopen=action(manualActions,'查看上次结果',()=>showResults());
    const nameInput=field(drawPage,'姓名包共用姓名（可留空）','text');
    nameInput.maxLength=20;
    const resumeName=action(drawPage,'使用姓名并继续',()=>{
      if(!run?.waitingName)return;
      if(!nameInput.value.trim())throw Error('请填写姓名');
      run.waitingName=false;
      resumeName.hidden=true;
      tick();
    });
    resumeName.hidden=true;
    nameInput.onkeydown=event=>{if(event.key==='Enter'&&run?.waitingName)resumeName.click();};

    const results=element('dialog',ui);
    const resultsHeading=element('h3',results,'开包结果');
    resultsHeading.id='helper-results-title';
    results.setAttribute('aria-labelledby',resultsHeading.id);
    const totalsText=element('p',results);
    const reportDetails=element('p',results);
    const cardsGrid=element('div',results);
    cardsGrid.className='results';
    const resultsActions=row(results);
    let cardsShown=0;
    const moreCards=action(resultsActions,'显示更多卡片',showMoreCards);
    action(resultsActions,'关闭',()=>results.close());
    function showMoreCards(){
      const from=cardsShown;
      cardsShown=Math.min(from+12,lastResult.cards.length);
      for(const person of lastResult.cards.slice(from,cardsShown)){
        const tile=action(cardsGrid,'',()=>{
          prepareNext();
          renderPerson(person,'binder');
          results.close();
        });
        tile.className='tile';
        const grade=RARITIES[person.tier].key;
        tile.dataset.tier=grade;
        const image=element('canvas',tile);
        image.width=336;
        image.height=176;
        image.setAttribute('aria-hidden','true');
        element('strong',tile,nameOf(person));
        element('small',tile,grade+(person.historical?' · 名人':''));
        try{portrait(image,person);}catch(error){image.hidden=true;console.warn('Card preview unavailable',error);}
      }
      moreCards.hidden=cardsShown>=lastResult.cards.length;
    }
    function showResults(){
      if(!lastResult||run||results.open)return;
      const {mode,reason,opened,started,startLevel,endLevel,totalCards,cards}=lastResult;
      resultsHeading.textContent=mode==='auto'?'养号报告':'开包结果';
      totalsText.textContent=batchSummary(lastResult)+' · '+reason;
      const notes=[];
      if(mode==='auto'){
        const elapsed=Math.round((lastResult.ended-started)/1000);
        notes.push('运行 '+Math.floor(elapsed/60)+' 分 '+elapsed%60+' 秒','等级 '+startLevel+' → '+endLevel);
      }
      if(totalCards>cards.length)notes.push('显示最近 '+cards.length+' / '+totalCards+' 张');
      if(!opened)notes.push('本轮没有开包');
      reportDetails.textContent=notes.join(' · ');
      reportDetails.hidden=!notes.length;
      cardsGrid.replaceChildren();
      cardsShown=0;
      results.showModal();
      showMoreCards();
    }
    function batchSummary(batch){
      return '已开 '+batch.opened+' 包 · 新增 '+batch.added+' 张 · '+batch.tiers[3]+' 张 SSR · '+batch.tiers[4]+' 张 UR · '+batch.famous.size+' 位名人';
    }
    function updateRunControls(){
      autoStart.disabled=manualStart.disabled=!!run;
      autoStop.disabled=run?.mode!=='auto';
      manualStop.disabled=run?.mode!=='manual';
      reopen.disabled=!!run||!lastResult;
    }
    function start(mode){
      assertIdle();
      if(screen!=='home'||dialog.open)throw Error('请先返回游戏主页并关闭弹窗');
      const max=amount.valueAsNumber;
      if(mode==='manual'&&(!Number.isSafeInteger(max)||!amount.checkValidity()))throw Error('请输入有效的开包数量');
      if(mode==='manual'&&!ownedPacks().length)throw Error('当前库存没有卡包');
      run={mode,max:mode==='manual'?max:Infinity,pack:mode==='manual'?manualPack.value:'*',
        animate:mode==='manual'&&playback.value==='animation',speed:Number(speed.value),opened:0,added:0,
        cards:[],totalCards:0,tiers:[0,0,0,0,0],famous:new Set(),lastClaim:0,started:Date.now(),startLevel:save.level.lv};
      if(mode==='auto')autoStatus.textContent='运行中';
      updateRunControls();
      tick();
    }
    function requestStop(mode){
      if(run?.mode!==mode)return;
      if(run.pending){run.stopReason='手动停止';note('当前包播完后停止');}
      else finish('手动停止');
    }
    function finish(reason){
      clearTimeout(timer);
      helperPlayback=null;
      setPlaybackSpeed(1);
      const completed=run;
      run=null;
      if(!completed)return;
      const text=batchSummary(completed)+' · '+reason;
      if(completed.mode==='auto')autoStatus.textContent=text;
      resumeName.hidden=true;
      if(completed.mode==='auto'||completed.opened)lastResult={...completed,reason,ended:Date.now(),endLevel:save.level.lv};
      refresh();
      note(text);
      if(completed.mode==='auto'||completed.opened)showResults();
    }
    function setPlaybackSpeed(speed){
      helperSpeed=speed;
      document.documentElement.style.setProperty('--helper-speed',speed);
    }
    function claimDueRewards(){
      if(chestShown()>0)openChest();
      if(chestBusy||save.level.lv<2)return;
      const market=marketState();
      if(baseLeft(market)&&goldTaken(market)&&market.claimed.length===market.offers.length)return;
      renderMarket(market);
      byId('marketView').querySelectorAll('[data-base]:not(:disabled),[data-free]:not(:disabled),[data-claim]:not(:disabled)').forEach(button=>button.click());
    }
    function cardNameFor(key){
      if(!['past','namesake'].includes(key.split(':')[0]))return '';
      const prepared=save.pending?.pack===key?save.pending:save.parked?.[key];
      if(prepared?.name)return prepared.name;
      return nameInput.value.trim()||null;
    }
    function openBatch(key,name){
      if(save.currentPack!==key){
        parkPending();
        save.currentPack=key;
        pastName='';
      }
      if(namePackKind()&&!pending)pastName=name;
      dismissGuide();
      createPending();
      const batch={collection:new Set(save.keys),started:Date.now()};
      if(run.animate){
        if(pack3d.packKey!==key)syncCurrentPack();
        run.pending=batch;
        helperPlayback=batch;
        setPlaybackSpeed(run.speed);
        animateTear();
        return;
      }
      helperQuick=batch;
      try{setTear(1);finishPack();}finally{helperQuick=null;}
      if(!batch.cards)throw Error('游戏没有完成本包结算');
      recordBatch(batch);
    }
    function recordBatch(batch){
      run.opened++;
      for(const person of batch.cards){
        run.cards.push(person);
        run.totalCards++;
        run.tiers[person.tier]++;
        if(person.historical)run.famous.add(person.id);
        const key=personKey(person);
        if(batch.collection.has(key))continue;
        batch.collection.add(key);
        run.added++;
        meta.origins[key]='抽卡';
      }
      if(run.mode==='auto'&&run.cards.length>120)run.cards.splice(0,run.cards.length-120);
      persistMeta();
      const text=batchSummary(run);
      if(run.mode==='auto')autoStatus.textContent=text;
      else note(text);
    }
    function later(delay){timer=setTimeout(tick,delay);}
    function tick(){
      try{
        if(!run||run.waitingName)return;
        if(!levelDialog.hidden)byId('levelDialogOk')?.click();
        if(run.pending){
          const batch=run.pending;
          if(batch.cards&&!batch.recorded){recordBatch(batch);batch.recorded=true;}
          if(screen==='result'&&resultSource==='home'){
            if(dialog.open)return finish('已暂停，游戏有弹窗等待处理');
            if(canAdvanceResult())advanceResult();
            return later(70);
          }
          if(opening)return later(70);
          if(screen!=='home'||!batch.recorded){
            if(Date.now()-batch.started>3000)return finish('游戏动画中断');
            return later(70);
          }
          run.pending=null;
          helperPlayback=null;
          setPlaybackSpeed(1);
        }
        if(run.stopReason||run.opened>=run.max)return finish(run.stopReason||'达到设定包数');
        if(screen!=='home'||dialog.open)return finish('已暂停，游戏页面已切换或有弹窗');
        if(chestBusy||opening||grip||swapping)return later(150);
        if(run.mode==='auto'&&Date.now()-run.lastClaim>=2000){
          claimDueRewards();
          run.lastClaim=Date.now();
          if(chestBusy)return later(150);
        }
        const key=run.pack==='*'
          ?(save.packs[save.currentPack]?save.currentPack:ownedPacks()[0])
          :(save.packs[run.pack]?run.pack:null);
        if(!key){
          if(run.mode==='manual')return finish('可用库存已开完');
          autoStatus.textContent=batchSummary(run)+' · 等待下一轮奖励';
          return later(1000);
        }
        const name=cardNameFor(key);
        if(name===null){
          run.waitingName=true;
          panel.open=true;
          activate(1);
          resumeName.hidden=false;
          nameInput.focus();
          note('请填写姓名包使用的姓名，然后继续');
          return;
        }
        openBatch(key,name);
        later(run.animate?70:100);
      }catch(error){finish(error.message);}
    }

    const searchPeople=field(peoplePage,'搜索姓名','search');
    const personSelect=field(peoplePage,'匹配人物','select');
    const ownership=element('p',peoplePage);
    const peopleActions=row(peoplePage);
    const addPerson=action(peopleActions,'补卡',()=>{
      const id=Number(personSelect.value);
      if(roster.has(id))addPeople([id]);
    });
    const addAll=action(peopleActions,'一键补齐',async()=>{
      const owned=ownedPeople();
      const missing=[...roster.keys()].filter(id=>!owned.has(id));
      if(missing.length&&await approve('为 '+missing.length+' 位尚未拥有的名人各补一张卡？','补齐'))addPeople(missing);
    });
    function ownedPeople(){
      return new Set(save.keys.map(key=>Number(key.split(':')[0])).filter(id=>roster.has(id)));
    }
    function renderPeople(){
      const owned=ownedPeople();
      const query=searchPeople.value.trim().toLowerCase();
      const matches=[...roster.values()].filter(person=>!query||[person[1],person[16]].some(name=>name?.toLowerCase().includes(query)));
      choices(personSelect,[['','请选择名人'],...matches.map(person=>[person[0],person[1]+(owned.has(person[0])?' · 已拥有':'')])]);
      if(query&&matches.length&&!personSelect.value)personSelect.value=String(matches[0][0]);
      personSelect.disabled=!matches.length;
      const selected=Number(personSelect.value);
      addPerson.disabled=!roster.has(selected)||owned.has(selected);
      addAll.disabled=owned.size>=roster.size;
      ownership.textContent='已拥有 '+owned.size+' / '+roster.size+' 位名人'+(query&&!matches.length?' · 无匹配':'');
    }
    function addPeople(ids){
      assertIdle();
      const owned=ownedPeople();
      const keys=ids.filter(id=>!owned.has(id)).map(id=>id+':'+Math.min(480,Math.floor(identityOf(id).maxAge*.6)));
      if(!keys.length)return;
      const title=keys.length===1?'补卡 '+roster.get(Number(keys[0].split(':')[0]))[1]:'一键补齐 '+keys.length+' 位名人';
      pushUndo({type:'cards',title,keys});
      for(const key of keys){save.keys.push(key);meta.origins[key]='助手补入';}
      commit();
      persistMeta();
      note('已补入 '+keys.length+' 张名人卡');
    }
    searchPeople.oninput=personSelect.onchange=renderPeople;
    const newSaveName=field(files,'新存档名','text');
    newSaveName.className='new-name';
    newSaveName.maxLength=40;
    const fileActions=row(files);
    const slotRows=table(files,'名称与进度','操作');
    function describe(game){
      const packs=Object.values(game.packs||{}).reduce((sum,count)=>sum+count,0);
      return '等级 '+(game.level?.lv||1)+' · 图鉴 '+(game.keys?.length||0)+' 张 · 卡包 '+packs;
    }
    function renderSaves(){
      slotRows.replaceChildren();
      const book=slots();
      for(const [name,snapshot] of book){
        const tr=element('tr',slotRows),info=element('td',tr);
        const input=element('input',info);
        input.type='text';
        input.className='slot-name';
        input.value=name;
        input.maxLength=40;
        input.setAttribute('aria-label','存档名称 '+name);
        input.onkeydown=event=>{if(event.key==='Enter')input.blur();};
        input.onchange=()=>{
          try{
            const next=input.value.trim();
            if(next!==name)renameSave(name,next);
            else input.value=name;
          }catch(error){input.value=name;note(error.message);}
        };
        element('small',info,describe(JSON.parse(snapshot.raw)||{}));
        const controls=row(element('td',tr));
        action(controls,'载入',()=>replaceSave(snapshot,'载入 '+name));
        action(controls,'删除',()=>{
          assertIdle();
          pushUndo({type:'slot',title:'删除存档 '+name,name,before:snapshot});
          const current=slots();
          current.delete(name);
          localStorage.setItem(slotsKey,JSON.stringify(Object.fromEntries(current)));
          renderSaves();
          note('已删除「'+name+'」');
        });
      }
      if(!book.size){
        const cell=element('td',element('tr',slotRows),'暂无保存的存档');
        cell.colSpan=2;
      }
    }
    function renameSave(name,next){
      assertIdle();
      const book=slots();
      if(!next)throw Error('存档名称不能为空');
      if(book.has(next))throw Error('已有同名存档');
      if(!book.has(name))throw Error('该存档已不存在');
      const renamed=new Map([...book].map(([key,snapshot])=>[key===name?next:key,snapshot]));
      pushUndo({type:'rename',title:'存档改名 '+name+' → '+next,name:next,previousName:name});
      localStorage.setItem(slotsKey,JSON.stringify(Object.fromEntries(renamed)));
      renderSaves();
      note('已改名为「'+next+'」');
    }
    const saveButton=action(fileActions,'保存当前进度',async()=>{
      assertIdle();
      const name=newSaveName.value.trim();
      if(!name){newSaveName.focus();throw Error('请填写新存档名');}
      const before=slots().get(name);
      if(before&&!await approve('覆盖「'+name+'」？','覆盖存档'))return;
      assertIdle();
      const book=slots();
      pushUndo({type:'slot',title:'保存存档 '+name,name,before:book.get(name)||null});
      book.set(name,snapshotSave());
      localStorage.setItem(slotsKey,JSON.stringify(Object.fromEntries(book)));
      newSaveName.value='';
      renderSaves();
      note('已保存「'+name+'」');
    });
    newSaveName.onkeydown=event=>{if(event.key==='Enter')saveButton.click();};
    action(fileActions,'导入',()=>{
      assertIdle();
      const input=document.createElement('input');
      input.type='file';
      input.accept='.json';
      input.onchange=async()=>{
        try{
          if(!input.files.length)return;
          const data=JSON.parse(await input.files[0].text());
          if(data.format!=='100b-save-1'||!data.game)throw Error('请选择助手导出的存档文件');
          const imported=data.meta||emptyMeta();
          if(!imported.origins||!Array.isArray(data.game.keys))throw Error('无法识别该存档');
          for(const key of data.game.keys)imported.origins[key]??='导入时已有';
          await replaceSave({raw:JSON.stringify(data.game),meta:imported,language:data.language},'导入存档');
        }catch(error){note(error.message);}
      };
      input.click();
    });
    action(fileActions,'导出',()=>{
      const data={format:'100b-save-1',game:save,meta,language:localStorage.getItem(languageKey)};
      const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
      const link=document.createElement('a');
      link.href=url;
      link.download='100b-save.json';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(url),3000);
    });
    action(files,'清空当前进度',()=>replaceSave({raw:null,language:localStorage.getItem(languageKey)},'清空当前进度'));

    function refresh(){
      updateUndo();
      updateRunControls();
      if(activeTab===0)renderStock();
      if(activeTab===1)choices(manualPack,[['*','按现有库存顺序'],...ownedPacks().map(key=>[key,packLabel(key)+' × '+save.packs[key]])]);
      if(activeTab===2)renderPeople();
      if(activeTab===3)renderSaves();
    }
    filterCatalog();
    activate(1);
    note(describe(save));
  }
})();
