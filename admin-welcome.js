/* Admin tab "لاپەڕەی پێشوازی": saves to site/welcome. Loaded after admin.js. */
(() => {
  TABS.welcome = ['لاپەڕەی پێشوازی', 'ئەوەی نەخۆش لە کردنەوەی وێبسایتدا دەیبینێت', 'edit_settings'];
  const nav = document.createElement('button');
  nav.className = 'nav-item'; nav.dataset.tab = 'welcome';
  nav.innerHTML = '<svg class="ic"><use href="#i-grid"/></svg>لاپەڕەی پێشوازی';
  nav.onclick = () => { showTab('welcome'); if (!loaded) load(); };
  $('.nav-item[data-tab="settings"]').after(nav);

  const sec = document.createElement('section');
  sec.id = 'tab-welcome'; sec.className = 'tab-section hidden';
  sec.innerHTML = `<div class="panel"><form id="wlForm" class="form-grid" style="max-width:640px">
    <label>وێنەی سەرەوە<input type="file" accept="image/*" id="wlImage"></label>
    <img id="wlPreview" alt="" style="max-width:100%;max-height:220px;border-radius:12px">
    <label>ڕەنگی نووسینەکان<input type="color" id="wlColor" style="width:80px;height:40px;padding:2px"></label>
    <button type="button" class="btn btn-outline btn-sm" id="wlColorReset">ڕەنگی بنەڕەتی</button>
    <label>سەردێڕ<input name="title" maxlength="120"></label>
    <label>نووسینی ناساندن<textarea name="text" rows="3"></textarea></label>
    <label>دروشمەکان (هەر دێڕێک یەک دروشم)<textarea name="slogans" rows="4"></textarea></label>
    <label>ناونیشانی نەخۆشخانە<input name="address"></label>
    <label>ژمارەکانی تەلەفۆن (هەر دێڕێک یەک ژمارە)<textarea name="phones" rows="3" dir="ltr"></textarea></label>
    <h2>پزیشکەکان و وتەکانیان</h2><div id="wlDocs" class="form-grid"></div>
    <button type="button" class="btn btn-outline" id="wlAdd">+ زیادکردنی پزیشک</button>
    <button type="submit" class="btn btn-primary" id="wlSave" disabled>پاشەکەوتکردن</button>
  </form></div>`;
  $('#tab-settings').before(sec);
  const form = $('#wlForm');
  let image = '', color = '', loaded = false;
  const setColor = c => { color = c; $('#wlColor').value = c || '#edf8fb'; };
  setColor('');
  $('#wlColor').oninput = e => (color = e.target.value);
  $('#wlColorReset').onclick = () => setColor('');

  /* shrink pictures and keep them as text in the database */
  async function shrink(file, max) {
    const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas');
    cv.width = bmp.width * k; cv.height = bmp.height * k;
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/jpeg', .8);
  }
  const preview = (el, src) => { el.src = src; el.style.display = src ? 'block' : 'none'; };

  function addDoctor(d = {}) {
    const row = document.createElement('div');
    row.className = 'form-grid wl-doc';
    row.style.cssText = 'border:1px solid rgba(155,232,220,.22);border-radius:12px;padding:14px';
    row.innerHTML = `<label>وێنە<input type="file" accept="image/*"></label><img alt="" style="width:90px;height:90px;object-fit:cover;border-radius:12px">
      <label>ناو<input data-k="name"></label><label>پسپۆڕی<input data-k="specialty"></label>
      <label>وتەی پزیشک<textarea data-k="quote" rows="2"></textarea></label>
      <button type="button" class="btn btn-danger btn-sm">سڕینەوە</button>`;
    row.photo = d.photo || '';
    row.querySelectorAll('[data-k]').forEach(i => (i.value = d[i.dataset.k] || ''));
    preview(row.querySelector('img'), row.photo);
    row.querySelector('[type=file]').onchange = async e => {
      if (!e.target.files[0]) return;
      row.photo = await shrink(e.target.files[0], 320); preview(row.querySelector('img'), row.photo);
    };
    row.querySelector('.btn-danger').onclick = () => row.remove();
    $('#wlDocs').append(row);
  }

  /* save stays disabled until the old content is read, so it is never overwritten by an empty form */
  async function load() {
    try {
      const w = (await db.ref('site/welcome').get()).val() || {};
      ['title', 'text', 'slogans', 'address', 'phones'].forEach(k => (form.elements[k].value = w[k] || ''));
      setColor(w.color || ''); image = w.image || ''; preview($('#wlPreview'), image);
      $('#wlDocs').innerHTML = ''; Object.values(w.doctors || {}).forEach(addDoctor);
      loaded = true; $('#wlSave').disabled = false;
    } catch (e) { alert('نەتوانرا بخوێندرێتەوە. database.rules.json بڵاوبکەرەوە.\n' + e.message); }
  }
  preview($('#wlPreview'), '');
  $('#wlImage').onchange = async e => { if (e.target.files[0]) { image = await shrink(e.target.files[0], 1200); preview($('#wlPreview'), image); } };
  $('#wlAdd').onclick = () => addDoctor();
  form.onsubmit = e => {
    e.preventDefault();
    const data = { image, color };
    ['title', 'text', 'slogans', 'address', 'phones'].forEach(k => (data[k] = form.elements[k].value.trim()));
    data.doctors = $$('.wl-doc').map(row => {
      const d = { photo: row.photo };
      row.querySelectorAll('[data-k]').forEach(i => (d[i.dataset.k] = i.value.trim()));
      return d;
    }).filter(d => d.name);
    run(() => db.ref('site/welcome').set(data), 'لاپەڕەی پێشوازی پاشەکەوت کرا');
  };
})();
