import { engineering, handleCode, bindTrace, engineeringBrief } from './engineer.js'
import { research, handleField, researchBrief, selectText, canPublish } from './field.js'
import { state, persist, app, dialog, button, reset, escape, input, files } from './ui.js'

const roles = [
  ['Fashion Designer','./atelier/?lang=en','Cut a stage costume, inspect the drape in 3D and revise it after a fitting.','stone','./atelier/assets/stone.webp'],
  ['Software Engineer','#engineer','Two tickets, one seat. Trace the booking bug and ship a tested fix.','film','theatre.jpg'],
  ['Service Researcher','#researcher','A reserved camera sits untouched. Interview borrowers and redesign collection.','photo','camera.jpg']
]
function readAtelier(){
  try{
    const record=JSON.parse(localStorage.getItem('dc-atelier-1'))
    return record && typeof record==='object' ? record : null
  }catch{return null}
}
function studioStatus(){
  const a=readAtelier()
  const fashion=a?.mode==='sheet'?'Handoff ready':a&&(a.touched||a.versions?.length||a.mode!=='design')?'In progress':'Not started'
  const c=state.code
  const engineer=c.page==='deliver'?'Handoff ready':(c.ran||c.trials.length||c.history.length||c.page!=='lab')?'In progress':'Not started'
  const f=state.field
  const researcher=f.page==='report'?'Handoff ready':(f.pins.length||f.asked.some(q=>q.length)||f.page!=='interviews')?'In progress':'Not started'
  return [fashion,engineer,researcher]
}
const statusClass=s=>s==='Handoff ready'?'ready':s==='In progress'?'active':'idle'
function home(){
  const statuses=studioStatus()
  const completed=statuses.filter(s=>s==='Handoff ready').length
  return '<div class="home"><small class="eyebrow">Career reality rehearsal</small><h1>Choose your studio</h1><p class="lead">Try the real constraints, revisions and blind spots behind a role — no personality tests or match scores.</p><div class="shelf">'+roles.map(([job,link,action,theme,img],i)=>
    '<a class="'+theme+'" href="'+link+'"><span class="status '+statusClass(statuses[i])+'">'+statuses[i]+'</span><img src="'+img+'" alt=""><strong>'+job+' ↗</strong><p>'+action+'</p></a>').join('')+
    '</div><p class="foot"><span>Each studio rehearses one realistic slice of a role with fictional clients. '+(state.saved?'Progress saves in this browser.':'Storage unavailable. Keep this tab open.')+'</span><a class="link" href="#log">My rehearsal log ('+completed+'/3 ready) →</a></p></div>'
}
function studioSummary(i,status){
  const a=readAtelier()
  if(i===0){
    const count=a?.versions?.length||0
    const note=a?.why?.trim()
    return note?escape(note):status==='Not started'?'No costume draft saved yet.':count?count+' look(s) saved. Open the studio to finish your design rationale.':'Draft in progress. Send a look for fitting to continue.'
  }
  if(i===1){
    const c=state.code
    return c.cause?.trim()?escape(c.cause):status==='Not started'?'No booking trace started yet.':c.trials.length?'Last check run: '+c.trials.at(-1).score+'/5 passed.':'Workbench in progress. Pass all 5 checks to write your release note.'
  }
  const f=state.field
  return f.claim?.trim()?escape(f.claim):status==='Not started'?'No interviews started yet.':f.pins.length?f.pins.length+' evidence excerpt(s) clipped.':'Fieldwork in progress. Sort evidence to draft your proposal.'
}
function rehearsalLog(){
  const statuses=studioStatus()
  const r=state.reflection
  const cards=roles.map(([job,link],i)=>{
    const s=statuses[i]
    const extra=i===2&&state.field.systemic?.trim()?'<small class="logSub">Wider service change: '+escape(state.field.systemic)+'</small>':''
    return '<article class="logCard"><span class="status '+statusClass(s)+'">'+s+'</span><h2>'+job+'</h2><p>'+studioSummary(i,s)+'</p>'+extra+'<a class="link noPrint" href="'+link+'">Open studio →</a></article>'
  }).join('')
  return '<div class="heading"><div><small class="eyebrow">Cross-role reflection</small><h1>My rehearsal log</h1><p>Compare what felt energising or frustrating across studios. Export this sheet for a mentor, tutor, or portfolio discussion.</p></div></div>'+
    '<div class="deliverable"><section class="logGrid">'+cards+'</section>'+
    '<section class="paper"><h2 class="noMargin">Reflect across roles</h2><p class="muted">Compare the kinds of thinking, uncertainty and trade-offs you just experienced. Your notes stay in this browser.</p>'+
    input('friction','Which kind of constraint or friction felt energising to work through, and which felt draining?',r.friction,'e.g. debugging timing edge cases vs. weighing conflicting interviews vs. balancing fabric and cost',false)+
    '<p class="printOnly own" id="print-friction">'+escape(r.friction||'—')+'</p>'+
    input('surprise','What assumption about these roles changed after trying the actual work?',r.surprise,'What felt different from how you imagined the job before starting?',false)+
    '<p class="printOnly own" id="print-surprise">'+escape(r.surprise||'—')+'</p>'+
    '<div class="noPrint">'+files()+button('clearLog','Clear reflection','link')+'</div></section></div>'
}
const nav=document.getElementById('nav')
const brief=document.getElementById('brief')
function render(focus,top=false){
  const role=location.hash.slice(1)
  const engineeringMode=role==='engineer'
  const fieldMode=role==='researcher'
  const logMode=role==='log'
  document.body.className=engineeringMode?'code':fieldMode?'field':logMode?'log':'start'
  const title=engineeringMode?roles[1][0]:fieldMode?roles[2][0]:logMode?'My rehearsal log':'Career studios'
  document.title=title+' · Dream Creator'
  nav.innerHTML=engineeringMode||fieldMode||logMode?'<a href="#home">← All studios</a>':''
  brief.hidden=!engineeringMode&&!fieldMode
  app.innerHTML=engineeringMode?engineering():fieldMode?research():logMode?rehearsalLog():home()
  persist()
  if(top) {
    const heading=app.querySelector('h1')
    heading.tabIndex=-1
    heading.focus({preventScroll:true})
    window.scrollTo(0,0)
  } else if(focus) {
    const target=document.querySelector(focus)
    target?.focus({preventScroll:true})
    if(target && (target.getBoundingClientRect().top<0||target.getBoundingClientRect().bottom>innerHeight))target.scrollIntoView({block:'nearest'})
  }
}
brief.onclick=()=>{
  dialog.innerHTML=button('close','Close','quiet')+(location.hash==='#engineer'?engineeringBrief:researchBrief)+
    '<p class="muted">This is a fictional training simulation. '+(state.saved?'Work saves locally on this device.':'Storage unavailable. Closing this tab will lose your work.')+'</p>'+button('clear','Restart this project','link')
  dialog.showModal()
}
document.addEventListener('click',e=>{
  const btn=e.target.closest('button[data-act]')
  if(!btn)return
  const act=btn.dataset.act
  if(act==='close')return dialog.close()
  if(act==='clear'){
    dialog.innerHTML='<h2>Clear this project?</h2><p>The work for this role will be deleted from this browser.</p>'+button('close','Cancel','quiet')+button('confirm','Clear project','primary')
    return dialog.querySelector('button').focus()
  }
  if(act==='clearLog'){
    dialog.innerHTML='<h2>Clear your reflection notes?</h2><p>Your studio drafts and reports stay saved. Only the cross-role reflection notes will be cleared.</p>'+button('close','Cancel','quiet')+button('confirm','Clear reflection','primary')
    dialog.showModal()
    return dialog.querySelector('button').focus()
  }
  if(act==='confirm'){
    reset(location.hash)
    dialog.close()
    return render(null,true)
  }
  if(act==='print')return window.print()
  if(act==='saveText'){
    let text=''
    let filename=location.hash.slice(1)+'-handoff.txt'
    if(location.hash==='#log'){
      filename='rehearsal-log.txt'
      const statuses=studioStatus()
      const parts=roles.map(([job],i)=>job+' ('+statuses[i]+')\n'+studioSummary(i,statuses[i]).replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&quot;','"').replaceAll('&amp;','&')+(i===2&&state.field.systemic?.trim()?'\nWider service change: '+state.field.systemic:''))
      text='Dream Creator · My rehearsal log\n\n'+parts.join('\n\n')+'\n\nWhich kind of constraint or friction felt energising, and which felt draining?\n'+(state.reflection.friction||'—')+'\n\nWhat assumption about these roles changed after trying the actual work?\n'+(state.reflection.surprise||'—')+'\n'
    }else{
      text=document.querySelector('.deliverable').innerText
    }
    const file=new Blob([text],{type:'text/plain;charset=utf-8'})
    const link=document.createElement('a')
    link.download=filename
    link.href=URL.createObjectURL(file)
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),5000)
    return
  }
  if(location.hash==='#engineer')handleCode(act,render)
  if(location.hash==='#researcher')handleField(act,render)
})
app.addEventListener('input',e=>{
  const key=e.target.dataset.note
  if(!key)return
  const data=location.hash==='#researcher'?state.field:location.hash==='#log'?state.reflection:state.code
  data[key]=e.target.value
  persist()
  const printEl=document.getElementById('print-'+key)
  if(printEl)printEl.textContent=data[key]||'—'
  const finish=app.querySelector('#finish')
  if(finish)finish.disabled=location.hash==="#researcher"?!canPublish():Array.from(app.querySelectorAll('[required]')).some(el=>!el.value.trim())
  if(key==='message'){
    const preview=document.getElementById('preview')
    if(preview)preview.textContent=data.message
  }
})
document.addEventListener('selectionchange',()=>{if(location.hash==='#researcher')selectText()})
const requestedRole=new URLSearchParams(location.search).get('studio')
if(!location.hash && ['engineer','researcher','log'].includes(requestedRole)){
  history.replaceState(null,'',location.pathname+'#'+requestedRole)
}
window.addEventListener('hashchange',()=>{dialog.close();render(null,true)})
render()

bindTrace(render)
