/* ส่วนที่หน้านักเรียนและครูใช้ร่วมกัน: วันที่ สถานะงาน ไฟล์แนบ ปุ่มคัดลอก */
(function () {
  'use strict';
  const { h, toast } = window.CB;
  const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

  function thDate(v) {
    if (!v) return '';
    const m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d:\d\d))?/.exec(v);
    return m ? +m[3] + ' ' + MONTHS[+m[2] - 1] + ' ' + String(+m[1] + 543).slice(-2) + (m[4] ? ' ' + m[4] + ' น.' : '') : v;
  }

  /* คืน [รหัส, ข้อความ] ของสถานะงาน */
  function status(sub, dueAt, now) {
    if (!sub) return dueAt && now > dueAt ? ['overdue', 'เกินกำหนด'] : ['none', 'ยังไม่ส่ง'];
    if (sub.status === 'passed') return ['passed', sub.late ? 'ผ่าน (ส่งช้า)' : 'ผ่าน'];
    if (sub.status === 'revise') return ['revise', 'ต้องแก้ไข'];
    return ['pending', sub.late ? 'ส่งช้า · รอตรวจ' : 'ส่งแล้ว · รอตรวจ'];
  }
  const tag = s => h('span', { class: 'tag ' + s[0] }, s[1]);

  const sizeText = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';

  const toB64 = blob => new Promise((ok, bad) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1] || '');
    r.onerror = () => bad(new Error('อ่านไฟล์ไม่ได้ ลองเลือกใหม่'));
    r.readAsDataURL(blob);
  });

  /* รูปจากมือถือมักใหญ่หลายเมกะ ย่อก่อนส่ง (ถ้าเบราว์เซอร์อ่านรูปชนิดนั้นไม่ได้จะส่งไฟล์เดิม) */
  async function prepare(file) {
    let name = file.name || 'file', blob = file;
    if (/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type) && file.size > 900000) {
      try {
        const bmp = await createImageBitmap(file);
        const scale = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
        const canvas = h('canvas', { width: Math.round(bmp.width * scale), height: Math.round(bmp.height * scale) });
        const g = canvas.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height);
        g.drawImage(bmp, 0, 0, canvas.width, canvas.height);
        const small = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.85));
        if (small && small.size < file.size) { blob = small; name = name.replace(/\.\w+$/, '') + '.jpg'; }
      } catch (e) { /* ใช้ไฟล์เดิม */ }
    }
    if (blob.size > 5 * 1024 * 1024) throw new Error('“' + file.name + '” ใหญ่เกิน 5 MB ให้ส่งเป็นลิงก์ Drive แทน');
    return { name, data: await toB64(blob) };
  }

  function save(name, blob) {
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function popup(...nodes) {
    let dlg = document.getElementById('viewer');
    if (!dlg) { dlg = h('dialog', { id: 'viewer' }); document.body.append(dlg); }
    dlg.replaceChildren(...nodes, h('button', { class: 'btn ghost', type: 'button', onclick: () => dlg.close() }, 'ปิด'));
    if (!dlg.open) dlg.showModal();
    return dlg;
  }

  /* รายการไฟล์แนบ กดแล้วดึงจาก Backend (ตรวจสิทธิ์ทุกครั้ง) */
  function fileList(files, fetchFile) {
    if (!files || !files.length) return null;
    return h('ul', { class: 'files' }, files.map(f => {
      const b = h('button', { class: 'btn small ghost', type: 'button', onclick: () => window.CB.busy(b, async () => {
        const out = await fetchFile(f.fileId);
        const bytes = Uint8Array.from(atob(out.data), c => c.charCodeAt(0));
        if (/^image\/(jpeg|png|webp)$/.test(out.mime)) popup(h('img', { class: 'preview', alt: out.name, src: 'data:' + out.mime + ';base64,' + out.data }), h('p', null, out.name));
        else if (window.liff && window.liff.isInClient && window.liff.isInClient()) {
          popup(h('p', null, 'ในแอป LINE ดาวน์โหลดเอกสารไม่ได้ กดเปิดในเบราว์เซอร์ แล้วกดเปิดไฟล์อีกครั้ง'), h('button', { class: 'btn', type: 'button', onclick: () => window.liff.openWindow({ url: location.href, external: true }) }, 'เปิดในเบราว์เซอร์'));
        }
        else { save(out.name, new Blob([bytes], { type: out.mime })); toast('ดาวน์โหลดแล้ว ถ้าไม่พบไฟล์ให้เปิดหน้านี้ในเบราว์เซอร์ Safari หรือ Chrome'); }
      }) }, 'เปิด ' + f.name + ' (' + sizeText(f.size) + ')');
      return h('li', null, b);
    }));
  }

  const linkList = links => links && links.length ? h('ul', { class: 'files' }, links.map(u => h('li', null, h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, u)))) : null;

  async function copy(text, done) {
    try { await navigator.clipboard.writeText(text); toast(done || 'คัดลอกแล้ว'); }
    catch (e) {
      const area = h('textarea', { rows: 8, readonly: true, value: text });
      area.textContent = text;
      popup(h('p', null, 'กดค้างเพื่อคัดลอกข้อความนี้'), area);
      area.select();
    }
  }

  function liffLink(params) {
    const id = window.CB_CONFIG.LIFF_ID;
    return id ? 'https://liff.line.me/' + id + (params ? '?' + new URLSearchParams(params) : '') : '';
  }

  /* ข้อความที่วางจาก Excel/Sheets หรือไฟล์ CSV → แถวและช่อง */
  function parseDelimited(text) {
    text = String(text).replace(/^\ufeff/, '');
    const delim = text.split('\n')[0].includes('\t') ? '\t' : ',';
    const rows = []; let row = [], cur = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else quoted = false; } else cur += ch; }
      else if (ch === '"' && !cur) quoted = true;
      else if (ch === delim) { row.push(cur); cur = ''; }
      else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (ch !== '\r') cur += ch;
    }
    row.push(cur); rows.push(row);
    return rows.filter(r => r.some(c => c.trim()));
  }

  Object.assign(window.CB, { parseDelimited, thDate, status, tag, sizeText, prepare, save, popup, fileList, linkList, copy, liffLink });
})();
