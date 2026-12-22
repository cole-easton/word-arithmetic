// The Plot tab.
let FQX,FQY,FQW,qLast=null;
const qVars=()=>{const s=new Set(['w']);s.kinds=new Map([['w','word']]);return s};
const plainText=(segs)=>segs.map(g=>g.k==='text'?g.t:g.k==='avg'?'μ':g.k==='var'?g.name:g.k==='word'?g.w.replace(/_/g,' '):itemLabel(g.w,g.ids)).join('').replace(/\s+/g,' ').trim();
function runPlot(){$('m8').className='msg';clearTimeout(runPlot.t);runPlot.t=setTimeout(runPlotNow,30)}
async function runPlotNow(){
  const run=runPlotNow.n=(runPlotNow.n||0)+1,kind=SP.id;
  const m=$('m8');m.className='msg';m.textContent='';qLast=null;
  const fail=e=>{m.className='msg err';m.textContent=e;$('qsvg').innerHTML='';$('qtab').innerHTML='';$('qcap').textContent=''};
  const sx=FQX.segments(),sy=FQY.segments();
  const has=segs=>segs.some(g=>g.k!=='text'||g.t.trim());
  if(!has(sx)){fail('Enter a formula in w for the horizontal axis, e.g. sim(w, hot).');m.className='msg';return}
  let ctx,fx,fy=null;
  try{
    for(const segs of [sx,sy]){const bad=strayWords(segs).filter(w=>w!=='w');if(bad.length)throw new Error(strayError(bad,fieldType()))}
    ctx=new SymCtx([{name:'w',kind:'word'}]);
    const one=(segs,which)=>{const q=symParse(segs,ctx);if(q.rel)throw new Error(`The ${which} formula shouldn't contain "${q.rel}".`);if(q.lhs.vec)throw new Error(`The ${which} formula gives a vector; it needs to give a number, e.g. sim(w, hot) or norm(w + tree).`);return q.lhs.s};
    fx=one(sx,'across');if(has(sy))fy=one(sy,'up');
  }catch(e){fail(e.message);return}
  const outs=fy?[fx,fy]:[fx],fn=ctx.S.compile(outs),B=ctx.B,slots=ctx.slots,X=new Float64Array(slots.length),O=new Float64Array(outs.length);
  const valAt=dots=>{slots.forEach((s,i)=>{X[i]=dots[s.k]});fn(X,[],O);return[O[0],fy?O[1]:0]};
  const atRow=r=>valAt(B.map(b=>dotRow(r,b.v)));
  // words to place
  const {items,bad}=itemsOf(FQW);if(bad.length){fail(strayError(bad,fieldType()));return}
  const pts=items.map(it=>{const [x,y]=valAt(B.map(b=>vdot(it.v,b.v)));return{label:it.label,x,y}});
  // common words: a gray cloud and the typical range
  const pool=SP.kind==='word'?Math.min(20000,SP.N):SP.N,step=Math.max(1,Math.floor(pool/20000));
  let sx1=0,sx2=0,sy1=0,sy2=0,cnt=0,i=0;const cloud=[],every=Math.max(1,Math.ceil(pool/step/2000));
  for(let r=0;r<pool;r+=step,i++){const [x,y]=atRow(r);if(!isFinite(x)||!isFinite(y))continue;sx1+=x;sx2+=x*x;sy1+=y;sy2+=y*y;cnt++;if(i%every===0)cloud.push({label:SP.kind==='sense'?groupLabel(r):SP.label(r),x,y})}
  const mx=sx1/cnt,my=sy1/cnt,band=[[mx,Math.sqrt(Math.max(0,sx2/cnt-mx*mx))],[my,Math.sqrt(Math.max(0,sy2/cnt-my*my))]];
  if(pts.some(p=>!isFinite(p.x)||!isFinite(p.y))){fail('A formula is undefined for some of these words (for instance a division by zero or the length of a zero vector).');return}
  qLast={pts,cloud,band,two:!!fy,lx:plainText(sx),ly:fy?plainText(sy):''};
  qDraw();
  const z=(v,b)=>b[1]>0?((v-b[0])/b[1]).toFixed(1):'–';
  $('qtab').innerHTML=pts.length?`<thead><tr><th>Word</th><th>Across</th>${fy?'<th>Up</th>':''}<th title="How many standard deviations from the typical value of common words">Across vs. typical</th>${fy?'<th>Up vs. typical</th>':''}</tr></thead><tbody>`+
    pts.map(p=>`<tr><td>${esc(p.label)}</td><td>${p.x.toFixed(3)}</td>${fy?`<td>${p.y.toFixed(3)}</td>`:''}<td>${z(p.x,band[0])}σ</td>${fy?`<td>${z(p.y,band[1])}σ</td>`:''}</tr>`).join('')+'</tbody>':'';
  if(!pts.length)m.textContent='Add some words to place.';
  // the Pareto front: every candidate's two values, then one sweep
  const par=$('qpar').checked;document.querySelector('#tab-plot .pdirs').hidden=!par;
  if(!par)return;
  if(!fy){m.textContent='The Pareto front needs two formulas, across and up.';return}
  const d1=$('qd1').value==='max'?1:-1,d2=$('qd2').value==='max'?1:-1;let cand;
  if($('qpool').value==='mine')cand=pts.map(p=>({label:p.label,x:p.x,y:p.y}));
  else{
    m.textContent='Finding the Pareto front…';
    const lim=SP.kind==='word'?SP.common:SP.N,skip=ctx.usedIdx,xs=new Float32Array(lim),ys=new Float32Array(lim),dots=new Float64Array(B.length);
    for(let r=0;r<lim;r++){if(skip.has(r)){xs[r]=NaN;continue}for(let k=0;k<B.length;k++)dots[k]=dotRow(r,B[k].v);const [x,y]=valAt(dots);xs[r]=x;ys[r]=y;
      if((r&8191)===8191){await tick();if(run!==runPlotNow.n||SP.id!==kind)return}}
    cand=[];for(let r=0;r<lim;r++)if(isFinite(xs[r])&&isFinite(ys[r]))cand.push({r,x:xs[r],y:ys[r]});
  }
  // sort by the first value (best first), keep each point that beats the best second value so far
  cand.sort((a,b)=>d1*(b.x-a.x)||d2*(b.y-a.y));
  const front=[],seen=new Set();let bestY=-Infinity;
  for(const c of cand){const v=d2*c.y;if(v<=bestY)continue;bestY=v;
    const label=c.label||(SP.kind==='sense'?groupLabel(c.r):SP.label(c.r));if(seen.has(label))continue;seen.add(label);front.push({label,x:c.x,y:c.y})}
  qLast.front=front;qLast.dirs=[d1,d2];qDraw();
  const onMine=new Set(front.map(f=>f.label));
  $('qtab').innerHTML+=`<tbody class="pf"><tr><th colspan="5">Pareto front: ${front.length} word${front.length>1?'s':''}, from the best across to the best up</th></tr>`+
    front.map(p=>`<tr><td>${esc(p.label)}</td><td>${p.x.toFixed(3)}</td><td>${p.y.toFixed(3)}</td><td>${z(p.x,band[0])}σ</td><td>${z(p.y,band[1])}σ</td></tr>`).join('')+'</tbody>';
  m.textContent=`The Pareto front has ${front.length} word${front.length>1?'s':''} out of ${cand.length.toLocaleString()} considered${$('qpool').value==='mine'?'':' (the words in the formulas are left out)'}.`+(pts.some(p=>onMine.has(p.label))?` On it from your words: ${pts.filter(p=>onMine.has(p.label)).map(p=>p.label).join(', ')}.`:'');
}
function qDraw(){
  const s=$('qsvg');if(!qLast){s.innerHTML='';return}
  const {pts,cloud,band,two,lx,ly}=qLast,front=two&&$('qpar').checked&&qLast.front||[],showC=$('qcloud').checked,showB=$('qband').checked;
  $('qkc').hidden=!showC;$('qkp').hidden=!front.length;document.querySelector('#tab-plot .key .bandkey').hidden=!showB;
  const W=s.clientWidth||600,H=s.clientHeight||360,padL=two?54:20,padR=20,padT=16,padB=44;
  const all=[...pts,...front,...(showC?cloud:[])];if(!all.length){s.innerHTML='';return}
  const xs=all.map(p=>p.x),ys=all.map(p=>p.y);
  let x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  if(showB){x0=Math.min(x0,band[0][0]-band[0][1]);x1=Math.max(x1,band[0][0]+band[0][1]);if(two){y0=Math.min(y0,band[1][0]-band[1][1]);y1=Math.max(y1,band[1][0]+band[1][1])}}
  const padX=(x1-x0)*0.06||0.1,padY=(y1-y0)*0.08||0.1;x0-=padX;x1+=padX;y0-=padY;y1+=padY;
  const X=v=>padL+(v-x0)/(x1-x0)*(W-padL-padR),Y=two?v=>H-padB-(v-y0)/(y1-y0)*(H-padT-padB):()=>H/2;
  let g='';
  if(showB){g+=`<rect x="${X(band[0][0]-band[0][1])}" y="${padT}" width="${X(band[0][0]+band[0][1])-X(band[0][0]-band[0][1])}" height="${H-padT-padB}" fill="var(--acc)" fill-opacity=".09"/>`;
    if(two)g+=`<rect x="${padL}" y="${Y(band[1][0]+band[1][1])}" width="${W-padL-padR}" height="${Y(band[1][0]-band[1][1])-Y(band[1][0]+band[1][1])}" fill="var(--acc)" fill-opacity=".09"/>`}
  for(const t of nice(x0,x1,6))g+=`<line x1="${X(t)}" x2="${X(t)}" y1="${padT}" y2="${H-padB}" stroke="var(--line)"/><text x="${X(t)}" y="${H-padB+16}" text-anchor="middle" fill="var(--mute)" style="font-size:11px">${t}</text>`;
  if(two)for(const t of nice(y0,y1,5))g+=`<line x1="${padL}" x2="${W-padR}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--line)"/><text x="${padL-6}" y="${Y(t)+4}" text-anchor="end" fill="var(--mute)" style="font-size:11px">${t}</text>`;
  else g+=`<line x1="${padL}" x2="${W-padR}" y1="${H/2}" y2="${H/2}" stroke="var(--mute)"/>`;
  g+=`<text x="${(padL+W-padR)/2}" y="${H-8}" text-anchor="middle" style="font-size:12px" font-weight="500">${esc(short(lx,70))} →</text>`;
  if(two)g+=`<text transform="translate(13,${(padT+H-padB)/2}) rotate(-90)" text-anchor="middle" style="font-size:12px" font-weight="500">${esc(short(ly,50))} →</text>`;
  if(showC)for(const c of cloud)g+=`<circle cx="${X(c.x)}" cy="${two?Y(c.y):H/2+((c.x*1e4)%1-0.5)*40}" r="2" fill="var(--mute)" fill-opacity=".35"><title>${esc(c.label)}</title></circle>`;
  if(front.length){ // the staircase: the edge of the region the front's words beat
    const [d1,d2]=qLast.dirs,pt=[];front.forEach((f,i)=>{if(i){const pr=front[i-1];pt.push([X(f.x),Y(pr.y)])}pt.push([X(f.x),Y(f.y)])});
    g+=`<polyline points="${pt.map(p=>p.join(',')).join(' ')}" fill="none" stroke="var(--g2)" stroke-width="2" stroke-dasharray="5 3"/>`;
    for(const f of front)g+=`<circle cx="${X(f.x)}" cy="${Y(f.y)}" r="4.5" fill="var(--g2)" stroke="var(--card)" stroke-width="1.5"><title>${esc(f.label)} (Pareto front): ${f.x.toFixed(3)}, ${f.y.toFixed(3)}</title></circle>`}
  const onFront=new Set(front.map(f=>f.label));
  const boxes=[...pts,...front].map(p=>[X(p.x)-5,Y(p.y)-5,X(p.x)+5,Y(p.y)+5]);
  const mine=new Set(pts.map(p=>p.label));
  pts.forEach((p,k)=>{const cx=X(p.x),cy=Y(p.y);g+=`<circle cx="${cx}" cy="${cy}" r="5" fill="var(--acc)" stroke="var(--card)" stroke-width="1.5"><title>${esc(p.label)}: ${p.x.toFixed(3)}${two?', '+p.y.toFixed(3):''}</title></circle>`;
    const lab=short(p.label,20),w=lab.length*6.8+4;let best=null;
    const tries=two?[[8,4],[8,16],[-w-8,4],[-w-8,16],[-w/2,-10],[-w/2,22]]:[[-w/2,-14],[-w/2,26],[-w/2,-30],[-w/2,42],[-w/2,-46],[-w/2,58]];
    for(const [dx,dy] of tries){const bx=[cx+dx,cy+dy-11,cx+dx+w,cy+dy+3];if(bx[0]<0||bx[2]>W||bx[1]<0||bx[3]>H)continue;if(!boxes.some(o=>bx[0]<o[2]&&bx[2]>o[0]&&bx[1]<o[3]&&bx[3]>o[1])){best=bx;break}}
    if(best){boxes.push(best);g+=`<text x="${best[0]}" y="${best[3]-3}" style="font-size:12px">${esc(lab)}</text>`}
    if(onFront.has(p.label))g+=`<circle cx="${cx}" cy="${cy}" r="8.5" fill="none" stroke="var(--g2)" stroke-width="2"><title>${esc(p.label)} is on the Pareto front</title></circle>`});
  for(const f of front){if(mine.has(f.label))continue;const cx=X(f.x),cy=Y(f.y),lab=short(f.label,18),w=lab.length*6.6+4;let best=null;
    for(const [dx,dy] of [[7,-6],[7,12],[-w-7,-6],[-w-7,12],[-w/2,-10],[-w/2,22]]){const bx=[cx+dx,cy+dy-11,cx+dx+w,cy+dy+3];if(bx[0]<0||bx[2]>W||bx[1]<0||bx[3]>H)continue;if(!boxes.some(o=>bx[0]<o[2]&&bx[2]>o[0]&&bx[1]<o[3]&&bx[3]>o[1])){best=bx;break}}
    if(best){boxes.push(best);g+=`<text x="${best[0]}" y="${best[3]-3}" style="font-size:12px;fill:var(--g2)">${esc(lab)}</text>`}}
  s.innerHTML=g;
  $('qcap').textContent=PLAIN?`${front.length?'Violet: the Pareto front.':''}${showB?' Bands: the mean ± 1σ over the 20,000 most common entries.':''}${showC?' Gray: 2,000 common entries.':''}`.trim():`${two?'Each word sits at (across, up), the values of the two formulas, each on its own scale.':'Each word sits at the value of the formula.'}${front.length?' Violet: the Pareto front, joined by the edge of the region its words beat.':''}${showB?' The shaded band'+(two?'s show':' shows')+' where common words usually fall: the mean plus or minus one standard deviation over the 20,000 most common entries.':''}${showC?' Gray dots are a sample of 2,000 common entries; hover one to see which.':''}`;
}

// ---------- controls ----------
const qField=id=>new TokenField($(id),{type:fieldType,vars:id==='qw'?null:qVars,avg:id!=='qw',onChange:()=>{clearTimeout(qField.t);qField.t=setTimeout(runPlot,450)},onSubmit:runPlot});
FQX=qField('qx');FQY=qField('qy');FQW=qField('qw');
$('qex').addEventListener('click',e=>{const b=e.target.closest('button');if(b)qSetEx(Q_EX[SP.kind][+b.dataset.k])});
for(const id of ['qcloud','qband'])$(id).addEventListener('change',qDraw);
for(const id of ['qpar','qd1','qd2','qpool'])$(id).addEventListener('change',runPlot);
new ResizeObserver(()=>qDraw()).observe($('qfig'));
