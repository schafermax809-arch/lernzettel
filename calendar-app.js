import {localDate,monthGrid,moveMonth,examId,linkState,shiftDate,weekLayout} from './calendar-model.mjs?v=week-1';
const $=selector=>document.querySelector(selector);
const make=(tag,text,className)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e;};
const config=window.WEITER_CALENDAR_CONFIG,sites=window.LEARNING_SITES||[];
const preview=location.hostname==='127.0.0.1'&&location.port==='49382'&&new URLSearchParams(location.search).get('preview')==='1';
const today=localDate();let focusDate=today,year=Number(today.slice(0,4)),month=Number(today.slice(5,7))-1;
let view='week',exams=[],links=new Map(),selected=null,session=null,client=null,canEdit=false,loading=false,sequence=0;
const short={Informatik:'INF',Spanisch:'SPA',Biologie:'BIO',Englisch:'ENG',Deutsch:'DEU',Mathe:'MAT',BRC:'BRC',VWL:'VWL'};
const dateLabel=date=>new Intl.DateTimeFormat('de-DE',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Berlin'}).format(new Date(date+'T12:00:00Z'));
function showMessage(text){$('#calendar-message').textContent=text||'';$('#calendar-message').hidden=!text;}
function status(exam){const state=linkState(exam,links,exams,sites);return !canEdit&&state.status==='review'?{...state,label:'Zuordnung offen'}:state;}
function focusOn(date){focusDate=date;year=Number(date.slice(0,4));month=Number(date.slice(5,7))-1;}
function setSelected(exam){selected=examId(exam);focusOn(exam.date);render();if(view==='week'){const block=$('.timetable-event[aria-pressed="true"]');block?.focus({preventScroll:true});block?.scrollIntoView({block:'nearest',inline:'nearest'});}}
function renderWeek(week){
  const board=$('#week-board');board.replaceChildren();board.dataset.days=String(week.days.length);
  const headers=make('div',undefined,'timetable-headers'),corner=make('div','Zeit','timetable-corner');headers.append(corner);
  for(const date of week.days){const header=make('div',undefined,'timetable-heading'+(date===today?' is-today':''));header.append(make('span',new Intl.DateTimeFormat('de-DE',{weekday:'short',timeZone:'Europe/Berlin'}).format(new Date(date+'T12:00Z'))));const time=make('time',new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',timeZone:'Europe/Berlin'}).format(new Date(date+'T12:00Z')));time.dateTime=date;header.append(time);headers.append(header);}
  const columns=make('div',undefined,'timetable-columns'),axis=make('div',undefined,'timetable-axis');axis.setAttribute('aria-hidden','true');
  const pixelsPerHour=76,height=(week.end-week.start)/60*pixelsPerHour;columns.style.height=height+'px';
  for(let minute=week.start;minute<=week.end;minute+=60){const tick=make('span',`${String(Math.floor(minute/60)).padStart(2,'0')}:00`,'time-tick'+(minute===week.end?' is-last':''));tick.style.top=((minute-week.start)/(week.end-week.start)*100)+'%';axis.append(tick);}
  columns.append(axis);
  for(const date of week.days){
    const column=make('section',undefined,'timetable-day'+(date===today?' is-today':''));column.setAttribute('aria-label',dateLabel(date));
    for(const item of week.events.filter(e=>e.exam.date===date)){
      const exam=item.exam,state=status(exam),button=make('button',undefined,'timetable-event');button.type='button';button.dataset.status=state.status;button.dataset.compact=String(item.height/100*height<90);
      button.style.top=`calc(${item.top}% + 2px)`;button.style.height=`calc(${item.height}% - 4px)`;button.style.left=`calc(${item.lane/item.lanes*100}% + 3px)`;button.style.width=`calc(${100/item.lanes}% - 6px)`;
      button.setAttribute('aria-pressed',String(selected===examId(exam)));button.setAttribute('aria-label',`${exam.subject}, ${dateLabel(date)}, ${exam.start} bis ${exam.end}, ${state.label}${exam.rooms?.length?', Raum '+exam.rooms.join(', '):''}`);
      button.append(make('strong',item.lanes>1?short[exam.subject]||exam.subject:exam.subject),make('span',`${exam.start}–${exam.end}`,'event-time'));
      if(exam.rooms?.length)button.append(make('span','Raum '+exam.rooms.join(', '),'event-room'));
      button.append(make('span',({ready:'Lernseite vorhanden',working:'In Arbeit',review:'Zuordnung offen',missing:'Lernseite fehlt'})[state.status],'event-site'));
      button.addEventListener('click',()=>setSelected(exam));column.append(button);
    }
    columns.append(column);
  }
  board.append(headers,columns);$('#week-empty').hidden=week.events.length>0;
}
function renderNext(){
  const now=new Date(),parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]));
  const next=exams.find(e=>e.date>today||(e.date===today&&e.end>`${parts.hour}:${parts.minute}`));
  const box=$('#next-exam');box.replaceChildren();box.hidden=!next;if(!next)return;
  const content=make('div');content.append(make('p','Nächste Klausur'),make('h2',next.subject+' · '+dateLabel(next.date)));
  const note=make('p',`${next.start}–${next.end} Uhr · ${status(next).label}`);content.append(note);
  const button=make('button','Klausur ansehen','primary');button.type='button';button.addEventListener('click',()=>setSelected(next));
  box.append(content,button);
}
function render(){
  const week=weekLayout(exams,focusDate),rangeDate=date=>new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',timeZone:'Europe/Berlin'}).format(new Date(date+'T12:00Z'));
  $('#month-title').textContent=view==='week'?`${rangeDate(week.days[0])} – ${rangeDate(week.days.at(-1))}${week.days.at(-1).slice(0,4)}`:new Intl.DateTimeFormat('de-DE',{month:'long',year:'numeric',timeZone:'Europe/Berlin'}).format(new Date(Date.UTC(year,month,1,12)));
  $('#period-caption').textContent=view==='week'?`Kalenderwoche ${week.number}`:view==='month'?'Monatsübersicht':'Klausuren im Monat';
  $('#calendar-date').value=focusDate;
  $('#week-view').hidden=view!=='week';$('#month-view').hidden=view!=='month';$('#list-view').hidden=view!=='list';
  for(const mode of ['week','month','list'])$(`#${mode}-view-button`).setAttribute('aria-pressed',String(view===mode));
  $('#previous-month').setAttribute('aria-label',view==='week'?'Vorherige Woche':'Vorheriger Monat');$('#next-month').setAttribute('aria-label',view==='week'?'Nächste Woche':'Nächster Monat');
  renderWeek(week);
  const byDay=new Map();for(const exam of exams){if(!byDay.has(exam.date))byDay.set(exam.date,[]);byDay.get(exam.date).push(exam);}
  const grid=$('#month-grid');grid.replaceChildren();
  for(const day of monthGrid(year,month)){
    const tile=make('div',undefined,'day'+(!day.inMonth?' is-outside':'')+(day.date===today?' is-today':''));
    const number=make('span',String(day.day),'day-number');number.setAttribute('aria-hidden','true');tile.append(number);
    for(const exam of byDay.get(day.date)||[]){
      const state=status(exam),button=make('button',undefined,'exam-chip');button.type='button';button.dataset.status=state.status;
      button.setAttribute('aria-pressed',String(selected===examId(exam)));button.setAttribute('aria-label',`${exam.subject}, ${dateLabel(exam.date)}, ${exam.start} bis ${exam.end}, ${state.label}`);
      const subject=make('strong',matchMedia('(max-width:900px)').matches?short[exam.subject]||exam.subject:exam.subject);
      button.append(subject,make('span',exam.start,'chip-time'));button.addEventListener('click',()=>setSelected(exam));tile.append(button);
    }
    grid.append(tile);
  }
  const list=$('#list-view');list.replaceChildren();const prefix=`${year}-${String(month+1).padStart(2,'0')}`;
  const visible=exams.filter(e=>e.date.startsWith(prefix));
  if(!visible.length)list.append(make('p','In diesem Monat sind keine Klausuren eingetragen.','month-empty'));
  else{
    const group=make('div',undefined,'exam-list');
    for(const exam of visible){const state=status(exam),button=make('button',undefined,'list-exam');button.type='button';button.dataset.status=state.status;button.setAttribute('aria-pressed',String(selected===examId(exam)));
      const time=make('time',new Intl.DateTimeFormat('de-DE',{weekday:'short',day:'2-digit',month:'2-digit',timeZone:'Europe/Berlin'}).format(new Date(exam.date+'T12:00:00Z')));time.dateTime=exam.date;
      const body=make('span');body.append(make('strong',exam.subject),make('small',`${exam.start}–${exam.end} · ${state.label}`));button.append(time,body);button.addEventListener('click',()=>setSelected(exam));group.append(button);
    }list.append(group);
  }
  renderDetail();renderNext();
}
function renderDetail(){
  const box=$('#exam-detail');box.replaceChildren();const exam=exams.find(e=>examId(e)===selected);
  if(!exam){box.append(make('p','Wähle eine Klausur, um die Details und ihre Lernseite zu sehen.','empty-detail'));return;}
  const state=status(exam);box.append(make('p','KLAUSURDETAILS','eyebrow'),make('h2',exam.subject));
  const meta=make('div',undefined,'detail-meta');meta.append(make('p',dateLabel(exam.date)),make('p',`${exam.start}–${exam.end} Uhr`));
  if(exam.rooms?.length)meta.append(make('p','Raum '+exam.rooms.join(', ')));
  if(exam.title)meta.append(make('p',exam.title.replace(/^KS\s+/i,''),'source-title'));box.append(meta,make('p',state.label,'status-label'));
  if(state.status==='ready'&&state.site){const link=make('a','Lernseite öffnen','primary');link.href=state.site.url;link.target='_blank';link.rel='noopener noreferrer';box.append(link);}
  if(!canEdit)return;
  if(state.status==='review'&&state.site)box.append(make('p',`Vorschlag: ${state.site.title}. Prüfe, ob die Inhalte zu dieser Klausur gehören.`,'suggestion'));
  const form=make('form');form.id='link-form';const siteLabel=make('label','Passende Lernseite'),siteSelect=make('select');siteSelect.id='site-choice';siteSelect.append(new Option('Keine Lernseite zugeordnet',''));
  for(const site of sites.filter(s=>s.subject===exam.subject))siteSelect.append(new Option(site.title,site.id));
  const saved=links.get(examId(exam));siteSelect.value=saved?.site_id||state.site?.id||'';siteLabel.append(siteSelect);
  const stateLabel=make('label','Status'),stateSelect=make('select');stateSelect.id='site-status';for(const [value,text]of [['missing','Lernseite fehlt'],['working','In Arbeit'],['ready','Lernseite vorhanden']])stateSelect.append(new Option(text,value));stateSelect.value=saved?.status||(siteSelect.value?'ready':'missing');stateLabel.append(stateSelect);
  siteSelect.addEventListener('change',()=>{if(siteSelect.value)stateSelect.value='ready';else if(stateSelect.value==='ready')stateSelect.value='missing';});
  const save=make('button','Zuordnung speichern','primary');save.type='submit';const message=make('p','','message');message.setAttribute('role','status');
  form.append(siteLabel,stateLabel,save,message);form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!canEdit||(!preview&&!session))return;
    if(stateSelect.value==='ready'&&!siteSelect.value){message.textContent='Wähle zuerst eine Lernseite.';return;}
    const payload={exam_id:examId(exam),site_id:siteSelect.value||null,status:stateSelect.value,updated_at:new Date().toISOString()};
    save.disabled=true;
    try{
      if(!preview){const response=await client.from('weiter_exam_links').upsert({...payload,owner_id:session.user.id},{onConflict:'owner_id,exam_id'});if(response.error)throw new Error('save');}
      links.set(payload.exam_id,payload);render();showMessage(preview?'Zuordnung in der lokalen Vorschau übernommen.':'Zuordnung gespeichert.');
    }catch{message.textContent='Die Zuordnung konnte nicht gespeichert werden. Bitte erneut versuchen.';save.disabled=false;}
  });box.append(form);
}
async function loadPublicCalendar(){
  const response=await client.rpc('weiter_public_calendar');
  if(response.error)throw new Error('Der Kalender konnte nicht geladen werden. Bitte später erneut versuchen.');
  return response.data;
}
async function loadData(action='status'){
  if(!preview&&!client)return;
  loading=true;$('#sync').disabled=true;const owner=session?.user.id,id=++sequence;
  try{
    let data,editable=false;
    if(preview){const response=await fetch('/api/demo-calendar');if(!response.ok)throw new Error('preview');data=await response.json();editable=true;}
    else if(session){
      const response=await client.functions.invoke(config.functionName,{body:{action}});
      if(response.error){
        if(action==='sync'&&canEdit){let message='Untis konnte nicht aktualisiert werden. Der gespeicherte Stand bleibt erhalten.';try{message=(await response.error.context.json()).message||message;}catch{}throw new Error(message);}
        data=await loadPublicCalendar();$('#login-status').textContent='Dieses Konto kann den Kalender ansehen. Die Verwaltung ist dem Betreiber vorbehalten.';
      }else{data=response.data;editable=true;}
    }else data=await loadPublicCalendar();
    if(id!==sequence||(!preview&&session?.user.id!==owner))return;
    canEdit=editable;$('#signout').hidden=!canEdit;$('#manage-calendar').hidden=canEdit;
    $('#sync').textContent=canEdit?'Untis aktualisieren':'Ansicht aktualisieren';
    $('#privacy-label').textContent=preview?'Lokale Vorschau':canEdit?'Verwaltung · angemeldet':'Öffentlich · für alle';
    exams=(data.snapshot?.exams||[]).map(e=>({...e,id:examId(e)})).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
    links=new Map((data.links||[]).map(link=>[link.exam_id,link]));
    if(!exams.some(e=>examId(e)===selected)){const current=exams.find(e=>e.date>=today)||exams.at(-1);selected=current?examId(current):null;}
    const last=data.snapshot?.synced_at;
    $('#sync-status').textContent=last?(preview?'Lokal geprüft: ':'Zuletzt aktualisiert: ')+new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Berlin'}).format(new Date(last)):'Noch kein erfolgreicher Untis-Abruf.';
    showMessage(data.snapshot?.last_error||data.snapshot?.sync_note||data.notice||(canEdit&&!data.configured?'Der Untis-Zugang muss noch im geschützten Dienst eingerichtet werden.':''));render();
  }catch(error){showMessage(error.message==='preview'?'Die lokale Vorschau konnte nicht geladen werden.':error.message);}
  finally{if(id===sequence){loading=false;$('#sync').disabled=false;}}
}
function clearPrivateView(){
  sequence++;session=null;canEdit=false;exams=[];links.clear();selected=null;
  $('#calendar-section').hidden=false;$('#login-section').hidden=true;$('#signout').hidden=true;$('#manage-calendar').hidden=false;
  for(const selector of ['#week-board','#month-grid','#list-view','#exam-detail','#next-exam'])$(selector).replaceChildren();showMessage('');
}
async function openSession(next){
  if(!next||session?.user.id!==next.user.id)clearPrivateView();session=next;
  $('#calendar-section').hidden=false;$('#login-section').hidden=true;await loadData();
}
function changePeriod(step){selected=null;if(view==='week')focusOn(shiftDate(focusDate,step*7));else{const next=moveMonth(year,month,step);focusOn(`${next.year}-${String(next.month+1).padStart(2,'0')}-01`);}render();}
$('#previous-month').addEventListener('click',()=>changePeriod(-1));$('#next-month').addEventListener('click',()=>changePeriod(1));
$('#today').addEventListener('click',()=>{selected=null;focusOn(today);render();});
$('#calendar-date').addEventListener('change',event=>{if(/^\d{4}-\d{2}-\d{2}$/.test(event.target.value)){selected=null;focusOn(event.target.value);render();}});
for(const mode of ['week','month','list'])$(`#${mode}-view-button`).addEventListener('click',()=>{view=mode;render();});
$('#sync').addEventListener('click',()=>loadData(canEdit?'sync':'status'));
$('#manage-calendar').addEventListener('click',()=>{const login=$('#login-section');login.hidden=!login.hidden;if(!login.hidden)$('#email').focus();});
$('#signout').addEventListener('click',async()=>{if(preview){location.href='./kalender.html';return;}clearPrivateView();await client.auth.signOut();});
async function authenticate(){
  if(!client){$('#login-status').textContent='Der Kalender wird noch eingerichtet.';return;}
  if(!$('#login-form').reportValidity())return;
  const email=$('#email').value.trim(),password=$('#password').value;$('#login-button').disabled=true;$('#login-status').textContent='Anmeldung läuft …';
  try{
    const response=await client.auth.signInWithPassword({email,password});
    if(response.error)throw response.error;$('#password').value='';
    $('#login-status').textContent='';await openSession(response.data.session);
  }catch{$('#login-status').textContent='Die Anmeldung hat nicht funktioniert. Prüfe E-Mail und Kalender-Passwort.';}
  finally{$('#login-button').disabled=false;}
}
$('#login-form').addEventListener('submit',event=>{event.preventDefault();authenticate();});
if(preview){$('#preview-banner').hidden=false;$('#privacy-label').textContent='Lokale Vorschau';$('#signout').textContent='Vorschau beenden';openSession({user:{id:'local-preview'}});}
else if(config?.publicKey&&window.supabase?.createClient){
  client=window.supabase.createClient(config.url,config.publicKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  client.auth.onAuthStateChange((_event,next)=>{setTimeout(()=>openSession(next),0);});
  client.auth.getSession().then(({data})=>openSession(data.session));
}else{showMessage('Der Kalender wird noch eingerichtet. Die Verbindungseinstellungen fehlen noch.');}
