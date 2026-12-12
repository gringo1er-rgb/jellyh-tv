import { appRouter } from 'components/router/appRouter';
import ServerConnections from 'lib/jellyfin-apiclient/ServerConnections';
import { el, keyName, gridNav, posterCard} from './jellyhKit.mjs';
import { buildMenu, backButton } from './shell.js';

const ROWS = [
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
    ['A', 'Z', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
    ['Q', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'M'],
    ['W', 'X', 'C', 'V', 'B', 'N', 'Ë', 'Œ', '-'],
    ['⌫', 'Espace', 'Effacer', 'Rechercher']
];

export default class JellyHSearch {
    constructor(view) {
        this.view = view;
        this.alive = true;
        this.query = '';
        this.view.addEventListener('viewdestroy', () => { this.alive = false; });
        this.load();
    }

    async load() {
        const api = ServerConnections.currentApiClient();
        this.api = api;
        const userId = api.getCurrentUserId();
        this.userId = userId;

        const shell = el('div', 'jhtv jhtv-shell jhtv-search');
        const backdrop = el('div', 'jhtv-shade jhtv-flat');
        const content = el('div', 'jhtv-content');
        shell.append(backdrop, content);
        this.view.replaceChildren(shell);

        const { menu, nodes: menuNodes, handler: menuHandler } = await buildMenu(api, userId, 'Rechercher');
        if (!this.alive) return;
        shell.append(menu);

        const query = el('div', 'jhtv-query', 'Tapez un titre…');
        const back = backButton();
        const top = el('div', 'jhtv-searchtop');
        top.append(back, query);
        const kb = el('div', 'jhtv-keyboard');
        const results = el('div', 'jhtv-results');
        content.append(top, kb, results);

        const keyNodes = [];
        for (const row of ROWS) {
            const r = el('div', 'jhtv-kbrow');
            const rowNodes = row.map(k => {
                const b = el('button', 'jhtv-key', k);
                b.type = 'button';
                b.__row = keyNodes.length;
                b.onclick = () => this.press(k, query, results);
                r.append(b);
                return b;
            });
            keyNodes.push(rowNodes);
            kb.append(r);
        }
        let pos = { r: 0, c: 0 };
        const focusKey = () => {
            const row = keyNodes[pos.r];
            pos.c = Math.min(pos.c, row.length - 1);
            row[pos.c].focus();
        };

        shell.addEventListener('keydown', event => {
            const key = keyName(event);
            if (!['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'Enter'].includes(key)) return;
            event.preventDefault();
            event.stopPropagation();
            const active = document.activeElement;
            if (menuNodes.includes(active)) {
                if (key === 'ArrowRight') focusKey();
                else menuHandler(key);
                return;
            }
            if (active === back) {
                if (key === 'ArrowLeft') menuNodes[0]?.focus();
                else if (key === 'ArrowRight' || key === 'ArrowDown') focusKey();
                else if (key === 'Enter') back.click();
                return;
            }
            const inKb = kb.contains(active);
            if (inKb) {
                if (key === 'Enter') { active.click(); return; }
                if (key === 'ArrowLeft') pos.c = Math.max(0, pos.c - 1);
                else if (key === 'ArrowRight') pos.c = pos.c + 1;
                else if (key === 'ArrowUp') { if (pos.r === 0) { back.focus(); return; } pos.r = pos.r - 1; }
                else if (key === 'ArrowDown') {
                    if (this.resultNav && this.resultNodes.length) { this.resultNodes[0].focus(); return; }
                    pos.r = Math.min(keyNodes.length - 1, pos.r + 1);
                }
                if (key === 'ArrowRight' && pos.c >= keyNodes[pos.r].length) {
                    if (this.resultNav && this.resultNodes.length) { this.resultNodes[0].focus(); return; }
                    pos.c = keyNodes[pos.r].length - 1;
                }
                pos.r = Math.max(0, Math.min(keyNodes.length - 1, pos.r));
                focusKey();
                return;
            }
            if (this.resultNav && this.resultNodes.includes(active)) {
                if (key === 'ArrowLeft' && this.resultNav.handle(key) === 'ArrowLeft') { pos = { r: keyNodes.length - 1, c: 0 }; focusKey(); return; }
                if (key === 'ArrowUp' && this.resultNodes.indexOf(active) < this.resultNav.cols) { focusKey(); return; }
                this.resultNav.handle(key);
            }
        }, true);

        menuNodes[0]?.focus();
    }

    press(k, query, results) {
        if (k === '⌫') this.query = this.query.slice(0, -1);
        else if (k === 'Espace') this.query += ' ';
        else if (k === 'Effacer') this.query = '';
        else if (k === 'Rechercher') { this.run(results); return; }
        else this.query += k;
        query.textContent = this.query || 'Tapez un titre…';
    }

    async run(results) {
        if (!this.query.trim()) return;
        results.replaceChildren();
        this.resultNav = null;
        this.resultNodes = [];
        let items = [];
        try {
            const res = await this.api.getSearchHints({ searchTerm: this.query.trim(), limit: 60 });
            items = (res.SearchHints || [])
                .filter(h => ['Movie', 'Series', 'Episode'].includes(h.Type))
                .map(h => ({
                    Id: h.Id, Name: h.SeriesName && h.Type === 'Episode' ? `${h.SeriesName} — ${h.Name}` : h.Name,
                    Type: h.Type, ProductionYear: h.ProductionYear,
                    ImageTags: h.PrimaryImageTag ? { Primary: h.PrimaryImageTag } : {},
                    Overview: ''
                }));
        } catch (e) { /* pas de résultat */ }
        if (!this.alive) return;
        const label = el('h2', 'jhtv-gridlabel', items.length ? `${items.length} résultat(s)` : 'Aucun résultat');
        const grid = el('div', 'jhtv-grid');
        results.append(label, grid);
        const nodes = items.map(item => {
            const card = posterCard(item, this.api);
            card.onclick = () => appRouter.show(`details?id=${item.Id}&serverId=${this.api.serverId()}`);
            grid.append(card);
            return card;
        });
        this.resultNodes = nodes;
        this.resultNav = nodes.length ? gridNav(grid, nodes, item => appRouter.show(`details?id=${item.Id}&serverId=${this.api.serverId()}`)) : null;
        nodes[0]?.focus();
    }
}
