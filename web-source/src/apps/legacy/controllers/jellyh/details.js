import { appRouter } from 'components/router/appRouter';
import { playbackManager } from 'components/playback/playbackmanager';
import ServerConnections from 'lib/jellyfin-apiclient/ServerConnections';
import { el, keyName, gridNav, heroPanel, setHero, posterCard } from './jellyhKit.mjs';
import { buildMenu } from './shell.js';

export default class JellyHDetails {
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
        let item;
        try { item = await api.getItem(userId, this.params.id); } catch (e) { return; }
        if (!this.alive) return;
        this.item = item;

        const shell = el('div', 'jhtv jhtv-shell jhtv-details');
        const panel = heroPanel();
        this.panelRef = panel;
        setHero(panel, item, api, item.Type === 'Series' ? 'SERIE' : item.Type === 'Season' ? 'SAISON' : item.Type === 'Episode' ? 'EPISODE' : 'FILM');
        panel.backdrop.classList.add('jhtv-blurred');

        const play = el('button', 'jhtv-btn jhtv-btn-play');
        const resumable = item.UserData?.PlaybackPositionTicks > 0;
        play.textContent = resumable ? 'Reprendre' : (item.Type === 'Series' ? 'Lecture' : 'Lire');
        play.onclick = () => this.play(item);
        panel.actions.append(play);

        if (item.Type === 'Movie' && item.TrailerIds?.length) {
            const trailer = el('button', 'jhtv-btn', 'Bande-annonce');
            trailer.onclick = () => this.playById(item.TrailerIds[0]);
            panel.actions.append(trailer);
        }

        const body = el('div', 'jhtv-gridwrap');
        const content = el('div', 'jhtv-content');
        content.append(panel.hero, body);
        shell.append(panel.backdrop, panel.shade, content);

        const focusables = [play, ...panel.actions.querySelectorAll('.jhtv-btn')];
        let menuPack = null;
        shell.addEventListener('keydown', event => {
            const key = keyName(event);
            if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter'].includes(key)) return;
            const active = document.activeElement;
            if (menuPack && menuPack.nodes.includes(active)) {
                event.preventDefault();
                event.stopPropagation();
                if (key === 'ArrowRight') focusables[0].focus();
                else menuPack.handler(key);
                return;
            }
            const inGrid = body.contains(active);
            if (key === 'Enter' && !inGrid) return;
            event.preventDefault();
            event.stopPropagation();
            if (inGrid && this.gridNav) {
                if (key === 'ArrowUp' && this.gridNodes && this.gridNodes.indexOf(active) >= 0 && this.gridNodes.indexOf(active) < this.gridNav.cols) { focusables[0].focus(); return; }
                const r = this.gridNav.handle(key);
                if (r === 'ArrowLeft') menuPack?.nodes[0]?.focus();
                return;
            }
            const i = focusables.indexOf(active);
            if (key === 'Enter') focusables[i]?.click();
            if (key === 'ArrowLeft') { if (i <= 0) menuPack?.nodes[0]?.focus(); else focusables[i - 1]?.focus(); }
            if (key === 'ArrowRight') focusables[Math.min(focusables.length - 1, i + 1)]?.focus();
            if (key === 'ArrowDown' && this.gridNav) this.gridNav.handle('ArrowDown');
        }, true);

        this.view.replaceChildren(shell);
        menuPack = await buildMenu(api, userId, null);
        if (!this.alive) return;
        shell.append(menuPack.menu);

        if (item.Type === 'Series') await this.loadSeasons(item, body, focusables);
        else if (item.Type === 'Season' || item.Type === 'Episode') await this.loadEpisodes(item, body, focusables);
        play.focus();
    }

    async loadSeasons(series, body, focusables) {
        const res = await this.api.getItems(this.userId, { parentId: series.Id, includeItemTypes: 'Season', sortBy: 'ParentIndexNumber,IndexNumber', recursive: false, imageTypeLimit: 1, fields: 'PrimaryImageAspectRatio' });
        if (!this.alive) return;
        const seasons = res.Items || [];
        if (!seasons.length) return;
        const label = el('h2', 'jhtv-gridlabel', 'Saisons');
        const grid = el('div', 'jhtv-grid');
        body.append(label, grid);
        const nodes = seasons.map(season => {
            const card = posterCard({ ...season, Name: season.Name }, this.api, 300);
            card.onclick = () => appRouter.show(`details?id=${season.Id}&serverId=${this.api.serverId()}`);
            card.onfocus = () => setHero(this.panelRef, season, this.api, 'SAISON');
            grid.append(card);
            return card;
        });
        this.gridNodes = nodes;
        this.gridNav = gridNav(grid, nodes, () => {});
    }

    async loadEpisodes(anchor, body, focusables) {
        const seasonId = anchor.Type === 'Episode' ? anchor.SeasonId || anchor.ParentId : anchor.Id;
        const res = await this.api.getItems(this.userId, { parentId: seasonId, includeItemTypes: 'Episode', sortBy: 'IndexNumber', recursive: false, imageTypeLimit: 1, fields: 'PrimaryImageAspectRatio,Overview' });
        if (!this.alive) return;
        const episodes = res.Items || [];
        if (!episodes.length) return;
        const label = el('h2', 'jhtv-gridlabel', anchor.SeriesName ? `Épisodes — ${anchor.SeasonName || ''}` : 'Épisodes');
        const grid = el('div', 'jhtv-grid jhtv-grid-episodes');
        body.append(label, grid);
        const nodes = episodes.map(ep => {
            const card = el('button', 'jhtv-card jhtv-episode');
            card.type = 'button';
            card.__item = ep;
            const thumb = el('div', 'jhtv-thumb');
            if (ep.ImageTags?.Primary) {
                const img = el('img');
                img.alt = '';
                img.loading = 'lazy';
                img.src = this.api.getScaledImageUrl(ep.Id, { type: 'Primary', tag: ep.ImageTags.Primary, maxWidth: 480, quality: 85 });
                thumb.append(img);
            }
            thumb.append(el('span', 'jhtv-card-name', `E${ep.IndexNumber} · ${ep.Name}`));
            if (ep.UserData?.PlaybackPositionTicks > 0) {
                const bar = el('div', 'jhtv-progress');
                const fill = el('span');
                fill.style.width = `${Math.min(100, ep.UserData.PlayedPercentage || 0)}%`;
                bar.append(fill);
                thumb.append(bar);
            } else if (ep.UserData?.IsPlayed) {
                thumb.append(el('span', 'jhtv-check', '✓'));
            }
            card.append(thumb);
            card.onclick = () => this.play(ep);
            grid.append(card);
            return card;
        });
        this.gridNodes = nodes;
        this.gridNav = gridNav(grid, nodes, ep => this.play(ep));
    }

    async play(item) {
        if (item.Type === 'Series') {
            // Wholphin-like : "Lecture" sur une série reprend à l'épisode le plus avancé non vu
            try {
                const res = await this.api.getItems(this.userId, {
                    seriesId: item.Id, isVirtualUnaired: false, mediaTypes: 'Video',
                    isPlayed: false, limit: 1, recursive: true, sortBy: 'PremiereDate,DateCreated,IndexNumber', sortOrder: 'Ascending'
                });
                const next = (res.Items || [])[0];
                if (next) { this.playEpisode(next); return; }
            } catch (e) { /* retomber sur la lecture directe */ }
        }
        playbackManager.play({
            items: [item],
            parentId: item.ParentId,
            seriesId: item.SeriesId,
            startPositionTicks: item.UserData?.PlaybackPositionTicks || 0
        }).catch(() => {});
    }

    playEpisode(ep) {
        playbackManager.play({ items: [ep], parentId: ep.ParentId, seriesId: ep.SeriesId }).catch(() => {});
    }

    playById(id) {
        this.api.getItem(this.userId, id).then(item => this.play(item)).catch(() => {});
    }
}
