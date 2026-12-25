import path from 'node:path';
import { app, BrowserWindow, Menu } from 'electron';

const devUrl = process.env['CUISEUR_DEV_URL'];
const e2e = process.env['CUISEUR_E2E'] === '1';

async function createWindow(): Promise<void> {
  const window = new BrowserWindow({
    width: 1680,
    height: 960,
    minWidth: 1180,
    minHeight: 700,
    backgroundColor: '#e9edf2',
    title: 'Cuiseur de riz',
    webPreferences: {
      // In-memory session: the app keeps no data on disk (REQ-21).
      partition: 'cuiseur',
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => {
    callback(false);
  });
  if (devUrl && !app.isPackaged) await window.loadURL(devUrl);
  else await window.loadFile(path.join(__dirname, '../dist/index.html'), e2e ? { query: { e2e: '1' } } : {});
}

Menu.setApplicationMenu(null);
app.on('window-all-closed', () => {
  app.quit();
});
void app.whenReady().then(createWindow);
