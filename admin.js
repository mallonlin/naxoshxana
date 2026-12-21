'use strict';
/* Nexoshxana Admin — Firebase (auth + Firestore). Real enforcement happens in Firestore rules; this UI only mirrors it. */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const PERMS = [
  ['view_dashboard', 'بینینی داشبۆرد'], ['manage_doctors', 'بەڕێوەبردنی پزیشکان'], ['approve_doctors', 'پەسەندکردنی پزیشک'],
  ['manage_appointments', 'بەڕێوەبردنی نۆرەکان'], ['manage_staff', 'بەڕێوەبردنی کارمەندان'],
  ['manage_users', 'بەڕێوەبردنی بەکارهێنەران'], ['edit_settings', 'دەستکاری ڕێکخستنەکان']
];
const ROLES = { super_admin: 'بەڕێوەبەری گشتی', manager: 'بەڕێوەبەر', receptionist: 'پێشوازی', support: 'پاڵپشتی' };
const DEFAULT_MATRIX = {
  super_admin: PERMS.map(p => p[0]),
  manager: ['view_dashboard', 'manage_doctors', 'approve_doctors', 'manage_appointments', 'manage_users'],
  receptionist: ['view_dashboard', 'manage_appointments'],
  support: ['view_dashboard', 'manage_users']
};
const TABS = {
  overview: ['داشبۆردی گشتی', 'بەڕێوەبردنی تەواوی پلاتفۆرمی Nexoshxana', 'view_dashboard'],
  doctors: ['پزیشکان', 'زیادکردن، دەستکاری و پەسەندکردنی پزیشکان', 'manage_doctors'],
  appointments: ['نۆرەکان', 'بەدواداچوون و پەسەندکردنی نۆرەی نەخۆشەکان', 'manage_appointments'],
  staff: ['کارمەندان و دەسەڵاتەکان', 'دیاریکردنی ڕۆڵ و دەسەڵاتی کارمەندان', 'manage_staff'],
  users: ['بەکارهێنەران', 'لیستی نەخۆش و بەکارهێنەرە تۆمارکراوەکان', 'manage_users'],
  settings: ['ڕێکخستنەکان', 'زانیاری سەرەکی پلاتفۆرم', 'edit_settings']
};
const APPT = { pending: ['چاوەڕوان', 'warn'], confirmed: ['پشتڕاستکراو', 'ok'], cancelled: ['هەڵوەشاوە', 'bad'] };
const DOC = { pending: ['چاوەڕوان', 'warn'], approved: ['پەسەندکراو', 'ok'], rejected: ['ناچالاک', 'bad'] };

const S = { doctors: [], appointments: [], users: [], staff: [], matrix: structuredClone(DEFAULT_MATRIX), perms: null };
const can = k => !S.perms || S.perms.includes(k);
const docStatus = d => d.status || (d.approved ? 'approved' : 'pending');
const money = v => Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v).toLocaleString() : '—';
const badge = (map, k) => { const [t, c] = map[k] || [k || '—', 'info']; return `<span class="badge badge-${c}">${esc(t)}</span>`; };
const ts = () => firebase.firestore.FieldValue.serverTimestamp();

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

/* ---------- Auth ---------- */
$('#loginForm').onsubmit = async e => {
  e.preventDefault(); const f = new FormData(e.target), btn = $('#loginBtn'); $('#loginError').textContent = ''; btn.disabled = true;
  try { await auth.signInWithEmailAndPassword(f.get('email').trim(), f.get('password')); }
  catch { $('#loginError').textContent = 'چوونەژوورەوە سەرکەوتوو نەبوو. ئیمەیڵ و وشەی نهێنی بپشکنە.'; }
  btn.disabled = false;
};
$('#logoutBtn').onclick = () => auth.signOut();
const deny = async msg => { await auth.signOut(); $('#loginError').textContent = msg; };

auth.onAuthStateChanged(async user => {
  if (!user) { $('#loginView').classList.remove('hidden'); $('#appView').classList.add('hidden'); return; }
  try {
    const [profile, token] = await Promise.all([db.collection('users').doc(user.uid).get(), user.getIdTokenResult()]);
    if (!(profile.exists && profile.data().role === 'admin' && token.claims.admin === true)) return deny('ئەم هەژمارە دەسەڵاتی ئەدمینی نییە.');
    $('#adminEmail').textContent = user.email || 'Admin';
    $('#loginView').classList.add('hidden'); $('#appView').classList.remove('hidden');
    await loadAll();
    const me = S.staff.find(s => (s.email || '').toLowerCase() === (user.email || '').toLowerCase());
    if (me && me.active === false) return deny('ئەم هەژمارە ڕاگیراوە.');
    S.perms = me && me.role !== 'super_admin' ? me.permissions || [] : null;
    applyAccess();
  } catch { deny('دەستڕاگەیشتن ڕەتکرایەوە. دڵنیابە لە ڕێکخستنی دەسەڵاتی ئەدمین.'); }
});

/* ---------- Data ---------- */
const rows = snap => snap.docs.map(x => ({ id: x.id, ...x.data() }));
const safe = (p, fallback) => p.catch(() => fallback);

async function loadAll() {
  ['doctorsBody', 'appointmentsBody', 'usersBody', 'staffBody', 'overviewPending'].forEach(id => ($('#' + id).innerHTML = '<tr class="loading"><td colspan="6">بارکردن...</td></tr>'));
  try {
    const [u, d, a] = await Promise.all([db.collection('users').get(), db.collection('doctors').get(), db.collection('appointments').get()]);
    S.users = rows(u); S.doctors = rows(d); S.appointments = rows(a);
  } catch (e) { toast('هەڵە لە خوێندنەوەی داتا: ' + e.message, true); }
  const [st, roles, plat] = await Promise.all([
    safe(db.collection('staff').get(), null), safe(db.doc('settings/roles').get(), null), safe(db.doc('settings/platform').get(), null)
  ]);
  S.staff = st ? rows(st) : [];
  if (roles?.exists && roles.data().matrix) S.matrix = { ...structuredClone(DEFAULT_MATRIX), ...roles.data().matrix, super_admin: DEFAULT_MATRIX.super_admin };
  const f = $('#settingsForm'), p = plat?.exists ? plat.data() : {};
  f.siteName.value = p.siteName || ''; f.contactEmail.value = p.contactEmail || ''; f.contactPhone.value = p.contactPhone || '';
  renderAll();
}
function renderAll() { renderOverview(); renderDoctors(); renderAppointments(); renderStaff(); renderMatrix(); renderUsers(); }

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
    ['کۆی نۆرەکان', S.appointments.length, `${pendA} نۆرەی نوێ`],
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
  const list = S.appointments.filter(a => f === 'all' || a.status === f).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
  $('#appointmentsBody').innerHTML = list.length ? list.map(a => `<tr><td><b>${esc(a.patientName || a.patientId || '—')}</b></td><td>${esc(a.doctorName || a.doctorId || '—')}</td>
    <td>${esc(a.date || '—')} · ${esc(a.time || '—')}</td><td>${esc(a.reason || '—')}</td><td>${badge(APPT, a.status || 'pending')}</td>
    <td class="actions-cell">${a.status === 'pending' || !a.status ? btn('primary', 'confirmAppt', a.id, 'پەسەند') : ''}${a.status !== 'cancelled' ? btn('danger', 'cancelAppt', a.id, 'هەڵوەشاندنەوە') : ''}</td></tr>`).join('')
    : empty(6, 'هیچ نۆرەیەک نییە.');
}

function renderStaff() {
  const q = $('#staffSearch').value.trim().toLowerCase();
  const list = S.staff.filter(s => [s.name, s.email, s.role].join(' ').toLowerCase().includes(q));
  $('#staffBody').innerHTML = list.length ? list.map(s => `<tr><td><b>${esc(s.name)}</b></td><td dir="ltr">${esc(s.email)}</td><td><span class="badge badge-info">${esc(ROLES[s.role] || s.role)}</span></td>
    <td>${(s.permissions || []).length} دەسەڵات</td><td>${s.active !== false ? '<span class="badge badge-ok">چالاک</span>' : '<span class="badge badge-bad">ڕاگیراو</span>'}</td>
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
  approveDoctor: id => run(async () => { const d = { approved: true, status: 'approved' }; await db.collection('doctors').doc(id).update(d); patch('doctors', id, d); }, 'پزیشک پەسەند کرا'),
  rejectDoctor: async id => { if (await confirmBox('ئەم پزیشکە ناچالاک بکرێت؟ لە وێبسایت نامێنێت.')) run(async () => { const d = { approved: false, status: 'rejected' }; await db.collection('doctors').doc(id).update(d); patch('doctors', id, d); }, 'پزیشک ناچالاک کرا'); },
  deleteDoctor: async id => { if (await confirmBox('ئەم پزیشکە بۆ هەمیشە دەسڕدرێتەوە. دڵنیایت؟')) run(async () => { await db.collection('doctors').doc(id).delete(); remove('doctors', id); }, 'پزیشک سڕایەوە'); },
  editDoctor: id => {
    const d = find('doctors', id), f = $('#doctorForm'); f.reset();
    f.docId.value = d.id; f.name.value = d.name || ''; f.email.value = d.email || ''; f.specialty.value = d.specialty || ''; f.fee.value = d.fee ?? ''; f.bio.value = d.bio || ''; f.approved.checked = docStatus(d) === 'approved';
    $('#doctorModalTitle').textContent = 'دەستکاریکردنی پزیشک'; openModal('doctorModal');
  },
  confirmAppt: id => setAppt(id, 'confirmed', 'نۆرەکە پەسەند کرا'),
  cancelAppt: async id => { if (await confirmBox('ئەم نۆرەیە هەڵبوەشێنرێتەوە؟')) setAppt(id, 'cancelled', 'نۆرەکە هەڵوەشێنرایەوە'); },
  editStaff: id => {
    const s = find('staff', id), f = $('#staffForm');
    f.staffId.value = s.id; f.name.value = s.name || ''; f.email.value = s.email || ''; f.role.value = s.role; f.active.value = String(s.active !== false);
    drawPerms(s.permissions || []); $('#staffModalTitle').textContent = 'دەستکاریکردنی کارمەند'; openModal('staffModal');
  },
  toggleStaff: id => { const s = find('staff', id), active = s.active === false; run(async () => { await db.collection('staff').doc(id).update({ active }); patch('staff', id, { active }); }, active ? 'کارمەند چالاک کرا' : 'کارمەند ڕاگیرا'); },
  deleteStaff: async id => { if (await confirmBox('ئەم کارمەندە دەسڕدرێتەوە. دڵنیایت؟')) run(async () => { await db.collection('staff').doc(id).delete(); remove('staff', id); }, 'کارمەند سڕایەوە'); },
  deleteUser: async id => { if (await confirmBox('تەنها تۆماری Firestore دەسڕدرێتەوە، نەک هەژماری چوونەژوورەوە. بەردەوام بیت؟')) run(async () => { await db.collection('users').doc(id).delete(); remove('users', id); }, 'تۆماری بەکارهێنەر سڕایەوە'); }
};
const setAppt = (id, status, msg) => run(async () => { await db.collection('appointments').doc(id).update({ status }); patch('appointments', id, { status }); }, msg);
document.addEventListener('click', e => { const b = e.target.closest('[data-action]'); if (b && actions[b.dataset.action]) actions[b.dataset.action](b.dataset.id); });

/* ---------- Forms ---------- */
$('#addDoctorBtn').onclick = () => { $('#doctorForm').reset(); $('#doctorForm').docId.value = ''; $('#doctorModalTitle').textContent = 'زیادکردنی پزیشکی نوێ'; openModal('doctorModal'); };
$('#doctorForm').onsubmit = async e => {
  e.preventDefault(); const f = e.target, id = f.docId.value, approved = f.approved.checked;
  const data = { name: f.name.value.trim(), email: f.email.value.trim(), specialty: f.specialty.value.trim(), fee: Number(f.fee.value), bio: f.bio.value.trim(), approved, status: approved ? 'approved' : 'pending' };
  if (await run(async () => {
    if (id) { await db.collection('doctors').doc(id).update(data); patch('doctors', id, data); }
    else { const ref = await db.collection('doctors').add({ ...data, createdAt: ts() }); S.doctors.unshift({ id: ref.id, ...data }); }
  }, 'زانیاری پزیشک پاشەکەوت کرا')) closeModal('doctorModal');
};

$('#staffRole').innerHTML = Object.entries(ROLES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
const drawPerms = sel => ($('#staffPerms').innerHTML = PERMS.map(([k, l]) => `<label class="perm-check"><input type="checkbox" name="perms" value="${k}" ${sel.includes(k) ? 'checked' : ''}><span>${l}</span></label>`).join(''));
$('#staffRole').onchange = e => drawPerms(S.matrix[e.target.value] || []);
$('#addStaffBtn').onclick = () => { $('#staffForm').reset(); $('#staffForm').staffId.value = ''; $('#staffRole').value = 'receptionist'; drawPerms(S.matrix.receptionist); $('#staffModalTitle').textContent = 'زیادکردنی کارمەند'; openModal('staffModal'); };
$('#staffForm').onsubmit = async e => {
  e.preventDefault(); const f = e.target, id = f.staffId.value;
  const data = { name: f.name.value.trim(), email: f.email.value.trim().toLowerCase(), role: f.role.value, active: f.active.value === 'true', permissions: $$('input[name="perms"]:checked', f).map(c => c.value) };
  if (await run(async () => {
    if (id) { await db.collection('staff').doc(id).update(data); patch('staff', id, data); }
    else { const ref = await db.collection('staff').add({ ...data, createdAt: ts() }); S.staff.unshift({ id: ref.id, ...data }); }
  }, 'زانیاری کارمەند پاشەکەوت کرا')) closeModal('staffModal');
};

$('#matrixBody').addEventListener('change', e => {
  const c = e.target.closest('.matrix-check'); if (!c) return; const { role, perm } = c.dataset, set = new Set(S.matrix[role]);
  c.checked ? set.add(perm) : set.delete(perm); S.matrix[role] = [...set];
});
$('#saveMatrixBtn').onclick = () => run(() => db.doc('settings/roles').set({ matrix: S.matrix, updatedAt: ts() }), 'خشتەی دەسەڵاتەکان پاشەکەوت کرا');
$('#settingsForm').onsubmit = e => {
  e.preventDefault(); const f = e.target;
  run(() => db.doc('settings/platform').set({ siteName: f.siteName.value.trim(), contactEmail: f.contactEmail.value.trim(), contactPhone: f.contactPhone.value.trim(), updatedAt: ts() }, { merge: true }), 'ڕێکخستنەکان پاشەکەوت کران');
};

$('#doctorSearch').oninput = $('#doctorFilter').onchange = renderDoctors;
$('#appointmentFilter').onchange = renderAppointments;
$('#staffSearch').oninput = renderStaff;
$('#userSearch').oninput = renderUsers;
$('#refreshBtn').onclick = async () => { await loadAll(); toast('داتاکان نوێکرانەوە'); };
