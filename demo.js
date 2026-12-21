/* DEMO MODE: no Firebase, no login, no real data. Sample data lives in memory and resets on refresh.
   To go live: in index.html swap demo.js back to the Firebase scripts + firebase.js (see the comment there). */
(() => {
  const today = new Date(), d = n => { const x = new Date(today); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  const mem = {
    users: {
      demo: { name: 'Demo Admin', email: 'demo@nexoshxana.com', role: 'admin' },
      u1: { name: 'کاردۆ سۆران', email: 'kardo@example.com', role: 'patient' },
      u2: { name: 'نەوا خالید', email: 'nawa@example.com', role: 'patient' }
    },
    doctors: {
      d1: { name: 'د. ئارام ئەحمەد', email: 'aram@nexoshxana.com', specialty: 'دڵناسی', fee: 30000, bio: '١٠ ساڵ ئەزموون', approved: true, status: 'approved' },
      d2: { name: 'د. هێڤی عومەر', email: 'hevi@nexoshxana.com', specialty: 'منداڵان', fee: 20000, bio: '', approved: false, status: 'pending' },
      d3: { name: 'د. دلێر کەمال', email: 'dler@nexoshxana.com', specialty: 'ئێسک', fee: 25000, bio: '', approved: false, status: 'rejected' }
    },
    appointments: {
      a1: { patientName: 'کاردۆ سۆران', doctorName: 'د. ئارام ئەحمەد', date: d(1), time: '10:30', reason: 'پشکنینی دڵ', status: 'pending' },
      a2: { patientName: 'نەوا خالید', doctorName: 'د. ئارام ئەحمەد', date: d(2), time: '14:00', reason: 'شوێنکەوتن', status: 'confirmed' }
    },
    staff: { s1: { name: 'سارا کەریم', email: 'sara@nexoshxana.com', role: 'receptionist', active: true, permissions: ['view_dashboard', 'manage_appointments'] } },
    settings: { platform: { siteName: 'Nexoshxana', contactEmail: 'support@nexoshxana.com', contactPhone: '+964 770 000 0000' } }
  };
  let n = 0;
  const snap = (id, data) => ({ id, exists: data !== undefined, data: () => data });
  const col = name => ({
    get: async () => ({ docs: Object.entries(mem[name] || {}).map(([id, v]) => snap(id, v)) }),
    add: async data => { const id = 'demo' + ++n; (mem[name] = mem[name] || {})[id] = { ...data }; return { id }; },
    doc: id => ({
      get: async () => snap(id, (mem[name] || {})[id]),
      update: async data => Object.assign(mem[name][id], data),
      set: async (data, o) => { (mem[name] = mem[name] || {})[id] = o && o.merge ? { ...mem[name][id], ...data } : { ...data }; },
      delete: async () => { delete mem[name][id]; }
    })
  });
  window.db = { collection: col, doc: p => { const [c, i] = p.split('/'); return col(c).doc(i); } };
  window.firebase = { firestore: { FieldValue: { serverTimestamp: () => ({ seconds: Math.floor(Date.now() / 1000) }) } } };

  const user = { uid: 'demo', email: 'demo@nexoshxana.com', getIdTokenResult: async () => ({ claims: { admin: true } }) };
  let cb = () => {};
  window.auth = {
    onAuthStateChanged: f => { cb = f; setTimeout(() => f(user), 0); },
    signInWithEmailAndPassword: async () => cb(user),
    signOut: async () => cb(null)
  };

  document.addEventListener('DOMContentLoaded', () => {
    const bar = document.createElement('div');
    bar.textContent = 'دۆخی تاقیکردنەوە: داتای نموونەیە و هیچ شتێک پاشەکەوت ناکرێت.';
    bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99;background:#f4c469;color:#2a1d00;text-align:center;font-size:12px;padding:3px 8px;font-weight:700';
    document.body.prepend(bar);
  });
})();
