// Shared DOM helpers.

import {ClipboardGetText, ClipboardSetText} from '../wailsjs/runtime/runtime';
import {edgeAt, resized} from './resize.js';
import {messageMs} from './intervals';

export const $ = sel => document.querySelector(sel);
export const el = (tag, props = {}, ...children) => {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...children);
    return e;
};

// Small per-machine UI memory (last session, collapsed groups). Optional.
// prefix: a profile (-profile) gets its own keys ("sw:<profile>:"), as the
// browser storage itself is shared.
export const store = {
    prefix: 'sw:',
    get(k, d) {
        try {
            return JSON.parse(localStorage.getItem(this.prefix + k)) ?? d;
        } catch {
            return d;
        }
    },
    set(k, v) {
        try {
            localStorage.setItem(this.prefix + k, JSON.stringify(v));
        } catch {
        }
    },
};

// toast shows a short message at the bottom right, for as long as Settings
// → Appearance says (an error twice as long).
export function toast(text, bad = false) {
    const t = el('div', {className: 'toast' + (bad ? ' bad' : ''), textContent: text});
    document.body.append(t);
    setTimeout(() => t.remove(), messageMs(bad ? 'error' : 'info'));
}

// toastButton shows a message with a button (at least 15 seconds, see
// messageMs); the button runs action and closes it.
export function toastButton(text, label, action) {
    const b = el('button', {type: 'button', textContent: label});
    const t = el('div', {className: 'toast with-button'}, el('span', {textContent: text}), b);
    b.onclick = () => {
        t.remove();
        action();
    };
    document.body.append(t);
    setTimeout(() => t.remove(), messageMs('button'));
}

// balloon shows a balloon next to target once the mouse has rested on it
// for delay() milliseconds: fill() returns its contents. It goes when the
// mouse leaves, a button is pressed, the list scrolls or a menu opens.
let balloonTimer = 0;

export function balloon(target, fill, delay) {
    target.addEventListener('mouseenter', () => {
        hideBalloon();
        balloonTimer = setTimeout(() => showBalloon(target, fill()), delay());
    });
    for (const ev of ['mouseleave', 'mousedown', 'contextmenu', 'dragstart', 'wheel']) target.addEventListener(ev, hideBalloon);
}

function showBalloon(target, children) {
    if (!target.isConnected) return;
    let b = $('#balloon');
    if (!b) {
        b = el('div', {id: 'balloon', role: 'tooltip'});
        document.body.append(b);
    }
    b.replaceChildren(...children);
    b.hidden = false;
    const r = target.getBoundingClientRect(), w = b.offsetWidth, h = b.offsetHeight;
    b.style.left = Math.max(4, Math.min(r.right + 8, innerWidth - w - 4)) + 'px';
    b.style.top = Math.max(4, Math.min(r.top, innerHeight - h - 4)) + 'px';
}

export function hideBalloon() {
    clearTimeout(balloonTimer);
    const b = $('#balloon');
    if (b) b.hidden = true;
}

addEventListener('blur', hideBalloon); // the window loses focus

// showMenu opens the context menu at (x, y). items: {label, action, danger, disabled},
// {label, submenu: items} (opens next to it on hover, → or Enter),
// {info} (a line of text, not clickable) or '-'.
export function showMenu(x, y, items) {
    hideBalloon();
    const m = $('#menu');
    const prevFocus = document.activeElement;
    // A modal dialog is drawn above everything (the top layer): the menu
    // goes into the open dialog then, else it would be hidden behind it.
    const host = [...document.querySelectorAll('dialog[open]')].filter(isModal).pop() ?? document.body;
    if (m.parentElement !== host) host.append(m);
    fillMenu(m, items);
    m.hidden = false;
    m.restoreFocus = prevFocus;
    const r = m.getBoundingClientRect();
    m.style.left = Math.min(x, innerWidth - r.width - 4) + 'px';
    m.style.top = Math.min(y, innerHeight - r.height - 4) + 'px';
    m.onkeydown = menuKey;
    // Keys work in a menu of info lines only, too (Esc closes it).
    m.tabIndex = -1;
    (enabledItems(m)[0] ?? m).focus();
}

// fillMenu puts the items into box: the menu, or a submenu inside it.
function fillMenu(box, items) {
    box.replaceChildren(...items.map(it => {
        if (it === '-') return el('hr');
        if (it.info) return el('div', {className: 'info', textContent: it.info, title: it.title ?? ''});
        const b = el('button', {textContent: it.label, className: (it.danger ? 'danger' : '') + (it.submenu ? ' has-sub' : ''),
            disabled: !!it.disabled || (it.submenu && !it.submenu.length), title: it.title ?? ''});
        if (it.submenu) {
            b.append(el('span', {className: 'sub-arrow', textContent: '▸'}));
            b.onclick = () => openSubmenu(b, it.submenu, true);
            b.onmouseenter = () => openSubmenu(b, it.submenu, false);
        } else {
            b.onclick = () => {
                hideMenu(); // focus back first; dialogs opened by the action take it from there
                it.action();
            };
            if (box.id === 'menu') b.onmouseenter = closeSubmenu;
        }
        return b;
    }));
}

// openSubmenu shows a submenu next to its item b (inside #menu, so a click
// in it is a click in the menu); focus: on its first item (keys).
function openSubmenu(b, items, focus) {
    let sub = $('#menu > .submenu');
    if (sub?.owner !== b) {
        closeSubmenu();
        sub = el('div', {className: 'menu submenu'});
        sub.owner = b;
        fillMenu(sub, items);
        $('#menu').append(sub);
        b.classList.add('open');
        const r = b.getBoundingClientRect(), w = sub.offsetWidth, h = sub.offsetHeight;
        sub.style.left = (r.right - 2 + w > innerWidth - 4 ? Math.max(4, r.left - w + 2) : r.right - 2) + 'px';
        sub.style.top = Math.max(4, Math.min(r.top - 5, innerHeight - h - 4)) + 'px';
    }
    if (focus) (enabledItems(sub)[0] ?? b).focus();
}

function closeSubmenu() {
    const sub = $('#menu > .submenu');
    if (!sub) return;
    sub.owner.classList.remove('open');
    sub.remove();
}

const enabledItems = box => [...box.children].filter(c => c.tagName === 'BUTTON' && !c.disabled);

// Menus work from the keyboard: arrows, Home/End, Enter, Esc, and typing
// a letter jumps to the next item starting with it. → opens a submenu,
// ← and Esc close it.
function menuKey(e) {
    const cur = document.activeElement;
    const box = cur?.closest('.menu') ?? $('#menu');
    const inSub = box.classList.contains('submenu');
    const items = enabledItems(box);
    const i = items.indexOf(cur);
    const go = j => {
        if (!inSub) closeSubmenu();
        items[(j + items.length) % items.length]?.focus();
    };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(items.length - 1);
    else if (e.key === 'ArrowRight' && cur?.classList.contains('has-sub')) cur.click();
    else if ((e.key === 'ArrowLeft' || e.key === 'Escape') && inSub) {
        const owner = box.owner;
        closeSubmenu();
        owner.focus();
    } else if (e.key === 'Escape') hideMenu();
    else if (e.key === 'Enter' || e.key === ' ') cur?.click();
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const ch = e.key.toLowerCase();
        const order = [...items.slice(i + 1), ...items.slice(0, i + 1)];
        const next = order.find(b => b.textContent.trim().toLowerCase().startsWith(ch));
        if (next) go(items.indexOf(next));
    } else return;
    e.preventDefault();
    e.stopPropagation();
}

// isModal: the dialog was opened with showModal (older WebKit lacks :modal;
// all of this app's dialogs are modal then).
function isModal(d) {
    try {
        return d.matches(':modal');
    } catch {
        return true;
    }
}

// textMenu is the right-click menu of a text field (input, textarea) or of
// read-only text (any other element: Copy and Select all only).
export function textMenu(x, y, field) {
    const k = navigator.platform.startsWith('Mac') ? '⌘' : 'Ctrl+';
    if (!('value' in field) || field.tagName === 'BUTTON') {
        const sel = getSelection();
        const text = sel.rangeCount && field.contains(sel.anchorNode) ? sel.toString() : '';
        return showMenu(x, y, [
            {label: `Copy   ${k}C`, disabled: !text, action: () => ClipboardSetText(text)},
            {label: 'Copy all', disabled: !field.textContent, action: () => ClipboardSetText(field.textContent)},
            {label: 'Select all', action: () => sel.selectAllChildren(field)},
        ]);
    }
    const [from, to] = [field.selectionStart, field.selectionEnd];
    const text = field.value.slice(from, to);
    const editable = !field.readOnly && !field.disabled;
    const back = () => {
        field.focus();
        field.setSelectionRange(from, to);
    };
    // setRangeText does not fire input; listeners (autosave, counters) want it.
    const changed = () => field.dispatchEvent(new Event('input', {bubbles: true}));
    showMenu(x, y, [
        {label: `Cut   ${k}X`, disabled: !text || !editable, action: () => ClipboardSetText(text).then(() => {
            back();
            field.setRangeText('', from, to, 'end');
            changed();
        })},
        {label: `Copy   ${k}C`, disabled: !text, action: () => ClipboardSetText(text).then(back)},
        {label: `Paste   ${k}V`, disabled: !editable, action: () => ClipboardGetText().then(t => {
            back();
            if (!t) return;
            field.setRangeText(t, from, to, 'end');
            changed();
        })},
        {label: 'Select all', action: () => {
            field.focus();
            field.select();
        }},
    ]);
}

// resizable lets a dialog be resized from every side and corner: the
// cursor shows where, a drag there moves that side (SPEC §4.7).
function resizable(dlg) {
    const px = v => parseFloat(v) || 0;
    // The edge under the mouse, for the cursor (styles/windows.css: also on the
    // backdrop, the part just outside the window).
    const mark = edge => edge ? dlg.dataset.resize = edge : delete dlg.dataset.resize;
    let dragging = false;
    dlg.addEventListener('pointermove', e => {
        if (!dragging) mark(edgeAt(dlg.getBoundingClientRect(), e.clientX, e.clientY));
    });
    dlg.addEventListener('pointerleave', () => {
        if (!dragging) mark('');
    });
    dlg.addEventListener('pointerdown', e => {
        const r = dlg.getBoundingClientRect();
        const edge = edgeAt(r, e.clientX, e.clientY);
        if (e.button !== 0 || !edge) return;
        e.preventDefault();
        e.stopPropagation();
        // Sizes in the style are of the content box (or the border box):
        // the outer box is that plus padding and border (pad).
        const cs = getComputedStyle(dlg);
        const pad = cs.boxSizing === 'border-box' ? {x: 0, y: 0} : {x: r.width - px(cs.width), y: r.height - px(cs.height)};
        const min = {width: (px(cs.minWidth) || 200) + pad.x, height: (px(cs.minHeight) || 120) + pad.y};
        const max = {width: cs.maxWidth === 'none' ? innerWidth : px(cs.maxWidth) + pad.x,
            height: cs.maxHeight === 'none' ? innerHeight : px(cs.maxHeight) + pad.y};
        const x0 = e.clientX, y0 = e.clientY;
        dragging = true;
        dlg.setPointerCapture(e.pointerId);
        const move = ev => {
            const b = resized(r, edge, ev.clientX - x0, ev.clientY - y0, min, max, innerWidth, innerHeight);
            Object.assign(dlg.style, {margin: '0', left: b.left + 'px', top: b.top + 'px',
                width: (b.width - pad.x) + 'px', height: (b.height - pad.y) + 'px'});
        };
        const up = () => {
            dlg.removeEventListener('pointermove', move);
            dlg.removeEventListener('pointerup', up);
            dragging = false;
            mark('');
        };
        dlg.addEventListener('pointermove', move);
        dlg.addEventListener('pointerup', up);
    });
}

// movable lets a dialog be dragged by its heading and resized from every
// side and corner. pin, called after showModal, fixes the dialog where it
// is (or where it was dragged to before), so that a page of another height
// grows it downwards instead of around its centre; it stays inside the
// window.
export function movable(dlg) {
    resizable(dlg);
    const head = dlg.querySelector('h2');
    head.classList.add('drag-handle');
    head.title = 'Drag to move the window';
    head.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        const r = dlg.getBoundingClientRect();
        const dx = e.clientX - r.left, dy = e.clientY - r.top;
        head.setPointerCapture(e.pointerId);
        const move = ev => place(dlg, ev.clientX - dx, ev.clientY - dy);
        const up = () => {
            head.removeEventListener('pointermove', move);
            head.removeEventListener('pointerup', up);
        };
        head.addEventListener('pointermove', move);
        head.addEventListener('pointerup', up);
        e.preventDefault();
    });
    return {
        pin() {
            const r = dlg.getBoundingClientRect();
            if (r.width > innerWidth - 8) dlg.style.width = (innerWidth - 8) + 'px';
            if (r.height > innerHeight - 8) dlg.style.height = (innerHeight - 8) + 'px';
            const left = dlg.style.left ? parseFloat(dlg.style.left) : r.left;
            const top = dlg.style.top ? parseFloat(dlg.style.top) : r.top;
            place(dlg, left, top);
        },
    };
}

function place(dlg, left, top) {
    const r = dlg.getBoundingClientRect();
    // Keep the heading reachable: at least 80px of the dialog stays visible.
    left = Math.max(80 - r.width, Math.min(left, innerWidth - 80));
    top = Math.max(0, Math.min(top, innerHeight - 40));
    Object.assign(dlg.style, {margin: '0', left: left + 'px', top: top + 'px'});
}

// hideMenu closes the menu and returns focus to where it was.
export function hideMenu() {
    const m = $('#menu');
    if (m.hidden) return;
    closeSubmenu();
    m.hidden = true;
    m.restoreFocus?.focus?.();
}
