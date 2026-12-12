import { appRouter } from 'components/router/appRouter';
import ServerConnections from 'lib/jellyfin-apiclient/ServerConnections';
import { el, keyName, gridNav, heroPanel, setHero, posterCard} from './jellyhKit.mjs';
import { buildMenu, getUserViews, backButton, loupeButton, loupeKeys } from './shell.js';

const SORTS = [
    ['Titre', 'SortName'],
    ['Année', 'ProductionYear'],
    ['Date d’ajout', 'DateCreated'],
    ['Première diffusion', 'PremiereDate'],
    ['Note', 'CommunityRating'],
    ['Durée', 'Runtime'],
    ['Studio', 'Studio']
];
// Comme le client web officiel, les tris proposés dépendent du type de médiathèque :
// films → date de sortie (PremiereDate) ; séries → sortie du dernier épisode (EndDate)
// et date d'ajout du dernier épisode (DateLastContentAdded, mise à jour par le serveur
// quand un épisode arrive — la date du dossier Série, elle, ne bouge pas).
// Les valeurs composées (…,SortName) reprennent les départages du client officiel.
const SORTS_BY_TYPE = {
    movies: [
        ['Titre', 'SortName'],
        ['Date de sortie', 'PremiereDate,SortName'],
        ['Année', 'ProductionYear,SortName'],
        ['Date d’ajout', 'DateCreated,SortName'],
        ['Note', 'CommunityRating,SortName'],
        ['Durée', 'Runtime'],
        ['Studio', 'Studio']
    ],
    tvshows: [
        ['Titre', 'SortName'],
        ['Sortie du dernier épisode', 'EndDate,SortName'],
        ['Date d’ajout du dernier épisode', 'DateLastContentAdded,SortName'],
        ['Date d’ajout de la série', 'DateCreated,SortName'],
        ['Première diffusion', 'PremiereDate,SortName'],
        ['Note', 'CommunityRating,SortName'],
        ['Durée', 'Runtime'],
        ['Studio', 'Studio']
    ]
};
function sortsFor(collectionType) {
    return SORTS_BY_TYPE[collectionType] || SORTS;
}
const DEFAULT_SORT = { by: 'SortName', label: 'Titre', dir: 'Ascending' };

// Le tri survit aux rechargements (le scan « tirer pour actualiser » recharge la page) :
// il est stocké par serveur, utilisateur et médiathèque, pas en mémoire.
function sortKey(api, userId, parentId) {
    return `jellyh-sort-${api.serverId()}-${userId}-${parentId}`;
}
function matchSort(sorts, saved) {
    const head = String(saved.by || '').split(',')[0];
    return sorts.find(([, by]) => by === saved.by) || sorts.find(([, by]) => by.split(',')[0] === head);
}
function loadSort(api, userId, parentId, sorts) {
    if (!parentId) return { ...DEFAULT_SORT };
    try {
        const saved = JSON.parse(localStorage.getItem(sortKey(api, userId, parentId)) || 'null');
        const hit = saved && matchSort(sorts, saved);
        if (hit && ['Ascending', 'Descending'].includes(saved.dir)) {
            return { by: hit[1], label: hit[0], dir: saved.dir };
        }
    } catch (e) { /* stockage indisponible ou corrompu */ }
    return { ...DEFAULT_SORT };
}
function saveSort(api, userId, parentId, sort) {
    if (!parentId) return;
    try { localStorage.setItem(sortKey(api, userId, parentId), JSON.stringify(sort)); } catch (e) { /* stockage plein */ }
}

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
        let collectionType = this.params.collectionType || '';
        if (!parentId && this.params.collectionType) {
            const views = await getUserViews(api, userId);
            const v = views.find(x => x.CollectionType === this.params.collectionType);
            if (v) { parentId = v.Id; rootName = v.Name; }
        } else if (parentId) {
            try { const root = await api.getItem(userId, parentId); rootName = root.Name; collectionType = collectionType || root.CollectionType || ''; } catch (e) { /* vide */ }
        }
        this.parentId = parentId;
        this.sorts = sortsFor(collectionType);
        this.sort = loadSort(api, userId, parentId, this.sorts);

        const shell = el('div', 'jhtv jhtv-shell jhtv-library');
        const panel = heroPanel();
        const content = el('div', 'jhtv-content');
        const gridWrap = el('div', 'jhtv-gridwrap');
        const grid = el('div', 'jhtv-grid');
        const sortBtn = el('button', 'jhtv-btn jhtv-sort');
        sortBtn.type = 'button';
        sortBtn.setAttribute('aria-haspopup', 'dialog');
        sortBtn.setAttribute('aria-expanded', 'false');
        const dirBtn = el('button', 'jhtv-btn jhtv-dir');
        dirBtn.type = 'button';
        const back = backButton();
        panel.actions.append(back, sortBtn, dirBtn);
        content.append(panel.hero, gridWrap);
        gridWrap.append(grid);
        shell.append(panel.backdrop, panel.shade, content);
        const loupe = loupeButton();
        shell.append(loupe);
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
        const closeSort = () => {
            if (!sortPanel) return;
            sortPanel.remove();
            sortPanel = null;
            sortBtn.setAttribute('aria-expanded', 'false');
            sortBtn.focus();
        };
        const applySort = (sort) => {
            closeSort();
            this.sort = sort;
            this.reSort(grid, panel, rootName, refreshButtons);
        };
        const flipSort = () => applySort({ ...this.sort, dir: this.sort.dir === 'Ascending' ? 'Descending' : 'Ascending' });
        const openSort = () => {
            if (sortPanel) { closeSort(); return; }
            sortPanel = el('div', 'jhtv-sortpanel');
            sortPanel.setAttribute('role', 'dialog');
            sortPanel.setAttribute('aria-label', 'Trier la médiathèque');
            sortBtn.setAttribute('aria-expanded', 'true');
            const opts = [
                ...this.sorts.map(([name, by]) => ({
                    name: `${name === this.sort.label ? '● ' : '   '}${name}`,
                    act: () => applySort({ ...this.sort, by, label: name })
                })),
                {
                    name: this.sort.dir === 'Ascending' ? 'Sens : Z → A' : 'Sens : A → Z',
                    act: flipSort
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
            btns[Math.max(0, this.sorts.findIndex(([, by]) => by === this.sort.by))].focus();
        };
        sortBtn.onclick = openSort;
        dirBtn.onclick = flipSort;

        shell.addEventListener('keydown', event => {
            const key = keyName(event);
            if (sortPanel && ([27,10009,461].includes(event.keyCode) || ['Escape','Back','BrowserBack','GoBack','ArrowLeft','ArrowRight'].includes(key))) {
                event.preventDefault();
                event.stopPropagation();
                closeSort();
                return;
            }
            if (!['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'Enter'].includes(key)) return;
            event.preventDefault();
            event.stopPropagation();
            const active = document.activeElement;
            if (loupeKeys(loupe, event, key, active, { menuNodes, left: dirBtn })) return;
            if (sortPanel) {
                const btns = sortPanel.__btns;
                const i = btns.indexOf(active);
                if (i < 0) btns[0].focus();
                else if (key === 'ArrowUp') btns[(i - 1 + btns.length) % btns.length].focus();
                else if (key === 'ArrowDown') btns[(i + 1) % btns.length].focus();
                else if (key === 'Enter' && !event.repeat) active.click();
                return;
            }
            if (menuNodes.includes(active)) {
                if (key === 'ArrowRight') ((this.lastContent?.isConnected && this.lastContent) || this.gridNodes?.[0] || sortBtn).focus();
                else menuHandler(key);
                return;
            }
            if (active === back || active === sortBtn || active === dirBtn) {
                if (key === 'Enter' && !event.repeat) active.click();
                else if (key === 'ArrowLeft') (active === back ? menuNodes[0] : active === sortBtn ? back : sortBtn).focus();
                else if (key === 'ArrowRight' && active !== dirBtn) (active === back ? sortBtn : dirBtn).focus();
                else if (key === 'ArrowDown' && this.gridNodes?.length) this.gridNodes[0].focus();
                return;
            }
            if (this.gridNav) {
                const i = this.gridNodes.indexOf(active);
                const cols = this.gridNav.measure();
                if (key === 'ArrowUp' && i >= 0 && i < cols) { sortBtn.focus(); return; }
                if (key === 'ArrowLeft' && i >= 0 && i % cols === 0) { this.lastContent = active; menuNodes[0]?.focus(); return; }
                const r = this.gridNav.handle(key);
                if (r === 'ArrowLeft') menuNodes[0].focus();
                else if (key !== 'Enter') this.lastContent = document.activeElement;
            }
        }, true);

        (this.gridNodes?.[0] || sortBtn).focus();
    }

    async reSort(grid, panel, rootName, refreshButtons) {
        saveSort(this.api, this.userId, this.parentId, this.sort);
        const changed = await this.fetchInto(grid, panel, rootName);
        if (!changed) return;
        refreshButtons();
        if (document.activeElement === document.body) this.gridNodes?.[0]?.focus();
    }

    async fetchInto(grid, panel, rootName) {
        const request = this.sortRequest = (this.sortRequest || 0) + 1;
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
        if (!this.alive || request !== this.sortRequest) return false;
        const focusedIndex = this.gridNodes?.indexOf(document.activeElement) ?? -1;
        grid.replaceChildren();
        const nodes = items.map(item => {
            const card = posterCard(item, this.api);
            card.onclick = () => this.open(item);
            card.onfocus = () => setHero(panel, item, this.api, rootName || 'MEDIATHEQUE');
            grid.append(card);
            return card;
        });
        this.gridNodes = nodes;
        this.gridNav = nodes.length ? gridNav(grid, nodes, item => this.open(item)) : null;
        if (!items.length) {
            panel.showBackdrop('');
            panel.title.textContent = 'Rien à afficher';
            panel.synopsis.textContent = 'Ce dossier est vide ou inaccessible.';
        } else {
            setHero(panel, items[0], this.api, rootName || 'MEDIATHEQUE');
        }
        if (focusedIndex >= 0) nodes[Math.min(focusedIndex, nodes.length - 1)]?.focus();
        return true;
    }

    open(item) {
        if (item.IsFolder && !['Movie', 'Series', 'Episode', 'Season'].includes(item.Type)) {
            appRouter.show(`list?parentId=${item.Id}`);
        } else {
            appRouter.showItem(item);
        }
    }
}
