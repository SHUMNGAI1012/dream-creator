import { engineering, handleCode, bindTrace, engineeringBrief } from './engineer.js'
import { research, handleField, researchBrief, selectText, canPublish } from './field.js'
import { state, persist, app, dialog, announce, button, reset } from './ui.js'

const roles = [
  ['Fashion Designer','./atelier/?lang=en','Cut a stage costume, inspect the drape in 3D and revise it after a fitting.','stone','./atelier/assets/stone.webp'],
  ['Software Engineer','#engineer','Two tickets, one seat. Trace the booking bug and ship a tested fix.','film','theatre.jpg'],
  ['Service Researcher','#researcher','A reserved camera sits untouched. Interview borrowers and redesign collection.','photo','camera.jpg']
]
function home(){
  return '<div class="home"><h1>Choose your studio</h1><div class="shelf">'+roles.map(([job,link,action,theme,img])=>
    '<a class="'+theme+'" href="'+link+'"><img src="'+img+'" alt=""><strong>'+job+' ↗</strong><p>'+action+'</p></a>').join('')+
    '</div><p class="foot">Practice projects with fictional clients. '+(state.saved?'Progress saves in this browser.':'Storage unavailable. Keep this tab open.')+'</p></div>'
}
const nav=document.getElementById('nav')
const brief=document.getElementById('brief')
function render(focus,top=false){
  const role=location.hash.slice(1)
  const engineeringMode=role==='engineer'
  const fieldMode=role==='researcher'
  document.body.className=engineeringMode?'code':fieldMode?'field':'start'
  const title=engineeringMode?roles[1][0]:fieldMode?roles[2][0]:'Career studios'
  document.title=title+' · Dream Creator'
  nav.innerHTML=engineeringMode||fieldMode?'<a href="#home" aria-label="'+title+' · Choose a career">'+title+' ⌄</a>':''
  brief.hidden=!engineeringMode&&!fieldMode
  app.innerHTML=engineeringMode?engineering():fieldMode?research():home()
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
  if(act==='confirm'){
    reset(location.hash)
    dialog.close()
    return render(null,true)
  }
  if(act==='print')return window.print()
  if(act==='saveText'){
    const file=new Blob([document.querySelector('.deliverable').innerText],{type:'text/plain;charset=utf-8'})
    const link=document.createElement('a')
    link.download=location.hash.slice(1)+'-handoff.txt'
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
  const data=location.hash==='#researcher'?state.field:state.code
  data[key]=e.target.value
  persist()
  const finish=app.querySelector('#finish')
  if(finish)finish.disabled=location.hash==="#researcher"?!canPublish():Array.from(app.querySelectorAll('[required]')).some(el=>!el.value.trim())
  if(key==='message')document.getElementById('preview').textContent=data.message
})
document.addEventListener('selectionchange',()=>{if(location.hash==='#researcher')selectText()})
const requestedRole=new URLSearchParams(location.search).get('studio')
if(!location.hash && ['engineer','researcher'].includes(requestedRole)){
  history.replaceState(null,'',location.pathname+'#'+requestedRole)
}
window.addEventListener('hashchange',()=>{dialog.close();render(null,true)})
render()

bindTrace(render)
