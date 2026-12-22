// The Centers tab.
const P_OF=t=>+(t<=50?0.25*Math.pow(8,t/50):2*Math.pow(10,(t-50)/50)).toPrecision(3);
function setIds(){
  const segs=F3.segments(),items=[],seen=new Set();
  for(const g of segs){
    let it=null;
    if(g.k==='sense'&&SP.kind==='sense')it={ids:g.ids,label:itemLabel(g.w,g.ids)};
    else if(g.k==='word'&&SP.kind==='word'){const i=SP.index(g.w);if(i!==undefined)it={ids:[i],label:g.w}}
    if(it){const key=it.ids.join();if(!seen.has(key)){seen.add(key);it.v=meanVec(it.ids);items.push(it)}}
  }
  return{items,bad:strayWords(segs)};
}
function run2(){
  const pinf=$('pinf').checked,p=pinf?Infinity:P_OF(+$('p').value);
  $('pv').textContent=pinf?'∞':p;$('p').disabled=pinf;
  const m=$('m2');m.className='msg';m.textContent='';
  const {items,bad}=setIds();
  if(bad.length){m.className='msg err';m.textContent=strayError(bad,F3.type)}
  if(items.length<2){$('r2').innerHTML='';$('pull').innerHTML='';$('sweep').innerHTML='';if(!bad.length)m.textContent='Enter at least two words.';return}
  const vs=items.map(x=>x.v),ex=$('hide2').checked?new Set(items.flatMap(x=>x.ids)):new Set(),lim=SP.kind==='word'&&!$('rare2').checked?SP.common:SP.N;
  const c=center(p,vs);
  $('r2').innerHTML=head(unitWord(),'Cosine to center','Cosine similarity between this result and the p-center of your words.')+rows(results(c,+$('k').value,ex,lim));
  $('pull').innerHTML=items.map((x,n)=>[x.label,cos(c,vs[n])]).sort((a,b)=>b[1]-a[1]).map(([w,s])=>`<span>${esc(w)} ${s.toFixed(3)}</span>`).join('');
}
let sweepKey='';
function sweep(){
  const {items}=setIds();if(items.length<2){$('sweep').innerHTML='';sweepKey='';return}
  const ex=$('hide2').checked?new Set(items.flatMap(x=>x.ids)):new Set(),lim=SP.kind==='word'&&!$('rare2').checked?SP.common:SP.N;
  const key=SP.id+'|'+CUT+'|'+items.map(x=>x.ids.join()).join(';')+'|'+ex.size+'|'+lim;if(key===sweepKey)return;sweepKey=key;
  const vs=items.map(x=>x.v),ps=[0.5,1,1.5,2,3,5,10,Infinity];
  $('sweep').innerHTML='<thead><tr><th>p</th><th>1st</th><th>2nd</th><th>3rd</th></tr></thead><tbody>'+ps.map(p=>{const r=results(center(p,vs),3,ex,lim);return `<tr><td>${p===Infinity?'∞':p}</td>${r.map(x=>`<td>${esc(x.w)} <span style="color:var(--mute)">${x.s.toFixed(2)}</span></td>`).join('')}</tr>`}).join('')+'</tbody>';
}

// ---------- controls ----------
F3=new TokenField($('set'),{type:fieldType,onChange:()=>{clearTimeout(F3.t);F3.t=setTimeout(()=>{run2();sweep()},400)},onSubmit:()=>{run2();sweep()}});
let raf=0;$('p').addEventListener('input',()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(run2)});
$('pinf').addEventListener('change',run2);
for(const id of ['hide2','rare2'])$(id).addEventListener('change',()=>{run2();sweep()});
