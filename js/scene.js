// The page's scenery: the thin film behind everything, the field of real words in the header, the stacked edges of the
// panels, and small motions. Nothing here changes a result; without WebGL, or with reduced motion, the page still works.
const stillQ=matchMedia('(prefers-reduced-motion: reduce)'),isStill=()=>stillQ.matches,rootEl=document.documentElement;
const isLight=()=>rootEl.dataset.theme==='light';

// ---------- light or dark (remembered; the <head> applies it before the page is drawn) ----------
function themeLabel(){$('theme').textContent=isLight()?'Dark mode':'Light mode'}
$('theme').addEventListener('click',()=>{
  if(isLight())delete rootEl.dataset.theme;else rootEl.dataset.theme='light';
  try{localStorage.setItem('wa-theme',isLight()?'light':'dark')}catch(e){}
  themeLabel();sceneOnce()});
themeLabel();

// ---------- the film: colors of a thin layer, from its thickness ----------
// Light reflected from a film of optical thickness d has intensity sin²(2πd/λ) at wavelength λ: black where the film is
// thinnest, then bands of color. The thickness is slowly drifting noise; the pointer and each new answer press on it.
const FILM_FS=`precision highp float;
uniform vec2 R;uniform float T,S,Lt;uniform vec3 M;uniform vec3 P[3];
float h(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<3;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
void main(){
  vec2 u=gl_FragCoord.xy/R.y,p=u*.8+S;float t=T*.03;
  vec2 q=vec2(fb(p+t),fb(p+vec2(5.2,1.3)-t*.8));
  vec2 r=vec2(fb(p+1.5*q+vec2(1.7,9.2)+t*.6),fb(p+1.5*q+vec2(8.3,2.8)-t*.5));
  float f=fb(p+1.7*r),d=.04+.5*pow(smoothstep(.3,.72,f),1.4);
  vec2 m=u-M.xy;d+=.07*M.z*exp(-dot(m,m)*16.);
  for(int i=0;i<3;i++){float a=P[i].z;if(a<3.){float w=(distance(u,P[i].xy)-a*.6)*8.;d+=.16*exp(-w*w)*(1.-a/3.);}}
  vec3 c=sin(6.2832*d/vec3(.65,.53,.45));c*=c;
  float veil=.25+.75*smoothstep(.3,.6,q.x);
  vec3 dark=vec3(.024,.052,.06)+mix(vec3(dot(c,vec3(.33))),c,.8)*.17*veil;
  vec3 light=vec3(.925,.94,.94)+(c-.5)*.13*veil;
  gl_FragColor=vec4(mix(dark,light,Lt)+(h(gl_FragCoord.xy+T)-.5)/200.,1.);
}`;
const FILM_SEED={word:0,nb:3.7,sense:8.1}; // each vector space has its own patch of film
const film=(()=>{
  const c=$('film'),gl=c.getContext('webgl',{antialias:false,depth:false,alpha:false,powerPreference:'low-power'});if(!gl)return null;
  const sh=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);return s},pr=gl.createProgram();
  gl.attachShader(pr,sh(gl.VERTEX_SHADER,'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FILM_FS));gl.linkProgram(pr);
  if(!gl.getProgramParameter(pr,gl.LINK_STATUS))return null;
  gl.useProgram(pr);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.bindAttribLocation(pr,0,'a');gl.vertexAttribPointer(gl.getAttribLocation(pr,'a'),2,gl.FLOAT,false,0,0);
  const U=Object.fromEntries(['R','T','S','Lt','M','P'].map(k=>[k,gl.getUniformLocation(pr,k)]));
  const o={seed:0,lt:isLight()?1:0,press:0,waves:[]};
  o.size=()=>{c.width=Math.max(2,Math.round(innerWidth/3));c.height=Math.max(2,Math.round(innerHeight/3));gl.viewport(0,0,c.width,c.height)};
  o.draw=now=>{
    const still=isStill(),k=still?1:.06,H=innerHeight;
    o.seed+=((FILM_SEED[SP?SP.id:'word'])-o.seed)*k*.4;o.lt+=((isLight()?1:0)-o.lt)*(still?1:.14);o.press+=((ptr.on?1:0)-o.press)*k;
    gl.uniform2f(U.R,c.width,c.height);gl.uniform1f(U.T,still?40:40+now/1000);gl.uniform1f(U.S,o.seed);gl.uniform1f(U.Lt,o.lt);
    gl.uniform3f(U.M,ptr.x/H,1-ptr.y/H,o.press);
    const w=[];for(let i=0;i<3;i++){const v=o.waves[i];w.push(...(v?[v.x/H,1-v.y/H,(now-v.t)/1000]:[0,0,9]))}
    gl.uniform3fv(U.P,w);gl.drawArrays(gl.TRIANGLES,0,3);
  };
  c.addEventListener('webglcontextlost',e=>{e.preventDefault();c.hidden=true});
  o.size();return o;
})();
if(!film)$('film').hidden=true;
function filmWave(el){ // a ripple from the middle of an element, when a new answer arrives
  if(!film||isStill())return;const r=el.getBoundingClientRect();if(!r.width||r.bottom<0||r.top>innerHeight)return;
  film.waves.unshift({x:r.left+r.width/2,y:r.top+Math.min(r.height/2,200),t:performance.now()});film.waves.length=Math.min(3,film.waves.length);
}

// ---------- the word field in the header, on the current space's top three components ----------
// The named words are chosen by hand, so that a visitor is met by pleasant ones: a random sample of a news vocabulary is
// full of surnames and bad news. The unnamed dots around them are a random sample. An answer brings its own words.
const FIELD_WORDS=`river garden violin lantern orange kitchen bicycle galaxy mountain honey teacher puzzle ocean candle poem
 rabbit bridge copper window laughter forest cinnamon telescope sailing blanket melody autumn library dolphin bread
 painting thunder velvet compass summer orchard piano feather island coffee sculpture meadow silver kite harbor chocolate
 geometry sparrow festival marble rainbow pottery lighthouse tulip dancing planet sweater peach theater glacier friend
 butterfly saddle lemon moonlight algebra waterfall quilt owl jasmine carpenter snowflake drum valley pancake curious ruby
 canyon whisper astronomer basil canoe emerald flute picnic turtle novel breeze cedar clock ballet strawberry comet
 gentle hammock ink otter sunrise walnut cello pebble courage maple origami bakery swan lagoon wisdom cotton trumpet
 daisy horizon tea hedgehog ribbon desert kindness almond sketch volcano penguin wool chess clover paradise ginger
 constellation gardener lake crystal squirrel opera saffron wonder birch tapestry cloud hummingbird bronze imagination
 plum village fox mirror snow architect vanilla song dragonfly pine beach joyful mosaic oak telephone wheat starlight
 embroidery robin castle cherry logic ladder pear elephant ferry sapphire hiking mint notebook moon fiddle coral stream
 bamboo adventure pumpkin whale guitar amber waltz satin seashell harvest eagle porcelain rhythm lavender explorer cello`.split(/\s+/);
let deepPts=[],deepAim=null,deepHome=[.6,.2],deepBorn=0,deepTh=.6,deepPh=.2,deepZoom=1,deepSeen=true;
const deepC=$('deep'),deepG=deepC.getContext('2d');
// Turning by th about the vertical axis and then ph about the horizontal one brings any point to the front.
const deepTurn=([x,y,z],th,ph)=>{const c=Math.cos(th),s=Math.sin(th),cp=Math.cos(ph),sp=Math.sin(ph),z1=z*c-x*s;return[x*c+z*s,y*cp-z1*sp,z1*cp+y*sp]};
const deepFront=([x,y,z])=>[Math.atan2(-x,z),Math.atan2(y,Math.hypot(x,z))];
const deepNear=z=>1/Math.max(.35,1-z*.13); // closer points are drawn larger
function deepSpace(){ // choose the entries once per space
  if(!SP.deep){
    const out=[],used=new Set(),add=(i,w)=>{if(used.has(i))return;used.add(i);const v=row(i);out.push({w,v,at:huePlace(v),h:hueAt(i),shown:!!w&&out.length%5===0,a:0,glow:0,to:0})};
    for(const w of FIELD_WORDS)if(SP.has(w))add(SP.kind==='sense'?SP.senses(w)[0]:SP.index(w),w);
    const mid=[0,1,2].map(k=>out.reduce((t,p)=>t+p.at[k],0)/out.length),want=innerWidth<700?120:380,lim=SP.kind==='word'?20000:SP.N;
    for(let k=0;k<want;k++)add(Math.floor(((k*.6180339887)%1)*lim),'');
    SP.deep={pts:out,home:deepFront(mid)};
  }
  deepPts=SP.deep.pts;deepHome=SP.deep.home;[deepTh,deepPh]=deepHome;deepZoom=1;deepAim=null;for(const p of deepPts)p.to=p.glow=0;deepBorn=performance.now();
}
function deepFocus(v,given,near){ // face an answer and move in on it; entries light up by their cosine with it
  if(!v){deepAim=null;for(const p of deepPts)p.to=0;sceneOnce();return}
  for(const p of deepPts)p.to=Math.min(1,Math.max(0,(cos(p.v,v)-.15)/.35));
  const mk=(p,kind,k)=>({w:p.label,at:huePlace(p.v),h:hueOf(p.v),kind,shown:kind==='in'||k<5,a:0,side:0}),at=huePlace(v),face=deepFront(at),pts=[...given.map((p,k)=>mk(p,'in',k)),...near.map((p,k)=>mk(p,'nb',k))];
  let zoom=3; // as close as keeps all of these words in view
  for(const p of pts){const [x,y,z]=deepTurn(p.at,...face),k=deepNear(z);zoom=Math.min(zoom,1.4/(Math.abs(x*k)||.01),1.9/(Math.abs(y*k)||.01))}
  deepAim={at,h:hueOf(v),pts,face,zoom:Math.max(.55,zoom),a:0};sceneOnce();
}
const deepColor=(h,a)=>{const k=isLight()?'.5 .13 ':'.84 .11 ';return `oklch(${k}${h} / ${a.toFixed(3)})`};
function deepDraw(now){
  const W=deepC.clientWidth,H=deepC.clientHeight,dpr=Math.min(2,devicePixelRatio||1);if(!W||!H)return;
  if(deepC.width!==Math.round(W*dpr)||deepC.height!==Math.round(H*dpr)){deepC.width=Math.round(W*dpr);deepC.height=Math.round(H*dpr)}
  const g=deepG,still=isStill();g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);if(!deepPts.length)return;
  const ease=still?1:.055,[th1,ph1]=deepAim?deepAim.face:deepHome;let d=(th1-deepTh)%(2*Math.PI);if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;
  deepTh+=d*ease;deepPh+=(ph1-deepPh)*ease;deepZoom+=((deepAim?deepAim.zoom:1)-deepZoom)*ease;if(deepAim)deepAim.a+=(1-deepAim.a)*ease;
  const sway=still?0:deepAim?.1:.45,th=deepTh+sway*Math.sin(now/7000)+stack.x*.08,ph=deepPh+sway*.4*Math.sin(now/9100)+stack.y*.08;
  const wide=W>700,cx=W*.8,cy=H*(wide?.5:.3),ry=H*.2,rx=Math.min(W*.1,ry*2),f=still?1:Math.min(1,(now-deepBorn)/1800),grow=(1-(1-f)**3)*deepZoom;
  const put=at=>{const [x,y,z]=deepTurn(at,th,ph),k=grow*deepNear(z);return[cx+x*k*rx,cy-y*k*ry,Math.min(1,Math.max(0,.5+z*.22))]};
  const taken=[],hits=b=>b[0]<2||b[2]>W-2||b[1]<0||b[3]>H||taken.some(o=>b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]);
  let ring=null; // the answer's ring: a dot touching it is labeled from the ring's edge
  // a label goes right, left, above or below its dot, keeps its side while that is free, and fades when there's no room
  const label=(p,want,strong)=>{
    const w=g.measureText(p.w).width,by=ring&&Math.hypot(p.x-ring[0],p.y-ring[1])<20,X=by?ring[0]:p.x,Y=by?ring[1]:p.y,o=by?8:0,at=[[X+9+o,Y+4],[X-9-o-w,Y+4],[X-w/2,Y-10-o],[X-w/2,Y+18+o]],box=([x,y])=>[x-3,y-11,x+w+3,y+4];let ok=false;
    if(want>0)for(let q=0;q<4;q++){const s=((p.side||0)+q)%4,b=box(at[s]);if(hits(b))continue;if(q){p.side=s;p.a=still?p.a:0}taken.push(b);ok=true;break}
    p.a+=((ok?want:0)-p.a)*(still?1:.12);if(p.a<.03)return;
    g.fillStyle=strong?(isLight()?`rgba(20,38,44,${p.a})`:`rgba(240,244,238,${p.a})`):deepColor(p.h,p.a);g.fillText(p.w,...at[p.side||0])};
  g.font='500 13px "Spline Sans",system-ui,sans-serif';
  const r=deepC.getBoundingClientRect(),mx=ptr.x-r.left,my=ptr.y-r.top;let hot=null,hd=200;
  const place=p=>{[p.x,p.y,p.z]=put(p.at);if(ptr.on&&p.w){const q=(p.x-mx)**2+(p.y-my)**2;if(q<hd){hd=q;hot=p}}};
  for(const p of deepPts){
    place(p);p.glow+=(p.to-p.glow)*ease;if(p.x<-20||p.x>W+20||p.y<-20||p.y>H+20)continue;
    g.fillStyle=deepColor(p.h,Math.min(1,(.1+.5*p.z*p.z)*(deepAim?.6:1)+p.glow*.5));g.beginPath();g.arc(p.x,p.y,.7+1.5*p.z+p.glow,0,7);g.fill();
  }
  if(deepAim){ // the answer, the words it was made from, and its neighbors
    const A=put(deepAim.at),al=deepAim.a;ring=A;taken.push([A[0]-11,A[1]-11,A[0]+11,A[1]+11]);
    for(const p of deepAim.pts){place(p);taken.push([p.x-4,p.y-4,p.x+4,p.y+4]);const made=p.kind==='in';
      g.strokeStyle=deepColor(p.h,al*(made?.6:.22));g.lineWidth=1;g.setLineDash(made?[2,5]:[]);g.lineDashOffset=still?0:-now/90;g.beginPath();g.moveTo(p.x,p.y);g.lineTo(A[0],A[1]);g.stroke();g.setLineDash([]);
      g.beginPath();g.arc(p.x,p.y,made?4:3,0,7);if(made){g.strokeStyle=deepColor(p.h,al);g.lineWidth=1.6;g.stroke()}else{g.fillStyle=deepColor(p.h,al);g.fill()}}
    const R=9+(still?0:Math.sin(now/900)),gr=g.createRadialGradient(A[0],A[1],0,A[0],A[1],R*3.2);gr.addColorStop(0,deepColor(deepAim.h,.55*al));gr.addColorStop(1,deepColor(deepAim.h,0));g.fillStyle=gr;g.beginPath();g.arc(A[0],A[1],R*3.2,0,7);g.fill();
    g.strokeStyle=deepColor(deepAim.h,al);g.lineWidth=1.5;g.beginPath();g.arc(A[0],A[1],R,0,7);g.stroke();
    if(hot)label(hot,1,true); // then the best neighbor gets the first choice of room
    const top=deepAim.pts.find(p=>p.kind==='nb');for(const p of [...(top?[top]:[]),...deepAim.pts.filter(p=>p!==top)])if(p!==hot)label(p,wide&&p.shown?al:0,true);
  }else if(hot)label(hot,1,true);
  // with an answer in view, the field's own words step back
  for(const p of deepPts)if(p.w&&p!==hot)label(p,wide&&!deepAim&&p.shown&&p.x>W*.6?Math.min(.85,Math.max(0,(p.z-.5)*4)):0);
}

// ---------- the pointer, and the stacked edges under each panel ----------
const ptr={x:innerWidth*.7,y:200,on:false},stack={x:.35,y:.5,tx:.35,ty:.5};
addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;ptr.x=e.clientX;ptr.y=e.clientY;ptr.on=true;stack.tx=e.clientX/innerWidth*2-1;stack.ty=e.clientY/innerHeight*2-1},{passive:true});
document.addEventListener('pointerleave',()=>{ptr.on=false});
function stackMove(force){
  const dx=stack.tx-stack.x,dy=stack.ty-stack.y;if(!force&&Math.abs(dx)+Math.abs(dy)<.004)return;
  stack.x+=dx*.12;stack.y+=dy*.12;
  for(const el of document.querySelectorAll('.panel:not([hidden]) .card')){const r=el.getBoundingClientRect();
    el.style.setProperty('--sx',(-stack.x*7).toFixed(2)+'px');el.style.setProperty('--sy',(7-stack.y*4).toFixed(2)+'px');
    el.style.setProperty('--cx',Math.round(ptr.x-r.left)+'px');el.style.setProperty('--cy',Math.round(ptr.y-r.top)+'px')}
}

// ---------- one clock for all of it: about 30 frames a second, and nothing while the header or the tab is out of sight ----------
new IntersectionObserver(es=>{deepSeen=es[es.length-1].isIntersecting}).observe(deepC);
let sceneT=0;
function sceneFrame(now){
  if(!isStill()){requestAnimationFrame(sceneFrame);if(now-sceneT<31)return;stackMove()}
  sceneT=now;if(film)film.draw(now);if(deepSeen)deepDraw(now);
}
const sceneOnce=()=>{if(isStill())requestAnimationFrame(sceneFrame)}; // with reduced motion, draw only when something changed
stillQ.addEventListener('change',()=>requestAnimationFrame(sceneFrame));
addEventListener('resize',()=>{if(film)film.size();sceneOnce()});
requestAnimationFrame(sceneFrame);

// ---------- new answers arrive with a short motion, but not while a slider is redrawing them many times a second ----------
for(const [id,figs] of Object.entries({r1:['svg'],sc1:[],r2:[],r3:[],r5:['gsvg'],r6:['psvg'],sout:[],eout:['espec']})){
  const els=[id,...figs].map($);let last=-1e9,t=0;
  new MutationObserver(()=>{const now=performance.now(),calm=now-last>700;last=now;clearTimeout(t);
    if(!els[0].firstElementChild)return;
    for(const e of els)e.classList.toggle('enter',calm);
    if(calm){filmWave(els[0]);t=setTimeout(()=>els.forEach(e=>e.classList.remove('enter')),1400)}}).observe(els[0],{childList:true});
}
// pointing at a result lights its dot on the map, and the other way around
const mapPair=[$('r1'),$('svg')];
for(const el of mapPair){
  el.addEventListener('pointerover',e=>{const w=e.target.closest('[data-w]')?.dataset.w;for(const box of mapPair){let any=false;for(const x of box.querySelectorAll('[data-w]')){const on=x.dataset.w===w;x.classList.toggle('hot',on);any=any||on}box.classList.toggle('picking',any)}});
  el.addEventListener('pointerleave',()=>{for(const box of mapPair){box.classList.remove('picking');box.querySelectorAll('.hot').forEach(x=>x.classList.remove('hot'))}});
}
// long descriptions show their first lines, with a button for the rest
for(const p of document.querySelectorAll('.panel .sub, .panel .how')){
  const b=document.createElement('button');b.type='button';b.className='more';b.hidden=true;b.textContent='Read more';b.setAttribute('aria-expanded','false');p.after(b);p.classList.add('clamp');
  b.addEventListener('click',()=>{const open=p.classList.toggle('clamp');b.textContent=open?'Read more':'Show less';b.setAttribute('aria-expanded',String(!open))});
  new ResizeObserver(()=>{if(p.classList.contains('clamp')&&p.clientHeight)b.hidden=p.scrollHeight<=p.clientHeight+3}).observe(p);
}
