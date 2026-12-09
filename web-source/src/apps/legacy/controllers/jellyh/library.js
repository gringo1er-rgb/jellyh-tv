import { appRouter } from 'components/router/appRouter';
import ServerConnections from 'lib/jellyfin-apiclient/ServerConnections';
import { el, keyName, gridNav, heroPanel, setHero, posterCard } from './jellyhKit.mjs';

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
        const userId = api.getCurrentUserId();
        this.api = api;
        let parentId = this.params.topParentId || this.params.parentId;
        let rootName = '';
        if (!parentId && this.params.collectionType) {
            try {
                const views = await api.getUserViews({ userId });
                const v = (views.Items || []).find(x => x.CollectionType === this.params.collectionType);
                if (v) { parentId = v.Id; rootName = v.Name; }
            } catch (e) { /* rendu vide ci-dessous */ }
        } else if (parentId) {
            try { const root = await api.getItem(userId, parentId); rootName = root.Name; } catch (e) { /* idem */ }
        }

        let items = [];
        if (parentId) {
            try {
                const res = await api.getItems(userId, {
                    parentId, recursive: false, sortBy: 'SortName', sortOrder: 'Ascending',
                    limit: 1000, fields: 'PrimaryImageAspectRatio,Overview,ProductionYear,Status,OfficialRating',
                    imageTypeLimit: 2, enableImageTypes: 'Primary,Thumb,Backdrop'
                });
                items = res.Items || [];
            } catch (e) { /* idem */ }
        }

        if (!this.alive) return;
        const shell = el('div', 'jhtv jhtv-library');
        const panel = heroPanel();
        panel.kicker.textContent = rootName || 'MEDIATHEQUE';
        const gridWrap = el('div', 'jhtv-gridwrap');
        const grid = el('div', 'jhtv-grid');
        gridWrap.append(grid);
        shell.append(panel.backdrop, panel.shade, panel.hero, gridWrap);

        const nodes = items.map(item => {
            const card = posterCard(item, api, 360);
            card.onclick = () => this.open(item);
            card.onfocus = () => setHero(panel, item, api, rootName || 'MEDIATHEQUE');
            grid.append(card);
            return card;
        });

        if (!items.length) {
            panel.title.textContent = 'Rien à afficher';
            panel.synopsis.textContent = 'Ce dossier est vide ou inaccessible.';
        } else {
            setHero(panel, items[0], api, rootName || 'MEDIATHEQUE');
        }

        const nav = key => gridNav(grid, nodes, item => this.open(item))(key);
        shell.addEventListener('keydown', event => {
            const key = keyName(event);
            if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter'].includes(key)) return;
            event.preventDefault();
            event.stopPropagation();
            if (nodes.length) nav(key);
        }, true);

        this.view.replaceChildren(shell);
        nodes[0]?.focus();
    }

    open(item) {
        if (item.IsFolder && !['Movie', 'Series', 'Episode', 'Season'].includes(item.Type)) {
            appRouter.show(`list?parentId=${item.Id}`);
        } else {
            appRouter.showItem(item);
        }
    }
}
