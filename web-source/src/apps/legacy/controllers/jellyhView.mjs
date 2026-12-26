import { nextFocus, heroArt } from './jellyhNavigation.mjs';
import { appendCardImage, brandHeader, createBackdrop, imageWidth, initialsFor, posterSources, scrollChildIntoView, smoothScroll } from './jellyh/jellyhKit.mjs';
import { homeOptionsDialog } from './jellyhHomeOptions.mjs';
import { loupeButton, loupeKeys } from './jellyh/shell.js';

const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
};

export function renderTvHome(target, {rows, libraries, image, state, details, resume, settings, emptyHint, warning = ''}) {
    const dynamicBackdrop = settings?.value?.backdrop !== false;
    const panel = el('div', dynamicBackdrop ? 'jhtv jhtv-home' : 'jhtv jhtv-home jhtv-home-solid');
    const optionsDialog = settings && homeOptionsDialog(panel, settings);
    const backdrop = dynamicBackdrop ? createBackdrop() : null;
    if (backdrop) panel.append(backdrop.element, el('div', 'jhtv-shade'));
    const menu = el('nav', 'jhtv-menu');
    menu.setAttribute('aria-label', 'Bibliothèques');
    menu.append(brandHeader());
    menu.append(el('div', 'jhtv-menu-label', 'BIBLIOTHÈQUES'));
    const links = [{name:'Accueil', url:''}, ...libraries, {name:'Favoris', url:'#/home?tab=1'}, {name:'Rechercher', url:'#/search'}];
    if (optionsDialog) links.push({name:'Options de l’accueil', options:true});
    const selectActions = new Map();
    const menuNodes = links.map(({name, url, options}, index) => {
        const link = el(url ? 'a' : 'button', 'jhtv-link', name);
        if (url) link.href = url;
        else {
            link.type = 'button';
            if (options) {
                link.setAttribute('aria-label', 'Personnaliser l’accueil');
                link.setAttribute('aria-haspopup', 'dialog');
                link.setAttribute('aria-expanded', 'false');
                link.onclick = () => { restore = undefined; optionsDialog.open(link); };
            } else {
                link.setAttribute('aria-current', 'page');
                link.onclick = () => move(['menu', 0], 'ArrowRight');
            }
        }
        const select = () => {
            state.current = ['menu', index];
            scrollChildIntoView(menu, link, { axis: 'y', padding: 14, duration: 180 });
        };
        selectActions.set(link, select);
        link.onfocus = select;
        menu.append(link);
        return link;
    });
    const body = el('div', 'jhtv-content');
    const hero = el('section', 'jhtv-hero');
    const marker = el('div', 'jhtv-kicker', 'JELLYH TV');
    const title = el('h1', 'jhtv-title', 'Bienvenue');
    const meta = el('p', 'jhtv-meta');
    const synopsis = el('p', 'jhtv-synopsis', warning || emptyHint || 'Choisis une bibliothèque pour explorer tes films et séries.');
    hero.append(marker, title, meta, synopsis);
    body.append(hero);
    const shelf = el('div', 'jhtv-shelf');
    body.append(shelf);
    panel.append(menu, body);
    // Loupe de recherche, en haut à droite sur toutes les pages.
    const loupe = loupeButton();
    panel.append(loupe);
    const matrix = [];
    const nodes = new Map();
    const blocks = new Map();
    const warningNode = warning ? el('p', 'jhtv-warning', warning) : null;
    let restore = state.current;
    function replaceHero(item, label) {
        marker.textContent = label;
        title.textContent = item.SeriesName && item.Type === 'Episode' ? item.SeriesName : item.Name;
        const rating = item.CommunityRating ? `★ ${Number(item.CommunityRating).toFixed(1)}` : '';
        const runtime = item.RunTimeTicks ? `${Math.round(item.RunTimeTicks / 600000000)} min` : '';
        meta.textContent = [item.Type === 'Episode' ? item.Name : '', item.ProductionYear, item.OfficialRating, rating, runtime].filter(Boolean).join('  ·  ');
        synopsis.textContent = item.Overview || 'Aucun résumé disponible.';
        if (backdrop) {
            const art = heroArt(item);
            backdrop.show(art ? image(...art, imageWidth('backdrop'), 74) : '');
        }
    }
    function nodeFor([row, id]) {
        return row === 'menu' ? menuNodes[id] : nodes.get(row)?.get(id);
    }
    function move(from, key) {
        const destination = nextFocus(matrix, from, key, menuNodes.length, state.last);
        focus(nodeFor(destination));
    }
    function focus(node) {
        if (!node) return;
        if (document.activeElement === node) selectActions.get(node)?.();
        else node.focus({preventScroll:true});
    }
    function appendRows(newRows) {
        const wasEmpty = matrix.length === 0;
        newRows.filter(r => r.items.length && !nodes.has(r.key)).forEach(appendRow);
        const restored = restore && nodeFor(restore);
        if (restored && panel.isConnected) {
            focus(restored);
            restore = undefined;
        } else if (wasEmpty && matrix.length && state.current?.[0] === 'menu' && state.current[1] === 0 && document.activeElement === menuNodes[0]) {
            focus(nodeFor([matrix[0][0], matrix[0][1]]));
        }
    }
    function appendRow(row) {
        const seen = new Set();
        const items = (row.items || []).filter(item => item?.Id && !seen.has(item.Id) && (seen.add(item.Id), true));
        if (!items.length) return;
        const before = row.order === undefined ? -1 : matrix.findIndex(([key]) => blocks.get(key).order > row.order);
        const successor = before < 0 ? warningNode : blocks.get(matrix[before][0]).element;
        matrix.splice(before < 0 ? matrix.length : before, 0, [row.key, ...items.map(x => x.Id)]);
        const block = el('section', 'jhtv-row');
        const label = el('h2', '', row.title);
        const track = el('div', 'jhtv-track');
        block.append(label, track);
        shelf.insertBefore(block, successor);
        blocks.set(row.key, { order: row.order ?? Infinity, element: block });
        nodes.set(row.key, new Map());
        items.forEach(item => {
            // Toutes les vignettes de l’accueil sont des affiches verticales (2:3) :
            // mélange affiches/paysages refusé par Hervé — les épisodes prennent
            // l’affiche de leur série via posterSources (ParentPrimaryImage*).
            const card = el('button', 'jhtv-card jhtv-poster');
            card.type = 'button';
            const play = row.key === 'resume' && item.UserData?.PlaybackPositionTicks > 0;
            card.setAttribute('aria-label', (play ? 'Reprendre : ' : 'Ouvrir : ') + item.Name);
            const thumbnail = el('div', 'jhtv-thumb');
            const sources = posterSources(item);
            if (sources.length) appendCardImage(thumbnail, sources, (...art) => image(...art, imageWidth('poster'), 78));
            else {
                // Sans vraie affiche (ni série parente) : placeholder propre, jamais un bandeau paysage.
                thumbnail.classList.add('jhtv-noart');
                thumbnail.append(el('span', 'jhtv-card-initials', initialsFor(item.Name)));
            }
            thumbnail.append(el('span', 'jhtv-card-name', item.Name));
            const percent = item.UserData?.PlayedPercentage;
            if (play && percent > 0) {
                const remaining = el('div', 'jhtv-progress');
                const bar = el('span');
                bar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
                remaining.append(bar);
                thumbnail.append(remaining);
            }
            card.append(thumbnail);
            // Un clic ouvre toujours la fiche (film comme épisode) : la lecture ne se lance
            // que depuis les boutons « Lire »/« Reprendre » de la fiche.
            card.onclick = () => details(item);
            const select = () => {
                state.current = state.last = [row.key, item.Id];
                replaceHero(item, row.title);
                const left = card.offsetLeft;
                const cardWidth = card.offsetWidth;
                const trackWidth = track.clientWidth;
                const margin = Math.max(24, Math.round(cardWidth * 0.35));
                if (left - margin < track.scrollLeft) {
                    smoothScroll(track, 'scrollLeft', Math.max(0, left - margin), 190);
                } else if (left + cardWidth + margin > track.scrollLeft + trackWidth) {
                    smoothScroll(track, 'scrollLeft', left + cardWidth + margin - trackWidth, 190);
                }
                const rowIndex = matrix.findIndex(([k]) => k === row.key);
                if (rowIndex === 0) {
                    smoothScroll(shelf, 'scrollTop', 0, 210);
                } else {
                    const rowRect = block.getBoundingClientRect();
                    const shelfRect = shelf.getBoundingClientRect();
                    if (rowRect.top < shelfRect.top + 8) {
                        smoothScroll(shelf, 'scrollTop', shelf.scrollTop - (shelfRect.top + 8 - rowRect.top), 210);
                    } else if (rowRect.bottom > shelfRect.bottom - 14) {
                        smoothScroll(shelf, 'scrollTop', shelf.scrollTop + (rowRect.bottom - shelfRect.bottom + 14), 210);
                    }
                }
            };
            selectActions.set(card, select);
            card.onfocus = select;
            nodes.get(row.key).set(item.Id, card);
            track.append(card);
        });
    }
    if (warningNode) shelf.append(warningNode);
    appendRows(rows);
    panel.addEventListener('keydown', event => {
        if (optionsDialog?.handleKey(event)) return;
        const key = ({13:'Enter', 37:'ArrowLeft', 38:'ArrowUp', 39:'ArrowRight', 40:'ArrowDown'})[event.keyCode] || event.key;
        if (loupeKeys(loupe, event, key, document.activeElement, { menuNodes })) return;
        if (!['Enter','ArrowLeft','ArrowUp','ArrowRight','ArrowDown'].includes(key) || !state.current) return;
        restore = undefined;
        event.preventDefault();
        event.stopPropagation();
        if (key === 'Enter') {
            if (!event.repeat) nodeFor(state.current)?.click();
        } else {
            move(state.current, key);
        }
    }, true);
    target.replaceChildren(panel);
    const first = matrix.length ? [matrix[0][0], matrix[0][1]] : ['menu', 0];
    const restored = restore && nodeFor(restore);
    focus(restored || nodeFor(first));
    if (restored) restore = undefined;
    return { panel, appendRows };
}
