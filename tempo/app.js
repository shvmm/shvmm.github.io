"use strict";
const $=sel=>document.querySelector(sel);
const $$=sel=>Array.from(document.querySelectorAll(sel));
const esc=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const uid=()=>crypto.randomUUID?.()||Date.now()+"-"+Math.random().toString(36).slice(2);
const key="tempo.journal.v1";
const initial=()=>({version:1,profile:defaultProfile(dayKey()),entries:[],plans:{},active:null,sound:true,rest:90});
let state=initial(),unreadable=false;
const warn=()=>{$("#notice").hidden=false;$("#notice").textContent="Browser storage is unavailable or full. Export a backup before closing this page."};
try{
  const saved=localStorage.getItem(key);
  if(saved){const data=JSON.parse(saved);validate(data);state=data}
}catch{unreadable=true;warn()}
function save(){
  if(unreadable)return warn();
  try{localStorage.setItem(key,JSON.stringify(state));return true}catch{warn();return false}
}
let today=dayKey(), day=today, page="today", week=monday(day), modal=$("#modal"), pending=null, editPlan=null;
let toastId,fromStart=false,filter="all",query="",gearFilter="",areaFilter="",historyQuery="",scratch=null;
let timer={length:state.rest,left:state.rest,end:0},soundContext;
try{const t=JSON.parse(localStorage.getItem(key+".timer"));if(t&&t.length>0&&t.length<=86400&&Number.isFinite(t.left)&&Number.isFinite(t.end))timer=t}catch{}
function notify(msg){
  if(modal.open){
    let alert=$("#modal .dialogAlert");
    if(!alert){alert=document.createElement("p");alert.setAttribute("role","status");alert.className="dialogAlert";$(".modalHead").after(alert)}
    alert.textContent=msg;return
  }
  let t=$("#toast");t.textContent=msg;t.classList.add("show");clearTimeout(toastId);toastId=setTimeout(()=>t.classList.remove("show"),3500)}
function btn(action,body,cls="",label="",extra=""){
  return `<button type="button" class="${cls}" data-a="${action}" ${label?'aria-label="'+esc(label)+'" title="'+esc(label)+'"':''} ${extra}>${body}</button>`
}
const iconBtn=(action,icon,label,cls="",size=20,extra="")=>btn(action,ico(icon,size),"icon "+cls,label,extra);
const thumb=(id,cls="")=>`<div class="thumb ${cls}" aria-hidden="true"><div style="background-image:url(${['gym','home','activity'][Math.floor(id/9)]}.webp);background-position:${id%3*50}% ${Math.floor(id%9/3)*50}%"></div></div>`;
const cardHead=(title,action="")=>`<div class="between"><h2>${title}</h2>${action}</div>`;
const select=(name,values,current,extra="")=>`<select name="${name}" ${extra}>${values.map(v=>`<option ${v===current?"selected":""}>${esc(v)}</option>`).join("")}</select>`;
const field=(name,input)=>`<label class="field"><span>${name}</span>${input}</label>`;
const submit=(name,cls="dark")=>`<button type="submit" class="button ${cls}">${name}</button>`;
const heading=(title,extra="",meta="")=>`<div class="heading between"><div class="title"><h1>${esc(title)}</h1>${meta}</div>${extra}</div>`;
const plusLog=()=>btn("add",ico("plus",18)+"Log activity","button outline logBtn");
const researchBtn=()=>btn("research",ico("flask",18)+"Training science","button outline");
const dateAttr=k=>`<input type="date" name="date" required max="${today}" min="1900-01-01" value="${k}">`;
const noteField=(v="",required=false)=>field("Notes",`<textarea name="note" maxlength="4000" rows="3" placeholder="How did it feel? Anything to remember?" ${required?"required":""}>${esc(v)}</textarea>`);
function show(title,html,wide=false){
  modal.className=wide?"wide":"";
  modal.innerHTML=`<div class="modalHead between"><h2 id="modalTitle">${esc(title)}</h2>${iconBtn("close","x","Close")}</div>${html}`;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
function close(){modal.close();modal.innerHTML=""}
function go(where){
  close();page=where;
  if(page==="today"){day=today;week=monday(today)}
  if(page==="progress")week=monday(today);
  render();window.scrollTo(0,0);
}
function header(){
  const p=state.profile;
  const initials=p.name.trim().split(/\s+/).map(s=>s[0]).join("").toUpperCase().slice(0,2);
  const tabs=[["today","grid","Today"],["library","dumbbell","Exercises"],["journal","book","Journal"],["progress","chart","Progress"]];
  $("#header").innerHTML=`<div class="wrap navbar">
    ${btn("nav:today",'<img src="tempo.svg" width="37" height="37" alt="">Tempo',"brand","Tempo home")}
    <nav aria-label="Main">${tabs.map(([k,i,name])=>btn("nav:"+k,ico(i,19)+name,"navItem","",page===k||page==="session"&&k==="today"?'aria-current="page"':"")).join("")}</nav>
    <div class="flex account">${iconBtn("data","settings","Settings and data","gear",21)}
    <span class="sep"></span>${btn("profile",`<span class="avatar">${initials?esc(initials):ico("user",20)}</span><span class="profileName">${esc(p.name.split(" ")[0]||"Profile")}</span>${ico("down",16)}`,"avatarBtn","Training profile")}</div>
    </div>`;
}
function render(){
  header();
  const a=state.active;
  if(page==="session"&&!a)page="today";
  $("#app").innerHTML=(a&&page!=="session"?`<div class="ongoing between"><strong class="flex">${ico("timer")}<span data-elapsed></span> · ${a.start?"In progress":"Paused"}</strong>${btn("resume",a.cardio?"Resume activity":"Resume workout","button lime small")}</div>`:"")+
     ({today:overview,session:sessionView,library:libraryView,journal:journalView,progress:progressView}[page])();
  tick();
}
function planFor(k=day){return state.plans[k]||dailyPlan(state.profile,k)}
const byDate=(a,b)=>b.date.localeCompare(a.date)||b.created-a.created;
const setsText=n=>n+(n===1?" set":" sets");
const recentEntry=k=>state.entries.filter(e=>e.type==="workout"&&e.date===k).sort(byDate)[0];
function overview(){
  const plan=planFor(),p=state.profile,past=day<today,future=day>today,entry=recentEntry(day);
  let completed=!!entry, active=state.active;
  const rest=plan.title==="Active Recovery", level=rest?"Easy":p.level;
  const start=active?btn("resume",ico("play",17)+(active.cardio?"Resume activity":"Resume workout"),"button lime")
    :completed?btn("detail:"+entry.id,ico("check",18)+"View workout","button lime")
    :future?btn("edit",ico("edit",17)+"Edit workout","button lime")
    :past?btn("add",ico("plus",18)+"Log activity","button lime")
    :btn("start",ico("play",16)+(rest?"Start walk":"Start workout"),"button lime");
  const date=`<span class="dateLabel">${formatDate(day)}</span>`;
  return heading(day===today?"Today":future?"Upcoming":"Past day",`<div class="flex">${day!==today?btn("nav:today","Today","button outline"):""}${plusLog()}</div>`,date)+
    `<div class="dashboard">
      <section class="hero">
        <div class="eyebrow"><i class="slashes"></i>${completed?"Workout complete":rest?"Rest day":day===today?"Today’s workout":"Planned workout"}</div>
        <h2>${esc(plan.title)}</h2>
        <div class="meta"><span>${ico("clock",17)}${estimate(plan.items)} min</span><span>${ico("dumbbell",18)}${plan.items.length} exercise${plan.items.length===1?"":"s"}</span><span>${ico("bars",17)}${level}</span></div>
        <div class="heroActions flex">${start}${!future&&!past&&!active&&(completed||rest)?btn(completed?"start":"strength",completed?"Train again":"Strength instead","button glass"):!completed&&!active&&!future&&!past?iconBtn("profile","sliders","Personalize workout","glass",21):""}</div>
      </section>
      ${weekCard()}
      <section class="card plan">
        ${cardHead('Exercises <span class="count">'+plan.items.length+'</span>',btn("edit",ico("edit",16)+"Edit workout","textBtn"))}
        <div class="exerciseList">${plan.items.map((x,i)=>exerciseRow(x,i)).join("")}</div>
        ${btn("append",ico("plus",18)+"Add exercise","button outline full")}
      </section>
      <aside class="stack">${timerView()}${tipCard()}</aside>
    </div>`;
}
function exerciseRow(x,i){
  const e=DB[x.id];
  return btn("info:"+e.id,`<span class="num">${pad(i+1)}</span>${thumb(x.id)}
    <span class="exName"><strong>${e.name}</strong><small>${e.muscles}</small></span>
    <span class="dose">${e.cardio?clock(x.low):x.sets+" × "+goalText(x)}</span>
    <span class="breaktime">${x.rest?ico("timer",16)+clock(x.rest):"—"}</span>${ico("next",17)}`,"exerciseRow");
}
function weekCard(){
  const p=state.profile,dates=dayNames.map((_,i)=>shift(week,i)),w=weekData(state.entries,week);
  return `<section class="card calendar">
    ${cardHead(week===monday(today)?"This week":shortDate(week)+" – "+shortDate(dates[6]),weekControls())}
    <div class="days">${dates.map((d,i)=>{
      let hit=w.all.some(e=>e.date===d),selected=day===d;
      return btn("day:"+d,`<span>${dayNames[i].slice(0,1)}</span><b>${dateOf(d).getDate()}</b>${hit?ico("check",13):'<i></i>'}`,
        "day"+(selected?" chosen":"")+(p.days.includes(i)?" scheduled":"")+(d===today?" current":""),formatDate(d)+(hit?", activity logged":p.days.includes(i)?", training day":", recovery day"),'aria-pressed="'+selected+'"')
    }).join("")}</div>
    <div class="weekly"><div class="between"><span>Weekly goal</span><strong>${w.count} / ${p.days.length} <span>workouts</span></strong></div>
    <div class="track"><i style="width:${Math.min(100,w.count/p.days.length*100)}%"></i></div></div>
  </section>`
}
function weekControls(){return `<div class="weekNav flex">${iconBtn("week:-7","prev","Previous week","",17)}${iconBtn("week:7","next","Next week","",17)}</div>`}
function tipCard(){
  return `<section class="card tip"><h3 class="flex">${ico("flask",20)}Training insight</h3>
  <p>Finish a set with about two good reps left. Log those reps in reserve to help choose your next weight.</p>
  ${btn("research","See the research","textBtn under")}</section>`
}
function storeTimer(){
  try{localStorage.setItem(key+".timer",JSON.stringify(timer))}catch{}
}
function timerView(){
  const ticks=Array.from({length:60},(_,i)=>`<path d="M100 21v${i%5?4:7}" transform="rotate(${i*6} 100 100)" stroke="${i%5?'#c7cac4':'#8d938b'}" stroke-width="${i%5?1.1:1.6}"/>`).join("");
  return `<section class="card timer">
    ${cardHead(ico("timer",22)+"Rest timer",iconBtn("sound",state.sound?"sound":"mute",state.sound?"Mute timer":"Enable sound","sound"))}
    <div class="dialRow">
      ${btn("adjust:-15","−15s","secBtn","Subtract 15 seconds")}
      <div class="dial">
        <svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="88" fill="none" stroke="#edf0ea" stroke-width="8"/>
        <circle data-ring cx="100" cy="100" r="88" fill="none" stroke="#b0ee39" stroke-width="8" pathLength="100" stroke-linecap="round" transform="rotate(-90 100 100)"/>${ticks}</svg>
        ${btn("customtimer",'<span data-clock></span><small data-timerstate></small>',"timeText","Set custom rest duration")}
      </div>
      ${btn("adjust:15","+15s","secBtn","Add 15 seconds")}
    </div>
    <div class="presets">${[30,60,90,120].map(n=>btn("preset:"+n,n+"s","preset","",'data-duration="'+n+'"')).join("")}</div>
    <div class="flex timerButtons">${btn("toggle","","button dark full","",'data-start') }${iconBtn("reset","reset","Reset timer","outline reset")}</div>
  </section>`;
}
function enableAudio(){
  if(!state.sound)return;
  try{soundContext??=new AudioContext();if(soundContext.state==="suspended")soundContext.resume()}catch{}
}
function chime(){
  if(!state.sound||!soundContext)return;
  try{const c=soundContext;[0,.2].forEach(offset=>{
    const osc=c.createOscillator(), gain=c.createGain(),t=c.currentTime+offset;
    osc.frequency.value=offset?1040:780;gain.gain.setValueAtTime(.11,t);gain.gain.exponentialRampToValueAtTime(.0001,t+.38);
    osc.connect(gain).connect(c.destination);osc.start(t);osc.stop(t+.4);
  })}catch{}
}
function setTimer(n,run=false){
  n=Math.max(1,Math.min(3599,n));timer={length:n,left:n,end:run?Date.now()+n*1000:0};
  if(run)enableAudio();storeTimer();tick()
}
function toggleTimer(){
  if(timer.end){timer.left=Math.max(0,Math.ceil((timer.end-Date.now())/1000));timer.end=0}
  else{timer.left=timer.left||timer.length;enableAudio();timer.end=Date.now()+timer.left*1000}
  storeTimer();tick()
}
const elapsed=a=>Math.floor((a.ms+(a.start?Math.max(0,Date.now()-a.start):0))/1000);
function tick(){
  let left=timer.end?Math.max(0,Math.ceil((timer.end-Date.now())/1000)):timer.left;
  if(timer.end&&!left){timer.end=0;timer.left=0;chime();notify("Rest complete");storeTimer()}
  const write=(q,text)=>{for(let el of $$(q))if(el.textContent!==text)el.textContent=text};
  write("[data-clock]",clock(left));
  write("[data-timerstate]",!left?"Complete":timer.end?"Resting":left===timer.length?"Ready":"Paused");
  for(const el of $$("[data-ring]"))el.setAttribute("stroke-dasharray",left/timer.length*100+" 100");
  for(const el of $$("[data-duration]"))el.setAttribute("aria-pressed",Number(el.dataset.duration)===timer.length);
  for(const el of $$("[data-start]")){
    let label=timer.end?"Pause":left===timer.length?"Start timer":left?"Resume":"Restart";
    if(el.textContent!==label)el.innerHTML=ico(timer.end?"pause":"play",15)+label
  }
  let a=state.active;
  if(a){
    write("[data-elapsed]",clock(elapsed(a)));
    if($(".restStrip"))$(".restStrip").hidden=!timer.end&&(!left||left===timer.length);
    if(a.cardio&&$("#liveKm"))write("[data-pace]",pace(elapsed(a),+$("#liveKm").value));
    if(a.work){
      const w=a.work,rem=w.end?Math.max(0,Math.ceil((w.end-Date.now())/1000)):w.left;
      if(w.end&&!rem){w.end=0;w.left=0;chime();notify("Interval complete. Log your set.");save();if(page==="session")render()}
      write("[data-work]",clock(rem));
    }
  }
}
function profileDialog(start=false){
  fromStart=start;
  const p=state.profile;
  show(start?"Set up your workout":"Training profile",`<form id="profile" class="stack">
    <p class="muted">${start?"Check these settings before your first session. ":""}Your plan uses your goal, experience, equipment and training days. For healthy adults 18 and over.</p>
    <div class="fields">
    ${field("First name (optional)",`<input name="name" autocomplete="given-name" maxlength="30" placeholder="Your name" value="${esc(p.name)}">`)}
    ${field("Weight unit",select("unit",choices.unit,p.unit))}
    ${field("Main goal",select("goal",choices.goal,p.goal))}
    ${field("Experience",select("level",choices.level,p.level))}
    </div>
    ${field("Equipment available",select("gear",choices.gear,p.gear))}
    <fieldset><legend>Strength days · choose 2 to 4</legend><div class="pickDays">${dayNames.map((n,i)=>`<label><input type="checkbox" name="days" value="${i}" ${p.days.includes(i)?"checked":""}><span>${n}</span></label>`).join("")}</div></fieldset>
    <small>Space out full-body sessions. Four days alternate upper and lower body. Changes update automatic plans and keep edited workouts and ongoing sessions intact.</small>
    <div class="error" role="alert"></div>
    ${submit(start?"Save & review workout":"Save profile")}
    ${btn("data",ico("settings",17)+"Settings and data","textBtn")}
  </form>`)
}
let installPrompt=null;
function setInstallPrompt(event){
  installPrompt=event;
  const button=modal.querySelector('[data-a="install"]');
  if(button)button.hidden=!event;
}
window.addEventListener("beforeinstallprompt",event=>{
  if(window.matchMedia("(display-mode: standalone)").matches)return;
  event.preventDefault();
  setInstallPrompt(event);
});
window.addEventListener("appinstalled",()=>setInstallPrompt(null));
async function installTempo(){
  if(!installPrompt)return;
  const request=installPrompt;
  setInstallPrompt(null);
  try{await request.prompt()}
  catch{notify("Use your browser’s menu to install Tempo.")}
}
if("serviceWorker" in navigator && location.protocol!=="file:"){
  navigator.serviceWorker.register("./sw.js",{scope:"./"})
    .catch(error=>console.warn("Tempo offline setup unavailable",error));
}
function dataDialog(){
  show("Settings and data",`<div class="stack">
    ${btn("profile",ico("user")+"Training profile"+ico("next",16),"menuRow")}
    ${btn("install","Install Tempo","button lime","",installPrompt?"":"hidden")}
    <p>Tempo stores your profile, journal and current workout in this browser. Clearing site data will remove them. Use a backup before switching devices.</p>
    ${btn("export",ico("save")+"Export backup (.json)","button dark")}
    ${btn("import",ico("file")+"Import backup","button outline")}
    ${btn("csv",ico("layers")+"Export journal (.csv)","button outline")}
    <small>JSON restores the full journal. CSV is for spreadsheets. Both contain personal data in plain text.</small>
    ${btn("research",ico("flask",18)+"Training science","textBtn")}
  </div>`)
}
function research(){
  show("Training science",`<div class="science stack">
    <p>Tempo’s templates are starting points for healthy adults. The studies guide the training principles. The exercise combinations and timer defaults are Tempo’s own choices.</p>
    <section><h3>Frequency and exercise selection</h3>
    <p>Two or three days use full-body sessions. Four days alternate upper and lower body. The plan combines knee bends, hip hinges, presses, pulling or upper-back work and core control. Bodyweight options use simpler movements. For stronger pulling resistance, consider dumbbells or a gym.</p>
    <a href="https://acsm.org/resistance-training-guidelines-update-2026/" target="_blank" rel="noopener noreferrer">ACSM · 2026 resistance training guidelines</a>
    <a href="https://www.acefitness.org/resources/everyone/exercise-library/" target="_blank" rel="noopener noreferrer">ACE · Exercise library and technique</a></section>
    <section><h3>Load and weekly volume</h3>
    <p>The strength plan uses lower rep ranges on main lifts for experienced users. Muscle growth adds reps or sets. Progress shows how many sets you log by primary muscle. Higher weekly volume can help muscle growth, with diminishing returns. Build up gradually.</p>
    <a href="https://pubmed.ncbi.nlm.nih.gov/41343037/" target="_blank" rel="noopener noreferrer">Pelland et al. · 2026 dose-response analysis</a></section>
    <section><h3>Reps in reserve (RIR)</h3>
    <p>Estimate how many more clean reps you could have done. Start with about two or three in reserve. Training to failure is optional. If you hit the top of your range across all sets with at least two reps left, consider a small increase next time. The app uses your last log for this suggestion.</p>
    <a href="https://pubmed.ncbi.nlm.nih.gov/40249908/" target="_blank" rel="noopener noreferrer">Without Fail · 2025 randomized trial</a>
    <a href="https://pubmed.ncbi.nlm.nih.gov/42410632/" target="_blank" rel="noopener noreferrer">Non-failure training · 2026 systematic review</a></section>
    <section><h3>Rest and cardio</h3>
    <p>Take more recovery time when the next set would suffer. Adjust the timer to your needs. On easy days walking is optional. A conversational pace is a useful way to gauge aerobic effort.</p>
    <a href="https://doi.org/10.3389/fphys.2026.2032957" target="_blank" rel="noopener noreferrer">Men et al. · December 2026 rest interval review</a>
    <a href="https://www.cdc.gov/physical-activity-basics/measuring/" target="_blank" rel="noopener noreferrer">CDC · Measuring aerobic intensity</a></section>
    <small>Use a comfortable range of motion. Stop if you feel pain or dizziness. Ask a qualified professional for help with unfamiliar lifts or medical restrictions.</small>
  </div>`,true)
}
function pickerRows(){
  const list=DB.filter(e=>(e.name+" "+e.muscles+" "+e.gear).toLowerCase().includes(query.toLowerCase().trim())&&(!gearFilter||e.gear===gearFilter)&&(!areaFilter||e.muscles.toLowerCase().includes(areaFilter.toLowerCase())));
  return list.map(e=>btn("info:"+e.id,`${thumb(e.id)}<div class="exName"><strong>${e.name}</strong><small>${e.muscles} · ${e.gear}</small></div>${ico("next",17)}`,"libraryRow")).join("")||'<p class="muted">No exercises match those filters.</p>';
}
function libraryView(){
  return heading("Exercises",researchBtn())+`<section class="card library">
  <div class="searchline"><label>${ico("search")}<input type="search" id="query" placeholder="Search exercises or muscles" value="${esc(query)}" aria-label="Search exercises"></label>
    ${select("muscle",["All muscles",...new Set(DB.flatMap(e=>e.muscles.split(", ").map(s=>s[0].toUpperCase()+s.slice(1)))).values()],areaFilter,'aria-label="Filter muscles"')}
    ${select("equipment",["All equipment","Barbell","Dumbbells","Machine","Bodyweight"],gearFilter,'aria-label="Filter equipment"')}</div>
    <div class="libraryGrid" id="results">${pickerRows()}</div></section>`
}
function exerciseInfo(id){
  const e=DB[id],x=(page==="session"?state.active:planFor()).items.find(x=>x.id===id)||prescription(id,state.profile);
  const inPlan=planFor(today).items.some(x=>x.id===id);
  show(e.name,`<div class="stack detail">
    ${thumb(id,"large")}
    <h3>${e.muscles} · ${e.gear}</h3>
    <p>${e.guide}</p>
    <div class="callout">${e.cardio?clock(x.low)+" suggested":setsText(x.sets)+" × "+goalText(x)+" · "+clock(x.rest)+" rest"}</div>
    ${page==="library"?btn(inPlan?"nav:today":"include:"+id,inPlan?"View today’s workout":ico("plus",18)+"Add to today","button dark"):""}
    ${btn("research",ico("flask",17)+"Training science","textBtn")}
  </div>`);
}
function editDialog(){
  const items=editPlan.items;
  show("Edit workout",`<form id="planForm" class="stack">
    ${field("Workout name",`<input name="title" required maxlength="36" value="${esc(editPlan.title)}">`)}
    <div class="editRows">${items.map((x,i)=>{
      const e=DB[x.id],num=(name,k,max,min=1)=>field(name,`<input type="number" name="${k}-${i}" min="${min}" max="${max}" required value="${x[k]}">`);
      return `<div class="editRow"><div class="between"><strong>${e.name}</strong>
      <div class="flex">${i?iconBtn("move:"+i,"up","Move "+e.name+" up","",17):""}${iconBtn("remove:"+i,"trash","Remove "+e.name,"",17)}</div></div>
      <div class="inlineFields">${num("Sets","sets",15)}${num(e.time?"Seconds":"Min reps","low",e.time?10800:500)}${e.time?"":num("Max reps","high",500)}${num("Rest (s)","rest",900,0)}</div></div>`
    }).join("")}</div>
    ${btn("pick",ico("plus",18)+"Add exercise","button outline")}
    <div class="error" role="alert"></div>
    <div class="formButtons">${btn("restore","Use default","button outline")}${submit("Save workout")}</div>
  </form>`,true)
}
function readPlan(){
  const f=$("#planForm"),d=new FormData(f);editPlan.title=String(d.get("title")).trim();
  editPlan.items.forEach((x,i)=>{
    for(const k of ["sets","low","high","rest"])x[k]=Number(d.get(k+"-"+i));
    if(DB[x.id].time)x.high=x.low
  })
}
function pickExercise(session=false){
  let items=session?state.active.items:editPlan.items;
  const avail=DB.filter(e=>!items.some(x=>x.id===e.id));
  show("Add exercise",`<div class="stack">
  <input type="search" id="pickSearch" placeholder="Search by name, equipment or muscle" aria-label="Find an exercise">
  <div id="pickList">${avail.map(e=>btn((session?"liveAdd:":"choose:")+e.id,thumb(e.id)+`<div class="exName"><strong>${e.name}</strong><small>${e.muscles} · ${e.gear}</small></div>`+ico("plus",17),"libraryRow")).join("")}</div>
  <p id="none" ${avail.length?"hidden":""}>No more exercises found.</p>
  ${btn(session?"close":"backEdit",session?"Cancel":"Back to workout","button outline")}</div>`)
}
function startWorkout(){
  if(state.active)return go("session");
  if(!state.profile.ready)return profileDialog(true);
  const plan=planFor(today);
  state.active={title:plan.title,unit:state.profile.unit,date:today,start:Date.now(),ms:0,index:0,work:null,items:plan.items.map(x=>({...x,logs:[]})),draft:{}};
  save();setTimer(state.rest);go("session")
}
function pauseSession(){
  const a=state.active;
  if(a.start){
    a.ms+=Math.max(0,Date.now()-a.start);a.start=0;
    if(a.work?.end)toggleWork();
    if(timer.end)toggleTimer()
  }else a.start=Date.now();
  save();render();
}
function logLine(x,l,unit){
  const e=DB[x.id];
  return (l.weight?l.weight+" "+unit+" × ":"")+(e.time?clock(l.value):l.value+" reps")+(e.side?" / side":"")+(l.km?" · "+l.km+" km":"")+(l.rir!==null?" · "+l.rir+" RIR":"");
}
function previous(x,a){
  const prev=state.entries.filter(e=>e.type==="workout"&&e.items.some(y=>y.id===x.id&&y.logs.length)).sort(byDate)[0];
  if(!prev)return "";
  const logs=prev.items.find(y=>y.id===x.id).logs;
  const progress=!DB[x.id].time&&logs.length>=x.sets&&logs.every(l=>l.value>=x.high&&l.weight>0&&l.rir!==null&&l.rir>=2);
  return `<div class="callout"><strong>Last time · ${shortDate(prev.date)}</strong><br>${logs.map(l=>logLine(x,l,prev.unit)).join("  /  ")}${progress?"<p>You reached the top of this range with reps to spare. Consider a small weight increase if your form felt solid.</p>":""}</div>`
}
const pace=(s,km)=>km>0&&s>0?clock(Math.round(s/km))+" / km":"—";
function startCardio(title){
  if(state.active)return go("session");
  const id=18+activities.indexOf(title);
  if(id<18||id>20)return;
  state.active={cardio:true,title,unit:state.profile.unit,date:today,start:Date.now(),ms:0,index:0,work:null,items:[{...prescription(id,state.profile),logs:[]}],draft:{}};
  save();setTimer(state.rest);go("session")
}
function cardioView(a){
  return heading(a.title,btn("finish","Finish activity","button dark"),'<span class="dateLabel">'+shortDate(a.date)+'</span>')+
    `<section class="card stack running"><h2>${ico("timer")}${a.start?"Time elapsed":"Paused"}</h2>
      <strong data-elapsed></strong>
      ${btn("pause",ico(a.start?"pause":"play",17)+(a.start?"Pause":"Resume"),"button lime full")}
      ${field("Distance in km (optional)",`<input type="number" step=".01" min="0" max="1000" id="liveKm" inputmode="decimal" value="${a.draft.km||""}" placeholder="Enter your distance">`)}
      <div class="between"><b>Average pace</b><span data-pace></span></div>
      <small>Distance is entered manually. The clock excludes pauses.</small>
      <p>${DB[a.items[0].id].guide}</p>
      ${btn("discard","Discard activity","textBtn danger")}</section>`
}
function sessionView(){
  if(state.active.cardio)return cardioView(state.active);
  const a=state.active,x=a.items[a.index],e=DB[x.id],w=a.work,allDone=a.items.every(y=>y.logs.length>=y.sets);
  const draft=a.draft||{},last=x.logs.at(-1);
  const desc=e.cardio?"Timed activity":setsText(x.sets)+" × "+goalText(x)+" · "+clock(x.rest)+" rest";
  const val=draft.value??last?.value??x.low;
  const distance=field("Distance (km, optional)",`<input type="number" step="0.01" name="km" min="0" max="1000" value="${draft.km??""}" placeholder="0.00">`);
  const weight=field("Weight ("+a.unit+")",`<input type="number" inputmode="decimal" min="0" max="3000" step=".01" name="weight" value="${draft.weight??last?.weight??""}" placeholder="0">`);
  const effort=field("Reps in reserve",select("rir",["—","0","1","2","3","4","5+"],draft.rir||"—"));
  const value=field(e.time?"Seconds"+(e.side?" per side":""):"Reps"+(e.side?" per side":""),`<input type="number" inputmode="numeric" name="value" min="1" max="${e.time?86400:1000}" value="${val}" ${w?.left?"readonly":""} required>`);
  return heading("Workout",btn("finish","Finish workout","button dark"),`<span class="dateLabel">${esc(a.title)}</span>`)+
  `<div class="dashboard live"><div class="stack">
    <section class="card liveMain stack">
      <div class="between"><strong class="elapsed flex">${ico("clock",22)}<span data-elapsed></span></strong><div class="flex">${btn("pause",ico(a.start?"pause":"play",14)+(a.start?"Pause":"Resume"),"button outline small")}</div></div>
      <div class="track"><i style="width:${total(a.items,x=>Math.min(x.logs.length,x.sets))/total(a.items,x=>x.sets)*100}%"></i></div>
      <div class="restStrip" hidden><span class="flex">${ico("timer",18)}Rest <b data-clock></b></span><div class="flex">${btn("adjust:15","+15s","textBtn")}${btn("reset","Skip","textBtn")}</div></div>
      <div class="currentEx flex">${thumb(x.id,"medium")}<div><small>Exercise ${a.index+1} of ${a.items.length}</small><h2>${e.name}</h2><p>${desc}</p></div>${iconBtn("info:"+x.id,"info","Exercise instructions")}</div>
      <p class="muted">${e.guide}</p>
      ${!doneSets(a)?'<small>Warm up first and start light. Stop if you feel pain. Use help with unfamiliar equipment.</small>':""}
      ${previous(x,a)}
      ${x.logs.length?'<div>'+x.logs.map((l,i)=>`<div class="between setLine"><b>Set ${i+1}</b><span>${logLine(x,l,a.unit)}</span>${iconBtn("undo:"+i,"trash","Remove set "+(i+1),"",17)}</div>`).join("")+'</div>':""}
      ${a.start?`<form id="setForm" class="stack">
        <div class="inlineFields">${e.time?value+(e.cardio?distance:""):weight+value+effort}</div>
        ${e.time?`<div class="between work"><strong data-work>${clock(Number(val))}</strong><div class="flex">${btn("work",w?.end?"Pause interval":w?.left?"Resume interval":"Start interval","button outline small") }${w?iconBtn("resetWork","reset","Reset interval"):""}</div></div>`:"<small>Enter 0 for bodyweight. For paired dumbbells, enter the weight of one. Reps in reserve (RIR) are the extra clean reps you could do.</small>"}
        <div class="formButtons">${submit(ico("check",18)+"Log set "+(x.logs.length+1),"lime") }${btn(allDone?"finish":"nextEx",allDone?"Finish workout":"Next exercise","button outline")}</div>
      </form>`:'<div class="callout">Workout paused. Resume to log sets.</div>'}
    </section>
    <section class="card queue">${cardHead("Workout plan",btn("livePick",ico("plus",17)+"Add exercise","textBtn"))}
      ${a.items.map((y,i)=>btn("switch:"+i,thumb(y.id)+`<strong>${DB[y.id].name}</strong><small>${y.logs.length} / ${y.sets}</small>`+(y.logs.length>=y.sets?ico("check",18):ico("next",16)),"queueRow"+(a.index===i?" here":""))).join("")}
    </section>
    ${btn("discard","Discard workout","textBtn danger")}
    </div><aside class="stack">${timerView()}${tipCard()}</aside></div>`
}
function toggleWork(){
  const a=state.active;if(!a.start)return;
  const el=$("#setForm [name=value]");
  if(el&&!el.reportValidity())return;
  let w=a.work;
  if(w?.end){w.left=Math.max(0,Math.ceil((w.end-Date.now())/1000));w.end=0}
  else{
    if(!w?.left)w=a.work={left:Number(el.value),end:0};
    w.end=Date.now()+1000*w.left;enableAudio()
  }
  save();render()
}
function switchEx(i){
  const a=state.active;
  if(i===a.index)return;
  a.index=i;a.work=null;a.draft={};save();render();window.scrollTo(0,0)
}
function nextEx(){
  const a=state.active;
  for(let j=1;j<a.items.length;j++){
    const i=(a.index+j)%a.items.length;
    if(a.items[i].logs.length<a.items[i].sets)return switchEx(i)
  }
  if(a.items.length>1)switchEx((a.index+1)%a.items.length);
  else notify("Add another exercise or finish your workout.")
}
function finishDialog(){
  const a=state.active,n=doneSets(a);
  if(a.cardio){
    if(!$("#liveKm").reportValidity())return;
    if(a.start)pauseSession();
    show("Finish activity",`<form id="cardioFinish" class="stack">
      <h3>${esc(a.title)} · ${clock(elapsed(a))}</h3>
      ${field("Distance in km (optional)",`<input type="number" min="0" max="1000" name="km" step=".01" value="${a.draft.km||""}">`)}
      ${noteField()}
      ${submit("Save to journal")}${btn("resume","Resume activity","textBtn")}</form>`);
    return
  }
  if(!n){show("No sets logged",`<div class="stack"><p>Log at least one set to save this workout to your journal.</p>${btn("close","Keep training","button dark")}${btn("discard","Discard workout","textBtn danger")}</div>`);return}
  if(a.start)pauseSession();
  show("Finish workout",`<form id="finishForm" class="stack"><h3>${esc(a.title)}</h3>
    <p>${setsText(n)} logged · ${clock(elapsed(a))} elapsed. Only logged sets will be saved.</p>
    ${field("How did it feel?",select("mood",["Easy","Good","Hard","Very hard"],"Good"))}
    ${noteField()}
    ${submit("Save to journal") }${btn("resume","Resume workout","textBtn")}</form>`);
}
function archive(entry){
  state.entries.unshift({id:uid(),created:Date.now(),note:"",mood:"",km:0,unit:state.profile.unit,items:[],seconds:0,...entry});
  save();filter="all";historyQuery="";go("journal");notify("Saved to journal")
}
function finish(d){
  const a=state.active;state.active=null;setTimer(state.rest);
  archive({title:a.title,date:a.date,unit:a.unit,seconds:elapsed(a),items:a.items.filter(x=>x.logs.length),type:"workout",note:d.get("note").trim(),mood:d.get("mood")})
}
const activities=["Run","Walk","Cycling","Strength training","Swimming","Yoga","Other"];
function addDialog(note=false,id=""){
  const e=state.entries.find(y=>y.id===id);
  const type=e?.type||(note?"note":"activity"),canEdit=type!=="workout";
  show(e?"Edit entry":note?"New journal entry":"Log activity",`<form id="entryForm" class="stack" data-type="${type}" data-id="${id}">
    ${e?"":`<div class="tabs">${btn("add","Activity",note?"":"selected") }${btn("note","Journal note",note?"selected":"")}</div>`}
    ${type==="activity"?field("Activity",select("activity",activities,e?.title||"Run")):""}
    ${type==="activity"&&!e&&!state.active?btn("cardio",ico("timer",18)+"Start live timer","button lime"):""}
    ${type==="note"?field("Title",`<input name="title" required maxlength="80" placeholder="A short title" value="${esc(e?.title)}">`):""}
    ${canEdit?field("Date",dateAttr(e?.date||(day>today||page!=="today"?today:day))):""}
    ${type==="activity"?`<div class="fields">${field("Duration (min)",`<input type="number" name="minutes" step="any" min="0.01" max="10080" required value="${e?+(e.seconds/60).toFixed(3):""}" placeholder="30">`)}${field("Distance (km)",`<input type="number" name="km" step=".01" min="0" max="1000" placeholder="Optional" value="${e?.km||""}">`)}</div>`:""}
    ${noteField(e?.note,type==="note")}
    <div class="error"></div>${submit(e?"Save changes":"Save to journal")}
  </form>`)
}
function journalRows(){
  const rows=state.entries.filter(e=>(filter==="all"||filter===e.type)&&[e.title,e.date,e.note,...e.items.map(x=>DB[x.id].name)].join(" ").toLowerCase().includes(historyQuery.trim().toLowerCase())).sort(byDate);
  if(!rows.length)return `<div class="empty">${ico("book",34)}<h2>${state.entries.length?"No matching entries":"Your journal starts here"}</h2>
    <p>${state.entries.length?"Try a different search or filter.":"Completed workouts, activities and personal notes will appear here."}</p>${btn("note",ico("plus",17)+"Write a note","button outline")}</div>`;
  return rows.map(e=>btn("detail:"+e.id,`<div class="journalIcon">${ico({note:"book",activity:"bolt",workout:"dumbbell"}[e.type],22)}</div>
    <div class="entryText"><small>${formatDate(e.date,{month:"short",day:"numeric",year:"numeric"})}</small>
    <h3>${esc(e.title)}</h3>
    ${e.type!=="note"?`<p>${clock(e.seconds)}${e.km?" · "+e.km+" km":""}${e.items.length?" · "+setsText(doneSets(e)):""}${e.mood?" · "+esc(e.mood):""}</p>`:""}
    ${e.note?`<p class="excerpt">${esc(e.note)}</p>`:""}</div>${ico("next",18)}`,"journalRow")).join("")
}
function journalView(){
  return heading("Journal",`<div class="flex">${iconBtn("data","settings","Import or export journal","outline") }${plusLog()}</div>`)+
    `<section class="card library"><div class="journalTools between">
    <div class="tabs">${[["all","All"],["workout","Workouts"],["activity","Activities"],["note","Notes"]].map(([k,n])=>btn("filter:"+k,n,filter===k?"selected":"")).join("")}</div>
    ${btn("note",ico("edit",17)+"New note","textBtn")}</div>
    <div class="searchline"><label>${ico("search")}<input type="search" id="historyQuery" placeholder="Search journal" aria-label="Search journal" value="${esc(historyQuery)}"></label></div>
    <div id="journalRows">${journalRows()}</div>
    <div class="formButtons">${btn("import","Import backup","button outline")}${btn("export","Export backup","button outline")}</div></section>`
}
function detail(id){
  const e=state.entries.find(y=>y.id===id);
  show(e.title,`<div class="stack">
    <small>${formatDate(e.date,{weekday:"long",year:"numeric",month:"short",day:"numeric"})}</small>
    ${e.type!=="note"?`<p>${clock(e.seconds)}${e.km?" · "+e.km+" km":""}${e.mood?" · "+esc(e.mood):""}</p>`:""}
    ${e.items.map(x=>`<div class="callout"><strong>${DB[x.id].name}</strong>${x.logs.map((l,i)=>`<p>Set ${i+1} · ${logLine(x,l,e.unit)}</p>`).join("")}</div>`).join("")}
    ${e.km>0&&e.seconds?`<div class="between"><strong>Average pace</strong>${pace(e.seconds,e.km)}</div>`:""}
    <p class="pre">${esc(e.note)}</p>
    <div class="formButtons">${btn("editEntry:"+id,e.type==="workout"?"Edit notes":"Edit entry","button outline")}${btn("delete:"+id,"Delete entry","button danger outline")}</div></div>`)
}
function progressView(){
  const w=weekData(state.entries,week),groups={},days=dayNames.map((_,i)=>shift(week,i));
  let volume=0;
  for(const a of w.all)for(const x of a.items){
    const e=DB[x.id];if(e.cardio)continue;
    let group=e.muscles.split(",")[0];
    groups[group]=(groups[group]||0)+x.logs.length;volume+=x.logs.length
  }
  const max=Math.max(1,...Object.values(groups));
  const metric=(label,value)=>`<div class="card metric"><small>${label}</small><h2>${value}</h2></div>`;
  return heading("Progress",researchBtn())+`<div class="stack">
    <div class="between"><h2>${shortDate(week)} – ${shortDate(days[6])}, ${days[6].slice(0,4)}</h2>${weekControls()}</div>
    <div class="metrics">${metric("Strength days",w.count+" / "+state.profile.days.length)}${metric("Activity time",Math.round(w.seconds/60)+" min")}${metric("Strength sets",volume)}</div>
    <div class="card stack inset"><h2>Sets by primary muscle</h2>
      ${Object.entries(groups).map(([name,n])=>`<div class="groupRow"><b>${name}</b><div class="track"><i style="width:${n/max*100}%"></i></div><span>${n}</span></div>`).join("")||'<p class="muted">Finish a strength workout to see your weekly set totals.</p>'}
      <small>Each completed strength set counts once for its first listed muscle group. Secondary muscles and manually logged minutes are excluded from set totals. The weekly goal counts distinct strength-training days.</small>
    </div>
    <div class="card inset"><h2>Activity this week</h2>
      ${days.map((d,i)=>{let records=w.all.filter(e=>e.date===d);return `<div class="between activityLine"><strong>${dayNames[i]} ${dateOf(d).getDate()}</strong><span>${esc(records.map(r=>r.title).join(", "))||"—"}</span><b>${clock(total(records,e=>e.seconds))}</b></div>`}).join("")}
    </div></div>`
}
function validate(s){
  function check(test){if(!test)throw new Error("Invalid Tempo backup")}
  const num=(v,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isFinite(v)&&v>=min&&v<=max;
  const integer=(v,min=0,max)=>Number.isInteger(v)&&num(v,min,max);
  const str=(v,max=100)=>typeof v==="string"&&v.length<=max;
  const date=v=>str(v,10)&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&dayKey(dateOf(v))===v;
  const obj=v=>v&&typeof v==="object"&&!Array.isArray(v);
  check(obj(s)&&s.version===1&&obj(s.profile)&&Array.isArray(s.entries)&&obj(s.plans)&&typeof s.sound==="boolean"&&integer(s.rest,1,3599));
  const p=s.profile;
  check(str(p.name,30)&&typeof p.ready==="boolean"&&Object.entries(choices).every(([k,vals])=>vals.includes(p[k])));
  check(Array.isArray(p.days)&&integer(p.days.length,2,4)&&p.days.every(n=>integer(n,0,6))&&new Set(p.days).size===p.days.length);
  function items(o,logs){
    check(str(o.title)&&Array.isArray(o.items)&&integer(o.items.length,1,DB.length)&&new Set(o.items.map(x=>x.id)).size===o.items.length);
    for(const x of o.items){
      check(integer(x.id,0,DB.length-1)&&integer(x.sets,1,15)&&integer(x.rest,0,900)&&integer(x.low,1,10800)&&integer(x.high,x.low,10800));
      if(logs){
        check(Array.isArray(x.logs));
        for(const l of x.logs)check(num(l.weight,0,3000)&&integer(l.value,1,86400)&&num(l.km,0,1000)&&(l.rir===null||integer(l.rir,0,5)))
      }else check(!("logs" in x))
    }
  }
  for(const [k,v] of Object.entries(s.plans)){check(date(k));items(v,false)}
  const ids=new Set();
  for(const e of s.entries){
    check(str(e.id)&&/^[a-zA-Z0-9.-]+$/.test(e.id)&&!ids.has(e.id));ids.add(e.id);
    check(date(e.date)&&str(e.title)&&str(e.mood)&&str(e.note,4000)&&["workout","note","activity"].includes(e.type)&&choices.unit.includes(e.unit)&&num(e.created)&&num(e.seconds)&&num(e.km)&&Array.isArray(e.items));
    if(e.type==="workout")items(e,true);else check(!e.items.length)
  }
  const a=s.active;
  if(a!==null){
    items(a,true);
    check(a.cardio===undefined||a.cardio===true&&DB[a.items[0].id].cardio);
    check(integer(a.index,0,a.items.length-1)&&date(a.date)&&num(a.start)&&num(a.ms)&&choices.unit.includes(a.unit));
    check(a.work===null||obj(a.work)&&num(a.work.left)&&num(a.work.end));
    check(obj(a.draft)&&Object.values(a.draft).every(v=>str(v,80)&&/^[0-9eE.+—-]*$/.test(v)))
  }
}
function download(name,type,data){
  const url=URL.createObjectURL(new Blob([data],{type}));
  const a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000)
}
function exportCSV(){
  const lines=[["Date","Type","Title","Duration (s)","Exercise","Set","Reps","Hold or cardio (s)","Weight","Unit","RIR","Distance (km)","Feeling","Notes"]];
  for(const e of [...state.entries].sort(byDate)){
    const basic=[e.date,e.type,e.title,e.seconds];
    if(!e.items.length)lines.push([...basic,"","","","","","","",e.km||"",e.mood,e.note]);
    for(const x of e.items)x.logs.forEach((l,i)=>{
      const ex=DB[x.id];lines.push([...basic,ex.name,i+1,ex.time?"":l.value,ex.time?l.value:"",l.weight,e.unit,l.rir??"",l.km||"",e.mood,e.note])
    })
  }
  const cell=v=>'"'+(/^[\s]*[=+@-]/.test(String(v))?"'":"")+String(v).replaceAll('"','""')+'"';
  download("Tempo-journal-"+today+".csv","text/csv;charset=utf-8","\uFEFF"+lines.map(r=>r.map(cell).join(",")).join("\r\n"))
}
$("#importFile").onchange=async event=>{
  const f=event.target.files[0];event.target.value="";if(!f)return;
  try{
    if(f.size>10000000)throw Error();
    const next=JSON.parse(await f.text());validate(next);pending=next;
    show("Restore backup?",`<div class="stack"><p>Restore ${next.entries.length} journal entries and the saved profile${next.active?", including an unfinished workout":""}? This replaces the profile, plans, journal and any live session on this device.</p>
      <small>Export a copy of your current data first if you need it.</small>${btn("export","Export current data","button outline")}${btn("confirmImport","Replace my data","button dark")}${btn("close","Cancel","textBtn")}</div>`)
  }catch{pending=null;notify("Invalid or unsupported Tempo backup. Nothing changed.")}
};
function confirmAction(title,prompt,action,ok){
  show(title,`<div class="stack"><p>${prompt}</p><div class="formButtons">${btn("close","Cancel","button outline")}${btn(action,ok,"button dark")}</div></div>`)
}
function actions(action,arg){
  const n=Number(arg),a=state.active;
  switch(action){
    case "nav":return go(arg);
    case "close":return close();
    case "profile":return profileDialog();
    case "data":return dataDialog();
    case "install":return installTempo();
    case "research":return research();
    case "day":day=arg;return render();
    case "week":week=shift(week,n);if(page==="today")day=shift(day,n);return render();
    case "info":return exerciseInfo(n);
    case "strength":state.plans[day]=dailyPlan(state.profile,day,true);save();return render();
    case "edit":case "append":editPlan=structuredClone(planFor());return action==="edit"?editDialog():pickExercise();
    case "restore":delete state.plans[day];save();close();return render();
    case "backEdit":return editDialog();
    case "move":readPlan();editPlan.items.splice(n-1,0,...editPlan.items.splice(n,1));return editDialog();
    case "remove":readPlan();editPlan.items.splice(n,1);return editDialog();
    case "pick":readPlan();return pickExercise();
    case "choose":editPlan.items.push(prescription(n,state.profile));return editDialog();
    case "include":{
      const p=structuredClone(planFor(today));if(!p.items.some(x=>x.id===n))p.items.push(prescription(n,state.profile));
      state.plans[today]=p;save();close();return notify("Added to today’s plan")
    }
    case "start":return startWorkout();
    case "cardio":return startCardio($("#entryForm [name=activity]").value);
    case "resume":enableAudio();if(!a.start)a.start=Date.now();save();return go("session");
    case "pause":return pauseSession();
    case "livePick":return pickExercise(true);
    case "liveAdd":a.items.push({...prescription(n,state.profile),logs:[]});close();return switchEx(a.items.length-1);
    case "work":return toggleWork();
    case "resetWork":a.work=null;save();return render();
    case "switch":return switchEx(n);
    case "nextEx":return nextEx();
    case "undo":a.items[a.index].logs.splice(n,1);save();return render();
    case "finish":return finishDialog();
    case "discard":return confirmAction(a.cardio?"Discard activity?":"Discard workout?","The current session and its unsaved data will be removed.","discardNow","Discard");
    case "discardNow":state.active=null;save();setTimer(state.rest);return go("today");
    case "add":return addDialog();
    case "note":return addDialog(true);
    case "filter":filter=arg;return render();
    case "detail":return detail(arg);
    case "editEntry":return addDialog(false,arg);
    case "delete":return confirmAction("Delete entry?","This entry and its completed sets will be removed from your journal.","deleteNow:"+arg,"Delete");
    case "deleteNow":state.entries=state.entries.filter(e=>e.id!==arg);save();close();return render();
    case "toggle":return toggleTimer();
    case "reset":return setTimer(timer.length);
    case "preset":state.rest=n;save();return setTimer(n);
    case "adjust":{
      let left=timer.end?Math.ceil((timer.end-Date.now())/1000):timer.left;
      let secs=Math.min(3599,Math.max(1,left+n));
      if(timer.end||timer.left!==timer.length){timer.left=secs;timer.length=Math.max(secs,timer.length);if(timer.end)timer.end=Date.now()+secs*1000;storeTimer();return tick()}
      return setTimer(secs)
    }
    case "customtimer":return show("Rest duration",`<form id="timerForm" class="stack">${field("Seconds",`<input type="number" min="1" max="3599" name="duration" value="${timer.length}" required>`)}${submit("Set timer")}</form>`);
    case "sound":state.sound=!state.sound;enableAudio();save();return render();
    case "export":return download("Tempo-"+today+".json","application/json",JSON.stringify(state,null,2));
    case "csv":return exportCSV();
    case "import":return $("#importFile").click();
    case "confirmImport":
      if(!pending)return;
      try{localStorage.setItem(key,JSON.stringify(pending))}catch{return notify("Unable to save the backup. Nothing changed.")}
      state=pending;pending=null;unreadable=false;$("#notice").hidden=true;setTimer(state.rest);filter="all";historyQuery="";go("journal");return notify("Backup restored")
  }
}
document.addEventListener("click",event=>{
  const el=event.target.closest("[data-a]");if(el)actions(...el.dataset.a.split(":"))
});
document.addEventListener("input",event=>{
  const el=event.target;
  if(el.name==="activity"&&$('[data-a="cardio"]'))$('[data-a="cardio"]').hidden=el.selectedIndex>2;
  if(el.id==="liveKm"){state.active.draft.km=el.value;save();tick()}
  if(el.id==="query"){query=el.value;$("#results").innerHTML=pickerRows()}
  if(el.id==="historyQuery"){historyQuery=el.value;$("#journalRows").innerHTML=journalRows()}
  if(el.name==="equipment"||el.name==="muscle"){
    const val=el.selectedIndex?el.value:"";
    if(el.name==="equipment")gearFilter=val;else areaFilter=val;
    $("#results").innerHTML=pickerRows()
  }
  if(el.id==="pickSearch"){
    let visible=0;for(const row of $$("#pickList button")){row.hidden=!row.textContent.toLowerCase().includes(el.value.toLowerCase());if(!row.hidden)visible++}
    $("#none").hidden=visible>0
  }
  if(el.form?.id==="setForm"){
    const a=state.active;a.draft=Object.fromEntries(new FormData(el.form));save();
    if(!a.work&&el.name==="value"&&$("[data-work]"))$("[data-work]").textContent=clock(+el.value)
  }
});
document.addEventListener("submit",event=>{
  event.preventDefault();
  const f=event.target,d=new FormData(f),a=state.active;
  const error=msg=>f.querySelector(".error").textContent=msg;
  switch(f.id){
    case "profile":{
      const days=d.getAll("days").map(Number);
      if(days.length<2||days.length>4)return error("Select two, three or four strength days.");
      if(days.length===state.profile.days.length&&days.every(i=>state.profile.days.includes(i)))days.splice(0,days.length,...state.profile.days);
      state.profile={...Object.fromEntries(d),name:d.get("name").trim(),days,ready:true};
      save();close();render();return notify(fromStart?"Plan ready. Review it, then start your workout.":"Profile saved")
    }
    case "planForm":
      readPlan();
      if(!editPlan.title||!editPlan.items.length)return error("Add a workout name and at least one exercise.");
      if(editPlan.items.some(x=>x.low>x.high))return error("Max reps must be at least min reps.");
      state.plans[day]=editPlan;save();close();render();return notify("Workout updated");
    case "timerForm":state.rest=Number(d.get("duration"));save();close();return setTimer(state.rest);
    case "setForm":{
      if(!a.start)return;
      const x=a.items[a.index],r=d.get("rir");
      let actual=Number(d.get("value"));
      if(a.work&&DB[x.id].time){
        const remaining=a.work.end?Math.max(0,Math.ceil((a.work.end-Date.now())/1000)):a.work.left;
        if(remaining>0){
          const spent=actual-remaining;
          if(spent<=0)return notify("Wait a second or reset the interval to log manually.");
          actual=spent;
        }
      }
      x.logs.push({value:actual,weight:Number(d.get("weight")),km:Number(d.get("km")),rir:!r||r==="—"?null:parseInt(r)});
      a.draft={};a.work=null;save();
      if(x.rest&&!a.items.every(y=>y.logs.length>=y.sets))setTimer(x.rest,true);
      else setTimer(state.rest);
      render();notify("Set logged"+(timer.end?" · Rest "+clock(x.rest):""));return
    }
    case "cardioFinish":
      state.active=null;
      return archive({title:a.title,type:"activity",seconds:Math.max(1,elapsed(a)),km:Number(d.get("km")),date:a.date,note:d.get("note").trim()});
    case "finishForm":return finish(d);
    case "entryForm":{
      const {type,id}=f.dataset;
      const data={type,note:d.get("note").trim()};
      if(type!=="workout"){
        data.title=(d.get("title")||d.get("activity")||"").trim();data.date=d.get("date");
        if(!data.title||type==="note"&&!data.note)return error("Add a title and a note.");
        if(type==="activity"){data.km=Number(d.get("km"));data.seconds=Math.round(Number(d.get("minutes"))*60)}
      }
      if(id){Object.assign(state.entries.find(y=>y.id===id),data);save();close();render();return notify("Entry updated")}
      return archive(data)
    }
  }
});
modal.addEventListener("click",e=>{
  if(e.target!==modal)return;const r=modal.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()
});
window.addEventListener("storage",event=>{
  if(event.key===key&&event.newValue){
    try{const incoming=JSON.parse(event.newValue);validate(incoming);state=incoming;close();render()}catch{}
  }
});
setInterval(()=>{
  tick();
  if(dayKey()!==today&&!modal.open){
    if(day===today){day=dayKey();week=monday(day)}
    today=dayKey();render()
  }
},300);
render();
