// The map on Bridge's two controls, the square of (α, β) and the ring of (t, κ): where the list of the top K words changes
// as the setting moves, down to 10th place.
// Every score's u is increasing, so a word that at least K others match or beat on every clue (cosines sorted) can never
// be listed, whatever the setting. That leaves a few dozen contenders out of the whole vocabulary. On the square, u is
// integrated between neighboring cosines at every point of a grid. The integrand c^(-α) (1 - c)^β is a product, so one
// table per α and one per β cover the whole square. On the ring u has a closed form. (Write-up: "The map of the square".)
// A search is described by {fam, key, n, K, size, scan, label}: scan(lo, hi, fn) calls fn(o, v, pick) for each candidate numbered
// lo ≤ o < hi, with its cosines v. pick lists the senses used (sense mode): of the words that use the same senses only the
// best is listed.
// What the two controls differ in: their elements, their side in pixels, the setting at a place (x, y from 0 to 1, y upward;
// null outside the ring, with a little slack that the outline covers) and where the marked dots are.
const BM_FAM={beta:{cv:'bmap',lab:'bmaplab',W:SQ_W,at:(x,y)=>[SQ_INV(x),SQ_INV(y)],dots:SQ_MARKS.map(([a,b])=>[SQ_G(a),SQ_G(b)])},
  anchor:{cv:'amap',lab:'amaplab',W:AR_W,at:(x,y)=>{const s=arcAt(x,y,0.006);if(s&&s[1]===INF)s[1]=BK_OF(0.99);return s}, // the rim itself, κ = ∞, is too thin to draw
    dots:AR_DOTS.map(([d,k])=>arcPos(d,k))}};
const BM={run:0,key:null,spec:null,map:null,cur:null};
const BM_G=300; // points per side in the first pass; the second pass doubles it along the boundaries
const BM_DEPTH=10; // changes further down the list than this are not mapped
const bmKey=ords=>ords.slice(0,BM_DEPTH).join();
const bmWanted=()=>$('bmapon').checked&&!!BM.spec&&BM.spec.fam===$('bscore').value&&!$('tab-bridge').hidden;
function bmClear(){BM.run++;BM.key=BM.spec=BM.map=BM.cur=null;bmPaint()}
function bmSet(spec,ords){ // called with every new list: marks its region, and draws the map again if the search changed
  BM.spec=spec;BM.cur=bmKey(ords);bmStart();
}
function bmStart(){
  $('bmapnote').hidden=!$('bmapon').checked;
  if(!BM.spec||!bmWanted()){bmPaint();return}
  if(BM.key!==BM.spec.key){BM.key=BM.spec.key;BM.map=null;$(BM_FAM[BM.spec.fam].lab).innerHTML='';bmBuild(BM.spec,++BM.run)}
  bmPaint();
}
async function bmContenders(S,alive){
  const {n,size}=S,K=Math.min(S.K,BM_DEPTH),own=new Float64Array(size*n),ord=new Int32Array(size);let M=0,t=performance.now();
  const rest=async()=>{if(performance.now()-t>40){await tick();t=performance.now()}return alive()};
  const tops=[0,1,2].map(()=>[]),push=(L,s,m)=>{if(L.length<K||s>L[L.length-1][0]){let p=L.length;while(p>0&&s>L[p-1][0])p--;L.splice(p,0,[s,m]);if(L.length>K)L.pop()}};
  const w=new Float64Array(n),STEP=4096;
  for(let lo=0;lo<size;lo+=STEP){
    S.scan(lo,Math.min(size,lo+STEP),(o,v)=>{
      for(let i=0;i<n;i++){let j=i;while(j>0&&w[j-1]>v[i]){w[j]=w[j-1];j--}w[j]=v[i]}
      let s=0;for(let i=0;i<n;i++){own[M*n+i]=w[i];s+=w[i]}
      push(tops[0],s,M);push(tops[1],w[0],M);push(tops[2],w[n-1],M);ord[M++]=o});
    if(!await rest())return null;
  }
  const beats=(p,m)=>{let eq=true;for(let i=0;i<n;i++){const a=own[p*n+i],b=own[m*n+i];if(a<b)return false;if(a>b)eq=false}return!eq||p<m};
  const group=m=>{let g='';S.scan(ord[m],ord[m]+1,(o,v,pick)=>{g=pick?pick.join():String(o)});return g};
  // first a quick cut against the strongest few (K + 1 groups, since one may be the word's own), then the exact rule
  const seen=new Set(),piv=[];for(const m of new Set(tops.flat().map(x=>x[1]))){const g=group(m);if(!seen.has(g)){seen.add(g);piv.push(m)}}
  const left=[];
  for(let m=0;m<M;m++){let d=0;for(const p of piv)if(p!==m&&beats(p,m)&&++d>K)break;if(d<=K)left.push(m);if((m&2047)===2047&&!await rest())return null}
  const sum=m=>{let s=0;for(let i=0;i<n;i++)s+=own[m*n+i];return s},L=left.map(m=>[m,sum(m)]).sort((a,b)=>b[1]-a[1]||a[0]-b[0]);
  const keep=[];
  for(let q=0;q<L.length;q++){const m=L[q][0],g=group(m),by=new Set();let out=false;
    for(const k of keep)if(beats(k.m,m)){if(k.g===g){out=true;break}by.add(k.g);if(by.size>=K){out=true;break}}
    if(!out)keep.push({m,g});if((q&63)===63&&!await rest())return null}
  keep.sort((a,b)=>a.m-b.m); // vocabulary order, so that equal scores keep the order of the list
  const at=new Map(),twins=[];keep.forEach((k,i)=>{if(at.has(k.g))at.get(k.g).push(i);else at.set(k.g,[i])});for(const a of at.values())if(a.length>1)twins.push(a);
  return{n,K:Math.min(K,at.size),ords:keep.map(k=>ord[k.m]),v:keep.map(k=>Array.from(own.subarray(k.m*n,k.m*n+n))),twins};
}
function bmRanker(C,fam){ // at(a, b) → the contenders listed at (α, β) or (ψ in degrees, κ), best first (the same array while nothing changes)
  const {n,K,v,twins}=C,M=v.length,pos=fam==='beta'?x=>Math.max(0,x):x=>x;
  const val=[...new Set(v.flatMap(x=>x.map(pos)))].sort((a,b)=>a-b),m=val.length,ix=new Int32Array(M*n),where=new Map(val.map((x,i)=>[x,i]));
  v.forEach((x,i)=>x.forEach((c,q)=>{ix[i*n+q]=where.get(pos(c))}));
  // Gauss nodes in each gap between neighboring cosines, in steps that shrink toward 0 and 1
  const X=[],W=[],end=new Int32Array(m),r=Math.sqrt(0.6),zero=val[0]===0,e0=zero&&m>1?Math.min(val[1],0.002):0;
  if(fam==='beta')for(let j=0;j<m-1;j++){let a=j===0&&zero?e0:val[j];const b=Math.min(val[j+1],1-1e-12);
    while(a<b){const h=Math.min(b-a,0.04*Math.min(a,1-a)+1e-12);
      if(h<0.004*Math.min(a,1-a)){X.push(a+h/2);W.push(h)}else for(const [z,g] of [[-r,5],[0,8],[r,5]]){X.push(a+h*(1+z)/2);W.push(h*g/18)}
      if(a+h===a)break;a+=h}
    end[j]=X.length}
  const Q=X.length,lc=X.map(x=>Math.log(2*x)),l1=X.map(x=>Math.log(2*(1-x)));
  const tabA=new Map(),tabB=new Map();
  const col=a=>{let t=tabA.get(a);if(!t){t=new Float64Array(Q);for(let q=0;q<Q;q++)t[q]=Math.exp(-a*lc[q])*W[q];tabA.set(a,t)}return t};
  const line=b=>{let t=tabB.get(b);if(!t){tabB.clear();t=new Float64Array(Q);for(let q=0;q<Q;q++)t[q]=Math.exp(b*l1[q]);tabB.set(b,t)}return t};
  const U=new Float64Array(m),sc=new Float64Array(M),inTop=new Uint8Array(M);let top=[];
  const before=(x,y)=>sc[x]>sc[y]||(sc[x]===sc[y]&&x<y);
  return{Q,M,reset:()=>tabA.clear(),at(a,b){
    if(a===INF||b===INF)for(let w=0;w<M;w++)sc[w]=v[w][0]; // the weakest link alone
    else{
      if(fam==='anchor'){ // u′(c) = X^(k - 1) with X = 1 + (2c - 1) cot ψ, written so that it stays exact as t passes through ±∞
        const cot=a===45?1:a===135?-1:a===90?0:1/Math.tan(a*Math.PI/180),e=cot-b/2;
        for(let c=0;c<m;c++){const y=2*val[c]-1;if(Math.abs(b)<1e-12){U[c]=val[c];continue}
          const l=Math.abs(cot)<1e-9?y:y*cot<=-1?-INF:Math.log1p(y*cot)/cot;U[c]=Math.abs(e)<1e-12?l/2:Math.expm1(e*l)/(2*e)}
      }else{
      const A=col(a),B=line(b);U[m-1]=0;
      for(let c=m-2;c>=0;c--){let s=0;for(let k=c?end[c-1]:0;k<end[c];k++)s+=A[k]*B[k];U[c]=U[c+1]-s}
      if(zero&&m>1)U[0]=a>=1?-INF:U[0]-2**(b-a)*e0**(1-a)/(1-a); // from 0 to e0, where (1 - c)^β is 1
      }
      for(let w=0;w<M;w++){let s=0;for(let q=w*n;q<w*n+n;q++)s+=U[ix[q]];sc[w]=s}
    }
    for(const t of twins){let g=t[0];for(const w of t)if(before(w,g))g=w;for(const w of t)if(w!==g)sc[w]=NaN}
    let same=top.length===K;for(let i=0;same&&i<K;i++)if(Number.isNaN(sc[top[i]])||(i&&!before(top[i-1],top[i])))same=false;
    if(same){const last=top[K-1];for(let w=0;w<M;w++)if(!inTop[w]&&before(w,last)){same=false;break}}
    if(!same){inTop.fill(0);top=[];
      for(let w=0;w<M;w++){if(Number.isNaN(sc[w])||(top.length===K&&!before(w,top[K-1])))continue;let p=top.length;while(p>0&&before(w,top[p-1]))p--;top.splice(p,0,w);if(top.length>K)top.pop()}
      for(const w of top)inTop[w]=1}
    return top}};
}
async function bmBuild(S,run){
  const alive=()=>run===BM.run&&bmWanted()&&SP.id===S.space,stop=()=>{if(run===BM.run)BM.key=null};
  await tick();if(!alive())return stop();
  const C=await bmContenders(S,alive);if(!C)return stop();
  const F=BM_FAM[S.fam],R=bmRanker(C,S.fam),orders=new Map(),lists=[];
  let G=BM_G,prev=null,t=performance.now();const t0=t;
  for(let pass=0;pass<2;pass++){
    const order=new Int32Array(G*G);let last=null,o=0;R.reset();
    const edge=prev&&prev.order,g=G/2;
    for(let j=0;j<G;j++){
      for(let i=0;i<G;i++){const p=j*G+i;
        if(prev){const x=i>>1,y=j>>1,q=y*g+x;let flat=true; // inside a region of the first pass nothing needs computing
          for(let d=-1;d<2&&flat;d++)for(let c=-1;c<2;c++){const u=x+c,w=y+d;if(u>=0&&w>=0&&u<g&&w<g&&edge[w*g+u]!==edge[q]){flat=false;break}}
          if(flat){order[p]=edge[q];continue}}
        const s=F.at((i+0.5)/G,(j+0.5)/G),top=s?R.at(s[0],s[1]):[];
        if(top!==last){last=top;const ords=top.map(w=>C.ords[w]),k=ords.join();o=orders.get(k);if(o===undefined){orders.set(k,o=lists.length);lists.push(ords)}}
        order[p]=o;
        if((i&31)===31&&performance.now()-t>40){await tick();if(!alive())return stop();t=performance.now()}}}
    prev={fam:S.fam,G,order,lists,done:pass===1};await tick();if(!alive())return stop();prev.rk=bmRanks(prev);BM.map=prev;bmPaint();if(pass===0){await tick();if(!alive())return stop();await bmLabels(prev,S,alive);if(!alive())return stop()}t=performance.now();
    if(pass===0){let e=0;for(let p=0;p<G*G-1;p++)if(order[p]!==order[p+1])e++;if((performance.now()-t0)*Math.min(4,12*e/(G*G))>5000){prev.done=true;return}G*=2}
  }
}
// Each line's weight is the rank of the change it marks: the highest place where the lists on its two sides differ.
function bmRanks(m){
  const {G,order,lists}=m,seen=new Map(),rk=new Uint8Array(G*G);
  const rank=(a,b)=>{const k=a<b?a*1e6+b:b*1e6+a;let r=seen.get(k);if(r===undefined){const x=lists[a],y=lists[b];r=0;if(!x.length||!y.length){seen.set(k,0);return 0}while(r<x.length&&x[r]===y[r])r++;seen.set(k,++r)}return r};
  const put=(p,r)=>{if(!rk[p]||r<rk[p])rk[p]=r};
  for(let j=0;j<G;j++)for(let i=0;i<G;i++){const p=j*G+i;
    for(const q of [i+1<G?p+1:-1,j+1<G?p+G:-1])if(q>=0&&order[p]!==order[q]){const r=rank(order[p],order[q]);if(!r)continue;put(p,r);if(G>BM_G||r===1)put(q,r)}}
  if(G>BM_G){const one=[];for(let p=0;p<G*G;p++)if(rk[p]===1)one.push(p);for(const p of one){const i=p%G;if(i)rk[p-1]=1;if(p>=G)rk[p-G]=1}} // the top word's lines are thicker
  return rk;
}
function bmPaint(){
  const m=BM.map,on=!!m&&bmWanted();for(const [f,F] of Object.entries(BM_FAM)){const y=on&&m.fam===f;$(F.cv).classList.toggle('on',y);$(F.lab).hidden=!y}if(!on)return;
  const cv=$(BM_FAM[m.fam].cv);
  const {G,order,lists,rk}=m,x=cv.getContext('2d',{willReadFrequently:true}),cs=getComputedStyle(cv);if(cv.width!==G||cv.height!==G)cv.width=cv.height=G; // a new canvas is 300 × 150
  const rgb=c=>{x.clearRect(0,0,1,1);x.fillStyle=c;x.fillRect(0,0,1,1);return x.getImageData(0,0,1,1).data};
  const line=rgb(cs.color),tones=[rgb(cs.columnRuleColor),rgb(cs.borderTopColor),rgb(cs.outlineColor)]; // plain, same top word, same list
  const cur=BM.cur?BM.cur.split(','):[],tone=lists.map(l=>l.join()===BM.cur?2:String(l[0])===cur[0]?1:0);
  const im=x.createImageData(G,G),D=im.data,alpha=r=>r===0?0:r===1?0.95:0.6/(r-1)**0.9;
  const al=Array.from({length:BM_DEPTH+2},(_,r)=>alpha(r));
  for(let j=0;j<G;j++)for(let i=0;i<G;i++){const p=j*G+i,q=((G-1-j)*G+i)*4,c=tones[tone[order[p]]],a=al[rk[p]];if(!lists[order[p]].length)continue;
    for(let h=0;h<3;h++)D[q+h]=c[h]+(line[h]-c[h])*a;D[q+3]=255}
  x.putImageData(im,0,0);
}
// A label for each top word, where a box around it fits inside the region with the most room, clear of the marked dots.
// A region too thin for that gets a pointer instead: the word in the nearest clear space of a labeled region, with a line
// to the thin one. Regions under 3 pixels thick, or with no clear space nearby, get neither.
async function bmLabels(m,S,alive){
  let t0=performance.now();const rest=async()=>{if(performance.now()-t0>30){await tick();t0=performance.now()}return alive()};
  const F=BM_FAM[m.fam],{G,order,lists}=m,px=G/F.W,N=G+1,tops=[...new Set(lists.filter(l=>l.length).map(l=>l[0]))],words=[],taken=[];
  const dots=F.dots.map(([a,b])=>[a*G,b*G]),near=(x,y,w,h,r)=>dots.some(([a,b])=>a>x-r&&a<x+w+r&&b>y-r&&b<y+h+r);
  for(const o of tops){if(!await rest())return;
    const I=new Int32Array(N*N);for(let j=0;j<G;j++){let row=0;for(let i=0;i<G;i++){row+=lists[order[j*G+i]][0]===o?1:0;I[(j+1)*N+i+1]=I[j*N+i+1]+row}}
    const text=S.label(o);words.push({o,text,W:Math.ceil((text.length*6.6+8)*px),H:Math.ceil(17*px),at:null,
      inside:(x,y,w,h)=>x>=0&&y>=0&&x+w<=G&&y+h<=G&&I[(y+h)*N+x+w]-I[y*N+x+w]-I[(y+h)*N+x]+I[y*N+x]===w*h});
  }
  for(const q of words)for(let z=1;z<6;z*=1.12){if(!await rest())return;const w=Math.ceil(q.W*z),h=Math.ceil(q.H*z);let hit=null;
    for(let y=0;y+h<=G&&!hit;y+=2)for(let x=0;x+w<=G;x+=2)if(q.inside(x,y,w,h)&&!near(x,y,w,h,6*px)){hit=[x+w/2,y+h/2];break}
    if(!hit)break;q.at=hit}
  for(const q of words)if(q.at)taken.push([q.at[0]-q.W/2,q.at[1]-q.H/2,q.W,q.H]);
  const hits=(x,y,r)=>taken.some(([a,b,w,h])=>x>a-r&&x<a+w+r&&y>b-r&&y<b+h+r),gap=5*px;
  for(const q of words){if(q.at)continue;
    let tips=[];for(let t=Math.ceil(3*px);;t++){if(!await rest())return;const L=[];for(let y=0;y+t<=G;y++)for(let x=0;x+t<=G;x++)if(q.inside(x,y,t,t)&&!near(x,y,t,t,8*px))L.push([x+t/2,y+t/2]);if(!L.length)break;tips=L} // the thickest places
    if(!tips.length)continue;
    const step=Math.ceil(tips.length/40);tips=tips.filter((_,k)=>k%step===0);let best=null;
    for(let y=0;y+q.H<=G;y+=3){if(!await rest())return;for(let x=0;x+q.W<=G;x+=3){
      if(near(x,y,q.W,q.H,7*px)||taken.some(([a,b,w,h])=>x<a+w+gap&&x+q.W>a-gap&&y<b+h+gap&&y+q.H>b-gap))continue;
      const host=words.find(k=>k.at&&k.inside(x-3,y-3,q.W+6,q.H+6));if(!host)continue;
      for(const [tx,ty] of tips){const ex=Math.max(x,Math.min(x+q.W,tx)),ey=Math.max(y,Math.min(y+q.H,ty)),d=Math.hypot(tx-ex,ty-ey);
        if(d<12*px||d>60*px||(best&&d>=best.d))continue;let ok=true; // the line may cross only these two regions, and no label or dot
        for(let k=0;k<=1&&ok;k+=0.05){const u=Math.min(G-1,ex+(tx-ex)*k|0),v=Math.min(G-1,ey+(ty-ey)*k|0),c=lists[order[v*G+u]][0];if((c!==q.o&&c!==host.o)||hits(u,v,2*px)||near(u,v,0,0,5*px))ok=false}
        if(ok)best={d,x,y,ex,ey,tx,ty}}}}
    if(best){q.at=[best.x+q.W/2,best.y+q.H/2];q.tip=best;taken.push([best.x,best.y,q.W,q.H])}
  }
  const X=v=>(v/G*F.W).toFixed(1),Y=v=>((1-v/G)*F.W).toFixed(1);
  $(F.lab).innerHTML=`<svg viewBox="0 0 ${F.W} ${F.W}">`+words.filter(q=>q.tip).map(({tip:t})=>{const d=`x1="${X(t.ex)}" y1="${Y(t.ey)}" x2="${X(t.tx)}" y2="${Y(t.ty)}"`;
    return `<line class="under" ${d}/><line ${d}/><circle cx="${X(t.tx)}" cy="${Y(t.ty)}" r="1.4"/>`}).join('')+'</svg>'
    +words.filter(q=>q.at).map(q=>`<span${q.tip?' class="out"':''} style="left:${(q.at[0]/G*100).toFixed(1)}%;top:${(100-q.at[1]/G*100).toFixed(1)}%">${esc(q.text)}</span>`).join('');
}

// ---------- controls ----------
$('bmapon').addEventListener('change',()=>{bmStart();bDraw()});
new MutationObserver(bmPaint).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
