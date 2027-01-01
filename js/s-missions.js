/* หน้านักเรียน: ภารกิจ ส่งงาน เช็กงานและคะแนน */
(function () {
  'use strict';
  const { h, toast, busy, field, thDate, status, tag, fileList, linkList, prepare } = window.CB;
  const S = window.CB.S;
  let data = null;

  const load = async () => (data = await S.call('myMissions'));
  const st = m => status(m.submission, m.dueAt, data.now);
  const todo = m => m.status === 'open' && (!m.submission || m.submission.status === 'revise');
  const byDue = (a, b) => (a.dueAt || '9999').localeCompare(b.dueAt || '9999');
  const file = id => S.call('myFile', { fileId: id });

  const NAG = ['งานยังไม่ส่งอีกเหรอ เดี๋ยวงับเลย!', 'โฮ่ง! เล็กมาตามงานแล้วนะ', 'งานไม่เดิน แต่เล็กเดินมาทวงแล้ว', 'ส่งงานเถอะ เล็กจะได้ไปนอน!'];
  const PRAISE = ['ส่งครบแล้ว ครูภูมิใจมากเลย!', 'ไม่มีงานค้าง น้องหมาตรวจแล้ว ผ่าน!', 'เคลียร์หมดแล้ว พักได้เลยนะ'];

  function head() {
    const left = data.missions.filter(todo).length;
    return h('section', { class: 'nag' }, S.mascot(left ? 'dogs' : 'cheer', ''),
      S.bubble(left ? S.pick(NAG) + ' (ค้าง ' + left + ' งาน)' : data.missions.length ? S.pick(PRAISE) : 'ยังไม่มีภารกิจ รอคุณครูก่อนนะ'));
  }

  function card(m) {
    const s = st(m);
    return h('button', { class: 'card mission c-' + m.subject.color, onclick: () => S.show(...detail(m)) },
      h('span', { class: 'subject' }, m.subject.name + (m.kind === 'group' ? ' · งานกลุ่ม' : '')),
      h('b', null, m.title),
      h('span', { class: 'meta' }, tag(s), m.dueAt ? ' กำหนด ' + thDate(m.dueAt) : ' ไม่มีกำหนด', m.maxScore ? ' · ' + m.maxScore + ' คะแนน' : ''));
  }

  function reward(m) {
    const bits = [m.exp && 'EXP ' + m.exp, m.stars && 'ดาว ' + m.stars, m.hearts && 'หัวใจ ' + m.hearts].filter(Boolean);
    return bits.length ? h('p', { class: 'hint' }, 'รางวัลเมื่อผ่าน: ' + bits.join(' · ') + ' · เหรียญ 10') : h('p', { class: 'hint' }, 'รางวัลเมื่อผ่าน: เหรียญ 10');
  }

  function detail(m) {
    const sub = m.submission, s = st(m);
    const canSend = m.status === 'open' && (!sub || sub.status !== 'passed');
    return [
      h('button', { class: 'btn small ghost', onclick: () => S.go(S.page, '') }, '← กลับ'),
      h('section', { class: 'card' }, h('p', { class: 'subject' }, m.subject.name), h('h1', null, m.title),
        h('p', null, tag(s), m.dueAt ? ' กำหนดส่ง ' + thDate(m.dueAt) : ' ไม่มีกำหนดส่ง'),
        h('p', null, (m.kind === 'group' ? 'งานกลุ่ม ส่งคนเดียวแทนทั้งกลุ่ม' : 'งานเดี่ยว') + (m.maxScore ? ' · คะแนนเต็ม ' + m.maxScore : '')),
        m.detail ? h('p', { class: 'pre' }, m.detail) : null, linkList(m.links), fileList(m.files, file), reward(m)),
      sub && h('section', { class: 'card note' }, h('h2', null, 'งานที่ส่งแล้ว' + (sub.version > 1 ? ' (ครั้งที่ ' + sub.version + ')' : '')),
        sub.score !== null ? h('p', { class: 'score' }, 'คะแนน ' + sub.score + ' / ' + m.maxScore) : null,
        sub.feedback ? h('p', { class: 'pre' }, 'ครูบอกว่า: ' + sub.feedback) : null,
        m.members.length ? h('p', null, 'สมาชิก: ' + m.members.join(', ')) : null,
        sub.submittedAt ? h('p', { class: 'hint' }, 'ส่งเมื่อ ' + thDate(sub.submittedAt)) : h('p', { class: 'hint' }, 'คุณครูบันทึกคะแนนงานในห้องให้'),
        sub.text ? h('p', { class: 'pre' }, sub.text) : null, linkList(sub.links), fileList(sub.files, file)),
      canSend ? form(m) : h('p', { class: 'hint center' }, sub && sub.status === 'passed' ? 'ผ่านแล้ว ไม่ต้องส่งเพิ่ม' : 'ภารกิจนี้ปิดรับแล้ว')
    ].filter(Boolean);
  }

  function form(m) {
    const sub = m.submission;
    const text = h('textarea', { rows: 5, maxlength: 5000, class: 'wraptext', placeholder: 'พิมพ์คำตอบหรือข้อความถึงคุณครู' });
    text.value = sub ? sub.text : '';
    const links = h('textarea', { rows: 2, placeholder: 'วางลิงก์ Drive หรือเว็บ (บรรทัดละ 1 ลิงก์)' });
    links.value = sub ? sub.links.join('\n') : '';
    const picker = h('input', { type: 'file', multiple: true, accept: 'image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt' });
    const kept = (sub ? sub.files : []).map(f => ({ f, box: h('input', { type: 'checkbox', checked: true }) }));
    const uploaded = new Map(); // ส่งพลาดแล้วกดใหม่ ไม่ต้องอัปไฟล์ซ้ำ
    let requestId = '', lastSent = ''; // เปลี่ยนเนื้อหาเมื่อไร ใช้รหัสคำขอใหม่
    const members = h('div', { class: 'members' });
    const chosen = () => [...members.querySelectorAll('input:checked')].map(x => x.value);
    if (m.kind === 'group' && !sub) {
      const loadMates = h('button', { class: 'btn small ghost', type: 'button', onclick: () => busy(loadMates, async () => {
        const list = await S.call('classmates', { missionId: m.missionId });
        members.replaceChildren(...(list.length ? list.map(x => h('label', { class: 'check' }, h('input', { type: 'checkbox', value: x.studentId }), 'เลขที่ ' + x.number + ' ' + x.name)) : [h('p', { class: 'hint' }, 'ไม่มีเพื่อนที่เลือกได้แล้ว')]));
      }) }, 'เลือกสมาชิกกลุ่ม');
      members.append(loadMates);
    }
    const button = h('button', { class: 'btn big', type: 'submit' }, sub ? 'ส่งงานแก้ไข' : 'ส่งงาน');
    return h('form', { class: 'card', onsubmit: e => {
      e.preventDefault();
      busy(button, async () => {
        const keep = kept.filter(k => k.box.checked).map(k => k.f.fileId);
        const files = [...picker.files];
        if (keep.length + files.length > 5) throw new Error('แนบไฟล์ได้ไม่เกิน 5 ไฟล์');
        if (!text.value.trim() && !links.value.trim() && !keep.length && !files.length) throw new Error('ใส่ข้อความ ลิงก์ หรือไฟล์อย่างน้อยหนึ่งอย่าง');
        if (m.kind === 'group' && !sub && !chosen().length && !confirm('ยังไม่ได้เลือกสมาชิก จะส่งในชื่อตัวเองคนเดียว?')) return;
        for (let i = 0; i < files.length; i++) {
          if (uploaded.has(files[i])) continue;
          button.textContent = 'กำลังอัปไฟล์ ' + (i + 1) + '/' + files.length;
          uploaded.set(files[i], (await S.call('upload', await prepare(files[i]))).fileId);
        }
        button.textContent = 'กำลังส่ง…';
        const payload = { missionId: m.missionId, text: text.value, links: links.value, fileIds: keep.concat(files.map(f => uploaded.get(f))), members: chosen() };
        const now_ = JSON.stringify(payload);
        if (now_ !== lastSent) { lastSent = now_; requestId = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
        const out = await S.call('submit', Object.assign(payload, { requestId }));
        toast(out.late ? 'ส่งแล้ว (ส่งช้ากว่ากำหนด) รอคุณครูตรวจนะ' : 'ส่งงานแล้ว เก่งมาก! รอคุณครูตรวจนะ');
        await load();
        const now = data.missions.find(x => x.missionId === m.missionId);
        S.show(...(now ? detail(now) : [head()]));
      });
    } }, h('h2', null, sub ? 'แก้ไขและส่งใหม่' : 'ส่งงาน'),
      m.kind === 'group' && !sub ? h('div', { class: 'field' }, h('span', null, 'สมาชิกกลุ่ม (ไม่ต้องเลือกตัวเอง)'), members) : null,
      h('label', { class: 'field' }, h('span', null, 'ข้อความ'), text),
      h('label', { class: 'field' }, h('span', null, 'ลิงก์'), links),
      kept.length ? h('div', { class: 'field' }, h('span', null, 'ไฟล์เดิม (เอาติ๊กออกเพื่อไม่ส่ง)'), kept.map(k => h('label', { class: 'check' }, k.box, k.f.name))) : null,
      h('label', { class: 'field' }, h('span', null, 'แนบรูปหรือเอกสาร (ไฟล์ละไม่เกิน 5 MB สูงสุด 5 ไฟล์)'), picker),
      button);
  }

  function open() {
    const m = S.param && data.missions.find(x => x.missionId === S.param);
    return m ? detail(m) : null;
  }

  S.pages.missions = async () => {
    await load();
    return open() || [head(), ...data.missions.slice().sort((a, b) => todo(b) - todo(a) || byDue(a, b)).map(card)];
  };
  S.pages.submit = async () => {
    await load();
    const list = data.missions.filter(todo).sort(byDue);
    return open() || [h('h1', null, 'งานที่ต้องส่ง'), ...(list.length ? list.map(card) : [S.empty('cheer', 'ไม่มีงานที่ต้องส่งแล้ว เย้!')])];
  };
  /* ---------- แดชบอร์ดคะแนนและงานค้างของตัวเอง (Backend ส่งมาเฉพาะงานของเจ้าของบัญชี) ---------- */
  const day = v => Date.parse(v.slice(0, 10)) / 864e5;
  /* เหลืออีกกี่วัน หรือเลยมากี่วัน */
  function dueText(m) {
    if (!m.dueAt) return 'ไม่มีกำหนด';
    const n = day(m.dueAt) - day(data.now);
    if (data.now > m.dueAt) return n ? 'เลย ' + -n + ' วัน' : 'เลยเวลาแล้ว';
    return n ? 'อีก ' + n + ' วัน' : 'ส่งวันนี้';
  }
  const scored = m => !!m.submission && m.submission.score !== null;
  const sum = (list, f) => Math.round(list.reduce((t, m) => t + Number(f(m) || 0), 0) * 100) / 100;
  const got = list => sum(list, m => m.submission.score) + '/' + sum(list, m => m.maxScore);
  /* สถานะแบบสั้นสำหรับช่องแคบในตาราง */
  const mark = m => { const s = st(m); return [tag([s[0], { pending: 'รอตรวจ', passed: 'ผ่าน' }[s[0]] || s[1]]), m.submission && m.submission.late ? h('small', null, 'ส่งช้า') : null]; };
  const openLink = m => h('button', { class: 'linkbtn', onclick: () => S.show(...detail(m)) }, m.title);
  const table = (cls, heads, rows, foot) => h('table', { class: 'mytable ' + cls }, h('thead', null, h('tr', null, heads.map(t => h('th', { scope: 'col' }, t)))), h('tbody', null, rows), foot);

  function dashboard() {
    const all = data.missions, left = all.filter(todo).sort(byDue), graded = all.filter(scored);
    const waiting = all.filter(m => st(m)[0] === 'pending').length, me = S.view.me;
    const tile = (n, label, cls) => h('div', { class: 'stat ' + cls }, h('strong', null, n), h('span', null, label));
    const groups = {};
    all.forEach(m => (groups[m.subject.name] = groups[m.subject.name] || []).push(m));
    return [
      h('div', { class: 'whose' }, window.CB.avatar(me.avatar), h('div', null, h('h1', null, 'คะแนนของ' + (me.nickname || me.firstName)), h('p', null, [me.roomName, me.number && 'เลขที่ ' + me.number].filter(Boolean).join(' · ')))),
      h('div', { class: 'stats mine' }, tile(graded.length ? got(graded) : '–', graded.length ? 'คะแนนที่ตรวจแล้ว' : 'ยังไม่มีคะแนน', 's1'), tile(left.length, 'งานค้างส่ง', 's2'),
        tile(waiting, 'รอครูตรวจ', 's4'), tile(all.filter(m => st(m)[0] === 'passed').length + '/' + all.length, 'งานที่ผ่านแล้ว', 's3')),
      h('section', { class: 'card' }, h('h2', null, 'งานค้างส่ง' + (left.length ? ' ' + left.length + ' งาน' : '')),
        left.length ? table('todo', ['งาน', 'กำหนด', ''], left.map(m => {
          const late = m.dueAt && data.now > m.dueAt, redo = !!m.submission;
          return h('tr', null, h('td', null, h('b', null, m.title), h('small', null, m.subject.name + (redo ? ' · ครูให้แก้ไข' : ''))),
            h('td', null, h('span', { class: 'tag ' + (late ? 'overdue' : 'none') }, dueText(m)), m.dueAt ? h('small', null, thDate(m.dueAt.slice(0, 10))) : null),
            h('td', null, h('button', { class: 'btn small', 'aria-label': (redo ? 'แก้งาน ' : 'ส่งงาน ') + m.title, onclick: () => S.show(...detail(m)) }, redo ? 'แก้งาน' : 'ส่ง')));
        })) : h('p', null, 'ไม่มีงานค้าง เก่งมาก!')),
      ...Object.entries(groups).map(([name, list]) => {
        const done = list.filter(scored);
        return h('section', { class: 'card' }, h('h2', null, name),
          table('scores', ['งาน', 'สถานะ', 'คะแนน'], list.map(m => h('tr', null, h('td', null, openLink(m)), h('td', null, mark(m)),
            h('td', null, scored(m) ? h('b', null, m.submission.score + '/' + m.maxScore) : m.maxScore ? '–/' + m.maxScore : '–'))),
          h('tfoot', null, h('tr', null, h('th', { scope: 'row', colspan: 2 }, 'รวมเฉพาะงานที่ตรวจแล้ว'), h('td', null, h('b', null, done.length ? got(done) : '–'))))));
      })
    ];
  }

  S.pages.grades = async () => {
    await load();
    if (!data.missions.length) return S.empty('book', 'ยังไม่มีภารกิจ');
    return open() || dashboard();
  };
})();
