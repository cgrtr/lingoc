// Standalone mode: replaces the Claude artifact runtime. Progress stays on this device;
// AI features use the user's own (free) Google Gemini API key if they add one in Settings.
(function(){
window.STANDALONE=true;
var KEY='dillapp.ai';
function cfg(){try{return JSON.parse(localStorage.getItem(KEY)||'{}')}catch(e){return{}}}
async function gem(prompt,json){var c=cfg();if(!c.key)throw{code:'not_granted'};
  var models=[c.model||'gemini-flash-latest','gemini-3.5-flash-lite'],last={code:'error'};
  for(var i=0;i<models.length;i++){var m=models[i];
    var r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(m)+':generateContent',{method:'POST',
      headers:{'Content-Type':'application/json','x-goog-api-key':c.key},
      body:JSON.stringify({contents:[{role:'user',parts:[{text:prompt}]}],generationConfig:json?{responseMimeType:'application/json'}:{}})});
    if(r.status===404||r.status===400&&i===0){last={code:'bad_model',message:await r.text()};continue}
    if(r.status===429)throw{code:'rate_limited'};
    if(!r.ok)throw{code:'error',message:await r.text()};
    var d=await r.json();var parts=(d.candidates&&d.candidates[0]&&d.candidates[0].content&&d.candidates[0].content.parts)||[];
    return parts.map(function(p){return p.text||''}).join('')}
  throw last}
function txt(input){return typeof input==='string'?input:input.map(function(m){return m.content}).join('\n\n')}
function sample(input){return gem(txt(input),false).then(function(t){return{text:t,truncated:false}})}
sample.json=async function(input){var t=await gem(txt(input)+'\n\nRespond with valid JSON only.',true);var m=t.match(/[\[{][\s\S]*[\]}]/);return JSON.parse(m?m[0]:t)};
sample.limits=async function(){return{images:false}};
window.claude={use:async function(n){return n==='sample'&&cfg().key?sample:null}};
window.DILLAPP_AI={cfg:cfg,set:function(v){localStorage.setItem(KEY,JSON.stringify(v))},test:function(){return gem('Reply with the single word: OK',false)}};

// Android app (Capacitor): WebView has no speechSynthesis, so speak through the native text-to-speech plugin.
var TTSP=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.TextToSpeech;
if(TTSP){var q=[],busy=false,gen=0;
  function run(){if(busy||!q.length){if(!q.length)ss.speaking=false;return}busy=true;ss.speaking=true;var u=q.shift(),g=gen;
    TTSP.speak({text:u.text,lang:u.lang||'en-US',rate:u.rate||1,pitch:u.pitch||1,volume:1,category:'playback'}).catch(function(){}).then(function(){busy=false;if(g===gen){u.onend&&u.onend();run()}})}
  var ss={speaking:false,paused:false,speak:function(u){q.push(u);run()},cancel:function(){gen++;q=[];busy=false;ss.speaking=false;ss.paused=false;TTSP.stop().catch(function(){})},
    pause:function(){ss.cancel()},resume:function(){},getVoices:function(){return[]}};
  try{Object.defineProperty(window,'speechSynthesis',{value:ss,configurable:true})}catch(e){window.speechSynthesis=ss}
  window.SpeechSynthesisUtterance=function(t){this.text=t;this.lang='en-US';this.rate=1;this.pitch=1}}

// Settings: AI key box replaces the Claude account box.
document.addEventListener('DOMContentLoaded',function(){var b=document.getElementById('devbox');if(!b)return;var c=cfg();
  b.innerHTML='<b>Yapay zeka (isteğe bağlı, ücretsiz)</b>'+
  '<p class="muted" style="margin:6px 0">Örnek cümleler, yeni okuma/dinleme metinleri, resim çizimi, çeviri kontrolü ve essay puanlaması için Google Gemini anahtarı kullanılır. Anahtarı <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> adresinden Google hesabınla ücretsiz alabilirsin. Anahtar yalnızca bu cihazda saklanır. Anahtar olmadan da kelime kartları, hazır metinler, bulmacalar ve essay yazma çalışır.</p>'+
  '<label for="ai-key"><b>API anahtarı</b></label><input id="ai-key" type="password" autocomplete="off" style="width:100%;margin:6px 0" placeholder="AIza...">'+
  '<label for="ai-model" class="muted" style="font-size:14px">Model (boş bırakabilirsin)</label><input id="ai-model" style="width:100%;margin:6px 0" placeholder="gemini-flash-latest">'+
  '<div class="row"><button id="ai-save" class="g4">Kaydet ve dene</button><button id="ai-del">Anahtarı sil</button></div><p class="res" id="ai-msg">'+(c.key?'Anahtar kayıtlı.':'Anahtar eklenmedi.')+'</p>'+
  '<p class="muted" style="font-size:14px">Bu sürümde ilerleme bu cihazda saklanır. Başka cihaza taşımak için aşağıdaki "İlerlemeyi kopyala" ve "Yapıştırılanı yükle" butonlarını kullan.</p>';
  var k=document.getElementById('ai-key'),m=document.getElementById('ai-model'),msg=document.getElementById('ai-msg');k.value=c.key||'';m.value=c.model||'';
  document.getElementById('ai-save').onclick=async function(){var v={key:k.value.trim(),model:m.value.trim()};window.DILLAPP_AI.set(v);msg.textContent='Deneniyor…';
    try{await window.DILLAPP_AI.test();msg.textContent='Çalışıyor! Sayfa yenileniyor…';setTimeout(function(){location.reload()},800)}catch(e){msg.textContent='Olmadı: '+(e.code==='rate_limited'?'çok fazla istek, biraz bekle.':'anahtarı ya da model adını kontrol et.')}};
  document.getElementById('ai-del').onclick=function(){localStorage.removeItem(KEY);location.reload()}});

if('serviceWorker' in navigator&&location.protocol==='https:'&&location.hostname!=='localhost'){
  var hadSW=!!navigator.serviceWorker.controller,reloaded=false;
  navigator.serviceWorker.addEventListener('controllerchange',function(){if(hadSW&&!reloaded){reloaded=true;location.reload()}});
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(function(reg){
    var chk=function(){reg.update().catch(function(){})};
    document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')chk()});
    setInterval(chk,30*60*1000);
  }).catch(function(){});
}
})();
