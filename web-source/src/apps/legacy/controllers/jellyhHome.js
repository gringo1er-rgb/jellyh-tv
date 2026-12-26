import { getLatestMediaQuery } from 'apps/legacy/features/libraries/api/useLatestMedia';
import { getNextUpQuery } from 'apps/legacy/features/libraries/api/useNextUp';
import { getResumeItemsQuery } from 'apps/legacy/features/libraries/api/useResumeItems';
import { playbackManager } from 'components/playback/playbackmanager';
import { appRouter } from 'components/router/appRouter';
import { getUserViewsQuery } from 'hooks/api/useUserViews';
import ServerConnections from 'lib/jellyfin-apiclient/ServerConnections';
import * as userSettings from 'scripts/settings/userSettings';
import { toIsoDateOnlyString } from 'utils/date';
import { queryClient } from 'utils/query/queryClient';
import { hasHomeSections, loadHomeOptions, saveHomeOptions } from './jellyhHomeOptions.mjs';
import { dedupeLatest } from './jellyhNavigation.mjs';
import { renderTvHome } from './jellyhView.mjs';

let owner;
let focusState = {};
let active;

export class JellyHTvHome {
    constructor(target, client) {
        this.target = target;
        this.client = client;
        this.run = 0;
    }

    async show(useCache = false) {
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
        const accountKey = `${serverId}:${userId}`;
        if (owner !== accountKey) {
            owner = accountKey;
            focusState = {};
        }
        const preferences = loadHomeOptions(accountKey);
        const api = ServerConnections.getApi(serverId);
        const options = { userId, limit: 18, imageTypeLimit: 1, fields: ['Overview'], enableImageTypes: ['Primary', 'Backdrop', 'Thumb'] };
        const fetch = query => queryClient.fetchQuery({ ...query, staleTime: useCache ? 10000 : 0, retry: false });
        const current = () => active === this && run === this.run && this.target.isConnected;
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - userSettings.maxDaysForNextUp());
        // The extra request must not delay the rest of the home page.
        const nextUp = api && preferences.nextup ? fetch(getNextUpQuery(api, {
            ...options, enableTotalRecordCount: false, enableResumable: false,
            enableRewatching: userSettings.enableRewatchingInNextUp(),
            nextUpDateCutoff: toIsoDateOnlyString(cutoff)
        })).catch(() => null) : null;
        const results = api ? await Promise.allSettled([
            fetch(getUserViewsQuery(api, { userId })),
            preferences.resume && fetch(getResumeItemsQuery(api, { ...options, mediaTypes: ['Video'] })),
            preferences.recent && fetch(getLatestMediaQuery(api, { ...options, includeItemTypes: ['Movie', 'Episode'], groupItems: true }))
        ]) : [];
        if (!current()) return;
        const rows = [];
        const resume = results[1]?.value?.Items || [];
        const recent = results[2]?.value || [];
        rows.push({ key: 'resume', order: 0, title: 'Reprendre la lecture', items: resume.filter(x => x.Id) });
        rows.push({ key: 'recent', order: 2, title: 'Ajouts récents', items: dedupeLatest(recent) });
        const views = (results[0]?.value?.Items || []).filter(x => x.Id);
        window.JELLYH_VIEWS = views; // tuiles illustrées des onglets mobiles (android.js)
        const libraries = views.map(x => ({name:x.Name, url:appRouter.getRouteUrl(x)}));
        const details = item => appRouter.show(appRouter.getRouteUrl(item, { context: 'home' }));
        const rendered = renderTvHome(this.target, {
            rows, libraries, state: focusState, details,
            settings: {
                value: preferences,
                save: value => { saveHomeOptions(accountKey, value); void this.show(true); }
            },
            emptyHint: hasHomeSections(preferences) ? undefined : 'Toutes les rubriques sont masquées. Utilise « Options de l’accueil » pour en afficher.',
            image: (id, type, tag, maxWidth, quality) => this.client.getScaledImageUrl(id, { type, tag, maxWidth, quality }),
            resume: item => { playbackManager.play({ ids:[item.Id], serverId, startPositionTicks:item.UserData.PlaybackPositionTicks }).catch(() => details(item)); },
            warning: results.length === 0 || results.some(r => r.status === 'rejected') ? 'Une partie du catalogue est indisponible.' : ''
        });
        if (nextUp) void nextUp.then(result => {
            if (!current()) return;
            const resumeIds = new Set(resume.map(item => item.Id));
            const items = (result?.Items || []).filter(item => item.Id && !resumeIds.has(item.Id));
            rendered.appendRows([{ key: 'nextup', order: 1, title: 'À suivre', items }]);
        });
        // Append shelves without replacing the focused card while the catalogue loads.
        if (!preferences.libraries) return;
        for (let i = 0; i < views.length; i += 4) {
            const batch = await Promise.allSettled(views.slice(i, i + 4).map(async (view, offset) => ({
                key: `library-${view.Id}`,
                order: 3 + i + offset,
                title: `Ajouts récents · ${view.Name}`,
                items: dedupeLatest(await fetch(getLatestMediaQuery(api, {
                    ...options, parentId: view.Id, limit: 12, groupItems: true
                })))
            })));
            if (!current()) return;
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
