'use strict';
(() => {
 const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
 const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fold=v=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/ß/g,'ss');
 const sites=LEARNING_SITES, known=new Set(sites.map(s=>s.id));
 function read(k,d){try{return JSON.parse(localStorage.getItem(k))??d;}catch{return d;}}
 function save(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch{}}
 const stored=read('weiter-favorites-v1',[]);
 let favorites=new Set(Array.isArray(stored)?stored.filter(id=>known.has(id)):[]);
 let recents=read('weiter-recents-v1',[]);recents=Array.isArray(recents)?recents.filter(v=>v&&known.has(v.id)&&Number.isFinite(v.at)).slice(0,4):[];
 let subject='Alle',query='',onlyFavorites=false,list=sites,selected=0,rotation=0,drag=null,suppress=false,wheelAt=0;
 let layout=read('weiter-layout-v2','carousel')==='grid'?'grid':'carousel';
 const star='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9Z"/></svg>';
 const chevron='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';
 const course=s=>s.subject+(s.examNo?' · Klausur Nr. '+s.examNo:'');
 // Keep chapter links on the real learning site, including in a localhost preview.
 const external=(s,href)=>{const target=new URL(s.url),chapter=new URL(href);target.hash=chapter.hash;target.search=chapter.search;return target.href;};
 const url=s=>external(s,LearningLibrary.resume(s.id)?.url||s.url);
 const preview=s=>`<span class="browser-bar" aria-hidden="true"><span class="browser-dots"><i></i><i></i><i></i></span><span>${esc(new URL(s.url).pathname.replace(/\/$/,''))}</span><span>◦</span></span><img src="previews/${s.preview||s.id+'.jpg'}${s.previewVersion?`?v=${encodeURIComponent(s.previewVersion)}`:""}" alt="Startseite: ${esc(s.title)}" width="1280" height="720" draggable="false">`;
 function renderRecents(){
  $('#recent-section').hidden=!recents.length;
  $('#recent-list').innerHTML=recents.map(v=>{const s=sites.find(s=>s.id===v.id);return `<a href="${esc(url(s))}" data-open="${s.id}" target="_blank" rel="noopener noreferrer"><span>${esc(course(s))}</span>${esc(s.topic)}</a>`;}).join('');
 }
 function record(id){if(!known.has(id))return;recents=[{id,at:Date.now()},...recents.filter(v=>v.id!==id)].slice(0,4);save('weiter-recents-v1',recents);renderRecents();}
 function favoriteState(){
  $('#favorites-count').textContent=favorites.size;$('#favorites-nav').setAttribute('aria-pressed',String(onlyFavorites));
  $$('[data-favorite]').forEach(b=>{const s=sites.find(s=>s.id===b.dataset.favorite);b.setAttribute('aria-pressed',String(favorites.has(s.id)));b.setAttribute('aria-label',s.title+(favorites.has(s.id)?' aus Favoriten entfernen':' zu Favoriten hinzufügen'));});
 }
 function detail(){
  const s=list[selected];if(!s)return;const resume=LearningLibrary.resume(s.id),chapters=LearningLibrary.chapters(s.id);
  $('#selected-detail').innerHTML=`<div class="detail-copy"><p class="eyebrow">${esc(course(s))}</p><h2>${esc(s.topic)}</h2><p class="description">${esc(s.description)}</p>${resume?`<p class="resume-note">Zuletzt gelernt: ${esc(resume.title)}</p>`:''}<div class="detail-actions"><a class="primary-button" href="${esc(url(s))}" data-open="${s.id}" target="_blank" rel="noopener noreferrer">${resume?'Weiterlernen':'Lernseite öffnen'}</a><button type="button" class="favorite-toggle" data-favorite="${s.id}" aria-pressed="${favorites.has(s.id)}">${star}<span>Merken</span></button></div></div><details class="chapters"><summary><span>Direkt ins Thema <small>${chapters.length} Kapitel</small></span>${chevron}</summary><div class="chapter-list">${chapters.map(c=>`<a href="${esc(external(s,LearningLibrary.href(s.id,c.id)))}" data-open="${s.id}" target="_blank" rel="noopener noreferrer">${esc(c.title)}</a>`).join('')}</div></details>`;favoriteState();
 }
 function geometry(){
  const n=list.length,w=Math.min(460,Math.max(232,innerWidth*.76)),step=n>=3?360/n:65,r=n>=3?Math.max(250,(w+(innerWidth<650?8:48))/(2*Math.tan(Math.PI/n))):340;
  const stage=$('#carousel-stage');stage.style.setProperty('--card-width',w+'px');stage.style.setProperty('--radius',r+'px');
  $('#cylinder').style.transform=n<3?'none':`translateZ(${-r}px) rotateY(${-rotation*step}deg)`;
  $$('.carousel-card').forEach((card,i)=>{let d=(i-selected+n)%n;if(d>n/2)d-=n;card.style.setProperty('--angle',i*step+'deg');card.style.opacity=Math.abs(d)>2?'0':Math.abs(d)===2?'.28':Math.abs(d)===1?'.68':'1';card.classList.toggle('is-active',i===selected);card.setAttribute('aria-hidden',String(i!==selected));card.tabIndex=i===selected?0:-1;card.style.pointerEvents=Math.abs(d)>1?'none':'auto';if(n<3){d=i-selected;card.style.transform=`translate(-50%,-50%) translateX(${d*(w+40)}px) rotateY(${-d*15}deg) scale(${i===selected?1:.86})`;card.style.opacity=i===selected?'1':'.45';}});
 }
 function choose(index){if(!list.length)return;const next=(index+list.length)%list.length;rotation+=index-selected;selected=next;geometry();detail();$('#current-index').textContent=String(selected+1).padStart(2,'0');$('#carousel-status').textContent=`${selected+1} von ${list.length}: ${list[selected].title}`;$$('[data-dot]').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)));}
 function render(){
  const id=list[selected]?.id,tokens=fold(query.trim()).split(/\s+/).filter(Boolean);
  list=sites.filter(s=>(subject==='Alle'||s.subject===subject)&&(!onlyFavorites||favorites.has(s.id))&&tokens.every(t=>fold([s.title,s.topic,s.kicker,s.description,...s.tags].join(' ')).includes(t)));
  selected=Math.max(0,list.findIndex(s=>s.id===id));rotation=selected;
  $('#results-count').textContent=`${list.length} ${list.length===1?'Lernseite':'Lernseiten'}${onlyFavorites?' gemerkt':''}`;
  $('#empty-state').hidden=!!list.length;$('#carousel-view').hidden=!list.length||layout!=='carousel';$('#grid-view').hidden=!list.length||layout!=='grid';$('#selected-detail').hidden=!list.length||layout!=='carousel';$('#reset-filters').hidden=subject==='Alle'&&!query&&!onlyFavorites;
  $('#empty-description').textContent=onlyFavorites&&!favorites.size?'Merke dir eine Lernseite über den Stern. Dann findest du sie hier wieder.':'Versuche einen anderen Suchbegriff oder zeige alle Lernseiten an.';
  $$('[data-subject]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.subject===subject)));$$('[data-layout]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.layout===layout)));document.body.dataset.view=layout;
  $('#cylinder').innerHTML=list.map((s,i)=>`<a class="carousel-card" href="${esc(url(s))}" target="_blank" rel="noopener noreferrer" data-open="${s.id}" data-slide="${i}" aria-label="${esc(s.title)} öffnen, neuer Tab"><span class="slide-heading"><span class="slide-course">${esc(course(s))}</span><span class="slide-topic">${esc(s.topic)}</span></span><span class="browser-preview">${preview(s)}</span><span class="slide-footer"><span>${esc(s.subject)}</span><span>${LearningLibrary.chapters(s.id).length} Kapitel</span></span></a>`).join('');
  $('#grid-view').innerHTML=list.map(s=>`<article class="grid-card"><a href="${esc(url(s))}" data-open="${s.id}" target="_blank" rel="noopener noreferrer"><div class="grid-heading"><span>${esc(course(s))}</span><h2>${esc(s.topic)}</h2></div><div class="browser-preview">${preview(s)}</div><p>${esc(s.description)}</p><span class="grid-open">Lernseite öffnen</span></a><button type="button" class="grid-favorite" data-favorite="${s.id}" aria-pressed="${favorites.has(s.id)}">${star}</button></article>`).join('');
  $('#carousel-dots').innerHTML=list.map((s,i)=>`<button type="button" data-dot="${i}" aria-label="${esc(s.title)} auswählen" aria-pressed="${i===selected}"></button>`).join('');$('#total-count').textContent=String(list.length).padStart(2,'0');$('#previous-slide').disabled=$('#next-slide').disabled=list.length<2;choose(selected);favoriteState();
 }
 function reset(){subject='Alle';query='';onlyFavorites=false;$('#search').value='';render();}
 $('#subject-filters').innerHTML=['Alle','Mathe','Biologie','BRC','VWL','Informatik','Spanisch'].map(s=>`<button type="button" data-subject="${s}" aria-pressed="${s==='Alle'}">${s}</button>`).join('');
 $('#subject-filters').addEventListener('click',e=>{const b=e.target.closest('[data-subject]');if(b){subject=b.dataset.subject;render();}});
 $('#search').addEventListener('input',e=>{query=e.target.value;render();});
 $('#favorites-nav').addEventListener('click',()=>{onlyFavorites=!onlyFavorites;subject='Alle';query='';$('#search').value='';render();$('#sammlung').scrollIntoView({block:'start'});});
 $('#reset-filters').addEventListener('click',reset);$('#empty-reset').addEventListener('click',reset);
 $('#clear-recent').addEventListener('click',()=>{recents=[];save('weiter-recents-v1',[]);renderRecents();$('#search').focus({preventScroll:true});});
 $('#previous-slide').addEventListener('click',()=>choose(selected-1));$('#next-slide').addEventListener('click',()=>choose(selected+1));
 $('#carousel-dots').addEventListener('click',e=>{const b=e.target.closest('[data-dot]');if(b)choose(Number(b.dataset.dot));});
 $('#view-switch').addEventListener('click',e=>{const b=e.target.closest('[data-layout]');if(b){layout=b.dataset.layout;save('weiter-layout-v2',layout);render();}});
 const stage=$('#carousel-stage');
 stage.addEventListener('dragstart',e=>e.preventDefault());
 stage.addEventListener('click',e=>{if(suppress){suppress=false;e.preventDefault();return;}const card=e.target.closest('[data-slide]');if(card&&Number(card.dataset.slide)!==selected){e.preventDefault();choose(Number(card.dataset.slide));}});
 stage.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();choose(selected+(e.key==='ArrowRight'?1:-1));$('.is-active')?.focus({preventScroll:true});}if(e.key==='Home'||e.key==='End'){e.preventDefault();choose(e.key==='Home'?0:list.length-1);$('.is-active')?.focus({preventScroll:true});}});
 stage.addEventListener('pointerdown',e=>{if(e.button!==0||list.length<2)return;drag={x:e.clientX,y:e.clientY};suppress=false;});
 stage.addEventListener('pointermove',e=>{if(drag&&Math.abs(e.clientX-drag.x)>12){suppress=true;stage.classList.add('is-dragging');}});
 window.addEventListener('pointerup',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)){suppress=true;choose(selected+(dx<0?1:-1));}drag=null;stage.classList.remove('is-dragging');});
 window.addEventListener('pointercancel',()=>{drag=null;suppress=false;stage.classList.remove('is-dragging');});
 stage.addEventListener('wheel',e=>{if(Math.abs(e.deltaX)>Math.abs(e.deltaY)&&Math.abs(e.deltaX)>8){e.preventDefault();if(Date.now()-wheelAt>380){choose(selected+(e.deltaX>0?1:-1));wheelAt=Date.now();}}},{passive:false});
 document.addEventListener('click',e=>{const b=e.target.closest('[data-favorite]');if(b){const id=b.dataset.favorite;if(favorites.has(id))favorites.delete(id);else favorites.add(id);save('weiter-favorites-v1',[...favorites]);if(onlyFavorites){render();($('#selected-detail [data-favorite]')||$('#empty-reset')).focus({preventScroll:true});}else favoriteState();return;}const link=e.target.closest('[data-open]');if(link&&!e.defaultPrevented)record(link.dataset.open);});
 document.addEventListener('auxclick',e=>{const a=e.target.closest('[data-open]');if(e.button===1&&a)record(a.dataset.open);});
 document.addEventListener('keydown',e=>{const editing=e.target.matches('input,textarea,select')||e.target.isContentEditable;if(e.key==='/'&&!editing&&!e.ctrlKey&&!e.metaKey){e.preventDefault();$('#search').focus();}if(e.key==='Escape'&&e.target===$('#search')){query='';$('#search').value='';render();}});
 window.addEventListener('resize',geometry);window.addEventListener('focus',()=>{detail();renderRecents();});
 window.addEventListener('storage',e=>{if(e.key==='weiter-favorites-v1'){const v=read(e.key,[]);favorites=new Set(Array.isArray(v)?v.filter(id=>known.has(id)):[]);render();}if(e.key?.startsWith('weiter-resume-v1:')){render();renderRecents();}});
 render();renderRecents();
})();
