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

// Filtre de type de la recherche : le choix est retenu d'une page à l'autre
// (localStorage, jamais en mémoire : les clients rechargent la vue au scan).
const TYPES = [['Tout', ''], ['Films', 'Movie'], ['Séries', 'Series'], ['Épisodes', 'Episode']];
const TYPE_KEY = 'jellyh-search-type';

export default class JellyHSearch {
    constructor(view) {
        this.view = view;
        this.alive = true;
        this.query = '';
        try { this.typeFilter = localStorage.getItem(TYPE_KEY) || ''; } catch (e) { this.typeFilter = ''; }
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
        const chips = el('div', 'jhtv-chips');
        const chipNodes = TYPES.map(([label, val]) => {
            const b = el('button', 'jhtv-chip', label);
            b.type = 'button';
            b.__val = val;
            b.setAttribute('aria-pressed', String(val === this.typeFilter));
            b.onclick = () => {
                this.typeFilter = val;
                try { localStorage.setItem(TYPE_KEY, val); } catch (e) { /* stockage indisponible */ }
                chipNodes.forEach(x => x.setAttribute('aria-pressed', String(x.__val === val)));
                if (this.query.trim()) this.run(results);
            };
            chips.append(b);
            return b;
        });
        content.append(top, chips, kb, results);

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
            // Sortie de la recherche : Retour Samsung (10009), webOS (461) ou Échap,
            // de n'importe où dans la page, sans jamais rester coincé sur le clavier.
            if (key === 'Escape' || key === 'Back' || event.keyCode === 10009 || event.keyCode === 461) {
                event.preventDefault();
                event.stopPropagation();
                // history brut : appRouter.back() attend un viewshow que la page
                // React de recherche n'émet jamais (blocage du rail et du retour).
                if (window.history.length > 1) {
                    window.history.back();
                } else {
                    appRouter.show('home');
                }
                return;
            }
            // Clavier physique (clients desktop) : lettres, chiffres, ponctuation,
            // espace et retour arrière tapent directement, recherche lancée après une courte pause.
            if (!event.ctrlKey && !event.metaKey && !event.altKey && typeof event.key === 'string'
                && (event.key.length === 1 || event.key === 'Backspace')) {
                event.preventDefault();
                event.stopPropagation();
                let ch = event.key;
                if (ch !== 'Backspace' && /[a-z]/.test(ch)) ch = ch.toUpperCase();
                this.press(ch === 'Backspace' ? '⌫' : ch, query, results);
                clearTimeout(this.typeTimer);
                this.typeTimer = setTimeout(() => { if (this.alive && this.query.trim()) this.run(results); }, 350);
                return;
            }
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
            if (chips.contains(active)) {
                const ci = chipNodes.indexOf(active);
                if (key === 'ArrowLeft') {
                    if (ci === 0) { menuNodes[0]?.focus(); return; }
                    chipNodes[ci - 1].focus();
                }
                else if (key === 'ArrowRight') chipNodes[Math.min(chipNodes.length - 1, ci + 1)].focus();
                else if (key === 'ArrowDown') focusKey();
                else if (key === 'ArrowUp') back.focus();
                else if (key === 'Enter' && !event.repeat) active.click();
                return;
            }
            const inKb = kb.contains(active);
            if (inKb) {
                if (key === 'Enter') { active.click(); return; }
                if (key === 'ArrowLeft') {
                    // Depuis la première colonne, Flèche gauche sort du clavier vers le rail.
                    if (pos.c === 0) { (menuNodes[0] || back).focus(); return; }
                    pos.c = pos.c - 1;
                }
                else if (key === 'ArrowRight') pos.c = pos.c + 1;
                else if (key === 'ArrowUp') { if (pos.r === 0) { chipNodes[0].focus(); return; } pos.r = pos.r - 1; }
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
                .filter(h => !this.typeFilter || h.Type === this.typeFilter)
                .map(h => ({
                    Id: h.Id, Name: h.SeriesName && h.Type === 'Episode' ? `${h.SeriesName} — ${h.Name}` : h.Name,
                    Type: h.Type, ProductionYear: h.ProductionYear,
                    ImageTags: h.PrimaryImageTag ? { Primary: h.PrimaryImageTag } : {},
                    Overview: ''
                }));
        } catch (e) { /* pas de résultat */ }
        if (!this.alive) return;
        const typeName = (TYPES.find(t => t[1] === this.typeFilter) || TYPES[0])[0];
        const label = el('h2', 'jhtv-gridlabel',
            items.length ? `${items.length} résultat(s) · ${typeName}` : `Aucun résultat · ${typeName}`);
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
