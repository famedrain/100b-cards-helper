// ==UserScript==
// @name         100B 抽卡与存档助手
// @namespace    local.100b
// @version      5.3
// @match        https://100bcards.com/*
// @grant        none
// @run-at       document-start
// ==/UserScript==
(() => {
  'use strict';
  if(window.top!==window || window.__cardsHelperBoot) return;
  window.__cardsHelperBoot=true;
  const fallbackKey='100b-original-on-next-load';
  const startKey='100b-helper-start-once';
  let requested=false,reason='';
  try{
    requested=sessionStorage.getItem(startKey)==='1';
    reason=sessionStorage.getItem(fallbackKey)||'';
    sessionStorage.removeItem(startKey);
    sessionStorage.removeItem(fallbackKey);
  }catch(error){
    requested=false;
    reason='浏览器禁止助手存取会话设置。';
  }

  function showLauncher(message){
    const show=()=>{
      if(!document.getElementById('pouch')||document.getElementById('cardsHelperStart'))return;
      const host=document.createElement('aside');
      host.id='cardsHelperStart';
      host.style.cssText='position:fixed;top:8px;right:8px;z-index:99999;padding:8px;background:#292622;color:#fff;border-radius:8px;font:14px system-ui;max-width:calc(100vw - 16px)';
      const status=document.createElement('div');
      status.setAttribute('role','status');
      status.textContent=message||'';
      status.hidden=!message;
      const button=document.createElement('button');
      button.type='button';
      button.textContent='启动抽卡助手';
      button.style.cssText='padding:6px 10px;border:1px solid #88715b;border-radius:6px;background:#433a30;color:inherit;font:inherit';
      button.onclick=()=>{
        try{
          sessionStorage.setItem(startKey,'1');
          button.disabled=true;
          location.reload();
        }catch(error){
          status.hidden=false;
          status.textContent='无法启动助手：'+error.message;
        }
      };
      host.append(status,button);
      document.body.append(host);
    };
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',show,{once:true});
    else show();
  }
  if(!requested||reason||document.getElementById('pouch')){
    showLauncher(reason||(requested?'助手需要在文档开始时运行，请检查油猴设置。':''));
    return;
  }

  function openOriginal(error){
    console.warn('100B helper startup failed',error);
    try{sessionStorage.setItem(fallbackKey,(error.message||'助手未能加载')+'。已返回原版游戏。');}
    finally{location.reload();}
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
      const settlement=game.textContent.slice(from,at);
      const nativeCollect='const person=collectPendingPack(batchOpening);';
      const modern=settlement.includes(nativeCollect);
      const legacy=/storeSave\(\);\s*counters\(\);/.test(settlement);
      if(at<0||at>end||end<0||tail<end||(!modern&&!legacy))throw Error('本页结算结构已更新，请先更新助手');
      let source=game.textContent;
      const hooks=[
        ['(motion.matches?240:760)*(1-from)','helperDuration((motion.matches?240:760)*(1-from))'],
        ['},motion.matches?45:470);','},helperDuration(motion.matches?45:470));'],
        ['{duration:220,easing:', '{duration:helperDuration(220),easing:'],
        ['revealTimers.push(setTimeout(run,ms))','revealTimers.push(setTimeout(run,helperDuration(ms)))'],
        ['  const reveal=animate&&','  const helperShortRare=helperUseShortRare(p,source,animate);\n  if(helperShortRare)animate=false;\n  const reveal=animate&&'],
        ["  ctaRow.classList.toggle('waiting',reveal);","  ctaRow.classList.toggle('waiting',reveal);\n  if(helperShortRare){cardStage.classList.add('helper-rare-reveal');card.classList.add('helper-rare-flip');sfx('flip');}"],
        ['function burstFx(rect,tier){','function burstFx(rect,tier){if(helperPlayback?.muteRarePack&&tier>=3)return;'],
        ['if(motion.matches||(progress<=0&&!motes.length))return;','if(helperPlayback?.muteRarePack||motion.matches||(progress<=0&&!motes.length))return;'],
        ['const glow=Math.min(tier>=2?1:.72,p*3.2);','const glow=helperPlayback?.muteRarePack?0:Math.min(tier>=2?1:.72,p*3.2);'],
        ['pack3d.glow=PACK_GLOW[tier];','pack3d.glow=helperPlayback?.muteRarePack?[0,0,0]:PACK_GLOW[tier];'],
        ['if(now-sparkAt>28){','if(!helperPlayback?.muteRarePack&&now-sparkAt>28){'],
        ['const kind=packKind(key);\n  if(kind.famous)return {person:drawFamousPack(kind)', 'const kind=helperOrdinaryKind(key,packKind(key));\n  if(kind.famous)return {person:drawFamousPack(kind)'],
        ['const pool=rng()<kind.famous.urChance?ur:regular;','const pool=helperFamousPool(kind,rng,ur,regular);'],
        ['const r=randomFor(a,b),tier=rollCardTier(NAME_PACK_WEIGHTS,r);','const r=randomFor(a,b),tier=rollCardTier(helperNameWeights("past"),r);'],
        ['id&&Math.random()<.01','id&&Math.random()<helperNamesakeChance()'],
        ['const weights=urPityWeights(NAME_PACK_WEIGHTS,save.level.lv);','const original=helperNameWeights("namesake"),weights=urPityWeights(original,save.level.lv);'],
        ['tier===4&&weights!==NAME_PACK_WEIGHTS','tier===4&&weights!==original'],
        ['grip.active=true;\n    createPending();','grip.active=true;\n    helperPrepareClickedPack();'],
        ['cancelTearFrame();\n  createPending();\n  animateTear();','cancelTearFrame();\n  helperPrepareClickedPack();\n  animateTear();'],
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
        if(helperBatch){
          helperBatch.cards=[person,...revealQueue];
        }
        if(helperQuick){
          pending=null;opening=false;revealQueue=[];pouch.removeAttribute('aria-busy');
          setTear(0);${modern?'':'chargeQueue.length=0;'}shownFromSave();renderLevel();syncCurrentPack();checkTrophies();return;
        }
      `;
      const prefix=source.slice(0,at);
      const patchedPrefix=modern
        ?prefix.slice(0,from)+settlement.replace(nativeCollect,'const person=collectPendingPack(batchOpening||!!helperQuick);')
        :prefix;
      source=patchedPrefix+fastBranch+source.slice(at,tail)+'\n('+workbench.toString()+')();\n'+source.slice(tail);
      for(const [before,after] of hooks){
        if(!source.includes(before))throw Error('游戏版本已更新，助手需适配');
        source=source.replace(before,after);
      }
      const trophyHook=/function\s+renderTrophies\s*\(\s*states\s*=\s*trophyStates\s*\(\s*\)\s*\)\s*\{/;
      const trophyAvailable=trophyHook.test(source);
      if(trophyAvailable)source=source.replace(trophyHook,'$&states=helperTrophyView(states);');
      const helpers=`
        let helperQuick=null,helperPlayback=null,helperSpeed=1,helperOdds=null;
        function helperOddsEnabled(){
          return sessionStorage.getItem('100b-helper-odds-enabled')!=='0';
        }
        function helperPreparePack(setting){
          const key=save.currentPack;
          const prepared=!!(pending&&save.pending?.pack===key||save.parked?.[key]);
          helperOdds=setting&&!prepared?setting:null;
          try{createPending();}finally{helperOdds=null;}
          return {custom:!!setting&&!prepared,prepared:!!setting&&prepared};
        }
        function helperPrepareClickedPack(){
          const kind=save.currentPack.split(':')[0];
          let setting;
          try{
            if(helperOddsEnabled()){
              const stored=JSON.parse(localStorage.getItem('100b-helper-odds-v1'));
              if(stored&&Object.hasOwn(stored,kind))setting=stored[kind];
            }
          }catch(error){console.warn('Invalid custom odds',error);}
          helperPreparePack(setting);
        }
        function helperOrdinaryKind(key,kind){
          return helperOdds?.type==='ordinary'&&helperOdds.kind===key.split(':')[0]
            ?{...kind,weights:helperOdds.weights}:kind;
        }
        const helperFamousPoolCache=new Map();
        function helperFamousTierPools(kind){
          if(!helperFamousPoolCache.has(kind)){
            helperFamousPoolCache.set(kind,[...kind.famous.regularTiers,4]
              .map(tier=>[tier,famousPackPool([tier],kind.groups)]));
          }
          return helperFamousPoolCache.get(kind);
        }
        function helperFamousPool(kind,rng,ur,regular){
          const custom=helperOdds?.type==='famous'&&PACK_KINDS[helperOdds.kind]===kind?helperOdds:null;
          if(Array.isArray(custom?.weights)){
            const pools=helperFamousTierPools(kind).filter(([tier,pool])=>pool.length&&custom.weights[tier]>0);
            if(pools.length)return weighted(pools.map(([tier,pool])=>[custom.weights[tier],pool]),rng);
          }
          return rng()<(custom?.ur!=null?custom.ur/100:kind.famous.urChance)?ur:regular;
        }
        function helperNameWeights(kind){
          return helperOdds?.kind===kind?helperOdds.weights:NAME_PACK_WEIGHTS;
        }
        function helperNamesakeChance(){
          return helperOdds?.kind==='namesake'?helperOdds.match/100:.01;
        }
        function helperUseShortRare(person,source,animate){
          if(!helperPlayback||source!=='home'||!animate||person.tier<3)return false;
          helperPlayback.readUntil=performance.now()+Math.max(425,helperDuration(650));
          return true;
        }
        const helperPerfectTrophiesAvailable=${trophyAvailable};
        function helperReload(){
          sessionStorage.setItem('100b-helper-start-once','1');
          location.reload();
        }
        function helperDuration(ms){return ms/helperSpeed;}
        function helperQuiet(){return localStorage.getItem('100b-helper-quiet')==='1';}
        function helperTrophyView(states){
          let perfect=false;
          try{perfect=JSON.parse(localStorage.getItem('100b-helper-library-v3'))?.perfectTrophies===true;}catch{}
          if(!perfect)return states;
          const totalId='total';
          const full=(state,value=state.value)=>{
            const reached=state.track.steps.length,level=reached-1,target=state.track.steps[level][0];
            return {...state,value:Math.max(value,target),reached,done:true,level,target,ratio:1};
          };
          const completed=states.filter(state=>state.track.id!==totalId)
            .map(state=>state.track.retired?state:full(state));
          const total=states.find(state=>state.track.id===totalId);
          if(total)completed.push(full(total,completed.reduce((sum,state)=>sum+state.reached,0)));
          return completed;
        }
        function helperDismissLevel(){
          levelFrom=levelDialogFrom=levelDialogTo=null;
          levelDialog.classList.remove('in');
          if(!levelDialog.hidden)levelDialog.hidden=true;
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
      const shortReveal=doc.createElement('style');
      shortReveal.textContent=`
        .card-stage.helper-rare-reveal .aura,
        .card-stage.helper-rare-reveal .pool,
        .card-stage.helper-rare-reveal .twinkles,
        .card-stage.helper-rare-reveal .ur-motes{display:none}
        .card.helper-rare-flip .card-body{animation:helper-rare-flip .24s ease-out both}
        @keyframes helper-rare-flip{from{opacity:.7;transform:perspective(600px) rotateY(-22deg)}to{opacity:1;transform:perspective(600px) rotateY(0)}}
        @media(prefers-reduced-motion:reduce){.card.helper-rare-flip .card-body{animation:none}}
      `;
      doc.head.append(shortReveal);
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
    const oddsKey='100b-helper-odds-v1';
    const oddsEnabledKey='100b-helper-odds-enabled';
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
      nav,.row,.toolbar{display:flex;align-items:center;gap:7px;flex-wrap:wrap}nav button{flex:1;padding-inline:5px}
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
      .stock-scroll{max-height:min(40vh,320px);overflow-y:auto;overscroll-behavior:contain;scrollbar-gutter:stable}
      .stock-scroll table{margin-block:0}
      .stock-scroll th{position:sticky;top:0;background:#292622;z-index:1}
      .speed-presets button{min-height:32px}
      .odds-grid{display:grid;gap:4px;margin-block:8px}
      .odds-slider{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:2px 10px}
      .odds-slider input{grid-column:1/-1;min-height:24px;padding:0;accent-color:#dda95c;cursor:pointer}
      .odds-slider output{width:auto;min-height:0;margin:0;text-align:right;font-variant-numeric:tabular-nums}
      .odds-slider[hidden]{display:none}
      .odds-grid[hidden]{display:none}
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
    const warehouse=tab('仓库'),drawPage=tab('抽卡'),oddsPage=tab('概率'),peoplePage=tab('名人'),files=tab('存档');

    const quietLabel=element('label',toolbar);
    const quiet=element('input',quietLabel);
    quiet.type='checkbox';
    quiet.checked=helperQuiet();
    quietLabel.append('免打扰（屏蔽升级、成就提示）');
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

    function nativeBatchRunning(){
      return typeof batchOpening!=='undefined'&&batchOpening;
    }
    function assertIdle(){
      if(resolveDecision)throw Error('请先处理面板中的确认事项');
      if(run||opening||grip||swapping||chestBusy||nativeBatchRunning())throw Error('请先结束当前开包或领奖');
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
      if(!await approve(title+'\n'+describe(data||{},snapshot.meta)+'\n替换当前进度？可通过顶部撤销。','替换进度'))return;
      assertIdle();
      const previous=undoStack;
      pushUndo({type:'save',title,before:snapshotSave()});
      try{applySnapshot(snapshot);}catch(error){storeUndo(previous);throw error;}
      helperReload();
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
        helperReload();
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
    const stockSearch=field(warehouse,'搜索已有卡包','search');
    const stockHead=element('p',warehouse);
    const stockScroll=element('div',warehouse);
    stockScroll.className='stock-scroll';
    stockScroll.tabIndex=0;
    stockScroll.setAttribute('aria-label','已有卡包列表');
    const stockRows=table(stockScroll,'卡包与库存','调整数量');
    stockSearch.oninput=()=>{stockScroll.scrollTop=0;renderStock();};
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
      const all=ownedPacks(),query=stockSearch.value.trim().toLowerCase();
      const keys=all.filter(key=>!query||(packLabel(key)+key).toLowerCase().includes(query));
      const present=new Set(keys);
      stockHead.textContent=query?'找到 '+keys.length+' / '+all.length+' 种卡包':'已有 '+all.length+' 种卡包';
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
    element('small',automatic,'自动领取到期奖励并开包。养号开包始终使用游戏原概率，开完库存后等待下一轮奖励。');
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
    const speedControls=element('div',manual);
    const speed=field(speedControls,'连播倍速（0.25×–20×）','number');
    Object.assign(speed,{min:.25,max:20,step:'any',value:1,required:true});
    const presets=row(speedControls);
    presets.classList.add('speed-presets');
    for(const factor of [1,2,4])action(presets,factor+'×',()=>{speed.value=factor;});
    playback.onchange=()=>{speedControls.hidden=playback.value==='quick';};
    const manualOddsStatus=element('small',manual);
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
      if(lastResult.customPacks)notes.push(lastResult.customPacks+' 包使用自定义概率');
      if(lastResult.preparedPacks)notes.push(lastResult.preparedPacks+' 包沿用预抽结果');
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
      const animate=mode==='manual'&&playback.value==='animation';
      if(animate&&!speed.checkValidity())throw Error('请输入 0.25 到 20 之间的倍速');
      const custom=mode==='manual'&&applyOdds.checked?Object.fromEntries(readOdds()):null;
      run={custom,customPacks:0,preparedPacks:0,mode,max:mode==='manual'?max:Infinity,pack:mode==='manual'?manualPack.value:'*',
        animate,speed:animate?speed.valueAsNumber:1,opened:0,added:0,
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
      const prepared=helperPreparePack(run.custom?.[key.split(':')[0]]);
      const batch={collection:new Set(save.keys),started:Date.now(),...prepared};
      if(run.animate){
        if(pack3d.packKey!==key)syncCurrentPack();
        batch.muteRarePack=glowTier()>=3;
        run.pending=batch;
        helperPlayback=batch;
        if(batch.muteRarePack){
          clearTransientFx();
          clearMouthFx();
        }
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
      if(batch.custom)run.customPacks++;
      if(batch.prepared)run.preparedPacks++;
      for(const person of batch.cards){
        run.cards.push(person);
        run.totalCards++;
        run.tiers[person.tier]++;
        if(person.historical)run.famous.add(person.id);
        const key=personKey(person);
        if(batch.collection.has(key))continue;
        batch.collection.add(key);
        run.added++;
        meta.origins[key]=batch.custom?'自定义概率抽卡':'抽卡';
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
        if(nativeBatchRunning())return finish('已停止，游戏正在执行基础包连抽');
        if(!levelDialog.hidden)byId('levelDialogOk')?.click();
        if(run.pending){
          const batch=run.pending;
          if(batch.cards&&!batch.recorded){recordBatch(batch);batch.recorded=true;}
          if(screen==='result'&&resultSource==='home'){
            if(dialog.open)return finish('已暂停，游戏有弹窗等待处理');
            if(performance.now()>=(batch.readUntil||0)&&canAdvanceResult())advanceResult();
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

    const oddsTypes=[
      ['ordinary','基础包、普通包及其他非名人包'],
      ['famous','名人包'],
      ['namesake','同名之缘包'],
      ['past','前世回忆包']
    ];
    const applyOdds=field(oddsPage,' 应用已保存的自定义概率','checkbox');
    applyOdds.checked=helperOddsEnabled();
    applyOdds.onchange=()=>{
      sessionStorage.setItem(oddsEnabledKey,applyOdds.checked?'1':'0');
      renderManualOdds();
    };
    element('small',oddsPage,'直接点击、拖开卡包和助手手动批量开包时生效。自动养号和官网的基础包连抽使用游戏规则。');
    element('small',oddsPage,'同包型的不同张数共用设置。未设置的包型使用游戏规则，已预抽的包按原结果结算。');
    const oddsType=field(oddsPage,'卡包类型','select');
    const oddsPack=field(oddsPage,'包型','select');
    choices(oddsType,oddsTypes);
    const oddsGrid=element('div',oddsPage);
    oddsGrid.className='odds-grid';
    const weightFields=RARITIES.map(rarity=>slider(oddsGrid,rarity.key));
    const matchChance=slider(oddsPage,'名字命中名人时，抽本人的概率');
    let weightAnchor=null,allowedWeightIndices=[0,1,2,3,4];
    weightFields.forEach((input,index)=>{input.oninput=()=>balanceWeights(index);});
    function slider(parent,title){
      const input=field(parent,title,'range');
      input.parentElement.classList.add('odds-slider');
      Object.assign(input,{min:0,max:100,step:.01});
      input.before(document.createElement('output'));
      input.oninput=()=>showSliderValue(input);
      return input;
    }
    function showSliderValue(input){
      const text=input.value+'%';
      input.previousElementSibling.textContent=text;
      input.setAttribute('aria-valuetext',text);
    }
    function setSlider(input,value){
      input.value=value;
      showSliderValue(input);
    }
    function balanceWeights(index){
      if(!allowedWeightIndices.includes(index))return;
      if(weightAnchor?.index!==index)weightAnchor={index,points:weightFields.map(percentPoints)};
      const selected=percentPoints(weightFields[index]);
      const others=allowedWeightIndices.filter(i=>i!==index);
      if(!others.length){
        setSlider(weightFields[index],100);
        return;
      }
      const balance=allocatePoints(others.map(i=>weightAnchor.points[i]),10000-selected);
      setSlider(weightFields[index],selected/100);
      others.forEach((i,offset)=>setSlider(weightFields[i],balance[offset]/100));
    }
    const oddsHint=element('small',oddsPage);
    const oddsControls=row(oddsPage);
    const oddsStatus=element('p',oddsPage);
    oddsStatus.setAttribute('role','status');

    function readOdds(){
      const value=read(oddsKey,{});
      return new Map(Object.entries(value));
    }
    function kindType(key,kind){
      if(key==='past'||key==='namesake')return key;
      return kind.famous?'famous':'ordinary';
    }
    function allocatePoints(weights,points){
      const sum=weights.reduce((total,value)=>total+value,0);
      const apportioned=weights.map(value=>points*(sum?value/sum:1/weights.length));
      const allocated=apportioned.map(Math.floor);
      const byRemainder=allocated.map((value,index)=>[index,apportioned[index]-value]);
      byRemainder.sort((a,b)=>b[1]-a[1]);
      const remainder=points-allocated.reduce((total,value)=>total+value,0);
      for(let i=0;i<remainder;i++)allocated[byRemainder[i][0]]++;
      return allocated;
    }
    function percentPoints(input){return Math.round(input.valueAsNumber*100);}
    function renderManualOdds(){
      const stored=readOdds(),pack=manualPack.value;
      const configured=pack==='*'?stored.size>0:stored.has(pack.split(':')[0]);
      manualOddsStatus.textContent=applyOdds.checked&&configured
        ?(pack==='*'?'本轮概率：有设置的包型使用自定义概率':'本轮概率：使用自定义设置')
        :'本轮概率：使用游戏规则';
    }
    manualPack.onchange=renderManualOdds;
    function populateOddsPacks(){
      choices(oddsPack,Object.entries(PACK_KINDS).filter(([key,kind])=>kindType(key,kind)===oddsType.value)
        .map(([key,kind])=>[key,kind.name]));
      oddsPack.parentElement.hidden=oddsType.value==='past'||oddsType.value==='namesake';
      populateOdds();
    }
    function nativeFamousWeights(kind,urChance){
      const people=new Map();
      for(const [tier,pool] of helperFamousTierPools(kind)){
        if(tier===4)continue;
        for(const {identity,months} of pool){
          if(!people.has(identity.id))people.set(identity.id,[]);
          people.get(identity.id)[tier]=months;
        }
      }
      const weights=[0,0,0,0,urChance];
      for(const ages of people.values()){
        const total=ages.reduce((sum,count)=>sum+count,0);
        ages.forEach((months,tier)=>{weights[tier]+=(1-urChance)*months/total/people.size;});
      }
      return weights;
    }
    function populateOdds(){
      const type=oddsType.value,key=oddsPack.value,kind=PACK_KINDS[key];
      if(!kind)return;
      const stored=readOdds(),entry=stored.get(key);
      weightAnchor=null;
      matchChance.parentElement.hidden=type!=='namesake';
      allowedWeightIndices=type==='famous'
        ?helperFamousTierPools(kind).filter(([,pool])=>pool.length).map(([tier])=>tier)
        :[0,1,2,3,4];
      const original=type==='famous'
        ?nativeFamousWeights(kind,entry?.ur!=null?entry.ur/100:kind.famous.urChance)
        :kind.weights;
      const weights=entry?.weights??original;
      const normalized=allocatePoints(allowedWeightIndices.map(i=>weights[i]||0),10000);
      weightFields.forEach((input,index)=>{
        const position=allowedWeightIndices.indexOf(index);
        input.parentElement.hidden=position<0;
        input.disabled=position<0;
        setSlider(input,position<0?0:normalized[position]/100);
      });
      setSlider(matchChance,entry?.match??1);
      const hints={
        ordinary:'拖动任一档，其余档自动配平至 100%。首抽、保底和候选不足时的回退仍会影响最终结果。',
        famous:'此包可出 '+allowedWeightIndices.map(i=>RARITIES[i].key).join('、')+'。自定义时先抽稀有度，再从对应名人池选人物和年龄。',
        namesake:'五档自动配平至 100%，用于常规同名卡。「抽本人」是独立分支，只在名字匹配内置历史人物时尝试。',
        past:'五档自动配平至 100%。修改后可能改变姓名对应的前世卡。同一版本、同一姓名和同一套权重仍会得到相同结果。'
      };
      oddsHint.textContent=hints[type];
      oddsStatus.textContent=(entry?'此包型已保存自定义设置':'此包型使用游戏规则')+' · 共设置 '+stored.size+' 种包型';
    }
    oddsType.onchange=populateOddsPacks;
    oddsPack.onchange=populateOdds;
    action(oddsControls,'保存此包型',()=>{
      assertIdle();
      const type=oddsType.value,kind=oddsPack.value;
      if(!Object.hasOwn(PACK_KINDS,kind)||kindType(kind,PACK_KINDS[kind])!==type)throw Error('请选择有效包型');
      const entry={type,kind,weights:weightFields.map(input=>percentPoints(input)/100)};
      if(type==='namesake')entry.match=percentPoints(matchChance)/100;
      const stored=readOdds();
      stored.set(kind,entry);
      localStorage.setItem(oddsKey,JSON.stringify(Object.fromEntries(stored)));
      populateOdds();
      renderManualOdds();
      note('已保存「'+PACK_KINDS[kind].name+'」的概率设置');
    }).className='primary';
    action(oddsControls,'恢复游戏规则',()=>{
      assertIdle();
      const key=oddsPack.value,stored=readOdds();
      if(!stored.delete(key))return;
      localStorage.setItem(oddsKey,JSON.stringify(Object.fromEntries(stored)));
      populateOdds();
      renderManualOdds();
      note('已恢复「'+PACK_KINDS[key].name+'」的游戏规则');
    });
    populateOddsPacks();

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
    function ownedPeople(game=save){
      return new Set(game.keys.map(key=>Number(key.split(':')[0])).filter(id=>roster.has(id)));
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
    function representativeKey(id){
      return id+':'+Math.min(480,Math.floor(identityOf(id).maxAge*.6));
    }
    function addPeople(ids){
      assertIdle();
      const owned=ownedPeople();
      const keys=ids.filter(id=>!owned.has(id)).map(representativeKey);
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
    function describe(game,info){
      const packs=Object.values(game.packs||{}).reduce((sum,count)=>sum+count,0);
      return '等级 '+(game.level?.lv||1)+' · 图鉴 '+(game.keys?.length||0)+' 张 · 卡包 '+packs+(info?.perfectTrophies?' · 奖杯满档（助手）':'');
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
        element('small',info,describe(JSON.parse(snapshot.raw)||{},snapshot.meta));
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
    action(fileActions,'生成完美档',async()=>{
      if(!helperPerfectTrophiesAvailable)throw Error('当前游戏版本的奖杯界面尚未适配');
      assertIdle();
      const snapshot=snapshotSave(),game=JSON.parse(snapshot.raw);
      const owned=ownedPeople(game);
      const missing=[...roster.keys()].filter(id=>!owned.has(id));
      const tracks=TROPHY_TRACKS.filter(track=>!track.retired);
      const levels=tracks.reduce((sum,track)=>sum+track.steps.length,0);
      const preview='补入 '+missing.length+' 张名人卡，达到 '+roster.size+' / '+roster.size+' 位名人。\n'
        +tracks.length+' 项奖杯、'+levels+' 个档位将在助手中全部显示完成。\n另存为独立存档，不切换当前进度。';
      if(!await approve(preview,'生成完美档'))return;
      assertIdle();
      const book=slots();
      let name='完美档';
      for(let suffix=2;book.has(name);suffix++)name='完美档 '+suffix;
      const nextMeta=structuredClone(snapshot.meta);
      nextMeta.perfectTrophies=true;
      for(const id of missing){
        const key=representativeKey(id);
        game.keys.push(key);
        nextMeta.origins[key]='助手补入';
      }
      book.set(name,{...snapshot,raw:JSON.stringify(game),meta:nextMeta});
      const previous=undoStack;
      pushUndo({type:'slot',title:'生成 '+name,name,before:null});
      try{localStorage.setItem(slotsKey,JSON.stringify(Object.fromEntries(book)));}
      catch(error){storeUndo(previous);throw error;}
      renderSaves();
      note('已生成「'+name+'」。可从列表载入。');
    });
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
      if(activeTab===1){
        choices(manualPack,[['*','按现有库存顺序'],...ownedPacks().map(key=>[key,packLabel(key)+' × '+save.packs[key]])]);
        renderManualOdds();
      }
      if(activeTab===3)renderPeople();
      if(activeTab===4)renderSaves();
    }
    filterCatalog();
    activate(1);
    note(describe(save));
  }
})();
