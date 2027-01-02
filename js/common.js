/* ตัวช่วยกลาง: สร้างหน้าจอแบบไม่ใช้ innerHTML กับข้อมูลผู้ใช้ และเรียก Backend */
(function () {
  'use strict';
  const AVATAR_NAMES = { bunny: 'กระต่าย', bear: 'หมี', cat: 'แมว', dog: 'หมา', frog: 'กบ', panda: 'แพนด้า', chick: 'ลูกเจี๊ยบ', fox: 'จิ้งจอก', koala: 'โคอาลา', penguin: 'เพนกวิน', tiger: 'เสือ', whale: 'วาฬ' };

  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k === 'value' || k === 'checked' || k === 'disabled') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid);
    return el;
  }

  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* ลองใหม่เฉพาะกรณีระบบแน่นหรือเน็ตสะดุด คำสั่งอ่านลองใหม่ได้เสมอ
     คำสั่งเขียนลองใหม่เมื่อ Backend ยืนยันว่ายังไม่ได้เขียน (busy) หรือส่งซ้ำได้โดยไม่ซ้ำ (safe) */
  const SAFE = new Set(['publicConfig', 'me', 'lineLogin', 'teacherLogin', 'teacherLine', 'overview', 'listStudents', 'listAudit', 'register', 'cancelClaim', 'updateProfile', 'decideLinks', 'setRoomActive', 'setCurrentTerm', 'listSubjects', 'listMissions', 'missionBoard', 'scoreTable', 'teacherFile', 'myMissions', 'classmates', 'myFile', 'submit', 'setSubjectStatus', 'setMissionStatus', 'gradeSubmission', 'attRoster', 'attSave', 'attClose', 'attStats', 'riskList', 'saveSettings', 'dashboard', 'checkin', 'myAttendance', 'upload', 'teacherUpload', 'saveMission', 'saveSubject', 'english', 'learn', 'quiz', 'hatch', 'review', 'listWords', 'game', 'buy', 'saveRoom', 'classroom', 'getTheme', 'setTheme', 'setPhoto', 'removePhoto', 'myPhoto', 'photos', 'dropStudentPhoto', 'askErase', 'cancelRequest']);

  async function api(action, data, session) {
    const url = window.CB_CONFIG.API_URL;
    if (!url) throw Object.assign(new Error('ยังไม่ได้ตั้งค่า API_URL ใน js/config.js'), { code: 'config' });
    let last;
    const started = Date.now();
    for (let i = 0; i < 40; i++) {
      // ลองต่อได้นานราว 2 นาที เว้นระยะแบบสุ่มเพื่อไม่ให้ชนกันซ้ำ
      if (i) {
        if (Date.now() - started > 180000 || (i > 3 && last.code !== 'busy')) break;
        if (i === 2 && last.code === 'busy') toast('มีคนใช้พร้อมกันเยอะ กำลังต่อคิวให้ ห้ามปิดหน้านี้นะ');
        await sleep(Math.min(8000, 700 * 2 ** i) * (0.5 + Math.random()));
      }
      let out, res;
      try {
        res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, data, session }) });
        out = await res.json();
      } catch (e) {
        // ได้หน้าตอบกลับที่ไม่ใช่ข้อมูล มักเป็นเพราะ Apps Script รับพร้อมกันเต็ม ให้ต่อคิวเหมือนระบบแน่น
        last = res ? Object.assign(new Error('ตอนนี้มีคนใช้พร้อมกันมาก ลองใหม่อีกครั้ง'), { code: 'busy' })
          : Object.assign(new Error('เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่'), { code: 'network' });
        if (SAFE.has(action)) continue;
        throw last;
      }
      if (out.ok) return out.data;
      last = Object.assign(new Error(out.message || 'เกิดข้อผิดพลาด'), { code: out.error });
      const again = out.error === 'busy' || (SAFE.has(action) && (out.error === 'server' || out.error === 'line_down'));
      if (!again) throw last;
    }
    throw last;
  }

  let toastTimer, toastEl;
  /* dialog และโหมดเต็มจออยู่ชั้นบนสุด ข้อความแจ้งจึงต้องย้ายเข้าไปอยู่ข้างใน */
  document.addEventListener('close', e => { if (toastEl && e.target.contains(toastEl)) document.body.append(toastEl); }, true);
  function toast(message, bad) {
    const t = toastEl = toastEl || document.getElementById('toast');
    (document.querySelector('dialog[open]') || document.fullscreenElement || document.body).append(t);
    t.textContent = message;
    t.className = 'show' + (bad ? ' bad' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = ''; }, 4500);
  }

  /* กันกดซ้ำระหว่างรอ */
  async function busy(button, job) {
    if (button.disabled) return;
    const label = button.textContent;
    button.disabled = true;
    button.textContent = 'กำลังทำ…';
    try { return await job(); }
    catch (e) { toast(e.message, true); }
    finally { button.disabled = false; button.textContent = label; }
  }

  function avatar(key, size) {
    const name = AVATAR_NAMES[key] ? key : 'bunny';
    return h('span', { class: 'ava ava-' + name + (size ? ' ' + size : ''), role: 'img', 'aria-label': AVATAR_NAMES[name] }, AVATAR_NAMES[name].slice(0, 2));
  }

  function field(label, attrs) {
    const input = h('input', attrs);
    return { el: h('label', { class: 'field' }, h('span', null, label), input), input };
  }

  function select(label, options, value) {
    const sel = h('select', { 'aria-label': label }, options.map(o => h('option', { value: o[0] }, o[1])));
    if (value != null) sel.value = value;
    return { el: h('label', { class: 'field' }, h('span', null, label), sel), input: sel };
  }

  function avatarPicker(keys, current) {
    let value = keys.includes(current) ? current : keys[0];
    const box = h('div', { class: 'picker', role: 'radiogroup', 'aria-label': 'เลือกอวาตาร์' });
    keys.forEach(k => {
      const b = h('button', { type: 'button', class: 'pick', role: 'radio', 'aria-checked': String(k === value), onclick: () => {
        value = k;
        box.querySelectorAll('.pick').forEach(x => x.setAttribute('aria-checked', String(x === b)));
      } }, avatar(k));
      box.append(b);
    });
    return { el: h('div', { class: 'field' }, h('span', null, 'อวาตาร์ของฉัน'), box), get value() { return value; } };
  }

  const photoImg = (src, size, alt) => h('img', { class: 'ava photo' + (size ? ' ' + size : ''), src, alt });

  /* รูปถ่าย: ตัดเป็นจัตุรัสและย่อในเครื่องก่อนส่ง (ตำแหน่งที่ถ่ายซึ่งติดมากับรูปหายไปด้วย) */
  async function shrinkPhoto(file) {
    const bad = () => new Error('อ่านรูปนี้ไม่ได้ ลองเลือกรูปอื่นหรือถ่ายใหม่');
    let pic;
    try { pic = await createImageBitmap(file); }
    catch (e) {
      pic = h('img');
      try {
        pic.src = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file); });
        await pic.decode();
      } catch (_) { throw bad(); }
    }
    const w = pic.naturalWidth || pic.width, t = pic.naturalHeight || pic.height, side = Math.min(w, t), N = 360;
    if (!side) throw bad();
    const canvas = h('canvas', { width: N, height: N }), g = canvas.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, N, N);
    g.drawImage(pic, (w - side) / 2, (t - side) * 0.25, side, side, 0, 0, N, N); // รูปแนวตั้งหน้ามักอยู่ค่อนไปด้านบน
    let data = '';
    for (const q of [0.86, 0.7, 0.5]) { data = canvas.toDataURL('image/jpeg', q).split(',')[1]; if (data.length < 90000) break; }
    return data;
  }

  /* value: null = ไม่ได้เปลี่ยน, '' = เอารูปออก, อื่น ๆ = รูปใหม่ (base64) · fresh = รูปที่ถือไว้ยังต้องส่งใหม่ */
  function photoPicker(src, fresh) {
    let value = fresh && src ? src.split(',')[1] : null;
    const box = h('div', { class: 'photobox' });
    const file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true, onchange: () => {
      const f = file.files[0];
      file.value = '';
      if (f) busy(pick, async () => { value = await shrinkPhoto(f); src = 'data:image/jpeg;base64,' + value; }).then(draw);
    } });
    const pick = h('button', { class: 'btn small', type: 'button', onclick: () => file.click() });
    const drop = h('button', { class: 'btn small ghost', type: 'button', onclick: () => { value = ''; src = ''; draw(); } }, 'เอารูปออก');
    const draw = () => {
      box.replaceChildren(src ? photoImg(src, 'xxl', 'รูปของฉัน') : h('span', { class: 'ava xxl nophoto' }, 'รูปของฉัน'));
      pick.textContent = src ? 'เปลี่ยนรูป' : 'เลือกหรือถ่ายรูป'; drop.hidden = !src;
    };
    draw();
    return { el: h('div', { class: 'field photofield' }, h('span', null, 'รูปถ่ายของฉัน'), h('div', { class: 'photorow' }, box, h('div', null, pick, drop, file)),
      h('p', { class: 'hint' }, 'ไม่บังคับ ใช้รูปที่เห็นหน้าชัด คนที่เห็นมีแค่ตัวเองกับคุณครู')), get value() { return value; } };
  }

  window.CB = { h, api, toast, busy, avatar, field, select, avatarPicker, photoImg, photoPicker };
})();
