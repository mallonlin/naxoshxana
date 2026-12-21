const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
let usersCache=[], doctorsCache=[], appointmentsCache=[];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(msg,bad=false){const t=$('#toast');t.textContent=msg;t.className='toast show'+(bad?' bad':'');setTimeout(()=>t.className='toast',3200)}
function showTab(name){$$('.tab').forEach(x=>x.classList.add('hidden'));$('#'+name+'Tab').classList.remove('hidden');$$('.nav').forEach(b=>b.classList.toggle('active',b.dataset.tab===name));$('#pageTitle').textContent=({overview:'پوختەی گشتی',users:'بەکارهێنەران',doctors:'پزیشکان',appointments:'نۆرەکان'})[name];if(name==='users')renderUsers();if(name==='doctors')renderDoctors();if(name==='appointments')renderAppointments()}
$$('.nav').forEach(b=>b.onclick=()=>showTab(b.dataset.tab));$$('[data-go]').forEach(b=>b.onclick=()=>showTab(b.dataset.go));
$('#loginForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);$('#loginError').textContent='';try{await auth.signInWithEmailAndPassword(f.get('email'),f.get('password'))}catch(err){$('#loginError').textContent='چوونەژوورەوە سەرکەوتوو نەبوو. ئیمەیڵ و وشەی نهێنی بپشکنە.'}};
$('#logoutBtn').onclick=()=>auth.signOut();

auth.onAuthStateChanged(async user=>{
  if(!user){$('#loginView').classList.remove('hidden');$('#appView').classList.add('hidden');return}
  try{
    const snap=await rtdb.ref(`staff/${user.uid}`).get();
    const staff=snap.exists()?snap.val():null;
    const isAdmin=Boolean(staff&&(staff.role==='admin'||staff.admin===true));
    if(!isAdmin){
      await auth.signOut();
      $('#loginError').textContent='ئەم هەژمارە دەسەڵاتی ئەدمینی نییە.';
      $('#loginView').classList.remove('hidden');
      return;
    }
    $('#loginView').classList.add('hidden');
    $('#appView').classList.remove('hidden');
    $('#adminEmail').textContent=staff?.name||user.email||'Admin';
    await loadAll();
  }catch(e){
    try{await auth.signOut()}catch(_){}
    $('#loginError').textContent='دەستڕاگەیشتن ڕەتکرایەوە: '+e.message;
    $('#loginView').classList.remove('hidden');
  }
});

function objToList(val){
  if(!val||typeof val!=='object')return[];
  return Object.entries(val).map(([id,data])=>({id,...(data||{})}));
}

async function readCollection(name){
  const rtSnap=await rtdb.ref(name).get();
  if(rtSnap.exists())return {source:'rtdb',items:objToList(rtSnap.val())};
  const fsSnap=await db.collection(name).get();
  return {source:'firestore',items:fsSnap.docs.map(x=>({id:x.id,...x.data()}))};
}

let dataSource='rtdb';
async function loadAll(){
  try{
    const [u,d,a]=await Promise.all([readCollection('users'),readCollection('doctors'),readCollection('appointments')]);
    dataSource=d.source||u.source||'rtdb';
    usersCache=u.items;doctorsCache=d.items;appointmentsCache=a.items;
    $('#usersCount').textContent=usersCache.length;
    $('#doctorsCount').textContent=doctorsCache.length;
    $('#appointmentsCount').textContent=appointmentsCache.length;
    $('#pendingCount').textContent=doctorsCache.filter(x=>x.approved!==true).length;
    renderPending();renderUsers();renderDoctors();renderAppointments();
  }catch(e){toast('هەڵە لە خوێندنەوەی داتا: '+e.message,true)}
}

function renderPending(){const pending=doctorsCache.filter(d=>d.approved!==true);$('#overviewPending').innerHTML=pending.length?pending.slice(0,5).map(d=>`<div class="item"><div><b>${esc(d.name||d.email||d.id)}</b><small>${esc(d.specialty||'پسپۆڕی دیارینەکراو')}</small></div><button class="approve" data-approve="${esc(d.id)}">پەسەندکردن</button></div>`).join(''):'<p class="muted">هیچ داواکارییەکی چاوەڕوان نییە.</p>';$$('[data-approve]').forEach(b=>b.onclick=()=>approveDoctor(b.dataset.approve,true))}
function renderUsers(){const q=($('#userSearch')?.value||'').toLowerCase();const rows=usersCache.filter(u=>[u.name,u.email,u.role,u.id].join(' ').toLowerCase().includes(q));$('#usersRows').innerHTML=rows.length?rows.map(u=>`<tr><td>${esc(u.name||'—')}</td><td>${esc(u.email||'—')}</td><td><span class="tag">${esc(u.role||'patient')}</span></td><td>${esc(u.id.slice(0,12))}…</td></tr>`).join(''):'<tr><td colspan="4">هیچ ئەنجامێک نییە.</td></tr>'}
function renderDoctors(){const f=$('#doctorFilter')?.value||'all';const rows=doctorsCache.filter(d=>f==='all'||(f==='approved'?d.approved===true:d.approved!==true));$('#doctorsRows').innerHTML=rows.length?rows.map(d=>`<div class="item"><div><b>${esc(d.name||d.email||d.id)}</b><small>${esc(d.specialty||'—')} · ${esc(d.email||d.uid||d.id)}</small><small><span class="tag ${d.approved?'approved':'pending'}">${d.approved?'پەسەندکراو':'چاوەڕوان'}</span></small></div><div class="actions">${d.approved?'<button class="reject" data-reject="'+esc(d.id)+'">ناچالاککردن</button>':'<button class="approve" data-approve="'+esc(d.id)+'">پەسەندکردن</button>'}</div></div>`).join(''):'<p class="muted">پزیشکێک نەدۆزرایەوە.</p>';$$('[data-approve]').forEach(b=>b.onclick=()=>approveDoctor(b.dataset.approve,true));$$('[data-reject]').forEach(b=>b.onclick=()=>approveDoctor(b.dataset.reject,false))}

async function approveDoctor(id,approved){
  try{
    if(dataSource==='rtdb')await rtdb.ref(`doctors/${id}`).update({approved});
    else await db.collection('doctors').doc(id).update({approved});
    toast(approved?'پزیشک پەسەند کرا':'پزیشک ناچالاک کرا');
    await loadAll();
  }catch(e){toast('نەتوانرا گۆڕانکاری بکرێت: '+e.message,true)}
}

function renderAppointments(){const rows=[...appointmentsCache].sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));$('#appointmentsRows').innerHTML=rows.length?rows.map(a=>`<tr><td>${esc(a.patientName||a.patientId||'—')}</td><td>${esc(a.doctorName||a.doctorId||'—')}</td><td>${esc(a.date||'—')}</td><td>${esc(a.time||'—')}</td><td><span class="tag ${esc(a.status||'pending')}">${esc(a.status||'pending')}</span></td><td><div class="actions">${a.status==='pending'?`<button class="approve" data-confirm="${esc(a.id)}">پەسەند</button><button class="reject" data-cancel="${esc(a.id)}">ڕەتکردنەوە</button>`:'—'}</div></td></tr>`).join(''):'<tr><td colspan="6">هیچ نۆرەیەک نییە.</td></tr>';$$('[data-confirm]').forEach(b=>b.onclick=()=>updateAppointment(b.dataset.confirm,'confirmed'));$$('[data-cancel]').forEach(b=>b.onclick=()=>updateAppointment(b.dataset.cancel,'cancelled'))}

async function updateAppointment(id,status){
  try{
    if(dataSource==='rtdb')await rtdb.ref(`appointments/${id}`).update({status});
    else await db.collection('appointments').doc(id).update({status});
    toast('دۆخی نۆرە نوێکرایەوە');
    await loadAll();
  }catch(e){toast('نەتوانرا دۆخ بگۆڕدرێت: '+e.message,true)}
}

$('#userSearch').oninput=renderUsers;$('#doctorFilter').onchange=renderDoctors;$('#refreshBtn').onclick=loadAll;
