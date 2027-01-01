/* หน้านักเรียน: Daily English ไข่ปริศนา ฝึกพูด และทบทวน */
(function () {
  'use strict';
  const { h, toast, busy, popup } = window.CB;
  const S = window.CB.S;
  const EGG = ['i01', 'i01', 'i02', 'i03'];
  const eggImg = (n, cls) => h('img', { class: 'egg stage' + Math.max(1, Math.min(3, n)) + (n ? ' ' : ' waiting ') + (cls || ''), src: 'assets/items/' + EGG[Math.min(3, n)] + '.png', alt: n ? 'ไข่ระยะที่ ' + n : 'ไข่ใบใหม่' });
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  function speak(text) {
    if (!window.speechSynthesis) return toast('อุปกรณ์นี้อ่านออกเสียงไม่ได้ ดูคำอ่านประกอบได้เลย', true);
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US'; u.rate = 0.85;
    speechSynthesis.speak(u);
  }

  const norm = s => String(s).toLowerCase().replace(/[^a-z' ]/g, '').replace(/\s+/g, ' ').trim();
  /* ฝึกพูด: ไม่บันทึกเสียง ไม่ให้คะแนนการออกเสียง ไม่มีผลต่อรางวัล */
  function practise(target, onPractised) {
    const out = h('p', { class: 'heard', 'aria-live': 'polite' });
    if (!Recognition) return h('p', { class: 'hint' }, 'อุปกรณ์หรือแอปนี้ฟังเสียงพูดไม่ได้ ให้กดฟังแล้วพูดตามออกเสียงได้เลย รางวัลได้ครบเหมือนกัน');
    let active = null;
    const b = h('button', { class: 'btn ghost', type: 'button', onclick: () => {
      if (active) return active.stop();
      if (!localStorage.getItem('cb.mic') && !confirm('การฟังเสียงใช้บริการของเบราว์เซอร์ (อาจส่งเสียงไปประมวลผลที่ผู้ให้บริการเบราว์เซอร์) ClassBuddy ไม่บันทึกหรือเก็บเสียง ต้องการใช้ไมค์หรือไม่?')) return;
      localStorage.setItem('cb.mic', '1');
      const r = new Recognition();
      r.lang = 'en-US'; r.interimResults = false; r.maxAlternatives = 3;
      r.onresult = e => {
        const alts = [...e.results[0]].map(a => a.transcript);
        const hit = alts.find(a => (' ' + norm(a) + ' ').includes(' ' + norm(target) + ' '));
        out.textContent = 'ได้ยินว่า “' + (hit || alts[0]) + '” ' + (hit ? '— ตรงกับคำเป้าหมาย เก่งมาก!' : '— ยังไม่ตรง ลองกดฟังแล้วพูดใหม่อีกครั้งนะ');
        onPractised();
      };
      r.onerror = e => { out.textContent = e.error === 'not-allowed' ? 'ยังไม่ได้อนุญาตไมค์ ข้ามการพูดได้' : 'ฟังไม่ชัด ลองใหม่หรือข้ามได้เลย'; };
      r.onend = () => { active = null; b.textContent = 'พูดตาม'; };
      try { r.start(); active = r; b.textContent = 'กำลังฟัง… (กดเพื่อหยุด)'; } catch (e) { out.textContent = 'เปิดไมค์ไม่ได้ ข้ามการพูดได้'; }
    } }, 'พูดตาม');
    return h('div', null, b, out);
  }

  function wordCard(w, onPractised) {
    return h('section', { class: 'card wordcard' },
      h('p', { class: 'subject' }, [w.pos, w.cefr].filter(Boolean).join(' · ')),
      h('h1', { class: 'word', lang: 'en' }, w.word),
      h('p', { class: 'say' }, w.ipa ? h('span', { lang: 'en' }, w.ipa) : null, w.reading ? h('span', null, 'อ่านว่า ' + w.reading) : null),
      h('p', { class: 'thai' }, w.thai), w.definition ? h('p', { class: 'hint', lang: 'en' }, w.definition) : null,
      w.example ? h('p', { class: 'example', lang: 'en' }, w.example) : null,
      h('button', { class: 'btn ghost', type: 'button', onclick: () => speak(w.word) }, 'ฟังคำ'),
      w.example ? h('button', { class: 'btn ghost', type: 'button', onclick: () => speak(w.example) }, 'ฟังประโยค') : null,
      practise(w.word, onPractised || (() => {})));
  }

  function choices(q, name) {
    const el = h('fieldset', { class: 'quizq' }, h('legend', null, q.question),
      q.choices.map(c => h('label', { class: 'check' }, h('input', { type: 'radio', name, value: c }), c)));
    return { el, get value() { const x = el.querySelector('input:checked'); return x ? x.value : ''; } };
  }

  async function page() {
    const d = await S.call('english');
    const nodes = [];
    const egg = d.egg;
    nodes.push(h('section', { class: 'card center egghome' }, eggImg(egg.count, egg.ready ? 'wiggle' : ''),
      h('h2', null, egg.ready ? 'ไข่มีรอยแตกแล้ว!' : egg.count ? 'ไข่โตแล้ว ' + egg.count + '/' + egg.need + ' วัน' : 'ไข่ใบใหม่รออยู่'),
      h('div', { class: 'dots' }, [1, 2, 3].map(i => h('i', { class: i <= egg.count ? 'on' : '' }))),
      h('p', { class: 'hint' }, 'เรียนต่อเนื่อง ' + d.streak + ' วัน · เรียนแล้ว ' + d.learned + ' คำ · ขาดวันไหนไข่ไม่หาย'),
      egg.ready ? h('button', { class: 'btn big', onclick: () => quiz() }, 'ทำแบบทดสอบให้ไข่ฟัก') : null,
      d.reviewDue ? h('button', { class: 'btn ghost', onclick: () => review() }, 'ทบทวนคำที่เคยผิด (' + d.reviewDue + ')') : null));

    if (!d.word) nodes.push(h('p', { class: 'card center' }, 'เรียนครบทุกคำในคลังแล้ว รอคุณครูเพิ่มคำใหม่นะ'));
    else if (d.done) nodes.push(h('p', { class: 'bubble solo' }, 'วันนี้เรียนแล้ว พรุ่งนี้มาเจอคำใหม่กันนะ'), wordCard(d.word));
    else if (d.check) {
      const here = S.stamp();
      let spoken = false;
      const q = choices(d.check, 'check');
      const result = h('p', { class: 'errors', 'aria-live': 'polite' });
      const b = h('button', { class: 'btn big', type: 'submit' }, 'เรียนคำนี้แล้ว');
      nodes.push(wordCard(d.word, () => { spoken = true; }), h('form', { class: 'card', onsubmit: e => {
        e.preventDefault();
        if (!q.value) return toast('เลือกคำตอบก่อนนะ', true);
        busy(b, async () => {
          const out = await S.call('learn', { wordId: d.word.wordId, answer: q.value, spoken });
          if (!out.correct) { result.textContent = 'ยังไม่ถูก: ' + out.explanation + ' — ลองอีกครั้งได้เลย'; return; }
          toast(out.egg.ready ? 'ไข่โตเต็มที่แล้ว!' : 'ได้ EXP 10 เหรียญ 5 ไข่โตขึ้นแล้ว');
          if (here()) S.go('english');
        });
      } }, h('h2', null, 'คำถามทบทวน'), q.el, result, b));
    } else nodes.push(h('p', { class: 'card center' }, 'ฟักไข่ใบนี้ก่อน แล้วค่อยเรียนคำของวันนี้นะ'));
    return nodes;
  }

  async function quiz() {
    const here = S.stamp();
    let data;
    try { data = await S.call('quiz'); } catch (e) { return toast(e.message, true); }
    if (!here()) return;
    const list = data.questions.map((q, i) => Object.assign(choices(q, 'q' + i), { wordId: q.wordId }));
    const notes = list.map(() => h('p', { class: 'errors' }));
    const b = h('button', { class: 'btn big', type: 'submit' }, 'ส่งคำตอบ');
    S.show(h('button', { class: 'btn small ghost', onclick: () => S.go('english') }, '← กลับ'),
      h('form', { class: 'card', onsubmit: e => {
        e.preventDefault();
        if (list.some(q => !q.value)) return toast('ตอบให้ครบ 3 ข้อก่อนนะ', true);
        busy(b, async () => {
          const out = await S.call('hatch', { eggId: data.eggId, answers: Object.fromEntries(list.map(q => [q.wordId, q.value])) });
          if (!here()) return;
          if (out.hatched) return hatched(out.character);
          list.forEach((q, i) => { const r = out.results.find(x => x.wordId === q.wordId); notes[i].textContent = r.correct ? 'ข้อนี้ถูกแล้ว' : r.explanation; notes[i].className = r.correct ? 'hint' : 'errors'; });
          toast('ยังไม่ครบ 3 ข้อ อ่านเฉลยแล้วลองใหม่ได้ ไข่ไม่หาย');
        });
      } }, h('h1', null, 'แบบทดสอบ 3 วัน'), h('p', { class: 'hint' }, 'ถูกครบ 3 ข้อ ไข่จะฟัก'), list.map((q, i) => [q.el, notes[i]]), b));
  }

  function hatched(c) {
    const stage = h('div', { class: 'hatch' }, eggImg(3, 'shake'));
    const card = h('section', { class: 'card center' }, stage, h('p', { 'aria-live': 'polite' }, 'ไข่กำลังฟัก…'));
    S.show(card);
    const here = S.stamp();
    setTimeout(() => {
      if (!here()) return;
      card.replaceChildren(...[h('div', { class: 'hatch burst' }, h('img', { class: 'shell', src: 'assets/items/i04.png', alt: '' }), h('img', { class: 'born', src: 'assets/chars/' + c.characterId + '.png', alt: c.name })),
        h('h1', null, c.name), h('p', null, h('span', { class: 'tag r-' + c.rarity }, S.RARE[c.rarity]), ' ' + c.set), h('p', null, 'นิสัย: ' + c.trait), h('p', null, c.story),
        c.duplicate ? h('p', { class: 'hint' }, 'ตัวนี้มีแล้ว แลกตัวซ้ำเป็นเหรียญได้ในหน้าสะสม') : null,
        h('button', { class: 'btn', onclick: () => S.go('collection') }, 'ดูคอลเลกชัน'), h('button', { class: 'btn ghost', onclick: () => S.go('english') }, 'กลับ')].filter(Boolean));
    }, 1600);
  }

  async function review() {
    const here = S.stamp();
    let list;
    try { list = await S.call('review'); } catch (e) { return toast(e.message, true); }
    const next = i => {
      if (!here()) return;
      if (i >= list.length) { toast('ทบทวนครบแล้ว เก่งมาก'); return S.go('english'); }
      const x = list[i], q = choices(x.check, 'rv'), result = h('p', { class: 'errors' });
      const b = h('button', { class: 'btn big', type: 'submit' }, 'ตอบ');
      S.show(h('button', { class: 'btn small ghost', onclick: () => S.go('english') }, '← กลับ'), h('p', { class: 'hint' }, 'ข้อ ' + (i + 1) + '/' + list.length),
        h('form', { class: 'card', onsubmit: e => {
          e.preventDefault();
          if (!q.value) return toast('เลือกคำตอบก่อนนะ', true);
          busy(b, async () => {
            const out = await S.call('answerReview', { wordId: x.card.wordId, answer: q.value });
            if (!out.correct) { result.textContent = out.explanation + ' — ลองอีกครั้ง'; return; }
            next(i + 1);
          });
        } }, q.el, result, b), h('details', null, h('summary', null, 'ดูการ์ดคำนี้'), wordCard(x.card)));
    };
    next(0);
  }

  S.pages.english = page;
})();
