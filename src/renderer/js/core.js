'use strict';
/* geeWrite — document state, styles, history, files */
(function (GW) {
  const { $, $$, esc } = GW;
  const CM = GW.PX_PER_CM;

  GW.PAGE_SIZES = { A4: [21, 29.7], Letter: [21.59, 27.94], Legal: [21.59, 35.56], A5: [14.8, 21], A3: [29.7, 42], Executive: [18.41, 26.67] };
  GW.MARGINS = { Normal: [2.5, 2.5, 2.5, 2.5], Narrow: [1.27, 1.27, 1.27, 1.27], Moderate: [2.54, 1.91, 2.54, 1.91], Wide: [2.54, 5.08, 2.54, 5.08], Mirrored: [2.54, 2.54, 2.54, 3.18], 'Office 2003 Default': [2.54, 3.18, 2.54, 3.18] };
  GW.THEMES = [
    { name: 'Office', major: 'Aptos Display', minor: 'Aptos', heading: '#0F4761', accent: '#156082', title: '#000000' },
    { name: 'Office 2013 - 2022', major: 'Calibri Light', minor: 'Calibri', heading: '#2F5496', accent: '#4472C4', title: '#000000' },
    { name: 'Classic Serif', major: 'Georgia', minor: 'Georgia', heading: '#7B2C2C', accent: '#A33A3A', title: '#3B1F1F' },
    { name: 'Modern', major: 'Segoe UI Semibold', minor: 'Segoe UI', heading: '#2D2D8F', accent: '#5B5BD6', title: '#1E1E5A' },
    { name: 'Forest', major: 'Trebuchet MS', minor: 'Verdana', heading: '#1E6B3A', accent: '#2E8B57', title: '#123F22' },
    { name: 'Sunset', major: 'Century Gothic', minor: 'Century Gothic', heading: '#C2410C', accent: '#EA580C', title: '#7C2D12' },
    { name: 'Ink', major: 'Times New Roman', minor: 'Times New Roman', heading: '#000000', accent: '#333333', title: '#000000' },
    { name: 'Ocean', major: 'Franklin Gothic Medium', minor: 'Franklin Gothic Book', heading: '#0B5563', accent: '#0E7C86', title: '#06323A' },
  ];
  GW.FONT_LIST = ['Aptos', 'Aptos Display', 'Arial', 'Arial Black', 'Bahnschrift', 'Calibri', 'Calibri Light', 'Cambria', 'Candara', 'Century Gothic', 'Comic Sans MS', 'Consolas', 'Constantia', 'Corbel', 'Courier New', 'DejaVu Sans', 'Franklin Gothic Book', 'Franklin Gothic Medium', 'Garamond', 'Georgia', 'Impact', 'Liberation Sans', 'Liberation Serif', 'Lucida Console', 'Noto Sans', 'Noto Serif', 'Palatino Linotype', 'Roboto', 'Segoe Print', 'Segoe Script', 'Segoe UI', 'Segoe UI Semibold', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Ubuntu', 'Verdana'];
  GW.FALLBACK = { Aptos: "'Aptos','Segoe UI','Carlito','Calibri','Noto Sans',sans-serif", 'Aptos Display': "'Aptos Display','Aptos','Segoe UI','Carlito','Noto Sans',sans-serif", Calibri: "'Calibri','Carlito','Noto Sans',sans-serif", 'Calibri Light': "'Calibri Light','Calibri','Carlito',sans-serif", Cambria: "'Cambria','Caladea',serif", Arial: "'Arial','Liberation Sans',sans-serif", 'Times New Roman': "'Times New Roman','Liberation Serif',serif", 'Courier New': "'Courier New','Liberation Mono',monospace" };
  GW.fontCss = (f) => GW.FALLBACK[f] || `'${String(f).replace(/'/g, '')}',sans-serif`;

  // Paragraph styles (Word defaults). size in pt, spacing in pt
  GW.STYLE_DEFS = () => {
    const t = GW.doc.theme;
    return {
      normal: { name: 'Normal', font: t.minor, size: GW.doc.baseSize || 12, after: 8, line: 1.15 },
      nospacing: { name: 'No Spacing', font: t.minor, size: GW.doc.baseSize || 12, after: 0, line: 1 },
      h1: { name: 'Heading 1', font: t.major, size: 20, color: t.heading, before: 18, after: 4, line: 1.15 },
      h2: { name: 'Heading 2', font: t.major, size: 16, color: t.heading, before: 8, after: 4, line: 1.15 },
      h3: { name: 'Heading 3', font: t.minor, size: 14, color: t.heading, before: 8, after: 4, line: 1.15 },
      h4: { name: 'Heading 4', font: t.minor, size: 12, color: t.heading, italic: true, before: 4, after: 2, line: 1.15 },
      title: { name: 'Title', font: t.major, size: 28, color: t.title, after: 4, line: 1, spacing: -0.5 },
      subtitle: { name: 'Subtitle', font: t.minor, size: 14, color: '#595959', after: 8, spacing: 0.75, line: 1.15 },
      quote: { name: 'Quote', font: t.minor, size: GW.doc.baseSize || 12, color: '#404040', italic: true, align: 'center', before: 8, after: 8, line: 1.15 },
      intense: { name: 'Intense Quote', font: t.minor, size: GW.doc.baseSize || 12, color: t.accent, italic: true, align: 'center', before: 18, after: 18, line: 1.15, border: true },
      code: { name: 'Code', font: 'Consolas', size: 10.5, after: 0, line: 1.15, shade: '#F2F2F2' },
    };
  };
  GW.STYLE_ORDER = ['normal', 'nospacing', 'h1', 'h2', 'h3', 'title', 'subtitle', 'quote', 'intense', 'h4', 'code'];

  GW.newDoc = () => ({
    page: { size: 'A4', orient: 'portrait', margins: [...GW.MARGINS.Normal], cols: 1, headerDist: 1.25, footerDist: 1.25 },
    theme: { ...GW.THEMES[0] }, baseSize: 12, paraAfter: null, header: '', footer: '', watermark: '', pageColor: '', pageBorder: false,
    comments: [], props: { title: '', author: localStorage.getItem('gw-author') || '' },
  });
  GW.pageDims = () => {
    const p = GW.doc.page; let [w, h] = GW.PAGE_SIZES[p.size] || p.custom || GW.PAGE_SIZES.A4;
    if (p.orient === 'landscape') [w, h] = [h, w];
    const [t, r, b, l] = p.margins;
    return { W: w * CM, H: h * CM, mT: t * CM, mR: r * CM, mB: b * CM, mL: l * CM, wCm: w, hCm: h };
  };

  // generated CSS for document styles
  GW.applyStyles = () => {
    const S = GW.STYLE_DEFS(); const sel = { normal: '#doc p:not([data-style]), #doc li, #doc td p, .print-doc p:not([data-style]), .print-doc li', nospacing: '[data-style="nospacing"]', h1: 'h1', h2: 'h2', h3: 'h3', h4: 'h4', title: '[data-style="title"]', subtitle: '[data-style="subtitle"]', quote: '[data-style="quote"]', intense: '[data-style="intense"]', code: '[data-style="code"]' };
    let css = `.docflow { font-family:${GW.fontCss(S.normal.font)}; font-size:${S.normal.size}pt; line-height:${S.normal.line}; color:#000; }\n`;
    for (const [k, s] of Object.entries(S)) {
      const scope = k === 'normal' ? sel.normal : sel[k].split(',').map((x) => `.docflow ${x}`).join(',');
      css += `${scope} { font-family:${GW.fontCss(s.font)}; font-size:${s.size}pt; margin:${s.before || 0}pt 0 ${s.after ?? 8}pt; line-height:${s.line || 1.15}; ${s.color ? `color:${s.color};` : ''}${s.italic ? 'font-style:italic;' : ''}${s.align ? `text-align:${s.align};` : ''}${s.spacing ? `letter-spacing:${s.spacing}pt;` : ''}${s.border ? `border-top:1px solid ${s.color};border-bottom:1px solid ${s.color};padding:8pt 36pt;` : ''}${s.shade ? `background:${s.shade};padding:0 4pt;` : ''}font-weight:normal; }\n`;
    }
    css += `.docflow li { margin:0 0 ${Math.max(0, (S.normal.after || 0) - 6)}pt; }\n.docflow ul, .docflow ol { margin:0 0 ${S.normal.after}pt; padding-left:0.63cm; }\n`;
    let el = $('#docStyles'); if (!el) { el = document.createElement('style'); el.id = 'docStyles'; document.head.appendChild(el); }
    el.textContent = css;
  };

  // ---------------------------------------------------------------- history
  GW.history = { undo: [], redo: [], last: null };
  GW.snapshot = () => {
    const doc = $('#doc').cloneNode(true);
    doc.querySelectorAll('[data-pb]').forEach((n) => { n.style.marginTop = n.dataset.mt || ''; n.removeAttribute('data-pb'); n.removeAttribute('data-mt'); if (!n.getAttribute('style')) n.removeAttribute('style'); });
    return JSON.stringify({ html: doc.innerHTML, floats: $('#floats').innerHTML, doc: GW.doc });
  };
  GW.pushHistory = (label = 'Edit') => {
    const s = GW.snapshot();
    if (GW.history.last === s) return;
    if (GW.history.lastState) GW.history.undo.push({ label, state: GW.history.lastState });
    if (GW.history.undo.length > 200) GW.history.undo.shift();
    GW.history.redo = [];
    GW.history.lastState = s; GW.history.last = s;
    GW.updateTitle();
  };
  GW.restore = (state) => {
    const o = JSON.parse(state);
    GW.doc = o.doc; $('#doc').innerHTML = o.html; $('#floats').innerHTML = o.floats;
    GW.history.lastState = state; GW.history.last = state;
    GW.applyStyles(); GW.editor.relayout(true); GW.ribbon?.update(); GW.setDirty(true);
  };
  GW.cmdUndo = () => { const h = GW.history; const it = h.undo.pop(); if (!it) return; h.redo.push({ label: it.label, state: h.lastState }); GW.restore(it.state); };
  GW.cmdRedo = () => { const h = GW.history; const it = h.redo.pop(); if (!it) return; h.undo.push({ label: it.label, state: h.lastState }); GW.restore(it.state); };
  // wrap a change: snapshot before & after
  GW.change = (label, fn) => { GW.pushHistory(label); fn(); GW.setDirty(true); GW.editor.relayout(); GW.pushHistory(label); GW.ribbon?.update(); };

  // ---------------------------------------------------------------- app state
  GW.file = { path: null, name: 'Document1' }; GW.dirty = false; GW.autosave = false;
  let untitled = 1;
  GW.setDirty = (d) => { GW.dirty = d; GW.updateTitle(); };
  GW.updateTitle = () => {
    $('#docTitle').textContent = `${GW.file.name}${GW.file.path ? ` • ${GW.dirty ? 'Edited' : 'Saved to this PC'}` : ''} - geeWrite`;
    document.title = `${GW.file.name} - geeWrite`;
    $('#qUndo')?.toggleAttribute('disabled', !GW.history.undo.length);
    $('#qRedo')?.toggleAttribute('disabled', !GW.history.redo.length);
  };
  GW.loadDocument = ({ doc, html, floats }, file) => {
    GW.doc = doc || GW.newDoc();
    $('#doc').innerHTML = html || '<p><br></p>';
    $('#floats').innerHTML = floats || '';
    GW.file = file || { path: null, name: `Document${untitled++}` };
    GW.history = { undo: [], redo: [], last: null, lastState: null };
    GW.applyStyles();
    GW.hideBackstage?.();
    GW.editor.relayout(true);
    GW.pushHistory('Open');
    GW.setDirty(false);
    GW.ribbon?.render();
    GW.editor.placeCaretStart();
    requestAnimationFrame(() => GW.editor.positionPendingFloats());
  };
  GW.cmd = {};
  GW.cmd.newDoc = async (tpl) => {
    if (GW.dirty && !(await GW.saveGuard())) return;
    const t = GW.TEMPLATES?.find((x) => x.id === tpl);
    const doc = GW.newDoc(); if (t?.setup) t.setup(doc);
    GW.loadDocument({ doc, html: t ? t.html() : '<p><br></p>', floats: t?.floats?.() || '' });
  };
  GW.openBuffer = async (buf, name, path) => {
    GW.busy(`Opening ${name}...`);
    try {
      const ext = name.split('.').pop().toLowerCase();
      let res;
      if (ext === 'docx') res = await GW.importDocx(buf);
      else {
        const text = new TextDecoder().decode(buf);
        res = { doc: GW.newDoc(), html: ext === 'md' ? GW.mdToHtml(text) : /html?/.test(ext) ? GW.sanitizeHtml(text) : text.split(/\r?\n/).map((l) => `<p>${esc(l) || '<br>'}</p>`).join('') };
      }
      GW.loadDocument(res, { path: ext === 'docx' ? path : null, name: name.replace(/\.[^.]+$/, '') });
      if (res.warnings?.length) GW.toast(res.warnings[0], 5000);
    } catch (e) { console.error(e); GW.dialog('geeWrite', `<p>Sorry, geeWrite can't open <b>${esc(name)}</b>.</p><p class="muted">${esc(e.message)}</p>`); } finally { GW.busy(false); }
  };
  GW.cmd.open = async () => {
    if (GW.dirty && !(await GW.saveGuard())) return;
    if (window.host?.openDialog) { const f = await window.host.openDialog(); if (f) await GW.openBuffer(f.data, f.name, f.path); }
    else $('#fileInput').click();
  };
  GW.cmd.openRecent = async (p) => { if (GW.dirty && !(await GW.saveGuard())) return; try { const f = await window.host.readFile(p); await GW.openBuffer(f.data, f.name, f.path); } catch (e) { GW.toast(`Couldn't open file: ${e.message}`); } };
  GW.cmd.save = async (saveAs = false) => {
    GW.busy('Saving...');
    try {
      const data = await GW.exportDocx();
      if (window.host?.save) {
        const r = await window.host.save({ path: GW.file.path, data, saveAs, name: GW.file.name });
        if (!r) return false;
        GW.file = { path: r.path, name: r.name.replace(/\.docx$/i, '') };
      } else download(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), `${GW.file.name}.docx`);
      GW.setDirty(false); GW.toast(`Saved ${GW.file.name}.docx`);
      return true;
    } catch (e) { console.error(e); GW.dialog('Save', `<p>The document could not be saved.</p><p class="muted">${esc(e.message)}</p>`); return false; } finally { GW.busy(false); }
  };
  GW.cmd.saveAs = () => GW.cmd.save(true);
  function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  GW.download = download;
  GW.saveGuard = async () => {
    const r = await GW.dialog('geeWrite', `<p>Do you want to save changes to <b>${esc(GW.file.name)}</b>?</p>`, [{ label: 'Save', primary: true, value: 'save' }, { label: "Don't Save", value: 'no' }, { label: 'Cancel', value: null }]);
    if (r === 'save') return GW.cmd.save();
    return r === 'no';
  };
  GW.cmd.exportText = (kind) => {
    const txt = kind === 'md' ? GW.htmlToMd($('#doc')) : kind === 'html' ? `<!doctype html><meta charset="utf-8"><title>${esc(GW.file.name)}</title><body style="max-width:800px;margin:40px auto;font-family:${GW.fontCss(GW.doc.theme.minor)}">${GW.cleanHtml()}</body>` : $('#doc').innerText;
    download(new Blob([txt], { type: 'text/plain;charset=utf-8' }), `${GW.file.name}.${kind}`);
  };
  GW.cleanHtml = () => { const d = $('#doc').cloneNode(true); d.querySelectorAll('[data-pb]').forEach((n) => { n.style.marginTop = n.dataset.mt || ''; n.removeAttribute('data-pb'); n.removeAttribute('data-mt'); }); d.querySelectorAll('.anchor-mark').forEach((n) => n.remove()); return d.innerHTML; };

  // ---------------------------------------------------------------- text format helpers
  GW.sanitizeHtml = (html) => {
    const d = new DOMParser().parseFromString(html, 'text/html');
    d.querySelectorAll('script,style,iframe,object,embed,link,meta,form,input,button').forEach((n) => n.remove());
    d.querySelectorAll('*').forEach((n) => [...n.attributes].forEach((a) => { if (/^on/i.test(a.name) || (a.name === 'href' && /^javascript:/i.test(a.value))) n.removeAttribute(a.name); }));
    return d.body.innerHTML || '<p><br></p>';
  };
  GW.mdToHtml = (md) => {
    const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>').replace(/`(.+?)`/g, '<span style="font-family:Consolas">$1</span>').replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2">$1</a>');
    const out = []; let list = null;
    for (const line of md.split(/\r?\n/)) {
      const m = line.match(/^(#{1,4})\s+(.*)/); const b = line.match(/^\s*[-*]\s+(.*)/); const n = line.match(/^\s*\d+\.\s+(.*)/);
      if ((b || n) && (!list || list !== (b ? 'ul' : 'ol'))) { if (list) out.push(`</${list}>`); list = b ? 'ul' : 'ol'; out.push(`<${list}>`); }
      if (!(b || n) && list) { out.push(`</${list}>`); list = null; }
      if (m) out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`);
      else if (b || n) out.push(`<li>${inline((b || n)[1])}</li>`);
      else if (/^>\s?/.test(line)) out.push(`<p data-style="quote">${inline(line.replace(/^>\s?/, ''))}</p>`);
      else if (/^---+$/.test(line.trim())) out.push('<hr>');
      else out.push(`<p>${inline(line) || '<br>'}</p>`);
    }
    if (list) out.push(`</${list}>`);
    return out.join('');
  };
  GW.htmlToMd = (root) => {
    const md = [];
    const inl = (n) => [...n.childNodes].map((c) => { if (c.nodeType === 3) return c.textContent; if (c.nodeType !== 1) return ''; const t = inl(c); const st = c.style || {}; if (c.matches('b,strong') || +st.fontWeight >= 600 || st.fontWeight === 'bold') return `**${t}**`; if (c.matches('i,em') || st.fontStyle === 'italic') return `*${t}*`; if (c.matches('a')) return `[${t}](${c.getAttribute('href')})`; if (c.matches('br')) return '\n'; return t; }).join('');
    for (const b of root.children) {
      if (/^H\d$/.test(b.tagName)) md.push(`${'#'.repeat(+b.tagName[1])} ${inl(b)}`);
      else if (b.matches('ul,ol')) [...b.children].forEach((li, i) => md.push(`${b.tagName === 'OL' ? `${i + 1}.` : '-'} ${inl(li)}`));
      else if (b.dataset.style === 'quote') md.push(`> ${inl(b)}`);
      else if (b.matches('hr')) md.push('---');
      else if (b.matches('table')) [...b.rows].forEach((r, i) => { md.push(`| ${[...r.cells].map((c) => c.innerText.trim()).join(' | ')} |`); if (!i) md.push(`|${[...r.cells].map(() => ' --- |').join('')}`); });
      else md.push(inl(b));
      md.push('');
    }
    return md.join('\n');
  };

  // templates (start screen)
  GW.TEMPLATES = [
    { id: 'blank', name: 'Blank document', html: () => '<p><br></p>' },
    { id: 'welcome', name: 'Welcome to geeWrite', html: () => `<p data-style="title">Welcome to geeWrite</p><p data-style="subtitle">Writing made simple</p><h1>Start typing</h1><p>Click anywhere and start writing. Select text to see a quick formatting bar, or type <b>/</b> on an empty line to insert headings, lists, tables, pictures and more.</p><h2>Pictures go anywhere</h2><p>Drag a picture from your computer onto the page, paste one with Ctrl+V, or use <b>Insert › Pictures</b>. Pictures float in front of the text by default, so you can place them exactly where you want. Use <b>Wrap Text</b> to put them behind text or in line with it.</p><h2>Shortcuts that just work</h2><ul><li>Type <b>#</b> and a space for a heading, <b>-</b> and a space for a bulleted list.</li><li>Type <b>1.</b> and a space for a numbered list, <b>&gt;</b> and a space for a quote.</li><li>Ctrl+B, Ctrl+I and Ctrl+U for bold, italic and underline.</li></ul><p data-style="quote">Your documents open and save as .docx, so they work in Word too.</p>` },
    { id: 'toc', name: 'Insert your first table of contents', html: () => '<p data-style="title">Report title</p><div class="toc" contenteditable="false"></div><h1>Introduction</h1><p>Write your introduction here.</p><h1>Main section</h1><h2>Details</h2><p>Add the details of your topic here.</p><h1>Conclusion</h1><p>Summarize your findings.</p>' },
    { id: 'single', name: 'Single spaced (blank)', setup: (d) => { d.single = true; }, html: () => '<p data-style="nospacing"><br></p>' },
    { id: 'report', name: 'Student report with cover page', html: () => `<p><br></p><p><br></p><p><br></p><p data-style="title" style="text-align:center">Report Title</p><p data-style="subtitle" style="text-align:center">Course name</p><p style="text-align:center">Student name<br>Date</p><div class="pagebreak" contenteditable="false"></div><h1>Introduction</h1><p>Start writing your report here.</p><h1>Body</h1><p>Explain your topic, results and ideas.</p><h1>Conclusion</h1><p>Wrap up your report.</p>` },
    { id: 'invite', name: 'Celebration invitation', html: () => '<p><br></p><p data-style="title" style="text-align:center;color:#C2410C">You\'re invited!</p><p data-style="subtitle" style="text-align:center">Join us to celebrate</p><p style="text-align:center;font-size:16pt">Saturday, 7 PM<br>Our place</p><p style="text-align:center">Please let us know if you can make it.</p>' },
    { id: 'resume', name: 'Simple resume', html: () => '<p data-style="title">Your Name</p><p data-style="subtitle">email@example.com · 555 0100 · City</p><h1>Experience</h1><h3>Job title · Company</h3><p>What you did and what you achieved.</p><h1>Education</h1><h3>Degree · School</h3><p>Years attended.</p><h1>Skills</h1><ul><li>Skill one</li><li>Skill two</li><li>Skill three</li></ul>' },
    { id: 'letter', name: 'Blue grey resume', html: () => '<p data-style="title" style="color:#1F3864">YOUR NAME</p><p style="color:#5B6B8C">Profession · Phone · Email</p><hr><h2>Profile</h2><p>A short summary about you.</p><h2>Experience</h2><p><b>Company</b> — Role (Years)</p><h2>Education</h2><p><b>School</b> — Degree</p>' },
  ];
})(window.GW);
