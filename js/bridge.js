// The Bridge tab.
const CTR={};
function centerStats(){
  if(CTR[SP.id])return CTR[SP.id];
  const S=SP,D=S.D,mu=new Float32Array(D),K=Math.min(20000,S.N);
  for(let r=0;r<K;r++){const o=r*D,f=S.INV[r]/K;for(let j=0;j<D;j++)mu[j]+=S.M[o+j]*f}
  let mm=0;for(let j=0;j<D;j++)mm+=mu[j]*mu[j];
  const dm=new Float32Array(S.N),nc=new Float32Array(S.N);
  for(let r=0;r<S.N;r++){const o=r*D;let s=0;for(let j=0;j<D;j++)s+=S.M[o+j]*mu[j];s*=S.INV[r];dm[r]=s;nc[r]=Math.sqrt(Math.max(1-2*s+mm,1e-12))}
  return CTR[SP.id]={mu,dm,nc,mm,sqmm:Math.sqrt(mm)};
}
const bCache=new Map();
function clueBest(ids,centered,bias){
  const key=SP.id+'|'+ids.join()+'|'+centered+'|'+(bias?bias.map(x=>x.toFixed(4)).join():'');if(bCache.has(key))return bCache.get(key);
  const N=SP.N,best=new Float32Array(N).fill(-2),arg=new Int32Array(N);
  const st=centered?centerStats():null,qs=ids.map(row);
  for(let r=0;r<N;r++){
    for(let q=0;q<ids.length;q++){let c=dotRow(r,qs[q]);
      if(st){const a=ids[q];c=(c-st.dm[r]-st.dm[a]+st.mm)/(st.nc[r]*st.nc[a])}
      if(bias)c+=bias[q];
      if(c>best[r]){best[r]=c;arg[r]=ids[q]}}
  }
  const out={best,arg};if(bCache.size>12)bCache.clear();bCache.set(key,out);return out;
}
const BP_OF=t=>+Math.pow(20,t/100).toPrecision(2);
// Bridge scores. Every score ranks a candidate by the average of u(c) over its cosines c with the clues, for an
// increasing u, and shows the cosine M whose u(M) is that average (so the score is on a cosine scale). Two families:
//  'beta'   (two poles): u'(c) = c^(-α) (1 - c)^β, i.e. risk aversion -u''/u' = α/c + β/(1 - c). α = 0 is the
//           power mean of distances with p = 2β + 2; β = 0 the power mean of cosines with exponent 1 - α; α or β = ∞
//           is the weakest link alone.
//  'anchor' (moving anchor): the power mean of |c - t| with exponent k, measured back from t, for an anchor
//           t = ½(1 - tan ψ) and k = 1 - (κ/2) tan ψ, i.e. risk aversion κ / (1 + (2c - 1) cot ψ). ψ = 45° is the
//           cosine family (t = 0), 135° the distance family (t = 1), 90° the soft minimum; κ is the aversion at c = ½.
const INF=Infinity;
const parseInf=v=>{v=String(v).trim().toLowerCase();if(/^(∞|inf|infinity)$/.test(v))return INF;const x=parseFloat(v);return Number.isFinite(x)?x:NaN};
const fmtV=v=>v===INF?'∞':String(+(+v).toFixed(Math.abs(v)<10?2:1));
const BK_OF=x=>x>=0.9999?INF:-1+3*x/(1-x),BK_INV=k=>k===INF?1:(k+1)/(k+4);   // strength slider ↔ κ (κ = 2 in the middle)
const SQ_G=v=>v===INF?1:(v+0.5)/(v+1.5),SQ_INV=g=>g>=0.995?INF:(1.5*g-0.5)/(1-g); // α, β ↔ square position
function betaU(a,b){ // u for the two-pole family, anchored at u(½) = 0; returns c ↦ u(c)
  const key=a+'|'+b;if(betaU.key===key)return betaU.f;
  let f;
  if(a===0)f=c=>{const e=b+1;return(0.5**e-(1-Math.min(c,1))**e)/e};               // closed form; any cosine
  else if(b===0)f=c=>{if(c<=0){if(a>=1)return-INF;c=0}const e=1-a;return e?(Math.min(c,1)**e-0.5**e)/e:Math.log(2*Math.min(c,1))};
  else{ // a table on a grid crowded toward 0 and 1, integrating the singular factor exactly within each cell
    const N=4096,G=new Float64Array(N+1),U=new Float64Array(N+1),ea=1-a,eb=b+1;
    for(let j=0;j<=N;j++)G[j]=(1-Math.cos(Math.PI*j/N))/2;
    const P0=(x,y)=>ea?(y**ea-x**ea)/ea:Math.log(y/x),P1=(x,y)=>((1-x)**eb-(1-y)**eb)/eb;
    const cell=(x,y)=>{const m=(x+y)/2;return m<0.5?(1-m)**b*P0(x,y):m**-a*P1(x,y)};
    const h=N/2;for(let j=h+1;j<=N;j++)U[j]=U[j-1]+cell(G[j-1],G[j]);for(let j=h-1;j>=0;j--)U[j]=U[j+1]===-INF?-INF:U[j+1]-cell(G[j],G[j+1]);
    f=c=>{if(c<=0){if(a>=1)return-INF;return U[0]}if(c>=1)return U[N];
      let j=Math.floor(Math.acos(1-2*c)/Math.PI*N);if(j>=N)j=N-1;if(j<0)j=0;while(j>0&&G[j]>c)j--;while(j<N-1&&G[j+1]<=c)j++;
      // always step away from c = ½: from the far end of a cell near 0, two huge numbers would cancel (or give ∞ - ∞)
      if(c<=G[j])return U[j];return j>=h?U[j]+cell(G[j],c):U[j+1]===-INF?-INF:U[j+1]-cell(c,G[j+1])};
  }
  betaU.key=key;betaU.f=f;return f;
}
function betaFit(O,mu){ // the cosine M with u(M) = mu
  if(mu===-INF)return 0;let lo=O.a===0?-1:0,hi=1;
  for(let i=0;i<60;i++){const m=(lo+hi)/2;if(O.U(m)<mu)lo=m;else hi=m}
  return(lo+hi)/2;
}
function anchorFit(v,n,O){
  const {psi,kap}=O;let mn=INF,mx=-INF,sum=0;for(let i=0;i<n;i++){mn=Math.min(mn,v[i]);mx=Math.max(mx,v[i]);sum+=v[i]}
  if(kap===INF)return mn;if(Math.abs(kap)<1e-12)return sum/n;
  if(Math.abs(Math.cos(psi))<1e-9){const m=kap>0?mn:mx;let s=0;for(let i=0;i<n;i++)s+=Math.exp(-kap*(v[i]-m));return m-Math.log(s/n)/kap} // soft min / max
  // tan 45° is 0.9999999999999999 in floating point: snap t and k so that exact settings stay exact (k = 0 is the
  // geometric mean, and a k of 1e-16 would divide by nearly zero)
  let tn=Math.tan(psi);if(Math.abs(Math.abs(tn)-1)<1e-12)tn=Math.sign(tn);
  let t=(1-tn)/2,k=1-kap*tn/2;if(Math.abs(k)<1e-12)k=0;if(Math.abs(t)<1e-12)t=0;
  const below=tn>0,L=new Float64Array(n);let zero=false;
  for(let i=0;i<n;i++){const x=below?v[i]-t:t-v[i];if(x<=0)zero=true;L[i]=x>0?Math.log(x):-INF}
  let M;
  if(zero&&k<=0)M=0;
  else if(k===0){let s=0;for(let i=0;i<n;i++)s+=L[i];M=Math.exp(s/n)}
  else{let m=-INF;for(let i=0;i<n;i++)m=Math.max(m,k*L[i]);let s=0;for(let i=0;i<n;i++)s+=Math.exp(k*L[i]-m);M=Math.exp((m+Math.log(s/n))/k)}
  return below?t+M:t-M;
}
function bOpts(){
  if($('bscore').value==='anchor'){const deg=Math.min(135,Math.max(45,+$('bpsi').value||135));return{fam:'anchor',deg,psi:deg*Math.PI/180,kap:BK_OF(+$('bk').value)}}
  let a=parseInf($('ba').value),b=parseInf($('bb').value);if(Number.isNaN(a))a=0;if(Number.isNaN(b))b=1;a=Math.max(a,-0.5);b=Math.max(b,-0.5);
  return{fam:'beta',a,b,U:a===INF||b===INF?null:betaU(a,b)};
}
function bScore(v,n,O){ // key: smaller is better; fit: on a cosine scale (null for two poles: computed for shown rows only)
  if(O.fam==='anchor'){const fit=anchorFit(v,n,O);return{key:-fit,fit}}
  if(!O.U){let m=INF;for(let i=0;i<n;i++)m=Math.min(m,v[i]);return{key:-m,fit:m}}
  let s=0;for(let i=0;i<n;i++)s+=O.U(v[i]);s/=n;return{key:s===-INF?INF:-s,fit:null};
}
const bFit=(O,sc,fit)=>fit!=null?fit:sc===INF?0:betaFit(O,-sc);
const SQ_W=280,SQ_X=36,SQ_Y=10,SQ_BOX=326; // the square's side, its corner, and the size of the drawing around it (as in index.html)
// The square of (α, β) and the arc of anchors, drawn from the inputs; marks are the scores the page used to offer.
const SQ_MARKS=[[0,0,'average'],[0,1,'p = 4'],[0,-0.5,'p = 1'],[1,0,'geometric'],[1.7,0,'−0.7'],[2,0,'harmonic'],[INF,INF,'weakest link']];
const ARC_PRE=[[45,'cosines (t = 0)'],[90,'soft minimum'],[135,'distances (t = 1)']];
const ARC_MARKS=[[45,'0'],[Math.atan(3)*180/Math.PI,'−1'],[90,'±∞'],[180-Math.atan(3)*180/Math.PI,'2'],[135,'1']];
function bDraw(){
  const O=bOpts();document.querySelectorAll('#tab-bridge .bfam').forEach(e=>e.hidden=e.dataset.fam!==O.fam);
  if(O.fam==='beta'){
    const W=SQ_W,H=SQ_W,X0=SQ_X,Y0=SQ_Y,map=$('bmapon').checked,sx=v=>X0+SQ_G(v)*W,sy=v=>Y0+(1-SQ_G(v))*H;
    let g=`<rect x="${X0}" y="${Y0}" width="${W}" height="${H}" fill="none" stroke="var(--line)"/>`;
    for(const v of [0,1,2,5]){g+=map?`<path d="M${sx(v)} ${Y0+H}v5M${X0} ${sy(v)}h-5" stroke="var(--edge)"/>`:`<line x1="${sx(v)}" x2="${sx(v)}" y1="${Y0}" y2="${Y0+H}" stroke="var(--line)" stroke-dasharray="2 3"/><line x1="${X0}" x2="${X0+W}" y1="${sy(v)}" y2="${sy(v)}" stroke="var(--line)" stroke-dasharray="2 3"/>`;
      g+=`<text x="${sx(v)}" y="${Y0+H+14}" text-anchor="middle" style="font-size:10px">${v}</text><text x="${X0-5}" y="${sy(v)+3}" text-anchor="end" style="font-size:10px">${v}</text>`}
    g+=`<text x="${X0+W}" y="${Y0+H+14}" text-anchor="middle" style="font-size:10px">∞</text><text x="${X0-5}" y="${Y0+4}" text-anchor="end" style="font-size:10px">∞</text>`;
    g+=`<text x="${X0+W/2}" y="${Y0+H+30}" text-anchor="middle" style="font-size:11px">α →</text><text x="10" y="${Y0+H/2}" text-anchor="middle" style="font-size:11px" transform="rotate(-90 10 ${Y0+H/2})">β →</text>`;
    for(const [a,b,lab] of SQ_MARKS){const x=sx(a),y=sy(b);g+=`<circle cx="${x}" cy="${y}" r="3.5" fill="var(--ink)" stroke="var(--well)" stroke-width="1.5"><title>${lab} (α = ${fmtV(a)}, β = ${fmtV(b)})</title></circle>`}
    g+=`<circle cx="${sx(O.a)}" cy="${sy(O.b)}" r="7" fill="var(--acc)" stroke="var(--card)" stroke-width="2"/>`;
    const near=SQ_MARKS.find(([a,b])=>a===O.a&&b===O.b);
    $('bpreB').innerHTML=SQ_MARKS.map(([a,b,lab],i)=>`<button type="button" data-i="${i}" aria-pressed="${a===O.a&&b===O.b}" title="α = ${fmtV(a)}, β = ${fmtV(b)}">${lab}</button>`).join('');
    $('bsq').innerHTML=g;$('bsq').setAttribute('aria-valuetext',`α ${fmtV(O.a)}, β ${fmtV(O.b)}${near?' ('+near[2]+')':''}`);
  }else{
    const cx=115,cy=112,R=78,P=(phi,r=R)=>[cx+r*Math.sin(phi*Math.PI/180),cy-r*Math.cos(phi*Math.PI/180)],PH=psi=>(psi-90)*150/45;
    const [x0,y0]=P(-150),[x1,y1]=P(150);
    let g=`<path d="M${x0} ${y0} A${R} ${R} 0 1 1 ${x1} ${y1}" fill="none" stroke="var(--line)" stroke-width="6" stroke-linecap="round"/>`;
    for(const [psi,lab] of ARC_MARKS){const ph=PH(psi),[a,b]=P(ph,R-9),[c,d]=P(ph,R+9),[tx,ty]=P(ph,R+21);g+=`<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="var(--mute)"/><text x="${tx}" y="${ty+4}" text-anchor="middle" style="font-size:11px">${lab}</text>`}
    const [hx,hy]=P(PH(O.deg));g+=`<circle cx="${hx}" cy="${hy}" r="8" fill="var(--acc)" stroke="var(--card)" stroke-width="2"/>`;
    const tn=Math.tan(O.psi),soft=Math.abs(O.deg-90)<1e-9,t=(1-tn)/2,k=1-(O.kap===INF?INF:O.kap)*tn/2;
    const name=O.deg===45?'cosines':O.deg===135?'distances':soft?'soft minimum':'';
    g+=`<text x="${cx}" y="${cy-4}" text-anchor="middle" style="font-size:12px;fill:var(--ink)">t = ${soft?'±∞':fmtV(+t.toFixed(3))}</text><text x="${cx}" y="${cy+13}" text-anchor="middle" style="font-size:11px">${name}</text>`;
    $('bpreA').innerHTML=ARC_PRE.map(([d,lab])=>`<button type="button" data-d="${d}" aria-pressed="${O.deg===d}">${lab}</button>`).join('');
    $('barc').innerHTML=g;$('barc').setAttribute('aria-valuetext',`anchor ${soft?'at infinity':fmtV(+t.toFixed(3))}`);
    $('bkv').textContent=fmtV(O.kap);
    $('barcinfo').innerHTML=O.kap===INF?'Weakest link only.':soft?`Soft minimum: −(1/κ) ln mean e<sup>−κc</sup>.`:`Power mean of |c − t|, exponent k = ${fmtV(+k.toFixed(3))}.`;
  }
}
function bSet(id,v){$(id).value=v;bDraw();cancelAnimationFrame(braf);braf=requestAnimationFrame(run3);linkSoon()}
// Old links (a power-mean or harmonic score) open at the same ranking in the new controls.
function bMigrate(q){
  const old=q.get('bscore');if(old!=='dist'&&old!=='hm')return;
  q.set('bscore','beta');
  if(old==='dist'){const p=q.get('binf')==='1'?INF:BP_OF(+(q.get('bp')??46));q.set('ba','0');q.set('bb',p===INF?'∞':String(+(p/2-1).toFixed(3)))}
  else{q.set('ba',String(+(1+ +(q.get('bq')??0.7)).toFixed(3)));q.set('bb','0')}
}
const bHead=(O,u=unitWord())=>head(u,'Fit (cosine scale)',O.fam==='anchor'?'The power mean of each cosine\'s distance from the anchor, measured back from the anchor onto the cosine scale. Higher is better.'
  :'The cosine M for which u(M) is the average of u over the clues, with u′(c) = c⁻ᵅ(1 − c)ᵝ. Higher is better.');
const posMatch=(i,f)=>!f||f.includes(SP.pos[i]);
function run3(){$('m3').className='msg';$('m3').textContent='Computing…';clearTimeout(run3.t);run3.t=setTimeout(run3now,20)}
function run3now(){
  const O=bOpts();bDraw();
  const m=$('m3');m.className='msg';m.textContent='';
  const segs=F2.segments(),bad=strayWords(segs);
  if(bad.length){m.className='msg err';m.textContent=strayError(bad,'word');$('r3').innerHTML='';bmClear();return}
  const sense=SP.kind==='sense',f=$('bpos').value,clues=[];
  for(const g of segs)if(g.k==='word'&&!clues.some(c=>c.w===g.w)){
    let ids=sense?SP.senses(g.w):[SP.index(g.w)];
    if(sense&&f){const k=ids.filter(i=>posMatch(i,f));if(k.length)ids=k}
    clues.push({w:g.w,ids});
  }
  if(clues.length<2){$('r3').innerHTML='';bmClear();m.textContent='Enter at least two clues.';return}
  if(sense)return senseBridge(clues,O,f,m);
  const centered=!sense&&$('bctr').checked;
  const cb=clues.map(c=>clueBest(c.ids,centered));
  const ex=new Set(),words=clues.map(c=>c.w);
  if(sense){
    const cmp=$('bcmp').checked;
    for(let r=0;r<SP.N;r++){if(!posMatch(r,f)){ex.add(r);continue}
      for(const l of SP.lemmas(r)){if(words.includes(l)||words.some(w=>l===w+'s'||l===w+'es')){ex.add(r);break}
        if(cmp&&l.split(/[_-]/).some(part=>words.includes(part))){ex.add(r);break}}}
  }else{for(const c of clues){ex.add(c.ids[0]);for(const suf of ['s','es']){const i=SP.index(c.w+suf);if(i!==undefined)ex.add(i)}}}
  const generic=!sense&&$('bcom').checked?centerStats():null,lim=sense||$('rare3').checked?SP.N:SP.common;
  const best=[];let ceil=Infinity;const K=+$('k').value,n=clues.length;
  const scan=(lo,hi,fn)=>{const v=new Float64Array(n);for(let r=lo;r<hi;r++){
    if(ex.has(r)||(generic&&generic.dm[r]>0.5*generic.sqmm))continue;
    for(let c=0;c<n;c++)v[c]=cb[c].best[r];fn(r,v)}};
  scan(0,lim,(r,v)=>{const {key:sc,fit}=bScore(v,n,O);
    if(best.length<K||sc<ceil){best.push([r,sc,fit]);best.sort((a,b)=>a[1]-b[1]);if(best.length>K)best.pop();ceil=best[best.length-1][1]}
  });
  bmSet({key:[SP.id,words.join(),K,centered,!!generic,lim].join('|'),space:SP.id,n,K,size:lim,scan,label:o=>SP.label(o)},best.map(b=>b[0]));
  $('r3').innerHTML=bHead(O)+best.map(([r,sc,fit],k)=>{const eq=bFit(O,sc,fit);
    const per=sense
      ?clues.map((c,ci)=>{const a=cb[ci].arg[r],no=SP.senses(c.w).indexOf(a)+1;return `<span class="win" title="${esc(SP.gloss(a))}">${esc(c.w.replace(/_/g,' '))} ${no} (${esc(short(SP.gloss(a),34))}) ${cb[ci].best[r].toFixed(2)}</span>`}).join(' ')
      :'Cosine with '+clues.map((c,ci)=>`${esc(c.w)} ${cb[ci].best[r].toFixed(2)}`).join(' · ');
    return `<li style="--h:${hueAt(r)};--i:${k}"><span class="n">${k+1}</span><span class="w">${esc(SP.label(r))}${senseTag(r)}</span><span class="b"><i style="width:${Math.max(0,eq)*100}%"></i></span><span class="s">${eq.toFixed(3)}</span><span class="per">${sense?esc(short(SP.gloss(r),110))+'<br>':''}${per}</span></li>`}).join('');
  m.textContent=sense?'Under each result: the sense of each clue that links to it best, and the cosine between them.'
    :`Under each word: its cosine with each clue${centered?', measured in the centered space':''}.`;
}

const PR_OF=t=>+(0.15*t/100).toFixed(3);
// Sense mode: candidates are words. For each clue, a candidate word may use any of its senses and the clue any of its
// senses; with the prior on, each sense pays lam*ln(1/P(sense | word)) in cosine units.
function senseBridge(clues,O,f,m){
  const cmp=$('bcmp').checked,lam=PR_OF(+$('bprior').value),n=clues.length,words=clues.map(c=>c.w);
  const cb=clues.map(c=>{const ws=SP.weights(c.w),all=SP.senses(c.w);return clueBest(c.ids,false,lam?c.ids.map(i=>lam*Math.log(ws[all.indexOf(i)]||1e-4)):null)});
  let best=[];let ceil=Infinity;const K=Math.max(40,4*+$('k').value);
  const clueSenses=new Set(words.flatMap(w=>SP.senses(w))); // a synonym in the very same sense as a clue isn't an answer
  const keys=SP.lemmaKeys,scan=(lo,hi,fn)=>{const pick=new Int32Array(n),v=new Float64Array(n);for(let o=lo;o<hi;o++){const L=keys[o];
    if(words.includes(L)||words.some(w=>L===w+'s'||L===w+'es'))continue;
    if(cmp&&L.split(/[_-]/).some(part=>words.includes(part)))continue;
    const ids=SP.senses(L),ws=SP.weights(L);let ok=true;
    for(let c=0;c<n&&ok;c++){let bv=-1e9,bi=-1;
      for(let k=0;k<ids.length;k++){const r=ids[k];if(!posMatch(r,f)||clueSenses.has(r))continue;const val=cb[c].best[r]+(lam?lam*Math.log(ws[k]):0);if(val>bv){bv=val;bi=r}}
      if(bi<0)ok=false;else{v[c]=bv;pick[c]=bi}}
    if(ok)fn(o,v,pick)}};
  scan(0,keys.length,(o,v,pick)=>{const {key:sc,fit}=bScore(v,n,O);
    if(best.length<K||sc<ceil){best.push([keys[o],sc,Array.from(pick),fit,o]);best.sort((a,b)=>a[1]-b[1]);if(best.length>K)best.pop();ceil=best[best.length-1][1]}
  });
  const same=new Set();best=best.filter(([,,pk])=>{const k=pk.join();if(same.has(k))return false;same.add(k);return true}).slice(0,+$('k').value); // e.g. "banks" is its own WordNet entry with bank's senses
  bmSet({key:[SP.id,words.join(),$('k').value,f,cmp,lam].join('|'),space:SP.id,n,K:+$('k').value,size:keys.length,scan,label:o=>keys[o].replace(/_/g,' ')},best.map(b=>b[4]));
  const lab=(w,i)=>itemLabel(w,groupIn(w,i).ids);
  $('r3').innerHTML=bHead(O,'Word')+best.map(([L,sc,pk,fit],k)=>{const eq=bFit(O,sc,fit);
    const used=[...new Set(pk)];
    const per=clues.map((c,ci)=>{const r=pk[ci],a=cb[ci].arg[r],cs=dotRow(r,row(a)),g=groupIn(c.w,a);
      return `<span class="line">“${esc(c.w.replace(/_/g,' '))}” as <b>${esc(lab(c.w,a))}</b>, ${esc(short(SP.gloss(g.lead),48))} <span class="pp">(${pct(g.p)} of uses)</span> → cosine <b>${cs.toFixed(2)}</b> with <b>${esc(lab(L,r))}</b></span>`}).join('');
    const defs=used.map(r=>`<b>${esc(lab(L,r))}</b>: ${esc(short(SP.gloss(groupIn(L,r).lead),70))}`).join(' · ');
    return `<li style="--h:${hueAt(pk[0])};--i:${k}"><span class="n">${k+1}</span><span class="w">${esc(L.replace(/_/g,' '))}</span><span class="b"><i style="width:${Math.max(0,eq)*100}%"></i></span><span class="s">${eq.toFixed(3)}</span><span class="per">${defs}${per}</span></li>`}).join('');
  m.textContent=`Under each word: the senses of it that were used, then one line per clue: which sense of the clue matched, how common that sense is, and the cosine between the two senses.${lam?` Common-sense penalty λ = ${lam}.`:''}`;
}

// ---------- controls ----------
F2=new TokenField($('clues'),{type:()=>'word',onChange:()=>{clearTimeout(F2.t);F2.t=setTimeout(run3,450)},onSubmit:run3});
$('bex').addEventListener('click',e=>{const b=e.target.closest('button');if(b){F2.value=EXAMPLES[SP.kind].b[+b.dataset.k];run3()}});
let braf=0;$('bk').addEventListener('input',()=>{bDraw();cancelAnimationFrame(braf);braf=requestAnimationFrame(run3)});
$('bscore').addEventListener('change',run3);
for(const id of ['ba','bb'])$(id).addEventListener('change',()=>{const v=parseInf($(id).value);$(id).value=Number.isNaN(v)?(id==='ba'?'0':'1'):fmtV(Math.max(v,-0.5));bDraw();run3()});
{ // dragging on the square and the arc; arrow keys nudge
  const sqAt=e=>{const r=$('bsq').getBoundingClientRect(),z=SQ_BOX/r.width,gx=Math.min(1,Math.max(0,((e.clientX-r.left)*z-SQ_X)/SQ_W)),gy=Math.min(1,Math.max(0,1-((e.clientY-r.top)*z-SQ_Y)/SQ_W));
    let near=null,d=0.035;for(const [a,b] of SQ_MARKS){const e=Math.hypot(SQ_G(a)-gx,SQ_G(b)-gy);if(e<d){d=e;near=[a,b]}} // snap to the nearest dot in reach
    if(near)return near;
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
