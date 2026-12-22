// The Groups tab.
// Split the words into groups of the chosen sizes so that every group is tight. A group's p-center is always a weighted
// mix of its own members (moving outside their convex hull only moves away from all of them), so it is found from the
// table of dot products between the words alone: with weights α, ‖xᵢ − c‖² = Gᵢᵢ − 2(Gα)ᵢ + αᵀGα.
// The total to minimize is Σ dᵢᵖ over every word (p = ∞: the largest group radius, ties broken by the sum of radii).
// In sense mode each word may pick any of its sense groups, separately for each candidate group, and with the prior on a
// sense adds 2λ·ln(1/P) to its squared distance (the same λ·ln(1/P) in cosine units as Bridge).
let FG,gDiv=new Set(),gN=0,gCustom=false,gLast=null;
const GPAL=['var(--g0)','var(--g1)','var(--g2)','var(--g3)','var(--g4)','var(--g5)'];
const G_MAX={word:20,sense:16},G_SUBSETS=200000,G_BUDGET=6e6;
function gWords(){
  const segs=FG.segments(),out=[];
  for(const g of segs)if(g.k==='word'&&!out.includes(g.w))out.push(g.w);
  return{words:out,bad:strayWords(segs)};
}
function gSizes(){const d=[...gDiv].filter(x=>x>0&&x<gN).sort((a,b)=>a-b),out=[];let prev=0;for(const x of [...d,gN]){out.push(x-prev);prev=x}return gN?out:[]}
function gDefault(n){gDiv=new Set();if(n>=8&&n%4===0)for(let x=4;x<n;x+=4)gDiv.add(x);else if(n>=3)gDiv.add(n-1);else if(n===2)gDiv.add(1)}
function gSetN(n){if(n===gN)return;gN=n;if(!n)gCustom=false;if(!gCustom)gDefault(n);else{for(const x of [...gDiv])if(x>=n)gDiv.delete(x);if(!gDiv.size)gDefault(n)}gDrawLine()}
function gCount(sz){ // number of ways to split gN words into unlabeled groups of these sizes
  const f=k=>{let r=1n;for(let i=2n;i<=BigInt(k);i++)r*=i;return r};let den=1n;const mult=new Map();
  for(const s of sz){den*=f(s);mult.set(s,(mult.get(s)||0)+1)}for(const m of mult.values())den*=f(m);return f(gN)/den;
}
function gDrawLine(){
  const el=$('gnl');
  if(!gN){el.innerHTML='<span class="empty">Add words to choose how to split them.</span>';$('gsz').textContent='';$('gpre').innerHTML='';return}
  let html='',seg=0;
  for(let i=0;i<gN;i++){
    if(i>0){const on=gDiv.has(i);if(on)seg++;html+=`<button type="button" class="gap${on?' on':''}" data-g="${i}" aria-pressed="${on}" aria-label="Divider after word ${i}"></button>`}
    html+=`<span class="cell" style="--c:${GPAL[seg%GPAL.length]}"></span>`;
  }
  el.innerHTML=html;
  const sz=gSizes();
  const nw=PLAIN?`${gN} word${gN===1?'':'s'}`:`${gN} word${gN===1?'':'s'}, one square each (add or remove words in the box to change this)`;
  $('gsz').innerHTML=sz.length<2?`${nw}. One group so far: click between two squares to add a divider.`
    :`${nw}: <b>${sz.join(' + ')}</b>, ${gCount(sz).toLocaleString()} possible splits. Click between squares to add or remove a divider; drag one to move it.`;
  const pre=[];if(gN>=3)pre.push(['Odd one out',[gN-1]]);
  for(let k=2;k<=gN/2;k++)if(gN%k===0){const d=[];for(let x=k;x<gN;x+=k)d.push(x);pre.push([k===2?'Pairs':`Groups of ${k}`,d])}
  $('gpre').innerHTML=pre.map(([t,d])=>`<button type="button" class="chip" data-d="${d.join(',')}">${t}</button>`).join('');
}
function gOptions(words){
  const sense=SP.kind==='sense',ctr=!sense&&$('gctr').checked,lam=sense?PR_OF(+$('gprior').value):0,st=ctr?centerStats():null;
  const opts=[],own=[];
  words.forEach((w,wi)=>{const list=[];
    if(sense)for(const g of groupsFor(w)){list.push(opts.length);opts.push({wi,ids:g.ids,lead:g.lead,v:meanVec(g.ids),pen:lam?2*lam*Math.log(1/Math.max(g.p,1e-4)):0})}
    else{const i=SP.index(w);let v=row(i);if(ctr){v=v.map((x,j)=>x-st.mu[j]);const l=norm(v);v=v.map(x=>x/l)}list.push(opts.length);opts.push({wi,ids:[i],lead:i,v,pen:0})}
    own.push(list)});
  const S=opts.length,G=new Float64Array(S*S);
  for(let a=0;a<S;a++)for(let b=a;b<S;b++){const x=opts[a].v,y=opts[b].v;let s=0;for(let j=0;j<x.length;j++)s+=x[j]*y[j];G[a*S+b]=G[b*S+a]=s}
  return{opts,own,G,S,ctr,lam};
}
// p-center of the chosen options ch (weights α, summing to 1). Returns {a, d2, f} with d2ᵢ = ‖xᵢ − c‖² + penᵢ and
// f = Σ d2ᵢ^(p/2) (p = ∞: max d2ᵢ).
function gCenter(ch,p,O){
  const {G,S,opts}=O,k=ch.length,a=new Float64Array(k).fill(1/k),d2=new Float64Array(k),Ga=new Float64Array(k);
  const pen=ch.map(o=>opts[o].pen);
  const eval_=(al,out)=>{let aGa=0;for(let i=0;i<k;i++){let s=0;for(let j=0;j<k;j++)s+=G[ch[i]*S+ch[j]]*al[j];Ga[i]=s;aGa+=al[i]*s}
    for(let i=0;i<k;i++)out[i]=Math.max(0,G[ch[i]*S+ch[i]]-2*Ga[i]+aGa)+pen[i];return aGa};
  const F=v=>{if(p===Infinity){let m=0;for(const x of v)m=Math.max(m,x);return m}let s=0;for(const x of v)s+=x**(p/2);return s};
  eval_(a,d2);
  if(k===1||p===2)return{a,d2,f:F(d2)};
  if(p===Infinity){ // Frank-Wolfe with away steps on the dual: maximize Σ αᵢ(Gᵢᵢ + penᵢ) − αᵀGα over the simplex
    for(let it=0;it<400;it++){
      const aGa=eval_(a,d2);let ag=0,j=0,q=-1;for(let i=0;i<k;i++){ag+=a[i]*d2[i];if(d2[i]>d2[j])j=i;if(a[i]>1e-12&&(q<0||d2[i]<d2[q]))q=i}
      const fw=d2[j]-ag,aw=ag-d2[q];if(Math.max(fw,aw)<1e-10)break;
      const uu=i=>Math.max(1e-12,G[ch[i]*S+ch[i]]-2*Ga[i]+aGa); // ‖xᵢ − c‖²
      if(fw>=aw){const t=Math.min(1,fw/(2*uu(j)));for(let i=0;i<k;i++)a[i]*=1-t;a[j]+=t}
      else{const tmax=a[q]/(1-a[q]+1e-15),t=Math.min(tmax,aw/(2*uu(q)));for(let i=0;i<k;i++)a[i]*=1+t;a[q]-=t;if(a[q]<1e-12)a[q]=0}
    }
    eval_(a,d2);return{a,d2,f:F(d2)};
  }
  // IRLS (Weiszfeld-type) with backtracking, as in center()
  let fx=F(d2);const y=new Float64Array(k),z=new Float64Array(k),dz=new Float64Array(k);
  for(let it=0;it<300;it++){
    let tw=0;for(let i=0;i<k;i++){y[i]=Math.max(d2[i],1e-14)**((p-2)/2);tw+=y[i]}for(let i=0;i<k;i++)y[i]/=tw;
    let step=1,fz;
    for(;;){for(let i=0;i<k;i++)z[i]=a[i]+step*(y[i]-a[i]);eval_(z,dz);fz=F(dz);if(fz<=fx||step<1e-4)break;step/=2}
    const done=fx-fz<=1e-11*fx;if(fz<=fx){a.set(z);d2.set(dz);fx=fz}if(done||fz>fx)break;
  }
  return{a,d2,f:fx};
}
// the best choice of senses for one group of words (indices into words), then its p-center
function gGroup(mem,p,O){
  const {own,G,S,opts}=O,k=mem.length,lists=mem.map(w=>own[w]);
  let ch=lists.map(l=>l[0]);
  if(k===1){ch=[lists[0].reduce((b,o)=>opts[o].pen<opts[b].pen?o:b)]}
  else if(lists.some(l=>l.length>1)){
    // p = 2 first: maximize (1/k) Σᵢⱼ Gᵢⱼ − Σ penᵢ
    const val=c=>{let s=0;for(let i=0;i<k;i++){for(let j=0;j<k;j++)s+=G[c[i]*S+c[j]];}s/=k;for(const o of c)s-=opts[o].pen;return s};
    let prod=1;for(const l of lists)prod*=l.length;
    let best=null,bv=-1e9;
    if(prod<=1024){const c=lists.map(l=>l[0]),idx=new Array(k).fill(0);
      for(;;){const v=val(c);if(v>bv){bv=v;best=c.slice()}
        let t=0;while(t<k){idx[t]++;if(idx[t]<lists[t].length){c[t]=lists[t][idx[t]];break}idx[t]=0;c[t]=lists[t][0];t++}if(t===k)break}}
    else{ // coordinate ascent from every sense of every word
      for(let t=0;t<k;t++)for(const o0 of lists[t]){
        const c=new Array(k).fill(-1);c[t]=o0;
        for(let sweep=0;sweep<6;sweep++){let moved=false;
          for(let u=0;u<k;u++){if(sweep===0&&u===t)continue;let bo=c[u],bs=-1e9;
            for(const x of lists[u]){let s=0;for(let j=0;j<k;j++)if(j!==u&&c[j]>=0)s+=G[x*S+c[j]];s=2*s/k-opts[x].pen;if(s>bs){bs=s;bo=x}}
            if(bo!==c[u]){c[u]=bo;moved=true}}
          if(!moved)break}
        const v=val(c);if(v>bv){bv=v;best=c.slice()}}
    }
    ch=best;
    if(p!==2)for(let round=0;round<4;round++){ // alternate: each word takes its sense nearest the current center
      const {a}=gCenter(ch,p,O);let moved=false;const nc=ch.slice();
      for(let u=0;u<k;u++){let bo=ch[u],bs=Infinity;for(const x of lists[u]){let s=0;for(let j=0;j<k;j++)s+=a[j]*G[x*S+ch[j]];s=opts[x].pen-2*s;if(s<bs-1e-12){bs=s;bo=x}}if(bo!==ch[u]){nc[u]=bo;moved=true}}
      if(!moved)break;const f0=gCenter(ch,p,O).f,f1=gCenter(nc,p,O).f;if(f1<f0)ch=nc;else break}
  }
  const c=gCenter(ch,p,O);return{ch,a:c.a,d2:c.d2,f:c.f};
}
function gCombos(n,s,fn){const c=[];const rec=(st)=>{if(c.length===s){fn(c);return}for(let i=st;i<=n-(s-c.length);i++){c.push(i);rec(i+1);c.pop()}};rec(0)}
const choose=(n,k)=>{let r=1;for(let i=1;i<=k;i++)r=r*(n-k+i)/i;return Math.round(r)};
function runGroups(){const m=$('m5');m.className='msg';m.textContent='Computing…';clearTimeout(runGroups.t);runGroups.t=setTimeout(runGroupsNow,20)}
function runGroupsNow(){
  const pinf=$('ginf').checked,p=pinf?Infinity:P_OF(+$('gp').value);
  $('gpv').textContent=pinf?'∞':p;$('gp').disabled=pinf;$('gprv').textContent=PR_OF(+$('gprior').value)?'λ = '+PR_OF(+$('gprior').value):'off';
  const m=$('m5');m.className='msg';m.textContent='';gLast=null;
  const {words,bad}=gWords();gSetN(words.length);
  const clear=()=>{$('r5').innerHTML='';$('gsvg').innerHTML='';$('gcap').textContent=''};
  if(bad.length){m.className='msg err';m.textContent=strayError(bad,'word');clear();return}
  const n=words.length,sz=gSizes();
  if(n<3){clear();m.textContent='Enter at least three words.';return}
  if(n>G_MAX[SP.kind]){clear();m.className='msg err';m.textContent=`Up to ${G_MAX[SP.kind]} words in ${SP.kind==='sense'?'Word senses':'Words'} mode.`;return}
  if(sz.length<2){clear();m.textContent='Add a divider to the group sizes to split the words.';return}
  const sizes=[...new Set(sz)],nsub=sizes.reduce((s,k)=>s+choose(n,k),0);
  if(nsub>G_SUBSETS){clear();m.className='msg err';m.textContent=`That would mean scoring ${nsub.toLocaleString()} possible groups; try smaller groups or fewer words.`;return}
  const t0=performance.now(),O=gOptions(words);
  // score every possible group once
  const GR=[];for(const s of sizes)gCombos(n,s,c=>{let mask=0;for(const i of c)mask|=1<<i;GR.push({mask,mem:c.slice(),s,...gGroup(c,p,O)})});
  const inf=p===Infinity,cost=g=>inf?Math.sqrt(g.f):g.f;for(const g of GR)g.c=cost(g);
  const byMin=Array.from({length:n},()=>[]),lb=new Float64Array(n).fill(Infinity);
  for(const g of GR){byMin[g.mem[0]].push(g);for(const i of g.mem)lb[i]=Math.min(lb[i],inf?g.c:g.c/g.s)}
  for(const l of byMin)l.sort((a,b)=>a.c-b.c);
  // exact search for the K best splits
  const K=+$('k').value,need=new Map();for(const s of sz)need.set(s,(need.get(s)||0)+1);
  const best=[];let nodes=0,stopped=false;const part=[];
  const thr=()=>best.length<K?[Infinity,Infinity]:best[best.length-1].sc;
  const worse=(a,b)=>a[0]>b[0]+1e-12||(Math.abs(a[0]-b[0])<=1e-12&&a[1]>=b[1]-1e-12); // a no better than b
  const rec=(rem,acc,sum,lbr)=>{
    if(++nodes>G_BUDGET){stopped=true;return}
    if(!rem){const sc=[acc,sum];if(best.length<K||!worse(sc,thr())){best.push({sc,groups:part.slice()});best.sort((x,y)=>x.sc[0]-y.sc[0]||x.sc[1]-y.sc[1]);if(best.length>K)best.pop()}return}
    const i=31-Math.clz32(rem&-rem);
    for(const g of byMin[i]){
      if(stopped)return;
      if(!need.get(g.s)||(g.mask&~rem))continue;
      let lbm=0;for(const j of g.mem)lbm=inf?lbm:lbm+lb[j];
      let restLb=0;if(inf){for(let r=rem&~g.mask;r;r&=r-1){const j=31-Math.clz32(r&-r);restLb=Math.max(restLb,lb[j])}}
      const nacc=inf?Math.max(acc,g.c):acc+g.c,bound=inf?Math.max(nacc,restLb):nacc+lbr-lbm,t=thr();
      if(best.length>=K){ // the list is sorted by g.c, so once g.c alone can't win, nothing later can
        if(inf?g.c>t[0]+1e-12:acc+g.c>=t[0]-1e-12)break;
        if(inf?bound>t[0]+1e-12:bound>=t[0]-1e-12)continue}
      need.set(g.s,need.get(g.s)-1);part.push(g);rec(rem&~g.mask,nacc,sum+g.c,lbr-lbm);part.pop();need.set(g.s,need.get(g.s)+1);
    }
  };
  let lball=0;for(let i=0;i<n;i++)lball+=lb[i];
  rec((1<<n)-1,0,0,lball);
  const ms=Math.round(performance.now()-t0);
  if(!best.length){clear();m.className='msg err';m.textContent='No split found.';return}
  gLast={words,O,p,best,sz,GR};
  gRender();
  m.textContent=`Scored ${GR.length.toLocaleString()} possible groups and visited ${nodes.toLocaleString()} steps of the search (of ${gCount(sz).toLocaleString()} possible splits) in ${ms} ms.`+(stopped?' The search hit its step limit, so these are the best splits found, not guaranteed best.':'');
  const lab=++gLabels.run;setTimeout(()=>gLabels(lab),30);
}
const gFit=d2=>1-d2/2; // cosine-like scale, as in Bridge: 1 − d²/2
function gOrder(groups,sz){ // match groups to the number line's segments (same sizes), tightest first within a size
  const left=groups.slice().sort((a,b)=>gGroupD2(a)-gGroupD2(b)),out=[];
  for(const s of sz){const k=left.findIndex(g=>g.s===s);out.push(left.splice(k,1)[0])}return out;
}
function gGroupD2(g){const p=gLast.p;if(p===Infinity)return g.f;let s=0;for(const x of g.d2)s+=x**(p/2);return (s/g.s)**(2/p)} // power-mean d²
function gChip(wi,o,O,cls){
  const w=gLast.words[wi],op=O.opts[o];
  if(SP.kind!=='sense')return `<span class="mtok${cls}">${esc(w)}</span>`;
  const nums=senseNums(w,op.ids);return `<span class="mtok s${cls}" title="${esc(senseTitle(w,op.ids))}">${esc(w.replace(/_/g,' '))}${nums?`<small>${nums}</small>`:''}</span>`;
}
function gRender(){
  const {best,O,p,sz,words}=gLast,n=words.length,one=best.length===1;
  const top=gOrder(best[0].groups,sz),key=g=>g.mask+'|'+g.ch.join();
  const topKeys=new Set(top.map(key)),home=new Map();top.forEach(g=>g.mem.forEach(i=>home.set(i,g.mask)));
  const total=b=>{if(p===Infinity)return b.sc[0]**2;let s=0,m=0;for(const g of b.groups)if(g.s>1){s+=g.f;m+=g.s}return (s/Math.max(m,1))**(2/p)};
  $('r5').classList.toggle('one',one);
  $('r5').innerHTML=`<li class="hd"><span class="n">#</span><span>Split</span><span></span><span class="s" title="The power-mean distance of every word to its group's center${p===Infinity?' (p = ∞: the largest group radius)':''}, on a cosine-like scale, 1 − d²/2. Higher is tighter.">Fit</span></li>`+
    best.map((b,r)=>{const gs=r?gOrder(b.groups,sz):top,fit=gFit(total(b));
      const rows=gs.map((g,k)=>{const same=r&&topKeys.has(key(g)),lone=g.s===1;
        const cnt=new Map();for(const i of g.mem)cnt.set(home.get(i),(cnt.get(home.get(i))||0)+1);
        const from=[...cnt].sort((a,b)=>b[1]-a[1])[0][0],tie=[...cnt.values()].filter(v=>v===cnt.get(from)).length>1;
        const chips=g.mem.map((i,t)=>gChip(i,g.ch[t],O,r&&!same&&!tie&&home.get(i)!==from?' mv':'')).join('');
        return `<div class="grow${same?' same':''}" style="--c:${GPAL[k%GPAL.length]}"><div class="gline"><span>${chips}</span><span class="gf" title="${lone?'':'How tight this group is, on the same scale'}">${lone?'alone':gFit(gGroupD2(g)).toFixed(3)}</span></div>${!r&&!lone?`<span class="gl" data-m="${g.mask}">Near its center: …</span>`:''}</div>`}).join('');
      return `<li><span class="n">${r+1}</span><div>${rows}</div><span class="b"><i style="width:${Math.max(0,fit)*100}%"></i></span><span class="s">${fit.toFixed(3)}</span></li>`}).join('');
  gHeat(top);
}
// what each group of the best split has in common: the nearest entries to its center
gLabels.run=0;
async function gLabels(run){
  if(!gLast)return;const {O,words}=gLast,sense=SP.kind==='sense',st=O.ctr?centerStats():null;
  for(const el of document.querySelectorAll('#r5 .gl[data-m]')){
    const g=gLast.best[0].groups.find(x=>x.mask===+el.dataset.m);if(!g)continue;
    const c=new Float32Array(SP.D);g.ch.forEach((o,t)=>{const v=O.opts[o].v;for(let j=0;j<SP.D;j++)c[j]+=g.a[t]*v[j]});
    const mw=g.mem.map(i=>words[i]),skipW=w=>mw.some(x=>w===x||w===x+'s'||w===x+'es'||x===w+'s');
    let res;
    if(sense){
      const ex=new Set();for(const t of g.ch)for(const i of O.opts[t].ids)ex.add(i);
      const pc=new Map();for(const t of g.ch){const k=posClass(O.opts[t].lead);pc.set(k,(pc.get(k)||0)+1)}const want=[...pc].sort((a,b)=>b[1]-a[1])[0][0];
      const raw=topk(c,80,ex),seen=new Set();res=[];
      for(const r of raw){const l=SP.lemmas(r.i);if(posClass(r.i)!==want)continue;if(l.some(skipW)||seen.has(l[0]))continue;seen.add(l[0]);res.push(`<b title="${esc(SP.gloss(r.i))}">${esc(SP.label(r.i))}</b> (${esc(short(SP.gloss(groupOf(r.i).g.lead),50))})`);if(res.length>=2)break}
    }else{
      const cn=norm(c),mc=st?st.mu.reduce((s,x,j)=>s+x*c[j],0):0,out=[],lim=SP.common;let floor=-2;
      for(let r=0;r<lim;r++){
        if(st&&st.dm[r]>0.5*st.sqmm)continue;
        let s=dotRow(r,c);if(st)s=(s-mc)/st.nc[r];s/=cn;
        if(out.length<12||s>floor){out.push([r,s]);out.sort((a,b)=>b[1]-a[1]);if(out.length>12)out.pop();floor=out[out.length-1][1]}}
      res=out.filter(([r])=>!skipW(SP.label(r))).slice(0,3).map(([r])=>`<b>${esc(SP.label(r))}</b>`);
    }
    if(run!==gLabels.run)return;el.innerHTML='Near its center: '+res.join(', ');await tick();if(run!==gLabels.run)return;
  }
}
function gHeat(groups){
  const {O,words}=gLast,order=[],bounds=[];let at=0;
  groups.forEach((g,k)=>{g.mem.forEach((i,t)=>order.push({i,o:g.ch[t],k}));bounds.push([at,at+g.s,k]);at+=g.s});
  const n=order.length,lab=o=>{const w=words[o.i];return SP.kind==='sense'?itemLabel(w,O.opts[o.o].ids):w};
  const L=Math.min(120,10+7*Math.max(...order.map(o=>lab(o).length))),cell=Math.max(14,Math.min(34,Math.floor(440/n))),W=L+n*cell+Math.round(L*0.55),H=L+n*cell+6;
  let mx=0;const C=order.map(a=>order.map(b=>{const v=O.G[a.o*O.S+b.o];if(a!==b)mx=Math.max(mx,Math.abs(v));return v}));mx=mx||1;
  let s=`<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">`;
  order.forEach((a,r)=>{const t=esc(short(lab(a),16));
    s+=`<text x="${L-6}" y="${L+r*cell+cell/2+4}" text-anchor="end" style="font-size:12px">${t}</text>`;
    s+=`<text transform="translate(${L+r*cell+cell/2+4},${L-6}) rotate(-60)" style="font-size:12px">${t}</text>`});
  order.forEach((a,r)=>order.forEach((b,c)=>{if(r===c){s+=`<rect x="${L+c*cell}" y="${L+r*cell}" width="${cell-1}" height="${cell-1}" fill="var(--soft)"/>`;return}
    const v=C[r][c],op=Math.min(1,Math.abs(v)/mx);
    s+=`<rect x="${L+c*cell}" y="${L+r*cell}" width="${cell-1}" height="${cell-1}" fill="${v>=0?'var(--acc)':'var(--word)'}" fill-opacity="${(0.08+0.92*op).toFixed(3)}"><title>${esc(lab(a))} · ${esc(lab(b))}: ${v.toFixed(2)}</title></rect>`}));
  for(const [a,b,k] of bounds)s+=`<rect x="${L+a*cell-1.5}" y="${L+a*cell-1.5}" width="${(b-a)*cell+2}" height="${(b-a)*cell+2}" fill="none" stroke="${GPAL[k%GPAL.length]}" stroke-width="3" rx="3"/>`;
  $('gsvg').setAttribute('viewBox',`0 0 ${W} ${H}`);$('gsvg').style.maxWidth=W+'px';$('gsvg').innerHTML=s.replace(/^<svg[^>]*>/,'');
  $('gcap').textContent=PLAIN?`Cosine between every pair${O.ctr?' (centered)':''}, in the order of the best split; outlined blocks are its groups${O.G.some(v=>v<0)?', pink is negative':''}.`:`Cosine between every pair of words${O.ctr?' (centered space)':''}${SP.kind==='sense'?', using the senses each word has in the best split':''}, in the order of the best split. Darker blue is more similar${O.G.some(v=>v<0)?', pink means negative':''}; the outlined blocks are its groups. Dark cells outside the blocks are links the split had to break, the red herrings.`;
}
const gExLabel=e=>{const w=e[1].split(' ');return `${e[0]} · ${w.slice(0,3).join(', ')}, …`};
function gSetEx(e){gCustom=true;gN=-1;FG.value=e[1];gN=e[1].split(' ').length;gDiv=new Set(e[2]);gDrawLine();runGroups()}

// ---------- controls ----------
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
