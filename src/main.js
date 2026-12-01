'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, Menu, screen } = require('electron');
const path = require('path');
const fs = require('fs');

app.setName('geeWrite');
const RECENT = () => path.join(app.getPath('userData'), 'recent.json');
const iconPath = () => path.join(__dirname, '..', 'build', 'icons', '512x512.png');

function readRecent() { try { return JSON.parse(fs.readFileSync(RECENT(), 'utf8')); } catch { return []; } }
function addRecent(file) {
  const list = readRecent().filter((r) => r.path !== file);
  list.unshift({ path: file, name: path.basename(file), dir: path.dirname(file), time: Date.now() });
  fs.mkdirSync(path.dirname(RECENT()), { recursive: true });
  fs.writeFileSync(RECENT(), JSON.stringify(list.slice(0, 30), null, 1));
}

const args = process.argv.slice(app.isPackaged ? 1 : 2);
const selftest = args.includes('--selftest') ? args.slice(args.indexOf('--selftest') + 1) : null;
const fileArg = () => args.find((a) => /\.docx$/i.test(a) && fs.existsSync(a));

const windows = new Set();
function createWindow(openPath) {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  const win = new BrowserWindow({
    width: Math.min(1600, width), height: Math.min(1000, height), minWidth: 960, minHeight: 600,
    title: 'geeWrite', icon: iconPath(), backgroundColor: '#f3f3f3', show: !selftest, autoHideMenuBar: true, frame: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true },
  });
  windows.add(win);
  win.on('closed', () => windows.delete(win));
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.on('did-finish-load', () => {
    if (openPath) openInWindow(win, openPath);
    if (selftest) runSelftest(win);
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:|^mailto:/i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) { e.preventDefault(); shell.openExternal(url); } });
  win.on('close', (e) => {
    if (win._forceClose || selftest) return;
    e.preventDefault();
    win.webContents.send('app:requestClose');
  });
  win.webContents.on('context-menu', (_e, p) => {
    if (!p.isEditable && !p.misspelledWord) return;
    const items = p.dictionarySuggestions.slice(0, 5).map((s) => ({ label: s, click: () => win.webContents.replaceMisspelling(s) }));
    if (items.length) items.push({ type: 'separator' });
    if (p.isEditable) items.push({ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' });
    Menu.buildFromTemplate(items).popup();
  });
  return win;
}

function openInWindow(win, file) {
  try {
    const data = fs.readFileSync(file);
    addRecent(file);
    win.webContents.send('file:opened', { path: file, name: path.basename(file), data: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) });
  } catch (e) {
    dialog.showErrorBox('geeWrite', `Couldn't open ${file}\n${e.message}`);
  }
}

// Self-test: import a .docx, export it again and render PNG thumbnails (used for verification).
async function runSelftest(win) {
  const [input, output, pngDir] = selftest;
  try {
    const buf = fs.readFileSync(input);
    const b64 = buf.toString('base64');
    const res = await win.webContents.executeJavaScript(`GW.selftest(${JSON.stringify(b64)}, ${JSON.stringify(!!pngDir)})`);
    if (output) fs.writeFileSync(output, Buffer.from(res.docx, 'base64'));
    if (pngDir) {
      fs.mkdirSync(pngDir, { recursive: true });
      res.pngs.forEach((p, i) => fs.writeFileSync(path.join(pngDir, `slide${i + 1}.png`), Buffer.from(p, 'base64')));
    }
    console.log('SELFTEST OK', JSON.stringify(res.report));
  } catch (e) {
    console.log('SELFTEST FAIL', e.message);
  }
  app.exit(0);
}

const W = (e) => BrowserWindow.fromWebContents(e.sender);

ipcMain.handle('file:openDialog', async (e) => {
  const r = await dialog.showOpenDialog(W(e), { title: 'Open', filters: [{ name: 'Word Documents', extensions: ['docx'] }, { name: 'Text and Web', extensions: ['txt', 'md', 'html', 'htm'] }, { name: 'All Files', extensions: ['*'] }], properties: ['openFile'] });
  if (r.canceled || !r.filePaths[0]) return null;
  const file = r.filePaths[0];
  const data = fs.readFileSync(file);
  addRecent(file);
  return { path: file, name: path.basename(file), data: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) };
});
ipcMain.handle('file:read', async (_e, file) => {
  const data = fs.readFileSync(file);
  addRecent(file);
  return { path: file, name: path.basename(file), data: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) };
});
ipcMain.handle('file:save', async (e, { path: file, data, saveAs, name }) => {
  let target = file;
  if (!target || saveAs) {
    const r = await dialog.showSaveDialog(W(e), {
      title: 'Save As', defaultPath: target || path.join(app.getPath('documents'), (name || 'Document1') + '.docx'),
      filters: [{ name: 'Word Document', extensions: ['docx'] }],
    });
    if (r.canceled || !r.filePath) return null;
    target = r.filePath;
  }
  fs.writeFileSync(target, Buffer.from(data));
  addRecent(target);
  return { path: target, name: path.basename(target) };
});
ipcMain.handle('file:pickImages', async (e, kind = 'image') => {
  const filters = {
    image: [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'svg', 'webp'] }],
    video: [{ name: 'Video', extensions: ['mp4', 'webm', 'mov', 'm4v'] }],
    audio: [{ name: 'Audio', extensions: ['mp3', 'wav', 'm4a', 'ogg'] }],
  }[kind];
  const r = await dialog.showOpenDialog(W(e), { title: 'Insert', filters, properties: ['openFile', 'multiSelections'] });
  if (r.canceled) return [];
  return r.filePaths.map((f) => {
    const d = fs.readFileSync(f);
    return { name: path.basename(f), ext: path.extname(f).slice(1).toLowerCase(), data: d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) };
  });
});
ipcMain.handle('file:exportPdf', async (e, { name }) => {
  const win = W(e);
  const r = await dialog.showSaveDialog(win, { title: 'Export to PDF', defaultPath: path.join(app.getPath('documents'), (name || 'Document') + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePath) return null;
  const pdf = await win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true, margins: { marginType: 'none' } });
  fs.writeFileSync(r.filePath, pdf);
  shell.showItemInFolder(r.filePath);
  return r.filePath;
});
ipcMain.handle('file:exportImages', async (e, { name, images }) => {
  const r = await dialog.showOpenDialog(W(e), { title: 'Choose a folder for slide images', properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  const dir = path.join(r.filePaths[0], name || 'Document');
  fs.mkdirSync(dir, { recursive: true });
  images.forEach((b64, i) => fs.writeFileSync(path.join(dir, `Slide${i + 1}.png`), Buffer.from(b64, 'base64')));
  shell.openPath(dir);
  return dir;
});
ipcMain.handle('app:capture', async (e, rect) => {
  const img = await W(e).webContents.capturePage(rect);
  return img.toPNG().toString('base64');
});
ipcMain.handle('app:recent', () => readRecent().filter((r) => fs.existsSync(r.path)));
ipcMain.handle('app:removeRecent', (_e, file) => {
  fs.writeFileSync(RECENT(), JSON.stringify(readRecent().filter((r) => r.path !== file)));
  return true;
});
ipcMain.handle('app:confirmClose', (e, { dirty, name }) => {
  const win = W(e);
  if (dirty) {
    const r = dialog.showMessageBoxSync(win, {
      type: 'warning', title: 'geeWrite', message: `Do you want to save changes to ${name}?`,
      detail: 'Your changes will be lost if you don\'t save them.', buttons: ['Save', 'Don\'t Save', 'Cancel'], defaultId: 0, cancelId: 2, noLink: true,
    });
    if (r === 2) return 'cancel';
    if (r === 0) return 'save';
  }
  win._forceClose = true;
  win.close();
  return 'closed';
});
ipcMain.handle('win:minimize', (e) => { W(e).minimize(); return true; });
ipcMain.handle('win:maximize', (e) => { const w = W(e); if (w.isMaximized()) w.unmaximize(); else w.maximize(); return w.isMaximized(); });
ipcMain.handle('win:close', (e) => { W(e).close(); return true; });
ipcMain.handle('win:isMaximized', (e) => W(e).isMaximized());
ipcMain.handle('app:forceClose', (e) => { const w = W(e); w._forceClose = true; w.close(); return true; });
ipcMain.handle('app:fullscreen', (e, on) => { W(e).setFullScreen(!!on); return true; });
ipcMain.handle('app:newWindow', () => { createWindow(); return true; });
ipcMain.handle('app:openExternal', (_e, url) => { if (/^https?:|^mailto:/i.test(url)) shell.openExternal(url); return true; });
ipcMain.handle('app:showItem', (_e, p) => { shell.showItemInFolder(p); return true; });
ipcMain.handle('app:print', (e) => new Promise((res) => W(e).webContents.print({ printBackground: true }, (ok) => res(ok))));

if (!selftest && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    const f = argv.find((a) => /\.docx$/i.test(a) && fs.existsSync(a));
    if (f) createWindow(f);
    else { const w = [...windows][0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } }
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    createWindow(selftest ? null : fileArg());
  });
  app.on('window-all-closed', () => app.quit());
}
