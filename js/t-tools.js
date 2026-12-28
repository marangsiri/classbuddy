/* หน้าครู: เครื่องมือห้องเรียน (สุ่ม วงล้อ กาชาปอง แบ่งกลุ่ม จับเวลา กระดานคะแนน แจกรางวัล) */
(function () {
  'use strict';
  const { h, toast, busy, field, select } = window.CB;
  const T = window.CB.T;
  const rand = n => { const x = new Uint32Array(1); crypto.getRandomValues(x); return x[0] % n; };
  const shuffle = list => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pick = { tool: 'name', room: '', mute: localStorage.getItem('cb.mute') === '1' };
  let used = new Set(), timers = [], audio = null, scores = null;
  const stop = () => { timers.forEach(clearInterval); timers = []; };
  const every = (fn, ms, el) => { const id = setInterval(() => { if (!el.isConnected) return clearInterval(id); fn(); }, ms); timers.push(id); return id; };

  function beep(freq, len, when) {
    if (pick.mute) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain(), at = audio.currentTime + (when || 0);
      o.type = 'triangle'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.18, at); g.gain.exponentialRampToValueAtTime(0.001, at + len);
      o.connect(g).connect(audio.destination); o.start(at); o.stop(at + len);
    } catch (e) { /* ไม่มีเสียงก็ใช้ต่อได้ */ }
  }
  const fanfare = () => [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.25, i * 0.12));

  const people = () => T.students.filter(s => s.status === 'active' && s.roomId === pick.room).sort((a, b) => +a.number - +b.number);
  const label = s => 'เลขที่ ' + s.number + ' ' + (s.nickname || s.firstName);

  /* หมุนรายชื่อแล้วหยุดที่ผลสุ่ม */
  function reveal(out, items, final, done) {
    out.classList.remove('won');
    if (reduced()) { out.textContent = final; out.classList.add('won'); fanfare(); return done && done(); }
    let i = 0;
    const tick = () => {
      if (!out.isConnected) return;
      if (i++ < 22) { out.textContent = items[rand(items.length)]; beep(300 + i * 12, 0.05); setTimeout(tick, 40 + i * 7); }
      else { out.textContent = final; out.classList.add('won'); fanfare(); if (done) done(); }
    };
    tick();
  }

  function award(targets) {
    if (!targets.length) return null;
    const currency = select('รางวัล', [['star', 'ดาว'], ['heart', 'หัวใจ'], ['exp', 'EXP']], 'star');
    const amount = field('จำนวน', { type: 'number', min: 1, max: 100, value: 1 });
    let requestId = 'a' + Date.now().toString(36) + rand(1e6);
    const b = h('button', { class: 'btn', onclick: () => busy(b, async () => {
      const out = await T.call('award', { studentIds: targets.map(s => s.studentId), currency: currency.input.value, amount: amount.input.value, requestId });
      requestId = 'a' + Date.now().toString(36) + rand(1e6);
      toast('แจกให้ ' + out.count + ' คนแล้ว');
    }) }, 'แจกรางวัล' + (targets.length > 1 ? ' (' + targets.length + ' คน)' : ''));
    return h('div', { class: 'toolbar' }, currency.el, amount.el, b);
  }

  /* สุ่มคน: ชื่อ เลขที่ กาชาปอง ใช้กลไกเดียวกัน ต่างที่การแสดงผล */
  function picker(kind) {
    const out = h('div', { class: 'bigtext' }, '?'), after = h('div');
    const norepeat = h('input', { type: 'checkbox', checked: true });
    const art = kind === 'gacha' ? h('img', { class: 'egg', src: 'assets/items/i03.png', alt: '' }) : null;
    const b = h('button', { class: 'btn big', onclick: () => {
      let pool = people();
      if (!pool.length) return toast('ห้องนี้ยังไม่มีรายชื่อ', true);
      if (norepeat.checked) { if (pool.every(s => used.has(s.studentId))) { used = new Set(); toast('สุ่มครบทุกคนแล้ว เริ่มรอบใหม่'); } pool = pool.filter(s => !used.has(s.studentId)); }
      const who = pool[rand(pool.length)];
      used.add(who.studentId);
      b.disabled = true; after.replaceChildren();
      if (art) { art.src = 'assets/items/i03.png'; art.className = 'egg shake'; }
      const show = kind === 'number' ? s => String(s.number) : label;
      reveal(out, people().map(show), show(who), () => {
        b.disabled = false;
        if (art) { art.src = 'assets/items/i04.png'; art.className = 'egg'; }
        const box = award([who]);
        after.replaceChildren(...[kind === 'number' ? h('p', null, label(who)) : null, box].filter(Boolean));
      });
    } }, kind === 'gacha' ? 'หมุนกาชาปอง' : 'สุ่ม');
    return [art, out, b, h('label', { class: 'check' }, norepeat, 'ไม่ซ้ำคนเดิมจนกว่าจะครบ'), after];
  }

  function wheel() {
    const area = h('textarea', { rows: 5, class: 'wraptext' });
    area.value = people().map(label).join('\n') || 'ตัวเลือกที่ 1\nตัวเลือกที่ 2\nตัวเลือกที่ 3';
    const canvas = h('canvas', { width: 600, height: 600, class: 'wheel', role: 'img', 'aria-label': 'วงล้อสุ่ม' });
    const out = h('div', { class: 'bigtext', 'aria-live': 'polite' });
    const items = () => area.value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 60);
    let angle = 0;
    const colors = ['#ffd966', '#ff9fb2', '#8ecdf4', '#a8e6c9', '#ffab66', '#fff6e4'];
    const draw = () => {
      const g = canvas.getContext('2d'), list = items(), n = Math.max(1, list.length), step = Math.PI * 2 / n;
      g.clearRect(0, 0, 600, 600);
      list.forEach((t, i) => {
        g.beginPath(); g.moveTo(300, 300); g.arc(300, 300, 285, angle + i * step, angle + (i + 1) * step); g.closePath();
        g.fillStyle = colors[i % (n % colors.length === 1 ? colors.length - 1 : colors.length)]; g.fill(); g.strokeStyle = '#4a3a32'; g.lineWidth = 2; g.stroke();
        g.save(); g.translate(300, 300); g.rotate(angle + (i + 0.5) * step); g.fillStyle = '#4a3a32'; g.textAlign = 'right'; g.textBaseline = 'middle';
        g.font = '600 ' + Math.max(13, Math.min(28, 520 / n)) + 'px Mali, sans-serif'; g.fillText(t.slice(0, 18), 272, 0); g.restore();
      });
      g.beginPath(); g.moveTo(600, 280); g.lineTo(555, 300); g.lineTo(600, 320); g.closePath(); g.fillStyle = '#d93a3a'; g.fill();
    };
    const b = h('button', { class: 'btn big', onclick: () => {
      const list = items();
      if (list.length < 2) return toast('ใส่อย่างน้อย 2 ตัวเลือก', true);
      const step = Math.PI * 2 / list.length, win = rand(list.length);
      const goal = Math.PI * 2 * 6 - (win + 0.5) * step;
      const from = angle % (Math.PI * 2), start = performance.now(), ms = reduced() ? 1 : 4000;
      b.disabled = true; out.textContent = '';
      let last = -1;
      const spin = now => {
        if (!canvas.isConnected) return;
        const p = Math.min(1, (now - start) / ms), e = 1 - Math.pow(1 - p, 3);
        angle = from + (goal - from) * e; draw();
        const tick = Math.floor(angle / step); if (tick !== last) { last = tick; beep(520, 0.03); }
        if (p < 1) requestAnimationFrame(spin); else { out.textContent = list[win]; b.disabled = false; fanfare(); }
      };
      requestAnimationFrame(spin);
    } }, 'หมุนวงล้อ');
    area.addEventListener('input', draw);
    setTimeout(draw, 0);
    return [canvas, out, b, h('label', { class: 'field' }, h('span', null, 'ตัวเลือกในวงล้อ (บรรทัดละ 1)'), area)];
  }

  function groups() {
    const by = select('แบ่งแบบ', [['count', 'กำหนดจำนวนกลุ่ม'], ['size', 'กำหนดคนต่อกลุ่ม']], 'count');
    const n = field('จำนวน', { type: 'number', min: 1, max: 50, value: 4 });
    const out = h('div', { class: 'groups' });
    let last = [];
    const copyBtn = h('button', { class: 'btn ghost', hidden: true, onclick: () => window.CB.copy(last.map((g, i) => 'กลุ่ม ' + (i + 1) + ': ' + g.map(label).join(', ')).join('\n')) }, 'คัดลอกรายชื่อกลุ่ม');
    const b = h('button', { class: 'btn big', onclick: () => {
      const list = shuffle(people()), v = Math.max(1, Math.min(50, Math.floor(+n.input.value) || 1));
      if (!list.length) return toast('ห้องนี้ยังไม่มีรายชื่อ', true);
      const count = Math.min(list.length, by.input.value === 'count' ? v : Math.ceil(list.length / v));
      last = Array.from({ length: count }, (_, i) => list.filter((_, j) => j % count === i));
      out.replaceChildren(...last.map((g, i) => h('div', { class: 'chip c-' + ['yellow', 'pink', 'sky', 'mint', 'orange'][i % 5] }, h('b', null, 'กลุ่ม ' + (i + 1)), g.map(s => h('p', null, label(s))), award(g))));
      copyBtn.hidden = false; fanfare();
    } }, 'แบ่งกลุ่ม');
    return [h('div', { class: 'row2' }, by.el, n.el), b, copyBtn, out];
  }

  function timer(countdown) {
    const out = h('div', { class: 'bigtext clock', role: 'timer' });
    const minutes = field('นาที', { type: 'number', min: 0, max: 180, value: 3 }), seconds = field('วินาที', { type: 'number', min: 0, max: 59, value: 0 });
    let base = 0, started = 0, running = false, id;
    const total = () => Math.max(0, (+minutes.input.value || 0) * 60 + (+seconds.input.value || 0));
    const elapsed = () => base + (running ? Date.now() - started : 0);
    const paint = () => {
      const s = countdown ? Math.max(0, Math.ceil(total() - elapsed() / 1000)) : Math.floor(elapsed() / 1000);
      out.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
      if (countdown && running && s === 0) { pause(); out.classList.add('won'); [0, 0.4, 0.8].forEach(t => beep(880, 0.3, t)); }
    };
    const go = h('button', { class: 'btn big', onclick: () => running ? pause() : play() }, 'เริ่ม');
    const play = () => { if (countdown && elapsed() / 1000 >= total()) base = 0; started = Date.now(); running = true; go.textContent = 'หยุด'; out.classList.remove('won'); id = every(paint, 200, out); paint(); };
    const pause = () => { base = elapsed(); running = false; go.textContent = 'ต่อ'; clearInterval(id); };
    const reset = h('button', { class: 'btn ghost', onclick: () => { if (running) pause(); base = 0; go.textContent = 'เริ่ม'; out.classList.remove('won'); paint(); } }, 'ตั้งใหม่');
    [minutes, seconds].forEach(f => f.input.addEventListener('input', () => { base = 0; paint(); }));
    paint();
    return [out, countdown ? h('div', { class: 'row2' }, minutes.el, seconds.el) : null, go, reset];
  }

  function scoreboard() {
    scores = scores || JSON.parse(localStorage.getItem('cb.scores') || 'null') || [1, 2, 3, 4].map(i => ({ name: 'กลุ่ม ' + i, score: 0 }));
    const box = h('div', { class: 'groups' });
    const keep = () => localStorage.setItem('cb.scores', JSON.stringify(scores));
    const draw = () => box.replaceChildren(...scores.map((g, i) => {
      const num = h('div', { class: 'bigtext' }, g.score);
      const add = v => { g.score += v; num.textContent = g.score; keep(); beep(v > 0 ? 784 : 262, 0.12); };
      return h('div', { class: 'chip c-' + ['yellow', 'pink', 'sky', 'mint', 'orange'][i % 5] },
        h('input', { value: g.name, maxlength: 30, 'aria-label': 'ชื่อกลุ่ม', onchange: e => { g.name = e.target.value; keep(); } }), num,
        h('button', { class: 'btn small', onclick: () => add(1) }, '+1'), h('button', { class: 'btn small', onclick: () => add(5) }, '+5'), h('button', { class: 'btn small ghost', onclick: () => add(-1) }, '−1'));
    }));
    draw();
    return [box, h('button', { class: 'btn ghost', onclick: () => { if (scores.length < 12) { scores.push({ name: 'กลุ่ม ' + (scores.length + 1), score: 0 }); keep(); draw(); } } }, '+ เพิ่มกลุ่ม'),
      h('button', { class: 'btn ghost', onclick: () => { if (scores.length > 1) { scores.pop(); keep(); draw(); } } }, '− ลดกลุ่ม'),
      h('button', { class: 'btn ghost', onclick: () => { if (confirm('ล้างคะแนนทุกกลุ่ม?')) { scores.forEach(g => { g.score = 0; }); keep(); draw(); } } }, 'ล้างคะแนน')];
  }

  async function word(question) {
    const words = await T.call('listWords');
    if (!words.length) return [h('p', null, 'คลังคำยังว่าง เพิ่มคำในแท็บ “คลังคำ” ก่อน')];
    const out = h('div', { class: 'bigtext' }, '?'), more = h('div', { class: 'center' });
    const pool = question ? words.filter(w => w.question && w.choices) : words;
    const b = h('button', { class: 'btn big', onclick: () => {
      if (!pool.length) return toast('ยังไม่มีคำที่มีคำถาม', true);
      const w = pool[rand(pool.length)];
      more.replaceChildren();
      reveal(out, pool.map(x => x.word), question ? w.question : w.word, () => {
        const answer = h('p', { class: 'score', hidden: true }, question ? 'เฉลย: ' + w.answer : [w.ipa, w.thai].filter(Boolean).join(' · '));
        more.replaceChildren(...[question ? h('p', null, shuffle(w.choices.split('|')).join('   /   ')) : null,
          h('button', { class: 'btn ghost', onclick: () => { answer.hidden = false; } }, question ? 'ดูเฉลย' : 'ดูความหมาย'), answer].filter(Boolean));
      });
    } }, question ? 'สุ่มคำถาม' : 'สุ่มคำศัพท์');
    return [out, b, more];
  }

  const TOOLS = [['name', 'สุ่มชื่อ', () => picker('name')], ['number', 'สุ่มเลขที่', () => picker('number')], ['wheel', 'วงล้อ', wheel], ['gacha', 'กาชาปอง', () => picker('gacha')],
    ['groups', 'แบ่งกลุ่ม', groups], ['count', 'นับถอยหลัง', () => timer(true)], ['watch', 'จับเวลา', () => timer(false)], ['board', 'คะแนนกลุ่ม', scoreboard], ['word', 'สุ่มคำศัพท์', () => word(false)], ['quiz', 'สุ่มคำถาม', () => word(true)]];

  function view() {
    stop();
    const rooms = T.roomOptions().filter(r => T.students.some(s => s.roomId === r[0] && s.status === 'active'));
    if (!rooms.some(r => r[0] === pick.room)) pick.room = rooms.length ? rooms[0][0] : '';
    const room = select('ห้อง', rooms.length ? rooms : [['', 'ยังไม่มีรายชื่อ']], pick.room);
    const stage = h('section', { class: 'card center stagebox' });
    const menu = h('div', { class: 'subtabs' });
    const open = async id => {
      stop();
      pick.tool = id;
      menu.replaceChildren(...TOOLS.map(([k, name]) => h('button', { class: 'tab', 'aria-current': k === id ? 'page' : null, onclick: () => open(k) }, name)));
      const t = TOOLS.find(x => x[0] === id);
      stage.replaceChildren(h('p', { class: 'loading' }, 'กำลังโหลด…'));
      try { const nodes = await t[2](); if (pick.tool === id) stage.replaceChildren(h('h2', null, t[1]), ...nodes.filter(Boolean)); }
      catch (e) { stage.replaceChildren(h('p', { class: 'errors' }, e.message)); }
    };
    room.input.addEventListener('change', () => { pick.room = room.input.value; used = new Set(); open(pick.tool); });
    const wrap = h('div', { class: 'toolwrap' });
    const full = h('button', { class: 'btn ghost', onclick: () => {
      if (document.fullscreenElement) return document.exitFullscreen();
      if (wrap.requestFullscreen) wrap.requestFullscreen().catch(() => toast('เครื่องนี้เปิดเต็มจอไม่ได้', true));
      else wrap.classList.toggle('fill'); // iPhone ไม่มีโหมดเต็มจอ ใช้แบบขยายในหน้าแทน
    } }, 'เต็มจอ');
    const mute = h('button', { class: 'btn ghost', onclick: () => { pick.mute = !pick.mute; localStorage.setItem('cb.mute', pick.mute ? '1' : '0'); mute.textContent = pick.mute ? 'เสียง: ปิด' : 'เสียง: เปิด'; } }, pick.mute ? 'เสียง: ปิด' : 'เสียง: เปิด');
    wrap.append(h('div', { class: 'toolbar' }, room.el, full, mute), menu, stage);
    open(pick.tool);
    return [wrap];
  }

  T.addTab('tools', 'เครื่องมือ', view, 'import');

  /* ธีมเทศกาลของห้องเรียนเสมือน (อยู่ในหน้าตั้งค่า) */
  T.settingsExtras.push(() => {
    const sel = select('ธีมห้องเรียนของนักเรียน', [['', 'ปกติ'], ['newyear', 'ปีใหม่'], ['songkran', 'สงกรานต์'], ['loykrathong', 'ลอยกระทง'], ['christmas', 'คริสต์มาส']], '');
    T.call('getTheme').then(d => { sel.input.value = d.theme; }).catch(() => {});
    const b = h('button', { class: 'btn', onclick: () => busy(b, async () => { await T.call('setTheme', { theme: sel.input.value }); toast('เปลี่ยนธีมแล้ว'); }) }, 'ใช้ธีมนี้');
    return h('section', { class: 'card' }, h('h2', null, 'ธีมเทศกาล'), sel.el, b);
  });
})();
