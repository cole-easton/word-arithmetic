// Word bubbles.
// A field's text is stored as plain text plus bubbles: {word} for a word bubble, {word|synset.name} for a sense bubble.
// segment() splits such text into text runs and bubbles. In a word-bubble field, any complete word that is in the
// vocabulary also counts as a bubble (it is drawn as one as soon as it's finished).
const FUN=new Set(['dist','rotate','pc','basis','mean','median','center','sim','unit','norm','dot','angle','abs','sqrt','exp','ln','log','sin','cos','tan','asin','acos','atan','deg','min','max']);
// calculator functions of one number: name -> [JavaScript, description]
const MATH1={abs:'Math.abs',sqrt:'Math.sqrt',exp:'Math.exp',ln:'Math.log',log:'Math.log10',sin:'Math.sin',cos:'Math.cos',tan:'Math.tan',asin:'Math.asin',acos:'Math.acos',atan:'Math.atan'};
const MATH1F={abs:Math.abs,sqrt:Math.sqrt,exp:Math.exp,ln:Math.log,log:Math.log10,sin:Math.sin,cos:Math.cos,tan:Math.tan,asin:Math.asin,acos:Math.acos,atan:Math.atan};
const WORDRE=/[A-Za-z][A-Za-z0-9_'\-]*(?: [A-Za-z][A-Za-z0-9_'\-]*)*/g;
const wordKey=w=>SP.kind==='sense'?w.replace(/ /g,'_'):w;
function oneWord(p){ // one token as-is, or hyphen-joined vocabulary words (rome-italy)
  if(SP.has(wordKey(p)))return[{k:'word',w:wordKey(p)}];
  if(p.includes('-')){const parts=p.split('-');if(parts.every(x=>x&&SP.has(x))){const o=[];parts.forEach((x,q)=>{if(q)o.push({k:'text',t:'-'});o.push({k:'word',w:x})});return o}}
  return null;
}
function splitWord(tok){ // a run of space-separated tokens -> bubbles, taking multi-word entries (ice cream) greedily
  const raw=tok.split(' '),ps=tok.toLowerCase().split(' '),out=[];let i=0,found=false;
  while(i<ps.length){let took=0;
    for(let j=ps.length;j>i+1;j--){const c=ps.slice(i,j).join(' ');if(SP.has(wordKey(c))){if(out.length)out.push({k:'text',t:' '});out.push({k:'word',w:wordKey(c)});took=j-i;found=true;break}}
    if(!took){const o=oneWord(ps[i]);if(out.length)out.push({k:'text',t:' '});if(o){out.push(...o);found=true}else out.push({k:'text',t:raw[i]});took=1} // an unknown word stays text
    i+=took}
  return found?out:null;
}
function segment(s,type,vars){
  const out=[];
  for(const part of String(s).split(/(\{[^}]*\})/)){
    if(!part)continue;
    const m=part==='{@avg}'?null:part.match(/^\{([^}|]*)(?:\|([^}]*))?\}$/);
    if(m){
      const w=m[1],name=m[2];
      if(w[0]==='?'){if(vars&&vars.has(w.slice(1)))out.push({k:'var',name:w.slice(1)});else out.push({k:'text',t:w.slice(1)});continue}
      if(name&&type==='sense'&&SP.kind==='sense'){const ids=name.split('+').map(n=>SP.NAMEIDX.get(n));if(ids.every(i=>i!==undefined)){out.push({k:'sense',w,ids});continue}}
      if(type==='word'&&SP.has(w)){out.push({k:'word',w});continue}
      out.push({k:'text',t:w.replace(/_/g,' ')});continue;
    }
    if(m===null&&part==='{@avg}'){out.push({k:'avg'});continue}
    const pieces=part.split(/(μ)/);
    for(const piece of pieces){if(!piece)continue;if(piece==='μ'){out.push({k:'avg'});continue}varSegs(piece,type,out,vars)}
  }
  return out;
}
function varSegs(part,type,out,vars){ // declared unknowns (x, y, w…) take priority over vocabulary words of the same name
  if(!vars||!vars.size)return textSegs(part,type,out);
  const re=new RegExp(`(?<![A-Za-z0-9_'\\-])(${[...vars].map(v=>v.replace(/[^A-Za-z0-9_]/g,'')).join('|')})(?![A-Za-z0-9_'\\-]|\\s*\\()`,'g');
  let last=0;
  for(const mm of part.matchAll(re)){if(mm.index>last)textSegs(part.slice(last,mm.index),type,out);out.push({k:'var',name:mm[1]});last=mm.index+mm[0].length}
  if(last<part.length)textSegs(part.slice(last),type,out);
}
function textSegs(part,type,out){
    if(type!=='word'){out.push({k:'text',t:part});return}
    let last=0;
    for(const mm of part.matchAll(WORDRE)){
      const tok=mm[0],after=part.slice(mm.index+tok.length);
      const lw=tok.toLowerCase(),segs=(FUN.has(lw)&&/^\s*\(/.test(after))||lw==='inf'?null:splitWord(tok);
      if(!segs)continue;
      if(mm.index>last)out.push({k:'text',t:part.slice(last,mm.index)});
      out.push(...segs);
      last=mm.index+tok.length;
    }
    if(last<part.length)out.push({k:'text',t:part.slice(last)});
}
const ser=segs=>segs.map(g=>g.k==='text'?g.t:g.k==='avg'?'{@avg}':g.k==='var'?`{?${g.name}}`:g.k==='word'?`{${g.w}}`:`{${g.w}|${g.ids.map(i=>SP.names[i]).join('+')}}`).join('');
// Words a user typed that did not become bubbles: not in the vocabulary, or (in sense fields) no sense picked yet.
function strayWords(segs){
  const bad=[];for(const g of segs)if(g.k==='text')for(const m of g.t.matchAll(WORDRE)){const w=m[0].toLowerCase(),after=g.t.slice(m.index+m[0].length);if(!(FUN.has(w)&&/^\s*\(/.test(after))&&w!=='inf')bad.push(w)}
  return bad;
}
function strayError(bad,type){
  const w=bad[0];
  if(type==='sense'&&SP.has(w))return `Pick a sense for "${w}": put the cursor at the end of the word and choose from the list.`;
  return SP.notFound(w)+suggest(w);
}

// Eigenvectors of a symmetric matrix (cyclic Jacobi with the rotations accumulated): {vals, vecs (columns as arrays)}, largest first
function eigSymVec(A){
  const n=A.length,a=A.map(r=>Float64Array.from(r)),V=Array.from({length:n},(_,i)=>{const r=new Float64Array(n);r[i]=1;return r});
  for(let sweep=0;sweep<80;sweep++){let off=0;for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)off+=a[i][j]*a[i][j];if(off<1e-24)break;
    for(let p=0;p<n;p++)for(let q=p+1;q<n;q++){if(Math.abs(a[p][q])<1e-300)continue;
      const th=(a[q][q]-a[p][p])/(2*a[p][q]),t=Math.sign(th||1)/(Math.abs(th)+Math.sqrt(th*th+1)),c=1/Math.sqrt(t*t+1),s=t*c;
      for(let k=0;k<n;k++){const akp=a[k][p],akq=a[k][q];a[k][p]=c*akp-s*akq;a[k][q]=s*akp+c*akq}
      for(let k=0;k<n;k++){const apk=a[p][k],aqk=a[q][k];a[p][k]=c*apk-s*aqk;a[q][k]=s*apk+c*aqk}
      for(let k=0;k<n;k++){const vkp=V[k][p],vkq=V[k][q];V[k][p]=c*vkp-s*vkq;V[k][q]=s*vkp+c*vkq}}}
  const order=[...Array(n).keys()].sort((i,j)=>a[j][j]-a[i][i]);
  return{vals:order.map(i=>a[i][i]),vecs:order.map(i=>V.map(r=>r[i]))};
}
// The eigen-structure of a set of vectors. mode 'cov': principal components of the centered set (via the n×n Gram
// matrix of the centered vectors, which has the same nonzero eigenvalues as the 300×300 covariance); mode 'sim': the
// matrix of cosines. Each component: value, share, weights over the words, unit direction in word space, and each
// word's coordinate along it. Signs are turned so the first word's coordinate (or weight) is positive.
function eigenOf(vs,mode){
  const n=vs.length,D=vs[0].length,X=vs.map(v=>{const u=Float64Array.from(v),l=Math.sqrt(vdot(u,u))||1;for(let j=0;j<D;j++)u[j]/=l;return u});
  if(mode==='cov'){const m=new Float64Array(D);for(const x of X)for(let j=0;j<D;j++)m[j]+=x[j]/n;for(const x of X)for(let j=0;j<D;j++)x[j]-=m[j]}
  const G=X.map(a=>X.map(b=>vdot(a,b))),{vals,vecs}=eigSymVec(G),tot=vals.reduce((s,v)=>s+Math.max(0,v),0)||1;
  const out=[];
  vals.forEach((val,k)=>{if(val<=1e-10*Math.max(1,vals[0]))return;const w=vecs[k],d=new Float64Array(D);
    w.forEach((c,i)=>{for(let j=0;j<D;j++)d[j]+=c*X[i][j]});const l=Math.sqrt(vdot(d,d))||1;for(let j=0;j<D;j++)d[j]/=l;
    let sc=X.map(x=>vdot(x,d));const i0=sc.findIndex(v=>Math.abs(v)>1e-9),sg=i0>=0&&sc[i0]<0?-1:1;
    if(sg<0){for(let j=0;j<D;j++)d[j]=-d[j];sc=sc.map(v=>-v)}
    out.push({val,share:val/tot,w:w.map(c=>c*sg),dir:Float32Array.from(d),scores:sc})});
  return out;
}
function pcVec(n,vs){
  if(vs.length<2)throw new Error('pc() needs at least two words after n.');
  const comps=eigenOf(vs,'cov');
  if(!(Number.isInteger(n)&&n>=1&&n<=comps.length))throw new Error(`pc(n, …): with ${vs.length} words, n is a whole number from 1 to ${comps.length}.`);
  return comps[n-1].dir;
}
// rotate(x, a, b[, θ in degrees]): the rotation in the plane of a and b, from a toward b, by θ (default: the angle
// from a to b, so a's direction goes to b's). Everything perpendicular to the plane is left alone.
function rotVec(x,a,b,deg){
  const D=x.length,dt=(u,v)=>{let d=0;for(let j=0;j<D;j++)d+=u[j]*v[j];return d};
  const na=Math.sqrt(dt(a,a)),nb=Math.sqrt(dt(b,b));if(!na||!nb)throw new Error('rotate(x, a, b): a and b need to be nonzero.');
  const u1=Float64Array.from(a,v=>v/na),bp=dt(b,u1),w=Float64Array.from(b,(v,j)=>v-bp*u1[j]),nw=Math.sqrt(dt(w,w));
  if(nw<1e-6*nb)throw new Error("rotate(x, a, b): a and b point the same way (or opposite ways), so they don't fix a plane to turn in.");
  const u2=w.map(v=>v/nw),th=deg===undefined?Math.atan2(nw,bp):deg*Math.PI/180;
  if(!Number.isFinite(th))throw new Error('rotate(): the angle needs to be a number of degrees.');
  const c=Math.cos(th),s=Math.sin(th),p1=dt(x,u1),p2=dt(x,u2),k1=(c-1)*p1-s*p2,k2=(c-1)*p2+s*p1;
  return Float32Array.from(x,(v,j)=>v+k1*u1[j]+k2*u2[j]);
}
// basis(n): the n-th standard basis vector, n = 1 … 300 (dot(x, basis(n)) is x's n-th coordinate)
function basisVec(n){if(!(Number.isInteger(n)&&n>=1&&n<=SP.D))throw new Error(`basis(n) takes a whole number from 1 to ${SP.D}${Number.isFinite(n)?'':' (a plain number, not a formula with unknowns)'}.`);const v=new Float32Array(SP.D);v[n-1]=1;return v}
// μ: the average word, the mean of the 20,000 most common unit word vectors (the same point "Center the space" uses).
function muVec(){
  if(SP.kind!=='word')throw new Error('μ, the average word, is only available in Words mode: sense vectors are centered, so their average is essentially zero.');
  if(!SP.mu){const K=Math.min(20000,SP.N),m=new Float32Array(SP.D);for(let i=0;i<K;i++){const v=row(i);for(let j=0;j<SP.D;j++)m[j]+=v[j]/K}SP.mu=m}
  return SP.mu;
}
