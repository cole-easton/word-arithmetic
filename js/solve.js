// The Solve tab.
let SUNK=[{name:'x',kind:'word'}],SROWS=[],sLast=null;
const sVarSet=()=>{const s=new Set(SUNK.map(u=>u.name));s.kinds=new Map(SUNK.map(u=>[u.name,u.kind==='word'?'word':'number']));return s};
const S_RHO=t=>+Math.pow(10,-1+4*t/100).toPrecision(2);
function sAddRow(type,text){
  const row=document.createElement('div');row.className='srow';
  row.innerHTML=`<select aria-label="Kind of row"><option value="cond">Condition</option><option value="max">Maximize</option><option value="min">Minimize</option></select><div class="tfw"><div class="tf" role="textbox" aria-label="Row of the system" spellcheck="false" data-ph="e.g. sim(x, man) = sim(x, woman)"></div></div><span class="swh"><input type="number" class="sw" value="1" min="0" step="any" aria-label="Weight of this condition" title="Weight of this condition's squared error"><label class="shard" title="Must hold exactly whenever some answer allows it; otherwise it counts with its weight"><input type="checkbox"> Hard</label></span><button type="button" class="srm" aria-label="Remove this row">×</button>`;
  $('srows').append(row);
  const sel=row.querySelector('select');sel.value=type;
  const wt=row.querySelector('.sw'),hd=row.querySelector('.shard input');wt.addEventListener('change',()=>{clearTimeout(runSolve.w);runSolve.w=setTimeout(runSolve,250)});
  const f=new TokenField(row.querySelector('.tf'),{type:fieldType,vars:sVarSet,onSubmit:runSolve,avg:true,onChange:()=>sWtVis(r)});
  f.setEnabled(!!SP);const r={row,sel,f,wt,hd,hdTouched:false};SROWS.push(r);
  hd.addEventListener('change',()=>{r.hdTouched=true;sWtVis(r);runSolve()});
  if(text)f.value=text;sWtVis(r);
  sel.addEventListener('change',()=>{sPh(r);sUpdateStrict()});
  row.querySelector('.srm').addEventListener('click',()=>{row.remove();SROWS=SROWS.filter(x=>x!==r);sUpdateStrict()});
  sPh(r);sUpdateStrict();return r;
}
const sIsIneq=r=>/<=|>=|≤|≥|<|>/.test(r.f.value.replace(/\{[^}]*\}/g,''));
function sWtVis(r){ // conditions get a weight and a Hard box; an inequality is hard until the user says otherwise
  const cond=r.sel.value==='cond';if(!r.hdTouched)r.hd.checked=cond&&sIsIneq(r);
  r.row.querySelector('.swh').style.visibility=cond?'':'hidden';r.wt.disabled=r.hd.checked;
}
function sPh(r){sWtVis(r);r.f.el.dataset.ph=r.sel.value==='cond'?'e.g. sim(x, man) = sim(x, woman)':'e.g. sim(x, king)'}
const S_ONEOBJ='There is already an objective; a system has at most one.';
function sUpdateStrict(){ // also: only one objective, so the ways to add a second are disabled, with the reason on hover
  const obj=SROWS.find(r=>r.sel.value!=='cond'),b=$('saddo');
  b.setAttribute('aria-disabled',obj?'true':'false');b.classList.toggle('dis',!!obj);b.title=obj?S_ONEOBJ:'';
  for(const r of SROWS){const other=!!obj&&obj!==r;for(const o of r.sel.options)if(o.value!=='cond'){o.disabled=other;o.title=other?S_ONEOBJ:''}r.sel.title=other?S_ONEOBJ:''}
  const on=!!obj;$('sstrl').style.display=on?'':'none';$('sstrv').textContent='weight '+S_RHO(+$('sstr').value)}
function sDrawVars(){
  $('svars').innerHTML=SUNK.length?SUNK.map((u,k)=>`<span class="vchip"><span class="mtok var">${esc(u.name)}</span> ${u.kind==='word'?(SP&&SP.kind==='sense'?'sense':'word'):'number'}<button type="button" data-k="${k}" aria-label="Remove unknown ${esc(u.name)}">×</button></span>`).join(''):'<span class="note">No unknowns yet.</span>';
  for(const r of SROWS){const v=r.f.value;r.f.value=v}
}
function sSetEx(e){
  SUNK=e.vars.map(([name,kind])=>({name,kind}));sDrawVars();
  for(const r of [...SROWS])r.row.remove();SROWS=[];
  for(const [type,text] of e.rows)sAddRow(type,text);
  runSolve();
}
function sLabel(c){return SP.kind==='sense'?groupLabel(c):SP.label(c)}
function sChip(c){return SP.kind==='sense'?`<span class="mtok s"${hueCss(hueAt(c))} title="${esc(SP.gloss(c))}">${esc(groupLabel(c))}</span>`:`<span class="mtok"${hueCss(hueAt(c))}>${esc(SP.label(c))}</span>`}
const fmtE=e=>{const v=Math.sqrt(Math.max(0,e));return v<5e-5?(v<1e-12?'0':v.toExponential(1)):v.toFixed(4)};
const fmtN=v=>Math.abs(v)>=1e4||(Math.abs(v)<1e-3&&v!==0)?v.toExponential(2):(+v.toFixed(3)).toString();
let solveRun=0;
function runSolve(){const m=$('m7');m.className='msg';m.textContent='Solving…';clearTimeout(runSolve.t);runSolve.t=setTimeout(runSolveNow,20)}
async function runSolveNow(){
  const run=++solveRun,m=$('m7'),kind=SP.id,t0=performance.now();
  const say=s=>{if(run===solveRun){m.className='msg';m.textContent=s}};
  let P;
  try{
    if(!SROWS.length)throw Object.assign(new Error('Add a condition or an objective.'),{soft:true});
    const useW=$('sweights').checked,rows=SROWS.map(r=>({type:r.sel.value,segs:r.f.segments(),w:useW?Math.max(0,+r.wt.value||0):1,hard:useW?r.hd.checked:sIsIneq(r)})).filter(r=>r.segs.some(g=>g.k!=='text'||g.t.trim()));
    if(!rows.length)throw Object.assign(new Error('Type a condition or an objective.'),{soft:true});
    for(const r of rows){const bad=strayWords(r.segs).filter(w=>!SUNK.some(u=>u.name===w));if(bad.length)throw new Error(strayError(bad,fieldType()))}
    P=buildProblem(SUNK,rows,$('scmp').value);
  }catch(e){$('sout').innerHTML='';m.className=e.soft?'msg':'msg err';m.textContent=e.message;return}
  if(P.nw>3){m.className='msg err';m.textContent='Use at most three word unknowns.';return}
  if(P.nn>8){m.className='msg err';m.textContent='Use at most eight number unknowns.';return}
  const rho=S_RHO(+$('sstr').value),K=+$('k').value,D=SP.D,nS=P.ctx.slots.length,X=new Float64Array(nS),O=new Float64Array(P.nOut);
  const B=P.ctx.B,m0=B.length;
  // ---- the best point, with word unknowns free on the unit sphere ----
  say('Solving without the vocabulary restriction…');await tick();if(run!==solveRun)return;
  const alive=()=>run===solveRun&&SP.kind===kind,relaxed=await sRelaxed(P,rho,X,O,alive);if(!relaxed)return;
  // ---- the vocabulary ----
  let found=[];
  if(P.nw){
    say('Searching the vocabulary…');await tick();if(run!==solveRun)return;
    found=await sVocab(P,rho,relaxed,K,run);if(run!==solveRun)return;
  }else{ // numbers only: the relaxed answer is the answer
    found=[{tuple:[],T:relaxed.T,F:relaxed.F,E:relaxed.E,viol:relaxed.viol,O:relaxed.O}];
  }
  if(run!==solveRun||SP.id!==kind)return;
  say('Measuring the solution set…');await tick();if(run!==solveRun)return;
  const dim=await sDimension(P,rho,relaxed,alive);if(!dim)return;
  sLast={P,relaxed,found,dim,rho};
  sRender();
  m.className='msg';m.textContent=`Solved in ${Math.round(performance.now()-t0)} ms.`;
}
function sFill(P,X,vecs){ // slots from actual vectors (relaxed solve)
  const B=P.ctx.B;P.ctx.slots.forEach((s,i)=>{X[i]=s.t==='pf'?vdot(vecs[s.p],B[s.k].v):vdot(vecs[s.p],vecs[s.q])});
}
async function sRelaxed(P,rho,X,O,alive){
  const D=SP.D,B=P.ctx.B,u=P.nw,n=P.nn,slots=P.ctx.slots;
  const Fz=(V,T,eps,soft)=>{sFill(P,X,V);P.fn(X,T,O);return meritOf(P,O,rho,eps,soft)};
  const gradAt=(V,T,eps,soft)=>gradFn(V,T,O=>meritOf(P,O,rho,eps,soft).F);
  const gradFn=(V,T,val)=>{ // gradient of val(O) through the slots (first-order differences in each slot), projected onto the spheres
    sFill(P,X,V);const base=Float64Array.from(X),dS=new Float64Array(slots.length);
    for(let i=0;i<slots.length;i++){const h=1e-6;X.set(base);X[i]=base[i]+h;P.fn(X,T,O);const a=val(O);X[i]=base[i]-h;P.fn(X,T,O);const b=val(O);dS[i]=(a-b)/(2*h)}
    X.set(base);
    const gV=V.map(()=>new Float64Array(D));
    slots.forEach((s,i)=>{if(!dS[i])return;if(s.t==='pf'){const b=B[s.k].v,g=gV[s.p];for(let j=0;j<D;j++)g[j]+=dS[i]*b[j]}else{const gp=gV[s.p],gq=gV[s.q],vp=V[s.p],vq=V[s.q];for(let j=0;j<D;j++){gp[j]+=dS[i]*vq[j];gq[j]+=dS[i]*vp[j]}}});
    V.forEach((v,p)=>{const d=vdot(gV[p],v);for(let j=0;j<D;j++)gV[p][j]-=d*v[j]});
    const gT=new Float64Array(n);for(let j=0;j<n;j++){const h=1e-6*(1+Math.abs(T[j])),o=T[j];T[j]=o+h;sFill(P,X,V);P.fn(X,T,O);const a=val(O);T[j]=o-h;P.fn(X,T,O);const b=val(O);T[j]=o;gT[j]=(a-b)/(2*h)}
    return{gV,gT,dS};
  };
  const gnorm=g=>Math.sqrt(g.gV.reduce((s,v)=>s+vdot(v,v),0)+vdot(g.gT,g.gT));
  const solveFrom=async(V,T)=>{
    let f=Fz(V,T,TIE).F,g=gradAt(V,T,TIE),step=0.1,stall=0;
    for(let it=0;it<1500;it++){
      if(it%40===39){await tick();if(!alive())return{V,T,F:f,g:gnorm(g)}}
      const gn=gnorm(g);if(gn<1e-10)break;
      let st=step,Vn,Tn,fn;
      for(;;){Vn=V.map((v,p)=>{const w=new Float64Array(D);for(let j=0;j<D;j++)w[j]=v[j]-st*g.gV[p][j];const l=Math.sqrt(vdot(w,w));for(let j=0;j<D;j++)w[j]/=l;return w});
        Tn=T.map((x,j)=>x-st*g.gT[j]);fn=Fz(Vn,Tn,TIE).F;if(fn<=f-1e-4*st*gn*gn||st<1e-12)break;st/=2}
      if(!(fn<f)){if(++stall>3)break;step=Math.max(step/4,1e-8);continue}
      const gNew=gradAt(Vn,Tn,TIE);
      let ss=0,sy=0;Vn.forEach((v,p)=>{for(let j=0;j<D;j++){const s=v[j]-V[p][j],y=gNew.gV[p][j]-g.gV[p][j];ss+=s*s;sy+=s*y}});
      for(let j=0;j<n;j++){const s=Tn[j]-T[j],y=gNew.gT[j]-g.gT[j];ss+=s*s;sy+=s*y}
      step=sy>1e-20?Math.min(10,Math.max(1e-8,ss/sy)):Math.min(10,st*2);
      const df=f-fn;V=Vn;T=Tn;f=fn;g=gNew;
      if(df<1e-15*Math.max(1,Math.abs(f))){if(++stall>20)break}else stall=0;
      if(T.some(x=>Math.abs(x)>1e7))break;
    }
    return{V,T,F:f,g:gnorm(g)};
  };
  const starts=[];
  let rng=12345;const rnd=()=>{rng=(rng*1103515245+12345)%2147483648;return rng/2147483648-0.5};
  const randVec=()=>{const w=new Float64Array(D);for(const b of B){const c=rnd()*2;for(let j=0;j<D;j++)w[j]+=c*b.v[j]}for(let j=0;j<D;j++)w[j]+=0.15*rnd();const l=Math.sqrt(vdot(w,w))||1;for(let j=0;j<D;j++)w[j]/=l;return w};
  const nStarts=u?4:3;
  for(let s=0;s<nStarts;s++)starts.push([Array.from({length:u},randVec),Float64Array.from({length:n},()=>s===0?1:s===1?0.5:rnd()*2)]);
  let best=null;
  for(const [V,T] of starts){const r=await solveFrom(V,T);if(!alive())return null;if(!best||r.F<best.F)best=r}
  if(n){ // polish the numbers: gradient steps stall along flat directions, where only the small tie-break pulls
    const pol=bfgs(T=>Fz(best.V,T,TIE).F,best.T,300);if(pol.f<=best.F+1e-15){best.T=pol.x;best.F=pol.f}}
  const pre={V:best.V.map(v=>Float64Array.from(v)),T:Float64Array.from(best.T)}; // the fit before projecting: its steep-wall balance
  // carries the hard conditions' multipliers, which the curvature measurement needs
  { // land exactly on the binding hard conditions: words as coordinates on their spheres, plus the numbers
    const flat=new Float64Array(u*D+n);best.V.forEach((v,p)=>flat.set(v,p*D));flat.set(best.T,u*D);
    const unpack=x=>[Array.from({length:u},(_,p)=>x.subarray(p*D,(p+1)*D)),x.subarray(u*D)];
    const retract=x=>{for(let p=0;p<u;p++){const w=x.subarray(p*D,(p+1)*D),l=Math.sqrt(vdot(w,w));for(let j=0;j<D;j++)w[j]/=l}};
    const px=sProject(P,O,x=>{const [V,T]=unpack(x);sFill(P,X,V);P.fn(X,T,O)},flat,retract,x=>{const [V,T]=unpack(Float64Array.from(x));retract(x);return Fz(V,T,TIE).F});
    if(px!==flat){const [V,T]=unpack(px);best.V=V.map(v=>Float64Array.from(v));best.T=Float64Array.from(T);best.F=Fz(best.V,best.T,TIE).F}}
  const fin=Fz(best.V,best.T,0);
  const FzFn=(V,T,val)=>{sFill(P,X,V);P.fn(X,T,O);return val(O)};
  return{...best,pre,gradFn,FzFn,E:fin.E,viol:fin.V,obj:P.hasObj?O[P.R.find(r=>r.kind==='obj').i]:null,O:Float64Array.from(O),grad:gradAt,Fz,unbounded:best.T.some(x=>Math.abs(x)>1e6)||best.F<-1e6};
}
async function sVocab(P,rho,relaxed,K,run){
  const B=P.ctx.B,m=B.length,D=SP.D,u=P.nw,n=P.nn,slots=P.ctx.slots;
  const lim=SP.kind==='word'&&!$('srare').checked?SP.common:SP.N;
  const skip=$('sskip').checked?P.ctx.usedIdx:new Set();
  // dot products of every candidate with every fixed vector
  const Dm=new Float32Array(lim*m),M=SP.M,INV=SP.INV;
  for(let r0=0;r0<lim;r0+=5000){const r1=Math.min(lim,r0+5000);
    for(let r=r0;r<r1;r++){const o=r*D;for(let k=0;k<m;k++){const b=B[k].v;let s=0;for(let j=0;j<D;j++)s+=M[o+j]*b[j];Dm[r*m+k]=s*INV[r]}}
    await tick();if(run!==solveRun)return[]}
  const dotCache=new Map(),dotsWith=async w=>{if(dotCache.has(w))return dotCache.get(w);const q=row(w),out=new Float32Array(lim);for(let r=0;r<lim;r++){out[r]=dotRow(r,q);if((r&32767)===32767)await tick()}dotCache.set(w,out);return out};
  const X=new Float64Array(slots.length),O=new Float64Array(P.nOut);
  const evalT=T=>{P.fn(X,T,O);return meritOf(P,O,rho,TIE).F}; // smooth, for fitting
  const rankT=T=>{P.fn(X,T,O);return sRank(meritOf(P,O,rho,TIE))}; // with the jump for broken hard conditions, for ranking only
  const solveT=(T0,it)=>{const r=n?bfgs(evalT,T0,it):{x:T0};return{x:r.x,f:rankT(r.x)}};
  const T1=Float64Array.from(relaxed.T.length?relaxed.T:[]);
  // fill the slots for a full assignment (word indices)
  const fillAll=tu=>{slots.forEach((s,i)=>{X[i]=s.t==='pf'?Dm[tu[s.p]*m+s.k]:vdot(row(tu[s.p]),row(tu[s.q]))})};
  const pool=new Map();
  const record=(tu,T,F)=>{const key=tu.join(',');const o=pool.get(key);if(!o||F<o.F)pool.set(key,{tuple:tu.slice(),T:Float64Array.from(T),F})};
  // scan one unknown over the vocabulary with the others fixed; returns the best few
  const scan=async(p,tu,T0,keep)=>{
    const others=[];for(let q=0;q<tu.length;q++)others.push(q!==p?await dotsWith(tu[q]):null);if(run!==solveRun)return[];const top=[];let floor=Infinity;
    const fixedSlots=[],varSlots=[];slots.forEach((s,i)=>{if(s.p===p||s.q===p)varSlots.push([i,s]);else fixedSlots.push([i,s])});
    for(const [i,s] of fixedSlots)X[i]=s.t==='pf'?Dm[tu[s.p]*m+s.k]:vdot(row(tu[s.p]),row(tu[s.q]));
    const quick=n?6:0;
    for(let c=0;c<lim;c++){
      if(skip.has(c)||tu.some((w,q)=>q!==p&&w===c))continue;
      for(const [i,s] of varSlots){if(s.t==='pf')X[i]=Dm[c*m+s.k];else{const q=s.p===p?s.q:s.p;X[i]=others[q][c]}}
      const r=solveT(T0,quick);
      if(top.length<keep*4||r.f<floor){top.push([c,r.f,r.x]);top.sort((a,b)=>a[1]-b[1]);if(top.length>keep*4)top.pop();floor=top[top.length-1][1]}
      if((c&16383)===16383){await tick();if(run!==solveRun)return[]}
    }
    const out=[];
    for(const [c,,x] of top){ // refine
      for(const [i,s] of varSlots){if(s.t==='pf')X[i]=Dm[c*m+s.k];else{const q=s.p===p?s.q:s.p;X[i]=others[q][c]}}
      let r=solveT(x,n?80:0);if(n){const r2=solveT(T0,80);if(r2.f<r.f)r=r2;const px=sProject(P,O,t=>P.fn(X,t,O),r.x,null,t=>evalT(t));if(px!==r.x)r={x:px,f:rankT(px)}}
      const t2=tu.slice();t2[p]=c;out.push({tuple:t2,T:r.x,F:r.f});record(t2,r.x,r.f)}
    out.sort((a,b)=>a.F-b.F);return out.slice(0,keep);
  };
  const nearest=(v,k,ex)=>{const q=Float32Array.from(v),best=[];let floor=-2;for(let r=0;r<lim;r++){if(skip.has(r)||ex.includes(r))continue;const s=dotRow(r,q);if(best.length<k||s>floor){best.push([r,s]);best.sort((a,b)=>b[1]-a[1]);if(best.length>k)best.pop();floor=best[best.length-1][1]}}return best.map(x=>x[0])};
  if(u===1){await scan(0,[0],T1,Math.max(K,10))}
  else{
    // starts: the words nearest the best free point, then alternate (each unknown re-chosen with the others fixed)
    const near=relaxed.V.map(v=>nearest(v,3,[]));const starts=[];
    const combos=(i,acc)=>{if(i===u){if(new Set(acc).size===u)starts.push(acc.slice());return}for(const w of near[i]){acc.push(w);combos(i+1,acc);acc.pop()}};combos(0,[]);
    const scored=starts.map(tu=>{fillAll(tu);const r=solveT(T1,40);return{tu,F:r.f,T:r.x}}).sort((a,b)=>a.F-b.F).slice(0,3);
    for(const s0 of scored){
      let tu=s0.tu.slice(),T=s0.T;record(tu,T,s0.F);
      for(let sweep=0;sweep<6;sweep++){let moved=false;
        for(let p=0;p<u;p++){const r=await scan(p,tu,T,Math.max(K,5));if(run!==solveRun)return[];if(r.length&&r[0].tuple[p]!==tu[p]){tu=r[0].tuple;T=r[0].T;moved=true}else if(r.length)T=r[0].T}
        if(!moved)break}
    }
  }
  const res=[...pool.values()].sort((a,b)=>a.F-b.F);
  // in sense mode, entries in the same group of the same word are one answer
  const seen=new Set(),out=[];
  for(const r of res){const key=r.tuple.map(c=>sLabel(c)).join('|'),sym=[...r.tuple].sort((a,b)=>a-b).join(',')+'|'+r.F.toFixed(9);if(seen.has(key)||seen.has(sym))continue;seen.add(key);seen.add(sym); // x, y swapped in a symmetric system is the same answer
   
    fillAll(r.tuple);P.fn(X,r.T,O);const mr=meritOf(P,O,rho,0);out.push({...r,E:mr.E,viol:mr.V,O:Float64Array.from(O)});if(out.length>=K)break}
  return out;
}
// How many dimensions does the set of best points have? Word unknowns only meet the fixed vectors through dot
// products, so every direction at right angles to all fixed vectors and all unknowns behaves the same: the Hessian
// there is A ⊗ I, with A a small u×u matrix built from first derivatives. The remaining directions, inside the span,
// are few, and their Hessian is computed by second differences.
async function sDimension(P,rho,rel,alive){
  if(rel.unbounded)return{unbounded:true};
  const D=SP.D,u=P.nw,n=P.nn,B=P.ctx.B,slots=P.ctx.slots;
  const total=u*(D-1)+n;if(!total)return{total:0,dim:0};
  // Flat directions are measured with the inequalities left out: their steep walls would dwarf every other curvature,
  // and a family that runs along or away from a wall (a half-line, say) still counts its full dimension.
  // Hard equations are constraints: at the exact point, curvature is that of the Lagrangian L = F + Σ λⱼ cⱼ (λ fitted by
  // least squares), plus a moderate μ Σ cⱼ² so that moving off a constraint registers as curved.
  const active=P.R.some(r=>(r.kind==='le'||r.kind==='ge')&&Math.abs(rel.O[r.i])<1e-6);
  const hardEq=P.R.filter(r=>r.hard&&r.kind==='eq'),hardV=P.R.filter(r=>r.hard&&r.kind==='veq');
  let V,T,merit;
  if(!hardEq.length&&!hardV.length){V=rel.pre.V;T=rel.pre.T;merit=O=>meritOf(P,O,rho,0,true).F}
  else{
    V=rel.V;T=rel.T;const mu=Math.max(1,P.hasObj?rho:1),soft0=O=>meritOf(P,O,rho,0,'lag').F;
    const flat=g=>{const out=new Float64Array(u*D+n);g.gV.forEach((v,p)=>out.set(v,p*D));out.set(g.gT,u*D);return out};
    const g0=flat(rel.gradFn(V,T,soft0)),J=hardEq.map(r=>flat(rel.gradFn(V,T,O=>O[r.i])));
    let lam=[];if(J.length){const A=J.map(a=>J.map(b=>vdot(a,b)));for(let j=0;j<A.length;j++)A[j][j]+=1e-12;lam=solveSmall(A,J.map(a=>-vdot(a,g0)))||J.map(()=>0)}
    merit=O=>{let f=soft0(O);hardEq.forEach((r,j)=>{f+=lam[j]*O[r.i]+mu*O[r.i]*O[r.i]});for(const r of hardV)f+=mu*O[r.i];return f};
  }
  const g=rel.gradFn(V,T,merit),gh=active?rel.grad(V,T,0,false):g,gn=Math.sqrt(gh.gV.reduce((s,v)=>s+vdot(v,v),0)+vdot(gh.gT,gh.gT));
  const Q=orthoBasis([...B.map(b=>b.v),...V]),q=Q.length;
  // A: curvature in the directions outside the span
  const val=s=>s.t==='pf'?vdot(V[s.p],B[s.k].v):vdot(V[s.p],V[s.q]);
  const A=Array.from({length:u},()=>new Float64Array(u));
  slots.forEach((s,i)=>{const d=g.dS[i],v=val(s);if(s.t==='pf')A[s.p][s.p]-=d*v;else{A[s.p][s.p]-=d*v;A[s.q][s.q]-=d*v;A[s.p][s.q]+=d;A[s.q][s.p]+=d}});
  // H: second differences in the directions inside the span
  const E=[];V.forEach((v,p)=>{for(const e of orthoBasis(Q.map(qv=>{const w=Float64Array.from(qv),d=vdot(w,v);for(let j=0;j<D;j++)w[j]-=d*v[j];return w})))E.push([p,e])});
  for(let j=0;j<n;j++)E.push([-1,j]);
  const dV=E.length;if(dV>90)return{total,approx:true,dim:null};
  const at=xi=>{const V2=V.map(v=>Float64Array.from(v)),T2=Float64Array.from(T);
    xi.forEach((c,i)=>{if(!c)return;const [p,e]=E[i];if(p<0)T2[e]+=c;else{const w=V2[p];for(let j=0;j<D;j++)w[j]+=c*e[j]}});
    for(const w of V2){const l=Math.sqrt(vdot(w,w));for(let j=0;j<D;j++)w[j]/=l}return rel.FzFn(V2,T2,merit)};
  const h=1e-4,f0=at(new Float64Array(dV)),H=Array.from({length:dV},()=>new Float64Array(dV));
  for(let i=0;i<dV;i++){if(i%6===5){await tick();if(!alive())return null}const xi=new Float64Array(dV);xi[i]=h;const a=at(xi);xi[i]=-h;const b=at(xi);H[i][i]=(a-2*f0+b)/(h*h);
    for(let j=i+1;j<dV;j++){const z=new Float64Array(dV);z[i]=h;z[j]=h;const pp=at(z);z[j]=-h;const pm=at(z);z[i]=-h;const mm=at(z);z[j]=h;const mp=at(z);H[i][j]=H[j][i]=(pp-pm-mp+mm)/(4*h*h)}}
  const eH=dV?eigSym(H):[],eA=u?eigSym(A):[];
  // Hard conditions add enormous curvature across themselves; those eigenvalues are clearly not zero, and the zero
  // test is scaled by the rest.
  const wc=P.hasObj?rho:1,cut=1e3*Math.max(1,wc)*Math.max(1,...P.R.filter(r=>!r.hard&&r.w).map(r=>r.w));
  const rest=[...eH,...eA].map(Math.abs).filter(x=>x<cut);
  const scale=Math.max(1,...rest),tol=1e-5*scale;
  const nH=eH.filter(x=>Math.abs(x)<tol).length,nA=eA.filter(x=>Math.abs(x)<tol).length,neg=!active&&[...eH,...eA].some(x=>x<-tol);
  return{total,dim:nH+(D-q)*nA,inSpan:nH,outside:(D-q)*nA,q,approx:(!active&&gn>1e-3)||neg,gn}; // at an active inequality the penalty's kink makes the gradient test meaningless
}
function sRender(){
  const {P,relaxed,found,dim}=sLast,U=P.ctx.U,K=found.length,one=+$('k').value===1;
  const nm=u=>`<span class="mtok var">${esc(u.name)}</span>`;
  let h='';
  // dimension
  const exact=relaxed.E<1e-8,noObj=!P.hasObj;
  if(dim.unbounded)h+=`<div class="dimnote warn"><b>No best point.</b> The objective keeps improving as the numbers grow without bound, so there is nothing to report. Add a condition that limits them, such as <code>a + b = 1</code>.</div>`;
  else if(dim.total){
    const lead=noObj?(exact?'The system can be satisfied exactly (by points that needn’t be words).':'No point satisfies every condition at once; the best compromise is shown.'):'';
    if(dim.dim===null)h+=`<div class="dimnote">${lead} The system is too large to measure its solution set.</div>`;
    else if(dim.dim===0)h+=`<div class="dimnote ok">${lead} <b>Pinned down:</b> near the best point there is no direction to move without making things worse, so the solutions are isolated points.${dim.approx?' (Measured approximately: the search may not have fully settled.)':''}</div>`;
    else{
      const why=dim.outside?` Of those, ${dim.outside.toLocaleString()} come from directions at right angles to every word in the system: a word unknown only meets the system through its similarity to those few words, so it can move freely in all the other directions.`:'';
      h+=`<div class="dimnote warn">${lead} <b>Not pinned down:</b> the best points form a ${dim.dim.toLocaleString()}-dimensional family, out of ${dim.total.toLocaleString()} dimensions for the unknowns.${why} ${P.nw?'The words below are the vocabulary entries closest to that family, and many others nearly tie. ':''}${P.nw?'Add a condition or an objective to narrow it down.':'The numbers shown are one point of the family'+(P.cmp==='cos'&&P.R.some(r=>r.kind==='veq')?': among the directions that fit equally well, the one where the two sides also match in length.':'.')}${dim.approx?' (Measured approximately: the search may not have fully settled.)':''}</div>`;
    }
  }
  if(found.length&&found[0].viol>1e-12&&!dim.unbounded)h+=`<div class="dimnote warn" style="margin-top:8px"><b>The hard conditions can't all hold</b>${P.nw?' for any word in the vocabulary':' at once'}; shown is the answer that comes closest.</div>`;
  // the free point
  if(P.nw&&!dim.unbounded){
    const ex=$('sskip').checked?P.ctx.usedIdx:new Set();
    h+=`<div class="lab" style="margin-top:12px">Best point without the vocabulary restriction</div><div class="relax">`+
      P.ctx.words.map((u,p)=>{const r=results(Float32Array.from(relaxed.V[p]),3,ex,SP.kind==='word'&&!$('srare').checked?SP.common:SP.N);return `<div>${nm(u)} is nearest ${r.map(x=>`<span class="mtok${SP.kind==='sense'?' s':''}" title="${esc(SP.kind==='sense'?SP.gloss(x.lead):'')}">${esc(x.w)}</span> <small>${x.s.toFixed(2)}</small>`).join(' ')}</div>`}).join('')+
      (P.nn?`<div>${P.ctx.nums.map(u=>`${nm(u)} = ${fmtN(relaxed.T[u.j])}`).join(' · ')}</div>`:'')+
      `<div class="note">${noObj?`Error ${fmtE(relaxed.E)}`:`Objective ${fmtN(relaxed.obj)} · error ${fmtE(relaxed.E)}`}</div></div>`;
  }
  // results
  if(found.length&&!dim.unbounded){
    const objR=P.R.find(r=>r.kind==='obj');
    h+=`<div class="lab" style="margin-top:14px">${P.nw?'Best answers from the vocabulary':'Solution'}</div><div class="scroll"><table class="stab"><thead><tr>${one||!P.nw?'':'<th>#</th>'}${U.map(u=>`<th>${nm(u)}</th>`).join('')}${objR?'<th>Objective</th>':''}<th title="The square root of the summed squared errors of the conditions; 0 means every condition holds exactly">Error</th></tr></thead><tbody>`+
      found.map((r,k)=>`<tr${k===0?' class="on"':''}>${one||!P.nw?'':`<td>${k+1}</td>`}${U.map(u=>`<td>${u.kind==='word'?sChip(r.tuple[P.ctx.words.findIndex(w=>w.name===u.name)]):fmtN(r.T[P.ctx.nums.findIndex(w=>w.name===u.name)])}</td>`).join('')}${objR?`<td>${fmtN(r.O[objR.i])}</td>`:''}<td>${fmtE(r.E)}</td></tr>`).join('')+'</tbody></table></div>';
    // each row at the top answer
    const top=found[0];
    h+=`<div class="lab" style="margin-top:14px">Each row at the ${P.nw?'top answer':'solution'}</div><div class="scroll"><table class="stab rows"><tbody>`+
      P.R.map(r=>{const txt=miniBubbles(SROWS[r.row]?SROWS[r.row].f.value:'',fieldType(),sVarSet()),O=top.O;
        let v;
        if(r.kind==='obj')v=`${r.sign>0?'maximize':'minimize'}: ${fmtN(O[r.i])}`;
        else if(r.kind==='veq')v=`cosine between the sides ${O[r.i+1].toFixed(3)}${P.cmp==='dist'?` · distance ${Math.sqrt(O[r.i]).toFixed(3)}`:''}`;
        else{const ok=r.kind==='eq'?Math.abs(O[r.i])<5e-4:r.kind==='le'?O[r.i]<=1e-6:O[r.i]>=-1e-6;v=`${fmtN(O[r.i+1])} ${r.kind==='eq'?(ok?'=':'≠'):r.kind==='le'?(ok?'≤':'>'):(ok?'≥':'<')} ${fmtN(O[r.i+2])}`}
        const tag=r.kind==='obj'?'':r.hard?' <span class="rtag">hard</span>':$('sweights').checked?` <span class="rtag">weight ${r.w}</span>`:'';
        return `<tr><td>${txt}${tag}</td><td>${v}</td></tr>`}).join('')+'</tbody></table></div>';
  }
  $('sout').innerHTML=h;
}

// ---------- controls ----------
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
