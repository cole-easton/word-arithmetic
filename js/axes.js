// The Axes tab.
let FXL,FXR,FYL,FYR,FW;
// An end box holds one or more formulas separated by top-level commas; the end is their average.
function splitTop(segs){
  const parts=[[]];let depth=0;
  for(const g of segs){
    if(g.k!=='text'){parts[parts.length-1].push(g);continue}
    let cur='';
    for(const ch of g.t){
      if(ch==='(')depth++;else if(ch===')')depth--;
      if(ch===','&&depth===0){if(cur)parts[parts.length-1].push({k:'text',t:cur});cur='';parts.push([]);continue}
      cur+=ch;
    }
    if(cur)parts[parts.length-1].push({k:'text',t:cur});
  }
  return parts.filter(p=>p.some(g=>g.k!=='text'||g.t.trim()));
}
const segText=segs=>segs.map(g=>g.k==='text'?g.t:g.k==='avg'?'μ':g.k==='word'?g.w.replace(/_/g,' '):itemLabel(g.w,g.ids)).join('').replace(/\s+/g,' ').replace(/\s*-\s*/g,' − ').trim();
function endOf(f){
  const segs=f.segments(),bad=strayWords(segs);if(bad.length)throw new Error(strayError(bad,f.type));
  // a part with no operators at all ("woman she her girl") is a list too: each bubble counts as its own item
  const parts=splitTop(segs).flatMap(p=>p.every(g=>g.k!=='text'||!g.t.trim())?p.filter(g=>g.k!=='text').map(g=>[g]):[p]);
  if(!parts.length)return null;
  const m=new Float32Array(SP.D),items=[];
  for(const p of parts){const {val,items:its}=evaluate(p);if(!(val.v instanceof Float32Array))throw new Error(`"${segText(p)}" is a number, not a direction.`);
    for(let j=0;j<SP.D;j++)m[j]+=val.v[j]/parts.length;items.push(...its)}
  return{v:m,items,label:parts.map(segText).join(', ')};
}
function axisOf(Lf,Rf){ // the direction from the left (bottom) end to the right (top) end
  const L=endOf(Lf),R=endOf(Rf);
  if(!L&&!R)return null;
  if(!L||!R)throw new Error('An axis needs something at both ends.');
  const d=R.v.map((x,j)=>x-L.v[j]),n=norm(d);
  if(!(n>1e-9))throw new Error('The two ends are the same, so there is no direction.');
  const seen=new Set(),items=[...L.items,...R.items].filter(x=>!seen.has(x.label)&&seen.add(x.label));
  return{v:d.map(x=>x/n),items,pos:[R.label],neg:[L.label]};
}
// typical range of the two coefficients over ordinary words
function bandPair(x,y,c){
  const key=SP.id+'|'+x.slice(0,6).join()+'|'+y.slice(0,6).join();if(BAND.has(key))return BAND.get(key);
  const K=Math.min(20000,SP.N),d=1-c*c;let s1=0,q1=0,s2=0,q2=0;
  for(let r=0;r<K;r++){const b1=dotRow(r,x),b2=dotRow(r,y),a=(b1-c*b2)/d,b=(b2-c*b1)/d;s1+=a;q1+=a*a;s2+=b;q2+=b*b}
  const m1=s1/K,m2=s2/K,out=[{m:m1,sd:Math.sqrt(Math.max(0,q1/K-m1*m1))},{m:m2,sd:Math.sqrt(Math.max(0,q2/K-m2*m2))}];
  BAND.set(key,out);return out;
}
const BAND=new Map();
function band(a){ // where ordinary entries fall along unit direction a
  const key=SP.id+'|'+a.slice(0,6).join();if(BAND.has(key))return BAND.get(key);
  const K=Math.min(20000,SP.N);let s=0,s2=0;for(let r=0;r<K;r++){const x=dotRow(r,a);s+=x;s2+=x*x}
  const m=s/K,out={m,sd:Math.sqrt(Math.max(0,s2/K-m*m))};if(BAND.size>50)BAND.clear();BAND.set(key,out);return out;
}
function itemsOf(field){
  const segs=field.segments(),items=[],seen=new Set();
  for(const g of segs){let it=null;
    if(g.k==='sense'&&SP.kind==='sense')it={ids:g.ids,label:itemLabel(g.w,g.ids)};
    else if(g.k==='word'&&SP.kind==='word'){const i=SP.index(g.w);if(i!==undefined)it={ids:[i],label:g.w}}
    if(it){const key=it.ids.join();if(!seen.has(key)){seen.add(key);it.v=meanVec(it.ids);items.push(it)}}}
  return{items,bad:strayWords(segs)};
}
let axState=null;
// Two ways to give a word coordinates once its shadow (projection) on the plane of the two directions is found:
//  "parallel" (coefficients): shadow = a x̂ + b ŷ; with c = x̂·ŷ, a = (w·x̂ − c w·ŷ)/(1 − c²), b = (w·ŷ − c w·x̂)/(1 − c²).
//  "perpendicular" (cosines): p = w·x̂ and q = w·ŷ, where the shadow's perpendicular lands on each axis.
// On screen x̂ is drawn as (1, 0) and ŷ at angle θ: its true angle, or 90° for right-angled axes.
function runAxes(){
  const m=$('m4');m.className='msg';m.textContent='';axState=null;
  try{
    const X=axisOf(FXL,FXR);if(!X){$('asvg').innerHTML='';$('atab').innerHTML='';$('acap').textContent='';m.textContent='Enter words at both ends of the horizontal axis.';return}
    const Y=axisOf(FYL,FYR);let c=0;
    if(Y){c=Y.v.reduce((s,x,j)=>s+x*X.v[j],0);if(1-c*c<1e-6)throw new Error('The two axes point the same way, so they don\'t span a plane.')}
    $('aperp').disabled=!Y;
    const {items,bad}=itemsOf(FW);
    if(bad.length){m.className='msg err';m.textContent=strayError(bad,FW.type)}
    const mk=(it,kind)=>{const p=cos(it.v,X.v),q=Y?cos(it.v,Y.v):0;return{label:it.label,kind,p,q,a:Y?(p-c*q)/(1-c*c):p,b:Y?(q-c*p)/(1-c*c):0}};
    const pts=items.map(it=>mk(it,'w'));
    if($('aref').checked)for(const it of [...X.items,...(Y?Y.items:[])])if(!pts.some(p=>p.label===it.label))pts.push(mk(it,'ref'));
    if(!pts.length){$('asvg').innerHTML='';$('atab').innerHTML='';m.textContent=m.textContent||'Add some words to place.';return}
    axState={X,Y,c,pts,th0:Math.acos(Math.max(-1,Math.min(1,c))),coefBands:Y?bandPair(X.v,Y.v,c):[band(X.v)],cosBands:[band(X.v),Y?band(Y.v):null]};
    axState.view=axTarget();
    drawAxes();axTable();
  }catch(e){m.className='msg err';m.textContent=e.message;$('asvg').innerHTML='';$('atab').innerHTML='';$('acap').textContent=''}
}
const axTarget=()=>({th:$('aperp').checked?Math.PI/2:axState.th0,m:0});
const readVals=(p,m)=>m?[p.p,p.q]:[p.a,p.b];
const axBands=m=>m?axState.cosBands:axState.coefBands;
function axTable(){
  if(!axState)return;
  const {Y,pts}=axState,m=0,[bx,by]=Y?axBands(m):axState.cosBands;
  const z=(v,b)=>{const s=(v-b.m)/(b.sd||1);return `${s>=0?'+':'−'}${Math.abs(s).toFixed(1)}σ`};
  const ws=pts.filter(p=>p.kind==='w').map(p=>({p,v:readVals(p,m)})).sort((A,B)=>B.v[0]-A.v[0]);
  $('atab').innerHTML=`<thead><tr><th>#</th><th>${SP.kind==='sense'?'Sense':'Word'}</th><th>Horizontal</th>${Y?'<th>Vertical</th>':''}</tr></thead><tbody>`+
    ws.map(({p,v},k)=>`<tr><td>${k+1}</td><td>${esc(p.label)}</td><td>${v[0].toFixed(3)} <span style="color:var(--mute)">(${z(v[0],bx)})</span></td>${Y?`<td>${v[1].toFixed(3)} <span style="color:var(--mute)">(${z(v[1],by)})</span></td>`:''}</tr>`).join('')+'</tbody>';
  const deg=(axState.th0*180/Math.PI).toFixed(0);
  $('acap').textContent=PLAIN?`Band: the mean ± 1σ of the 20,000 most common words; the table's σ columns are each word's distance from that mean.`+(!Y?'':` The directions meet at ${deg}°${$('aperp').checked?'; drawn at right angles':''}.`):`The shaded band is the typical range: where about two thirds of ordinary words fall (the average ± 1 standard deviation σ of the 20,000 most common words). A word inside it leans no more than an ordinary word does; the σ values in the table say how far outside it each word is.`+
    (!Y?'':` Each dot is a word's shadow on the flat plane through the two directions, which meet at ${deg}°${$('aperp').checked?'; here the axes are drawn at right angles, which skews the whole picture, dots and bands together':'; here they are drawn at that true angle, so this is the actual shadow'}. A dot is reached by going some amount along the horizontal direction, then some amount parallel to the vertical one; those amounts are its coordinates. When the two directions overlap, they share the credit, so the numbers mostly show how the directions differ. Each band runs parallel to the other axis, because along such a line that coordinate stays the same. Hover a dot to see its reading lines.`);
}
function nice(lo,hi,n){const span=hi-lo||1,step0=span/n,mag=10**Math.floor(Math.log10(step0)),step=[1,2,5,10].map(f=>f*mag).find(s=>span/s<=n)||mag*10;const out=[];for(let v=Math.ceil(lo/step)*step;v<=hi+1e-9;v+=step)out.push(+v.toFixed(6));return out}
// position of a word on screen (in plane units) for drawn angle th and reading mix m (0 parallel, 1 perpendicular)
function axPos(p,th,m){const ct=Math.cos(th),st=Math.sin(th);const P0=[p.a+p.b*ct,p.b*st],P1=[p.p,(p.q-p.p*ct)/st];return[P0[0]*(1-m)+P1[0]*m,P0[1]*(1-m)+P1[1]*m]}
function drawPlane(view,lite){
  const s=$('asvg'),Wd=s.clientWidth,H=s.clientHeight,{X,Y,pts}=axState,d=[Math.cos(view.th),Math.sin(view.th)],n=[-d[1],d[0]],pad=Wd<520?22:30,top=26,bot=24;
  const PP=pts.map(p=>axPos(p,view.th,view.m)),us=PP.map(q=>q[0]),vs=PP.map(q=>q[1]);
  let u0=Math.min(0,...us),u1=Math.max(0,...us),v0=Math.min(0,...vs),v1=Math.max(0,...vs);
  const mu=(u1-u0)*0.12||0.05,mv=(v1-v0)*0.12||0.05;u0-=mu;u1+=mu;v0-=mv;v1+=mv;
  const k=Math.min((Wd-2*pad)/(u1-u0),(H-top-bot)/(v1-v0)),ox=pad+((Wd-2*pad)-(u1-u0)*k)/2-u0*k,oy=top+((H-top-bot)-(v1-v0)*k)/2+v1*k;
  const sx=u=>ox+u*k,sy=v=>oy-v*k,P2=(u,v)=>`${sx(u).toFixed(1)},${sy(v).toFixed(1)}`,L=10*Math.max(u1-u0,v1-v0);
  const at=(a,b)=>P2(a+b*d[0],b*d[1]); // the point a x̂ + b ŷ
  let g=`<defs><clipPath id="aclip"><rect x="0" y="0" width="${Wd}" height="${H}"/></clipPath></defs><g clip-path="url(#aclip)">`;
  { // typical ranges: each band's edges are lines where that reading is constant. Parallel readings: edges parallel
    // to the other axis. Perpendicular readings: edges perpendicular to the band's own axis. Mid-animation, morph.
    const corners=(mode)=>{const [bx,by]=axBands(mode),a0=bx.m-bx.sd,a1=bx.m+bx.sd,b0=by.m-by.sd,b1=by.m+by.sd,pt=(a,b)=>[a+b*d[0],b*d[1]];
      return mode?[[[a0,-L],[a1,-L],[a1,L],[a0,L]],[[d[0]*b0+n[0]*L,d[1]*b0+n[1]*L],[d[0]*b0-n[0]*L,d[1]*b0-n[1]*L],[d[0]*b1-n[0]*L,d[1]*b1-n[1]*L],[d[0]*b1+n[0]*L,d[1]*b1+n[1]*L]]]
        :[[pt(a0,-L),pt(a1,-L),pt(a1,L),pt(a0,L)],[pt(-L,b0),pt(L,b0),pt(L,b1),pt(-L,b1)]]};
    const A=corners(0),B=corners(1),mm=view.m;
    for(let q=0;q<2;q++)g+=`<polygon points="${A[q].map((c0,r)=>P2(c0[0]*(1-mm)+B[q][r][0]*mm,c0[1]*(1-mm)+B[q][r][1]*mm)).join(' ')}" fill="var(--acc)" opacity=".09"/>`;
  }
  g+=`<line x1="0" y1="${sy(0)}" x2="${Wd}" y2="${sy(0)}" stroke="var(--mute)" stroke-opacity=".7"/>`;
  g+=`<line x1="${sx(-d[0]*L)}" y1="${sy(-d[1]*L)}" x2="${sx(d[0]*L)}" y2="${sy(d[1]*L)}" stroke="var(--mute)" stroke-opacity=".7"/>`;
  {const span=Math.max(u1-u0,v1-v0);
    for(const t of nice(-span,span,Wd<520?6:10)){if(!t)continue;
      const X0=sx(t);if(X0>4&&X0<Wd-4)g+=`<line x1="${X0}" y1="${sy(0)-3}" x2="${X0}" y2="${sy(0)+3}" stroke="var(--mute)"/><text x="${X0}" y="${sy(0)+14}" text-anchor="middle" fill="var(--mute)" font-size="10">${t}</text>`;
      const YX=sx(d[0]*t),YY=sy(d[1]*t);if(YX>4&&YX<Wd-4&&YY>4&&YY<H-4)g+=`<line x1="${YX-3*n[0]}" y1="${YY+3*n[1]}" x2="${YX+3*n[0]}" y2="${YY-3*n[1]}" stroke="var(--mute)"/><text x="${YX+6}" y="${YY+3}" fill="var(--mute)" font-size="10">${t}</text>`;}}
  g+='</g>';
  const endL=X.neg.length?'← '+X.neg.join(', '):'',endR=X.pos.length?X.pos.join(', ')+' →':'';
  g+=`<text x="4" y="${H-6}" fill="var(--ink)" font-size="12" font-weight="500">${esc(short(endL,38))}</text><text x="${Wd-4}" y="${H-6}" text-anchor="end" fill="var(--ink)" font-size="12" font-weight="500">${esc(short(endR,38))}</text>`;
  const exitT=sg=>{const lim=(c0,dc,lo,hi)=>dc>1e-9?(hi-c0)/dc:dc<-1e-9?(lo-c0)/dc:1e9;return Math.min(lim(sx(0),sg*d[0]*k,pad,Wd-pad),lim(sy(0),-sg*d[1]*k,top,H-bot))};
  const tp=exitT(1),tn=exitT(-1),TX=sx(0)+d[0]*k*tp,TY=sy(0)-d[1]*k*tp,NX=sx(0)-d[0]*k*tn,NY=sy(0)+d[1]*k*tn;
  const anc=x=>x>Wd*0.7?'end':x<Wd*0.3?'start':'middle';
  g+=`<text x="${Math.min(Wd-4,Math.max(4,TX))}" y="${Math.max(12,TY-6)}" text-anchor="${anc(TX)}" fill="var(--ink)" font-size="12" font-weight="500">${esc(short(Y.pos.join(', ')+' ↑',34))}</text>`;
  if(Y.neg.length)g+=`<text x="${Math.min(Wd-4,Math.max(4,NX))}" y="${Math.min(H-22,NY+14)}" text-anchor="${anc(NX)}" fill="var(--ink)" font-size="12" font-weight="500">${esc(short('↓ '+Y.neg.join(', '),34))}</text>`;
  const PT=pts.map((p,i)=>({...p,i,X:sx(PP[i][0]),Y:sy(PP[i][1]),r:p.kind==='ref'?5:4}));
  let lab='';
  if(lite&&axState.labOff){ // during an animation, labels ride along with their dots
    for(const p of PT){const o=axState.labOff[p.i];if(o)lab+=`<text x="${p.X+o[0]}" y="${p.Y+o[1]}" ${p.kind==='ref'?'fill="var(--word)" font-weight="500"':''}>${esc(p.label)}</text>`}
  }else{
    const boxes=PT.map(p=>[p.X-p.r,p.Y-p.r,p.X+p.r,p.Y+p.r]);axState.labOff=[];
    for(const p of [...PT].sort((A,B)=>A.X-B.X)){
      const w=p.label.length*7+4,hh=15,cand=[];for(const f of [1,2.2,3.6]){const gg=(p.r+4)*f;cand.push([p.X+gg,p.Y-hh/2],[p.X-gg-w,p.Y-hh/2],[p.X-w/2,p.Y-gg-hh],[p.X-w/2,p.Y+gg])}
      const cost=b=>{let c=0;if(b[0]<0)c+=-b[0]*hh;if(b[2]>Wd)c+=(b[2]-Wd)*hh;if(b[1]<0)c+=-b[1]*w;if(b[3]>H)c+=(b[3]-H)*w;for(const o of boxes){const ox2=Math.min(b[2],o[2])-Math.max(b[0],o[0]),oy2=Math.min(b[3],o[3])-Math.max(b[1],o[1]);if(ox2>0&&oy2>0)c+=ox2*oy2}return c};
      let best=null,bc=Infinity;cand.forEach(([x,y],q)=>{const b=[x,y,x+w,y+hh],c=cost(b)+q*0.01;if(c<bc){bc=c;best=b}});boxes.push(best);
      const cx=Math.max(best[0],Math.min(p.X,best[2])),cy=Math.max(best[1],Math.min(p.Y,best[3]));
      if(Math.hypot(cx-p.X,cy-p.Y)>p.r+6)lab+=`<line x1="${p.X}" y1="${p.Y}" x2="${cx}" y2="${cy}" stroke="var(--mute)" stroke-opacity=".5"/>`;
      axState.labOff[p.i]=[best[0]+2-p.X,best[1]+11.5-p.Y];
      lab+=`<text x="${best[0]+2}" y="${best[1]+11.5}" ${p.kind==='ref'?'fill="var(--word)" font-weight="500"':''}>${esc(p.label)}</text>`;
    }
  }
  for(const p of PT)g+=`<circle data-i="${p.i}" cx="${p.X}" cy="${p.Y}" r="${p.r+3}" fill="transparent"/><circle cx="${p.X}" cy="${p.Y}" r="${p.r}" fill="${p.kind==='ref'?'var(--word)':'var(--acc)'}" stroke="var(--card)" stroke-width="1.5" pointer-events="none"/>`;
  s.innerHTML=g+lab+'<g id="ahov" pointer-events="none"></g>';
  s.onpointerover=lite?null:e=>{const c=e.target.closest('circle[data-i]');if(!c)return;const p=pts[+c.dataset.i],[U,V]=PP[+c.dataset.i],[A,B]=readVals(p,view.m);
    // parallel: feet at A x̂ and B ŷ along lines parallel to the other axis; perpendicular: perpendicular feet on each axis
    const fx=view.m?[U,0]:[A,0],t=U*d[0]+V*d[1],fy=view.m?[t*d[0],t*d[1]]:[B*d[0],B*d[1]];
    $('ahov').innerHTML=`<line x1="${sx(U)}" y1="${sy(V)}" x2="${sx(fx[0])}" y2="${sy(0)}" stroke="var(--acc)" stroke-dasharray="3 3"/><line x1="${sx(U)}" y1="${sy(V)}" x2="${sx(fy[0])}" y2="${sy(fy[1])}" stroke="var(--word)" stroke-dasharray="3 3"/>`+
      `<text x="${sx(fx[0])+5}" y="${sy(0)+(V>0?-6:28)}" font-size="11" fill="var(--acc)" font-weight="500">${A.toFixed(2)}</text><text x="${sx(fy[0])-6}" y="${sy(fy[1])-4}" text-anchor="end" font-size="11" fill="var(--word)" font-weight="500">${B.toFixed(2)}</text>`};
  s.onpointerout=e=>{if(e.target.closest('circle[data-i]'))$('ahov').innerHTML=''};
}
let axAnim=0;
function axAnimate(){ // tween the drawn angle and the reading between the current view and the new one
  if(!axState||!axState.Y){runAxes();return}
  axTable();
  const from={...axState.view},to=axTarget();axState.view=to;cancelAnimationFrame(axAnim);
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){drawPlane(to,false);return}
  const t0=performance.now(),T=550,ease=x=>x<.5?2*x*x:1-(-2*x+2)**2/2;
  const step=now=>{const f=Math.min(1,(now-t0)/T),e=ease(f),v={th:from.th+(to.th-from.th)*e,m:from.m+(to.m-from.m)*e};
    if(f<1){drawPlane(v,true);axAnim=requestAnimationFrame(step)}else drawPlane(to,false)};
  axAnim=requestAnimationFrame(step);
}
function drawAxes(){
  const s=$('asvg'),Wd=s.clientWidth,H=s.clientHeight;if(!axState||!Wd){s.innerHTML='';return}
  if(axState.Y)return drawPlane(axState.view,false);
  s.onpointerover=s.onpointerout=null;
  const {X,Y}=axState,pts=axState.pts.map(p=>({...p,x:p.p,y:0})),bx=axState.cosBands[0],by=null,one=!Y,pl=Wd<520?14:20,pr=pl,pt=one?20:34,pb=one?20:40;
  let x0=Math.min(...pts.map(p=>p.x),bx.m-bx.sd),x1=Math.max(...pts.map(p=>p.x),bx.m+bx.sd),padx=(x1-x0)*0.08||0.05;x0-=padx;x1+=padx;
  let y0=0,y1=0;if(!one){y0=Math.min(...pts.map(p=>p.y),by.m-by.sd);y1=Math.max(...pts.map(p=>p.y),by.m+by.sd);const pady=(y1-y0)*0.08||0.05;y0-=pady;y1+=pady}
  const sx=v=>pl+(v-x0)/(x1-x0)*(Wd-pl-pr),sy=v=>one?H/2:H-pb-(v-y0)/(y1-y0)*(H-pt-pb);
  let g='';
  // noise band(s)
  g+=`<rect x="${sx(bx.m-bx.sd)}" y="${one?H/2-26:pt}" width="${sx(bx.m+bx.sd)-sx(bx.m-bx.sd)}" height="${one?52:H-pt-pb}" fill="var(--acc)" opacity=".09"/>`;
  if(!one)g+=`<rect x="${pl}" y="${sy(by.m+by.sd)}" width="${Wd-pl-pr}" height="${sy(by.m-by.sd)-sy(by.m+by.sd)}" fill="var(--acc)" opacity=".09"/>`;
  // axes lines and ticks
  const ax=sy(one?0:Math.max(y0,Math.min(y1,0))),ay=sx(Math.max(x0,Math.min(x1,0)));
  g+=`<line x1="${pl}" y1="${ax}" x2="${Wd-pr}" y2="${ax}" stroke="var(--mute)" stroke-opacity=".6"/>`;
  if(!one)g+=`<line x1="${ay}" y1="${pt}" x2="${ay}" y2="${H-pb}" stroke="var(--mute)" stroke-opacity=".6"/>`;
  for(const v of nice(x0,x1,Wd<520?4:7))g+=`<line x1="${sx(v)}" y1="${ax-3}" x2="${sx(v)}" y2="${ax+3}" stroke="var(--mute)"/><text x="${sx(v)}" y="${one?H-6:H-pb+16}" text-anchor="middle" fill="var(--mute)" font-size="11">${v}</text>`;
  if(!one)for(const v of nice(y0,y1,6))g+=`<line x1="${ay-3}" y1="${sy(v)}" x2="${ay+3}" y2="${sy(v)}" stroke="var(--mute)"/><text x="${pl+2}" y="${sy(v)-3}" fill="var(--mute)" font-size="11">${v}</text>`;
  // end labels
  const endL=X.neg.length?'← '+X.neg.join(', '):'',endR=X.pos.length?X.pos.join(', ')+' →':'';
  g+=`<text x="${pl}" y="${one?14:H-6}" fill="var(--ink)" font-size="12" font-weight="500">${esc(short(endL,40))}</text><text x="${Wd-pr}" y="${one?14:H-6}" text-anchor="end" fill="var(--ink)" font-size="12" font-weight="500">${esc(short(endR,40))}</text>`;
  if(!one){g+=`<text x="${ay+6}" y="${pt-18}" fill="var(--ink)" font-size="12" font-weight="500">${esc(short(Y.pos.join(', ')+' ↑',40))}</text>`;if(Y.neg.length)g+=`<text x="${ay+6}" y="${H-pb-6}" fill="var(--ink)" font-size="12" font-weight="500">${esc(short('↓ '+Y.neg.join(', '),40))}</text>`}
  // points and labels
  const P=pts.map(p=>({...p,X:sx(p.x),Y:sy(p.y),r:p.kind==='ref'?5:4}));
  const boxes=P.map(p=>[p.X-p.r,p.Y-p.r,p.X+p.r,p.Y+p.r]);let lab='';
  const order=[...P].sort((a,b)=>a.X-b.X);
  for(const p of order){
    const w=p.label.length*7+4,hh=15;let cand=[];
    if(one){for(let lv=1;lv<=8;lv++){const dy=lv*17;cand.push([p.X-w/2,p.Y-8-dy],[p.X-w/2,p.Y+8+dy-hh])}}
    else for(const f of [1,2.2,3.6]){const gg=(p.r+4)*f;cand.push([p.X+gg,p.Y-hh/2],[p.X-gg-w,p.Y-hh/2],[p.X-w/2,p.Y-gg-hh],[p.X-w/2,p.Y+gg])}
    const cost=b=>{let c=0;if(b[0]<0)c+=-b[0]*hh;if(b[2]>Wd)c+=(b[2]-Wd)*hh;if(b[1]<0)c+=-b[1]*w;if(b[3]>H)c+=(b[3]-H)*w;for(const o of boxes){const ox=Math.min(b[2],o[2])-Math.max(b[0],o[0]),oy=Math.min(b[3],o[3])-Math.max(b[1],o[1]);if(ox>0&&oy>0)c+=ox*oy}return c};
    let best=null,bc=Infinity;cand.forEach(([x,y],q)=>{const b=[x,y,x+w,y+hh],c=cost(b)+q*0.01;if(c<bc){bc=c;best=b}});boxes.push(best);
    const cx=Math.max(best[0],Math.min(p.X,best[2])),cy=Math.max(best[1],Math.min(p.Y,best[3]));
    if(Math.hypot(cx-p.X,cy-p.Y)>p.r+6)lab+=`<line x1="${p.X}" y1="${p.Y}" x2="${cx}" y2="${cy}" stroke="var(--mute)" stroke-opacity=".5"/>`;
    lab+=`<text x="${best[0]+2}" y="${best[1]+11.5}" ${p.kind==='ref'?'fill="var(--word)" font-weight="500"':''}>${esc(p.label)}</text>`;
  }
  for(const p of P)g+=`<circle cx="${p.X}" cy="${p.Y}" r="${p.r}" fill="${p.kind==='ref'?'var(--word)':'var(--acc)'}" stroke="var(--card)" stroke-width="1.5"><title>${esc(p.label)}: ${p.x.toFixed(3)}${one?'':', '+p.y.toFixed(3)}</title></circle>`;
  s.innerHTML=g+lab;
}
const aro=new ResizeObserver(()=>drawAxes());aro.observe($('afig'));
const AXF=()=>[FXL,FXR,FYL,FYR,FW];
const setAxes=vals=>AXF().forEach((f,k)=>f.value=vals[k]||'');

// ---------- controls ----------
const axField=id=>{const f=new TokenField($(id),{type:fieldType,avg:id!=='aw',onChange:()=>{clearTimeout(axField.t);axField.t=setTimeout(runAxes,400)},onSubmit:runAxes});return f};
FXL=axField('axL');FXR=axField('axR');FYL=axField('ayL');FYR=axField('ayR');FW=axField('aw');
const axEx=()=>SP.kind==='sense'?AX_EX_S:AX_EX;
$('aex').addEventListener('click',e=>{const b=e.target.closest('button');if(b){setAxes(axEx()[+b.dataset.k].slice(1));runAxes()}});
$('aclear').addEventListener('click',()=>{setAxes([]);runAxes()});
$('aref').addEventListener('change',runAxes);
$('aperp').addEventListener('change',axAnimate);
