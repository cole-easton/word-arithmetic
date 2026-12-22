// Word colors: a word's color is its place in the space, so words with similar vectors get similar colors.
// Take the top principal components of a sample of the vocabulary; a word's hue is its angle in the plane of the first
// two, each coordinate divided by its standard deviation. Lightness and chroma are the same for every word and come from
// the stylesheet (--bl, --bc). The third component is the depth of the word field in the page's header (js/scene.js).
function hueBasis(){
  if(SP.hue)return SP.hue;
  const D=SP.D,n=700,lim=SP.kind==='word'?Math.min(20000,SP.N):SP.N,X=Array.from({length:n},(_,i)=>row(Math.floor((i+.5)*lim/n))),m=new Float32Array(D);
  for(const x of X)for(let j=0;j<D;j++)m[j]+=x[j]/n;
  for(const x of X)for(let j=0;j<D;j++)x[j]-=m[j];
  const pcs=[];
  for(let k=0;k<3;k++){
    let v=Float32Array.from({length:D},(_,j)=>Math.sin(j*1.7+k+1)),sd=1; // a fixed start, so colors never change between visits
    for(let it=0;it<16;it++){
      const w=new Float32Array(D);
      for(const x of X){let d=0;for(let j=0;j<D;j++)d+=x[j]*v[j];for(let j=0;j<D;j++)w[j]+=d*x[j]}
      for(const u of pcs){let d=0;for(let j=0;j<D;j++)d+=u.v[j]*w[j];for(let j=0;j<D;j++)w[j]-=d*u.v[j]}
      const l=norm(w)||1;sd=Math.sqrt(l/n);v=w.map(x=>x/l);
    }
    pcs.push({v,sd});
  }
  return SP.hue={m,pcs,at:new Map()};
}
// a vector's coordinates along the three components, in standard deviations (the vector is scaled to length 1 first)
function huePlace(v){
  const {m,pcs}=hueBasis(),l=norm(v)||1;
  return pcs.map(p=>{let d=0;for(let j=0;j<v.length;j++)d+=(v[j]/l-m[j])*p.v[j];return d/p.sd});
}
const hueOf=v=>{const [x,y]=huePlace(v);return Math.round((Math.atan2(y,x)*180/Math.PI+360)%360)};
const hueAt=i=>{const c=hueBasis().at;if(!c.has(i))c.set(i,hueOf(row(i)));return c.get(i)}; // entry i of the vocabulary
function hueWord(w){ // a word bubble; in the sense space a bare word takes the color of its first sense
  if(!SP||!SP.has(w))return null;
  return hueAt(SP.kind==='sense'?SP.senses(w)[0]:SP.index(w));
}
const hueCss=h=>h==null?'':` style="--h:${h}"`;
