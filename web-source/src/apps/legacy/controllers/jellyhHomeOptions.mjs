import { el, keyName } from './jellyh/jellyhKit.mjs';

const sections = [
    ['resume', 'Reprendre la lecture'],
    ['nextup', 'À suivre'],
    ['recent', 'Ajouts récents'],
    ['libraries', 'Ajouts par médiathèque']
];
const options = [...sections, ['backdrop', 'Fond d’écran dynamique']];
const memory = new Map();
const keyFor = owner => `jellyh:home-sections:v1:${owner}`;
const flags = value => Object.fromEntries(options.map(([id]) => [id, value?.[id] !== false]));

export const hasHomeSections = value => sections.some(([id]) => value[id]);

export function loadHomeOptions(owner) {
    if (memory.has(owner)) return flags(memory.get(owner));
    try {
        return flags(JSON.parse(localStorage.getItem(keyFor(owner))));
    } catch (e) {
        return flags();
    }
}

export function saveHomeOptions(owner, value) {
    const next = flags(value);
    memory.set(owner, next);
    try {
        localStorage.setItem(keyFor(owner), JSON.stringify(next));
    } catch (e) {
        // If storage is unavailable, the in-session choice still applies.
    }
}

export function homeOptionsDialog(panel, settings) {
    let overlay;
    let opener;
    let controls = [];

    function close() {
        overlay.remove();
        overlay = null;
        opener.setAttribute('aria-expanded', 'false');
        opener.focus();
    }

    function open(button) {
        if (overlay) return;
        opener = button;
        button.setAttribute('aria-expanded', 'true');
        const draft = flags(settings.value);
        overlay = el('div', 'jhtv-home-options-overlay');
        const dialog = el('section', 'jhtv-home-options');
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-label', 'Options de l’accueil');
        dialog.setAttribute('aria-modal', 'true');
        dialog.append(el('h2', '', 'Options de l’accueil'), el('p', '', 'Choisis les rangées à afficher et le fond de l’accueil. Les rangées apparaissent quand du contenu est disponible.'));
        const group = el('div', 'jhtv-home-options-list');
        controls = options.map(([id, title]) => {
            const toggle = el('button', 'jhtv-sortopt jhtv-home-toggle');
            toggle.type = 'button';
            toggle.setAttribute('aria-label', title);
            const status = el('span', 'jhtv-home-option-status');
            status.setAttribute('aria-hidden', 'true');
            toggle.append(el('span', '', title), status);
            function reflect() {
                toggle.setAttribute('aria-pressed', String(draft[id]));
                status.textContent = id === 'backdrop' ? (draft[id] ? 'Activé' : 'Anthracite') : (draft[id] ? 'Affichée' : 'Masquée');
            }
            toggle.onclick = () => { draft[id] = !draft[id]; reflect(); };
            reflect();
            group.append(toggle);
            return toggle;
        });
        dialog.append(group);
        const actions = el('div', 'jhtv-actions');
        const cancel = el('button', 'jhtv-btn', 'Annuler');
        const save = el('button', 'jhtv-btn', 'Enregistrer');
        cancel.type = save.type = 'button';
        cancel.onclick = close;
        save.onclick = () => {
            close();
            if (options.some(([id]) => draft[id] !== settings.value[id])) settings.save(draft);
        };
        controls.push(cancel, save);
        actions.append(cancel, save);
        dialog.append(actions);
        overlay.append(dialog);
        panel.append(overlay);
        controls[0].focus();
    }

    function handleKey(event) {
        if (!overlay) return false;
        const key = keyName(event);
        const cancel = [27, 10009, 461].includes(event.keyCode) || ['Escape', 'Back', 'BrowserBack', 'GoBack'].includes(key);
        if (!cancel && !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Tab'].includes(key)) return false;
        event.preventDefault();
        event.stopPropagation();
        if (cancel) close();
        else {
            const i = controls.indexOf(document.activeElement);
            if (i < 0) controls[0].focus();
            else if (key === 'Enter') { if (!event.repeat) controls[i].click(); }
            else {
                const backward = ['ArrowUp', 'ArrowLeft'].includes(key) || (key === 'Tab' && event.shiftKey);
                controls[(i + (backward ? -1 : 1) + controls.length) % controls.length].focus();
            }
        }
        return true;
    }
    return { open, handleKey };
}
