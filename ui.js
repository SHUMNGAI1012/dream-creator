import { starter } from './booking.js'
export const app=document.getElementById('app')
export const dialog=document.getElementById('dialog')
export const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const button=(act,text,cls='',attrs='')=>'<button type="button" data-act="'+act+'" class="'+cls+'" '+attrs+'>'+text+'</button>'
export const pressed=on=>'aria-pressed="'+on+'"'
export const input=(key,title,value,placeholder='',mandatory=true)=>'<label>'+title+'<textarea rows="3" maxlength="850" data-note="'+key+'" placeholder="'+escape(placeholder)+'" '+(mandatory?'required':'')+'>'+escape(value||'')+'</textarea></label>'
export const files=()=>'<div class="tools noPrint">'+button('print','Print / PDF','primary')+button('saveText','Save text','quiet')+'</div>'
const blankCode=()=>({program:[...starter],history:[],page:'lab',scenario:0,step:null,trials:[],cause:'',caution:'',ran:false})
const blankField=()=>({source:0,asked:[[],[],[]],pins:[],page:'interviews',claim:'',systemic:'',limit:'',next:'',message:'',previous:''})
const blankReflection=()=>({friction:'',surprise:''})
const store='dc-career-studios-1'
export const state={code:blankCode(),field:blankField(),reflection:blankReflection(),saved:true}
try{
  const record=JSON.parse(localStorage.getItem(store))
  if(record){
    state.code={...blankCode(),...(record.code||{})}
    state.field={...blankField(),...(record.field||{})}
    state.reflection={...blankReflection(),...(record.reflection||{})}
  }
}catch{state.saved=false}
export function reset(hash){
  if(hash==='#engineer')state.code=blankCode()
  else if(hash==='#log')state.reflection=blankReflection()
  else state.field=blankField()
}
export function announce(text){document.getElementById('live').textContent=text}
export function persist(){
  try{localStorage.setItem(store,JSON.stringify(state))}
  catch{state.saved=false;announce('Storage unavailable. Keep this tab open.')}
}
