'use strict';
/* geeWrite — ribbon */
(function (GW) {
  const { $, $$, esc, ic } = GW;
  const R = GW.ribbon = { tab: 'home' };
  const E = () => GW.editor;
  const st = () => E().state();
  const sel = () => E().selected;
  const btn = (o) => ({ t: 'big', ...o });
  const sm = (o) => ({ t: 'sm', ...o });
  const row = (...items) => ({ t: 'row', items });
  const col = (...items) => ({ t: 'col', items });
  const SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];

  // ------------------------------------------------------------------ commands used by ribbon
  GW.cmd.insertPicture = async (opts = {}) => {
    const add = async (url) => E().insertImage(url, null, opts);
    if (window.host?.pickMedia) { const files = await window.host.pickMedia('image'); for (const f of files) await add(GW.bufToDataUrl(f.data, GW.MIME[f.ext] || 'image/png')); }
    else { const i = $('#mediaInput'); i.accept = 'image/*'; i.onchange = async () => { for (const f of i.files) await add(await GW.readAsDataUrl(f)); i.value = ''; }; i.click(); }
  };
  GW.cmd.link = async () => {
    const saved = E().saveSel(); const text = saved?.toString() || '';
    const r = await GW.dialog('Insert Link', `<label class="fl">Text to display<input id="lkT" value="${esc(text)}"></label><label class="fl">Address<input id="lkU" placeholder="https://"></label>`, [{ label: 'OK', primary: true, run: (sc) => ({ t: $('#lkT', sc).value, u: $('#lkU', sc).value.trim() }) }, { label: 'Remove Link', value: { remove: true } }, { label: 'Cancel', value: null }]);
    if (!r) return; E().restoreSel(saved);
    if (r.remove) { E().fmt('link', null); return; }
    if (!r.u) return; const url = /^(https?:|mailto:|#)/.test(r.u) ? r.u : `https://${r.u}`;
    if (saved && !saved.collapsed) E().fmt('link', url); else E().insertHtml(`<a href="${esc(url)}">${esc(r.t || url)}</a>&nbsp;`, 'Insert Link');
  };
  GW.cmd.formatPainter = () => {
    const s = st(); GW.painter = s; GW.toast('Select the text to apply the formatting to.'); R.update();
    const h = () => { document.removeEventListener('mouseup', h, true); setTimeout(() => { const sl = getSelection(); if (!sl.isCollapsed && E().inDoc()) GW.change('Format Painter', () => { E().inlineStyle({ fontFamily: GW.fontCss(s.font), fontSize: `${s.size}pt`, fontWeight: s.bold ? 'bold' : 'normal', fontStyle: s.italic ? 'italic' : 'normal', textDecoration: [s.underline && 'underline', s.strike && 'line-through'].filter(Boolean).join(' ') || 'none' }); }); GW.painter = null; R.update(); }, 10); };
    setTimeout(() => document.addEventListener('mouseup', h, true), 0);
  };
  GW.cmd.coverPage = () => {
    const P = GW.pageDims();
    GW.change('Cover Page', () => {
      const d = $('#doc'); const html = `<p><br></p><p><br></p><p><br></p><p><br></p><p data-style="title" style="text-align:left;font-size:40pt">Document title</p><p data-style="subtitle">Document subtitle</p><p><br></p><p style="color:#595959">${esc(GW.doc.props.author || 'Author name')}<br>${new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</p><div class="pagebreak" contenteditable="false"></div>`;
      d.insertAdjacentHTML('afterbegin', html);
      const bar = E().makeFloat('shape', `${GW.shapeSvg('rect', GW.doc.theme.accent, GW.doc.theme.accent)}<div class="tb shape-text" contenteditable="false"></div>`, 0, 0, Math.round(P.W), Math.round(P.H * 0.06), 'behind');
      bar.dataset.shape = 'rect'; bar.dataset.fill = GW.doc.theme.accent; bar.dataset.stroke = GW.doc.theme.accent;
    });
  };
  GW.cmd.pageNumbers = (where) => GW.change('Page Number', () => { const align = where.endsWith('c') ? 'center' : where.endsWith('r') ? 'right' : 'left'; const html = `<p style="text-align:${align}"><span class="fld-page">1</span></p>`; if (where.startsWith('t')) GW.doc.header = html; else GW.doc.footer = html; });
  GW.cmd.headerFooter = async (key) => {
    const cur = GW.doc[key] || '';
    const r = await GW.dialog(key === 'header' ? 'Header' : 'Footer', `<p class="muted">This text appears on every page. Tip: you can also double-click the top or bottom of a page to edit it directly.</p><textarea id="hfT" rows="3" style="width:100%">${esc(cur.replace(/<span class="fld-page">\d+<\/span>/g, '{page}').replace(/<span class="fld-pages">\d+<\/span>/g, '{pages}').replace(/<[^>]+>/g, ''))}</textarea><label class="fl">Alignment<select id="hfA"><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label><p class="muted">Use {page} for the page number and {pages} for the total.</p>`, [{ label: 'OK', primary: true, run: (sc) => ({ t: $('#hfT', sc).value, a: $('#hfA', sc).value }) }, { label: 'Remove', value: { remove: true } }, { label: 'Cancel', value: null }]);
    if (!r) return;
    GW.change(key === 'header' ? 'Header' : 'Footer', () => { GW.doc[key] = r.remove ? '' : `<p style="text-align:${r.a}">${esc(r.t).replace(/\{page\}/g, '<span class="fld-page">1</span>').replace(/\{pages\}/g, '<span class="fld-pages">1</span>').replace(/\n/g, '<br>')}</p>`; });
  };
  const setPage = (fn) => GW.change('Page Setup', () => { fn(GW.doc.page); });

  // ------------------------------------------------------------------ galleries
  function stylesGallery() {
    const S = GW.STYLE_DEFS(); const cur = st().style;
    return { t: 'gallery', id: 'styles', w: 760, items: GW.STYLE_ORDER, render: (k) => { const s = S[k]; const d = document.createElement('div'); d.className = 'style-tile'; d.innerHTML = `<span style="font-family:${GW.fontCss(s.font)};font-size:${Math.min(22, Math.max(13, s.size * 0.9))}px;color:${s.color || '#000'};${s.italic ? 'font-style:italic;' : ''}${s.spacing ? 'letter-spacing:.5px;' : ''}">${esc(s.name)}</span>`; return d; }, active: (k) => k === cur, pick: (k) => E().applyStyle(k), tip: (k) => S[k].name };
  }
  function tableGrid(anchor) {
    const p = GW.popup(anchor, `<div class="tgrid-wrap"><div class="cph" id="tgLbl">Insert Table</div><div class="tgrid">${Array.from({ length: 80 }, (_, i) => `<i data-r="${Math.floor(i / 10) + 1}" data-c="${(i % 10) + 1}"></i>`).join('')}</div><div class="msep"></div><div class="mi" data-x="ins">${ic('table')}<span class="ml">Insert Table...</span></div></div>`);
    const cells = p.querySelectorAll('.tgrid i');
    cells.forEach((c) => { c.onmousedown = (e) => e.preventDefault(); c.onmouseenter = () => { const r = +c.dataset.r, cc = +c.dataset.c; cells.forEach((x) => x.classList.toggle('on', +x.dataset.r <= r && +x.dataset.c <= cc)); p.querySelector('#tgLbl').textContent = `${cc}x${r} Table`; }; c.onclick = () => { GW.closePopups(); E().insertTable(+c.dataset.r, +c.dataset.c); }; });
    p.querySelector('[data-x="ins"]').onclick = async () => { GW.closePopups(); const r = await GW.dialog('Insert Table', '<label class="fl">Number of columns<input type="number" id="tc" value="5" min="1" max="63"></label><label class="fl">Number of rows<input type="number" id="tr" value="2" min="1" max="500"></label>', [{ label: 'OK', primary: true, run: (sc) => [+$('#tr', sc).value, +$('#tc', sc).value] }, { label: 'Cancel', value: null }]); if (r) E().insertTable(...r); };
  }
  function shapesMenu(anchor) {
    const p = GW.popup(anchor, `<div class="cph">Shapes</div><div class="shape-grid">${Object.keys(GW.SHAPES).map((k) => `<button class="shp" data-k="${k}" title="${k}">${ic(GW.SHAPE_ICONS[k])}</button>`).join('')}<button class="shp" data-k="textbox" title="Text Box">${ic('text_fields')}</button></div>`);
    p.querySelectorAll('.shp').forEach((b) => { b.onmousedown = (e) => e.preventDefault(); b.onclick = () => { GW.closePopups(); if (b.dataset.k === 'textbox') E().insertTextBox(); else E().insertShape(b.dataset.k); }; });
  }
  const ICONS = ['home', 'star', 'favorite', 'person', 'group', 'mail', 'call', 'chat', 'calendar_month', 'schedule', 'lightbulb', 'rocket_launch', 'trending_up', 'bar_chart', 'pie_chart', 'savings', 'shopping_cart', 'work', 'school', 'science', 'psychology', 'eco', 'public', 'flight', 'directions_car', 'restaurant', 'local_cafe', 'sports_soccer', 'fitness_center', 'medical_services', 'pets', 'music_note', 'movie', 'photo_camera', 'palette', 'code', 'cloud', 'security', 'lock', 'verified', 'thumb_up', 'check_circle', 'warning', 'info', 'help', 'flag', 'emoji_events', 'handshake', 'campaign', 'description', 'folder', 'build', 'location_on', 'map', 'wb_sunny', 'water_drop', 'bolt', 'recycling', 'smartphone', 'laptop', 'headphones', 'smart_toy', 'auto_awesome', 'diamond', 'celebration', 'cake', 'redeem'];
  GW.cmd.icons = async () => {
    let pick = null;
    await GW.dialog('Insert Icons', `<input id="icS" placeholder="Search icons" style="width:100%;margin-bottom:8px"><div class="icon-grid">${ICONS.map((n) => `<button class="icb" data-n="${n}" title="${n.replace(/_/g, ' ')}">${ic(n)}</button>`).join('')}</div>`, [{ label: 'Insert', primary: true, run: () => pick || false }, { label: 'Cancel', value: null }], { width: 620, onOpen: (sc) => { sc.querySelectorAll('.icb').forEach((b) => { b.onclick = () => { sc.querySelectorAll('.icb').forEach((x) => x.classList.remove('on')); b.classList.add('on'); pick = b.dataset.n; }; b.ondblclick = () => { pick = b.dataset.n; sc.querySelector('.btn.primary').click(); }; }); sc.querySelector('#icS').oninput = (e) => { const q = e.target.value.toLowerCase().replace(/ /g, '_'); sc.querySelectorAll('.icb').forEach((b) => { b.style.display = b.dataset.n.includes(q) ? '' : 'none'; }); }; } });
    if (!pick) return;
    await document.fonts.load("200px 'Material Symbols Outlined'", pick);
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d'); g.font = "240px 'Material Symbols Outlined'"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = GW.doc.theme.accent; g.fillText(pick, 128, 136);
    E().insertImage(cv.toDataURL('image/png'));
  };
  function wordArtMenu(anchor) {
    const styles = [{ color: '#000000' }, { color: GW.doc.theme.accent, fontWeight: 'bold' }, { color: '#FFFFFF', webkitTextStroke: '1px #156082' }, { color: '#E97132', textShadow: '2px 2px 3px rgba(0,0,0,.35)' }, { color: '#4EA72E', fontWeight: 'bold', textShadow: '0 0 6px #B4E5A2' }, { color: '#A02B93', fontStyle: 'italic' }];
    const p = GW.popup(anchor, `<div class="wa-grid">${styles.map((s, i) => `<button class="wa" data-i="${i}"><span style="font-size:30px;${Object.entries(s).map(([k, v]) => `${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}:${v}`).join(';')}">A</span></button>`).join('')}</div>`);
    p.querySelectorAll('.wa').forEach((b) => { b.onmousedown = (e) => e.preventDefault(); b.onclick = () => { GW.closePopups(); const s = styles[+b.dataset.i]; const css = Object.entries({ ...s, fontSize: '36pt', fontFamily: GW.fontCss(GW.doc.theme.major) }).map(([k, v]) => `${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}:${v}`).join(';'); let f; GW.change('WordArt', () => { const c = E().caretRect() || { x: 120, y: 120 }; f = E().makeFloat('textbox', `<div class="tb" contenteditable="false"><p style="${css};text-align:center;margin:0">Your text here</p></div>`, Math.round(c.x), Math.round(c.y), 420, 80, 'front'); f.classList.add('noborder'); }); E().select(f); E().editFloatText(f, true); }; });
  }

  // ------------------------------------------------------------------ tabs
  const fontGroup = () => ({ name: 'Font', launcher: () => GW.panes.fontDialog(), items: [col(
    row({ t: 'combo', id: 'font', w: 150, list: () => GW.FONT_LIST, value: () => st().font || '', onset: (v) => E().fmt('font', v), fontPreview: true }, { t: 'combo', id: 'size', w: 50, list: () => SIZES.map(String), value: () => st().size || '', onset: (v) => { const n = parseFloat(v); if (n > 0) E().fmt('size', n); } },
      sm({ icon: 'text_increase', tip: 'Increase Font Size', run: () => E().fmt('grow') }), sm({ icon: 'text_decrease', tip: 'Decrease Font Size', run: () => E().fmt('shrink') }),
      sm({ icon: 'match_case', tip: 'Change Case', menu: (a) => GW.menu(a, [['Sentence case.', 'sentence'], ['lowercase', 'lower'], ['UPPERCASE', 'upper'], ['Capitalize Each Word', 'title'], ['tOGGLE cASE', 'toggle']].map(([l, v]) => ({ label: l, run: () => E().fmt('case', v) }))) }), sm({ icon: 'format_clear', tip: 'Clear All Formatting', run: () => E().fmt('clear') })),
    row(sm({ icon: 'format_bold', tip: 'Bold (Ctrl+B)', run: () => E().fmt('bold'), on: () => st().bold }), sm({ icon: 'format_italic', tip: 'Italic (Ctrl+I)', run: () => E().fmt('italic'), on: () => st().italic }), sm({ icon: 'format_underlined', tip: 'Underline (Ctrl+U)', run: () => E().fmt('underline'), on: () => st().underline }),
      sm({ icon: 'strikethrough_s', tip: 'Strikethrough', run: () => E().fmt('strikeThrough'), on: () => st().strike }), sm({ icon: 'subscript', tip: 'Subscript', run: () => E().fmt('subscript'), on: () => st().sub }), sm({ icon: 'superscript', tip: 'Superscript', run: () => E().fmt('superscript'), on: () => st().sup }),
      sm({ icon: 'format_color_text', cls: 'c-blue', tip: 'Text Effects', menu: (a) => GW.menu(a, [{ label: 'Shadow', icon: 'shadow', run: () => E().fmt('effect', { textShadow: '1px 1px 2px rgba(0,0,0,.4)' }) }, { label: 'Outline', icon: 'border_color', run: () => E().fmt('effect', { webkitTextStroke: '0.6px #156082', color: '#FFFFFF' }) }, { label: 'Glow', icon: 'flare', run: () => E().fmt('effect', { textShadow: '0 0 6px #61CBF3' }) }, { label: 'Small Caps', icon: 'text_fields', run: () => E().fmt('effect', { fontVariant: 'small-caps' }) }, '-', { label: 'Clear effects', icon: 'format_clear', run: () => E().fmt('effect', { textShadow: '', webkitTextStroke: '', fontVariant: '' }) }]) }),
      { t: 'color', id: 'hl', icon: 'ink_highlighter', tip: 'Text Highlight Color', def: '#FFFF00', pick: (c) => E().fmt('highlight', c), none: 'No Color' }, { t: 'color', id: 'fc', icon: 'format_color_text', tip: 'Font Color', def: '#C00000', pick: (c) => E().fmt('color', c), auto: 'Automatic' }))] });
  const paraGroup = () => ({ name: 'Paragraph', launcher: () => GW.panes.paragraphDialog(), items: [col(
    row(sm({ icon: 'format_list_bulleted', tip: 'Bullets', split: true, run: () => E().list('ul'), on: () => st().ul, menu: (a) => GW.menu(a, [['Filled round', 'disc', 'fiber_manual_record'], ['Hollow round', 'circle', 'radio_button_unchecked'], ['Filled square', 'square', 'stop'], ['Checklist', 'check', 'check_box_outline_blank']].map(([l, v, i]) => ({ label: l, icon: i, run: () => E().list('ul', v) }))) }),
      sm({ icon: 'format_list_numbered', tip: 'Numbering', split: true, run: () => E().list('ol'), on: () => st().ol, menu: (a) => GW.menu(a, [['1. 2. 3.', 'decimal'], ['a. b. c.', 'lower-alpha'], ['A. B. C.', 'upper-alpha'], ['i. ii. iii.', 'lower-roman'], ['I. II. III.', 'upper-roman']].map(([l, v]) => ({ label: l, icon: 'format_list_numbered', run: () => E().list('ol', v) }))) }),
      sm({ icon: 'format_indent_decrease', tip: 'Decrease Indent', run: () => E().para('indent', -1) }), sm({ icon: 'format_indent_increase', tip: 'Increase Indent', run: () => E().para('indent', 1) }),
      sm({ icon: 'sort_by_alpha', tip: 'Sort', run: () => GW.panes.sortDialog() }), sm({ icon: 'format_paragraph', tip: 'Show/Hide ¶', run: () => { document.body.classList.toggle('show-marks'); R.render(); }, on: () => document.body.classList.contains('show-marks') })),
    row(sm({ icon: 'format_align_left', tip: 'Align Left (Ctrl+L)', run: () => E().para('align', 'left'), on: () => ['left', 'start'].includes(st().align) }), sm({ icon: 'format_align_center', tip: 'Center (Ctrl+E)', run: () => E().para('align', 'center'), on: () => st().align === 'center' }), sm({ icon: 'format_align_right', tip: 'Align Right (Ctrl+R)', run: () => E().para('align', 'right'), on: () => st().align === 'right' }), sm({ icon: 'format_align_justify', tip: 'Justify (Ctrl+J)', run: () => E().para('align', 'justify'), on: () => st().align === 'justify' }),
      sm({ icon: 'format_line_spacing', tip: 'Line and Paragraph Spacing', menu: (a) => GW.menu(a, [...[1, 1.15, 1.5, 2, 2.5, 3].map((v) => ({ label: v.toFixed(v % 1 ? 2 : 1), run: () => E().para('line', String(v)) })), '-', { label: 'Add Space Before Paragraph', run: () => E().para('before', 12) }, { label: 'Remove Space After Paragraph', run: () => E().para('after', 0) }, { label: 'Line Spacing Options...', run: () => GW.panes.paragraphDialog() }]) }),
      { t: 'color', id: 'shade', icon: 'format_color_fill', tip: 'Shading', def: '#FFF2CC', pick: (c) => E().para('shade', c), none: 'No Color' },
      sm({ icon: 'border_all', tip: 'Borders', menu: (a) => GW.menu(a, [['Bottom Border', 'bottom', 'border_bottom'], ['Top Border', 'top', 'border_top'], ['All Borders', 'all', 'border_outer'], ['No Border', 'none', 'border_clear'], ['Horizontal Line', 'hr', 'horizontal_rule']].map(([l, v, i]) => ({ label: l, icon: i, run: () => (v === 'hr' ? E().insertBlock('<hr>', 'Horizontal Line') : E().para('border', v)) }))) })))] });
  const arrangeGroup = () => ({ name: 'Arrange', items: [btn({ icon: 'picture_in_picture', label: 'Position', cls: 'c-blue', menu: (a) => GW.menu(a, [['Top Left', 'l', 't'], ['Top Center', 'c', 't'], ['Top Right', 'r', 't'], ['Middle Left', 'l', 'm'], ['Middle Center', 'c', 'm'], ['Middle Right', 'r', 'm'], ['Bottom Left', 'l', 'b'], ['Bottom Center', 'c', 'b'], ['Bottom Right', 'r', 'b']].map(([l, h, v]) => ({ label: l, run: () => { E().alignFloat(h); E().alignFloat(v); } }))), enabled: () => sel()?.kind === 'float' }),
    btn({ icon: 'wrap_text', label: 'Wrap\nText', cls: 'c-blue', menu: (a) => E().wrapMenu(a), enabled: () => !!sel() }),
    col(sm({ icon: 'flip_to_front', label: 'Bring Forward', menu: (a) => GW.menu(a, [{ label: 'Bring Forward', run: () => E().order('forward') }, { label: 'Bring to Front', run: () => E().order('front') }, { label: 'Bring in Front of Text', run: () => E().setWrap('front') }]), enabled: () => sel()?.kind === 'float' }), sm({ icon: 'flip_to_back', label: 'Send Backward', menu: (a) => GW.menu(a, [{ label: 'Send Backward', run: () => E().order('backward') }, { label: 'Send to Back', run: () => E().order('back') }, { label: 'Send Behind Text', run: () => E().setWrap('behind') }]), enabled: () => sel()?.kind === 'float' }), sm({ icon: 'layers', label: 'Selection Pane', run: () => GW.panes.open('selection') })),
    col(sm({ icon: 'align_horizontal_left', label: 'Align', menu: (a) => GW.menu(a, [['Align Left', 'l', 'align_horizontal_left'], ['Align Center', 'c', 'align_horizontal_center'], ['Align Right', 'r', 'align_horizontal_right'], ['Align Top', 't', 'align_vertical_top'], ['Align Middle', 'm', 'align_vertical_center'], ['Align Bottom', 'b', 'align_vertical_bottom']].map(([l, v, i]) => ({ label: l, icon: i, run: () => E().alignFloat(v) }))), enabled: () => sel()?.kind === 'float' }),
      sm({ icon: 'rotate_right', label: 'Rotate', menu: (a) => GW.menu(a, [{ label: 'Rotate Right 90°', icon: 'rotate_90_degrees_cw', run: () => E().rotateFloat(90) }, { label: 'Rotate Left 90°', icon: 'rotate_90_degrees_ccw', run: () => E().rotateFloat(-90) }, { label: 'Flip Vertical', icon: 'flip', run: () => E().rotateFloat(0, 'fv') }, { label: 'Flip Horizontal', icon: 'flip', run: () => E().rotateFloat(0, 'fh') }]), enabled: () => sel()?.kind === 'float' }))] });

  const TABS = {
    home: { name: 'Home', groups: () => [
      { name: 'Clipboard', items: [btn({ icon: 'content_paste', label: 'Paste', cls: 'c-paste', split: true, run: () => GW.cmd.paste(), menu: (a) => GW.menu(a, [{ label: 'Keep Source Formatting', icon: 'content_paste', run: () => GW.cmd.paste() }, { label: 'Keep Text Only', icon: 'text_fields', run: () => GW.cmd.paste(true) }]) }), col(sm({ icon: 'content_cut', label: 'Cut', run: () => GW.cmd.clip('cut') }), sm({ icon: 'content_copy', label: 'Copy', run: () => GW.cmd.clip('copy') }), sm({ icon: 'format_paint', label: 'Format Painter', run: GW.cmd.formatPainter, on: () => !!GW.painter }))] },
      fontGroup(), paraGroup(),
      { name: 'Styles', launcher: () => GW.panes.open('styles'), items: [stylesGallery()] },
      { name: 'Editing', items: [col(sm({ icon: 'search', label: 'Find', split: true, run: () => GW.panes.open('nav', 'results'), menu: (a) => GW.menu(a, [{ label: 'Find', icon: 'search', run: () => GW.panes.open('nav', 'results') }, { label: 'Go To...', icon: 'arrow_right_alt', run: () => GW.panes.gotoDialog() }]) }), sm({ icon: 'find_replace', label: 'Replace', run: () => GW.panes.replaceDialog() }), sm({ icon: 'arrow_selector_tool', label: 'Select', menu: (a) => GW.menu(a, [{ label: 'Select All', icon: 'select_all', kbd: 'Ctrl+A', run: () => { E().focusDoc(); document.execCommand('selectAll'); } }, { label: 'Select Objects', icon: 'arrow_selector_tool', run: () => GW.panes.open('selection') }, { label: 'Selection Pane...', icon: 'layers', run: () => GW.panes.open('selection') }]) }))] },
      { name: 'Voice', items: [btn({ icon: 'mic', label: 'Dictate', cls: 'c-blue', run: () => GW.cmd.dictate(), on: () => !!GW.dictating })] },
      { name: 'Editor', items: [btn({ icon: 'spellcheck', label: 'Editor', cls: 'c-blue', run: () => GW.panes.open('editor') })] },
    ] },
    insert: { name: 'Insert', groups: () => [
      { name: 'Pages', items: [col(sm({ icon: 'contact_page', label: 'Cover Page', run: GW.cmd.coverPage }), sm({ icon: 'note_add', label: 'Blank Page', run: () => { E().pageBreak(); E().pageBreak(); } }), sm({ icon: 'insert_page_break', label: 'Page Break', run: () => E().pageBreak() }))] },
      { name: 'Tables', items: [btn({ icon: 'table', label: 'Table', cls: 'c-blue', menu: tableGrid })] },
      { name: 'Illustrations', items: [btn({ icon: 'image', label: 'Pictures', cls: 'c-blue', menu: (a) => GW.menu(a, [{ label: 'Place Anywhere (in front of text)', icon: 'picture_in_picture', run: () => GW.cmd.insertPicture() }, { label: 'In Line with Text', icon: 'format_align_left', run: () => GW.cmd.insertPicture({ inline: true }) }, { label: 'Behind Text', icon: 'flip_to_back', run: () => GW.cmd.insertPicture({ wrap: 'behind' }) }]) }), btn({ icon: 'category', label: 'Shapes', cls: 'c-blue', menu: shapesMenu }), btn({ icon: 'emoji_symbols', label: 'Icons', cls: 'c-blue', run: GW.cmd.icons }), btn({ icon: 'screenshot_monitor', label: 'Screenshot', cls: 'c-blue', run: () => GW.cmd.screenshot() })] },
      { name: 'Links', items: [btn({ icon: 'link', label: 'Link', cls: 'c-blue', run: GW.cmd.link }), btn({ icon: 'bookmark_add', label: 'Bookmark', cls: 'c-blue', run: () => GW.panes.bookmarkDialog() })] },
      { name: 'Comments', items: [btn({ icon: 'add_comment', label: 'Comment', cls: 'c-green', run: () => GW.panes.newComment() })] },
      { name: 'Header & Footer', items: [col(sm({ icon: 'vertical_align_top', label: 'Header', run: () => GW.cmd.headerFooter('header') }), sm({ icon: 'vertical_align_bottom', label: 'Footer', run: () => GW.cmd.headerFooter('footer') }), sm({ icon: 'tag', label: 'Page Number', menu: (a) => GW.menu(a, [['Top of Page, Left', 'tl'], ['Top of Page, Center', 'tc'], ['Top of Page, Right', 'tr'], ['Bottom of Page, Left', 'bl'], ['Bottom of Page, Center', 'bc'], ['Bottom of Page, Right', 'br']].map(([l, v]) => ({ label: l, run: () => GW.cmd.pageNumbers(v) }))) }))] },
      { name: 'Text', items: [btn({ icon: 'text_fields', label: 'Text\nBox', cls: 'c-blue', run: () => E().insertTextBox() }), col(sm({ icon: 'format_shapes', label: 'WordArt', menu: wordArtMenu }), sm({ icon: 'format_textdirection_l_to_r', label: 'Drop Cap', run: () => GW.cmd.dropCap() }), sm({ icon: 'calendar_month', label: 'Date & Time', run: () => E().insertHtml(new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }), 'Date') }))] },
      { name: 'Symbols', items: [btn({ icon: 'functions', label: 'Equation', cls: 'c-blue', run: () => GW.panes.equationDialog() }), btn({ icon: 'emoji_symbols', label: 'Symbol', cls: 'c-blue', run: () => GW.panes.symbolDialog() })] },
    ] },
    design: { name: 'Design', groups: () => [
      { name: 'Document Formatting', items: [btn({ icon: 'palette', label: 'Themes', cls: 'c-blue', menu: (a) => GW.menu(a, GW.THEMES.map((t) => ({ label: t.name, icon: `<b style="font-family:${GW.fontCss(t.major)};color:${t.heading}">Aa</b>`, check: GW.doc.theme.name === t.name, run: () => GW.change('Theme', () => { GW.doc.theme = { ...t }; GW.applyStyles(); }) }))) }),
        { t: 'gallery', id: 'themes', w: 700, items: GW.THEMES, render: (t) => { const d = document.createElement('div'); d.className = 'theme-tile'; d.innerHTML = `<b style="font-family:${GW.fontCss(t.major)};color:${t.title}">Title</b><span style="font-family:${GW.fontCss(t.major)};color:${t.heading}">Heading 1</span><i style="font-family:${GW.fontCss(t.minor)}">On the Insert tab, the galleries include items that are designed to coordinate with the overall look of your document.</i>`; return d; }, active: (t) => GW.doc.theme.name === t.name, pick: (t) => GW.change('Theme', () => { GW.doc.theme = { ...t }; GW.applyStyles(); }), tip: (t) => t.name },
        col(sm({ icon: 'palette', label: 'Colors', menu: (a) => GW.menu(a, GW.THEMES.map((t) => ({ label: t.name, icon: `<span class="cset"><i style="background:${t.title}"></i><i style="background:${t.heading}"></i><i style="background:${t.accent}"></i></span>`, run: () => GW.change('Colors', () => { Object.assign(GW.doc.theme, { heading: t.heading, accent: t.accent, title: t.title }); GW.applyStyles(); }) }))) }), sm({ icon: 'text_format', label: 'Fonts', menu: (a) => GW.menu(a, GW.THEMES.map((t) => ({ label: `${t.major} / ${t.minor}`, icon: `<b style="font-family:${GW.fontCss(t.major)}">Aa</b>`, run: () => GW.change('Fonts', () => { Object.assign(GW.doc.theme, { major: t.major, minor: t.minor }); GW.applyStyles(); }) }))) }), sm({ icon: 'format_line_spacing', label: 'Paragraph Spacing', menu: (a) => GW.menu(a, [['No Paragraph Space', 0, 1], ['Compact', 4, 1], ['Tight', 6, 1.15], ['Open', 10, 1.15], ['Relaxed', 6, 1.5], ['Double', 8, 2]].map(([l, after, line]) => ({ label: l, run: () => GW.change('Paragraph Spacing', () => { GW.doc.paraAfter = after; GW.doc.lineSpacing = line; GW.applyStyles(); $('#docStyles').textContent += `.docflow p:not([data-style]), .docflow li { margin-bottom:${after}pt; line-height:${line}; }`; }) }))) }))] },
      { name: 'Page Background', items: [btn({ icon: 'water', label: 'Watermark', cls: 'c-blue', menu: (a) => GW.menu(a, [...['CONFIDENTIAL', 'DRAFT', 'DO NOT COPY', 'SAMPLE', 'URGENT'].map((w) => ({ label: w, run: () => GW.change('Watermark', () => { GW.doc.watermark = w; }) })), '-', { label: 'Custom Watermark...', run: async () => { const t = await GW.prompt('Watermark', 'Text', GW.doc.watermark); if (t != null) GW.change('Watermark', () => { GW.doc.watermark = t; }); } }, { label: 'Remove Watermark', run: () => GW.change('Watermark', () => { GW.doc.watermark = ''; }) }]) }),
        btn({ icon: 'format_color_fill', label: 'Page\nColor', cls: 'c-orange', menu: (a) => GW.colorPicker(a, (c) => GW.change('Page Color', () => { GW.doc.pageColor = c || ''; }), { none: 'No Color' }) }), btn({ icon: 'border_outer', label: 'Page\nBorders', cls: 'c-blue', run: () => GW.change('Page Borders', () => { GW.doc.pageBorder = !GW.doc.pageBorder; }), on: () => GW.doc.pageBorder })] },
    ] },
    layout: { name: 'Layout', groups: () => [
      { name: 'Page Setup', launcher: () => GW.panes.pageSetupDialog(), items: [btn({ icon: 'margin', label: 'Margins', cls: 'c-blue', menu: (a) => GW.menu(a, [...Object.entries(GW.MARGINS).map(([n, m]) => ({ label: `${n}  ·  ${m[0]} / ${m[3]} cm`, icon: 'margin', check: GW.doc.page.margins.join() === m.join(), run: () => setPage((p) => { p.margins = [...m]; }) })), '-', { label: 'Custom Margins...', run: () => GW.panes.pageSetupDialog() }]) }),
        btn({ icon: 'screen_rotation', label: 'Orientation', cls: 'c-blue', menu: (a) => GW.menu(a, [{ label: 'Portrait', icon: 'crop_portrait', check: GW.doc.page.orient === 'portrait', run: () => setPage((p) => { p.orient = 'portrait'; }) }, { label: 'Landscape', icon: 'crop_landscape', check: GW.doc.page.orient === 'landscape', run: () => setPage((p) => { p.orient = 'landscape'; }) }]) }),
        btn({ icon: 'description', label: 'Size', cls: 'c-blue', menu: (a) => GW.menu(a, Object.entries(GW.PAGE_SIZES).filter(([k]) => k !== 'Custom').map(([n, [w, h]]) => ({ label: `${n}  ·  ${w} × ${h} cm`, icon: 'description', check: GW.doc.page.size === n, run: () => setPage((p) => { p.size = n; }) }))) }),
        btn({ icon: 'view_column', label: 'Columns', cls: 'c-blue', menu: (a) => GW.menu(a, [1, 2, 3].map((n) => ({ label: ['One', 'Two', 'Three'][n - 1], icon: n === 1 ? 'crop_portrait' : 'view_column', run: () => GW.cmd.columns(n) }))) }),
        col(sm({ icon: 'insert_page_break', label: 'Breaks', menu: (a) => GW.menu(a, [{ label: 'Page', icon: 'insert_page_break', run: () => E().pageBreak() }, { label: 'Text Wrapping (line break)', icon: 'keyboard_return', run: () => { E().focusDoc(); document.execCommand('insertLineBreak'); } }]) }), sm({ icon: 'format_list_numbered', label: 'Line Numbers', run: () => { document.body.classList.toggle('line-numbers'); R.render(); }, on: () => document.body.classList.contains('line-numbers') }), sm({ icon: 'segment', label: 'Hyphenation', run: () => { const d = $('#doc'); d.style.hyphens = d.style.hyphens === 'auto' ? '' : 'auto'; GW.toast(d.style.hyphens ? 'Automatic hyphenation on' : 'Hyphenation off'); } }))] },
      { name: 'Paragraph', launcher: () => GW.panes.paragraphDialog(), items: [col({ t: 'label', text: 'Indent' }, { t: 'spin', icon: 'format_indent_increase', label: 'Left:', w: 60, get: () => `${(parseFloat(E().selectedParas()[0]?.style.marginLeft) || 0).toFixed(2)} cm`, set: (v) => E().para('indentL', parseFloat(String(v).replace(',', '.')) || 0), step: 0.25 }, { t: 'spin', icon: 'format_indent_decrease', label: 'Right:', w: 60, get: () => `${(parseFloat(E().selectedParas()[0]?.style.marginRight) || 0).toFixed(2)} cm`, set: (v) => E().para('indentR', parseFloat(String(v).replace(',', '.')) || 0), step: 0.25 }),
        col({ t: 'label', text: 'Spacing' }, { t: 'spin', icon: 'vertical_align_top', label: 'Before:', w: 60, get: () => `${Math.round(parseFloat(getComputedStyle(E().selectedParas()[0] || $('#doc')).marginTop) * 0.75 || 0)} pt`, set: (v) => E().para('before', parseFloat(v) || 0), step: 6 }, { t: 'spin', icon: 'vertical_align_bottom', label: 'After:', w: 60, get: () => `${Math.round(parseFloat(getComputedStyle(E().selectedParas()[0] || $('#doc')).marginBottom) * 0.75 || 0)} pt`, set: (v) => E().para('after', parseFloat(v) || 0), step: 6 })] },
      arrangeGroup(),
    ] },
    references: { name: 'References', groups: () => [
      { name: 'Table of Contents', items: [btn({ icon: 'toc', label: 'Table of\nContents', cls: 'c-blue', menu: (a) => GW.menu(a, [{ label: 'Automatic Table', icon: 'toc', run: () => E().insertToc() }, { label: 'Remove Table of Contents', icon: 'delete', run: () => GW.change('Remove TOC', () => $$('.toc', $('#doc')).forEach((t) => t.remove())) }]) }), col(sm({ icon: 'refresh', label: 'Update Table', run: () => { $$('.toc', $('#doc')).forEach((t) => { t.dataset.sig = ''; }); E().relayout(); GW.toast('Table of contents updated.'); } }), sm({ icon: 'add_box', label: 'Add Text', menu: (a) => GW.menu(a, [['Do Not Show', 'normal'], ['Level 1', 'h1'], ['Level 2', 'h2'], ['Level 3', 'h3']].map(([l, k]) => ({ label: l, run: () => E().applyStyle(k) }))) }))] },
      { name: 'Footnotes', items: [btn({ icon: 'notes', label: 'Insert\nFootnote', cls: 'c-blue', run: () => GW.cmd.footnote() }), col(sm({ icon: 'subject', label: 'Insert Endnote', run: () => GW.cmd.footnote() }))] },
      { name: 'Citations', items: [btn({ icon: 'format_quote', label: 'Insert\nCitation', cls: 'c-blue', run: () => GW.cmd.citation() }), col(sm({ icon: 'menu_book', label: 'Bibliography', run: () => GW.cmd.bibliography() }))] },
      { name: 'Captions', items: [btn({ icon: 'short_text', label: 'Insert\nCaption', cls: 'c-blue', run: () => GW.cmd.caption() })] },
    ] },
    review: { name: 'Review', groups: () => [
      { name: 'Proofing', items: [btn({ icon: 'spellcheck', label: 'Spelling &\nGrammar', cls: 'c-blue', run: () => GW.panes.open('editor') }), btn({ icon: 'menu_book', label: 'Thesaurus', cls: 'c-blue', run: () => GW.cmd.thesaurus() }), btn({ icon: 'format_list_numbered', label: 'Word\nCount', cls: 'c-blue', run: () => GW.panes.wordCount() })] },
      { name: 'Speech', items: [btn({ icon: 'record_voice_over', label: 'Read\nAloud', cls: 'c-blue', run: () => GW.cmd.readAloud(), on: () => !!GW.speaking })] },
      { name: 'Accessibility', items: [btn({ icon: 'accessibility_new', label: 'Check\nAccessibility', cls: 'c-blue', run: () => GW.panes.open('a11y') })] },
      { name: 'Comments', items: [btn({ icon: 'add_comment', label: 'New\nComment', cls: 'c-green', run: () => GW.panes.newComment() }), btn({ icon: 'delete', label: 'Delete', cls: 'c-gray', run: () => GW.panes.deleteComment(), enabled: () => GW.doc.comments.length > 0 }), col(sm({ icon: 'arrow_back', label: 'Previous', run: () => GW.panes.stepComment(-1) }), sm({ icon: 'arrow_forward', label: 'Next', run: () => GW.panes.stepComment(1) })), btn({ icon: 'comment', label: 'Show\nComments', cls: 'c-green', run: () => GW.panes.open('comments'), on: () => GW.panes.current === 'comments' })] },
      { name: 'Protect', items: [btn({ icon: 'lock', label: 'Restrict\nEditing', cls: 'c-orange', run: () => GW.cmd.mode(GW.readOnly ? 'edit' : 'view'), on: () => !!GW.readOnly })] },
    ] },
    view: { name: 'View', groups: () => [
      { name: 'Views', items: [btn({ icon: 'chrome_reader_mode', label: 'Read\nMode', cls: 'c-blue', run: () => GW.cmd.view('read'), on: () => E().view === 'read' }), btn({ icon: 'description', label: 'Print\nLayout', cls: 'c-blue', run: () => GW.cmd.view('print'), on: () => E().view === 'print' }), btn({ icon: 'web', label: 'Web\nLayout', cls: 'c-blue', run: () => GW.cmd.view('web'), on: () => E().view === 'web' }), btn({ icon: 'center_focus_strong', label: 'Focus', cls: 'c-blue', run: () => GW.cmd.focus() })] },
      { name: 'Show', items: [col({ t: 'check', label: 'Ruler', get: () => document.body.classList.contains('ruler'), set: (v) => { document.body.classList.toggle('ruler', v); GW.panes.ruler(); } }, { t: 'check', label: 'Gridlines', get: () => document.body.classList.contains('gridlines'), set: (v) => document.body.classList.toggle('gridlines', v) }, { t: 'check', label: 'Navigation Pane', get: () => GW.panes.current === 'nav', set: (v) => (v ? GW.panes.open('nav') : GW.panes.close()) })] },
      { name: 'Zoom', items: [btn({ icon: 'zoom_in', label: 'Zoom', cls: 'c-blue', run: () => GW.panes.zoomDialog() }), btn({ icon: 'percent', label: '100%', cls: 'c-blue', run: () => E().setZoom(1) }), col(sm({ icon: 'crop_portrait', label: 'One Page', run: () => E().setZoom('page') }), sm({ icon: 'view_agenda', label: 'Multiple Pages', run: () => E().setZoom(0.45) }), sm({ icon: 'width', label: 'Page Width', run: () => E().setZoom('width') }))] },
      { name: 'Appearance', items: [btn({ icon: 'dark_mode', label: 'Dark\nMode', cls: 'c-blue', run: () => { document.body.classList.toggle('dark-ui'); R.render(); }, on: () => document.body.classList.contains('dark-ui') })] },
      { name: 'Window', items: [btn({ icon: 'open_in_new', label: 'New\nWindow', cls: 'c-blue', run: () => window.host?.newWindow?.() })] },
    ] },
    help: { name: 'Help', groups: () => [
      { name: 'Help', items: [btn({ icon: 'help', label: 'Help', cls: 'c-blue', run: () => GW.panes.helpDialog() }), btn({ icon: 'keyboard', label: 'Keyboard\nShortcuts', cls: 'c-blue', run: () => GW.panes.helpDialog() }), btn({ icon: 'school', label: 'Show\nTraining', cls: 'c-blue', run: () => GW.cmd.newDoc('welcome') }), col(sm({ icon: 'new_releases', label: "What's New", run: () => GW.panes.aboutDialog() }))] },
    ] },
    picture: { name: 'Picture Format', ctx: true, groups: () => [
      { name: 'Adjust', items: [col(sm({ icon: 'tune', label: 'Corrections', menu: (a) => GW.menu(a, [-40, -20, 0, 20, 40].map((v) => ({ label: `Brightness ${v > 0 ? '+' : ''}${v}%`, run: () => GW.cmd.imgFilter('brightness', 1 + v / 100) }))) }), sm({ icon: 'invert_colors', label: 'Color', menu: (a) => GW.menu(a, [{ label: 'Original', run: () => GW.cmd.imgFilter('reset') }, { label: 'Grayscale', run: () => GW.cmd.imgFilter('grayscale', 1) }, { label: 'Sepia', run: () => GW.cmd.imgFilter('sepia', 1) }, { label: 'Saturate', run: () => GW.cmd.imgFilter('saturate', 1.8) }]) }), sm({ icon: 'opacity', label: 'Transparency', menu: (a) => GW.menu(a, [0, 15, 30, 50, 65, 80].map((t) => ({ label: `Transparency: ${t}%`, run: () => GW.cmd.imgFilter('opacity', 1 - t / 100) }))) })), col(sm({ icon: 'swap_horiz', label: 'Change Picture', run: () => GW.cmd.changePicture() }), sm({ icon: 'restart_alt', label: 'Reset Picture', run: () => GW.cmd.imgFilter('reset') }))] },
      { name: 'Picture Styles', items: [{ t: 'picstyles' }] },
      arrangeGroup(),
      { name: 'Size', items: [col({ t: 'spin', icon: 'height', tip: 'Height', w: 70, get: () => (sel() ? `${(sel().el.offsetHeight / GW.PX_PER_CM).toFixed(2)} cm` : ''), set: (v) => GW.cmd.size('h', v), step: 0.2 }, { t: 'spin', icon: 'width', tip: 'Width', w: 70, get: () => (sel() ? `${(sel().el.offsetWidth / GW.PX_PER_CM).toFixed(2)} cm` : ''), set: (v) => GW.cmd.size('w', v), step: 0.2 })] },
    ] },
    shape: { name: 'Shape Format', ctx: true, groups: () => [
      { name: 'Shape Styles', items: [{ t: 'color', id: 'sfill', icon: 'format_color_fill', label: 'Shape Fill', def: '#156082', pick: (c) => GW.cmd.shapeColor('fill', c), none: 'No Fill' }, { t: 'color', id: 'sline', icon: 'border_color', label: 'Shape Outline', def: '#0F4761', pick: (c) => GW.cmd.shapeColor('stroke', c), none: 'No Outline' }] },
      arrangeGroup(),
      { name: 'Size', items: [col({ t: 'spin', icon: 'height', tip: 'Height', w: 70, get: () => (sel() ? `${(sel().el.offsetHeight / GW.PX_PER_CM).toFixed(2)} cm` : ''), set: (v) => GW.cmd.size('h', v), step: 0.2 }, { t: 'spin', icon: 'width', tip: 'Width', w: 70, get: () => (sel() ? `${(sel().el.offsetWidth / GW.PX_PER_CM).toFixed(2)} cm` : ''), set: (v) => GW.cmd.size('w', v), step: 0.2 })] },
    ] },
    table: { name: 'Table', ctx: true, groups: () => [
      { name: 'Table Styles', items: [{ t: 'tstyles' }] },
      { name: 'Rows & Columns', items: [btn({ icon: 'delete', label: 'Delete', cls: 'c-red', menu: (a) => GW.menu(a, [{ label: 'Delete Columns', run: () => E().tableOp('delCol') }, { label: 'Delete Rows', run: () => E().tableOp('delRow') }, { label: 'Delete Table', run: () => E().tableOp('delTable') }]) }), btn({ icon: 'arrow_upward', label: 'Insert\nAbove', cls: 'c-blue', run: () => E().tableOp('rowAbove') }), col(sm({ icon: 'arrow_downward', label: 'Insert Below', run: () => E().tableOp('rowBelow') }), sm({ icon: 'arrow_back', label: 'Insert Left', run: () => E().tableOp('colLeft') }), sm({ icon: 'arrow_forward', label: 'Insert Right', run: () => E().tableOp('colRight') }))] },
      { name: 'Options', items: [col({ t: 'check', label: 'Header Row', get: () => !curTable()?.classList.contains('no-header'), set: () => E().tableOp('header') }, { t: 'check', label: 'Banded Rows', get: () => !!curTable()?.classList.contains('banded'), set: () => E().tableOp('banded') })] },
    ] },
  };
  R.TABS = TABS;
  function curTable() { const n = getSelection().anchorNode; return (n?.nodeType === 3 ? n.parentNode : n)?.closest?.('table'); }

  // ------------------------------------------------------------------ rendering
  R.contextTabs = () => {
    const s = sel(); const out = [];
    if (s?.kind === 'img' || s?.el?.dataset?.type === 'image') out.push('picture');
    else if (s?.kind === 'float') out.push('shape');
    if (curTable() && $('#doc').contains(curTable())) out.push('table');
    return out;
  };
  R.showTab = (t) => { R.tab = t; R.render(); };
  R.lastColor = {};
  R.renderTabs = () => {
    const ctx = R.contextTabs();
    if (TABS[R.tab]?.ctx && !ctx.includes(R.tab)) R.tab = R.lastTab || 'home';
    const order = ['home', 'insert', 'design', 'layout', 'references', 'review', 'view', 'help'];
    $('#tabs').innerHTML = `<button class="tab file" data-t="file">File</button>${order.map((t) => `<button class="tab${R.tab === t ? ' on' : ''}" data-t="${t}">${TABS[t].name}</button>`).join('')}${ctx.map((t) => `<button class="tab ctx${R.tab === t ? ' on' : ''}" data-t="${t}">${TABS[t].name}</button>`).join('')}
      <span class="grow"></span><button class="tb-btn" id="btnComments">${ic('comment')} Comments</button><button class="tb-btn" id="btnMode">${ic(GW.readOnly ? 'visibility' : 'edit')} ${GW.readOnly ? 'Viewing' : 'Editing'} ${ic('arrow_drop_down')}</button><button class="tb-btn share" id="btnShare">${ic('ios_share')} Share ${ic('arrow_drop_down')}</button>`;
    $$('#tabs .tab').forEach((b) => { b.onmousedown = (e) => e.preventDefault(); b.onclick = () => { if (b.dataset.t === 'file') { GW.showBackstage('home'); return; } if (!TABS[b.dataset.t].ctx) R.lastTab = b.dataset.t; if (R.tab === b.dataset.t && GW.ribbonCollapsed) GW.ribbonCollapsed = false; R.tab = b.dataset.t; R.render(); }; b.ondblclick = () => { GW.ribbonCollapsed = !GW.ribbonCollapsed; R.render(); }; });
    const ink = document.createElement('i'); ink.id = 'tabInk'; $('#tabs').appendChild(ink);
    const onT = $('#tabs .tab.on');
    if (onT) { const prev = R._ink; if (prev) { ink.style.transition = 'none'; ink.style.left = `${prev.l}px`; ink.style.width = `${prev.w}px`; ink.getBoundingClientRect(); ink.style.transition = ''; } const l = onT.offsetLeft + 9, w = onT.offsetWidth - 18; requestAnimationFrame(() => { ink.style.left = `${l}px`; ink.style.width = `${w}px`; }); R._ink = { l, w }; } else ink.style.opacity = 0;
    $('#btnComments').onclick = () => GW.panes.open('comments');
    $('#btnMode').onclick = (e) => GW.menu(e.currentTarget, [{ label: 'Editing', icon: 'edit', check: !GW.readOnly, run: () => GW.cmd.mode('edit') }, { label: 'Viewing', icon: 'visibility', check: !!GW.readOnly, run: () => GW.cmd.mode('view') }], { alignRight: true });
    $('#btnShare').onclick = (e) => GW.menu(e.currentTarget, [{ label: 'Export as PDF', icon: 'picture_as_pdf', run: () => GW.cmd.exportPdf() }, { label: 'Save a copy (.docx)', icon: 'save_as', run: GW.cmd.saveAs }, { label: 'Export as Web Page', icon: 'html', run: () => GW.cmd.exportText('html') }, { label: 'Export as Markdown', icon: 'markdown', run: () => GW.cmd.exportText('md') }, { label: 'Export as Plain Text', icon: 'notes', run: () => GW.cmd.exportText('txt') }], { alignRight: true });
  };
  R.render = () => {
    R.renderTabs();
    const rb = $('#ribbon');
    rb.classList.toggle('collapsed', !!GW.ribbonCollapsed);
    if (GW.ribbonCollapsed) { rb.innerHTML = ''; return; }
    const groups = TABS[R.tab].groups();
    rb.innerHTML = '';
    rb.classList.toggle('rb-anim', R._shown !== R.tab); R._shown = R.tab;
    groups.forEach((g) => {
      const gd = document.createElement('div'); gd.className = 'grp';
      gd.innerHTML = `<div class="gi"></div><div class="gl">${esc(g.name)}${g.launcher ? `<button class="launch" title="${esc(g.name)} settings">${ic('open_in_new')}</button>` : ''}</div>`;
      g.items.forEach((it) => gd.querySelector('.gi').appendChild(renderItem(it)));
      if (g.launcher) gd.querySelector('.launch').onclick = g.launcher;
      rb.appendChild(gd);
    });
    rb.insertAdjacentHTML('beforeend', `<button class="rb-collapse" title="Collapse the Ribbon (Ctrl+F1)">${ic('expand_less')}</button>`);
    rb.querySelector('.rb-collapse').onclick = () => { GW.ribbonCollapsed = true; R.render(); };
    rb.querySelectorAll('.rb, .gitem, .pen').forEach((b) => b.addEventListener('mousedown', (e) => e.preventDefault()));
  };
  let upT; R.update = () => { clearTimeout(upT); upT = setTimeout(() => R.render(), 40); };
  function bind(el, it) {
    const en = it.enabled ? it.enabled() : true;
    if (!en || (GW.readOnly && !it.always && R.tab !== 'view' && R.tab !== 'help')) { el.classList.add('dis'); return; }
    if (it.on?.()) el.classList.add('on');
    if (it.split && it.menu) { el.querySelector('.main').onclick = (e) => { e.stopPropagation(); it.run(); }; el.querySelector('.drop').onclick = (e) => { e.stopPropagation(); it.menu(el); }; }
    else el.onclick = (e) => { e.stopPropagation(); if (it.menu) it.menu(el); else it.run?.(); };
  }
  function renderItem(it) {
    const d = document.createElement('div');
    if (it.t === 'big') {
      d.className = `rb big ${it.cls || ''}${it.split ? ' split' : ''}`; d.title = it.tip || it.label.replace('\n', ' ');
      const lab = esc(it.label).replace('\n', '<br>');
      d.innerHTML = it.split ? `<div class="main">${ic(it.icon, 'lg')}</div><div class="drop"><span>${lab}</span>${ic('arrow_drop_down', 'dd')}</div>` : `${ic(it.icon, 'lg')}<span>${lab}${it.menu ? ic('arrow_drop_down', 'dd') : ''}</span>`;
      bind(d, it);
    } else if (it.t === 'sm') {
      d.className = `rb sm ${it.cls || ''}${it.split ? ' split' : ''}${it.label ? '' : ' ico'}`; d.title = it.tip || it.label || '';
      d.innerHTML = it.split ? `<span class="main">${ic(it.icon)}${it.label ? `<span>${esc(it.label)}</span>` : ''}</span><span class="drop">${ic('arrow_drop_down', 'dd')}</span>` : `${ic(it.icon)}${it.label ? `<span>${esc(it.label)}</span>` : ''}${it.menu ? ic('arrow_drop_down', 'dd') : ''}`;
      bind(d, it);
    } else if (it.t === 'row' || it.t === 'col') { d.className = it.t === 'row' ? 'rrow' : 'rcol'; it.items.forEach((x) => d.appendChild(renderItem(x))); }
    else if (it.t === 'label') { d.className = 'rlabel'; d.textContent = it.text; }
    else if (it.t === 'combo') {
      d.className = 'rcombo'; d.style.width = `${it.w}px`;
      d.innerHTML = `<input value="${esc(it.value())}" spellcheck="false"><button tabindex="-1">${ic('expand_more')}</button>`;
      const inp = d.querySelector('input'); let saved = null;
      inp.onmousedown = () => { saved = GW.editor.saveSel() || saved; };
      inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); GW.editor.restoreSel(saved); it.onset(inp.value); } if (e.key === 'Escape') GW.editor.restoreSel(saved); };
      d.querySelector('button').onmousedown = (e) => { e.preventDefault(); };
      d.querySelector('button').onclick = () => {
        const list = it.list();
        const p = GW.popup(d, `<div class="combo-list">${list.map((v) => `<div class="ci" data-v="${esc(v)}" ${it.fontPreview ? `style="font-family:${GW.fontCss(v)};font-size:15px"` : ''}>${esc(v)}</div>`).join('')}</div>`);
        p.querySelectorAll('.ci').forEach((c) => { c.onmousedown = (e) => e.preventDefault(); c.onclick = () => { GW.closePopups(); it.onset(c.dataset.v); }; });
        p.querySelector(`.ci[data-v="${CSS.escape(inp.value)}"]`)?.scrollIntoView({ block: 'center' });
      };
    } else if (it.t === 'spin') {
      d.className = 'rspin'; if (it.tip) d.title = it.tip;
      d.innerHTML = `${it.icon ? ic(it.icon) : ''}${it.label ? `<label>${esc(it.label)}</label>` : ''}<span class="sp"><input value="${esc(it.get())}" style="width:${it.w || 70}px"><span class="arr"><button data-d="1">${ic('arrow_drop_up')}</button><button data-d="-1">${ic('arrow_drop_down')}</button></span></span>`;
      const inp = d.querySelector('input'); let saved = null;
      inp.onmousedown = () => { saved = GW.editor.saveSel(); };
      inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') { GW.editor.restoreSel(saved); it.set(inp.value); } };
      d.querySelectorAll('.arr button').forEach((b) => { b.onmousedown = (e) => e.preventDefault(); b.onclick = () => { const v = parseFloat(String(inp.value).replace(',', '.')) || 0; it.set(String(Math.max(0, v + (+b.dataset.d) * (it.step || 1)))); }; });
    } else if (it.t === 'check') {
      d.className = 'rcheck'; d.innerHTML = `<input type="checkbox" ${it.get() ? 'checked' : ''}><span>${esc(it.label)}</span>`;
      d.onmousedown = (e) => e.preventDefault();
      d.onclick = (e) => { const c = d.querySelector('input'); if (e.target !== c) c.checked = !c.checked; it.set(c.checked); R.update(); };
    } else if (it.t === 'color') {
      d.className = `rb sm split color ${it.label ? '' : 'ico'}`; d.title = it.tip || it.label;
      const last = R.lastColor[it.id] || it.def;
      d.innerHTML = `<span class="main">${ic(it.icon)}<i class="cbar" style="background:${last}"></i>${it.label ? `<span>${esc(it.label)}</span>` : ''}</span><span class="drop">${ic('arrow_drop_down', 'dd')}</span>`;
      d.onmousedown = (e) => e.preventDefault();
      d.querySelector('.main').onclick = () => it.pick(R.lastColor[it.id] || it.def);
      d.querySelector('.drop').onclick = () => GW.colorPicker(d, (c) => { if (c && c !== 'auto') R.lastColor[it.id] = c; it.pick(c); R.update(); }, { none: it.none, auto: it.auto });
    } else if (it.t === 'gallery') {
      d.className = 'rgallery'; d.style.maxWidth = `${Math.min(it.w, Math.max(320, innerWidth - 1000))}px`;
      const strip = document.createElement('div'); strip.className = 'gstrip';
      it.items.forEach((x) => { const b = document.createElement('button'); b.className = `gitem${it.active?.(x) ? ' on' : ''}`; b.title = it.tip?.(x) || ''; b.appendChild(it.render(x)); b.onmousedown = (e) => e.preventDefault(); b.onclick = () => it.pick(x); strip.appendChild(b); });
      d.appendChild(strip);
      const nav = document.createElement('div'); nav.className = 'gnav';
      nav.innerHTML = `<button data-n="-1">${ic('arrow_drop_up')}</button><button data-n="1">${ic('arrow_drop_down')}</button><button data-n="x">${ic('expand_more')}</button>`;
      nav.querySelectorAll('button').forEach((b) => { b.onmousedown = (e) => e.preventDefault(); b.onclick = () => { if (b.dataset.n === 'x') { const p = GW.popup(d, '<div class="gal-pop"></div>'); const box = p.firstChild; it.items.forEach((x) => { const bb = document.createElement('button'); bb.className = `gitem${it.active?.(x) ? ' on' : ''}`; bb.appendChild(it.render(x)); bb.onmousedown = (e) => e.preventDefault(); bb.onclick = () => { GW.closePopups(); it.pick(x); }; box.appendChild(bb); }); return; } strip.scrollBy({ top: (+b.dataset.n) * strip.clientHeight, behavior: 'smooth' }); }; });
      d.appendChild(nav);
    } else if (it.t === 'picstyles') {
      d.className = 'rgallery';
      const ps = [['Simple Frame', { border: '6px solid #fff', boxShadow: '0 2px 6px rgba(0,0,0,.35)', borderRadius: '0' }], ['Rounded', { border: '', boxShadow: '', borderRadius: '18px' }], ['Oval', { border: '', boxShadow: '', borderRadius: '50%' }], ['Drop Shadow', { border: '', boxShadow: '6px 6px 12px rgba(0,0,0,.45)', borderRadius: '0' }], ['Thick Frame', { border: '8px solid #000', boxShadow: '', borderRadius: '0' }], ['Soft Edge', { border: '', boxShadow: 'inset 0 0 20px 12px #fff', borderRadius: '6px' }], ['None', { border: '', boxShadow: '', borderRadius: '' }]];
      d.innerHTML = `<div class="gstrip">${ps.map(([n], i) => `<button class="gitem ps" data-i="${i}" title="${esc(n)}">${ic('image')}<small>${esc(n)}</small></button>`).join('')}</div>`;
      d.querySelectorAll('.ps').forEach((b) => { b.onmousedown = (e) => e.preventDefault(); b.onclick = () => GW.cmd.picStyle(ps[+b.dataset.i][1]); });
    } else if (it.t === 'tstyles') {
      d.className = 'rgallery';
      const styles = [['tstyle-grid', 'Table Grid', '#fff', '#000'], ['tstyle-plain', 'Plain', '#fff', '#ccc'], ['tstyle-blue', 'Blue Header', '#156082', '#fff'], ['tstyle-dark', 'Dark Header', '#262626', '#fff'], ['tstyle-accent', 'Orange Header', '#E97132', '#fff'], ['tstyle-light', 'Light Lines', '#F2F2F2', '#000']];
      d.innerHTML = `<div class="gstrip">${styles.map(([c, n, h]) => `<button class="gitem tsw" data-c="${c}" title="${n}"><i style="background:${h}"></i><i></i><i style="background:#F2F2F2"></i><i></i></button>`).join('')}</div>`;
      d.querySelectorAll('.tsw').forEach((b) => { b.onmousedown = (e) => e.preventDefault(); b.onclick = () => E().tableStyle(b.dataset.c); });
    }
    return d;
  }

  // ------------------------------------------------------------------ context menu
  R.contextMenu = (e) => {
    const at = GW.at(e.clientX, e.clientY);
    const s = E().selected;
    if (s) return GW.menu(at, [{ label: 'Cut', icon: 'content_cut', run: () => { GW.clipObj = s.el.outerHTML; E().deleteSelected(); } }, { label: 'Copy', icon: 'content_copy', run: () => { GW.clipObj = s.el.outerHTML; GW.toast('Copied'); } }, '-', { label: 'Wrap Text', icon: 'wrap_text', sub: [['In Line with Text', 'inline'], ['Square (left)', 'left'], ['Square (right)', 'right'], ['Behind Text', 'behind'], ['In Front of Text', 'front']].map(([l, v]) => ({ label: l, run: () => E().setWrap(v) })) }, { label: 'Bring to Front', icon: 'flip_to_front', run: () => E().order('front') }, { label: 'Send to Back', icon: 'flip_to_back', run: () => E().order('back') }, ...(s.el.querySelector?.('.tb') ? [{ label: 'Edit Text', icon: 'edit', run: () => E().editFloatText(s.el, true) }] : []), { label: 'Alt Text...', icon: 'description', run: () => GW.panes.altText() }, '-', { label: 'Delete', icon: 'delete', run: () => E().deleteSelected() }]);
    GW.menu(at, [{ label: 'Cut', icon: 'content_cut', kbd: 'Ctrl+X', run: () => GW.cmd.clip('cut') }, { label: 'Copy', icon: 'content_copy', kbd: 'Ctrl+C', run: () => GW.cmd.clip('copy') }, { label: 'Paste', icon: 'content_paste', kbd: 'Ctrl+V', run: () => GW.cmd.paste() }, '-', { label: 'Font...', icon: 'text_format', run: () => GW.panes.fontDialog() }, { label: 'Paragraph...', icon: 'format_paragraph', run: () => GW.panes.paragraphDialog() }, { label: 'Styles', icon: 'style', sub: GW.STYLE_ORDER.map((k) => ({ label: GW.STYLE_DEFS()[k].name, run: () => E().applyStyle(k) })) }, '-', { label: 'Link', icon: 'link', run: GW.cmd.link }, { label: 'New Comment', icon: 'add_comment', run: () => GW.panes.newComment() }, { label: 'Insert', icon: 'add', sub: GW.SLASH.slice(4, 15).map(([l, i, fn]) => ({ label: l, icon: i, run: fn })) }]);
  };
})(window.GW);
