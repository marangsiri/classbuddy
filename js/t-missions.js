/* หน้าครู: วิชา ภารกิจ ตรวจงาน ประกาศ และตารางคะแนน Excel */
(function () {
  'use strict';
  const { h, toast, busy, field, select, thDate, status, tag, fileList, linkList, copy, liffLink, prepare, save } = window.CB;
  const T = window.CB.T;
  const COLORS = [['yellow', 'เหลือง'], ['pink', 'ชมพู'], ['sky', 'ฟ้า'], ['mint', 'มิ้นต์'], ['orange', 'ส้ม']];
  let subjects = [], missions = [], filterSubject = '';

  const newId = () => 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const fetchFile = id => T.call('teacherFile', { fileId: id });
  const load = async () => { [subjects, missions] = await Promise.all([T.call('listSubjects'), T.call('listMissions')]); };
  const paint = (...nodes) => { document.getElementById('app').replaceChildren(...nodes.filter(Boolean)); window.scrollTo(0, 0); };
  const back = () => T.open('missions');
  const backButton = () => h('button', { class: 'btn small ghost', type: 'button', onclick: back }, '← กลับไปรายการภารกิจ');
  const subjectOf = id => subjects.find(s => s.subjectId === id) || { name: '-', color: 'yellow', rooms: [], students: [] };
  const audienceText = x => [x.rooms.map(T.roomName).join(' '), x.students.length ? 'รายคน ' + x.students.length + ' คน' : ''].filter(Boolean).join(' + ') || '-';

  /* เลือกทั้งห้อง และ/หรือ เลือกรายคน */
  function audience(rooms, students) {
    const chosen = new Set(students);
    const boxes = T.info.rooms.filter(r => r.active || rooms.includes(r.roomId)).map(r => h('input', { type: 'checkbox', value: r.roomId, checked: rooms.includes(r.roomId) }));
    const names = boxes.map(b => T.roomName(b.value));
    const count = h('span', { class: 'hint' });
    const list = h('div', { class: 'members' });
    const q = h('input', { type: 'search', placeholder: 'ค้นหาชื่อ รหัส หรือห้อง', 'aria-label': 'ค้นหานักเรียน' });
    const tell = () => { count.textContent = ' เลือกรายคนแล้ว ' + chosen.size + ' คน'; };
    const fill = () => {
      const k = q.value.trim().toLowerCase();
      const found = T.students.filter(s => s.status === 'active' && s.roomId && (!k || [s.studentCode, s.firstName, s.lastName, s.nickname, T.roomName(s.roomId)].join(' ').toLowerCase().includes(k)));
      list.replaceChildren(...found.slice(0, 80).map(s => h('label', { class: 'check' },
        h('input', { type: 'checkbox', checked: chosen.has(s.studentId), onchange: e => { e.target.checked ? chosen.add(s.studentId) : chosen.delete(s.studentId); tell(); } }),
        T.roomName(s.roomId) + ' เลขที่ ' + s.number + ' ' + s.firstName + ' ' + s.lastName)),
        ...(found.length > 80 ? [h('p', { class: 'hint' }, 'แสดง 80 คนแรก พิมพ์ค้นหาเพื่อหาคนอื่น')] : []));
    };
    q.addEventListener('input', fill); tell(); fill();
    const el = h('div', { class: 'field' }, h('span', null, 'ห้องที่ได้รับ'),
      h('div', { class: 'rooms' }, boxes.map((b, i) => h('label', { class: 'check' }, b, names[i]))),
      h('details', null, h('summary', null, 'เลือกนักเรียนรายคนเพิ่ม', count), q, list));
    return {
      el, get rooms() { return boxes.filter(b => b.checked).map(b => b.value); }, get students() { return [...chosen]; },
      set(r, s) { boxes.forEach(b => { b.checked = r.includes(b.value); }); chosen.clear(); s.forEach(x => chosen.add(x)); tell(); fill(); }
    };
  }

  /* ---------- รายการ ---------- */
  async function view() {
    await load();
    const active = subjects.filter(s => s.status === 'active');
    if (filterSubject && !subjects.some(s => s.subjectId === filterSubject)) filterSubject = '';
    const pick = select('แสดงภารกิจของ', [['', 'ทุกวิชา'], ...subjects.map(s => [s.subjectId, s.name])], filterSubject);
    const list = h('div');
    const showArchived = h('input', { type: 'checkbox', onchange: () => fill() });
    const fill = () => {
      const rows = missions.filter(m => (!filterSubject || m.subjectId === filterSubject) && (showArchived.checked || m.status === 'open'));
      list.replaceChildren(...(rows.length ? rows.map(row) : [h('p', { class: 'hint' }, 'ยังไม่มีภารกิจ')]));
    };
    pick.input.addEventListener('change', () => { filterSubject = pick.input.value; fill(); });
    fill();
    return [
      h('section', { class: 'card' }, h('h2', null, 'วิชาที่สอน'),
        active.length ? h('div', { class: 'subjects' }, active.map(s => h('article', { class: 'chip c-' + s.color },
          h('b', null, (s.code ? s.code + ' ' : '') + s.name), h('p', { class: 'hint' }, audienceText(s)),
          h('button', { class: 'btn small ghost', onclick: () => subjectForm(s) }, 'แก้ไข'),
          h('button', { class: 'btn small ghost', onclick: e => exportScores(e.currentTarget, s) }, 'คะแนน Excel'),
          h('button', { class: 'btn small ghost', onclick: e => confirm('จัดเก็บวิชา ' + s.name + '? ภารกิจและคะแนนยังอยู่') && act(e.currentTarget, 'setSubjectStatus', { subjectId: s.subjectId, status: 'archived' }, 'จัดเก็บแล้ว') }, 'จัดเก็บ'))))
          : h('p', null, 'สร้างวิชาแรกก่อน แล้วจึงสั่งภารกิจได้ค่ะ'),
        h('button', { class: 'btn', onclick: () => subjectForm() }, '+ เพิ่มวิชา'),
        subjects.some(s => s.status === 'archived') ? h('details', null, h('summary', null, 'วิชาที่จัดเก็บ'), subjects.filter(s => s.status === 'archived').map(s => h('p', null, s.name + ' ',
          h('button', { class: 'btn small ghost', onclick: e => act(e.currentTarget, 'setSubjectStatus', { subjectId: s.subjectId, status: 'active' }, 'นำกลับแล้ว') }, 'นำกลับ'),
          h('button', { class: 'btn small ghost', onclick: e => exportScores(e.currentTarget, s) }, 'คะแนน Excel')))) : null),
      h('section', { class: 'card' }, h('h2', null, 'ภารกิจ'),
        h('div', { class: 'toolbar' }, pick.el, h('button', { class: 'btn', disabled: !active.length, onclick: () => missionForm() }, '+ สร้างภารกิจ')),
        h('label', { class: 'check' }, showArchived, 'แสดงที่จัดเก็บแล้ว'), list)
    ];
  }

  async function act(button, action, data, done) {
    await busy(button, async () => { await T.call(action, data); toast(done); await T.draw(); });
  }

  function row(m) {
    const s = subjectOf(m.subjectId);
    return h('article', { class: 'mrow c-' + s.color },
      h('div', null, h('p', { class: 'subject' }, s.name + ' · ' + audienceText(m) + (m.kind === 'group' ? ' · งานกลุ่ม' : '') + (m.category === 'report' ? ' · รายงาน' : '') + (m.status === 'archived' ? ' · จัดเก็บแล้ว' : '')),
        h('b', null, m.title),
        h('p', { class: 'meta' }, (m.dueAt ? 'กำหนด ' + thDate(m.dueAt) : 'ไม่มีกำหนด') + ' · คะแนนเต็ม ' + m.maxScore + ' · ส่ง ' + m.sent + '/' + m.total,
          m.waiting ? h('span', { class: 'tag pending' }, 'รอตรวจ ' + m.waiting) : null)),
      h('div', { class: 'actions' },
        h('button', { class: 'btn small', onclick: () => board(m.missionId) }, 'ตรวจงาน'),
        h('button', { class: 'btn small ghost', onclick: () => announce(m) }, 'ประกาศ LINE'),
        h('button', { class: 'btn small ghost', onclick: () => missionForm(m) }, 'แก้ไข'),
        h('button', { class: 'btn small ghost', onclick: () => missionForm(m, true) }, 'ทำสำเนา'),
        h('button', { class: 'btn small ghost', onclick: e => act(e.currentTarget, 'setMissionStatus', { missionId: m.missionId, status: m.status === 'open' ? 'archived' : 'open' }, m.status === 'open' ? 'จัดเก็บแล้ว นักเรียนส่งไม่ได้' : 'เปิดรับอีกครั้ง') }, m.status === 'open' ? 'จัดเก็บ' : 'เปิดรับ')));
  }

  function announce(m) {
    const s = subjectOf(m.subjectId), link = liffLink({ page: 'missions', m: m.missionId });
    const text = ['📌 ภารกิจใหม่ วิชา' + s.name, m.title, m.kind === 'group' ? 'งานกลุ่ม (ส่งคนเดียวแทนกลุ่ม)' : 'งานเดี่ยว',
      m.maxScore ? 'คะแนนเต็ม ' + m.maxScore : '', m.dueAt ? 'ส่งภายใน ' + thDate(m.dueAt) : '', link ? 'เปิดดูและส่งงาน: ' + link : ''].filter(Boolean).join('\n');
    copy(text, link ? 'คัดลอกแล้ว นำไปวางในกลุ่ม LINE ได้เลย' : 'คัดลอกแล้ว (ยังไม่มีลิงก์ เพราะยังไม่ได้ตั้งค่า LIFF)');
  }

  /* ---------- ฟอร์มวิชา ---------- */
  function subjectForm(s) {
    const code = field('รหัสวิชา (ถ้ามี)', { maxlength: 12, value: s ? s.code : '' });
    const name = field('ชื่อวิชา', { maxlength: 60, value: s ? s.name : '', required: true });
    const color = select('สีประจำวิชา', COLORS, s ? s.color : 'yellow');
    const who = audience(s ? s.rooms : [], s ? s.students : []);
    const button = h('button', { class: 'btn', type: 'submit' }, 'บันทึกวิชา'), requestId = newId();
    paint(backButton(), h('form', { class: 'card', onsubmit: e => {
      e.preventDefault();
      busy(button, async () => {
        await T.call('saveSubject', { requestId, subjectId: s && s.subjectId, code: code.input.value, name: name.input.value, color: color.input.value, rooms: who.rooms, students: who.students });
        toast('บันทึกวิชาแล้ว'); back();
      });
    } }, h('h2', null, s ? 'แก้ไขวิชา' : 'เพิ่มวิชา'), h('div', { class: 'row2' }, code.el, color.el), name.el, who.el, button));
  }

  /* ---------- ฟอร์มภารกิจ ---------- */
  function missionForm(m, duplicate) {
    const editing = m && !duplicate;
    const active = subjects.filter(s => s.status === 'active' || (m && s.subjectId === m.subjectId));
    const subject = select('วิชา', active.map(s => [s.subjectId, s.name]), m ? m.subjectId : filterSubject && active.some(s => s.subjectId === filterSubject) ? filterSubject : active[0].subjectId);
    const first = subjectOf(subject.input.value);
    const who = audience(m ? m.rooms : first.rooms, m ? m.students : first.students);
    subject.input.addEventListener('change', () => { const s = subjectOf(subject.input.value); who.set(s.rooms, s.students); });
    const title = field('ชื่อภารกิจ', { maxlength: 100, value: m ? m.title + (duplicate ? ' (สำเนา)' : '') : '', required: true });
    const detail = h('textarea', { rows: 6, maxlength: 3000, class: 'wraptext' });
    detail.value = m ? m.detail : '';
    const links = h('textarea', { rows: 2, placeholder: 'บรรทัดละ 1 ลิงก์' });
    links.value = m ? m.links.join('\n') : '';
    const kind = select('รูปแบบ', [['solo', 'งานเดี่ยว'], ['group', 'งานกลุ่ม']], m ? m.kind : 'solo');
    const category = select('หมวดคะแนน', [['work', 'งานทั่วไป'], ['report', 'รายงาน']], m ? m.category : 'work');
    const max = field('คะแนนเต็ม', { type: 'number', min: 0, max: 1000, value: m ? m.maxScore : 10, required: true });
    const due = field('กำหนดส่ง (เว้นว่างได้)', { type: 'datetime-local', value: m && !duplicate ? m.dueAt : '' });
    const exp = field('EXP', { type: 'number', min: 0, max: 500, value: m ? m.exp : 20 });
    const stars = field('ดาว', { type: 'number', min: 0, max: 20, value: m ? m.stars : 1 });
    const hearts = field('หัวใจ', { type: 'number', min: 0, max: 20, value: m ? m.hearts : 1 });
    const kept = (m ? m.files : []).map(f => ({ f, box: h('input', { type: 'checkbox', checked: true }) }));
    const picker = h('input', { type: 'file', multiple: true, accept: 'image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt' });
    const uploaded = new Map();
    const requestId = newId();
    const button = h('button', { class: 'btn big', type: 'submit' }, editing ? 'บันทึกการแก้ไข' : 'สร้างภารกิจ');
    paint(backButton(), h('form', { class: 'card', onsubmit: e => {
      e.preventDefault();
      busy(button, async () => {
        const keep = kept.filter(k => k.box.checked).map(k => k.f.fileId), files = [...picker.files];
        if (keep.length + files.length > 5) throw new Error('แนบไฟล์ได้ไม่เกิน 5 ไฟล์');
        if (!who.rooms.length && !who.students.length) throw new Error('เลือกห้องหรือนักเรียนก่อน');
        for (const f of files) if (!uploaded.has(f)) uploaded.set(f, (await T.call('teacherUpload', await prepare(f))).fileId);
        await T.call('saveMission', {
          requestId,
          missionId: editing ? m.missionId : '', subjectId: subject.input.value, title: title.input.value, detail: detail.value,
          links: links.value, kind: kind.input.value, category: category.input.value, maxScore: max.input.value, dueAt: due.input.value,
          exp: exp.input.value, stars: stars.input.value, hearts: hearts.input.value,
          fileIds: keep.concat(files.map(f => uploaded.get(f))), rooms: who.rooms, students: who.students
        });
        toast(editing ? 'บันทึกแล้ว' : 'สร้างภารกิจแล้ว กด “ประกาศ LINE” เพื่อคัดลอกข้อความ'); back();
      });
    } }, h('h2', null, editing ? 'แก้ไขภารกิจ' : duplicate ? 'ทำสำเนาภารกิจ' : 'สร้างภารกิจ'),
      subject.el, title.el, h('label', { class: 'field' }, h('span', null, 'คำสั่งงาน'), detail),
      h('div', { class: 'row2' }, kind.el, category.el), h('div', { class: 'row2' }, max.el, due.el),
      h('div', { class: 'row3' }, exp.el, stars.el, hearts.el),
      h('label', { class: 'field' }, h('span', null, 'ลิงก์ประกอบ'), links),
      kept.length ? h('div', { class: 'field' }, h('span', null, 'ไฟล์แนบเดิม'), kept.map(k => h('label', { class: 'check' }, k.box, k.f.name))) : null,
      h('label', { class: 'field' }, h('span', null, 'แนบรูปหรือเอกสาร (ไฟล์ละไม่เกิน 5 MB สูงสุด 5 ไฟล์)'), picker),
      who.el, button));
  }

  /* ---------- ตรวจงาน ---------- */
  let boardData = null, boardFilter = { room: '', state: '' };

  async function board(missionId) {
    paint(h('p', { class: 'loading' }, 'กำลังโหลด…'));
    try { boardData = await T.call('missionBoard', { missionId }); }
    catch (e) { toast(e.message, true); return back(); }
    drawBoard();
  }

  const stateOf = r => status(r.submission, boardData.mission.dueAt, boardData.now);
  const boardRows = () => boardData.rows.filter(r => (!boardFilter.room || r.roomId === boardFilter.room) && (!boardFilter.state || stateOf(r)[0] === boardFilter.state));

  function drawBoard() {
    const m = boardData.mission;
    const rooms = [...new Set(boardData.rows.map(r => r.roomId))];
    if (!rooms.includes(boardFilter.room)) boardFilter.room = '';
    const room = select('ห้อง', [['', 'ทุกห้อง'], ...rooms.map(r => [r, T.roomName(r)])], boardFilter.room);
    const state = select('สถานะ', [['', 'ทุกสถานะ'], ['pending', 'รอตรวจ'], ['passed', 'ผ่าน'], ['revise', 'ต้องแก้ไข'], ['none', 'ยังไม่ส่ง'], ['overdue', 'เกินกำหนด']], boardFilter.state);
    const body = h('tbody'), summary = h('p', { class: 'hint' });
    const fill = () => {
      const rows = boardRows();
      const count = k => rows.filter(r => stateOf(r)[0] === k).length;
      summary.textContent = rows.length + ' คน · รอตรวจ ' + count('pending') + ' · ผ่าน ' + count('passed') + ' · ต้องแก้ ' + count('revise') + ' · ยังไม่ส่ง ' + (count('none') + count('overdue'));
      body.replaceChildren(...rows.map(r => h('tr', null, h('td', null, T.roomName(r.roomId)), h('td', null, r.number),
        h('td', null, r.firstName + ' ' + r.lastName + (r.submission && r.submission.group ? ' · กลุ่ม' : '')), h('td', null, tag(stateOf(r))),
        h('td', null, r.submission && r.submission.score !== null ? r.submission.score + '/' + m.maxScore : '-'),
        h('td', null, h('button', { class: 'btn small' + (r.submission && r.submission.status === 'submitted' ? '' : ' ghost'), onclick: () => grade(r) }, r.submission ? 'เปิดตรวจ' : 'ให้คะแนน')))));
    };
    room.input.addEventListener('change', () => { boardFilter.room = room.input.value; fill(); });
    state.input.addEventListener('change', () => { boardFilter.state = state.input.value; fill(); });
    fill();
    const nag = () => {
      const late = boardRows().filter(r => !r.submission || r.submission.status === 'revise').length;
      const link = liffLink({ page: 'submit', m: m.missionId });
      copy(['🐶 เล็กมาตามงานแล้วนะ: ' + m.title, m.dueAt ? 'กำหนดส่ง ' + thDate(m.dueAt) : '', 'ยังค้างอยู่ ' + late + ' คน ใครยังไม่ส่งรีบหน่อยน้า', link].filter(Boolean).join('\n'), 'คัดลอกข้อความตามงานแล้ว (ไม่มีรายชื่อคนค้าง)');
    };
    paint(backButton(), h('section', { class: 'card' }, h('h2', null, m.title),
      h('p', { class: 'meta' }, 'คะแนนเต็ม ' + m.maxScore + (m.dueAt ? ' · กำหนด ' + thDate(m.dueAt) : '')),
      h('div', { class: 'toolbar' }, room.el, state.el, h('button', { class: 'btn ghost', onclick: nag }, 'ข้อความตามงาน')), summary,
      h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, ['ห้อง', 'เลขที่', 'ชื่อ', 'สถานะ', 'คะแนน', ''].map(t => h('th', null, t)))), body))));
  }

  function grade(r) {
    const m = boardData.mission, sub = r.submission, dlg = T.dlg;
    const score = field('คะแนน (เต็ม ' + m.maxScore + ')', { type: 'number', min: 0, max: m.maxScore, step: 'any', inputmode: 'decimal', value: sub && sub.score !== null ? sub.score : '' });
    const feedback = h('textarea', { rows: 3, maxlength: 1000, class: 'wraptext' });
    feedback.value = sub ? sub.feedback : '';
    const team = r.groupId ? boardData.rows.filter(x => x.groupId === r.groupId) : [];
    const whole = h('input', { type: 'checkbox', checked: true });
    const next = () => boardRows().find(x => x.studentId !== r.studentId && x.submission && x.submission.status === 'submitted' && (!r.groupId || x.groupId !== r.groupId));
    const send = (button, verdict) => busy(button, async () => {
      const following = next();
      await T.call('gradeSubmission', { missionId: m.missionId, studentId: r.studentId, status: verdict, version: sub ? sub.version : 0, score: score.input.value, feedback: feedback.value, wholeGroup: !!r.groupId && whole.checked });
      toast(verdict === 'passed' ? 'บันทึกคะแนนแล้ว' : 'ส่งกลับให้แก้แล้ว');
      boardData = await T.call('missionBoard', { missionId: m.missionId });
      dlg.close(); drawBoard();
      const again = following && boardData.rows.find(x => x.studentId === following.studentId);
      if (again) grade(again);
    });
    const passBtn = h('button', { class: 'btn', type: 'button', onclick: () => send(passBtn, 'passed') }, 'ให้คะแนน / ผ่าน');
    const fixBtn = h('button', { class: 'btn ghost', type: 'button', onclick: () => send(fixBtn, 'revise') }, 'ส่งกลับแก้ไข');
    const reset = sub ? h('button', { class: 'btn ghost small', type: 'button', onclick: () => confirm('ยกเลิกการส่ง' + (team.length > 1 ? 'ของทั้งกลุ่ม' : '') + '? คำตอบและคะแนนจะถูกเอาออก') && busy(reset, async () => {
      await T.call('resetSubmission', { missionId: m.missionId, studentId: r.studentId });
      boardData = await T.call('missionBoard', { missionId: m.missionId });
      dlg.close(); drawBoard(); toast('ยกเลิกการส่งแล้ว');
    }) }, 'ยกเลิกการส่ง') : null;
    dlg.replaceChildren(h('form', { onsubmit: e => e.preventDefault() },
      h('h2', null, r.firstName + ' ' + r.lastName), h('p', { class: 'hint' }, T.roomName(r.roomId) + ' เลขที่ ' + r.number), h('p', null, tag(stateOf(r))),
      sub ? h('div', { class: 'answer' },
        sub.submittedAt ? h('p', { class: 'hint' }, 'ส่งเมื่อ ' + thDate(sub.submittedAt) + ' · ครั้งที่ ' + sub.version) : null,
        sub.text ? h('p', { class: 'pre' }, sub.text) : null, linkList(sub.links), fileList(sub.files, fetchFile)) : h('p', null, 'ยังไม่ส่งในระบบ ให้คะแนนงานที่ส่งในห้องได้'),
      team.length > 1 ? h('label', { class: 'check' }, whole, 'ให้ผลเดียวกันทั้งกลุ่ม (' + team.map(x => x.nickname || x.firstName).join(', ') + ')') : null,
      score.el, h('label', { class: 'field' }, h('span', null, 'ข้อความถึงนักเรียน'), feedback),
      passBtn, fixBtn, reset, h('button', { class: 'btn ghost small', type: 'button', onclick: () => dlg.close() }, 'ปิด')));
    if (!dlg.open) dlg.showModal();
  }

  /* ---------- ส่งออกคะแนน ---------- */
  async function exportScores(button, subject) {
    await busy(button, async () => {
      const t = await T.call('scoreTable', { subjectId: subject.subjectId });
      if (!t.rooms.length) return toast('วิชานี้ยังไม่มีรายชื่อนักเรียน', true);
      const full = m => m.reduce((s, x) => s + x.maxScore, 0);
      const sheets = t.rooms.map(r => ({
        name: r.name.replace('/', '-'), head: 3, widths: [7, 14, 28, ...r.missions.map(() => 16), 14, 12],
        rows: [['วิชา ' + (t.subject.code ? t.subject.code + ' ' : '') + t.subject.name + ' ห้อง ' + r.name + ' ภาคเรียน ' + t.term.term + '/' + t.term.year],
          ['คะแนนเต็ม: รายงาน ' + full(r.missions.filter(m => m.category === 'report')) + ' · รวม ' + full(r.missions)],
          ['เลขที่', 'รหัสนักเรียน', 'ชื่อ-นามสกุล', ...r.missions.map(m => m.title + ' (' + m.maxScore + ')'), 'คะแนนรายงาน', 'คะแนนรวม'], ...r.rows.map(s => [s.number, s.studentCode, s.name, ...s.cells, s.report, s.total])]
      }));
      save('คะแนน ' + subject.name.replace(/[\\/:*?"<>|]/g, '-') + ' ' + t.term.termId + '.xlsx', window.CB.xlsx(sheets));
      toast('สร้างไฟล์ Excel แล้ว');
    });
  }

  T.addTab('missions', 'ภารกิจ', view, 'import');
})();
