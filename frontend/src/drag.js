// Drag & drop in the sidebar: sessions between folders and hosts, folders into folders.

import {MoveSession, SetSessionGroup} from '../wailsjs/go/main/App';
import {confirmDialog} from './dialogs';
import {app} from './main';

// ---------------------------------------------------------------- drag & drop

let dragged = null;

function enableDrag(item) {
    item.addEventListener('dragstart', e => {
        dragged = item;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', item.dataset.id);
    });
    item.addEventListener('dragend', () => {
        dragged = null;
        clearDropMarks();
    });
}

function clearDropMarks() {
    document.querySelectorAll('.drop-before, .drop-end').forEach(x => x.classList.remove('drop-before', 'drop-end'));
}

// Sessions can be reordered within their folder and host only.
function enableDrop(container, group, host) {
    const target = e => {
        if (!dragged || dragged.dataset.host !== host || dragged.dataset.group !== group) return null;
        const item = e.target.closest('.session');
        return item && item !== dragged ? item : 'end';
    };
    container.addEventListener('dragover', e => {
        const t = target(e);
        if (!t) return;
        e.preventDefault();
        clearDropMarks();
        t === 'end' ? container.classList.add('drop-end') : t.classList.add('drop-before');
    });
    container.addEventListener('dragleave', e => {
        if (!container.contains(e.relatedTarget)) clearDropMarks();
    });
    container.addEventListener('drop', async e => {
        const t = target(e);
        if (!t) return;
        e.preventDefault();
        const id = dragged.dataset.id;
        clearDropMarks();
        await moveSession(id, t === 'end' ? nextOutside(group, host) : t.dataset.id);
    });
}

// Dropping a session on a folder header moves it into that folder.
function enableFolderDrop(head, group) {
    head.addEventListener('dragover', e => {
        if (!dragged || dragged.dataset.group === group) return;
        e.preventDefault();
        clearDropMarks();
        head.classList.add('drop-into');
    });
    head.addEventListener('dragleave', () => head.classList.remove('drop-into'));
    head.addEventListener('drop', async e => {
        if (!dragged || dragged.dataset.group === group) return;
        e.preventDefault();
        head.classList.remove('drop-into');
        await setGroup(dragged.dataset.id, group);
    });
}

// The backend order is one flat list; "end of a folder/host block" means
// "before the first later session outside the block", or the very end.
function nextOutside(group, host) {
    const all = app.state.sessions;
    const inBlock = d => d.host === host && d.group === group;
    let last = -1;
    all.forEach((d, i) => inBlock(d) && (last = i));
    return all.slice(last + 1).find(d => !inBlock(d))?.id ?? '';
}

async function moveSession(id, beforeID) {
    try {
        await MoveSession(id, beforeID);
    } catch (err) {
        await confirmDialog({title: 'Could not reorder', text: String(err), ok: null});
    }
    await app.reload();
}

// Move up/down within the folder and host, for keyboard users.
function moveBy(s, delta) {
    const block = app.order.filter(o => o.data.host === s.data.host && o.data.group === s.data.group);
    const i = block.indexOf(s);
    const j = i + delta;
    if (j < 0 || j >= block.length) return;
    // Moving down by one == moving before the item two places down.
    const before = delta < 0 ? block[j].id : (block[j + 1]?.id ?? nextOutside(s.data.group, s.data.host));
    moveSession(s.id, before);
}

async function setGroup(id, group) {
    try {
        await SetSessionGroup(id, group);
    } catch (err) {
        await confirmDialog({title: 'Could not move session', text: err?.message ?? String(err), ok: null});
    }
    await app.reload();
}

async function groupAction(fn, title) {
    try {
        await fn();
    } catch (err) {
        await confirmDialog({title, text: err?.message ?? String(err), ok: null});
    }
    await app.reload();
}

export {enableDrag, enableDrop, enableFolderDrop, groupAction, moveBy, setGroup};
