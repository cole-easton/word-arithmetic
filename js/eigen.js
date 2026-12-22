// The Eigen tab.
let FE,eLast=null;
function eSetEx(e){FE.value=e[1];$('emat').value=e[2]||'cov';runEigen()}
function runEigen(){clearTimeout(runEigen.t);runEigen.t=setTimeout(runEigenNow,30)}
function runEigenNow(){
  const m=$('m9');m.className='msg';m.textContent='';eLast=null;
  const clear=()=>{$('espec').innerHTML='';$('eout').innerHTML='';$('ecap').textContent=''};
  const {items,bad}=itemsOf(FE);if(bad.length){clear();m.className='msg err';m.textContent=strayError(bad,fieldType());return}
  if(items.length<3){clear();m.textContent='Enter at least three words.';return}
  if(items.length>80){clear();m.className='msg err';m.textContent='Use at most 80 words.';return}
  const mode=$('emat').value,comps=eigenOf(items.map(it=>it.v),mode);
  eLast={items,mode,comps};eRender();
}
function eStrip(c,items){ // the words placed along one component: dots on a line, labels in rows
  const W=Math.max(300,$('eout').clientWidth||560),pad=14,xs=c.scores,lo=Math.min(...xs),hi=Math.max(...xs),X=v=>pad+(v-lo)/((hi-lo)||1)*(W-2*pad);
  const order=items.map((it,i)=>i).sort((a,b)=>xs[a]-xs[b]),rows=[[],[],[],[]],placed=[];
  for(const i of order){const lab=short(items[i].label,16),w=lab.length*7+6,x=Math.min(Math.max(X(xs[i])-w/2,0),W-w);
    let r=rows.findIndex(row=>row.every(([a,b])=>x>b+2||x+w<a-2));if(r<0)r=rows.length-1;rows[r].push([x,x+w]);placed.push({i,x,r,lab})}
  const nr=1+Math.max(0,...placed.map(p=>p.r)),H=nr*17+28,mid=H-12;let g=`<line x1="${pad}" x2="${W-pad}" y1="${mid}" y2="${mid}" stroke="var(--line)" stroke-width="2"/>`,dots='',txt='';
  for(const p of placed){const cx=X(xs[p.i]),ty=mid-15-p.r*17;g+=`<line x1="${cx}" x2="${cx}" y1="${ty+3}" y2="${mid}" stroke="var(--line)"/>`;dots+=`<circle cx="${cx}" cy="${mid}" r="4.5" fill="var(--acc)"><title>${esc(items[p.i].label)}: ${xs[p.i].toFixed(3)}</title></circle>`;txt+=`<text x="${p.x+3}" y="${ty}" style="font-size:13px">${esc(p.lab)}</text>`}
  g+=dots+txt;
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="estrip" role="img" aria-label="The words along this component">${g}</svg>`;
}
function eRender(){
  if(!eLast)return;const {items,mode,comps}=eLast,K=+$('k').value,lim=SP.kind==='word'?SP.common:SP.N,ex=new Set(items.flatMap(it=>it.ids));
  // spectrum
  const top=comps,gap=top.length>30?2:top.length>15?4:6,bw=Math.max(5,Math.min(40,Math.floor(440/top.length)-gap)),W=top.length*(bw+gap)+40,H=150,mx=Math.max(...top.map(c=>c.share)),nShow=$('eshow').value==='all'?comps.length:+$('eshow').value,every=top.length>30?5:top.length>15?2:1;
  let g='';top.forEach((c,k)=>{const h=(c.share/mx)*(H-40),x=30+k*(bw+gap);g+=`<g class="ebar" data-k="${k}"><rect x="${x-gap/2}" y="0" width="${bw+gap}" height="${H}" fill="transparent"/><rect x="${x}" y="${H-22-h}" width="${bw}" height="${h}" rx="${bw>8?2:1}" fill="var(--acc)" fill-opacity="${k<nShow?1:.4}"/><title>${mode==='cov'?'PC':'Eigenvector '}${k+1}: ${(100*c.share).toFixed(1)}%. Click to show it.</title>${(k+1)%every===0||k===0?`<text x="${x+bw/2}" y="${H-8}" text-anchor="middle" style="font-size:11px" fill="var(--mute)">${k+1}</text>`:''}${bw>=16?`<text x="${x+bw/2}" y="${H-26-h}" text-anchor="middle" style="font-size:10px" fill="var(--mute)">${Math.round(100*c.share)}%</text>`:''}</g>`});
  $('espec').innerHTML=`<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px;height:auto" role="img" aria-label="Eigenvalues as shares of the total">${g}</svg>`;
  const big=mode==='sim'?comps.filter((c,k)=>k===0||c.share>0.5*comps[0].share).length:0;
  $('espec').querySelectorAll('.ebar').forEach(b=>b.addEventListener('click',()=>{const k=+b.dataset.k;
    if(k>=nShow){$('eshow').value=k<8?'8':'all';eRender();linkSoon()}
    const el=$('ec'+k);if(el){el.scrollIntoView({behavior:'smooth',block:'start'});el.classList.remove('flash');void el.offsetWidth;el.classList.add('flash')}}));
  $('ecap').textContent=PLAIN?`Each bar is ${mode==='cov'?'a component\'s share of the total variation':'an eigenvalue\'s share of the total, which equals the number of words'}. Solid bars are shown below; click a bar to show its ${mode==='cov'?'component':'eigenvector'}.`:mode==='cov'?`Each bar is one component's share of the total variation among these ${items.length} words. A steep drop after the first few means a few axes describe the set well; a flat spectrum means no axis dominates. Solid bars are the components shown below; click any bar to see its component.`:
    `Each bar is one eigenvalue of the cosine matrix as a share of the total (which equals the number of words). ${big>1?`The ${big} large ones, before the drop, suggest ${big} clusters.`:'One eigenvalue stands out: the words mostly share one theme.'} Solid bars are the eigenvectors shown below; click any bar to see its eigenvector.`;
  // components
  const show=comps.slice(0,nShow),name=k=>mode==='cov'?`PC${k+1}`:`Eigenvector ${k+1}`;
  const plotBtn=mode==='cov'&&comps.length>=2?`<button type="button" class="chip" id="eplot">Plot every word by PC1 and PC2</button>`:'';
  $('eout').innerHTML=plotBtn+show.map((c,k)=>{
    const near=(d)=>results(d,K,ex,lim).map(r=>`<span class="mtok${SP.kind==='sense'?' s':''}"${hueCss(hueAt(r.i))} title="${esc(SP.kind==='sense'?SP.gloss(r.lead):'')}">${esc(r.w)}</span>`).join(' ');
    const neg=Float32Array.from(c.dir,v=>-v);
    let body;
    if(mode==='cov'){const o=items.map((_,i)=>i).sort((a,b)=>c.scores[a]-c.scores[b]),lo=o.slice(0,3).map(i=>items[i].label),hi=o.slice(-3).reverse().map(i=>items[i].label);
      body=eStrip(c,items)+`<div class="eends"><span><b>Low end:</b> ${esc(lo.join(', '))}</span><span><b>High end:</b> ${esc(hi.join(', '))}</span></div>`;}
    else{const o=items.map((_,i)=>i).sort((a,b)=>c.w[b]-c.w[a]),mw=Math.max(...c.w.map(Math.abs));
      body=`<div class="ew">${o.map(i=>{const pos=c.w[i]>=0,w=(Math.abs(c.w[i])/mw*50).toFixed(1);return `<div><span>${esc(items[i].label)}</span><b class="trk"><i style="width:${w}%;${pos?'left':'right'}:50%;background:${pos?'var(--acc)':'var(--word)'}"></i></b><small>${(c.w[i]>=0?'+':'−')+Math.abs(c.w[i]).toFixed(2)}</small></div>`}).join('')}</div>`}
    return `<div class="ecomp" id="ec${k}"><div class="ehead"><b>${name(k)}</b> · ${(100*c.share).toFixed(1)}% of the ${mode==='cov'?'variation':'total'}</div>${body}<div class="enear">Nearest words to this direction: ${near(c.dir)}</div><div class="enear">and to the opposite direction: ${near(neg)}</div></div>`}).join('');
  if(plotBtn)$('eplot').addEventListener('click',()=>{const list=FE.segments().filter(g=>g.k==='word'||g.k==='sense').map(g=>ser([g])).join(', ');
    FQX.value=`dot(w, pc(1, ${list}))`;FQY.value=`dot(w, pc(2, ${list}))`;FQW.value=list;$('qpar').checked=false;location.hash='plot';runPlot()});
  $('m9').textContent=`${items.length} words · ${comps.length} nonzero eigenvalue${comps.length>1?'s':''}${mode==='cov'?' (at most one fewer than the words, since centering removes one dimension)':''}.`;
}

// ---------- controls ----------
FE=new TokenField($('ew'),{type:fieldType,onChange:()=>{clearTimeout(FE.t);FE.t=setTimeout(runEigen,450)},onSubmit:runEigen});
$('eex').addEventListener('click',e=>{const b=e.target.closest('button');if(b)eSetEx(E_EX[SP.kind][+b.dataset.k])});
$('emat').addEventListener('change',runEigen);$('eshow').addEventListener('change',()=>{if(eLast)eRender()});
{let ew=0;new ResizeObserver(()=>{const w=$('eout').clientWidth;if(eLast&&Math.abs(w-ew)>40){ew=w;eRender()}}).observe($('eout'))}
