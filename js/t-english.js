/* หน้าครู: คลังคำศัพท์ (เพิ่ม แก้ ลบ นำเข้า ส่งออก) */
(function () {
  'use strict';
  const { h, toast, busy, field, select, save } = window.CB;
  const T = window.CB.T;
  const FIELDS = ['word', 'ipa', 'reading', 'pos', 'thai', 'definition', 'example', 'cefr', 'unit', 'category', 'question', 'choices', 'answer', 'explanation'];
  const HEAD = ['Word', 'IPA', 'Reading', 'POS', 'Thai Meaning', 'English Definition', 'Example', 'CEFR', 'Unit', 'Category', 'Quiz Question', 'Choices', 'Correct Answer', 'Explanation'];
  let words = [], q = '';

  async function view() {
    words = await T.call('listWords');
    const body = h('tbody'), count = h('p', { class: 'hint' });
    const fill = () => {
      const k = q.trim().toLowerCase();
      const rows = words.filter(w => !k || [w.word, w.thai, w.unit, w.category, w.cefr].join(' ').toLowerCase().includes(k));
      count.textContent = rows.length + ' คำ · นักเรียนได้เรียนตามลำดับในตาราง วันละ 1 คำ';
      body.replaceChildren(...rows.map(w => h('tr', null, [w.word, w.thai, w.cefr, w.unit, w.category].map(v => h('td', null, v)), h('td', null,
        h('button', { class: 'btn small ghost', onclick: () => edit(w) }, 'แก้ไข'),
        h('button', { class: 'btn small ghost', onclick: e => confirm('ลบคำ ' + w.word + ' ออกจากคลัง?') && busy(e.currentTarget, async () => { await T.call('deleteWord', { wordId: w.wordId }); toast('ลบแล้ว'); T.draw(); }) }, 'ลบ')))));
    };
    const search = field('ค้นหา', { type: 'search', value: q });
    search.input.addEventListener('input', () => { q = search.input.value; fill(); });
    fill();
    const table = () => [HEAD, ...words.map(w => FIELDS.map(f => w[f]))];

    const area = h('textarea', { rows: 6, placeholder: 'คัดลอกจาก Google Sheets หรือ Excel มาวาง (มีหัวตารางหรือไม่ก็ได้)\n' + HEAD.join('\t') });
    const file = h('input', { type: 'file', accept: '.csv,.tsv,.txt', onchange: async e => {
      const f = e.target.files[0];
      if (!f) return;
      const bytes = await f.arrayBuffer();
      try { area.value = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
      catch (_) { area.value = new TextDecoder('windows-874').decode(bytes); }
      result.replaceChildren();
    } });
    const result = h('div');
    const parse = () => {
      const rows = window.CB.parseDelimited(area.value);
      if (rows[0] && rows[0][0].trim().toLowerCase() === 'word') rows.shift();
      return rows.map(r => Object.fromEntries(FIELDS.map((f, i) => [f, (r[i] || '').trim()])));
    };
    const check = h('button', { class: 'btn', onclick: () => busy(check, async () => {
      const rows = parse();
      if (!rows.length) return toast('ยังไม่มีข้อมูล', true);
      const r = await T.call('importWords', { rows, dryRun: true });
      const go = h('button', { class: 'btn', onclick: () => busy(go, async () => {
        const done = await T.call('importWords', { rows });
        if (done.errorCount) return toast('ข้อมูลเปลี่ยนไป กรุณาตรวจใหม่', true);
        toast('นำเข้าแล้ว เพิ่ม ' + done.added + ' อัปเดต ' + done.updated); T.draw();
      }) }, 'ยืนยันนำเข้า');
      result.replaceChildren(h('p', null, 'เพิ่มใหม่ ' + r.added + ' คำ · อัปเดต ' + r.updated + ' · มีปัญหา ' + r.errorCount),
        r.errorCount ? h('ul', { class: 'errors' }, r.errors.map(x => h('li', null, 'แถว ' + x.line + ': ' + x.message))) : go);
    }) }, 'ตรวจข้อมูล');
    area.addEventListener('input', () => result.replaceChildren());

    return [
      h('section', { class: 'card' }, h('h2', null, 'คลังคำศัพท์ Daily English'),
        h('div', { class: 'toolbar' }, search.el, h('button', { class: 'btn', onclick: () => edit() }, '+ เพิ่มคำ'),
          h('button', { class: 'btn ghost', onclick: () => save('classbuddy-words.xlsx', window.CB.xlsx([{ name: 'words', head: 1, widths: HEAD.map(() => 18), rows: table() }])) }, 'ส่งออก Excel')),
        count, h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, ['คำ', 'ความหมาย', 'CEFR', 'หน่วย', 'หมวด', ''].map(t => h('th', null, t)))), body))),
      h('section', { class: 'card' }, h('h2', null, 'นำเข้าคำศัพท์'), h('p', { class: 'hint' }, 'ลำดับคอลัมน์: ' + HEAD.join(' · ') + ' (Choices คั่นด้วย | ) คำที่ซ้ำจะถูกอัปเดต'),
        h('label', { class: 'field' }, h('span', null, 'เลือกไฟล์ CSV'), file), area, check, result)
    ];
  }

  function edit(w) {
    const labels = ['คำศัพท์', 'IPA', 'คำอ่านไทย', 'ชนิดคำ', 'ความหมายไทย', 'นิยามภาษาอังกฤษ', 'ประโยคตัวอย่าง', 'CEFR', 'หน่วย', 'หมวด', 'คำถามแบบทดสอบ', 'ตัวเลือก (คั่นด้วย |)', 'คำตอบที่ถูก', 'คำอธิบาย'];
    const inputs = FIELDS.map((f, i) => f === 'cefr' ? select(labels[i], [['', '-'], ...['A1', 'A2', 'B1', 'B2', 'C1'].map(x => [x, x])], w ? w[f] : '') : field(labels[i], { maxlength: 300, value: w ? w[f] : '' }));
    const b = h('button', { class: 'btn', type: 'submit' }, 'บันทึก');
    T.dlg.replaceChildren(h('form', { onsubmit: e => {
      e.preventDefault();
      busy(b, async () => {
        await T.call('saveWord', Object.assign({ wordId: w && w.wordId }, Object.fromEntries(FIELDS.map((f, i) => [f, inputs[i].input.value]))));
        T.dlg.close(); toast('บันทึกแล้ว'); T.draw();
      });
    } }, h('h2', null, w ? 'แก้ไขคำ' : 'เพิ่มคำ'), inputs.map(x => x.el), b, h('button', { class: 'btn ghost', type: 'button', onclick: () => T.dlg.close() }, 'ยกเลิก')));
    T.dlg.showModal();
  }

  T.addTab('words', 'คลังคำ', view, 'import');
})();
