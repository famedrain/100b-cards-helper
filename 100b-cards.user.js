// ==UserScript==
// @name         100B 抽卡与存档助手
// @namespace    local.100b
// @version      3.1
// @match        https://100bcards.com/*
// @grant        none
// @run-at       document-start
// ==/UserScript==
(() => {
  'use strict';
  if(window.top!==window || window.__cardsHelperBoot) return;
  window.__cardsHelperBoot=true;
  if(sessionStorage.getItem('100b-skip-once')){
    sessionStorage.removeItem('100b-skip-once');
    return;
  }
  // Stop the original parser before its game loop is installed. A single game
  // instance then owns both the visible board and the current origin's save.
  if(document.getElementById('pouch')){
    const warn=document.createElement('p');
    warn.textContent='抽卡助手需要在页面开始时运行，请在脚本管理器中启用 document-start 后刷新。';
    warn.style.cssText='position:fixed;top:0;right:0;z-index:99999;background:white;color:black';
    document.documentElement.append(warn);return;
  }
  window.stop();
  (async()=>{
    try {
      const response=await fetch(location.origin+'/',{cache:'no-cache'});
      if(!response.ok) throw Error('无法读取当前游戏版本');
      const doc=new DOMParser().parseFromString(await response.text(),'text/html');
      const game=[...doc.scripts].find(s=>s.textContent.includes('function finishPack(){'));
      if(!game)throw Error('无法识别此游戏版本');
      const anchor='  const rect=pouch.getBoundingClientRect();';
      const from=game.textContent.indexOf('function finishPack(){');
      const at=game.textContent.indexOf(anchor,from);
      const end=game.textContent.indexOf('function updateBinderCount()',from);
      const tail=game.textContent.lastIndexOf('})();');
      if(at<0||at>end||end<0||tail<end||!game.textContent.slice(from,at).includes('storeSave();counters();'))throw Error('本页结算结构已更新，请先更新助手');
      const source=game.textContent;
      const fastBranch=`
        if(helperPlayback)helperPlayback.cards=[person,...revealQueue].map(p=>({key:personKey(p),id:p.id,name:p.name,tier:p.tier,historical:!!p.historical}));
        if(helperQuick){
          helperQuick.cards=[person,...revealQueue].map(p=>({key:personKey(p),id:p.id,name:p.name,tier:p.tier,historical:!!p.historical}));
          pending=null;opening=false;revealQueue=[];pouch.removeAttribute('aria-busy');
          setTear(0);chargeQueue.length=0;shownFromSave();renderLevel();syncCurrentPack();checkTrophies();return;
        }
      `;
      game.textContent=source.slice(0,at)+fastBranch+source.slice(at,tail)+'\nlet helperQuick=null,helperPlayback=null;('+workbench.toString()+')();\n'+source.slice(tail);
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
    }catch(error){
      if(!document.documentElement)document.append(document.createElement('html'));document.documentElement.innerHTML='<body><main></main></body>';
      const main=document.querySelector('main');
      main.textContent='游戏助手加载失败：'+error.message+' ';
      const retry=document.createElement('button');retry.textContent='重试';retry.onclick=()=>location.reload();
      const original=document.createElement('button');original.textContent='打开原版游戏';
      original.onclick=()=>{sessionStorage.setItem('100b-skip-once','1');location.reload();};
      main.append(retry,original);
    }
  })();

  // Runs in the local game copy, inside the same closure as the native pack routines.
  function workbench(){
    const gameKey='human-archive-pixel-2', metaKey='100b-helper-library-v3',undoKey='100b-helper-undo-v1', slotsKey='100b-helper-slots-v3';
    const host=document.createElement('div');host.id='cardsHelper';document.body.append(host);
    const ui=host.attachShadow({mode:'open'});
    ui.innerHTML=`<style>
      :host{all:initial;position:fixed;z-index:99999;right:max(8px,env(safe-area-inset-right));top:max(8px,env(safe-area-inset-top));font:14px/1.5 system-ui,sans-serif;color:#fff;color-scheme:dark}
      *{box-sizing:border-box}details{background:#282622;border:1px solid #70695c;border-radius:12px;box-shadow:0 4px 18px #0005}details[open]{width:min(390px,calc(100vw - 16px))}summary{padding:10px 14px;cursor:pointer;font-weight:650}article{padding:0 12px 12px;max-height:calc(90dvh - 40px);overflow:auto}nav,.grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}nav{grid-template-columns:repeat(4,1fr)}button,input,select{min-width:0;width:100%;min-height:42px;border:1px solid #777065;background:#403b34;color:white;border-radius:7px;padding:6px;font:inherit}button{cursor:pointer}button[aria-pressed=true],button.primary{background:#75532e}button:disabled{opacity:.5}label{display:block;color:#ecdac0;margin:4px 0}select[multiple]{height:135px}input[type=checkbox]{min-height:0;width:auto}section[hidden]{display:none}h4{margin:10px 0 4px;color:#edce99}p,output{white-space:pre-line;overflow-wrap:anywhere}output{display:block;margin:8px 0}small{color:#ddd0be}pre{white-space:pre-wrap;max-height:160px;overflow:auto;font:inherit}
    </style><details><summary>抽卡助手</summary><article><nav></nav><output role="status"></output></article></details>`;
    const article=ui.querySelector('article'),status=ui.querySelector('output');
    const panels=[], tabs=[];
    function node(tag,parent,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;parent.append(e);return e;}
    function action(parent,text,fn){const b=node('button',parent,text);b.onclick=async()=>{try{await fn();}catch(e){stop(e.message);}};return b;}
    function tab(title){const section=node('section',article);const i=panels.length;panels.push(section);tabs.push(action(ui.querySelector('nav'),title,()=>activate(i)));return section;}
    function activate(i){panels.forEach((p,j)=>{p.hidden=i!==j;tabs[j].setAttribute('aria-pressed',String(i===j));});refresh();}
    function group(p){const g=node('div',p);g.className='grid';return g;}
    function field(p,title,type,choices){const l=node('label',p,title);const e=node(choices?'select':'input',l);if(choices)options(e,choices);else e.type=type;return e;}
    function options(e,choices){const prev=e.value;e.replaceChildren(...choices.map(([v,t])=>new Option(t,v)));if(choices.some(([v])=>String(v)===prev))e.value=prev;}
    function numberField(p,title,value,min,max){const e=field(p,title,'number');Object.assign(e,{value,min,max,step:1});return e;}
    function integer(e){const v=e.valueAsNumber;if(!Number.isSafeInteger(v)||!e.checkValidity())throw Error('请检查数量或年龄范围');return v;}
    const warehouse=tab('仓库'),auto=tab('抽卡'),album=tab('名人'),files=tab('存档');
    const roster=new Map(HISTORICAL_ROWS.filter(r=>!retiredHistoricalIds.has(r[0])).map(r=>[r[0],r]));
    const catalog=new Map();
    for(const [k,v] of Object.entries(PACK_KINDS)){
      const sizes=k==='base'?[1]:v.famous?[1]:v.shelf==='normal'?[3,5]:v.shelf==='blue'?[3]:k==='mega'?[10]:[1];
      for(const n of sizes)catalog.set(k+':'+n,v.name+' · '+n+'张');
    }
    for(const k of ownedPacks())if(!catalog.has(k)&&validPackKey(k))catalog.set(k,packKind(k).name+' · '+packCards(k)+'张');
    const label=k=>catalog.get(k)||packKind(k).name+' · '+packCards(k)+'张';
    const readJSON=(k,fallback)=>JSON.parse(localStorage.getItem(k)||'null')??fallback;
    let meta=readJSON(metaKey,{origins:{},log:[]}),run=null,timer=0;
    function note(text){status.textContent=text;}
    function persist(){localStorage.setItem(metaKey,JSON.stringify(meta));}
    function log(text){meta.log.push(new Date().toLocaleString()+' '+text);meta.log=meta.log.slice(-200);persist();}
    function snapshotSave(){return {raw:JSON.stringify(save),language:localStorage.getItem('archive-lang'),meta:structuredClone(meta)};}
    function backup(){localStorage.setItem(undoKey,JSON.stringify(snapshotSave()));}
    function idle(){if(run||opening||grip||swapping||chestBusy)throw Error('请先停止任务并等待游戏动作结束');}
    function commit(){storeSave();if(storageIssue)throw Error('浏览器未能写入存档，请导出备份');syncCurrentPack();counters();refresh();}
    function summary(r){
      return '已开 '+r.opened+' 包 · 新增 '+r.added+' 张 · '+r.tiers[3]+' 张 SSR · '+r.tiers[4]+' 张 UR · '+r.famous.size+' 位名人';
    }
    let lastResults=[];
    function stop(reason){
      clearTimeout(timer);
      if(!run){note(reason);return;}
      const r=run;run=null;helperPlayback=null;
      const text=summary(r)+'\n'+reason;
      note(text);log(text);lastResults=r.results;if(resultDetails.open)resultList.textContent=lastResults.join('\n');
    }
    const stock=node('pre',warehouse),search=field(warehouse,'筛选包名','search'),kind=field(warehouse,'卡包','',[]),qty=numberField(warehouse,'数量',10,1,99999);
    const mode=field(warehouse,'发放方式','',[['add','增加'],['fill','补足到']]);
    const cart=new Map(),cartText=node('output',warehouse);
    function cartLine(){cartText.textContent=[...cart].map(([k,n])=>label(k)+' × '+n).join('、');}
    function grant(batch){
      idle();if(!batch.size)throw Error('先选择卡包');
      backup();const report=[];
      for(const [k,n] of batch){const old=save.packs[k]||0;save.packs[k]=mode.value==='fill'?Math.max(old,n):old+n;report.push(label(k)+' '+old+' → '+save.packs[k]);}
      commit();const msg=report.join('，');log(msg);note(msg);
    }
    const dispatch=group(warehouse);
    action(dispatch,'发到库存',()=>grant(new Map([[selectedPack(),integer(qty)]])));
    function selectedPack(){if(!catalog.has(kind.value))throw Error('请选择有效卡包');return kind.value;}
    action(dispatch,'加入混合清单',()=>{const k=selectedPack();cart.set(k,(cart.get(k)||0)+integer(qty));cartLine();});
    action(dispatch,'发放混合清单',()=>{grant(cart);cart.clear();cartLine();});
    action(dispatch,'清除清单',()=>{cart.clear();cartLine();});
    action(dispatch,'增加等级宝箱',()=>{idle();const n=integer(qty);backup();save.chests=(save.chests||0)+n;commit();renderChest();log('宝箱 +'+n);note('宝箱 +'+n);});
    function filterCatalog(){options(kind,[...catalog].filter(([k,t])=>(t+k).toLowerCase().includes(search.value.trim().toLowerCase())));}
    search.oninput=filterCatalog;filterCatalog();
    const targetPack=field(auto,'开包顺序','',[['*','按当前库存顺序'],...[...catalog]]);
    const queue=[],queueText=node('output',auto),qbuttons=group(auto);
    action(qbuttons,'加入优先队列',()=>{if(targetPack.value!=='*'&&!queue.includes(targetPack.value))queue.push(targetPack.value);queueText.textContent=queue.map(label).join(' → ');});
    action(qbuttons,'清除优先队列',()=>{queue.length=0;queueText.textContent='';});
    const controls=group(auto),limit=numberField(controls,'连开包数',10,1,Number.MAX_SAFE_INTEGER),reserve=numberField(controls,'保留基础包',0,0,99999);
    const pastInput=field(controls,'前世包姓名','text'),sameInput=field(controls,'同名包姓名','text');
    pastInput.maxLength=sameInput.maxLength=20;
    const condition=field(auto,'提前停止','',[['none','达到包数'],['ur','出现 UR'],['new','首次抽到未拥有名人'],['target','抽到指定名人本人']]);
    const target=field(auto,'指定人物姓名或 ID','text'),reward=field(auto,' 自动领取到期奖励','checkbox');
    reward.checked=true;
    const playback=field(auto,'开包模式','',[['animation','连播原有动画'],['quick','快速结算']]);
    const pace=field(auto,'整包揭晓间隔','',[['300','快速 · 0.3 秒'],['80','极速 · 0.08 秒'],['1000','逐包 · 1 秒']]);
    const buttons=group(auto);
    function start(){
      idle();if(screen!=='home'||dialog.open)throw Error('请先回游戏主页并关闭弹窗');
      const row=[...roster.values()].find(r=>[String(r[0]),r[1],r[16]].includes(target.value.trim()));
      if(condition.value==='target'&&!row)throw Error('没有找到该名人，请用名人页核对姓名或 ID');
      const known=new Set(save.keys.map(k=>Number(k.split(':')[0])));
      const experimentalWeights=useWeights.checked?parseWeights():null;
      if(experimentalWeights&&!confirm('本轮将使用实验权重生成新的普通包，保底和首抽等游戏规则仍然生效。继续？'))return;
      run={animation:playback.value==='animation',added:0,famous:new Set(),results:[],weights:experimentalWeights,opened:0,max:integer(limit),reserve:integer(reserve),tiers:[0,0,0,0,0],names:new Set(),known,order:queue.length?[...queue]:targetPack.value==='*'?null:[targetPack.value],condition:condition.value,target:row?.[0],lastClaim:0};
      tick();
    }
    function claim(){
      if(chestShown()>0)openChest();
      if(chestBusy||save.level.lv<2)return;
      const m=marketState();
      if(!baseLeft(m)||!goldTaken(m)||m.claimed.length<m.offers.length){
        renderMarket(m);
        byId('marketView').querySelectorAll('[data-base]:not(:disabled),[data-free]:not(:disabled),[data-claim]:not(:disabled)').forEach(b=>b.click());
      }
    }
    function tick(){try{
      if(!run)return;
      if(run.animation && run.batch){
        const b=run.batch;
        if(b.cards&&!b.recorded){b.recorded=true;recordBatch(b);}
        if(!levelDialog.hidden)byId('levelDialogOk')?.click();
        if(screen==='result'){
          if(canAdvanceResult())advanceResult();
          timer=setTimeout(tick,180);return;
        }
        if(opening||screen!=='home'||!b.recorded){timer=setTimeout(tick,150);return;}
        run.batch=null;helperPlayback=null;
        if(run.done){stop(run.done);refresh();return;}
      }
      if(screen!=='home'||dialog.open){stop('游戏页面发生切换');return;}
      if(!levelDialog.hidden)byId('levelDialogOk')?.click();
      if(chestBusy||opening||grip||swapping){timer=setTimeout(tick,250);return;}
      if(reward.checked&&Date.now()-run.lastClaim>30000){claim();run.lastClaim=Date.now();if(chestBusy){timer=setTimeout(tick,250);return;}}
      const k=(run.order||ownedPacks()).find(k=>(save.packs[k]||0)>(k==='base:1'?run.reserve:0));
      if(!k){
        if(!run.order&&reward.checked){note('等待奖励补货');timer=setTimeout(tick,1000);return;}
        stop('指定库存已用完');return;
      }
      const family=k.split(':')[0],name=family==='past'?pastInput.value.trim():sameInput.value.trim();
      if((family==='past'||family==='namesake')&&!name&&!save.parked?.[k]?.name&&!(save.pending?.pack===k&&save.pending.name)){stop('请填写姓名包使用的名字');return;}
      if(save.currentPack!==k){parkPending();save.currentPack=k;pastName='';}
      if(namePackKind()&&!pending)pastName=name;
      dismissGuide();
      const rawKind=packKind(k);
      const experiment=run.weights&&!rawKind.famous&&!namePackKind()&&!pending&&!save.parked?.[k];
      const original=rawKind.weights;
      try{
        if(experiment)rawKind.weights=run.weights.slice();
        createPending();
      }finally{rawKind.weights=original;}
      const batch={freshKeys:new Set(save.keys),experiment,k};
      if(run.animation){
        if(pack3d.packKey!==k)syncCurrentPack();
        run.batch=batch;helperPlayback=batch;animateTear();timer=setTimeout(tick,120);return;
      }
      helperQuick=batch;
      try{setTear(1);finishPack();}finally{helperQuick=null;}
      if(!batch.cards)throw Error('未能完成结算，已停止');
      recordBatch(batch);
      if(run.done){stop(run.done);refresh();return;}
      timer=setTimeout(tick,Number(pace.value));
    }catch(e){stop(e.message);}}
    function recordBatch(batch){
      const {freshKeys,experiment,k}=batch;
      run.opened++;let hit=false;
      for(const c of batch.cards){
        run.tiers[c.tier]++;
        if(c.historical)run.famous.add(c.id);
        if(!freshKeys.has(c.key)){run.added++;freshKeys.add(c.key);meta.origins[c.key]=experiment?'概率实验':'抽卡';}
        const isNew=c.historical&&!run.known.has(c.id);
        if(isNew){run.names.add(roster.get(c.id)?.[1]||c.name);run.known.add(c.id);}
        hit ||= run.condition==='ur'&&c.tier===4||run.condition==='new'&&isNew||run.condition==='target'&&c.historical&&c.id===run.target;
      }
      const line=(experiment?'[概率实验] ':'')+label(k)+'：'+batch.cards.map(c=>RARITIES[c.tier].key+' '+c.name).join('、');
      run.results.push(line);if(resultDetails.open)resultList.textContent=run.results.join('\n');log(line);note(summary(run));
      if(!run.done&&(hit||run.opened>=run.max))run.done=hit?'命中停止条件':'达到设定包数';
    }
    action(buttons,'开始连开',start).className='primary';
    action(buttons,'停止',()=>{
      if(run?.animation&&run.batch){run.max=run.opened;run.done='手动停止';note('播完当前包后停止');}
      else stop('手动停止');
    });
    const resultDetails=node('details',auto);node('summary',resultDetails,'本轮全部结果');
    const resultList=node('pre',resultDetails);
    resultDetails.ontoggle=()=>{if(resultDetails.open)resultList.textContent=(run?.results||lastResults).join('\n')||'暂无结果';};
    const query=field(album,'搜索中文名、英文名或 ID','search');
    const scope=field(album,'收录状态','',[['all','全部'],['missing','未拥有'],['owned','已拥有']]);
    const person=field(album,'匹配人物','',[]),details=node('output',album);
    const age=numberField(album,'指定年龄（月）',0,0,1463);
    const ageMode=field(album,'补卡年龄','',[['adult','代表年龄（成年期或寿命中段）'],['exact','指定月龄']]);
    function byPerson(){
      const map=new Map();
      for(const key of save.keys){const [id,months]=key.split(':').map(Number);if(!roster.has(id))continue;
        if(!map.has(id))map.set(id,[]);map.get(id).push(months);}
      return map;
    }
    function updatePeople(){const owned=byPerson(),q=query.value.trim().toLowerCase();
      const hits=[...roster.values()].filter(r=>(scope.value==='all'||owned.has(r[0])===(scope.value==='owned'))&&[r[0],r[1],r[16]].join(' ').toLowerCase().includes(q));
      options(person,hits.map(r=>[String(r[0]),r[1]+' · '+r[0]]));showPerson();
    }
    function showPerson(){const id=Number(person.value),ages=byPerson().get(id)||[];
      details.textContent=person.value?(ages.length?'已拥有：'+ages.sort((a,b)=>a-b).map(a=>a+'月').join('、'):'尚未拥有'):'没有匹配的人物';}
    person.onchange=showPerson;query.oninput=scope.onchange=updatePeople;
    function ageKey(id,exact=false){const max=identityOf(id).maxAge;
      const months=exact?integer(age):Math.min(40*12,Math.floor(max*.6));
      if(months>max)throw Error('超过该人物寿命（最多 '+max+' 月）');
      return id+':'+months;
    }
    function addCard(key){save.keys.push(key);meta.origins[key]='助手补入';}
    function download(name,data){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),3000);}
    const ag=group(album);
    action(ag,'补这张卡',()=>{idle();if(!person.value)throw Error('请选择名人');const k=ageKey(Number(person.value),ageMode.value==='exact');if(save.keys.includes(k))return note('已有这张年龄卡');backup();addCard(k);commit();log('助手补入 '+person.selectedOptions[0]?.textContent+' '+k);note('已补入 '+k);});
    action(ag,'导出名人收藏',()=>{const cards=save.keys.map(k=>{const [id,ageMonths]=k.split(':').map(Number);return {id,ageMonths,name:roster.get(id)?.[1],source:meta.origins[k]||'来源未知'};}).filter(c=>c.name);download('100b-famous.json',{people:byPerson().size,cards});});
    action(ag,'导出缺失名单',()=>{const owned=byPerson();download('100b-missing.json',[...roster.values()].filter(r=>!owned.has(r[0])).map(r=>({id:r[0],name:r[1]})));});
    const slots=()=>readJSON(slotsKey,{}), slot=field(files,'命名快照','',[]), slotName=field(files,'快照名称','text');
    slotName.maxLength=40;
    const slotButtons=group(files);
    function describe(g){return '等级 '+(g.level?.lv||1)+' · 图鉴 '+(g.keys?.length||0)+' · 名人 '+new Set((g.keys||[]).map(k=>Number(k.split(':')[0])).filter(id=>roster.has(id))).size+' · 卡包 '+Object.values(g.packs||{}).reduce((a,b)=>a+b,0);}
    const put=(k,v)=>v===null?localStorage.removeItem(k):localStorage.setItem(k,v);
    function restore(s,title,imported=false){
      idle();const g=JSON.parse(s.raw);
      if(g!==null&&(!Array.isArray(g.keys)||!g.packs||!g.level))throw Error('无法识别存档格式');
      if(!confirm(title+'\n'+describe(g||{})+'\n替换当前进度？当前进度会临时备份。'))return;
      const m=s.meta||{origins:{},log:[]};
      if(!m.origins||!Array.isArray(m.log))throw Error('无效的助手记录');
      if(imported)for(const k of g?.keys||[])m.origins[k]??='导入时已有';
      const before=snapshotSave();backup();
      try{put(gameKey,s.raw);put('archive-lang',s.language??null);localStorage.setItem(metaKey,JSON.stringify(m));}
      catch(e){put(gameKey,before.raw);put('archive-lang',before.language);localStorage.setItem(metaKey,JSON.stringify(before.meta));throw e;}
      location.reload();
    }
    action(slotButtons,'保存快照',()=>{idle();const name=slotName.value.trim();if(!name)throw Error('请填写快照名称');
      const book=new Map(Object.entries(slots()));if(book.has(name)&&!confirm('覆盖快照“'+name+'”？'))return;
      book.set(name,snapshotSave());localStorage.setItem(slotsKey,JSON.stringify(Object.fromEntries(book)));refresh();slot.value=name;note('已保存 '+name);});
    action(slotButtons,'载入快照',()=>{if(!slot.value)throw Error('请先选择快照');restore(slots()[slot.value],slot.value);});
    action(slotButtons,'导出存档',()=>download('100b-save.json',{format:'100b-save-1',game:save,meta,language:localStorage.getItem('archive-lang')}));
    action(slotButtons,'导入存档',()=>{const f=document.createElement('input');f.type='file';f.accept='.json';f.onchange=async()=>{try{if(!f.files.length)return;const d=JSON.parse(await f.files[0].text());if(d.format!=='100b-save-1')throw Error('不支持的格式');restore({raw:JSON.stringify(d.game),meta:d.meta,language:d.language},'导入存档',true);}catch(e){note(e.message);}};f.click();});
    action(slotButtons,'恢复上次操作',()=>{const s=readJSON(undoKey,null);if(!s)throw Error('暂无备份');restore(s,'撤销上次操作');});
    action(slotButtons,'清空游戏进度',()=>restore({raw:null,language:localStorage.getItem('archive-lang')},'清空本地游戏'));
    const preset=field(files,'本地预设','',[['full','完美号：缺失名人＋100级＋999基础包'],['famous','只补缺失名人'],['packs','只补基础包到999'],['level','等级提升到100'],['custom','自定义等级和基础包']]);
    const custom=group(files),customLevel=numberField(custom,'自定义最低等级',100,1,10000),customPacks=numberField(custom,'自定义最低包数',999,0,99999);
    function presetFields(){custom.hidden=preset.value!=='custom';custom.style.display=custom.hidden?'none':'';}preset.onchange=presetFields;presetFields();
    action(files,'应用预设',()=>{idle();const v=preset.value;
      const lv=v==='custom'?integer(customLevel):100,n=v==='custom'?integer(customPacks):999;
      if(!confirm('应用“'+preset.selectedOptions[0].text+'”？已有卡片保留。'))return;
      const owned=byPerson(),keys=v==='full'||v==='famous'?[...roster.keys()].filter(id=>!owned.has(id)).map(id=>ageKey(id)):[];
      backup();keys.forEach(addCard);if(['full','level','custom'].includes(v))save.level.lv=Math.max(save.level.lv,lv);
      if(['full','packs','custom'].includes(v))save.packs['base:1']=Math.max(save.packs['base:1']||0,n);
      applyLevel();shownFromSave();renderLevel();commit();log('应用预设 '+v+'，新增名人 '+keys.length);note('已应用，新增 '+keys.length+' 位名人');});
    const records=group(files);
    action(records,'最近记录',()=>note(meta.log.slice(-8).join('\n')||'暂无记录'));
    action(records,'导出最近200条',()=>download('100b-history.json',meta.log));
    const lab=node('details',auto);node('summary',lab,'概率实验');
    const weights=field(lab,'N / R / SR / SSR / UR 权重（逗号分隔）','text');weights.value=levelWeights(save.level.lv).map(w=>+w.toPrecision(4)).join(',');
    const useWeights=field(lab,' 本轮普通包使用实验权重','checkbox');
    function parseWeights(){const a=weights.value.split(/[,，]/).map(x=>x.trim()?Number(x):NaN);
      if(a.length!==5||a.some(x=>!Number.isFinite(x)||x<0)||!Number.isFinite(a.reduce((s,x)=>s+x,0))||!a.some(x=>x>0))throw Error('请输入五个有效权重');
      return a;
    }
    action(lab,'模拟一万次分档',()=>{const a=parseWeights();const counts=[0,0,0,0,0];for(let i=0;i<10000;i++)counts[rollCardTier(a)]++;
      note('权重模拟（不计保底，不写存档）\n'+counts.map((n,i)=>RARITIES[i].key+' '+n).join(' / '));});
    function refresh(){stock.textContent='宝箱 '+(save.chests||0)+' · 库存\n'+ownedPacks().map(k=>label(k)+' × '+save.packs[k]).join('、');if(!album.hidden)updatePeople();options(slot,Object.keys(slots()).map(n=>[n,n]));}
    activate(1);note(describe(save));
    
  }
})();
