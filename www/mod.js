// Lingoc modules: writing, listening, reading, essay. Uses window.APP from index.html.
{
const A=window.APP;
const $=s=>document.querySelector(s);
const esc=s=>A.esc(s==null?'':s);
const LV=A.LV;
const SEC={A1:60,A2:60,B1:120,B2:180,C1:300,C2:300};
const WPS={A1:1.6,A2:1.8,B1:2.0,B2:2.1,C1:2.2,C2:2.3};
let C={listen:[],read:[],essay:{},trans:[]};
let GEN={listen:[],read:[]};
try{const g=JSON.parse(localStorage.getItem('dillapp.gen')||'null');if(g)GEN=g}catch(e){}
const saveGen=()=>{try{localStorage.setItem('dillapp.gen',JSON.stringify(GEN))}catch(e){}};
const res=()=>{const S=A.S;S.o.res=S.o.res||{};return S.o.res};
let TTS=null,ttsState='idle';
const lvOptions=v=>LV.map(l=>`<option${l===v?' selected':''}>${l}</option>`).join('');
const pct=(a,b)=>b?Math.round(100*a/b):0;

async function boot(){
  try{C=await (await fetch('content.json')).json()}catch(e){}
  try{GR.T=(await (await fetch('grammar.json')).json()).topics||[]}catch(e){}
  try{YD.T=(await (await fetch('yds.json')).json()).topics||[]}catch(e){}
  try{GUIDE=(await (await fetch('guide.json')).json()).topics||[]}catch(e){}
  try{if(window.claude?.use){const t=await claude.use('tts');if(t){TTS=t;t.onState(({state})=>{ttsState=state;const b=$('#l-play');if(b)b.textContent=state==='speaking'?'Duraklat':state==='paused'?'Devam et':'Dinle'})}}}catch(e){}
  try{const db=await claude.use?.('db');if(db){const snap=await db.collection('content').get();let ch=false;
    for(const d of snap.docs){const x=d.data();if(!x||!x.kind||!x.item)continue;const arr=GEN[x.kind];if(arr&&!arr.some(y=>y.id===x.item.id)){arr.push(x.item);ch=true}}
    if(ch){saveGen();rerender()}}}catch(e){}
  await pull();rerender();
}
async function pull(){try{const db=await claude.use?.('db');if(!db||!A.UID)return;const sn=await db.doc(`data/users/${A.UID}/essays`).get();
    if(sn.exists){const list=(sn.data().list||[]);const have=new Set(HIST.map(h=>h.at));let ch=false;for(const h of list)if(!have.has(h.at)){HIST.push(h);ch=true}
      if(ch){HIST.sort((a,b)=>a.at-b.at);HIST=HIST.slice(-40);try{localStorage.setItem('dillapp.essays',JSON.stringify(HIST))}catch(e){}rerender()}}}catch(e){}}
A.pull=pull;
function rerender(){const h=location.hash.slice(1);if(A.views[h])A.views[h](false)}
const items=kind=>[...(C[kind]||[]),...(GEN[kind]||[])];

// ---------- generation with Claude
async function gen(kind,level,topic){const SM=A.SAMPLE;if(!SM)throw{code:'nosample'};
  const sec=SEC[level],words=Math.round(sec*WPS[level]);
  const lvlTxt={A1:'very simple present tense, short sentences, the 500 most common words',A2:'simple past and future, common everyday words',B1:'everyday topics, some complex sentences, common phrasal verbs',B2:'abstract topics, varied grammar, opinion and argument',C1:'sophisticated vocabulary, nuanced argument, idioms',C2:'near-native academic or literary register, dense ideas'}[level];
  const tp=topic||A.shuffle(['travel','health','technology','work','school','food','sport','nature','city life','friendship','history','science','money','music','environment','psychology','language learning','family','shopping','space'])[0];
  let prompt,schema;
  if(kind==='listen'){
    prompt=`Write an original English LISTENING exercise for a Turkish learner at CEFR ${level} (${lvlTxt}).
Topic: ${tp}. Length: about ${words} words in total, so it takes about ${sec} seconds to hear at a natural pace for this level.
Make it either a dialogue between two speakers (A and B) or a monologue (speaker N), whichever suits the topic.
Then write exactly 5 multiple-choice comprehension questions with 4 options each, testing details, inference and the main idea. Exactly one option is correct. Give a short explanation of the answer in Turkish.
Return JSON: {"title":"short English title","lines":[{"s":"A|B|N","t":"one turn or paragraph"}],"qs":[{"q":"question","o":["a","b","c","d"],"a":0,"e":"Türkçe açıklama"}]}`;
  }else{
    prompt=`Write an original English READING passage for a Turkish learner at CEFR ${level} (${lvlTxt}).
Topic: ${tp}. Length: about ${Math.round(words*0.9)} words, in 3 to 5 paragraphs separated by a blank line. Give it a short title.
Then write exactly 5 multiple-choice comprehension questions with 4 options each (main idea, detail, vocabulary in context, inference). Exactly one option is correct. Give a short explanation of the answer in Turkish.
Return JSON: {"title":"title","text":"paragraphs separated by \\n\\n","qs":[{"q":"question","o":["a","b","c","d"],"a":0,"e":"Türkçe açıklama"}]}`;
  }
  const v=await SM.json(prompt,{modelTier:'default'});
  const ok=v&&Array.isArray(v.qs)&&v.qs.length>=3&&v.qs.every(q=>Array.isArray(q.o)&&q.o.length===4&&Number.isInteger(q.a)&&q.a>=0&&q.a<4)&&(kind==='listen'?Array.isArray(v.lines)&&v.lines.length:typeof v.text==='string');
  if(!ok)throw{code:'bad'};
  const item={id:(kind==='listen'?'gl-':'gr-')+Date.now().toString(36),level,sec,title:String(v.title||tp).slice(0,120),
    qs:v.qs.slice(0,5).map(q=>({q:String(q.q),o:q.o.map(String),a:q.a,e:String(q.e||'')})),gen:1};
  if(kind==='listen')item.lines=v.lines.map(l=>({s:['A','B','N'].includes(l.s)?l.s:'N',t:String(l.t||'')})).filter(l=>l.t);else item.text=String(v.text);
  GEN[kind].push(item);saveGen();
  try{if(A.DB)await A.DB.doc('content/'+item.id).set({kind,item})}catch(e){}
  return item}

// ---------- shared: question block
function qBlock(it,key,onDone){const r=res();const prev=r[it.id];
  const html=`<div class="qs">${it.qs.map((q,i)=>`<div class="qq" data-q="${i}">${q.p?`<div class="passage">${esc(q.p)}</div>`:''}<p><b>${i+1}.</b> ${esc(q.q)}</p><div class="opts">${q.o.map((o,j)=>`<button data-q="${i}" data-o="${j}">${'ABCDE'[j]}) ${esc(o)}</button>`).join('')}</div><p class="res" data-e="${i}"></p></div>`).join('')}</div>
  <div class="row" style="margin-top:12px"><button class="g4" id="${key}-check">Cevapları kontrol et</button><span class="muted" id="${key}-score">${prev!=null?`Önceki sonucun: ${prev} / ${it.qs.length}`:''}</span></div>`;
  return{html,bind(root){const sel={};
    root.querySelectorAll('.qq .opts button').forEach(b=>b.onclick=()=>{if(root.dataset.done)return;const q=+b.dataset.q;sel[q]=+b.dataset.o;
      root.querySelectorAll(`.qq[data-q="${q}"] .opts button`).forEach(x=>x.classList.toggle('chosen',x===b))});
    $('#'+key+'-check').onclick=()=>{if(root.dataset.done)return;root.dataset.done=1;let n=0;
      it.qs.forEach((q,i)=>{const ok=sel[i]===q.a;if(ok)n++;
        root.querySelectorAll(`.qq[data-q="${i}"] .opts button`).forEach(x=>{const j=+x.dataset.o;if(j===q.a)x.classList.add('right');else if(j===sel[i])x.classList.add('wrong');x.disabled=true});
        root.querySelector(`[data-e="${i}"]`).innerHTML=(ok?'<span style="color:var(--ok)">Doğru.</span> ':'<span style="color:var(--red)">Yanlış.</span> ')+esc(q.e)});
      r[it.id]=n;A.save();$('#'+key+'-score').textContent=`${n} / ${it.qs.length} doğru`;onDone&&onDone(n)}}}}

function listCards(kind,level,openFn){const all=items(kind).filter(x=>x.level===level);const r=res();
  return all.length?all.map(x=>`<button class="item" data-id="${esc(x.id)}"><b>${esc(x.title)}</b><span>${x.level} · ${kind==='listen'?'~'+x.sec+' sn':Math.round((x.text||'').split(/\s+/).length)+' kelime'}${x.gen?' · Yapay zeka':''}${r[x.id]!=null?` · ${r[x.id]}/${x.qs.length} ✓`:''}</span></button>`).join('')
  :'<p class="muted">Bu seviyede henüz metin yok. Aşağıdan yeni bir tane oluştur.</p>'}

// ---------- word lookup for reading
const IRR={went:'go',gone:'go',was:'be',were:'be',been:'be',is:'be',are:'be',am:'be',did:'do',done:'do',does:'do',had:'have',has:'have',made:'make',took:'take',taken:'take',saw:'see',seen:'see',came:'come',got:'get',gave:'give',given:'give',ran:'run',thought:'think',told:'tell',found:'find',left:'leave',felt:'feel',kept:'keep',began:'begin',begun:'begin',brought:'bring',bought:'buy',children:'child',men:'man',women:'woman',feet:'foot',teeth:'tooth',mice:'mouse',knew:'know',known:'know',wrote:'write',written:'write',spoke:'speak',spoken:'speak',said:'say',paid:'pay',met:'meet',sat:'sit',stood:'stand',understood:'understand',taught:'teach',caught:'catch',fought:'fight',sought:'seek',lost:'lose',sent:'send',spent:'spend',built:'build',held:'hold',led:'lead',fell:'fall',fallen:'fall',rose:'rise',risen:'rise',drove:'drive',driven:'drive',ate:'eat',eaten:'eat',slept:'sleep',woke:'wake',heard:'hear',meant:'mean',chose:'choose',chosen:'choose',grew:'grow',grown:'grow',threw:'throw',thrown:'throw',drew:'draw',drawn:'draw',broke:'break',broken:'break',forgot:'forget',forgotten:'forget',better:'good',best:'good',worse:'bad',worst:'bad',lay:'lie',laid:'lay',hid:'hide',hidden:'hide',shook:'shake',swam:'swim',sang:'sing',rang:'ring',drank:'drink',wore:'wear',worn:'wear',tore:'tear',won:'win',shot:'shoot',fed:'feed',fled:'flee',dealt:'deal',bore:'bear',born:'bear',arose:'arise',arisen:'arise',sold:'sell',struck:'strike',stuck:'stick',hung:'hang',lent:'lend',bent:'bend',dug:'dig',flew:'fly',flown:'fly',crises:'crisis',analyses:'analysis',phenomena:'phenomenon',criteria:'criterion',data:'data'};
function lemma(t){const w=A.fold?t.toLowerCase().replace(/[’']s$/,'').replace(/[^a-z'-]/g,''):t;const I=A.IDX;if(!w)return null;
  if(I[w])return I[w];if(IRR[w]&&I[IRR[w]])return I[IRR[w]];
  const c=[];
  if(w.endsWith('ies'))c.push(w.slice(0,-3)+'y');if(w.endsWith('es'))c.push(w.slice(0,-2));if(w.endsWith('s'))c.push(w.slice(0,-1));
  if(w.endsWith('ied'))c.push(w.slice(0,-3)+'y');if(w.endsWith('ed')){c.push(w.slice(0,-2),w.slice(0,-1));if(/(.)\1ed$/.test(w))c.push(w.slice(0,-3))}
  if(w.endsWith('ing')){c.push(w.slice(0,-3),w.slice(0,-3)+'e');if(/(.)\1ing$/.test(w))c.push(w.slice(0,-4))}
  if(w.endsWith('er'))c.push(w.slice(0,-2),w.slice(0,-1));if(w.endsWith('est'))c.push(w.slice(0,-3),w.slice(0,-2));
  if(w.endsWith('ily'))c.push(w.slice(0,-3)+'y');if(w.endsWith('ly'))c.push(w.slice(0,-2));
  for(const x of c)if(I[x])return I[x];return null}
const KW_STOP=new Set('the and but for you your our their they she him her his its are was were has have had been not with this that these those from what when where which who why how will would can could should there here than then them very also just some many much more most all any one two'.split(' '));
function keyWords(text,level,max=12){const LVS=['A1','A2','B1','B2','C1','C2'];const li=LVS.indexOf(level);const min=li;const seen=new Set();const out=[];
  for(const t of text.split(/\s+/)){const r=lemma(t);if(!r||seen.has(r[0]))continue;seen.add(r[0]);const wl=LVS.indexOf(r[1]);
    if(wl<min||r[0].length<3||KW_STOP.has(r[0].toLowerCase())||!r[5])continue;out.push(r)}
  out.sort((a,b)=>LVS.indexOf(b[1])-LVS.indexOf(a[1]));return out.slice(0,max)}
function kwBox(text,level,title,open){const k=keyWords(text,level);if(!k.length)return'';
  return`<details class="box kw"${open?' open':''}><summary><b>${title}</b> <span class="muted">(${k.length})</span></summary><ul class="kwl">${k.map(r=>`<li><button class="mini-say" data-kws="${esc(r[0])}" aria-label="Dinle">🔊</button><div><b>${esc(r[0])}</b> <span class="muted" style="font-size:14px">${esc(r[3]||'')} · ${r[1]}</span><br>${esc(r[5])}</div><button class="mini-add" data-kwa="${esc(r[0])}" aria-label="Kartlara ekle">+ Ekle</button></li>`).join('')}</ul></details>`}
function bindKw(root){root.querySelectorAll('[data-kws]').forEach(b=>b.onclick=()=>A.speak(b.dataset.kws));root.querySelectorAll('[data-kwa]').forEach(b=>b.onclick=()=>{A.addNew(b.dataset.kwa);b.textContent='Eklendi';b.disabled=true})}
function tokenHTML(text){return text.split(/\n\s*\n/).map(p=>`<p>${p.split(/(\s+)/).map(t=>/\S/.test(t)?`<span class="tok">${esc(t)}</span>`:t).join('')}</p>`).join('')}
function bindLookup(root){let tm=null,start=null,moved=false;
  const show=(el)=>{const raw=el.textContent;const r=lemma(raw);const pop=$('#pop');const rect=el.getBoundingClientRect();
    root.querySelectorAll('.tok.on').forEach(x=>x.classList.remove('on'));el.classList.add('on');
    const clean=raw.replace(/[^A-Za-z'’-]/g,'');
    pop.innerHTML=r?`<div class="row" style="justify-content:space-between;gap:6px"><b style="font-size:18px">${esc(r[0])}</b><button class="say mini" id="pop-say" aria-label="Sesli oku">${A.SPK}</button></div>${A.picURL(r)?`<img src="${A.picURL(r)}" alt="" style="width:56px;height:56px">`:''}<div class="muted" style="font-size:14px">${esc(r[4])} ${esc(r[3])} · ${r[1]}</div><div style="font-weight:600">${esc(r[5])}</div>${r[6].length?`<div class="muted" style="font-size:14px">${r[6].slice(0,2).map(esc).join('<br>')}</div>`:''}<div class="row" style="margin-top:8px"><button id="pop-add" class="g4">${A.S.p[r[0]]?'Zaten kelimelerinde':'Kelimelerime ekle'}</button><button id="pop-x">Kapat</button></div>`
      :`<b>${esc(clean)}</b><p class="muted" style="margin:6px 0">Sözlükte bulunamadı.</p><div class="row">${A.SAMPLE?'<button id="pop-ask" class="g4">Yapay zekaya sor</button>':''}<button id="pop-x">Kapat</button></div><p id="pop-ans" style="margin:6px 0 0"></p>`;
    pop.hidden=false;const pw=Math.min(300,innerWidth-24);pop.style.width=pw+'px';
    pop.style.left=Math.max(12,Math.min(innerWidth-pw-12,rect.left+rect.width/2-pw/2))+'px';
    const below=rect.bottom+8+scrollY;pop.style.top=below+'px';
    $('#pop-x').onclick=()=>{pop.hidden=true;el.classList.remove('on')};
    if(r){$('#pop-say').onclick=()=>A.speak(r[0]);$('#pop-add').onclick=e=>{A.addNew(r[0]);e.target.textContent='Eklendi';e.target.disabled=true};A.speak(r[0])}
    else if($('#pop-ask'))$('#pop-ask').onclick=async()=>{$('#pop-ans').textContent='Soruluyor…';
      try{const ctx=el.closest('p').textContent.slice(0,400);const v=await A.SAMPLE(`Give the Turkish meaning of the English word "${clean}" as used in this sentence: "${ctx}". Reply with at most 12 words in Turkish, no extra text.`,{modelTier:'quick'});$('#pop-ans').textContent=(v.text||'').slice(0,200)}catch(e){$('#pop-ans').textContent='Şu an cevap alınamadı.'}}};
  root.addEventListener('pointerdown',e=>{const t=e.target.closest('.tok');if(!t)return;start=[e.clientX,e.clientY];moved=false;clearTimeout(tm);tm=setTimeout(()=>{if(!moved)show(t)},420)});
  root.addEventListener('pointermove',e=>{if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])>10){moved=true;clearTimeout(tm)}});
  ['pointerup','pointercancel','pointerleave'].forEach(ev=>root.addEventListener(ev,()=>clearTimeout(tm)));
  root.addEventListener('contextmenu',e=>{if(e.target.closest('.tok'))e.preventDefault()});
  root.addEventListener('dblclick',e=>{const t=e.target.closest('.tok');if(t){e.preventDefault();show(t)}})}

// ---------- READING
let RD={level:null,open:null};
A.views.okuma=function(fresh){const el=$('#m-okuma');if(!RD.level)RD.level=A.placed;
  if(RD.open){const it=items('read').find(x=>x.id===RD.open);if(it)return readItem(el,it)}
  el.innerHTML=`<div class="row" style="justify-content:space-between"><h2 style="font-size:32px">Okuma</h2><select id="rd-lv" aria-label="Seviye">${lvOptions(RD.level)}</select></div>
  <p class="muted">Seviyene uygun bir metni oku, sonra 5 soruyu cevapla. Bilmediğin kelimenin üstüne <b>basılı tut</b> (bilgisayarda çift tıkla): anlamı çıkar, istersen kelimelerine eklersin.</p>
  <div class="items">${listCards('read',RD.level)}</div>
  <div class="row" style="margin-top:14px">${A.SAMPLE?'<button id="rd-gen" class="g4">Yapay zeka yeni bir okuma parçası yazsın</button><input id="rd-topic" placeholder="Konu (isteğe bağlı)" style="flex:1 1 180px">':'<span class="muted">Yeni metin üretmek için yapay zeka anahtarı (Ayarlar) gerekiyor.</span>'}</div><p class="res" id="rd-msg"></p>`;
  $('#rd-lv').onchange=e=>{RD.level=e.target.value;A.views.okuma()};
  el.querySelectorAll('.item').forEach(b=>b.onclick=()=>{RD.open=b.dataset.id;A.views.okuma();scrollTo(0,0)});
  if($('#rd-gen'))$('#rd-gen').onclick=async e=>{e.target.disabled=true;$('#rd-msg').textContent='Yapay zeka metni yazıyor, bu 20-40 saniye sürebilir…';
    try{const it=await gen('read',RD.level,$('#rd-topic').value.trim());RD.open=it.id;A.views.okuma()}catch(er){$('#rd-msg').textContent='Metin oluşturulamadı, biraz sonra tekrar dene.';e.target.disabled=false}}};
function readItem(el,it){const qb=qBlock(it,'rd');
  el.innerHTML=`<button id="rd-back" class="back">← Tüm metinler</button><h2 style="font-size:32px;margin-top:10px">${esc(it.title)}</h2><p class="muted">${it.level} · ${it.text.split(/\s+/).length} kelime · kelimeye basılı tut, anlamını gör</p>
  <div class="reader" id="rd-text">${tokenHTML(it.text)}</div><div class="row"><button id="rd-listen">Metni dinle</button></div>${kwBox(it.text,it.level,"Anahtar kelimeler: metni okuduktan sonra gözden geçir",false)}<h3 style="font-size:24px;margin-top:24px">Sorular</h3><div id="rd-q">${qb.html}</div>`;
  $('#rd-back').onclick=()=>{RD.open=null;$('#pop').hidden=true;A.views.okuma()};
  bindKw(el);
  $('#rd-listen').onclick=()=>playLines([{s:'N',t:it.text}],1);
  bindLookup($('#rd-text'));qb.bind($('#rd-q'))}

// ---------- LISTENING
let LS={level:null,open:null,rate:1};
const VOICE={A:'airy',B:'rounded',C:'buttery',N:'buttery'};
async function playLines(lines,rate){
  if(TTS){try{if(ttsState==='speaking'){TTS.pause();return}if(ttsState==='paused'){TTS.resume();return}
      await TTS.speak(lines.map(l=>({text:l.t.slice(0,1900),voice:VOICE[l.s]||'buttery',language:'en',rate})))}catch(e){}return}
  try{if(speechSynthesis.speaking){if(speechSynthesis.paused)speechSynthesis.resume();else speechSynthesis.pause();return}
    speechSynthesis.cancel();const vs=speechSynthesis.getVoices().filter(v=>/^en/i.test(v.lang));
    lines.forEach(l=>{const u=new SpeechSynthesisUtterance(l.t);u.lang='en-US';u.rate=rate*0.95;
      if(vs.length>1)u.voice=vs[l.s==='B'?1:0];if(l.s==='B')u.pitch=1.15;if(l.s==='A')u.pitch=.95;if(l.s==='C')u.pitch=1.3;speechSynthesis.speak(u)})}catch(e){}}
function stopAudio(){try{TTS&&TTS.stop()}catch(e){}try{speechSynthesis.cancel()}catch(e){}}
A.views.dinleme=function(){const el=$('#m-dinleme');if(!LS.level)LS.level=A.placed;
  if(LS.open){const it=items('listen').find(x=>x.id===LS.open);if(it)return listenItem(el,it)}
  el.innerHTML=`<div class="row" style="justify-content:space-between"><h2 style="font-size:32px">Dinleme</h2><select id="ls-lv" aria-label="Seviye">${lvOptions(LS.level)}</select></div>
  <p class="muted">Seviyene göre süre: A1–A2 60 sn, B1 120 sn, B2 180 sn, C1–C2 300 sn. Önce metni görmeden dinle, sonra 5 soruyu cevapla. Metni sonunda açabilirsin.</p>
  <div class="items">${listCards('listen',LS.level)}</div>
  <div class="row" style="margin-top:14px">${A.SAMPLE?'<button id="ls-gen" class="g4">Yapay zeka yeni bir dinleme hazırlasın</button><input id="ls-topic" placeholder="Konu (isteğe bağlı)" style="flex:1 1 180px">':'<span class="muted">Yeni dinleme üretmek için yapay zeka anahtarı (Ayarlar) gerekiyor.</span>'}</div><p class="res" id="ls-msg"></p>`;
  $('#ls-lv').onchange=e=>{LS.level=e.target.value;A.views.dinleme()};
  el.querySelectorAll('.item').forEach(b=>b.onclick=()=>{LS.open=b.dataset.id;A.views.dinleme();scrollTo(0,0)});
  if($('#ls-gen'))$('#ls-gen').onclick=async e=>{e.target.disabled=true;$('#ls-msg').textContent='Yapay zeka dinleme metnini hazırlıyor, bu 20-40 saniye sürebilir…';
    try{const it=await gen('listen',LS.level,$('#ls-topic').value.trim());LS.open=it.id;A.views.dinleme()}catch(er){$('#ls-msg').textContent='Dinleme oluşturulamadı, biraz sonra tekrar dene.';e.target.disabled=false}}};
function listenItem(el,it){const qb=qBlock(it,'ls',()=>{$('#ls-tr').hidden=false});
  const two=it.lines.some(l=>l.s==='B');
  el.innerHTML=`<button id="ls-back" class="back">← Tüm dinlemeler</button><h2 style="font-size:32px;margin-top:10px">${esc(it.title)}</h2>
  <div class="player"><div class="wave" aria-hidden="true">${Array.from({length:28},(_,i)=>`<i style="height:${20+Math.round(60*Math.abs(Math.sin(i*1.7)))}%"></i>`).join('')}</div>
  <div class="row"><button id="l-play" class="g4">Dinle</button><button id="l-stop">Baştan</button><label class="muted" for="l-rate">Hız</label><select id="l-rate">${[0.8,0.9,1,1.1,1.2].map(v=>`<option value="${v}"${v===LS.rate?' selected':''}>${v}x</option>`).join('')}</select><span class="muted">${it.level} · ~${it.sec} sn${two?' · iki konuşmacı':''}</span></div>
  ${TTS?'':'<p class="muted" style="margin:8px 0 0;font-size:14px">Ses tarayıcının kendi sesiyle çalınıyor.</p>'}</div>
  ${kwBox(it.lines.map(l=>l.t).join(" "),it.level,"Dinlemeden önce: anahtar kelimeler",false)}<h3 style="font-size:24px;margin-top:20px">Sorular</h3><div id="ls-q">${qb.html}</div>
  <div class="row" style="margin-top:16px"><button id="ls-show">Metni göster</button></div>
  <div id="ls-tr" class="reader" hidden>${it.lines.map(l=>`<p>${two?`<b>${l.s==='N'?'':l.s}:</b> `:''}${tokenHTML(l.t).replace(/^<p>|<\/p>$/g,'')}</p>`).join('')}</div>`;
  bindKw(el);
  $('#ls-back').onclick=()=>{stopAudio();LS.open=null;A.views.dinleme()};
  $('#l-play').onclick=()=>playLines(it.lines,LS.rate);
  $('#l-stop').onclick=()=>{stopAudio();setTimeout(()=>playLines(it.lines,LS.rate),150)};
  $('#l-rate').onchange=e=>{LS.rate=+e.target.value;try{TTS&&TTS.setRate(LS.rate)}catch(er){}};
  $('#ls-show').onclick=()=>{$('#ls-tr').hidden=!$('#ls-tr').hidden};
  bindLookup($('#ls-tr'));qb.bind($('#ls-q'))}

// ---------- WRITING
let WR={tab:'ceviri',level:null,cur:null};
const norm=s=>s.toLowerCase().replace(/[’']/g,"'").replace(/[^a-z0-9' ]/g,' ').replace(/\s+/g,' ').trim();
function studied(){const S=A.S,I=A.IDX;return Object.keys(S.p).map(w=>I[w]).filter(Boolean)}
A.openWrite=t=>{WR.tab=t};
A.views.yazma=function(){const el=$('#m-yazma');if(!WR.level)WR.level=A.placed;
  const tabs=[['ceviri','Türkçeden İngilizceye'],['bulmaca','Kelime avı'],['harf','Harf bulmacası'],['cumle','Cümle kur']];
  el.innerHTML=`<div class="row" style="justify-content:space-between"><h2 style="font-size:32px">Yazma</h2><select id="wr-lv" aria-label="Seviye">${lvOptions(WR.level)}</select></div>
  <div class="tabs">${tabs.map(([k,t])=>`<button data-t="${k}" class="${WR.tab===k?'on':''}">${t}</button>`).join('')}</div><div id="wr-body"></div>`;
  el.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{WR.tab=b.dataset.t;WR.cur=null;A.views.yazma()});
  $('#wr-lv').onchange=e=>{WR.level=e.target.value;WR.cur=null;A.views.yazma()};
  ({ceviri:wTrans,bulmaca:wSearch,harf:wAnagram,cumle:wOrder})[WR.tab]($('#wr-body'))};
function sentencePool(){const lv=WR.level,k=LV.indexOf(lv);
  const fromEx=studied().filter(r=>A.EX[r[0]]&&Math.abs(LV.indexOf(r[1])-k)<=1).map(r=>({tr:A.EX[r[0]].tr,en:A.EX[r[0]].en,lv:r[1]})).filter(x=>x.tr);
  const fromC=(C.trans||[]).filter(x=>x.lv===lv);return[...fromC,...fromEx]}
function wTrans(b){const pool=sentencePool();if(!pool.length){b.innerHTML='<p class="muted">Bu seviyede çeviri cümlesi yok. Kelime kartları çalıştıkça örnek cümleler buraya eklenecek.</p>';return}
  const x=WR.cur||(WR.cur=A.shuffle(pool.slice())[0]);
  b.innerHTML=`${guideBox('h-ceviri','Çeviri teknikleri: Türkçeden İngilizceye nasıl çevrilir?')}<p class="muted">Türkçe cümleyi İngilizceye çevir. Birden fazla doğru çeviri olabilir${A.SAMPLE?'; yapay zeka cevabını kontrol edip hatalarını açıklayacak':''}.</p>
  <div class="card" style="cursor:default;min-height:160px"><span class="tag">${x.lv}</span><div class="tr" style="color:#fff;font-size:24px">${esc(x.tr)}</div></div>
  <form id="wt-f" class="write" style="margin-top:12px"><textarea id="wt-in" rows="3" placeholder="İngilizce çevirini yaz" aria-label="Çeviri"></textarea>
  <div class="row" style="margin-top:10px"><button class="g4" type="submit">Kontrol et</button><button type="button" id="wt-skip">Başka cümle</button></div></form><div id="wt-res"></div>`;
  $('#wt-skip').onclick=()=>{WR.cur=null;wTrans(b)};
  $('#wt-f').onsubmit=async e=>{e.preventDefault();const v=$('#wt-in').value.trim();if(!v)return;const out=$('#wt-res');
    if(norm(v)===norm(x.en)){out.innerHTML=`<div class="fb okk"><b>Mükemmel!</b> ${esc(x.en)}</div><button class="g4" id="wt-next" style="margin-top:10px">Sonraki cümle</button>`;$('#wt-next').onclick=()=>{WR.cur=null;wTrans(b)};return}
    if(A.SAMPLE){out.innerHTML='<p class="muted">Yapay zeka kontrol ediyor…</p>';
      try{const r=await A.SAMPLE.json(`A Turkish learner of English (level ${x.lv}) translated a Turkish sentence.
Turkish: "${x.tr}"
Reference translation: "${x.en}"
Learner's translation: "${v}"
Judge whether the learner's translation is correct English and keeps the meaning (other valid wordings are fine). Return JSON: {"verdict":"correct|minor|wrong","corrected":"the learner's sentence with the fewest changes to make it correct","errors":[{"wrong":"exact text from learner","fix":"correction","why":"short explanation in Turkish"}],"tip":"one short tip in Turkish"}`,{modelTier:'default'});
        const vd={correct:['okk','Doğru!'],minor:['okk','Neredeyse doğru'],wrong:['bad','Düzeltilmesi gerekiyor']}[r.verdict]||['bad','Kontrol edildi'];
        out.innerHTML=`<div class="fb ${vd[0]}"><b>${vd[1]}</b>${r.corrected&&norm(r.corrected)!==norm(v)?`<div>Düzeltilmiş hali: <b>${esc(r.corrected)}</b></div>`:''}</div>
        ${(r.errors||[]).length?`<ul class="errs">${r.errors.map(er=>`<li><s>${esc(er.wrong)}</s> → <b>${esc(er.fix)}</b><br><span class="muted">${esc(er.why)}</span></li>`).join('')}</ul>`:''}
        <p class="muted">Örnek çeviri: ${esc(x.en)}</p>${r.tip?`<p>${esc(r.tip)}</p>`:''}<button class="g4" id="wt-next">Sonraki cümle</button>`}
      catch(er){out.innerHTML=`<div class="fb bad">Kontrol şu an yapılamadı. Örnek çeviri: <b>${esc(x.en)}</b></div><button class="g4" id="wt-next">Sonraki cümle</button>`}}
    else{const a=new Set(norm(v).split(' ')),bw=norm(x.en).split(' ');const sim=pct(bw.filter(w=>a.has(w)).length,bw.length);
      out.innerHTML=`<div class="fb ${sim>=80?'okk':'bad'}">Örnek çeviri: <b>${esc(x.en)}</b><br>Kelime benzerliği: %${sim}</div><button class="g4" id="wt-next">Sonraki cümle</button>`}
    $('#wt-next').onclick=()=>{WR.cur=null;wTrans(b)}}}
function wordsFor(n,minL,maxL){const lv=WR.level;let p=studied().filter(r=>/^[a-z]+$/.test(r[0])&&r[0].length>=minL&&r[0].length<=maxL);
  if(p.length<n*2)p=p.concat(A.W.filter(r=>r[1]===lv&&!r[2]&&/^[a-z]+$/.test(r[0])&&r[0].length>=minL&&r[0].length<=maxL));
  const seen=new Set();return A.shuffle(p.slice()).filter(r=>!seen.has(r[0])&&seen.add(r[0])).slice(0,n)}
function wSearch(b){const N=innerWidth<520?9:11;
  if(!WR.cur){const words=wordsFor(7,3,N);const g=Array.from({length:N},()=>Array(N).fill(''));const placed=[];
    const dirs=[[0,1],[1,0],[1,1]];
    for(const r of words){const w=r[0].toUpperCase();let done=false;
      for(let t=0;t<200&&!done;t++){const[dr,dc]=dirs[Math.floor(Math.random()*3)];const r0=Math.floor(Math.random()*N),c0=Math.floor(Math.random()*N);
        if(r0+dr*(w.length-1)>=N||c0+dc*(w.length-1)>=N)continue;let ok=true;
        for(let i=0;i<w.length;i++){const ch=g[r0+dr*i][c0+dc*i];if(ch&&ch!==w[i]){ok=false;break}}
        if(!ok)continue;for(let i=0;i<w.length;i++)g[r0+dr*i][c0+dc*i]=w[i];placed.push({r,cells:w.split('').map((_,i)=>[r0+dr*i,c0+dc*i]),found:false});done=true}}
    const AB='ABCDEFGHIKLMNOPRSTUWY';for(const row of g)for(let i=0;i<N;i++)if(!row[i])row[i]=AB[Math.floor(Math.random()*AB.length)];
    WR.cur={g,placed,sel:null}}
  const st=WR.cur;const key=(a,c)=>a+','+c;const foundSet=new Set(st.placed.filter(p=>p.found).flatMap(p=>p.cells.map(([a,c])=>key(a,c))));const hintSet=new Map();st.placed.filter(p=>!p.found&&p.h).forEach(p=>p.cells.slice(0,p.h).forEach(([a,c],i)=>{if(!hintSet.has(key(a,c)))hintSet.set(key(a,c),i+1)}));
  b.innerHTML=`<p class="muted">Türkçe anlamı verilen İngilizce kelimeleri tabloda bul. Parmağını kelimenin ilk harfinden son harfine kaydır ya da önce ilk, sonra son harfe dokun (yatay, dikey ya da çapraz). Bulamazsan listedeki kelimeye dokun: her dokunuşta sıradaki harfi tabloda yakarım.</p>
  <div class="ws"><div class="grid" style="grid-template-columns:repeat(${N},minmax(0,1fr))">${st.g.map((row,a)=>row.map((ch,c)=>`<button class="cell${foundSet.has(key(a,c))?' f':hintSet.has(key(a,c))?' h':''}${st.sel&&st.sel[0]===a&&st.sel[1]===c?' s':''}" data-a="${a}" data-c="${c}">${ch}${!foundSet.has(key(a,c))&&hintSet.has(key(a,c))?`<sup>${hintSet.get(key(a,c))}</sup>`:''}</button>`).join('')).join('')}</div>
  <ol class="clues">${st.placed.map((p,pi)=>`<li class="${p.found?'done':'hintable'}" data-p="${pi}" title="İpucu için dokun">${A.picURL(p.r)?`<img src="${A.picURL(p.r)}" alt="">`:''}<span>${esc(p.r[5])}${p.found?` = <b>${esc(p.r[0])}</b>`:` <span class="muted">(${p.r[0].length} harf${p.h?`, ipucu ${p.h}/${p.r[0].length}`:''})</span>`}</span></li>`).join('')}</ol></div>
  <div class="row" style="margin-top:12px"><button id="ws-new">Yeni bulmaca</button><span class="muted">${st.placed.filter(p=>p.found).length} / ${st.placed.length} bulundu</span></div>`;
  $('#ws-new').onclick=()=>{WR.cur=null;wSearch(b)};
  b.querySelectorAll('.clues li.hintable').forEach(x=>x.onclick=()=>{const p=st.placed[+x.dataset.p];p.h=Math.min((p.h||0)+1,p.cells.length);wSearch(b)});
  const grid=b.querySelector('.ws .grid'),cellAt=(x,y)=>{const e=document.elementFromPoint(x,y);return e&&e.closest&&e.closest('.ws .cell')};
  const lineCells=(a0,c0,a1,c1)=>{const da=a1-a0,dc=c1-c0,n=Math.max(Math.abs(da),Math.abs(dc));if(!n)return[[a0,c0]];
    if(da&&dc&&Math.abs(da)!==Math.abs(dc))return null;const sa=Math.sign(da),sc=Math.sign(dc);return Array.from({length:n+1},(_,i)=>[a0+sa*i,c0+sc*i])};
  const paint=cells=>{grid.querySelectorAll('.cell.d').forEach(x=>x.classList.remove('d'));(cells||[]).forEach(([a,c])=>{const e=grid.querySelector(`[data-a="${a}"][data-c="${c}"]`);if(e)e.classList.add('d')})};
  const tryHit=(a0,c0,a,c)=>{const hit=st.placed.find(p=>!p.found&&((p.cells[0][0]===a0&&p.cells[0][1]===c0&&p.cells.at(-1)[0]===a&&p.cells.at(-1)[1]===c)||(p.cells[0][0]===a&&p.cells[0][1]===c&&p.cells.at(-1)[0]===a0&&p.cells.at(-1)[1]===c0)));
    if(hit){hit.found=true;A.speak(hit.r[0])}return hit};
  let drag=null;
  grid.addEventListener('pointerdown',e=>{const x=e.target.closest('.cell');if(!x)return;e.preventDefault();try{grid.setPointerCapture(e.pointerId)}catch(_){}
    drag={a:+x.dataset.a,c:+x.dataset.c,end:[+x.dataset.a,+x.dataset.c]};paint([[drag.a,drag.c]])});
  grid.addEventListener('pointermove',e=>{if(!drag)return;e.preventDefault();const x=cellAt(e.clientX,e.clientY);if(!x)return;
    const a=+x.dataset.a,c=+x.dataset.c,cells=lineCells(drag.a,drag.c,a,c);if(cells){drag.end=[a,c];paint(cells)}});
  const up=e=>{if(!drag)return;const{a:a0,c:c0}=drag,[a,c]=drag.end;drag=null;
    if(a===a0&&c===c0){if(!st.sel){st.sel=[a,c];return wSearch(b)}const[s0,s1]=st.sel;st.sel=null;
      if(s0===a&&s1===c)return wSearch(b);const h=tryHit(s0,s1,a,c);if(!h)flash();return wSearch(b)}
    st.sel=null;const h=tryHit(a0,c0,a,c);if(h)return wSearch(b);flash()};
  const flash=()=>{grid.querySelectorAll('.cell.d,.cell.s').forEach(x=>{x.classList.remove('d','s');x.classList.add('x')});setTimeout(()=>wSearch(b),350)};
  grid.addEventListener('pointerup',up);grid.addEventListener('pointercancel',()=>{drag=null;paint([])})}
function wAnagram(b){if(!WR.cur){const r=wordsFor(1,4,10)[0];if(!r){b.innerHTML='<p class="muted">Kelime bulunamadı.</p>';return}
    let letters=r[0].split('');do{letters=A.shuffle(letters.slice())}while(letters.join('')===r[0]&&r[0].length>1);WR.cur={r,letters:letters.map((ch,i)=>({ch,i,used:false})),ans:[],hint:0}}
  const st=WR.cur,r=st.r,solved=st.ans.map(x=>x.ch).join('')===r[0];
  b.innerHTML=`<p class="muted">Harfleri doğru sıraya diz. Türkçe anlam ve resim ipucu.</p>
  <div class="card" style="cursor:default;min-height:200px">${A.picTag(r)}<div class="tr" style="color:#fff;font-size:24px">${esc(r[5])}</div><div class="ipa">${esc(r[3])} · ${r[1]}</div></div>
  <div class="slots">${r[0].split('').map((_,i)=>`<span class="slot${solved?' ok':''}">${st.ans[i]?esc(st.ans[i].ch):''}</span>`).join('')}</div>
  <div class="tiles">${st.letters.map((t,i)=>`<button class="tile" data-i="${i}" ${t.used?'disabled':''}>${esc(t.ch)}</button>`).join('')}</div>
  <div class="row" style="justify-content:center;margin-top:12px">${solved?'<button class="g4" id="an-next">Sonraki kelime</button>':'<button id="an-back">Sil</button><button id="an-hint">İpucu harf</button><button id="an-skip">Geç</button>'}</div><p class="res" id="an-res">${solved?'Doğru! '+esc(r[0]):''}</p>`;
  if(solved){A.speak(r[0]);$('#an-next').onclick=()=>{WR.cur=null;wAnagram(b)};return}
  b.querySelectorAll('.tile').forEach(x=>x.onclick=()=>{const t=st.letters[+x.dataset.i];t.used=true;st.ans.push(t);
    if(st.ans.length===r[0].length&&st.ans.map(y=>y.ch).join('')!==r[0]){wAnagram(b);$('#an-res').innerHTML='<span style="color:var(--red)">Olmadı, tekrar dene.</span>';return}wAnagram(b)});
  $('#an-back').onclick=()=>{const t=st.ans.pop();if(t)t.used=false;wAnagram(b)};
  $('#an-hint').onclick=()=>{st.ans.forEach(t=>t.used=false);st.ans=[];st.hint=Math.min(st.hint+1,r[0].length);
    for(let i=0;i<st.hint;i++){const t=st.letters.find(y=>!y.used&&y.ch===r[0][i]);t.used=true;st.ans.push(t)}wAnagram(b)};
  $('#an-skip').onclick=()=>{$('#an-res').textContent='Cevap: '+r[0];setTimeout(()=>{WR.cur=null;wAnagram(b)},1500)}}
function wOrder(b){if(!WR.cur){const pool=sentencePool().filter(x=>x.en.split(' ').length<=16);if(!pool.length){b.innerHTML='<p class="muted">Bu seviyede cümle yok. Kelime kartları çalıştıkça yeni cümleler gelecek.</p>';return}
    const x=A.shuffle(pool.slice())[0];const toks=x.en.split(/\s+/);WR.cur={x,toks,bank:A.shuffle(toks.map((t,i)=>({t,i,used:false}))),ans:[]}}
  const st=WR.cur,done=st.ans.length===st.toks.length,ok=done&&st.ans.map(a=>a.t).join(' ')===st.toks.join(' ');
  b.innerHTML=`<p class="muted">Kelimeleri doğru sıraya koyarak cümleyi kur.</p>
  <div class="card" style="cursor:default;min-height:120px"><span class="tag">${st.x.lv}</span><div class="tr" style="color:#fff;font-size:22px">${esc(st.x.tr)}</div></div>
  <div class="build">${st.ans.map((a,i)=>`<button class="tile on" data-a="${i}">${esc(a.t)}</button>`).join('')||'<span class="muted">Aşağıdaki kelimelere dokun</span>'}</div>
  <div class="tiles">${st.bank.map((a,i)=>`<button class="tile" data-b="${i}" ${a.used?'disabled':''}>${esc(a.t)}</button>`).join('')}</div>
  <p class="res">${done?(ok?'<span style="color:var(--ok)">Doğru!</span>':`<span style="color:var(--red)">Sıra farklı.</span> Doğrusu: ${esc(st.toks.join(' '))}`):''}</p>
  <div class="row"><button class="g4" id="wo-next">${done?'Sonraki cümle':'Geç'}</button><button id="wo-say">Cümleyi dinle</button></div>`;
  b.querySelectorAll('[data-b]').forEach(x=>x.onclick=()=>{const a=st.bank[+x.dataset.b];a.used=true;st.ans.push(a);wOrder(b)});
  b.querySelectorAll('[data-a]').forEach(x=>x.onclick=()=>{if(done)return;const a=st.ans.splice(+x.dataset.a,1)[0];a.used=false;wOrder(b)});
  $('#wo-next').onclick=()=>{WR.cur=null;wOrder(b)};$('#wo-say').onclick=()=>A.speak(st.x.en);if(done&&ok)A.speak(st.x.en)}

// ---------- ESSAY
const TARGET={A1:50,A2:80,B1:120,B2:180,C1:250,C2:300};
let GUIDE=[];
function guideBox(id,title,open){const g=GUIDE.find(x=>x.id===id);return g?`<details class="box guide"${open?' open':''}><summary><b>${esc(title||g.title)}</b></summary><div class="reader gram">${grBody(g.body)}</div></details>`:''}
let ES={level:null,phase:'pick',topic:null,t0:0,timer:null,text:'',result:null};
let HIST=[];try{HIST=JSON.parse(localStorage.getItem('dillapp.essays')||'[]')}catch(e){}
A.views.essay=function(){const el=$('#m-essay');if(!ES.level)ES.level=A.placed;clearInterval(ES.timer);
  if(ES.phase==='think')return eThink(el);if(ES.phase==='write')return eWrite(el);if(ES.phase==='result')return eResult(el);
  const topics=(C.essay||{})[ES.level]||[];
  el.innerHTML=`<div class="row" style="justify-content:space-between"><h2 style="font-size:32px">Essay</h2><select id="es-lv" aria-label="Seviye">${lvOptions(ES.level)}</select></div>
  <p class="muted">Bir konu seç. 30 saniye düşüneceksin, sonra en az ${TARGET[ES.level]} kelimelik bir yazı yazacaksın. ${A.SAMPLE?'Yapay zeka yazını puanlayıp dil bilgisi ve kelime hatalarını gösterecek.':'Puanlama için yapay zeka anahtarı (Ayarlar) gerekiyor.'}</p>
  ${guideBox('h-essay-'+ES.level,'Nasıl yazılır? '+ES.level+' yazma rehberi: plan, yapılar, bağlayıcılar, puanlama ölçütleri')}  <div class="items">${topics.map((t,i)=>`<button class="item" data-i="${i}"><b>${esc(t.t)}</b><span>${esc(t.tr)}</span></button>`).join('')}</div>
  <div class="row" style="margin-top:12px">${A.SAMPLE?'<button id="es-gen">Yapay zeka yeni bir konu versin</button>':''}</div><p class="res" id="es-msg"></p>
  ${HIST.length?`<h3 style="font-size:22px;margin-top:24px">Önceki yazıların</h3><div class="items">${HIST.slice(-8).reverse().map((h,i)=>`<button class="item" data-h="${HIST.length-1-i}"><b>${esc(h.topic.t)}</b><span>${h.level} · ${h.result?h.result.score+'/100':'puanlanmadı'} · ${new Date(h.at).toLocaleDateString('tr-TR')}</span></button>`).join('')}</div>`:''}`;
  $('#es-lv').onchange=e=>{ES.level=e.target.value;A.views.essay()};
  el.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>startEssay(topics[+b.dataset.i]));
  el.querySelectorAll('[data-h]').forEach(b=>b.onclick=()=>{const h=HIST[+b.dataset.h];Object.assign(ES,{phase:'result',topic:h.topic,text:h.text,result:h.result,level:h.level});A.views.essay()});
  if($('#es-gen'))$('#es-gen').onclick=async e=>{e.target.disabled=true;$('#es-msg').textContent='Konu hazırlanıyor…';
    try{const v=await A.SAMPLE.json(`Give one interesting essay or writing topic for a Turkish learner of English at CEFR ${ES.level}. Return JSON {"t":"topic in English","tr":"Turkish translation","h":"3-5 short hints in English about what to include"}`,{modelTier:'quick'});
      if(!v||!v.t)throw 0;startEssay({t:String(v.t),tr:String(v.tr||''),h:String(v.h||'')})}catch(er){$('#es-msg').textContent='Konu alınamadı.';e.target.disabled=false}}};
function startEssay(t){Object.assign(ES,{phase:'think',topic:t,t0:Date.now(),text:'',result:null});A.views.essay()}
function eThink(el){const left=()=>Math.max(0,30-Math.floor((Date.now()-ES.t0)/1000));
  el.innerHTML=`<h2 style="font-size:28px">Düşünme süresi</h2><div class="card" style="cursor:default"><span class="tag">${ES.level}</span><div class="tr" style="color:#fff;font-size:26px">${esc(ES.topic.t)}</div><div class="alts">${esc(ES.topic.tr)}</div>${ES.topic.h?`<div class="alts">İpucu: ${esc(ES.topic.h)}</div>`:''}<div class="big" id="es-cd" style="font-size:64px;color:var(--sun)">${left()}</div></div>
  <p class="muted">Ana fikrini, 2-3 destekleyici noktanı ve kullanmak istediğin kelimeleri düşün.</p>${guideBox('h-essay-'+ES.level,ES.level+' rehberini aç (plan ve faydalı ifadeler)')}<div class="row"><button class="g4" id="es-now">Hazırım, yazmaya başla</button><button id="es-cancel">Vazgeç</button></div>`;
  ES.timer=setInterval(()=>{const l=left();const c=$('#es-cd');if(c)c.textContent=l;if(l<=0){clearInterval(ES.timer);ES.phase='write';ES.t0=Date.now();A.views.essay()}},250);
  $('#es-now').onclick=()=>{ES.phase='write';ES.t0=Date.now();A.views.essay()};$('#es-cancel').onclick=()=>{ES.phase='pick';A.views.essay()}}
function wc(t){return(t.trim().match(/\S+/g)||[]).length}
function eWrite(el){const tg=TARGET[ES.level];
  el.innerHTML=`<div class="row" style="justify-content:space-between"><h2 style="font-size:28px">Yaz</h2><span class="muted" id="es-time">0:00</span></div>
  <p style="font-weight:600">${esc(ES.topic.t)}</p><textarea id="es-txt" rows="14" spellcheck="false" placeholder="Yazını buraya yaz…" aria-label="Essay"></textarea>
  <div class="row" style="justify-content:space-between;margin-top:8px"><span id="es-wc" class="muted">0 / ${tg} kelime</span><div class="row"><button id="es-cancel2">Vazgeç</button><button class="g4" id="es-send">${A.SAMPLE?'Kontrol et ve puanla':'Kaydet'}</button></div></div><p class="res" id="es-msg"></p>`;
  const ta=$('#es-txt');ta.value=ES.text;ta.focus();
  const upd=()=>{ES.text=ta.value;const n=wc(ta.value);$('#es-wc').textContent=`${n} / ${tg} kelime`;$('#es-wc').style.color=n>=tg?'var(--ok)':''};upd();ta.oninput=upd;
  ES.timer=setInterval(()=>{const s=Math.floor((Date.now()-ES.t0)/1000);const t=$('#es-time');if(t)t.textContent=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`},1000);
  $('#es-cancel2').onclick=()=>{ES.phase='pick';A.views.essay()};
  $('#es-send').onclick=async e=>{const txt=ta.value.trim();if(wc(txt)<Math.min(20,tg/2)){$('#es-msg').textContent='Biraz daha yaz, puanlama için en az '+Math.min(20,tg/2)+' kelime gerekli.';return}
    clearInterval(ES.timer);const mins=Math.round((Date.now()-ES.t0)/60000);
    if(!A.SAMPLE){saveHist(null,mins);ES.phase='result';ES.result=null;return A.views.essay()}
    e.target.disabled=true;$('#es-msg').textContent='Yapay zeka yazını okuyor ve puanlıyor, 20-40 saniye sürebilir…';
    try{const v=await A.SAMPLE.json(`You are an experienced, encouraging English writing examiner. Assess this essay by a Turkish learner whose target level is CEFR ${ES.level}.
Topic: "${ES.topic.t}"
Essay:
"""${txt.slice(0,6000)}"""
Score it like an IELTS/Cambridge examiner but on a 0-100 scale relative to the target level, and estimate the CEFR level the writing actually shows.
List every important error (grammar, vocabulary/word choice, spelling, punctuation), up to 15. For each, "wrong" must be copied EXACTLY from the essay (a short span), "fix" is the correction, "type" is one of grammar|vocabulary|spelling|punctuation|style, and "why" is a short explanation in Turkish. For grammar errors also set "topic" to the id of the best matching grammar lesson from this list (or "" if none fits): ${GR.T.map(t=>t.id+' = '+t.title).join('; ')}.
Also give: an improved version of the whole essay at the target level (keep the learner's ideas), 3 strengths and 3 things to improve (in Turkish), and up to 6 useful higher-level words or phrases they could have used (English with Turkish meaning).
Return JSON: {"score":0-100,"cefr":"A1-C2","sub":{"grammar":0-25,"vocabulary":0-25,"coherence":0-25,"task":0-25},"errors":[{"wrong":"","fix":"","type":"","why":"","topic":""}],"strengths":["..."],"improve":["..."],"vocab":[{"en":"","tr":""}],"improved":"...","summary":"2-3 sentence overall feedback in Turkish"}`,{modelTier:'complex'});
      if(!v||typeof v.score!=='number')throw 0;ES.result=v;saveHist(v,mins);ES.phase='result';A.views.essay();scrollTo(0,0)}
    catch(er){e.target.disabled=false;$('#es-msg').textContent='Puanlama şu an yapılamadı. Yazın kayboldu değil; tekrar dene.'}}}
function modelHTML(m){return`<div class="reader">${esc(m.essay).replace(/\n/g,'<br>')}</div>${(m.notes||[]).length?`<ul class="gul">${m.notes.map(n=>`<li><b>${esc(n.en)}</b>: ${esc(n.tr)}</li>`).join('')}</ul>`:''}`}
function saveHist(result,mins){HIST.push({at:Date.now(),level:ES.level,topic:ES.topic,text:ES.text,result,mins});HIST=HIST.slice(-40);
  try{localStorage.setItem('dillapp.essays',JSON.stringify(HIST))}catch(e){}
  try{if(A.DB&&A.UID)A.DB.doc(`data/users/${A.UID}/essays`).set({list:HIST})}catch(e){}}
function markErrors(text,errs){let html=esc(text);const used=[];
  (errs||[]).forEach((e,i)=>{if(!e.wrong)return;const w=esc(e.wrong);const k=html.indexOf(w);if(k<0)return;
    html=html.slice(0,k)+`<mark class="er t-${esc(e.type)}" data-e="${i}">${w}</mark>`+html.slice(k+w.length)});
  return html.replace(/\n/g,'<br>')}
function grLink(e){const t=e&&e.topic&&GR.T.find(x=>x.id===e.topic);return t?`<br><button class="mini-add" data-gr="${esc(t.id)}">Gramer konusunu çalış: ${esc(t.title)} (${t.level})</button>`:''}
function bindGr(root){root.querySelectorAll('[data-gr]').forEach(b=>b.onclick=()=>{GR.open=b.dataset.gr;GR.level=GR.T.find(x=>x.id===GR.open).level;location.hash='#gramer';scrollTo(0,0)})}
function eResult(el){const v=ES.result;
  if(!v){el.innerHTML=`<h2 style="font-size:28px">Yazın kaydedildi</h2><p class="muted">Puanlama için yapay zeka anahtarı (Ayarlar) gerekli.</p><div class="reader">${esc(ES.text).replace(/\n/g,'<br>')}</div><button id="es-back">Yeni konu</button>`;$('#es-back').onclick=()=>{ES.phase='pick';A.views.essay()};return}
  const sub=v.sub||{};const SUBN={grammar:'Dil bilgisi',vocabulary:'Kelime',coherence:'Tutarlılık',task:'Konuya uygunluk'};
  const TY={grammar:'Dil bilgisi',vocabulary:'Kelime',spelling:'Yazım',punctuation:'Noktalama',style:'Üslup'};
  el.innerHTML=`<div class="row" style="justify-content:space-between"><h2 style="font-size:28px">Essay sonucu</h2><button id="es-back">Yeni konu</button></div>
  <div class="scorecard"><div><div class="big" style="font-size:64px">${Math.round(v.score)}</div><div>/ 100</div></div><div><div class="muted">Yazının gösterdiği seviye</div><div class="big" style="font-size:40px">${esc(v.cefr||'?')}</div><div class="muted">hedef: ${ES.level}</div></div></div>
  <div class="lres wide">${Object.keys(SUBN).map(k=>`<div><span style="width:auto">${SUBN[k]}</span><span class="bar"><i style="width:${pct(sub[k]||0,25)}%"></i></span><span>${sub[k]??'-'}/25</span></div>`).join('')}</div>
  <p>${esc(v.summary)}</p>
  <h3 style="font-size:22px">Yazın (hataların işaretli)</h3><p class="muted" style="font-size:14px">İşaretli kısma dokununca düzeltmesini görürsün.</p>
  <div class="reader" id="es-mark">${markErrors(ES.text,v.errors)}</div><div id="es-tip" class="fb" hidden></div>
  <h3 style="font-size:22px;margin-top:18px">Hatalar (${(v.errors||[]).length})</h3>
  <ul class="errs">${(v.errors||[]).map(e=>`<li><span class="pill">${esc(TY[e.type]||e.type)}</span> <s>${esc(e.wrong)}</s> → <b>${esc(e.fix)}</b><br><span class="muted">${esc(e.why)}</span>${grLink(e)}</li>`).join('')}</ul>
  <div class="two"><div class="box"><b>Güçlü yönlerin</b><ul>${(v.strengths||[]).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div><div class="box"><b>Geliştirmen gerekenler</b><ul>${(v.improve||[]).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div></div>
  ${(v.vocab||[]).length?`<div class="box"><b>Kullanabileceğin kelimeler</b><ul>${v.vocab.map(x=>{const r=A.IDX[String(x.en).toLowerCase()];return`<li><b>${esc(x.en)}</b>: ${esc(x.tr)} ${r&&!A.S.p[r[0]]?`<button class="mini-add" data-add="${esc(r[0])}">Kelimelerime ekle</button>`:''}</li>`}).join('')}</ul></div>`:''}
  <details class="box"><summary><b>Geliştirilmiş versiyon</b></summary><div class="reader">${esc(v.improved||'').replace(/\n/g,'<br>')}</div></details>
  ${A.SAMPLE?`<div class="box"><b>Örnek tam puanlık cevap</b><p class="muted" style="margin:4px 0 10px">Aynı konuda ${ES.level} düzeyinde örnek bir essay ve içindeki güçlü yapıların Türkçe açıklaması.</p><div id="es-model">${ES.topic.model?modelHTML(ES.topic.model):'<button id="es-model-btn">Örnek cevabı göster</button>'}</div></div>`:''}`;
  if($('#es-model-btn'))$('#es-model-btn').onclick=async e=>{e.target.disabled=true;e.target.textContent='Hazırlanıyor…';
    try{const m=await A.SAMPLE.json(`Write a model answer for this essay task for a learner at CEFR ${ES.level}: "${ES.topic.t}". Length about ${TARGET[ES.level]} words, clear paragraphs (separate with blank lines), natural and exactly at ${ES.level} level (not higher). Then list 5-7 useful phrases or structures from your essay with a short Turkish explanation of why they are good. Return JSON {"essay":"...","notes":[{"en":"phrase from the essay","tr":"Türkçe açıklama"}]}`,{modelTier:'complex'});
      if(!m||!m.essay)throw 0;ES.topic.model=m;try{const h=HIST.find(x=>x.text===ES.text);if(h){h.topic.model=m;localStorage.setItem('dillapp.essays',JSON.stringify(HIST))}}catch(er){}
      $('#es-model').innerHTML=modelHTML(m)}catch(er){e.target.disabled=false;e.target.textContent='Tekrar dene'}};
  $('#es-back').onclick=()=>{ES.phase='pick';A.views.essay()};
  el.querySelectorAll('mark.er').forEach(m=>m.onclick=()=>{const e=v.errors[+m.dataset.e];const t=$('#es-tip');t.hidden=false;t.className='fb bad';t.innerHTML=`<s>${esc(e.wrong)}</s> → <b>${esc(e.fix)}</b><br>${esc(e.why)}${grLink(e)}`;bindGr(t)});
  bindGr(el);
  el.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{A.addNew(b.dataset.add);b.textContent='Eklendi';b.disabled=true})}

// ---------- grammar
const GR={T:[],level:null,open:null};
const fmt=t=>esc(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/\*([^*\s][^*]*?)\*/g,'<i class="gwrong">$1</i>');
const sayBtn=en=>`<button class="mini-say" data-say="${esc(en)}" aria-label="Dinle">🔊</button>`;
function grBody(bl){return bl.map(b=>{
  if(typeof b==='string')return`<p>${fmt(b)}</p>`;
  switch(b.k){
  case'h':return`<h3 class="gh">${fmt(b.t)}</h3>`;
  case'p':return`<p>${fmt(b.t)}</p>`;
  case'ul':return`<ul class="gul">${b.items.map(x=>`<li>${fmt(x)}</li>`).join('')}</ul>`;
  case'tbl':return`<div class="scroll"><table class="gtbl"><thead><tr>${b.rows[0].map(c=>`<th>${fmt(c)}</th>`).join('')}</tr></thead><tbody>${b.rows.slice(1).map(r=>`<tr>${r.map(c=>`<td>${fmt(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  case'eg':return`<ul class="geg">${b.items.map(([en,tr])=>`<li>${sayBtn(en)}<div><b>${fmt(en)}</b><br><span class="muted">${fmt(tr)}</span></div></li>`).join('')}</ul>`;
  case'warn':return`<div class="gbox warn"><b>Türkler için dikkat</b>${b.items.map(x=>`<p>${fmt(x)}</p>`).join('')}</div>`;
  case'trap':return`<div class="gbox trap"><b>Sınav tuzağı</b>${b.items.map(x=>`<p>${fmt(x)}</p>`).join('')}</div>`;
  case'tac':return`<div class="gbox tac"><b>Taktik</b>${b.items.map(x=>`<p>${fmt(x)}</p>`).join('')}</div>`;
  case'tip':return`<div class="gbox tip"><b>İpucu</b>${b.items.map(x=>`<p>${fmt(x)}</p>`).join('')}</div>`;
  case'sum':return`<div class="gbox sum"><b>Özet</b><ul>${b.items.map(x=>`<li>${fmt(x)}</li>`).join('')}</ul></div>`;
  case'err':return`<div class="gerr"><b>Sık yapılan hatalar</b><ul>${b.items.map(([w,r,n])=>`<li><span class="gx">✗ ${fmt(w)}</span><span class="gok">✓ ${fmt(r)}</span>${n?`<span class="muted">${fmt(n)}</span>`:''}</li>`).join('')}</ul></div>`;
  }return''}).join('')}
const gnorm=x=>String(x).toLowerCase().replace(/[’‘`]/g,"'").replace(/[.!?,;:]+$/,'').replace(/\s+/g,' ').trim();
function fillBlock(t){const r=res();const prev=r[t.id+':f'];
  return{html:`<div class="fills">${t.fill.map((f,i)=>`<div class="qq" data-f="${i}"><p><b>${i+1}.</b> ${fmt(f.q)}</p><input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" data-f="${i}" aria-label="Cevap ${i+1}"><p class="res" data-fe="${i}"></p></div>`).join('')}</div>
  <div class="row" style="margin-top:12px"><button class="g4" id="gf-check">Kontrol et</button><span class="muted" id="gf-score">${prev!=null?`Önceki sonucun: ${prev} / ${t.fill.length}`:''}</span></div>`,
  bind(root){const ins=[...root.querySelectorAll('input[data-f]')];ins.forEach((x,i)=>x.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(ins[i+1])ins[i+1].focus();else $('#gf-check').click()}});
    $('#gf-check').onclick=()=>{let n=0;
    t.fill.forEach((f,i)=>{const inp=root.querySelector(`input[data-f="${i}"]`);const v=gnorm(inp.value);const ok=v&&f.a.some(a=>gnorm(a)===v);if(ok)n++;
      inp.classList.toggle('ok',ok);inp.classList.toggle('bad',!ok);
      root.querySelector(`[data-fe="${i}"]`).innerHTML=(ok?'<span style="color:var(--ok)">Doğru.</span> ':`<span style="color:var(--red)">${v?'Yanlış.':'Boş.'}</span> Doğru cevap: <b>${esc(f.a[0])}</b>. `)+fmt(f.e||'')});
    r[t.id+':f']=n;A.save();$('#gf-score').textContent=`${n} / ${t.fill.length} doğru`}}}}
A.views.gramer=function(){const el=$('#m-gramer');if(!el)return;if(!GR.level)GR.level=A.placed;const r=res();
  if(GR.open){const t=GR.T.find(x=>x.id===GR.open);if(t)return grTopic(el,t)}
  const list=GR.T.filter(t=>t.level===GR.level);
  el.innerHTML=`<div class="row" style="justify-content:space-between"><h2 style="font-size:32px">Gramer</h2><select id="gr-lv" aria-label="Seviye">${lvOptions(GR.level)}</select></div>
  <p class="muted">Konular kolaydan zora sıralı. Her konuda ayrıntılı Türkçe anlatım, tablolar, Türkler için dikkat notları, sık yapılan hatalar, özet ve iki tür alıştırma var. Şıklı alıştırmada %80 ve üstü yaparsan konu tamamlanmış sayılır.</p>
  <div class="items">${list.length?list.map((t,i)=>{const sc=r[t.id];return`<button class="item" data-id="${esc(t.id)}"><b>${i+1}. ${esc(t.title)}</b><span>${t.level} · ${t.qs.length+(t.fill?t.fill.length:0)} alıştırma${sc!=null?` · ${sc}/${t.qs.length} ${sc>=Math.ceil(t.qs.length*.8)?'✓ tamamlandı':'· tekrar dene'}`:''}</span></button>`}).join(''):'<p class="muted">Bu seviyede konu yok.</p>'}</div>`;
  $('#gr-lv').onchange=e=>{GR.level=e.target.value;A.views.gramer()};
  el.querySelectorAll('.item').forEach(b=>b.onclick=()=>{GR.open=b.dataset.id;A.views.gramer();scrollTo(0,0)})};
function grTopic(el,t){const qb=qBlock(t,'gr');const fb=t.fill&&t.fill.length?fillBlock(t):null;const list=GR.T.filter(x=>x.level===t.level);const k=list.indexOf(t);const nx=list[k+1]||GR.T[GR.T.indexOf(t)+1];
  el.innerHTML=`<div class="row" style="justify-content:space-between"><button id="gr-back">← Konular</button><span class="pill">${t.level} · ${k+1}/${list.length}</span></div>
  <h2 style="font-size:30px;margin-top:12px">${esc(t.title)}</h2>
  <div class="reader gram">${grBody(t.body)}</div>
  ${t.eg&&t.eg.length?`<div class="box"><b>Örnekler</b>${grBody([{k:'eg',items:t.eg}])}</div>`:''}
  <h3 class="gh" style="margin-top:26px">Alıştırma 1: Doğru seçeneği işaretle</h3><div id="gr-q">${qb.html}</div>
  ${fb?`<h3 class="gh" style="margin-top:26px">Alıştırma 2: Yazarak cevapla</h3><p class="muted" style="font-size:15px">Boşluğu doldur ya da cümleyi düzelt. Büyük/küçük harf ve sondaki nokta önemli değil.</p><div id="gr-f">${fb.html}</div>`:''}
  ${nx?`<div class="row" style="margin-top:20px"><button id="gr-next">Sonraki konu: ${esc(nx.title)} →</button></div>`:''}`;
  qb.bind($('#gr-q'));if(fb)fb.bind($('#gr-f'));
  $('#gr-back').onclick=()=>{GR.open=null;A.views.gramer();scrollTo(0,0)};
  if(nx)$('#gr-next').onclick=()=>{GR.open=nx.id;GR.level=nx.level;A.views.gramer();scrollTo(0,0)};
  el.querySelectorAll('[data-say]').forEach(b=>b.onclick=()=>{stopAudio();setTimeout(()=>playLines([{s:'N',t:b.dataset.say.replace(/\*\*/g,'')}],1),80)})}
A.grammarTopics=()=>GR.T;

// ---------- YDS / YÖKDİL
const YD={T:[],open:null,mix:null};
const ydDone=(t,r)=>(r[t.id]||0)>=Math.ceil(t.qs.length*.8);
A.views.yds=function(){const el=$('#m-yds');if(!el)return;const r=res();
  if(YD.mix)return ydMix(el);
  if(YD.open){const t=YD.T.find(x=>x.id===YD.open);if(t)return ydTopic(el,t)}
  const cats=[...new Set(YD.T.map(t=>t.level))];let n=0;
  el.innerHTML=`<h2 style="font-size:32px">YDS / YÖKDİL</h2>
  <p class="muted">Sınavın her soru tipi için taktikler, kısa yollar, "bu kelimeden sonra bu gelir" kalıpları, sınav tuzakları ve sınav formatında (5 şıklı) alıştırmalar. Önce "Sınavı tanı" konusuyla başla; sınavdan önce "Hap bilgiler" kartını tekrar et.</p>
  <div class="row" style="margin-top:10px"><button class="g4" id="yd-mix">Karışık deneme: 20 soru</button><span class="muted">${YD.T.filter(t=>ydDone(t,r)).length} / ${YD.T.length} konu tamamlandı</span></div>
  ${cats.map(c=>`<h3 class="ycat">${esc(c)}</h3><div class="items">${YD.T.filter(t=>t.level===c).map(t=>{n++;const sc=r[t.id];return`<button class="item" data-id="${esc(t.id)}"><b>${n}. ${esc(t.title)}</b><span>${t.qs.length+(t.fill?t.fill.length:0)} soru${sc!=null?` · ${sc}/${t.qs.length} ${ydDone(t,r)?'✓ tamamlandı':'· tekrar dene'}`:''}</span></button>`}).join('')}</div>`).join('')}`;
  $('#yd-mix').onclick=()=>{YD.mix=1;A.views.yds();scrollTo(0,0)};
  el.querySelectorAll('.item').forEach(b=>b.onclick=()=>{YD.open=b.dataset.id;A.views.yds();scrollTo(0,0)})};
function ydTopic(el,t){const qb=qBlock(t,'yd');const fb=t.fill&&t.fill.length?fillBlock(t):null;const k=YD.T.indexOf(t);const nx=YD.T[k+1];
  el.innerHTML=`<div class="row" style="justify-content:space-between"><button id="yd-back">← Konular</button><span class="pill">${k+1}/${YD.T.length}</span></div>
  <p class="muted" style="margin:12px 0 0">${esc(t.level)}</p><h2 style="font-size:30px;margin-top:4px">${esc(t.title)}</h2>
  <div class="reader gram">${grBody(t.body)}</div>
  <h3 class="gh" style="margin-top:26px">Sınav formatında alıştırma</h3><div id="yd-q">${qb.html}</div>
  ${fb?`<h3 class="gh" style="margin-top:26px">Yazarak pekiştir</h3><p class="muted" style="font-size:15px">Büyük/küçük harf ve sondaki nokta önemli değil.</p><div id="yd-f">${fb.html}</div>`:''}
  ${nx?`<div class="row" style="margin-top:20px"><button id="yd-next">Sonraki konu: ${esc(nx.title)} →</button></div>`:''}`;
  qb.bind($('#yd-q'));if(fb)fb.bind($('#yd-f'));
  $('#yd-back').onclick=()=>{YD.open=null;A.views.yds();scrollTo(0,0)};
  if(nx)$('#yd-next').onclick=()=>{YD.open=nx.id;A.views.yds();scrollTo(0,0)};
  el.querySelectorAll('[data-say]').forEach(b=>b.onclick=()=>{stopAudio();setTimeout(()=>playLines([{s:'N',t:b.dataset.say.replace(/\*\*/g,'')}],1),80)})}
function ydMix(el){const pool=YD.T.filter(t=>t.id!=='y-strateji').flatMap(t=>t.qs.filter(q=>!q.p).map(q=>({...q,e:q.e+' ('+t.title+')'})));
  for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]}
  const it={id:'y-mix',qs:pool.slice(0,20)};const qb=qBlock(it,'ym',n=>{$('#ym-score').textContent+=` · YDS puan karşılığı yaklaşık ${Math.round(n/20*100)}`});
  el.innerHTML=`<div class="row" style="justify-content:space-between"><button id="yd-back">← Konular</button><span class="pill">Karışık deneme</span></div>
  <h2 style="font-size:30px;margin-top:12px">Karışık deneme: 20 soru</h2><p class="muted">Tüm konulardan rastgele 20 soru. Hedef süre: 25 dakika. Bitirince cevapları kontrol et; her açıklamanın sonunda sorunun ait olduğu konu yazar.</p><div id="ym-q">${qb.html}</div>
  <div class="row" style="margin-top:16px"><button id="ym-new">Yeni 20 soru</button></div>`;
  qb.bind($('#ym-q'));
  $('#yd-back').onclick=()=>{YD.mix=null;A.views.yds();scrollTo(0,0)};
  $('#ym-new').onclick=()=>{ydMix(el);scrollTo(0,0)}}

// ---------- home tiles
A.homeSkills=function(){const el=$('#skills');if(!el)return;const r=res();
  const done=k=>Object.keys(r).filter(id=>items(k).some(x=>x.id===id)).length;
  el.innerHTML=[['gramer','Gramer',`${GR.T.filter(t=>(r[t.id]||0)>=Math.ceil(t.qs.length*.8)).length} / ${GR.T.length} konu`],['okuma','Okuma',`${done('read')} metin okundu`],['dinleme','Dinleme',`${done('listen')} dinleme`],['yazma','Yazma','çeviri ve bulmaca'],['essay','Essay',`${HIST.length} yazı`]].map(([h,t,s])=>`<a href="#${h}">${t}<small>${esc(s)}</small></a>`).join('')};

window.APP_INIT=boot;
if(A.W.length){boot()}
}
