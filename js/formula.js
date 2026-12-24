// The Formula tab, with the map and the result lists (other tabs use the lists too).
// ---------- map: a plane that keeps the order of closeness, and most directions between the main words ----------
// The vectors whose directions matter: all ten between five main points (up to four formula words, then the closest
// results), and the steps to the result from the first formula word and from the top word. ins, nb: indices of the
// formula's words and of the neighbors, closest first. The first two vectors are the main pair: the steps from the first
// formula word to the top word and to the result.
function mapVectors(ins,nb,res){
  const V=[...ins.slice(0,4),...nb].slice(0,5),a0=ins[0],t0=nb[0],out=[[a0,t0],[a0,res],[t0,res]];
  V.forEach((a,i)=>{for(const b of V.slice(i+1))if(a!==a0||b!==t0)out.push([a,b])});
  return out;
}
// X: unit vectors. near: every point but the result, closest first (equally close points may come out in either order).
// vecs: pairs of points from mapVectors. Works in the span of (point - result) and looks for an orthonormal 2-frame P.
// First, projected distances from the result must increase along near. Then as many pairs of vecs as possible should
// stay on their true side of perpendicular (the main pair above all), and distances between points should match the true ones.
function orderPlane(X,resIdx,near,vecs){
  const n=X.length,D=X[0].length,Y=X.map(x=>Float64Array.from(x,(v,j)=>v-X[resIdx][j]));
  const B=[];for(const y of Y){const v=Float64Array.from(y);for(const b of B){const d=vdot(v,b);for(let j=0;j<D;j++)v[j]-=d*b[j]}const l=Math.sqrt(vdot(v,v));if(l>1e-6)B.push(v.map(x=>x/l))}
  const k=B.length;if(k<2)return{C:Y.map(()=>[0,0]),kept:1,prefix:near.length,wrong:0};
  const C=Y.map(y=>B.map(b=>vdot(y,b))),d2=C.map(c=>vdot(c,c)),tied=(a,b)=>Math.abs(d2[a]-d2[b])<1e-5;
  const ord=[];near.forEach((a,i)=>{for(const b of near.slice(i+1))if(!tied(a,b))ord.push([a,b,1/(i+1)])});
  const wsum=ord.reduce((s,p)=>s+p[2],0)||1;
  const U=[],num=[];vecs.forEach(([a,b],i)=>{if(a===undefined||b===undefined)return; // no formula word, as in μ alone
    const u=C[b].map((v,j)=>v-C[a][j]),l=Math.sqrt(vdot(u,u));if(l>1e-6){U.push(u.map(v=>v/l));num.push(i)}});
  const dirs=[];U.forEach((u,i)=>{for(let j=i+1;j<U.length;j++){const c=vdot(u,U[j]);if(Math.abs(c)>=.05)dirs.push([i,j,Math.sign(c),Math.abs(c),num[i]===0&&num[j]===1])}}); // nearly perpendicular pairs have no side to keep
  const dsum=dirs.reduce((s,p)=>s+p[3],0)||1;
  const mean=B.map((_,j)=>C.reduce((s,c)=>s+c[j],0)/n),Z=C.map(c=>c.map((v,j)=>v-mean[j]));
  const sq=R=>B.map((_,i)=>B.map((_,j)=>R.reduce((s,r)=>s+r[i]*r[j],0))),VA=sq(Z).map(r=>r.map(v=>v/n)),UU=sq(U).map(r=>r.map(v=>v/(U.length||1)));
  const T=VA.map((r,i)=>r.map((v,j)=>.3*v+3*UU[i][j])); // what the plane should hold on to: the vectors' directions, and a little spread
  // a frame is two arrays of length k
  const orth=([a,b])=>{const la=Math.sqrt(vdot(a,a))||1;a=a.map(x=>x/la);const d=vdot(a,b);b=b.map((x,j)=>x-d*a[j]);const lb=Math.sqrt(vdot(b,b))||1;return[a,b.map(x=>x/lb)]};
  const proj=(P,R)=>R.map(r=>[vdot(r,P[0]),vdot(r,P[1])]);
  const dist=R=>{const o=[];for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){let s=0;for(let t=0;t<R[i].length;t++)s+=(R[i][t]-R[j][t])**2;o.push(Math.sqrt(s))}const m=o.reduce((s,x)=>s+x,0)/o.length;return o.map(x=>x-m)};
  const full=dist(C),fl=vdot(full,full);
  const score=P=>{
    const Q=proj(P,C),H=proj(P,U),q=Q.map(p=>vdot(p,p)),e=dist(Q);let ok=0,bad=0,pre=0,main=0;
    for(const [a,b,w] of ord)if(q[a]<q[b])ok+=w;
    for(const [i,j,sg,w,first] of dirs)if(sg*vdot(H[i],H[j])<=0){bad+=w;if(first)main=.1}
    for(;pre<near.length;pre++){const a=near[pre];if(near.slice(0,pre).some(b=>q[b]>=q[a]&&!tied(a,b)))break}
    return{C:Q,pre,ok:ord.length?ok/wsum:1,wrong:bad/dsum,cost:main+bad/dsum-.6*vdot(full,e)/(Math.sqrt(fl*vdot(e,e))||1)};
  };
  const better=(s,t)=>!t||s.pre>t.pre||(s.pre===t.pre&&(s.ok>t.ok+1e-9||(s.ok>t.ok-1e-9&&s.cost<t.cost)));
  // The same numbers in flat arrays, because the loop below runs thousands of times.
  const m=U.length,Cf=Float64Array.from(C.flat()),Uf=Float64Array.from(U.flat()),TU=Float64Array.from(T.flat()),TV=Float64Array.from(VA.flat(),v=>.6*v);
  const oa=Int32Array.from(ord,p=>p[0]),ob=Int32Array.from(ord,p=>p[1]),di=Int32Array.from(dirs,p=>p[0]),dj=Int32Array.from(dirs,p=>p[1]),ds=Float64Array.from(dirs,p=>p[2]),dw=Float64Array.from(dirs,p=>p[2]*(p[4]?2:.5));
  const Q0=new Float64Array(n),Q1=new Float64Array(n),q=new Float64Array(n),co=new Float64Array(n),H0=new Float64Array(m),H1=new Float64Array(m),A0=new Float64Array(m),A1=new Float64Array(m),g0=new Float64Array(k),g1=new Float64Array(k);
  const pull=(margin,v)=>{const z=(margin-v)/.015;return z<-12?0:1/(1+Math.exp(-z))}; // how hard a condition with value v pulls
  const descend=(P,useDirs)=>{ // projected gradient steps, each followed by Gram-Schmidt
    const a=Float64Array.from(P[0]),b=Float64Array.from(P[1]),Tf=useDirs?TU:TV;
    for(let it=0;it<320;it++){
      for(let i=0,o=0;i<n;i++){let x=0,y=0;for(let j=0;j<k;j++,o++){x+=Cf[o]*a[j];y+=Cf[o]*b[j]}Q0[i]=x;Q1[i]=y;q[i]=x*x+y*y;co[i]=0}
      for(let p=0;p<oa.length;p++){const w=4*pull(.006,q[ob[p]]-q[oa[p]]);co[oa[p]]-=w;co[ob[p]]+=w}
      for(let i=0,o=0;i<k;i++){let x=0,y=0;for(let j=0;j<k;j++,o++){x+=Tf[o]*a[j];y+=Tf[o]*b[j]}g0[i]=x;g1[i]=y}
      for(let i=0;i<n;i++){const x=co[i]*Q0[i],y=co[i]*Q1[i];for(let j=0,o=i*k;j<k;j++,o++){g0[j]+=x*Cf[o];g1[j]+=y*Cf[o]}}
      if(useDirs){
        for(let i=0,o=0;i<m;i++){let x=0,y=0;for(let j=0;j<k;j++,o++){x+=Uf[o]*a[j];y+=Uf[o]*b[j]}H0[i]=x;H1[i]=y;A0[i]=A1[i]=0}
        for(let p=0;p<di.length;p++){const i=di[p],j=dj[p],w=dw[p]*pull(.01,ds[p]*(H0[i]*H0[j]+H1[i]*H1[j]));A0[i]+=w*H0[j];A1[i]+=w*H1[j];A0[j]+=w*H0[i];A1[j]+=w*H1[i]}
        for(let i=0,o=0;i<m;i++)for(let j=0;j<k;j++,o++){g0[j]+=A0[i]*Uf[o];g1[j]+=A1[i]*Uf[o]}}
      let aa=0,ab=0,ba=0,bb=0;for(let j=0;j<k;j++){aa+=g0[j]*a[j];ab+=g0[j]*b[j];ba+=g1[j]*a[j];bb+=g1[j]*b[j]}
      let l=0;for(let j=0;j<k;j++){g0[j]=2*(g0[j]-aa*a[j]-ab*b[j]);g1[j]=2*(g1[j]-ba*a[j]-bb*b[j]);l+=g0[j]*g0[j]+g1[j]*g1[j]}
      const eta=(it<150?.12:it<260?.03:.008)/Math.max(1,Math.sqrt(l));
      let la=0,d=0,lb=0;for(let j=0;j<k;j++){a[j]+=eta*g0[j];b[j]+=eta*g1[j];la+=a[j]*a[j]}la=Math.sqrt(la)||1;
      for(let j=0;j<k;j++){a[j]/=la;d+=a[j]*b[j]}for(let j=0;j<k;j++){b[j]-=d*a[j];lb+=b[j]*b[j]}lb=Math.sqrt(lb)||1;for(let j=0;j<k;j++)b[j]/=lb;
    }
    return score([a,b]);
  };
  const top2=S=>eigSymVec(S).vecs.slice(0,2);
  let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647-.5};
  const starts=[top2(VA),top2(UU)];for(let s=0;s<20;s++)starts.push(orth([B.map(rnd),B.map(rnd)]));
  let best=null;const run=(P,useDirs)=>{const s=descend(P,useDirs);if(better(s,best))best=s};
  for(const P of starts)run(P,true);
  for(const P of starts.slice(0,5))run(P,false); // order and distances alone: wins when the directions would cost too much
  if(best.pre<near.length)for(const P of starts.slice(5))run(P,false);
  return{C:best.C,kept:best.ok,prefix:best.pre,wrong:best.wrong};
}
let lastPts=[],lastPlane=null; // the plane is solved once per result, not again when the window changes size
function draw(){
  const s=$('svg'),Wd=s.clientWidth,H=s.clientHeight;if(!lastPts.length||!Wd){s.innerHTML='';$('cap').textContent='';return}
  const X=lastPts.map(p=>{const v=new Float32Array(p.v);const l=norm(v)||1;return v.map(x=>x/l)});
  const resIdx=lastPts.findIndex(p=>p.kind==='res'),nb=lastPts.map((p,i)=>p.kind==='nb'?i:-1).filter(i=>i>=0);
  // rank every word on the map, the formula's own included, or one of them could look closer or farther than it is
  const cos=X.map(x=>x.reduce((s,v,j)=>s+v*X[resIdx][j],0)),near=X.map((_,i)=>i).filter(i=>i!==resIdx).sort((a,b)=>cos[b]-cos[a]);
  const ins=lastPts.map((p,i)=>p.kind==='in'?i:-1).filter(i=>i>=0);
  if(!lastPlane||lastPlane.pts!==lastPts)lastPlane={pts:lastPts,...orderPlane(X,resIdx,near,mapVectors(ins,nb,resIdx))};
  const {C,kept,prefix}=lastPlane;
  $('cap').textContent=nb.length>1?`${prefix===near.length?`All ${near.length} words here, the formula's own included, are in their true order of closeness to the result.`:`This view keeps the true order of the ${prefix} closest of ${near.length} words to the result, the formula's own included, and ${Math.floor(kept*100)}% of the ranking (top-weighted).`} Directions between words are approximate. ${PLAIN?'Hue: the direction in the plane of the space\'s top two principal components.':'A word\'s color comes from its place in the space, so similar words usually look alike.'}`:'';
  const xs=C.map(c=>c[0]),ys=C.map(c=>c[1]);
  const pad=Wd<520?26:36,x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const scale=Math.min((Wd-pad*2-80)/((x1-x0)||1),(H-pad*2)/((y1-y0)||1)),ox=(Wd-80-(x1-x0)*scale)/2,oy=(H-(y1-y0)*scale)/2;
  const sx=v=>ox+(v-x0)*scale,sy=v=>oy+(v-y0)*scale;
  const pts=lastPts.map((p,i)=>({...p,X:sx(C[i][0]),Y:sy(C[i][1]),r:p.kind==='res'?11:p.kind==='in'?6:5,h:hueOf(p.v)}));
  const res=pts[resIdx];let h='<defs><radialGradient id="soap" style="--wc:oklch(var(--bl) var(--bc) '+res.h+')"><stop offset=".35" stop-color="var(--wc)" stop-opacity=".12"/><stop offset=".8" stop-color="var(--wc)" stop-opacity=".45"/><stop offset="1" stop-color="var(--wc)" stop-opacity=".9"/></radialGradient></defs>';
  const from=p=>`--h:${p.h};--dx:${(res.X-p.X).toFixed(1)}px;--dy:${(res.Y-p.Y).toFixed(1)}px`; // new dots start from the result
  if(nb.length){const R=Math.hypot(pts[nb[0]].X-res.X,pts[nb[0]].Y-res.Y);h+=`<circle cx="${res.X}" cy="${res.Y}" r="${R}" fill="none" stroke="var(--mute)" stroke-opacity=".45" stroke-dasharray="1 5" stroke-linecap="round"/>`}
  for(const p of pts)if(p.kind==='in')h+=`<line x1="${p.X}" y1="${p.Y}" x2="${res.X}" y2="${res.Y}" class="flow" style="--h:${p.h}"/>`;
  const boxes=pts.map(p=>[p.X-p.r,p.Y-p.r,p.X+p.r,p.Y+p.r]);
  const hit=b=>b[0]<2||b[2]>Wd-2||b[1]<2||b[3]>H-2||boxes.some(o=>b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]);
  const rank={res:0,in:1,nb:2},order=[...pts].sort((a,b)=>rank[a.kind]-rank[b.kind]);
  let labels='';
  for(const p of order){
    const w=p.label.length*(p.kind==='nb'?6.8:7.4)+2,hh=15,g=p.r+4;
    const cand=[];
    for(const f of [1,2.2,3.6])cand.push([p.X+g*f,p.Y-hh/2],[p.X-g*f-w,p.Y-hh/2],[p.X-w/2,p.Y-g*f-hh],[p.X-w/2,p.Y+g*f],[p.X+g*f,p.Y-hh-2*f],[p.X+g*f,p.Y+2*f],[p.X-g*f-w,p.Y-hh-2*f],[p.X-g*f-w,p.Y+2*f]);
    const cost=b=>{let c=0;if(b[0]<2)c+=(2-b[0])*hh;if(b[2]>Wd-2)c+=(b[2]-Wd+2)*hh;if(b[1]<2)c+=(2-b[1])*w;if(b[3]>H-2)c+=(b[3]-H+2)*w;
      for(const o of boxes){const ox=Math.min(b[2],o[2])-Math.max(b[0],o[0]),oy=Math.min(b[3],o[3])-Math.max(b[1],o[1]);if(ox>0&&oy>0)c+=ox*oy}return c};
    let pick=null,best=Infinity,far=false;
    cand.forEach(([x,y],q)=>{const b=[x,y,x+w,y+hh],c=cost(b)+q*0.01;if(c<best){best=c;pick=b;far=q>=8}});
    boxes.push(pick);
    if(far){const cx=Math.max(pick[0],Math.min(p.X,pick[2])),cy=Math.max(pick[1],Math.min(p.Y,pick[3]));labels+=`<line x1="${p.X}" y1="${p.Y}" x2="${cx}" y2="${cy}" stroke="var(--mute)" stroke-opacity=".5"/>`}
    labels+=`<text data-w="${esc(p.label)}" x="${pick[0]}" y="${pick[1]+11.5}" ${p.kind!=='nb'?'font-weight="600"':''}>${esc(p.label)}</text>`;
  }
  for(const p of pts){const c=(r,cls)=>`<circle class="${cls}" cx="${p.X}" cy="${p.Y}" r="${r}"/>`;
    h+=`<g class="dot" data-w="${esc(p.label)}" style="${from(p)}">${p.kind==='res'?c(p.r*2,'halo'):c(12,'hit')}${c(p.r,'m-'+p.kind)}<title>${esc(p.label)}</title></g>`}
  s.innerHTML=h+labels;
}
const ro=new ResizeObserver(()=>draw());ro.observe($('fig'));

// ---------- result lists ----------
const senseTag=i=>SP.kind==='sense'?`<span class="pos">${POSNAME[SP.pos[i]]}</span>`:'';
const head=(what,score,tip)=>`<li class="hd"><span class="n">#</span><span>${what}</span><span></span><span class="s" title="${esc(tip)}">${score}</span></li>`;
const rows=list=>list.map((r,n)=>`<li data-w="${esc(r.w)}" style="--h:${hueAt(r.i)};--i:${n}"><span class="n">${n+1}</span><span class="w"><button type="button" data-i="${r.i}">${esc(r.w)}</button>${senseTag(r.i)}</span><span class="b"><i style="width:${Math.max(0,r.s)*100}%"></i></span><span class="s">${r.s.toFixed(3)}</span>${SP.kind==='sense'?`<span class="per">${esc(short(SP.gloss(r.lead),110))}</span>`:''}</li>`).join('');
const unitWord=()=>SP.kind==='sense'?'Sense':'Word';

// ---------- formula ----------
let F1,F2,F3;
function run1(){
  const m=$('m1');m.className='msg';m.textContent='';
  const src=F1.value;if(!PLAIN)try{localStorage.setItem('wa-expr-'+SP.id,src)}catch(e){}
  const segs=F1.segments();$('tab-formula').classList.remove('nomap');
  deepFocus(null);
  if(!src.trim()){$('r1').innerHTML='';$('sc1').innerHTML='';lastPts=[];draw();return}
  try{
    const {val,used,items}=evaluate(segs);
    $('tab-formula').classList.toggle('nomap',!(val.v instanceof Float32Array));
    if(!(val.v instanceof Float32Array)){$('r1').innerHTML='';$('sc1').innerHTML=`<div class="lab">Value</div><div class="scalar">${Number.isFinite(val.v)?val.v.toFixed(4):esc(val.v)}</div>`;lastPts=[];draw();return}
    $('sc1').innerHTML='';
    const k=+$('k').value,hide=$('hide').checked,all=results(val.v,Math.max(k,8)+used.size,new Set(),SP.kind==='word'&&!$('rare1').checked?SP.common:SP.N);
    const isUsed=r=>r.ids.some(i=>used.has(i)),res=(hide?all.filter(r=>!isUsed(r)):all).slice(0,k),nbs=all.filter(r=>!isUsed(r)).slice(0,8),ex=hide?used:new Set();
    for(const id of ['r1','r2','r3'])$(id).classList.toggle('one',k===1);
    $('r1').innerHTML=head(unitWord(),'Cosine to result','Cosine similarity between this result and the computed vector; 1 means the same direction.')+rows(res);
    m.textContent=`Result vector length ${norm(val.v).toFixed(3)} · ${hide?'formula words hidden from the list':'formula words shown in the list'}`;
    lastPts=[...items.slice(0,8).map(x=>({label:x.label,v:x.v,kind:'in'})),{label:'result',v:val.v,kind:'res'},...nbs.map(r=>({label:r.w,v:row(r.i),kind:'nb'}))];
    draw();deepFocus(val.v,lastPts.filter(p=>p.kind==='in'),lastPts.filter(p=>p.kind==='nb'));
  }catch(e){m.className='msg err';m.textContent=e.message;$('r1').innerHTML='';lastPts=[];draw()}
}

// ---------- controls ----------
F1=new TokenField($('expr'),{type:fieldType,onSubmit:run1,avg:true});
$('ex').addEventListener('click',e=>{const b=e.target.closest('button');if(b){F1.value=EXAMPLES[SP.kind].f[+b.dataset.k];run1()}});
$('f1').addEventListener('submit',e=>{e.preventDefault();F1.commit(false);run1()});
for(const id of ['hide','rare1'])$(id).addEventListener('change',run1);
$('r1').addEventListener('click',e=>{const b=e.target.closest('button[data-i]');if(b)F1.append(+b.dataset.i)});
