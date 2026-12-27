import test from 'node:test';
import assert from 'node:assert/strict';
import { nextFocus, heroArt, dedupeLatest, hasRealId } from '../web-source/src/apps/legacy/controllers/jellyhNavigation.mjs';

const rows = [['resume', 'old'], ['recent', 'new', 'last']];
test('la gauche depuis le premier titre ouvre la sélection du menu', () => {
    assert.deepEqual(nextFocus(rows, ['resume', 'old'], 'ArrowLeft', 3), ['menu', 0]);
});
test('descendre préserve la colonne et monter la borne sur une petite rangée', () => {
    assert.deepEqual(nextFocus(rows, ['recent', 'last'], 'ArrowUp', 3), ['resume', 'old']);
    assert.deepEqual(nextFocus(rows, ['resume', 'old'], 'ArrowDown', 3), ['recent', 'new']);
});
test('la droite depuis le menu reprend la dernière affiche', () => {
    assert.deepEqual(nextFocus(rows, ['menu', 2], 'ArrowRight', 3, ['recent','last']), ['recent','last']);
});
test('la navigation reste bornée et un catalogue vide est utilisable', () => {
    assert.deepEqual(nextFocus([], ['menu', 0], 'ArrowRight', 3), ['menu', 0]);
    assert.deepEqual(nextFocus(rows, ['menu', 2], 'ArrowDown', 3), ['menu', 2]);
    assert.deepEqual(nextFocus(rows, ['recent', 'last'], 'ArrowRight', 3), ['recent', 'last']);
});
test('un épisode sans décor propre hérite du décor fourni par Jellyfin', () => {
    assert.deepEqual(heroArt({Id:'episode', ParentBackdropItemId:'series', ParentBackdropImageTags:['tag']}), ['series', 'Backdrop', 'tag']);
    assert.deepEqual(heroArt({Id:'film', BackdropImageTags:['own']}), ['film', 'Backdrop', 'own']);
    assert.equal(heroArt({Id:'missing'}), null);
});
test('dedupeLatest élimine les doublons de série et les épisodes redondants', () => {
    const dupSeries = [
        { Id: 'hp', Type: 'Series', Name: 'Harry Potter' },
        { Id: 'hp', Type: 'Series', Name: 'Harry Potter' },
        { Id: 'mc', Type: 'Series', Name: 'Monte-Cristo' }
    ];
    assert.deepEqual(dedupeLatest(dupSeries).map(x => x.Id), ['hp', 'mc']);
    const mixedSeriesAndEp = [
        { Id: 'ep1', Type: 'Episode', SeriesId: 'hp', Name: 'Le Survivant' },
        { Id: 'hp', Type: 'Series', Name: 'Harry Potter' },
        { Id: 'ep2', Type: 'Episode', SeriesId: 'hp', Name: 'Le Choixpeau magique' }
    ];
    assert.deepEqual(dedupeLatest(mixedSeriesAndEp).map(x => x.Id), ['hp']);
    const twoUngroupedEps = [
        { Id: 'ep1', Type: 'Episode', SeriesId: 'hp', Name: 'Le Survivant' },
        { Id: 'ep2', Type: 'Episode', SeriesId: 'hp', Name: 'Le Choixpeau magique' },
        { Id: 'm1', Type: 'Movie', Name: 'Dune' }
    ];
    assert.deepEqual(dedupeLatest(twoUngroupedEps).map(x => x.Id), ['ep1', 'm1']);
});
test('hasRealId rejette les GUID zéro et dedupeLatest conserve les épisodes orphelins distincts', () => {
    assert.equal(hasRealId('00000000-0000-0000-0000-000000000000'), false);
    assert.equal(hasRealId('00000000000000000000000000000000'), false);
    assert.equal(hasRealId(''), false);
    assert.equal(hasRealId(null), false);
    assert.equal(hasRealId('70fbeaad2e21c7f79d7cd675ddc2141e'), true);
    const orphans = [
        { Id: 'o1', Type: 'Episode', SeriesId: '00000000000000000000000000000000', Name: 'Meurtres au paradis S12E09' },
        { Id: 'o2', Type: 'Episode', SeriesId: '00000000000000000000000000000000', Name: 'Indochine Arena Tour' }
    ];
    assert.deepEqual(dedupeLatest(orphans).map(x => x.Id), ['o1', 'o2']);
});
