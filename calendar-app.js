import {localDate,monthGrid,moveMonth,examId,linkState} from './calendar-model.mjs';
const $=selector=>document.querySelector(selector);
const make=(tag,text,className)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e;};
const config=window.WEITER_CALENDAR_CONFIG,sites=window.LEARNING_SITES||[];
const preview=location.hostname==='127.0.0.1'&&location.port==='49382'&&new URLSearchParams(location.search).get('preview')==='1';
const today=localDate();let year=Number(today.slice(0,4)),month=Number(today.slice(5,7))-1;
let view=matchMedia('(max-width:650px)').matches?'list':'month',exams=[],links=new Map(),selected=null,session=null,client=null,loading=false,sequence=0;
const short={Informatik:'INF',Spanisch:'SPA',Biologie:'BIO',Englisch:'ENG',Deutsch:'DEU',Mathe:'MAT',BRC:'BRC',VWL:'VWL'};
const dateLabel=date=>new Intl.DateTimeFormat('de-DE',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Berlin'}).format(new Date(date+'T12:00:00Z'));
function showMessage(text){$('#calendar-message').textContent=text||'';$('#calendar-message').hidden=!text;}
function status(exam){return linkState(exam,links,exams,sites);}
function setSelected(exam){selected=examId(exam);render();}
function renderNext(){
  const now=new Date(),parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]));
  const next=exams.find(e=>e.date>today||(e.date===today&&e.end>`${parts.hour}:${parts.minute}`));
  const box=$('#next-exam');box.replaceChildren();box.hidden=!next;if(!next)return;
  const content=make('div');content.append(make('p','Deine nächste Klausur'),make('h2',next.subject+' · '+dateLabel(next.date)));
  const note=make('p',`${next.start}–${next.end} Uhr · ${status(next).label}`);content.append(note);
  const button=make('button','Klausur ansehen','primary');button.type='button';button.addEventListener('click',()=>{year=Number(next.date.slice(0,4));month=Number(next.date.slice(5,7))-1;setSelected(next);});
  box.append(content,button);
}
function render(){
  $('#month-title').textContent=new Intl.DateTimeFormat('de-DE',{month:'long',year:'numeric',timeZone:'Europe/Berlin'}).format(new Date(Date.UTC(year,month,1,12)));
  $('#month-view').hidden=view!=='month';$('#list-view').hidden=view!=='list';
  $('#month-view-button').setAttribute('aria-pressed',String(view==='month'));$('#list-view-button').setAttribute('aria-pressed',String(view==='list'));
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
  const state=status(exam);box.append(make('p','DEINE KLAUSUR','eyebrow'),make('h2',exam.subject));
  const meta=make('div',undefined,'detail-meta');meta.append(make('p',dateLabel(exam.date)),make('p',`${exam.start}–${exam.end} Uhr`));
  if(exam.rooms?.length)meta.append(make('p','Raum '+exam.rooms.join(', ')));
  if(exam.title)meta.append(make('p',exam.title.replace(/^KS\s+/i,''),'source-title'));box.append(meta,make('p',state.label,'status-label'));
  if(state.status==='ready'&&state.site){const link=make('a','Lernseite öffnen','primary');link.href=state.site.url;link.target='_blank';link.rel='noopener noreferrer';box.append(link);}
  if(state.status==='review'&&state.site)box.append(make('p',`Vorschlag: ${state.site.title}. Prüfe, ob die Inhalte zu dieser Klausur gehören.`,'suggestion'));
  const form=make('form');form.id='link-form';const siteLabel=make('label','Passende Lernseite'),siteSelect=make('select');siteSelect.id='site-choice';siteSelect.append(new Option('Keine Lernseite zugeordnet',''));
  for(const site of sites.filter(s=>s.subject===exam.subject))siteSelect.append(new Option(site.title,site.id));
  const saved=links.get(examId(exam));siteSelect.value=saved?.site_id||state.site?.id||'';siteLabel.append(siteSelect);
  const stateLabel=make('label','Status'),stateSelect=make('select');stateSelect.id='site-status';for(const [value,text]of [['missing','Lernseite fehlt'],['working','In Arbeit'],['ready','Lernseite vorhanden']])stateSelect.append(new Option(text,value));stateSelect.value=saved?.status||(siteSelect.value?'ready':'missing');stateLabel.append(stateSelect);
  siteSelect.addEventListener('change',()=>{if(siteSelect.value)stateSelect.value='ready';else if(stateSelect.value==='ready')stateSelect.value='missing';});
  const save=make('button','Zuordnung speichern','primary');save.type='submit';const message=make('p','','message');message.setAttribute('role','status');
  form.append(siteLabel,stateLabel,save,message);form.addEventListener('submit',async event=>{
    event.preventDefault();if(stateSelect.value==='ready'&&!siteSelect.value){message.textContent='Wähle zuerst eine Lernseite.';return;}
    const payload={exam_id:examId(exam),site_id:siteSelect.value||null,status:stateSelect.value,updated_at:new Date().toISOString()};
    save.disabled=true;
    try{
      if(!preview){const response=await client.from('weiter_exam_links').upsert({...payload,owner_id:session.user.id},{onConflict:'owner_id,exam_id'});if(response.error)throw new Error('save');}
      links.set(payload.exam_id,payload);render();showMessage(preview?'Zuordnung in der lokalen Vorschau übernommen.':'Zuordnung gespeichert.');
    }catch{message.textContent='Die Zuordnung konnte nicht gespeichert werden. Bitte erneut versuchen.';save.disabled=false;}
  });box.append(form);
}
async function loadData(action='status'){
  if(loading||(!preview&&!session))return;
  loading=true;$('#sync').disabled=true;const owner=session?.user.id,id=++sequence;
  try{
    let data;
    if(preview){const response=await fetch('/api/demo-calendar');if(!response.ok)throw new Error('preview');data=await response.json();}
    else{const response=await client.functions.invoke(config.functionName,{body:{action}});if(response.error){let message='Der Kalender konnte nicht geladen werden. Bitte die Verbindung prüfen.';try{message=(await response.error.context.json()).message||message;}catch{}throw new Error(message);}data=response.data;}
    if(id!==sequence||(!preview&&session?.user.id!==owner))return;
    exams=(data.snapshot?.exams||[]).map(e=>({...e,id:examId(e)})).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
    links=new Map((data.links||[]).map(link=>[link.exam_id,link]));
    if(!exams.some(e=>examId(e)===selected)){const current=exams.find(e=>e.date>=today)||exams.at(-1);selected=current?examId(current):null;}
    const last=data.snapshot?.synced_at;
    $('#sync-status').textContent=last?(preview?'Lokal geprüft: ':'Zuletzt aktualisiert: ')+new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Berlin'}).format(new Date(last)):'Noch kein erfolgreicher Untis-Abruf.';
    showMessage(data.snapshot?.last_error||data.snapshot?.sync_note||data.notice||(!data.configured?'Der Untis-Zugang muss noch im geschützten Dienst eingerichtet werden.':''));render();
  }catch(error){showMessage(error.message==='preview'?'Die lokale Vorschau konnte nicht geladen werden.':error.message);}
  finally{loading=false;$('#sync').disabled=false;}
}
function clearPrivateView(){
  sequence++;session=null;exams=[];links.clear();selected=null;
  $('#calendar-section').hidden=true;$('#login-section').hidden=false;$('#signout').hidden=true;
  for(const selector of ['#month-grid','#list-view','#exam-detail','#next-exam'])$(selector).replaceChildren();showMessage('');
}
async function openSession(next){
  if(!next){clearPrivateView();return;}session=next;$('#calendar-section').hidden=false;$('#login-section').hidden=true;$('#signout').hidden=false;await loadData();
}
$('#previous-month').addEventListener('click',()=>{({year,month}=moveMonth(year,month,-1));render();});
$('#next-month').addEventListener('click',()=>{({year,month}=moveMonth(year,month,1));render();});
$('#today').addEventListener('click',()=>{year=Number(today.slice(0,4));month=Number(today.slice(5,7))-1;render();});
$('#month-view-button').addEventListener('click',()=>{view='month';render();});$('#list-view-button').addEventListener('click',()=>{view='list';render();});
$('#sync').addEventListener('click',()=>loadData('sync'));
$('#signout').addEventListener('click',async()=>{if(preview){location.href='./kalender.html';return;}clearPrivateView();await client.auth.signOut();});
async function authenticate(signup=false){
  if(!client){$('#login-status').textContent='Der Kalender wird noch eingerichtet.';return;}
  if(!$('#login-form').reportValidity())return;
  const email=$('#email').value.trim(),password=$('#password').value;$('#login-button').disabled=true;$('#signup').disabled=true;$('#login-status').textContent=signup?'Konto wird angelegt …':'Anmeldung läuft …';
  try{
    const response=signup?await client.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}}):await client.auth.signInWithPassword({email,password});
    if(response.error)throw response.error;$('#password').value='';
    if(signup&&!response.data.session)$('#login-status').textContent='Bestätige die E-Mail von Supabase. Danach kannst du dich hier anmelden.';
    else{$('#login-status').textContent='';await openSession(response.data.session);}
  }catch{$('#login-status').textContent=signup?'Das Konto konnte nicht angelegt werden. Prüfe die Eingaben; möglicherweise besteht bereits ein Konto.':'Die Anmeldung hat nicht funktioniert. Prüfe E-Mail, Kalender-Passwort und die E-Mail-Bestätigung.';}
  finally{$('#login-button').disabled=false;$('#signup').disabled=false;}
}
$('#login-form').addEventListener('submit',event=>{event.preventDefault();authenticate();});$('#signup').addEventListener('click',()=>authenticate(true));
if(preview){$('#preview-banner').hidden=false;$('#privacy-label').textContent='Lokale Vorschau';$('#signout').textContent='Vorschau beenden';openSession({user:{id:'local-preview'}});}
else if(config?.publicKey&&window.supabase?.createClient){
  client=window.supabase.createClient(config.url,config.publicKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  client.auth.onAuthStateChange((_event,next)=>{setTimeout(()=>openSession(next),0);});
  client.auth.getSession().then(({data})=>openSession(data.session));
}else{$('#login-status').textContent='Der private Kalender wird noch eingerichtet. Die Verbindungseinstellungen fehlen noch.';}
