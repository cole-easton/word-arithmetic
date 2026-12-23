// The Formula tab, with the map and the result lists (other tabs use the lists too).
// ---------- map: a plane that keeps the order of closeness ----------
// Points are unit vectors. Work in the span of (point - result), choose an orthonormal 2-frame P that makes the
// projected distances from the result increase with rank (top ranks weighted most), with a little weight on spread.
// near: every other point, closest to the result first. Equally close points may come out in either order.
function orderPlane(X,resIdx,near){
  const n=X.length,D=X[0].length,base=X[resIdx];
  const Y=X.map(x=>x.map((v,j)=>v-base[j]));
  const B=[];for(const y of Y){const v=Float64Array.from(y);for(const b of B){let d=0;for(let j=0;j<D;j++)d+=v[j]*b[j];for(let j=0;j<D;j++)v[j]-=d*b[j]}const l=norm(v);if(l>1e-6)B.push(v.map(x=>x/l))}
  const k=B.length;if(k<2)return{C:Y.map(()=>[0,0]),kept:1,prefix:near.length};
  let C=Y.map(y=>B.map(b=>{let d=0;for(let j=0;j<D;j++)d+=y[j]*b[j];return d}));
  const sc=Math.sqrt(C.reduce((s,c)=>s+c.reduce((t,x)=>t+x*x,0),0)/n)||1;C=C.map(c=>c.map(x=>x/sc));
  const d2=Y.map(y=>y.reduce((s,v)=>s+v*v,0)),tied=(a,b)=>Math.abs(d2[a]-d2[b])<1e-5;
  const pairs=[];for(let a=0;a<near.length;a++)for(let b=a+1;b<near.length;b++)if(!tied(near[a],near[b]))pairs.push([near[a],near[b],1/(a+1)]);
  const wsum=pairs.reduce((s,p)=>s+p[2],0)||1;
  const proj=(P,c)=>[c.reduce((s,x,j)=>s+x*P[j][0],0),c.reduce((s,x,j)=>s+x*P[j][1],0)];
  const orth=P=>{const a=P.map(r=>r[0]),b=P.map(r=>r[1]);let la=Math.hypot(...a);a.forEach((x,j)=>a[j]=x/la);let d=a.reduce((s,x,j)=>s+x*b[j],0);b.forEach((x,j)=>b[j]=x-d*a[j]);let lb=Math.hypot(...b)||1;return a.map((x,j)=>[x,b[j]/lb])};
  const mean=C[0].map((_,j)=>C.reduce((s,c)=>s+c[j],0)/n);
  const score=P=>{const q=C.map(c=>{const [x,y]=proj(P,c);return x*x+y*y});let ok=0;for(const [a,b,w] of pairs)if(q[a]<q[b])ok+=w;
    let pre=0;for(let a=0;a<near.length;a++){let good=true;for(let b=0;b<a;b++)if(q[near[b]]>=q[near[a]]&&!tied(near[b],near[a]))good=false;if(!good)break;pre=a+1}
    const sp=C.reduce((s,c)=>{const [x,y]=proj(P,c.map((v,j)=>v-mean[j]));return s+x*x+y*y},0)/n;return{ok:pairs.length?ok/wsum:1,pre,sp}};
  const starts=[];
  {const S=Array.from({length:k},(_,i)=>Array.from({length:k},(_,j)=>C.reduce((s,c)=>s+(c[i]-mean[i])*(c[j]-mean[j]),0)));
   const pc=[];for(let t=0;t<2;t++){let v=Array.from({length:k},(_,i)=>Math.sin(i+1.3*t+1));for(let it=0;it<100;it++){let w=S.map(r=>r.reduce((s,x,j)=>s+x*v[j],0));for(const u of pc){const d=u.reduce((s,x,i)=>s+x*w[i],0);w=w.map((x,i)=>x-d*u[i])}const l=Math.hypot(...w)||1;v=w.map(x=>x/l)}pc.push(v)}
   starts.push(orth(pc[0].map((x,j)=>[x,pc[1][j]])))}
  let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647-.5};
  for(let s=0;s<14;s++)starts.push(orth(Array.from({length:k},()=>[rnd(),rnd()])));
  const tau=0.03,lam=0.08;let best=null,bestS=null;
  for(let P of starts){
    for(let it=0;it<220;it++){
      const q=C.map(c=>{const [x,y]=proj(P,c);return x*x+y*y});
      const coef=new Float64Array(n);
      for(const [a,b,w] of pairs){const z=(q[a]-q[b])/tau,s=1/(1+Math.exp(-z))*w/tau/wsum;coef[a]+=s;coef[b]-=s}
      const G=P.map(()=>[0,0]);
      C.forEach((c,i)=>{const [x,y]=proj(P,c),cm=c.map((v,j)=>v-mean[j]),[xm,ym]=proj(P,cm);
        for(let j=0;j<k;j++){G[j][0]+=2*coef[i]*c[j]*x-2*lam/n*cm[j]*xm;G[j][1]+=2*coef[i]*c[j]*y-2*lam/n*cm[j]*ym}});
      const g=Math.hypot(...G.flat())||1,eta=0.08/Math.max(1,g);
      P=orth(P.map((r,j)=>[r[0]-eta*G[j][0],r[1]-eta*G[j][1]]));
    }
    const s=score(P);if(!bestS||s.pre>bestS.pre||(s.pre===bestS.pre&&(s.ok>bestS.ok+1e-9||(Math.abs(s.ok-bestS.ok)<1e-9&&s.sp>bestS.sp)))){best=P;bestS=s}
  }
  return{C:C.map(c=>proj(best,c)),kept:bestS.ok,prefix:bestS.pre};
}
let lastPts=[];
function draw(){
  const s=$('svg'),Wd=s.clientWidth,H=s.clientHeight;if(!lastPts.length||!Wd){s.innerHTML='';$('cap').textContent='';return}
  const X=lastPts.map(p=>{const v=new Float32Array(p.v);const l=norm(v)||1;return v.map(x=>x/l)});
  const resIdx=lastPts.findIndex(p=>p.kind==='res'),nb=lastPts.map((p,i)=>p.kind==='nb'?i:-1).filter(i=>i>=0);
  // rank every word on the map, the formula's own included, or one of them could look closer or farther than it is
  const cos=X.map(x=>x.reduce((s,v,j)=>s+v*X[resIdx][j],0)),near=X.map((_,i)=>i).filter(i=>i!==resIdx).sort((a,b)=>cos[b]-cos[a]);
  const {C,kept,prefix}=orderPlane(X,resIdx,near);
  $('cap').textContent=nb.length>1?`${prefix===near.length?`All ${near.length} words here, the formula's own included, are in their true order of closeness to the result.`:`This view keeps the true order of the ${prefix} closest of ${near.length} words to the result, the formula's own included, and ${Math.floor(kept*100)}% of the ranking (top-weighted).`} ${PLAIN?'Hue: the direction in the plane of the space\'s top two principal components.':'A word\'s color comes from its place in the space, so similar words usually look alike.'}`:'';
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
