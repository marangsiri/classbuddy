/* หน้านักเรียน: เช็กชื่อด้วยรหัส และสถิติของตัวเอง (อยู่ในหน้าห้องฉัน) */
(function () {
  'use strict';
  const { h, toast, busy, thDate } = window.CB;
  const S = window.CB.S;
  const NAMES = { present: 'มา', late: 'สาย', absent: 'ขาด', sick: 'ลาป่วย', errand: 'ลากิจ' };

  S.homeExtras.push(async () => {
    const stats = h('div');
    const load = async () => {
      const d = await S.call('myAttendance');
      stats.replaceChildren(...[
        h('p', { class: 'score' }, d.pct === null ? 'ยังไม่มีบันทึกการเข้าเรียน' : 'เข้าเรียน ' + d.pct + '%'),
        d.counts.total ? h('p', null, Object.entries(NAMES).map(([k, v]) => v + ' ' + d.counts[k]).join(' · ')) : null,
        d.recent.length ? h('details', null, h('summary', null, 'ดูรายคาบล่าสุด'), h('ul', { class: 'gradelist' }, d.recent.map(r => h('li', null, h('span', null, thDate(r.date) + ' คาบ ' + r.period), h('b', null, NAMES[r.status]))))) : null].filter(Boolean));
    };
    await load().catch(e => stats.replaceChildren(h('p', { class: 'hint' }, e.message)));
    const code = h('input', { inputmode: 'numeric', maxlength: 6, placeholder: 'รหัส 6 หลัก', 'aria-label': 'รหัสเช็กชื่อ', value: new URLSearchParams(location.search).get('att') || '' });
    const b = h('button', { class: 'btn', type: 'submit' }, 'เช็กชื่อ');
    return h('section', { class: 'card' }, h('h2', null, 'เช็กชื่อเข้าเรียน'),
      h('form', { class: 'inline', onsubmit: e => {
        e.preventDefault();
        busy(b, async () => {
          const out = await S.call('checkin', { code: code.value.trim() });
          toast('คาบ ' + out.period + ': บันทึกว่า “' + NAMES[out.status] + '” แล้ว');
          code.value = ''; await load();
        });
      } }, code, b), stats);
  });
})();
