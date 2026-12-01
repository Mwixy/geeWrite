'use strict';
/* geeWrite — startup & global wiring */
(function (GW) {
  const { $, $$ } = GW;
  const host = window.host;
  const E = () => GW.editor;

  GW.updateStatus = () => {
    if (!$('#stPage')) return;
    const sc = $('#scroller'); const step = (GW.pageDims().H + 24) * E().zoom;
    const cur = Math.min(E().pageCount || 1, Math.floor((sc.scrollTop + sc.clientHeight / 3) / step) + 1);
    $('#stPage').textContent = `Page ${cur} of ${E().pageCount || 1}`;
    const sel = getSelection().toString(); const all = $('#doc').innerText.split(/\s+/).filter(Boolean).length;
    $('#stWords').textContent = sel.trim() ? `${sel.split(/\s+/).filter(Boolean).length} of ${all} words` : `${all} word${all === 1 ? '' : 's'}`;
    $('#zPct').textContent = `${Math.round(E().zoom * 100)}%`;
    $('#zoomSlider').value = Math.round(E().zoom * 100);
    $$('#status [data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === E().view));
  };
  GW.setAutosave = (on) => {
    GW.autosave = on; $('#autosave').classList.toggle('on', on); $('#autosave .tl').textContent = on ? 'On' : 'Off'; localStorage.setItem('gw-autosave', on ? '1' : '0');
    clearInterval(GW.autoT);
    if (on) GW.autoT = setInterval(() => { if (GW.dirty && GW.file.path && host) GW.cmd.save(); }, 20000);
  };

  function keys(e) {
    if (!$('#backstage').classList.contains('hidden')) { if (e.key === 'Escape') GW.hideBackstage(); return; }
    if ($('.modal-scrim')) return;
    const ctrl = e.ctrlKey || e.metaKey; const k = e.key.toLowerCase();
    if (e.key === 'Escape') { if (document.body.classList.contains('focus-mode')) { GW.cmd.focus(); return; } if (E().view === 'read') { GW.cmd.view('print'); return; } if (E().selected) E().select(null); GW.closePopups(); }
    if (e.key === 'F12') { e.preventDefault(); GW.cmd.saveAs(); return; }
    if (e.key === 'F7') { e.preventDefault(); GW.panes.open('editor'); return; }
    if (ctrl && !e.altKey) {
      const m = { s: () => (e.shiftKey ? GW.cmd.saveAs() : GW.cmd.save()), o: GW.cmd.open, n: () => GW.cmd.newDoc('blank'), p: () => GW.cmd.print(), f: () => GW.panes.open('nav', 'results'), h: () => GW.panes.replaceDialog(), k: GW.cmd.link, g: () => GW.panes.gotoDialog() };
      if (m[k]) { e.preventDefault(); m[k](); return; }
      if (k === 'f1') { e.preventDefault(); GW.ribbonCollapsed = !GW.ribbonCollapsed; GW.ribbon.render(); return; }
    }
    const inText = e.target.closest?.('#doc, .tb, .hdr, .ftr');
    if (ctrl && e.altKey && ['1', '2', '3'].includes(e.key)) { e.preventDefault(); E().applyStyle(`h${e.key}`); return; }
    if (ctrl && !e.altKey && inText) {
      if (k === 'z') { e.preventDefault(); GW.cmdUndo(); return; }
      if (k === 'y') { e.preventDefault(); GW.cmdRedo(); return; }
      if (['b', 'i', 'u'].includes(k)) { e.preventDefault(); E().fmt({ b: 'bold', i: 'italic', u: 'underline' }[k]); GW.ribbon.update(); return; }
      if (['e', 'l', 'r', 'j'].includes(k) && e.target.closest('#doc')) { e.preventDefault(); E().para('align', { e: 'center', l: 'left', r: 'right', j: 'justify' }[k]); return; }
      if (e.key === ']' || e.key === '>') { e.preventDefault(); E().fmt('grow'); return; }
      if (e.key === '[' || e.key === '<') { e.preventDefault(); E().fmt('shrink'); return; }
    }
    if (!inText) {
      if (ctrl && k === 'z') { e.preventDefault(); GW.cmdUndo(); return; }
      if (ctrl && k === 'y') { e.preventDefault(); GW.cmdRedo(); return; }
      const s = E().selected;
      if (s && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); E().deleteSelected(); return; }
      if (s?.kind === 'float' && e.key.startsWith('Arrow')) {
        e.preventDefault(); const st = e.ctrlKey ? 1 : 8; const f = s.el; const d = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
        f.style.left = `${(parseFloat(f.style.left) || 0) + d[0]}px`; f.style.top = `${(parseFloat(f.style.top) || 0) + d[1]}px`; E().drawSel(); GW.setDirty(true); clearTimeout(GW._nudge); GW._nudge = setTimeout(() => GW.pushHistory('Move'), 500); return;
      }
      if (ctrl && k === 'c' && s) { GW.clipObj = s.el.outerHTML; return; }
      if (ctrl && k === 'x' && s) { GW.clipObj = s.el.outerHTML; E().deleteSelected(); return; }
    }
  }
  async function onDrop(e) {
    if (!e.dataTransfer?.files?.length) return;
    const f = [...e.dataTransfer.files].find((x) => /\.(docx|txt|md|html?)$/i.test(x.name));
    if (!f) return;
    e.preventDefault();
    if (GW.dirty && !(await GW.saveGuard())) return;
    await GW.openBuffer(await f.arrayBuffer(), f.name, f.path || null);
  }

  function init() {
    GW.doc = GW.newDoc();
    GW.applyChrome();
    GW.editor.init();
    GW.ribbon.render();
    // title bar & status
    $$('#titlebar [data-cmd]').forEach((b) => b.onclick = () => ({ save: () => GW.cmd.save(), undo: GW.cmdUndo, redo: GW.cmdRedo, print: () => GW.cmd.print() }[b.dataset.cmd]?.()));
    $('#titlebar [data-menu="undoList"]').onclick = (e) => { const items = [...GW.history.undo].reverse().slice(0, 15).map((s, i) => ({ label: s.label, run: () => { for (let k = 0; k <= i; k++) GW.cmdUndo(); } })); GW.menu(e.currentTarget, items.length ? items : [{ label: "Can't Undo", disabled: true }]); };
    $('#titlebar [data-menu="qat"]').onclick = (e) => GW.menu(e.currentTarget, [{ header: 'Customize Quick Access Toolbar' }, { label: 'New', icon: 'note_add', run: () => GW.cmd.newDoc('blank') }, { label: 'Open', icon: 'folder_open', run: GW.cmd.open }, { label: 'Print', icon: 'print', run: () => GW.cmd.print() }, { label: 'Read Aloud', icon: 'record_voice_over', run: GW.cmd.readAloud }]);
    $('#autosave').onclick = () => GW.setAutosave(!GW.autosave);
    $('#avatar').onclick = () => GW.showBackstage('account');
    $('#docTitle').onclick = async () => { if (!GW.file.path) { GW.cmd.saveAs(); return; } GW.toast(GW.file.path); };
    const tell = $('#tellMe');
    tell.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') { GW.panes.open('nav', 'results'); setTimeout(() => { const q = $('#navQ'); if (q) { q.value = tell.value; q.dispatchEvent(new Event('input')); } tell.value = ''; tell.blur(); }, 30); } if (e.key === 'Escape') tell.blur(); };
    $$('#status [data-view]').forEach((b) => b.onclick = () => GW.cmd.view(b.dataset.view));
    $('#stFocus').onclick = () => GW.cmd.focus();
    $('#stWords').onclick = () => GW.panes.wordCount();
    $('#stProof').onclick = () => GW.panes.open('editor');
    $('#zIn').onclick = () => E().setZoom(Math.min(5, E().zoom + 0.1));
    $('#zOut').onclick = () => E().setZoom(Math.max(0.1, E().zoom - 0.1));
    $('#zoomSlider').oninput = (e) => E().setZoom(+e.target.value / 100);
    $('#zPct').onclick = () => GW.panes.zoomDialog();
    $('#scroller').addEventListener('scroll', () => GW.updateStatus(), { passive: true });
    document.addEventListener('selectionchange', () => { clearTimeout(GW._selT); GW._selT = setTimeout(() => { GW.updateStatus(); if (document.activeElement?.closest?.('#doc,.tb')) GW.ribbon.update(); }, 120); });
    if (host?.minimize) { $('#wcMin').onclick = host.minimize; $('#wcMax').onclick = host.maximize; $('#wcClose').onclick = host.closeWindow; } else $$('.wc').forEach((b) => b.remove());
    document.addEventListener('keydown', keys);
    document.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
    document.addEventListener('drop', onDrop);
    $('#fileInput').onchange = async () => { const f = $('#fileInput').files[0]; $('#fileInput').value = ''; if (f) await GW.openBuffer(await f.arrayBuffer(), f.name); };
    window.addEventListener('beforeunload', (e) => { if (!host && GW.dirty) { e.preventDefault(); e.returnValue = ''; } });
    if (host) {
      host.on('file:opened', (f) => GW.openBuffer(f.data, f.name, f.path));
      host.on('app:requestClose', async () => { const r = await host.confirmClose({ dirty: GW.dirty, name: GW.file.name }); if (r === 'save') { if (await GW.cmd.save()) host.forceClose(); } });
    }
    if (localStorage.getItem('gw-mini') === 'off') document.body.classList.add('no-mini');
    GW.loadDocument({ doc: GW.doc, html: '<p><br></p>' });
    GW.setAutosave(localStorage.getItem('gw-autosave') === '1');
    GW.showBackstage('home', true);
  }
  (document.fonts?.load ? document.fonts.load("20px 'Material Symbols Outlined'", 'home').catch(() => {}) : Promise.resolve()).then(init);
})(window.GW);
