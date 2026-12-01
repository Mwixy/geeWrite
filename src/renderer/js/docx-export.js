'use strict';
/* geeWrite — DOCX writer (editor HTML -> WordprocessingML) */
(function (GW) {
  const { $, $$ } = GW;
  const x = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const HDR = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const W_NS = 'xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:wp14="http://schemas.microsoft.com/office/word/2010/wordprocessingDrawing" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:w10="urn:schemas-microsoft-com:office:word" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup" xmlns:wpi="http://schemas.microsoft.com/office/word/2010/wordprocessingInk" xmlns:wne="http://schemas.microsoft.com/office/word/2006/wordml" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" mc:Ignorable="w14 wp14"';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const STYLE_ID = { normal: null, nospacing: 'NoSpacing', h1: 'Heading1', h2: 'Heading2', h3: 'Heading3', h4: 'Heading4', title: 'Title', subtitle: 'Subtitle', quote: 'Quote', intense: 'IntenseQuote', code: 'Code' };
  const PX_TW = 15, PX_EMU = 9525;
  const NUM_IDS = { disc: 1, bullet: 1, circle: 1, square: 1, decimal: 2, 'lower-alpha': 3, 'upper-alpha': 4, 'lower-roman': 5, 'upper-roman': 6, check: 7 };

  const toPt = (v) => { if (!v) return null; const n = parseFloat(v); if (isNaN(n)) return null; if (/cm$/.test(v)) return n / 2.54 * 72; if (/mm$/.test(v)) return n / 25.4 * 72; if (/in$/.test(v)) return n * 72; if (/px$/.test(v)) return n * 0.75; if (/pt$/.test(v)) return n; if (/em$/.test(v)) return n * 12; return n * 0.75; };
  const hex = (c) => { if (!c) return null; if (c.startsWith('#')) return c.slice(1, 7).toUpperCase(); const m = c.match(/\d+(\.\d+)?/g); if (!m) return null; if (m.length > 3 && +m[3] === 0) return null; return m.slice(0, 3).map((v) => (+v).toString(16).padStart(2, '0')).join('').toUpperCase(); };
  const firstFont = (f) => (f ? f.split(',')[0].replace(/["']/g, '').trim() : null);

  class Ctx {
    constructor(zip) { this.zip = zip; this.rels = []; this.media = 0; this.docPr = 1; this.mediaMap = new Map(); this.comments = new Set(); this.links = new Map(); }
    rel(type, target, ext) { const id = `rId${this.rels.length + 10}`; this.rels.push({ id, type, target, ext }); return id; }
    image(url) {
      if (this.mediaMap.has(url)) return this.mediaMap.get(url);
      const mime = (url.match(/^data:([^;]+)/) || [])[1] || 'image/png';
      let ext = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/gif': 'gif', 'image/bmp': 'bmp', 'image/svg+xml': 'png', 'image/webp': 'png' }[mime] || 'png';
      let bytes;
      if (/svg|webp/.test(mime)) { bytes = this.rasterized?.get(url); ext = 'png'; } else bytes = GW.dataUrlToBytes(url);
      if (!bytes) return null;
      const name = `image${++this.media}.${ext}`;
      this.zip.file(`word/media/${name}`, bytes);
      const id = this.rel(`${REL}/image`, `media/${name}`);
      this.mediaMap.set(url, id);
      return id;
    }
    link(href) { if (this.links.has(href)) return this.links.get(href); const id = this.rel(`${REL}/hyperlink`, href, true); this.links.set(href, id); return id; }
  }

  // ---------------------------------------------------------------- runs
  function runProps(chain) {
    const o = {};
    for (const el of chain) {
      const t = el.tagName; const s = el.style || {};
      if (t === 'B' || t === 'STRONG') o.b = true; if (t === 'I' || t === 'EM') o.i = true; if (t === 'U') o.u = true; if (t === 'S' || t === 'STRIKE' || t === 'DEL') o.strike = true;
      if (t === 'SUB') o.va = 'subscript'; if (t === 'SUP') o.va = 'superscript';
      if (t === 'FONT') { if (el.getAttribute('color')) o.color = hex(el.getAttribute('color')); if (el.getAttribute('face')) o.font = firstFont(el.getAttribute('face')); }
      if (s.fontWeight) o.b = s.fontWeight === 'bold' || +s.fontWeight >= 600;
      if (s.fontStyle) o.i = s.fontStyle === 'italic';
      const td = s.textDecorationLine || s.textDecoration || ''; if (td.includes('underline')) o.u = true; if (td.includes('line-through')) o.strike = true;
      if (s.color) o.color = hex(s.color);
      if (s.backgroundColor && el.tagName !== 'P') { const h = hex(s.backgroundColor); if (h) o.shd = h; }
      if (s.fontFamily) o.font = firstFont(s.fontFamily);
      if (s.fontSize) { const p = toPt(s.fontSize); if (p) o.sz = p; else if (s.fontSize === 'smaller') o.sz = null; }
      if (s.verticalAlign === 'super') o.va = 'superscript'; if (s.verticalAlign === 'sub') o.va = 'subscript';
      if (s.textTransform === 'uppercase') o.caps = true; if (s.fontVariant === 'small-caps') o.smallCaps = true;
      if (s.letterSpacing) { const p = toPt(s.letterSpacing); if (p) o.spc = p; }
    }
    return o;
  }
  function rPr(o) {
    let s = '';
    if (o.font) s += `<w:rFonts w:ascii="${x(o.font)}" w:hAnsi="${x(o.font)}" w:cs="${x(o.font)}"/>`;
    if (o.b != null) s += o.b ? '<w:b/><w:bCs/>' : '<w:b w:val="0"/>';
    if (o.i != null) s += o.i ? '<w:i/><w:iCs/>' : '<w:i w:val="0"/>';
    if (o.caps) s += '<w:caps/>'; if (o.smallCaps) s += '<w:smallCaps/>';
    if (o.strike) s += '<w:strike/>';
    if (o.color) s += `<w:color w:val="${o.color}"/>`;
    if (o.spc) s += `<w:spacing w:val="${Math.round(o.spc * 20)}"/>`;
    if (o.sz) s += `<w:sz w:val="${Math.round(o.sz * 2)}"/><w:szCs w:val="${Math.round(o.sz * 2)}"/>`;
    if (o.u) s += '<w:u w:val="single"/>';
    if (o.shd) s += `<w:shd w:val="clear" w:color="auto" w:fill="${o.shd}"/>`;
    if (o.va) s += `<w:vertAlign w:val="${o.va}"/>`;
    if (o.style) s = `<w:rStyle w:val="${o.style}"/>${s}`;
    return s ? `<w:rPr>${s}</w:rPr>` : '';
  }
  const textRun = (text, props) => {
    const parts = text.split(/(\t|\n)/); let s = '';
    for (const p of parts) { if (p === '\t') s += '<w:tab/>'; else if (p === '\n') s += '<w:br/>'; else if (p) s += `<w:t xml:space="preserve">${x(p)}</w:t>`; }
    return s ? `<w:r>${rPr(props)}${s}</w:r>` : '';
  };
  function inlineXml(node, ctx, chain = []) {
    let out = '';
    for (const c of node.childNodes) {
      if (c.nodeType === 3) { out += textRun(c.textContent.replace(/ /g, ' ').replace(/​/g, ''), runProps(chain)); continue; }
      if (c.nodeType !== 1) continue;
      const t = c.tagName;
      if (t === 'BR') { let n = c.nextSibling; while (n && n.nodeType === 3 && !n.textContent.replace(/​/g, '')) n = n.nextSibling; if (!n && !chain.length) continue; out += '<w:r><w:br/></w:r>'; continue; }
      if (t === 'IMG') { out += inlineImage(c, ctx); continue; }
      if (c.classList.contains('anchor-mark')) continue;
      if (c.classList.contains('fld-page')) { const p = rPr(runProps(chain)); out += `<w:r>${p}<w:fldChar w:fldCharType="begin"/></w:r><w:r>${p}<w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r>${p}<w:fldChar w:fldCharType="separate"/></w:r><w:r>${p}<w:t>1</w:t></w:r><w:r>${p}<w:fldChar w:fldCharType="end"/></w:r>`; continue; }
      if (c.classList.contains('fld-pages')) { const p = rPr(runProps(chain)); out += `<w:r>${p}<w:fldChar w:fldCharType="begin"/></w:r><w:r>${p}<w:instrText xml:space="preserve"> NUMPAGES </w:instrText></w:r><w:r>${p}<w:fldChar w:fldCharType="separate"/></w:r><w:r>${p}<w:t>1</w:t></w:r><w:r>${p}<w:fldChar w:fldCharType="end"/></w:r>`; continue; }
      if (t === 'INPUT' && c.type === 'checkbox') { out += textRun(c.checked ? '☒ ' : '☐ ', runProps(chain)); continue; }
      if (t === 'A' && c.getAttribute('href')) {
        const href = c.getAttribute('href');
        const inner = inlineXml(c, ctx, [...chain, c]).replace(/<w:rPr>/g, '<w:rPr><w:rStyle w:val="Hyperlink"/>').replace(/<w:r>(?!<w:rPr>)/g, '<w:r><w:rPr><w:rStyle w:val="Hyperlink"/></w:rPr>');
        out += href.startsWith('#') ? `<w:hyperlink w:anchor="${x(href.slice(1))}">${inner}</w:hyperlink>` : `<w:hyperlink r:id="${ctx.link(href)}" w:history="1">${inner}</w:hyperlink>`;
        continue;
      }
      if (c.classList.contains('cmt') && c.dataset.c) {
        const cid = ctx.commentId(c.dataset.c);
        out += cid != null ? `<w:commentRangeStart w:id="${cid}"/>${inlineXml(c, ctx, [...chain, c])}<w:commentRangeEnd w:id="${cid}"/><w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:commentReference w:id="${cid}"/></w:r>` : inlineXml(c, ctx, [...chain, c]);
        continue;
      }
      out += inlineXml(c, ctx, [...chain, c]);
    }
    return out;
  }
  function inlineImage(img, ctx) {
    const rid = ctx.image(img.src); if (!rid) return '';
    const w = Math.round((img.offsetWidth || parseFloat(img.style.width) || img.naturalWidth || 200) * PX_EMU);
    const h = Math.round((img.offsetHeight || (img.naturalHeight * (parseFloat(img.style.width) || img.naturalWidth) / (img.naturalWidth || 1)) || 150) * PX_EMU);
    const id = ctx.docPr++;
    const graphic = picXml(rid, id, w, h, 0);
    if (img.dataset.wrap === 'left' || img.dataset.wrap === 'right') {
      return `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="114300" distR="114300" simplePos="0" relativeHeight="${id + 2}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:align>${img.dataset.wrap}</wp:align></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="${w}" cy="${h}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapSquare wrapText="bothSides"/><wp:docPr id="${id}" name="Picture ${id}"/><wp:cNvGraphicFramePr/>${graphic}</wp:anchor></w:drawing></w:r>`;
    }
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${w}" cy="${h}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${id}" name="Picture ${id}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>${graphic}</wp:inline></w:drawing></w:r>`;
  }
  const picXml = (rid, id, w, h, rot, flips = '') => `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="Picture ${id}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm${rot ? ` rot="${Math.round(rot * 60000)}"` : ''}${flips}><a:off x="0" y="0"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;

  // ---------------------------------------------------------------- floating objects
  const SHAPE_PRST = { rect: 'rect', roundRect: 'roundRect', ellipse: 'ellipse', triangle: 'triangle', diamond: 'diamond', arrowShape: 'rightArrow', star: 'star5', heart: 'heart', callout: 'wedgeRoundRectCallout', line: 'line', arrow: 'straightConnector1' };
  function floatXml(f, ctx, page) {
    const P = GW.pageDims(); const step = P.H + 24;
    const left = parseFloat(f.style.left) || 0, top = (parseFloat(f.style.top) || 0) - page * step;
    const w = Math.round(f.offsetWidth * PX_EMU), h = Math.round(f.offsetHeight * PX_EMU);
    const id = ctx.docPr++; const rot = +(f.dataset.rot || 0);
    const behind = f.dataset.wrap === 'behind';
    const head = `<wp:anchor distT="0" distB="0" distL="114300" distR="114300" simplePos="0" relativeHeight="${behind ? 1 : 251659264 + id}" behindDoc="${behind ? 1 : 0}" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>${Math.round(left * PX_EMU)}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${Math.round(top * PX_EMU)}</wp:posOffset></wp:positionV><wp:extent cx="${w}" cy="${h}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${id}" name="${f.dataset.type === 'image' ? 'Picture' : f.dataset.type === 'textbox' ? 'Text Box' : 'Shape'} ${id}"/><wp:cNvGraphicFramePr/>`;
    const flips = `${f.dataset.fh === '1' ? ' flipH="1"' : ''}${f.dataset.fv === '1' ? ' flipV="1"' : ''}`;
    if (f.dataset.type === 'image') {
      const img = f.querySelector('img'); const rid = img && ctx.image(img.src); if (!rid) return '';
      return `<w:r><w:drawing>${head}${picXml(rid, id, w, h, rot, flips)}</wp:anchor></w:drawing></w:r>`;
    }
    const tb = f.querySelector('.tb');
    const body = tb && tb.textContent.trim() ? blocksXml(tb, ctx) : '';
    const prst = f.dataset.type === 'textbox' ? 'rect' : (SHAPE_PRST[f.dataset.shape] || 'rect');
    const fillHex = f.dataset.type === 'textbox' ? hex(f.style.background || f.style.backgroundColor) : (f.dataset.fill || '#156082').replace('#', '');
    const lineHex = f.dataset.type === 'textbox' ? (f.classList.contains('noborder') ? null : '000000') : (f.dataset.stroke || '#0F4761').replace('#', '');
    const isLine = prst === 'line' || prst === 'straightConnector1';
    const spPr = `<wps:spPr><a:xfrm${rot ? ` rot="${Math.round(rot * 60000)}"` : ''}${flips}><a:off x="0" y="0"/><a:ext cx="${w}" cy="${isLine ? 0 : h}"/></a:xfrm><a:prstGeom prst="${prst}"><a:avLst/></a:prstGeom>${isLine ? '<a:noFill/>' : fillHex ? `<a:solidFill><a:srgbClr val="${fillHex}"/></a:solidFill>` : '<a:noFill/>'}${lineHex ? `<a:ln w="${isLine ? 25400 : 12700}"><a:solidFill><a:srgbClr val="${lineHex}"/></a:solidFill>${prst === 'straightConnector1' ? '<a:tailEnd type="triangle"/>' : ''}</a:ln>` : '<a:ln><a:noFill/></a:ln>'}</wps:spPr>`;
    const txbx = body ? `<wps:txbx><w:txbxContent>${body}</w:txbxContent></wps:txbx>` : '';
    return `<w:r><w:drawing>${head}<a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp><wps:cNvSpPr${f.dataset.type === 'textbox' ? ' txBox="1"' : ''}/>${spPr}${txbx}<wps:bodyPr rot="0" vert="horz" wrap="square" lIns="91440" tIns="45720" rIns="91440" bIns="45720" anchor="${f.dataset.type === 'shape' ? 'ctr' : 't'}" anchorCtr="0"><a:noAutofit/></wps:bodyPr></wps:wsp></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
  }

  // ---------------------------------------------------------------- paragraphs & blocks
  function pPrXml(el, extra = {}) {
    let s = '';
    const key = extra.key || (el.dataset?.style || (/^H\d$/.test(el.tagName) ? el.tagName.toLowerCase() : 'normal'));
    const sid = extra.listStyle || STYLE_ID[key];
    if (sid) s += `<w:pStyle w:val="${sid}"/>`;
    if (extra.num) s += `<w:numPr><w:ilvl w:val="${extra.num.lvl}"/><w:numId w:val="${extra.num.id}"/></w:numPr>`;
    const st = el.style || {};
    const bdr = st.border || st.borderBottom || st.borderTop;
    if (bdr && bdr !== 'none' && !/none|0px/.test(bdr)) s += `<w:pBdr>${st.border || st.borderTop ? '<w:top w:val="single" w:sz="6" w:space="1" w:color="auto"/>' : ''}${st.border ? '<w:left w:val="single" w:sz="6" w:space="4" w:color="auto"/>' : ''}${st.border || st.borderBottom ? '<w:bottom w:val="single" w:sz="6" w:space="1" w:color="auto"/>' : ''}${st.border ? '<w:right w:val="single" w:sz="6" w:space="4" w:color="auto"/>' : ''}</w:pBdr>`;
    if (extra.hr) s += '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="auto"/></w:pBdr>';
    const bg = hex(st.backgroundColor); if (bg) s += `<w:shd w:val="clear" w:color="auto" w:fill="${bg}"/>`;
    if (extra.tabs) s += extra.tabs;
    const mt = el.dataset?.pb ? el.dataset.mt : st.marginTop;
    const sp = []; const b = toPt(mt), a = toPt(st.marginBottom); if (b != null) sp.push(`w:before="${Math.round(b * 20)}"`); if (a != null) sp.push(`w:after="${Math.round(a * 20)}"`);
    if (st.lineHeight) { const lh = st.lineHeight; if (/pt|px/.test(lh)) sp.push(`w:line="${Math.round(toPt(lh) * 20)}" w:lineRule="exact"`); else if (!isNaN(+lh)) sp.push(`w:line="${Math.round(+lh * 240)}" w:lineRule="auto"`); }
    if (sp.length) s += `<w:spacing ${sp.join(' ')}/>`;
    const ml = toPt(st.marginLeft), mr = toPt(st.marginRight), ti = toPt(st.textIndent);
    if (ml || mr || ti) s += `<w:ind${ml ? ` w:left="${Math.round(ml * 20)}"` : ''}${mr ? ` w:right="${Math.round(mr * 20)}"` : ''}${ti > 0 ? ` w:firstLine="${Math.round(ti * 20)}"` : ti < 0 ? ` w:hanging="${Math.round(-ti * 20)}"` : ''}/>`;
    const al = st.textAlign; if (al && al !== 'left' && al !== 'start') s += `<w:jc w:val="${{ center: 'center', right: 'right', end: 'right', justify: 'both' }[al] || 'left'}"/>`;
    if (extra.pbb) s += '';
    return s ? `<w:pPr>${s}</w:pPr>` : '';
  }
  function paraXml(el, ctx, extra = {}) {
    const runs = inlineXml(el, ctx, extra.chain || []);
    const anchors = (ctx.anchorsFor?.(el) || []).join('');
    const bm = el.id && /^H\d$/.test(el.tagName) ? `<w:bookmarkStart w:id="${ctx.bm = (ctx.bm || 0) + 1}" w:name="${x(el.id)}"/><w:bookmarkEnd w:id="${ctx.bm}"/>` : '';
    return `<w:p>${pPrXml(el, extra)}${bm}${anchors}${runs}</w:p>`;
  }
  function listXml(list, ctx, lvl = 0) {
    let out = '';
    const type = list.classList.contains('checklist') ? 'check' : (list.style.listStyleType || (list.tagName === 'OL' ? 'decimal' : 'disc'));
    const id = NUM_IDS[type] || (list.tagName === 'OL' ? 2 : 1);
    if (list.tagName === 'OL') ctx.olCount = (ctx.olCount || 0) + 1;
    const numId = list.tagName === 'OL' && lvl === 0 ? ctx.newOl(id) : id;
    for (const li of list.children) {
      if (li.tagName !== 'LI') { if (/^(UL|OL)$/.test(li.tagName)) out += listXml(li, ctx, lvl + 1); continue; }
      const nested = [...li.children].filter((c) => /^(UL|OL)$/.test(c.tagName));
      const clone = li.cloneNode(true); clone.querySelectorAll(':scope > ul, :scope > ol').forEach((n) => n.remove());
      const ps = [...clone.children].filter((c) => /^(P|H\d)$/.test(c.tagName));
      if (ps.length) ps.forEach((p, i) => { out += paraXml(p, ctx, i === 0 ? { num: { id: numId, lvl }, listStyle: 'ListParagraph' } : { listStyle: 'ListParagraph' }); });
      else out += paraXml(clone, ctx, { num: { id: numId, lvl }, listStyle: 'ListParagraph', key: li.dataset.style || 'normal' });
      nested.forEach((n) => { out += listXml(n, ctx, lvl + 1); });
    }
    return out;
  }
  function tableXml(t, ctx) {
    const rows = [...t.rows]; if (!rows.length) return '';
    // grid: column widths from the first row with the most cells
    const colCount = Math.max(...rows.map((r) => [...r.cells].reduce((a, c) => a + (c.colSpan || 1), 0)));
    const totalW = t.offsetWidth || 600;
    const firstFull = rows.find((r) => r.cells.length === colCount);
    const widths = firstFull ? [...firstFull.cells].map((c) => c.offsetWidth || totalW / colCount) : Array(colCount).fill(totalW / colCount);
    const grid = widths.map((w) => `<w:gridCol w:w="${Math.round(w * PX_TW)}"/>`).join('');
    const grid2 = rows.map(() => []);
    let out = `<w:tbl><w:tblPr><w:tblStyle w:val="${t.classList.contains('tstyle-plain') ? 'TableNormal' : 'TableGrid'}"/><w:tblW w:w="${Math.round(totalW * PX_TW)}" w:type="dxa"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>${grid}</w:tblGrid>`;
    rows.forEach((r, ri) => {
      out += '<w:tr>';
      let ci = 0; const cells = [...r.cells]; let k = 0;
      while (ci < colCount) {
        if (grid2[ri][ci]) { const g = grid2[ri][ci]; out += `<w:tc><w:tcPr><w:tcW w:w="${Math.round(widths[ci] * PX_TW)}" w:type="dxa"/>${g.span > 1 ? `<w:gridSpan w:val="${g.span}"/>` : ''}<w:vMerge/></w:tcPr><w:p/></w:tc>`; ci += g.span; continue; }
        const c = cells[k++]; if (!c) break;
        const span = c.colSpan || 1, rs = c.rowSpan || 1;
        for (let q = 1; q < rs; q++) if (grid2[ri + q]) grid2[ri + q][ci] = { span };
        const w = widths.slice(ci, ci + span).reduce((a, b) => a + b, 0);
        const bg = hex(c.style.background || c.style.backgroundColor);
        const header = !t.classList.contains('no-header') && ri === 0 && /tstyle-(blue|dark|accent)/.test(t.className);
        const fill = bg || (header ? { 'tstyle-blue': '156082', 'tstyle-dark': '262626', 'tstyle-accent': 'E97132' }[t.className.match(/tstyle-\S+/)?.[0]] : null);
        const va = { middle: 'center', bottom: 'bottom' }[c.style.verticalAlign];
        let inner = '';
        const blocks = [...c.children].filter((n) => n.nodeType === 1);
        if (blocks.length && blocks.every((n) => /^(P|H\d|UL|OL|TABLE)$/.test(n.tagName))) inner = blocksXml(c, ctx, header ? [{ tagName: 'B', style: { color: '#FFFFFF' } }] : []);
        else inner = paraXml(c, ctx, { chain: header ? [{ tagName: 'B', style: { color: '#FFFFFF' } }] : [] });
        out += `<w:tc><w:tcPr><w:tcW w:w="${Math.round(w * PX_TW)}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${rs > 1 ? '<w:vMerge w:val="restart"/>' : ''}${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ''}${va ? `<w:vAlign w:val="${va}"/>` : ''}</w:tcPr>${inner || '<w:p/>'}</w:tc>`;
        ci += span;
      }
      out += '</w:tr>';
    });
    return `${out}</w:tbl><w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p>`;
  }
  function blocksXml(root, ctx, chain = []) {
    let out = '';
    for (const b of root.children) {
      const t = b.tagName;
      if (/^(P|H\d)$/.test(t)) out += paraXml(b, ctx, { chain });
      else if (t === 'UL' || t === 'OL') out += listXml(b, ctx);
      else if (t === 'TABLE') out += tableXml(b, ctx);
      else if (t === 'HR') out += paraXml(document.createElement('p'), ctx, { hr: true });
      else if (b.classList.contains('pagebreak')) out += `<w:p>${ctx.anchorsFor?.(b)?.join('') || ''}<w:r><w:br w:type="page"/></w:r></w:p>`;
      else if (b.classList.contains('toc')) {
        const P = GW.pageDims(); const right = Math.round((P.W - P.mL - P.mR) * PX_TW);
        out += `<w:p><w:pPr><w:pStyle w:val="TOCHeading"/></w:pPr><w:r><w:t>Contents</w:t></w:r></w:p>`;
        b.querySelectorAll('.toc-e[data-h]').forEach((e) => { const lvl = +(e.className.match(/l(\d)/)?.[1] || 1); out += `<w:p><w:pPr><w:pStyle w:val="TOC${lvl}"/><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="${right}"/></w:tabs></w:pPr><w:hyperlink w:anchor="${x(e.dataset.h)}"><w:r><w:t xml:space="preserve">${x(e.querySelector('.tt').textContent)}</w:t></w:r><w:r><w:tab/></w:r><w:r><w:t>${x(e.querySelector('.pn').textContent)}</w:t></w:r></w:hyperlink></w:p>`; });
      } else if (t === 'DIV' || t === 'SECTION' || t === 'BLOCKQUOTE') out += b.querySelector('p,h1,h2,h3,ul,ol,table') ? blocksXml(b, ctx, chain) : paraXml(b, ctx, { chain });
      else if (t === 'IMG') { const p = document.createElement('p'); p.appendChild(b.cloneNode()); out += paraXml(p, ctx); }
    }
    return out;
  }

  // ---------------------------------------------------------------- package
  function stylesXml() {
    const S = GW.STYLE_DEFS(); const d = GW.doc;
    const rp = (s, extra = '') => `<w:rPr><w:rFonts w:ascii="${x(s.font)}" w:hAnsi="${x(s.font)}" w:cs="${x(s.font)}"/>${s.italic ? '<w:i/>' : ''}${s.color ? `<w:color w:val="${s.color.replace('#', '')}"/>` : ''}${s.spacing ? `<w:spacing w:val="${Math.round(s.spacing * 20)}"/>` : ''}<w:sz w:val="${Math.round(s.size * 2)}"/><w:szCs w:val="${Math.round(s.size * 2)}"/>${extra}</w:rPr>`;
    const pp = (s, extra = '') => `<w:pPr>${extra}<w:spacing w:before="${Math.round((s.before || 0) * 20)}" w:after="${Math.round((s.after ?? 8) * 20)}" w:line="${Math.round((s.line || 1.15) * 240)}" w:lineRule="auto"/>${s.align ? `<w:jc w:val="${s.align}"/>` : ''}</w:pPr>`;
    const para = (id, name, s, opts = {}) => `<w:style w:type="paragraph"${id === 'Normal' ? ' w:default="1"' : ''} w:styleId="${id}"><w:name w:val="${name}"/>${id !== 'Normal' ? '<w:basedOn w:val="Normal"/>' : ''}<w:next w:val="${opts.next || 'Normal'}"/><w:uiPriority w:val="${opts.pri || 9}"/><w:qFormat/>${pp(s, opts.pPr || '')}${rp(s, opts.rPr || '')}</w:style>`;
    return `${HDR}<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${x(S.normal.font)}" w:eastAsia="${x(S.normal.font)}" w:hAnsi="${x(S.normal.font)}" w:cs="${x(S.normal.font)}"/><w:kern w:val="2"/><w:sz w:val="${Math.round(S.normal.size * 2)}"/><w:szCs w:val="${Math.round(S.normal.size * 2)}"/><w:lang w:val="en-US" w:eastAsia="en-US" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="${Math.round(S.normal.after * 20)}" w:line="${Math.round(S.normal.line * 240)}" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
${para('Normal', 'Normal', S.normal, { pri: 0 })}
${para('Heading1', 'heading 1', S.h1, { pPr: '<w:keepNext/><w:keepLines/><w:outlineLvl w:val="0"/>' })}
${para('Heading2', 'heading 2', S.h2, { pPr: '<w:keepNext/><w:keepLines/><w:outlineLvl w:val="1"/>' })}
${para('Heading3', 'heading 3', S.h3, { pPr: '<w:keepNext/><w:keepLines/><w:outlineLvl w:val="2"/>' })}
${para('Heading4', 'heading 4', S.h4, { pPr: '<w:keepNext/><w:keepLines/><w:outlineLvl w:val="3"/>' })}
${para('Title', 'Title', S.title, { pri: 10, rPr: '<w:kern w:val="28"/>' })}
${para('Subtitle', 'Subtitle', S.subtitle, { pri: 11 })}
${para('Quote', 'Quote', S.quote, { pri: 29 })}
${para('IntenseQuote', 'Intense Quote', S.intense, { pri: 30, pPr: `<w:pBdr><w:top w:val="single" w:sz="4" w:space="10" w:color="${d.theme.accent.replace('#', '')}"/><w:bottom w:val="single" w:sz="4" w:space="10" w:color="${d.theme.accent.replace('#', '')}"/></w:pBdr><w:ind w:left="864" w:right="864"/>` })}
${para('NoSpacing', 'No Spacing', S.nospacing, { pri: 1 })}
${para('Code', 'Code', S.code, { pri: 40, pPr: '<w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/>' })}
${para('ListParagraph', 'List Paragraph', { ...S.normal, after: 2 }, { pri: 34, pPr: '<w:ind w:left="720"/><w:contextualSpacing/>' })}
${para('TOCHeading', 'TOC Heading', S.h1, { pri: 39 })}
${para('TOC1', 'toc 1', { ...S.normal, after: 5 }, { pri: 39 })}${para('TOC2', 'toc 2', { ...S.normal, after: 5 }, { pri: 39, pPr: '<w:ind w:left="240"/>' })}${para('TOC3', 'toc 3', { ...S.normal, after: 5 }, { pri: 39, pPr: '<w:ind w:left="480"/>' })}
<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/><w:unhideWhenUsed/></w:style>
<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:basedOn w:val="DefaultParagraphFont"/><w:uiPriority w:val="99"/><w:unhideWhenUsed/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style>
<w:style w:type="character" w:styleId="CommentReference"><w:name w:val="annotation reference"/><w:basedOn w:val="DefaultParagraphFont"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/><w:rPr><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="CommentText"><w:name w:val="annotation text"/><w:basedOn w:val="Normal"/><w:uiPriority w:val="99"/><w:unhideWhenUsed/><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:uiPriority w:val="39"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr></w:style>
<w:style w:type="numbering" w:default="1" w:styleId="NoList"><w:name w:val="No List"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/></w:style></w:styles>`;
  }
  function numberingXml(extraOl) {
    const bulletLvls = ['•', 'o', '▪', '•', 'o', '▪', '•', 'o', '▪'];
    const fonts = ['Symbol', 'Courier New', 'Wingdings', 'Symbol', 'Courier New', 'Wingdings', 'Symbol', 'Courier New', 'Wingdings'];
    const chars = ['', 'o', '', '', 'o', '', '', 'o', ''];
    const lvl = (i, fmt, text, font) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${x(text)}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 + i * 720}" w:hanging="360"/></w:pPr>${font ? `<w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:hint="default"/></w:rPr>` : ''}</w:lvl>`;
    const ordered = (fmt0) => { const fmts = [fmt0, 'lowerLetter', 'lowerRoman', 'decimal', 'lowerLetter', 'lowerRoman', 'decimal', 'lowerLetter', 'lowerRoman']; return fmts.map((f, i) => lvl(i, f, `%${i + 1}${i % 3 === 2 ? '.' : '.'}`)).join(''); };
    const abs = [
      `<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${bulletLvls.map((b, i) => lvl(i, 'bullet', chars[i] || b, fonts[i])).join('')}</w:abstractNum>`,
      `<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${ordered('decimal')}</w:abstractNum>`,
      `<w:abstractNum w:abstractNumId="2"><w:multiLevelType w:val="hybridMultilevel"/>${ordered('lowerLetter')}</w:abstractNum>`,
      `<w:abstractNum w:abstractNumId="3"><w:multiLevelType w:val="hybridMultilevel"/>${ordered('upperLetter')}</w:abstractNum>`,
      `<w:abstractNum w:abstractNumId="4"><w:multiLevelType w:val="hybridMultilevel"/>${ordered('lowerRoman')}</w:abstractNum>`,
      `<w:abstractNum w:abstractNumId="5"><w:multiLevelType w:val="hybridMultilevel"/>${ordered('upperRoman')}</w:abstractNum>`,
      `<w:abstractNum w:abstractNumId="6"><w:multiLevelType w:val="hybridMultilevel"/>${Array.from({ length: 9 }, (_, i) => lvl(i, 'bullet', '☐', 'Segoe UI Symbol')).join('')}</w:abstractNum>`,
    ];
    const nums = [[1, 0], [2, 1], [3, 2], [4, 3], [5, 4], [6, 5], [7, 6]].map(([n, a]) => `<w:num w:numId="${n}"><w:abstractNumId w:val="${a}"/></w:num>`);
    extraOl.forEach(([n, base]) => nums.push(`<w:num w:numId="${n}"><w:abstractNumId w:val="${base - 1}"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`));
    return `${HDR}<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${abs.join('')}${nums.join('')}</w:numbering>`;
  }

  async function rasterize(url) {
    const img = new Image(); img.src = url; await new Promise((r, j) => { img.onload = r; img.onerror = j; });
    const cv = document.createElement('canvas'); cv.width = img.naturalWidth || 400; cv.height = img.naturalHeight || 300; cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return GW.dataUrlToBytes(cv.toDataURL('image/png'));
  }

  GW.exportDocx = async function () {
    const zip = new JSZip();
    const ctx = new Ctx(zip);
    const docEl = $('#doc'); const floatsEl = $('#floats');
    // rasterize svg / webp pictures (Word needs PNG/JPEG)
    ctx.rasterized = new Map();
    for (const img of [...$$('img', docEl), ...$$('img', floatsEl)]) if (/^data:image\/(svg|webp)/.test(img.src) && !ctx.rasterized.has(img.src)) { try { ctx.rasterized.set(img.src, await rasterize(img.src)); } catch { /* skip */ } }
    // comments
    const cmtMap = new Map(); GW.doc.comments.forEach((c, i) => cmtMap.set(c.id, i));
    ctx.commentId = (id) => (cmtMap.has(id) ? cmtMap.get(id) : null);
    // ordered lists restart numbering: allocate a numId per top-level list
    const extraOl = []; let nextNum = 20;
    ctx.newOl = (base) => { const n = nextNum++; extraOl.push([n, base]); return n; };
    // anchor floating objects to the first paragraph of their page
    const P = GW.pageDims(); const step = P.H + 24; const blocks = [...docEl.children];
    const byBlock = new Map();
    [...floatsEl.children].forEach((f) => {
      const page = Math.max(0, Math.floor(((parseFloat(f.style.top) || 0) + 1) / step));
      const target = blocks.find((b) => b.matches('p,h1,h2,h3,h4,.pagebreak') && Math.floor((b.offsetTop + P.mT) / step) === page && !b.closest('table')) || blocks.filter((b) => b.matches('p,h1,h2,h3,h4')).pop() || blocks[0];
      if (!byBlock.has(target)) byBlock.set(target, []);
      byBlock.get(target).push({ f, page });
    });
    ctx.anchorsFor = (el) => (byBlock.get(el) || []).map(({ f, page }) => floatXml(f, ctx, page)).filter(Boolean);
    const body = blocksXml(docEl, ctx);
    // anchors that ended up on blocks not exported as paragraphs (lists/tables)
    let orphan = '';
    byBlock.forEach((list, el) => { if (!/^(P|H\d)$/.test(el.tagName) && !el.classList.contains('pagebreak')) orphan += `<w:p>${list.map(({ f, page }) => floatXml(f, ctx, page)).join('')}</w:p>`; });
    // header / footer
    const hf = {};
    for (const key of ['header', 'footer']) {
      if (!GW.doc[key]) continue;
      const tmp = document.createElement('div'); tmp.innerHTML = GW.doc[key];
      if (![...tmp.children].some((c) => /^(P|H\d|UL|OL|TABLE)$/.test(c.tagName))) { const p = document.createElement('p'); p.innerHTML = tmp.innerHTML; tmp.innerHTML = ''; tmp.appendChild(p); }
      const sub = new Ctx(zip); sub.media = ctx.media + 100; sub.docPr = 900; sub.commentId = () => null; sub.newOl = ctx.newOl; sub.rasterized = ctx.rasterized;
      const xml = `${HDR}<w:${key === 'header' ? 'hdr' : 'ftr'} ${W_NS}>${blocksXml(tmp, sub)}</w:${key === 'header' ? 'hdr' : 'ftr'}>`;
      zip.file(`word/${key}1.xml`, xml);
      zip.file(`word/_rels/${key}1.xml.rels`, `${HDR}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sub.rels.map((r) => `<Relationship Id="${r.id}" Type="${r.type}" Target="${x(r.target)}"${r.ext ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`);
      ctx.media = sub.media;
      hf[key] = ctx.rel(`${REL}/${key}`, `${key}1.xml`);
    }
    const twip = (cm) => Math.round(cm / 2.54 * 1440);
    const pg = GW.doc.page; let [wc, hc] = GW.PAGE_SIZES[pg.size] || GW.PAGE_SIZES.A4; if (pg.orient === 'landscape') [wc, hc] = [hc, wc];
    const [mt, mr, mb, ml] = pg.margins;
    const sect = `<w:sectPr>${hf.header ? `<w:headerReference w:type="default" r:id="${hf.header}"/>` : ''}${hf.footer ? `<w:footerReference w:type="default" r:id="${hf.footer}"/>` : ''}<w:pgSz w:w="${twip(wc)}" w:h="${twip(hc)}"${pg.orient === 'landscape' ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${twip(mt)}" w:right="${twip(mr)}" w:bottom="${twip(mb)}" w:left="${twip(ml)}" w:header="${twip(pg.headerDist)}" w:footer="${twip(pg.footerDist)}" w:gutter="0"/>${pg.cols > 1 ? `<w:cols w:num="${pg.cols}" w:space="708"/>` : '<w:cols w:space="708"/>'}${GW.doc.pageBorder ? '<w:pgBorders w:offsetFrom="page"><w:top w:val="single" w:sz="12" w:space="24" w:color="auto"/><w:left w:val="single" w:sz="12" w:space="24" w:color="auto"/><w:bottom w:val="single" w:sz="12" w:space="24" w:color="auto"/><w:right w:val="single" w:sz="12" w:space="24" w:color="auto"/></w:pgBorders>' : ''}<w:docGrid w:linePitch="360"/></w:sectPr>`;
    const bg = GW.doc.pageColor ? `<w:background w:color="${GW.doc.pageColor.replace('#', '')}"/>` : '';
    zip.file('word/document.xml', `${HDR}<w:document ${W_NS}>${bg}<w:body>${body}${orphan}${sect}</w:body></w:document>`);
    // comments part
    if (GW.doc.comments.length) {
      zip.file('word/comments.xml', `${HDR}<w:comments ${W_NS}>${GW.doc.comments.map((c, i) => `<w:comment w:id="${i}" w:author="${x(c.author || 'Author')}" w:date="${new Date(c.time || Date.now()).toISOString().replace(/\.\d+Z$/, 'Z')}" w:initials="${x((c.author || 'A')[0])}">${String(c.text || '').split('\n').map((l, j) => `<w:p><w:pPr><w:pStyle w:val="CommentText"/></w:pPr>${j === 0 ? '<w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:annotationRef/></w:r>' : ''}<w:r><w:t xml:space="preserve">${x(l)}</w:t></w:r></w:p>`).join('')}</w:comment>`).join('')}</w:comments>`);
      ctx.rel(`${REL}/comments`, 'comments.xml');
    }
    zip.file('word/styles.xml', stylesXml());
    zip.file('word/numbering.xml', numberingXml(extraOl));
    zip.file('word/settings.xml', `${HDR}<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${GW.doc.pageColor ? '<w:displayBackgroundShape/>' : ''}<w:defaultTabStop w:val="708"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`);
    const relsXml = [
      `<Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/>`, `<Relationship Id="rId2" Type="${REL}/numbering" Target="numbering.xml"/>`, `<Relationship Id="rId3" Type="${REL}/settings" Target="settings.xml"/>`,
      ...ctx.rels.map((r) => `<Relationship Id="${r.id}" Type="${r.type}" Target="${x(r.target)}"${r.ext ? ' TargetMode="External"' : ''}/>`),
    ];
    zip.file('word/_rels/document.xml.rels', `${HDR}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relsXml.join('')}</Relationships>`);
    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    zip.file('docProps/core.xml', `${HDR}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(GW.doc.props.title)}</dc:title><dc:creator>${x(GW.doc.props.author)}</dc:creator><cp:lastModifiedBy>geeWrite</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
    zip.file('docProps/app.xml', `${HDR}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>geeWrite</Application><Pages>${GW.editor.pageCount || 1}</Pages></Properties>`);
    zip.file('_rels/.rels', `${HDR}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${REL}/extended-properties" Target="docProps/app.xml"/></Relationships>`);
    const over = [['/word/document.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml'], ['/word/styles.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml'], ['/word/numbering.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml'], ['/word/settings.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml'], ['/docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml'], ['/docProps/app.xml', 'application/vnd.openxmlformats-officedocument.extended-properties+xml']];
    if (hf.header) over.push(['/word/header1.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml']);
    if (hf.footer) over.push(['/word/footer1.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml']);
    if (GW.doc.comments.length) over.push(['/word/comments.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml']);
    zip.file('[Content_Types].xml', `${HDR}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/><Default Extension="bmp" ContentType="image/bmp"/>${over.map(([p, t]) => `<Override PartName="${p}" ContentType="${t}"/>`).join('')}</Types>`);
    return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  };
})(window.GW);
