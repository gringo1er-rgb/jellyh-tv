import { appRouter } from 'components/router/appRouter';
import { el, jellyhLogo } from './jellyhKit.mjs';

/** Flèche de retour discrète : historique si l'app a une page précédente, sinon accueil. */
export function backButton() {
    const btn = el('button', 'jhtv-back', '←');
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Retour');
    btn.onclick = () => {
        // appRouter.back() peut rester bloqué sur promiseShow (les pages React
        // comme la recherche ne déclenchent jamais viewshow) : history brut.
        if (window.history.length > 1) {
            window.history.back();
        } else {
            appRouter.show('home');
        }
    };
    return btn;
}

/** Loupe de recherche : cible ronde en haut à droite, sur toutes les pages.
 *  Le pointeur Samsung (télécommande souris / SmartThings) ne synthétise pas
 *  toujours un événement click sur les TV Tizen : on écoute aussi pointerup
 *  et touchend, avec anti-rebond pour éviter la triple navigation. */
export function loupeButton() {
    const btn = el('button', 'jhtv-loupe');
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Rechercher un film');
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.4 15.4 21 21"/></svg>';
    let last = 0;
    const open = () => {
        const now = Date.now();
        if (now - last < 600) return;
        last = now;
        appRouter.show('search');
    };
    btn.onclick = open;
    btn.addEventListener('pointerup', open);
    btn.addEventListener('touchend', open);
    return btn;
}

/** D-pad de la loupe. Renvoie true si la touche a été consommée.
 *  { menuNodes, left, down } : rail, dernier bouton de la rangée d'actions, cible d'ArrowDown. */
export function loupeKeys(loupe, event, key, active, opts) {
    const o = opts || {};
    const menuNodes = o.menuNodes || [];
    const go = (node) => {
        event.preventDefault();
        event.stopPropagation();
        if (node) node.focus();
        return true;
    };
    if (active === loupe) {
        if (key === 'Enter') {
            event.preventDefault();
            event.stopPropagation();
            if (!event.repeat) loupe.click();
            return true;
        }
        if (key === 'ArrowDown') return go(o.down || menuNodes[0]);
        if (key === 'ArrowLeft') return go(o.left || menuNodes[0]);
        if (key === 'ArrowUp' || key === 'ArrowRight') {
            event.preventDefault();
            event.stopPropagation();
            return true;
        }
        return false;
    }
    if (menuNodes.length && active === menuNodes[0] && key === 'ArrowUp') return go(loupe);
    if (o.left && active === o.left && key === 'ArrowRight') return go(loupe);
    return false;
}

let viewsPromise = null;

export function getUserViews(api, userId) {
    if (!viewsPromise) {
        viewsPromise = api.getUserViews({ userId }).then(r => {
            const views = r.Items || [];
            // Les clients mobiles (onglets Android) illustrent les tuiles avec ces vues.
            window.JELLYH_VIEWS = views;
            return views;
        }).catch(() => []);
    }
    return viewsPromise;
}

/** Rail latéral commun à toutes les pages JellyH. */
export async function buildMenu(api, userId, active) {
    const views = await getUserViews(api, userId);
    const menu = el('nav', 'jhtv-menu');
    menu.setAttribute('aria-label', 'Navigation');
    menu.append(jellyhLogo());
    // Petit numéro de version sous le logo (injecté par le shell de chaque client).
    if (window.JELLYH_VERSION) menu.append(el('div', 'jhtv-version', 'v' + window.JELLYH_VERSION));
    menu.append(el('div', 'jhtv-menu-label', 'MEDIATHEQUES'));
    const entries = [
        { name: 'Accueil', go: () => appRouter.show('home') },
        ...views.map(v => ({ name: v.Name, go: () => appRouter.show(appRouter.getRouteUrl(v).replace(/^#/, '')) })),
        { name: 'Favoris', go: () => appRouter.show('home?tab=1') },
        { name: 'Rechercher', go: () => appRouter.show('search') }
    ];
    const nodes = entries.map(e => {
        const b = el('button', 'jhtv-link', e.name);
        b.type = 'button';
        if (active === e.name) b.setAttribute('aria-current', 'page');
        b.onclick = e.go;
        menu.append(b);
        return b;
    });
    const handler = (key) => {
        const i = nodes.indexOf(document.activeElement);
        if (i < 0) { nodes[0].focus(); return true; }
        if (key === 'ArrowUp') nodes[Math.max(0, i - 1)].focus();
        else if (key === 'ArrowDown') nodes[Math.min(nodes.length - 1, i + 1)].focus();
        else if (key === 'Enter') nodes[i].click();
        return true;
    };
    return { menu, nodes, handler };
}
