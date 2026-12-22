// The Paths tab.
// A chain from one entry to another where every step joins neighbors: j is among i's k nearest, or i among j's.
// The neighbor lists are precomputed (build_paths.py): the 20 nearest of each of the 50,000 most common words in the
// centered space (generic words excluded), or of every synset. A route costs Σ dᵖ over its steps (chord distances);
// p = ∞ minimizes the largest step, then, among routes with that largest step, Σ d².
let FPA,FPB;const PATHG={};
const PP_OF=t=>+(0.5*Math.pow(64,t/100)).toPrecision(2);
const PSWEEP=[0.5,1,2,4,8,16,Infinity];
function pSim(i,j){ // cosine between entries i and j in the space Paths uses
  const D=SP.D,M=SP.M,oi=i*D,oj=j*D;let s=0;for(let t=0;t<D;t++)s+=M[oi+t]*M[oj+t];s*=SP.INV[i]*SP.INV[j];
  if(SP.kind!=='word')return s;const st=centerStats();return (s-st.dm[i]-st.dm[j]+st.mm)/(st.nc[i]*st.nc[j]);
}
const pDist=c=>Math.sqrt(Math.max(0,2-2*c));
function pathGraph(progress){
  const kind=SP.id;if(PATHG[kind])return PATHG[kind];
  return PATHG[kind]=(async()=>{
    const [file,name]={word:['data/paths.js','WA_PATHS'],nb:['data/numberbatch/paths.js','WA_NB_PATHS'],sense:['data/senses/paths.js','WA_SENSE_PATHS']}[kind];
    await loadScript(file);const G=window[name];window[name]=null;
    const b=atob(G.nb),n=G.n,K=G.k,w=G.w,nbr=new Int32Array(n*K),dd=new Float32Array(n*K);
    for(let i=0,o=0;i<n*K;i++,o+=w){let v=0;for(let t=0;t<w;t++)v+=b.charCodeAt(o+t)*(1<<(8*t));nbr[i]=(w===2&&v===65535)?-1:v}
    const S=SPACES[kind];
    for(let i0=0;i0<n;i0+=4000){const i1=Math.min(n,i0+4000);
      for(let i=i0;i<i1;i++)for(let t=0;t<K;t++){const j=nbr[i*K+t];if(j>=0)dd[i*K+t]=pDist(pSim(i,j))}
      progress&&progress(i1/n);await tick()}
    return{n,K,nbr,dd,csr:{}};
  })();
}
function pCSR(G,k){ // undirected adjacency from the first k neighbors of each entry
  if(G.csr[k])return G.csr[k];
  const {n,K,nbr,dd}=G,deg=new Int32Array(n+1);
  for(let i=0;i<n;i++)for(let t=0;t<k;t++){const j=nbr[i*K+t];if(j>=0){deg[i]++;deg[j]++}}
  const off=new Int32Array(n+1);for(let i=0;i<n;i++)off[i+1]=off[i]+deg[i];
  const to=new Int32Array(off[n]),w=new Float32Array(off[n]),fill=off.slice(0,n);
  for(let i=0;i<n;i++)for(let t=0;t<k;t++){const j=nbr[i*K+t];if(j<0)continue;const d=dd[i*K+t];to[fill[i]]=j;w[fill[i]++]=d;to[fill[j]]=i;w[fill[j]++]=d}
  return G.csr[k]={off,to,w};
}
function pExtra(G,ids,k){ // an end outside the graph (rare or generic word) joins its k nearest graph entries
  const st=SP.kind==='word'?centerStats():null,out=new Map();
  for(const i of ids){
    if(i<G.n&&G.nbr[i*G.K]>=0)continue;
    const best=[];let floor=-2;
    for(let r=0;r<G.n;r++){if(r===i||G.nbr[r*G.K]<0)continue;const c=pSim(i,r);if(best.length<k||c>floor){best.push([r,c]);best.sort((a,b)=>b[1]-a[1]);if(best.length>k)best.pop();floor=best[best.length-1][1]}}
    out.set(i,best.map(([r,c])=>[r,pDist(c)]));
  }
  return out;
}
class MinHeap{constructor(){this.k=[];this.v=[]}get size(){return this.k.length}
  push(key,val){const k=this.k,v=this.v;let i=k.length;k.push(key);v.push(val);while(i>0){const p=(i-1)>>1;if(k[p]<=key)break;k[i]=k[p];v[i]=v[p];i=p}k[i]=key;v[i]=val}
  pop(){const k=this.k,v=this.v,top=[k[0],v[0]],lk=k.pop(),lv=v.pop();if(k.length){let i=0;const n=k.length;for(;;){let c=2*i+1;if(c>=n)break;if(c+1<n&&k[c+1]<k[c])c++;if(k[c]>=lk)break;k[i]=k[c];v[i]=v[c];i=c}k[i]=lk;v[i]=lv}return top}}
// Dijkstra with a monotone combine (sum of costs, or max); multiple sources and targets; steps longer than cap are skipped
function pSearch(C,extra,src,dst,comb,cap){
  const N=SP.N,dist=new Float64Array(N).fill(Infinity),prev=new Int32Array(N).fill(-1),h=new MinHeap();
  const back=new Map();for(const [i,l] of extra)for(const [j,d] of l){if(!back.has(j))back.set(j,[]);back.get(j).push([i,d])}
  for(const s of src){dist[s]=0;h.push(0,s)}
  let visited=0;
  while(h.size){const [c,u]=h.pop();if(c>dist[u])continue;visited++;
    if(dst.has(u)){const path=[u];while(prev[path[path.length-1]]>=0)path.push(prev[path[path.length-1]]);return{path:path.reverse(),cost:c,visited}}
    const relax=(v,d)=>{if(d>cap)return;const nc=comb(c,d);if(nc<dist[v]){dist[v]=nc;prev[v]=u;h.push(nc,v)}};
    if(u<C.off.length-1)for(let e=C.off[u];e<C.off[u+1];e++)relax(C.to[e],C.w[e]);
    const x=extra.get(u);if(x)for(const [v,d] of x)relax(v,d);
    const y=back.get(u);if(y)for(const [v,d] of y)relax(v,d);
  }
  return null;
}
function pRoute(C,extra,src,dst,p){
  if(p!==Infinity)return pSearch(C,extra,src,dst,(c,d)=>c+d**p,Infinity);
  const b=pSearch(C,extra,src,dst,(c,d)=>Math.max(c,d),Infinity);if(!b)return null;
  const r=pSearch(C,extra,src,dst,(c,d)=>c+d*d,b.cost+1e-9);if(r)r.cost=b.cost;return r||b;
}
function pEnds(f,which){
  const segs=f.segments(),bad=strayWords(segs);if(bad.length)throw new Error(strayError(bad,'word'));
  const ws=segs.filter(g=>g.k==='word').map(g=>g.w);if(!ws.length)return null;if(ws.length>1)throw new Error(`Put one word in the ${which} box.`);
  const w=ws[0];return{w,ids:SP.kind==='sense'?SP.senses(w):[SP.index(w)]};
}
let pEndIds=null; // the two ends are labeled by the words typed, with the sense number used
const pLabel=i=>{if(SP.kind!=='sense')return SP.label(i);if(pEndIds)for(const e of pEndIds)if(e.ids.includes(i))return itemLabel(e.w,groupIn(e.w,i).ids);return groupLabel(i)};
const pChip=i=>SP.kind==='sense'?`<span class="mtok s"${hueCss(hueAt(i))} title="${esc(SP.gloss(i))}">${esc(pLabel(i))}</span>`:`<span class="mtok"${hueCss(hueAt(i))}>${esc(SP.label(i))}</span>`;
let pLast=null;
function runPaths(){const m=$('m6');m.className='msg';m.textContent='Finding routes…';clearTimeout(runPaths.t);runPaths.t=setTimeout(runPathsNow,20)}
async function runPathsNow(){
  const pinf=$('ppinf').checked,p=pinf?Infinity:PP_OF(+$('pp').value);$('ppv').textContent=pinf?'∞':p;$('pp').disabled=pinf;
  const m=$('m6'),clear=()=>{$('r6').innerHTML='';$('psw').innerHTML='';$('psvg').innerHTML='';$('pcap').textContent='';pLast=null};
  let A,B;try{A=pEnds(FPA,'From');B=pEnds(FPB,'To')}catch(e){clear();m.className='msg err';m.textContent=e.message;return}
  if(!A||!B){clear();m.className='msg';m.textContent='Enter a word in each box.';return}
  if(A.w===B.w){clear();m.textContent='The two ends are the same word.';return}
  const kind=SP.id,run=runPathsNow.n=(runPathsNow.n||0)+1;
  let G;try{G=await pathGraph(f=>{if(run===runPathsNow.n)m.textContent=`Preparing the neighbor graph… ${Math.round(f*100)}%`})}
  catch(e){clear();m.className='msg err';m.textContent=e.message+'. The Paths file belongs in the data folder next to this page.';return}
  if(run!==runPathsNow.n||SP.id!==kind)return;
  const k=+$('pk').value,C=pCSR(G,k),extra=pExtra(G,[...A.ids,...B.ids],k),src=A.ids,dst=new Set(B.ids);
  const t0=performance.now(),ps=[...new Set([...PSWEEP,p])].sort((a,b)=>a-b),routes=new Map();
  for(const q of ps){routes.set(q,pRoute(C,extra,src,dst,q));await tick();if(run!==runPathsNow.n||SP.id!==kind)return}
  const cur=routes.get(p);
  if(!cur){clear();m.className='msg err';m.textContent=`No chain of neighbors joins "${A.w}" and "${B.w}" with ${k} neighbors per word; try more neighbors.`;return}
  pLast={routes,p,A,B};pEndIds=[A,B];
  const steps=r=>{const out=[];for(let i=0;i+1<r.path.length;i++)out.push(pSim(r.path[i],r.path[i+1]));return out};
  const show=path=>{const out=[];for(const i of path)if(!out.length||pLabel(out[out.length-1])!==pLabel(i))out.push(i);return out}; // senses merged into one group show once
  const sc=steps(cur),worst=Math.min(...sc);
  $('r6').innerHTML=`<div class="proute">${cur.path.map((i,t)=>(t?`<span class="pst" title="cosine between these two">→<small>${sc[t-1].toFixed(2)}</small></span>`:'')+pChip(i)).join('')}</div>`+
    `<div class="psum">${cur.path.length-1} step${cur.path.length>2?'s':''} · weakest step cosine <b>${worst.toFixed(2)}</b>${p===Infinity?'':` · Σ d<sup>${p}</sup> = ${cur.cost.toFixed(3)}`}</div>`;
  $('psw').innerHTML='<thead><tr><th>p</th><th>Route</th><th>Steps</th><th title="The smallest cosine between consecutive words: how big the biggest jump is">Weakest step</th></tr></thead><tbody>'+
    PSWEEP.map(q=>{const r=routes.get(q);if(!r)return'';const s=steps(r);return `<tr data-p="${q}"${q===p?' class="on"':''}><td>${q===Infinity?'∞':q}</td><td class="pr">${show(r.path).map(i=>esc(pLabel(i))).join(' → ')}</td><td>${r.path.length-1}</td><td>${Math.min(...s).toFixed(2)}</td></tr>`}).join('')+'</tbody>';
  m.textContent=`Searched ${G.n.toLocaleString()} ${SP.kind==='word'?'common words':'senses'} with ${k} neighbors each in ${Math.round(performance.now()-t0)} ms.`+(extra.size?` ${[...extra.keys()].map(i=>`"${pLabel(i)}"`).join(' and ')} ${extra.size>1?'are':'is'} outside the graph, so ${extra.size>1?'they join':'it joins'} at ${extra.size>1?'their':'its'} ${k} nearest graph words.`:'');
  pDraw();
}
function pVec(i){const v=row(i);if(SP.kind!=='word')return v;const st=centerStats();for(let j=0;j<v.length;j++)v[j]=(v[j]-st.mu[j])/st.nc[i];return v}
function pDraw(){
  const s=$('psvg');if(!pLast){s.innerHTML='';return}
  const {routes,p}=pLast,cur=routes.get(p),a=pVec(cur.path[0]),b=pVec(cur.path[cur.path.length-1]),ab=b.map((x,j)=>x-a[j]),L2=ab.reduce((t,x)=>t+x*x,0);
  const cache=new Map(),xy=i=>{if(cache.has(i))return cache.get(i);const v=pVec(i);let t=0;for(let j=0;j<v.length;j++)t+=(v[j]-a[j])*ab[j];t/=L2;let r=0;for(let j=0;j<v.length;j++){const e=v[j]-a[j]-t*ab[j];r+=e*e}const o=[t,Math.sqrt(r/L2)];cache.set(i,o);return o};
  const all=[...routes.values()].filter(Boolean),pts=all.flatMap(r=>r.path.map(xy));
  const Wd=s.clientWidth||600,H=s.clientHeight||300,pad=28,x0=Math.min(0,...pts.map(q=>q[0])),x1=Math.max(1,...pts.map(q=>q[0])),y1=Math.max(0.2,...pts.map(q=>q[1]));
  const sc=Math.min((Wd-2*pad-60)/(x1-x0),(H-2*pad-10)/y1),ox=pad+30+((Wd-2*pad-60)-(x1-x0)*sc)/2,X=v=>ox+(v-x0)*sc,Y=v=>H-pad-v*sc;
  let g=`<line x1="${X(0)}" y1="${Y(0)}" x2="${X(1)}" y2="${Y(0)}" stroke="var(--mute)" stroke-dasharray="4 4"/>`;
  for(const r of all)if(r!==cur)g+=`<polyline points="${r.path.map(i=>{const q=xy(i);return X(q[0])+','+Y(q[1])}).join(' ')}" fill="none" stroke="var(--mute)" stroke-opacity=".35" stroke-width="1.5"/>`;
  g+=`<polyline points="${cur.path.map(i=>{const q=xy(i);return X(q[0])+','+Y(q[1])}).join(' ')}" fill="none" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round" class="route" pathLength="1"/>`;
  const boxes=cur.path.map(i=>{const [u,v]=xy(i);return[X(u)-6,Y(v)-6,X(u)+6,Y(v)+6]});
  cur.path.forEach((i,t)=>{const [u,v]=xy(i),cx=X(u),cy=Y(v),end=t===0||t===cur.path.length-1;g+=`<circle cx="${cx}" cy="${cy}" r="${end?6:4}" fill="${end?'var(--word)':'var(--acc)'}" stroke="var(--card)" stroke-width="2"><title>${esc(pLabel(i))}</title></circle>`;
    const lab=short(pLabel(i),18),w=lab.length*6.6+4;let best=null;
    for(const [dx,dy] of [[8,-6],[8,12],[-w-8,-6],[-w-8,12],[-w/2,-12],[-w/2,20]]){const bx=[cx+dx,cy+dy-11,cx+dx+w,cy+dy+3];const hit=boxes.some(o=>bx[0]<o[2]&&bx[2]>o[0]&&bx[1]<o[3]&&bx[3]>o[1])||bx[0]<0||bx[2]>Wd||bx[1]<0;if(!hit){best=bx;break}}
    if(best){boxes.push(best);g+=`<text x="${best[0]}" y="${best[3]-3}" style="font-size:12px"${end?' font-weight="500"':''}>${esc(lab)}</text>`}});
  g+=`<text x="${X(0)}" y="${H-8}" text-anchor="middle" fill="var(--mute)" style="font-size:11px">start</text><text x="${X(1)}" y="${H-8}" text-anchor="middle" fill="var(--mute)" style="font-size:11px">end</text>`;
  s.innerHTML=g;
  $('pcap').textContent=PLAIN?`Across: progress along the segment from start to end (0 to 1). Up: distance from the segment. Bright: p = ${p===Infinity?'∞':p}; faint: the other routes in the table.`:`Each word's place is measured in the full space: across is how far it has come along the straight segment from the start to the end (0 to 1), and up is how far it is from that segment, in the same units. The dashed line is the straight road; the bright route is p = ${p===Infinity?'∞':p}, and the faint ones are the other routes in the table.`;
}
function pSetEx(e){FPA.value=e[0];FPB.value=e[1];runPaths()}

// ---------- controls ----------
const pField=id=>new TokenField($(id),{type:()=>'word',onChange:()=>{clearTimeout(pField.t);pField.t=setTimeout(runPaths,450)},onSubmit:runPaths});
FPA=pField('pa');FPB=pField('pb');
$('pex').addEventListener('click',e=>{const b=e.target.closest('button');if(b)pSetEx(P_EX[SP.kind][+b.dataset.k])});
let praf=0;$('pp').addEventListener('input',()=>{cancelAnimationFrame(praf);praf=requestAnimationFrame(runPaths)});
for(const id of ['ppinf','pk'])$(id).addEventListener('change',runPaths);
$('psw').addEventListener('click',e=>{const tr=e.target.closest('tr[data-p]');if(!tr)return;const q=+tr.dataset.p;
  if(q===Infinity)$('ppinf').checked=true;else{$('ppinf').checked=false;$('pp').value=Math.round(100*Math.log(q/0.5)/Math.log(64))}runPaths()});
new ResizeObserver(()=>pDraw()).observe($('pfig'));
