import { appRouter } from 'components/router/appRouter';
import { el } from './jellyhKit.mjs';

let viewsPromise = null;

export function getUserViews(api, userId) {
    if (!viewsPromise) {
        viewsPromise = api.getUserViews({ userId }).then(r => r.Items || []).catch(() => []);
    }
    return viewsPromise;
}

/** Rail latéral commun à toutes les pages JellyH. */
export async function buildMenu(api, userId, active) {
    const views = await getUserViews(api, userId);
    const menu = el('nav', 'jhtv-menu');
    menu.setAttribute('aria-label', 'Navigation');
    menu.append(el('div', 'jhtv-brand', 'JellyH'), el('div', 'jhtv-menu-label', 'MEDIATHEQUES'));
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
