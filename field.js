import {state,button as btn,escape,pressed,input,files,announce,dialog} from './ui.js'

export const researchBrief=`<h2>The unclaimed camera</h2>
<p>At Harbour Library, a loan kit came back to the shelf without leaving the building. The manager suspects forgetfulness and wants a second reminder. Find out what that explanation misses.</p>
<ol><li>Ask about a specific collection attempt. Different questions reveal different details. Check the original notice and the desk log.</li><li>Highlight the useful part of a reply, or clip it all. In your notebook, separate supporting evidence from details that complicate your interpretation.</li><li>Write a finding, its limits and a revised pickup message. Test your wording against the case records. Hand off a plan for what to learn next.</li></ol>
<p>All interviews are scripted. The portraits are illustrative stock photographs. In a live project, obtain informed consent and remove identifying details before sharing notes.</p>`

const people=[
 {name:'Maya',role:'Missed collection',image:'face4',intro:'I booked the kit for a portrait project. I never got to use it.',
 questions:[
  ['Walk me through that afternoon.','I left class at five. I got to the main library counter at 5:18. They pointed upstairs, but the equipment room was dark.'],
  ['What did the confirmation say?','I kept the email open on the bus. It said “Collect today”. The library website said they shut at eight.'],
  ['Would a second reminder help?','Probably, I suppose. I get a lot of messages.'],
  ['What happened when you got upstairs?','The sign said five. Even if I had run straight up, my class finished when the desk closed.',0],
  ['What did you do with that email?','I showed it to the person at the main counter. We both searched for a room number. Neither of us could find one.',1],
  ['What did you remember on the day?','I checked my booking before class and again on the bus. The camera was the reason I came in.',2]
 ]},
 {name:'Theo',role:'Collected on time',image:'face0',intro:'I borrowed a camera for my school newspaper. My pickup was quick.',
 questions:[
  ['Tell me about your last pickup.','I knew to go straight to the second floor. I went in my lunch break and got the kit in five minutes.'],
  ['What helped you find the desk?','My sister borrowed a microphone last term. She told me about the side staircase and the early closing time.'],
  ['Was there a time it went differently?','Last month I actually forgot the booking. I only remembered when the expiry email arrived.'],
  ['How did you fit it around school?','My teacher let me leave early for lunch. On a normal Wednesday I would have to come after five.',0],
  ['Where would you have looked first?','Without her directions I would have queued at the main desk with the book returns.',1],
  ['What would have reminded you then?','A calendar alert before lunch would help. Another email in the morning would probably get buried.',2]
 ]},
 {name:'Leon',role:'Equipment desk staff',image:'face2',intro:'At closing I mark every kit still here as uncollected. That puts it back in circulation.',
 questions:[
  ['What does “uncollected” tell you?','Only that I did not scan the kit out. Someone could have forgotten, come late, or been waiting downstairs.'],
  ['Show me how closing works.','The equipment room closes at five. Book returns stay open until eight. I lock up before helping on another floor.'],
  ['What could the team change this week?','We can change the confirmation text now. We can take requests for another date by phone before five. Extra staffing takes longer.'],
  ['Do you hear from late visitors?','The main desk sometimes leaves us notes. We do not log them against individual bookings.',0],
  ['What does the borrower see?','The equipment-desk hours are on our door. The online booking uses the general library email template.',1],
  ['Can someone else collect a kit?','No. We match the student card to the borrower at the equipment desk, Room 204.',2]
 ]}
]
const records=[
 ['Booking email','Camera kit C04 is ready. Collect today at Harbour Library. Bring your student card. Your reservation expires today.'],
 ['Door sign','Equipment loans · Room 204 · Level 2. Collection 12:00–17:00. Call the desk before 17:00 to request a new date.'],
 ['Desk log','16:59 · C04 still on shelf. 17:00 · C04 released. Reason code — uncollected. No arrival time recorded.'],
 ['Library website','Main library and book returns · 09:00–20:00. Individual service desks may operate different hours.']
]
const groups=['Unsorted','Supports','Complicates']
const tabs=['interviews','notebook','prototype']
let selection=null
export function selectText(){
 const range=window.getSelection()
 if(!range?.toString().trim())return
 const el=range.anchorNode?.parentElement?.closest('[data-quote]')
 if(!el||!el.contains(range.focusNode))return
 selection={key:el.dataset.quote,text:range.toString().trim()}
}
function quote(key){
 const [who,i]=key.split(':').map(Number)
 return who===3?records[i][1]:i===-1?people[who].intro:people[who].questions[i][1]
}
function source(key){
 const [who,i]=key.split(':').map(Number)
 return who===3?records[i][0]:people[who].name+' · '+people[who].role
}
function clip(key){
 const d=state.field
 const full=quote(key)
 const matching=d.pins.filter(pin=>pin.key===key)
 const count=matching.length
 const fullSaved=matching.some(pin=>pin.text===full)
 const label=count===0?'+ Clip evidence':!fullSaved?'+ Clip another excerpt ('+count+' saved)':'✓ Saved ('+count+') · Highlight to clip more'
 return '<blockquote data-quote="'+key+'">'+full+'</blockquote>'+btn('clip'+key,label,'clip')
}
function personNav(){
 const d=state.field
 return '<aside class="sources"><small class="eyebrow">Fieldwork</small>'+people.map((person,i)=>
  btn('source'+i,'<img src="'+person.image+'.jpg" alt="" width="44" height="44"><span><b>'+person.name+'</b><small>'+person.role+'</small></span>','who',pressed(i===d.source))).join('')+
  btn('source3','<span class="folder">≡</span><span><b>Records</b><small>Email, hours & log</small></span>','who',pressed(d.source===3))+
  '<p class="muted">Scripted interviews and fictional records. Portraits are illustrative.</p></aside>'
}
function interview(){
 const d=state.field,i=d.source
 const tip='<p class="muted">Tip: Highlight any specific phrase before clicking Clip, or clip the whole reply.</p>'
 if(i===3)return '<section class="transcript"><h2>Service records</h2>'+tip+records.map(([title],idx)=>'<article><b>'+title+'</b>'+clip('3:'+idx)+'</article>').join('')+'</section>'
 const person=people[i]
 const asked=d.asked[i]
 const questions=person.questions.map(([q,,parent],j)=>{
   if(asked.includes(j)||parent!==undefined&&!asked.includes(parent))return ''
   return btn('ask'+j,(parent!==undefined?'↳ ':'')+q,'question')
 }).join('')
 return '<section class="transcript"><div class="identity"><img src="'+person.image+'.jpg" alt="" width="76" height="76"><div><h2>'+person.name+'</h2><small>'+person.role+'</small></div></div>'+tip+
 '<article>'+clip(i+':-1')+'</article>'+
 asked.map(j=>'<article id="reply'+j+'"><small>You asked</small><b>'+person.questions[j][0]+'</b>'+clip(i+':'+j)+'</article>').join('')+
 (questions?'<section class="prompts"><small class="eyebrow">Ask '+person.name+'</small>'+questions+'</section>':'<p>End of interview. Compare this account with the service records.</p>')+'</section>'
}
function evidence(){
 const d=state.field
 const snippets=d.pins.map((pin,i)=>'<li><small>'+source(pin.key)+'</small>“'+escape(pin.text)+'”'+btn('removePin'+i,'Remove','link','aria-label="Remove excerpt '+(i+1)+'"')+'</li>').join('')
 return '<aside class="clippings"><h2>Notebook · '+d.pins.length+'</h2><p>'+ (d.pins.length?'Compare what people said with what the service recorded.':'Select a phrase and clip it, or clip a whole reply. Compare at least two sources.')+'</p><ol>'+snippets+'</ol>'+btn('notebook','Sort evidence →','primary')+'</aside>'
}
function pinCard(pin,i){
 return '<article class="pin"><small>'+source(pin.key)+'</small><p>“'+escape(pin.text)+'”</p><div class="tools">'+groups.map((g,j)=>btn('sort'+i+'-'+j,g,'chip',pressed(j===pin.group))).join('')+'</div>'+btn('removePin'+i,'Remove','link')+'</article>'
}
function ready(){
 const sorted=state.field.pins.filter(pin=>pin.group)
 const distinct=new Set(sorted.map(p=>p.key.startsWith('3:')?p.key:p.key[0]))
 return distinct.size>=2 && sorted.some(p=>p.group===1)&&sorted.some(p=>p.group===2)
}
function board(){
 const d=state.field
 return '<div class="boardIntro"><h2>Does a second reminder solve the problem?</h2><p>Compare at least two sources. Mark one excerpt that supports your working idea and one that complicates it. Change your idea as you learn.</p>'+
 input('claim','Working idea',d.claim,'What might explain the missed pickup?',false)+'</div>'+
 '<div class="boards">'+groups.map((name,j)=>'<section><h3>'+name+' · '+d.pins.filter(p=>p.group===j).length+'</h3>'+d.pins.map((pin,i)=>pin.group===j?pinCard(pin,i):'').join('')+'</section>').join('')+'</div>'+
 '<div class="tools">'+btn('interviews','← Collect more','quiet')+btn('prototype','Draft a change →','primary',ready()?'':'disabled')+'</div>'
}
function copyCheck(message){
 const checks=[
   ['Room 204',/\b204\b/],
   ['Closing time',/\b(17[:.]?00|5(:00)?\s*p\.?m)\b/i],
   ['Student card',/\bstudent\s+(card|id)\b/i],
   ['Rescheduling',/\b(rebook|reschedule|another date|new date|change (the |your )?date)\b/i]
 ]
 return '<small>Wording check · looks for phrases only</small><ul>'+
   checks.map(([label,pattern])=>'<li>'+label+' — '+(pattern.test(message)?'mentioned':'check manually')+'</li>').join('')+
   '</ul><p>Check the facts against the door sign. A phrase match cannot verify accuracy.</p>'
}
function prototype(){
 const d=state.field
 return '<div class="study"><div><h2>Rewrite the pickup message</h2><p>Use the actual service details. The team can edit the confirmation today. The desk still closes at 17:00.</p>'+
 '<details><summary>Check the source records</summary>'+records.map(([name,text])=>'<p><b>'+name+'</b><br>'+text+'</p>').join('')+'</details>'+
 input('message','Proposed confirmation',d.message,'Your camera kit is ready…',false)+
 btn('preview','Walk through the pickup','quiet')+
 (d.previous?'<details><summary>Compare previous wording</summary><p>'+escape(d.previous)+'</p></details>':'')+
 '</div><div class="mock"><small>Harbour Library · Email preview</small><h2>Camera kit C04</h2><p id="preview">'+escape(d.message)+'</p></div></div>'+
 '<div class="memo"><h2>Make the case</h2>'+d.pins.filter(p=>p.group).map(pin=>'<p><small>'+groups[pin.group]+' · '+source(pin.key)+'</small>“'+escape(pin.text)+'”</p>').join('')+
 input('claim','What did you learn?',d.claim)+input('systemic','Beyond the email: what wider service change would you propose?',d.systemic,'e.g. main-desk handoff after 17:00, pickup locker, or booking-time conflict alert')+input('limit','What could the evidence be missing?',d.limit)+input('next','What would you test with borrowers next?',d.next)+
 '<div class="tools">'+btn('notebook','Review evidence','quiet')+btn('publish','Create field report','primary','id="finish" '+(canPublish()?'':'disabled'))+'</div></div>'
}
export function canPublish(){
 const d=state.field
 return ready()&&[d.claim,d.message,d.systemic,d.limit,d.next].every(s=>s?.trim())
}
function report(){
 const d=state.field
 return '<section class="paper"><div class="deliverable"><small>Harbour Library · Simulated field study</small><h1>Camera collection</h1><h2>Finding</h2><p>'+escape(d.claim)+'</p>'+
 [1,2].map(g=>'<h2>'+groups[g]+'</h2>'+d.pins.filter(p=>p.group===g).map(p=>'<p>“'+escape(p.text)+'”<br>— '+source(p.key)+'</p>').join('')).join('')+
 '<h2>Limits</h2><p>'+escape(d.limit)+'</p>'+(d.previous&&d.previous!==d.message?'<h2>Previous draft</h2><p>'+escape(d.previous)+'</p>':'')+'<h2>Proposed confirmation</h2><p>'+escape(d.message)+'</p><h2>Wider service proposal</h2><p>'+escape(d.systemic)+'</p><h2>Next study</h2><p>'+escape(d.next)+'</p></div><p class="muted noPrint">Export this field report to discuss your findings with a tutor or team, or compare roles in your <a class="link" href="#log">rehearsal log</a>.</p>'+files()+btn('prototype','Edit report','link noPrint')+'</section>'
}
export function research(){
 const d=state.field
 if(d.page==='report')return report()
 return '<div class="heading"><div><small class="eyebrow">Harbour Library / Field study</small><h1>The unclaimed camera</h1><p>The manager wants another reminder. Find out why a camera went uncollected before recommending a change.</p></div><img src="camera.jpg" alt=""></div>'+
 '<div class="tabs">'+tabs.map((page,i)=>btn(page,['Interviews','Notebook · '+d.pins.length,'Prototype'][i],'tab',pressed(d.page===page)+(i===2&&!ready()?' disabled':''))).join('')+'</div>'+
 (d.page==='interviews'?'<div class="fieldwork">'+personNav()+interview()+evidence()+'</div>':d.page==='notebook'?board():prototype())
}
export function handleField(a,render){
 const d=state.field
 if(tabs.includes(a)||a==='publish'){
   if(a==='publish'&&!canPublish())return
   d.page=a==='publish'?'report':a
   return render(null,true)
 }
 if(a==='preview'){
   if(!d.message.trim())return document.querySelector('[data-note=message]').focus()
   dialog.innerHTML=btn('close','Close','quiet')+'<h2>Walk in Maya’s shoes</h2><blockquote>'+escape(d.message)+'</blockquote>'+copyCheck(d.message)+'<p>Class ends at 17:00. The desk shuts at 17:00. Could Maya collect the kit or request another day before class ends?</p><p>Now try Theo’s route. He is free at lunch, but this time his sister cannot give directions. Can he find the desk and bring the right ID?</p><p class="muted">Use these case constraints to review your own draft. These are simulated journeys.</p>'+btn('iterate','Save this wording and revise','primary')
   dialog.showModal()
   return
 }
 if(a==='iterate'){
   d.previous=d.message
   dialog.close()
   return render('[data-note=message]')
 }
 if(a.startsWith('source')){selection=null;d.source=Number(a.slice(6))}
 if(a.startsWith('ask')){
   selection=null
   const j=Number(a.slice(3))
   d.asked[d.source].push(j)
   render('#reply'+j+' button')
   document.querySelector('#reply'+j).scrollIntoView({block:'center'})
   announce(quote(d.source+':'+j))
   return
 }
 if(a.startsWith('clip')){
   const key=a.slice(4)
   const text=selection?.key===key&&quote(key).includes(selection.text)?selection.text:quote(key)
   selection=null
   if(d.pins.some(p=>p.key===key&&p.text===text)){
     announce('Already in notebook. Highlight a different phrase to clip a separate excerpt.')
     return
   }
   d.pins.push({key,text,group:0})
   announce('Clipped to your notebook.')
 }
 if(a.startsWith('removePin'))d.pins.splice(Number(a.slice(9)),1)
 if(a.startsWith('sort')){
   const [i,g]=a.slice(4).split('-').map(Number)
   d.pins[i].group=g
 }
 render('[data-act="'+a+'"]')
}
