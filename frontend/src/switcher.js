// The quick switcher (Ctrl+K): find a session by fuzzy name.

import {rank, score} from './fuzzy';
import {$, el, store} from './ui';
import {app} from './main';

// ---------------------------------------------------------------- quick switcher

// quickSwitcher lists sessions, most recently used first (the current one
// last, so Enter on an empty query goes back to the previous session), and
// fuzzy-filters them by name, host and path as you type.
function quickSwitcher() {
    const dlg = $('#dlg-switch');
    if (dlg.open || !app.order.length) return;
    const input = dlg.querySelector('input');
    const list = dlg.querySelector('.switch-list');
    const recent = app.mru.map(id => app.sessions.get(id)).filter(s => s && s !== app.active);
    const rest = app.order.filter(s => !recent.includes(s) && s !== app.active);
    const items = [...recent, ...rest, ...(app.active ? [app.active] : [])];
    let shown = [];
    let sel = 0;

    const highlight = (text, q) => {
        const pos = [];
        if (q && score(q, text, pos) < 0) pos.length = 0;
        const span = el('span', {className: 'name'});
        [...text].forEach((ch, i) => span.append(pos.includes(i) ? el('b', {textContent: ch}) : ch));
        return span;
    };
    const render = () => {
        const q = input.value.trim();
        shown = rank(items, q, s => [[s.data.name, 2], [s.data.group, 1], [s.data.host, 1], [s.data.local_path, 1],
            [s.data.description, 1, true]]); // the description: as typed
        sel = Math.min(sel, Math.max(0, shown.length - 1));
        list.replaceChildren(...shown.map((s, i) => {
            const where = `${s.data.group ? s.data.group + ' · ' : ''}${s.data.host} · ${s.data.local_path}`;
            const row = el('div', {className: 'switch-item' + (i === sel ? ' selected' : ''),
                    title: [s.data.name, where, s.data.description].filter(Boolean).join('\n')},
                el('span', {className: 'dot ' + s.dotClass()}),
                highlight(s.data.name, q),
                el('span', {className: 'where', textContent: where}),
                s === app.active ? el('span', {className: 'current', textContent: 'current'}) : '',
                s.data.description ? el('span', {className: 'desc', textContent: s.data.description.split('\n')[0]}) : '');
            row.onmousedown = e => {
                e.preventDefault();
                choose(i);
            };
            return row;
        }));
        if (!shown.length) list.append(el('div', {className: 'switch-empty', textContent: 'No matching session'}));
        list.children[sel]?.scrollIntoView({block: 'nearest'});
    };
    const choose = i => {
        const s = shown[i];
        dlg.close();
        if (s) app.select(s);
    };
    // Resizable (drag its corner); the size is kept for next time.
    const size = store.get('switcherSize', null);
    dlg.style.width = size ? size.w + 'px' : '';
    dlg.style.height = size ? size.h + 'px' : '';
    input.value = '';
    input.oninput = () => {
        sel = 0;
        render();
    };
    input.onkeydown = e => {
        if (e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey)) sel = (sel + 1) % Math.max(1, shown.length);
        else if (e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey)) sel = (sel - 1 + shown.length) % Math.max(1, shown.length);
        else if (e.key === 'Enter') return choose(sel);
        else return;
        e.preventDefault();
        render();
    };
    dlg.addEventListener('close', () => {
        // Resizing sets the inline size (closed, it measures 0).
        if (dlg.style.height) store.set('switcherSize', {w: parseFloat(dlg.style.width), h: parseFloat(dlg.style.height)});
        app.focusActive();
    }, {once: true});
    render();
    dlg.showModal();
    input.focus();
}

export {quickSwitcher};
