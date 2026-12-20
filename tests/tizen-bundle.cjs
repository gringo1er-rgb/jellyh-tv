const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const brandingCss = (process.env.JELLYH_BRANDING_FILE
    ? readFileSync(process.env.JELLYH_BRANDING_FILE, 'utf8')
    : '@media (min-width:900px){body:not(.dashboardDocument) #reactRoot > div:has(> .mainDrawer){display:block!important}}')
    + '\nbody{--qa-server-branding: enabled;}';

(async () => {
    const browser = await chromium.launch({ executablePath:process.env.JELLYH_CHROMIUM, args: ['--no-sandbox'] });
    try {
        const page = await browser.newPage({ viewport: { width:1280, height:720 }, userAgent:'Mozilla/5.0 (SMART-TV; Linux; Tizen 8.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/6.0 Chrome/108.0.5359.1 TV Safari/537.36' });
        const base = 'http://jellyh.fixture';
        const sid = '95e2633f1fa7491883ef3811271bf357';
        const uid = 'c0d3d5ac52914241b3eeacf46e38e262';
        const item = { Id:'3295a2c3dd65402384d78f7c28bcbd01', Type:'Movie', MediaType:'Video', ServerId:sid, Name:'Film de validation', Overview:'Résumé transmis par Jellyfin.', ImageTags:{}, BackdropImageTags:[], UserData:{PlaybackPositionTicks:0} };
        const homeBackdropMode = Boolean(process.env.JELLYH_HOME_BACKDROP_TEST);
        if (process.env.JELLYH_ART_TEST || homeBackdropMode) {
            item.ImageTags = { Primary:'poster-tag', Thumb:'thumb-tag' };
            item.BackdropImageTags = ['background-tag'];
        }
        const secondFilm = { ...item, Id:'second-film', Name:'Second film', ImageTags:{Primary:'poster-second'}, BackdropImageTags:['background-second'] };
        const motionMode = Boolean(process.env.JELLYH_MOTION_TEST);
        if (motionMode) {
            item.ImageTags = { Primary:'motion-poster' };
            item.BackdropImageTags = ['motion-first'];
        }
        const motionItems = [item, ...['skip-a','skip-b','slow','missing'].map(tag => ({
            ...item, Id:`movie-${tag}`, Name:tag, ImageTags:{Primary:`poster-${tag}`}, BackdropImageTags:[tag]
        }))];
        const homeSectionsMode = Boolean(process.env.JELLYH_HOME_SECTIONS_TEST);
        const nextUp = { ...item, Id:'27c89af0462c4cd5a320d9ab70a6f939', Type:'Episode', Name:'Épisode suivant', SeriesName:'Série de validation', ParentIndexNumber:1, IndexNumber:3 };
        const resumeEpisode = { ...nextUp, Id:'09733b5988164aa98e9866e403a61820', Name:'Épisode commencé', UserData:{ PlaybackPositionTicks:200000000 } };
        const nextUpRequests = [];
        let allowNextUp;
        const nextUpGate = new Promise(resolve => { allowNextUp = resolve; });
        const artRequests = [];
        let unblockImage;
        const slowImage = new Promise(resolve => { unblockImage = resolve; });
        const missingPoster = { ...item, Id:'891bfe17b458455883758c0b21cbe086', Name:'Série sans affiche disponible', Type:'Series', ImageTags:{ Primary:'gone', Thumb:'fallback' } };
        const user = { Id:uid, Name:'Démo QA', ServerId:sid, Policy:{IsAdministrator:false, EnableContentDeletion: Boolean(process.env.JELLYH_INFO_TEST), EnableContentDeletionFromStorage: Boolean(process.env.JELLYH_INFO_TEST)}, Configuration:{GroupedFolders:[], LatestItemsExcludes:[], MyMediaExcludes:[]} };
        const server = { Id:sid, ServerName:'JellyH Test', ProductName:'Jellyfin Server', Version:'12.4.0', StartupWizardCompleted:true };
        const called = [];
        const catalog = [];
        const pagingMode = Boolean(process.env.JELLYH_PAGING_TEST);
        const playMode = Boolean(process.env.JELLYH_PLAY_TEST);
        const playEp = { ...item, Id:'ep-play-1', Type:'Episode', MediaType:'Video', Name:'Épisode suivant', SeriesName:missingPoster.Name, SeriesId:missingPoster.Id, ParentId:missingPoster.Id };
        const playbackRequests = [];
        const itemQueries = [];
        const deletes = [];
            const searchQueries = [];
        const total = 1009;
        let visibleTotal = total;
        const pagingItems = pagingMode ? Array.from({length:total}, (_,index) => ({
            ...item, Id:`fixture-film-${index + 1}`, Name:`Catalogue ${String(index + 1).padStart(4,'0')}`
        })) : [];
        let failNextPage = pagingMode;
        let releaseOldPage;
        const oldPageGate = new Promise(resolve => { releaseOldPage = resolve; });
        let holdNextPage = false;
        let delayCatalog;
        const respond = (route, json, status = 200) => route.fulfill({status,json,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}});
        const filmLibrary = {Id:'myfilms',Name:'Films du serveur test',Type:'CollectionFolder',CollectionType:'movies',ServerId:sid,IsFolder:true};
        const libraries = [filmLibrary, { ...filmLibrary, Id:'series', Name:'Séries du serveur test', CollectionType:'tvshows' }, { ...filmLibrary, Id:'docs', Name:'Documentaires' }];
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
            const url = new URL(route.request().url());
            const p = url.pathname.toLowerCase(); called.push(p);
            const params = Object.fromEntries([...url.searchParams].map(([key,value]) => [key.toLowerCase(),value]));
            if (/\/images\/(primary|thumb|backdrop)(\/|$)/.test(p)) {
                artRequests.push({path:p,...params});
                if (params.tag === 'slow') await slowImage;
                if (params.tag === 'gone' || params.tag === 'missing') return route.fulfill({ status:404 });
                return route.fulfill({ contentType:'image/png', body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR2QAAAAASUVORK5CYII=', 'base64') });
            }
            let json;
            if (p.endsWith('/useritems/resume')) {
                const items = homeSectionsMode ? [resumeEpisode] : [];
                json = { Items:items, TotalRecordCount:items.length };
            }
            else if (p.endsWith('/shows/nextup')) {
                nextUpRequests.push(params);
                if (homeSectionsMode && nextUpRequests.length === 1) await nextUpGate;
                json = playMode && params.seriesid === missingPoster.Id ? {Items:[playEp],TotalRecordCount:1}
                    : homeSectionsMode ? {Items:[resumeEpisode,nextUp],TotalRecordCount:2} : {Items:[],TotalRecordCount:0};
            }
            else if (p.endsWith('/items/latest')) json = homeBackdropMode && !params.parentid
                ? [item, secondFilm] : [params.parentid ? { ...item, Name:`Ajout ${params.parentid}` } : item];
            else if (p.endsWith('/userviews') || p.endsWith('/views')) json = {Items:libraries, TotalRecordCount:libraries.length};
            else if (p.endsWith('/system/info') || p.endsWith('/system/info/public')) json = server;
            else if (p.endsWith('/users/me') || p.endsWith(`/users/${uid}`)) json = user;
            else if (p.endsWith('/groupingoptions')) json = [];
            else if (route.request().method() === 'DELETE' && /\/items\/[0-9a-f-]+$/.test(p)) { deletes.push(p + '?' + new URL(route.request().url()).searchParams.toString()); return route.fulfill({ status:204, body:'' }); }
            else if (p.endsWith(`/items/${item.Id}/playbackinfo`)) json = {MediaSources:[{Id:'ms-info',Container:'mkv',Size:3221225472,Bitrate:8000000,Path:'/media/Films/test.mkv',MediaStreams:[{Type:'Video',Codec:'h264',Width:1920,Height:1080,RealFrameRate:23.976,Profile:'High'},{Type:'Audio',Codec:'aac',Channels:2,Language:'fre',DisplayTitle:'Français',Default:true},{Type:'Subtitle',Codec:'srt',Language:'fre',DisplayTitle:'Français',External:true}]}],PlaySessionId:'fixture'};
            else if (p.endsWith(`/items/${item.Id}`)) json = item;
            else if (p.endsWith(`/items/${missingPoster.Id}`)) json = missingPoster;
            else if (p.endsWith(`/items/${playEp.Id}/playbackinfo`)) { playbackRequests.push(p); json = {MediaSources:[{Id:'ms-1',Container:'mp4',Protocol:'File',SupportsDirectPlay:true,RunTimeTicks:1800000000,MediaStreams:[{Index:0,Type:'Video',Codec:'h264'},{Index:1,Type:'Audio',Codec:'aac'}]}],PlaySessionId:'fixture'}; }
            else if (p.endsWith('/items') && params.parentid !== filmLibrary.Id) { itemQueries.push(params); json = {Items:[],TotalRecordCount:0}; }
            else if (p.includes('/episodes')) json = {Items: playMode ? [playEp] : [], TotalRecordCount: playMode ? 1 : 0};
            else if (p.endsWith(`/items/${nextUp.Id}`)) json = nextUp;
            else if (p.endsWith('/items/myfilms')) json = filmLibrary;
            else if (pagingMode && p.includes('/items/fixture-film-')) json = pagingItems[Number(p.split('-').at(-1)) - 1];
            else if (p.endsWith('/items') && params.parentid === filmLibrary.Id) {
                catalog.push(params);
                if (pagingMode) {
                    const start = Number(params.startindex || 0);
                    if (start === 48 && failNextPage) { failNextPage = false; return respond(route, {}, 503); }
                    if (start === 48 && holdNextPage) { holdNextPage = false; await oldPageGate; }
                    if (delayCatalog?.match(params)) {
                        const delayed = delayCatalog;
                        delayCatalog = null;
                        await delayed.gate;
                    }
                    const sorted = pagingItems.slice(0,visibleTotal);
                    if (params.sortorder === 'Descending') sorted.reverse();
                    return respond(route, {Items:sorted.slice(start,start + Number(params.limit)),TotalRecordCount:visibleTotal});
                }
                const items = motionMode ? motionItems : process.env.JELLYH_ART_TEST ? [item, missingPoster] : [item];
                json = {Items:items, TotalRecordCount:items.length};
            }
            else if (p.endsWith('/branding/configuration')) json = {CustomCss:process.env.JELLYH_HEADER_TEST ? brandingCss : ''};
            else if (p.endsWith('/branding/css')) return route.fulfill({contentType:'text/css',body:''});
            else if (p.endsWith('/search/hints')) { searchQueries.push(params); const term = String(params.searchterm || '').toLowerCase(); json = term && 'star wars'.includes(term) ? {SearchHints:[{Id:'sw-1',Name:'Star Wars',Type:'Movie',ProductionYear:1977,PrimaryImageTag:'sw'},{Id:'sw-2',Name:'Star Wars Holiday Special',Type:'Movie',ProductionYear:1978}]} : {SearchHints:[]}; }
            else if (p.endsWith('/items') || p.endsWith('/similar') || p.endsWith('/intros') || p.endsWith('/thememedia')) json = {Items:[],TotalRecordCount:0};
            else if (p.includes('displaypreferences')) json = {Id:'usersettings',CustomPrefs:{}};
            else json = {};
            await respond(route,json);
        });
        const brandedResponse = process.env.JELLYH_HEADER_TEST
            ? page.waitForResponse(response => response.url().toLowerCase().includes('/branding/configuration'), {timeout:8000})
            : null;
        const appUrl = process.env.JELLYH_TEST_URL || 'http://127.0.0.1:18743';
        const logoMode = Boolean(process.env.JELLYH_LOGO_TEST);
        const splash = page.locator('.jellyh-startup img[alt="JellyH TV"]');
        const loadedLogo = locator => locator.evaluate(img => img.decode().then(() => img.naturalWidth));
        if (logoMode) {
            let releaseBundle;
            const bundleGate = new Promise(resolve => { releaseBundle = resolve; });
            await page.route('**/www/main.jellyfin.bundle.js*', async route => { await bundleGate; await route.continue(); }, {times:1});
            try {
                const launcherIcon = page.waitForResponse(`${appUrl}/icon.png`, {timeout:4000});
                await page.goto(`${appUrl}/index.html`, {waitUntil:'commit'});
                assert.ok((await launcherIcon).ok());
                await page.waitForURL(/\/www\/index\.html/, {waitUntil:'commit'});
                await splash.waitFor({timeout:4000});
                assert.equal(await loadedLogo(splash), 512);
                assert.match(await splash.evaluate(img => img.src), /\/icon\.png$/);
                assert.equal(await page.title(), 'JellyH TV');
                const {x,y,width,height} = await splash.boundingBox();
                assert.equal(width, height, 'Logo non déformé');
                assert.ok(Math.abs(x + width / 2 - 640) <= 1 && Math.abs(y + height / 2 - 360) <= 1, 'Logo centré');
                assert.equal(await page.locator('.splashLogo').count(), 0, 'Aucun splash Jellyfin avant le bundle');
                if (process.env.PREVIEW_SCREENSHOT) await page.screenshot({path:process.env.PREVIEW_SCREENSHOT});
            } finally {
                releaseBundle();
            }
        } else {
            await page.goto(`${appUrl}/www/index.html#/home`);
        }
        if (brandedResponse) assert.ok((await brandedResponse).ok());
        const expectedTitle = homeSectionsMode ? /Film de validation|Série de validation/ : 'Film de validation';
        await page.locator('.jhtv-title').filter({ hasText:expectedTitle }).waitFor({timeout:20000}).catch(err => {
            console.error(JSON.stringify({called,errors,url:page.url()})); throw err;
        });
        assert.match(await page.locator('.jhtv-synopsis').textContent(), /Résumé transmis/);
        assert.ok(called.some(p => p.endsWith('/items/latest')));
        assert.ok(called.some(p => p.endsWith('/useritems/resume')));
        assert.ok(called.some(p => p.endsWith('/userviews')));
        if (playMode) {
            await page.goto(page.url().split('#')[0] + '#/details?id=' + missingPoster.Id + '&context=home');
            const det = page.locator('.jhtv-details:visible');
            const playBtn = det.locator('.jhtv-btn-play');
            await playBtn.waitFor({timeout:8000});
            await playBtn.click();
            await page.waitForResponse(r => r.url().toLowerCase().includes('/shows/nextup') && r.url().toLowerCase().includes('seriesid='), {timeout:6000});
            assert.ok(nextUpRequests.some(x => x.seriesid === missingPoster.Id), 'Lecture d\'une série doit passer par /Shows/NextUp?seriesId=…');
            assert.ok(!itemQueries.some(x => x.seriesid), 'aucune requête /Items ne doit plus charrier seriesId (ignoré par le serveur)');
            const tPlay = Date.now();
            while (!called.some(p => p.includes('/items/ep-play-1')) && Date.now() - tPlay < 8000) await new Promise(r => setTimeout(r, 200));
            assert.ok(called.some(p => p.includes('/items/ep-play-1')), 'ce n\'est pas l\'épisode désigné par NextUp qui a été lancé');
            assert.deepEqual(errors, []);
            console.log('Lecture série : /Shows/NextUp?seriesId, épisode correct lancé, plus de seriesId sur /Items — vérifié.');
            return;
        }
        if (pagingMode) {
            await page.getByRole('link', {name:filmLibrary.Name}).click();
            const library = page.locator('.jhtv-library:visible');
            const cards = library.locator('.jhtv-grid .jhtv-card');
            const next = library.getByRole('button', {name:'Page suivante'});
            const previous = library.getByRole('button', {name:'Page précédente'});
            const retry = library.getByRole('button', {name:'Réessayer'});
            const status = library.locator('.jhtv-pagestatus');
            const isFocused = locator => locator.evaluate(node => document.activeElement === node);
            const afterResponse = async response => {
                assert.equal(await (await response).finished(), null);
                await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            };
            const pause = match => {
                let release;
                const gate = new Promise(resolve => { release = resolve; });
                delayCatalog = { match, gate };
                return release;
            };
            const expectPage = async (first, size) => {
                const title = `Catalogue ${String(first).padStart(4,'0')}`;
                await cards.first().filter({hasText:title}).waitFor({timeout:4000});
                assert.equal(await cards.count(), size);
            };
            await cards.first().waitFor({timeout:8000});
            assert.equal(Number(catalog[0].limit), 48, 'Le chargement initial doit demander 48 titres, pas 1000');
            await expectPage(1,48);
            assert.equal(catalog.length,1, 'Une seule requête avant la navigation');
            assert.match(await status.textContent(), /1–48.*1[\s\u202f]?009/);
            assert.equal(await previous.isVisible(),false);
            await cards.last().focus();
            await page.keyboard.press('ArrowDown');
            assert.ok(await isFocused(next), 'Bas depuis la dernière rangée atteint la pagination');
            await page.keyboard.press('Enter');
            await retry.waitFor();
            await expectPage(1,48);
            assert.match(await status.textContent(), /Impossible/);
            assert.ok(await isFocused(retry), 'Le bouton Réessayer récupère le focus');
            await page.keyboard.press('Enter');
            await expectPage(49,48);
            assert.ok(await page.evaluate(() => document.activeElement.classList.contains('jhtv-card')), 'La nouvelle page rend le focus à la grille');
            await cards.first().focus();
            await page.keyboard.press('Enter');
            await page.locator('.jhtv-details:visible').waitFor({timeout:6000});
            await page.goBack();
            await expectPage(49,48);
            await previous.click();
            await expectPage(1,48);
            holdNextPage = true;
            const oldRequest = page.waitForRequest(r => r.url().toLowerCase().includes('startindex=48'));
            await next.click();
            await oldRequest;
            await page.waitForFunction(() => document.querySelector('.jhtv-library .jhtv-pager')?.getAttribute('aria-busy') === 'true');
            await library.locator('.jhtv-dir').click();
            await expectPage(total,48);
            const oldResponse = page.waitForResponse(r => r.url().toLowerCase().includes('startindex=48') && r.ok());
            releaseOldPage();
            await afterResponse(oldResponse);
            await previous.waitFor({state:'hidden'});
            await expectPage(total,48);
            assert.equal(Number(catalog.at(-1).startindex || 0),0,'Changer de tri revient à la première page');
            const query = request => Object.fromEntries([...new URL(request.url()).searchParams].map(([key,value]) => [key.toLowerCase(),value]));
            const offset = (request, index) => Number(query(request).startindex || 0) === index;
            await library.locator('.jhtv-dir').click();
            await expectPage(1,48);
            const year = 'ProductionYear,SortName';
            const isYearAscending = p => p.sortby === year && p.sortorder === 'Ascending';
            const resumeYear = pause(isYearAscending);
            await library.locator('.jhtv-sort').click();
            const yearRequest = page.waitForRequest(r => isYearAscending(query(r)));
            await library.locator('.jhtv-sortpanel').getByRole('button',{name:'Année'}).click();
            await yearRequest;
            await library.locator('.jhtv-dir').click();
            await expectPage(total,48);
            assert.equal(catalog.at(-1).sortby, year, 'Inverser le sens doit conserver le nouveau critère encore en attente');
            const yearResponse = page.waitForResponse(r => isYearAscending(query(r)) && r.ok());
            resumeYear();
            await afterResponse(yearResponse);
            await expectPage(total,48);

            const resumeAfterDetail = pause(p => Number(p.startindex) === 48);
            const detailFlight = page.waitForRequest(r => offset(r,48));
            await next.click();
            await detailFlight;
            const detailCard = cards.last();
            const detailTitle = await detailCard.textContent();
            await detailCard.focus();
            await page.keyboard.press('Enter');
            await page.locator('.jhtv-details:visible').waitFor({timeout:6000});
            const detailResponse = page.waitForResponse(r => offset(r,48) && r.ok());
            resumeAfterDetail();
            await afterResponse(detailResponse);
            await page.goBack();
            await expectPage(total,48);
            assert.equal(await detailCard.textContent(),detailTitle);
            // Le DOM redevient visible avant viewshow, qui rétablit le focus en fin de transition.
            await page.waitForFunction(title => document.activeElement.matches('.jhtv-library .jhtv-card')
                && document.activeElement.textContent === title, detailTitle, {timeout:4000});
            assert.ok(await isFocused(detailCard),'Le retour doit retrouver exactement la carte ouverte');
            for(let index=48; index<total; index+=48) {
                await next.click();
                await expectPage(total-index, Math.min(48,total-index));
            }
            assert.equal(await next.isVisible(),false, 'Pas de requête après la dernière page');
            assert.ok(await previous.isVisible(), 'Dernière page peut revenir en arrière');
            assert.equal(Number(catalog.at(-1).startindex),1008);
            visibleTotal = 20;
            await previous.click();
            await expectPage(20,20);
            assert.match(await status.textContent(),/1–20 sur 20/);
            assert.equal(await previous.isVisible(),false);
            assert.equal(await next.isVisible(),false);
            assert.equal(Number(catalog.at(-1).startindex || 0),0, 'Un catalogue rétréci revient à la dernière page valide');
            assert.deepEqual(errors,[]);
            console.log('Catalogue de 1009 titres : 48 affiches maximum, D-pad, erreur/reprise, retour de fiche avec focus, tris concurrents, page finale et catalogue rétréci vérifiés.');
            return;
        }
        if (logoMode) {
            await splash.waitFor({state:'detached'});
            const railLogo = page.locator('.jhtv-menu img[alt="JellyH TV"]');
            assert.equal(await loadedLogo(railLogo), 512);
            await page.locator('.jhtv-menu').getByRole('link',{name:filmLibrary.Name}).click();
            await page.locator('.jhtv-library .jhtv-card').first().waitFor();
            assert.equal(await loadedLogo(page.locator('.jhtv-library .jhtv-menu img[alt="JellyH TV"]')), 512);
            assert.deepEqual(errors, []);
            console.log('Logo : entrée Tizen, lancement Web avant le bundle, accueil et médiathèque vérifiés.');
            return;
        }
        if (process.env.JELLYH_HOME_HERO_TEST) {
            const home = page.locator('.jhtv:has(.jhtv-shelf)');
            const hero = home.locator('.jhtv-hero');
            for (const [width, height] of [[1280, 720], [1920, 1080]]) {
                await page.setViewportSize({width, height});
                assert.ok(Math.abs((await hero.boundingBox()).height / height - 0.35) < 0.01,
                    `Le bandeau doit occuper 35 % de la hauteur à ${width}×${height}`);
                await hero.evaluate(node => {
                    node.querySelector('.jhtv-title').textContent = 'Un très long titre de série : la dernière aventure des voyageurs qui reviennent de l’autre côté du monde';
                    node.querySelector('.jhtv-meta').textContent = '2025 · FR-18';
                    node.querySelector('.jhtv-synopsis').textContent = 'Au retour de son voyage, le personnage découvre que tout a changé depuis son départ, ce qui le pousse à retrouver les témoins et à enquêter avec ses anciens amis. '.repeat(5);
                });
                const within = await hero.evaluate(node => {
                    const summary = node.querySelector('.jhtv-synopsis');
                    return summary.getBoundingClientRect().bottom <= node.getBoundingClientRect().bottom
                        && summary.clientHeight >= 3 * parseFloat(getComputedStyle(summary).fontSize);
                });
                assert.ok(within, 'Le titre et les trois lignes du résumé ne sont pas coupés par le bandeau');
            }
            await home.getByRole('button', {name:`Ouvrir : ${item.Name}`, exact:true}).first().click();
            const detailHero = page.locator('.jhtv-details .jhtv-hero');
            await detailHero.waitFor();
            assert.ok((await detailHero.boundingBox()).height >= 1080 * 0.43, 'Le bandeau des fiches reste inchangé');
            assert.deepEqual(errors, []);
            console.log('Bandeau compact uniquement sur l’accueil : 35 %, titres et résumés longs lisibles en 720p et 1080p.');
            return;
        }
        if (homeBackdropMode) {
            const home = page.locator('.jhtv:has(.jhtv-shelf)');
            const currentArt = home.locator('.jhtv-backdrop-current');
            const settings = home.getByRole('button', {name:'Personnaliser l’accueil'});
            const dialog = page.getByRole('dialog');
            const toggle = dialog.getByRole('button', {name:'Fond d’écran dynamique', exact:true});
            const save = dialog.getByRole('button', {name:'Enregistrer', exact:true});
            const first = home.getByRole('button', {name:`Ouvrir : ${item.Name}`, exact:true}).first();
            const second = home.getByRole('button', {name:`Ouvrir : ${secondFilm.Name}`, exact:true});
            const preferenceKey = `jellyh:home-sections:v1:${sid}:${uid}`;
            const backdropRequests = () => artRequests.filter(r => r.path.includes('/images/backdrop')).length;
            const isAnthracite = node => getComputedStyle(node).backgroundColor === 'rgb(36, 36, 36)';
            await currentArt.waitFor({timeout:4000});
            await settings.focus();
            await page.keyboard.press('Enter');
            assert.equal(await toggle.getAttribute('aria-pressed', {timeout:3000}), 'true', 'Le décor animé reste la valeur par défaut');
            await toggle.focus();
            await page.keyboard.press('Enter');
            await page.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { bubbles:true, cancelable:true, keyCode:10009 })));
            await dialog.waitFor({state:'hidden'});
            assert.ok(await currentArt.isVisible(), 'Retour annule le changement');
            await page.keyboard.press('Enter');
            await toggle.focus();
            await page.keyboard.press('Enter');
            await save.focus();
            await page.keyboard.press('Enter');
            await dialog.waitFor({state:'hidden'});
            await page.waitForFunction(() => getComputedStyle(document.querySelector('.jhtv:has(.jhtv-shelf)')).backgroundColor === 'rgb(36, 36, 36)');
            assert.ok(await home.evaluate(isAnthracite), 'Le fond est anthracite');
            assert.equal(await home.locator('.jhtv-shade').count(), 0, 'Pas de dégradé sur le fond uni');
            const before = backdropRequests();
            await first.focus();
            await page.keyboard.press('ArrowRight');
            assert.equal(await home.locator('.jhtv-title').textContent(), secondFilm.Name);
            await second.locator('img').evaluate(img => img.decode());
            assert.equal(await home.locator('.jhtv-backdrop-layer').count(), 0, 'Aucune image de fond après déplacement du focus');
            await page.reload();
            await second.waitFor();
            assert.ok(await home.evaluate(isAnthracite), 'Le fond uni persiste au rechargement');
            assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).backdrop, preferenceKey), false);
            await second.focus();
            assert.equal(backdropRequests(), before, 'Pas de requête de fond sur accueil désactivé');
            await page.keyboard.press('ArrowLeft');
            await first.focus();
            await page.keyboard.press('Enter');
            const details = page.locator('.jhtv-details');
            await details.locator('.jhtv-backdrop-current').waitFor({timeout:4000});
            await page.goBack();
            await settings.click();
            assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
            await toggle.click();
            await save.click();
            await second.focus();
            await page.waitForFunction(() => document.querySelector('.jhtv-shelf')?.closest('.jhtv').querySelector('.jhtv-backdrop-current')?.src.includes('tag=background-second'));
            assert.deepEqual(errors, []);
            console.log('Fond de l’accueil : annulation TV, anthracite, affiches intactes, choix persistant, fiches inchangées et décor réactivé.');
            return;
        }
        if (homeSectionsMode) {
            const home = page.locator('.jhtv:has(.jhtv-shelf)');
            const nextUpRow = home.locator('.jhtv-row').filter({ has:page.getByRole('heading', {name:'À suivre',exact:true}) });
            assert.ok(await home.getByRole('heading', {name:'Ajouts récents',exact:true}).isVisible(), 'La requête NextUp lente ne doit pas retarder l’accueil');
            allowNextUp();
            await nextUpRow.waitFor({timeout:5000});
            assert.equal(nextUpRequests.at(-1)?.userid, uid);
            assert.equal(nextUpRequests.at(-1)?.enableresumable, 'false');
            assert.equal(await nextUpRow.getByRole('button').count(), 1, 'Pas de doublon avec Reprendre');
            assert.deepEqual((await home.locator('.jhtv-row h2').allTextContents()).slice(0,3), ['Reprendre la lecture','À suivre','Ajouts récents']);
            await nextUpRow.getByRole('button', {name:'Ouvrir : Épisode suivant'}).focus();
            await page.keyboard.press('Enter');
            await page.waitForURL(new RegExp(nextUp.Id));
            await page.locator('.jhtv-details .jhtv-title').filter({hasText:nextUp.SeriesName}).waitFor();
            await page.goBack();
            await nextUpRow.waitFor({timeout:5000});

            const settings = home.getByRole('button', {name:'Personnaliser l’accueil'});
            await settings.focus();
            await page.keyboard.press('Enter');
            const dialog = page.getByRole('dialog',{name:'Options de l’accueil'});
            await dialog.waitFor();
            const nextToggle = dialog.getByRole('button',{name:'À suivre',exact:true});
            assert.equal(await nextToggle.getAttribute('aria-pressed'), 'true');
            await nextToggle.focus();
            await page.keyboard.press('Enter');
            assert.equal(await nextToggle.getAttribute('aria-pressed'), 'false');
            await page.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { bubbles:true, cancelable:true, keyCode:10009 })));
            await dialog.waitFor({state:'hidden'});
            assert.ok(await nextUpRow.isVisible(), 'Retour annule le brouillon');
            assert.ok(await settings.evaluate(node => document.activeElement === node), 'Retour restitue le focus au menu');

            await page.keyboard.press('Enter');
            await nextToggle.focus();
            await page.keyboard.press('Enter');
            await dialog.getByRole('button',{name:'Enregistrer'}).focus();
            await page.keyboard.press('Enter');
            await nextUpRow.waitFor({state:'hidden'});
            const requestsBeforeReload = nextUpRequests.length;
            await page.reload();
            await page.locator('.jhtv-row').filter({has:page.getByRole('heading',{name:'Ajouts récents',exact:true})}).waitFor();
            await settings.click();
            assert.equal(await nextToggle.getAttribute('aria-pressed'), 'false', 'Le choix est enregistré après relance');
            assert.equal(nextUpRequests.length, requestsBeforeReload, 'Pas de requête pour un bloc désactivé');
            await nextToggle.click();
            await dialog.getByRole('button',{name:'Enregistrer'}).click();
            await nextUpRow.waitFor({timeout:5000});
            assert.deepEqual(errors, []);
            console.log('Accueil : NextUp Jellyfin, ouverture de l’épisode, retour, choix TV, annulation et persistance vérifiés.');
            return;
        }
        if (motionMode) {
            await page.locator('.jhtv-menu').getByRole('link',{name:filmLibrary.Name}).click();
            const lib = page.locator('.jhtv-library');
            const cards = lib.locator('.jhtv-card');
            await cards.first().waitFor();
            await page.waitForFunction(() => [...document.querySelectorAll('.jhtv-library img')].some(i => i.src.includes('tag=motion-first') && i.complete && i.naturalWidth && getComputedStyle(i).opacity === '1'));
            const first = lib.locator('img[src*="tag=motion-first"]');
            const widthOf = image => new URL(image, page.url()).searchParams.get('maxWidth');
            const visible = locator => locator.evaluate(e => getComputedStyle(e).display !== 'none' && getComputedStyle(e).opacity !== '0');
            const slowRequested = page.waitForRequest(r => r.url().includes('tag=slow'), {timeout:3000});
            slowRequested.catch(() => {});
            await cards.first().focus();
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('ArrowRight');
            assert.equal(await lib.locator('.jhtv-title').textContent(), 'slow', 'Le texte et la sélection répondent sans délai');
            assert.ok(await visible(first), 'Le décor précédent doit rester visible pendant le chargement');
            await slowRequested;
            assert.ok(!artRequests.some(r => /^skip-/.test(r.tag || '')), 'Pas de téléchargement des décors survolés rapidement');
            assert.equal(widthOf(await cards.first().locator('img').getAttribute('src')), '240');
            assert.equal(widthOf(await first.getAttribute('src')), '960');
            unblockImage();
            const next = lib.locator('img[src*="tag=slow"]');
            await page.waitForFunction(() => [...document.querySelectorAll('.jhtv-library img')].some(i => i.src.includes('tag=slow') && getComputedStyle(i).opacity === '1'), null, {timeout:3000});
            const transition = el => getComputedStyle(el).transitionDuration;
            assert.notEqual(await next.evaluate(transition), '0s', 'Les décors changent en fondu');
            await page.emulateMedia({reducedMotion:'reduce'});
            assert.equal(await next.evaluate(transition), '0s', 'Le réglage système de mouvements réduits est respecté');
            await page.keyboard.press('ArrowRight');
            await page.waitForResponse(r => r.url().includes('tag=missing'), {timeout:3000});
            assert.ok(await visible(next), 'Une image manquante ne fait pas clignoter le fond');
            assert.deepEqual(errors, []);
            console.log('Transitions : décor maintenu, 2 décors survolés ignorés, tailles adaptées, fondu et mouvement réduit vérifiés.');
            return;
        }
        if (process.env.JELLYH_ART_TEST || process.env.JELLYH_HEADER_TEST) {
            const homePoster = process.env.JELLYH_ART_TEST ? await page.locator('.jhtv-shelf .jhtv-card img').first().getAttribute('src', {timeout:3000}) : null;
            const libLink = page.locator('.jhtv-menu').getByRole('link', {name:filmLibrary.Name});
            await libLink.click();
            const lib = page.locator('.jhtv-library');
            const poster = lib.locator('.jhtv-grid .jhtv-card img').first();
            await lib.locator('.jhtv-grid .jhtv-card').first().waitFor();
            if (process.env.JELLYH_ART_TEST) {
                const cabinetPoster = await poster.getAttribute('src');
                const viewArt = url => ({ type:new URL(url).pathname.split('/').filter(Boolean).at(-1), tag:new URL(url).searchParams.get('tag') });
                assert.deepEqual([viewArt(homePoster), viewArt(cabinetPoster)], [{type:'Primary',tag:'poster-tag'},{type:'Primary',tag:'poster-tag'}], 'Les vignettes film utilisent Primary avec son propre tag');
                const background = lib.locator('.jhtv-backdrop-current');
                await background.waitFor({state:'attached'});
                assert.match(await background.getAttribute('src'), /\/Backdrop(?:\/0)?\?/i);
                const ratio = await poster.evaluate(img => img.clientWidth / img.clientHeight);
                assert.ok(Math.abs(ratio - 2/3) < 0.06, `Affiche portrait 2:3 (ratio ${ratio})`);
                const fallback = lib.getByRole('button', {name:missingPoster.Name}).locator('img');
                await fallback.scrollIntoViewIfNeeded();
                await fallback.evaluate(async img => {
                    if (!img.complete || !img.src.includes('tag=fallback')) {
                        await new Promise((resolve, reject) => {
                            const timeout = setTimeout(() => reject(new Error('Vignette de secours non chargée')), 3000);
                            img.addEventListener('load', () => { clearTimeout(timeout); resolve(); }, { once:true });
                        });
                    }
                });
                assert.deepEqual(viewArt(await fallback.getAttribute('src')), {type:'Thumb',tag:'fallback'});
            } else {
                const header = page.locator('.skinHeader:not(.osdHeader)').first();
                assert.equal(await header.count(), 1, 'Le bandeau doit rester dans le DOM pour Jellyfin');
                assert.equal(await header.isVisible(), false, 'Le bandeau Jellyfin ne doit pas recouvrir la médiathèque');
                assert.equal(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--qa-server-branding').trim()), '', 'Le CSS serveur ne doit pas atteindre les écrans JellyH');
                const link = lib.getByRole('button', {name:'Accueil'});
                await link.click({trial:true, timeout:3000});
                await lib.locator('.jhtv-sort').click({trial:true, timeout:3000});
                await lib.locator('.jhtv-card').first().click();
                await page.locator('.jhtv-details').waitFor();
                assert.equal(await header.isVisible(), false, 'Bandeau masqué aussi sur la fiche JellyH');
                await page.evaluate(() => { location.hash = '#/search'; });
                await page.locator('.jhtv-search .jhtv-key').first().waitFor({timeout:5000});
                assert.equal(await header.isVisible(), false, 'Bandeau masqué aussi sur la recherche JellyH');
                await page.evaluate(() => { location.hash = '#/mypreferenceshome'; });
                await page.waitForURL(/mypreferenceshome/);
                await page.waitForFunction(() => getComputedStyle(document.querySelector('.skinHeader').parentElement).display !== 'none');
                await page.waitForFunction(() => getComputedStyle(document.body).getPropertyValue('--qa-server-branding').trim() === 'enabled');
                await page.locator('.homeScreenSettingsContainer .viewOrderList .viewItem').first().waitFor({state:'attached',timeout:5000});
            }
            assert.deepEqual(errors, []);
            console.log(process.env.JELLYH_ART_TEST ? 'Affiches portrait, vignette de secours et fond Backdrop vérifiés dans JellyH.' : 'Bandeau natif masqué dans JellyH, menu cliquable, bandeau natif rétabli dans les réglages.');
            return;
        }
        if (process.env.JELLYH_HOME_TEST) {
            const rows = page.locator('.jhtv-shelf .jhtv-row');
            await rows.nth(3).waitFor({ state:'attached', timeout:5000 });
            for (let i=1; i<await rows.count(); i++) await page.keyboard.press('ArrowDown');
            assert.match(await page.locator('.jhtv-title').textContent(), /Ajout docs/);
            assert.ok(await page.locator('.jhtv-shelf').evaluate(e => e.scrollTop > 0), 'Bas déroule réellement les rangées');
            await page.keyboard.press('ArrowLeft');
            assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Accueil');
            await page.keyboard.press('ArrowRight');
            assert.match(await page.evaluate(() => document.activeElement.textContent), /Ajout docs/);
            for (let i=1; i<await rows.count(); i++) await page.keyboard.press('ArrowUp');
            await page.waitForFunction(title => document.querySelector('.jhtv-shelf')?.scrollTop === 0 && document.querySelector('.jhtv-title')?.textContent === title, item.Name, {timeout:3000});
            assert.deepEqual(errors, []);
            console.log('Accueil : rangées des médiathèques, défilement dans les deux sens et retour du menu à la dernière affiche vérifiés.');
            return;
        }
        if (process.env.JELLYH_SEARCH_TEST) {
            await page.evaluate(() => { location.hash = '#/search'; });
            await page.locator('.jhtv-search .jhtv-key').first().waitFor({timeout:8000});
            await page.keyboard.type('Star');
            assert.equal(await page.locator('.jhtv-search .jhtv-query').textContent(), 'STAR', 'frappe physique non retranscrite');
            await page.locator('.jhtv-results .jhtv-card').first().waitFor({timeout:8000});
            assert.equal(await page.locator('.jhtv-results .jhtv-card').count(), 2, 'résultats de recherche physique');
            assert.ok(searchQueries.some(q => q.searchterm === 'STAR'), 'recherche physique non transmise au serveur');
            await page.keyboard.press('Backspace');
            assert.equal(await page.locator('.jhtv-search .jhtv-query').textContent(), 'STA', 'retour arrière physique inefficace');
            await page.keyboard.press('Escape');
            await page.waitForFunction(() => !location.hash.includes('/search'), null, {timeout:5000});
            console.log('Recherche au clavier physique : frappe, transmission, retour arrière et sortie Échap vérifiés.');
            return;
        }
        if (process.env.JELLYH_INFO_TEST) {
            await page.evaluate(id => { location.hash = '#/details?id=' + id; }, item.Id);
            await page.locator('.jhtv-details .jhtv-title').filter({hasText:item.Name}).waitFor({timeout:8000});
            await page.getByRole('button', {name:'Infos média'}).click();
            const info = page.locator('.jhtv-info');
            await info.waitFor();
            const txt = await info.textContent();
            for (const bit of ['MKV','3.0 Go','8000 kb/s','H264','1920×1080','23.976 i/s','Français','AAC','2 canaux','SRT','fichier externe','/media/Films/test.mkv']) {
                assert.ok(txt.includes(bit), `infos média manquantes : ${bit}`);
            }
            await page.keyboard.press('Escape');
            await info.waitFor({state:'hidden'});
            await page.getByRole('button', {name:'Supprimer', exact:true}).first().click();
            const modal = page.locator('.jhtv-confirm');
            await modal.waitFor();
            const toggle = modal.getByRole('button', {name:/Supprimer aussi le fichier/});
            await toggle.click();
            assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
            await modal.getByRole('button', {name:'Supprimer', exact:true}).click();
            await page.waitForFunction(() => true, null, {timeout:3000}).catch(()=>{});
            assert.equal(deletes.length, 1, 'requête DELETE non reçue');
            assert.ok(/deletemedia=true/i.test(String(deletes[0])), `deleteMedia absent : ${deletes[0]}`);
            await page.waitForFunction(() => !location.hash.includes('details'), null, {timeout:6000});
            console.log('Infos média (conteneur, pistes, chemin) et suppression avec fichier : vérifiés.');
            return;
        }
        if (process.env.JELLYH_SORT_TEST) {
            await page.getByRole('link', {name:filmLibrary.Name}).click();
            const sort = page.locator('.jhtv-sort');
            await sort.waitFor({timeout:8000});
            await page.locator('.jhtv-library .jhtv-card').first().waitFor();
            const libraryUrl = page.url();
            const menu = page.locator('.jhtv-sortpanel');
            const active = s => page.evaluate(selector => document.activeElement.matches(selector), s);
            await page.locator('.jhtv-library .jhtv-card').first().focus();
            await page.keyboard.press('ArrowUp');
            assert.ok(await active('.jhtv-sort'), 'Haut mène au bouton Trier');
            await page.keyboard.press('Enter');
            await menu.waitFor();
            await page.keyboard.press('ArrowDown');
            await page.keyboard.press('ArrowDown'); // Date de sortie, puis Année dans la bibliothèque Films.
            await page.keyboard.press('Enter');
            await page.waitForFunction(() => document.querySelector('.jhtv-sort')?.textContent.includes('Année'));
            assert.ok(!await menu.isVisible(), 'Choisir Année doit fermer le panneau, pas laisser un panneau visible avec un focus hors du panneau');
            assert.ok(await active('.jhtv-sort'), 'Le bouton Trier doit reprendre le focus');
            assert.ok(catalog.some(p => p.sortby === 'ProductionYear,SortName'), JSON.stringify(catalog));
            for (const key of ['tizen', 'Escape', 'ArrowLeft', 'close']) {
                await page.keyboard.press('Enter');
                await menu.waitFor();
                if (key === 'tizen') await page.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { bubbles:true, cancelable:true, keyCode:10009 })));
                else if (key === 'close') await menu.getByRole('button', {name:'Fermer'}).click();
                else await page.keyboard.press(key);
                assert.ok(!await menu.isVisible(), `Le panneau doit se fermer avec ${key}`);
                assert.equal(page.url(), libraryUrl, 'Retour ferme le panneau, sans quitter la médiathèque');
                assert.ok(await active('.jhtv-sort'), `Le bouton Trier doit retrouver le focus après ${key}`);
            }
            await page.keyboard.press('ArrowRight');
            assert.ok(await active('.jhtv-dir'), 'Le sens du tri doit être atteignable à droite');
            await page.keyboard.press('Enter');
            await page.waitForFunction(() => document.querySelector('.jhtv-sort')?.textContent.includes('▼'));
            assert.ok(catalog.some(p => p.sortorder === 'Descending'));
            await page.keyboard.press('ArrowDown');
            assert.ok(await active('.jhtv-library .jhtv-card'), 'Bas permet de revenir aux affiches');
            await page.keyboard.press('Enter');
            await page.locator('.jhtv-details').waitFor();
            await page.goBack();
            await page.locator('.jhtv-library').waitFor();
            assert.deepEqual(errors, []);
            console.log('Tri : sélection, focus, sorties Retour Tizen/Échap/Gauche/Fermer, sens et navigation vers la fiche vérifiés.');
            return;
        }
        await page.getByRole('link', {name:'Films du serveur test'}).waitFor();
        await page.keyboard.press('Enter');
        await page.waitForURL(/details\?id=/);
        await page.locator('.jhtv-details').waitFor({timeout:5000});
        await page.locator('.jhtv-shelf').waitFor({state:'hidden',timeout:5000});
        await page.goBack();
        await page.locator('.jhtv:has(.jhtv-shelf) .jhtv-title').filter({ hasText:'Film de validation' }).waitFor();
        assert.deepEqual(errors, []);
        console.log('Build Tizen : accueil, requêtes de catalogue, navigation vers la fiche Jellyfin et retour vérifiés avec un serveur simulé.');
    } finally { await browser.close(); }
})().catch(err => {console.error(err); process.exitCode = 1;});
