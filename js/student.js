/* แกนหน้านักเรียน: เข้าสู่ระบบ ลงทะเบียน เมนู 6 ปุ่ม และหน้าห้องของฉัน */
(function () {
  'use strict';
  const { h, api, toast, busy, avatar, field, select, avatarPicker } = window.CB;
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
      h('p', { class: 'hint' }, 'ระบบเก็บชื่อ ชื่อเล่น รหัสนักเรียน เลขที่ ห้อง และรหัสบัญชี LINE เพื่อใช้ในการเรียนการสอนเท่านั้น')));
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
    const ava = avatarPicker(config.avatars, old.avatar);
    for (const [f, v] of [[first, old.firstName], [last, old.lastName], [nick, old.nickname], [code, old.studentCode], [number, old.number]]) f.input.value = v || '';
    // ลิงก์ของแต่ละห้อง (?room=M6-1) เลือกห้องไว้ให้เลย
    const preset = old.roomId || new URLSearchParams(location.search).get('room');
    if (config.rooms.some(r => r.roomId === preset)) room.input.value = preset;
    const accept = h('input', { type: 'checkbox', required: true });
    const button = h('button', { class: 'btn big', type: 'submit' }, 'ส่งให้คุณครูอนุมัติ');
    show(h('form', { class: 'card', onsubmit: e => {
      e.preventDefault();
      busy(button, async () => { const view = await api('register', {
        firstName: first.input.value, lastName: last.input.value, nickname: nick.input.value,
        studentCode: code.input.value.trim(), number: number.input.value.trim(), roomId: room.input.value, avatar: ava.value, accept: accept.checked
      }, session).catch(guard); if (view) render(view); });
    } },
      h('h1', null, 'ลงทะเบียนเข้าห้องเรียน'),
      h('p', { class: 'hint' }, 'ภาคเรียนที่ ' + config.term.term + ' ปีการศึกษา ' + config.term.year),
      first.el, last.el, h('div', { class: 'row2' }, nick.el, code.el), h('div', { class: 'row2' }, room.el, number.el), ava.el,
      h('p', { class: 'hint' }, 'คุณครูเก็บชื่อ นามสกุล ชื่อเล่น รหัสนักเรียน เลขที่ ห้อง อวาตาร์ ชื่อและรหัสบัญชี LINE งานที่ส่ง คะแนน การเข้าเรียน และผลการฝึกคำศัพท์ เพื่อจัดการเรียนการสอนเท่านั้น ขอดู แก้ไข หรือให้ลบได้โดยแจ้งคุณครู'),
      h('label', { class: 'check' }, accept, 'รับทราบการเก็บข้อมูลข้างต้น'), button));
  }

  function pending(me) {
    const button = h('button', { class: 'btn', onclick: () => busy(button, async () => {
      const view = await api('me', {}, session).catch(guard);
      if (!view) return;
      if (view.state === 'pending') toast('คุณครูยังไม่ได้กดอนุมัติ รออีกนิดนะ');
      render(view);
    }) }, 'ตรวจสถานะอีกครั้ง');
    show(h('section', { class: 'card center' }, mascot('sleep', 'น้องเล็กนอนรอ'), h('h1', null, 'รอคุณครูอนุมัติ'),
      bubble('ส่งข้อมูลแล้ว เล็กขอนอนรอตรงนี้นะ'),
      h('p', null, me.firstName + ' ' + me.lastName + ' · ' + me.roomName + ' เลขที่ ' + me.number), button,
      h('button', { class: 'btn ghost', onclick: e => busy(e.currentTarget, async () => {
        const view = await api('cancelClaim', {}, session).catch(guard);
        if (view) view.state === 'new' ? registerForm(me) : render(view);
      }) }, 'กรอกผิด ขอแก้ข้อมูล')));
  }

  S.homeExtras = [];
  S.pages.home = async function () {
    const view = S.view, me = view.me;
    const cheers = ['วันนี้ก็มาเรียนแล้ว เก่งมากเลย!', 'ครูดีใจที่ได้เจอกันนะ', 'ค่อย ๆ ไปทีละนิด ครูเชียร์อยู่'];
    const edit = () => {
      const nick = field('ชื่อเล่น', { maxlength: 30, value: me.nickname });
      const ava = avatarPicker(config.avatars, me.avatar);
      const save = h('button', { class: 'btn', type: 'submit' }, 'บันทึก');
      show(h('form', { class: 'card', onsubmit: e => {
        e.preventDefault();
        busy(save, async () => { const v = await api('updateProfile', { nickname: nick.input.value, avatar: ava.value }, session).catch(guard); if (!v) return; toast('บันทึกแล้ว'); S.view = v; go('home'); });
      } }, h('h1', null, 'แก้ไขโปรไฟล์'), nick.el, ava.el, save, h('button', { class: 'btn ghost', type: 'button', onclick: () => go('home') }, 'ยกเลิก')));
    };
    const extras = await Promise.all(S.homeExtras.map(fn => fn()));
    return [
      h('section', { class: 'hello' }, mascot('cheer', 'คุณครูดีใจ'), bubble(pick(cheers))),
      h('section', { class: 'card profile' }, avatar(me.avatar, 'xl'),
        h('div', null, h('h1', null, me.nickname || me.firstName), h('p', null, me.firstName + ' ' + me.lastName))),
      ...extras.flat(),
      h('section', { class: 'card note' }, h('h2', null, 'ข้อมูลของฉัน'),
        h('dl', null, h('dt', null, 'ห้อง'), h('dd', null, me.roomName || 'ยังไม่จัดห้อง'), h('dt', null, 'เลขที่'), h('dd', null, me.number || '-'),
          h('dt', null, 'รหัสนักเรียน'), h('dd', null, me.studentCode), h('dt', null, 'ภาคเรียน'), h('dd', null, view.term.term + '/' + view.term.year)),
        h('button', { class: 'btn ghost', onclick: edit }, 'แก้ไขชื่อเล่นและอวาตาร์'))
    ];
  };

  Object.assign(S, { go, show, mascot, bubble, empty, pick });
  window.addEventListener('DOMContentLoaded', start);
})();
