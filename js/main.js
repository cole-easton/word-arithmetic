// What the tools share (empty panels, results per list, merging of senses), then loading the data and starting the page.
// Must come last: it uses every tool.
// Each tool's panel is "idle" while the boxes that hold its results are empty (see the CSS for what that hides).
for(const [tab,ids] of Object.entries({formula:['r1','sc1'],axes:['atab'],plot:['qsvg'],eigen:['eout'],groups:['r5'],paths:['r6'],centers:['r2']})){
  const panel=$('tab-'+tab),els=ids.map($),upd=()=>panel.classList.toggle('idle',els.every(e=>!e.firstElementChild&&!e.textContent.trim()));
  const mo=new MutationObserver(upd);for(const e of els)mo.observe(e,{childList:true,characterData:true,subtree:true});upd();
}
// Every control stays off until the word vectors are in.
setUsable(false);
$('k').addEventListener('change',()=>{run1();run3();run2();runGroups();if(eLast)eRender()});
function showGran(){const t=+$('gran').value;CUT=t>=100?1:+(0.4+0.006*t).toFixed(2);$('granv').textContent=CUT>=1?'every sense separate':`merging senses with similarity ≥ ${CUT.toFixed(2)}`}
$('gran').addEventListener('input',()=>{showGran();clearTimeout(showGran.t);showGran.t=setTimeout(()=>{if(SP&&SP.kind==='sense'){sweepKey='';run1();run3();run2();sweep();runAxes();runGroups();runPaths();runEigen()}},200)});showGran();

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
