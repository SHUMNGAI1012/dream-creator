import {fields,keys,defaults,option,model,cost,same,review,palette} from './design.js';

const $ = id => document.getElementById(id);
const storageKey = 'dc-atelier-1';
const fresh = () => ({draft:{...defaults},versions:[],mode:'design',why:'',test:'',touched:false});
let session=fresh(), en=true, saved=true;
try {
  const record=JSON.parse(localStorage.getItem(storageKey));
  if(record){
    const designs=[record.draft,...record.versions];
    if(designs.every(d=>keys.every(k=>option(d,k))) &&
      (record.mode==='design'||record.versions.length)) {
      session=record;
      // Earlier sessions saved the old default even without a language choice.
      en=record.locale !== 'zh-HK';
    }
  }
} catch { saved=false }
const languageParam = new URLSearchParams(location.search).get('lang');
if (languageParam === 'en') en = true;
let tab='material', shown=session.versions.length-1, view='front', stage=false, viewer, failed=false;
const t = text=>text.split('|')[en?1:0] ?? text;
const esc = text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const latest = ()=>session.versions.at(-1);
const current = ()=>session.mode==='design'?session.draft:session.versions[shown];
const nameOf = (design,key)=>t(option(design,key)[2]);
const num = n=>String(n).padStart(2,'0');
const title = ()=>t('風的形狀|The Shape of Wind');
const brief = ()=>t('「我叫澄，正在準備一支獨舞。轉身時，我想讓觀眾看見風，但跪下再起身時，衣服不能絆住我。」|“I’m Ching. For my solo, I want the audience to see the wind when I turn. I need to kneel and rise without catching the costume.”');
function save(){
  try { localStorage.setItem(storageKey,JSON.stringify({...session,locale:en?'en':'zh-HK'})); saved=true }
  catch { saved=false; $('announce').textContent=t('只在這次開啟期間保留進度。|Progress is available in this session only.') }
}
function sync(){
  if(viewer) viewer.update(model(current()),stage);
  const d=current();
  $('summary').textContent=keys.slice(0,2).concat('palette').map(k=>nameOf(d,k)).join(' · ');
  $('version').textContent=(session.mode==='design'?t('樣衣 |Draft '):t('交稿 |Look '))+num(session.mode==='design'?session.versions.length+1:shown+1);
  $('model').setAttribute('aria-label',keys.map(k=>nameOf(d,k)).join(', '));
  $('light').textContent='☼  '+t(stage?'藍光舞台|Stage blue':'試衣白光|Studio light')+' ⇄';
  $('light').setAttribute('aria-pressed',stage);
  $('views').innerHTML=['front','side','back','detail'].map((v,i)=>
    '<button data-view="'+v+'" aria-pressed="'+(v===view)+'">'+t(['正面|Front','側面|Side','背面|Back','細節|Detail'][i])+'</button>').join('');
  $('status').innerHTML=failed?t('靜態參考圖 · 依右側規格為準|Static reference · See design specs')+' <button id="retry">'+t('重試 3D|Retry 3D')+'</button>':viewer?'':t('載入 3D 樣衣中…|Loading the 3D sample…');
  $('views').hidden=$('light').hidden=!viewer;
}
async function load(){
  failed=false;
  sync();
  try {
    const mod=await import('./viewer.js');
    viewer=await mod.createViewer($('model'),()=>{
      view='';
      for(const b of $('views').children)b.setAttribute('aria-pressed','false');
    });
    $('model').querySelector('canvas').addEventListener('webglcontextlost',()=>{
      viewer=null; failed=true; $('model').innerHTML='<img src="assets/stone.webp" alt="">';sync();
    });
    sync();
  } catch(error){
    console.error(error);
    viewer=null; failed=true;
    $('model').innerHTML='<img src="assets/stone.webp" alt="">';
    sync();
  }
}
function swatch(key,id){
  if(key==='palette'){
    const c=palette[id];
    return '<i class="duo" style="--one:'+c.primary+';--two:'+c.secondary+'"></i>';
  }
  if(key==='material')return '<img src="assets/'+id+'.webp" alt="">';
  return '';
}
function choices(){
 const d=session.draft;
 return '<div class="tabs" role="group" aria-label="'+t('調整項目|Design options')+'">'+keys.map(k=>
  '<button data-tab="'+k+'" aria-pressed="'+(k===tab)+'">'+t(fields[k].title)+'</button>').join('')+'</div>'+
 '<div class="options">'+fields[tab].options.map(([id,price,name,desc])=>{
   const on=d[tab]===id;
   const diff=price-option(d,tab)[1];
   return '<button class="choice" data-opt="'+id+'" aria-pressed="'+on+'">'+swatch(tab,id)+
     '<span><b>'+t(name)+'</b><small>'+t(desc)+'</small></span><em>'+
     (on?'✓ ':diff>0?'+':'')+(on?price:diff)+'<small>'+t(on?'已計入|included':'差額|change')+'</small></em></button>';
 }).join('')+'</div>';
}
function budget(){
 const d=session.draft,used=cost(d),left=100-used, locked=left<0;
 const unchanged=latest()&&same(d,session.versions[shown]);
 const hint=locked?t('超支 |Over by ')+(-left):t('餘額 |Left ')+left;
 const action=latest()?t('送交修訂稿|Send revision'):t('送交試身|Send for fitting');
 const cheaper=keys.map(k=>({k,save:option(d,k)[1]-Math.min(...fields[k].options.map(o=>o[1]))})).filter(o=>o.save>0);
 return '<div class="budget '+(locked?'over':'')+'"><div class="line"><button id="bill">'+t('打樣預算|Sample budget')+' <strong>'+used+'</strong> / 100 ⓘ</button><b>'+hint+'</b></div>'+
 '<div class="bar"><i style="width:'+Math.min(used,100)+'%"></i></div>'+
 (locked?'<div class="savings">'+t('最多可省|Save up to')+' '+cheaper.map(o=>'<button data-tab="'+o.k+'">'+t(fields[o.k].title)+' −'+o.save+'</button>').join(' ')+'</div>':'')+
 '<button class="primary" id="send" '+(locked||unchanged||!session.touched?'disabled':'')+'>'+
 (locked?t('調整至 100 以內再交稿|Reduce cost to 100 or less'):unchanged?t('先試改一項設計|Change one design choice'):!session.touched?t('先調整任一項設計以試看變化|Adjust any option to test a change'):action+'  →')+'</button></div>';
}
function edit(){
 return '<div class="kicker">'+t('舞台服裝委託|Stage costume brief')+'</div><h1>'+title()+'</h1>'+
 (latest()?'<p class="quote">'+t(review(session.versions[shown])[0])+'</p><button class="link" id="cancel">'+t('返回試身意見|Return to fitting')+'</button>':
 '<p class="quote">'+brief()+'</p>')+choices()+budget();
}
function compare(){
 const v=session.versions;
 const d=current();
 const prev=v[session.parents?.[shown] ?? (shown-1)];
 return '<div class="history">'+v.map((_,i)=>'<button data-version="'+i+'" aria-pressed="'+(i===shown)+'">'+t('樣衣 |Look ')+num(i+1)+'</button>').join('')+'</div>'+
 '<div class="line spec"><b>'+t('打樣成本|Sample cost')+' '+cost(d)+' / 100</b><span>'+(prev?t('比原稿 |Change ')+(cost(d)-cost(prev)>0?'+':'')+(cost(d)-cost(prev)):'')+'</span></div>'+
 '<dl>'+keys.map(k=>'<dt>'+t(fields[k].title)+'</dt><dd>'+(prev&&prev[k]!==d[k]?'<s>'+nameOf(prev,k)+'</s> → ':'')+nameOf(d,k)+'</dd>').join('')+'</dl>';
}
function responseToRevision(){
 const parent=session.versions[session.parents?.[shown] ?? (shown-1)];
 if(!parent)return '';
 const d=current();
 const notes={
   material:t('改了布料，需重新測試聲音和反光。|Check sound and glare again with the new fabric.'),
   silhouette:t('下襬展幅改了，讓澄試一次深蹲和跨步。|Test a deep squat and a stride in the new cut.'),
   hem:d.hem==='long'?t('增加了拖尾，低轉時再檢查腳邊空間。|A longer trail needs another floor-clearance test.'):
     d.hem==='none'||parent.hem==='long'?t('腳邊少了布料，從後排再看轉身輪廓是否夠清楚。|Less fabric at the feet. Check the turn from the last row.'):
     t('背面多了層次，試轉身看垂片是否纏住。|The back gains a layer. Check for tangles in a turn.'),
   trim:d.trim==='plain'?t('移走頭飾，確認近鏡時還有沒有視覺焦點。|Check the close-up without the headpiece.'):t('加了頭飾，試快速甩頭檢查穩定度。|Check the new headpiece during a quick head turn.'),
   palette:t('換了顏色，請在白光和藍光下各看一次。|Recheck the new colour under both lights.')
 };
 const changed=keys.filter(k=>parent[k]!==d[k]);
 return '<details open><summary>'+t('改稿後要驗證什麼？|What needs retesting?')+'</summary><ul>'+changed.map(k=>'<li>'+notes[k]+'</li>').join('')+'</ul></details>';
}
function fitting(){
 const d=current(),notes=review(d);
 return '<div class="kicker">'+t('模擬試身回饋|Simulated fitting')+'</div><h1>'+t('澄的試身筆記|Ching’s fitting notes')+'</h1>'+
 '<p class="quote">“'+t(notes[0])+'”</p><strong>'+t('打樣師提醒|Sample maker’s notes')+'</strong><p>'+t(notes[1])+'</p>'+
 '<details><summary>'+t('燈光與飾件檢查|Light and fastenings')+'</summary><p>'+t(notes[2])+' '+t(notes[3])+'</p></details>'+responseToRevision()+compare()+
 '<button class="primary" id="revise">'+t('以這一稿修改|Revise this look')+' →</button><button class="secondary" id="approve">'+t('選這一稿，說明取捨|Keep this look and explain')+'</button>';
}
function explain(){
 return '<div class="kicker">'+t('交給製衣團隊|Production handoff')+'</div><h1>'+t('設計說明|Design rationale')+'</h1>'+
 '<p>'+t('定稿 |Selected look ')+num(shown+1)+' · '+title()+' · '+cost(current())+' / 100</p>'+
 '<label for="why">'+t('你保留或改了什麼？為了滿足澄的要求，你放棄了什麼？|What did you keep or change for Ching, and what did you give up?')+'</label>'+
 '<textarea id="why" rows="4" maxlength="600">'+esc(session.why)+'</textarea>'+
 '<label for="test">'+t('還有哪個風險？下次試身你會怎樣驗證？|What risk remains? How would you check it in a fitting?')+'</label>'+
 '<textarea id="test" rows="3" maxlength="400">'+esc(session.test)+'</textarea>'+
 '<button id="finish" class="primary" '+(session.why.trim()&&session.test.trim()?'':'disabled')+'>'+t('生成設計單|Create design sheet')+' →</button>'+
 '<button class="secondary" id="back">'+t('返回比較|Back to comparison')+'</button>';
}
function sheet(){
 const d=current();
 const parent=session.versions[session.parents?.[shown]];
 const changes=parent ? keys.filter(k=>parent[k]!==d[k]).map(k=>nameOf(parent,k)+' → '+nameOf(d,k)).join(' · ') : '';
 return '<div class="deliverable"><div class="kicker">'+t('舞台服裝設計單|Costume specification')+'</div><h1>'+title()+'</h1><p>'+t('客戶 · 澄　定稿 |Ching · Final look ')+num(shown+1)+'</p>'+
 '<dl>'+keys.map(k=>'<dt>'+t(fields[k].title)+'</dt><dd>'+nameOf(d,k)+' · '+option(d,k)[1]+'</dd>').join('')+'</dl>'+
 '<p>'+t('基本製作 42 · 總計 |Base 42 · Total ')+cost(d)+' / 100</p>'+
 (changes?'<strong>'+t('改稿紀錄|Revision')+'</strong><p>'+changes+'</p>':'')+
 '<strong>'+t('我的設計取捨|My decision')+'</strong><p class="own">'+esc(session.why)+'</p><strong>'+t('下一次試身|Next fitting')+'</strong><p class="own">'+esc(session.test)+'</p></div>'+
 '<p class="muted noPrint">'+t('可列印或匯出設計單，帶去與導師討論取捨，或回到|Export this sheet to discuss your trade-offs with a tutor, or compare roles in your ')+'<a class="link" href="../#log">'+t('預演總覽|rehearsal log')+'</a>.</p>'+
 '<button class="primary noPrint" id="print">'+t('列印或儲存 PDF|Print or save PDF')+'</button><button class="secondary noPrint" id="saveText">'+t('儲存文字檔|Save text')+'</button><button class="secondary noPrint" id="reopen">'+t('編輯說明|Edit notes')+'</button>';
}
function render(focus){
 document.documentElement.lang=en?'en':'zh-HK';
 $('language').textContent=en?'中文':'EN';
 $('allStudios').textContent=t('← 所有工作室|← All studios');
 $('instructions').textContent=t('委託詳情|Brief');
 const step=session.mode==='design'?0:session.mode==='review'?1:2;
 $('steps').innerHTML=['設計樣衣|Design','試身與修改|Fitting','交付|Handoff'].map((s,i)=>'<span '+(i===step?'aria-current="step"':'')+'>'+t(s)+'</span>').join('');
 $('panel').innerHTML=({design:edit,review:fitting,explain,sheet})[session.mode]();
 document.body.dataset.mode=session.mode;
 sync();
 save();
 if(focus) document.querySelector(focus)?.focus({preventScroll:true});
}
function navigate(mode){
 session.mode=mode;
 session.shown=shown;
 render();
 const heading=$('panel').querySelector('h1');
 heading.tabIndex=-1;
 heading.focus({preventScroll:true});
 window.scrollTo(0,0);
}
function dialog(body){
 $('info').innerHTML='<button class="close" aria-label="'+t('關閉|Close')+'">×</button>'+body;
 $('info').showModal();
}
function showBrief(){
 dialog('<h2>'+title()+'</h2><p>'+brief()+'</p><p>'+t('舞台以黑幕和冷藍燈為主。用 100 點打樣費交付一套造型，連同設計理由及下次試身要驗證的動作。|The stage has a black backdrop and blue side lighting. Use 100 sample units for one costume, a rationale and a fitting test.')+'</p><ol>'+
 ['選擇布料和剪裁，拖動樣衣看背面，切換燈光。|Choose a fabric and cut. Drag to inspect the back and try both lights.','點預算看成本。交稿後可比較修改，也可保留原稿。|Check the budget breakdown. Revise after the fitting or keep the first sample.','寫下取捨，再列印設計單。|Explain your choices and print the design sheet.'].map(s=>'<li>'+t(s)+'</li>').join('')+
 '</ol><p>'+t('教學模擬。點數代表相對成本。靜態樣衣用來檢視造型，動作安全與布料表現需實物試穿。|Simulated brief and costs. The model shows the look. Test movement and fabric behaviour in a physical fitting.')+'</p><small>'+t(saved?'進度儲存在此瀏覽器。|Saved in this browser.':'此頁關閉後進度會消失。|Progress will be lost when closed.')+'</small><button id="restart" class="secondary">'+t('重新接案|Start over')+'</button>');
}
function showBill(){
 const d=session.draft;
 dialog('<h2>'+t('打樣費明細|Sample costs')+'</h2><dl><dt>'+t('基本製作|Base')+'</dt><dd>42</dd>'+keys.map(k=>'<dt>'+t(fields[k].title)+'</dt><dd>'+nameOf(d,k)+' · '+option(d,k)[1]+'</dd>').join('')+'</dl><strong>'+t('合計 |Total ')+cost(d)+' / 100</strong><p>'+t('點數模擬布料與製作工時。選項旁的正負數是換款後的差額。|Units represent material and labour. Signed amounts show the difference if you switch.')+'</p>');
}


document.addEventListener('input',e=>{
  const key=e.target.id;
  if(key!=='why' && key!=='test') return;
  session[key]=e.target.value;
  session.notes ??= {};
  session.notes[shown]={why:session.why,test:session.test};
  $('finish').disabled=!(session.why.trim()&&session.test.trim());
  save();
});
document.addEventListener('click',e=>{
 const b=e.target.closest('button');
 if(!b)return;
 const a=b.dataset;
 if(b.classList.contains('close'))return $('info').close();
 if(a.view){
   view=a.view;
   viewer.angle(view);
   sync();
   return document.querySelector('[data-view="'+view+'"]').focus({preventScroll:true});
 }
 if(a.tab){
   tab=a.tab;
   render('.tabs [data-tab="'+tab+'"]');
   if (b.closest('.savings')) document.querySelector('.tabs').scrollIntoView({block:'center'});
   return;
 }
 if(a.opt){
   session.draft[tab]=a.opt;
   session.touched=true;
   render('[data-opt="'+a.opt+'"]');
   $('announce').textContent=nameOf(session.draft,tab)+' · '+cost(session.draft)+' / 100';
   return;
 }
 if(a.version!==undefined){
   shown=Number(a.version);
   session.shown=shown;
   render('[data-version="'+shown+'"]');
   return;
 }
 switch(b.id){
  case 'light': stage=!stage; sync(); break;
  case 'retry': load(); break;
  case 'instructions':showBrief();break;
  case 'bill':showBill();break;
  case 'language': {
    en=!en;
    const url=new URL(location.href);
    if(url.searchParams.has('lang')){
      url.searchParams.delete('lang');
      history.replaceState(null,'',url);
    }
    render('#language');
    break;
  }
  case 'send':
   if(cost(session.draft)>100)return;
   const match=session.versions.findIndex(d=>same(d,session.draft));
   if(match===-1){
     session.parents ??= [];
     session.parents.push(shown);
     session.versions.push({...session.draft});
   }
   shown=match===-1?session.versions.length-1:match;
   navigate('review');break;
  case 'cancel':navigate('review');break;
  case 'revise':
   session.draft={...current()};
   session.touched=true;
   tab=session.draft.hem==='long'?'hem':'silhouette';
   navigate('design');break;
  case 'approve':
   if(session.notesFor!==shown){
     session.notesFor=shown;
     session.why=session.notes?.[shown]?.why || '';
     session.test=session.notes?.[shown]?.test || '';
   }
   navigate('explain');break;
  case 'back':navigate('review');break;
  case 'finish':navigate('sheet');break;
  case 'reopen':navigate('explain');break;
  case 'print':window.print();break;
  case 'saveText':{
    const node=document.querySelector('.deliverable');
    if(!node)break;
    const file=new Blob([node.innerText],{type:'text/plain;charset=utf-8'});
    const link=document.createElement('a');
    link.download='fashion-handoff.txt';
    link.href=URL.createObjectURL(file);
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),5000);
    break;
  }
  case 'restart':
   $('info').innerHTML='<h2>'+t('清除這次委託？|Clear this project?')+'</h2><p>'+t('所有樣衣和設計說明都會刪除。|This deletes all drafts and notes.')+'</p><button class="close secondary">'+t('取消|Cancel')+'</button><button id="confirm" class="primary">'+t('清除並重新開始|Clear and restart')+'</button>';
   $('info').querySelector('.close').focus();break;
  case 'confirm':
   $('info').close();session=fresh();shown=-1;tab='material';stage=false;view='front';viewer?.angle(view);navigate('design');break;
 }
});
if(Number.isInteger(session.shown)&&session.versions[session.shown])shown=session.shown;
render();
load();
