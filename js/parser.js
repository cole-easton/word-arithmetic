// The formula parser.
function tokenize(segs){
  const t=[];
  for(const g of segs){
    if(g.k==='avg'){t.push({k:'mu'});continue}
    if(g.k==='var'){t.push({k:'v',name:g.name});continue}
    if(g.k!=='text'){t.push({k:'w',w:g.w,ids:g.k==='sense'?g.ids:null});continue}
    const s=g.t.replace(/[−–]/g,'-').replace(/∞/g,' inf ').replace(/π/g,' pi() ').replace(/×/g,'*').replace(/÷/g,'/').replace(/≤/g,'<=').replace(/≥/g,'>=').toLowerCase();let i=0;
    while(i<s.length){
      const c=s[i];
      if(/\s/.test(c)){i++;continue}
      if(/[0-9.]/.test(c)){const m=s.slice(i).match(/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/);if(m){t.push({k:'n',v:+m[0]});i+=m[0].length;continue}}
      if(/[a-z']/.test(c)){const w=s.slice(i).match(/^[a-z'][a-z'0-9_]*/)[0];i+=w.length;
        if(w==='inf'){t.push({k:'n',v:Infinity});continue}
        if(w==='pi'&&/^\s*\(\s*\)/.test(s.slice(i))){i+=s.slice(i).match(/^\s*\(\s*\)/)[0].length;t.push({k:'n',v:Math.PI});continue}
        if(FUN.has(w)&&/^\s*\(/.test(s.slice(i))){t.push({k:'f',w});continue}
        throw new Error(strayError([w],SP.kind));}
      if(c==='<'||c==='>'||c==='='){const two=s.slice(i,i+2);if(two==='<='||two==='>='||two==='=='){t.push({k:'rel',op:two==='=='?'=':two});i+=2}else{t.push({k:'rel',op:c==='<'?'<=':c==='>'?'>=':'='});i++}continue}
      if('+-*/(),^'.includes(c)){t.push({k:c});i++;continue}
      throw new Error(`Unexpected character "${c}".`);
    }
  }
  return t;
}
function evaluate(segs){
  const t=tokenize(segs);let p=0;const used=new Set(),items=[];
  const peek=()=>t[p]&&t[p].k,eat=k=>{if(peek()!==k)throw new Error(`Expected "${k}"${t[p]?'':' before the end'}.`);p++};
  const isV=a=>a.v instanceof Float32Array;
  const lin=(a,b,sa,sb)=>{if(isV(a)!==isV(b))throw new Error("Can't add a number to a vector.");
    if(!isV(a))return{v:sa*a.v+sb*b.v};const r=new Float32Array(a.v.length);for(let j=0;j<r.length;j++)r[j]=sa*a.v[j]+sb*b.v[j];return{v:r}};
  const scale=(a,s)=>{if(!isV(a))return{v:a.v*s};const r=new Float32Array(a.v.length);for(let j=0;j<r.length;j++)r[j]=a.v[j]*s;return{v:r}};
  function expr(){let a=term();while(peek()==='+'||peek()==='-'){const op=t[p++].k;const b=term();a=lin(a,b,1,op==='+'?1:-1)}return a}
  function term(){let a=unary();while(peek()==='*'||peek()==='/'){const op=t[p++].k;const b=unary();
      if(isV(a)&&isV(b))throw new Error("Multiplying two vectors isn't defined here; use sim(a, b) for their similarity.");
      if(op==='/'){if(isV(b))throw new Error("Can't divide by a vector.");a=scale(a,1/b.v)}else a=isV(a)?scale(a,b.v):scale(b,a.v)}
    return a}
  function unary(){if(peek()==='-'){p++;return scale(unary(),-1)}if(peek()==='+'){p++;return unary()}return power()}
  function power(){const a=atom();if(peek()!=='^')return a;p++;const b=unary();if(isV(a)||isV(b))throw new Error('^ raises a number to a number power; for vectors use sim, dot or norm.');return{v:Math.pow(a.v,b.v)}}
  function args(){eat('(');const a=[];if(peek()!==')'){a.push(expr());while(peek()===','){p++;a.push(expr())}}eat(')');return a}
  function atom(){
    const tk=t[p];if(!tk)throw new Error('The formula ends too early.');
    if(tk.k==='n'){p++;return{v:tk.v}}
    if(tk.k==='('){p++;const a=expr();eat(')');return a}
    if(tk.k==='f'){p++;return call(tk.w,args())}
    if(tk.k==='mu'){p++;return{v:muVec()}}
    if(tk.k==='w'){
      p++;
      if(FUN.has(tk.w)&&peek()==='(')return call(tk.w,args());
      if(SP.kind==='sense'){if(!tk.ids)throw new Error(strayError([tk.w],'sense'));const v=meanVec(tk.ids);tk.ids.forEach(i=>used.add(i));items.push({label:itemLabel(tk.w,tk.ids),v});return{v}}
      const i=SP.index(tk.w);if(i===undefined)throw new Error(SP.notFound(tk.w));
      used.add(i);const v=row(i);items.push({label:tk.w,v});return{v};
    }
    if(tk.k==='rel')throw new Error(`"${tk.op}" makes a condition, which only the Solve tab uses.`);
    if(tk.k==='v')throw new Error(`"${tk.name}" is an unknown, which only Solve and Plot use.`);
    throw new Error(`Unexpected "${tk.k}".`);
  }
  function vecs(name,a,min){const vs=a.map(x=>{if(!isV(x))throw new Error(`${name}() takes words or vectors.`);return x.v});if(vs.length<min)throw new Error(`${name}() needs at least ${min} argument${min>1?'s':''}.`);return vs}
  function call(name,a){
    if(name==='mean')return{v:center(2,vecs(name,a,1))};
    if(name==='median')return{v:center(1,vecs(name,a,1))};
    if(name==='unit'){const v=vecs(name,a,1)[0];return scale({v},1/(norm(v)||1))}
    if(name==='sim'){const v=vecs(name,a,2);if(v.length!==2)throw new Error('sim() takes exactly two arguments.');return{v:cos(v[0],v[1])}}
    if(name==='basis')return{v:basisVec(a.length===1&&!isV(a[0])?a[0].v:NaN)};
    if(name==='pc'){const [n,...rest]=a;if(!n||isV(n))throw new Error('pc(n, a, b, …) starts with which component, n = 1, 2, …');return{v:pcVec(n.v,vecs(name,rest,1))}}
    if(name==='rotate'){if(a.length<3||a.length>4||!a.slice(0,3).every(isV)||(a[3]&&isV(a[3])))throw new Error('rotate() takes three vectors and an optional angle in degrees: rotate(x, a, b) or rotate(x, a, b, θ).');
      return{v:rotVec(a[0].v,a[1].v,a[2].v,a[3]?a[3].v:undefined)}}
    if(MATH1F[name]){if(a.length!==1||isV(a[0]))throw new Error(`${name}() takes one number${name==='sqrt'||name==='abs'?`; for a vector's length use norm()`:''}.`);return{v:MATH1F[name](a[0].v)}}
    if(name==='deg'){if(a.length!==1||isV(a[0]))throw new Error('deg() takes one number, an angle in radians.');return{v:a[0].v*180/Math.PI}}
    if(name==='min'||name==='max'){if(!a.length||a.some(isV))throw new Error(`${name}() takes numbers.`);return{v:Math[name](...a.map(x=>x.v))}}
    if(name==='angle'){const v=vecs(name,a,2);if(v.length!==2)throw new Error('angle() takes exactly two vectors.');return{v:Math.acos(Math.max(-1,Math.min(1,cos(v[0],v[1]))))*180/Math.PI}}
    if(name==='norm'){const v=vecs(name,a,1);if(v.length!==1)throw new Error('norm() takes one vector.');return{v:norm(v[0])}}
    if(name==='dist'){const v=vecs(name,a,2);if(v.length!==2)throw new Error('dist() takes exactly two vectors.');let d=0;for(let j=0;j<v[0].length;j++)d+=(v[0][j]-v[1][j])**2;return{v:Math.sqrt(d)}}
    if(name==='dot'){const v=vecs(name,a,2);if(v.length!==2)throw new Error('dot() takes exactly two arguments.');let d=0;for(let j=0;j<v[0].length;j++)d+=v[0][j]*v[1][j];return{v:d}}
    if(name==='center'){const [pp,...rest]=a;if(!pp||isV(pp)||!(pp.v>0))throw new Error('center() starts with a positive power p, e.g. center(1, a, b, c).');return{v:center(pp.v,vecs(name,rest,1))}}
  }
  const out=expr();{const nf=t[p]&&t[p].k==='('&&p>0&&(t[p-1].w||t[p-1].name);if(nf)throw new Error(`"${t[p-1].w||t[p-1].name}" isn't a function; the functions are listed in the formula reference.`);}if(p<t.length)throw new Error(`Unexpected "${t[p].w||t[p].k}" after the formula ends.`);
  return{val:out,used,items};
}
