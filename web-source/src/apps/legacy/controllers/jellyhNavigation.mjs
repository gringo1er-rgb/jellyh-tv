export function nextFocus(rows, current, key, menuLength, last) {
    const [rowName, id] = current;
    if (rowName === 'menu') {
        if (key === 'ArrowUp') return ['menu', Math.max(0, id - 1)];
        if (key === 'ArrowDown') return ['menu', Math.min(menuLength - 1, id + 1)];
        if (key === 'ArrowRight' && rows.length) {
            if (last && rows.some(r => r[0] === last[0] && r.slice(1).includes(last[1]))) return last;
            return [rows[0][0], rows[0][1]];
        }
        return current;
    }
    const ri = rows.findIndex(r => r[0] === rowName);
    if (ri < 0) return ['menu', 0];
    const row = rows[ri];
    const ci = Math.max(1, row.indexOf(id, 1));
    if (key === 'ArrowLeft') return ci === 1 ? ['menu', 0] : [rowName, row[ci - 1]];
    if (key === 'ArrowRight') return [rowName, row[Math.min(ci + 1, row.length - 1)]];
    if (key === 'ArrowUp' || key === 'ArrowDown') {
        const other = rows[ri + (key === 'ArrowUp' ? -1 : 1)];
        if (other) return [other[0], other[Math.min(ci, other.length - 1)]];
    }
    return current;
}

export function heroArt(item) {
    if (item.Id && item.BackdropImageTags?.[0]) return [item.Id, 'Backdrop', item.BackdropImageTags[0]];
    if (item.ParentBackdropItemId && item.ParentBackdropImageTags?.[0]) {
        return [item.ParentBackdropItemId, 'Backdrop', item.ParentBackdropImageTags[0]];
    }
    return null;
}

export function hasRealId(id) {
    return Boolean(id && !/^0+(?:-0+)*$/.test(String(id)));
}

/** Déduplique une rangée « Ajouts récents » (groupItems=true) :
 *  - jamais deux fois le même item.Id (sinon la Map de navigation écrase la 1re tuile),
 *  - si une série et un de ses épisodes coexistent, ne garder que la série,
 *  - si plusieurs épisodes d'une même série arrivent non groupés, ne garder que le plus récent. */
export function dedupeLatest(items) {
    const list = (items || []).filter(item => item?.Id);
    const seriesIds = new Set(list.filter(item => item.Type === 'Series').map(item => item.Id));
    const seenIds = new Set();
    const seenEpisodeSeries = new Set();
    const out = [];
    for (const item of list) {
        if (seenIds.has(item.Id)) continue;
        if ((item.Type === 'Episode' || item.Type === 'Season') && hasRealId(item.SeriesId)) {
            if (seriesIds.has(item.SeriesId) || seenEpisodeSeries.has(item.SeriesId)) continue;
            seenEpisodeSeries.add(item.SeriesId);
        }
        seenIds.add(item.Id);
        out.push(item);
    }
    return out;
}
