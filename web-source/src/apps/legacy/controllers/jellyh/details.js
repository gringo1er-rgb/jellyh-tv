import { appRouter } from 'components/router/appRouter';
import { playbackManager } from 'components/playback/playbackmanager';
import ServerConnections from 'lib/jellyfin-apiclient/ServerConnections';
import { el, keyName, gridNav, heroPanel, setHero, posterCard, appendCardImage, imageWidth, isPlayed, hasRealId, scrollChildIntoView, smoothScroll } from './jellyhKit.mjs';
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
        const policyPromise = api.getCurrentUser
            ? api.getCurrentUser().then(u => (u && u.Policy) || {}).catch(() => ({}))
            : Promise.resolve({});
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
        this.policy = await policyPromise;
        if (!this.alive) return;

        const isStoryItem = ['Movie', 'Episode'].includes(item.Type);
        const shell = el('div', isStoryItem ? 'jhtv jhtv-shell jhtv-details jhtv-details-story' : 'jhtv jhtv-shell jhtv-details');
        this.shellRef = shell;
        this.overlay = null;
        this.overlayOpener = null;
        const panel = heroPanel();
        this.panelRef = panel;
        setHero(panel, item, api, item.Type === 'Series' ? 'SÉRIE' : item.Type === 'Season' ? 'SAISON' : item.Type === 'Episode' ? 'ÉPISODE' : 'FILM');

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
        if (['Movie', 'Episode', 'Video', 'MusicVideo', 'Trailer'].includes(item.Type) || item.MediaType === 'Video') {
            const info = el('button', 'jhtv-btn', 'Infos média');
            info.type = 'button';
            info.onclick = () => this.showMediaInfo(item);
            panel.actions.append(info);
        }
        const pol = this.policy || {};
        if (pol.IsAdministrator || pol.EnableContentDeletion || pol.EnableContentDeletionFromStorage) {
            const del = el('button', 'jhtv-btn jhtv-btn-del', 'Supprimer');
            del.type = 'button';
            del.onclick = () => this.confirmDelete(item);
            panel.actions.append(del);
        }

        if (item.Type === 'Movie' && item.TrailerIds?.length) {
            const trailer = el('button', 'jhtv-btn', 'Bande-annonce');
            trailer.onclick = () => this.playById(item.TrailerIds[0]);
            panel.actions.append(trailer);
        }

        let fullSynopsisBtn = null;
        if (isStoryItem && item.Overview && item.Overview.trim()) {
            fullSynopsisBtn = el('button', 'jhtv-btn jhtv-btn-synopsis', 'Résumé complet');
            fullSynopsisBtn.type = 'button';
            fullSynopsisBtn.hidden = true;
            fullSynopsisBtn.onclick = () => this.showFullSynopsis(item, fullSynopsisBtn);
            panel.actions.append(fullSynopsisBtn);
            panel.synopsis.addEventListener('click', () => {
                if (panel.synopsis.classList.contains('jhtv-synopsis-truncated')) {
                    this.showFullSynopsis(item, fullSynopsisBtn);
                }
            });
        }

        const body = el('div', 'jhtv-gridwrap');
        const content = el('div', 'jhtv-content');
        content.append(panel.hero, body);
        shell.append(panel.backdrop, panel.shade, content);
        const loupe = loupeButton();
        shell.append(loupe);

        const getFocusables = () => [...panel.actions.querySelectorAll('button')].filter(b => !b.hidden);
        let menuPack = null;
        shell.addEventListener('keydown', event => {
            const key = keyName(event);
            if (this.overlay) {
                if ([27, 10009, 461].includes(event.keyCode) || ['Escape', 'Back', 'BrowserBack', 'GoBack'].includes(key)) {
                    event.preventDefault(); event.stopPropagation(); this.closeOverlay(); return;
                }
                if (this.overlay.__scroller && (key === 'ArrowUp' || key === 'ArrowDown')) {
                    event.preventDefault(); event.stopPropagation();
                    const sc = this.overlay.__scroller;
                    const delta = key === 'ArrowDown' ? 140 : -140;
                    smoothScroll(sc, 'scrollTop', sc.scrollTop + delta, 160);
                    return;
                }
                if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter'].includes(key)) {
                    event.preventDefault(); event.stopPropagation();
                    const btns = this.overlay.__btns || [...this.overlay.querySelectorAll('button')];
                    const i = btns.indexOf(document.activeElement);
                    if (i < 0) btns[0]?.focus();
                    else if (key === 'ArrowUp' || key === 'ArrowLeft') btns[(i - 1 + btns.length) % btns.length].focus();
                    else if (key === 'ArrowDown' || key === 'ArrowRight') btns[(i + 1) % btns.length].focus();
                    else if (key === 'Enter' && !event.repeat) document.activeElement.click();
                }
                return;
            }
            if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter'].includes(key)) return;
            const focusables = getFocusables();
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
                else if (r === 'ArrowDown' && this.castNodes) { this.castNodes[0].focus({ preventScroll: true }); scrollChildIntoView(body, this.castNodes[0], { axis: 'y', padding: 20, duration: 210 }); }
                return;
            }
            const i = focusables.indexOf(active);
            if (key === 'Enter') focusables[i]?.click();
            if (key === 'ArrowLeft') { if (i <= 0) menuPack?.nodes[0]?.focus(); else focusables[i - 1]?.focus(); }
            if (key === 'ArrowRight') focusables[Math.min(focusables.length - 1, i + 1)]?.focus();
            if (key === 'ArrowDown' && this.gridNav) this.gridNav.handle('ArrowDown');
        }, true);

        this.view.replaceChildren(shell);
        if (fullSynopsisBtn) {
            const syncOverflow = () => {
                if (!this.alive || !panel.synopsis.isConnected) return;
                const truncated = panel.synopsis.scrollHeight > panel.synopsis.clientHeight + 2;
                fullSynopsisBtn.hidden = !truncated;
                panel.synopsis.classList.toggle('jhtv-synopsis-truncated', truncated);
                if (truncated) panel.synopsis.setAttribute('title', 'Cliquer pour lire le résumé complet');
                else panel.synopsis.removeAttribute('title');
            };
            requestAnimationFrame(() => requestAnimationFrame(syncOverflow));
            document.fonts?.ready?.then(syncOverflow);
            const onResize = () => syncOverflow();
            window.addEventListener('resize', onResize);
            this.view.addEventListener('viewdestroy', () => window.removeEventListener('resize', onResize), { once: true });
        }
        menuPack = await buildMenu(api, userId, null);
        if (!this.alive) return;
        shell.append(menuPack.menu);

        const focusables = getFocusables();
        if (item.Type === 'Series') { try { await this.loadSeasons(item, body, focusables); } catch (e) { /* médiathèque en cours de purge */ } }
        else if (item.Type === 'Season' || item.Type === 'Episode') { try { await this.loadEpisodes(item, body, focusables); } catch (e) { /* idem */ } }
        try { await this.loadCast(item, body, focusables); } catch (e) { /* idem */ }
        play.focus();
    }

    closeOverlay() {
        if (this.overlay) {
            this.overlay.remove();
            this.overlay = null;
            const opener = this.overlayOpener;
            this.overlayOpener = null;
            if (opener && opener.isConnected && !opener.hidden) opener.focus();
        }
    }

    showFullSynopsis(item, opener) {
        this.closeOverlay();
        this.overlayOpener = opener || document.activeElement;
        const overlay = el('div', 'jhtv-synopsis-overlay');
        overlay.addEventListener('click', event => { if (event.target === overlay) this.closeOverlay(); });
        const modal = el('section', 'jhtv-synopsis-modal');
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-label', 'Résumé complet');
        const kicker = el('div', 'jhtv-kicker', item.Type === 'Episode' ? 'ÉPISODE · RÉSUMÉ COMPLET' : 'FILM · RÉSUMÉ COMPLET');
        const heading = el('h2', 'jhtv-synopsis-heading', item.SeriesName && item.Type === 'Episode'
            ? `${item.SeriesName} — S${String(item.ParentIndexNumber ?? '').padStart(2, '0')}E${String(item.IndexNumber ?? '').padStart(2, '0')} · ${item.Name}`
            : item.Name);
        const scrollBody = el('div', 'jhtv-synopsis-body');
        scrollBody.tabIndex = 0;
        scrollBody.textContent = item.Overview || '';
        const acts = el('div', 'jhtv-actions');
        const close = el('button', 'jhtv-btn', 'Fermer');
        close.type = 'button';
        close.onclick = () => this.closeOverlay();
        acts.append(close);
        modal.append(kicker, heading, scrollBody, acts);
        overlay.append(modal);
        overlay.__btns = [close];
        overlay.__scroller = scrollBody;
        this.overlay = overlay;
        this.shellRef.append(overlay);
        close.focus();
    }

    async showMediaInfo(item) {
        this.closeOverlay();
        let src = null;
        try {
            const res = await this.api.getPlaybackInfo(item.Id, this.userId, undefined);
            src = (res && res.MediaSources && res.MediaSources[0]) || null;
        } catch (e) { /* refusé ou réseau : panneau explicite */ }
        if (!this.alive) return;
        const panel = el('div', 'jhtv-info');
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-label', 'Informations du média');
        if (!src) {
            panel.append(el('div', 'jhtv-info-row', 'Informations techniques indisponibles.'));
        } else {
            const size = b => b >= 1073741824 ? (b / 1073741824).toFixed(1) + ' Go' : b >= 1048576 ? Math.round(b / 1048576) + ' Mo' : '';
            const rate = b => b ? Math.round(b / 1000) + ' kb/s' : '';
            const row = (k, v) => {
                const d = el('div', 'jhtv-info-row');
                d.append(el('b', 'jhtv-info-k', k), el('span', 'jhtv-info-v', v));
                panel.append(d);
            };
            const streams = src.MediaStreams || [];
            const v = streams.find(x => x.Type === 'Video');
            const auds = streams.filter(x => x.Type === 'Audio');
            const subs = streams.filter(x => x.Type === 'Subtitle');
            row('Fichier', (src.Container ? String(src.Container).toUpperCase() : '?') + (src.Size ? ` · ${size(src.Size)}` : '') + (src.Bitrate ? ` · ${rate(src.Bitrate)}` : ''));
            if (v) row('Vidéo', [v.Codec && v.Codec.toUpperCase(), v.Width && v.Height ? `${v.Width}×${v.Height}` : '', v.RealFrameRate ? `${Math.round(v.RealFrameRate * 1000) / 1000} i/s` : '', v.Profile || '', v.VideoRange && v.VideoRange !== 'SDR' ? v.VideoRange : ''].filter(Boolean).join(' · '));
            auds.forEach((x, i) => row(`Audio ${i + 1}`, [x.DisplayTitle || x.Language || x.Title || 'sans langue', x.Codec && x.Codec.toUpperCase(), x.Channels ? `${x.Channels} canaux` : '', x.Default ? 'par défaut' : ''].filter(Boolean).join(' · ')));
            subs.forEach((x, i) => row(`Sous-titres ${i + 1}`, [x.DisplayTitle || x.Language || 'sans langue', x.Codec && x.Codec.toUpperCase(), x.External ? 'fichier externe' : ''].filter(Boolean).join(' · ')));
            if (src.Path) row('Chemin', src.Path);
        }
        const close = el('button', 'jhtv-btn', 'Fermer');
        close.type = 'button';
        close.onclick = () => this.closeOverlay();
        panel.append(close);
        panel.__btns = [close];
        this.overlay = panel;
        this.shellRef.append(panel);
        close.focus();
    }

    confirmDelete(item) {
        this.closeOverlay();
        const pol = this.policy || {};
        const modal = el('div', 'jhtv-confirm');
        modal.setAttribute('role', 'alertdialog');
        modal.setAttribute('aria-label', 'Confirmation de suppression');
        modal.append(el('div', 'jhtv-info-row', `Supprimer « ${item.Name} » de la médiathèque ?`));
        let deleteMedia = false;
        const btns = [];
        const canFile = !!(pol.IsAdministrator || pol.EnableContentDeletionFromStorage);
        if (canFile) {
            const file = el('button', 'jhtv-btn', 'Supprimer aussi le fichier sur le disque : Non');
            file.type = 'button';
            file.setAttribute('aria-pressed', 'false');
            file.onclick = () => {
                deleteMedia = !deleteMedia;
                file.textContent = 'Supprimer aussi le fichier sur le disque : ' + (deleteMedia ? 'Oui' : 'Non');
                file.setAttribute('aria-pressed', String(deleteMedia));
            };
            modal.append(file);
            btns.push(file);
        } else {
            modal.append(el('div', 'jhtv-info-v', 'Le compte ne peut pas effacer le fichier lui-même : seul le retrait de la médiathèque est proposé.'));
        }
        const acts = el('div', 'jhtv-actions');
        const cancel = el('button', 'jhtv-btn', 'Annuler');
        cancel.type = 'button';
        cancel.onclick = () => this.closeOverlay();
        const go = el('button', 'jhtv-btn jhtv-btn-del', 'Supprimer');
        go.type = 'button';
        go.onclick = async () => {
            go.disabled = true; go.textContent = 'Suppression…';
            try {
                const url = this.api.getUrl(`Items/${item.Id}`, deleteMedia ? { deleteMedia: true } : undefined);
                await this.api.ajax({ type: 'DELETE', url });
                this.overlay = null;
                if (window.history.length > 1) window.history.back();
                else appRouter.show('home');
            } catch (e) {
                go.disabled = false; go.textContent = 'Supprimer';
                modal.prepend(el('div', 'jhtv-info-v', 'Suppression refusée par le serveur.'));
            }
        };
        acts.append(cancel, go);
        modal.append(acts);
        btns.push(cancel, go);
        modal.__btns = btns;
        this.overlay = modal;
        this.shellRef.append(modal);
        cancel.focus();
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
                img.decoding = 'async';
                const showFace = () => img.classList.add('jhtv-image-ready');
                img.onload = () => {
                    if (typeof img.decode === 'function') img.decode().then(showFace, showFace);
                    else showFace();
                };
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
        // Un épisode orphelin (fichier déposé à la racine d'un dossier « Temp » de type séries)
        // possède un SeasonId/SeriesId vide ou GUID zéro (00000000…). Envoyer ce GUID ou le dossier
        // racine à /Items sans limite fait remonter des milliers d'épisodes aléatoires (et tue la TV par OOM).
        const seasonId = anchor.Type === 'Episode'
            ? (hasRealId(anchor.SeasonId) && hasRealId(anchor.SeriesId) ? anchor.SeasonId : null)
            : (hasRealId(anchor.Id) ? anchor.Id : null);
        if (!seasonId) return;
        const res = await this.api.getItems(this.userId, {
            parentId: seasonId, includeItemTypes: 'Episode', sortBy: 'IndexNumber',
            recursive: false, limit: 200, imageTypeLimit: 1, fields: 'PrimaryImageAspectRatio,Overview'
        });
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
        const validSeriesId = hasRealId(item.SeriesId) ? item.SeriesId : undefined;
        const validSeasonId = hasRealId(item.SeasonId) ? item.SeasonId : undefined;
        const playItem = (validSeriesId === item.SeriesId && validSeasonId === item.SeasonId)
            ? item
            : { ...item, SeriesId: validSeriesId, SeasonId: validSeasonId };
        playbackManager.play({
            items: [playItem],
            parentId: validSeriesId ? item.ParentId : undefined,
            seriesId: validSeriesId,
            startPositionTicks: item.UserData?.PlaybackPositionTicks || 0
        }).catch(() => {});
    }

    playEpisode(ep) {
        const validSeriesId = hasRealId(ep.SeriesId) ? ep.SeriesId : undefined;
        const validSeasonId = hasRealId(ep.SeasonId) ? ep.SeasonId : undefined;
        const playItem = (validSeriesId === ep.SeriesId && validSeasonId === ep.SeasonId)
            ? ep
            : { ...ep, SeriesId: validSeriesId, SeasonId: validSeasonId };
        playbackManager.play({
            items: [playItem],
            parentId: validSeriesId ? ep.ParentId : undefined,
            seriesId: validSeriesId
        }).catch(() => {});
    }

    playById(id) {
        this.api.getItem(this.userId, id).then(item => this.play(item)).catch(() => {});
    }
}
