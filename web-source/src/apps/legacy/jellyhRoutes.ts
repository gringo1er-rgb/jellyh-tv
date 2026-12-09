export function isJellyHTvPage(path: string): boolean {
    return Boolean((globalThis as Record<string, unknown>).JellyHTvPreview)
        && /^\/(home|movies|tv|list|details|search)\/?$/i.test(path);
}