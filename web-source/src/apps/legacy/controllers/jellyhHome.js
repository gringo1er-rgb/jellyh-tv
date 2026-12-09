import { getLatestMediaQuery } from 'apps/legacy/features/libraries/api/useLatestMedia';
import { getResumeItemsQuery } from 'apps/legacy/features/libraries/api/useResumeItems';
import { playbackManager } from 'components/playback/playbackmanager';
import { appRouter } from 'components/router/appRouter';
import { getUserViewsQuery } from 'hooks/api/useUserViews';
import ServerConnections from 'lib/jellyfin-apiclient/ServerConnections';
import { queryClient } from 'utils/query/queryClient';
import { renderTvHome } from './jellyhView.mjs';
import './jellyhHome.css';

let owner;
let focusState = {};
let active;

export class JellyHTvHome {
    constructor(target, client) {
        this.target = target;
        this.client = client;
        this.run = 0;
    }

    async show() {
        const run = ++this.run;
        this.target.hidden = false;
        active = this;
        document.body.classList.add('jhtv-active');
        if (!this.target.firstChild) {
            this.target.textContent = 'Chargement de JellyH TV…';
        } else {
            this.target.querySelectorAll('button,a').forEach(node => {
                node.tabIndex = 0;
            });
        }
        const serverId = this.client?.serverId();
        const userId = this.client?.getCurrentUserId();
        if (owner !== `${serverId}:${userId}`) {
            owner = `${serverId}:${userId}`;
            focusState = {};
        }
        const api = ServerConnections.getApi(serverId);
        const options = { userId, limit: 18, imageTypeLimit: 1, fields: ['Overview'], enableImageTypes: ['Primary', 'Backdrop', 'Thumb'] };
        const fetch = query => queryClient.fetchQuery({ ...query, staleTime: 0, retry: false });
        const results = api ? await Promise.allSettled([
            fetch(getUserViewsQuery(api, { userId })),
            fetch(getResumeItemsQuery(api, { ...options, mediaTypes: ['Video'] })),
            fetch(getLatestMediaQuery(api, { ...options, includeItemTypes: ['Movie', 'Series', 'Episode'], groupItems: true }))
        ]) : [];
        if (active !== this || run !== this.run || !this.target.isConnected) return;
        const rows = [];
        const resume = results[1]?.value?.Items || [];
        const recent = results[2]?.value || [];
        rows.push({ key: 'resume', title: 'Reprendre la lecture', items: resume.filter(x => x.Id) });
        rows.push({ key: 'recent', title: 'Ajouts récents', items: recent.filter(x => x.Id) });
        const views = (results[0]?.value?.Items || []).filter(x => x.Id);
        const libraries = views.map(x => ({name:x.Name, url:appRouter.getRouteUrl(x)}));
        const details = item => appRouter.show(appRouter.getRouteUrl(item, { context: 'home' }));
        const rendered = renderTvHome(this.target, {
            rows, libraries, state: focusState, details,
            image: (id, type, tag, maxWidth) => this.client.getScaledImageUrl(id, { type, tag, maxWidth, quality: 85 }),
            resume: item => { playbackManager.play({ ids:[item.Id], serverId, startPositionTicks:item.UserData.PlaybackPositionTicks }).catch(() => details(item)); },
            warning: results.length === 0 || results.some(r => r.status === 'rejected') ? 'Une partie du catalogue est indisponible.' : ''
        });
        // Append shelves without replacing the focused card while the catalogue loads.
        for (let i = 0; i < views.length; i += 4) {
            const batch = await Promise.allSettled(views.slice(i, i + 4).map(async view => ({
                key: `library-${view.Id}`,
                title: `Ajouts récents · ${view.Name}`,
                items: (await fetch(getLatestMediaQuery(api, {
                    ...options, parentId: view.Id, limit: 12, groupItems: true
                }))).filter(item => item.Id)
            })));
            if (active !== this || run !== this.run || !this.target.isConnected) return;
            rendered.appendRows(batch.filter(r => r.status === 'fulfilled').map(r => r.value));
        }
    }

    hide() {
        this.run++;
        this.target.hidden = true;
        if (active === this) {
            active = undefined;
            document.body.classList.remove('jhtv-active');
        }
    }
}
