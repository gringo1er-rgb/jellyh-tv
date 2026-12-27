import fs from 'fs';
import gulp from 'gulp';
import gulpif from 'gulp-if';
import { deleteAsync as del } from 'del';
import dom from 'gulp-dom';
import path from 'path';
import scan from 'gulp-scan';

// Allow overriding of jellyfin-web directory
let WEB_DIR = process.env.JELLYFIN_WEB_DIR || 'node_modules/jellyfin-web/dist';
WEB_DIR = path.resolve(WEB_DIR);
console.info('Using jellyfin-web from', WEB_DIR);

const DISCARD_UNUSED_FONTS = process.env.DISCARD_UNUSED_FONTS !== '0';
const SLIM_TV = process.env.SLIM_TV !== '0';

const paths = {
    assets: {
        src: [
            WEB_DIR + '/**/*',
            '!' + WEB_DIR + '/index.html',
            ...(SLIM_TV ? [
                // Langues d'interface : conserver uniquement FR et EN (sans impact sur audio/sous-titres des médias).
                '!' + WEB_DIR + '/!(fr|fr-ca|en-us|en_US|en-gb)-json.*.chunk.js',
                // Bibliothèques inutilisées sur TV Tizen 8 (lecteur PDF, archives BD, fallback asm.js non-WASM).
                '!' + WEB_DIR + '/libraries/pdf.worker.js*',
                '!' + WEB_DIR + '/node_modules.pdfjs-dist.*.chunk.js*',
                '!' + WEB_DIR + '/libraries/libarchive.wasm',
                '!' + WEB_DIR + '/libraries/subtitles-octopus-worker-legacy.js'
            ] : [])
        ],
        dest: 'www/'
    },
    index: {
        src: WEB_DIR + '/index.html',
        dest: 'www/'
    }
};

// Clean the www directory
function clean() {
    return del([
        'www'
    ]);
}

// Search for used fonts and add them to assets
function searchFonts() {
    if (!DISCARD_UNUSED_FONTS) return Promise.resolve('skipped');

    const assets = paths.assets.src;

    assets.push('!' + WEB_DIR + '/*.woff2');

    return gulp.src(WEB_DIR + '/main*.js')
        .pipe(scan({
            term: /[a-z0-9._-]*\.woff2/gi,
            fn: function (match) {
                const font = WEB_DIR + '/' + match;
                if (!assets.includes(font) && fs.existsSync(font)) {
                    console.debug(`Found font ${match}`);
                    assets.push(font);
                }
            }
        }));
}

// Copy unmodified assets
function copy() {
    return gulp.src(paths.assets.src, { encoding: false })
        .pipe(gulp.dest(paths.assets.dest));
}

// Add required tags to index.html
function modifyIndex() {
    return gulp.src(paths.index.src)
        .pipe(dom(function() {
            // inject CSP meta tag
            const meta = this.createElement('meta');
            meta.setAttribute('http-equiv', 'Content-Security-Policy');
            meta.setAttribute('content', 'default-src * \'self\' \'unsafe-inline\' \'unsafe-eval\' data: gap: file: filesystem: ws: wss:;');
            this.head.appendChild(meta);

            // Use the packaged launcher icon before the Web bundle runs as well.
            this.documentElement.classList.add('jellyh-tv');
            this.title = 'JellyH TV';
            this.querySelector('meta[name="application-name"]')?.setAttribute('content', 'JellyH TV');
            const icon = this.querySelector('link[rel="shortcut icon"]') || this.createElement('link');
            icon.setAttribute('rel', 'icon');
            icon.setAttribute('type', 'image/png');
            icon.setAttribute('href', '../icon.png');
            this.head.appendChild(icon);
            const branding = this.createElement('link');
            branding.setAttribute('rel', 'stylesheet');
            branding.setAttribute('href', '../branding.css');
            this.head.appendChild(branding);
            const splash = this.querySelector('#reactRoot .splashLogo');
            if (!splash) throw new Error('Cannot replace Jellyfin startup logo: splash element missing');
            splash.className = 'jellyh-startup';
            const logo = this.createElement('img');
            logo.setAttribute('src', '../icon.png');
            logo.setAttribute('width', '512');
            logo.setAttribute('height', '512');
            logo.setAttribute('alt', 'JellyH TV');
            splash.appendChild(logo);

            // Search for injected main.bundle
            let apploader = this.querySelector('script[src^=main]');

            if (apploader) {
                console.debug('Found injected main.bundle');
                apploader.setAttribute('defer', '');
            } else {
                // Search for injected apploader
                apploader = this.body.querySelector('script[src*="apploader"]');

                if (apploader) {
                    console.debug('Found injected apploader');
                    apploader.setAttribute('defer', '');
                } else {
                    console.debug('Inject apploader');

                    // inject apploader.js
                    apploader = this.createElement('script');
                    apploader.setAttribute('src', 'scripts/apploader.js');
                    apploader.setAttribute('defer', '');
                    this.body.appendChild(apploader);
                }
            }

            const injectTarget = apploader.parentNode;

            // inject webapis.js
            const webapis = this.createElement('script');
            webapis.setAttribute('src', '$WEBAPIS/webapis/webapis.js');
            injectTarget.insertBefore(webapis, apploader);

            // inject appMode script
            const appMode = this.createElement('script');
            appMode.text = 'window.appMode=\'cordova\';';
            injectTarget.insertBefore(appMode, apploader);

            // inject tizen.js
            const tizen = this.createElement('script');
            tizen.setAttribute('src', '../tizen.js');
            tizen.setAttribute('defer', '');
            injectTarget.insertBefore(tizen, apploader);

            return this;
        }))
        .pipe(gulp.dest(paths.index.dest))
}

// Default build task
const build = gulp.series(
    clean,
    searchFonts,
    gulp.parallel(copy, modifyIndex)
);

// Export tasks so they can be run individually
export {
    clean,
    copy,
    modifyIndex
};
// Export default task
export default build;
