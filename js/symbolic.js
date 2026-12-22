// Symbolic engine used by Solve and Plot.
// An expression with unknowns is kept as a linear combination of basis vectors: fixed vectors (words, μ, centers of
// words) and the unknown words. Every number in it is then a function of the Gram matrix of that basis and of the
// number unknowns. Gram entries between fixed vectors are constants; the entries involving an unknown word are
// "slots", filled in for each candidate. Expressions compile to one JavaScript function of (slots, numbers).
class Sym{
  constructor(){this.nodes=[];this.memo=new Map()}
  mk(k,a,b,v){const key=k+'|'+(a?a.id:'')+'|'+(b?b.id:'')+'|'+(v===undefined?'':v);let n=this.memo.get(key);if(n)return n;n={id:this.nodes.length,k,a,b,v};this.nodes.push(n);this.memo.set(key,n);return n}
  c(v){return this.mk('c',null,null,v)}
  isC(n,v){return n.k==='c'&&(v===undefined||n.v===v)}
  add(a,b){if(a.k==='c'&&b.k==='c')return this.c(a.v+b.v);if(this.isC(a,0))return b;if(this.isC(b,0))return a;return this.mk('+',a,b)}
  sub(a,b){if(a.k==='c'&&b.k==='c')return this.c(a.v-b.v);if(this.isC(b,0))return a;return this.mk('-',a,b)}
  mul(a,b){if(a.k==='c'&&b.k==='c')return this.c(a.v*b.v);if(this.isC(a,0)||this.isC(b,0))return this.c(0);if(this.isC(a,1))return b;if(this.isC(b,1))return a;return this.mk('*',a,b)}
  div(a,b){if(a.k==='c'&&b.k==='c')return this.c(a.v/b.v);if(this.isC(b,1))return a;return this.mk('/',a,b)}
  sqrt(a){if(a.k==='c')return this.c(Math.sqrt(Math.max(0,a.v)));return this.mk('sqrt',a)}
  fn1(name,a){if(a.k==='c'){const v=name==='acosc'?Math.acos(Math.max(-1,Math.min(1,a.v))):MATH1F[name](a.v);return this.c(v)}return this.mk('fn',a,null,name)}
  pow(a,b){if(a.k==='c'&&b.k==='c')return this.c(Math.pow(a.v,b.v));if(this.isC(b,1))return a;return this.mk('pow',a,b)}
  mm(name,a,b){if(a.k==='c'&&b.k==='c')return this.c(Math[name](a.v,b.v));return this.mk(name,a,b)}
  slot(i){return this.mk('x',null,null,i)}
  num(j){return this.mk('t',null,null,j)}
  compile(outs){ // outs: array of nodes -> function(X,T,O)
    const need=new Set(),st=[...outs];while(st.length){const n=st.pop();if(need.has(n.id))continue;need.add(n.id);if(n.a)st.push(n.a);if(n.b)st.push(n.b)}
    const ref=n=>n.k==='c'?`(${n.v})`:n.k==='x'?`X[${n.v}]`:n.k==='t'?`T[${n.v}]`:'v'+n.id;
    let body='';
    for(const n of this.nodes){if(!need.has(n.id)||n.k==='c'||n.k==='x'||n.k==='t')continue;
      const a=ref(n.a),b=n.b?ref(n.b):'';
      const e=n.k==='sqrt'?`Math.sqrt(Math.max(0,${a}))`:n.k==='fn'?(n.v==='acosc'?`Math.acos(Math.max(-1,Math.min(1,${a})))`:`${MATH1[n.v]}(${a})`):n.k==='pow'?`Math.pow(${a},${b})`:n.k==='min'||n.k==='max'?`Math.${n.k}(${a},${b})`:`${a}${n.k}${b}`;
      body+=`const v${n.id}=${e};\n`}
    outs.forEach((n,i)=>{body+=`O[${i}]=${ref(n)};\n`});
    return new Function('X','T','O',body);
  }
}
class SymCtx{
  constructor(unknowns){
    this.S=new Sym();this.B=[];this.Bkey=new Map();this.U=unknowns;this.words=[];this.nums=[];
    for(const u of unknowns){if(u.kind==='word'){u.p=this.words.length;this.words.push(u)}else{u.j=this.nums.length;this.nums.push(u)}}
    this.slots=[];this.slotKey=new Map();this.gcache=new Map();this.usedIdx=new Set();this.cn=0;
  }
  fixed(key,mk,label,idx){
    if(this.Bkey.has(key))return this.Bkey.get(key);
    const k=this.B.length;this.B.push({key,v:mk(),label});this.Bkey.set(key,k);
    if(idx!==undefined)for(const i of [].concat(idx))this.usedIdx.add(i);
    return k;
  }
  G(a,b){ // a, b: basis refs; fixed k >= 0, unknown word p as -1-p
    const S=this.S;
    if(a>=0&&b>=0){const key=Math.min(a,b)+','+Math.max(a,b);if(!this.gcache.has(key)){const x=this.B[a].v,y=this.B[b].v;let d=0;for(let j=0;j<x.length;j++)d+=x[j]*y[j];this.gcache.set(key,d)}return S.c(this.gcache.get(key))}
    if(a===b)return S.c(1);
    let key;if(a<0&&b<0){const p=-1-a,q=-1-b;key=`pq${Math.min(p,q)},${Math.max(p,q)}`;if(!this.slotKey.has(key)){this.slotKey.set(key,this.slots.length);this.slots.push({t:'pq',p:Math.min(p,q),q:Math.max(p,q)})}}
    else{const p=a<0?-1-a:-1-b,k=a<0?b:a;key=`pf${p},${k}`;if(!this.slotKey.has(key)){this.slotKey.set(key,this.slots.length);this.slots.push({t:'pf',p,k})}}
    return S.slot(this.slotKey.get(key));
  }
  dot(u,v){const S=this.S;let s=S.c(0);for(const [a,ca] of u)for(const [b,cb] of v)s=S.add(s,S.mul(S.mul(ca,cb),this.G(a,b)));return s}
  lin(u,v,sa,sb){const S=this.S,out=new Map();
    for(const [a,c] of u)out.set(a,S.mul(sa,c));
    for(const [b,c] of v){const t=S.mul(sb,c);out.set(b,out.has(b)?S.add(out.get(b),t):t)}
    return out}
  scale(u,s){const out=new Map();for(const [a,c] of u)out.set(a,this.S.mul(s,c));return out}
  known(u){ // a vector with no unknowns, as numbers
    const D=SP.D,v=new Float32Array(D);
    for(const [a,c] of u){if(a<0||c.k!=='c')return null;const b=this.B[a].v;for(let j=0;j<D;j++)v[j]+=c.v*b[j]}
    return v;
  }
}
// parse one row of a system: an expression, or "expr rel expr"
function symParse(segs,ctx){
  const t=tokenize(segs),S=ctx.S;let p=0;
  const peek=()=>t[p]&&t[p].k,eat=k=>{if(peek()!==k)throw new Error(`Expected "${k}"${t[p]?'':' before the end'}.`);p++};
  const isV=a=>!!a.vec;
  function expr(){let a=term();while(peek()==='+'||peek()==='-'){const op=t[p++].k,b=term();
      if(isV(a)!==isV(b))throw new Error("Can't add a number to a vector.");
      a=isV(a)?{vec:ctx.lin(a.vec,b.vec,S.c(1),S.c(op==='+'?1:-1))}:{s:op==='+'?S.add(a.s,b.s):S.sub(a.s,b.s)}}
    return a}
  function term(){let a=unary();while(peek()==='*'||peek()==='/'){const op=t[p++].k,b=unary();
      if(isV(a)&&isV(b))throw new Error("Multiplying two vectors isn't defined here; use sim(a, b) or dot(a, b).");
      if(op==='/'){if(isV(b))throw new Error("Can't divide by a vector.");a=isV(a)?{vec:ctx.scale(a.vec,S.div(S.c(1),b.s))}:{s:S.div(a.s,b.s)}}
      else a=isV(a)?{vec:ctx.scale(a.vec,b.s)}:isV(b)?{vec:ctx.scale(b.vec,a.s)}:{s:S.mul(a.s,b.s)}}
    return a}
  function unary(){if(peek()==='-'){p++;const a=unary();return isV(a)?{vec:ctx.scale(a.vec,S.c(-1))}:{s:S.sub(S.c(0),a.s)}}if(peek()==='+'){p++;return unary()}return power()}
  function power(){const a=atom();if(peek()!=='^')return a;p++;const b=unary();if(isV(a)||isV(b))throw new Error('^ raises a number to a number power; for vectors use sim, dot or norm.');return{s:S.pow(a.s,b.s)}}
  function args(){eat('(');const a=[];if(peek()!==')'){a.push(expr());while(peek()===','){p++;a.push(expr())}}eat(')');return a}
  function atom(){
    const tk=t[p];if(!tk)throw new Error('The formula ends too early.');
    if(tk.k==='n'){p++;if(!isFinite(tk.v))throw new Error('inf only appears inside center( ).');return{s:S.c(tk.v)}}
    if(tk.k==='('){p++;const a=expr();eat(')');return a}
    if(tk.k==='f'){p++;return call(tk.w,args())}
    if(tk.k==='mu'){p++;const k=ctx.fixed('mu',muVec,'μ');return{vec:new Map([[k,S.c(1)]])}}
    if(tk.k==='v'){p++;const u=ctx.U.find(x=>x.name===tk.name);if(!u)throw new Error(`"${tk.name}" isn't a declared unknown.`);
      return u.kind==='word'?{vec:new Map([[-1-u.p,S.c(1)]])}:{s:S.num(u.j)}}
    if(tk.k==='w'){p++;
      if(FUN.has(tk.w)&&peek()==='(')return call(tk.w,args());
      let k;
      if(SP.kind==='sense'){if(!tk.ids)throw new Error(strayError([tk.w],'sense'));const ids=tk.ids;k=ctx.fixed('s'+ids.join('+'),()=>meanVec(ids),itemLabel(tk.w,ids),ids)}
      else{const i=SP.index(tk.w);if(i===undefined)throw new Error(SP.notFound(tk.w));k=ctx.fixed('w'+i,()=>row(i),tk.w,i)}
      return{vec:new Map([[k,S.c(1)]])};
    }
    if(tk.k==='rel')throw new Error(`"${tk.op}" can only appear once, between two sides.`);
    throw new Error(`Unexpected "${tk.k}".`);
  }
  const needV=(name,a,n)=>{if(a.length!==n)throw new Error(`${name}() takes ${n===1?'one argument':n+' arguments'}.`);for(const x of a)if(!isV(x))throw new Error(`${name}() takes words or vectors.`)};
  function call(name,a){
    if(name==='mean'){if(!a.length)throw new Error('mean() needs at least one argument.');for(const x of a)if(!isV(x))throw new Error('mean() takes words or vectors.');
      let v=a[0].vec;for(let i=1;i<a.length;i++)v=ctx.lin(v,a[i].vec,S.c(1),S.c(1));return{vec:ctx.scale(v,S.c(1/a.length))}}
    if(name==='pc'){const [n,...rest]=a;if(!n||isV(n)||n.s.k!=='c')throw new Error('pc(n, a, b, …) starts with which component, a plain number n = 1, 2, …');
      const vs=rest.map(x=>{if(!isV(x))throw new Error('pc() takes words or vectors after n.');const v=ctx.known(x.vec);if(!v)throw new Error("pc() can't contain unknowns.");return v});
      const v=pcVec(n.s.v,vs);const k=ctx.fixed('pc'+(ctx.cn++),()=>v,'pc');return{vec:new Map([[k,S.c(1)]])}}
    if(name==='rotate'){if(a.length<3||a.length>4||!a.slice(0,3).every(isV)||(a[3]&&isV(a[3])))throw new Error('rotate() takes three vectors and an optional angle in degrees: rotate(x, a, b) or rotate(x, a, b, θ).');
      // Orthonormal u1, u2 for the plane of A and B (Gram-Schmidt), then x + ((c-1)p1 - s p2) u1 + ((c-1)p2 + s p1) u2, where p_i = x·u_i
      const X=a[0].vec,A=a[1].vec,B=a[2].vec,one=S.c(1);
      const u1=ctx.scale(A,S.div(one,S.sqrt(ctx.dot(A,A)))),bp=ctx.dot(B,u1),W=ctx.lin(B,u1,one,S.sub(S.c(0),bp)),nw=S.sqrt(ctx.dot(W,W)),u2=ctx.scale(W,S.div(one,nw));
      let c,sn;if(a[3]){const r=S.mul(a[3].s,S.c(Math.PI/180));c=S.fn1('cos',r);sn=S.fn1('sin',r)}else{const nb=S.sqrt(ctx.dot(B,B));c=S.div(bp,nb);sn=S.div(nw,nb)}
      const p1=ctx.dot(X,u1),p2=ctx.dot(X,u2),cm=S.sub(c,one);
      return{vec:ctx.lin(ctx.lin(X,u1,one,S.sub(S.mul(cm,p1),S.mul(sn,p2))),u2,one,S.add(S.mul(cm,p2),S.mul(sn,p1)))}}
    if(name==='basis'){const n=a.length===1&&!isV(a[0])&&a[0].s.k==='c'?a[0].s.v:NaN;const v=basisVec(n);const k=ctx.fixed('e'+n,()=>v,'e'+n);return{vec:new Map([[k,S.c(1)]])}}
    if(MATH1F[name]){if(a.length!==1||isV(a[0]))throw new Error(`${name}() takes one number${name==='sqrt'||name==='abs'?`; for a vector's length use norm()`:''}.`);return{s:S.fn1(name,a[0].s)}}
    if(name==='deg'){if(a.length!==1||isV(a[0]))throw new Error('deg() takes one number, an angle in radians.');return{s:S.mul(a[0].s,S.c(180/Math.PI))}}
    if(name==='min'||name==='max'){if(!a.length||a.some(isV))throw new Error(`${name}() takes numbers.`);let r=a[0].s;for(let i=1;i<a.length;i++)r=S.mm(name,r,a[i].s);return{s:r}}
    if(name==='angle'){needV(name,a,2);const c=S.div(ctx.dot(a[0].vec,a[1].vec),S.sqrt(S.mul(ctx.dot(a[0].vec,a[0].vec),ctx.dot(a[1].vec,a[1].vec))));return{s:S.mul(S.fn1('acosc',c),S.c(180/Math.PI))}}
    if(name==='sim'){needV(name,a,2);return{s:S.div(ctx.dot(a[0].vec,a[1].vec),S.sqrt(S.mul(ctx.dot(a[0].vec,a[0].vec),ctx.dot(a[1].vec,a[1].vec))))}}
    if(name==='dot'){needV(name,a,2);return{s:ctx.dot(a[0].vec,a[1].vec)}}
    if(name==='norm'){needV(name,a,1);return{s:S.sqrt(ctx.dot(a[0].vec,a[0].vec))}}
    if(name==='dist'){needV(name,a,2);const d=ctx.lin(a[0].vec,a[1].vec,S.c(1),S.c(-1));return{s:S.sqrt(ctx.dot(d,d))}}
    if(name==='unit'){needV(name,a,1);return{vec:ctx.scale(a[0].vec,S.div(S.c(1),S.sqrt(ctx.dot(a[0].vec,a[0].vec))))}}
    if(name==='median'||name==='center'){
      let pp=1,rest=a;if(name==='center'){const [q,...r]=a;if(!q||isV(q)||q.s.k!=='c'||!(q.s.v>0))throw new Error('center() starts with a positive power p, e.g. center(1, a, b, c).');pp=q.s.v;rest=r}
      if(!rest.length)throw new Error(`${name}() needs at least one vector.`);
      const vs=rest.map(x=>{if(!isV(x))throw new Error(`${name}() takes words or vectors.`);const v=ctx.known(x.vec);if(!v)throw new Error(`${name}() can't contain unknowns: its result isn't a simple combination of its inputs.`);return v});
      const k=ctx.fixed('c'+(ctx.cn++),()=>center(pp,vs),name);return{vec:new Map([[k,S.c(1)]])};
    }
    throw new Error(`Unknown function ${name}().`);
  }
  const lhs=expr();let rel=null,rhs=null;
  if(peek()==='rel'){rel=t[p++].op;rhs=expr()}
  {const nf=t[p]&&t[p].k==='('&&p>0&&(t[p-1].w||t[p-1].name);if(nf)throw new Error(`"${t[p-1].w||t[p-1].name}" isn't a function; the functions are listed in the formula reference.`);}if(p<t.length)throw new Error(`Unexpected "${t[p].w||t[p].op||t[p].name||t[p].k}" after the ${rel?'right side':'expression'} ends.`);
  return{lhs,rel,rhs};
}
// one system: rows [{type:'cond'|'max'|'min', segs}]
function buildProblem(unknowns,rows,cmp){
  const ctx=new SymCtx(unknowns.map(u=>({...u}))),S=ctx.S,outs=[],R=[];
  rows.forEach((r,ri)=>{
    let q;try{q=symParse(r.segs,ctx)}catch(e){e.message=`Row ${ri+1}: `+e.message;throw e}
    const at=outs.length;
    if(r.type==='cond'){
      if(!q.rel)throw new Error(`Row ${ri+1} is a condition but has no =, <= or >=. Write one, or switch the row to maximize or minimize.`);
      const vl=!!q.lhs.vec,vr=!!q.rhs.vec;
      if(vl!==vr)throw new Error(`Row ${ri+1} compares a vector with a number.`);
      if(vl){if(q.rel!=='=')throw new Error(`Row ${ri+1}: vectors can only be set equal; inequalities compare numbers.`);
        const L=q.lhs.vec,Rv=q.rhs.vec,d=ctx.lin(L,Rv,S.c(1),S.c(-1)),ll=ctx.dot(L,L),rr=ctx.dot(Rv,Rv),lr=ctx.dot(L,Rv),dd=ctx.dot(d,d);
        const cs=S.div(lr,S.sqrt(S.mul(ll,rr)));
        outs.push(cmp==='dist'?dd:S.sub(S.c(2),S.mul(S.c(2),cs)),cs,dd);R.push({kind:'veq',i:at,row:ri,w:r.w??1,hard:!!r.hard});
      }else{outs.push(S.sub(q.lhs.s,q.rhs.s),q.lhs.s,q.rhs.s);R.push({kind:q.rel==='='?'eq':q.rel==='<='?'le':'ge',i:at,row:ri,w:r.w??1,hard:r.hard===undefined?q.rel!=='=':!!r.hard})}
    }else{
      if(q.rel)throw new Error(`Row ${ri+1} is an objective, so it shouldn't contain "${q.rel}".`);
      if(q.lhs.vec)throw new Error(`Row ${ri+1}: an objective must be a number, e.g. sim(x, cat).`);
      outs.push(q.lhs.s);R.push({kind:'obj',i:at,row:ri,sign:r.type==='max'?1:-1});
    }
  });
  if(R.filter(r=>r.kind==='obj').length>1)throw new Error('Use at most one objective; to combine two, add them in one row.');
  const fn=S.compile(outs);
  return{ctx,R,fn,nOut:outs.length,cmp,hasObj:R.some(r=>r.kind==='obj'),nw:ctx.words.length,nn:ctx.nums.length,m:ctx.B.length};
}
// the number minimized: squared errors of the conditions (weighted against the objective when there is one)
const TIE=1e-4,INFEAS=1e9; // an answer breaking a hard condition (by more than 1e-6) ranks after all that don't
const sRank=m=>m.F+(m.V>1e-12?INFEAS:0);
// TIE: weight of the length tie-break for vector conditions compared by direction
function meritOf(P,O,rho,eps,soft){ // soft: leave the inequalities out (for measuring the flat directions only)
  // Each condition's squared error e² counts with its weight; a hard condition counts with a steep weight instead, and
  // any answer breaking a hard condition ranks after every answer that breaks none (sRank). After a fit, the numbers
  // are moved exactly onto the hard conditions that are binding (sProject).
  let F=0,E=0,V=0;const wc=P.hasObj?rho:1,wh=1e6*Math.max(1,wc);
  for(const r of P.R){const v=O[r.i];
    if(r.kind==='obj'){F-=r.sign*v;continue}
    const e2=r.kind==='eq'?v*v:r.kind==='le'?Math.max(0,v)**2:r.kind==='ge'?Math.max(0,-v)**2:v;
    E+=e2;
    if(r.kind==='veq'&&eps&&P.cmp==='cos')F+=eps*O[r.i+2];
    if(soft&&(r.kind==='le'||r.kind==='ge'))continue;
    if(soft==='lag'&&r.hard)continue;
    if(r.hard){F+=wh*e2;if(!soft)V+=e2}else F+=wc*r.w*e2;
  }
  return{F,E,V};
}
// The value c of a hard condition that must be 0 (equation) or <= 0 (inequality); vector conditions are handled by
// their steep weight only.
const sC=(r,O)=>r.kind==='eq'?O[r.i]:r.kind==='le'?O[r.i]:-O[r.i];
// Newton projection onto the binding hard conditions: z <- z - J^T (J J^T)^-1 c, repeated; J by central differences.
// state: {get(), set(v), n} over a flat parameter vector; evalO() refreshes O at the current parameters.
function sProject(P,O,evalO,x0,retract,fval){
  // Two guesses at which inequalities bind: those broken or within 1e-6 of their limit, and those actually broken.
  // A fit stopped by a steep wall can end a hair inside it, so the first guess usually wins; the lower merit decides.
  const H=P.R.filter(r=>r.hard&&r.kind!=='veq');if(!H.length||!x0.length)return x0;
  evalO(x0);const c0=new Map(H.map(r=>[r,sC(r,O)]));
  let best=x0,bf=fval?fval(x0):0;
  for(const lim of [-1e-6,-1e-12]){const x=sProjectOnce(P,O,evalO,x0,retract,H,H.filter(r=>r.kind==='eq'||c0.get(r)>lim));
    if(x===x0)continue;const f=fval?fval(x):0;
    // If the fit broke a hard condition, the projection is needed. If it didn't, the projection is kept only when the
    // other conditions strictly prefer it: a point a hair inside a wall fits just as well as one on it.
    const broke=H.some(r=>r.kind==='eq'?Math.abs(c0.get(r))>1e-12:c0.get(r)>1e-12);
    if((broke&&best===x0)||f<bf-1e-13*Math.max(1,Math.abs(bf))){best=x;bf=f}}
  return best;
}
function sProjectOnce(P,O,evalO,x0,retract,H,act){
  let x=Float64Array.from(x0);
  for(let round=0;round<3&&act.length;round++){
    for(let it=0;it<30;it++){
      evalO(x);const c=act.map(r=>sC(r,O));if(Math.max(...c.map(Math.abs))<1e-13)break;
      const J=act.map(()=>new Float64Array(x.length));
      for(let i=0;i<x.length;i++){const h=1e-7*(1+Math.abs(x[i])),o=x[i];x[i]=o+h;evalO(x);const a=act.map(r=>sC(r,O));x[i]=o-h;evalO(x);const b=act.map(r=>sC(r,O));x[i]=o;act.forEach((_,j)=>{J[j][i]=(a[j]-b[j])/(2*h)})}
      const m=act.length,A=J.map(a=>J.map(b=>vdot(a,b)));for(let j=0;j<m;j++)A[j][j]+=1e-14;
      const lam=solveSmall(A,c);if(!lam)return x0;
      for(let i=0;i<x.length;i++){let d=0;for(let j=0;j<m;j++)d+=J[j][i]*lam[j];x[i]-=d}
      if(retract)retract(x);
    }
    evalO(x);const more=H.filter(r=>!act.includes(r)&&sC(r,O)>1e-12);if(!more.length)break;act=act.concat(more);
  }
  evalO(x);if(act.some(r=>Math.abs(sC(r,O))>1e-9)||H.some(r=>r.kind!=='eq'&&sC(r,O)>1e-9))return x0; // couldn't: keep the fit
  return x;
}
function solveSmall(A,b){ // Gaussian elimination with partial pivoting
  const n=b.length,M=A.map((r,i)=>[...r,b[i]]);
  for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;if(Math.abs(M[p][c])<1e-300)return null;[M[c],M[p]]=[M[p],M[c]];
    for(let r=0;r<n;r++){if(r===c)continue;const f=M[r][c]/M[c][c];for(let k=c;k<=n;k++)M[r][k]-=f*M[c][k]}}
  return M.map((r,i)=>r[n]/r[i]);
}
// quasi-Newton over the number unknowns, with numerical gradients
function bfgs(f,x0,maxIt){
  const n=x0.length;let x=Float64Array.from(x0),fx=f(x);if(!n)return{x,f:fx};
  const grad=(x,fx)=>{const g=new Float64Array(n);for(let i=0;i<n;i++){const h=1e-6*(1+Math.abs(x[i])),o=x[i];x[i]=o+h;const a=f(x);x[i]=o-h;const b=f(x);x[i]=o;g[i]=(a-b)/(2*h)}return g};
  let g=grad(x,fx),H=Array.from({length:n},(_,i)=>{const r=new Float64Array(n);r[i]=1;return r});
  for(let it=0;it<maxIt;it++){
    const d=new Float64Array(n);for(let i=0;i<n;i++){let s=0;for(let j=0;j<n;j++)s-=H[i][j]*g[j];d[i]=s}
    let gd=0;for(let i=0;i<n;i++)gd+=g[i]*d[i];
    if(!(gd<0)){for(let i=0;i<n;i++){H[i].fill(0);H[i][i]=1;d[i]=-g[i]}gd=-g.reduce((s,v)=>s+v*v,0)}
    if(gd>-1e-20)break;
    let step=1,xn,fn;for(;;){xn=x.map((v,i)=>v+step*d[i]);fn=f(xn);if(fn<=fx+1e-4*step*gd||step<1e-10)break;step/=2}
    if(!(fn<fx)){break}
    const gn=grad(xn,fn),sv=xn.map((v,i)=>v-x[i]),yv=gn.map((v,i)=>v-g[i]);let sy=0;for(let i=0;i<n;i++)sy+=sv[i]*yv[i];
    if(sy>1e-14){const Hy=new Float64Array(n);for(let i=0;i<n;i++){let s=0;for(let j=0;j<n;j++)s+=H[i][j]*yv[j];Hy[i]=s}let yHy=0;for(let i=0;i<n;i++)yHy+=yv[i]*Hy[i];
      for(let i=0;i<n;i++)for(let j=0;j<n;j++)H[i][j]+=((sy+yHy)*sv[i]*sv[j])/(sy*sy)-(Hy[i]*sv[j]+sv[i]*Hy[j])/sy}
    const dx=Math.sqrt(sv.reduce((s,v)=>s+v*v,0));x=xn;fx=fn;g=gn;
    if(dx<1e-11||Math.sqrt(g.reduce((s,v)=>s+v*v,0))<1e-11)break;
  }
  return{x,f:fx};
}
function eigSym(A){ // eigenvalues of a small symmetric matrix (cyclic Jacobi)
  const n=A.length,a=A.map(r=>Float64Array.from(r));
  for(let sweep=0;sweep<60;sweep++){
    let off=0;for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)off+=a[i][j]*a[i][j];if(off<1e-22)break;
    for(let p=0;p<n;p++)for(let q=p+1;q<n;q++){if(Math.abs(a[p][q])<1e-300)continue;
      const th=(a[q][q]-a[p][p])/(2*a[p][q]),t=Math.sign(th||1)/(Math.abs(th)+Math.sqrt(th*th+1)),c=1/Math.sqrt(t*t+1),s=t*c;
      for(let k=0;k<n;k++){const akp=a[k][p],akq=a[k][q];a[k][p]=c*akp-s*akq;a[k][q]=s*akp+c*akq}
      for(let k=0;k<n;k++){const apk=a[p][k],aqk=a[q][k];a[p][k]=c*apk-s*aqk;a[q][k]=s*apk+c*aqk}}
  }
  return a.map((r,i)=>r[i]);
}
const vdot=(a,b)=>{let s=0;for(let j=0;j<a.length;j++)s+=a[j]*b[j];return s};
function orthoBasis(vs,tol=1e-8){const out=[];for(const v0 of vs){const v=Float64Array.from(v0);for(const q of out){const d=vdot(v,q);for(let j=0;j<v.length;j++)v[j]-=d*q[j]}
  for(const q of out){const d=vdot(v,q);for(let j=0;j<v.length;j++)v[j]-=d*q[j]}const l=Math.sqrt(vdot(v,v));if(l>tol){for(let j=0;j<v.length;j++)v[j]/=l;out.push(v)}}return out}
