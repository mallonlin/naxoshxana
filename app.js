(function(){
var ROLES={admin:'ئەدمین',secretary:'سکرتێری دکتۆر',reception:'پرسگە',pharmacy:'دەرمانخانە',lab:'فەحس'};
var S={doctors:{},staff:{},appts:{}}, me=null, tab='', photo='', listening=false;
var app=document.getElementById('app');

function esc(t){return String(t==null?'':t).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]});}
function norm(t){return String(t||'').trim().replace(/\u064A/g,'\u06CC').replace(/\u0643/g,'\u06A9').replace(/\s+/g,' ').toLowerCase();}
function list(o){return Object.keys(o||{}).map(function(k){var v=o[k];v.id=k;return v;});}

/* ---------- چوونەژوورەوە ---------- */
function showLogin(msg){
  app.innerHTML='<form class="login" id="lf"><h1>پانێلی ستاف</h1><p>ناوی خۆت بنووسە بۆ چوونەژوورەوە</p>'+
  '<label for="nm">ناو</label><input id="nm" autocomplete="off" autofocus>'+
  '<div class="err" id="er">'+esc(msg||'')+'</div><button type="submit">چوونەژوورەوە</button></form>';
  document.getElementById('lf').onsubmit=function(e){
    e.preventDefault();
    var name=document.getElementById('nm').value.trim();
    if(!name){return showLogin('ناوەکە بنووسە');}
    db.ref('staff').once('value').then(function(s){
      var all=list(s.val()), n=norm(name);
      var f=all.filter(function(x){return norm(x.name)===n;})[0];
      var isAdm=(n==='admin'||n===norm('ئەدمین'));
      if(!f && !all.length && isAdm){ // یەکەم ئەدمین بۆ تێست
        var r=db.ref('staff').push({name:'ئەدمین',role:'admin'});
        f={id:r.key,name:'ئەدمین',role:'admin'};
      }
      if(!f){return showLogin(all.length?'ئەم ناوە لە ستافەکاندا نییە':'بنکەی داتا بەتاڵە. بنووسە: ئەدمین');}
      me=f; sessionStorage.setItem('staffId',f.id); start();
    }).catch(function(err){showLogin('هەڵە: '+(err&&err.code?err.code:err)+' - ڕێساکانی Firebase بپشکنە (Publish کراون؟)');});
  };
}

function start(){
  tab = me.role==='admin' ? 'doctors' : me.role==='secretary' ? 'appts' : 'soon';
  if(!listening){
    listening=true;
    db.ref('doctors').on('value',function(s){S.doctors=s.val()||{};draw();});
    db.ref('staff').on('value',function(s){S.staff=s.val()||{};draw();});
    db.ref('appointments').on('value',function(s){S.appts=s.val()||{};draw();});
  }
  draw();
}

/* ---------- شێوە ---------- */
function draw(){
  if(!me)return;
  if(document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && document.activeElement.value) return; // ڕێگری لە ژێرچوونی نووسین
  var tabs=[];
  if(me.role==='admin') tabs=[['doctors','دکتۆرەکان'],['staff','ستافەکان']];
  else if(me.role==='secretary') tabs=[['appts','نۆرەکان']];
  var h='<header><div><b>نەخۆشخانە</b><span>'+esc(me.name)+' - '+ROLES[me.role]+'</span></div><button data-a="out">دەرچوون</button></header>';
  if(tabs.length>1) h+='<nav>'+tabs.map(function(t){return '<button data-a="tab" data-t="'+t[0]+'" class="'+(tab===t[0]?'on':'')+'">'+t[1]+'</button>';}).join('')+'</nav>';
  h+='<main>';
  if(tab==='doctors') h+=viewDoctors();
  else if(tab==='staff') h+=viewStaff();
  else if(tab==='appts') h+=viewAppts();
  else h+='<div class="box"><h2>'+ROLES[me.role]+'</h2><p class="empty">ئەم بەشە لە هەنگاوی داهاتوودا دروست دەکرێت.</p></div>';
  app.innerHTML=h+'</main>';
}

function viewDoctors(){
  var docs=list(S.doctors);
  var f='<div class="box"><h2>دکتۆری نوێ</h2><form id="df">'+
  '<label>وێنە</label><input type="file" id="dp" accept="image/*">'+
  '<label>ناو</label><input id="dn" required>'+
  '<label>پسپۆڕی</label><input id="ds" required>'+
  '<label>کورتەیەک دەربارەی دکتۆر</label><textarea id="db" rows="3"></textarea>'+
  '<div style="margin-top:1rem"><button type="submit">زیادکردن</button></div></form></div>';
  var l='<div class="box"><h2>دکتۆرەکان ('+docs.length+' لە ٢٥)</h2>'+(docs.length?docs.map(function(d){
    return '<div class="row">'+(d.photo?'<img class="ph" src="'+d.photo+'" alt="">':'<div class="ph"></div>')+
    '<div class="grow"><b>'+esc(d.name)+'</b><small>'+esc(d.specialty)+'</small><small>'+esc(d.bio)+'</small></div>'+
    '<button class="del" data-a="deldoc" data-id="'+d.id+'">سڕینەوە</button></div>';}).join(''):'<p class="empty">هێشتا دکتۆر نییە. لە فۆرمەکە یەکەمیان زیاد بکە.</p>')+'</div>';
  return '<div class="grid">'+f+l+'</div>';
}

function viewStaff(){
  var st=list(S.staff), docs=list(S.doctors);
  var opts=Object.keys(ROLES).map(function(k){return '<option value="'+k+'">'+ROLES[k]+'</option>';}).join('');
  var f='<div class="box"><h2>ستافی نوێ</h2><form id="sf"><label>ناو</label><input id="sn" required>'+
  '<label>ڕۆڵ</label><select id="sr">'+opts+'</select>'+
  '<div id="dws"><label>دکتۆری سکرتێر (١ یان ٢)</label><div class="checks">'+
  (docs.length?docs.map(function(d){return '<label><input type="checkbox" class="sd" value="'+d.id+'"> '+esc(d.name)+'</label>';}).join(''):'<p class="empty">سەرەتا دکتۆر زیاد بکە.</p>')+
  '</div></div><div style="margin-top:1rem"><button type="submit">زیادکردن</button></div><div class="err" id="se"></div></form></div>';
  var l='<div class="box"><h2>ستافەکان</h2>'+st.map(function(s){
    var dn=Object.keys(s.doctorIds||{}).map(function(i){return S.doctors[i]?S.doctors[i].name:'';}).filter(Boolean).join('، ');
    return '<div class="row"><div class="grow"><b>'+esc(s.name)+'</b> <span class="tag">'+ROLES[s.role]+'</span>'+(dn?'<small>'+esc(dn)+'</small>':'')+'</div>'+
    (s.id===me.id?'':'<button class="del" data-a="delstaff" data-id="'+s.id+'">سڕینەوە</button>')+'</div>';}).join('')+'</div>';
  return '<div class="grid">'+f+l+'</div>';
}

var ST={pending:'نەگەیشتووە',inside:'لای دکتۆرە',done:'تەواو بوو'};
function viewAppts(){
  var mine=me.doctorIds||{}, docs=Object.keys(mine).map(function(i){return S.doctors[i]?Object.assign({id:i},S.doctors[i]):null;}).filter(Boolean);
  if(!docs.length) return '<div class="box"><p class="empty">هیچ دکتۆرێک بە تۆوە نەبەستراوە. ئەدمین دەبێت دیاریان بکات.</p></div>';
  var as=list(S.appts).filter(function(a){return mine[a.doctorId];}).sort(function(a,b){return (a.time||'9').localeCompare(b.time||'9');});
  var f='<div class="box"><h2>نۆرەی نوێ</h2><form id="af"><label>دکتۆر</label><select id="ad">'+
  docs.map(function(d){return '<option value="'+d.id+'">'+esc(d.name)+'</option>';}).join('')+'</select>'+
  '<label>ناوی نەخۆش</label><input id="an" required><label>ژمارەی مۆبایل</label><input id="ap" inputmode="tel" required>'+
  '<label>کاتی نۆرە</label><input type="datetime-local" id="at" required>'+
  '<div style="margin-top:1rem"><button type="submit">برینی نۆرە</button></div></form></div>';
  var l='<div class="box"><h2>نۆرەکان ('+as.length+')</h2>'+(as.length?as.map(function(a){
    var dn=S.doctors[a.doctorId]?S.doctors[a.doctorId].name:'', st=a.status||'pending';
    var btns=Object.keys(ST).map(function(k){return '<button class="st '+(st===k?'on '+k:'')+'" data-a="status" data-id="'+a.id+'" data-s="'+k+'">'+ST[k]+'</button>';}).join('');
    return '<div class="row"><div class="grow"><b>'+esc(a.patientName)+'</b> <span class="tag">'+(a.source==='patient'?'لە ماڵەوە':'لە لای سکرتێر')+'</span>'+
    '<small>مۆبایل: '+esc(a.phone)+'</small><small>دکتۆر: '+esc(dn)+'</small>'+
    '<div class="apt-time"><input type="datetime-local" id="t_'+a.id+'" value="'+esc(a.time||'')+'">'+
    '<button class="ghost" data-a="settime" data-id="'+a.id+'">گۆڕینی کات</button></div>'+
    '<div class="sts">'+btns+'</div></div>'+
    '<button class="del" data-a="delappt" data-id="'+a.id+'">سڕینەوە</button></div>';}).join(''):'<p class="empty">هێشتا نۆرە نییە.</p>')+'</div>';
  return '<div class="grid">'+f+l+'</div>';
}

/* ---------- کردارەکان ---------- */
app.addEventListener('click',function(e){
  var b=e.target.closest('[data-a]'); if(!b)return;
  var a=b.dataset.a, id=b.dataset.id;
  if(a==='out'){sessionStorage.removeItem('staffId');location.reload();}
  else if(a==='tab'){tab=b.dataset.t;draw();}
  else if(a==='deldoc'&&confirm('ئەم دکتۆرە بسڕدرێتەوە؟')) db.ref('doctors/'+id).remove();
  else if(a==='delstaff'&&confirm('ئەم ستافە بسڕدرێتەوە؟')) db.ref('staff/'+id).remove();
  else if(a==='delappt'&&confirm('ئەم نۆرەیە بسڕدرێتەوە؟')) db.ref('appointments/'+id).remove();
  else if(a==='status') db.ref('appointments/'+id+'/status').set(b.dataset.s);
  else if(a==='settime'){var v=document.getElementById('t_'+id).value; if(v) db.ref('appointments/'+id+'/time').set(v);}
});

app.addEventListener('change',function(e){
  if(e.target.id==='dp'&&e.target.files[0]){ // وێنە دەکرێتە دەق (base64) بچووککراوە
    var r=new FileReader();
    r.onload=function(){var im=new Image();im.onload=function(){
      var c=document.createElement('canvas'),s=300/Math.max(im.width,im.height,300);
      c.width=im.width*s;c.height=im.height*s;c.getContext('2d').drawImage(im,0,0,c.width,c.height);
      photo=c.toDataURL('image/jpeg',.8);};im.src=r.result;};
    r.readAsDataURL(e.target.files[0]);
  }
  if(e.target.id==='sr'){document.getElementById('dws').style.display=e.target.value==='secretary'?'':'none';}
});

app.addEventListener('submit',function(e){
  e.preventDefault(); var id=e.target.id;
  if(id==='df'){
    db.ref('doctors').push({name:v('dn'),specialty:v('ds'),bio:v('db'),photo:photo});
    photo=''; e.target.reset();
  }
  if(id==='sf'){
    var role=v('sr'), ids={}, n=0;
    [].forEach.call(document.querySelectorAll('.sd:checked'),function(c){ids[c.value]=true;n++;});
    if(role==='secretary'&&(n<1||n>2)){document.getElementById('se').textContent='سکرتێر دەبێت یەک یان دوو دکتۆری هەبێت';return;}
    var o={name:v('sn'),role:role}; if(role==='secretary')o.doctorIds=ids;
    db.ref('staff').push(o); e.target.reset();
  }
  if(id==='af'){
    db.ref('appointments').push({doctorId:v('ad'),patientName:v('an'),phone:v('ap'),time:v('at'),status:'pending',source:'secretary',createdAt:Date.now()}); e.target.reset();
  }
});
function v(i){return document.getElementById(i).value.trim();}

/* ---------- دەستپێک ---------- */
var sid=sessionStorage.getItem('staffId');
if(sid){db.ref('staff/'+sid).once('value').then(function(s){ if(s.val()){me=s.val();me.id=sid;start();} else showLogin(); });}
else showLogin();
})();
