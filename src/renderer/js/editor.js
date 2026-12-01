'use strict';
/* geeWrite — editor: pagination, floating objects, formatting, easy-mode tools */
(function (GW) {
  const { $, $$, esc, ic } = GW;
  const E = GW.editor = { zoom: 1, zoomMode: 'auto', sel: null, view: 'print' };
  const GAP = 24;
  let doc, pages, floats, selLayer;

  // ---------------------------------------------------------------- selection helpers
  E.saveSel = () => { const s = getSelection(); return s.rangeCount && doc.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null; };
  E.restoreSel = (r) => { if (!r) return; doc.focus({ preventScroll: true }); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
  E.inDoc = () => { const s = getSelection(); return s.rangeCount && doc.contains(s.anchorNode); };
  let lastRange = null;
  document.addEventListener('selectionchange', () => { const r = E.saveSel(); if (r) lastRange = r; });
  E.focusDoc = () => { if (!E.inDoc()) { if (lastRange) E.restoreSel(lastRange); else E.placeCaretStart(); } };
  E.placeCaretStart = () => { const f = doc.querySelector('p,h1,h2,h3,h4,li') || doc; const r = document.createRange(); r.setStart(f, 0); r.collapse(true); doc.focus({ preventScroll: true }); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
  E.blockOf = (n) => { while (n && n !== doc) { if (n.parentNode === doc) return n; n = n.parentNode; } return null; };
  E.paraOf = (n) => { if (n?.nodeType === 3) n = n.parentNode; return n?.closest?.('p,h1,h2,h3,h4,h5,h6,li,td,th') || E.blockOf(n); };
  E.selectedParas = () => {
    const s = getSelection(); if (!s.rangeCount || !doc.contains(s.anchorNode)) return lastRange ? paraInRange(lastRange) : [];
    return paraInRange(s.getRangeAt(0));
  };
  function paraInRange(r) {
    const all = $$('p,h1,h2,h3,h4,h5,h6,li', doc).filter((p) => !p.querySelector('p,li'));
    const out = all.filter((p) => r.intersectsNode(p));
    if (!out.length) { const p = E.paraOf(r.startContainer); if (p) out.push(p); }
    return out;
  }

  // ---------------------------------------------------------------- layout & pagination
  E.relayout = (full) => {
    if (!doc) return;
    cancelAnimationFrame(E._raf);
    E._raf = requestAnimationFrame(() => layoutNow(full));
  };
  function layoutNow() {
    const P = GW.pageDims(); const d = GW.doc;
    const web = E.view === 'web';
    pages.classList.toggle('web', web);
    doc.style.left = `${P.mL}px`; doc.style.top = `${P.mT}px`; doc.style.width = `${web ? Math.max(600, $('#scroller').clientWidth / E.zoom - 120) : P.W - P.mL - P.mR}px`;
    doc.style.columnCount = d.page.cols > 1 ? '' : '';
    if (!doc.firstElementChild) doc.innerHTML = '<p><br></p>';
    // build table of contents entries before measuring
    $$('.toc', doc).forEach((t) => buildToc(t));
    // reset spacers
    $$('[data-pb]', doc).forEach((n) => { n.style.marginTop = n.dataset.mt || ''; n.removeAttribute('data-pb'); n.removeAttribute('data-mt'); });
    const contentH = P.H - P.mT - P.mB; const step = P.H + GAP;
    let forceNext = false;
    const blocks = [...doc.children];
    if (!web) {
      for (const b of blocks) {
        const y = b.offsetTop, h = b.offsetHeight;
        const k = Math.floor((y + 0.5) / step);
        const pageStart = k * step, pageEnd = pageStart + contentH;
        let target = null;
        if (forceNext) target = (Math.floor((y - 1) / step) + 1) * step;
        else if (y + h > pageEnd + 0.5 && y > pageStart + 2) target = (k + 1) * step;
        else if (y >= pageEnd - 0.5) target = (k + 1) * step; // started inside the gap
        if (target != null && target > y) {
          const cur = parseFloat(getComputedStyle(b).marginTop) || 0;
          b.dataset.mt = b.style.marginTop || ''; b.dataset.pb = '1';
          b.style.marginTop = `${cur + (target - y)}px`;
        }
        forceNext = b.classList.contains('pagebreak');
      }
    }
    // number of pages
    const last = doc.lastElementChild; const end = last ? last.offsetTop + last.offsetHeight : 0;
    let n = web ? 1 : Math.max(1, Math.floor(Math.max(0, end - 1) / step) + 1);
    $$('.float', floats).forEach((f) => { const fy = parseFloat(f.style.top) || 0; const fk = Math.floor(fy / step) + 1; if (!web && fk > n && f.dataset.anchor == null) n = Math.min(fk, n + 50); });
    E.pageCount = n;
    renderSheets(n, P, web, end);
    $$('.toc', doc).forEach((t) => fillTocNumbers(t, step, P));
    const totalH = web ? end + P.mT + P.mB : n * step - GAP;
    pages.style.width = `${web ? doc.offsetWidth + P.mL + P.mR : P.W}px`; pages.style.height = `${totalH}px`;
    floats.style.height = selLayer.style.height = `${totalH}px`;
    applyZoom();
    E.drawSel();
    GW.updateStatus?.();
    GW.panes?.refreshNav?.();
  }
  function renderSheets(n, P, web, end) {
    const box = $('#sheets'); const d = GW.doc;
    const want = web ? 1 : n;
    while (box.children.length > want) box.lastElementChild.remove();
    for (let i = 0; i < want; i++) {
      let s = box.children[i];
      if (!s) {
        s = document.createElement('div'); s.className = 'sheet';
        s.innerHTML = '<div class="hdr" spellcheck="false"></div><div class="ftr" spellcheck="false"></div><div class="wm"></div>';
        box.appendChild(s);
        bindHeaderFooter(s);
      }
      Object.assign(s.style, { top: `${i * (P.H + GAP)}px`, width: `${web ? doc.offsetWidth + P.mL + P.mR : P.W}px`, height: `${web ? end + P.mT + P.mB : P.H}px`, background: d.pageColor || '#fff' });
      s.classList.toggle('bordered', !!d.pageBorder);
      const hdr = s.querySelector('.hdr'), ftr = s.querySelector('.ftr');
      Object.assign(hdr.style, { left: `${P.mL}px`, right: `${P.mR}px`, top: `${d.page.headerDist * GW.PX_PER_CM}px` });
      Object.assign(ftr.style, { left: `${P.mL}px`, right: `${P.mR}px`, bottom: `${d.page.footerDist * GW.PX_PER_CM}px` });
      if (document.activeElement !== hdr) hdr.innerHTML = fields(d.header, i + 1, n);
      if (document.activeElement !== ftr) ftr.innerHTML = fields(d.footer, i + 1, n);
      hdr.classList.toggle('empty', !d.header); ftr.classList.toggle('empty', !d.footer);
      const wm = s.querySelector('.wm'); wm.textContent = d.watermark || ''; wm.style.display = d.watermark ? '' : 'none';
    }
  }
  const fields = (html, page, total) => (html || '').replace(/<span class="fld-page"[^>]*>.*?<\/span>/g, `<span class="fld-page" contenteditable="false">${page}</span>`).replace(/<span class="fld-pages"[^>]*>.*?<\/span>/g, `<span class="fld-pages" contenteditable="false">${total}</span>`);
  function bindHeaderFooter(s) {
    ['hdr', 'ftr'].forEach((k) => {
      const el = s.querySelector(`.${k}`);
      el.ondblclick = () => { el.contentEditable = 'true'; el.classList.add('editing'); el.focus(); pages.classList.add('hf-edit'); };
      el.oninput = () => { GW.doc[k === 'hdr' ? 'header' : 'footer'] = el.innerHTML.replace(/<span class="fld-page"[^>]*>\d+<\/span>/g, '<span class="fld-page">1</span>').replace(/<span class="fld-pages"[^>]*>\d+<\/span>/g, '<span class="fld-pages">1</span>'); GW.setDirty(true); };
      el.onblur = () => { el.contentEditable = 'false'; el.classList.remove('editing'); pages.classList.remove('hf-edit'); GW.pushHistory('Header/Footer'); E.relayout(); };
    });
  }
  function buildToc(t) {
    const hs = $$('h1,h2,h3', doc);
    const sig = hs.map((h) => h.tagName + h.textContent).join('|');
    if (t.dataset.sig === sig && t.children.length) return;
    t.dataset.sig = sig;
    t.innerHTML = `<div class="toc-title">Contents</div>${hs.map((h, i) => { if (!h.id) h.id = `h_${GW.uid()}`; return `<div class="toc-e l${h.tagName[1]}" data-h="${h.id}"><span class="tt">${esc(h.textContent || ' ')}</span><span class="dots"></span><span class="pn">${i}</span></div>`; }).join('') || '<div class="toc-e muted">No headings found. Use Heading styles to build a table of contents.</div>'}`;
    t.querySelectorAll('.toc-e[data-h]').forEach((e) => e.onclick = (ev) => { if (ev.ctrlKey || E.view === 'read') document.getElementById(e.dataset.h)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  }
  function fillTocNumbers(t, step) { t.querySelectorAll('.toc-e[data-h]').forEach((e) => { const h = document.getElementById(e.dataset.h); if (h) e.querySelector('.pn').textContent = Math.floor(h.offsetTop / step) + 1; }); }

  // ---------------------------------------------------------------- zoom
  function applyZoom() {
    const sc = $('#scroller'); const P = GW.pageDims();
    if (E.zoomMode === 'width') E.zoom = GW.clamp((sc.clientWidth - 60) / P.W, 0.3, 2.2);
    else if (E.zoomMode === 'auto') E.zoom = GW.clamp(Math.min(1.1, (sc.clientWidth - 60) / P.W), 0.3, 1.1);
    else if (E.zoomMode === 'page') E.zoom = GW.clamp(Math.min((sc.clientWidth - 60) / P.W, (sc.clientHeight - 40) / P.H), 0.2, 2);
    else if (E.zoomMode === 'default') E.zoom = 1.1;
    const z = $('#zoomer'); z.style.transform = `scale(${E.zoom})`;
    const w = pages.offsetWidth * E.zoom, h = pages.offsetHeight * E.zoom;
    $('#zoomBox').style.width = `${w}px`; $('#zoomBox').style.height = `${h}px`;
    GW.updateStatus?.();
  }
  E.applyZoom = applyZoom;
  E.setZoom = (v) => { if (typeof v === 'string') E.zoomMode = v; else { E.zoomMode = 'fixed'; E.zoom = GW.clamp(v, 0.1, 5); } applyZoom(); E.drawSel(); };

  // ---------------------------------------------------------------- floating objects
  const pt = (e) => { const r = pages.getBoundingClientRect(); return { x: (e.clientX - r.left) / E.zoom, y: (e.clientY - r.top) / E.zoom }; };
  E.selected = null; // {kind:'float'|'img', el}
  E.select = (el, kind = 'float') => { E.selected = el ? { el, kind } : null; E.drawSel(); GW.ribbon?.update(); GW.panes?.update?.(); };
  E.drawSel = () => {
    if (!selLayer) return;
    selLayer.innerHTML = '';
    const s = E.selected; if (!s || !s.el.isConnected) { E.selected = null; return; }
    let x, y, w, h, rot = 0;
    if (s.kind === 'float') { x = parseFloat(s.el.style.left); y = parseFloat(s.el.style.top); w = s.el.offsetWidth; h = s.el.offsetHeight; rot = +(s.el.dataset.rot || 0); }
    else { const r = s.el.getBoundingClientRect(), pr = pages.getBoundingClientRect(); x = (r.left - pr.left) / E.zoom; y = (r.top - pr.top) / E.zoom; w = r.width / E.zoom; h = r.height / E.zoom; }
    const b = document.createElement('div'); b.className = `selbox ${s.kind}`;
    Object.assign(b.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`, transform: rot ? `rotate(${rot}deg)` : '' });
    const hs = s.kind === 'float' ? ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] : ['se', 'e', 's'];
    b.innerHTML = hs.map((k) => `<i class="hd h-${k}" data-h="${k}"></i>`).join('') + (s.kind === 'float' ? `<i class="hd rot" data-h="rot">${ic('refresh')}</i><button class="layout-opt" title="Layout Options">${ic('wrap_text')}</button>` : `<button class="layout-opt" title="Layout Options">${ic('wrap_text')}</button>`);
    selLayer.appendChild(b);
    b.querySelector('.layout-opt').onmousedown = (e) => { e.stopPropagation(); e.preventDefault(); E.wrapMenu(e.currentTarget); };
    b.querySelectorAll('.hd').forEach((hd) => hd.onmousedown = (e) => startHandle(e, hd.dataset.h));
  };
  E.makeFloat = (type, inner, x, y, w, h, wrap = 'front') => {
    const f = document.createElement('div'); f.className = `float f-${type}`; f.dataset.type = type; f.dataset.wrap = wrap; f.id = GW.uid('f');
    Object.assign(f.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: h ? `${h}px` : '' });
    f.innerHTML = inner;
    floats.appendChild(f);
    return f;
  };
  // insert image as a free-floating picture (default "in front of text")
  E.insertImage = async (url, at, opts = {}) => {
    const img = new Image(); img.src = url; await new Promise((r) => { img.onload = img.onerror = r; });
    const P = GW.pageDims(); const maxW = P.W - P.mL - P.mR;
    let w = img.naturalWidth || 300, h = img.naturalHeight || 200; const k = Math.min(1, maxW * 0.7 / w, (P.H * 0.5) / h); w *= k; h *= k;
    if (opts.inline) {
      GW.change('Insert Picture', () => { E.focusDoc(); document.execCommand('insertHTML', false, `<img class="inl" src="${url}" style="width:${Math.round(w)}px">`); });
      return;
    }
    let pos = at;
    if (!pos) { const r = E.caretRect(); pos = r ? { x: r.x, y: r.y + 4 } : { x: P.mL, y: P.mT + ($('#scroller').scrollTop / E.zoom) }; pos = { x: GW.clamp(pos.x, P.mL / 2, P.W - w - 10), y: pos.y }; }
    else pos = { x: pos.x - w / 2, y: pos.y - h / 2 };
    let f;
    GW.change('Insert Picture', () => { f = E.makeFloat('image', `<img src="${url}" draggable="false">`, Math.round(pos.x), Math.round(pos.y), Math.round(w), Math.round(h), opts.wrap || 'front'); });
    E.select(f);
  };
  E.caretRect = () => {
    const s = getSelection(); if (!s.rangeCount || !doc.contains(s.anchorNode)) { if (!lastRange) return null; }
    const r = (s.rangeCount && doc.contains(s.anchorNode) ? s.getRangeAt(0) : lastRange).cloneRange(); r.collapse(true);
    let rect = r.getClientRects()[0]; if (!rect) { const p = E.paraOf(r.startContainer); rect = p?.getBoundingClientRect(); }
    if (!rect) return null; const pr = pages.getBoundingClientRect();
    return { x: (rect.left - pr.left) / E.zoom, y: (rect.top - pr.top) / E.zoom, h: rect.height / E.zoom };
  };
  E.insertTextBox = (at) => {
    const P = GW.pageDims(); const c = at || E.caretRect() || { x: P.mL, y: P.mT };
    let f; GW.change('Insert Text Box', () => { f = E.makeFloat('textbox', '<div class="tb" contenteditable="false"><p>Type here</p></div>', Math.round(c.x), Math.round(c.y), 220, 90, 'front'); });
    E.select(f); E.editFloatText(f, true);
  };
  E.insertShape = (kind, at) => {
    const P = GW.pageDims(); const c = at || E.caretRect() || { x: P.mL, y: P.mT };
    const svg = GW.SHAPES[kind] ? GW.shapeSvg(kind, '#156082', '#0F4761') : '';
    let f; GW.change('Insert Shape', () => { f = E.makeFloat('shape', `${svg}<div class="tb shape-text" contenteditable="false"></div>`, Math.round(c.x), Math.round(c.y + 10), 140, kind === 'line' || kind === 'arrow' ? 30 : 100, 'front'); f.dataset.shape = kind; f.dataset.fill = '#156082'; f.dataset.stroke = '#0F4761'; });
    E.select(f);
  };
  E.editFloatText = (f, selectAll) => {
    const tb = f.querySelector('.tb'); if (!tb) return;
    tb.contentEditable = 'true'; f.classList.add('editing'); tb.focus();
    if (selectAll) { const r = document.createRange(); r.selectNodeContents(tb); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    tb.onblur = () => { tb.contentEditable = 'false'; f.classList.remove('editing'); GW.pushHistory('Edit Text Box'); GW.setDirty(true); };
  };
  let drag = null;
  function startHandle(e, h) {
    e.preventDefault(); e.stopPropagation();
    const s = E.selected; if (!s) return;
    GW.pushHistory('Resize');
    const el = s.el; const p = pt(e);
    drag = { mode: 'handle', h, el, kind: s.kind, p0: p, x: parseFloat(el.style.left) || 0, y: parseFloat(el.style.top) || 0, w: el.offsetWidth, ht: el.offsetHeight, rot: +(el.dataset.rot || 0) };
  }
  function onMove(e) {
    if (!drag) return;
    const p = pt(e); const d = drag;
    if (d.mode === 'move') {
      let dx = p.x - d.p0.x, dy = p.y - d.p0.y;
      if (!d.moved && Math.hypot(dx, dy) * E.zoom < 3) return;
      if (!d.moved) { d.moved = true; GW.pushHistory('Move'); d.el.classList.add('dragging'); }
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      let nx = d.x + dx, ny = d.y + dy;
      // snap to page margins / centre
      const P = GW.pageDims(); const step = P.H + GAP; const k = Math.floor((ny + d.el.offsetHeight / 2) / step); const guides = [];
      const snapX = [P.mL, P.W / 2 - d.el.offsetWidth / 2, P.W - P.mR - d.el.offsetWidth];
      for (const sx of snapX) if (Math.abs(nx - sx) < 6 / E.zoom && !e.altKey) { nx = sx; guides.push({ v: sx === snapX[1] ? P.W / 2 : sx === snapX[0] ? P.mL : P.W - P.mR }); }
      const snapY = [k * step + P.mT, k * step + P.H / 2 - d.el.offsetHeight / 2];
      for (const sy of snapY) if (Math.abs(ny - sy) < 6 / E.zoom && !e.altKey) { ny = sy; guides.push({ h: sy === snapY[1] ? k * step + P.H / 2 : sy }); }
      d.el.style.left = `${nx}px`; d.el.style.top = `${ny}px`;
      E.drawSel(); guides.forEach((g) => { const ln = document.createElement('div'); ln.className = `guide ${g.v != null ? 'v' : 'h'}`; if (g.v != null) Object.assign(ln.style, { left: `${g.v}px`, top: `${k * step}px`, height: `${P.H}px` }); else Object.assign(ln.style, { top: `${g.h}px`, left: '0', width: `${P.W}px` }); selLayer.appendChild(ln); });
    } else if (d.mode === 'handle') {
      if (d.h === 'rot') {
        const cx = d.x + d.w / 2, cy = d.y + d.ht / 2; let a = Math.atan2(p.y - cy, p.x - cx) * 180 / Math.PI + 90; if (e.shiftKey) a = Math.round(a / 15) * 15;
        d.el.dataset.rot = Math.round(((a % 360) + 360) % 360); d.el.style.transform = `rotate(${d.el.dataset.rot}deg)`;
      } else if (d.kind === 'img') {
        const nw = Math.max(16, d.w + (p.x - d.p0.x) * (d.h.includes('e') ? 1 : 0) + (d.h === 's' ? (p.y - d.p0.y) * (d.w / d.ht) : 0));
        d.el.style.width = `${Math.round(nw)}px`; d.el.style.height = 'auto';
      } else {
        let { x, y, w, ht } = d; const dx = p.x - d.p0.x, dy = p.y - d.p0.y;
        if (d.h.includes('e')) w = Math.max(10, d.w + dx); if (d.h.includes('s')) ht = Math.max(10, d.ht + dy);
        if (d.h.includes('w')) { w = Math.max(10, d.w - dx); x = d.x + d.w - w; } if (d.h.includes('n')) { ht = Math.max(10, d.ht - dy); y = d.y + d.ht - ht; }
        const keep = (d.el.dataset.type === 'image' && !e.ctrlKey) || e.shiftKey;
        if (keep && d.h.length === 2) { const ar = d.w / d.ht; if (w / ht > ar) w = ht * ar; else ht = w / ar; if (d.h.includes('w')) x = d.x + d.w - w; if (d.h.includes('n')) y = d.y + d.ht - ht; }
        Object.assign(d.el.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${ht}px` });
        if (d.el.dataset.shape) d.el.querySelector('svg')?.replaceWith(GW.shapeSvgEl(d.el));
      }
      E.drawSel();
    }
  }
  function onUp() {
    if (!drag) return;
    const d = drag; drag = null;
    d.el.classList.remove('dragging');
    if (d.mode === 'move' && !d.moved) return;
    GW.pushHistory(d.mode === 'move' ? 'Move' : 'Resize'); GW.setDirty(true); E.relayout();
  }
  E.setWrap = (mode) => {
    const s = E.selected; if (!s) return;
    if (s.kind === 'float') {
      if (mode === 'inline') { const img = s.el.querySelector('img'); if (!img) { GW.toast('Only pictures can be placed in line with text.'); return; } GW.change('Wrap Text', () => { const w = s.el.offsetWidth; const r = nearestPara(s.el); const im = document.createElement('img'); im.className = 'inl'; im.src = img.src; im.style.width = `${w}px`; r.prepend(im); s.el.remove(); E.select(im, 'img'); }); return; }
      GW.change('Wrap Text', () => { s.el.dataset.wrap = mode; });
      E.drawSel(); return;
    }
    // inline image -> floating or square
    const img = s.el;
    if (mode === 'left' || mode === 'right') { GW.change('Wrap Text', () => { img.dataset.wrap = mode; img.style.float = mode; }); E.drawSel(); return; }
    if (mode === 'inline') { GW.change('Wrap Text', () => { delete img.dataset.wrap; img.style.float = ''; }); E.drawSel(); return; }
    const r = img.getBoundingClientRect(), pr = pages.getBoundingClientRect();
    let f; GW.change('Wrap Text', () => { f = E.makeFloat('image', `<img src="${img.src}" draggable="false">`, (r.left - pr.left) / E.zoom, (r.top - pr.top) / E.zoom, r.width / E.zoom, r.height / E.zoom, mode); img.remove(); });
    E.select(f);
  };
  function nearestPara(f) {
    const fy = parseFloat(f.style.top) - GW.pageDims().mT;
    return [...doc.children].filter((b) => b.matches('p,h1,h2,h3,h4')).reduce((best, b) => (Math.abs(b.offsetTop - fy) < Math.abs((best?.offsetTop ?? 1e9) - fy) ? b : best), null) || doc.firstElementChild;
  }
  E.wrapMenu = (anchor) => {
    const s = E.selected; if (!s) return;
    const cur = s.kind === 'float' ? s.el.dataset.wrap : s.el.dataset.wrap || 'inline';
    GW.menu(anchor, [{ header: 'Wrap Text' },
      { label: 'In Line with Text', icon: 'format_align_left', check: cur === 'inline', run: () => E.setWrap('inline') },
      { label: 'Square (left)', icon: 'format_image_left', check: cur === 'left', run: () => E.setWrap('left'), disabled: s.kind === 'float' },
      { label: 'Square (right)', icon: 'format_image_right', check: cur === 'right', run: () => E.setWrap('right'), disabled: s.kind === 'float' },
      { label: 'Behind Text', icon: 'flip_to_back', check: cur === 'behind', run: () => E.setWrap('behind') },
      { label: 'In Front of Text', icon: 'flip_to_front', check: cur === 'front', run: () => E.setWrap('front') }]);
  };
  E.order = (how) => { const s = E.selected; if (s?.kind !== 'float') return; GW.change('Arrange', () => { const f = s.el; if (how === 'front') floats.appendChild(f); else if (how === 'back') floats.prepend(f); else if (how === 'forward' && f.nextElementSibling) f.nextElementSibling.after(f); else if (how === 'backward' && f.previousElementSibling) f.previousElementSibling.before(f); }); E.drawSel(); };
  E.alignFloat = (how) => {
    const s = E.selected; if (s?.kind !== 'float') return; const P = GW.pageDims(); const f = s.el; const step = P.H + GAP; const k = Math.floor((parseFloat(f.style.top) + f.offsetHeight / 2) / step);
    GW.change('Align', () => {
      if (how === 'l') f.style.left = `${P.mL}px`; if (how === 'c') f.style.left = `${(P.W - f.offsetWidth) / 2}px`; if (how === 'r') f.style.left = `${P.W - P.mR - f.offsetWidth}px`;
      if (how === 't') f.style.top = `${k * step + P.mT}px`; if (how === 'm') f.style.top = `${k * step + (P.H - f.offsetHeight) / 2}px`; if (how === 'b') f.style.top = `${k * step + P.H - P.mB - f.offsetHeight}px`;
    }); E.drawSel();
  };
  E.rotateFloat = (deg, flip) => { const s = E.selected; if (s?.kind !== 'float') return; GW.change('Rotate', () => { const f = s.el; if (flip) { f.dataset[flip] = f.dataset[flip] === '1' ? '' : '1'; } else f.dataset.rot = ((+(f.dataset.rot || 0) + deg) % 360 + 360) % 360; f.style.transform = `rotate(${f.dataset.rot || 0}deg)`; const im = f.querySelector('img,svg'); if (im) im.style.transform = `scale(${f.dataset.fh === '1' ? -1 : 1},${f.dataset.fv === '1' ? -1 : 1})`; }); E.drawSel(); };
  E.deleteSelected = () => { const s = E.selected; if (!s) return false; GW.change('Delete', () => s.el.remove()); E.select(null); return true; };
  // pending floats from DOCX import: position relative to their anchor paragraph
  E.positionPendingFloats = () => {
    const P = GW.pageDims(); const step = P.H + GAP; let moved = false;
    $$('.float[data-anchor]', floats).forEach((f) => {
      const m = doc.querySelector(`.anchor-mark[data-a="${f.dataset.anchor}"]`);
      const para = m ? E.paraOf(m) || m : doc.firstElementChild;
      const pr = pages.getBoundingClientRect(); const rr = (m || para).getBoundingClientRect();
      const py = (para.getBoundingClientRect().top - pr.top) / E.zoom; const my = (rr.top - pr.top) / E.zoom;
      const k = Math.floor(my / step);
      const ox = +f.dataset.ox || 0, oy = +f.dataset.oy || 0;
      const rh = f.dataset.relh || 'column', rv = f.dataset.relv || 'paragraph';
      let x = { page: ox, margin: P.mL + ox, column: P.mL + ox, character: P.mL + ox, leftMargin: ox, insideMargin: P.mL + ox }[rh] ?? P.mL + ox;
      let y = { page: k * step + oy, margin: k * step + P.mT + oy, topMargin: k * step + oy, paragraph: py + oy, line: my + oy }[rv] ?? py + oy;
      if (f.dataset.alignh === 'center') x = (rh === 'page' ? (P.W - f.offsetWidth) / 2 : P.mL + (P.W - P.mL - P.mR - f.offsetWidth) / 2);
      if (f.dataset.alignh === 'right') x = (rh === 'page' ? P.W - f.offsetWidth : P.W - P.mR - f.offsetWidth);
      if (f.dataset.alignv === 'center') y = k * step + (P.H - f.offsetHeight) / 2;
      if (f.dataset.alignv === 'top') y = k * step + (rv === 'page' ? 0 : P.mT);
      if (f.dataset.alignv === 'bottom') y = k * step + (rv === 'page' ? P.H : P.H - P.mB) - f.offsetHeight;
      f.style.left = `${Math.round(x)}px`; f.style.top = `${Math.round(y)}px`;
      ['anchor', 'ox', 'oy', 'relh', 'relv', 'alignh', 'alignv'].forEach((a) => delete f.dataset[a]);
      moved = true;
    });
    if (moved) { GW.history.lastState = GW.snapshot(); E.relayout(); }
  };

  // ---------------------------------------------------------------- text formatting
  const exec = (c, v = null) => { E.focusDoc(); document.execCommand('styleWithCSS', false, true); document.execCommand(c, false, v); };
  E.inlineStyle = (style) => {
    E.focusDoc();
    const s = getSelection(); if (!s.rangeCount) return;
    if (s.isCollapsed) { s.modify('move', 'backward', 'word'); s.modify('extend', 'forward', 'word'); }
    document.execCommand('styleWithCSS', false, false);
    document.execCommand('fontSize', false, '7');
    const fonts = $$('font[size="7"]', doc).concat($$('.float .tb font[size="7"]'));
    fonts.forEach((f) => { const sp = document.createElement('span'); Object.assign(sp.style, style); while (f.firstChild) sp.appendChild(f.firstChild); f.replaceWith(sp); sp.querySelectorAll('span').forEach((c) => Object.keys(style).forEach((k) => { c.style[k] = ''; })); });
  };
  E.fmt = (cmd, v) => {
    const target = activeEditable();
    GW.change('Format', () => {
      if (target && target !== doc) target.focus();
      switch (cmd) {
        case 'bold': case 'italic': case 'underline': case 'strikeThrough': case 'subscript': case 'superscript': exec(cmd); break;
        case 'color': exec('foreColor', v === 'auto' ? '#000000' : v); break;
        case 'highlight': exec('hiliteColor', v || 'transparent'); break;
        case 'font': E.inlineStyle({ fontFamily: GW.fontCss(v) }); break;
        case 'size': E.inlineStyle({ fontSize: `${v}pt` }); break;
        case 'grow': case 'shrink': { const sizes = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72]; const c = E.state().size || 12; E.inlineStyle({ fontSize: `${cmd === 'grow' ? sizes.find((x) => x > c) || c + 10 : [...sizes].reverse().find((x) => x < c) || Math.max(1, c - 1)}pt` }); break; }
        case 'clear': exec('removeFormat'); E.selectedParas().forEach((p) => { if (p.matches('h1,h2,h3,h4') || p.dataset.style) setBlockStyle(p, 'normal'); p.removeAttribute('style'); }); break;
        case 'case': caseChange(v); break;
        case 'link': if (v) exec('createLink', v); else exec('unlink'); break;
        case 'effect': E.inlineStyle(v); break;
        default: break;
      }
    });
  };
  function activeEditable() { const a = document.activeElement; return a?.isContentEditable ? a.closest('[contenteditable="true"]') : null; }
  function caseChange(mode) {
    const s = getSelection(); if (!s.rangeCount || s.isCollapsed) return;
    const r = s.getRangeAt(0); const walker = document.createTreeWalker(r.commonAncestorContainer.nodeType === 3 ? r.commonAncestorContainer.parentNode : r.commonAncestorContainer, NodeFilter.SHOW_TEXT);
    let n; const tr = (t) => (mode === 'upper' ? t.toLocaleUpperCase() : mode === 'lower' ? t.toLocaleLowerCase() : mode === 'title' ? t.toLocaleLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toLocaleUpperCase()) : mode === 'sentence' ? t.toLocaleLowerCase().replace(/(^\s*|[.!?]\s+)\p{L}/gu, (c) => c.toLocaleUpperCase()) : [...t].map((c) => (c === c.toLocaleUpperCase() ? c.toLocaleLowerCase() : c.toLocaleUpperCase())).join(''));
    while ((n = walker.nextNode())) {
      if (!r.intersectsNode(n)) continue;
      const a = n === r.startContainer ? r.startOffset : 0, b = n === r.endContainer ? r.endOffset : n.length;
      n.textContent = n.textContent.slice(0, a) + tr(n.textContent.slice(a, b)) + n.textContent.slice(b);
    }
  }
  // paragraph styles
  function setBlockStyle(p, key) {
    if (p.tagName === 'LI' || p.closest('td')) { if (key === 'normal') p.removeAttribute('data-style'); else if (!/^h\d$/.test(key)) p.dataset.style = key; return p; }
    const tag = /^h\d$/.test(key) ? key.toUpperCase() : 'P';
    let n = p;
    if (p.tagName !== tag) { n = document.createElement(tag); [...p.attributes].forEach((a) => n.setAttribute(a.name, a.value)); while (p.firstChild) n.appendChild(p.firstChild); p.replaceWith(n); }
    if (tag === 'P' && key !== 'normal') n.dataset.style = key; else n.removeAttribute('data-style');
    if (/^H/.test(tag)) n.removeAttribute('data-style');
    return n;
  }
  E.applyStyle = (key) => {
    const paras = E.selectedParas(); if (!paras.length) return;
    const saved = E.saveSel();
    GW.change('Style', () => { paras.forEach((p) => setBlockStyle(p, key)); });
    if (saved) try { E.restoreSel(saved); } catch { /* */ }
  };
  E.para = (prop, v) => {
    const paras = E.selectedParas(); if (!paras.length && !['list'].includes(prop)) return;
    GW.change('Paragraph', () => {
      paras.forEach((p) => {
        const st = p.style;
        if (prop === 'align') st.textAlign = v === 'left' ? '' : v;
        if (prop === 'line') st.lineHeight = v;
        if (prop === 'before') { st.marginTop = `${v}pt`; delete p.dataset.mt; }
        if (prop === 'after') st.marginBottom = `${v}pt`;
        if (prop === 'indent' && p.tagName !== 'LI') { const cur = parseFloat(st.marginLeft) || 0; st.marginLeft = `${Math.max(0, cur + v * 1.27)}cm`; if (!parseFloat(st.marginLeft)) st.marginLeft = ''; }
        if (prop === 'indentL') st.marginLeft = v ? `${v}cm` : '';
        if (prop === 'indentR') st.marginRight = v ? `${v}cm` : '';
        if (prop === 'shade') st.backgroundColor = v || '';
        if (prop === 'border') { st.border = ''; st.borderBottom = ''; st.borderTop = ''; if (v === 'all') st.border = '1px solid #000'; if (v === 'bottom') st.borderBottom = '1px solid #000'; if (v === 'top') st.borderTop = '1px solid #000'; if (v !== 'none') st.padding = '1pt 4pt'; else st.padding = ''; }
      });
      if (prop === 'indent') { const li = paras.filter((p) => p.tagName === 'LI'); if (li.length) exec(v > 0 ? 'indent' : 'outdent'); }
    });
  };
  E.list = (kind, style) => {
    GW.change('List', () => {
      const paras = E.selectedParas(); const inList = paras.length && paras.every((p) => p.closest(kind === 'ol' ? 'ol' : 'ul'));
      if (!(inList && !style)) {
        if (!paras.some((p) => p.closest(kind))) exec(kind === 'ol' ? 'insertOrderedList' : 'insertUnorderedList');
      } else exec(kind === 'ol' ? 'insertOrderedList' : 'insertUnorderedList');
      if (style) { const s = getSelection(); const l = E.paraOf(s.anchorNode)?.closest(kind); if (l) { l.style.listStyleType = style; l.classList.toggle('checklist', style === 'check'); if (style === 'check') l.style.listStyleType = 'none'; } }
      // headings inside lists are not allowed: convert stray DIVs to paragraphs
      $$('div:not(.toc):not(.pagebreak):not(.cols)', doc).forEach((d) => { if (d.parentNode === doc) { const p = document.createElement('p'); while (d.firstChild) p.appendChild(d.firstChild); d.replaceWith(p); } });
    });
  };
  E.state = () => {
    const s = getSelection(); let n = s.anchorNode; if (n?.nodeType === 3) n = n.parentNode;
    const inEditor = n && (doc.contains(n) || n.closest?.('.tb,.hdr,.ftr'));
    if (!inEditor) n = lastRange ? (lastRange.startContainer.nodeType === 3 ? lastRange.startContainer.parentNode : lastRange.startContainer) : null;
    if (!n || n.nodeType !== 1) return {};
    const cs = getComputedStyle(n); const p = E.paraOf(n);
    let u = false, st = false; for (let a = n; a && a !== doc && a.nodeType === 1; a = a.parentElement) { const d = getComputedStyle(a).textDecorationLine; if (d.includes('underline')) u = true; if (d.includes('line-through')) st = true; }
    const pk = p ? (p.dataset?.style || (/^H\d$/.test(p.tagName) ? p.tagName.toLowerCase() : 'normal')) : 'normal';
    return { font: cs.fontFamily.split(',')[0].replace(/["']/g, '').trim(), size: Math.round(parseFloat(cs.fontSize) * 0.75 * 2) / 2, bold: parseInt(cs.fontWeight, 10) >= 600, italic: cs.fontStyle === 'italic', underline: u, strike: st, sub: cs.verticalAlign === 'sub', sup: cs.verticalAlign === 'super', align: p ? getComputedStyle(p).textAlign : 'left', style: pk, ul: !!n.closest('ul'), ol: !!n.closest('ol') };
  };

  // ---------------------------------------------------------------- inserts
  E.insertHtml = (html, label = 'Insert') => GW.change(label, () => { E.focusDoc(); document.execCommand('insertHTML', false, html); });
  E.insertBlock = (html, label = 'Insert') => GW.change(label, () => {
    E.focusDoc(); const s = getSelection(); const b = E.blockOf(s.anchorNode) || doc.lastElementChild;
    const tmp = document.createElement('div'); tmp.innerHTML = html;
    const nodes = [...tmp.childNodes]; const after = b && !(b.textContent.trim() || b.querySelector('img')) && b.matches('p') ? (b.replaceWith(...nodes), nodes[nodes.length - 1]) : (b ? (b.after(...nodes), nodes[nodes.length - 1]) : (doc.append(...nodes), nodes[nodes.length - 1]));
    let next = after.nextElementSibling; if (!next || !next.matches('p,h1,h2,h3,h4,ul,ol')) { next = document.createElement('p'); next.innerHTML = '<br>'; after.after(next); }
    const r = document.createRange(); r.setStart(next, 0); r.collapse(true); s.removeAllRanges(); s.addRange(r);
  });
  E.pageBreak = () => E.insertBlock('<div class="pagebreak" contenteditable="false"></div>', 'Page Break');
  E.insertTable = (rows, cols) => {
    const td = '<td><p><br></p></td>';
    E.insertBlock(`<table class="wt tstyle-grid"><tbody>${Array.from({ length: rows }, () => `<tr>${td.repeat(cols)}</tr>`).join('')}</tbody></table>`, 'Insert Table');
  };
  E.tableOp = (op) => {
    const s = getSelection(); const cell = (s.anchorNode?.nodeType === 3 ? s.anchorNode.parentNode : s.anchorNode)?.closest?.('td,th'); if (!cell) { GW.toast('Click inside a table first.'); return; }
    const tr = cell.parentNode, table = cell.closest('table'), ci = cell.cellIndex;
    GW.change('Table', () => {
      const blank = () => { const c = document.createElement('td'); c.innerHTML = '<p><br></p>'; return c; };
      if (op === 'rowAbove' || op === 'rowBelow') { const n = document.createElement('tr'); [...tr.cells].forEach(() => n.appendChild(blank())); if (op === 'rowAbove') tr.before(n); else tr.after(n); }
      if (op === 'colLeft' || op === 'colRight') [...table.rows].forEach((r) => { const c = r.cells[Math.min(ci, r.cells.length - 1)]; if (op === 'colLeft') c.before(blank()); else c.after(blank()); });
      if (op === 'delRow') { if (table.rows.length > 1) tr.remove(); else table.remove(); }
      if (op === 'delCol') { if (tr.cells.length > 1) [...table.rows].forEach((r) => r.cells[ci]?.remove()); else table.remove(); }
      if (op === 'delTable') table.remove();
      if (op === 'header') table.classList.toggle('no-header');
      if (op === 'banded') table.classList.toggle('banded');
    });
  };
  E.tableStyle = (cls) => { const t = (getSelection().anchorNode?.parentElement || lastRange?.startContainer.parentElement)?.closest('table'); if (!t) return; GW.change('Table Style', () => { t.className = t.className.replace(/tstyle-\S+/g, '').trim() + ` ${cls}`; }); };
  E.insertToc = () => E.insertBlock('<div class="toc" contenteditable="false"></div>', 'Table of Contents');

  // ---------------------------------------------------------------- slash menu & markdown shortcuts
  GW.SLASH = [
    ['Heading 1', 'title', () => E.applyStyle('h1')], ['Heading 2', 'format_h2', () => E.applyStyle('h2')], ['Heading 3', 'format_h3', () => E.applyStyle('h3')], ['Title', 'text_fields', () => E.applyStyle('title')],
    ['Bulleted list', 'format_list_bulleted', () => E.list('ul')], ['Numbered list', 'format_list_numbered', () => E.list('ol')], ['Checklist', 'checklist', () => E.list('ul', 'check')],
    ['Table', 'table', () => E.insertTable(3, 3)], ['Picture', 'image', () => GW.cmd.insertPicture()], ['Text box', 'text_fields', () => E.insertTextBox()], ['Quote', 'format_quote', () => E.applyStyle('quote')],
    ['Divider', 'horizontal_rule', () => E.insertBlock('<hr>', 'Divider')], ['Page break', 'insert_page_break', () => E.pageBreak()], ['Table of contents', 'toc', () => E.insertToc()], ['Code', 'code', () => E.applyStyle('code')],
    ['Date', 'today', () => E.insertHtml(new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }))], ['Emoji', 'mood', () => GW.panes.symbolDialog(true)],
  ];
  let slash = null;
  function checkSlash() {
    const s = getSelection(); if (!s.rangeCount || !s.isCollapsed) return closeSlash();
    const p = E.paraOf(s.anchorNode); if (!p || !doc.contains(p)) return closeSlash();
    const t = p.textContent;
    if (!t.startsWith('/') || t.length > 24 || /\s{2}/.test(t)) return closeSlash();
    const q = t.slice(1).toLowerCase();
    const items = GW.SLASH.filter(([l]) => l.toLowerCase().includes(q));
    if (!items.length) return closeSlash();
    const rect = E.paraOf(s.anchorNode).getBoundingClientRect();
    slash = slash || { idx: 0 };
    slash.items = items; slash.para = p; slash.idx = Math.min(slash.idx, items.length - 1);
    let m = $('#slashMenu');
    if (!m) { m = document.createElement('div'); m.id = 'slashMenu'; m.className = 'popup slash'; document.body.appendChild(m); }
    m.innerHTML = `<div class="mhd">Insert</div>${items.map(([l, i], k) => `<div class="mi${k === slash.idx ? ' on' : ''}" data-k="${k}">${ic(i)}<span class="ml">${esc(l)}</span></div>`).join('')}`;
    m.style.left = `${rect.left}px`; m.style.top = `${Math.min(rect.bottom + 4, innerHeight - m.offsetHeight - 8)}px`;
    m.querySelectorAll('.mi').forEach((x) => { x.onmousedown = (e) => { e.preventDefault(); runSlash(+x.dataset.k); }; });
  }
  function closeSlash() { slash = null; $('#slashMenu')?.remove(); }
  function runSlash(k) {
    const it = slash?.items[k]; if (!it) return;
    const p = slash.para; closeSlash();
    // remove the "/query" text
    p.innerHTML = '<br>'; const r = document.createRange(); r.setStart(p, 0); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    it[2]();
  }
  function markdownShortcuts(e) {
    if (e.inputType !== 'insertText' || e.data !== ' ') return false;
    const s = getSelection(); const p = E.paraOf(s.anchorNode); if (!p || p.tagName === 'LI' || p.closest('td')) return false;
    const t = p.textContent.replace(/ /g, ' ');
    const rules = [[/^#\s$/, () => E.applyStyle('h1')], [/^##\s$/, () => E.applyStyle('h2')], [/^###\s$/, () => E.applyStyle('h3')], [/^[-*]\s$/, () => E.list('ul')], [/^1[.)]\s$/, () => E.list('ol')], [/^>\s$/, () => E.applyStyle('quote')], [/^\[\]\s$/, () => E.list('ul', 'check')], [/^---\s$/, () => { p.innerHTML = '<br>'; E.insertBlock('<hr>', 'Divider'); }]];
    for (const [re, fn] of rules) if (re.test(t)) { p.innerHTML = '<br>'; const r = document.createRange(); r.setStart(p, 0); r.collapse(true); s.removeAllRanges(); s.addRange(r); fn(); return true; }
    return false;
  }

  // ---------------------------------------------------------------- mini toolbar
  function showMini() {
    const s = getSelection(); const bar = $('#miniBar');
    if (!s.rangeCount || s.isCollapsed || !doc.contains(s.anchorNode) || E.view === 'read') { bar.classList.remove('on'); return; }
    const r = s.getRangeAt(0).getBoundingClientRect(); if (!r.width) { bar.classList.remove('on'); return; }
    const st = E.state();
    bar.querySelectorAll('[data-m]').forEach((b) => b.classList.toggle('on', !!st[b.dataset.m]));
    bar.classList.add('on');
    bar.style.left = `${GW.clamp(r.left + r.width / 2 - bar.offsetWidth / 2, 8, innerWidth - bar.offsetWidth - 8)}px`;
    bar.style.top = `${Math.max(8, r.top - bar.offsetHeight - 10)}px`;
  }
  function buildMini() {
    const bar = document.createElement('div'); bar.id = 'miniBar';
    bar.innerHTML = `<select title="Style"><option value="normal">Normal</option><option value="h1">Heading 1</option><option value="h2">Heading 2</option><option value="h3">Heading 3</option><option value="title">Title</option><option value="quote">Quote</option></select>
      <button data-c="bold" data-m="bold" title="Bold">${ic('format_bold')}</button><button data-c="italic" data-m="italic" title="Italic">${ic('format_italic')}</button><button data-c="underline" data-m="underline" title="Underline">${ic('format_underlined')}</button>
      <button data-c="hl" title="Highlight">${ic('ink_highlighter')}</button><button data-c="color" title="Font Color">${ic('format_color_text')}</button><span class="sep"></span>
      <button data-c="ul" title="Bullets">${ic('format_list_bulleted')}</button><button data-c="link" title="Link">${ic('link')}</button><button data-c="comment" title="New Comment">${ic('add_comment')}</button>`;
    document.body.appendChild(bar);
    bar.onmousedown = (e) => { if (!e.target.closest('select')) e.preventDefault(); };
    bar.querySelector('select').onchange = (e) => { E.applyStyle(e.target.value); bar.classList.remove('on'); };
    bar.querySelectorAll('[data-c]').forEach((b) => b.onclick = () => {
      const c = b.dataset.c;
      if (c === 'hl') return GW.colorPicker(b, (v) => E.fmt('highlight', v), { none: 'No Color' });
      if (c === 'color') return GW.colorPicker(b, (v) => E.fmt('color', v), { auto: 'Automatic' });
      if (c === 'ul') return E.list('ul');
      if (c === 'link') return GW.cmd.link();
      if (c === 'comment') return GW.panes.newComment();
      E.fmt(c); showMini();
    });
  }

  // ---------------------------------------------------------------- init
  let typingT;
  E.init = () => {
    doc = $('#doc'); pages = $('#pages'); floats = $('#floats'); selLayer = $('#selLayer');
    document.execCommand('defaultParagraphSeparator', false, 'p');
    buildMini();
    doc.addEventListener('beforeinput', (e) => {
      if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') { e.preventDefault(); if (e.inputType === 'historyUndo') GW.cmdUndo(); else GW.cmdRedo(); }
      if (slash && e.inputType === 'insertParagraph') { e.preventDefault(); runSlash(slash.idx); }
    });
    doc.addEventListener('input', (e) => {
      GW.setDirty(true);
      if (markdownShortcuts(e)) return;
      if (doc.childNodes.length && [...doc.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) { exec('formatBlock', 'p'); }
      checkSlash();
      E.relayout();
      clearTimeout(typingT); typingT = setTimeout(() => GW.pushHistory('Typing'), 600);
      if (e.inputType === 'insertText' && /[\s.,!?]/.test(e.data || '')) GW.pushHistory('Typing');
    });
    doc.addEventListener('keydown', (e) => {
      if (slash) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); slash.idx = (slash.idx + (e.key === 'ArrowDown' ? 1 : -1) + slash.items.length) % slash.items.length; checkSlash(); return; }
        if (e.key === 'Escape') { closeSlash(); return; }
      }
      if (e.key === 'Tab') {
        const cell = E.paraOf(getSelection().anchorNode)?.closest('td');
        if (cell) { e.preventDefault(); const cells = $$('td', cell.closest('table')); let i = cells.indexOf(cell) + (e.shiftKey ? -1 : 1); if (i >= cells.length) { E.tableOp('rowBelow'); i = cells.length; } const t = $$('td', cell.closest('table'))[i]; if (t) { const r = document.createRange(); r.selectNodeContents(t); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r); } return; }
        if (E.paraOf(getSelection().anchorNode)?.tagName === 'LI') { e.preventDefault(); GW.change('Indent', () => exec(e.shiftKey ? 'outdent' : 'indent')); return; }
        e.preventDefault(); document.execCommand('insertText', false, '\t'); return;
      }
      if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); E.pageBreak(); return; }
      if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); document.execCommand('insertLineBreak'); return; }
      if (e.key === 'Enter') {
        // Enter on an empty list item ends the list; Enter after a heading continues with Normal text
        const p = E.paraOf(getSelection().anchorNode);
        if (p?.tagName === 'LI' && !p.textContent.trim()) { e.preventDefault(); GW.change('List', () => exec(p.parentNode.tagName === 'OL' ? 'insertOrderedList' : 'insertUnorderedList')); return; }
        if (p && (/^H\d$/.test(p.tagName) || ['title', 'subtitle'].includes(p.dataset.style))) {
          const s = getSelection(); const r = s.getRangeAt(0); const tail = document.createRange(); tail.setStart(r.endContainer, r.endOffset); tail.setEnd(p, p.childNodes.length);
          if (!tail.toString().length) { e.preventDefault(); GW.pushHistory('Typing'); const n = document.createElement('p'); n.innerHTML = '<br>'; p.after(n); const nr = document.createRange(); nr.setStart(n, 0); nr.collapse(true); s.removeAllRanges(); s.addRange(nr); E.relayout(); GW.pushHistory('Typing'); return; }
        }
        GW.pushHistory('Typing');
      }
      if ((e.key === 'Backspace' || e.key === 'Delete')) {
        const p = E.paraOf(getSelection().anchorNode);
        const prev = p && E.blockOf(p)?.previousElementSibling;
        if (e.key === 'Backspace' && getSelection().isCollapsed && prev?.matches('.pagebreak,.toc,hr') && getSelection().getRangeAt(0).startOffset === 0) { e.preventDefault(); GW.change('Delete', () => prev.remove()); }
      }
    });
    doc.addEventListener('keyup', showMini);
    doc.addEventListener('mouseup', () => setTimeout(showMini, 10));
    document.addEventListener('mousedown', (e) => { if (!e.target.closest('#miniBar')) $('#miniBar').classList.remove('on'); if (!e.target.closest('#slashMenu')) closeSlash(); });
    doc.addEventListener('paste', async (e) => {
      const items = [...(e.clipboardData?.items || [])];
      const img = items.find((i) => i.type.startsWith('image/'));
      if (img) { e.preventDefault(); await E.insertImage(await GW.readAsDataUrl(img.getAsFile())); return; }
      const html = e.clipboardData.getData('text/html');
      if (html) { e.preventDefault(); GW.change('Paste', () => document.execCommand('insertHTML', false, GW.sanitizeHtml(html).replace(/<(\/?)div/g, '<$1p'))); return; }
      GW.pushHistory('Paste');
    });
    // clicks: select floats & inline pictures
    pages.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      const f = e.target.closest('.float');
      if (f && !f.classList.contains('editing')) {
        if (e.detail >= 2 && f.querySelector('.tb')) { E.editFloatText(f); return; }
        e.preventDefault(); E.select(f);
        drag = { mode: 'move', el: f, p0: pt(e), x: parseFloat(f.style.left) || 0, y: parseFloat(f.style.top) || 0 };
        return;
      }
      if (f) return;
      if (e.target.matches('#doc img')) { e.preventDefault(); E.select(e.target, 'img'); return; }
      // behind-text objects: pick with Ctrl/Alt or when clicking outside text
      const behind = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.closest?.('.float[data-wrap="behind"]'))?.closest('.float');
      if (behind && (e.ctrlKey || e.altKey || e.target === doc || e.target.closest('.sheet'))) { e.preventDefault(); E.select(behind); drag = { mode: 'move', el: behind, p0: pt(e), x: parseFloat(behind.style.left) || 0, y: parseFloat(behind.style.top) || 0 }; return; }
      if (E.selected) E.select(null);
      // clicking the page margins/below text puts the caret at the nearest place
      if (e.target.closest('.sheet') && !e.target.closest('.hdr,.ftr')) { e.preventDefault(); const r = document.caretRangeFromPoint(Math.max(e.clientX, doc.getBoundingClientRect().left + 2), e.clientY) ; doc.focus(); if (r && doc.contains(r.startContainer)) { getSelection().removeAllRanges(); getSelection().addRange(r); } else { const l = doc.lastElementChild; const rr = document.createRange(); rr.selectNodeContents(l); rr.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(rr); } }
    });
    pages.addEventListener('dblclick', (e) => { const f = e.target.closest('.float'); if (f?.dataset.type === 'image') GW.ribbon.showTab('picture'); });
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    // drop pictures anywhere on the page
    pages.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.stopPropagation(); } });
    pages.addEventListener('drop', async (e) => {
      const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
      if (!files.length) return;
      e.preventDefault(); e.stopPropagation();
      const at = pt(e);
      for (const f of files) await E.insertImage(await GW.readAsDataUrl(f), at);
    });
    pages.addEventListener('contextmenu', (e) => { e.preventDefault(); GW.ribbon.contextMenu(e); });
    new ResizeObserver(() => { if (E.zoomMode !== 'fixed') applyZoom(); }).observe($('#scroller'));
    $('#scroller').addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); E.setZoom(E.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); } }, { passive: false });
  };

  // simple vector shapes for Insert > Shapes
  GW.SHAPES = {
    rect: (w, h) => `<rect x="1" y="1" width="${w - 2}" height="${h - 2}"/>`, roundRect: (w, h) => `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${Math.min(w, h) * 0.18}"/>`,
    ellipse: (w, h) => `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2 - 1}" ry="${h / 2 - 1}"/>`, triangle: (w, h) => `<polygon points="${w / 2},1 ${w - 1},${h - 1} 1,${h - 1}"/>`,
    diamond: (w, h) => `<polygon points="${w / 2},1 ${w - 1},${h / 2} ${w / 2},${h - 1} 1,${h / 2}"/>`, arrowShape: (w, h) => `<polygon points="1,${h * 0.3} ${w * 0.62},${h * 0.3} ${w * 0.62},1 ${w - 1},${h / 2} ${w * 0.62},${h - 1} ${w * 0.62},${h * 0.7} 1,${h * 0.7}"/>`,
    star: (w, h) => `<polygon points="${[...Array(10)].map((_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5; const r = i % 2 ? 0.4 : 1; return `${w / 2 + (w / 2 - 1) * r * Math.cos(a)},${h / 2 + (h / 2 - 1) * r * Math.sin(a)}`; }).join(' ')}"/>`,
    heart: (w, h) => `<path d="M${w / 2},${h * 0.28} C${w / 2},${h * 0.05} ${w * 0.05},0 ${w * 0.05},${h * 0.32} C${w * 0.05},${h * 0.58} ${w * 0.35},${h * 0.75} ${w / 2},${h - 1} C${w * 0.65},${h * 0.75} ${w * 0.95},${h * 0.58} ${w * 0.95},${h * 0.32} C${w * 0.95},0 ${w / 2},${h * 0.05} ${w / 2},${h * 0.28} Z"/>`,
    callout: (w, h) => `<path d="M6,1 H${w - 6} Q${w - 1},1 ${w - 1},6 V${h * 0.72} Q${w - 1},${h * 0.78} ${w - 6},${h * 0.78} H${w * 0.4} L${w * 0.22},${h - 1} L${w * 0.26},${h * 0.78} H6 Q1,${h * 0.78} 1,${h * 0.72} V6 Q1,1 6,1 Z"/>`,
    line: (w, h) => `<line x1="1" y1="${h / 2}" x2="${w - 1}" y2="${h / 2}" fill="none"/>`, arrow: (w, h) => `<line x1="1" y1="${h / 2}" x2="${w - 8}" y2="${h / 2}" fill="none"/><polygon points="${w - 12},${h / 2 - 6} ${w - 1},${h / 2} ${w - 12},${h / 2 + 6}" stroke-width="0"/>`,
  };
  GW.SHAPE_ICONS = { rect: 'rectangle', roundRect: 'crop_square', ellipse: 'circle', triangle: 'change_history', diamond: 'diamond', arrowShape: 'arrow_forward', star: 'star', heart: 'favorite', callout: 'chat_bubble', line: 'horizontal_rule', arrow: 'east' };
  GW.shapeSvg = (kind, fill, stroke, w = 140, h = 100) => `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" fill="${kind === 'line' || kind === 'arrow' ? stroke : fill}" stroke="${stroke}" stroke-width="2">${GW.SHAPES[kind](w, h)}</svg>`;
  GW.shapeSvgEl = (f) => { const t = document.createElement('div'); t.innerHTML = GW.shapeSvg(f.dataset.shape, f.dataset.fill || '#156082', f.dataset.stroke || '#0F4761', f.offsetWidth, f.offsetHeight); return t.firstChild; };
})(window.GW);
