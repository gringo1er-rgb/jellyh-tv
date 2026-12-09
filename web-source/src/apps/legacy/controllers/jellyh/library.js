import { appRouter } from 'components/router/appRouter';
import ServerConnections from 'lib/jellyfin-apiclient/ServerConnections';
import { el, keyName, gridNav, heroPanel, setHero, posterCard } from './jellyhKit.mjs';
import { buildMenu, getUserViews } from './shell.js';

const SORTS = [
    ['Titre', 'SortName'],
    ['Année', 'ProductionYear'],
    ['Date d’ajout', 'DateCreated'],
    ['Première diffusion', 'PremiereDate'],
    ['Note', 'CommunityRating'],
    ['Durée', 'Runtime'],
    ['Studio', 'Studio']
];
const sortMemory = new Map();

export default class JellyHLibrary {
    constructor(view, params) {
        this.view = view;
        this.params = params || {};
        this.alive = true;
        this.view.addEventListener('viewdestroy', () => { this.alive = false; });
        this.load();
    }

    async load() {
        const api = ServerConnections.currentApiClient();
        this.api = api;
        const userId = api.getCurrentUserId();
        this.userId = userId;
        let parentId = this.params.topParentId || this.params.parentId;
        let rootName = '';
        if (!parentId && this.params.collectionType) {
            const views = await getUserViews(api, userId);
            const v = views.find(x => x.CollectionType === this.params.collectionType);
            if (v) { parentId = v.Id; rootName = v.Name; }
        } else if (parentId) {
            try { const root = await api.getItem(userId, parentId); rootName = root.Name; } catch (e) { /* vide */ }
        }
        this.parentId = parentId;
        this.sort = sortMemory.get(parentId) || { by: 'SortName', label: 'Titre', dir: 'Ascending' };

        const shell = el('div', 'jhtv jhtv-shell jhtv-library');
        const panel = heroPanel();
        const content = el('div', 'jhtv-content');
        const gridWrap = el('div', 'jhtv-gridwrap');
        const grid = el('div', 'jhtv-grid');
        const sortBtn = el('button', 'jhtv-btn jhtv-sort');
        sortBtn.type = 'button';
        const dirBtn = el('button', 'jhtv-btn jhtv-dir');
        dirBtn.type = 'button';
        panel.actions.append(sortBtn, dirBtn);
        content.append(panel.hero, gridWrap);
        gridWrap.append(grid);
        shell.append(panel.backdrop, panel.shade, content);
        this.view.replaceChildren(shell);

        const { menu, nodes: menuNodes, handler: menuHandler } = await buildMenu(api, userId, rootName);
        if (!this.alive) return;
        shell.append(menu);

        const refreshButtons = () => {
            sortBtn.textContent = `Trier : ${this.sort.label} ${this.sort.dir === 'Ascending' ? '▲' : '▼'}`;
            dirBtn.textContent = this.sort.dir === 'Ascending' ? 'A → Z' : 'Z → A';
        };
        refreshButtons();
        await this.fetchInto(grid, panel, rootName);
        if (!this.alive) return;
        refreshButtons();

        let sortPanel = null;
        const closeSort = () => { if (sortPanel) { sortPanel.remove(); sortPanel = null; } };
        const openSort = () => {
            if (sortPanel) { closeSort(); return; }
            sortPanel = el('div', 'jhtv-sortpanel');
            const opts = [
                ...SORTS.map(([name, by]) => ({
                    name: `${name === this.sort.label ? '● ' : '   '}${name}`,
                    act: () => { this.sort = { ...this.sort, by, label: name }; this.reSort(grid, panel, rootName, refreshButtons); }
                })),
                {
                    name: this.sort.dir === 'Ascending' ? 'Sens : Z → A' : 'Sens : A → Z',
                    act: () => { this.sort.dir = this.sort.dir === 'Ascending' ? 'Descending' : 'Ascending'; this.reSort(grid, panel, rootName, refreshButtons); }
                },
                { name: 'Fermer', act: closeSort }
            ];
            const btns = opts.map(o => {
                const b = el('button', 'jhtv-sortopt', o.name);
                b.type = 'button';
                b.onclick = o.act;
                sortPanel.append(b);
                return b;
            });
            shell.append(sortPanel);
            sortPanel.__btns = btns;
            btns[Math.max(0, SORTS.findIndex(([, by]) => by === this.sort.by))].focus();
        };
        sortBtn.onclick = openSort;
        dirBtn.onclick = () => { this.sort.dir = this.sort.dir === 'Ascending' ? 'Descending' : 'Ascending'; this.reSort(grid, panel, rootName, refreshButtons); };

        shell.addEventListener('keydown', event => {
            const key = keyName(event);
            if (!['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'Enter'].includes(key)) return;
            event.preventDefault();
            event.stopPropagation();
            const active = document.activeElement;
            if (sortPanel) {
                const btns = sortPanel.__btns;
                const i = btns.indexOf(active);
                if (key === 'ArrowUp' && i > 0) btns[i - 1].focus();
                else if (key === 'ArrowDown' && i >= 0 && i < btns.length - 1) btns[i + 1].focus();
                else if (key === 'Enter' && i >= 0) active.click();
                else if (key === 'ArrowLeft') { closeSort(); menuNodes[0]?.focus(); }
                return;
            }
            if (menuNodes.includes(active)) {
                if (key === 'ArrowRight') (this.lastContent || this.gridNodes?.[0] || sortBtn).focus();
                else menuHandler(key);
                return;
            }
            if (active === sortBtn || active === dirBtn) {
                if (key === 'Enter') active.click();
                else if (key === 'ArrowLeft' || key === 'ArrowRight') menuNodes[0].focus();
                else if (key === 'ArrowDown' && this.gridNodes?.length) this.gridNodes[0].focus();
                return;
            }
            if (this.gridNav) {
                const i = this.gridNodes.indexOf(active);
                if (key === 'ArrowUp' && i >= 0 && i < this.gridNav.cols) { sortBtn.focus(); return; }
                const r = this.gridNav.handle(key);
                if (r === 'ArrowLeft') menuNodes[0].focus();
                else if (key !== 'Enter') this.lastContent = document.activeElement;
            }
        }, true);

        (this.gridNodes?.[0] || sortBtn).focus();
    }

    async reSort(grid, panel, rootName, refreshButtons) {
        sortMemory.set(this.parentId, this.sort);
        grid.replaceChildren();
        await this.fetchInto(grid, panel, rootName);
        refreshButtons();
        this.gridNodes?.[0]?.focus();
    }

    async fetchInto(grid, panel, rootName) {
        let items = [];
        if (this.parentId) {
            try {
                const res = await this.api.getItems(this.userId, {
                    parentId: this.parentId, recursive: false,
                    sortBy: this.sort.by, sortOrder: this.sort.dir,
                    limit: 1000, fields: 'PrimaryImageAspectRatio,Overview,ProductionYear,Status,OfficialRating',
                    imageTypeLimit: 2, enableImageTypes: 'Primary,Thumb,Backdrop'
                });
                items = res.Items || [];
            } catch (e) { /* vide */ }
        }
        const nodes = items.map(item => {
            const card = posterCard(item, this.api, 360);
            card.onclick = () => this.open(item);
            card.onfocus = () => setHero(panel, item, this.api, rootName || 'MEDIATHEQUE');
            grid.append(card);
            return card;
        });
        this.gridNodes = nodes;
        this.gridNav = nodes.length ? gridNav(grid, nodes, item => this.open(item)) : null;
        if (!items.length) {
            panel.title.textContent = 'Rien à afficher';
            panel.synopsis.textContent = 'Ce dossier est vide ou inaccessible.';
        } else {
            setHero(panel, items[0], this.api, rootName || 'MEDIATHEQUE');
        }
    }

    open(item) {
        if (item.IsFolder && !['Movie', 'Series', 'Episode', 'Season'].includes(item.Type)) {
            appRouter.show(`list?parentId=${item.Id}`);
        } else {
            appRouter.showItem(item);
        }
    }
}
