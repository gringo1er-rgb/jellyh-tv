const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
    const browser = await chromium.launch({ args: ['--no-sandbox'] });
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) errors.push(`${r.status()} ${r.url()}`); });
        await page.goto('http://127.0.0.1:18743/tests/preview.html');
        const title = page.locator('.jhtv-title');
        await title.getByText('Au-delà des marées', {exact:true}).or(title.filter({hasText:'Au-delà des marées'})).waitFor();
        const art = page.locator('.jhtv-backdrop-current');
        await art.waitFor();
        const initial = await art.getAttribute('src');
        const focus = () => page.evaluate(() => document.activeElement.textContent);
        assert.equal(await focus(), 'Au-delà des marées');
        await page.keyboard.press('Enter');
        assert.deepEqual(await page.evaluate(() => window.resumed), ['film-a', 200000000]);
        await page.keyboard.press('ArrowRight');
        assert.equal(await title.textContent(), 'Les lumières du soir');
        await page.waitForFunction(src => document.querySelector('.jhtv-backdrop-current')?.getAttribute('src') !== src, initial, {timeout:3000});
        assert.notEqual(await art.getAttribute('src'), initial);
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowLeft');
        assert.equal(await focus(), 'Accueil');
        await page.keyboard.press('ArrowRight');
        assert.equal(await focus(), 'Au-delà des marées');
        await page.keyboard.press('ArrowDown');
        assert.equal(await focus(), 'Passages secrets');
        await page.keyboard.press('Enter');
        await page.waitForURL(/details\?id=film-c/);
        await page.goBack();
        await page.waitForFunction(() => document.activeElement.textContent === 'Passages secrets');
        const rail = await page.locator('.jhtv-menu').boundingBox();
        const card = await page.locator('.jhtv-card').first().boundingBox();
        assert.ok(rail.x + rail.width < card.x);
        // --- Loupe de recherche (v0.4.13) ---
        const loupe = page.locator('.jhtv-loupe');
        await loupe.waitFor();
        const lb = await loupe.boundingBox();
        assert.ok(lb.y < 120, `loupe trop basse: y=${lb.y}`);
        assert.ok(lb.x + lb.width > 1280 - 160, `loupe pas à droite: x=${lb.x}`);
        assert.equal(await loupe.getAttribute('aria-label'), 'Rechercher un film');
        assert.ok((await loupe.innerHTML()).includes('svg'), 'la loupe doit être un SVG, pas un emoji');
        // accessible au D-pad : depuis le haut du rail, Flèche haut monte sur la loupe
        await page.evaluate(() => document.querySelector('.jhtv-link').focus());
        await page.keyboard.press('ArrowUp');
        assert.equal(await page.evaluate(() => document.activeElement.className), 'jhtv-loupe');
        await page.keyboard.press('ArrowDown');
        assert.equal(await focus(), 'Accueil');
        // clic : ouvre la recherche
        await loupe.click();
        assert.deepEqual(await page.evaluate(() => window.__routes), ['search']);
        assert.deepEqual(errors, []);
        if (process.env.PREVIEW_SCREENSHOT) await page.screenshot({path:process.env.PREVIEW_SCREENSHOT});
        console.log('Chromium 1280×720 : focus, décor, résumé, reprise, fiche et retour vérifiés sur catalogue de test.');
    } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
