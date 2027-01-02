/* แกนหน้านักเรียน: เข้าสู่ระบบ ลงทะเบียน เมนู 6 ปุ่ม และหน้าห้องของฉัน */
(function () {
  'use strict';
  const { h, api, toast, busy, avatar, field, select, avatarPicker, photoImg, photoPicker } = window.CB;
  const app = document.getElementById('app'), nav = document.getElementById('nav');
  let session = '', config = null;
  const S = window.CB.S = { pages: {}, view: null, page: 'home' };
  const NAV = [['missions', 'ภารกิจ'], ['submit', 'ส่งงาน'], ['grades', 'คะแนน'], ['english', 'Daily English'], ['collection', 'สะสม'], ['home', 'ห้องฉัน']];

  const show = (...nodes) => { app.replaceChildren(...nodes.filter(Boolean)); window.scrollTo(0, 0); };
  const mascot = (name, alt) => h('img', { class: 'mascot', src: 'assets/ui/mascot/' + name + '.png', alt });
  /* น้องหมาถือป้าย ข้อความบนป้ายเปลี่ยนได้ */
  const sign = text => h('div', { class: 'mascot signbox' }, h('img', { src: 'assets/ui/mascot/sign.png', alt: 'น้องหมาถือป้าย' }), h('b', null, text));
  const bubble = text => h('p', { class: 'bubble' }, text);
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const loading = () => h('p', { class: 'loading' }, 'กำลังโหลด…');
  const empty = (img, text) => h('section', { class: 'card center' }, mascot(img, ''), h('p', null, text));

  /* รูปของเจ้าของเครื่อง เก็บในหน่วยความจำเท่านั้น ไม่บันทึกลงเครื่อง */
  let photo = { tag: '', src: '' };
  async function loadPhoto(me) {
    if (!me.photo) photo = { tag: '', src: '' };
    else if (photo.tag !== me.photo) {
      const out = await api('myPhoto', {}, session);
      photo = { tag: me.photo, src: out.data ? 'data:image/jpeg;base64,' + out.data : '' };
    }
    return photo.src;
  }
  /* รูปจริงถ้ามี ระหว่างรอหรือไม่มีรูปใช้อวาตาร์ */
  S.face = (me, size) => {
    const box = h('span', { class: 'face' }, avatar(me.avatar, size));
    loadPhoto(me).then(src => { if (src) box.replaceChildren(photoImg(src, size, 'รูปของ' + (me.nickname || me.firstName))); }).catch(() => {});
    return box;
  };
  /* ส่งรูปที่เลือกไว้ คืนหน้าล่าสุด */
  async function sendPhoto(value) {
    const v = await api(value ? 'setPhoto' : 'removePhoto', value ? { data: value } : {}, session);
    photo = { tag: v.me.photo, src: value ? 'data:image/jpeg;base64,' + value : '' };
    return v;
  }

  function problem(message, retry, board) {
    nav.hidden = true;
    show(h('section', { class: 'card center' }, sign(board || 'ขอแป๊บนะ!'), h('h1', null, 'โฮ่ง! ติดขัดนิดหน่อย'), h('p', null, message),
      retry && h('button', { class: 'btn', onclick: retry }, 'ลองใหม่')));
  }

  function login() {
    nav.hidden = true;
    show(h('section', { class: 'card center' }, mascot('wave', 'คุณครูและน้องหมาโบกมือ'),
      h('h1', null, 'ยินดีต้อนรับสู่ห้องเรียน'), bubble('คุณครูรออยู่เลย เข้ามาด้วย LINE ของตัวเองนะ'),
      h('button', { class: 'btn big', onclick: () => window.liff.login({ redirectUri: location.href }) }, 'เข้าสู่ระบบด้วย LINE'),
      h('p', { class: 'hint' }, 'ระบบเก็บชื่อ ชื่อเล่น รหัสนักเรียน เลขที่ ห้อง รูปถ่าย (ถ้าใส่) และรหัสบัญชี LINE เพื่อใช้ในการเรียนการสอนเท่านั้น')));
  }

  /* ใน LINE เรียก liff.login() ไม่ได้ ต้องให้เปิดลิงก์ใหม่ */
  function expired() {
    if (window.liff.isInClient()) return problem('การเข้าสู่ระบบหมดอายุ กรุณาปิดหน้านี้ แล้วเปิดลิงก์จาก LINE อีกครั้ง');
    window.liff.logout();
    login();
  }
  const guard = e => { if (e.code === 'auth') { start(); return; } throw e; };

  /* เรียก Backend ด้วย session ของนักเรียน ถ้าหมดอายุจะเข้าสู่ระบบใหม่ให้ */
  S.call = async (action, data) => {
    try { return await api(action, data, session); }
    catch (e) { if (e.code === 'auth') start(); throw e; }
  };

  async function start() {
    const cfg = window.CB_CONFIG;
    if (!cfg.API_URL || !cfg.LIFF_ID) return problem('ระบบยังอยู่ระหว่างการตั้งค่า กรุณารอคุณครูสักครู่', null, 'กำลังจัดห้อง');
    try {
      if (!window.liff) throw new Error('โหลดระบบ LINE ไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่');
      await window.liff.init({ liffId: cfg.LIFF_ID });
      if (!window.liff.isLoggedIn()) return login();
      config = S.config = await api('publicConfig');
      const idToken = window.liff.getIDToken();
      if (!idToken) return problem('ตั้งค่า LINE ยังไม่ครบ (ไม่มีสิทธิ์ openid) กรุณาแจ้งคุณครู');
      const out = await api('lineLogin', { idToken });
      session = out.session;
      render(out.view);
    } catch (e) {
      // ครูกดเข้าจากหน้าครูแล้วยกเลิกหรือไม่สำเร็จ: LINE พากลับมาที่นี่ก่อนเสมอ ให้ส่งกลับหน้าครู
      if (/^\/teacher\.html/.test(new URLSearchParams(location.search).get('liff.state') || '')) return location.replace('teacher.html?line=fail');
      if (e.code === 'line_token') return expired();
      problem(e.message, () => location.reload());
    }
  }

  function render(view) {
    S.view = view;
    if (view.state === 'new') { nav.hidden = true; return registerForm(); }
    if (view.state === 'pending') { nav.hidden = true; return pending(view.me); }
    // ลิงก์จาก Rich Menu หรือประกาศ: ?page=missions|submit|grades|english|collection|home
    const q = new URLSearchParams(location.search);
    const page = q.get('page') || (q.get('m') ? 'missions' : q.get('att') ? 'home' : 'home');
    S.param = q.get('m') || '';
    go(NAV.some(n => n[0] === page) ? page : 'home');
  }

  /* สลับหน้า หน้าที่โหลดช้ากว่าการกดครั้งล่าสุดจะไม่ทับหน้าใหม่ */
  let turn = 0;
  /* คืนฟังก์ชันที่บอกว่าผู้ใช้ยังอยู่หน้าเดิมไหม ใช้หลังรอผลจากเซิร์ฟเวอร์ */
  S.stamp = () => { const mine = turn; return () => mine === turn; };
  async function go(page, param) {
    const mine = ++turn;
    S.page = page;
    if (param !== undefined) S.param = param;
    nav.hidden = false;
    nav.replaceChildren(...NAV.map(([id, label]) => h('button', { class: 'navb nav-' + id, 'aria-current': id === page ? 'page' : null, onclick: () => go(id, '') }, h('i'), label)));
    const fn = S.pages[page];
    if (!fn) return show(empty('sleep', 'หน้านี้ยังอยู่ระหว่างการพัฒนา'));
    show(loading());
    try {
      const nodes = await fn();
      if (mine === turn) show(...[].concat(nodes));
    } catch (e) {
      if (mine === turn && e.code !== 'auth') show(h('section', { class: 'card center' }, sign('ลองอีกที!'), h('p', null, e.message), h('button', { class: 'btn', onclick: () => go(page) }, 'ลองใหม่')));
    }
  }

  function registerForm(old) {
    old = old || {};
    const first = field('ชื่อ (ไม่ต้องใส่คำนำหน้า)', { maxlength: 60, required: true, autocomplete: 'given-name' });
    const last = field('นามสกุล', { maxlength: 60, required: true, autocomplete: 'family-name' });
    const nick = field('ชื่อเล่น', { maxlength: 30, required: true });
    const code = field('รหัสนักเรียน', { maxlength: 12, required: true, inputmode: 'numeric' });
    const number = field('เลขที่', { maxlength: 2, required: true, inputmode: 'numeric' });
    const room = select('ห้องเรียน', [['', 'เลือกห้อง'], ...config.rooms.map(r => [r.roomId, r.name])]);
    room.input.required = true;
    const ava = avatarPicker(config.avatars, old.avatar), pic = photoPicker(old.photoSrc, true);
    for (const [f, v] of [[first, old.firstName], [last, old.lastName], [nick, old.nickname], [code, old.studentCode], [number, old.number]]) f.input.value = v || '';
    // ลิงก์ของแต่ละห้อง (?room=M6-1) เลือกห้องไว้ให้เลย
    const preset = old.roomId || new URLSearchParams(location.search).get('room');
    if (config.rooms.some(r => r.roomId === preset)) room.input.value = preset;
    const accept = h('input', { type: 'checkbox', required: true });
    const button = h('button', { class: 'btn big', type: 'submit' }, 'ส่งให้คุณครูอนุมัติ');
    show(h('form', { class: 'card', onsubmit: e => {
      e.preventDefault();
      busy(button, async () => {
        let view = await api('register', {
          firstName: first.input.value, lastName: last.input.value, nickname: nick.input.value,
          studentCode: code.input.value.trim(), number: number.input.value.trim(), roomId: room.input.value, avatar: ava.value, accept: accept.checked
        }, session).catch(guard);
        if (!view) return;
        // ลงทะเบียนสำเร็จแล้ว ถ้ารูปส่งไม่ผ่านยังใส่ใหม่ได้ในหน้ารออนุมัติ
        if (pic.value) view = await sendPhoto(pic.value).catch(err => { toast('ลงทะเบียนแล้ว แต่รูปยังไม่ขึ้น: ' + err.message, true); return view; });
        render(view);
      });
    } },
      h('h1', null, 'ลงทะเบียนเข้าห้องเรียน'),
      h('p', { class: 'hint' }, 'ภาคเรียนที่ ' + config.term.term + ' ปีการศึกษา ' + config.term.year),
      pic.el, first.el, last.el, h('div', { class: 'row2' }, nick.el, code.el), h('div', { class: 'row2' }, room.el, number.el), ava.el,
      h('p', { class: 'hint' }, 'คุณครูเก็บชื่อ นามสกุล ชื่อเล่น รหัสนักเรียน เลขที่ ห้อง อวาตาร์ ชื่อและรหัสบัญชี LINE งานที่ส่ง คะแนน การเข้าเรียน และผลการฝึกคำศัพท์ เพื่อจัดการเรียนการสอนเท่านั้น รูปถ่ายไม่บังคับ เก็บใน Google Drive ส่วนตัวของคุณครู เห็นได้เฉพาะตัวเองกับคุณครู เปลี่ยนหรือเอาออกเองได้ทุกเมื่อ ขอแก้ไขหรือขอลบข้อมูลทั้งหมดได้ที่หน้า “ห้องฉัน”'),
      h('label', { class: 'check' }, accept, 'รับทราบการเก็บข้อมูลข้างต้น'), button));
  }

  function pending(me) {
    const button = h('button', { class: 'btn', onclick: () => busy(button, async () => {
      const view = await api('me', {}, session).catch(guard);
      if (!view) return;
      if (view.state === 'pending') toast('คุณครูยังไม่ได้กดอนุมัติ รออีกนิดนะ');
      render(view);
    }) }, 'ตรวจสถานะอีกครั้ง');
    let src = '';
    loadPhoto(me).then(x => { src = x; }).catch(() => {});
    show(h('section', { class: 'card center' }, mascot('sleep', 'น้องเล็กนอนรอ'), h('h1', null, 'รอคุณครูอนุมัติ'),
      bubble('ส่งข้อมูลแล้ว เล็กขอนอนรอตรงนี้นะ'),
      h('div', { class: 'whose mid' }, S.face(me, 'xl'), h('div', null, h('b', null, me.firstName + ' ' + me.lastName), h('p', null, me.roomName + ' เลขที่ ' + me.number))), button,
      h('button', { class: 'btn ghost', onclick: () => photoForm(me) }, me.photo ? 'เปลี่ยนรูปของฉัน' : 'ใส่รูปของฉัน'),
      h('button', { class: 'btn ghost', onclick: e => busy(e.currentTarget, async () => {
        const view = await api('cancelClaim', {}, session).catch(guard);
        if (view) view.state === 'new' ? registerForm(Object.assign({}, me, { photoSrc: me.photo ? src : '' })) : render(view);
      }) }, 'กรอกผิด ขอแก้ข้อมูล'),
      h('button', { class: 'btn ghost', onclick: e => confirm('ยกเลิกการลงทะเบียนและลบข้อมูลกับรูปที่ส่งไป?') && busy(e.currentTarget, async () => {
        const view = await api('cancelClaim', {}, session).catch(guard);
        if (!view) return;
        photo = { tag: '', src: '' };
        show(h('section', { class: 'card center' }, sign('ลบแล้วจ้า'), h('h1', null, 'ลบข้อมูลที่ส่งไปแล้ว'), h('p', null, 'ถ้าอยากเข้าห้องเรียน ลงทะเบียนใหม่ได้ทุกเมื่อ'), h('button', { class: 'btn', onclick: () => render(view) }, 'ลงทะเบียนใหม่')));
      }) }, 'ลบข้อมูลที่ส่งไป')));
  }

  /* ใส่รูประหว่างรออนุมัติ */
  async function photoForm(me) {
    const pic = photoPicker(await loadPhoto(me).catch(() => ''));
    const save = h('button', { class: 'btn', type: 'submit' }, 'บันทึกรูป');
    show(h('form', { class: 'card', onsubmit: e => {
      e.preventDefault();
      busy(save, async () => { const v = pic.value === null ? S.view : await sendPhoto(pic.value).catch(guard); if (v) render(v); });
    } }, h('h1', null, 'รูปของฉัน'), pic.el, save, h('button', { class: 'btn ghost', type: 'button', onclick: () => render(S.view) }, 'กลับ')));
  }

  /* แก้ไขข้อมูล: รูป ชื่อเล่น อวาตาร์ เปลี่ยนทันที ส่วนข้อมูลในทะเบียนห้องรอคุณครูยืนยัน */
  async function editForm() {
    const me = S.view.me, now = Object.assign({}, me, me.request && me.request.edit);
    const pic = photoPicker(await loadPhoto(me).catch(() => ''));
    const nick = field('ชื่อเล่น', { maxlength: 30, required: true, value: me.nickname }), ava = avatarPicker(config.avatars, me.avatar);
    const first = field('ชื่อ (ไม่ต้องใส่คำนำหน้า)', { maxlength: 60, required: true, value: now.firstName }), last = field('นามสกุล', { maxlength: 60, required: true, value: now.lastName });
    const code = field('รหัสนักเรียน', { maxlength: 12, required: true, inputmode: 'numeric', value: now.studentCode }), number = field('เลขที่', { maxlength: 2, required: true, inputmode: 'numeric', value: now.number });
    const rooms = config.rooms.map(r => [r.roomId, r.name]);
    if (!rooms.some(r => r[0] === me.roomId)) rooms.unshift([me.roomId, me.roomName || 'ยังไม่จัดห้อง']);
    const room = select('ห้องเรียน', rooms, now.roomId), save = h('button', { class: 'btn big', type: 'submit' }, 'บันทึก');
    show(h('form', { class: 'card', onsubmit: e => {
      e.preventDefault();
      busy(save, async () => {
        const info = { firstName: first.input.value.trim(), lastName: last.input.value.trim(), studentCode: code.input.value.trim(), number: number.input.value.trim(), roomId: room.input.value };
        const changed = Object.keys(info).some(k => info[k] !== me[k]), data = { nickname: nick.input.value, avatar: ava.value };
        if (changed || (me.request && me.request.edit)) data.info = info;
        let v = await api('updateProfile', data, session).catch(guard);
        if (v && pic.value !== null) v = await sendPhoto(pic.value).catch(guard);
        if (!v) return;
        S.view = v;
        toast(v.me.request && v.me.request.edit ? 'บันทึกแล้ว ส่วนข้อมูลทะเบียนรอคุณครูยืนยัน' : 'บันทึกแล้ว');
        go('home');
      });
    } }, h('h1', null, 'แก้ไขข้อมูลของฉัน'), pic.el, nick.el, ava.el,
      h('h2', null, 'ข้อมูลในทะเบียนห้อง'), h('p', { class: 'hint' }, 'ส่วนนี้ใช้กับคะแนนและการเช็กชื่อ แก้แล้วจะเปลี่ยนเมื่อคุณครูกดยืนยัน'),
      first.el, last.el, h('div', { class: 'row2' }, code.el, number.el), room.el,
      save, h('button', { class: 'btn ghost', type: 'button', onclick: () => go('home') }, 'ยกเลิก')));
  }

  function eraseForm() {
    const send = h('button', { class: 'btn danger', onclick: () => busy(send, async () => {
      const v = await api('askErase', {}, session).catch(guard);
      if (v) { S.view = v; toast('ส่งคำขอให้คุณครูแล้ว'); go('home'); }
    }) }, 'ส่งคำขอลบ');
    show(h('section', { class: 'card center' }, sign('แน่ใจนะ?'), h('h1', null, 'ขอลบข้อมูลของฉัน'),
      h('p', null, 'เมื่อคุณครูยืนยัน ระบบจะลบชื่อ รูป งานที่ส่ง คะแนน การเช็กชื่อ และของสะสมทั้งหมดอย่างถาวร ระหว่างรอยังใช้งานได้ตามปกติ และเปลี่ยนใจได้'),
      h('p', { class: 'hint' }, 'ถ้าอยากเอาแค่รูปออก ทำได้ทันทีที่ “แก้ไขข้อมูลของฉัน”'),
      send, h('button', { class: 'btn ghost', onclick: () => go('home') }, 'ไม่ลบแล้ว')));
  }

  /* คำขอที่รอคุณครู พร้อมปุ่มยกเลิก */
  function requestNotes(r) {
    if (!r) return null;
    const line = (kind, text, label) => h('div', { class: 'asked' }, h('p', null, text), h('button', { class: 'btn small ghost', onclick: e => busy(e.currentTarget, async () => {
      const v = await api('cancelRequest', { kind }, session).catch(guard);
      if (v) { S.view = v; go('home'); }
    }) }, label));
    return [r.edit && line('edit', 'รอคุณครูยืนยันข้อมูลใหม่: ' + r.edit.firstName + ' ' + r.edit.lastName + ' · รหัส ' + r.edit.studentCode + ' · ' + r.edit.roomName + ' เลขที่ ' + r.edit.number, 'ยกเลิกคำขอ'),
      r.erase && line('erase', 'ส่งคำขอลบข้อมูลแล้ว รอคุณครูยืนยัน', 'เปลี่ยนใจ ไม่ลบแล้ว')];
  }

  S.homeExtras = [];
  S.pages.home = async function () {
    const view = S.view, me = view.me;
    const cheers = ['วันนี้ก็มาเรียนแล้ว เก่งมากเลย!', 'ครูดีใจที่ได้เจอกันนะ', 'ค่อย ๆ ไปทีละนิด ครูเชียร์อยู่'], name = me.nickname || me.firstName;
    const extras = await Promise.all(S.homeExtras.map(fn => fn()));
    return [
      h('section', { class: 'hello' }, mascot('cheer', 'คุณครูดีใจ'), bubble('สวัสดี ' + name + '! ' + pick(cheers))),
      h('section', { class: 'card profile' }, S.face(me, 'xl'),
        h('div', null, h('h1', null, name), h('p', null, me.firstName + ' ' + me.lastName))),
      ...extras.flat(),
      h('section', { class: 'card note' }, h('h2', null, 'ข้อมูลของฉัน'),
        h('dl', null, h('dt', null, 'ห้อง'), h('dd', null, me.roomName || 'ยังไม่จัดห้อง'), h('dt', null, 'เลขที่'), h('dd', null, me.number || '-'),
          h('dt', null, 'รหัสนักเรียน'), h('dd', null, me.studentCode), h('dt', null, 'ภาคเรียน'), h('dd', null, view.term.term + '/' + view.term.year)),
        requestNotes(me.request),
        h('button', { class: 'btn', onclick: editForm }, 'แก้ไขข้อมูลของฉัน'),
        me.request && me.request.erase ? null : h('button', { class: 'btn ghost', onclick: eraseForm }, 'ขอลบข้อมูล'))
    ];
  };

  Object.assign(S, { go, show, mascot, bubble, empty, pick });
  window.addEventListener('DOMContentLoaded', start);
})();
