// Links that reopen a tool with its inputs, and the tabs.
// ---------- links: each tool's inputs live in the address (#solve?…), so a link reopens exactly this view ----------
const LINKF={formula:{f:{e:'expr'},c:['hide','rare1']},axes:{f:{l:'axL',r:'axR',b:'ayL',t:'ayR',w:'aw'},c:['aperp','aref']},
  plot:{f:{x:'qx',y:'qy',w:'qw'},c:['qcloud','qband','qpar','qd1','qd2','qpool']},bridge:{f:{c:'clues'},c:['bscore','ba','bb','bmapon','bpsi','bk','bctr','bcom','rare3','bcmp','bprior','bpos']},
  groups:{f:{w:'gw'},c:['gp','ginf','gctr','gprior']},paths:{f:{a:'pa',b:'pb'},c:['pp','ppinf','pk']},centers:{f:{w:'set'},c:['p','pinf','hide2','rare2']},
  solve:{f:{},c:['scmp','sstr','sskip','srare']},eigen:{f:{w:'ew'},c:['emat','eshow']}};
const fieldOf=id=>({ew:FE,expr:F1,axL:FXL,axR:FXR,ayL:FYL,ayR:FYR,aw:FW,qx:FQX,qy:FQY,qw:FQW,clues:F2,gw:FG,pa:FPA,pb:FPB,set:F3})[id];
const ctlVal=el=>el.type==='checkbox'?(el.checked?'1':'0'):el.value;
const CTL0={};document.querySelectorAll('input,select').forEach(el=>{if(el.id)CTL0[el.id]=ctlVal(el)});
let linkApplying=false;
// plain words and unknowns are written without braces, so links stay readable (fields re-form the bubbles)
const tidy=(v,vars)=>v.replace(/\{\?([A-Za-z0-9_]+)\}/g,'$1').replace(/\{([^|}?@]+)\}/g,(m,w)=>vars&&vars.has(w)||!/^[a-z0-9'][a-z0-9'_.\-]*$/i.test(w)?m:w.replace(/_/g,' '));
function linkFor(tab){
  const L=LINKF[tab],q=new URLSearchParams();if(!L||!SP)return'#'+tab;
  if(SP.id==='nb')q.set('mode','numberbatch');
  if(SP.kind==='sense'){q.set('mode','senses');if(ctlVal($('gran'))!==CTL0.gran)q.set('detail',$('gran').value)}
  if(ctlVal($('k'))!==CTL0.k)q.set('k',$('k').value);
  for(const [key,id] of Object.entries(L.f)){const f=fieldOf(id),v=tidy(f.value.trim(),f.vars);if(v)q.set(key,v)}
  for(const id of L.c){const v=ctlVal($(id));if(v!==CTL0[id])q.set(id,v)}
  if(tab==='groups')q.set('split',gSizes().join('+'));
  if(tab==='solve'){q.set('unknowns',SUNK.map(u=>u.name+':'+(u.kind==='word'?'word':'number')).join(','));
    if($('sweights').checked)q.set('weights','1');
    SROWS.forEach((r,i)=>{const v=tidy(r.f.value.trim(),sVarSet());if(!v)return;q.set('row'+(i+1),[r.sel.value,$('sweights').checked?(r.hd.checked?'hard':r.wt.value):'',v].join('|'))})}
  const qs=q.toString();return '#'+tab+(qs?'?'+qs:'');
}
function updateLink(){if(linkApplying||!SP)return;const h=linkFor(tabFromHash()||'formula');if(h!==location.hash)history.replaceState(null,'',h)}
const linkSoon=()=>{clearTimeout(linkSoon.t);linkSoon.t=setTimeout(updateLink,500)};
for(const ev of ['input','change','click','keyup'])document.addEventListener(ev,linkSoon,true);
async function applyLink(){
  const h=location.hash,qi=h.indexOf('?');if(qi<0||!SP)return;
  const tab=tabFromHash(),q=new URLSearchParams(h.slice(qi+1)),L=LINKF[tab];if(!L)return;
  linkApplying=true;
  try{
    const mode={senses:'sense',numberbatch:'nb'}[q.get('mode')]||'word';
    if(LAZY[mode]&&SP.id!==mode){
      if(LSTATE[mode]!=='ready'){LCLICK[mode]=Date.now();if(LSTATE[mode]==='none')loadSpace(mode);while(LSTATE[mode]==='loading')await new Promise(r=>setTimeout(r,200))}
      if(LSTATE[mode]!=='ready')return;
    }
    if(q.has('detail')){$('gran').value=q.get('detail');showGran()}
    if(SP.id!==mode)setMode(mode);
    if(q.has('k'))$('k').value=q.get('k');
    if(tab==='bridge')bMigrate(q);
    for(const id of L.c){const el=$(id),v=q.has(id)?q.get(id):CTL0[id];if(el.type==='checkbox')el.checked=v==='1';else el.value=v}
    for(const [key,id] of Object.entries(L.f))fieldOf(id).value=q.get(key)||'';
    if(tab==='formula')run1();
    else if(tab==='axes')runAxes();
    else if(tab==='plot')runPlot();
    else if(tab==='bridge')run3();
    else if(tab==='paths')runPaths();
    else if(tab==='eigen')runEigen();
    else if(tab==='centers'){sweepKey='';run2();sweep()}
    else if(tab==='groups'){const sz=(q.get('split')||'').split('+').map(Number).filter(x=>x>0),n=gWords().words.length;gCustom=true;gN=n;gDiv=new Set();let at=0;for(const x of sz.slice(0,-1)){at+=x;if(at<n)gDiv.add(at)}if(!gDiv.size)gDefault(n);gDrawLine();runGroups()}
    else if(tab==='solve'){
      const vars=(q.get('unknowns')||'x:word').split(',').filter(Boolean).map(v=>{const [name,k]=v.split(':');return[name,k==='number'?'num':'word']});
      const rows=[];for(let i=1;q.has('row'+i);i++){const [type,w,...rest]=q.get('row'+i).split('|');rows.push([type,rest.join('|'),w])}
      $('sweights').checked=q.get('weights')==='1';$('srows').classList.toggle('wts',$('sweights').checked);
      sSetEx({vars,rows:rows.map(r=>[r[0],r[1]])});
      rows.forEach((r,i)=>{const R=SROWS[i];if(!R||!r[2])return;if(r[2]==='hard'){R.hd.checked=true}else{R.hd.checked=false;R.wt.value=r[2]}R.hdTouched=true;sWtVis(R)});
      sUpdateStrict();runSolve();
    }
    ['bk','gp','pp','p'].forEach(id=>{const el=$(id);if(L.c.includes(id))el.dispatchEvent(new Event('input'))});
  }finally{linkApplying=false}
}
$('copylink').addEventListener('click',async()=>{updateLink();const url=location.href,b=$('copylink');
  try{await navigator.clipboard.writeText(url);b.textContent='Copied'}catch(e){prompt('Copy this link:',url);b.textContent='Copy link'}
  setTimeout(()=>{b.textContent='Copy link'},1600)});

// ---------- tabs: one tool at a time, each with its own address (#solve, #paths, …) ----------
const TABKEYS=[...document.querySelectorAll('.tabs [role=tab]')].map(b=>b.id.slice(2));
function showTab(key,focus){
  if(!TABKEYS.includes(key))key='formula';
  for(const k of TABKEYS){const on=k===key,b=$('t-'+k);b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1;$('tab-'+k).hidden=!on}
  const b=$('t-'+key);if(focus)b.focus();b.scrollIntoView({block:'nearest',inline:'nearest'});
  const nav=document.querySelector('.tabrow'),strip=nav.offsetWidth>innerWidth*.8?nav.offsetHeight:0,top=document.querySelector('main').getBoundingClientRect().top+scrollY-strip;if(scrollY>top)scrollTo(0,top); // the tabs are a rail on wide screens, a strip on narrow ones
  onTabShown(key);
}
function onTabShown(key){ // drawings measure their box, which is empty while a panel is hidden
  requestAnimationFrame(()=>{if(!SP)return;if(key==='formula')draw();else if(key==='axes')drawAxes();else if(key==='paths')pDraw();else if(key==='bridge')bmStart();else if(key==='plot'&&window.qDraw)qDraw();else if(key==='eigen'&&eLast)eRender()});
}
const tabFromHash=()=>decodeURIComponent(location.hash.slice(1).split('?')[0]).toLowerCase();
document.querySelector('.tabs').addEventListener('click',e=>{const b=e.target.closest('[role=tab]');if(!b)return;const k=b.id.slice(2);if(tabFromHash()!==k)location.hash=k;else showTab(k)});
document.querySelector('.tabs').addEventListener('keydown',e=>{
  const i=TABKEYS.indexOf(document.activeElement.id.slice(2));if(i<0)return;let j=null;
  if(e.key==='ArrowRight'||e.key==='ArrowDown')j=(i+1)%TABKEYS.length;else if(e.key==='ArrowLeft'||e.key==='ArrowUp')j=(i-1+TABKEYS.length)%TABKEYS.length;else if(e.key==='Home')j=0;else if(e.key==='End')j=TABKEYS.length-1;
  if(j===null)return;e.preventDefault();history.replaceState(null,'','#'+TABKEYS[j]);showTab(TABKEYS[j],true)});
addEventListener('hashchange',()=>{showTab(tabFromHash());if(location.hash.includes('?'))applyLink()});
document.querySelector('.tolic').addEventListener('click',e=>{e.preventDefault();location.hash='reference';setTimeout(()=>$('licenses').scrollIntoView({behavior:'smooth',block:'start'}),60)});
showTab(tabFromHash());
// the formula reference, opened in a dialog from any formula box
document.addEventListener('click',e=>{const a=e.target.closest('.reflink');if(!a)return;e.preventDefault();
  const body=$('refcard').cloneNode(true);body.querySelector('h2').remove();body.removeAttribute('id');$('refbody').replaceChildren(...body.childNodes);$('refdlg').showModal()});
$('refclose').addEventListener('click',()=>$('refdlg').close());
$('refdlg').addEventListener('click',e=>{if(e.target===$('refdlg'))$('refdlg').close()});
