const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
    const browser = await chromium.launch({ args: ['--no-sandbox'] });
    try {
        const page = await browser.newPage({ viewport: { width:1280, height:720 }, userAgent:'Mozilla/5.0 (SMART-TV; Linux; Tizen 8.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/6.0 Chrome/108.0.5359.1 TV Safari/537.36' });
        const base = 'http://jellyh.fixture';
        const sid = '95e2633f1fa7491883ef3811271bf357';
        const uid = 'c0d3d5ac52914241b3eeacf46e38e262';
        const item = { Id:'3295a2c3dd65402384d78f7c28bcbd01', Type:'Movie', MediaType:'Video', ServerId:sid, Name:'Film de validation', Overview:'Résumé transmis par Jellyfin.', ImageTags:{}, BackdropImageTags:[], UserData:{PlaybackPositionTicks:0} };
        const user = { Id:uid, Name:'Démo QA', ServerId:sid, Policy:{IsAdministrator:false}, Configuration:{} };
        const server = { Id:sid, ServerName:'JellyH Test', ProductName:'Jellyfin Server', Version:'12.4.0', StartupWizardCompleted:true };
        const called = [];
        const errors = [];
        page.on('pageerror', err => errors.push(err.stack));
        await page.addInitScript(({base,sid,uid}) => {
            window.tizen = {
                application:{getCurrentApplication:() => ({appInfo:{version:'0.1.0'}, exit(){}})},
                systeminfo:{getPropertyValue:(_prop, cb) => cb({resolutionWidth:1280,resolutionHeight:720})},
                tvinputdevice:{registerKey(){},unregisterKey(){}}
            };
            window.webapis = { productinfo:{} };
            localStorage.setItem('jellyfin_credentials', JSON.stringify({Servers:[{
                Id:sid, Name:'JellyH Test', AccessToken:'TEST_FIXTURE', UserId:uid, ManualAddress:base, LocalAddress:base, RemoteAddress:base, DateLastAccessed:Date.now()
            }]}));
        }, {base,sid,uid});
        await page.route('**/www/$WEBAPIS/webapis/webapis.js', route => route.fulfill({ contentType:'text/javascript',body:'' }));
        await page.route('http://jellyh.fixture/**', async route => {
            const p = new URL(route.request().url()).pathname.toLowerCase(); called.push(p);
            let json;
            if (p.endsWith('/useritems/resume')) json = { Items:[], TotalRecordCount:0 };
            else if (p.endsWith('/items/latest')) json = [item];
            else if (p.endsWith('/userviews')) json = {Items:[{Id:'myfilms',Name:'Films du serveur test',Type:'CollectionFolder',CollectionType:'movies',ServerId:sid,IsFolder:true}], TotalRecordCount:1};
            else if (p.endsWith('/system/info') || p.endsWith('/system/info/public')) json = server;
            else if (p.endsWith('/users/me') || p.endsWith(`/users/${uid}`)) json = user;
            else if (p.endsWith(`/items/${item.Id}`)) json = item;
            else if (p.endsWith('/branding/css')) return route.fulfill({contentType:'text/css',body:''});
            else if (p.endsWith('/items') || p.endsWith('/similar') || p.endsWith('/intros') || p.endsWith('/thememedia')) json = {Items:[],TotalRecordCount:0};
            else if (p.includes('displaypreferences')) json = {Id:'usersettings',CustomPrefs:{}};
            else json = {};
            await route.fulfill({json,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}});
        });
        await page.goto('http://127.0.0.1:18743/www/index.html#/home');
        await page.locator('.jhtv-title').filter({ hasText:'Film de validation' }).waitFor({timeout:20000}).catch(err => {
            console.error(JSON.stringify({called,errors,url:page.url()})); throw err;
        });
        assert.match(await page.locator('.jhtv-synopsis').textContent(), /Résumé transmis/);
        assert.ok(called.some(p => p.endsWith('/items/latest')));
        assert.ok(called.some(p => p.endsWith('/useritems/resume')));
        assert.ok(called.some(p => p.endsWith('/userviews')));
        await page.getByRole('link', {name:'Films du serveur test'}).waitFor();
        await page.keyboard.press('Enter');
        await page.waitForURL(/details\?id=/);
        await page.locator('.jhtv').waitFor({state:'hidden',timeout:5000});
        await page.goBack();
        await page.locator('.jhtv-title').filter({ hasText:'Film de validation' }).waitFor();
        console.log('Build Tizen : accueil, requêtes de catalogue, navigation vers la fiche Jellyfin et retour vérifiés avec un serveur simulé.');
    } finally { await browser.close(); }
})().catch(err => {console.error(err); process.exitCode = 1;});
