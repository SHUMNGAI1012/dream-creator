// Deterministic model of a single event loop. An awaited check yields to the
// other request. Synchronous reads and writes finish in the current turn.
export const starter = ['free', 'pass', 'save', 'ticket']
export const commands = {
  free: ['Check availability', 'if (owner) return "taken"', 'Stop if the seat already belongs to someone.'],
  pass: ['Verify pass', 'if (!await valid(pass)) return "denied"', 'Pause here. Another request can run while this one waits.'],
  save: ['Write booking', 'owner = guest', 'Put this guest on the list, replacing any previous name.'],
  ticket: ['Send ticket', 'return "confirmed"', 'Send a confirmation and end this request immediately.'],
  retry: ['Recognise a retry', 'if (owner === guest) return "confirmed"', 'Return the existing confirmation to its owner.'],
  claim: ['Claim if empty', 'if (!claim(guest)) return "taken"', 'Check and write together in a single operation. Reject a busy seat.']
}
export const cases = [
  {title:'Two guests', guests:['Alex','Sam'], expected:['confirmed','taken'], concurrent:true, owner:'Alex', brief:'Alex and Sam both tap Reserve before either pass check finishes. Only the first eligible guest should get F6.'},
  {title:'One guest', guests:['Alex'], expected:['confirmed'], owner:'Alex', brief:'Alex has a valid pass. Confirm the booking and keep Alex on the door list.'},
  {title:'Lost reply', guests:['Alex','Alex'], expected:['confirmed','confirmed'], owner:'Alex', brief:'Alex misses the first confirmation and taps again. Show the same booking instead of a sold-out message.'},
  {title:'Expired pass', guests:['Sam','Alex'], expected:['denied','confirmed'], owner:'Alex', invalid:0, brief:'Sam has an expired pass. The seat must stay free for Alex.'},
  {title:'Late arrival', guests:['Alex','Sam'], expected:['confirmed','taken'], owner:'Alex', brief:'Sam arrives after Alex has a ticket. Do not overwrite Alex’s booking.'}
]
export function run(program, scenario) {
  let owner = '', fault = ''
  const frames = []
  const replies = scenario.guests.map(()=>'waiting')
  const trace = (guest, op, line, message) => frames.push({guest,op,line,message,owner,replies:[...replies]})
  trace('', '', -1, 'F6 is the only seat left.')
  function* request(guest, index) {
    for (const [line,op] of program.entries()) {
      let result = '', message = ''
      if (op==='pass') {
        trace(guest,op,line,'Waiting for the pass check.')
        yield
        if (scenario.invalid===index) result='denied'
        else message='Pass is valid.'
      }
      if(op==='free'){
        if(owner) result='taken'
        else message='Reads F6 as free.'
      }
      if(op==='save'||op==='claim'){
        if(op==='claim' && owner) result='taken'
        else {
          if(owner && owner!==guest) fault='A booking overwrote '+owner+' before the list closed.'
          if(scenario.invalid===index) fault='An expired pass wrote to the door list.'
          if(!program.slice(0,line).includes('pass')) fault='The seat was written before the pass was verified.'
          message=owner?'Replaces '+owner+' on the door list.':'Writes '+guest+' to the door list.'
          owner=guest
        }
      }
      if(op==='retry'){
        if(owner===guest) result='confirmed'
        else message='No existing ticket for '+guest+'.'
      }
      if(op==='ticket') result='confirmed'
      if(result){
        if(result==='confirmed' && owner!==guest) fault='A ticket went out without a matching booking.'
        replies[index]=result
        message={confirmed:'Receives a ticket for F6.',taken:'Sees “seat taken”.',denied:'Pass declined.'}[result]
      }
      trace(guest,op,line,message)
      if(result) return
    }
    replies[index]='no reply'
    trace(guest,'',-1,'The function ended without a reply.')
  }
  const requests=scenario.guests.map(request)
  if(scenario.concurrent){
    let active=requests
    while(active.length) active=active.filter(task=>!task.next().done)
  } else {
    for(const task of requests) while(!task.next().done) { /* complete this request */ }
  }
  const wrong = replies.findIndex((reply,i)=>reply!==scenario.expected[i])
  const reason=fault || (wrong!==-1 ? scenario.guests[wrong]+' expected “'+scenario.expected[wrong]+'” but got “'+replies[wrong]+'”.' :
    owner!==scenario.owner?'The door list should show '+scenario.owner+'.':'')
  return {pass:!reason, reason, frames}
}
