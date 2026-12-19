import { appRouter } from 'components/router/appRouter';
import { playbackManager } from 'components/playback/playbackmanager';
import ServerConnections from 'lib/jellyfin-apiclient/ServerConnections';
import { el, keyName, gridNav, heroPanel, setHero, posterCard, appendCardImage, imageWidth, isPlayed} from './jellyhKit.mjs';
import { buildMenu, backButton, loupeButton, loupeKeys } from './shell.js';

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
        try { item = await api.getItem(userId, this.params.id); } catch (e) {
            // Titre supprimé du disque ou de la médiathèque mais encore cité par l’accueil :
            // sans cette page la vue reste vide et l’application paraît figée.
            if (!this.alive) return;
            this.renderMissing();
            return;
        }
        if (!this.alive) return;
        this.item = item;

        const shell = el('div', 'jhtv jhtv-shell jhtv-details');
        const panel = heroPanel();
        this.panelRef = panel;
        setHero(panel, item, api, item.Type === 'Series' ? 'SERIE' : item.Type === 'Season' ? 'SAISON' : item.Type === 'Episode' ? 'EPISODE' : 'FILM');

        const play = el('button', 'jhtv-btn jhtv-btn-play');
        const resumable = item.UserData?.PlaybackPositionTicks > 0;
        play.textContent = resumable ? 'Reprendre' : (item.Type === 'Series' ? 'Lecture' : 'Lire');
        play.onclick = () => this.play(item);
        panel.actions.append(backButton(), play);
        if (item.UserData && ['Movie', 'Episode', 'Season', 'Series'].includes(item.Type)) {
            const state = el('button', 'jhtv-playstate');
            state.type = 'button';
            const paint = () => {
                // Pour les séries et saisons, Jellyfin ne marque jamais IsPlayed : la vraie information est le décompte d’épisodes non vus.
                const remaining = item.UserData.UnplayedItemCount;
                const played = ['Season', 'Series'].includes(item.Type)
                    ? (typeof remaining === 'number' && remaining >= 0 ? remaining === 0 : isPlayed(item.UserData))
                    : isPlayed(item.UserData);
                state.textContent = played ? 'Vu' : 'Non vu';
                state.classList.toggle('is-played', played);
                state.setAttribute('aria-label', played ? 'Marquer comme non vu' : 'Marquer comme vu');
            };
            state.onclick = async () => {
                const now = Date.now();
                if (state.busy || now - (state.lastToggle || 0) < 400) return;
                state.lastToggle = now;
                state.busy = true;
                try {
                    const played = ['Season', 'Series'].includes(item.Type)
                        ? (typeof item.UserData.UnplayedItemCount === 'number' && item.UserData.UnplayedItemCount >= 0 ? item.UserData.UnplayedItemCount === 0 : isPlayed(item.UserData))
                        : isPlayed(item.UserData);
                    if (played) await this.api.markUnplayed(this.userId, item.Id);
                    else await this.api.markPlayed(this.userId, item.Id);
                    // Le marquage en cascade (série/saison) est recalculé côté serveur : relire l’élément plutôt que supposer.
                    try { const fresh = await this.api.getItem(this.userId, this.params.id); if (fresh?.UserData) item.UserData = fresh.UserData; } catch (e) { item.UserData.Played = !played; }
                    paint();
                } catch (e) { /* le serveur n’a pas changé d’avis */ }
                state.busy = false;
            };
            paint();
            panel.actions.append(state);
        }
        // Clients mobiles : téléchargement direct (onglet Téléchargements d'Android), jamais visible sur TV.
        if (window.JELLYH_DL && window.JELLYH_DL.can && window.JELLYH_DL.can(item)) {
            const dl = el('button', 'jhtv-btn', 'Télécharger');
            dl.type = 'button';
            dl.onclick = () => { window.JELLYH_DL.start(item); dl.disabled = true; dl.textContent = 'Ajouté'; };
            panel.actions.append(dl);
        }

        if (item.Type === 'Movie' && item.TrailerIds?.length) {
            const trailer = el('button', 'jhtv-btn', 'Bande-annonce');
            trailer.onclick = () => this.playById(item.TrailerIds[0]);
            panel.actions.append(trailer);
        }

        const body = el('div', 'jhtv-gridwrap');
        const content = el('div', 'jhtv-content');
        content.append(panel.hero, body);
        shell.append(panel.backdrop, panel.shade, content);
        const loupe = loupeButton();
        shell.append(loupe);

        const focusables = [...panel.actions.querySelectorAll('button')];
        let menuPack = null;
        shell.addEventListener('keydown', event => {
            const key = keyName(event);
            if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter'].includes(key)) return;
            const active = document.activeElement;
            if (loupeKeys(loupe, event, key, active, {
                menuNodes: menuPack ? menuPack.nodes : [],
                left: focusables[focusables.length - 1]
            })) return;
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
            if (this.castNodes && this.castNodes.includes(active)) {
                if (key === 'ArrowUp') focusables[0].focus();
                else if (key !== 'Enter') this.castNav.handle(key);
                return;
            }
            if (inGrid && this.gridNav) {
                if (key === 'ArrowUp' && this.gridNodes && this.gridNodes.indexOf(active) >= 0 && this.gridNodes.indexOf(active) < this.gridNav.cols) { focusables[0].focus(); return; }
                const r = this.gridNav.handle(key);
                if (r === 'ArrowLeft') menuPack?.nodes[0]?.focus();
                else if (r === 'ArrowDown' && this.castNodes) { this.castNodes[0].focus(); this.castNodes[0].scrollIntoView({ block: 'nearest' }); }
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

        if (item.Type === 'Series') { try { await this.loadSeasons(item, body, focusables); } catch (e) { /* médiathèque en cours de purge */ } }
        else if (item.Type === 'Season' || item.Type === 'Episode') { try { await this.loadEpisodes(item, body, focusables); } catch (e) { /* idem */ } }
        try { await this.loadCast(item, body, focusables); } catch (e) { /* idem */ }
        play.focus();
    }

    renderMissing() {
        const shell = el('div', 'jhtv jhtv-shell jhtv-details');
        const content = el('div', 'jhtv-content');
        const hero = el('section', 'jhtv-hero');
        hero.append(
            el('div', 'jhtv-kicker', 'JELLYH'),
            el('h1', 'jhtv-title', 'Titre indisponible'),
            el('p', 'jhtv-synopsis', "Ce titre n’est plus disponible sur le serveur ; il a peut-être été supprimé de la médiathèque.")
        );
        const actions = el('div', 'jhtv-actions');
        const back = backButton();
        actions.append(back);
        hero.append(actions);
        content.append(hero);
        shell.append(content);
        this.view.replaceChildren(shell);
        back.focus();
    }

    async loadCast(item, body) {
        const people = (item.People || []).filter(p => p.Type === 'Actor' && p.Name).slice(0, 24);
        if (!people.length) return;
        const label = el('h2', 'jhtv-gridlabel', 'Distribution');
        const row = el('div', 'jhtv-cast');
        body.append(label, row);
        const nodes = people.map(person => {
            const card = el('button', 'jhtv-actor');
            card.type = 'button';
            card.setAttribute('aria-label', `${person.Name}${person.Role ? ` — ${person.Role}` : ''}`);
            const face = el('div', 'jhtv-face');
            const faceId = person.ItemId || person.Id;
            if (faceId && person.PrimaryImageTag) {
                const img = el('img');
                img.alt = '';
                img.loading = 'lazy';
                img.src = this.api.getScaledImageUrl(faceId, { type: 'Primary', tag: person.PrimaryImageTag, maxWidth: 260, quality: 82 });
                img.onerror = () => img.remove();
                face.append(img);
            }
            if (!face.firstChild) {
                const initials = person.Name.split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
                face.append(el('span', 'jhtv-face-initials', initials || '?'));
            }
            card.append(face, el('span', 'jhtv-actor-name', person.Name), el('span', 'jhtv-actor-role', person.Role || ''));
            row.append(card);
            return card;
        });
        const nav = gridNav(row, nodes, () => {});
        if (!this.gridNav) { this.gridNodes = nodes; this.gridNav = nav; }
        else { this.castNodes = nodes; this.castNav = nav; }
    }

    async loadSeasons(series, body, focusables) {
        const res = await this.api.getItems(this.userId, { parentId: series.Id, includeItemTypes: 'Season', sortBy: 'ParentIndexNumber,IndexNumber', recursive: false, imageTypeLimit: 1, fields: 'PrimaryImageAspectRatio' });
        if (!this.alive) return;
        const seasons = res.Items || [];
        if (!seasons.length) return;
        const label = el('h2', 'jhtv-gridlabel', 'Saisons');
        const grid = el('div', 'jhtv-grid');
        body.append(label, grid);
        const open = season => appRouter.show(appRouter.getRouteUrl(season, { context: 'home' }));
        const nodes = seasons.map(season => {
            const card = posterCard(season, this.api);
            card.onclick = () => open(season);
            card.onfocus = () => setHero(this.panelRef, season, this.api, 'SAISON');
            grid.append(card);
            return card;
        });
        this.gridNodes = nodes;
        this.gridNav = gridNav(grid, nodes, open);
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
        const open = ep => appRouter.show(appRouter.getRouteUrl(ep, { context: 'home' }));
        const nodes = episodes.map(ep => {
            const card = el('button', 'jhtv-card jhtv-episode');
            card.type = 'button';
            card.__item = ep;
            const thumb = el('div', 'jhtv-thumb');
            if (ep.ImageTags?.Primary) {
                appendCardImage(thumb, [[ep.Id, 'Primary', ep.ImageTags.Primary]], (id, type, tag) => this.api.getScaledImageUrl(id, { type, tag, maxWidth: imageWidth('landscape'), quality: 78 }));
            }
            thumb.append(el('span', 'jhtv-card-name', `E${ep.IndexNumber} · ${ep.Name}`));
            if (ep.UserData?.PlaybackPositionTicks > 0) {
                const bar = el('div', 'jhtv-progress');
                const fill = el('span');
                fill.style.width = `${Math.min(100, ep.UserData.PlayedPercentage || 0)}%`;
                bar.append(fill);
                thumb.append(bar);
            } else if (isPlayed(ep.UserData)) {
                thumb.append(el('span', 'jhtv-check', '✓'));
            }
            card.append(thumb);
            card.onclick = () => open(ep);
            grid.append(card);
            return card;
        });
        this.gridNodes = nodes;
        this.gridNav = gridNav(grid, nodes, open);
    }

    async play(item) {
        if (item.Type === 'Series') {
            // « Lecture » sur une série reprend à l'épisode suivant non vu, calculé par le serveur.
            // /Items n'accepte PAS SeriesId (ignoré silencieusement → n'importe quelle vidéo de la
            // bibliothèque pouvait être lancée) : passer par /Shows/NextUp, repli sur le 1er épisode.
            try {
                const res = await this.api.getNextUpEpisodes({ userId: this.userId, seriesId: item.Id, limit: 1 });
                const next = (res.Items || [])[0];
                if (next) { this.playEpisode(next); return; }
            } catch (e) { /* repli sur le premier épisode */ }
            try {
                const res = await this.api.getEpisodes(item.Id, { userId: this.userId, limit: 1, fields: 'PrimaryImageAspectRatio,Overview' });
                const first = (res.Items || [])[0];
                if (first) { this.playEpisode(first); return; }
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
