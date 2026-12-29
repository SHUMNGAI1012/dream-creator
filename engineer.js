import {cases,commands,run,starter} from './booking.js'
import {state,button as btn,escape,pressed,input,files,announce} from './ui.js'

export const engineeringBrief=`<h2>Incident at North Cinema</h2>
<p>Alex and Sam both received a ticket for F6. The door list only shows Sam. The box office needs a fix before the next screening.</p>
<ol><li>Run the booking. Step through each request to find the point where both see an empty seat.</li><li>Move the code lines with the arrows. Each request pauses at <code>await</code>, giving another request a chance to run. Try changing what happens before and after that pause.</li><li>Run all five checks. One tests a lost confirmation. Consider how to recognise someone who already owns a ticket.</li><li>Explain the failure and one production risk in a release note.</li></ol>
<p>Each line runs in a small, single-process simulator. Real booking services also need database guarantees across servers. Here, claim() combines checking and writing a free seat in a single operation.</p>`
function seatMap(scenario,frame){
  const rows=['A','B','C','D','E','F']
  const row=r=>'<div><small>'+r+'</small>'+Array.from({length:10},(_,i)=>{
    const last=r==='F'&&i===5
    return '<i class="'+(last?(frame.owner?'claimed':'last'):'')+'">'+(last?'6':'')+'</i>'
  }).join('')+'</div>'
  return '<div class="cinema"><div class="screen">SCREEN</div><div class="seats" aria-hidden="true">'+rows.map(row).join('')+'</div>'+
    '<div class="ledger"><span>F6 · Door list</span><b>'+ (frame.owner||'Available')+'</b></div></div>'+
    '<div class="guests">'+scenario.guests.map((name,i)=>'<div><b>'+name+(scenario.guests[1]===scenario.guests[0]&&i?' · retry':'')+'</b><span class="'+frame.replies[i]+'">'+frame.replies[i]+'</span></div>').join('')+'</div>'
}
function editor(frame){
 const d=state.code
 const lines=d.program.map((op,i)=>{
   const [label,code,note]=commands[op]
   const move=(direction,arrow,disabled)=>btn(direction+i,arrow,'move','aria-label="Move '+label+' '+direction+'" '+(disabled?'disabled':''))
   return '<li class="'+(frame.line===i?'running':'')+'"><div class="lineTop"><b>'+label+'</b><span>'+move('up','↑',i===0)+move('down','↓',i===d.program.length-1)+btn('remove'+i,'×','move','aria-label="Remove '+label+'"')+'</span></div><code>'+escape(code)+'</code><small>'+note+'</small></li>'
 }).join('')
 const extra=Object.keys(commands).filter(k=>!d.program.includes(k))
 return '<div class="subhead"><h2>Booking logic</h2>'+btn('undo','↶ Undo','link',d.history.length?'':'disabled')+'</div>'+
 '<p class="muted">Runs top to bottom. Move a line with ↑ ↓ or add an operation below.</p><ol class="lines">'+lines+'</ol>'+
 (extra.length?'<small class="eyebrow">Available operations</small><div class="tools">'+extra.map(k=>btn('add-'+k,'+ '+commands[k][0],'chip','title="'+commands[k][2]+'"')).join('')+'</div>':'')
}
const traceText=f=>(f.guest?f.guest+' · ':'')+f.message
function hint(d){
  if(!d.program.includes('pass'))return 'What prevents an expired pass from reaching the door list?'
  if(!d.program.includes('ticket'))return 'A name on the list is only half the job. The guest also needs a ticket.'
  if(d.scenario===2)return 'A busy seat could already belong to the guest trying again. Compare the guest name before rejecting the request.'
  if(d.scenario===3)return 'When could an invalid pass reach the write operation?'
  if(d.program.indexOf('free')>=0 && d.program.indexOf('free')<d.program.indexOf('pass'))return 'Pause after both guests read the seat as free. What might change while the pass check is waiting? Try keeping the final check and the write together.'
  return 'Follow the guest name from the first line to the reply. A return ends the request, so later lines never run.'
}
function checks(){
 const d=state.code
 if(!d.trials.length)return ''
 const results=cases.map(c=>run(d.program,c))
 const latest=d.trials.at(-1)
 const current=latest.code===d.program.join()
 const passed=results.filter(r=>r.pass).length
 if(!current)return '<p class="muted">Code changed. Run the checks again to test this version.</p>'
 return '<section class="tests"><h2>'+passed+' of 5 checks passed</h2>'+
 results.map((r,i)=>btn('case'+i,'<b>'+(r.pass?'✓':'×')+' '+cases[i].title+'</b><small>'+(r.reason||'Passed')+'</small>','test '+(r.pass?'ok':'bad'),pressed(i===d.scenario))).join('')+
 (passed===5?btn('release','Write release note →','primary'):'<p>Open a failing check to inspect its trace.</p>')+'</section>'
}
function previous(){
 const records=state.code.trials
 return !records.length?'':'<details><summary>Test history · '+records.length+'</summary>'+records.map((r,i)=>'<p>Run '+(i+1)+' · '+r.score+'/5<br>'+r.code.split(',').filter(Boolean).map(k=>commands[k][0]).join(' → ')+'</p>').join('')+'</details>'
}
let playback=null
function stopPlayback(){
  clearInterval(playback)
  playback=null
}
window.addEventListener('hashchange',stopPlayback)
function lab(){
 const d=state.code
 const scene=cases[d.scenario],test=run(d.program,scene)
 const frames=test.frames, pos=d.step??0, frame=frames[pos]
 const end=pos===frames.length-1
 return '<div class="heading"><div><small class="eyebrow">North Cinema / Incident 014</small><h1>One seat, two tickets</h1><p>Alex and Sam both booked F6. Reproduce the bug, then repair the booking logic.</p></div></div>'+
 '<div class="workbench"><div class="terminal"><div class="subhead"><h2>Live simulation</h2><small class="mono">F6</small></div>'+
 seatMap(scene,frame)+
 '<div class="tools">'+btn('run',d.step===null?'Run booking':'Run again','primary')+
 btn('play',playback?'Pause':'Slow replay','quiet')+btn('prev','←','quiet','aria-label="Previous event" '+(pos?'':'disabled'))+
 btn('next','Step →','quiet',end?'disabled':'')+'</div>'+
 '<div class="trace"><small class="eyebrow">'+scene.title+' · Event '+pos+' / '+(frames.length-1)+'</small>'+
 (frame.line>=0?'<code>Line '+(frame.line+1)+' · '+commands[frame.op][0]+'</code>':'')+'<p>'+traceText(frame)+'</p>'+(end?'<p class="'+(test.pass?'ok':'bad')+'">'+(test.pass?'✓ This case passes. Run all checks before release.':test.reason)+'</p>':'')+
 (d.step!==null?'<input type="range" aria-label="Inspect an event" min="0" max="'+(frames.length-1)+'" value="'+pos+'" id="seek">':'')+
 '<p class="muted">'+scene.brief+'</p></div>'+
 (end&&!test.pass?'<details><summary>What should I inspect?</summary><p>'+hint(d)+'</p></details>':'')+
 '<details><summary>Switch test case</summary>'+cases.map((c,i)=>btn('case'+i,c.title,'chip',pressed(i===d.scenario))).join('')+'</details></div>'+
 '<div class="editor">'+editor(frame)+'<div class="tools">'+btn('suite','Run all checks','primary',d.ran?'':'disabled')+btn('restore','Original code','link')+'</div>'+(!d.ran?'<p class="muted">Run the booking once on the left to reproduce the bug and unlock all 5 checks.</p>':'')+checks()+previous()+'</div></div>'
}
export function engineering(){
 const d=state.code
 if(d.page==='lab')return lab()
 const summary='<h1>Booking fix</h1><p>North Cinema · Five simulated checks passed.</p><pre>'+d.program.map(k=>escape(commands[k][1])).join('\n')+'</pre>'
 if(d.page==='release')return '<section class="paper">'+summary+
 input('cause','What let both guests book F6? How does your change prevent it?',d.cause)+
 input('caution','What would you still test before using this at a real cinema?',d.caution,'Consider two servers or a slow pass check.')+
 '<div class="tools">'+btn('deliver','Create release note','primary','id="finish" '+(d.cause.trim()&&d.caution.trim()?'':'disabled'))+btn('lab','Back to workbench','link')+'</div></section>'
 return '<section class="paper"><div class="deliverable">'+summary+'<h2>Cause and repair</h2><p>'+escape(d.cause)+'</p><h2>Remaining risk</h2><p>'+escape(d.caution)+'</p><h2>Checks</h2>'+cases.map(c=>'<p>✓ '+c.title+' · '+c.expected.join(' / ')+'</p>').join('')+'</div><p class="muted noPrint">Export this release note to discuss your debugging trade-offs with a tutor or mentor, or review all roles in your <a class="link" href="#log">rehearsal log</a>.</p>'+files()+btn('release','Edit note','link noPrint')+'</section>'
}
function seek(pos,render){
 stopPlayback()
 state.code.step=pos
 render('#seek')
 const f=run(state.code.program,cases[state.code.scenario]).frames[pos]
 announce(traceText(f))
}
export function handleCode(action,render){
 const d=state.code
 const wasPlaying=!!playback
 stopPlayback()
 if(action==='play'){
   if(wasPlaying){render('[data-act="play"]');return}
   const last=run(d.program,cases[d.scenario]).frames.length-1
   if(d.step===null||d.step===last)d.step=0
   d.ran=true
   playback=setInterval(()=>{
     if(document.querySelector('dialog[open]')){stopPlayback();render();return}
     d.step++
     if(d.step>=last)stopPlayback()
     const active=document.activeElement?.dataset?.act==='play'
     render(active?'[data-act="play"]':null)
   },850)
   render('[data-act="play"]')
   return
 }
 const move=action.match(/^(up|down|remove)(\d+)$/)
 const program=d.program
 let focus='[data-act="'+action+'"]'
 if(['lab','release','deliver'].includes(action)){
   d.page=action
   return render(null,true)
 }
 if(move||action.startsWith('add-')||action==='restore'||action==='undo'){
   if(action==='undo') d.program=d.history.pop()
   else {
     d.history.push([...program])
     d.history=d.history.slice(-40)
     if(move){
       const i=Number(move[2])
       const [op]=program.splice(i,1)
       if(move[1]!=='remove'){
         const j=i+(move[1]==='up'?-1:1)
         program.splice(j,0,op)
         const nextDirection = j===0?'down':j===program.length-1?'up':move[1]
         focus='[data-act="'+nextDirection+j+'"]'
       } else focus='[data-act="add-'+op+'"]'
     } else if(action==='restore')d.program=[...starter]
     else {program.push(action.slice(4));focus='[data-act="up'+(program.length-1)+'"]'}
   }
   d.step=null
   render(focus)
   announce('Updated logic. Run the booking again.')
   return
 }
 if(action==='suite'){
   const results=cases.map(c=>run(program,c))
   const failed=results.findIndex(r=>!r.pass)
   d.scenario=failed===-1?0:failed
   d.step=results[d.scenario].frames.length-1
   d.trials.push({code:program.join(),score:results.filter(r=>r.pass).length})
   d.trials=d.trials.slice(-15)
   render()
   document.querySelector('.tests').scrollIntoView({block:'nearest'})
   document.querySelector('.tests button').focus({preventScroll:true})
   announce(document.querySelector('.tests h2').textContent)
   return
 }
 if(action.startsWith('case'))d.scenario=Number(action.slice(4))
 const frames=run(program,cases[d.scenario]).frames
 const pos=action==='prev'?d.step-1:action==='next'?(d.step??0)+1:frames.length-1
 d.ran=true
 d.step=pos
 render(action.startsWith('case')?'[data-act="run"]':focus)
 if(action.startsWith('case'))document.querySelector('.terminal').scrollIntoView({block:'start'})
 announce(traceText(frames[pos]))
}
export function bindTrace(render){
 document.addEventListener('click',e=>{
   if(playback&&e.target.closest('#brief')){stopPlayback();render()}
 })
 document.addEventListener('change',e=>{
   if(e.target.id==='seek')seek(Number(e.target.value),render)
 })
}
