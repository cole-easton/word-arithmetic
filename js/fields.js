// Input boxes that turn words into bubbles.
const short=(s,n=80)=>s.length>n?s.slice(0,n-1)+'…':s;
const POSNAME={n:'noun',v:'verb',a:'adj',s:'adj',r:'adv'};
const senseNo=i=>`${POSNAME[SP.pos[i]]} ${+SP.names[i].split('.').at(-1)}`;
function bubble(g){
  const c=document.createElement('span');c.contentEditable='false';c.dataset.w=g.w;
  if(g.k==='var'){c.className='tok var';c.dataset.var=g.name;c.textContent=g.name;c.title='An unknown';return c}
  if(g.k==='avg'){c.className='tok avg';c.dataset.avg='1';c.textContent='μ';c.title='μ: the average word (mean of the 20,000 most common word vectors)';return c}
  if(g.k==='sense'){c.className='tok';c.style.setProperty('--h',hueAt(g.ids[0]));c.dataset.syn=g.ids.map(i=>SP.names[i]).join('+');c.title=senseTitle(g.w,g.ids);const n=senseNums(g.w,g.ids);c.innerHTML=`${esc(g.w.replace(/_/g,' '))}${n?`<small>${n}</small>`:''}`}
  else{c.className='tok w';c.textContent=g.w.replace(/_/g,' ');const h=hueWord(g.w);if(h!=null)c.style.setProperty('--h',h)}
  return c;
}
const senseTitle=(w,ids)=>{const l=SP.senses(w)||[];return ids.map(i=>`${w.replace(/_/g,' ')} ${l.indexOf(i)+1}: ${SP.gloss(i)}`).join('\n')};
const miniBubbles=(s,type,vars)=>segment(s,type,vars).map(g=>g.k==='text'?esc(g.t):g.k==='avg'?'<span class="mtok avg"><i>μ</i></span>':g.k==='var'?`<span class="mtok var">${esc(g.name)}</span>`:g.k==='word'?`<span class="mtok"${hueCss(hueWord(g.w))}>${esc(g.w.replace(/_/g,' '))}</span>`:`<span class="mtok s"${hueCss(hueAt(g.ids[0]))} title="${esc(senseTitle(g.w,g.ids))}">${esc(g.w.replace(/_/g,' '))}${senseNums(g.w,g.ids)?`<small>${senseNums(g.w,g.ids)}</small>`:''}</span>`).join('');

class TokenField{
  constructor(el,{type,onChange,onSubmit,avg,vars}){
    this.varsFn=vars||null;this.allowAvg=!!avg;this.el=el;this.typeFn=type;this.onChange=onChange;this.onSubmit=onSubmit;
    this.list=document.createElement('div');this.list.className='ac';this.list.setAttribute('role','listbox');this.list.hidden=true;el.parentNode.appendChild(this.list);
    this.items=[];this.active=0;this.moved=false;this.target=null;this.enabled=false;
    this.clr=document.createElement('button');this.clr.type='button';this.clr.className='clr';this.clr.setAttribute('aria-label','Clear');this.clr.textContent='×';this.clr.hidden=true;el.parentNode.appendChild(this.clr);
    this.clr.addEventListener('click',()=>{this.value='';this.el.focus();(this.onSubmit||this.onChange)&&(this.onSubmit||this.onChange)()});
    el.addEventListener('input',()=>{this.autoBubble();this.suggest();this.refresh();this.onChange&&this.onChange()});
    el.addEventListener('keydown',e=>this.key(e));
    el.addEventListener('click',e=>{const c=e.target.closest('.tok');if(c&&c.dataset.syn&&this.enabled)this.chipMenu(c);else this.suggest()});
    el.addEventListener('keyup',e=>{if(/^(Arrow(Left|Right)|Home|End)$/.test(e.key))this.suggest()});
    el.addEventListener('blur',()=>setTimeout(()=>{this.close();if(document.activeElement!==this.el)this.commit(false)},150));
    el.addEventListener('paste',e=>{e.preventDefault();const t=(e.clipboardData.getData('text/plain')||'').replace(/\s+/g,' ');document.execCommand('insertText',false,t);this.commit(true)});
    this.list.addEventListener('mousedown',e=>{e.preventDefault();const o=e.target.closest('[data-k]');if(o)this.pick(+o.dataset.k)});
  }
  get type(){return this.typeFn()}
  get vars(){return this.varsFn?this.varsFn():null}
  get varKinds(){return this.varsFn&&this.varsFn().kinds||null}
  setEnabled(on){this.enabled=on;this.el.contentEditable=on?'true':'false';this.refresh()}
  refresh(){this.clr.hidden=!this.enabled||!this.el.textContent.trim()}
  get value(){
    const walk=node=>{let s='';for(const n of node.childNodes){
      if(n.nodeType===3)s+=n.data;
      else if(n.classList&&n.classList.contains('tok'))s+=n.dataset.var?`{?${n.dataset.var}}`:n.dataset.avg?'{@avg}':n.dataset.syn?`{${n.dataset.w}|${n.dataset.syn}}`:`{${n.dataset.w}}`;
      else if(n.nodeName==='BR')s+=' ';else s+=(n.nodeName==='DIV'||n.nodeName==='P'?' ':'')+walk(n)}return s};
    return walk(this.el).replace(/ /g,' ');
  }
  set value(s){
    this.el.textContent='';
    for(const g of segment(s,this.type,this.vars))this.el.append(g.k==='text'?g.t:bubble(g));
    this.close();this.refresh();
  }
  segments(){return segment(this.value,this.type,this.vars)}
  commit(keepCaret){ // draw every finished vocabulary word in a word field as a bubble
    const vs=this.vars;if(this.type!=='word'&&!(vs&&vs.size))return;
    const v=this.value,segs=segment(v,this.type,vs);
    if(ser(segs)===v)return;
    this.value=v;
    if(keepCaret!==false&&document.activeElement===this.el){const r=document.createRange();r.selectNodeContents(this.el);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r)}
  }
  autoBubble(){ // in a word field, an operator or comma typed after a finished vocabulary word turns it into a bubble
    const vs=this.vars;if(this.type!=='word'&&!(vs&&vs.size))return;
    const sel=getSelection();if(!sel.rangeCount||!sel.isCollapsed)return;
    const n=sel.anchorNode,off=sel.anchorOffset;if(!n||n.nodeType!==3||!this.el.contains(n)||off<1)return;
    const ch=n.data[off-1];if(!(/[,+*/()=<>≤≥ ]/.test(ch)||(ch==='-'&&/\s/.test(n.data[off-2]||''))))return;
    if(ch===' '&&!(vs&&vs.size))return;
    const head=n.data.slice(0,off-1).replace(/[\s\u00a0]+$/,''),m=head.match(/[A-Za-z][A-Za-z0-9_'\-]*(?: [A-Za-z][A-Za-z0-9_'\-]*)*$/);if(!m)return;
    let tok=m[0];const isVar=t=>vs&&vs.has(t);
    if(ch===' '){const last=tok.split(' ').pop();if(!isVar(last))return;tok=last} // a space finishes an unknown's name
    else if(vs&&vs.size&&tok.includes(' ')&&isVar(tok.split(' ').pop()))tok=tok.split(' ').pop();
    const lw=tok.toLowerCase();if(lw==='inf'||(ch==='('&&FUN.has(lw)))return;
    const segs=isVar(tok)?[{k:'var',name:tok}]:this.type==='word'?splitWord(tok):null;if(!segs)return;
    const r=document.createRange();r.setStart(n,head.length-tok.length);r.setEnd(n,head.length);r.deleteContents();
    const nodes=segs.map(g=>g.k==='word'||g.k==='var'?bubble(g):document.createTextNode(g.t));
    for(const x of [...nodes].reverse())r.insertNode(x);
    const rest=nodes[nodes.length-1].nextSibling,c=document.createRange();
    if(rest&&rest.nodeType===3)c.setStart(rest,Math.min(rest.data.length,off-head.length));else c.setStartAfter(nodes[nodes.length-1]);
    c.collapse(true);sel.removeAllRanges();sel.addRange(c);this.refresh();
  }
  close(){this.list.hidden=true;this.items=[];this.target=null}
  show(items,head){
    this.items=items;this.active=0;this.moved=false;
    if(!items.length){this.list.hidden=true;return}
    this.list.innerHTML=(head?`<div class="hint">${esc(head)}</div>`:'')+items.map((it,k)=>
      it.avg?`<div class="opt" data-k="${k}" role="option"><b><i>μ</i></b><span class="pos">the average word</span></div>`:
      it.pi?`<div class="opt" data-k="${k}" role="option"><b>π</b><span class="pos">the number 3.14159…</span></div>`:
      it.vari!==undefined?`<div class="opt" data-k="${k}" role="option"><b><i>${esc(it.vari)}</i></b><span class="pos">unknown${this.varKinds&&this.varKinds.get(it.vari)?' '+this.varKinds.get(it.vari):''}</span></div>`:
      it.word!==undefined?`<div class="opt${this.type==='sense'?' lem':''}" data-k="${k}" role="option"><b>${esc(it.word.replace(/_/g,' '))}</b>${it.n?`<span class="pos">${it.n} sense${it.n>1?'s':''}${this.type==='sense'?' →':''}</span>`:''}</div>`
      :`<div class="opt" data-k="${k}" role="option" title="${esc(senseTitle(this.target.word,it.g.ids))}"><b>${esc(itemLabel(this.target.word,it.g.ids))}</b><span class="pos">${POSNAME[SP.pos[it.g.lead]]} · ${pct(it.g.p)}${it.g.ids.length>1?` · ${it.g.ids.length} senses`:''}</span><span class="g">${esc(short(SP.gloss(it.g.lead),110))}</span></div>`).join('');
    this.list.hidden=false;this.mark();
  }
  mark(){[...this.list.querySelectorAll('.opt')].forEach((o,k)=>{o.classList.toggle('on',k===this.active);if(k===this.active)o.scrollIntoView({block:'nearest'})})}
  suggest(){
    if(!this.enabled)return this.close();
    const sel=getSelection();if(!sel.rangeCount||!sel.isCollapsed)return this.close();
    const n=sel.anchorNode;if(!n||n.nodeType!==3||!this.el.contains(n))return this.close();
    const before=n.data.slice(0,sel.anchorOffset),after=n.data.slice(sel.anchorOffset);
    const m=before.match(/[A-Za-z][A-Za-z0-9_'\-]*(?: [A-Za-z][A-Za-z0-9_'\-]*)* ?$/);
    if(!m||m[0].trim().length<2||/^[A-Za-z0-9_'(]/.test(after))return this.close();
    const frag=m[0].trim().toLowerCase();
    this.target={node:n,start:sel.anchorOffset-m[0].length,end:sel.anchorOffset,word:frag.replace(/[ -]/g,'_')};
    const withSenses=SP.kind==='sense',items=[],vs=this.vars;
    if(vs)for(const v of vs)if(v.toLowerCase().startsWith(frag)&&v.length>=frag.length)items.push({vari:v});
    if(this.type==='sense'){
      if(SP.has(frag))for(const g of groupsFor(this.target.word))items.push({g});
      for(const w of SP.complete(frag,7))if(w!==this.target.word)items.push({word:w,n:SP.senses(w).length});
      this.show(items.slice(0,40),items.length&&items.find(x=>x.g)?`Senses of "${frag}" (share of uses). Pick one to make a bubble.`:items.length?'Words starting with "'+frag+'"':'');
    }else{
      const exact=withSenses?frag.replace(/[ -]/g,'_'):frag,words=SP.complete(frag,8).filter(w=>w!==exact);if(SP.has(exact))words.unshift(exact);
      for(const w of words)items.push({word:w,n:withSenses?SP.senses(w).length:0});
      if(this.allowAvg&&!withSenses&&(frag==='mu'||frag==='avg'||'average'.startsWith(frag)))items.splice(SP.has(exact)?1:0,0,{avg:true});
      if(this.allowAvg&&frag==='pi')items.unshift({pi:true}); // in a formula, "pi" most likely means the number
      this.show(items,'');
    }
  }
  chipMenu(c){
    const word=c.dataset.w,gs=groupsFor(word),first=SP.NAMEIDX.get(c.dataset.syn.split('+')[0]);
    this.target={chip:c,word};this.show(gs.map(g=>({g})),`Change the sense of "${word.replace(/_/g,' ')}"`);
    this.active=Math.max(0,gs.findIndex(g=>g.ids.includes(first)));this.mark();
  }
  place(node){const s=getSelection(),r=document.createRange();r.setStartAfter(node);r.collapse(true);s.removeAllRanges();s.addRange(r)}
  pick(k){
    const it=this.items[k],t=this.target;if(!it||!t)return;
    if(it.pi){t.node.replaceData(t.start,t.end-t.start,'π ');const r=document.createRange();r.setStart(t.node,t.start+2);r.collapse(true);const sl=getSelection();sl.removeAllRanges();sl.addRange(r);this.close();this.refresh();this.onChange&&this.onChange();return}
    if(it.vari!==undefined){const chip=bubble({k:'var',name:it.vari}),space=document.createTextNode(' '),r=document.createRange();r.setStart(t.node,t.start);r.setEnd(t.node,t.end);r.deleteContents();r.insertNode(space);r.insertNode(chip);this.place(space);this.close();this.el.focus();this.refresh();this.onChange&&this.onChange();return}
    if(it.word!==undefined&&this.type==='sense'){ // a longer lemma: complete the text, then show its senses
      t.node.replaceData(t.start,t.end-t.start,it.word);const r=document.createRange();r.setStart(t.node,t.start+it.word.length);r.collapse(true);const s=getSelection();s.removeAllRanges();s.addRange(r);
      this.suggest();return;
    }
    const chip=bubble(it.avg?{k:'avg'}:it.word!==undefined?{k:'word',w:it.word}:{k:'sense',w:t.word,ids:it.g.ids}),space=document.createTextNode(' ');
    if(t.chip){t.chip.replaceWith(chip);chip.after(space)}
    else{const r=document.createRange();r.setStart(t.node,t.start);r.setEnd(t.node,t.end);r.deleteContents();r.insertNode(space);r.insertNode(chip)}
    this.place(space);this.close();this.el.focus();this.refresh();this.onChange&&this.onChange();
  }
  key(e){
    if(!this.list.hidden&&this.items.length){
      if(e.key==='ArrowDown'){e.preventDefault();this.active=(this.active+1)%this.items.length;this.moved=true;this.mark();return}
      if(e.key==='ArrowUp'){e.preventDefault();this.active=(this.active-1+this.items.length)%this.items.length;this.moved=true;this.mark();return}
      if(e.key==='Tab'){e.preventDefault();this.pick(this.active);return}
      if(e.key==='Enter'){e.preventDefault();const it=this.items[this.active],exact=it&&it.word!==undefined&&this.type==='word'&&this.target&&!this.target.chip&&it.word===this.target.word.replace(/_/g,this.type==='word'&&SP.kind==='word'?'-':'_');
        this.pick(this.active);if(exact&&!this.moved&&this.onSubmit)this.onSubmit();return}
      if(e.key==='Escape'){e.preventDefault();this.close();return}
      // an operator finishes the word like Enter does: take the highlighted suggestion, then type the operator
      const sl=getSelection(),an=sl.anchorNode,prev=an&&an.nodeType===3?an.data[sl.anchorOffset-1]:'';
      if(/^[-+*/,()=<>]$/.test(e.key)&&!(e.key==='-'&&!/\s/.test(prev||''))&&this.target&&!this.target.chip&&!(e.key==='('&&FUN.has(this.target.word))){
        let k=this.active;
        if(this.items[k]&&this.items[k].word!==undefined&&this.type==='sense')k=this.items.findIndex(it=>it.g||it.vari!==undefined);
        if(k>=0&&this.items[k]){e.preventDefault();this.pick(k);document.execCommand('insertText',false,e.key===','?', ':' '+e.key+' ');return}
      }
    }
    if(e.key==='Enter'){e.preventDefault();this.close();this.commit();this.onSubmit&&this.onSubmit()}
  }
  append(i){
    let g;if(SP.kind==='sense'){const o=groupOf(i);g={k:'sense',w:o.w,ids:o.g.ids}}else g={k:'word',w:SP.label(i)};
    if(this.value.trim())this.el.append(' + ');const c=bubble(g);this.el.append(c,' ');
    this.onChange&&this.onChange();
  }
}

const fieldType=()=>SP&&SP.kind==='sense'?'sense':'word';
