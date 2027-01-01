/* หน้านักเรียน: คอลเลกชัน ร้านค้า ห้องของฉัน เพื่อนร่วมห้อง และกระเป๋ารางวัล */
(function () {
  'use strict';
  const { h, toast, busy, avatar, popup } = window.CB;
  const S = window.CB.S;
  const RARE = { common: 'ธรรมดา', uncommon: 'ไม่ธรรมดา', rare: 'หายาก', epic: 'หายากมาก', legendary: 'ตำนาน' };
  S.RARE = RARE;
  const THEME = { newyear: 'สุขสันต์ปีใหม่', songkran: 'สงกรานต์ชุ่มฉ่ำ', loykrathong: 'ลอยกระทง', christmas: 'คริสต์มาสแสนอบอุ่น' };
  const charImg = (id, alt, cls) => h('img', { class: cls || '', src: 'assets/chars/' + id + '.png', alt: alt || '', loading: 'lazy' });
  const itemImg = (id, alt) => h('img', { src: 'assets/items/' + id + '.png', alt, loading: 'lazy' });
  const coin = n => h('span', { class: 'coin' }, itemImg('i05', 'เหรียญ'), n);
  let part = 'book', data = null;

  function wallet(d) {
    const w = d.wallet;
    const bit = (img, label, n) => h('div', { class: 'purse' }, itemImg(img, ''), h('b', null, n), h('span', null, label));
    return h('section', { class: 'card' }, h('h2', null, 'เลเวล ' + d.level),
      h('progress', { max: 100, value: w.exp % 100, 'aria-label': 'ความคืบหน้าเลเวล' }),
      h('div', { class: 'purses' }, bit('i08', 'EXP', w.exp), bit('i06', 'ดาว', w.star), bit('i07', 'หัวใจ', w.heart), bit('i05', 'เหรียญ', w.coin)),
      h('p', { class: 'hint' }, 'เรียนคำต่อเนื่อง ' + d.streak + ' วัน · รางวัลไม่มีผลกับคะแนนวิชา'),
      h('div', { class: 'badges' }, d.badges.map(b => h('span', { class: 'tag ' + (b.got ? 'passed' : 'locked') }, (b.got ? '✓ ' : '') + b.name))));
  }

  S.homeExtras.push(async () => {
    const box = h('div');
    try {
      const d = await S.call('game');
      data = d;
      box.append(wallet(d), h('button', { class: 'btn big', onclick: () => { part = 'room'; S.go('collection'); } }, 'ตกแต่งห้องของฉัน'),
        h('button', { class: 'btn ghost', onclick: () => { part = 'friends'; S.go('collection'); } }, 'เพื่อนร่วมห้อง'));
    } catch (e) { box.append(h('p', { class: 'hint' }, e.message)); }
    return box;
  });

  const MENU = [['book', 'กล่องสะสม'], ['shop', 'ร้านค้า'], ['room', 'ห้องของฉัน'], ['friends', 'ห้องเรียน']];
  S.pages.collection = async () => {
    if (part !== 'friends') data = await S.call('game');
    const menu = h('div', { class: 'subtabs' }, MENU.map(([id, label]) => h('button', { class: 'tab', 'aria-current': id === part ? 'page' : null, onclick: () => { part = id; S.go('collection'); } }, label)));
    return [menu, ...[].concat(await ({ book, shop, room, friends }[part])())];
  };

  /* กล่องสะสม: เห็นว่าได้ตัวไหนแล้ว ยังขาดตัวไหน และแต่ละตัวหายากแค่ไหน */
  const SHOW = [['all', 'ทั้งหมด'], ['got', 'ได้แล้ว'], ['left', 'ยังไม่ได้']];
  let rare = '', show = 'all';
  function book() {
    const all = data.characters, sets = [...new Set(all.map(c => c.set))], got = list => list.filter(c => c.count).length;
    const box = h('div');
    const draw = () => {
      const seen = all.filter(c => (!rare || c.rarity === rare) && (show === 'all' || !!c.count === (show === 'got')));
      const tap = fn => () => { fn(); draw(); };
      box.replaceChildren(
        h('section', { class: 'card mybox' }, h('h2', null, 'กล่องสะสมของฉัน ' + data.kinds + '/' + data.total),
          h('progress', { max: data.total, value: data.kinds, 'aria-label': 'ความคืบหน้าคอลเลกชัน' }),
          h('p', { class: 'hint' }, 'กดเลือกดูตามความหายาก กดซ้ำเพื่อดูทั้งหมด'),
          h('div', { class: 'rares' }, Object.keys(RARE).map(k => {
            const list = all.filter(c => c.rarity === k);
            return h('button', { class: 'rarebtn r-' + k, 'aria-pressed': String(rare === k), onclick: tap(() => { rare = rare === k ? '' : k; }) }, h('b', null, got(list) + '/' + list.length), h('span', null, RARE[k]));
          })),
          h('div', { class: 'subtabs showing' }, SHOW.map(([k, label]) => h('button', { class: 'tab', 'aria-pressed': String(show === k), onclick: tap(() => { show = k; }) }, label)))),
        ...(seen.length ? sets.filter(set => seen.some(c => c.set === set)).map(set => {
          const whole = all.filter(c => c.set === set);
          return h('section', { class: 'card' }, h('h2', null, set + ' ' + got(whole) + '/' + whole.length),
            h('div', { class: 'book' }, seen.filter(c => c.set === set).map(c => h('button', { class: 'cell r-' + c.rarity + (c.count ? '' : ' locked'), 'aria-label': (c.count ? c.name : 'ยังไม่ได้') + ' (' + RARE[c.rarity] + ')' + (c.count > 1 ? ' มี ' + c.count + ' ตัว' : ''), onclick: () => about(c) },
              charImg(c.characterId, ''), h('span', null, c.count ? c.name : '???'), h('i', { class: 'tag r-' + c.rarity }, RARE[c.rarity]), c.count > 1 ? h('b', { class: 'count' }, '×' + c.count) : null))));
        }) : [h('section', { class: 'card center' }, h('p', null, show === 'left' ? 'เก็บ' + (rare ? 'ระดับ' + RARE[rare] : '') + 'ครบแล้ว เก่งมาก!' : 'ยังไม่มีตัวแบบนี้ ไปฟักไข่ใน Daily English กัน'),
          show === 'left' ? null : h('button', { class: 'btn', onclick: () => S.go('english') }, 'ไปฟักไข่'))]));
    };
    draw();
    return [box];
  }

  function about(c) {
    if (!c.count) return popup(h('div', { class: 'center' }, charImg(c.characterId, 'เงาตัวละคร', 'big shadow'), h('h2', null, '???'), h('p', null, c.set + ' · ' + RARE[c.rarity]), h('p', { class: 'hint' }, 'ฟักไข่เพื่อปลดล็อก')));
    const swap = c.count > 1 ? h('button', { class: 'btn', type: 'button', onclick: () => busy(swap, async () => {
      const out = await S.call('exchange', { characterId: c.characterId });
      dlg.close(); toast('แลกตัวซ้ำได้ ' + out.coins + ' เหรียญ'); S.go('collection');
    }) }, 'แลกตัวซ้ำ 1 ตัว = ' + c.coins + ' เหรียญ') : null;
    const dlg = popup(h('div', { class: 'center' }, charImg(c.characterId, c.name, 'big'), h('h2', null, c.name),
      h('p', null, h('span', { class: 'tag r-' + c.rarity }, RARE[c.rarity]), ' ' + c.set), h('p', null, 'นิสัย: ' + c.trait), h('p', null, c.story),
      h('p', { class: 'hint' }, 'ได้เมื่อ ' + window.CB.thDate(c.obtainedAt)), swap));
  }

  function shop() {
    const card = (i, img) => {
      const b = h('button', { class: 'btn small', disabled: i.owned, onclick: () => busy(b, async () => {
        if (!confirm('ซื้อ ' + i.name + ' ราคา ' + i.price + ' เหรียญ?')) return;
        await S.call('buy', { itemId: i.itemId }); toast('ซื้อแล้ว ไปวางในห้องได้เลย'); S.go('collection');
      }) }, i.owned ? 'มีแล้ว' : 'ซื้อ');
      return h('div', { class: 'cell' }, img, h('span', null, i.name), i.price ? coin(i.price) : h('span', null, 'ฟรี'), b);
    };
    return [h('p', { class: 'center' }, 'ฉันมี ', coin(data.wallet.coin)),
      h('section', { class: 'card' }, h('h2', null, 'ของตกแต่งและเครื่องประดับ'), h('div', { class: 'book' }, data.items.map(i => card(i, itemImg(i.itemId, i.name))))),
      h('section', { class: 'card' }, h('h2', null, 'ฉากห้อง'), h('div', { class: 'book two' }, data.scenes.map(i => card(i, h('img', { src: 'assets/rooms/' + i.itemId + '.jpg', alt: i.name })))))];
  }

  function room() {
    const r = { scene: data.room.scene, companion: data.room.companion, items: data.room.items.map(i => Object.assign({}, i)) };
    const stage = h('div', { class: 'stage' });
    const draw = () => {
      stage.style.backgroundImage = 'url(assets/rooms/' + r.scene + '.jpg)';
      stage.replaceChildren(...[
        r.companion ? charImg(r.companion, 'คู่หู', 'buddy') : h('p', { class: 'bubble nobuddy' }, 'ยังไม่ได้เลือกคู่หู'),
        ...r.items.map(i => {
          const el = h('img', { class: 'decor', src: 'assets/items/' + i.id + '.png', alt: (data.items.find(x => x.itemId === i.id) || {}).name || '', draggable: 'false', tabindex: 0 });
          const place = () => { el.style.left = i.x + '%'; el.style.top = i.y + '%'; };
          const move = (x, y) => { i.x = Math.max(0, Math.min(100, Math.round(x))); i.y = Math.max(0, Math.min(100, Math.round(y))); place(); };
          el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); });
          el.addEventListener('pointermove', e => { if (!el.hasPointerCapture(e.pointerId)) return; const box = stage.getBoundingClientRect(); move((e.clientX - box.left) / box.width * 100, (e.clientY - box.top) / box.height * 100); });
          el.addEventListener('keydown', e => { const d = { ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, -3], ArrowDown: [0, 3] }[e.key]; if (d) { e.preventDefault(); move(i.x + d[0], i.y + d[1]); } });
          place(); return el;
        })]);
    };
    const scene = window.CB.select('ฉาก', data.scenes.filter(s => s.owned).map(s => [s.itemId, s.name]), r.scene);
    scene.input.addEventListener('change', () => { r.scene = scene.input.value; draw(); });
    const mine = data.characters.filter(c => c.count);
    const buddy = window.CB.select('คู่หู', [['', 'ไม่มี'], ...mine.map(c => [c.characterId, c.name])], r.companion);
    buddy.input.addEventListener('change', () => { r.companion = buddy.input.value; draw(); });
    const owned = data.items.filter(i => i.owned);
    const toggles = owned.map(i => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: r.items.some(x => x.id === i.itemId), onchange: e => {
      if (e.target.checked) r.items.push({ id: i.itemId, x: 20 + (r.items.length * 17) % 70, y: 80 }); else r.items = r.items.filter(x => x.id !== i.itemId);
      draw();
    } }), i.name));
    const keep = h('button', { class: 'btn big', onclick: () => busy(keep, async () => { data.room = await S.call('saveRoom', r); toast('บันทึกห้องแล้ว เพื่อนจะเห็นคู่หูของคุณในห้องเรียน'); }) }, 'บันทึกห้อง');
    draw();
    return [h('section', { class: 'card' }, data.theme ? h('p', { class: 'banner' }, THEME[data.theme]) : null, stage, h('p', { class: 'hint' }, 'ลากของตกแต่งเพื่อย้ายตำแหน่ง'),
      h('div', { class: 'row2' }, scene.el, buddy.el), owned.length ? h('div', { class: 'rooms' }, toggles) : h('p', { class: 'hint' }, 'ยังไม่มีของตกแต่ง ไปดูที่ร้านค้าได้'), keep)];
  }

  async function friends() {
    const d = await S.call('classroom');
    return h('section', { class: 'card classroom ' + (d.theme ? 'theme-' + d.theme : '') }, h('h2', null, 'ห้อง ' + d.room),
      d.theme ? h('p', { class: 'banner' }, THEME[d.theme]) : null,
      h('div', { class: 'friends' }, d.friends.map(f => h('div', { class: 'friend' + (f.me ? ' me' : '') },
        h('div', { class: 'pair' }, avatar(f.avatar), f.companion ? charImg(f.companion, 'คู่หู') : null), h('span', null, f.name + (f.me ? ' (ฉัน)' : ''))))));
  }
})();
