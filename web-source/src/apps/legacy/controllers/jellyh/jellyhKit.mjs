export function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
}

export const KEYS = { 13: 'Enter', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown' };

export function keyName(event) { return KEYS[event.keyCode] || event.key; }

/** Grille D-pad : les boutons sont dans `track`, colonnes déduites de leur position. */
export function gridNav(track, nodes, onEnter) {
    const nav = { cols: 1 };
    nav.measure = () => {
        if (nodes.length < 2) { nav.cols = 1; return nav.cols; }
        const top = nodes[0].offsetTop;
        let c = 0;
        for (const n of nodes) { if (n.offsetTop === top) c++; else break; }
        nav.cols = Math.max(1, c);
        return nav.cols;
    };
    nav.measure();
    nav.handle = (key) => {
        const i = nodes.indexOf(document.activeElement);
        if (i < 0) { nodes[0]?.focus(); return true; }
        let j = i;
        if (key === 'ArrowRight') j = Math.min(i + 1, nodes.length - 1);
        else if (key === 'ArrowLeft') j = Math.max(i - 1, 0);
        else if (key === 'ArrowDown') { nav.measure(); j = Math.min(i + nav.cols, nodes.length - 1); }
        else if (key === 'ArrowUp') { nav.measure(); j = Math.max(i - nav.cols, 0); }
        else if (key === 'Enter') { onEnter(nodes[i].__item, nodes[i]); return true; }
        if (j !== i) { nodes[j].focus(); nodes[j].scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
        return j === i ? key : true;
    };
    return nav;
}

export function heroPanel() {
    const backdrop = el('img', 'jhtv-backdrop');
    backdrop.alt = '';
    backdrop.hidden = true;
    const shade = el('div', 'jhtv-shade');
    const hero = el('div', 'jhtv-hero');
    const kicker = el('div', 'jhtv-kicker');
    const title = el('h1', 'jhtv-title');
    const meta = el('p', 'jhtv-meta');
    const synopsis = el('p', 'jhtv-synopsis');
    const actions = el('div', 'jhtv-actions');
    hero.append(kicker, title, meta, synopsis, actions);
    return { backdrop, shade, hero, kicker, title, meta, synopsis, actions };
}

export function setHero(panel, item, api, kickerText) {
    panel.kicker.textContent = kickerText || '';
    panel.title.textContent = item?.SeriesName && item.Type === 'Episode' ? item.SeriesName : (item?.Name || '');
    const meta = [
        item?.Type === 'Episode' ? `S${String(item.ParentIndexNumber ?? '').padStart(2, '0')}E${String(item.IndexNumber ?? '').padStart(2, '0')} — ${item.Name}` : '',
        item?.ProductionYear || '',
        item?.OfficialRating || '',
        (item?.Genres || []).slice(0, 3).join(', '),
        item?.RunTimeTicks ? `${Math.round(item.RunTimeTicks / 600000000)} min` : ''
    ].filter(Boolean).join('  ·  ');
    panel.meta.textContent = meta;
    panel.synopsis.textContent = item?.Overview || '';
    const art = item?.BackdropImageTags?.[0] ? [item.Id, 'Backdrop', item.BackdropImageTags[0]]
        : item?.ParentBackdropItemId && item?.ParentBackdropImageTags?.[0] ? [item.ParentBackdropItemId, 'Backdrop', item.ParentBackdropImageTags[0]]
        : item?.ImageTags?.Primary ? [item.Id, 'Primary', item.ImageTags.Primary] : null;
    const src = art ? api.getScaledImageUrl(art[0], { type: art[1], tag: art[2], maxWidth: 1440, quality: 85 }) : '';
    panel.backdrop.hidden = true;
    panel.backdrop.setAttribute('data-src', src);
    if (src) {
        const pending = new Image();
        pending.onload = () => { if (panel.backdrop.getAttribute('data-src') === src) { panel.backdrop.src = src; panel.backdrop.hidden = false; } };
        pending.src = src;
    }
}

export function posterSources(item) {
    return [
        [item.Id, 'Primary', item.ImageTags?.Primary],
        [item.Id, 'Thumb', item.ImageTags?.Thumb],
        [item.ParentThumbItemId, 'Thumb', item.ParentThumbImageTag],
        [item.Id, 'Backdrop', item.BackdropImageTags?.[0]],
        [item.ParentBackdropItemId, 'Backdrop', item.ParentBackdropImageTags?.[0]]
    ].filter(([id,, tag]) => id && tag);
}

export function appendCardImage(parent, sources, urlFor) {
    if (!sources.length) return;
    const img = el('img');
    img.alt = '';
    img.loading = 'lazy';
    let index = 0;
    img.onerror = () => {
        index++;
        if (index < sources.length) img.src = urlFor(...sources[index]);
        else img.remove();
    };
    img.src = urlFor(...sources[index]);
    parent.append(img);
}

export function posterCard(item, api, width) {
    const card = el('button', 'jhtv-card jhtv-poster');
    card.type = 'button';
    card.__item = item;
    card.setAttribute('aria-label', item.Name);
    const thumb = el('div', 'jhtv-thumb');
    appendCardImage(thumb, posterSources(item), (id, type, tag) => api.getScaledImageUrl(id, { type, tag, maxWidth: width, quality: 85 }));
    thumb.append(el('span', 'jhtv-card-name', item.Name));
    if (item.UserData?.PlayedPercentage > 0) {
        const bar = el('div', 'jhtv-progress');
        const fill = el('span');
        fill.style.width = `${Math.min(100, item.UserData.PlayedPercentage)}%`;
        bar.append(fill);
        thumb.append(bar);
    } else if (item.UserData?.IsPlayed) {
        thumb.append(el('span', 'jhtv-check', '✓'));
    }
    card.append(thumb);
    return card;
}
