'use strict';
/* geeWrite — File / start screen */
(function (GW) {
  const { $, esc, ic } = GW;
  const relDate = (t) => {
    const d = new Date(t), now = new Date(); const diff = (now - d) / 1000;
    if (diff < 60) return 'Just now'; if (diff < 3600) return `${Math.floor(diff / 60)}m ago`; if (diff < 86400 && d.getDate() === now.getDate()) return `${Math.floor(diff / 3600)}h ago`;
    const y = new Date(now); y.setDate(now.getDate() - 1); if (d.toDateString() === y.toDateString()) return `Yesterday at ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`;
    if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
    return d.toLocaleDateString();
  };
  function tplPreview(t) {
    const box = document.createElement('div'); box.className = 'tpl-page';
    const inner = document.createElement('div'); inner.className = 'tpl-inner docflow'; inner.innerHTML = t.html();
    box.appendChild(inner); return box;
  }
  GW.showBackstage = async (page = 'home', start = false) => {
    const bs = $('#backstage');
    clearTimeout(GW._bsT); bs.classList.remove('leaving', 'hidden'); bs.classList.toggle('start', start);
    const nav = start ? [['back', 'arrow_back', ''], ['home', 'home', 'Home'], ['new', 'add_circle', 'New'], ['open', 'folder_open', 'Open']]
      : [['back', 'arrow_back', ''], ['home', 'home', 'Home'], ['new', 'add_circle', 'New'], ['open', 'folder_open', 'Open'], '-', ['info', 'info', 'Info'], ['save', 'save', 'Save'], ['saveas', 'save_as', 'Save As'], ['print', 'print', 'Print'], ['export', 'ios_share', 'Export'], ['close', 'close', 'Close']];
    bs.innerHTML = `<aside class="bs-nav">${nav.map((n) => (n === '-' ? '<div class="bs-sep"></div>' : `<button class="bs-i${n[0] === page ? ' on' : ''}${n[0] === 'back' ? ' back' : ''}" data-p="${n[0]}" title="${n[2] || 'Back'}">${ic(n[1])}<span>${n[2]}</span></button>`)).join('')}<span class="grow"></span><button class="bs-i${page === 'account' ? ' on' : ''}" data-p="account">${ic('person')}<span>Account</span></button><button class="bs-i${page === 'options' ? ' on' : ''}" data-p="options">${ic('tune')}<span>Options</span></button></aside><main class="bs-main"></main>`;
    bs.querySelectorAll('.bs-i').forEach((b) => b.onclick = () => go(b.dataset.p, start));
    await render(page, start);
  };
  GW.hideBackstage = () => { const bs = $('#backstage'); if (bs.classList.contains('hidden') || bs.classList.contains('leaving')) return; bs.classList.add('leaving'); GW._bsT = setTimeout(() => { bs.classList.add('hidden'); bs.classList.remove('leaving'); GW.editor.placeCaretStart(); }, 190); };
  async function go(p, start) {
    if (p === 'back') { GW.hideBackstage(); return; }
    if (p === 'save') { GW.hideBackstage(); await GW.cmd.save(); return; }
    if (p === 'saveas') { GW.hideBackstage(); await GW.cmd.save(true); return; }
    if (p === 'open' && start) { await GW.cmd.open(); return; }
    if (p === 'close') { if (GW.dirty && !(await GW.saveGuard())) return; GW.loadDocument({ html: '<p><br></p>' }); GW.showBackstage('home', true); return; }
    GW.showBackstage(p, start);
  }
  async function render(page, start) {
    const m = $('#backstage .bs-main');
    if (page === 'home' || page === 'new') {
      const recent = window.host?.recent ? await window.host.recent() : [];
      const tpls = page === 'new' ? GW.TEMPLATES : GW.TEMPLATES.slice(0, 7);
      m.innerHTML = `${page === 'home' ? '' : '<h1>New</h1>'}<div class="bs-sec"><h2>${ic('expand_more')} New</h2><a class="more" data-x="more">More templates ${ic('arrow_forward')}</a></div>
        <div class="tpl-row">${tpls.map((t, i) => `<div class="tpl${i === 0 ? ' blank' : ''}" data-t="${t.id}"><div class="tpl-img"></div><span>${esc(t.name)}</span></div>`).join('')}</div>
        ${page === 'home' ? `<div class="bs-filter"><button class="pill on">Recent</button><button class="pill" disabled>Favorites</button><button class="pill" disabled>Shared with Me</button><span class="grow"></span><div class="bs-search">${ic('search')}<input id="bsSearch" placeholder="Search for a file"></div></div>
        <div class="rec-head"><span>Name</span><span>Date modified</span></div>
        <div class="rec-list">${recent.length ? recent.map((r, i) => `<div class="rec" data-i="${i}" title="${esc(r.path)}"><span class="ficon">${ic('description')}</span><div class="rn"><b>${esc(r.name)}</b><small>${esc(r.dir)}</small></div><span class="rd">${relDate(r.time)}</span><button class="rx" title="Remove from list">${ic('close')}</button></div>`).join('') : '<p class="muted pad">Documents you open or save will show up here.</p>'}</div>
        <a class="more" data-x="open" style="float:right;margin-top:10px">More documents ${ic('arrow_forward')}</a>` : ''}`;
      m.querySelectorAll('.tpl').forEach((el) => { const t = GW.TEMPLATES.find((x) => x.id === el.dataset.t); el.querySelector('.tpl-img').appendChild(tplPreview(t)); el.onclick = () => GW.cmd.newDoc(t.id); });
      m.querySelector('[data-x="more"]').onclick = () => GW.showBackstage('new', start);
      m.querySelector('[data-x="open"]')?.addEventListener('click', () => GW.cmd.open());
      m.querySelectorAll('.rec').forEach((r) => { const it = recent[+r.dataset.i]; r.onclick = (e) => { if (e.target.closest('.rx')) { window.host.removeRecent(it.path).then(() => render(page, start)); return; } GW.cmd.openRecent(it.path); }; });
      m.querySelector('#bsSearch')?.addEventListener('input', (e) => { const q = e.target.value.toLowerCase(); m.querySelectorAll('.rec').forEach((r) => { r.style.display = r.textContent.toLowerCase().includes(q) ? '' : 'none'; }); });
    } else if (page === 'open') {
      const recent = window.host?.recent ? await window.host.recent() : [];
      m.innerHTML = `<h1>Open</h1><div class="open-grid"><div class="open-src"><button class="src on">${ic('schedule')} Recent</button><button class="src" id="browse">${ic('folder_open')} Browse</button></div><div class="rec-list">${recent.map((r, i) => `<div class="rec" data-i="${i}"><span class="ficon">${ic('description')}</span><div class="rn"><b>${esc(r.name)}</b><small>${esc(r.dir)}</small></div><span class="rd">${relDate(r.time)}</span></div>`).join('') || '<p class="muted pad">No recent documents.</p>'}</div></div>`;
      m.querySelector('#browse').onclick = () => GW.cmd.open();
      m.querySelectorAll('.rec').forEach((r) => r.onclick = () => GW.cmd.openRecent(recent[+r.dataset.i].path));
    } else if (page === 'info') {
      const text = $('#doc').innerText;
      m.innerHTML = `<h1>Info</h1><div class="info-grid"><div><h3>${esc(GW.file.name)}</h3><p class="muted">${esc(GW.file.path || 'Not saved yet')}</p>
        <div class="info-card">${ic('lock')}<div><b>Protect Document</b><p class="muted">Switch to Viewing to stop accidental changes.</p><button class="btn sm" id="prot">${GW.readOnly ? 'Allow editing' : 'Make read-only'}</button></div></div>
        <div class="info-card">${ic('fact_check')}<div><b>Inspect Document</b><p class="muted">This document contains: ${GW.doc.comments.length ? 'comments, ' : ''}document properties${GW.doc.header || GW.doc.footer ? ', headers and footers' : ''}.</p><button class="btn sm" id="a11y">Check Accessibility</button></div></div></div>
        <div class="props"><h3>Properties</h3><table><tr><td>Pages</td><td>${GW.editor.pageCount}</td></tr><tr><td>Words</td><td>${text.split(/\s+/).filter(Boolean).length}</td></tr><tr><td>Title</td><td><input id="pT" value="${esc(GW.doc.props.title)}" placeholder="Add a title"></td></tr><tr><td>Author</td><td><input id="pA" value="${esc(GW.doc.props.author)}" placeholder="Add an author"></td></tr></table></div></div>`;
      m.querySelector('#prot').onclick = () => { GW.cmd.mode(GW.readOnly ? 'edit' : 'view'); render(page); };
      m.querySelector('#a11y').onclick = () => { GW.hideBackstage(); GW.panes.open('a11y'); };
      m.querySelector('#pT').onchange = (e) => { GW.doc.props.title = e.target.value; GW.setDirty(true); };
      m.querySelector('#pA').onchange = (e) => { GW.doc.props.author = e.target.value; GW.setDirty(true); };
    } else if (page === 'print') {
      m.innerHTML = `<h1>Print</h1><div class="print-opts"><button class="btn primary big" id="doPrint">${ic('print')} Print</button><p class="muted">${GW.editor.pageCount} page${GW.editor.pageCount > 1 ? 's' : ''} · ${GW.doc.page.size} · ${GW.doc.page.orient}</p></div>`;
      m.querySelector('#doPrint').onclick = () => { GW.hideBackstage(); GW.cmd.print(); };
    } else if (page === 'export') {
      m.innerHTML = `<h1>Export</h1><div class="exp-list">${[['pdf', 'picture_as_pdf', 'Create PDF Document', 'Preserves layout, formatting, fonts, and images.'], ['docx', 'description', 'Word Document (.docx)', 'Save a copy that opens in Word and other apps.'], ['html', 'html', 'Web Page (.html)', 'Share your document as a web page.'], ['md', 'markdown', 'Markdown (.md)', 'Plain text with simple formatting.'], ['txt', 'notes', 'Plain Text (.txt)', 'Text only, no formatting.']].map(([k, i, t, d]) => `<div class="exp" data-x="${k}">${ic(i)}<div><b>${t}</b><p class="muted">${d}</p></div></div>`).join('')}</div>`;
      m.querySelectorAll('.exp').forEach((e) => e.onclick = () => { GW.hideBackstage(); const k = e.dataset.x; if (k === 'pdf') GW.cmd.exportPdf(); else if (k === 'docx') GW.cmd.saveAs(); else GW.cmd.exportText(k); });
    } else if (page === 'account') {
      const name = localStorage.getItem('gw-author') || '';
      m.innerHTML = `<h1>Account</h1><div class="acct-grid"><div><h3>User Information</h3><div class="user-row"><span class="avatar big">${ic('person')}</span><div><input id="acName" value="${esc(name)}" placeholder="Your name"><p class="muted">Used for comments and document properties.</p></div></div>
        <h3>Office Background</h3><select id="acBg">${['None', 'Stars', 'Circles', 'Waves', 'Geometry'].map((b) => `<option ${(localStorage.getItem('gw-bg') || 'Stars') === b ? 'selected' : ''}>${b}</option>`).join('')}</select>
        <h3>Office Theme</h3><select id="acTheme">${['Colorful', 'White', 'Dark Gray', 'Black', 'Use system setting'].map((b) => `<option ${(localStorage.getItem('gw-theme') || 'Colorful') === b ? 'selected' : ''}>${b}</option>`).join('')}</select></div>
        <div><h3>Product Information</h3><div class="prod"><img src="logo.png" width="48"><div><b style="font-size:22px">geeWrite</b><p class="muted">Part of the gee suite — geeMail, geePresent and geeWrite.</p></div></div><div class="info-card">${ic('info')}<div><b>About geeWrite</b><p class="muted">Version 1.0 · Opens and saves .docx, .txt, .md and .html files.</p></div></div></div></div>`;
      m.querySelector('#acName').onchange = (e) => { localStorage.setItem('gw-author', e.target.value); GW.doc.props.author = e.target.value; };
      m.querySelector('#acBg').onchange = (e) => { localStorage.setItem('gw-bg', e.target.value); GW.applyChrome(); };
      m.querySelector('#acTheme').onchange = (e) => { localStorage.setItem('gw-theme', e.target.value); GW.applyChrome(); };
    } else if (page === 'options') {
      m.innerHTML = `<h1>Options</h1><label class="chk"><input type="checkbox" id="oAuto" ${GW.autosave ? 'checked' : ''}> AutoSave documents that have been saved before</label><label class="chk"><input type="checkbox" id="oMini" ${localStorage.getItem('gw-mini') !== 'off' ? 'checked' : ''}> Show the formatting bar when selecting text</label><label class="chk"><input type="checkbox" id="oSpell" checked> Check spelling as you type</label>`;
      m.querySelector('#oAuto').onchange = (e) => GW.setAutosave(e.target.checked);
      m.querySelector('#oMini').onchange = (e) => { localStorage.setItem('gw-mini', e.target.checked ? 'on' : 'off'); document.body.classList.toggle('no-mini', !e.target.checked); };
      m.querySelector('#oSpell').onchange = (e) => { $('#doc').spellcheck = e.target.checked; };
    }
  }
  // title bar background + UI theme
  const BG = {
    Stars: '<path d="M30 8l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z"/><path d="M120 18l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" opacity=".7"/><path d="M200 4l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" opacity=".8"/><path d="M280 22l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" opacity=".6"/>',
    Circles: '<circle cx="30" cy="20" r="18"/><circle cx="110" cy="40" r="26" opacity=".7"/><circle cx="200" cy="10" r="22" opacity=".8"/><circle cx="270" cy="34" r="14" opacity=".6"/>',
    Waves: '<path d="M0 30 Q40 10 80 30 T160 30 T240 30 T320 30" fill="none" stroke-width="6"/><path d="M0 44 Q40 24 80 44 T160 44 T240 44 T320 44" fill="none" stroke-width="4" opacity=".6"/>',
    Geometry: '<polygon points="20,40 40,5 60,40"/><rect x="100" y="8" width="30" height="30" transform="rotate(20 115 23)" opacity=".7"/><polygon points="190,10 220,10 235,36 205,48 180,36" opacity=".8"/><polygon points="270,40 290,8 310,40" opacity=".6"/>',
  };
  GW.applyChrome = () => {
    const bg = localStorage.getItem('gw-bg') || 'Stars';
    const art = BG[bg] ? `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="48" fill="rgba(255,255,255,.13)" stroke="rgba(255,255,255,.13)">${BG[bg]}</svg>`)}")` : 'none';
    document.documentElement.style.setProperty('--tb-art', art);
    const th = localStorage.getItem('gw-theme') || 'Colorful';
    const dark = th === 'Black' || th === 'Dark Gray' || (th === 'Use system setting' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.body.classList.toggle('dark-ui', dark);
    document.body.classList.toggle('ui-white', th === 'White');
  };
})(window.GW);
