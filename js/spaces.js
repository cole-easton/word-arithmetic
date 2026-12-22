// Shared helpers, the vector spaces and grouping of word senses.
const PLAIN=!document.documentElement.classList.contains('demo'); // index.html?demo is the demo
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const tick=()=>new Promise(r=>setTimeout(r,0));
function loadScript(src){return new Promise((ok,fail)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>fail(new Error('Could not load '+src));document.body.appendChild(s)})}
function lowerBound(arr,x,key=v=>v){let lo=0,hi=arr.length;while(lo<hi){const m=(lo+hi)>>1;if(key(arr[m])<x)lo=m+1;else hi=m}return lo}

// ---------- vector spaces (decoded in slices so the page stays responsive) ----------
async function decode(chunks,N,D,progress){
  const M=new Int8Array(N*D),INV=new Float32Array(N);let off=0;
  for(let c=0;c<chunks.length;c++){
    const b=atob(chunks[c]);chunks[c]=null;
    for(let k0=0;k0<b.length;k0+=4e6){const k1=Math.min(b.length,k0+4e6);for(let k=k0;k<k1;k++){const x=b.charCodeAt(k);M[off+k]=x>127?x-256:x}await tick()}
    off+=b.length;progress&&progress(c+1,chunks.length);
  }
  for(let r0=0;r0<N;r0+=20000){const r1=Math.min(N,r0+20000);for(let r=r0;r<r1;r++){const o=r*D;let s=0;for(let j=0;j<D;j++)s+=M[o+j]*M[o+j];INV[r]=1/Math.sqrt(s)}await tick()}
  return{M,INV};
}
async function makeWordSpace(progress,pre='WA_',id='word'){
  const D=window[pre+'DIM'],W=window[pre+'VOCAB'].split('\n'),N=W.length;
  const {M,INV}=await decode(window[pre+'VEC'],N,D,progress);window[pre+'VEC']=null;window[pre+'VOCAB']=null;
  const IDX=new Map(W.map((w,i)=>[w,i]));let sorted=null;
  return{kind:'word',id,N,D,M,INV,common:Math.min(100000,N),
    has:w=>IDX.has(w),index:w=>IDX.get(w),
    label:i=>W[i],gloss:()=>'',lemmas:i=>[W[i]],
    notFound:w=>`"${w}" isn't in the ${N.toLocaleString()}-word ${id==='nb'?'Numberbatch ':''}vocabulary.`,
    complete(pre,n){ // most frequent words starting with pre
      if(!sorted)sorted=Int32Array.from(W.keys()).sort((a,b)=>W[a]<W[b]?-1:W[a]>W[b]?1:0);
      const out=[];for(let k=lowerBound(sorted,pre,i=>W[i]);k<sorted.length&&W[sorted[k]].startsWith(pre)&&out.length<500;k++)out.push(sorted[k]);
      return out.sort((a,b)=>a-b).slice(0,n).map(i=>W[i]);
    }};
}
async function makeSenseSpace(progress){
  const D=window.WA_SENSE_DIM,meta=window.WA_SENSE_META.split('\n'),N=meta.length;
  const {M,INV}=await decode(window.WA_SENSE_VEC,N,D,progress);
  const names=new Array(N),lem=new Array(N),defs=new Array(N),pos=new Array(N),NAMEIDX=new Map();
  meta.forEach((line,i)=>{const [n,l,d]=line.split('\t');names[i]=n;lem[i]=l.split(',');defs[i]=d;pos[i]=n.split('.').at(-2);NAMEIDX.set(n,i)});
  const LEM=new Map(),LW=new Map();
  for(const line of window.WA_SENSE_LEMMAS.split('\n')){const [l,ids,ws]=line.split('\t'),a=ids.split(',').map(Number);LEM.set(l,a);LW.set(l,ws?ws.split(',').map(Number):a.map((_,k)=>1/(k+1)))}
  window.WA_SENSE_VEC=null;window.WA_SENSE_META=null;window.WA_SENSE_LEMMAS=null;
  const keys=[...LEM.keys()]; // sorted
  const key=w=>w.replace(/[ -]/g,'_');
  return{kind:'sense',id:'sense',N,D,M,INV,common:N,names,pos,defs,NAMEIDX,
    has:w=>LEM.has(w)||LEM.has(key(w)),senses:w=>LEM.get(w)||LEM.get(key(w)),weights:w=>LW.get(w)||LW.get(key(w)),lemmaKeys:keys,
    label:i=>groupLabel(i),gloss:i=>defs[i],lemmas:i=>lem[i],
    notFound:w=>`"${w.replace(/_/g,' ')}" isn't in WordNet.`,
    complete(pre,n){const p=key(pre),out=[];for(let k=lowerBound(keys,p);k<keys.length&&keys[k].startsWith(p)&&out.length<300;k++)out.push(keys[k]);return out.sort((x,y)=>LEM.get(y).length-LEM.get(x).length||x.length-y.length).slice(0,n)}};
}
const SPACES={};
let SP=null;

const row=i=>{const D=SP.D,v=new Float32Array(D),o=i*D,s=SP.INV[i];for(let j=0;j<D;j++)v[j]=SP.M[o+j]*s;return v};
const dotRow=(i,q)=>{const D=SP.D,o=i*D,M=SP.M;let s=0;for(let j=0;j<D;j++)s+=M[o+j]*q[j];return s*SP.INV[i]};
const norm=v=>{let s=0;for(let j=0;j<v.length;j++)s+=v[j]*v[j];return Math.sqrt(s)};
const dist=(a,b)=>{let s=0;for(let j=0;j<a.length;j++){const d=a[j]-b[j];s+=d*d}return Math.sqrt(s)};
const cos=(a,b)=>{let s=0;for(let j=0;j<a.length;j++)s+=a[j]*b[j];return s/(norm(a)*norm(b)||1)};

function topk(q,k,exclude,limit=SP.N){
  const n=norm(q);if(!(n>1e-9))throw new Error('The result is the zero vector, so it has no direction to compare.');
  const best=[];let floor=-2;
  for(let r=0;r<limit;r++){
    if(exclude.has(r))continue;
    const s=dotRow(r,q);
    if(best.length<k||s>floor){best.push([r,s]);best.sort((a,b)=>b[1]-a[1]);if(best.length>k)best.pop();floor=best[best.length-1][1]}
  }
  return best.map(([r,s])=>({w:SP.label(r),i:r,s:s/n}));
}
function suggest(w){
  const pre=w.slice(0,Math.max(3,w.length-2)),out=SP.complete(pre,4);
  return out.length?` Did you mean ${out.map(x=>'"'+x.replace(/_/g,' ')+'"').join(', ')}?`:'';
}
function center(p,vs){
  const n=vs.length,D=vs[0].length,x=new Float32Array(D);
  for(const v of vs)for(let j=0;j<D;j++)x[j]+=v[j]/n;
  if(n<2||p===2)return x;
  if(p===Infinity){
    for(let k=1;k<=4000;k++){let far=-1,fi=0;for(let i=0;i<n;i++){const d=dist(x,vs[i]);if(d>far){far=d;fi=i}}
      const a=1/(k+1);for(let j=0;j<D;j++)x[j]+=a*(vs[fi][j]-x[j])}
    return x;
  }
  const f=y=>{let s=0;for(const v of vs)s+=dist(y,v)**p;return s};
  let fx=f(x);const y=new Float32Array(D),z=new Float32Array(D);
  for(let it=0;it<600;it++){
    y.fill(0);let tw=0;
    for(const v of vs){const w=Math.max(dist(x,v),1e-7)**(p-2);tw+=w;for(let j=0;j<D;j++)y[j]+=w*v[j]}
    for(let j=0;j<D;j++)y[j]/=tw;
    let step=1,fz;
    for(;;){for(let j=0;j<D;j++)z[j]=x[j]+step*(y[j]-x[j]);fz=f(z);if(fz<=fx||step<1e-4)break;step/=2}
    const done=fx-fz<=1e-10*fx;x.set(z);fx=Math.min(fx,fz);if(done)break;
  }
  return x;
}

// ---------- sense groups ----------
// With the "Sense detail" slider below 1, each word's senses are merged by average-linkage clustering (same part of
// speech, mean pairwise cosine >= CUT). A group's vector is the normalized mean of its members; its definition is the
// most common member's (largest P(sense | word)).
let CUT=0.6;const GCACHE=new Map();
const posClass=i=>SP.pos[i]==='s'?'a':SP.pos[i];
function groupsFor(w){
  const key=w+'|'+CUT;if(GCACHE.has(key))return GCACHE.get(key);
  const ids=SP.senses(w)||[],wt=SP.weights(w)||[],pr=new Map(ids.map((i,k)=>[i,wt[k]||0]));
  let G=ids.map((_,k)=>[k]);
  if(CUT<1&&ids.length>1){
    const V=ids.map(row),S=V.map(a=>V.map(b=>{let s=0;for(let j=0;j<a.length;j++)s+=a[j]*b[j];return s}));
    for(;;){let best=null;
      for(let x=0;x<G.length;x++)for(let y=x+1;y<G.length;y++){
        if(posClass(ids[G[x][0]])!==posClass(ids[G[y][0]]))continue;
        let s=0;for(const a of G[x])for(const b of G[y])s+=S[a][b];s/=G[x].length*G[y].length;
        if(s>=CUT&&(!best||s>best[0]))best=[s,x,y]}
      if(!best)break;G[best[1]]=G[best[1]].concat(G[best[2]]).sort((a,b)=>a-b);G.splice(best[2],1)}
  }
  const out=G.sort((a,b)=>a[0]-b[0]).map(g=>{const m=g.map(k=>ids[k]);return{ids:m,lead:m.reduce((a,b)=>pr.get(b)>pr.get(a)?b:a),p:m.reduce((s,i)=>s+pr.get(i),0)}});
  if(GCACHE.size>4000)GCACHE.clear();GCACHE.set(key,out);return out;
}
const senseNums=(w,ids)=>{const l=SP.senses(w)||[];if(l.length<2)return'';return ids.map(i=>l.indexOf(i)+1).filter(k=>k>0).sort((a,b)=>a-b).join(',')};
const itemLabel=(w,ids)=>{const n=senseNums(w,ids);return w.replace(/_/g,' ')+(n?' '+n:'')};
const groupIn=(w,i)=>groupsFor(w).find(g=>g.ids.includes(i))||{ids:[i],lead:i,p:0};
function groupOf(i){const w=SP.lemmas(i)[0];return{w,g:groupIn(w,i)}}
function groupLabel(i){const {w,g}=groupOf(i);return itemLabel(w,g.ids)}
const pct=p=>p<0.005?'<1%':Math.round(p*100)+'%';
function meanVec(ids){if(ids.length===1)return row(ids[0]);const m=new Float32Array(SP.D);for(const i of ids){const v=row(i);for(let j=0;j<SP.D;j++)m[j]+=v[j]}const l=norm(m)||1;for(let j=0;j<SP.D;j++)m[j]/=l;return m}
// nearest results; in sense mode, senses in the same group of the same word are listed once
function results(q,k,exclude,limit){
  if(SP.kind!=='sense')return topk(q,k,exclude,limit).map(r=>({...r,ids:[r.i],lead:r.i}));
  const raw=topk(q,k*4+20,exclude),seen=new Set(),out=[];
  for(const r of raw){const {w,g}=groupOf(r.i),key=w+'|'+g.ids[0];if(seen.has(key))continue;seen.add(key);out.push({w:itemLabel(w,g.ids),i:r.i,ids:g.ids,lead:g.lead,s:r.s});if(out.length>=k)break}
  return out;
}
