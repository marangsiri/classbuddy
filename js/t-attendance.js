/* หน้าครู: เช็กชื่อ สถิติ กลุ่มเสี่ยง และตัวเลขแดชบอร์ด */
(function () {
  'use strict';
  const { h, toast, busy, field, select, thDate, save } = window.CB;
  const T = window.CB.T;
  const STATUS = [['present', 'มา'], ['late', 'สาย'], ['absent', 'ขาด'], ['sick', 'ลาป่วย'], ['errand', 'ลากิจ']];
  const LEVEL = { red: 'แดง', yellow: 'เหลือง', green: 'เขียว' };
  const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
  const pick = { room: '', date: '', period: '1', part: 'roll' };
  let timer = null;

  const pctText = p => p === null ? '-' : p + '%';
  const box = () => h('div');

  async function view() {
    clearInterval(timer);
    const body = box();
    const parts = [['roll', 'เช็กชื่อ'], ['stats', 'สถิติ'], ['risk', 'กลุ่มเสี่ยง']];
    const menu = h('div', { class: 'subtabs' });
    const open = async id => {
      clearInterval(timer);
      pick.part = id;
      menu.replaceChildren(...parts.map(([k, label]) => h('button', { class: 'tab', 'aria-current': k === id ? 'page' : null, onclick: () => open(k) }, label)));
      body.replaceChildren(h('p', { class: 'loading' }, 'กำลังโหลด…'));
      try { const nodes = await ({ roll, stats, risk }[id])(); if (pick.part === id) body.replaceChildren(...[].concat(nodes).filter(Boolean)); }
      catch (e) { body.replaceChildren(h('p', { class: 'errors' }, e.message)); }
    };
    open(pick.part);
    return [menu, body];
  }

  /* ---------- เช็กชื่อ ---------- */
  function roll() {
    const rooms = T.roomOptions();
    if (!rooms.length) return h('p', null, 'ยังไม่ได้เปิดใช้ห้องเรียน');
    if (!rooms.some(r => r[0] === pick.room)) pick.room = rooms[0][0];
    pick.date = pick.date || today();
    const room = select('ห้อง', rooms, pick.room);
    const date = field('วันที่', { type: 'date', max: today(), value: pick.date });
    const period = select('คาบ', Array.from({ length: 12 }, (_, i) => [String(i + 1), 'คาบ ' + (i + 1)]), pick.period);
    const list = box(), codeBox = box();
    let marks = {}, dirty = false, turn = 0;
    const key = () => ({ roomId: pick.room, date: pick.date, period: pick.period });

    async function load() {
      clearInterval(timer);
      const mine = ++turn;
      list.replaceChildren(h('p', { class: 'loading' }, 'กำลังโหลด…')); codeBox.replaceChildren();
      let data;
      try { data = await T.call('attRoster', key()); }
      catch (e) { list.replaceChildren(h('p', { class: 'errors' }, e.message)); return; }
      if (mine !== turn) return;
      marks = {}; dirty = false;
      const counter = h('p', { class: 'hint' });
      const tell = () => { const n = k => data.rows.filter(r => (marks[r.studentId] || r.status) === k).length; counter.textContent = data.rows.length + ' คน · ' + STATUS.map(s => s[1] + ' ' + n(s[0])).join(' · ') + (dirty ? ' · ยังไม่ได้บันทึก' : ''); };
      const rows = data.rows.map(r => {
        const group = h('div', { class: 'marks', role: 'radiogroup', 'aria-label': r.name });
        const paint = () => [...group.children].forEach(b => b.setAttribute('aria-checked', String(b.dataset.s === (marks[r.studentId] || r.status))));
        STATUS.forEach(([k, label]) => group.append(h('button', { type: 'button', role: 'radio', class: 'mark m-' + k, 'data-s': k, onclick: () => { marks[r.studentId] = k; dirty = true; paint(); tell(); } }, label)));
        paint();
        return { r, paint, el: h('div', { class: 'rollrow' }, h('span', null, r.number + '. ' + r.name + (r.nickname ? ' (' + r.nickname + ')' : '') + (r.method === 'code' ? ' · ใช้รหัส' : '')), group) };
      });
      const all = h('button', { class: 'btn ghost small', onclick: () => { rows.forEach(x => { if (!x.r.status && !marks[x.r.studentId]) { marks[x.r.studentId] = 'present'; x.paint(); dirty = true; } }); tell(); } }, 'ที่เหลือ “มา” ทั้งหมด');
      const absent = h('button', { class: 'btn ghost small', onclick: () => { rows.forEach(x => { if (!x.r.status && !marks[x.r.studentId]) { marks[x.r.studentId] = 'absent'; x.paint(); dirty = true; } }); tell(); } }, 'ที่เหลือ “ขาด” ทั้งหมด');
      const saveBtn = h('button', { class: 'btn big', onclick: () => busy(saveBtn, async () => {
        const out = await T.call('attSave', Object.assign(key(), { marks, seen: Object.fromEntries(data.rows.map(r => [r.studentId, r.status])) }));
        toast(out.kept ? 'บันทึกแล้ว ' + out.saved + ' รายการ · ไม่ทับ ' + out.kept + ' คนที่เช็กเข้ามาระหว่างนั้น ตรวจอีกครั้ง' : 'บันทึกแล้ว ' + out.saved + ' รายการ', out.kept > 0); await load();
      }) }, 'บันทึกการเช็กชื่อ');
      tell();
      list.replaceChildren(counter, ...(data.rows.length ? [all, absent, ...rows.map(x => x.el), saveBtn] : [h('p', null, 'ห้องนี้ยังไม่มีรายชื่อ')]));
      drawCode(data.session);
    }

    /* รหัสเช็กชื่อ หมดอายุเอง */
    function drawCode(session) {
      clearInterval(timer);
      if (pick.date !== today()) return codeBox.replaceChildren();
      if (!session) {
        const minutes = field('เปิดรหัสกี่นาที', { type: 'number', min: 1, max: 60, value: 10 });
        const late = field('หลังกี่นาทีนับว่าสาย', { type: 'number', min: 0, max: 60, value: 5 });
        const b = h('button', { class: 'btn', onclick: () => busy(b, async () => { drawCode(await T.call('attOpen', Object.assign(key(), { minutes: minutes.input.value, lateMinutes: late.input.value }))); }) }, 'เปิดรหัสให้นักเรียนเช็กชื่อ');
        return codeBox.replaceChildren(h('details', null, h('summary', null, 'ให้นักเรียนเช็กชื่อเองด้วยรหัส'), h('div', { class: 'row2' }, minutes.el, late.el), b));
      }
      const end = Date.now() + session.seconds * 1000;
      const left = h('p');
      const tick = () => { const s = Math.max(0, Math.round((end - Date.now()) / 1000)); left.textContent = s ? 'หมดอายุใน ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : 'รหัสหมดอายุแล้ว'; if (!s) clearInterval(timer); };
      const close = h('button', { class: 'btn ghost small', onclick: () => { if (!keep()) busy(close, async () => { await T.call('attClose', key()); await load(); }); } }, 'ปิดรหัสและดูผล');
      const refresh = h('button', { class: 'btn ghost small', onclick: () => { if (!keep()) load(); } }, 'ดูว่าใครเช็กแล้ว');
      codeBox.replaceChildren(h('div', { class: 'codebox' }, h('p', null, 'รหัสเช็กชื่อ (ให้นักเรียนกรอกที่หน้า “ห้องฉัน”)'), h('strong', null, session.code), left, refresh, close));
      tick(); timer = setInterval(() => { if (!codeBox.isConnected) return clearInterval(timer); tick(); }, 1000);
    }

    const keep = () => dirty && !confirm('มีการติ๊กที่ยังไม่บันทึก จะทิ้งหรือไม่?');
    const change = () => {
      if (keep()) { room.input.value = pick.room; date.input.value = pick.date; period.input.value = pick.period; return; }
      pick.room = room.input.value; pick.date = date.input.value || today(); pick.period = period.input.value; load();
    };
    [room, date, period].forEach(f => f.input.addEventListener('change', change));
    load();
    return h('section', { class: 'card' }, h('h2', null, 'เช็กชื่อรายคาบ'), h('div', { class: 'toolbar' }, room.el, date.el, period.el), codeBox, list);
  }

  /* ---------- สถิติ ---------- */
  function stats() {
    const room = select('ห้อง', [['', 'ทุกห้อง'], ...T.roomOptions()], '');
    const from = field('ตั้งแต่', { type: 'date' }), to = field('ถึง', { type: 'date' });
    const out = box();
    const show = h('button', { class: 'btn', onclick: () => busy(show, load) }, 'แสดง');
    async function load() {
      const d = await T.call('attStats', { roomId: room.input.value, from: from.input.value, to: to.input.value });
      const head = ['ห้อง', 'เลขที่', 'รหัส', 'ชื่อ', ...STATUS.map(s => s[1]), '% เข้าเรียน'];
      const rows = d.rows.map(r => [T.roomName(r.roomId), Number(r.number), r.studentCode, r.name, ...STATUS.map(s => r.counts[s[0]]), r.pct === null ? '' : r.pct]);
      const excel = () => { save('เข้าเรียน ' + T.info.term.termId + '.xlsx', window.CB.xlsx([{ name: 'เข้าเรียน', head: 1, widths: [9, 7, 14, 28, 7, 7, 7, 9, 9, 12], rows: [head, ...rows] }])); toast('สร้างไฟล์ Excel แล้ว'); };
      out.replaceChildren(...[
        h('p', null, 'บันทึกทั้งหมด ' + d.total.total + ' คน-คาบ · เข้าเรียน ' + pctText(d.pct)),
        d.months.length ? h('ul', null, d.months.map(m => h('li', null, thDate(m.month + '-01').replace(/^1 /, '') + ': ' + pctText(m.pct) + ' (' + m.counts.total + ' คน-คาบ)'))) : null,
        h('button', { class: 'btn ghost', onclick: excel }, 'ส่งออก Excel'), h('button', { class: 'btn ghost', onclick: () => window.print() }, 'พิมพ์ / บันทึก PDF'),
        h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, head.map(x => h('th', null, x)))), h('tbody', null, rows.map(r => h('tr', null, r.map(v => h('td', null, v)))))))].filter(Boolean));
    }
    load().catch(e => toast(e.message, true));
    return h('section', { class: 'card printable' }, h('h2', null, 'สถิติการเข้าเรียน'), h('div', { class: 'toolbar' }, room.el, from.el, to.el, show), h('p', { class: 'hint' }, '% เข้าเรียน = (มา + สาย) ÷ คาบที่บันทึกทั้งหมด'), out);
  }

  /* ---------- กลุ่มเสี่ยง (ครูเท่านั้น) ---------- */
  async function risk() {
    const d = await T.call('riskList');
    const s = d.settings;
    const f = [['riskYellow', 'เหลืองเมื่อเข้าเรียนต่ำกว่า %'], ['riskRed', 'แดงเมื่อต่ำกว่า %'], ['missingYellow', 'เหลืองเมื่องานค้าง (ชิ้น)'], ['missingRed', 'แดงเมื่องานค้าง (ชิ้น)']].map(([k, label]) => [k, field(label, { type: 'number', min: 0, value: s[k] })]);
    const keep = h('button', { class: 'btn', onclick: () => busy(keep, async () => { await T.call('saveSettings', Object.fromEntries(f.map(([k, x]) => [k, x.input.value]))); toast('บันทึกเกณฑ์แล้ว'); T.draw(); }) }, 'บันทึกเกณฑ์');
    const card = r => {
      const note = h('textarea', { rows: 2, class: 'wraptext', placeholder: 'ติดตามอย่างไร' }), result = h('textarea', { rows: 1, class: 'wraptext', placeholder: 'ผลการติดตาม (ถ้ามี)' });
      const add = h('button', { class: 'btn small', onclick: () => busy(add, async () => { await T.call('addFollowup', { studentId: r.studentId, note: note.value, result: result.value }); toast('บันทึกการติดตามแล้ว'); T.draw(); }) }, 'บันทึก');
      return h('article', { class: 'riskrow lv-' + r.level },
        h('b', null, T.roomName(r.roomId) + ' เลขที่ ' + r.number + ' ' + r.name),
        h('p', null, h('span', { class: 'tag lv' }, 'ระดับ' + LEVEL[r.level]), ' เข้าเรียน ' + pctText(r.pct) + ' · งานค้าง ' + r.missing),
        r.followups.map(x => h('p', { class: 'hint pre' }, thDate(x.at) + ' — ' + x.note + (x.result ? ' → ' + x.result : ''))),
        h('details', null, h('summary', null, 'เพิ่มบันทึกติดตาม'), note, result, add));
    };
    return [
      h('section', { class: 'card' }, h('h2', null, 'นักเรียนที่ควรติดตาม'), h('p', { class: 'hint' }, 'หน้านี้เห็นเฉพาะคุณครู นักเรียนไม่เห็นระดับความเสี่ยง'),
        d.rows.length ? d.rows.map(card) : h('p', null, 'ตอนนี้ไม่มีนักเรียนเข้าเกณฑ์เสี่ยง')),
      h('section', { class: 'card' }, h('h2', null, 'เกณฑ์ของฉัน'), h('div', { class: 'row2' }, f[0][1].el, f[1][1].el), h('div', { class: 'row2' }, f[2][1].el, f[3][1].el), keep)
    ];
  }

  T.addTab('attendance', 'เช็กชื่อ', view, 'import');

  /* ตัวเลขประจำวันในหน้าภาพรวม */
  T.overviewExtras.push(() => {
    const el = h('section', { class: 'card' }, h('p', { class: 'loading' }, 'กำลังโหลดภาพรวมวันนี้…'));
    T.call('dashboard').then(d => {
      const tile = (n, label, cls, go) => h('button', { class: 'stat ' + cls, onclick: go }, h('strong', null, n), h('span', null, label));
      const to = (tab, part) => () => { if (part) pick.part = part; T.open(tab); };
      const extra = [];
      if (d.words !== undefined) extra.push(tile(d.words, 'เรียนคำศัพท์วันนี้', 's1', to('words')), tile(d.hatched, 'ไข่ฟักสะสม', 's2', to('words')));
      el.replaceChildren(...[h('h2', null, 'สิ่งที่ต้องดูวันนี้'), h('div', { class: 'stats' },
        tile(d.waiting, 'งานรอตรวจ', 's4', to('missions')), tile(d.missing, 'งานค้าง (คน-ชิ้น)', 's2', to('attendance', 'risk')),
        tile(d.red, 'กลุ่มเสี่ยงสีแดง (สีเหลืองอีก ' + d.yellow + ')', 's1', to('attendance', 'risk')),
        tile(d.today.total ? d.today.present + d.today.late + '/' + d.today.total : '–', d.today.total ? 'มาเรียนวันนี้' : 'วันนี้ยังไม่ได้เช็กชื่อ', 's3', to('attendance', 'stats')), extra),
        d.topWrong && d.topWrong.length ? h('p', null, 'คำที่ตอบผิดบ่อย: ' + d.topWrong.map(w => w.word + ' (' + w.count + ')').join(', ')) : null,
        h('button', { class: 'btn ghost small', onclick: () => window.print() }, 'พิมพ์ / บันทึก PDF')].filter(Boolean));
    }).catch(e => el.replaceChildren(h('p', { class: 'errors' }, e.message)));
    return el;
  });
})();
