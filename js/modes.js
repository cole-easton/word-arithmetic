// Switching between vector spaces, loading them, and what each one's boxes start with.
function chips(){
  const E=EXAMPLES[SP.kind];
  $('ex').innerHTML=E.f.map((e,k)=>`<button type="button" class="chip" data-k="${k}">${miniBubbles(e,F1.type)}</button>`).join('');
  $('aex').innerHTML=axEx().map((e,k)=>`<button type="button" class="chip" data-k="${k}">${esc(e[0])}</button>`).join('');
  $('pex').innerHTML=P_EX[SP.kind].map((e,k)=>`<button type="button" class="chip" data-k="${k}">${esc(e[0])} → ${esc(e[1])}</button>`).join('');
  $('sex').innerHTML=S_EX[SP.kind].map((e,k)=>`<button type="button" class="chip" data-k="${k}">${esc(e.label)}</button>`).join('');
  $('eex').innerHTML=E_EX[SP.kind].map((e,k)=>`<button type="button" class="chip" data-k="${k}">${esc(e[0])}</button>`).join('');
  $('qex').innerHTML=Q_EX[SP.kind].map((e,k)=>`<button type="button" class="chip" data-k="${k}">${esc(e[0])}</button>`).join('');
  $('gex').innerHTML=G_EX[SP.kind].map((e,k)=>`<button type="button" class="chip" data-k="${k}">${esc(gExLabel(e))}</button>`).join('');
  $('bex').innerHTML=E.b.map((e,k)=>`<button type="button" class="chip" data-k="${k}">${miniBubbles(e,'word')}</button>`).join('')
    +`<button type="button" class="chip" data-t="1" title="Moving anchor, κ = ${B_EX_T[SP.id][1]}: drag around the ring">${miniBubbles(B_EX_T[SP.id][0],'word')} <span class="exnote">changes with <i>t</i></span></button>`;
  const N=SP.id==='nb'?{note:'Type a formula of words. It\'s evaluated on ConceptNet Numberbatch vectors, which combine word co-occurrence with the ConceptNet knowledge graph, and you get the closest words, scored by cosine similarity (1 = same direction).',plain:'ConceptNet Numberbatch word vectors. Results are the nearest words by cosine similarity.'}:E;
  $('modeNote').textContent=PLAIN?N.plain:N.note;
}
const CONTROLS=['bscore','ba','bb','bmapon','bpsi','bk','bt','bkt','emat','eshow','qpar','qd1','qd2','qpool','sweights','scmp','sstr','sskip','srare','svname','svkind','qcloud','qband','pp','ppinf','pk','gp','ginf','gctr','gprior','aperp','aref','aclear','hide','rare1','k','bctr','bcom','rare3','bcmp','bpos','bprior','p','pinf','hide2','rare2','gran'];
function setUsable(on){
  for(const id of CONTROLS)$(id).disabled=!on;
  document.querySelectorAll('.go,.chip,#modeSense,#modeNB').forEach(b=>b.disabled=!on);
  for(const f of [F1,F2,F3,FG,FPA,FPB,FQX,FQY,FQW,FE,...SROWS.map(r=>r.f),...AXF()])f.setEnabled(on);
  document.querySelectorAll('.srow select,.srm,.vchip button').forEach(b=>b.disabled=!on);
}
// Numberbatch and the senses load on first use; the button shows progress, and the page switches when the files are in
// unless the user has done something else meanwhile.
const LAZY={
  nb:{btn:'modeNB',sub:'nbSub',label:'Numberbatch · 106k',dir:'data/numberbatch',files:['vocab','vec1','vec2','vec3'],
    init:()=>{window.WA_NB_VEC=[]},make:p=>makeWordSpace(p,'WA_NB_','nb')},
  sense:{btn:'modeSense',sub:'senseSub',label:'LMMS · 118k',dir:'data/senses',files:['meta','vec1','vec2','vec3'],
    init:()=>{window.WA_SENSE_VEC=[]},make:makeSenseSpace}};
const LSTATE={nb:'none',sense:'none'},LCLICK={nb:0,sense:0};let lastUser=0;
addEventListener('pointerdown',e=>{if(!e.target.closest('.mode'))lastUser=Date.now()},true);
addEventListener('keydown',()=>{lastUser=Date.now()},true);
async function loadSpace(id){
  const L=LAZY[id],sub=$(L.sub),btn=$(L.btn);LSTATE[id]='loading';btn.setAttribute('aria-busy','true');
  try{
    L.init();
    for(let k=0;k<L.files.length;k++){sub.textContent=`Downloading ${k+1} of ${L.files.length}…`;await loadScript(`${L.dir}/${L.files[k]}.js`)}
    SPACES[id]=await L.make((a,b)=>{sub.textContent=`Unpacking ${a} of ${b}…`});
    LSTATE[id]='ready';sub.textContent=L.label;btn.removeAttribute('aria-busy');
    if(lastUser<LCLICK[id])setMode(id);
    else{btn.classList.add('ready');sub.textContent='Ready: click to switch'}
  }catch(e){LSTATE[id]='none';sub.textContent=L.label;btn.removeAttribute('aria-busy');$('status').textContent=e.message+`. These files belong in ${L.dir}/ next to this page.`}
}
const VALS={word:{},nb:{},sense:{}};
const BLANK={f1:'',f2:'',f3:'',pab:['',''],plot:['','','',''],eigen:['','cov'],g:{w:'',d:[],c:false},ax:[],solve:{vars:[],rows:[]}};
function starter(id,kind){ // what a space shows the first time: nothing, or the demo's first examples
  if(PLAIN)return BLANK;
  let saved=null;try{saved=localStorage.getItem('wa-expr-'+id)}catch(e){}
  const E=EXAMPLES[kind],g=G_EX[kind][0];
  return{f1:saved||E.f[0],f2:E.b[0],f3:E.set,pab:P_EX[kind][0],plot:Q_EX[kind][0],eigen:[E_EX[kind][0][1],'cov'],g:{w:g[1],d:g[2],c:true},ax:(kind==='sense'?AX_EX_S:AX_EX)[0].slice(1),solve:S_EX[kind][0]};
}
function fillInputs(){
  const v={...starter(SP.id,SP.kind),...VALS[SP.id]};
  F1.value=v.f1;F3.value=v.f3;F2.value=v.f2;[FPA.value,FPB.value]=v.pab;
  [,FQX.value,FQY.value,FQW.value]=v.plot;[FE.value,$('emat').value]=v.eigen;
  FG.value=v.g.w;gN=gWords().words.length;gDiv=new Set(v.g.d);gCustom=v.g.c;gDrawLine();
  deepSpace();setAxes(v.ax);chips();setUsable(true);sweepKey='';
  run1();run3();run2();sweep();runAxes();runGroups();runPaths();runPlot();runEigen();sSetEx(v.solve);
}
function setMode(mode){
  if(SP&&mode===SP.id)return;
  if(LAZY[mode]&&LSTATE[mode]!=='ready'){LCLICK[mode]=Date.now();if(LSTATE[mode]==='none')loadSpace(mode);return}
  const old=SP.id;VALS[old].f1=F1.value;VALS[old].f3=F3.value;VALS[old].ax=AXF().map(f=>f.value);VALS[old].f2=F2.value;VALS[old].pab=[FPA.value,FPB.value];VALS[old].solve={vars:SUNK.map(u=>[u.name,u.kind]),rows:SROWS.map(r=>[r.sel.value,r.f.value])};VALS[old].plot=['',FQX.value,FQY.value,FQW.value];VALS[old].eigen=[FE.value,$('emat').value];VALS[old].g={w:FG.value,d:[...gDiv],c:gCustom};
  if(!PLAIN)try{localStorage.setItem('wa-expr-'+old,VALS[old].f1)}catch(e){}
  SP=SPACES[mode];document.body.dataset.mode=SP.kind;document.body.dataset.space=mode;
  for(const [id,L] of Object.entries(LAZY)){$(L.btn).classList.remove('ready');if(LSTATE[id]==='ready')$(L.sub).textContent=L.label}
  $('modeWord').setAttribute('aria-pressed',mode==='word');$('modeNB').setAttribute('aria-pressed',mode==='nb');$('modeSense').setAttribute('aria-pressed',mode==='sense');
  fillInputs();
}

// ---------- controls ----------
$('modeWord').addEventListener('click',()=>setMode('word'));
$('modeSense').addEventListener('click',()=>setMode('sense'));
$('modeNB').addEventListener('click',()=>setMode('nb'));
