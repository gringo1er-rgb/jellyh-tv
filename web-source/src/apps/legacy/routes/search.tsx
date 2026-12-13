import type { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import React, { type FC, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDebounceValue } from 'usehooks-ts';

const JH = typeof globalThis !== 'undefined' && !!(globalThis as Record<string, unknown>).JellyHTvPreview;

const JellyHSearchPage: FC = () => {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        let ctrl: { destroy?: () => void } | undefined;
        let disposed = false;
        import('../controllers/jellyh/search').then(({ default: C }) => {
            if (!disposed && ref.current) {
                ctrl = new C(ref.current) as never;
                // Le routeur legacy attend un événement viewshow pour libérer
                // promiseShow ; les pages React ne le déclenchent jamais, ce qui
                // gelait toute navigation ultérieure (rail, retour, Retour TV).
                document.dispatchEvent(new CustomEvent('viewshow'));
            }
        });
        return () => { disposed = true; ctrl?.destroy?.(); };
    }, []);
    return <div ref={ref} />;
};

import SearchFields from 'apps/legacy/features/search/components/SearchFields';
import SearchResults from 'apps/legacy/features/search/components/SearchResults';
import SearchSuggestions from 'apps/legacy/features/search/components/SearchSuggestions';
import Page from 'components/Page';
import useSearchParam from 'hooks/useSearchParam';
import globalize from 'lib/globalize';

const COLLECTION_TYPE_PARAM = 'collectionType';
const PARENT_ID_PARAM = 'parentId';
const QUERY_PARAM = 'query';

const Search: FC = () => {
    const [searchParams] = useSearchParams();
    const parentIdQuery = searchParams.get(PARENT_ID_PARAM) || undefined;
    const collectionTypeQuery = (searchParams.get(COLLECTION_TYPE_PARAM) || undefined) as CollectionType | undefined;
    const [ query, setQuery ] = useSearchParam(QUERY_PARAM);
    const [debouncedQuery] = useDebounceValue(query, 500);

    return (
        <Page
            id='searchPage'
            title={globalize.translate('Search')}
            className='mainAnimatedPage libraryPage allLibraryPage noSecondaryNavPage'
        >
            <SearchFields query={query} onSearch={setQuery} />
            {!debouncedQuery ? (
                <SearchSuggestions
                    parentId={parentIdQuery}
                />
            ) : (
                <SearchResults
                    parentId={parentIdQuery}
                    collectionType={collectionTypeQuery}
                    query={debouncedQuery}
                />
            )}
        </Page>
    );
};

export default JH ? JellyHSearchPage : Search;
