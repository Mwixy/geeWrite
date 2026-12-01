'use strict';
/* geeWrite — side panes, dialogs, misc commands */
(function (GW) {
  const { $, $$, esc, ic } = GW;
  const P = GW.panes = { current: null };
  const E = () => GW.editor;

  P.open = (name, section) => {
    if (P.current === name && !section) { P.close(); return; }
    P.current = name; P.section = section || null;
    $('#sidePane').classList.remove('hidden');
    $('#sidePane').classList.toggle('left', name === 'nav');
    P.update(true);
    GW.ribbon.update(); E().applyZoom();
  };
  P.close = () => { P.current = null; const sp = $('#sidePane'); sp.classList.add('hidden'); sp.innerHTML = ''; CSS.highlights?.delete('find'); GW.ribbon.update(); requestAnimationFrame(() => E().applyZoom()); };
  let t;
  P.update = (now) => { if (!P.current) return; clearTimeout(t); const run = () => { const r = R[P.current]?.(); if (!r) return; const box = $('#sidePane'); const st = box.querySelector('.pb')?.scrollTop || 0; box.innerHTML = `<div class="ph"><span>${esc(r.title)}</span><button class="px" title="Close">${ic('close')}</button></div><div class="pb">${r.html}</div>`; box.querySelector('.px').onclick = P.close; r.bind?.(box); box.querySelector('.pb').scrollTop = st; }; if (now) run(); else t = setTimeout(run, 120); };
  P.refreshNav = () => { if (P.current === 'nav' && !P.searching) P.update(); if (P.current === 'comments') P.update(); };
  const R = {};

  // navigation: headings / pages / search results
  R.nav = () => {
    const hs = $$('#doc h1, #doc h2, #doc h3');
    const tab = P.section || 'headings';
    return {
      title: 'Navigation',
      html: `<div class="nav-search">${ic('search')}<input id="navQ" placeholder="Search document" value="${esc(P.q || '')}"></div><div class="ptabs txt"><button data-s="headings" class="${tab === 'headings' ? 'on' : ''}">Headings</button><button data-s="pages" class="${tab === 'pages' ? 'on' : ''}">Pages</button><button data-s="results" class="${tab === 'results' ? 'on' : ''}">Results</button></div><div id="navBody"></div>`,
      bind: (box) => {
        box.querySelectorAll('.ptabs button').forEach((b) => b.onclick = () => { P.section = b.dataset.s; P.update(true); });
        const q = box.querySelector('#navQ');
        q.oninput = () => { P.q = q.value; P.section = 'results'; P.searching = true; renderNav(box, 'results'); box.querySelectorAll('.ptabs button').forEach((b) => b.classList.toggle('on', b.dataset.s === 'results')); };
        q.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') { P.hit = (P.hit + 1) % Math.max(1, P.hits?.length || 1); showHit(); } if (e.key === 'Escape') { q.value = ''; P.q = ''; CSS.highlights?.delete('find'); renderNav(box, 'results'); } };
        if (tab === 'results') setTimeout(() => q.focus(), 10);
        renderNav(box, tab, hs);
      },
    };
  };
  function renderNav(box, tab, hs) {
    const body = box.querySelector('#navBody');
    if (tab === 'headings') {
      hs = hs || $$('#doc h1, #doc h2, #doc h3');
      body.innerHTML = hs.length ? hs.map((h, i) => `<div class="nav-h l${h.tagName[1]}" data-i="${i}">${esc(h.textContent || '(empty heading)')}</div>`).join('') : '<p class="muted">Create an interactive outline of your document. Add headings with the Heading styles on the Home tab.</p>';
      body.querySelectorAll('.nav-h').forEach((n) => n.onclick = () => { const h = hs[+n.dataset.i]; h.scrollIntoView({ behavior: 'smooth', block: 'start' }); const r = document.createRange(); r.selectNodeContents(h); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r); });
    } else if (tab === 'pages') {
      const n = E().pageCount || 1; body.innerHTML = `<div class="nav-pages">${Array.from({ length: n }, (_, i) => `<div class="nav-pg" data-i="${i}"><div class="pg-th"></div><span>${i + 1}</span></div>`).join('')}</div>`;
      body.querySelectorAll('.nav-pg').forEach((p) => p.onclick = () => { const step = (GW.pageDims().H + 24) * E().zoom; $('#scroller').scrollTo({ top: +p.dataset.i * step, behavior: 'smooth' }); });
    } else {
      P.searching = false;
      const q = (P.q || '').trim(); P.hits = []; P.hit = 0;
      if (!q) { body.innerHTML = '<p class="muted">Type in the search box to find text in your document.</p>'; CSS.highlights?.delete('find'); return; }
      const walker = document.createTreeWalker($('#doc'), NodeFilter.SHOW_TEXT); let nd; const lower = q.toLocaleLowerCase();
      while ((nd = walker.nextNode())) { const s = nd.textContent.toLocaleLowerCase(); let i = s.indexOf(lower); while (i >= 0) { const r = new Range(); r.setStart(nd, i); r.setEnd(nd, i + q.length); P.hits.push(r); i = s.indexOf(lower, i + q.length); } }
      if (window.Highlight) CSS.highlights.set('find', new Highlight(...P.hits));
      body.innerHTML = `<p class="muted">${P.hits.length} result${P.hits.length === 1 ? '' : 's'}</p>${P.hits.slice(0, 200).map((r, i) => { const t = r.startContainer.textContent; const a = Math.max(0, r.startOffset - 30); return `<div class="nav-r" data-i="${i}">…${esc(t.slice(a, r.startOffset))}<mark>${esc(t.slice(r.startOffset, r.endOffset))}</mark>${esc(t.slice(r.endOffset, r.endOffset + 40))}…</div>`; }).join('')}`;
      body.querySelectorAll('.nav-r').forEach((n) => n.onclick = () => { P.hit = +n.dataset.i; showHit(); });
    }
  }
  function showHit() { const r = P.hits?.[P.hit]; if (!r) return; const s = getSelection(); s.removeAllRanges(); s.addRange(r); r.startContainer.parentElement.scrollIntoView({ behavior: 'smooth', block: 'center' }); }

  R.styles = () => ({
    title: 'Styles',
    html: `<div class="style-list">${GW.STYLE_ORDER.map((k) => { const s = GW.STYLE_DEFS()[k]; return `<div class="sl-i${E().state().style === k ? ' on' : ''}" data-k="${k}"><span style="font-family:${GW.fontCss(s.font)};color:${s.color || '#000'};font-size:${Math.min(18, s.size)}px;${s.italic ? 'font-style:italic' : ''}">${esc(s.name)}</span><small>¶</small></div>`; }).join('')}</div><p class="muted">Tip: type <b>#</b> + space for Heading 1, <b>##</b> + space for Heading 2.</p>`,
    bind: (box) => box.querySelectorAll('.sl-i').forEach((i) => { i.onmousedown = (e) => e.preventDefault(); i.onclick = () => { E().applyStyle(i.dataset.k); P.update(true); }; }),
  });
  R.selection = () => {
    const fl = $$('#floats .float').reverse();
    return {
      title: 'Selection',
      html: fl.length ? `<div class="sel-list">${fl.map((f) => `<div class="sel-item${E().selected?.el === f ? ' on' : ''}" data-id="${f.id}">${ic({ image: 'image', textbox: 'text_fields', shape: 'category' }[f.dataset.type] || 'category')}<span class="sel-name">${esc(f.dataset.name || `${f.dataset.type === 'image' ? 'Picture' : f.dataset.type === 'textbox' ? 'Text Box' : 'Shape'}`)}</span><small>${f.dataset.wrap === 'behind' ? 'Behind text' : 'In front'}</small><button class="ibtn eye" title="Show/Hide">${ic(f.style.visibility === 'hidden' ? 'visibility_off' : 'visibility')}</button></div>`).join('')}</div>` : '<p class="muted">There are no floating objects in this document. Insert a picture, shape or text box to see it here.</p>',
      bind: (box) => box.querySelectorAll('.sel-item').forEach((it) => { const f = document.getElementById(it.dataset.id); it.onclick = (e) => { if (e.target.closest('.eye')) { GW.change('Visibility', () => { f.style.visibility = f.style.visibility === 'hidden' ? '' : 'hidden'; }); P.update(true); return; } E().select(f); f.scrollIntoView({ behavior: 'smooth', block: 'center' }); P.update(true); }; }),
    };
  };
  R.comments = () => {
    const list = GW.doc.comments;
    return {
      title: 'Comments',
      html: `<div class="pfoot top"><button class="btn sm primary" id="cmNew">${ic('add_comment')} New</button></div>${list.map((c, i) => `<div class="cm-card${c.done ? ' done' : ''}" data-i="${i}"><div class="cm-h"><span class="cm-av">${esc((c.author || 'Y')[0])}</span><b>${esc(c.author || 'You')}</b><small>${new Date(c.time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</small><button class="ibtn" data-del="${i}" title="Delete">${ic('delete')}</button></div><div class="cm-q">${esc($(`#doc .cmt[data-c="${c.id}"]`)?.textContent?.slice(0, 80) || '')}</div><div class="cm-t">${esc(c.text)}</div>${(c.replies || []).map((r) => `<div class="cm-r"><b>${esc(r.author)}</b> ${esc(r.text)}</div>`).join('')}<div class="cm-f"><input placeholder="Reply" data-rep="${i}"><button class="ibtn" data-res="${i}" title="${c.done ? 'Reopen' : 'Resolve'}">${ic(c.done ? 'undo' : 'check_circle')}</button></div></div>`).join('') || '<p class="muted">No comments yet. Select some text and click New.</p>'}`,
      bind: (box) => {
        box.querySelector('#cmNew').onmousedown = (e) => e.preventDefault();
        box.querySelector('#cmNew').onclick = () => P.newComment();
        box.querySelectorAll('.cm-card').forEach((c) => c.onclick = (e) => { if (e.target.closest('button,input')) return; const cm = list[+c.dataset.i]; const s = $(`#doc .cmt[data-c="${cm.id}"]`); if (s) { s.scrollIntoView({ behavior: 'smooth', block: 'center' }); s.classList.add('flash'); setTimeout(() => s.classList.remove('flash'), 1200); } });
        box.querySelectorAll('[data-del]').forEach((b) => b.onclick = () => P.deleteComment(+b.dataset.del));
        box.querySelectorAll('[data-res]').forEach((b) => b.onclick = () => GW.change('Resolve', () => { const c = list[+b.dataset.res]; c.done = !c.done; }) || P.update(true));
        box.querySelectorAll('[data-rep]').forEach((inp) => inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' && inp.value.trim()) { GW.change('Reply', () => { const c = list[+inp.dataset.rep]; (c.replies = c.replies || []).push({ author: GW.doc.props.author || 'You', text: inp.value.trim() }); }); P.update(true); } });
      },
    };
  };
  P.newComment = async () => {
    const saved = E().saveSel();
    if (!saved || saved.collapsed) { GW.toast('Select the text you want to comment on first.'); return; }
    const t = await GW.dialog('New Comment', '<textarea id="cmT" rows="4" style="width:100%" placeholder="Start a conversation"></textarea>', [{ label: 'Post', primary: true, run: (sc) => $('#cmT', sc).value.trim() || false }, { label: 'Cancel', value: null }]);
    if (!t) return;
    E().restoreSel(saved);
    const id = GW.uid('c');
    GW.change('New Comment', () => {
      const r = getSelection().getRangeAt(0);
      try { const span = document.createElement('span'); span.className = 'cmt'; span.dataset.c = id; span.appendChild(r.extractContents()); r.insertNode(span); } catch { document.execCommand('insertHTML', false, `<span class="cmt" data-c="${id}">${esc(r.toString())}</span>`); }
      GW.doc.comments.push({ id, text: t, author: GW.doc.props.author || localStorage.getItem('gw-author') || 'You', time: Date.now() });
    });
    if (P.current !== 'comments') P.open('comments'); else P.update(true);
  };
  P.deleteComment = (i) => {
    if (i == null) { const s = getSelection().anchorNode; const sp = (s?.nodeType === 3 ? s.parentNode : s)?.closest?.('.cmt'); i = sp ? GW.doc.comments.findIndex((c) => c.id === sp.dataset.c) : GW.doc.comments.length - 1; }
    const c = GW.doc.comments[i]; if (!c) return;
    GW.change('Delete Comment', () => { GW.doc.comments.splice(i, 1); $$(`#doc .cmt[data-c="${c.id}"]`).forEach((s) => s.replaceWith(...s.childNodes)); });
    P.update(true);
  };
  P.stepComment = (d) => { const spans = $$('#doc .cmt'); if (!spans.length) { GW.toast('There are no comments.'); return; } P.ci = ((P.ci ?? -1) + d + spans.length) % spans.length; spans[P.ci].scrollIntoView({ behavior: 'smooth', block: 'center' }); spans[P.ci].classList.add('flash'); setTimeout(() => spans[P.ci]?.classList.remove('flash'), 1200); };
  R.editor = () => {
    const text = $('#doc').innerText; const words = text.split(/\s+/).filter(Boolean);
    const doubles = (text.match(/\b(\w+)\s+\1\b/gi) || []).slice(0, 10);
    const spaces = (text.match(/ {2,}/g) || []).length;
    const longS = text.split(/[.!?]\s/).filter((s) => s.split(/\s+/).length > 35).length;
    return { title: 'Editor', html: `<div class="ed-score"><b>${Math.max(40, 100 - doubles.length * 6 - spaces * 2 - longS * 4)}%</b><span>Editor score</span></div><p class="muted">Spelling is checked as you type — right-click a word with a red underline for suggestions.</p>
      <div class="ed-i">${ic('content_copy')}<div><b>Repeated words</b><small>${doubles.length ? doubles.map(esc).join(', ') : 'None found'}</small></div></div>
      <div class="ed-i">${ic('space_bar')}<div><b>Extra spaces</b><small>${spaces ? `${spaces} place${spaces > 1 ? 's' : ''} with double spaces` : 'None found'}</small></div>${spaces ? '<button class="btn sm" id="fixSp">Fix all</button>' : ''}</div>
      <div class="ed-i">${ic('short_text')}<div><b>Long sentences</b><small>${longS ? `${longS} sentence${longS > 1 ? 's' : ''} longer than 35 words` : 'None found'}</small></div></div>
      <div class="ed-i">${ic('notes')}<div><b>${words.length} words</b><small>About ${Math.max(1, Math.round(words.length / 230))} min reading time</small></div></div>`,
    bind: (box) => box.querySelector('#fixSp')?.addEventListener('click', () => { GW.change('Fix Spaces', () => { const w = document.createTreeWalker($('#doc'), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) n.textContent = n.textContent.replace(/ {2,}/g, ' '); }); P.update(true); }) };
  };
  R.a11y = () => {
    const issues = [];
    $$('#doc img, #floats .float[data-type="image"] img').forEach((im) => { if (!im.alt) issues.push(['Missing alternative text', 'Picture', im]); });
    if (!$('#doc h1, #doc h2, #doc [data-style="title"]')) issues.push(['No headings', 'Use heading styles so readers can navigate the document.', null]);
    $$('#doc table').forEach((t) => { if (t.classList.contains('no-header')) issues.push(['Table has no header row', 'Table', t]); });
    return { title: 'Accessibility', html: issues.length ? issues.map(([a, b], i) => `<div class="a11y-item" data-i="${i}">${ic('error', 'c-red')}<div><b>${esc(a)}</b><br><small>${esc(b)}</small></div></div>`).join('') : `<p>${ic('check_circle', 'c-green')} No accessibility issues found.</p>`, bind: (box) => box.querySelectorAll('.a11y-item').forEach((it) => it.onclick = () => { const el = issues[+it.dataset.i][2]; if (!el) return; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); if (el.tagName === 'IMG') { E().select(el.closest('.float') || el, el.closest('.float') ? 'float' : 'img'); P.altText(); } }) };
  };
  P.altText = async () => {
    const s = E().selected; const img = s?.el.tagName === 'IMG' ? s.el : s?.el.querySelector('img'); if (!img) return;
    const v = await GW.dialog('Alt Text', `<p class="muted">How would you describe this picture to someone who is blind or low vision?</p><textarea id="alt" rows="4" style="width:100%">${esc(img.alt || '')}</textarea>`, [{ label: 'OK', primary: true, run: (sc) => $('#alt', sc).value }, { label: 'Cancel', value: null }]);
    if (v != null) GW.change('Alt Text', () => { img.alt = v; });
  };

  // ---------------------------------------------------------------- dialogs
  P.fontDialog = async () => {
    const st = E().state(); const saved = E().saveSel();
    const r = await GW.dialog('Font', `<label class="fl">Font<select id="fF">${GW.FONT_LIST.map((f) => `<option ${f === st.font ? 'selected' : ''} style="font-family:${GW.fontCss(f)}">${f}</option>`).join('')}</select></label><label class="fl">Size<input type="number" id="fS" value="${st.size || 12}" step="0.5"></label>
      <label class="chk"><input type="checkbox" id="fB" ${st.bold ? 'checked' : ''}> Bold</label><label class="chk"><input type="checkbox" id="fI" ${st.italic ? 'checked' : ''}> Italic</label><label class="chk"><input type="checkbox" id="fU" ${st.underline ? 'checked' : ''}> Underline</label><label class="chk"><input type="checkbox" id="fK"> Strikethrough</label><label class="chk"><input type="checkbox" id="fC"> All caps</label><label class="chk"><input type="checkbox" id="fSc"> Small caps</label>
      <label class="fl">Character spacing (pt)<input type="number" id="fSp" value="0" step="0.5"></label><div class="font-prev" id="fP">The quick brown fox jumps over the lazy dog</div>`,
    [{ label: 'OK', primary: true, run: (sc) => ({ f: $('#fF', sc).value, s: +$('#fS', sc).value, b: $('#fB', sc).checked, i: $('#fI', sc).checked, u: $('#fU', sc).checked, k: $('#fK', sc).checked, c: $('#fC', sc).checked, sc: $('#fSc', sc).checked, sp: +$('#fSp', sc).value }) }, { label: 'Cancel', value: null }],
    { onOpen: (sc) => { const upd = () => { const p = $('#fP', sc); p.style.fontFamily = GW.fontCss($('#fF', sc).value); p.style.fontSize = `${$('#fS', sc).value}pt`; p.style.fontWeight = $('#fB', sc).checked ? 'bold' : ''; p.style.fontStyle = $('#fI', sc).checked ? 'italic' : ''; p.style.textDecoration = [$('#fU', sc).checked && 'underline', $('#fK', sc).checked && 'line-through'].filter(Boolean).join(' '); p.style.textTransform = $('#fC', sc).checked ? 'uppercase' : ''; p.style.fontVariant = $('#fSc', sc).checked ? 'small-caps' : ''; p.style.letterSpacing = `${$('#fSp', sc).value}pt`; }; sc.querySelectorAll('input,select').forEach((i) => i.addEventListener('input', upd)); upd(); } });
    if (!r) return; E().restoreSel(saved);
    GW.change('Font', () => E().inlineStyle({ fontFamily: GW.fontCss(r.f), fontSize: `${r.s}pt`, fontWeight: r.b ? 'bold' : 'normal', fontStyle: r.i ? 'italic' : 'normal', textDecoration: [r.u && 'underline', r.k && 'line-through'].filter(Boolean).join(' ') || 'none', textTransform: r.c ? 'uppercase' : '', fontVariant: r.sc ? 'small-caps' : '', letterSpacing: r.sp ? `${r.sp}pt` : '' }));
  };
  P.paragraphDialog = async () => {
    const p = E().selectedParas()[0]; const cs = p ? getComputedStyle(p) : null; const saved = E().saveSel();
    const r = await GW.dialog('Paragraph', `<label class="fl">Alignment<select id="pA"><option value="left">Left</option><option value="center">Centered</option><option value="right">Right</option><option value="justify">Justified</option></select></label>
      <div class="two"><label class="fl">Indent left (cm)<input type="number" step="0.25" id="pL" value="${p ? (parseFloat(p.style.marginLeft) || 0) : 0}"></label><label class="fl">Indent right (cm)<input type="number" step="0.25" id="pR" value="${p ? (parseFloat(p.style.marginRight) || 0) : 0}"></label></div>
      <div class="two"><label class="fl">Spacing before (pt)<input type="number" id="pB" value="${cs ? Math.round(parseFloat(cs.marginTop) * 0.75) : 0}"></label><label class="fl">Spacing after (pt)<input type="number" id="pAf" value="${cs ? Math.round(parseFloat(cs.marginBottom) * 0.75) : 8}"></label></div>
      <label class="fl">Line spacing<select id="pLs"><option value="1">Single</option><option value="1.15" selected>1.15</option><option value="1.5">1.5 lines</option><option value="2">Double</option></select></label>`,
    [{ label: 'OK', primary: true, run: (sc) => ({ a: $('#pA', sc).value, l: +$('#pL', sc).value, r: +$('#pR', sc).value, b: +$('#pB', sc).value, af: +$('#pAf', sc).value, ls: $('#pLs', sc).value }) }, { label: 'Cancel', value: null }],
    { onOpen: (sc) => { if (cs) $('#pA', sc).value = ['start', 'left'].includes(cs.textAlign) ? 'left' : cs.textAlign; } });
    if (!r) return; E().restoreSel(saved);
    E().para('align', r.a); E().para('indentL', r.l); E().para('indentR', r.r); E().para('before', r.b); E().para('after', r.af); E().para('line', r.ls);
  };
  P.pageSetupDialog = async () => {
    const pg = GW.doc.page; const [t, r, b, l] = pg.margins;
    const res = await GW.dialog('Page Setup', `<div class="two"><label class="fl">Top (cm)<input type="number" step="0.1" id="mT" value="${t}"></label><label class="fl">Bottom (cm)<input type="number" step="0.1" id="mB" value="${b}"></label><label class="fl">Left (cm)<input type="number" step="0.1" id="mL" value="${l}"></label><label class="fl">Right (cm)<input type="number" step="0.1" id="mR" value="${r}"></label></div>
      <label class="fl">Orientation<select id="pO"><option value="portrait">Portrait</option><option value="landscape" ${pg.orient === 'landscape' ? 'selected' : ''}>Landscape</option></select></label><label class="fl">Paper size<select id="pS">${Object.keys(GW.PAGE_SIZES).map((k) => `<option ${pg.size === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
      <div class="two"><label class="fl">Header from edge (cm)<input type="number" step="0.1" id="hD" value="${pg.headerDist.toFixed(2)}"></label><label class="fl">Footer from edge (cm)<input type="number" step="0.1" id="fD" value="${pg.footerDist.toFixed(2)}"></label></div>`,
    [{ label: 'OK', primary: true, run: (sc) => ({ m: [+$('#mT', sc).value, +$('#mR', sc).value, +$('#mB', sc).value, +$('#mL', sc).value], o: $('#pO', sc).value, s: $('#pS', sc).value, h: +$('#hD', sc).value, f: +$('#fD', sc).value }) }, { label: 'Cancel', value: null }]);
    if (res) GW.change('Page Setup', () => { Object.assign(GW.doc.page, { margins: res.m, orient: res.o, size: res.s, headerDist: res.h, footerDist: res.f }); });
  };
  P.replaceDialog = async () => {
    const r = await GW.dialog('Find and Replace', '<label class="fl">Find what<input id="rF"></label><label class="fl">Replace with<input id="rR"></label><label class="chk"><input type="checkbox" id="rC"> Match case</label><label class="chk"><input type="checkbox" id="rW"> Find whole words only</label>', [{ label: 'Replace All', primary: true, run: (sc) => ({ f: $('#rF', sc).value, r: $('#rR', sc).value, c: $('#rC', sc).checked, w: $('#rW', sc).checked }) }, { label: 'Close', value: null }]);
    if (!r?.f) return;
    const e2 = r.f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); const re = new RegExp(r.w ? `\\b${e2}\\b` : e2, r.c ? 'g' : 'gi'); let n = 0;
    GW.change('Replace', () => { const w = document.createTreeWalker($('#doc'), NodeFilter.SHOW_TEXT); let nd; while ((nd = w.nextNode())) { const t = nd.textContent.replace(re, () => { n++; return r.r; }); if (t !== nd.textContent) nd.textContent = t; } });
    GW.toast(n ? `All done. We made ${n} replacement${n > 1 ? 's' : ''}.` : 'We couldn\'t find what you were looking for.');
  };
  P.gotoDialog = async () => { const n = await GW.prompt('Go To', 'Enter page number', '1'); const k = parseInt(n, 10); if (k > 0) $('#scroller').scrollTo({ top: (k - 1) * (GW.pageDims().H + 24) * E().zoom, behavior: 'smooth' }); };
  P.sortDialog = async () => {
    const r = await GW.dialog('Sort Text', '<label class="rad"><input type="radio" name="so" value="asc" checked> Ascending (A to Z)</label><label class="rad"><input type="radio" name="so" value="desc"> Descending (Z to A)</label>', [{ label: 'OK', primary: true, run: (sc) => sc.querySelector('input[name="so"]:checked').value }, { label: 'Cancel', value: null }]);
    if (!r) return; const paras = E().selectedParas(); if (paras.length < 2) { GW.toast('Select the paragraphs you want to sort.'); return; }
    GW.change('Sort', () => { const parent = paras[0].parentNode; const sorted = [...paras].sort((a, b) => a.textContent.localeCompare(b.textContent, undefined, { numeric: true }) * (r === 'asc' ? 1 : -1)); const marker = document.createComment('s'); paras[0].before(marker); paras.forEach((p) => p.remove()); marker.after(...sorted); marker.remove(); void parent; });
  };
  P.bookmarkDialog = async () => { const n = await GW.prompt('Bookmark', 'Bookmark name', 'Bookmark1'); if (!n) return; const p = E().selectedParas()[0]; if (p) GW.change('Bookmark', () => { p.id = n.replace(/\s+/g, '_'); }); GW.toast(`Bookmark "${n}" added. Link to it with #${n.replace(/\s+/g, '_')}.`); };
  P.symbolDialog = async (emoji) => {
    const chars = emoji ? '😀😂😊😍🥳😎🤔👍👏🙏🎉❤️🔥✨⭐✅❌⚠️📌📎📅📊💡🚀🎯🏆🎁☕🍀🌍' : '©®™°±×÷≈≠≤≥∞√∑∏∫πΩαβγδεθλμσφψω€£¥¢§¶†‡•…‰′″←↑→↓↔⇒⇔★☆♠♣♥♦✓✗☐☑☎✉☀☁☂☺♪♫¼½¾¹²³ÇçĞğİıÖöŞşÜü';
    let pick = null; const saved = E().saveSel();
    await GW.dialog(emoji ? 'Emoji' : 'Symbol', `<div class="sym-grid">${[...chars].map((c) => `<button class="symb" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>`, [{ label: 'Insert', primary: true, run: () => pick || false }, { label: 'Cancel', value: null }], { width: 540, onOpen: (sc) => sc.querySelectorAll('.symb').forEach((b) => { b.onclick = () => { sc.querySelectorAll('.symb').forEach((x) => x.classList.remove('on')); b.classList.add('on'); pick = b.dataset.c; }; b.ondblclick = () => { pick = b.dataset.c; sc.querySelector('.btn.primary').click(); }; }) });
    if (pick) { E().restoreSel(saved); E().insertHtml(esc(pick), 'Symbol'); }
  };
  P.equationDialog = async () => {
    const saved = E().saveSel();
    const r = await GW.dialog('Equation', '<p class="muted">Type an equation. Use ^ for superscript and _ for subscript, e.g. <code>E = mc^2</code> or <code>x_1 + x_2</code>.</p><input id="eq" style="width:100%;font-family:Cambria Math,serif;font-size:18px" value="a^2 + b^2 = c^2">', [{ label: 'Insert', primary: true, run: (sc) => $('#eq', sc).value }, { label: 'Cancel', value: null }]);
    if (!r) return; E().restoreSel(saved);
    const html = esc(r).replace(/\^(\w+|\([^)]*\))/g, (m, g) => `<sup>${g.replace(/^\(|\)$/g, '')}</sup>`).replace(/_(\w+|\([^)]*\))/g, (m, g) => `<sub>${g.replace(/^\(|\)$/g, '')}</sub>`).replace(/sqrt/g, '√').replace(/\bpi\b/g, 'π').replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/!=/g, '≠');
    E().insertHtml(`<span style="font-family:'Cambria Math',Cambria,serif;font-style:italic">${html}</span>&nbsp;`, 'Equation');
  };
  P.wordCount = () => {
    const t = $('#doc').innerText; const words = t.split(/\s+/).filter(Boolean).length;
    GW.dialog('Word Count', `<table class="keys"><tr><td>Pages</td><td><b>${E().pageCount}</b></td></tr><tr><td>Words</td><td><b>${words}</b></td></tr><tr><td>Characters (no spaces)</td><td><b>${t.replace(/\s/g, '').length}</b></td></tr><tr><td>Characters (with spaces)</td><td><b>${t.replace(/\n/g, '').length}</b></td></tr><tr><td>Paragraphs</td><td><b>${$$('#doc p, #doc li, #doc h1, #doc h2, #doc h3, #doc h4').filter((p) => p.textContent.trim()).length}</b></td></tr><tr><td>Lines (approx.)</td><td><b>${Math.round($('#doc').offsetHeight / 22)}</b></td></tr></table>`, [{ label: 'Close', primary: true }]);
  };
  P.zoomDialog = async () => {
    const r = await GW.dialog('Zoom', `${[200, 100, 75].map((z) => `<label class="rad"><input type="radio" name="zz" value="${z}"> ${z}%</label>`).join('')}<label class="rad"><input type="radio" name="zz" value="width" checked> Page width</label><label class="rad"><input type="radio" name="zz" value="page"> Whole page</label><label class="fl">Percent<input type="number" id="zP" value="${Math.round(E().zoom * 100)}"></label>`, [{ label: 'OK', primary: true, run: (sc) => { const c = sc.querySelector('input[name="zz"]:checked').value; if (+$('#zP', sc).value !== Math.round(E().zoom * 100)) return +$('#zP', sc).value / 100; return isNaN(+c) ? c : +c / 100; } }, { label: 'Cancel', value: null }]);
    if (r) E().setZoom(r);
  };
  P.ruler = () => {
    let r = $('#ruler'); if (!document.body.classList.contains('ruler')) { r?.remove(); return; }
    if (!r) { r = document.createElement('div'); r.id = 'ruler'; $('#editorArea').prepend(r); }
    const Pd = GW.pageDims(); const cm = Math.floor(Pd.wCm || 21);
    r.innerHTML = `<div class="rl-in" style="width:${Pd.W * E().zoom}px">${Array.from({ length: cm + 1 }, (_, i) => `<i style="left:${i * GW.PX_PER_CM * E().zoom}px">${i}</i>`).join('')}<b style="left:0;width:${Pd.mL * E().zoom}px"></b><b style="right:0;width:${Pd.mR * E().zoom}px"></b></div>`;
  };
  P.helpDialog = () => GW.dialog('geeWrite Help', `<div class="help"><h4>Easy shortcuts</h4><table class="keys">${[['/', 'Quick insert menu (on an empty line)'], ['# + space', 'Heading 1'], ['## + space', 'Heading 2'], ['- + space', 'Bulleted list'], ['1. + space', 'Numbered list'], ['> + space', 'Quote'], ['[] + space', 'Checklist'], ['--- + space', 'Divider line']].map(([k, d]) => `<tr><td><kbd>${k}</kbd></td><td>${d}</td></tr>`).join('')}</table>
    <h4>Keyboard</h4><table class="keys">${[['Ctrl+N / O / S', 'New / Open / Save'], ['Ctrl+P', 'Print'], ['Ctrl+Z / Y', 'Undo / Redo'], ['Ctrl+B / I / U', 'Bold / Italic / Underline'], ['Ctrl+E / L / R / J', 'Center / Left / Right / Justify'], ['Ctrl+Alt+1 / 2 / 3', 'Heading 1 / 2 / 3'], ['Ctrl+Enter', 'Page break'], ['Ctrl+K', 'Insert link'], ['Ctrl+F / H', 'Find / Replace'], ['Ctrl+mouse wheel', 'Zoom']].map(([k, d]) => `<tr><td><kbd>${k}</kbd></td><td>${d}</td></tr>`).join('')}</table>
    <h4>Pictures</h4><p>Drop or paste a picture anywhere on the page. Drag it freely — it can sit in front of or behind your text. Use the <b>Layout Options</b> button next to a selected picture to change how text wraps.</p></div>`, [{ label: 'Close', primary: true }], { width: 600 });
  P.aboutDialog = () => GW.dialog('About geeWrite', `<div style="display:flex;gap:16px;align-items:center"><img src="logo.png" width="64"><div><b style="font-size:18px">geeWrite 1.0</b><p class="muted">A simple word processor that opens and saves Word (.docx) documents.</p></div></div>`);

  // ---------------------------------------------------------------- misc commands
  GW.cmd.clip = (kind) => { E().focusDoc(); document.execCommand(kind); };
  GW.cmd.paste = async (plain) => {
    E().focusDoc();
    try {
      const items = await navigator.clipboard.read();
      for (const it of items) { const img = it.types.find((x) => x.startsWith('image/')); if (img) { await E().insertImage(await GW.readAsDataUrl(await it.getType(img))); return; } }
      const text = await navigator.clipboard.readText();
      if (plain || !items.some((i) => i.types.includes('text/html'))) { GW.change('Paste', () => document.execCommand('insertText', false, text)); return; }
      const html = await (await items.find((i) => i.types.includes('text/html')).getType('text/html')).text();
      GW.change('Paste', () => document.execCommand('insertHTML', false, GW.sanitizeHtml(html)));
    } catch { if (GW.clipObj) { GW.change('Paste', () => { $('#floats').insertAdjacentHTML('beforeend', GW.clipObj.replace(/id="[^"]+"/, `id="${GW.uid('f')}"`)); }); } else document.execCommand('paste'); }
  };
  GW.cmd.imgFilter = (kind, v) => {
    const s = E().selected; const img = s?.el.tagName === 'IMG' ? s.el : s?.el.querySelector('img'); if (!img) return;
    GW.change('Picture', () => { const f = JSON.parse(img.dataset.fx || '{}'); if (kind === 'reset') Object.keys(f).forEach((k) => delete f[k]); else f[kind] = v; img.dataset.fx = JSON.stringify(f); img.style.filter = Object.entries(f).map(([k, val]) => `${k}(${val})`).join(' '); });
  };
  GW.cmd.picStyle = (css) => { const s = E().selected; const img = s?.el.tagName === 'IMG' ? s.el : s?.el.querySelector('img'); if (!img) return; GW.change('Picture Style', () => Object.assign(img.style, css)); };
  GW.cmd.changePicture = async () => {
    const s = E().selected; const img = s?.el.tagName === 'IMG' ? s.el : s?.el.querySelector('img'); if (!img) return;
    const pick = async (url) => GW.change('Change Picture', () => { img.src = url; });
    if (window.host?.pickMedia) { const f = (await window.host.pickMedia('image'))[0]; if (f) pick(GW.bufToDataUrl(f.data, GW.MIME[f.ext] || 'image/png')); }
    else { const i = $('#mediaInput'); i.accept = 'image/*'; i.onchange = async () => { if (i.files[0]) pick(await GW.readAsDataUrl(i.files[0])); i.value = ''; }; i.click(); }
  };
  GW.cmd.size = (dim, v) => {
    const s = E().selected; if (!s) return; const px = (parseFloat(String(v).replace(',', '.')) || 0) * GW.PX_PER_CM; if (px <= 0) return;
    GW.change('Size', () => { const el = s.el; const ar = el.offsetWidth / el.offsetHeight; if (s.kind === 'img') { el.style.width = `${dim === 'w' ? px : px * ar}px`; el.style.height = 'auto'; } else { if (dim === 'w') { el.style.width = `${px}px`; if (el.dataset.type === 'image') el.style.height = `${px / ar}px`; } else { el.style.height = `${px}px`; if (el.dataset.type === 'image') el.style.width = `${px * ar}px`; } if (el.dataset.shape) el.querySelector('svg').replaceWith(GW.shapeSvgEl(el)); } });
    E().drawSel();
  };
  GW.cmd.shapeColor = (which, c) => { const s = E().selected; if (s?.kind !== 'float') return; GW.change('Shape Color', () => { const f = s.el; if (f.dataset.shape) { f.dataset[which] = c || 'none'; f.querySelector('svg').replaceWith(GW.shapeSvgEl(f)); } else if (which === 'fill') f.style.background = c || ''; else { f.classList.toggle('noborder', !c); f.style.borderColor = c || ''; } }); };
  GW.cmd.columns = (n) => {
    const paras = E().selectedParas(); const blocks = [...new Set(paras.map((p) => E().blockOf(p)).filter(Boolean))];
    GW.change('Columns', () => {
      if (n === 1) { blocks.forEach((b) => { const c = b.closest('.cols') || (b.classList.contains('cols') ? b : null); if (c) c.replaceWith(...c.childNodes); }); return; }
      const target = blocks.length > 1 ? blocks : [...$('#doc').children];
      const wrap = document.createElement('div'); wrap.className = 'cols'; wrap.style.columnCount = n; target[0].before(wrap); target.forEach((b) => wrap.appendChild(b));
    });
  };
  GW.cmd.dropCap = () => { const p = E().selectedParas()[0]; if (!p || !p.textContent.trim()) return; GW.change('Drop Cap', () => { p.classList.toggle('dropcap'); }); };
  GW.cmd.footnote = async () => {
    const t = await GW.prompt('Footnote', 'Footnote text', ''); if (!t) return;
    const n = $$('#doc sup.fn').length + 1;
    E().insertHtml(`<sup class="fn" data-fn="${n}">${n}</sup>`, 'Footnote');
    GW.change('Footnote', () => { let notes = $('#doc .footnotes'); if (!notes) { $('#doc').insertAdjacentHTML('beforeend', '<hr class="fn-rule"><div class="footnotes"></div>'); notes = $('#doc .footnotes'); } notes.insertAdjacentHTML('beforeend', `<p style="font-size:10pt;margin:0"><sup>${n}</sup> ${esc(t)}</p>`); });
  };
  GW.cmd.citation = async () => { const a = await GW.prompt('Insert Citation', 'Author and year (e.g. Smith, 2024)', ''); if (a) E().insertHtml(` (${esc(a)})`, 'Citation'); };
  GW.cmd.bibliography = () => E().insertBlock('<h1>Bibliography</h1><p>Author, A. (Year). <i>Title of work</i>. Publisher.</p>', 'Bibliography');
  GW.cmd.caption = async () => { const n = $$('#doc .caption').length + 1; const t = await GW.prompt('Insert Caption', 'Caption', `Figure ${n}: `); if (t) E().insertBlock(`<p class="caption" style="font-size:9pt;font-style:italic;color:#0E2841">${esc(t)}</p>`, 'Caption'); };
  GW.cmd.thesaurus = () => { const w = getSelection().toString().trim() || 'word'; GW.toast(`Look up synonyms for "${w}" — the thesaurus needs an online dictionary, which isn't available offline.`, 4500); };
  GW.cmd.readAloud = () => {
    if (GW.speaking) { speechSynthesis.cancel(); GW.speaking = false; GW.ribbon.update(); return; }
    const text = getSelection().toString() || $('#doc').innerText; if (!text.trim()) return;
    const u = new SpeechSynthesisUtterance(text); u.lang = document.documentElement.lang || navigator.language; u.onend = u.onerror = () => { GW.speaking = false; GW.ribbon.update(); };
    speechSynthesis.speak(u); GW.speaking = true; GW.ribbon.update();
  };
  GW.cmd.dictate = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { GW.toast('Dictation needs speech recognition, which is not available on this system.'); return; }
    if (GW.dictating) { GW.dictating.stop(); GW.dictating = null; GW.ribbon.update(); return; }
    const r = new SR(); r.lang = navigator.language; r.continuous = true;
    r.onresult = (e) => { const t2 = [...e.results].slice(e.resultIndex).map((x) => x[0].transcript).join(' '); E().focusDoc(); document.execCommand('insertText', false, `${t2} `); };
    r.onerror = r.onend = () => { GW.dictating = null; GW.ribbon.update(); };
    try { r.start(); GW.dictating = r; GW.ribbon.update(); } catch { GW.toast('Dictation could not start.'); }
  };
  GW.cmd.screenshot = async () => { try { const s = await navigator.mediaDevices.getDisplayMedia({ video: true }); const v = document.createElement('video'); v.srcObject = s; await v.play(); const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); s.getTracks().forEach((t2) => t2.stop()); await E().insertImage(c.toDataURL('image/png')); } catch { GW.toast('Screen capture was cancelled or is not available.'); } };
  GW.cmd.mode = (m) => { GW.readOnly = m === 'view'; $('#doc').contentEditable = GW.readOnly ? 'false' : 'true'; document.body.classList.toggle('readonly', GW.readOnly); GW.ribbon.render(); GW.toast(GW.readOnly ? 'Viewing — the document is read-only.' : 'Editing'); };
  GW.cmd.view = (v) => { E().view = v; document.body.classList.toggle('read-mode', v === 'read'); if (v === 'read') { GW.cmd.mode('view'); E().setZoom('page'); } else { if (GW.readOnly) GW.cmd.mode('edit'); E().setZoom('auto'); } E().relayout(); GW.ribbon.render(); GW.updateStatus(); };
  GW.cmd.focus = () => { document.body.classList.toggle('focus-mode'); if (document.body.classList.contains('focus-mode')) GW.toast('Focus mode — press Esc to exit.'); requestAnimationFrame(() => E().applyZoom()); };
  GW.cmd.exportPdf = async () => {
    const cleanup = GW.renderForPrint();
    document.body.classList.add('printing');
    try { await new Promise((r) => setTimeout(r, 300)); if (window.host?.exportPdf) { const p = await window.host.exportPdf({ name: GW.file.name }); if (p) GW.toast(`Exported to ${p}`); } else window.print(); } finally { document.body.classList.remove('printing'); cleanup(); }
  };
  GW.cmd.print = async () => { const cleanup = GW.renderForPrint(); document.body.classList.add('printing'); try { await new Promise((r) => setTimeout(r, 300)); if (window.host?.print) await window.host.print(); else window.print(); } finally { document.body.classList.remove('printing'); cleanup(); } };
  // print: one physical page per sheet, cloned from the paginated view
  GW.renderForPrint = () => {
    const Pd = GW.pageDims(); const step = Pd.H + 24; const n = E().pageCount || 1;
    const area = document.createElement('div'); area.id = 'printArea';
    const style = document.createElement('style'); style.textContent = `@page { size: ${Pd.wCm}cm ${Pd.hCm}cm; margin: 0 }`; document.head.appendChild(style);
    const src = $('#pages').cloneNode(true); src.querySelectorAll('#selLayer').forEach((x) => x.remove()); src.removeAttribute('id');
    src.querySelectorAll('[contenteditable]').forEach((x) => x.removeAttribute('contenteditable'));
    for (let i = 0; i < n; i++) {
      const pg = document.createElement('div'); pg.className = 'print-page'; pg.style.width = `${Pd.W}px`; pg.style.height = `${Pd.H}px`;
      const c = src.cloneNode(true); c.classList.add('print-doc'); c.style.cssText = `position:absolute;left:0;top:${-i * step}px;width:${Pd.W}px;height:${n * step}px`;
      pg.appendChild(c); area.appendChild(pg);
    }
    document.body.appendChild(area);
    return () => { area.remove(); style.remove(); };
  };

  // selftest hook (npm run selftest -- in.docx out.docx pngDir)
  GW.selftest = async (b64, wantPng) => {
    const bin = atob(b64); const buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    const res = await GW.importDocx(buf.buffer);
    GW.loadDocument(res, { path: null, name: 'selftest' });
    await new Promise((r) => setTimeout(r, 500)); E().positionPendingFloats(); await new Promise((r) => setTimeout(r, 300));
    const pngs = [];
    if (wantPng) {
      E().setZoom(1); await new Promise((r) => setTimeout(r, 300));
      const Pd = GW.pageDims(); const step = Pd.H + 24;
      for (let i = 0; i < Math.min(E().pageCount, 6); i++) {
        const cleanup = GW.renderForPrint(); const area = $('#printArea'); area.style.display = 'block'; area.style.position = 'fixed'; area.style.left = '0'; area.style.top = '0'; area.style.zIndex = '99999';
        [...area.children].forEach((pg, k) => { pg.style.display = k === i ? 'block' : 'none'; });
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        pngs.push(await window.host.capture({ x: 0, y: 0, width: Math.round(Pd.W), height: Math.round(Pd.H) }));
        cleanup(); void step;
      }
    }
    const out = await GW.exportDocx();
    const u8 = new Uint8Array(out); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return { docx: btoa(s), pngs, report: { pages: E().pageCount, blocks: $('#doc').children.length, floats: $('#floats').children.length, tables: $$('#doc table').length, images: $$('#doc img').length, comments: GW.doc.comments.length, warnings: res.warnings } };
  };
})(window.GW);
