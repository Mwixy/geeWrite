'use strict';
/* geeWrite — DOCX importer (WordprocessingML -> editor HTML) */
(function (GW) {
  const { esc } = GW;
  const kids = (n, name) => (n ? [...n.children].filter((c) => c.localName === name) : []);
  const kid = (n, name) => (n ? [...n.children].find((c) => c.localName === name) || null : null);
  const path = (n, ...names) => { let c = n; for (const nm of names) { c = kid(c, nm); if (!c) return null; } return c; };
  const desc = (n, name) => (n ? [...n.getElementsByTagNameNS('*', name)] : []);
  const at = (n, a) => (n ? n.getAttribute(`w:${a}`) ?? n.getAttribute(a) : null);
  const on = (n) => n && !['0', 'false', 'off'].includes(at(n, 'val'));
  const TW = 1 / 20; // twips -> pt
  const EMU_PX = 1 / 9525;
  const HL = { yellow: '#FFFF00', green: '#00FF00', cyan: '#00FFFF', magenta: '#FF00FF', blue: '#0000FF', red: '#FF0000', darkBlue: '#000080', darkCyan: '#008080', darkGreen: '#008000', darkMagenta: '#800080', darkRed: '#800000', darkYellow: '#808000', darkGray: '#808080', lightGray: '#C0C0C0', black: '#000000', white: '#FFFFFF' };

  GW.importDocx = async function (buf) {
    const zip = await JSZip.loadAsync(buf);
    const read = async (p) => { const f = zip.file(p); return f ? new DOMParser().parseFromString(await f.async('string'), 'application/xml').documentElement : null; };
    const rels = async (p) => {
      const dir = p.slice(0, p.lastIndexOf('/')); const x = await read(`${dir}/_rels/${p.slice(p.lastIndexOf('/') + 1)}.rels`); const o = {};
      if (x) kids(x, 'Relationship').forEach((r) => { const t = r.getAttribute('Target'); o[r.getAttribute('Id')] = { type: r.getAttribute('Type'), target: r.getAttribute('TargetMode') === 'External' ? t : t.startsWith('/') ? t.slice(1) : `${dir}/${t}`.replace(/[^/]+\/\.\.\//g, ''), external: r.getAttribute('TargetMode') === 'External' }; });
      return o;
    };
    const docX = await read('word/document.xml');
    if (!docX) throw new Error('This file is not a valid Word document.');
    const docRels = await rels('word/document.xml');
    const warnings = [];
    const doc = GW.newDoc();
    // theme fonts
    const theme = await read('word/theme/theme1.xml');
    if (theme) { const mj = desc(theme, 'majorFont')[0], mn = desc(theme, 'minorFont')[0]; const lat = (n) => n && kid(n, 'latin')?.getAttribute('typeface'); doc.theme.major = lat(mj) || doc.theme.major; doc.theme.minor = lat(mn) || doc.theme.minor; }
    // styles
    const styles = await read('word/styles.xml');
    const styleMap = {}; const charStyles = {};
    if (styles) {
      const dd = path(styles, 'docDefaults', 'rPrDefault', 'rPr');
      const sz = kid(dd, 'sz'); if (sz) doc.baseSize = +at(sz, 'val') / 2;
      const rf = kid(dd, 'rFonts'); if (rf && at(rf, 'ascii')) doc.theme.minor = at(rf, 'ascii');
      for (const s of kids(styles, 'style')) {
        const id = at(s, 'styleId'); const name = (at(kid(s, 'name'), 'val') || '').toLowerCase();
        const type = at(s, 'type');
        if (type === 'character') { charStyles[id] = runProps(kid(s, 'rPr')); continue; }
        let key = null;
        const m = name.match(/^heading (\d)/); if (m) key = `h${Math.min(4, +m[1])}`;
        else if (name === 'title') key = 'title'; else if (name === 'subtitle') key = 'subtitle'; else if (name === 'quote') key = 'quote'; else if (name === 'intense quote') key = 'intense'; else if (name === 'no spacing') key = 'nospacing'; else if (name === 'normal') key = 'normal';
        styleMap[id] = { key, rPr: runProps(kid(s, 'rPr')), based: at(kid(s, 'basedOn'), 'val'), pPr: kid(s, 'pPr') };
        if (key === 'normal') { const r = runProps(kid(s, 'rPr')); if (r.size) doc.baseSize = r.size; if (r.font) doc.theme.minor = r.font; }
        if (key === 'h1') { const r = runProps(kid(s, 'rPr')); if (r.color) doc.theme.heading = r.color; }
      }
      // inherited heading keys (custom styles based on headings)
      Object.values(styleMap).forEach((s) => { let b = s; let g = 0; while (!s.key && b?.based && g++ < 5) { b = styleMap[b.based]; if (b?.key && b.key !== 'normal') s.key = b.key; } });
    }
    // numbering
    const numX = await read('word/numbering.xml');
    const nums = {};
    if (numX) {
      const abs = {}; kids(numX, 'abstractNum').forEach((a) => { abs[at(a, 'abstractNumId')] = kids(a, 'lvl').map((l) => ({ fmt: at(kid(l, 'numFmt'), 'val') || 'bullet', text: at(kid(l, 'lvlText'), 'val') || '' })); });
      kids(numX, 'num').forEach((n) => { nums[at(n, 'numId')] = abs[at(kid(n, 'abstractNumId'), 'val')] || []; });
    }
    // comments
    const commentsX = await read('word/comments.xml');
    if (commentsX) kids(commentsX, 'comment').forEach((c) => doc.comments.push({ id: `c${at(c, 'id')}`, author: at(c, 'author') || 'Author', time: Date.parse(at(c, 'date') || '') || Date.now(), text: desc(c, 'p').map((p) => desc(p, 't').map((t) => t.textContent).join('')).join('\n') }));
    // media cache
    const media = {};
    const mediaUrl = async (rid, relMap) => {
      const r = relMap[rid]; if (!r || r.external) return null;
      if (media[r.target]) return media[r.target];
      const f = zip.file(r.target); if (!f) return null;
      const ext = r.target.split('.').pop().toLowerCase();
      if (['emf', 'wmf', 'tif', 'tiff'].includes(ext)) { warnings.push('Some pictures use formats (EMF/WMF/TIFF) that cannot be shown.'); return null; }
      media[r.target] = GW.bufToDataUrl(await f.async('arraybuffer'), GW.MIME[ext] || 'image/png');
      return media[r.target];
    };
    const floatsHtml = [];
    let anchorSeq = 0;

    function runProps(rPr) {
      const o = {}; if (!rPr) return o;
      if (kid(rPr, 'b')) o.bold = on(kid(rPr, 'b'));
      if (kid(rPr, 'i')) o.italic = on(kid(rPr, 'i'));
      const u = kid(rPr, 'u'); if (u && at(u, 'val') !== 'none') o.underline = true;
      if (on(kid(rPr, 'strike')) || on(kid(rPr, 'dstrike'))) o.strike = true;
      const va = at(kid(rPr, 'vertAlign'), 'val'); if (va === 'superscript') o.sup = true; if (va === 'subscript') o.sub = true;
      const sz = kid(rPr, 'sz'); if (sz) o.size = +at(sz, 'val') / 2;
      const c = kid(rPr, 'color'); if (c && at(c, 'val') && at(c, 'val') !== 'auto') o.color = `#${at(c, 'val')}`;
      const hl = kid(rPr, 'highlight'); if (hl && HL[at(hl, 'val')]) o.highlight = HL[at(hl, 'val')];
      const sh = kid(rPr, 'shd'); if (sh && at(sh, 'fill') && !['auto', 'FFFFFF'].includes(at(sh, 'fill'))) o.highlight = `#${at(sh, 'fill')}`;
      const rf = kid(rPr, 'rFonts'); if (rf) { const f = at(rf, 'ascii') || at(rf, 'hAnsi'); if (f) o.font = f; else if ((at(rf, 'asciiTheme') || '').startsWith('major')) o.font = doc.theme.major; }
      if (on(kid(rPr, 'caps'))) o.caps = true; if (on(kid(rPr, 'smallCaps'))) o.smallCaps = true;
      const sp = kid(rPr, 'spacing'); if (sp) o.spacing = +at(sp, 'val') * TW;
      const rs = at(kid(rPr, 'rStyle'), 'val'); if (rs && charStyles[rs]) Object.assign(o, { ...charStyles[rs], ...o });
      return o;
    }
    const runCss = (o) => {
      let s = '';
      if (o.font) s += `font-family:${GW.fontCss(o.font).replace(/"/g, "'")};`; if (o.size) s += `font-size:${o.size}pt;`; if (o.color) s += `color:${o.color};`;
      if (o.highlight) s += `background-color:${o.highlight};`; if (o.bold === true) s += 'font-weight:bold;'; if (o.bold === false) s += 'font-weight:normal;';
      if (o.italic === true) s += 'font-style:italic;'; if (o.italic === false) s += 'font-style:normal;';
      const deco = [o.underline && 'underline', o.strike && 'line-through'].filter(Boolean).join(' '); if (deco) s += `text-decoration:${deco};`;
      if (o.sup) s += 'vertical-align:super;font-size:smaller;'; if (o.sub) s += 'vertical-align:sub;font-size:smaller;';
      if (o.caps) s += 'text-transform:uppercase;'; if (o.smallCaps) s += 'font-variant:small-caps;'; if (o.spacing) s += `letter-spacing:${o.spacing}pt;`;
      return s;
    };

    async function drawing(dr, relMap) {
      const inline = kid(dr, 'inline'); const anchor = kid(dr, 'anchor'); const n = inline || anchor; if (!n) return '';
      const ext = kid(n, 'extent'); const w = Math.round(+ext?.getAttribute('cx') * EMU_PX) || 200, h = Math.round(+ext?.getAttribute('cy') * EMU_PX) || 150;
      const blip = desc(n, 'blip')[0];
      const txbx = desc(n, 'txbxContent')[0];
      let inner = '';
      if (blip) { const u = await mediaUrl(blip.getAttribute('r:embed'), relMap); if (!u) return ''; inner = u; }
      if (inline) {
        if (!inner) return '';
        return `<img class="inl" src="${inner}" style="width:${w}px">`;
      }
      // floating object
      const ph = kid(anchor, 'positionH'), pv = kid(anchor, 'positionV');
      const behind = anchor.getAttribute('behindDoc') === '1';
      const wrapSquare = kid(anchor, 'wrapSquare') || kid(anchor, 'wrapTight') || kid(anchor, 'wrapThrough');
      const id = `a${anchorSeq++}`;
      const off = (p) => { const o = kid(p, 'posOffset'); return o ? Math.round(+o.textContent * EMU_PX) : 0; };
      const al = (p) => kid(p, 'align')?.textContent || '';
      const attrs = `data-anchor="${id}" data-ox="${off(ph)}" data-oy="${off(pv)}" data-relh="${ph?.getAttribute('relativeFrom') || 'column'}" data-relv="${pv?.getAttribute('relativeFrom') || 'paragraph'}" data-alignh="${al(ph)}" data-alignv="${al(pv)}"`;
      if (inner) floatsHtml.push(`<div class="float f-image" data-type="image" data-wrap="${behind ? 'behind' : 'front'}" ${attrs} style="left:0;top:0;width:${w}px;height:${h}px"><img src="${inner}" draggable="false"></div>`);
      else if (txbx) {
        const body = await blocks(txbx, relMap);
        const sp = desc(n, 'spPr')[0]; const fill = sp && kid(sp, 'solidFill') ? desc(kid(sp, 'solidFill'), 'srgbClr')[0]?.getAttribute('val') : null;
        floatsHtml.push(`<div class="float f-textbox" data-type="textbox" data-wrap="${behind ? 'behind' : 'front'}" ${attrs} style="left:0;top:0;width:${w}px;height:${h}px;${fill ? `background:#${fill};` : ''}"><div class="tb" contenteditable="false">${body}</div></div>`);
      } else return '';
      void wrapSquare;
      return `<span class="anchor-mark" data-a="${id}" contenteditable="false"></span>`;
    }

    async function runs(p, relMap) {
      let html = '';
      for (const c of p.children) {
        const ln = c.localName;
        if (ln === 'r') html += await run(c, relMap);
        else if (ln === 'hyperlink') {
          const rel = relMap[c.getAttribute('r:id')]; const href = rel?.target || (at(c, 'anchor') ? `#${at(c, 'anchor')}` : '#');
          let inner = ''; for (const r of kids(c, 'r')) inner += await run(r, relMap, true);
          html += `<a href="${esc(href)}">${inner}</a>`;
        } else if (ln === 'ins' || ln === 'smartTag' || ln === 'sdt' || ln === 'customXml') { const content = ln === 'sdt' ? kid(c, 'sdtContent') : c; if (content) html += await runs(content, relMap); }
        else if (ln === 'fldSimple') { const instr = at(c, 'instr') || ''; html += /PAGE/.test(instr) ? '<span class="fld-page">1</span>' : await runs(c, relMap); }
        else if (ln === 'commentRangeStart') html += `<span class="cmt-start" data-c="c${at(c, 'id')}"></span>`;
        else if (ln === 'commentRangeEnd') html += `<span class="cmt-end" data-c="c${at(c, 'id')}"></span>`;
      }
      return html;
    }
    let fieldState = null;
    async function run(r, relMap, inLink) {
      const props = runProps(kid(r, 'rPr'));
      let out = '';
      for (const c of r.children) {
        const ln = c.localName;
        if (ln === 't') { if (fieldState === 'result-skip') continue; out += esc(c.textContent); }
        else if (ln === 'tab') out += '\t';
        else if (ln === 'br') out += at(c, 'type') === 'page' ? '\u000C' : '<br>';
        else if (ln === 'cr') out += '<br>';
        else if (ln === 'drawing' || ln === 'pict') out += ln === 'drawing' ? await drawing(c, relMap) : '';
        else if (ln === 'sym') out += esc(String.fromCharCode(parseInt(at(c, 'char') || '25CF', 16) & 0xFFFF));
        else if (ln === 'fldChar') { const t = at(c, 'fldCharType'); if (t === 'begin') fieldState = 'instr'; else if (t === 'separate') fieldState = fieldState === 'page' ? 'result-skip' : 'result'; else if (t === 'end') { if (fieldState === 'result-skip') out += '<span class="fld-page">1</span>'; fieldState = null; } }
        else if (ln === 'instrText') { if (/\bPAGE\b/.test(c.textContent)) fieldState = 'page'; }
        else if (ln === 'AlternateContent') { const ch = kid(c, 'Choice') || kid(c, 'Fallback'); const dr = ch && desc(ch, 'drawing')[0]; if (dr) out += await drawing(dr, relMap); }
      }
      if (!out) return '';
      const css = runCss(props);
      void inLink;
      return css ? `<span style="${css}">${out}</span>` : out;
    }
    function paraAttrs(pPr) {
      let style = ''; const attrs = {};
      if (!pPr) return { style, key: 'normal' };
      const sid = at(kid(pPr, 'pStyle'), 'val'); const st = styleMap[sid];
      const key = st?.key || 'normal';
      const jc = at(kid(pPr, 'jc'), 'val') || at(kid(pPr, 'framePr'), 'xAlign'); if (jc) style += `text-align:${{ both: 'justify', center: 'center', right: 'right', end: 'right', distribute: 'justify' }[jc] || 'left'};`;
      const sp = kid(pPr, 'spacing');
      if (sp) {
        if (at(sp, 'before') != null && !at(sp, 'beforeAutospacing')) style += `margin-top:${+at(sp, 'before') * TW}pt;`;
        if (at(sp, 'after') != null && !at(sp, 'afterAutospacing')) style += `margin-bottom:${+at(sp, 'after') * TW}pt;`;
        if (at(sp, 'line') != null) { const rule = at(sp, 'lineRule') || 'auto'; style += rule === 'auto' ? `line-height:${(+at(sp, 'line') / 240).toFixed(2)};` : `line-height:${+at(sp, 'line') * TW}pt;`; }
      }
      const ind = kid(pPr, 'ind');
      if (ind) {
        const l = at(ind, 'left') ?? at(ind, 'start'); if (l && !kid(pPr, 'numPr')) style += `margin-left:${+l * TW}pt;`;
        const r = at(ind, 'right') ?? at(ind, 'end'); if (r) style += `margin-right:${+r * TW}pt;`;
        if (at(ind, 'firstLine')) style += `text-indent:${+at(ind, 'firstLine') * TW}pt;`;
        if (at(ind, 'hanging') && !kid(pPr, 'numPr')) style += `text-indent:-${+at(ind, 'hanging') * TW}pt;`;
      }
      const shd = kid(pPr, 'shd'); if (shd && at(shd, 'fill') && !['auto', 'FFFFFF'].includes(at(shd, 'fill'))) style += `background-color:#${at(shd, 'fill')};`;
      const bdr = kid(pPr, 'pBdr'); if (bdr) { const b = (s) => kid(bdr, s); if (b('top')) style += 'border-top:1px solid #000;'; if (b('bottom')) style += `border-bottom:1px solid ${at(b('bottom'), 'color') && at(b('bottom'), 'color') !== 'auto' ? `#${at(b('bottom'), 'color')}` : '#000'};`; }
      const pbb = on(kid(pPr, 'pageBreakBefore'));
      const num = kid(pPr, 'numPr');
      if (num) { attrs.numId = at(kid(num, 'numId'), 'val'); attrs.ilvl = +at(kid(num, 'ilvl'), 'val') || 0; }
      // style-level numbering (e.g. List Bullet)
      if (!num && st?.pPr) { const sn = kid(st.pPr, 'numPr'); if (sn) { attrs.numId = at(kid(sn, 'numId'), 'val'); attrs.ilvl = +at(kid(sn, 'ilvl'), 'val') || 0; } }
      if (attrs.numId === '0') delete attrs.numId;
      // paragraph-level character defaults from the style (non-builtin styles)
      if (!st?.key && st?.rPr) style += runCss(st.rPr);
      return { style, key, pbb, ...attrs };
    }
    async function blocks(container, relMap) {
      let html = ''; let listStack = []; // [{tag, numId}]
      const closeLists = (to = 0) => { while (listStack.length > to) html += `</${listStack.pop().tag}>`; };
      for (const n of container.children) {
        const ln = n.localName;
        if (ln === 'p') {
          const pPr = kid(n, 'pPr'); const a = paraAttrs(pPr);
          let inner = await runs(n, relMap);
          // page breaks inside runs split the paragraph
          const parts = inner.split('\u000C');
          if (a.pbb) { closeLists(); html += '<div class="pagebreak" contenteditable="false"></div>'; }
          for (let pi = 0; pi < parts.length; pi++) {
            if (pi > 0) { closeLists(); html += '<div class="pagebreak" contenteditable="false"></div>'; }
            const content = parts[pi] || '<br>';
            if (pi > 0 && !parts[pi]) continue;
            if (a.numId && nums[a.numId]) {
              const lvl = nums[a.numId][a.ilvl] || { fmt: 'bullet' };
              const tag = lvl.fmt === 'bullet' ? 'ul' : 'ol';
              const depth = a.ilvl + 1;
              while (listStack.length > depth) html += `</${listStack.pop().tag}>`;
              if (listStack.length === depth && (listStack[depth - 1].tag !== tag || listStack[depth - 1].numId !== a.numId)) html += `</${listStack.pop().tag}>`;
              while (listStack.length < depth) { const lt = { decimal: 'decimal', lowerLetter: 'lower-alpha', upperLetter: 'upper-alpha', lowerRoman: 'lower-roman', upperRoman: 'upper-roman' }[lvl.fmt]; const bt = lvl.text === 'o' ? 'circle' : lvl.text === '' || lvl.text === '▪' ? 'square' : ''; html += `<${tag}${lt || bt ? ` style="list-style-type:${lt || bt}"` : ''}>`; listStack.push({ tag, numId: a.numId }); }
              html += `<li${a.style ? ` style="${a.style}"` : ''}>${content}</li>`;
            } else {
              closeLists();
              const tag = /^h\d$/.test(a.key) ? a.key : 'p';
              const ds = tag === 'p' && a.key !== 'normal' ? ` data-style="${a.key}"` : '';
              html += `<${tag}${ds}${a.style ? ` style="${a.style}"` : ''}>${content}</${tag}>`;
            }
          }
        } else if (ln === 'tbl') { closeLists(); html += await table(n, relMap); }
        else if (ln === 'sdt') { const c = kid(n, 'sdtContent'); if (c) { const isToc = desc(n, 'docPartGallery').some((g) => /Table of Contents/i.test(at(g, 'val') || '')); if (isToc) { closeLists(); html += '<div class="toc" contenteditable="false"></div>'; } else html += await blocks(c, relMap); } }
        else if (ln === 'customXml') html += await blocks(n, relMap);
      }
      closeLists();
      return html;
    }
    async function table(t, relMap) {
      const grid = kids(kid(t, 'tblGrid'), 'gridCol').map((g) => +at(g, 'w') * TW * 96 / 72);
      const tblPr = kid(t, 'tblPr'); const hasBorders = !!kid(tblPr, 'tblBorders') || /Grid/i.test(at(kid(tblPr, 'tblStyle'), 'val') || '');
      let html = `<table class="wt ${hasBorders ? 'tstyle-grid' : 'tstyle-plain'}"><colgroup>${grid.map((w) => `<col style="width:${Math.round(w)}px">`).join('')}</colgroup><tbody>`;
      const rows = kids(t, 'tr');
      for (const tr of rows) {
        html += '<tr>';
        for (const tc of kids(tr, 'tc')) {
          const tcPr = kid(tc, 'tcPr');
          const vm = kid(tcPr, 'vMerge'); if (vm && at(vm, 'val') !== 'restart') continue;
          const span = +at(kid(tcPr, 'gridSpan'), 'val') || 1;
          let rs = 1; if (vm) { const ri = rows.indexOf(tr); const ci = kids(tr, 'tc').indexOf(tc); for (let k = ri + 1; k < rows.length; k++) { const c2 = kids(rows[k], 'tc')[ci]; const v2 = kid(kid(c2, 'tcPr'), 'vMerge'); if (v2 && at(v2, 'val') !== 'restart') rs++; else break; } }
          const shd = kid(tcPr, 'shd'); const fill = shd && at(shd, 'fill') && !['auto'].includes(at(shd, 'fill')) ? `#${at(shd, 'fill')}` : '';
          const va = at(kid(tcPr, 'vAlign'), 'val');
          html += `<td${span > 1 ? ` colspan="${span}"` : ''}${rs > 1 ? ` rowspan="${rs}"` : ''} style="${fill ? `background:${fill};` : ''}${va ? `vertical-align:${va === 'center' ? 'middle' : va};` : ''}">${await blocks(tc, relMap) || '<p><br></p>'}</td>`;
        }
        html += '</tr>';
      }
      return `${html}</tbody></table>`;
    }

    const body = kid(docX, 'body');
    let html = await blocks(body, docRels);
    // comments: wrap ranges in highlight spans
    html = html.replace(/<span class="cmt-start" data-c="([^"]+)"><\/span>([\s\S]*?)<span class="cmt-end" data-c="\1"><\/span>/g, (m, id, inner) => (/<\/?(p|h\d|li|ul|ol|table|tr|td)\b/.test(inner) ? inner : `<span class="cmt" data-c="${id}">${inner}</span>`)).replace(/<span class="cmt-(start|end)"[^>]*><\/span>/g, '');
    // section properties
    const sect = kid(body, 'sectPr');
    if (sect) {
      const pg = kid(sect, 'pgSz'), mar = kid(sect, 'pgMar');
      if (pg) {
        let w = +at(pg, 'w') / 1440 * 2.54, h = +at(pg, 'h') / 1440 * 2.54; const land = at(pg, 'orient') === 'landscape' || w > h;
        if (land) [w, h] = [h, w];
        const match = Object.entries(GW.PAGE_SIZES).find(([, [a, b]]) => Math.abs(a - w) < 0.2 && Math.abs(b - h) < 0.2);
        doc.page.size = match ? match[0] : 'Custom'; if (!match) GW.PAGE_SIZES.Custom = [w, h];
        doc.page.orient = land ? 'landscape' : 'portrait';
      }
      if (mar) { const c = (a) => +(at(mar, a) || 1417) / 1440 * 2.54; doc.page.margins = [c('top'), c('right'), c('bottom'), c('left')]; doc.page.headerDist = +(at(mar, 'header') || 708) / 1440 * 2.54; doc.page.footerDist = +(at(mar, 'footer') || 708) / 1440 * 2.54; }
      const cols = kid(sect, 'cols'); if (cols && +at(cols, 'num') > 1) doc.page.cols = +at(cols, 'num');
      for (const [tag, key] of [['headerReference', 'header'], ['footerReference', 'footer']]) {
        const ref = kids(sect, tag).find((r) => at(r, 'type') === 'default') || kids(sect, tag)[0];
        const rel = ref && docRels[ref.getAttribute('r:id')];
        if (rel) { const hx = await read(rel.target); if (hx) { const hr = await rels(rel.target); const saveF = floatsHtml.length; doc[key] = (await blocks(hx, hr)).replace(/<span class="anchor-mark"[^>]*><\/span>/g, ''); floatsHtml.length = saveF; } }
      }
    }
    const bg = kid(docX, 'background'); if (bg && at(bg, 'color') && at(bg, 'color') !== 'FFFFFF') doc.pageColor = `#${at(bg, 'color')}`;
    const core = await read('docProps/core.xml');
    if (core) { doc.props.title = desc(core, 'title')[0]?.textContent || ''; doc.props.author = desc(core, 'creator')[0]?.textContent || doc.props.author; }
    return { doc, html: html || '<p><br></p>', floats: floatsHtml.join(''), warnings: [...new Set(warnings)] };
  };
})(window.GW);
