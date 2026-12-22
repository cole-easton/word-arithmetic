// Connects the controls to the tools, then loads the data and starts the page. Must come last.
const fieldType=()=>SP&&SP.kind==='sense'?'sense':'word';
F1=new TokenField($('expr'),{type:fieldType,onSubmit:run1,avg:true});
F2=new TokenField($('clues'),{type:()=>'word',onChange:()=>{clearTimeout(F2.t);F2.t=setTimeout(run3,450)},onSubmit:run3});
const axField=id=>{const f=new TokenField($(id),{type:fieldType,avg:id!=='aw',onChange:()=>{clearTimeout(axField.t);axField.t=setTimeout(runAxes,400)},onSubmit:runAxes});return f};
FXL=axField('axL');FXR=axField('axR');FYL=axField('ayL');FYR=axField('ayR');FW=axField('aw');
const axEx=()=>SP.kind==='sense'?AX_EX_S:AX_EX;
$('aex').addEventListener('click',e=>{const b=e.target.closest('button');if(b){setAxes(axEx()[+b.dataset.k].slice(1));runAxes()}});
$('aclear').addEventListener('click',()=>{setAxes([]);runAxes()});
$('aref').addEventListener('change',runAxes);
$('aperp').addEventListener('change',axAnimate);
const pField=id=>new TokenField($(id),{type:()=>'word',onChange:()=>{clearTimeout(pField.t);pField.t=setTimeout(runPaths,450)},onSubmit:runPaths});
FPA=pField('pa');FPB=pField('pb');
$('pex').addEventListener('click',e=>{const b=e.target.closest('button');if(b)pSetEx(P_EX[SP.kind][+b.dataset.k])});
let praf=0;$('pp').addEventListener('input',()=>{cancelAnimationFrame(praf);praf=requestAnimationFrame(runPaths)});
for(const id of ['ppinf','pk'])$(id).addEventListener('change',runPaths);
$('psw').addEventListener('click',e=>{const tr=e.target.closest('tr[data-p]');if(!tr)return;const q=+tr.dataset.p;
  if(q===Infinity)$('ppinf').checked=true;else{$('ppinf').checked=false;$('pp').value=Math.round(100*Math.log(q/0.5)/Math.log(64))}runPaths()});
new ResizeObserver(()=>pDraw()).observe($('pfig'));
// Solve
$('svars').addEventListener('click',e=>{const b=e.target.closest('button[data-k]');if(!b)return;SUNK.splice(+b.dataset.k,1);sDrawVars()});
const sAddVar=()=>{const name=$('svname').value.trim().toLowerCase(),msg=$('m7');
  const err=!/^[a-z][a-z0-9_]{0,7}$/.test(name)?'A name starts with a letter and uses letters, digits or _ (up to 8).':FUN.has(name)||['inf','avg','mu'].includes(name)?`"${name}" is already used by the formula language.`:SUNK.some(u=>u.name===name)?`"${name}" is already an unknown.`:'';
  if(err){msg.className='msg err';msg.textContent=err;return}
  SUNK.push({name,kind:$('svkind').value});$('svname').value='';msg.textContent='';sDrawVars()};
$('svadd').addEventListener('click',sAddVar);$('svname').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();sAddVar()}});
$('saddc').addEventListener('click',()=>{const r=sAddRow('cond','');r.f.el.focus()});
$('saddo').addEventListener('click',()=>{if($('saddo').getAttribute('aria-disabled')==='true')return;const r=sAddRow('max','');r.f.el.focus()});
$('sex').addEventListener('click',e=>{const b=e.target.closest('button');if(b)sSetEx(S_EX[SP.kind][+b.dataset.k])});
$('sgo').addEventListener('click',runSolve);
$('sweights').addEventListener('change',()=>{$('srows').classList.toggle('wts',$('sweights').checked);runSolve()});
for(const id of ['scmp','sskip','srare'])$(id).addEventListener('change',runSolve);
$('sstr').addEventListener('input',()=>{sUpdateStrict();clearTimeout(runSolve.s);runSolve.s=setTimeout(runSolve,350)});
// Each tool's panel is "idle" while the boxes that hold its results are empty (see the CSS for what that hides).
for(const [tab,ids] of Object.entries({formula:['r1','sc1'],axes:['atab'],plot:['qsvg'],eigen:['eout'],groups:['r5'],paths:['r6'],centers:['r2']})){
  const panel=$('tab-'+tab),els=ids.map($),upd=()=>panel.classList.toggle('idle',els.every(e=>!e.firstElementChild&&!e.textContent.trim()));
  const mo=new MutationObserver(upd);for(const e of els)mo.observe(e,{childList:true,characterData:true,subtree:true});upd();
}
// Eigen
FE=new TokenField($('ew'),{type:fieldType,onChange:()=>{clearTimeout(FE.t);FE.t=setTimeout(runEigen,450)},onSubmit:runEigen});
$('eex').addEventListener('click',e=>{const b=e.target.closest('button');if(b)eSetEx(E_EX[SP.kind][+b.dataset.k])});
$('emat').addEventListener('change',runEigen);$('eshow').addEventListener('change',()=>{if(eLast)eRender()});
{let ew=0;new ResizeObserver(()=>{const w=$('eout').clientWidth;if(eLast&&Math.abs(w-ew)>40){ew=w;eRender()}}).observe($('eout'))}
// Plot
const qField=id=>new TokenField($(id),{type:fieldType,vars:id==='qw'?null:qVars,avg:id!=='qw',onChange:()=>{clearTimeout(qField.t);qField.t=setTimeout(runPlot,450)},onSubmit:runPlot});
FQX=qField('qx');FQY=qField('qy');FQW=qField('qw');
$('qex').addEventListener('click',e=>{const b=e.target.closest('button');if(b)qSetEx(Q_EX[SP.kind][+b.dataset.k])});
for(const id of ['qcloud','qband'])$(id).addEventListener('change',qDraw);
for(const id of ['qpar','qd1','qd2','qpool'])$(id).addEventListener('change',runPlot);
new ResizeObserver(()=>qDraw()).observe($('qfig'));
window.qDraw=qDraw;
FG=new TokenField($('gw'),{type:()=>'word',onChange:()=>{gSetN(gWords().words.length);clearTimeout(FG.t);FG.t=setTimeout(runGroups,450)},onSubmit:runGroups});
$('gex').addEventListener('click',e=>{const b=e.target.closest('button');if(b)gSetEx(G_EX[SP.kind][+b.dataset.k])});
$('gpre').addEventListener('click',e=>{const b=e.target.closest('button[data-d]');if(!b)return;gCustom=true;gDiv=new Set(b.dataset.d.split(',').filter(Boolean).map(Number));gDrawLine();runGroups()});
{ // the number line: click a gap to add or remove a divider, drag a divider to move it
  const nl=$('gnl');let drag=null;
  const gapAt=x=>{let best=null,bd=1e9;for(const g of nl.querySelectorAll('.gap')){const r=g.getBoundingClientRect(),d=Math.abs(r.left+r.width/2-x);if(d<bd){bd=d;best=g}}return best};
  nl.addEventListener('pointerdown',e=>{const g=e.target.closest('.gap.on');if(!g||g.disabled)return;drag={from:+g.dataset.g,at:+g.dataset.g,x:e.clientX,moved:false};nl.setPointerCapture(e.pointerId);e.preventDefault()});
  nl.addEventListener('pointermove',e=>{if(!drag)return;if(Math.abs(e.clientX-drag.x)>4)drag.moved=true;if(!drag.moved)return;
    const g=gapAt(e.clientX);if(!g)return;const to=+g.dataset.g;if(to===drag.at||gDiv.has(to))return;gDiv.delete(drag.at);gDiv.add(to);drag.at=to;gCustom=true;gDrawLine()});
  nl.addEventListener('pointerup',e=>{if(!drag)return;const d=drag;drag=null;if(!d.moved){gDiv.delete(d.from);gCustom=true;gDrawLine()}runGroups()});
  nl.addEventListener('click',e=>{const g=e.target.closest('.gap');if(!g||g.classList.contains('on')&&e.detail)return;const i=+g.dataset.g;if(gDiv.has(i))gDiv.delete(i);else gDiv.add(i);gCustom=true;gDrawLine();runGroups();nl.querySelector(`.gap[data-g="${i}"]`)?.focus()});
}
let graf=0;$('gp').addEventListener('input',()=>{cancelAnimationFrame(graf);graf=requestAnimationFrame(runGroups)});
for(const id of ['ginf','gctr'])$(id).addEventListener('change',runGroups);
$('gprior').addEventListener('input',()=>{$('gprv').textContent=PR_OF(+$('gprior').value)?'λ = '+PR_OF(+$('gprior').value):'off';clearTimeout(runGroups.p);runGroups.p=setTimeout(runGroups,250)});
F3=new TokenField($('set'),{type:fieldType,onChange:()=>{clearTimeout(F3.t);F3.t=setTimeout(()=>{run2();sweep()},400)},onSubmit:()=>{run2();sweep()}});
setUsable(false);
$('modeWord').addEventListener('click',()=>setMode('word'));
$('modeSense').addEventListener('click',()=>setMode('sense'));
$('modeNB').addEventListener('click',()=>setMode('nb'));
$('ex').addEventListener('click',e=>{const b=e.target.closest('button');if(b){F1.value=EXAMPLES[SP.kind].f[+b.dataset.k];run1()}});
$('f1').addEventListener('submit',e=>{e.preventDefault();F1.commit(false);run1()});
for(const id of ['hide','rare1'])$(id).addEventListener('change',run1);
$('k').addEventListener('change',()=>{run1();run3();run2();runGroups();if(eLast)eRender()});
$('r1').addEventListener('click',e=>{const b=e.target.closest('button[data-i]');if(b)F1.append(+b.dataset.i)});
$('bex').addEventListener('click',e=>{const b=e.target.closest('button');if(b){F2.value=EXAMPLES[SP.kind].b[+b.dataset.k];run3()}});
let braf=0;$('bk').addEventListener('input',()=>{bDraw();cancelAnimationFrame(braf);braf=requestAnimationFrame(run3)});
$('bscore').addEventListener('change',run3);
for(const id of ['ba','bb'])$(id).addEventListener('change',()=>{const v=parseInf($(id).value);$(id).value=Number.isNaN(v)?(id==='ba'?'0':'1'):fmtV(Math.max(v,-0.5));bDraw();run3()});
{ // dragging on the square and the arc; arrow keys nudge
  const sqAt=e=>{const r=$('bsq').getBoundingClientRect(),gx=Math.min(1,Math.max(0,(e.clientX-r.left-36)/180)),gy=Math.min(1,Math.max(0,1-(e.clientY-r.top-10)/180));
    for(const [a,b] of SQ_MARKS)if(Math.hypot(SQ_G(a)-gx,SQ_G(b)-gy)<0.035)return[a,b];
    const rnd=v=>v===INF?INF:+v.toFixed(v<10?2:1);return[rnd(SQ_INV(gx)),rnd(SQ_INV(gy))]};
  const arcAt=e=>{const r=$('barc').getBoundingClientRect();let ph=Math.atan2(e.clientX-r.left-115,-(e.clientY-r.top-112))*180/Math.PI;if(Math.abs(ph)>150)ph=ph>0?150:-150;
    let psi=90+ph*45/150;for(const [m] of ARC_MARKS)if(Math.abs(m-psi)<1.2)psi=m;return+psi.toFixed(3)};
  const drag=(el,fn)=>{let on=false;const box=el.closest('.sqbox'),stop=()=>{on=false;box.classList.remove('dragging')};
    el.addEventListener('keydown',()=>el.classList.remove('pfocus'));el.addEventListener('blur',()=>el.classList.remove('pfocus'));
    el.addEventListener('pointerdown',e=>{e.preventDefault();el.classList.add('pfocus');el.focus({preventScroll:true});on=true;box.classList.add('dragging');el.setPointerCapture(e.pointerId);fn(e)});
    el.addEventListener('pointermove',e=>{if(on){e.preventDefault();fn(e)}});el.addEventListener('pointerup',stop);el.addEventListener('pointercancel',stop)};
  drag($('bsq'),e=>{const [a,b]=sqAt(e);$('ba').value=fmtV(a);bSet('bb',fmtV(b))});
  drag($('barc'),e=>bSet('bpsi',arcAt(e)));
  $('bpreB').addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;const [a,b]=SQ_MARKS[+t.dataset.i];$('ba').value=fmtV(a);bSet('bb',fmtV(b))});
  $('bpreA').addEventListener('click',e=>{const t=e.target.closest('button');if(t)bSet('bpsi',t.dataset.d)});
  $('bsq').addEventListener('keydown',e=>{const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];if(!d)return;e.preventDefault();const O=bOpts();
    const mv=(v,k)=>{const g=Math.min(1,Math.max(0,SQ_G(v)+k*0.01));const w=SQ_INV(g);return w===INF?INF:+w.toFixed(w<10?2:1)};$('ba').value=fmtV(mv(O.a,d[0]));bSet('bb',fmtV(mv(O.b,d[1])))});
  $('barc').addEventListener('keydown',e=>{const d={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[e.key];if(!d)return;e.preventDefault();bSet('bpsi',Math.min(135,Math.max(45,+$('bpsi').value+d*0.5)))});
}
for(const id of ['bctr','bcom','rare3','bcmp','bpos'])$(id).addEventListener('change',run3);
function showPrior(){const l=PR_OF(+$('bprior').value);$('bprv').textContent=l?'λ = '+l:'off'}
$('bprior').addEventListener('input',()=>{showPrior();clearTimeout(run3.p);run3.p=setTimeout(run3,250)});showPrior();
function showGran(){const t=+$('gran').value;CUT=t>=100?1:+(0.4+0.006*t).toFixed(2);$('granv').textContent=CUT>=1?'every sense separate':`merging senses with similarity ≥ ${CUT.toFixed(2)}`}
$('gran').addEventListener('input',()=>{showGran();clearTimeout(showGran.t);showGran.t=setTimeout(()=>{if(SP&&SP.kind==='sense'){sweepKey='';run1();run3();run2();sweep();runAxes();runGroups();runPaths();runEigen()}},200)});showGran();
let raf=0;$('p').addEventListener('input',()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(run2)});
$('pinf').addEventListener('change',run2);
for(const id of ['hide2','rare2'])$(id).addEventListener('change',()=>{run2();sweep()});

(async()=>{
  try{
    window.WA_VEC=[];const files=['vocab','vec1','vec2','vec3','vec4','vec5'];
    for(let k=0;k<files.length;k++){$('status').textContent=`Downloading word vectors: ${k+1} of ${files.length}…`;await loadScript(`data/${files[k]}.js`)}
    SPACES.word=await makeWordSpace((a,b)=>{$('status').textContent=`Unpacking word vectors: ${a} of ${b}…`});
    SP=SPACES.word;document.body.dataset.space='word';$('status').textContent='';
    fillInputs();applyLink();
    window.__wa={axes:()=>AXF(),runAxes,evaluate,topk,center,setMode,get SP(){return SP},row,F1,F2,F3,orderPlane,segment,get senseState(){return LSTATE.sense},get nbState(){return LSTATE.nb},FG,runGroups,gSetEx,G_EX,get gLast(){return gLast},get pLast(){return pLast},get sLast(){return sLast},bfgs,sSetEx,S_EX,runSolve,Q_EX,qSetEx,get qLast(){return qLast},get eLast(){return eLast},eSetEx,E_EX,eigenOf,pSetEx,runPaths,P_EX,gDiv:()=>gDiv,P_OF};
  }catch(e){$('status').textContent=e.message+'. The data folder belongs next to this page.';console.error(e)}
})();
