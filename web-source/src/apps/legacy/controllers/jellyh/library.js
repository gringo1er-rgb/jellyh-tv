import { appRouter } from 'components/router/appRouter';
import ServerConnections from 'lib/jellyfin-apiclient/ServerConnections';
import { el, keyName, gridNav, heroPanel, setHero, posterCard, cancelSmoothScroll, scrollChildIntoView } from './jellyhKit.mjs';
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
const PAGE_SIZE = 48;
const number = new Intl.NumberFormat('fr-FR');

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
        this.pageStart = 0;
        this.pageColumn = 0;
        this.hasNextPage = false;
        this.view.addEventListener('viewdestroy', () => { this.alive = false; });
        this.view.addEventListener('viewbeforehide', event => {
            if (event.target === this.view && this.gridNodes) this.cancelPage();
        });
        this.view.addEventListener('viewshow', event => {
            if (event.target !== this.view || !event.detail?.isRestored || !this.returnCard) return;
            const card = this.returnCard;
            this.returnCard = null;
            if (!this.view.contains(card)) return;
            const restore = () => { if (this.view.contains(card) && !card.contains(document.activeElement)) this.focusCard(card); };
            restore();
            // La navigation clavier globale de Jellyfin restaure son dernier élément mémorisé (ex. un bouton
            // de page cliqué avant l'ouverture) juste après nous : on intercepte focusin tant que l'utilisateur n'agit pas.
            let restoring = false;
            const guard = event => {
                if (restoring || !this.view.contains(card)) return;
                if (event.target !== card && !card.contains(event.target)) {
                    restoring = true;
                    this.focusCard(card);
                    restoring = false;
                }
            };
            const timers = [setTimeout(restore, 0), setTimeout(restore, 60)];
            const disarm = () => {
                timers.forEach(clearTimeout);
                this.view.removeEventListener('focusin', guard, true);
                this.view.removeEventListener('keydown', disarm, true);
                this.view.removeEventListener('pointerdown', disarm, true);
            };
            this.view.addEventListener('focusin', guard, true);
            this.view.addEventListener('keydown', disarm, true);
            this.view.addEventListener('pointerdown', disarm, true);
            setTimeout(disarm, 250);
        });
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
        if (!this.alive) return;
        this.parentId = parentId;
        this.sorts = sortsFor(collectionType);
        this.sort = loadSort(api, userId, parentId, this.sorts);

        const shell = el('div', 'jhtv jhtv-shell jhtv-library');
        const panel = heroPanel();
        const content = el('div', 'jhtv-content');
        const gridWrap = el('div', 'jhtv-gridwrap');
        const grid = el('div', 'jhtv-grid');
        const pager = el('div', 'jhtv-pager');
        const status = el('p', 'jhtv-pagestatus');
        status.setAttribute('role', 'status');
        const controls = el('div', 'jhtv-pagebuttons');
        const previous = el('button', 'jhtv-btn', 'Page précédente');
        const next = el('button', 'jhtv-btn', 'Page suivante');
        const retry = el('button', 'jhtv-btn', 'Réessayer');
        for (const button of [previous, next, retry]) { button.type = 'button'; button.hidden = true; }
        controls.append(previous, next, retry);
        pager.append(status, controls);
        const sortBtn = el('button', 'jhtv-btn jhtv-sort');
        sortBtn.type = 'button';
        sortBtn.setAttribute('aria-haspopup', 'dialog');
        sortBtn.setAttribute('aria-expanded', 'false');
        const dirBtn = el('button', 'jhtv-btn jhtv-dir');
        dirBtn.type = 'button';
        const back = backButton();
        panel.actions.append(back, sortBtn, dirBtn);
        content.append(panel.hero, gridWrap, pager);
        gridWrap.append(grid);
        shell.append(panel.backdrop, panel.shade, content);
        const loupe = loupeButton();
        shell.append(loupe);
        this.view.replaceChildren(shell);

        const { menu, nodes: menuNodes, handler: menuHandler } = await buildMenu(api, userId, rootName);
        if (!this.alive) return;
        shell.append(menu);

        this.ui = { grid, gridWrap, panel, rootName, sortBtn, pager, status, previous, next, retry };
        this.refreshButtons = () => {
            sortBtn.textContent = `Trier : ${this.sort.label} ${this.sort.dir === 'Ascending' ? '▲' : '▼'}`;
            dirBtn.textContent = this.sort.dir === 'Ascending' ? 'A → Z' : 'Z → A';
        };
        this.refreshButtons();
        const focusCard = this.focusCard = card => {
            if (!card) return;
            card.focus({ preventScroll: true });
            // Les cartes dépassent souvent la hauteur du scrollport sur mobile : on ne défile
            // que si le haut de la carte est réellement hors vue (sinon 'nearest' mange le padding).
            const cr = card.getBoundingClientRect(), wr = gridWrap.getBoundingClientRect();
            if (cr.top < wr.top - 1 || cr.top > wr.bottom - 24) {
                scrollChildIntoView(gridWrap, card, { axis: 'y', padding: 20, duration: 200 });
            }
        };
        const turnPage = delta => {
            if (this.pageBusy || (delta < 0 ? !this.pageStart : !this.hasNextPage)) return;
            this.fetchInto(this.pageStart + delta * PAGE_SIZE, this.sort, delta < 0 ? 'previous' : 'next');
        };
        previous.onclick = () => turnPage(-1);
        next.onclick = () => turnPage(1);
        retry.onclick = () => {
            if (!this.pageBusy && this.failedPage) this.fetchInto(...this.failedPage);
        };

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
            this.fetchInto(0, sort, 'sort');
        };
        const flipSort = () => {
            const sort = this.requestedSort || this.sort;
            applySort({ ...sort, dir: sort.dir === 'Ascending' ? 'Descending' : 'Ascending' });
        };
        const openSort = () => {
            if (sortPanel) { closeSort(); return; }
            sortPanel = el('div', 'jhtv-sortpanel');
            sortPanel.setAttribute('role', 'dialog');
            sortPanel.setAttribute('aria-label', 'Trier la médiathèque');
            sortBtn.setAttribute('aria-expanded', 'true');
            const sort = this.requestedSort || this.sort;
            const opts = [
                ...this.sorts.map(([name, by]) => ({
                    name: `${name === sort.label ? '● ' : '   '}${name}`,
                    act: () => applySort({ ...sort, by, label: name })
                })),
                {
                    name: sort.dir === 'Ascending' ? 'Sens : Z → A' : 'Sens : A → Z',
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
            btns[Math.max(0, this.sorts.findIndex(([, by]) => by === sort.by))].focus();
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
                if (key === 'ArrowRight') ((this.lastContent?.isConnected && this.lastContent) || this.gridNodes?.[0] || (!retry.hidden && retry) || sortBtn).focus();
                else menuHandler(key);
                return;
            }
            const pageButtons = [previous, next, retry].filter(button => !button.hidden);
            if (active === back || active === sortBtn || active === dirBtn) {
                if (key === 'Enter' && !event.repeat) active.click();
                else if (key === 'ArrowLeft') (active === back ? menuNodes[0] : active === sortBtn ? back : sortBtn).focus();
                else if (key === 'ArrowRight' && active !== dirBtn) (active === back ? sortBtn : dirBtn).focus();
                else if (key === 'ArrowDown') focusCard(this.gridNodes?.[0] || (!retry.hidden && retry) || pageButtons[0]);
                return;
            }
            const pageIndex = pageButtons.indexOf(active);
            if (pageIndex >= 0) {
                if (key === 'Enter' && !event.repeat) active.click();
                else if (key === 'ArrowLeft') pageButtons[pageIndex - 1]?.focus();
                else if (key === 'ArrowRight') pageButtons[pageIndex + 1]?.focus();
                else if (key === 'ArrowUp') {
                    const row = this.lastRow();
                    focusCard(row[Math.min(this.pageColumn, row.length - 1)] || sortBtn);
                }
                return;
            }
            if (this.gridNav) {
                const i = this.gridNodes.indexOf(active);
                const cols = this.gridNav.measure();
                if (key === 'ArrowUp' && i >= 0 && i < cols) { sortBtn.focus(); return; }
                if (key === 'ArrowLeft' && i >= 0 && i % cols === 0) { this.lastContent = active; menuNodes[0]?.focus(); return; }
                if (key === 'ArrowDown' && i >= 0 && i >= this.gridNodes.length - this.lastRow().length && pageButtons.length) {
                    this.pageColumn = i % cols;
                    focusCard(!retry.hidden ? retry : !next.hidden ? next : previous);
                    return;
                }
                if (key === 'Enter' && event.repeat) return;
                const r = this.gridNav.handle(key);
                if (r === 'ArrowLeft') menuNodes[0].focus();
                else if (key !== 'Enter') this.lastContent = document.activeElement;
            }
        }, true);

        sortBtn.focus();
        this.fetchInto(0, this.sort, 'initial');
    }

    lastRow() {
        const nodes = this.gridNodes || [];
        if (!nodes.length) return [];
        const cols = this.gridNav.measure();
        return nodes.slice(nodes.length - ((nodes.length - 1) % cols + 1));
    }

    cancelPage() {
        if (!this.pageBusy) return;
        this.sortRequest += 1;
        this.pageBusy = false;
        this.requestedSort = this.sort;
        this.ui.pager.setAttribute('aria-busy', 'false');
        this.ui.status.textContent = this.failedPage ? 'Impossible de charger les titres.' : this.pageDescription;
    }

    async fetchInto(start, sort, origin) {
        const { grid, gridWrap, panel, rootName, sortBtn, pager, status, previous, next, retry } = this.ui;
        const focusAtStart = document.activeElement;
        const request = this.sortRequest = (this.sortRequest || 0) + 1;
        this.requestedSort = sort;
        this.pageBusy = true;
        pager.setAttribute('aria-busy', 'true');
        status.textContent = 'Chargement des titres…';
        let items = [];
        let total;
        try {
            if (this.parentId) {
                const res = await this.api.getItems(this.userId, {
                    parentId: this.parentId, recursive: false,
                    sortBy: sort.by, sortOrder: sort.dir, startIndex: start,
                    limit: PAGE_SIZE, enableTotalRecordCount: true,
                    fields: 'PrimaryImageAspectRatio,Overview,ProductionYear,Status,OfficialRating',
                    imageTypeLimit: 2, enableImageTypes: 'Primary,Thumb,Backdrop'
                });
                if (!Array.isArray(res.Items)) throw new TypeError('Invalid Jellyfin catalogue response');
                const seenIds = new Set();
                items = res.Items.slice(0, PAGE_SIZE).filter(item => !item?.Id || (!seenIds.has(item.Id) && (seenIds.add(item.Id), true)));
                total = res.TotalRecordCount;
            }
        } catch (_error) {
            if (!this.alive || request !== this.sortRequest) return;
            this.pageBusy = false;
            pager.setAttribute('aria-busy', 'false');
            this.failedPage = [start, sort, origin];
            status.textContent = 'Impossible de charger les titres.';
            retry.hidden = false;
            if (pager.contains(document.activeElement) || (origin === 'initial' && document.activeElement === sortBtn)) this.focusCard(retry);
            return;
        }
        if (!this.alive || request !== this.sortRequest) return;
        if (!items.length && start > 0 && Number.isSafeInteger(total) && total >= 0 && start >= total) {
            // Le catalogue a changé : recalculer une page valide, sans vider la grille.
            const lastStart = Math.floor(Math.max(0, total - 1) / PAGE_SIZE) * PAGE_SIZE;
            return this.fetchInto(lastStart, sort, origin);
        }
        this.pageBusy = false;
        pager.setAttribute('aria-busy', 'false');
        this.failedPage = null;
        const active = document.activeElement;
        const movesFocus = grid.contains(active) || pager.contains(active)
            || (origin === 'initial' && active === focusAtStart && active === sortBtn);
        retry.hidden = true;
        if (!items.length && origin === 'next' && start > this.pageStart) {
            this.hasNextPage = false;
            next.hidden = true;
            status.textContent = this.pageDescription = `${number.format(this.pageStart + 1)}–${number.format(this.pageStart + this.gridNodes.length)}`;
            if (movesFocus) this.focusCard(this.gridNodes[this.gridNodes.length - 1]);
            return;
        }
        this.sort = sort;
        this.refreshButtons();
        if (origin === 'sort') saveSort(this.api, this.userId, this.parentId, sort);
        this.pageStart = start;
        const end = start + items.length;
        const knownTotal = Number.isSafeInteger(total) && total >= end;
        this.hasNextPage = knownTotal ? end < total : items.length === PAGE_SIZE;
        previous.hidden = start === 0;
        next.hidden = !this.hasNextPage;
        status.textContent = this.pageDescription = items.length
            ? `${number.format(start + 1)}–${number.format(end)}${knownTotal ? ` sur ${number.format(total)}` : ''}`
            : 'Aucun titre';
        const fragment = document.createDocumentFragment();
        const nodes = items.map(item => {
            const card = posterCard(item, this.api);
            card.onclick = () => this.open(item);
            card.onfocus = () => setHero(panel, item, this.api, rootName || 'MÉDIATHÈQUE');
            fragment.append(card);
            return card;
        });
        grid.replaceChildren(fragment);
        cancelSmoothScroll(gridWrap);
        gridWrap.scrollTop = 0;
        this.gridNodes = nodes;
        this.lastContent = null;
        this.gridNav = nodes.length ? gridNav(grid, nodes, item => this.open(item)) : null;
        if (!items.length) {
            panel.showBackdrop('');
            panel.title.textContent = 'Rien à afficher';
            panel.meta.textContent = '';
            panel.synopsis.textContent = 'Ce dossier est vide.';
        }
        if (movesFocus) {
            const row = origin === 'previous' ? this.lastRow() : nodes.slice(0, this.gridNav?.cols || 1);
            const column = origin === 'previous' || origin === 'next' ? this.pageColumn : 0;
            this.focusCard(row[Math.min(column, row.length - 1)] || (previous.hidden ? sortBtn : previous));
        } else if (items.length) setHero(panel, items[0], this.api, rootName || 'MÉDIATHÈQUE');
    }

    open(item) {
        this.returnCard = this.gridNodes?.find(card => card.__item === item);
        this.cancelPage();
        if (item.IsFolder && !['Movie', 'Series', 'Episode', 'Season'].includes(item.Type)) {
            appRouter.show(`list?parentId=${item.Id}`);
        } else {
            appRouter.showItem(item);
        }
    }
}
