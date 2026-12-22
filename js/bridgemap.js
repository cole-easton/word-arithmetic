// The map on Bridge's two-pole square: where the list of the top K words changes as (α, β) moves.
// Every score's u is increasing, so a word that at least K others match or beat on every clue (cosines sorted) can never
// be listed, whatever α and β are. That leaves a few dozen contenders out of the whole vocabulary. For those, u is
// integrated between neighboring cosines at every point of a grid. The integrand c^(-α) (1 - c)^β is a product, so one
// table per α and one per β cover the whole square. (Write-up: "The map of the square".)
// A search is described by {key, n, K, size, scan}: scan(lo, hi, fn) calls fn(o, v, pick) for each candidate numbered
// lo ≤ o < hi, with its cosines v. pick lists the senses used (sense mode): of the words that use the same senses only the
// best is listed.
const BM={run:0,key:null,spec:null,map:null,cur:null};
const BM_G=300; // points per side in the first pass; the second pass doubles it along the boundaries
const bmKey=ords=>[...ords].sort((a,b)=>a-b).join();
const bmWanted=()=>$('bmapon').checked&&$('bscore').value==='beta'&&!$('tab-bridge').hidden;
function bmClear(){BM.run++;BM.key=BM.spec=BM.map=BM.cur=null;bmPaint()}
function bmSet(spec,ords){ // called with every new list: marks its region, and draws the map again if the search changed
  BM.spec=spec;BM.cur=bmKey(ords);bmStart();
}
function bmStart(){
  $('bmapnote').hidden=!$('bmapon').checked;
  if(!BM.spec||!bmWanted()){bmPaint();return}
  if(BM.key!==BM.spec.key){BM.key=BM.spec.key;BM.map=null;bmBuild(BM.spec,++BM.run)}
  bmPaint();
}
async function bmContenders(S,alive){
  const {n,K,size}=S,own=new Float64Array(size*n),ord=new Int32Array(size);let M=0,t=performance.now();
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
function bmRanker(C){ // at(a, b) → the contenders listed at (α, β), best first (the same array while nothing changes)
  const {n,K,v,twins}=C,M=v.length,pos=x=>Math.max(0,x);
  const val=[...new Set(v.flatMap(x=>x.map(pos)))].sort((a,b)=>a-b),m=val.length,ix=new Int32Array(M*n),where=new Map(val.map((x,i)=>[x,i]));
  v.forEach((x,i)=>x.forEach((c,q)=>{ix[i*n+q]=where.get(pos(c))}));
  // Gauss nodes in each gap between neighboring cosines, in steps that shrink toward 0 and 1
  const X=[],W=[],end=new Int32Array(m),r=Math.sqrt(0.6),zero=val[0]===0,e0=zero&&m>1?Math.min(val[1],0.002):0;
  for(let j=0;j<m-1;j++){let a=j===0&&zero?e0:val[j];const b=Math.min(val[j+1],1-1e-12);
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
      const A=col(a),B=line(b);U[m-1]=0;
      for(let c=m-2;c>=0;c--){let s=0;for(let k=c?end[c-1]:0;k<end[c];k++)s+=A[k]*B[k];U[c]=U[c+1]-s}
      if(zero&&m>1)U[0]=a>=1?-INF:U[0]-2**(b-a)*e0**(1-a)/(1-a); // from 0 to e0, where (1 - c)^β is 1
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
  const R=bmRanker(C),sets=new Map(),orders=new Map(),id=(m,k)=>{let i=m.get(k);if(i===undefined)m.set(k,i=m.size);return i};
  let G=BM_G,prev=null,t=performance.now();const t0=t;
  for(let pass=0;pass<2;pass++){
    const set=new Int32Array(G*G),order=new Int32Array(G*G);let last=null,s=0,o=0;R.reset();
    const edge=prev&&(S.K>5?prev.set:prev.order),g=G/2;
    for(let j=0;j<G;j++){const b=SQ_INV((j+0.5)/G);
      for(let i=0;i<G;i++){const p=j*G+i;
        if(prev){const x=i>>1,y=j>>1,q=y*g+x;let flat=true; // inside a region of the first pass nothing needs computing
          for(let d=-1;d<2&&flat;d++)for(let c=-1;c<2;c++){const u=x+c,w=y+d;if(u>=0&&w>=0&&u<g&&w<g&&edge[w*g+u]!==edge[q]){flat=false;break}}
          if(flat){set[p]=prev.set[q];order[p]=prev.order[q];continue}}
        const top=R.at(SQ_INV((i+0.5)/G),b);
        if(top!==last){last=top;const ords=top.map(w=>C.ords[w]);s=id(sets,bmKey(ords));o=id(orders,ords.join())}
        set[p]=s;order[p]=o;
        if((i&31)===31&&performance.now()-t>40){await tick();if(!alive())return stop();t=performance.now()}}}
    prev={G,K:S.K,set,order,sets,orders,done:pass===1};BM.map=prev;bmPaint();
    if(pass===0){let e=0;for(let p=0;p<G*G-1;p++)if(set[p]!==set[p+1])e++;if((performance.now()-t0)*(1+20*e/(G*G))>6000){prev.done=true;return}G*=2}
  }
}
function bmPaint(){
  const cv=$('bmap'),m=BM.map,on=!!m&&bmWanted();cv.classList.toggle('on',on);if(!on)return;
  const {G,set,order,K}=m,x=cv.getContext('2d',{willReadFrequently:true}),cs=getComputedStyle(cv);if(cv.width!==G)cv.width=cv.height=G;
  const rgb=c=>{x.clearRect(0,0,1,1);x.fillStyle=c;x.fillRect(0,0,1,1);return x.getImageData(0,0,1,1).data},line=rgb(cs.color),faint=rgb(cs.borderTopColor),here=rgb(cs.outlineColor);
  const cur=m.sets.has(BM.cur)?m.sets.get(BM.cur):-1,im=x.createImageData(G,G),D=im.data;
  let e=0;for(let p=0;p<G*G;p++)if((p+1)%G&&set[p]!==set[p+1])e++;
  const strong=Math.round(255*Math.max(0.3,Math.min(0.9,0.06*G*G/(e*G/BM_G||1)))); // a long list has many boundaries: draw them lighter
  const diff=(S,p,i,j)=>(i+1<G&&S[p]!==S[p+1])||(j+1<G&&S[p]!==S[p+G])||(G>BM_G&&((i&&S[p]!==S[p-1])||(j&&S[p]!==S[p-G])));
  for(let j=0;j<G;j++)for(let i=0;i<G;i++){const p=j*G+i,q=((G-1-j)*G+i)*4;let c=null,a=255;
    if(diff(set,p,i,j)){c=line;a=strong}else if(K<=5&&diff(order,p,i,j))c=faint;else if(set[p]===cur)c=here;
    if(c){D[q]=c[0];D[q+1]=c[1];D[q+2]=c[2];D[q+3]=a}}
  x.putImageData(im,0,0);
}

// ---------- controls ----------
$('bmapon').addEventListener('change',()=>{bmStart();bDraw()});
new MutationObserver(bmPaint).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
