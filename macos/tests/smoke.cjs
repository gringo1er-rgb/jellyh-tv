const assert = require('node:assert/strict');
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { resolve } = require('node:path');
const http = require('node:http');
const os = require('node:os');
const fs = require('node:fs/promises');

(async () => {
    const root = await fs.mkdtemp(`${os.tmpdir()}/jellyh-mac-test-`);
    const lan = Object.values(os.networkInterfaces()).flat().find(x => x && x.family === 'IPv4' && !x.internal)?.address || '127.0.0.1';
    const userId = 'c0d3d5ac52914241b3eeacf46e38e262';
    const serverId = '95e2633f1fa7491883ef3811271bf357';
    const item = { Id:'3295a2c3dd65402384d78f7c28bcbd01', Type:'Movie', MediaType:'Video', ServerId:serverId, Name:'Film de validation', Overview:'Résumé de validation.', ImageTags:{Primary:'poster'}, BackdropImageTags:['hero'], UserData:{PlaybackPositionTicks:0} };
    const user = { Id:userId, Name:'Test JellyH', ServerId:serverId, Policy:{IsAdministrator:false}, Configuration:{GroupedFolders:[],LatestItemsExcludes:[],MyMediaExcludes:[]} };
    let logins = 0;
    const requests = [];
    const serverInfo = { Id:serverId, ServerName:'JellyH Test', ProductName:'Jellyfin Server', Version:'12.4.0', StartupWizardCompleted:true };
    const api = http.createServer((req, res) => {
        const p = req.url.split('?',1)[0].toLowerCase();
        requests.push([req.method,p]);
        res.setHeader('Access-Control-Allow-Origin','*');
        res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] || '*');
        if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
        if (p.includes('/images/')) {
            res.writeHead(200, {'Content-Type':'image/png'});
            return res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR2QAAAAASUVORK5CYII=', 'base64'));
        }
        let data = {};
        if (p.endsWith('/system/info') || p.endsWith('/system/info/public')) data = serverInfo;
        else if (p.endsWith('/users/public')) data = [];
        else if (p.endsWith('/users/authenticatebyname')) { logins++; data = {User:user,AccessToken:'FIXTURE_ONLY',ServerId:serverId,SessionInfo:{Id:'fixture'}}; }
        else if (p.endsWith('/users/me') || p.endsWith(`/users/${userId}`)) data = user;
        else if (p.endsWith('/items/latest')) data = [item];
        else if (p.endsWith(`/items/${item.Id}`)) data = item;
        else if (p.endsWith('/thememedia')) data = { ThemeSongsResult:{OwnerId:item.Id,Items:[]},ThemeVideosResult:{OwnerId:item.Id,Items:[]},SoundtrackSongsResult:{OwnerId:item.Id,Items:[]} };
        else if (p.endsWith('/views') || p.endsWith('/userviews') || p.endsWith('/shows/nextup') || p.endsWith('/useritems/resume') || p.endsWith('/items') || p.endsWith('/similar') || p.endsWith('/collections')) data = {Items:[],TotalRecordCount:0};
        else if (p.includes('displaypreferences')) data = {Id:'usersettings',CustomPrefs:{}};
        res.writeHead(200, {'Content-Type':'application/json'});
        res.end(JSON.stringify(data));
    });
    await new Promise((ok, fail) => { api.once('error', fail); api.listen(0,lan,ok); });
    const base = `http://${lan}:${api.address().port}`;
    let electron;
    try {
        const shell = resolve(process.env.JELLYH_APP || `${__dirname}/../app`);
        electron = await _electron.launch({ executablePath:process.env.ELECTRON, args:[shell,'--ozone-platform=headless','--no-sandbox',`--user-data-dir=${root}`], timeout:12000 });
        const page = await electron.firstWindow();
        page.setDefaultTimeout(7500);
        page.on('console',m => { if (m.type()==='error') console.log('console', m.text()); });
        page.on('pageerror', e => console.log('renderer',e.message));
        await page.waitForLoadState('domcontentloaded');
        const code = await page.evaluate(async url => (await fetch(url + '/System/Info/Public')).status, base);
        assert.equal(code,200,'Requête HTTP réelle vers un serveur du réseau local, avec CORS actif');
        assert.equal(await page.evaluate(() => typeof window.require), 'undefined');
        assert.ok(await page.evaluate(() => window.JellyHTvPreview === true && !window.tizen));
        await page.locator('a[href="#/addserver"]').click();
        const host = page.locator('#txtServerHost');
        await host.fill(base);
        await page.locator('form button[type=submit]').first().click();
        const name = page.locator('#txtManualName, input[autocomplete=username]').first();
        await name.fill('Test JellyH');
        await page.locator('#txtManualPassword, input[type=password]').first().fill('fixture');
        await page.locator('form:has(input[type=password]) button[type=submit]').first().click();
        await page.locator('.jhtv-home .jhtv-title').filter({hasText:item.Name}).waitFor();
        assert.ok(logins >= 1);
        const home = page.locator('.jhtv-home');
        const height = await home.evaluate(e => e.querySelector('.jhtv-hero').getBoundingClientRect().height/e.getBoundingClientRect().height);
        assert.ok(Math.abs(height - 0.35) < 0.01);
        await home.getByRole('button',{name:'Personnaliser l’accueil'}).click();
        await page.getByRole('button',{name:'Fond d’écran dynamique'}).click();
        await page.getByRole('button',{name:'Enregistrer'}).click();
        await page.locator('.jhtv-home-solid .jhtv-shelf').waitFor();
        await home.getByRole('button',{name:`Ouvrir : ${item.Name}`}).first().click();
        await page.locator('.jhtv-details .jhtv-title').filter({hasText:item.Name}).waitFor();
        assert.ok(requests.some(([,path]) => path.endsWith(`/items/${item.Id}`)));
        console.log('Electron : connexion manuelle LAN, accueil compact, fond désactivable et fiche vérifiés.');
    } catch (e) {
        if (electron) { const p = await electron.firstWindow(); console.error(p.url(), (await p.locator('body').innerText()).slice(0,800)); }
        console.error(requests.slice(-30));
        throw e;
    } finally {
        if (electron) await electron.close();
        api.closeAllConnections();
        await new Promise(r=>api.close(r));
        await fs.rm(root,{recursive:true,force:true});
    }
})().catch(err => { console.error(err); process.exitCode = 1; });
