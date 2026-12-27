import ServerConnections from 'lib/jellyfin-apiclient/ServerConnections.js';

/** Demande au serveur de rescanner le périmètre de la page courante (nouveaux fichiers, métadonnées). Exposé globalement : ce module est chargé par toutes les pages JellyH. */
window.jellyhScopedRefresh = async () => {
    const api = ServerConnections.currentApiClient();
    if (!api || !api.accessToken()) return 'none';
    const userId = api.getCurrentUserId();
    const hash = location.hash.replace(/^#!?/, '');
    const [route, query] = hash.split('?');
    const params = Object.fromEntries(new URLSearchParams(query || ''));
    let url = null;
    // Mêmes paramètres que « Scan for new and updated files » du client web officiel (Jellyfin ≥ 10.9) :
    // le mode Default revalide les fichiers modifiés et complète les métadonnées manquantes ;
    // pour un dossier (médiathèque, série, saison), le serveur rescanne aussi le contenu (nouveaux fichiers).
    // « Recursive » est ignoré par Jellyfin 12 mais garde le comportement sur les anciennes versions.
    const scan = { metadataRefreshMode: 'Default', imageRefreshMode: 'Default', Recursive: 'true' };
    if (route === '/home' || route === '' || route === '/index') {
        url = api.getUrl('Library/Refresh');
    } else if (['/movies', '/tv', '/list', '/books', '/music', '/musicvideos', '/photos', '/livetv'].includes(route)) {
        let parentId = params.topParentId || params.parentId;
        if (!parentId && params.collectionType) {
            try {
                const views = (await api.getUserViews({ userId }).catch(() => ({ Items: [] }))).Items || [];
                parentId = views.find(v => v.CollectionType === params.collectionType)?.Id;
            } catch (e) { /* hors ligne */ }
        }
        if (parentId) url = api.getUrl(`Items/${parentId}/Refresh`, scan);
    } else if (route === '/details' && params.id) {
        let type = '';
        try { type = (await api.getItem(userId, params.id))?.Type || ''; } catch (e) { /* hors ligne */ }
        const folder = ['Series', 'Season', 'BoxSet', 'CollectionFolder', 'UserView', 'Folder'].includes(type);
        url = api.getUrl(`Items/${params.id}/Refresh`, { ...scan, Recursive: folder ? 'true' : 'false' });
    }
    if (!url) return 'none';
    try {
        await api.ajax({ type: 'POST', url });
        return 'scanned';
    } catch (e) {
        return 'denied';
    }
};

export function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
}


export function jellyhLogo() {
    const logo = el('img', 'jhtv-brand');
    logo.src = '../icon.png';
    logo.alt = 'JellyH TV';
    logo.width = logo.height = 512;
    return logo;
}

export function brandHeader() {
    const header = el('div', 'jhtv-brand-header');
    header.append(jellyhLogo());
    if (window.JELLYH_VERSION) {
        header.append(el('div', 'jhtv-version', 'v' + window.JELLYH_VERSION));
    }
    return header;
}

export const KEYS = { 13: 'Enter', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown' };

export function keyName(event) { return KEYS[event.keyCode] || event.key; }

export function imageWidth(kind, viewport = window.innerWidth) {
    const tier = viewport <= 1366 ? 0 : viewport <= 1920 ? 1 : 2;
    return (kind === 'backdrop' ? [960, 1280, 1600] : kind === 'landscape' ? [360, 480, 640] : [240, 360, 480])[tier];
}

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const scrollAnimations = new WeakMap();

export function cancelSmoothScroll(container, axis) {
    const active = scrollAnimations.get(container);
    if (!active) return;
    if (axis) {
        if (active[axis]) {
            cancelAnimationFrame(active[axis]);
            delete active[axis];
        }
    } else {
        Object.values(active).forEach(id => cancelAnimationFrame(id));
        scrollAnimations.delete(container);
    }
}

/** Défilement fluide 60 fps (cubic ease-out) interruptible, calibré pour Tizen TV. */
export function smoothScroll(container, prop, target, duration = 210) {
    if (!container) return;
    const max = prop === 'scrollLeft'
        ? Math.max(0, container.scrollWidth - container.clientWidth)
        : Math.max(0, container.scrollHeight - container.clientHeight);
    const goal = Math.max(0, Math.min(max, Math.round(target)));
    cancelSmoothScroll(container, prop);
    const start = container[prop];
    const delta = goal - start;
    if (Math.abs(delta) < 1 || reduceMotion()) {
        container[prop] = goal;
        return;
    }
    // Premier pas immédiat (latence visuelle zéro et scrollTop/scrollLeft cohérent dès la touche).
    const kick = Math.abs(delta) <= 4 ? delta : Math.sign(delta) * Math.max(2, Math.round(Math.abs(delta) * 0.14));
    container[prop] = start + kick;
    if (Math.abs(goal - container[prop]) < 1) {
        container[prop] = goal;
        return;
    }
    const animStart = container[prop];
    const animDelta = goal - animStart;
    const t0 = performance.now();
    let map = scrollAnimations.get(container);
    if (!map) { map = {}; scrollAnimations.set(container, map); }
    const step = (now) => {
        const progress = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        container[prop] = progress >= 1 ? goal : animStart + animDelta * eased;
        if (progress < 1) {
            map[prop] = requestAnimationFrame(step);
        } else {
            delete map[prop];
        }
    };
    map[prop] = requestAnimationFrame(step);
}

/** Amène un élément enfant dans le champ de son conteneur scrollable en douceur. */
export function scrollChildIntoView(container, child, { axis = 'y', padding = 18, duration = 210 } = {}) {
    if (!container || !child) return;
    const cr = child.getBoundingClientRect();
    const wr = container.getBoundingClientRect();
    if (axis === 'x') {
        if (cr.left < wr.left + padding) {
            smoothScroll(container, 'scrollLeft', container.scrollLeft - (wr.left + padding - cr.left), duration);
        } else if (cr.right > wr.right - padding) {
            smoothScroll(container, 'scrollLeft', container.scrollLeft + (cr.right - (wr.right - padding)), duration);
        }
    } else {
        if (cr.top < wr.top + padding) {
            smoothScroll(container, 'scrollTop', container.scrollTop - (wr.top + padding - cr.top), duration);
        } else if (cr.bottom > wr.bottom - padding) {
            smoothScroll(container, 'scrollTop', container.scrollTop + (cr.bottom - (wr.bottom - padding)), duration);
        }
    }
}

export function createBackdrop() {
    const element = el('div', 'jhtv-backdrop');
    element.setAttribute('aria-hidden', 'true');
    const layers = [0, 1].map(() => {
        const image = el('img', 'jhtv-backdrop-layer');
        image.alt = '';
        image.decoding = 'async';
        element.append(image);
        return image;
    });
    let active;
    let pending;
    let wanted;
    let timer;
    let fadeUntil = 0;
    let revision = 0;

    function show(src) {
        if (wanted === src) return;
        const settle = wanted === undefined ? 0 : 110;
        wanted = src;
        const token = ++revision;
        clearTimeout(timer);
        if (pending) {
            pending.onload = pending.onerror = null;
            pending.removeAttribute('src');
            pending = null;
        }
        if (active?.getAttribute('src') === src) return;

        // Pages paint and move focus immediately; only the expensive decoration waits.
        timer = setTimeout(() => {
            if (!element.isConnected || token !== revision) return;
            if (!src) {
                active?.classList.remove('jhtv-backdrop-current');
                active = null;
                return;
            }
            const next = layers.find(layer => layer !== active);
            pending = next;
            const reveal = () => {
                if (token !== revision || !element.isConnected) return;
                pending = null;
                const previous = active;
                const duration = reduceMotion() ? 0 : 380;
                if (previous) {
                    previous.classList.add('jhtv-backdrop-previous');
                    previous.classList.remove('jhtv-backdrop-current');
                }
                active = next;
                next.classList.add('jhtv-backdrop-current');
                fadeUntil = Date.now() + duration;
                if (previous) setTimeout(() => previous.classList.remove('jhtv-backdrop-previous'), duration);
            };
            next.onload = () => {
                if (token !== revision || !element.isConnected) return;
                if (typeof next.decode === 'function') {
                    next.decode().then(reveal, reveal);
                } else {
                    reveal();
                }
            };
            next.onerror = () => {
                if (token !== revision) return;
                pending = null;
                next.removeAttribute('src');
            };
            next.src = src;
        }, Math.max(settle, fadeUntil - Date.now()));
    }
    return { element, show };
}

/** Grille D-pad : les boutons sont dans `track`, colonnes déduites de leur position. */
export function gridNav(track, nodes, onEnter) {
    const nav = { cols: 1 };
    nav.measure = () => {
        if (nodes.length < 2) { nav.cols = 1; return nav.cols; }
        const top = nodes[0].offsetTop;
        let c = 0;
        for (const n of nodes) { if (Math.abs(n.offsetTop - top) <= 2) c++; else break; }
        nav.cols = Math.max(1, c);
        return nav.cols;
    };
    nav.measure();
    const isHorizontalTrack = () => track.classList.contains('jhtv-cast') || track.classList.contains('jhtv-track');
    nav.handle = (key) => {
        const i = nodes.indexOf(document.activeElement);
        if (i < 0) { nodes[0]?.focus(); return true; }
        let j = i;
        if (key === 'ArrowRight') j = Math.min(i + 1, nodes.length - 1);
        else if (key === 'ArrowLeft') j = Math.max(i - 1, 0);
        else if (key === 'ArrowDown') { nav.measure(); j = Math.min(i + nav.cols, nodes.length - 1); }
        else if (key === 'ArrowUp') { nav.measure(); j = Math.max(i - nav.cols, 0); }
        else if (key === 'Enter') { onEnter(nodes[i].__item, nodes[i]); return true; }
        if (j !== i) {
            nodes[j].focus({ preventScroll: true });
            if (isHorizontalTrack()) {
                scrollChildIntoView(track, nodes[j], { axis: 'x', padding: 28, duration: 190 });
            } else {
                const scroller = track.closest('.jhtv-gridwrap, .jhtv-results') || track.parentElement;
                if (scroller) scrollChildIntoView(scroller, nodes[j], { axis: 'y', padding: 24, duration: 210 });
                else nodes[j].scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' });
            }
        }
        return j === i ? key : true;
    };
    return nav;
}

export function heroPanel() {
    const { element: backdrop, show: showBackdrop } = createBackdrop();
    const shade = el('div', 'jhtv-shade');
    const hero = el('div', 'jhtv-hero');
    const kicker = el('div', 'jhtv-kicker');
    const title = el('h1', 'jhtv-title');
    const meta = el('p', 'jhtv-meta');
    const synopsis = el('p', 'jhtv-synopsis');
    const actions = el('div', 'jhtv-actions');
    hero.append(kicker, title, meta, synopsis, actions);
    return { backdrop, showBackdrop, shade, hero, kicker, title, meta, synopsis, actions };
}

export function hasRealId(id) {
    return Boolean(id && !/^0+(?:-0+)*$/.test(String(id)));
}

export function setHero(panel, item, api, kickerText) {
    panel.kicker.textContent = kickerText || '';
    panel.title.textContent = item?.SeriesName && item.Type === 'Episode' ? item.SeriesName : (item?.Name || '');
    const rating = item?.CommunityRating ? `★ ${Number(item.CommunityRating).toFixed(1)}` : '';
    const epMeta = item?.Type === 'Episode'
        ? (item.ParentIndexNumber != null || item.IndexNumber != null
            ? `S${String(item.ParentIndexNumber ?? '').padStart(2, '0')}E${String(item.IndexNumber ?? '').padStart(2, '0')} — ${item.Name}`
            : (item.SeriesName ? item.Name : ''))
        : '';
    const meta = [
        epMeta,
        item?.ProductionYear || '',
        item?.OfficialRating || '',
        rating,
        (item?.Genres || []).slice(0, 3).join(', '),
        item?.RunTimeTicks ? `${Math.round(item.RunTimeTicks / 600000000)} min` : ''
    ].filter(Boolean).join('  ·  ');
    panel.meta.textContent = meta;
    panel.synopsis.textContent = item?.Overview || '';
    const art = item?.BackdropImageTags?.[0] ? [item.Id, 'Backdrop', item.BackdropImageTags[0]]
        : item?.ParentBackdropItemId && item?.ParentBackdropImageTags?.[0] ? [item.ParentBackdropItemId, 'Backdrop', item.ParentBackdropImageTags[0]]
        : item?.ImageTags?.Primary ? [item.Id, 'Primary', item.ImageTags.Primary] : null;
    panel.showBackdrop(art ? api.getScaledImageUrl(art[0], { type: art[1], tag: art[2], maxWidth: imageWidth('backdrop'), quality: 74 }) : '');
}

export function posterSources(item) {
    // Cartes en affiche : uniquement de vraies affiches verticales.
    // Règle clé (comme le client officiel, cardbuilder/utils/url.ts) : la Primary d'un
    // ÉPISODE est une capture de scène (paysage) — elle ne va jamais dans une carte,
    // sauf si l'épisode a des contenus bonus (ChildCount > 0). On prend donc pour un
    // épisode l'affiche de la saison (ParentPrimaryImage*), puis celle de la série
    // (SeriesId + SeriesPrimaryImageTag). Jamais de Thumb/Backdrop : sans affiche,
    // la carte affiche le placeholder « jhtv-noart ».
    const ownPrimary = item.Type !== 'Episode' || item.ChildCount > 0;
    return [
        ownPrimary && [item.Id, 'Primary', item.ImageTags?.Primary],
        hasRealId(item.ParentPrimaryImageItemId) && [item.ParentPrimaryImageItemId, 'Primary', item.ParentPrimaryImageTag],
        hasRealId(item.SeriesId) && [item.SeriesId, 'Primary', item.SeriesPrimaryImageTag]
    ].filter(Boolean).filter(([id,, tag]) => id && tag);
}

export function initialsFor(name) {
    return (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
}

export function appendCardImage(parent, sources, urlFor) {
    if (!sources.length) return;
    const img = el('img');
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    const show = () => img.classList.add('jhtv-image-ready');
    img.onload = () => {
        if (typeof img.decode === 'function') img.decode().then(show, show);
        else show();
    };
    let index = 0;
    img.onerror = () => {
        index++;
        if (index < sources.length) img.src = urlFor(...sources[index]);
        else img.remove();
    };
    img.src = urlFor(...sources[index]);
    parent.append(img);
}

export function posterCard(item, api) {
    const card = el('button', 'jhtv-card jhtv-poster');
    card.type = 'button';
    card.__item = item;
    card.setAttribute('aria-label', item.Name);
    const thumb = el('div', 'jhtv-thumb');
    const sources = posterSources(item);
    if (sources.length) appendCardImage(thumb, sources, (id, type, tag) => api.getScaledImageUrl(id, { type, tag, maxWidth: imageWidth('poster'), quality: 78 }));
    else {
        thumb.classList.add('jhtv-noart');
        thumb.append(el('span', 'jhtv-card-initials', initialsFor(item.Name)));
    }
    thumb.append(el('span', 'jhtv-card-name', item.Name));
    if (item.UserData?.PlayedPercentage > 0) {
        const bar = el('div', 'jhtv-progress');
        const fill = el('span');
        fill.style.width = `${Math.min(100, item.UserData.PlayedPercentage)}%`;
        bar.append(fill);
        thumb.append(bar);
    } else if (isPlayed(item.UserData)) {
        thumb.append(el('span', 'jhtv-check', '✓'));
    }
    card.append(thumb);
    return card;
}

// Jellyfin 12.x expose le drapeau « vu » sous UserData.Played ; les versions et maquettes plus anciennes utilisent IsPlayed.
export function isPlayed(userData) {
    return !!(userData && (userData.Played ?? userData.IsPlayed));
}
