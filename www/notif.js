// Reminder notifications (Android app only, via @capacitor/local-notifications).
// 1) Words answered wrong / "Bilmiyorum" (S.miss) are sent 3–4 times a day, in order, looping.
// 2) One daily puzzle reminder at 18:00.
// Notifications are scheduled locally for the next DAYS days and re-planned whenever the app is opened or closed.
(function(){
var LN=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.LocalNotifications;
var KEY='lingoc.notif',DAYS=14;
var SLOTS={3:[[9,30],[13,30],[21,0]],4:[[9,0],[12,30],[15,30],[21,0]]};
function cfg(){var d={words:true,puzzle:true,per:4};try{var x=JSON.parse(localStorage.getItem(KEY)||'{}');for(var k in x)d[k]=x[k]}catch(e){}return d}
function setCfg(c){localStorage.setItem(KEY,JSON.stringify(c))}
var A=function(){return window.APP};
function wt(r){return r[0]+" – "+r[5]}
// Son 5 günde yanlış yapılan kelimeler varsa bildirimler sadece onları döndürür; yoksa tüm yanlışlar (öğrenilmemiş olanlar)
function list(at){var a=A();if(!a)return[];var S=a.S,I=a.IDX||{},T=S.missT||{},lim=(at||Date.now())-5*864e5;
  var rec=(S.miss||[]).filter(function(w){return I[w]&&(T[w]||0)>=lim}).sort(function(x,y){return T[y]-T[x]});
  if(rec.length)return rec.map(function(w){return I[w]});
  return (S.miss||[]).filter(function(w){var p=S.p[w],r=I[w];return r&&!(p&&p[1]>=21)}).map(function(w){return I[w]})}
function dayNo(d){return Math.floor((d.getTime()-d.getTimezoneOffset()*60000)/864e5)}

async function plan(){if(!LN)return;var c=cfg();
  try{var perm=await LN.checkPermissions();if(perm.display!=='granted')return}catch(e){return}
  try{var pend=await LN.getPending();if(pend.notifications.length)await LN.cancel({notifications:pend.notifications.map(function(n){return{id:n.id}})})}catch(e){}
  var now=new Date(),out=[],L,slots=SLOTS[c.per]||SLOTS[4];
  for(var d=0;d<DAYS;d++){var day=new Date(now.getFullYear(),now.getMonth(),now.getDate()+d);L=c.words?list(day.getTime()):[];
    if(L.length)slots.forEach(function(t,si){var at=new Date(day.getFullYear(),day.getMonth(),day.getDate(),t[0],t[1]);if(at<=now)return;
      var k=dayNo(day)*slots.length+si,r=L[k%L.length];
      out.push({id:1000+d*10+si,title:wt(r),body:'',
        schedule:{at:at,allowWhileIdle:true},extra:{h:'kartlar'},smallIcon:'ic_stat_lingoc',iconColor:'#2340d9',channelId:'words'})});
    if(c.puzzle){var pt=new Date(day.getFullYear(),day.getMonth(),day.getDate(),18,0);
      if(pt>now)out.push({id:5000+d,title:'Günün bulmacası hazır 🧩',body:'Kelime avı seni bekliyor. 5 dakikanı ayır, bugünkü bulmacayı çöz!',
        schedule:{at:pt,allowWhileIdle:true},extra:{h:'yazma',t:'bulmaca'},smallIcon:'ic_stat_lingoc',iconColor:'#2340d9',channelId:'puzzle'})}}
  if(out.length)try{await LN.schedule({notifications:out})}catch(e){console.log('notif',e)}}

var tmr;function soon(){clearTimeout(tmr);tmr=setTimeout(plan,1500)}
window.onMiss=soon;

if(LN){
  try{LN.createChannel({id:'words',name:'Kelime tekrarı',importance:4}).catch(function(){});LN.createChannel({id:'puzzle',name:'Günlük bulmaca',importance:4}).catch(function(){})}catch(e){}
  LN.addListener('localNotificationActionPerformed',function(ev){var x=(ev.notification&&ev.notification.extra)||{};
    if(x.t&&A()&&A().openWrite)A().openWrite(x.t);
    if(location.hash==='#'+x.h&&A().views[x.h])A().views[x.h]();else location.hash='#'+(x.h||'ana')});
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')plan()});
  setTimeout(plan,2500)}

// Settings box
document.addEventListener('DOMContentLoaded',function(){var dev=document.getElementById('devbox');if(!dev)return;
  var b=document.createElement('div');b.className='box';b.id='notifbox';dev.parentNode.insertBefore(b,dev);
  function draw(){var c=cfg(),n=list().length;
    if(!LN){b.innerHTML='<b>Bildirimler</b><p class="muted" style="margin:6px 0">Kelime tekrarı ve günlük bulmaca bildirimleri Android uygulamasında çalışır. Tarayıcı ve iPhone ana ekran sürümü, uygulama kapalıyken zamanlı bildirim gönderemiyor.</p>';return}
    b.innerHTML='<b>Bildirimler</b><p class="muted" style="margin:6px 0">Yanlış yaptığın ya da "Bilmiyorum" dediğin kelimeler gün içinde sırayla bildirim olarak gelir; liste bitince baştan başlar. Kelimeyi iyice öğrenince (tekrar aralığı 3 haftayı geçince) listeden kendiliğinden çıkar. Şu an listede <b>'+n+'</b> kelime var.</p>'+
      '<label class="row" style="gap:8px"><input type="checkbox" id="nf-w"'+(c.words?' checked':'')+'> Kelime tekrarı bildirimi</label>'+
      '<div class="row" style="margin:6px 0 10px 28px;gap:8px"><span class="muted">Günde</span><select id="nf-per"><option value="3"'+(c.per==3?' selected':'')+'>3 kez (09.30, 13.30, 21.00)</option><option value="4"'+(c.per!=3?' selected':'')+'>4 kez (09.00, 12.30, 15.30, 21.00)</option></select></div>'+
      '<label class="row" style="gap:8px"><input type="checkbox" id="nf-p"'+(c.puzzle?' checked':'')+'> Günlük bulmaca hatırlatması (18.00)</label>'+
      '<div class="row" style="margin-top:10px"><button id="nf-on" class="g4">Bildirimleri aç / güncelle</button><button id="nf-test">Deneme bildirimi</button></div><p class="res" id="nf-msg"></p>';
    var msg=b.querySelector('#nf-msg');
    LN.checkPermissions().then(function(p){if(p.display!=='granted')msg.textContent='Bildirim izni henüz verilmedi. "Bildirimleri aç" butonuna bas.'}).catch(function(){});
    function read(){var c=cfg();c.words=b.querySelector('#nf-w').checked;c.puzzle=b.querySelector('#nf-p').checked;c.per=+b.querySelector('#nf-per').value;setCfg(c)}
    ['#nf-w','#nf-p','#nf-per'].forEach(function(s){b.querySelector(s).onchange=function(){read();plan()}});
    b.querySelector('#nf-on').onclick=async function(){read();try{var p=await LN.requestPermissions();if(p.display!=='granted'){msg.textContent='İzin verilmedi. Telefonun Ayarlar > Uygulamalar > Lingoc > Bildirimler kısmından açabilirsin.';return}
      await plan();var pend=await LN.getPending();msg.textContent='Tamam! Önümüzdeki '+DAYS+' gün için '+pend.notifications.length+' bildirim planlandı. Uygulamayı her açtığında yenilenir.'}catch(e){msg.textContent='Olmadı: '+(e.message||e)}};
    b.querySelector('#nf-test').onclick=async function(){try{var p=await LN.requestPermissions();if(p.display!=='granted')return;var L=list(),r=L[0];
      await LN.schedule({notifications:[{id:9999,title:r?wt(r):'Lingoc',body:r?'':'Bildirimler çalışıyor 🎉',schedule:{at:new Date(Date.now()+5000),allowWhileIdle:true},extra:{h:'kartlar'},smallIcon:'ic_stat_lingoc',iconColor:'#2340d9',channelId:'words'}]});
      msg.textContent='5 saniye içinde bir deneme bildirimi gelecek.'}catch(e){msg.textContent='Olmadı: '+(e.message||e)}}}
  draw();window.addEventListener('hashchange',function(){if(location.hash==='#ayarlar')draw()})});
})();
