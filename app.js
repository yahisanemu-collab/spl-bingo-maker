'use strict';
const groups={easy:{label:'EASY'},normal:{label:'NORMAL'},hard:{label:'HARD'},extreme:{label:'EXTREME'},lucky:{label:'運'}};
const categories={kill:'キル・デス',win:'勝利',drama:'試合展開',award:'表彰',paint:'塗り・SP',stage:'ルール・ステージ',power:'成長',luck:'運'};
const keys=Object.keys(groups);

let catalogState='loading';
let missions=[];
let byId=new Map();
const $=id=>document.getElementById(id);
const modes=[...keys,'all'];
const STORAGE='splatoon3-achievement-bingo-v3';
const lines=[...Array.from({length:5},(_,r)=>Array.from({length:5},(_,c)=>r*5+c)),...Array.from({length:5},(_,c)=>Array.from({length:5},(_,r)=>r*5+c)),[0,6,12,18,24],[4,8,12,16,20]];
const defaults=()=>({version:4,settings:{difficulty:'all',excluded:[]},board:null,history:[],totals:{bingo:0,boards:0,full:0}});
let state=defaults(), storageError=false, discardedBoard=false;

function parseCSV(text){
  text=String(text).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  const rows=[];
  let row=[], field='', quoted=false, closed=false;
  const addField=()=>{row.push(field);field='';closed=false;};
  const addRow=()=>{addField();if(row.some(v=>v.trim()!==''))rows.push(row);row=[];};
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(quoted){
      if(ch==='"'){
        if(text[i+1]==='"'){field+='"';i++;}
        else{quoted=false;closed=true;}
      }else field+=ch;
    }else if(ch===',')addField();
    else if(ch==='\n')addRow();
    else if(ch==='"' && field==='' && !closed)quoted=true;
    else if(closed || ch==='"')throw new Error('CSVの引用符が不正です。');
    else field+=ch;
  }
  if(quoted)throw new Error('CSVの引用符が閉じていません。');
  if(row.length || field!=='' || closed)addRow();
  if(!rows.length)throw new Error('CSVが空です。');
  const header=rows.shift();
  const columns=['id','label','display_label','difficulty','category'];
  if(header.length!==columns.length || new Set(header).size!==header.length || !columns.every(c=>header.includes(c)))throw new Error('CSVの列が不正です。');
  const ids=new Set();
  const data=rows.map((values,i)=>{
    if(values.length!==header.length)throw new Error('CSVの列数が不正です。行 '+(i+2));
    const m=Object.fromEntries(header.map((c,j)=>[c,values[j]]));
    m.id=m.id.trim();m.difficulty=m.difficulty.trim();m.category=m.category.trim();
    if(!m.id || !m.label.trim() || ids.has(m.id) || !Object.hasOwn(groups,m.difficulty) || !Object.hasOwn(categories,m.category)){
      throw new Error('CSVの目標データが不正です。行 '+(i+2));
    }
    ids.add(m.id);
    return m;
  });
  if(!data.length)throw new Error('CSVに目標がありません。');
  return data;
}
async function loadMissions(){
  try{
    const response=await fetch('./bingo_missions.csv',{cache:'no-store'});
    if(!response.ok)throw new Error('HTTP '+response.status);
    const data=parseCSV(await response.text());
    missions=data;
    byId=new Map(data.map(m=>[m.id,m]));
    catalogState='ready';
    return true;
  }catch(error){
    catalogState='error';missions=[];byId.clear();
    console.error('目標の読み込みに失敗:',error);
    return false;
  }
}

function missionIds(cells){return Array.isArray(cells)?cells.map(m=>typeof m==='string'?m:m?.id):[];}
// Previous ID suffixes in the order of the new mission numbers.
const previousNumbers={
  easy: [1, 3, 28, 29, 6, 7, 32, 9, 19, 10, 20, 37, 11, 12, 13, 17, 42, 43, 44, 45, 46, 47, 48, 49, 50],
  normal: [1, 2, 28, 29, 5, 31, 9, 13, 34, 14, 36, 8, 38, 39, 40, 41, 42, 43, 22, 45, 46, 47, 48, 49, 50],
  hard: [26, 1, 28, 29, 30, 31, 32, 11, 34, 12, 36, 6, 13, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50],
  extreme: [26, 1, 28, 29, 5, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50],
  lucky: [26, 27, 9, 11, 13, 19, 17, 33, 34, 23, 36, 37, 18, 25, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52],
};
function migrateMissionId(id){
  if(typeof id!=='string') return id;
  const match=/^(easy|normal|hard|extreme|lucky)-(\d+)$/.exec(id);
  if(!match) return id;
  const [,difficulty,number]=match;
  const index=previousNumbers[difficulty].indexOf(Number(number));
  return index<0 ? 'removed-'+id : difficulty+'-'+(index+1);
}
function migrateRecord(v){
  const out=defaults(); if(!v||typeof v!=='object')return out;
  const convert=v.version>=4 ? id=>id : migrateMissionId;
  out.settings.difficulty=modes.includes(v.settings?.difficulty)?v.settings.difficulty:'all';
  out.settings.excluded=Array.isArray(v.settings?.excluded)?v.settings.excluded.filter(id=>typeof id==='string').map(convert).filter(id=>byId.has(id)):[];
  for(const k of ['bingo','boards','full'])out.totals[k]=Math.max(0,Number(v.totals?.[k])||0);
  out.history=latestPerBoard((Array.isArray(v.history)?v.history:[]).filter(r=>r&&typeof(r.boardId||r.id)==='string'&&Array.isArray(r.done)&&Array.isArray(r.lines)).map(r=>({id:r.id,boardId:r.boardId||r.id,kind:r.kind,time:r.time,difficulty:r.difficulty,cells:missionIds(r.cells).map(convert),done:r.done.map(convert),lines:r.lines,contribution:r.contribution})).filter(r=>r.cells.length===25&&r.cells.every(id=>typeof id==='string')&&new Set(r.cells).size===25));
  if(v.board){const b=v.board,cells=missionIds(b.cells).map(convert);
    if(cells.length===25&&new Set(cells).size===25&&cells.every(id=>byId.has(id))){
      const earnedLines=[...new Set((Array.isArray(b.earnedLines)?b.earnedLines:[]).filter(i=>Number.isInteger(i)&&i>=0&&i<12))];
      out.board={id:b.id,boardId:b.boardId,created:b.created,difficulty:b.difficulty,cells,done:[...new Set((Array.isArray(b.done)?b.done:[]).map(convert).filter(id=>cells.includes(id)))],earnedLines,earnedFull:!!b.earnedFull,contribution:b.contribution||{bingo:earnedLines.length,boards:earnedLines.length?1:0,full:b.earnedFull?1:0}};
    }else discardedBoard=true;
  }
  const counted=new Set(out.history.map(r=>r.boardId));
  if(out.board&&(out.board.earnedLines.length||out.board.earnedFull||out.board.contribution.boards)){counted.add(out.board.id);out.board.contribution.boards=1;}
  out.totals.boards=Math.max(out.totals.boards,out.totals.full,counted.size);return out;
}
function restoreState(){try{const raw=localStorage.getItem(STORAGE)||localStorage.getItem('splatoon3-achievement-bingo-v2');if(raw)state=migrateRecord(JSON.parse(raw));}catch(e){storageError=true;console.warn('保存データの読み込みに失敗',e);}}

function latestPerBoard(history){
  const map=new Map();
  for(const r of history){
    const key=r.boardId || r.id;
    if(!map.has(key) || (r.time||0) > (map.get(key).time||0)) map.set(key,{...r,boardId:key});
  }
  return [...map.values()].sort((a,b)=>(b.time||0)-(a.time||0));
}
function displayText(m){ return String(m.display_label || m.label).replace(/\\n/g,'\n'); }
function save(){
  if(catalogState!=='ready')return;
  try{ localStorage.setItem(STORAGE, JSON.stringify(state)); localStorage.removeItem('splatoon3-achievement-bingo-v2'); localStorage.removeItem('splatoon3-achievement-bingo-catalog-v1'); $('storageStatus').textContent='自動保存済み'; $('storageStatus').className='hint success'; }
  catch(e){ $('storageStatus').textContent='保存できません。ブラウザを閉じると記録が失われる可能性があります。'; $('storageStatus').className='hint error'; }
}
function shuffle(arr){ const a=[...arr]; for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; }
function tag(k){ return k==='all' ? 'ランダム' : (groups[k]?.label || k); }
function boardTag(difficulty){ return tag(difficulty); }
function enabled(m){ return !state.settings.excluded.includes(m.id); }
function boardMission(id){ return byId.get(id); }
function el(t, cls, txt){ const e=document.createElement(t); if(cls) e.className=cls; if(txt!==undefined) e.textContent=txt; return e; }
function showPage(id){ for(const page of document.querySelectorAll('.page')) page.hidden = page.id!==id; for(const b of document.querySelectorAll('[data-page]')){ if(b.dataset.page===id) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current'); } }
function announce(msg,error=false){ $('playMessage').textContent=msg; $('playMessage').className='hint '+(error?'error':''); }
function fmt(t){ return new Date(t).toLocaleString('ja-JP',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}); }
function plan(){
  if(catalogState!=='ready') return {error:catalogState==='loading'?'目標を読み込み中…':'目標を読み込めませんでした。ページを再読み込みしてください。',pool:[]};
  const difficulty=state.settings.difficulty;
  const luckyCount=difficulty==='lucky' ? 25 : 4;
  const primaryCount=25-luckyCount;
  const lucky=missions.filter(m=>enabled(m) && m.difficulty==='lucky');
  const pool=missions.filter(m=>enabled(m) && m.difficulty!=='lucky' &&
    (difficulty==='all' || m.difficulty===difficulty));
  const count=pool.length+lucky.length;
  const name=difficulty==='all' ? '運以外' : tag(difficulty);
  let error;
  if(pool.length<primaryCount) error=name+'の目標が'+primaryCount+'件必要です（現在'+pool.length+'件）。';
  else if(lucky.length<luckyCount) error='運の目標が'+luckyCount+'件必要です（現在'+lucky.length+'件）。';
  return {pool,lucky,primaryCount,luckyCount,count,error};
}
function validate(){
  const p=plan();
  $('quickGenerate').disabled=!!p.error;
  $('poolCount').textContent=`${missions.filter(enabled).length}/${missions.length}`;
  $('poolMessage').textContent=p.error || `${tag(state.settings.difficulty)}：抽選対象 ${p.count ?? p.pool.length} 件`;
  $('poolMessage').className='hint ' + (p.error ? 'error' : '');
  announce(p.error || `${tag(state.settings.difficulty)}：抽選対象 ${p.count ?? p.pool.length} 件`, !!p.error);
  return p;
}
function settingsChanged(){ refreshPool(); validate(); save(); }
function generate(){
  const p=validate();
  if(p.error){ showPage('play'); return; }
  const primary=shuffle(p.pool).slice(0,p.primaryCount);
  const picked=shuffle([...primary,...shuffle(p.lucky).slice(0,p.luckyCount)]);
  state.board={ id:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2), boardId:Date.now().toString(36), difficulty:state.settings.difficulty, created:Date.now(), cells:picked.map(m=>m.id), done:[], earnedLines:[], earnedFull:false, contribution:{bingo:0,boards:0,full:0} };
  render(); save(); showPage('play'); announce('新しいビンゴを生成しました。');
}
function completeLines(b){ return lines.map((line,i)=> line.every(index=>b.done.includes(b.cells[index])) ? i : -1).filter(i=>i>=0); }
function record(kind){
  const b=state.board;
  const rec={ id:b.id, boardId:b.id, kind, time:Date.now(), difficulty:b.difficulty, cells:[...b.cells], done:[...b.done], lines:completeLines(b), contribution:{...b.contribution}, totals:{...state.totals} };
  state.history=state.history.filter(r=>(r.boardId||r.id)!==b.id);
  state.history.unshift(rec);
  state.history=latestPerBoard(state.history);
  return rec;
}
function toggle(id,index){
  const b=state.board; if(catalogState!=='ready'||!b||!byId.has(id)) return;
  const before=new Set(completeLines(b)), wasFull=b.done.length===25;
  if(b.done.includes(id)) b.done=b.done.filter(x=>x!==id); else b.done.push(id);
  const formed=completeLines(b).filter(i=>!before.has(i));
  const fresh=formed.filter(i=>!b.earnedLines.includes(i));
  b.contribution ||= {bingo:0,boards:0,full:0};
  if(formed.length && !b.contribution.boards){state.totals.boards++; b.contribution.boards=1;}
  if(fresh.length){ b.earnedLines.push(...fresh); state.totals.bingo += fresh.length; b.contribution.bingo+=fresh.length; }
  const fullNow=b.done.length===25 && !wasFull;
  if(fullNow && !b.earnedFull){ b.earnedFull=true; state.totals.full++; b.contribution.full=1; if(!b.contribution.boards){state.totals.boards++; b.contribution.boards=1;} }
  // Display every newly completed line, including a line previously earned.
  // Lifetime counters only increment for first-time achievements on this board.
  const rec=fullNow ? record('full') : formed.length ? record('bingo') : null;
  render(); save();
  $('board').children[index]?.focus();
  if(rec) showCard(rec);
}
function fitMissionText(){
  for(const cell of $('board').children){
    const mission=cell.querySelector('.mission');
    if(!mission)continue;
    mission.style.fontSize='';
    const style=getComputedStyle(cell);
    const available=cell.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom);
    let size=parseFloat(getComputedStyle(mission).fontSize);
    while(mission.scrollHeight>available+0.5 && size>8){
      size-=0.5;mission.style.fontSize=size+'px';
    }
  }
}
let resizeFrame;
const boardObserver=new ResizeObserver(()=>{
  cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(fitMissionText);
});
boardObserver.observe($('board'));
function render(){
  $('lifeBingo').textContent=state.totals.bingo;
  $('lifeFull').textContent=state.totals.boards;
  $('board').replaceChildren(); $('legend').replaceChildren();
  $('reset').disabled=catalogState!=='ready'||!state.board; $('latest').disabled=catalogState!=='ready'||!state.history.length;
  const b=catalogState==='ready'?state.board:null;
  if(!b){ $('activeDifficulty').textContent=''; $('cleared').textContent='0 / 25 マス'; $('bingo').textContent='0 / 12 BINGO'; renderHistory(); return; }
  const complete=completeLines(b), lineCells=new Set(complete.flatMap(i=>lines[i]));
  $('activeDifficulty').textContent=boardTag(b.difficulty);
  $('cleared').textContent=`${b.done.length} / 25 マス`;
  $('bingo').textContent=`${complete.length} / 12 BINGO`;
  b.cells.forEach((id,i)=>{
    const m=boardMission(id), checked=b.done.includes(id);
    const btn=el('button',`cell ${m.category}${checked?' done':''}${lineCells.has(i)?' line':''}`);
    btn.type='button'; btn.setAttribute('aria-pressed', checked); btn.title=tag(m.difficulty);
    btn.setAttribute('aria-label', `${m.label}、${(categories[m.category]||'FREE')}、${tag(m.difficulty)}、${checked?'達成済み':'未達成'}`);
    if(checked) btn.append(el('span','check','✓'));
    const mission=el('span','mission'); mission.textContent=displayText(m); btn.append(mission);
    btn.onclick=()=>toggle(id,i);
    $('board').append(btn);
  });
  fitMissionText();
  for(const k of Object.keys(categories)){
    if(b.cells.some(id=>boardMission(id).category===k)) $('legend').append(el('span','tag '+k, categories[k]));
  }
  renderHistory();
}
function renderHistory(){
  $('historyCount').textContent=`${state.history.length} 件`;
  $('deleteAllHistory').disabled=!state.history.length && !['bingo','boards','full'].some(k=>state.totals[k]>0);
  $('history').replaceChildren();
  if(!state.history.length){ $('history').append(el('p','hint','まだ実績カードはありません。')); return; }
  for(const r of state.history){
    const item=el('div','history-item');
    item.dataset.diff=modes.includes(r.difficulty)?r.difficulty:'all';
    const left=el('div','history-info'), rank=el('span','history-rank',boardTag(r.difficulty)), info=el('div');
    info.append(el('b','', r.kind==='full' ? 'ALL CLEAR｜全マス達成' : `BINGO｜${r.lines.length}ライン成立`));
    info.append(el('small','',fmt(r.time)));
    left.append(rank,info);
    const btn=el('button','', '再表示'); btn.onclick=()=>showCard(r);
    item.append(left,btn); $('history').append(item);
  }
}
function requestDeleteAll(){
  $('confirmTitle').textContent='履歴をすべて削除'; $('confirmYes').textContent='すべて削除する';
  $('confirmText').textContent='すべての実績記録を削除します。この操作は元に戻せません。';
  $('confirmYes').onclick=()=>{
    $('confirmDialog').close(); state.history=[];
    for(const k of ['bingo','boards','full']) state.totals[k]=0;
    if(state.board){state.board.earnedLines=[];state.board.earnedFull=false;state.board.contribution={bingo:0,boards:0,full:0};}
    save();render();
  }; $('confirmDialog').showModal();
}
function showCard(r){
  if(catalogState!=='ready')return;
  const a=el('div','achievement '+(r.kind==='full'?'full':''));
  a.dataset.diff=modes.includes(r.difficulty)?r.difficulty:'all';
  const top=el('div','ticket-top');top.append(el('div','card-title','Splatoon3 実績解除ビンゴ'),el('div','ticket-kicker','ACHIEVEMENT'));a.append(top);
  const body=el('div','ticket-body'),copy=el('div','ticket-copy'),big=el('div','big');
  if(r.kind==='full'){big.append(el('span','','ALL'),el('span','','CLEAR!'));}else big.textContent='BINGO!';
  copy.append(big,el('div','card-status',r.kind==='full'?'全マス達成':`${r.lines.length} ライン成立`));
  const visual=el('div','ticket-visual'),mini=el('div','mini');
  const lineCells=new Set((r.lines||[]).flatMap(i=>lines[i]));
  r.cells.forEach((id,i)=>{ const m=byId.get(id); const sq=el('span',`${m?.category||'unknown'}${r.done.includes(id)?' hit':''}${lineCells.has(i)?' linehit':''}`);sq.title=m?displayText(m):'削除された目標';mini.append(sq); });
  visual.append(mini,el('div','ticket-board-caption',`${r.done.length} / 25 マス`));body.append(copy,visual);a.append(body);
  const diff=el('div','difficulty-banner'),rank=el('div');rank.append(el('span','difficulty-caption','DIFFICULTY'),el('div','card-difficulty',boardTag(r.difficulty)));
  diff.append(rank,el('div','ticket-date',fmt(r.time)));a.append(diff);
  $('cardContent').replaceChildren(a);
  if(!$('dialog').open) $('dialog').showModal();
}
function visibleMissions(){
  const q=$('search').value.trim().toLowerCase();
  const f=$('filter').value, c=$('categoryFilter').value, e=$('enabledFilter').value;
  return missions.filter(m=>(f==='all'||m.difficulty===f)&&(c==='all'||m.category===c)&&(e==='all'||(e==='yes')===enabled(m))&&(!q||m.label.toLowerCase().includes(q)||displayText(m).toLowerCase().includes(q)));
}
function refreshPool(){
  const visibleAll=visibleMissions();
  const area=$('poolList'); const positions=new Map([...area.querySelectorAll('.pool-scroll')].map(n=>[n.dataset.category,n.scrollTop])); area.replaceChildren();
  for(const k of Object.keys(categories)){
    const all=missions.filter(m=>m.category===k);
    const visible=visibleAll.filter(m=>m.category===k);
    if(!visible.length) continue;
    const box=el('div','pool-group '+k);
    const header=el('div','row');
    header.append(el('h3','', `${categories[k]} ${all.filter(enabled).length}/${all.length}`));
    box.append(header);
    const list=el('div','pool-scroll'); list.tabIndex=0; list.dataset.category=k; list.setAttribute('aria-label',categories[k]+'の目標'); box.append(list);
    for(const m of visible){
      const label=el('label','mission-option');
      const check=el('input'); check.type='checkbox'; check.checked=enabled(m); check.onchange=()=>setExcluded([m.id], !check.checked);
      const txt=el('span',''); txt.textContent=displayText(m);
      txt.append(el('small','', `${tag(m.difficulty)} / ${(categories[m.category]||'FREE')}`));
      label.append(check, txt); list.append(label);
    }
    area.append(box); list.scrollTop=positions.get(k)||0;
  }
  if(!area.children.length) area.append(el('p','hint',catalogState==='loading'?'読み込み中…':catalogState==='error'?'目標を読み込めませんでした。':'該当する目標がありません。'));
}
function setExcluded(ids, exclude){ const set=new Set(state.settings.excluded); ids.forEach(id=>exclude?set.add(id):set.delete(id)); state.settings.excluded=[...set]; settingsChanged(); }
function requestGenerate(){ const p=validate(); if(p.error){ showPage('play'); return; } if(!state.board){ generate(); return; } $('confirmTitle').textContent='新しいビンゴ'; $('confirmYes').textContent='生成する'; $('confirmText').textContent='新しいビンゴを生成しますか？'; $('confirmYes').onclick=()=>{ $('confirmDialog').close(); generate(); }; $('confirmDialog').showModal(); }
function requestReset(){ if(!state.board) return; $('confirmTitle').textContent='ビンゴをリセット'; $('confirmYes').textContent='リセットする'; $('confirmText').textContent='ビンゴをリセットしますか？'; $('confirmYes').onclick=()=>{ $('confirmDialog').close(); state.board.done=[]; render(); save(); }; $('confirmDialog').showModal(); }
async function init(){
  for(const radio of document.querySelectorAll('input[name="difficulty"]')){
    radio.checked = radio.value===state.settings.difficulty;
    radio.disabled=true;
    radio.onchange = ()=>{ if(catalogState==='ready' && radio.checked){ state.settings.difficulty=radio.value; validate(); save(); } };
  }
  $('quickGenerate').onclick=requestGenerate;
  $('deleteAllHistory').onclick=requestDeleteAll;
  $('reset').onclick=requestReset;
  $('latest').onclick=()=>{ if(state.history.length) showCard(state.history[0]); };
  $('close').onclick=()=>$('dialog').close();
  $('confirmNo').onclick=()=>$('confirmDialog').close();
  for(const k of keys) $('filter').add(new Option(tag(k), k));
  for(const [k,v] of Object.entries(categories)) $('categoryFilter').add(new Option(v, k));
  for(const id of ['filter','categoryFilter','enabledFilter']) $(id).onchange=refreshPool;
  $('search').oninput=refreshPool;
  for(const button of document.querySelectorAll('[data-page]')) button.onclick=()=>showPage(button.dataset.page);
  refreshPool(); validate(); render();
  if(!await loadMissions()){
    refreshPool(); validate(); render();
    return;
  }
  restoreState();
  for(const radio of document.querySelectorAll('input[name="difficulty"]')){
    radio.checked=radio.value===state.settings.difficulty;
    radio.disabled=false;
  }
  refreshPool(); validate(); render();
  if(!state.board) generate(); else save();

  if(storageError && $('storageStatus').classList.contains('success')){ $('storageStatus').textContent='以前の保存データを復元できませんでした。現在の状態で開始しています。'; $('storageStatus').className='hint error'; }
}
init().catch(e=>{console.error(e); announce('画面を開けませんでした。ページを再読み込みしてください。',true);});
