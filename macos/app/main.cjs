const { app, BrowserWindow, Menu, dialog, net, protocol, session } = require('electron');
const { resolve, relative, isAbsolute, sep } = require('node:path');
const { pathToFileURL } = require('node:url');

const origin = 'jellyh://app';
const entry = `${origin}/www/index.html`;
const root = resolve(__dirname, 'assets');
const csp = [
    "default-src 'self'", "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'", "connect-src 'self' http: https: ws: wss:",
    "img-src 'self' data: blob: http: https:", "media-src 'self' blob: data: http: https:",
    "font-src 'self' data:", "worker-src 'self' blob:",
    'frame-src https://www.youtube.com https://www.youtube-nocookie.com',
    "object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'"
].join('; ');

protocol.registerSchemesAsPrivileged([{
    scheme: 'jellyh', privileges: { standard:true, supportFetchAPI:true, corsEnabled:true, stream:true }
}]);

function isAppURL(url) {
    try {
        const u = new URL(url);
        return u.protocol === 'jellyh:' && u.host === 'app' && !u.username && !u.password;
    } catch { return false; }
}

async function serveAsset(request) {
    if (!isAppURL(request.url) || request.method !== 'GET') return new Response(null,{status:404});
    let file;
    try {
        const pathname = decodeURIComponent(new URL(request.url).pathname);
        if (pathname.includes('\\') || pathname.includes('\0')) return new Response(null,{status:400});
        file = resolve(root, `.${pathname}`);
        const fromRoot = relative(root,file);
        if (fromRoot === '..' || fromRoot.startsWith(`..${sep}`) || isAbsolute(fromRoot)) return new Response(null,{status:404});
    } catch { return new Response(null,{status:400}); }
    try {
        const response = await net.fetch(pathToFileURL(file).href);
        const headers = new Headers(response.headers);
        headers.set('Content-Security-Policy', csp);
        headers.set('X-Content-Type-Options', 'nosniff');
        return new Response(response.body,{status:response.status,headers});
    } catch { return new Response(null,{status:404}); }
}

let window;
function makeWindow() {
    window = new BrowserWindow({
        title:'JellyH', width:1280, height:800, minWidth:860, minHeight:540,
        backgroundColor:'#0b1118', webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true}
    });
    const contents = window.webContents;
    contents.setWindowOpenHandler(() => ({action:'deny'}));
    contents.on('will-attach-webview', event => event.preventDefault());
    for (const event of ['will-navigate','will-redirect']) {
        contents.on(event,(e,url) => { if (!isAppURL(url)) e.preventDefault(); });
    }
    window.on('closed', () => { window = undefined; });
    window.loadURL(entry).catch(error => dialog.showErrorBox('JellyH', `Impossible de charger l’application : ${error.message}`));
}

if (app.requestSingleInstanceLock()) {
    app.on('second-instance', () => {
        if (!window) return;
        if (window.isMinimized()) window.restore();
        window.focus();
    });
    app.whenReady().then(() => {
        protocol.handle('jellyh', serveAsset);
        session.defaultSession.setPermissionRequestHandler((_wc,_permission,callback) => callback(false));
        session.defaultSession.setPermissionCheckHandler(() => false);
        Menu.setApplicationMenu(Menu.buildFromTemplate([
            ...(process.platform==='darwin' ? [{role:'appMenu'}] : []),
            {role:'editMenu'},
            {label:'Affichage', submenu:[{role:'reload'},{type:'separator'},{role:'zoomIn'},{role:'zoomOut'},{role:'resetZoom'},{type:'separator'},{role:'togglefullscreen'}]},
            {role:'windowMenu'}
        ]));
        makeWindow();
        app.on('activate',() => { if (!BrowserWindow.getAllWindows().length) makeWindow(); });
    });
    app.on('window-all-closed',() => { if (process.platform !== 'darwin') app.quit(); });
} else app.quit();
