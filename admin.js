'use strict';
/* Nexoshxana Admin — Firebase Auth + Realtime Database. Real enforcement happens in database rules (database.rules.json); this UI only mirrors it. */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const PERMS = [
  ['view_dashboard', 'بینینی داشبۆرد'], ['manage_doctors', 'بەڕێوەبردنی پزیشکان'], ['approve_doctors', 'پەسەندکردنی پزیشک'],
  ['manage_appointments', 'بەڕێوەبردنی چاوپێکەوتنەکان'], ['manage_staff', 'بەڕێوەبردنی کارمەندان'],
  ['manage_users', 'بەڕێوەبردنی بەکارهێنەران'], ['edit_settings', 'دەستکاری ڕێکخستنەکان']
];
const ROLES = { super_admin: 'بەڕێوەبەری گشتی', manager: 'بەڕێوەبەر', receptionist: 'پێشوازی', support: 'پاڵپشتی' };
/* Staff roles: each one opens some screens (s_*) of this same page. Built-in ones + custom ones the admin creates (saved in /roles). */
const SECTIONS = [['s_appts', 'چاوپێکەوتنەکانی پزیشک'], ['s_chat', 'چات لەگەڵ نەخۆش'], ['s_meds', 'نووسینی دەرمان'], ['s_labs', 'ئەپلۆدی فەحس'], ['s_reg', 'تۆمارکردنی نەخۆشی نوێ']];
const BUILTIN_STAFF = {
  secretary: { name: 'سکرتێری پزیشک', access: ['s_appts', 's_chat'] }, pharmacy: { name: 'دەرمانخانە', access: ['s_meds'] },
  lab: { name: 'تاقیگە (فەحس)', access: ['s_labs'] }, reception: { name: 'پێشوازی (تۆمارکردنی نەخۆش)', access: ['s_reg'] }
};
const DEFAULT_MATRIX = {
  super_admin: PERMS.map(p => p[0]),
  manager: ['view_dashboard', 'manage_doctors', 'approve_doctors', 'manage_appointments', 'manage_users'],
  receptionist: ['view_dashboard', 'manage_appointments'],
  support: ['view_dashboard', 'manage_users']
};
const TABS = {
  overview: ['داشبۆردی گشتی', 'بەڕێوەبردنی تەواوی پلاتفۆرمی Nexoshxana', 'view_dashboard'],
  doctors: ['پزیشکان', 'زیادکردن، دەستکاری و پەسەندکردنی پزیشکان', 'manage_doctors'],
  appointments: ['چاوپێکەوتنەکان', 'بەدواداچوون و پەسەندکردنی چاوپێکەوتنی نەخۆشەکان', 'manage_appointments'],
  staff: ['کارمەندان و دەسەڵاتەکان', 'دیاریکردنی ڕۆڵ و دەسەڵاتی کارمەندان', 'manage_staff'],
  users: ['بەکارهێنەران', 'لیستی نەخۆش و بەکارهێنەرە تۆمارکراوەکان', 'manage_users'],
  settings: ['ڕێکخستنەکان', 'زانیاری سەرەکی پلاتفۆرم', 'edit_settings'],
  sappts: ['چاوپێکەوتنەکانی پزیشک', 'زیادکردن و هەڵوەشاندنەوەی چاوپێکەوتن', 's_appts'],
  schat: ['چات لەگەڵ نەخۆش', 'گفتوگۆ لەگەڵ نەخۆشی پزیشکەکەت', 's_chat'],
  meds: ['دەرمانی نەخۆش', 'نووسینی دەرمان بۆ هەژماری نەخۆش', 's_meds'],
  reg: ['تۆمارکردنی نەخۆش', 'دروستکردنی هەژماری نەخۆشی نوێ', 's_reg'],
  labs: ['فەحسەکان', 'ئەپلۆدی ئەنجامی تاقیگە بۆ هەژماری نەخۆش', 's_labs']
};
const APPT = { pending: ['چاوەڕوان', 'warn'], confirmed: ['پشتڕاستکراو', 'ok'], cancelled: ['هەڵوەشاوە', 'bad'] };
const DOC = { pending: ['چاوەڕوان', 'warn'], approved: ['پەسەندکراو', 'ok'], rejected: ['ناچالاک', 'bad'] };

const S = { customRoles: {}, doctors: [], appointments: [], users: [], staff: [], matrix: structuredClone(DEFAULT_MATRIX), perms: null };
const staffRoles = () => ({ ...BUILTIN_STAFF, ...S.customRoles });
const isStaffRole = r => !!staffRoles()[r];
const roleName = r => ROLES[r] || staffRoles()[r]?.name || r;
const needsDoctor = r => (staffRoles()[r]?.access || []).some(a => a === 's_appts' || a === 's_chat');
const accessLabel = r => (staffRoles()[r]?.access || []).map(a => (SECTIONS.find(x => x[0] === a) || [])[1]).filter(Boolean).join('، ');
const can = k => k.startsWith('s_') ? !!S.perms && S.perms.includes(k) : (!S.perms || S.perms.includes(k));
const docStatus = d => d.status || (d.approved ? 'approved' : 'pending');
const money = v => Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v).toLocaleString() : '—';
const badge = (map, k) => { const [t, c] = map[k] || [k || '—', 'info']; return `<span class="badge badge-${c}">${esc(t)}</span>`; };
const ts = () => firebase.database.ServerValue.TIMESTAMP;
const ms = v => (typeof v === 'number' ? v : v && v.seconds ? v.seconds * 1000 : Date.parse(v) || 0);

let toastTimer;
function toast(msg, bad = false) {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (bad ? ' bad' : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = 'toast'), 3200);
}
const openModal = id => { $('#' + id).classList.remove('hidden'); $('#' + id).querySelector('input:not([type=hidden]),button')?.focus(); };
const closeModal = id => $('#' + id).classList.add('hidden');
$$('[data-close]').forEach(b => (b.onclick = () => closeModal(b.dataset.close)));
$$('.modal').forEach(m => m.addEventListener('click', e => { if (e.target === m) m.id === 'confirmModal' ? $('#confirmNo').click() : closeModal(m.id); }));
document.addEventListener('keydown', e => { if (e.key === 'Escape') $$('.modal:not(.hidden)').forEach(m => (m.id === 'confirmModal' ? $('#confirmNo').click() : closeModal(m.id))); });

function confirmBox(text) {
  return new Promise(res => {
    $('#confirmText').textContent = text; openModal('confirmModal');
    const done = v => { closeModal('confirmModal'); res(v); };
    $('#confirmYes').onclick = () => done(true); $('#confirmNo').onclick = () => done(false);
  });
}

/* ---------- Navigation ---------- */
function showTab(name) {
  if (!can(TABS[name][2])) return;
  $$('.tab-section').forEach(s => s.classList.add('hidden')); $('#tab-' + name).classList.remove('hidden');
  $$('.nav-item[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  $('#pageTitle').textContent = TABS[name][0]; $('#pageSub').textContent = TABS[name][1];
  closeMenu();
}
const closeMenu = () => { $('#sidebar').classList.remove('open'); $('#scrim').classList.remove('show'); };
$$('.nav-item[data-tab]').forEach(b => (b.onclick = () => showTab(b.dataset.tab)));
$('#menuToggle').onclick = () => { $('#sidebar').classList.toggle('open'); $('#scrim').classList.toggle('show'); };
$('#scrim').onclick = closeMenu;

function applyAccess() {
  let first = null;
  $$('.nav-item[data-tab]').forEach(b => { const ok = can(TABS[b.dataset.tab][2]); b.classList.toggle('hidden', !ok); if (ok && !first) first = b.dataset.tab; });
  showTab(first || 'overview');
}

/* ---------- Auth (admin = Firebase email login; staff = name + password, TEST MODE) ---------- */
const showLogin = () => { $('#loginView').classList.remove('hidden'); $('#appView').classList.add('hidden'); };
const offs = [];
$('#loginForm').onsubmit = async e => {
  e.preventDefault(); const f = new FormData(e.target), btn = $('#loginBtn'), id = f.get('id').trim(), pass = f.get('password'), isAdmin = id.includes('@');
  $('#loginError').textContent = ''; btn.disabled = true;
  try { if (isAdmin) await auth.signInWithEmailAndPassword(id, pass); else await staffLogin(id, pass); }
  catch (x) { console.error(x); $('#loginError').textContent = isAdmin ? 'چوونەژوورەوە سەرکەوتوو نەبوو. ئیمەیڵ و وشەی نهێنی بپشکنە.' : staffErr(x); }
  btn.disabled = false;
};
$('#logoutBtn').onclick = async () => { sessionStorage.removeItem('staffId'); offs.forEach(f => f()); await auth.signOut(); location.reload(); };
const deny = async msg => { await auth.signOut(); $('#loginError').textContent = msg; };

const loadCustomRoles = async () => { try { S.customRoles = Object.fromEntries(rows(await db.ref('roles').get()).map(r => [r.id, r])); } catch { S.customRoles = {}; } };
const norm = s => String(s ?? '').normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e]/g, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim().toLowerCase();
async function staffLogin(name, pass) {
  await loadCustomRoles();
  const all = rows(await db.ref('staff').get());
  if (!all.length) throw new Error('NOSTAFF');
  const byName = all.filter(s => norm(s.name) === norm(name));
  if (!byName.length) throw new Error('NONAME');
  const ok = byName.filter(s => s.password != null && String(s.password).trim() === String(pass).trim());
  if (!ok.length) throw new Error('BADPASS');
  const act = ok.filter(s => s.active !== false);
  if (!act.length) throw new Error('INACTIVE');
  const m = act.find(s => isStaffRole(s.role));
  if (!m) throw new Error('NOROLE');
  sessionStorage.setItem('staffId', m.id); await startStaff(m);
}
const staffErr = x => {
  const c = x.code || x.message || '';
  if (/operation-not-allowed|admin-restricted/.test(c)) return 'Anonymous Authentication لە Firebase چالاک نەکراوە. Authentication ← Sign-in method ← Anonymous چالاک بکە.';
  if (/PERMISSION_DENIED|permission/i.test(c)) return 'یاسای داتابەیس ڕێگە نادات. database.rules.json ی نوێ لە Firebase Rules بڵاو بکەرەوە.';
  const m = { NOSTAFF: 'هیچ کارمەندێک لە داتابەیس نییە (یان ناتوانرێت بخوێنرێتەوە).', NONAME: 'ئەم ناوە نەدۆزرایەوە. ناوەکە وەک ئەوەی لە پانێڵی ئەدمین نووسراوە بنووسە.', BADPASS: 'ناوەکە دۆزرایەوە، بەڵام وشەی نهێنی هەڵەیە (یان بۆ ئەم کارمەندە وشەی نهێنی دانەنراوە).', INACTIVE: 'ئەم کارمەندە ڕاگیراوە.', NOROLE: 'ڕۆڵی ئەم کارمەندە نەماوە یان نەسڕدراوە. لە ئەدمین ڕۆڵێکی تر دیاری بکە.' }[c];
  return m || 'هەڵە: ' + c;
};

auth.onAuthStateChanged(async user => {
  if (!user || user.isAnonymous) {
    const sid = sessionStorage.getItem('staffId'); if (!sid) return showLogin(); if (S.staffMe) return;
    try { await loadCustomRoles(); const s = await db.ref('staff/' + sid).get(), v = s.val(); if (s.exists() && v.active !== false && isStaffRole(v.role)) await startStaff({ id: sid, ...v }); else showLogin(); } catch { showLogin(); }
    return;
  }
  try {
    const profile = await db.ref('users/' + user.uid).get();
    if (!(profile.exists() && profile.val().role === 'admin')) return deny('ئەم هەژمارە دەسەڵاتی ئەدمینی نییە.');
    $('#adminEmail').textContent = user.email || 'Admin';
    $('#loginView').classList.add('hidden'); $('#appView').classList.remove('hidden');
    await loadAll();
    const me = S.staff.find(s => s.email && s.email.toLowerCase() === (user.email || '').toLowerCase());
    if (me && me.active === false) return deny('ئەم هەژمارە ڕاگیراوە.');
    S.perms = me && me.role !== 'super_admin' ? me.permissions || [] : null;
    applyAccess();
    if (!S.perms || S.perms.includes('manage_appointments')) startDeskChat();
  } catch (e) { console.error(e); deny('دەستڕاگەیشتن ڕەتکرایەوە. دڵنیابە لە ڕێکخستنی دەسەڵاتی ئەدمین. [' + (e.code || e.message) + ']'); }
});

/* ---------- Data ---------- */
const rows = snap => Object.entries(snap.val() || {}).map(([id, v]) => ({ id, ...v }));
const safe = (p, fallback) => p.catch(() => fallback);

async function loadAll() {
  ['doctorsBody', 'appointmentsBody', 'usersBody', 'staffBody', 'overviewPending'].forEach(id => ($('#' + id).innerHTML = '<tr class="loading"><td colspan="6">بارکردن...</td></tr>'));
  try {
    const [u, d, a] = await Promise.all([db.ref('users').get(), db.ref('doctors').get(), db.ref('appointments').get()]);
    S.users = rows(u); S.doctors = rows(d); S.appointments = rows(a);
  } catch (e) { toast('هەڵە لە خوێندنەوەی داتا: ' + e.message, true); }
  const [st, roles, plat] = await Promise.all([
    safe(db.ref('staff').get(), null), safe(db.ref('settings/roles').get(), null), safe(db.ref('settings/platform').get(), null)
  ]);
  S.staff = st ? rows(st) : [];
  await loadCustomRoles();
  if (roles?.exists() && roles.val().matrix) {
    const m = roles.val().matrix; S.matrix = structuredClone(DEFAULT_MATRIX);
    Object.keys(ROLES).forEach(r => { if (r !== 'super_admin') S.matrix[r] = Array.isArray(m[r]) ? m[r] : []; });
  }
  const f = $('#settingsForm'), p = plat?.exists() ? plat.val() : {};
  f.siteName.value = p.siteName || ''; f.contactEmail.value = p.contactEmail || ''; f.contactPhone.value = p.contactPhone || '';
  renderAll();
}
function renderAll() { renderRoles(); renderOverview(); renderDoctors(); renderAppointments(); renderStaff(); renderMatrix(); renderUsers(); }

async function run(fn, ok) {
  try { await fn(); toast(ok); renderAll(); return true; }
  catch (e) { toast('نەتوانرا ئەنجام بدرێت: ' + e.message, true); return false; }
}

/* ---------- Renderers ---------- */
const empty = (n, t) => `<tr><td class="empty" colspan="${n}">${t}</td></tr>`;
const btn = (cls, action, id, text) => `<button class="btn btn-${cls} btn-sm" data-action="${action}" data-id="${esc(id)}">${text}</button>`;

function renderOverview() {
  const pend = S.doctors.filter(d => docStatus(d) === 'pending'), pendA = S.appointments.filter(a => a.status === 'pending').length;
  $('#overviewStats').innerHTML = [
    ['کۆی پزیشکان', S.doctors.length, `${pend.length} چاوەڕوانی پەسەندکردن`],
    ['کۆی چاوپێکەوتنەکان', S.appointments.length, `${pendA} چاوپێکەوتنی نوێ`],
    ['کارمەندان', S.staff.length, `${S.staff.filter(s => s.active !== false).length} چالاک`],
    ['بەکارهێنەران', S.users.length, 'نەخۆشە تۆمارکراوەکان']
  ].map(([t, n, s]) => `<div class="stat-card"><small>${t}</small><b>${n}</b><span class="trend">${s}</span></div>`).join('');
  $('#overviewPending').innerHTML = pend.length ? pend.slice(0, 8).map(d => `<tr><td><b>${esc(d.name || d.email || d.id)}</b></td><td>${esc(d.specialty || '—')}</td><td>${money(d.fee)}</td>
    <td>${can('approve_doctors') ? btn('primary', 'approveDoctor', d.id, 'پەسەندکردن') : '—'}</td></tr>`).join('') : empty(4, 'هیچ داواکارییەکی چاوەڕوان نییە.');
}

function renderDoctors() {
  const q = $('#doctorSearch').value.trim().toLowerCase(), f = $('#doctorFilter').value;
  const list = S.doctors.filter(d => (f === 'all' || docStatus(d) === f) && [d.name, d.email, d.specialty].join(' ').toLowerCase().includes(q));
  $('#doctorsBody').innerHTML = list.length ? list.map(d => {
    const st = docStatus(d);
    return `<tr><td><b>${esc(d.name || '—')}</b></td><td dir="ltr">${esc(d.email || '—')}</td><td>${esc(d.specialty || '—')}</td><td>${money(d.fee)}</td><td>${badge(DOC, st)}</td>
    <td class="actions-cell">${st !== 'approved' && can('approve_doctors') ? btn('primary', 'approveDoctor', d.id, 'پەسەند') : ''}
    ${st === 'approved' && can('approve_doctors') ? btn('outline', 'rejectDoctor', d.id, 'ناچالاککردن') : ''}
    ${btn('outline', 'editDoctor', d.id, 'دەستکاری')}${btn('danger', 'deleteDoctor', d.id, 'سڕینەوە')}</td></tr>`;
  }).join('') : empty(6, 'پزیشک نەدۆزرایەوە.');
}

function renderAppointments() {
  const f = $('#appointmentFilter').value;
  const list = S.appointments.filter(a => f === 'all' || a.status === f).sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
  $('#appointmentsBody').innerHTML = list.length ? list.map(a => `<tr><td><b>${esc(a.patientName || a.patientId || '—')}</b></td><td>${esc(a.doctorName || a.doctorId || '—')}</td>
    <td>${esc(a.date || '—')} · ${esc(a.time || '—')}</td><td>${esc(a.reason || '—')}</td><td>${badge(APPT, a.status || 'pending')}</td>
    <td class="actions-cell">${a.status === 'pending' || !a.status ? btn('primary', 'confirmAppt', a.id, 'پەسەند') : ''}${a.status !== 'cancelled' ? btn('danger', 'cancelAppt', a.id, 'هەڵوەشاندنەوە') : ''}</td></tr>`).join('')
    : empty(6, 'هیچ چاوپێکەوتنێک نییە.');
}

const docIds = s => Array.isArray(s.doctorIds) ? s.doctorIds : [];
const docNames = s => docIds(s).map(id => (S.doctors.find(d => d.id === id) || {}).name || '؟').join('، ');
function renderStaff() {
  const q = $('#staffSearch').value.trim().toLowerCase();
  const list = S.staff.filter(s => [s.name, docNames(s), roleName(s.role)].join(' ').toLowerCase().includes(q));
  $('#staffBody').innerHTML = list.length ? list.map(s => `<tr><td><b>${esc(s.name)}</b></td><td>${esc(docNames(s)) || '—'}</td><td><span class="badge badge-info">${esc(roleName(s.role))}</span></td>
    <td>${isStaffRole(s.role) ? esc(accessLabel(s.role)) : (s.permissions || []).length + ' دەسەڵات'}</td><td>${s.active !== false ? '<span class="badge badge-ok">چالاک</span>' : '<span class="badge badge-bad">ڕاگیراو</span>'}</td>
    <td class="actions-cell">${btn('outline', 'editStaff', s.id, 'دەستکاری')}${btn('outline', 'toggleStaff', s.id, s.active !== false ? 'ڕاگرتن' : 'چالاککردن')}${btn('danger', 'deleteStaff', s.id, 'سڕینەوە')}</td></tr>`).join('')
    : empty(6, 'هیچ کارمەندێک نییە.');
}

function renderMatrix() {
  $('#matrixBody').innerHTML = PERMS.map(([k, label]) => `<tr><td><b>${label}</b></td>${Object.keys(ROLES).map(r =>
    `<td style="text-align:center"><input type="checkbox" class="matrix-check" data-role="${r}" data-perm="${k}" aria-label="${esc(ROLES[r])} — ${label}" ${S.matrix[r].includes(k) ? 'checked' : ''} ${r === 'super_admin' ? 'disabled' : ''}></td>`).join('')}</tr>`).join('');
}

function renderUsers() {
  const q = $('#userSearch').value.trim().toLowerCase();
  const list = S.users.filter(u => [u.name, u.email, u.role, u.id].join(' ').toLowerCase().includes(q));
  $('#usersBody').innerHTML = list.length ? list.map(u => `<tr><td><b>${esc(u.name || '—')}</b></td><td dir="ltr">${esc(u.email || '—')}</td>
    <td><span class="badge badge-info">${esc(u.role || 'patient')}</span></td><td>${u.role === 'admin' ? '—' : btn('danger', 'deleteUser', u.id, 'سڕینەوەی تۆمار')}</td></tr>`).join('')
    : empty(4, 'هیچ ئەنجامێک نییە.');
}

/* ---------- Actions (event delegation, no inline JS) ---------- */
const find = (list, id) => S[list].find(x => x.id === id);
const patch = (list, id, data) => Object.assign(find(list, id), data);
const remove = (list, id) => (S[list] = S[list].filter(x => x.id !== id));

const actions = {
  editRole: id => { const r = S.customRoles[id], f = $('#roleForm'); f.roleId.value = id; f.name.value = r.name; drawRoleAccess(r.access || []); $('#roleModalTitle').textContent = 'دەستکاریکردنی ڕۆڵ'; openModal('roleModal'); },
  deleteRole: async id => {
    if (S.staff.some(s => s.role === id)) return toast('کارمەند بەم ڕۆڵە هەیە، سەرەتا بیگۆڕە', true);
    if (await confirmBox('ئەم ڕۆڵە دەسڕدرێتەوە. دڵنیایت؟')) run(async () => { await db.ref('roles/' + id).remove(); delete S.customRoles[id]; drawRoleOptions(); }, 'ڕۆڵ سڕایەوە');
  },
  sNote: id => { const a = sFind(id); if (!a) return; const note = prompt('پزیشک چی وت؟ (تێبینی سەردان)', a.note || ''); if (note !== null) run(() => db.ref('appointments/' + id).update({ note: note.trim() }), 'تێبینی پاشەکەوت کرا'); },
  sConfirm: id => run(() => db.ref('appointments/' + id).update({ status: 'confirmed' }), 'چاوپێکەوتنەکە پەسەند کرا'),
  sCancel: async id => { if (await confirmBox('ئەم چاوپێکەوتنە هەڵبوەشێنرێتەوە؟')) run(() => db.ref('appointments/' + id).update({ status: 'cancelled' }), 'چاوپێکەوتنەکە هەڵوەشێنرایەوە'); },
  sDelete: async id => { if (sFind(id) && await confirmBox('ئەم چاوپێکەوتنە بۆ هەمیشە دەسڕدرێتەوە؟')) run(() => db.ref('appointments/' + id).remove(), 'چاوپێکەوتن سڕایەوە'); },
  medDel: async id => { if (await confirmBox('ئەم دەرمانە بسڕدرێتەوە؟')) run(() => db.ref('medicines/' + $('#medPatient').value + '/' + id).remove(), 'دەرمان سڕایەوە'); },
  labDel: async id => { if (await confirmBox('ئەم فەحسە بسڕدرێتەوە؟')) run(() => db.ref('labResults/' + $('#labPatient').value + '/' + id).remove(), 'فەحس سڕایەوە'); },
  approveDoctor: id => run(async () => { const d = { approved: true, status: 'approved' }; await db.ref('doctors/' + id).update(d); patch('doctors', id, d); }, 'پزیشک پەسەند کرا'),
  rejectDoctor: async id => { if (await confirmBox('ئەم پزیشکە ناچالاک بکرێت؟ لە وێبسایت نامێنێت.')) run(async () => { const d = { approved: false, status: 'rejected' }; await db.ref('doctors/' + id).update(d); patch('doctors', id, d); }, 'پزیشک ناچالاک کرا'); },
  deleteDoctor: async id => { if (await confirmBox('ئەم پزیشکە بۆ هەمیشە دەسڕدرێتەوە. دڵنیایت؟')) run(async () => { await db.ref('doctors/' + id).remove(); remove('doctors', id); }, 'پزیشک سڕایەوە'); },
  editDoctor: id => {
    const d = find('doctors', id), f = $('#doctorForm'); f.reset();
    f.docId.value = d.id; f.name.value = d.name || ''; f.email.value = d.email || ''; f.specialty.value = d.specialty || ''; f.fee.value = d.fee ?? ''; f.bio.value = d.bio || ''; showPhoto(d.photo); f.approved.checked = docStatus(d) === 'approved';
    f.querySelectorAll('[name=workDay]').forEach(c => (c.checked = Object.values(d.workDays || {}).map(Number).includes(Number(c.value))));
    $('#doctorModalTitle').textContent = 'دەستکاریکردنی پزیشک'; openModal('doctorModal');
  },
  confirmAppt: id => setAppt(id, 'confirmed', 'چاوپێکەوتنەکە پەسەند کرا'),
  cancelAppt: async id => { if (await confirmBox('ئەم چاوپێکەوتنە هەڵبوەشێنرێتەوە؟')) setAppt(id, 'cancelled', 'چاوپێکەوتنەکە هەڵوەشێنرایەوە'); },
  editStaff: id => {
    drawRoleOptions(); const s = find('staff', id), f = $('#staffForm');
    f.staffId.value = s.id; f.name.value = s.name || ''; f.password.value = s.password || ''; f.role.value = s.role; f.active.value = String(s.active !== false);
    drawDoctorSelects(docIds(s)); drawPerms(s.permissions || []); toggleRoleBoxes(); $('#staffModalTitle').textContent = 'دەستکاریکردنی کارمەند'; openModal('staffModal');
  },
  toggleStaff: id => { const s = find('staff', id), active = s.active === false; run(async () => { await db.ref('staff/' + id).update({ active }); patch('staff', id, { active }); }, active ? 'کارمەند چالاک کرا' : 'کارمەند ڕاگیرا'); },
  deleteStaff: async id => { if (await confirmBox('ئەم کارمەندە دەسڕدرێتەوە. دڵنیایت؟')) run(async () => { await db.ref('staff/' + id).remove(); remove('staff', id); }, 'کارمەند سڕایەوە'); },
  deleteUser: async id => { if (await confirmBox('تەنها تۆماری داتابەیس دەسڕدرێتەوە، نەک هەژماری چوونەژوورەوە. بەردەوام بیت؟')) run(async () => { await db.ref('users/' + id).remove(); remove('users', id); }, 'تۆماری بەکارهێنەر سڕایەوە'); }
};
const setAppt = (id, status, msg) => run(async () => { await db.ref('appointments/' + id).update({ status }); patch('appointments', id, { status }); }, msg);
document.addEventListener('click', e => { const b = e.target.closest('[data-action]'); if (b && actions[b.dataset.action]) actions[b.dataset.action](b.dataset.id); });

/* ---------- Staff mode (secretary / pharmacy / lab) ---------- */
const fmtDate = v => v ? new Date(v).toLocaleString('en-GB', { hour12: false, dateStyle: 'short', timeStyle: 'short' }) : '';
const docName = id => (S.doctors.find(d => d.id === id) || {}).name || id;
const patOpt = p => `<option value="${esc(p.id)}">${esc(p.name || p.email || p.id)}${p.phone ? ' · ' + esc(p.phone) : ''}</option>`;
const fillPatients = (sel, q = '') => { const keep = $(sel).value; $(sel).innerHTML = S.patients.filter(p => [p.name, p.phone, p.email].join(' ').toLowerCase().includes(q.toLowerCase())).map(patOpt).join(''); if (keep) $(sel).value = keep; };
S.patients = []; S.staffMe = null; S.sAppts = {}; S.chats = {}; S.chat = null;

async function startStaff(me) {
  S.staffMe = me; S.perms = staffRoles()[me.role].access;
  const [d, u] = await Promise.all([db.ref('doctors').get(), db.ref('users').get()]);
  const ids = docIds(me);
  S.doctors = rows(d).filter(x => !needsDoctor(me.role) || ids.includes(x.id));
  S.patients = rows(u).filter(x => (x.role || 'patient') === 'patient');
  $('#adminEmail').textContent = me.name; $('#adminEmail').dir = 'auto'; $('#meRole').textContent = roleName(me.role) + (needsDoctor(me.role) && S.doctors.length ? ' · ' + S.doctors.map(x => x.name).join('، ') : '');
  $('#refreshBtn').classList.add('hidden');
  $('#loginView').classList.add('hidden'); $('#appView').classList.remove('hidden');
  ['#sApptPatient', '#newChatPatient', '#medPatient', '#labPatient'].forEach(s => fillPatients(s));
  $('#sApptDoctor').innerHTML = S.doctors.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');
  if (needsDoctor(me.role)) ids.forEach(did => {
    const r = db.ref('appointments').orderByChild('doctorId').equalTo(did), cb = r.on('value', s => { S.sAppts[did] = rows(s); renderSAppts(); });
    const c = db.ref('chats/' + did), cb2 = c.on('value', s => { S.chats[did] = s.val() || {}; renderChatList(); });
    offs.push(() => r.off('value', cb), () => c.off('value', cb2));
  });
  applyAccess(); loadMeds(); loadLabs(); renderRegList();
}

/* secretary: appointments */
function renderSAppts() {
  const list = Object.values(S.sAppts).flat().sort((a, b) => ((b.date || '') + (b.time || '')).localeCompare((a.date || '') + (a.time || '')));
  $('#sApptBody').innerHTML = list.length ? list.map(a => `<tr><td><b>${esc(a.patientName || a.patientId || '—')}</b></td><td>${esc(a.doctorName || docName(a.doctorId))}</td><td>${esc(a.date || '—')} · ${esc(a.time || '—')}</td><td>${esc(a.reason || '—')}</td><td>${badge(APPT, a.status || 'pending')}</td>
    <td class="actions-cell">${a.status !== 'confirmed' ? btn('primary', 'sConfirm', a.id, 'پەسەند') : ''}${a.status !== 'cancelled' ? btn('outline', 'sCancel', a.id, 'هەڵوەشاندنەوە') : ''}${btn('outline', 'sNote', a.id, 'تێبینی') + btn('danger', 'sDelete', a.id, 'سڕینەوە')}</td></tr>`).join('') : empty(6, 'هیچ چاوپێکەوتنێک نییە.');
}
const sFind = id => Object.values(S.sAppts).flat().find(a => a.id === id);
$('#addSApptBtn').onclick = () => { $('#sApptForm').reset(); openModal('sApptModal'); };
$('#sApptForm').onsubmit = async e => {
  e.preventDefault(); const f = e.target, p = S.patients.find(x => x.id === f.patient.value), did = f.doctor.value;
  if (!docIds(S.staffMe).includes(did)) return toast('ئەم پزیشکە بۆ تۆ نییە', true);
  const slot = Number(f.slot.value), date = f.date.value;
  if (await run(async () => {
    const ref = db.ref(`appointments/${did}_${date}_${slot}`), old = (await ref.get()).val();
    if (old && old.status === 'cancelled') await db.ref('appointments').push(old);
    const data = { patientId: p.id, patientName: p.name || p.email || '', doctorId: did, doctorName: docName(did), date, slot, time: 'ژمارە ' + slot, reason: f.reason.value.trim(), status: 'confirmed', createdBy: S.staffMe.id, createdAt: ts() };
    const r = await ref.transaction(cur => (!cur || cur.status === 'cancelled') ? data : undefined, undefined, false);
    if (!r.committed) throw new Error('ئەم ژمارەیە گیراوە');
  }, 'چاوپێکەوتن زیاد کرا')) closeModal('sApptModal');
};

/* secretary: chat — chats/<doctorId>/<patientId>/{patientName,lastText,lastAt,messages} */
function renderChatList() {
  const items = Object.entries(S.chats).flatMap(([did, byP]) => Object.entries(byP).map(([pid, c]) => ({ did, pid, ...c }))).sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0));
  $('#chatList').innerHTML = items.length ? items.map(c => `<button class="chat-item ${S.chat && S.chat.did === c.did && S.chat.pid === c.pid ? 'active' : ''}" data-did="${esc(c.did)}" data-pid="${esc(c.pid)}"><b>${esc(c.patientName || c.pid)}</b>${S.doctors.length > 1 ? ` <small>${esc(docName(c.did))}</small>` : ''}<small>${esc(c.lastText || '')}</small></button>`).join('') : '<p class="muted">هیچ چاتێک نییە.</p>';
}
$('#chatList').onclick = e => { const b = e.target.closest('.chat-item'); if (b) openChat(b.dataset.did, b.dataset.pid); };
$('#newChatBtn').onclick = () => { const p = S.patients.find(x => x.id === $('#newChatPatient').value); if (p) openChat(docIds(S.staffMe)[0], p.id, p.name || p.email || ''); };
let chatRef, chatCb;
function openChat(did, pid, pname) {
  if (!docIds(S.staffMe).includes(did)) return;
  if (chatRef) chatRef.off('child_added', chatCb);
  S.chat = { did, pid, pname: pname || S.chats[did]?.[pid]?.patientName || pid };
  $('#msgs').innerHTML = ''; $('#sendForm').classList.remove('hidden'); renderChatList();
  chatRef = db.ref(`chats/${did}/${pid}/messages`).limitToLast(100);
  chatCb = chatRef.on('child_added', s => { const m = s.val(), box = $('#msgs'); box.insertAdjacentHTML('beforeend', `<div class="msg ${m.from === 'secretary' ? 'me' : ''}">${esc(m.text)}<small>${esc(fmtDate(m.at))}</small></div>`); box.scrollTop = box.scrollHeight; });
}
$('#sendForm').onsubmit = async e => {
  e.preventDefault(); const i = $('#msgInput'), text = i.value.trim(); if (!text || !S.chat) return; i.value = '';
  const { did, pid, pname } = S.chat, base = db.ref(`chats/${did}/${pid}`);
  try { await base.child('messages').push({ from: 'secretary', text, at: ts(), by: S.staffMe.id }); await base.update({ patientName: pname, patientId: pid, doctorId: did, lastText: text, lastAt: ts() }); }
  catch (err) { toast('نەتوانرا بنێردرێت: ' + err.message, true); }
};

/* reception: create patient accounts (users/<id> role=patient, name + phone) */
const normPhone = v => String(v ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[^\d+]/g, '');
function renderRegList() {
  const q = $('#regSearch').value.trim().toLowerCase();
  const l = S.patients.filter(p => [p.name, p.phone].join(' ').toLowerCase().includes(q)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 100);
  $('#regBody').innerHTML = l.length ? l.map(p => `<tr><td><b>${esc(p.name || '—')}</b></td><td dir="ltr">${esc(p.phone || '—')}</td><td>${esc(fmtDate(p.createdAt))}</td></tr>`).join('') : empty(3, 'هیچ نەخۆشێک نییە.');
}
$('#regSearch').oninput = renderRegList;
$('#regForm').onsubmit = async e => {
  e.preventDefault(); const f = e.target, name = f.name.value.trim(), phone = normPhone(f.phone.value);
  if (phone.length < 7) return toast('ژمارەی تەلەفۆن دروست نییە', true);
  if (S.patients.some(p => normPhone(p.phone) === phone)) return toast('ئەم ژمارەیە پێشتر تۆمار کراوە', true);
  const r = db.ref('users').push(), p = { name, phone, role: 'patient', createdBy: S.staffMe.id };
  if (await run(async () => { await r.set({ ...p, createdAt: ts() }); S.patients.unshift({ id: r.key, ...p, createdAt: Date.now() }); ['#sApptPatient', '#newChatPatient', '#medPatient', '#labPatient'].forEach(s => fillPatients(s)); renderRegList(); }, 'نەخۆش تۆمار کرا')) f.reset();
};

/* pharmacy: medicines/<patientId>/<id> */
let medRef, medCb;
function loadMeds() {
  if (medRef) medRef.off('value', medCb); const pid = $('#medPatient').value;
  if (!pid) { $('#medBody').innerHTML = empty(5, 'نەخۆش هەڵبژێرە.'); return; }
  medRef = db.ref('medicines/' + pid);
  medCb = medRef.on('value', s => { const l = rows(s).sort((a, b) => (b.at || 0) - (a.at || 0));
    $('#medBody').innerHTML = l.length ? l.map(m => `<tr><td><b>${esc(m.name)}</b></td><td>${esc(m.usage)}</td><td>${esc(fmtDate(m.at))}</td><td>${esc(m.by || '—')}</td><td>${btn('danger', 'medDel', m.id, 'سڕینەوە')}</td></tr>`).join('') : empty(5, 'هیچ دەرمانێک نییە.'); });
}
$('#medSearch').oninput = e => { fillPatients('#medPatient', e.target.value); loadMeds(); };
$('#medPatient').onchange = loadMeds;
$('#medForm').onsubmit = async e => {
  e.preventDefault(); const f = e.target, pid = $('#medPatient').value; if (!pid) return toast('نەخۆش هەڵبژێرە', true);
  if (await run(() => db.ref('medicines/' + pid).push({ name: f.name.value.trim(), usage: f.usage.value.trim(), by: S.staffMe.name, at: ts() }), 'دەرمان زیاد کرا')) f.reset();
};

/* lab: labResults/<patientId>/<id> — image stored in the database as text (compressed JPEG) */
let labRef, labCb;
const imgToData = file => new Promise((res, rej) => {
  const r = new FileReader(); r.onerror = rej;
  r.onload = () => { const img = new Image(); img.onerror = rej; img.onload = () => { const k = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .75)); }; img.src = r.result; };
  r.readAsDataURL(file);
});
function loadLabs() {
  if (labRef) labRef.off('value', labCb); const pid = $('#labPatient').value;
  if (!pid) { $('#labGrid').innerHTML = '<p class="muted">نەخۆش هەڵبژێرە.</p>'; return; }
  labRef = db.ref('labResults/' + pid);
  labCb = labRef.on('value', s => { const l = rows(s).sort((a, b) => (b.at || 0) - (a.at || 0));
    $('#labGrid').innerHTML = l.length ? l.map(x => `<div class="lab-card"><img class="lab-img" src="${esc(x.image)}" alt="${esc(x.title)}"><b>${esc(x.title)}</b><small>${esc(fmtDate(x.at))} · ${esc(x.by || '')}</small>${btn('danger', 'labDel', x.id, 'سڕینەوە')}</div>`).join('') : '<p class="muted">هیچ فەحسێک نییە.</p>'; });
}
$('#labSearch').oninput = e => { fillPatients('#labPatient', e.target.value); loadLabs(); };
$('#labPatient').onchange = loadLabs;
$('#labForm').onsubmit = async e => {
  e.preventDefault(); const f = e.target, pid = $('#labPatient').value; if (!pid) return toast('نەخۆش هەڵبژێرە', true);
  const b = $('#labSubmit'); b.disabled = true;
  try { const image = await imgToData(f.file.files[0]); if (await run(() => db.ref('labResults/' + pid).push({ title: f.title.value.trim(), image, by: S.staffMe.name, at: ts() }), 'فەحس ئەپلۆد کرا')) f.reset(); }
  catch { toast('وێنەکە نەخوێنرایەوە', true); }
  b.disabled = false;
};
document.addEventListener('click', e => { const i = e.target.closest('.lab-img'); if (i) { $('#imgBig').src = i.src; openModal('imgModal'); } });

/* ---------- Custom roles ---------- */
function renderRoles() {
  const l = Object.entries(S.customRoles);
  $('#roleBody').innerHTML = l.length ? l.map(([id, r]) => `<tr><td><b>${esc(r.name)}</b></td><td>${esc(accessLabel(id)) || '—'}</td><td class="actions-cell">${btn('outline', 'editRole', id, 'دەستکاری')}${btn('danger', 'deleteRole', id, 'سڕینەوە')}</td></tr>`).join('') : empty(3, 'هیچ ڕۆڵێکی تایبەت دروست نەکراوە.');
}
const drawRoleAccess = sel => ($('#roleAccess').innerHTML = SECTIONS.map(([k, l]) => `<label class="perm-check"><input type="checkbox" name="access" value="${k}" ${sel.includes(k) ? 'checked' : ''}><span>${l}</span></label>`).join(''));
$('#addRoleBtn').onclick = () => { $('#roleForm').reset(); $('#roleForm').roleId.value = ''; drawRoleAccess([]); $('#roleModalTitle').textContent = 'دروستکردنی ڕۆڵی نوێ'; openModal('roleModal'); };
$('#roleForm').onsubmit = async e => {
  e.preventDefault(); const f = e.target, id = f.roleId.value, access = $$('input[name="access"]:checked', f).map(c => c.value), name = f.name.value.trim();
  if (!access.length) return toast('لانیکەم یەک بەش هەڵبژێرە', true);
  if (Object.values(staffRoles()).some((r, i) => r.name === name && Object.keys(staffRoles())[i] !== id)) return toast('ئەم ناوە پێشتر هەیە', true);
  if (await run(async () => { const key = id || db.ref('roles').push().key; await db.ref('roles/' + key).update({ name, access, ...(id ? {} : { createdAt: ts() }) }); S.customRoles[key] = { id: key, name, access }; drawRoleOptions(); }, 'ڕۆڵ پاشەکەوت کرا')) closeModal('roleModal');
};

/* ---------- Forms ---------- */
let doctorPhoto = '';
{ const label = document.createElement('label'); label.innerHTML = 'وێنەی پزیشک<input type="file" name="photoFile" accept="image/*"><img id="photoPreview" alt="" style="display:none;width:110px;height:110px;object-fit:cover;border-radius:50%;margin-top:8px">';
  const bio = $('#doctorForm').bio; (bio.closest('label') || bio).before(label);
  $('#doctorForm').photoFile.onchange = async e => { const file = e.target.files[0]; if (!file) return;
    const img = await createImageBitmap(file), k = Math.min(1, 320 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
    cv.width = img.width * k; cv.height = img.height * k; cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    doctorPhoto = cv.toDataURL('image/jpeg', 0.8); showPhoto(doctorPhoto); };
  $('#doctorForm').addEventListener('reset', () => { doctorPhoto = ''; showPhoto(''); }); }
function showPhoto(src) { const img = $('#photoPreview'); img.src = src || ''; img.style.display = src ? 'block' : 'none'; }
const WEEK = [[6, 'شەممە'], [0, 'یەکشەممە'], [1, 'دووشەممە'], [2, 'سێشەممە'], [3, 'چوارشەممە'], [4, 'پێنجشەممە'], [5, 'هەینی']];
{ const bio = $('#doctorForm').bio, box = document.createElement('fieldset');
  box.innerHTML = '<legend>ڕۆژەکانی دەوام</legend>' + WEEK.map(([v, n]) => `<span style="display:inline-block;margin:4px 8px"><input type="checkbox" name="workDay" value="${v}"> ${n}</span>`).join('');
  (bio.closest('label') || bio).after(box); }
{ const f = $('#sApptForm'), label = document.createElement('label');
  label.innerHTML = 'ژمارەی چاوپێکەوتن (١ - ٤٠)<input name="slot" type="number" min="1" max="40" required>';
  const t = f.time.closest('label') || f.time; t.before(label); t.style.display = 'none'; f.time.required = false; }
$('#addDoctorBtn').onclick = () => { $('#doctorForm').reset(); $('#doctorForm').docId.value = ''; $('#doctorModalTitle').textContent = 'زیادکردنی پزیشکی نوێ'; openModal('doctorModal'); };
$('#doctorForm').onsubmit = async e => {
  e.preventDefault(); const f = e.target, id = f.docId.value, approved = f.approved.checked;
  const data = { name: f.name.value.trim(), email: f.email.value.trim(), specialty: f.specialty.value.trim(), fee: Number(f.fee.value), bio: f.bio.value.trim(), approved, status: approved ? 'approved' : 'pending', ...(doctorPhoto ? { photo: doctorPhoto } : {}), workDays: [...f.querySelectorAll('[name=workDay]:checked')].map(c => Number(c.value)) };
  if (await run(async () => {
    if (id) { await db.ref('doctors/' + id).update(data); patch('doctors', id, data); }
    else { const r = db.ref('doctors').push(); await r.set({ ...data, createdAt: ts() }); S.doctors.unshift({ id: r.key, ...data }); }
  }, 'زانیاری پزیشک پاشەکەوت کرا')) closeModal('doctorModal');
};

const drawRoleOptions = () => { const keep = $('#staffRole').value; $('#staffRole').innerHTML = [...Object.entries(ROLES).map(([k, v]) => [k, v]), ...Object.entries(staffRoles()).map(([k, r]) => [k, r.name])].map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join(''); if (keep) $('#staffRole').value = keep; };
drawRoleOptions();
const drawPerms = sel => ($('#staffPerms').innerHTML = PERMS.map(([k, l]) => `<label class="perm-check"><input type="checkbox" name="perms" value="${k}" ${sel.includes(k) ? 'checked' : ''}><span>${l}</span></label>`).join(''));
const drawDoctorSelects = (sel = []) => {
  const opts = S.doctors.map(d => `<option value="${esc(d.id)}">${esc(d.name || d.email || d.id)}</option>`).join('');
  $('#doctor1').innerHTML = '<option value="">— هەڵبژێرە —</option>' + opts; $('#doctor2').innerHTML = '<option value="">— هیچ —</option>' + opts;
  $('#doctor1').value = sel[0] || ''; $('#doctor2').value = sel[1] || '';
};
const toggleRoleBoxes = () => { const v = $('#staffRole').value, sec = needsDoctor(v); $('#secretaryBox').classList.toggle('hidden', !sec); $('#permsBox').classList.toggle('hidden', isStaffRole(v)); $('#doctor1').required = sec; };
$('#staffRole').onchange = e => { drawPerms(S.matrix[e.target.value] || []); toggleRoleBoxes(); };
$('#addStaffBtn').onclick = () => { drawRoleOptions(); $('#staffForm').reset(); $('#staffForm').staffId.value = ''; $('#staffRole').value = 'receptionist'; drawDoctorSelects(); drawPerms(S.matrix.receptionist); toggleRoleBoxes(); $('#staffModalTitle').textContent = 'زیادکردنی کارمەند'; openModal('staffModal'); };
$('#staffForm').onsubmit = async e => {
  e.preventDefault(); const f = e.target, id = f.staffId.value;
  const sec = needsDoctor(f.role.value), simple = isStaffRole(f.role.value);
  const data = { name: f.name.value.trim(), password: f.password.value, role: f.role.value, active: f.active.value === 'true',
    permissions: simple ? [] : $$('input[name="perms"]:checked', f).map(c => c.value), doctorIds: sec ? [f.doctor1.value, f.doctor2.value].filter((v, i, a) => v && a.indexOf(v) === i) : [] };
  if (sec && !data.doctorIds.length) return toast('پزیشکێک بۆ سکرتێرەکە هەڵبژێرە', true);
  if (S.staff.some(s => s.id !== id && s.name === data.name && s.password === data.password)) return toast('ئەم ناو و وشەی نهێنییە پێشتر هەیە', true);
  if (await run(async () => {
    if (id) { await db.ref('staff/' + id).update(data); patch('staff', id, data); }
    else { const r = db.ref('staff').push(); await r.set({ ...data, createdAt: ts() }); S.staff.unshift({ id: r.key, ...data }); }
  }, 'زانیاری کارمەند پاشەکەوت کرا')) closeModal('staffModal');
};

$('#matrixBody').addEventListener('change', e => {
  const c = e.target.closest('.matrix-check'); if (!c) return; const { role, perm } = c.dataset, set = new Set(S.matrix[role]);
  c.checked ? set.add(perm) : set.delete(perm); S.matrix[role] = [...set];
});
$('#saveMatrixBtn').onclick = () => run(() => db.ref('settings/roles').set({ matrix: S.matrix, updatedAt: ts() }), 'خشتەی دەسەڵاتەکان پاشەکەوت کرا');
$('#settingsForm').onsubmit = e => {
  e.preventDefault(); const f = e.target;
  run(() => db.ref('settings/platform').update({ siteName: f.siteName.value.trim(), contactEmail: f.contactEmail.value.trim(), contactPhone: f.contactPhone.value.trim(), updatedAt: ts() }), 'ڕێکخستنەکان پاشەکەوت کران');
};

$('#doctorSearch').oninput = $('#doctorFilter').onchange = renderDoctors;
$('#appointmentFilter').onchange = renderAppointments;
$('#staffSearch').oninput = renderStaff;
$('#userSearch').oninput = renderUsers;
$('#refreshBtn').onclick = async () => { if (S.staffMe) return; await loadAll(); toast('داتاکان نوێکرانەوە'); };

const fo = document.querySelector('footer'); if (fo) fo.textContent = 'Nexoshxana Admin · v5';

/* ---------- Reception chat: chats/reception/<patientId> ---------- */
function startDeskChat() {
  if ($('#deskBtn')) return;
  document.body.insertAdjacentHTML('beforeend', '<button id="deskBtn" style="position:fixed;bottom:20px;left:20px;z-index:90;padding:12px 18px;border:0;border-radius:30px;background:#69e0c0;color:#062434;font-weight:700;cursor:pointer">💬 چاتی پرسگە</button><div id="deskBox" style="display:none;position:fixed;bottom:75px;left:20px;z-index:90;width:min(340px,90vw);max-height:70vh;overflow:auto;background:#0d2a3c;color:#fff;border-radius:16px;padding:12px;box-shadow:0 10px 40px #0008"><select id="deskWho" style="width:100%;padding:9px"></select><div id="deskMsgs" style="height:260px;overflow:auto;margin:8px 0"></div><form id="deskForm" style="display:flex;gap:6px"><input id="deskInput" maxlength="1000" autocomplete="off" style="flex:1;min-width:0;padding:9px"><button>ناردن</button></form></div>');
  let all = {}, pid = '';
  const draw = () => { const box = $('#deskMsgs'); box.innerHTML = Object.values(all[pid]?.messages || {}).map(m => `<p style="margin:6px 0;text-align:${m.from === 'patient' ? 'start' : 'end'}">${esc(m.text)}</p>`).join(''); box.scrollTop = box.scrollHeight; };
  db.ref('chats/reception').on('value', s => { all = s.val() || {};
    const ids = Object.keys(all).sort((a, b) => (all[b].lastAt || 0) - (all[a].lastAt || 0));
    if (!all[pid]) pid = ids[0] || '';
    $('#deskWho').innerHTML = ids.map(i => `<option value="${esc(i)}">${esc(all[i].patientName || i)}</option>`).join(''); $('#deskWho').value = pid; draw(); });
  $('#deskBtn').onclick = () => { const b = $('#deskBox'); b.style.display = b.style.display === 'none' ? 'block' : 'none'; draw(); };
  $('#deskWho').onchange = e => { pid = e.target.value; draw(); };
  $('#deskForm').onsubmit = async e => { e.preventDefault(); const text = $('#deskInput').value.trim(); if (!text || !pid) return; $('#deskInput').value = '';
    const base = db.ref('chats/reception/' + pid);
    await base.child('messages').push({ from: 'reception', text, at: ts() }); await base.update({ lastText: text, lastAt: ts() }); };
}
