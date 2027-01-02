(function () {
  'use strict';
  const { h, api, toast, busy, avatar, field, select, photoImg } = window.CB;
  const app = document.getElementById('app'), tabs = document.getElementById('tabs'), dlg = document.getElementById('dlg'), logoutBtn = document.getElementById('logout');
  const KEY = 'cb.teacher';
  let session = sessionStorage.getItem(KEY) || '', info = null, students = [], tab = 'overview';
  const filters = { room: '', q: '', archived: false };
  const TABS = [['overview', 'ภาพรวม'], ['students', 'นักเรียน'], ['pending', 'รออนุมัติ'], ['import', 'นำเข้ารายชื่อ'], ['settings', 'ตั้งค่า']];

  const call = async (action, data) => {
    try { return await api(action, data, session); }
    catch (e) { if (e.code === 'auth') logout(); throw e; }
  };
  const roomName = id => (info.rooms.find(r => r.roomId === id) || {}).name || '-';
  const roomOptions = () => info.rooms.filter(r => r.active).map(r => [r.roomId, r.name]);

  function logout() {
    session = ''; sessionStorage.removeItem(KEY); students = []; info = null; pics.clear(); queue.length = 0;
    tabs.hidden = true; logoutBtn.hidden = true; dlg.close(); loginView();
  }
  logoutBtn.addEventListener('click', logout);

  /* รูปนักเรียน: โหลดเฉพาะแถวที่เห็นบนจอ รวมคำขอทีละ 12 คน เก็บในหน่วยความจำของแท็บนี้เท่านั้น */
  const pics = new Map(), queue = [], waitingBox = new WeakMap();
  let running = 0, timer = 0;
  const watcher = new IntersectionObserver(list => {
    for (const e of list) if (e.isIntersecting) { watcher.unobserve(e.target); queue.push([e.target, ...waitingBox.get(e.target)]); }
    clearTimeout(timer); timer = setTimeout(pump, 80);
  });
  function pump() {
    while (running < 3 && queue.length && session) {
      const batch = queue.splice(0, 12);
      running++;
      call('photos', { studentIds: batch.map(b => b[1].studentId) }).then(out => batch.forEach(([box, s, size]) => {
        const data = out.photos[s.studentId];
        if (data) { pics.set(s.photo, 'data:image/jpeg;base64,' + data); fill(box, s, size); }
      })).catch(() => {}).finally(() => { running--; pump(); });
    }
  }
  const fullName = s => { const c = s.claim || s; return (c.firstName || s.firstName) + ' ' + (c.lastName || s.lastName) + (c.nickname ? ' (' + c.nickname + ')' : ''); };
  function fill(box, s, size) {
    box.replaceChildren(h('button', { class: 'facebtn', type: 'button', 'aria-label': 'ดูรูปใหญ่ของ ' + fullName(s), onclick: () => {
      const drop = h('button', { class: 'btn ghost', type: 'button', onclick: () => confirm('ลบรูปของ ' + s.firstName + '? นักเรียนใส่รูปใหม่เองได้') && act(drop, 'dropStudentPhoto', { studentId: s.studentId }, 'ลบรูปแล้ว').then(() => document.getElementById('viewer').close()) }, 'ลบรูปนี้');
      window.CB.popup(h('div', { class: 'center' }, h('img', { class: 'bigface', src: pics.get(s.photo), alt: 'รูปของ ' + fullName(s) }), h('h2', null, fullName(s)), h('p', null, roomName(s.roomId) + ' เลขที่ ' + (s.number || '-') + ' · รหัส ' + s.studentCode), drop));
    } }, photoImg(pics.get(s.photo), size, 'รูปของ ' + fullName(s))));
  }
  function face(s, size) {
    const box = h('span', { class: 'face' }, avatar((s.claim || s).avatar, size));
    if (!s.photo) return box;
    if (pics.has(s.photo)) fill(box, s, size);
    else { waitingBox.set(box, [s, size]); watcher.observe(box); }
    return box;
  }
  const requests = () => students.filter(s => s.status === 'active' && s.request);

  async function enter(token) {
    session = token; sessionStorage.setItem(KEY, session);
    await refresh();
  }

  /* ---------- เข้าด้วย LINE ของครู ---------- */
  const inLine = () => !!window.liff && window.liff.isInClient();
  /* ทิ้งการล็อกอิน LINE ที่ค้างในเบราว์เซอร์ คนที่ใช้เครื่องต่อจะได้กดเข้าแทนครูไม่ได้ */
  const leaveLine = () => { if (!inLine()) window.liff.logout(); };
  let lineReady = null;
  const initLine = () => lineReady = lineReady || (async () => {
    if (!window.liff || !window.CB_CONFIG.LIFF_ID) throw new Error('โหลดระบบ LINE ไม่สำเร็จ ลองใหม่ หรือใช้รหัสครูด้านล่าง');
    await window.liff.init({ liffId: window.CB_CONFIG.LIFF_ID });
  })().catch(e => { lineReady = null; throw e; });

  async function lineEnter() {
    await initLine();
    if (window.liff.isLoggedIn()) return lineCheck();
    // LINE พากลับหน้าแรกของเว็บก่อน แล้ว SDK ส่งต่อมาหน้านี้พร้อม ?line=1
    window.liff.login({ redirectUri: location.origin + location.pathname + '?line=1' });
  }

  async function lineCheck(shown) {
    const idToken = window.liff.getIDToken();
    if (!idToken) throw new Error('ตั้งค่า LINE ยังไม่ครบ (ไม่มีสิทธิ์ openid)');
    let out;
    try { out = await api('teacherLine', { idToken }); }
    catch (e) {
      if (e.code === 'line_token') {
        leaveLine();
        return loginView(inLine() ? 'การเข้าสู่ระบบหมดอายุ ปิดหน้านี้แล้วเปิดจาก LINE อีกครั้งนะคะ' : 'การเข้าสู่ระบบ LINE หมดอายุ กดปุ่มอีกครั้งนะคะ');
      }
      if (e.code === 'forbidden') { leaveLine(); return loginView('บัญชี LINE นี้ไม่ใช่บัญชีของคุณครูค่ะ'); }
      throw e;
    }
    if (out.pair) return pairView(out.pair, shown);
    leaveLine();
    await enter(out.session);
  }

  /* ครั้งแรกครั้งเดียว: เลขบนจอต้องตรงกับเลขที่ครูใส่ใน Apps Script จึงจะเข้าได้ */
  function pairView(pair, shown) {
    const until = new Date(Date.now() + pair.seconds * 1000).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
    const done = h('button', { class: 'btn big', onclick: () => busy(done, () => lineCheck(pair.number)) }, 'ยืนยันแล้ว เข้าห้องพักครู');
    if (shown) toast(shown === pair.number ? 'ยังไม่ได้ยืนยันเลขนี้ใน Apps Script ค่ะ' : 'เลขเดิมหมดเวลาแล้ว ใช้เลขใหม่นี้นะคะ', true);
    app.replaceChildren(h('section', { class: 'card center narrow' }, h('img', { class: 'mascot', src: 'assets/ui/mascot/book.png', alt: 'คุณครูถือหนังสือ' }),
      h('h1', null, 'ยืนยันว่าเป็นคุณครู'), h('p', null, 'ทำครั้งเดียว ครั้งต่อไปกด LINE แล้วเข้าได้เลย'),
      h('output', { class: 'pairno', 'aria-label': 'เลขยืนยัน ' + pair.number }, pair.number.slice(0, 3) + ' ' + pair.number.slice(3)),
      h('p', { class: 'hint' }, 'ใช้ได้ถึง ' + until + ' น. ใช้เฉพาะเลขบนจอของครูเอง อย่าใช้เลขที่คนอื่นส่งมา'),
      h('ol', { class: 'steps' }, h('li', null, 'เปิดชีต ClassBuddy ฐานข้อมูล > ส่วนขยาย > Apps Script'), h('li', null, 'การตั้งค่าโปรเจกต์ > พร็อพเพอร์ตี้ของสคริปต์ เพิ่ม ', h('b', null, 'PAIR_NUMBER'), ' เป็นเลขนี้'), h('li', null, 'กลับหน้าโค้ด เลือก ', h('b', null, 'confirmTeacherLine'), ' แล้วกดเรียกใช้')),
      done, h('button', { class: 'btn ghost', onclick: () => { leaveLine(); loginView(); } }, 'ย้อนกลับ')));
  }

  function loginView(note) {
    const code = field('รหัสครู', { type: 'password', autocomplete: 'current-password', required: true });
    const button = h('button', { class: 'btn', type: 'submit' }, 'เข้าด้วยรหัสครู');
    const line = h('button', { class: 'btn big', onclick: () => busy(line, lineEnter) }, 'เข้าด้วย LINE ของครู');
    app.replaceChildren(h('section', { class: 'card center narrow' },
      h('img', { class: 'mascot', src: 'assets/ui/mascot/book.png', alt: 'คุณครูถือหนังสือ' }), h('h1', null, 'สวัสดีค่ะคุณครู'),
      note ? h('p', { class: 'errors', role: 'alert' }, note) : h('p', null, 'กดปุ่มเดียว ไม่ต้องพิมพ์รหัส'), line,
      h('details', { class: 'bycode' }, h('summary', null, 'เข้าด้วย LINE ไม่ได้ ใช้รหัสครู'), h('form', { onsubmit: e => {
        e.preventDefault();
        busy(button, async () => enter((await api('teacherLogin', { code: code.input.value })).session));
      } }, code.el, button))));
  }

  async function refresh() {
    [info, students] = await Promise.all([call('overview'), call('listStudents')]);
    document.getElementById('termLabel').textContent = 'ภาคเรียนที่ ' + info.term.term + '/' + info.term.year;
    tabs.hidden = false; logoutBtn.hidden = false;
    draw();
  }

  let drawTurn = 0;
  async function draw() {
    const mine = ++drawTurn;
    const waiting = students.filter(s => s.linkStatus === 'pending' && s.status === 'active').length + requests().length;
    tabs.replaceChildren(...TABS.map(([id, label]) => h('button', { class: 'tab tab-' + id, 'aria-current': id === tab ? 'page' : null, onclick: () => { tab = id; draw(); } },
      label, id === 'pending' && waiting ? h('b', { class: 'count' }, waiting) : null)));
    const view = views[tab];
    let nodes = view();
    if (nodes && nodes.then) {
      app.replaceChildren(h('p', { class: 'loading' }, 'กำลังโหลด…'));
      try { nodes = await nodes; }
      catch (e) { if (e.code === 'auth') return; nodes = [h('section', { class: 'card center' }, h('p', null, e.message), h('button', { class: 'btn', onclick: draw }, 'ลองใหม่'))]; }
    }
    // กดแท็บอื่นระหว่างรอ หรือออกจากระบบแล้ว ไม่ต้องวาดทับ
    if (mine === drawTurn && info) app.replaceChildren(...[].concat(nodes).filter(Boolean));
  }

  /* ---------- ภาพรวม ---------- */
  function overview() {
    const stat = (n, label, cls) => h('div', { class: 'stat ' + cls }, h('strong', null, n), h('span', null, label));
    const max = Math.max(1, ...info.rooms.map(r => r.count));
    return [
      ...window.CB.T.overviewExtras.map(fn => fn()),
      h('div', { class: 'stats' }, stat(info.total, 'นักเรียน', 's1'), stat(info.rooms.filter(r => r.count).length, 'ห้องที่มีนักเรียน', 's2'), stat(info.linked, 'เชื่อม LINE แล้ว', 's3'), stat(info.pending, 'รออนุมัติ', 's4')),
      h('section', { class: 'card' }, h('h2', null, 'จำนวนนักเรียนรายห้อง'),
        info.total ? h('div', { class: 'bars' }, info.rooms.filter(r => r.active).map(r => h('div', { class: 'bar' }, h('span', null, r.name), h('progress', { max, value: r.count }), h('b', null, r.count))))
          : h('p', null, 'ยังไม่มีรายชื่อ เริ่มที่แท็บ “นำเข้ารายชื่อ” ได้เลยค่ะ'))
    ];
  }

  /* ---------- นักเรียน ---------- */
  function filtered() {
    const q = filters.q.trim().toLowerCase();
    return students.filter(s => (filters.archived ? s.status === 'archived' : s.status === 'active')
      && (!filters.room || s.roomId === filters.room)
      && (!q || [s.studentCode, s.firstName, s.lastName, s.nickname].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => a.roomId.localeCompare(b.roomId, 'th', { numeric: true }) || (+a.number || 999) - (+b.number || 999));
  }

  function studentsView() {
    const body = h('tbody'), summary = h('p', { class: 'hint' });
    const fill = () => {
      const rows = filtered();
      summary.textContent = rows.length + ' คน';
      body.replaceChildren(...rows.map(s => h('tr', null,
        h('td', null, roomName(s.roomId)), h('td', null, s.number || '-'), h('td', null, s.studentCode),
        h('td', { class: 'name' }, face(s, 'md'), s.firstName + ' ' + s.lastName + (s.nickname ? ' (' + s.nickname + ')' : '')),
        h('td', null, h('span', { class: 'tag ' + (s.linkStatus || 'none') }, s.linkStatus === 'approved' ? 'เชื่อมแล้ว' : s.linkStatus === 'pending' ? 'รออนุมัติ' : 'ยังไม่เชื่อม')),
        h('td', { class: 'actions' }, s.status === 'archived'
          ? [h('button', { class: 'btn small', onclick: e => act(e.currentTarget, 'setStudentStatus', { studentId: s.studentId, status: 'active' }, 'นำกลับแล้ว') }, 'นำกลับ'),
            h('button', { class: 'btn small ghost', onclick: e => {
              const code = prompt('ลบข้อมูลทั้งหมดของ ' + s.firstName + ' ' + s.lastName + ' ถาวร (รูป งาน คะแนน เช็กชื่อ ของสะสม)\nพิมพ์รหัสนักเรียน ' + s.studentCode + ' เพื่อยืนยัน');
              if (code !== null) act(e.currentTarget, 'eraseStudent', { studentId: s.studentId, confirm: code }, 'ลบข้อมูลถาวรแล้ว');
            } }, 'ลบถาวร')]
          : [h('button', { class: 'btn small ghost', onclick: () => editStudent(s) }, 'แก้ไข'),
            s.linkStatus === 'approved' && h('button', { class: 'btn small ghost', onclick: e => confirm('ยกเลิกการเชื่อม LINE ของ ' + s.firstName + '?') && act(e.currentTarget, 'decideLinks', { studentIds: [s.studentId], decision: 'remove' }, 'ยกเลิกการเชื่อมแล้ว') }, 'ยกเลิก LINE'),
            h('button', { class: 'btn small ghost', onclick: e => confirm('นำ ' + s.firstName + ' ออกจากรายชื่อ? (ข้อมูลยังเก็บไว้ นำกลับได้)') && act(e.currentTarget, 'setStudentStatus', { studentId: s.studentId, status: 'archived' }, 'นำออกแล้ว') }, 'นำออก')]))));
    };
    const room = select('ห้อง', [['', 'ทุกห้อง'], ...roomOptions()], filters.room);
    room.input.addEventListener('change', () => { filters.room = room.input.value; fill(); });
    const q = field('ค้นหา', { type: 'search', placeholder: 'ชื่อ ชื่อเล่น หรือรหัส', value: filters.q });
    q.input.addEventListener('input', () => { filters.q = q.input.value; fill(); });
    const arch = h('input', { type: 'checkbox', checked: filters.archived, onchange: e => { filters.archived = e.target.checked; fill(); } });
    fill();
    return [h('section', { class: 'card' },
      h('div', { class: 'toolbar' }, room.el, q.el, h('button', { class: 'btn', onclick: () => editStudent() }, '+ เพิ่มนักเรียน'), h('button', { class: 'btn ghost', onclick: exportCsv }, 'ส่งออก CSV')),
      h('label', { class: 'check' }, arch, 'ดูคนที่นำออกแล้ว'), summary,
      h('div', { class: 'scroll' }, h('table', { class: 'people' }, h('thead', null, h('tr', null, ['ห้อง', 'เลขที่', 'รหัส', 'ชื่อ', 'LINE', ''].map(t => h('th', null, t)))), body)))];
  }

  async function act(button, action, data, done) {
    await busy(button, async () => {
      const out = await call(action, data);
      toast(out && out.skipped && out.skipped.length ? 'บางคนทำไม่ได้ — ' + out.skipped.join(', ') : done, out && out.skipped && out.skipped.length > 0);
      await refresh();
    });
  }

  function editStudent(s) {
    const code = field('รหัสนักเรียน', { maxlength: 12, value: s ? s.studentCode : '', required: true });
    const first = field('ชื่อ', { maxlength: 60, value: s ? s.firstName : '', required: true });
    const last = field('นามสกุล', { maxlength: 60, value: s ? s.lastName : '', required: true });
    const nick = field('ชื่อเล่น', { maxlength: 30, value: s ? s.nickname : '' });
    const room = select('ห้อง', roomOptions(), s && s.roomId ? s.roomId : filters.room || undefined);
    const number = field('เลขที่', { maxlength: 2, inputmode: 'numeric', value: s ? s.number : '', required: true });
    const save = h('button', { class: 'btn', type: 'submit' }, 'บันทึก');
    dlg.replaceChildren(h('form', { onsubmit: e => {
      e.preventDefault();
      busy(save, async () => {
        await call('saveStudent', { studentId: s && s.studentId, studentCode: code.input.value.trim(), firstName: first.input.value, lastName: last.input.value, nickname: nick.input.value, roomId: room.input.value, number: number.input.value.trim() });
        dlg.close(); toast('บันทึกแล้ว'); await refresh();
      });
    } }, h('h2', null, s ? 'แก้ไขนักเรียน' : 'เพิ่มนักเรียน'), code.el, first.el, last.el, nick.el, h('div', { class: 'row2' }, room.el, number.el),
      h('div', { class: 'row2' }, save, h('button', { class: 'btn ghost', type: 'button', onclick: () => dlg.close() }, 'ยกเลิก'))));
    dlg.showModal();
  }

  const HEAD = ['รหัสนักเรียน', 'เลขที่', 'ชื่อ', 'นามสกุล', 'ชื่อเล่น', 'ห้อง'];
  function download(name, rows) {
    const cell = v => { let t = String(v == null ? '' : v); if (/^[=+\-@]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    const url = URL.createObjectURL(new Blob(['﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = h('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function exportCsv() {
    download('classbuddy-students-' + info.term.termId + '.csv', [HEAD, ...filtered().map(s => [s.studentCode, s.number, s.firstName, s.lastName, s.nickname, roomName(s.roomId)])]);
  }

  /* ---------- รออนุมัติ ---------- */
  function pendingView() {
    const list = students.filter(s => s.linkStatus === 'pending' && s.status === 'active'), asks = requests();
    const askCard = asks.length ? h('section', { class: 'card' }, h('h2', null, 'คำขอจากนักเรียน'), asks.map(askRow)) : null;
    if (!list.length && askCard) return [askCard];
    if (!list.length) return [h('section', { class: 'card center' }, h('img', { class: 'mascot', src: 'assets/ui/mascot/sleep.png', alt: 'น้องเล็กนอน' }), h('p', null, 'ไม่มีคนรออนุมัติ เล็กขอนอนต่อนะ'))];
    const matched = list.filter(s => s.claim && s.claim.matched && !s.conflict);
    return [askCard, h('section', { class: 'card' },
      h('p', { class: 'hint' }, '“ตรงกับรายชื่อ” แปลว่าข้อมูลที่กรอกถูกต้อง แต่เพื่อนที่รู้ข้อมูลกันก็กรอกได้ ให้ดูชื่อบัญชี LINE หรือให้อนุมัติในคาบต่อหน้าเจ้าตัว'),
      matched.length ? h('button', { class: 'btn', onclick: e => act(e.currentTarget, 'decideLinks', { studentIds: matched.map(s => s.studentId), decision: 'approve' }, 'อนุมัติแล้ว') }, 'อนุมัติคนที่ตรงกับรายชื่อทั้งหมด (' + matched.length + ')') : null,
      list.map(s => {
        const c = s.claim || {};
        return h('article', { class: 'claim' }, face(s, 'lg'),
          h('div', null, h('b', null, (c.firstName || s.firstName) + ' ' + (c.lastName || s.lastName) + ' (' + (c.nickname || '-') + ')'),
            h('p', null, 'รหัส ' + s.studentCode + ' · ' + roomName(c.roomId) + ' เลขที่ ' + c.number),
            s.photo ? null : h('p', { class: 'hint' }, 'ยังไม่ได้ใส่รูป'),
            c.lineName ? h('p', { class: 'hint' }, 'ชื่อบัญชี LINE: ' + c.lineName) : null,
            s.conflict ? h('p', { class: 'errors' }, 'มีอีกบัญชีพยายามใช้รหัสนี้ โปรดถามเจ้าตัวก่อนอนุมัติ') : null,
            h('span', { class: 'tag ' + (c.matched ? 'approved' : 'pending') }, c.matched ? 'ตรงกับรายชื่อ' : s.source === 'self' ? 'ไม่มีในรายชื่อ' : 'ข้อมูลไม่ตรง: ในระบบคือ ' + s.firstName + ' ' + s.lastName + ' ' + roomName(s.roomId) + ' เลขที่ ' + s.number)),
          h('div', { class: 'actions' },
            h('button', { class: 'btn small', onclick: e => act(e.currentTarget, 'decideLinks', { studentIds: [s.studentId], decision: 'approve' }, 'อนุมัติแล้ว') }, 'อนุมัติ'),
            h('button', { class: 'btn small ghost', onclick: e => act(e.currentTarget, 'decideLinks', { studentIds: [s.studentId], decision: 'remove' }, 'ปฏิเสธแล้ว') }, 'ปฏิเสธ')));
      }))];
  }

  /* คำขอแก้ไขหรือลบข้อมูลที่นักเรียนส่งมา */
  function askRow(s) {
    const r = s.request, was = { firstName: s.firstName, lastName: s.lastName, studentCode: s.studentCode, number: s.number, roomId: s.roomId };
    const LABEL = { firstName: 'ชื่อ', lastName: 'นามสกุล', studentCode: 'รหัส', number: 'เลขที่', roomId: 'ห้อง' };
    const text = (k, v) => k === 'roomId' ? roomName(v) : v || '-';
    const decide = (kind, approve, done) => e => {
      const data = { studentId: s.studentId, kind, approve };
      if (kind === 'erase' && approve) {
        data.confirm = prompt('ลบข้อมูลทั้งหมดของ ' + s.firstName + ' ' + s.lastName + ' ถาวร (รูป งาน คะแนน เช็กชื่อ ของสะสม)\nพิมพ์รหัสนักเรียน ' + s.studentCode + ' เพื่อยืนยัน');
        if (data.confirm === null) return;
      }
      act(e.currentTarget, 'decideRequest', data, done);
    };
    const row = (title, body, ...buttons) => h('article', { class: 'claim' }, face(s, 'lg'), h('div', null, h('b', null, fullName(s)), h('p', null, title), body), h('div', { class: 'actions' }, buttons));
    return [r.edit && row('ขอแก้ข้อมูล', h('ul', { class: 'diff' }, Object.keys(LABEL).filter(k => r.edit[k] !== was[k]).map(k => h('li', null, LABEL[k] + ': ' + text(k, was[k]) + ' → ', h('b', null, text(k, r.edit[k]))))),
        h('button', { class: 'btn small', onclick: decide('edit', true, 'แก้ข้อมูลแล้ว') }, 'ยืนยัน'), h('button', { class: 'btn small ghost', onclick: decide('edit', false, 'ไม่รับคำขอแล้ว') }, 'ไม่รับ')),
      r.erase && row('ขอลบข้อมูลทั้งหมด เมื่อ ' + window.CB.thDate(r.erase), h('p', { class: 'hint' }, 'ยืนยันแล้วจะลบรูป งาน คะแนน และเช็กชื่ออย่างถาวร'),
        h('button', { class: 'btn small danger', onclick: decide('erase', true, 'ลบข้อมูลถาวรแล้ว') }, 'ลบถาวร'), h('button', { class: 'btn small ghost', onclick: decide('erase', false, 'ไม่รับคำขอแล้ว') }, 'ไม่ลบ'))];
  }

  /* ---------- นำเข้า ---------- */
  function parseTable(text) {
    const clean = window.CB.parseDelimited(text);
    if (clean[0] && clean[0][0].replace('\ufeff', '').trim() === HEAD[0]) clean.shift();
    return clean.map(r => ({ studentCode: (r[0] || '').replace('\ufeff', '').trim(), number: (r[1] || '').trim(), firstName: (r[2] || '').trim(), lastName: (r[3] || '').trim(), nickname: (r[4] || '').trim(), room: (r[5] || '').trim() }));
  }

  function importView() {
    const area = h('textarea', { rows: 10, placeholder: 'คัดลอกจาก Excel หรือ Google Sheets มาวางที่นี่\n' + HEAD.join('\t') });
    const file = h('input', { type: 'file', accept: '.csv,.tsv,.txt', onchange: async e => {
      const f = e.target.files[0];
      if (!f) return;
      const bytes = await f.arrayBuffer();
      let text;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
      catch (_) { text = new TextDecoder('windows-874').decode(bytes); } // CSV จาก Excel ภาษาไทย
      area.value = text; result.replaceChildren();
    } });
    const result = h('div');
    const check = h('button', { class: 'btn', onclick: () => busy(check, async () => {
      const rows = parseTable(area.value);
      if (!rows.length) return toast('ยังไม่มีข้อมูล', true);
      const r = await call('importStudents', { rows, dryRun: true });
      const go = h('button', { class: 'btn', onclick: () => busy(go, async () => {
        const done = await call('importStudents', { rows });
        if (done.errorCount) return toast('ข้อมูลเปลี่ยนไป กรุณาตรวจใหม่', true);
        toast('นำเข้าแล้ว เพิ่ม ' + done.added + ' อัปเดต ' + done.updated);
        tab = 'students'; await refresh();
      }) }, 'ยืนยันนำเข้า');
      result.replaceChildren(h('p', null, 'เพิ่มใหม่ ' + r.added + ' คน · อัปเดต ' + r.updated + ' คน · มีปัญหา ' + r.errorCount + ' รายการ'),
        r.errorCount ? h('ul', { class: 'errors' }, r.errors.map(x => h('li', null, (x.line ? 'แถว ' + x.line + ': ' : '') + x.message))) : go);
    }) }, 'ตรวจข้อมูล');
    area.addEventListener('input', () => result.replaceChildren());
    return [h('section', { class: 'card' }, h('h2', null, 'นำเข้ารายชื่อ ภาคเรียน ' + info.term.term + '/' + info.term.year),
      h('p', null, 'ลำดับคอลัมน์: ' + HEAD.join(' · ') + ' (ห้องเขียนเป็น ม.6/1 หรือ 6/1)'),
      h('button', { class: 'btn ghost small', onclick: () => download('classbuddy-template.csv', [HEAD]) }, 'ดาวน์โหลดแบบฟอร์ม'),
      h('label', { class: 'field' }, h('span', null, 'เลือกไฟล์ CSV'), file), area, check, result)];
  }

  /* ---------- ลิงก์ลงทะเบียนรายห้อง ---------- */
  async function copyInvite(room) {
    const id = window.CB_CONFIG.LIFF_ID;
    if (!id) return toast('ยังไม่ได้ตั้งค่า LIFF จึงยังสร้างลิงก์ไม่ได้', true);
    const text = 'นักเรียน ' + room.name + ' ลงทะเบียนเข้าห้องเรียน ClassBuddy ได้ที่ลิงก์นี้\nhttps://liff.line.me/' + id + '?room=' + room.roomId;
    try { await navigator.clipboard.writeText(text); toast('คัดลอกแล้ว นำไปวางในโน้ตของกลุ่ม ' + room.name); }
    catch (e) { window.prompt('คัดลอกข้อความนี้', text); }
  }

  /* ---------- ตั้งค่า ---------- */
  function settingsView() {
    const term = select('ภาคเรียนที่ใช้งาน', info.terms.map(t => [t.termId, t.term + '/' + t.year]), info.term.termId);
    const use = h('button', { class: 'btn', onclick: () => act(use, 'setCurrentTerm', { termId: term.input.value }, 'เปลี่ยนภาคเรียนแล้ว') }, 'ใช้ภาคเรียนนี้');
    const year = field('ปีการศึกษา (พ.ศ.)', { value: info.term.year, maxlength: 4, inputmode: 'numeric' });
    const no = select('ภาคเรียน', [['1', '1'], ['2', '2'], ['3', '3']], '1');
    const copy = h('input', { type: 'checkbox' });
    const make = h('button', { class: 'btn', onclick: () => confirm('เปิดภาคเรียนใหม่และเปลี่ยนไปใช้ทันที?') && act(make, 'createTerm', { year: year.input.value, term: no.input.value, copyStudents: copy.checked }, 'เปิดภาคเรียนใหม่แล้ว') }, 'เปิดภาคเรียนใหม่');
    const backup = h('button', { class: 'btn', onclick: () => busy(backup, async () => { const r = await call('backupNow'); toast('สำรองแล้ว: ' + r.name); }) }, 'สำรองข้อมูลตอนนี้');
    const log = h('div', { class: 'scroll' });
    const showLog = h('button', { class: 'btn ghost', onclick: () => busy(showLog, async () => {
      const rows = await call('listAudit');
      log.replaceChildren(h('table', null, h('tbody', null, rows.map(r => h('tr', null, [r.at.replace('T', ' '), r.actor, r.action, r.detail].map(v => h('td', null, v)))))));
    }) }, 'ดูประวัติการแก้ไข');
    return [
      ...window.CB.T.settingsExtras.map(fn => fn()),
      h('section', { class: 'card' }, h('h2', null, 'ปีการศึกษาและภาคเรียน'), h('p', { class: 'hint' }, 'ข้อมูลภาคเรียนเดิมยังเก็บอยู่ครบ'), term.el, use,
        h('h3', null, 'เปิดภาคเรียนใหม่'), h('div', { class: 'row2' }, year.el, no.el), h('label', { class: 'check' }, copy, 'ยกรายชื่อและเลขที่จากภาคเรียนปัจจุบันมาด้วย'), make),
      h('section', { class: 'card' }, h('h2', null, 'ห้องเรียนที่เปิดใช้'), h('div', { class: 'rooms' }, info.rooms.map(r => h('label', { class: 'check' },
        h('input', { type: 'checkbox', checked: r.active, onchange: async e => {
          try { await call('setRoomActive', { roomId: r.roomId, active: e.target.checked }); await refresh(); }
          catch (err) { toast(err.message, true); e.target.checked = r.active; }
        } }), r.name)))),
      h('section', { class: 'card' }, h('h2', null, 'ลิงก์ลงทะเบียนของแต่ละห้อง'), h('p', { class: 'hint' }, 'กดห้องเพื่อคัดลอกข้อความ แล้ววางในโน้ตหรือประกาศของกลุ่ม LINE ห้องนั้น'),
        info.rooms.filter(r => r.active).map(r => h('button', { class: 'btn small ghost', onclick: () => copyInvite(r) }, r.name))),
      h('section', { class: 'card' }, h('h2', null, 'สำรองข้อมูลและประวัติ'), h('p', { class: 'hint' }, 'ระบบสำรองให้อัตโนมัติทุกคืน เก็บ 30 ชุดล่าสุดใน Google Drive'), backup, showLog, log)
    ];
  }

  const views = { overview, students: studentsView, pending: pendingView, import: importView, settings: settingsView };
  /* โมดูลอื่นเพิ่มแท็บได้: addTab('id', 'ชื่อ', ฟังก์ชันวาด, วางก่อนแท็บไหน) */
  window.CB.T = {
    call, refresh, draw, roomName, roomOptions, views, overviewExtras: [], settingsExtras: [], dlg,
    get info() { return info; }, get students() { return students; }, get tab() { return tab; },
    open(id) { tab = id; draw(); window.scrollTo(0, 0); },
    addTab(id, label, view, before) {
      const at = TABS.findIndex(t => t[0] === before);
      TABS.splice(at < 0 ? TABS.length : at, 0, [id, label]);
      views[id] = view;
    }
  };

  window.addEventListener('DOMContentLoaded', () => {
    if (session) return refresh().catch(e => { if (session) loginView(); toast(e.message, true); });
    // เพิ่งกลับมาจากหน้า LINE หรือเปิดอยู่ใน LINE: เข้าต่อให้เลย นอกนั้นรอครูกดปุ่มเอง
    const back = new URLSearchParams(location.search).get('line');
    if (back) history.replaceState(null, '', location.pathname);
    if (back === 'fail') return loginView('ยังไม่ได้เข้าสู่ระบบ LINE กดปุ่มอีกครั้งนะคะ');
    if (!inLine() && !back) return loginView();
    app.replaceChildren(h('p', { class: 'loading' }, 'กำลังเข้าด้วย LINE…'));
    initLine().then(() => window.liff.isLoggedIn() ? lineCheck() : loginView()).catch(e => { loginView(); toast(e.message, true); });
  });
})();
