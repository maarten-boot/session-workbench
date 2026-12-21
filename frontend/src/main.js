// The styles, in this order (later rules win at equal specificity).
import './styles/base.css';
import './styles/sidebar.css';
import './styles/mainarea.css';
import './styles/menus.css';
import './styles/dialogs.css';
import './styles/files.css';
import './styles/switcher.css';
import './styles/settings.css';
import './styles/folders.css';
import './styles/notes.css';
import './styles/rail.css';
import './styles/windows.css';
import {isMac} from './terminal';
import {actionFor, buildKeymap, format} from './keys';
import {configureSpelling} from './editor';
import {AppNotesPage} from './appnotes';
import {$, balloon, el, hideBalloon, hideMenu, showMenu, store, toast} from './ui';
import {EventsOn, WindowSetTitle} from '../wailsjs/runtime/runtime';
import {limitMark} from './activelimit';
import {every, setIntervals} from './intervals';
import {applySidebarColors, minText, paint} from './sidebarcolors';
import {costParts, dollars, sessionCost, warnings} from './cost';
import {STATES, keepKnown, matches, stateList, tagCounts, toggleTag} from './tags';
import {
    BackupStatus, Notify, ClearNotification, InstanceProblem, State, RepoCheck, RecordInfo, AutosaveStatus,
    QuitSaving, QuitNow, NotesTodos, IdleStopped, SessionShown, CostSummary, Profile,
} from '../wailsjs/go/main/App';
import {SessionUI} from './sessionui';
import {quickSwitcher} from './switcher';
import {enableDrag, enableDrop, enableFolderDrop} from './drag';
import {backsUp, backupText, folderMenu, hostMenu, hostWhere, kindLabel, listMenu, newMenu, place, sessionMenu, where} from './menus';
import {hostDialog, sessionDialog} from './dialogs';
import {settingsDialog, whatsNew} from './settings';
import {fullItems, getFromAgent, saveState, showQuitSaving, syncSendDialog} from './sync';
import {pageDialogs} from './sessions';

// ---------------------------------------------------------------- keyboard

// keymap is rebuilt from the config on every reload (see keys.js).
let keymap = buildKeymap({}, isMac);

// appKey returns the app action for a keydown, or null if the key belongs
// to the terminal.
const appKey = e => actionFor(e, keymap.map);
// Tabs: their order and which are shown come from Settings (ui.tab_order,
// ui.hidden_tabs). Ctrl+Shift+N is the Nth visible tab (tab_1 … tab_9);
// tab_<name> actions can bind a key to one tab regardless of position.
const tabOrder = () => (app.state.ui.tab_order ?? ['local', 'files', 'remote', 'notes', 'web', 'qa'])
    .filter(k => !(app.state.ui.hidden_tabs ?? []).includes(k));
const keyHint = action => format(keymap.map[action], isMac);

// ---------------------------------------------------------------- app

// applyTheme switches the app chrome; index.html applies the cached value
// before first paint to avoid a flash of the wrong theme.
function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    store.set('theme', theme);
}

// applyFont makes the whole app follow the font settings: the terminals,
// Files tree and Notes use the font as set (--mono-*), the rest of the app
// its size and, when one is set, its family (--ui-*). Cached for index.html,
// like the theme, so the first paint has the right size.
function applyFont(ui) {
    const size = `${ui.font_size || 13}px`;
    const root = document.documentElement.style;
    root.setProperty('--mono-size', size);
    root.setProperty('--ui-size', size);
    for (const v of ['--mono-family', '--ui-family']) {
        if (ui.font_family) root.setProperty(v, ui.font_family);
        else root.removeProperty(v);
    }
    store.set('font', {size, family: ui.font_family || ''});
}

// initials abbreviates a session name for the narrow sidebar: the first
// letters of its first two words ("multi-session ssh" -> "MS"), else its
// first two characters.
function initials(name) {
    const words = name.split(/[\s._\/-]+/).filter(Boolean);
    const s = words.length > 1 ? words[0][0] + words[1][0] : (words[0] || name).slice(0, 2);
    return s.toUpperCase();
}

const app = {
    state: null,
    sessions: new Map(), // id -> SessionUI
    order: [],           // SessionUI in sidebar order
    active: null,
    collapsed: new Set(store.get('collapsed', [])),
    mru: store.get('mru', []), // session ids, most recent first

    async init() {
        // A separate setup (-profile): its name follows the app's in the title.
        const prof = await Profile().catch(() => '');
        this.appName = prof ? `Session Workbench — ${prof}` : 'Session Workbench';
        if (prof) store.prefix = `sw:${prof}:`;
        // Another instance uses this config: say so and start nothing.
        const problem = await InstanceProblem();
        if (problem) {
            $('#sidebar').hidden = true;
            $('#bar').hidden = true;
            $('#panes').hidden = true;
            $('#empty').hidden = false;
            $('#empty-text').textContent = problem;
            $('#empty-action').hidden = true;
            return;
        }
        this.backups = await BackupStatus().catch(() => ({}));
        // Quitting: notes typed in the last moments are saved first (the
        // backend waits up to 3 s, see beforeClose).
        EventsOn('app:closing', async () => {
            const views = [...this.sessions.values()].map(s => s.tab('notes')?.view);
            await Promise.allSettled([...views, this.appNotes?.view].filter(Boolean).map(v => v.save()));
            QuitSaving(); // quits, after saving the agent copies when that is on
        });
        EventsOn('autosave:quit', p => showQuitSaving(p, false));
        EventsOn('autosave:quit-done', p => showQuitSaving(p, true));
        $('#quit-saving .quit-now').onclick = () => QuitNow();
        // Agent copy saves of working-copy sessions (session id → status).
        this.autosave = await AutosaveStatus().catch(() => ({}));
        EventsOn('autosave', (id, st) => {
            this.autosave[id] = st;
            if (this.active?.id === id) this.renderMain();
        });
        // Remote tabs being recorded (session id → true), kept up to date by
        // the backend's "record" events.
        this.recording = (await RecordInfo().catch(() => null))?.recording ?? {};
        EventsOn('record', (id, on, err) => {
            this.recording[id] = on;
            if (err) toast(`Recording ${this.sessions.get(id)?.data.name ?? id}: ${err}`, true);
            if (this.active?.id === id) this.renderMain();
        });
        EventsOn('backup', (host, st) => {
            this.backups[host] = st;
            this.renderBackup(host);
        });
        // Sessions whose claude was stopped for being idle (SPEC F17).
        this.idleStopped = new Set(await IdleStopped().catch(() => []));
        EventsOn('idle', ids => {
            this.idleStopped = new Set(ids ?? []);
            this.render();
        });
        EventsOn('idle:resumed', id => {
            const s = this.sessions.get(id);
            if (s) toast(`claude resumes in “${s.data.name}”`);
        });
        // What claude cost (SPEC F18): updated every minute.
        this.cost = await CostSummary().catch(() => null);
        EventsOn('cost', c => {
            this.cost = c;
            this.renderCost();
        });
        $('#cost').addEventListener('click', () => settingsDialog('cost'));
        $('#active-limit').addEventListener('click', () => settingsDialog('terminals'));
        await this.reload();
        const last = this.sessions.get(store.get('active', ''));
        if (this.state.ui.connect_on_start === 'eager') this.order.forEach(s => s.connectRemote());
        this.checkAll();
        this.scheduleChecks();
        this.checkTodos();
        this.select(last || this.order[0] || null);

        // An action that fails unexpectedly (a menu item, a button) says so
        // instead of doing nothing.
        window.addEventListener('unhandledrejection', e => toast(`Error: ${e.reason?.message ?? e.reason}`, true));
        window.addEventListener('error', e => toast(`Error: ${e.message}`, true));
        window.addEventListener('keydown', e => this.onKey(e));
        window.addEventListener('mousedown', e => {
            if (!$('#menu').contains(e.target)) hideMenu();
        });
        window.addEventListener('blur', hideMenu);
        window.addEventListener('focus', () => {
            if (this.active) this.checkRepo(this.active);
            this.checkTodos(); // the notes may have been edited outside the app
            if (this.appNotes?.visible) return; // the page covers the session; closing it clears
            const t = this.active?.activeTabObj();
            t?.setBadge?.(null);
            if (this.active) this.clearWaiting(this.active);
        });
        // A click on a desktop notification opens the session's tab that
        // rang (Remote when that is not known).
        EventsOn('notification:open', id => {
            if (id === 'cost') return settingsDialog('cost'); // a cost or usage warning
            const s = this.sessions.get(id);
            if (!s) return;
            const tab = s.notifiedTab || 'remote';
            this.select(s);
            this.selectTab(tab);
        });
        $('#btn-new').onclick = e => {
            const r = e.currentTarget.getBoundingClientRect();
            newMenu(r.left, r.bottom + 2);
        };
        $('#session-list').addEventListener('scroll', hideBalloon); // also with the scrollbar
        // Right-click the empty space below or between the hosts and folders
        // (sessions and headers have their own menus).
        $('#session-list').oncontextmenu = e => {
            if (e.target.closest('.session, .host-head, .folder-head')) return;
            e.preventDefault();
            listMenu(e.clientX, e.clientY);
        };
        $('#btn-add-host').onclick = () => hostDialog();
        $('#btn-settings').onclick = () => settingsDialog();
        whatsNew();
        $('#btn-narrow').onclick = () => this.setNarrow(!this.narrow);
        this.setNarrow(store.get('narrow', false));
        this.initSidebarResize();
        this.appNotes = new AppNotesPage($('#main'), {
            paste: text => this.pasteToRemote(text),
            label: () => this.active?.data.name ?? null,
            canPaste: () => this.pasteProblem(),
            keyHint: keyHint('app_notes') || 'no key',
            dialogs: pageDialogs,
        });
        this.appNotes.onHide = () => this.active?.show();
        $('#btn-notes').onclick = () => this.appNotes.toggle();
        $('#btn-notes').title = `Notes and prompts for all sessions (${keyHint('app_notes') || 'no key'})`;
    },

    // pasteProblem says why a prompt cannot be pasted into the current
    // session's Remote tab, or returns null when it can.
    pasteProblem() {
        const s = this.active;
        if (!s) return 'No session';
        if ((this.state.ui.hidden_tabs ?? []).includes('remote')) return 'The Remote tab is hidden (Settings → Appearance)';
        if (s.data.error) return `The session has a problem: ${s.data.error}`;
        if (s.data.inactive) return 'The session is inactive (session menu → Activate session)';
        return null;
    },

    // leaveNotesPage closes the notes page without its onHide (the caller
    // shows what comes next), saving the notes first.
    leaveNotesPage() {
        if (!this.appNotes?.visible) return;
        this.appNotes.el.hidden = true;
        this.appNotes.view.save();
    },

    // pasteToRemote puts text into the current session's Remote tab as a
    // paste (claude sees pasted text; nothing runs until Enter).
    async pasteToRemote(text) {
        if (!this.pasteProblem()) await this.pasteInto('remote', text);
    },

    // pasteInto pastes text into the current session's Local or Remote tab.
    // It waits until the tab is connected and the program in it has turned
    // on bracketed paste (claude and modern shells do): without it every
    // line would be submitted on its own. A single line can still go without
    // it, since it has no newline.
    async pasteInto(key, text) {
        const s = this.active;
        const tab = s?.tab(key);
        if (!tab) return;
        this.selectTab(key);
        const v = tab.ensureView();
        if (!v) return toast('The session is inactive; the prompt was not pasted.', true);
        if (v.exited && !v.reconnectTimer) v.restart();
        const wait = async (ok, ms) => {
            for (let t = 0; t < ms && !ok(); t += 100) await new Promise(r => setTimeout(r, 100));
            return ok();
        };
        if (!await wait(() => v.id, 15000)) return toast(`The ${tab.label} tab is not connected; the prompt was not pasted.`, true);
        if (!await wait(() => !v.id || v.term.modes.bracketedPasteMode, 20000) || !v.id) {
            const line = text.replace(/\r?\n+$/, '');
            if (!v.id || /[\r\n]/.test(line)) {
                return toast(`The ${tab.label} tab does not accept a safe paste yet; try again when claude is ready.`, true);
            }
            v.term.paste(line);
        } else {
            v.term.paste(text);
        }
        v.focus();
    },

    // initSidebarResize lets the sidebar be resized by dragging its right
    // edge (or with ←/→ on the focused handle); double-click resets it. The
    // width is kept in rem, so it scales with the font size like the rest.
    initSidebarResize() {
        const handle = $('#sidebar-resizer');
        const root = document.documentElement;
        const remPx = () => parseFloat(getComputedStyle(root).fontSize) || 13;
        const set = rem => rem ? root.style.setProperty('--sidebar-width', `${rem}rem`) : root.style.removeProperty('--sidebar-width');
        const clampRem = px => Math.max(12, Math.min(px, window.innerWidth * 0.6) / remPx());
        const width = () => $('#sidebar').getBoundingClientRect().width;
        const save = () => store.set('sidebarWidth', Math.round(width() / remPx() * 100) / 100);
        // The saved width is in rem: a bigger font or a smaller window can
        // push it past the limit, so it is clamped on load and on resize.
        const fitSaved = () => {
            const rem = store.get('sidebarWidth', null);
            set(rem && clampRem(rem * remPx()));
        };
        fitSaved();
        this.fitSidebar = fitSaved; // after a font change (reload)
        window.addEventListener('resize', fitSaved);
        handle.onpointerdown = e => {
            if (e.button !== 0) return;
            e.preventDefault();
            handle.setPointerCapture(e.pointerId);
            document.body.classList.add('resizing');
            const left = $('#sidebar').getBoundingClientRect().left;
            handle.onpointermove = ev => set(clampRem(ev.clientX - left));
            handle.onpointerup = handle.onpointercancel = () => {
                handle.onpointermove = handle.onpointerup = handle.onpointercancel = null;
                document.body.classList.remove('resizing');
                // Terminals were not refitted during the drag (terminal.js).
                this.active?.tabs.forEach(t => t.view?.term && !t.pane.hidden && t.view.fit.fit());
                save();
            };
        };
        handle.ondblclick = () => {
            set(null);
            store.set('sidebarWidth', null);
        };
        handle.onkeydown = e => {
            const d = {ArrowLeft: -1, ArrowRight: 1}[e.key];
            if (!d) return;
            e.preventDefault();
            set(clampRem(width() + d * remPx()));
            save();
        };
    },

    // setNarrow shrinks the sidebar to a rail of session markers (number or
    // initials, status, badges; the name in the tooltip) or widens it again.
    setNarrow(on) {
        this.narrow = on;
        document.body.classList.toggle('sidebar-narrow', on);
        store.set('narrow', on);
        this.narrowButton();
        this.active?.show(); // terminals refit to the new width
    },

    narrowButton() {
        const b = $('#btn-narrow');
        b.textContent = this.narrow ? '»' : '«';
        b.title = `${this.narrow ? 'Widen' : 'Narrow'} the sidebar (${keyHint('toggle_sidebar') || 'no key'})`;
    },

    // reload fetches state from the backend and re-renders, keeping
    // terminals of sessions that still exist.
    async reload() {
        this.state = await State();
        setIntervals(this.state.ui);
        if (this.checkTimer) this.scheduleChecks(); // a changed interval counts from now
        configureSpelling(this.state.ui);
        applyTheme(this.state.ui.theme);
        applyFont(this.state.ui);
        applySidebarColors(this.state.ui, $('#sidebar'));
        this.fitSidebar?.();
        keymap = buildKeymap(this.state.keys, isMac);
        const seen = new Set();
        for (const d of this.state.sessions) {
            seen.add(d.id);
            const s = this.sessions.get(d.id);
            if (s) s.data = d;
            else this.sessions.set(d.id, new SessionUI(d));
        }
        for (const [id, s] of this.sessions) {
            if (!seen.has(id)) {
                s.dispose();
                this.sessions.delete(id);
                if (this.active === s) this.active = null;
            }
        }
        this.render();
        for (const s of this.sessions.values()) s.applyAppearance(this.state.ui);
        this.active?.show(); // the tab order or visibility may have changed
    },

    // folderTree returns the sidebar structure: the top (folder '') with
    // its sessions, then its folders, each again with sessions and then
    // subfolders. Folders nest by path ("Work/Client A" is in Work);
    // siblings keep the order of groups. Sessions are split by host in host
    // order; hosts appear where they have sessions, and a host without any
    // session is listed at the top so its menu stays reachable. Unknown
    // hosts or folders referenced by sessions (or subfolders) are shown as
    // "(missing)".
    folderTree() {
        const hostNames = this.state.hosts.map(h => h.name);
        for (const d of this.state.sessions) if (!hostNames.includes(d.host)) hostNames.push(d.host);
        const folders = new Map();
        const node = group => {
            if (folders.has(group)) return folders.get(group);
            const parent = group === '' ? null : node(group.includes('/') ? group.slice(0, group.lastIndexOf('/')) : '');
            const f = {
                group, name: group.slice(group.lastIndexOf('/') + 1), parent, children: [],
                known: group === '' || this.state.groups.includes(group),
                hosts: hostNames.map(name => ({
                    name, group,
                    host: this.state.hosts.find(h => h.name === name) ?? null,
                    sessions: this.state.sessions.filter(d => d.host === name && d.group === group).map(d => this.sessions.get(d.id)),
                })).filter(h => h.sessions.length ||
                    // A host without any session still needs a header (and menu).
                    (group === '' && h.host && !this.state.sessions.some(d => d.host === h.name))),
            };
            folders.set(group, f);
            parent?.children.push(f);
            return f;
        };
        const root = node('');
        this.state.groups.forEach(node);
        this.state.sessions.forEach(d => node(d.group));
        const count = f => f.count = f.hosts.reduce((n, h) => n + h.sessions.length, 0) + f.children.reduce((n, c) => n + count(c), 0);
        count(root);
        return root;
    },

    // collapsible remembers whether el is collapsed; one that starts
    // collapsed (closed) is remembered when opened ("+key").
    collapsible(el, key, closed = false) {
        const k = closed ? '+' + key : key;
        if (this.collapsed.has(k) !== closed) el.classList.add('collapsed');
        return () => {
            el.classList.toggle('collapsed');
            el.classList.contains('collapsed') !== closed ? this.collapsed.add(k) : this.collapsed.delete(k);
            store.set('collapsed', [...this.collapsed]);
        };
    },

    render() {
        this.renderCost();
        this.renderActiveLimit();
        const err = $('#config-error');
        const problems = [];
        if (this.state.config_error) problems.push(`Config not loaded — changes will not be saved:\n${this.state.config_error}`);
        problems.push(...(this.state.problems ?? []).map(p => `Config: ${p}`));
        problems.push(...keymap.errors);
        err.hidden = !problems.length;
        err.textContent = problems.join('\n\n');
        $('#btn-new').title = `New session (${keyHint('new_session')}), folder or host`;
        this.narrowButton();

        const list = $('#session-list');
        hideBalloon(); // its session item goes now
        list.replaceChildren();
        this.order = [];
        this.hostHeads = [];
        for (const s of this.sessions.values()) s.items = [];
        this.renderTop(this.folderTree(), list);
        if (this.active && !this.sessions.has(this.active.id)) this.active = null;
        for (const h of this.hostHeads) this.renderBackup(h.name);
        this.renderMain();
    },

    // heading adds a collapsible top heading (Hosts, Groups, Active,
    // Disconnected, Inactive) to parent and returns its body. Right-click: the list menu.
    heading(parent, key, label, count, title, closed = false) {
        const folder = el('div', {className: `folder top-folder ${key}-folder`, style: '--depth: 0'});
        const head = el('div', {className: 'folder-head', title},
            el('span', {className: 'caret', textContent: '▾'}),
            el('span', {className: 'label', textContent: label}),
            el('span', {className: 'count', textContent: count}));
        head.onclick = this.collapsible(folder, key, closed);
        head.oncontextmenu = e => {
            e.preventDefault();
            listMenu(e.clientX, e.clientY);
        };
        const body = el('div', {className: 'folder-body'});
        folder.append(head, body);
        parent.append(folder);
        return {head, body};
    },

    // renderTop fills the list (SPEC F5): the sessions in no folder by host
    // (under the heading Hosts when there are folders; dropping a session
    // there takes it out of its folder), the folders under Groups, then
    // every active, disconnected and inactive session by name (Active,
    // Disconnected, Inactive: collapsed at first, no numbers; their balloon
    // adds host and folder).
    // Empty headings are left out.
    renderTop(root, list) {
        const top = {...root, children: []};
        if (!root.children.length) {
            this.renderFolder(top, list, 0); // no folders: the hosts without a heading, as before
        } else {
            if (root.hosts.length) {
                const n = root.hosts.reduce((a, g) => a + g.sessions.length, 0);
                const {head, body} = this.heading(list, 'hosts', 'Hosts', n, 'Sessions that are in no folder, by host');
                enableFolderDrop(head, '');
                body.style.setProperty('--indent', '14px');
                this.renderFolder(top, body, 1);
            }
            const n = root.count - root.hosts.reduce((a, g) => a + g.sessions.length, 0);
            const {body} = this.heading(list, 'groups', 'Groups', n, 'Your folders');
            this.renderFolder({...root, hosts: []}, body, 1);
        }
        const byName = (a, b) => a.data.name.localeCompare(b.data.name, undefined, {sensitivity: 'base', numeric: true});
        const filter = this.renderTagFilter(list);
        const shown = filter.tags.length ? filter.tags.join(filter.any ? ' or ' : ' and ') : '';
        for (const [key, label, title] of [
            ['active', 'Active', 'Every active session, by name (also listed above)'],
            ['disconnected', 'Disconnected', 'Every session you disconnected (session menu → Disconnect), by name (also listed above); connecting it again moves it back to Active'],
            ['inactive', 'Inactive', 'Every inactive session, by name (also listed above)'],
        ]) {
            const all = this.state.sessions.filter(d => stateList(d) === key);
            if (!all.length) continue;
            const list2 = all.filter(d => matches(d, filter.tags, filter.any, this.tagState(d)))
                .map(d => this.sessions.get(d.id)).filter(Boolean).sort(byName);
            const {body} = this.heading(list, key, label, shown ? `${list2.length}/${all.length}` : all.length,
                shown ? `${title}\nFiltered: tags ${shown}` : title, true);
            const items = el('div', {className: 'sessions'});
            for (const s of list2) items.append(this.sessionItem(s, 0, true));
            if (!list2.length) items.append(el('div', {className: 'folder-empty', textContent: `None with ${shown}`}));
            body.append(items);
        }
    },

    // renderTagFilter adds the heading "Filter by tag" (SPEC F5a): a button
    // per tag (own ones, hosts, folders) with how many sessions have it;
    // the selected ones narrow Active, Disconnected and Inactive to the sessions with all
    // of them, or any with the switch. Remembered. Left out with fewer than
    // two tags. Returns {tags, any}.
    renderTagFilter(list) {
        const counts = tagCounts(this.state.sessions, d => this.tagState(d));
        this.tagSig = this.tagSignature();
        const stored = store.get('tagFilter', {tags: [], any: false});
        const filter = {tags: keepKnown(stored.tags, counts), any: !!stored.any};
        if (this.state.sessions.length < 2) return {tags: [], any: false}; // one session: nothing to filter
        const set = f => {
            store.set('tagFilter', f);
            this.render();
        };
        const {body} = this.heading(list, 'tags', 'Filter by tag', filter.tags.length || '',
            'Show only the sessions with these tags in Active, Disconnected and Inactive (a host and a folder count as tags)', true);
        const on = t => filter.tags.some(x => x.toLowerCase() === t.toLowerCase());
        const n = c => `${c.count} session${c.count === 1 ? '' : 's'}`;
        const what = c => c.from === 'host' ? `The host “${c.tag}”` : c.from === 'folder' ? `The folder “${c.tag}”`
            : c.from === 'state' ? `${STATES[c.tag]} (automatic)` : `Your tag “${c.tag}”`;
        const chip = c => {
            const b = el('button', {type: 'button', className: 'tag-chip' + (c.from ? ' auto' : '') + (on(c.tag) ? ' on' : ''),
                textContent: `${on(c.tag) ? '✓ ' : ''}${c.tag} ${c.count}`, title: `${what(c)}: ${n(c)}`});
            b.setAttribute('aria-pressed', on(c.tag) ? 'true' : 'false');
            b.onclick = () => set({...filter, tags: toggleTag(filter.tags, c.tag)});
            return b;
        };
        // Grouped: your own tags, then the host and folder (automatic, fixed),
        // then the state (automatic, changing); the automatic ones in italics.
        const rows = [['Your tags', c => !c.from], ['Host and folder', c => c.from === 'host' || c.from === 'folder'],
            ['State', c => c.from === 'state']].map(([label, pick]) => [label, counts.filter(pick)])
            .filter(([, cs]) => cs.length)
            .map(([label, cs]) => el('div', {className: 'tag-row'}, el('div', {className: 'tag-group', textContent: label}),
                el('div', {className: 'tag-chips'}, ...cs.map(chip))));
        const mode = el('button', {type: 'button', className: 'tag-mode', textContent: filter.any ? 'any of them' : 'all of them',
            title: filter.any ? 'Sessions with at least one of the tags (click: with all of them)' : 'Sessions with all the tags (click: with any of them)'});
        mode.onclick = () => set({...filter, any: !filter.any});
        const clear = el('button', {type: 'button', className: 'tag-mode', textContent: 'none', title: 'Show every session again',
            disabled: !filter.tags.length});
        clear.onclick = () => set({...filter, tags: []});
        body.append(...rows, el('div', {className: 'tag-modes'}, mode, clear));
        return filter;
    },

    // tagState is what the app knows now of a session for its state tags.
    tagState(d) {
        const s = this.sessions.get(d.id);
        return {stopped: !!this.idleStopped?.has(d.id), todo: !!s?.todoCount?.(), warning: !!s?.repoWarn?.()};
    },

    tagSignature() {
        return this.state.sessions.map(d => JSON.stringify(this.tagState(d))).join();
    },

    // tagsChanged redraws the list when a TODO or a repository warning came
    // or went, so the state tags' counts and the filtered lists follow.
    tagsChanged() {
        if (this.tagSig !== undefined && this.tagSignature() !== this.tagSig) this.render();
    },

    // renderFolder adds folder f's sessions (by host) and then its
    // subfolders to parent; depth indents them.
    renderFolder(f, parent, depth) {
        for (const g of f.hosts) {
            const group = el('div', {className: 'host-group'});
            const more = el('button', {className: 'icon more', textContent: '⋯', title: 'Host actions'});
            // An ssh session's machine (SPEC F2d) has a heading, not a host.
            const ssh = !g.host && g.sessions.length > 0 && g.sessions.every(x => x.data.kind === 'ssh');
            const head = el('div', {className: 'host-head', title: g.host ? hostWhere(g.host)
                    : ssh ? `ssh sessions to ${g.name.slice(5)} (no agent host)` : 'host not configured'},
                el('span', {className: 'caret', textContent: '▾'}),
                el('span', {className: 'label', textContent: g.name + (g.host || ssh ? '' : ' (missing)')}),
                el('span', {className: 'backup-warn', textContent: '⚠', hidden: true}), more);
            paint(head, this.state.ui.host_colors?.[g.name], minText(this.state.ui)); // Settings → Sidebar
            if (g.host && g.host.kind !== 'container') this.hostHeads.push({name: g.name, target: g.host.ssh_target, head});
            const toggle = this.collapsible(group, `h:${g.group}/${g.name}`);
            head.onclick = e => !more.contains(e.target) && toggle();
            more.onclick = e => {
                e.stopPropagation();
                hostMenu(g, e.clientX, e.clientY);
            };
            head.oncontextmenu = e => {
                e.preventDefault();
                hostMenu(g, e.clientX, e.clientY);
            };
            const items = el('div', {className: 'sessions'});
            for (const s of g.sessions) {
                this.order.push(s);
                items.append(this.sessionItem(s, this.order.length));
            }
            enableDrop(items, g.group, g.name);
            group.append(head, items);
            parent.append(group);
        }
        for (const sub of f.children) {
            const folder = el('div', {className: 'folder', style: `--depth: ${depth}`});
            const more = el('button', {className: 'icon more', textContent: '⋯', title: 'Folder actions'});
            const head = el('div', {className: 'folder-head', title: sub.group},
                el('span', {className: 'caret', textContent: '▾'}),
                el('span', {className: 'label', textContent: sub.name + (sub.known ? '' : ' (missing)')}),
                el('span', {className: 'count', textContent: sub.count}), more);
            paint(head, this.state.ui.folder_colors?.[sub.group], minText(this.state.ui)); // Settings → Sidebar
            const toggle = this.collapsible(folder, 'g:' + sub.group);
            head.onclick = e => !more.contains(e.target) && toggle();
            more.onclick = e => {
                e.stopPropagation();
                folderMenu(sub, e.clientX, e.clientY);
            };
            head.oncontextmenu = e => {
                e.preventDefault();
                folderMenu(sub, e.clientX, e.clientY);
            };
            enableFolderDrop(head, sub.group);
            const body = el('div', {className: 'folder-body'});
            if (!sub.count && !sub.children.length) body.append(el('div', {className: 'folder-empty', textContent: 'Empty — drag sessions here'}));
            folder.append(head, body);
            parent.append(folder);
            this.renderFolder(sub, body, depth + 1);
        }
    },

    // notifyWaiting shows a desktop notification for a bell in a session you
    // are not looking at (claude waiting, when it rings the bell): at most
    // one per session per minute (Settings → Terminals); looking at the session withdraws it and
    // lets the next bell notify right away. tab is the Tab that rang.
    notifyWaiting(s, tab) {
        if (this.state.ui.notifications === false) return;
        const now = Date.now();
        if (s.notifiedAt && now - s.notifiedAt < every('notify_every')) return;
        s.notifiedAt = now;
        s.notifiedTab = tab.key;
        tab = tab.label;
        const where = `${s.data.name} · ${s.data.host}`;
        Notify(s.id, tab === 'Remote' && s.data.kind !== 'ssh' ? 'Claude is waiting' : `Bell in ${tab}`, where).catch(() => {});
    },

    // clearWaiting withdraws a session's notification once it is looked at.
    clearWaiting(s) {
        if (!s.notifiedAt) return;
        s.notifiedAt = 0;
        ClearNotification(s.id).catch(() => {});
    },

    // renderActiveLimit marks the top bar while more sessions are active
    // than the limit (SPEC F19): ⚠ and the numbers, not only a colour.
    renderActiveLimit() {
        const b = $('#active-limit');
        const m = limitMark(this.state.sessions, this.state.ui);
        b.hidden = !m;
        b.textContent = m?.text ?? '';
        b.title = m?.title ?? '';
    },

    // renderCost shows today's and the total cost in the top bar (SPEC F18).
    // Parts at or above a limit (Settings → Cost) are marked ⚠, and a
    // desktop notification says so once (per day, per usage window).
    renderCost() {
        const b = $('#cost');
        // Hidden, it is still counted: Settings → Cost and the warnings.
        b.hidden = this.state.ui.show_cost === false || !this.cost;
        const now = Date.now() / 1000;
        if (b.hidden) {
            if (this.cost) this.costWarn(now);
            return;
        }
        const {parts, title} = costParts(this.cost, this.state.ui, now);
        b.replaceChildren(...parts.flatMap((p, i) => [i ? ' · ' : '',
            p.warn ? el('span', {className: 'warn', textContent: '⚠ ' + p.text}) : p.text]));
        b.title = title;
        b.classList.toggle('warn', parts.some(p => p.warn));
        this.costWarn(now);
    },

    // costWarn notifies a limit reached: today's cost once a day, a usage
    // window once until it resets.
    costWarn(now) {
        const ui = this.state.ui, s = this.cost;
        const w = warnings(s, ui, now);
        const once = (key, title, body) => {
            if (store.get(key, false)) return;
            store.set(key, true);
            Notify('cost', title, body).catch(() => {});
        };
        if (w.daily) {
            once(`costWarn:${new Date().toDateString()}`, 'claude cost today',
                `${dollars(s.today)} at API prices, above your limit of ${dollars(ui.cost_daily_limit)}`);
        }
        for (const [on, key, name, limit] of [[w.five, 'five_hour', '5-hour', ui.usage_5h_limit], [w.seven, 'seven_day', '7-day', ui.usage_7d_limit]]) {
            const win = s.usage?.[key];
            if (on) once(`usageWarn:${key}:${win.resets_at}`, `claude ${name} usage`,
                `${Math.floor(win.used)}% used (your limit: ${limit}%)`);
        }
    },

    // renderBackup shows a host's Claude backup state in its header tooltip,
    // with a ⚠ when the last backup failed.
    renderBackup(host) {
        const st = this.backups?.[host];
        const cfg = this.state.hosts.find(x => x.name === host);
        const off = cfg && cfg.kind !== 'container' && !backsUp(cfg);
        for (const h of this.hostHeads.filter(h => h.name === host)) {
            h.head.title = `${h.target}\n${off ? 'Claude backups are off for this host (Edit host…)' : backupText(st, this.state.ui.claude_backup)}`;
            h.head.querySelector('.backup-warn').hidden = off || !st?.error;
        }
    },

    // sessionItem is a session's row: n is its number (Alt+1…9; 0 none);
    // flat: in Active or Inactive, where the balloon adds host and folder.
    sessionItem(s, n, flat = false) {
        const d = s.data;
        const more = el('button', {className: 'icon more', textContent: '⋯', title: 'Session actions'});
        const item = el('div', {className: 'session', draggable: true},
            el('span', {className: 'dot ' + s.dotClass(), title: s.dotTitle()}),
            el('span', {className: 'abbr', textContent: initials(d.name)}),
            el('div', {className: 'text'},
                el('div', {className: 'name', textContent: d.name}),
                // What it is, then where: the kind stays when a long path is cut (SPEC F2d).
                el('div', {className: 'sub'}, el('span', {className: 'kind', textContent: kindLabel(d)}),
                    el('span', {className: 'path', textContent: '‎' + place(d) + (d.inactive ? ' · inactive' : d.disconnected ? ' · disconnected' : '') + '‎'}))),
            el('span', {className: 'inactive-mark', textContent: '⏸', hidden: !d.inactive,
                title: 'Inactive: nothing connects (session menu → Activate session)'}),
            el('span', {className: 'idle-mark', textContent: '💤', hidden: !this.idleStopped?.has(d.id),
                title: 'claude was stopped after waiting for input; it resumes when you open the session'}),
            el('span', {className: 'todo-warn', textContent: '▲', hidden: !s.todoCount(), title: s.todoText()}),
            el('span', {className: 'move-mark', textContent: '⇢', hidden: !d.old_remote_path,
                title: `Claude's data is still at ${d.old_remote_path} (session menu → Move Claude's data to the new path…)`}),
            el('span', {className: 'repo-warn', textContent: '⚠', hidden: !s.repoWarn(),
                title: 'Repository hooks or settings to review (see the Files tab)'}),
            el('span', {className: 'badge'}),
            n >= 1 && n <= 9 ? el('span', {className: 'num', textContent: n}) : '',
            more);
        // Name, path and description, after Settings → Appearance's delay.
        balloon(item, () => [
            el('div', {className: 'balloon-name', textContent: d.name}),
            el('div', {className: 'balloon-path', textContent: where(d)}),
            flat ? el('div', {className: 'balloon-path', textContent: `Host ${d.host} · ${d.group ? 'folder ' + d.group : 'no folder'}`}) : '',
            d.description ? el('div', {className: 'balloon-text', textContent: d.description}) : '',
            d.tags?.length ? el('div', {className: 'balloon-text', textContent: 'Tags: ' + d.tags.join(', ')}) : '',
            d.inactive ? el('div', {className: 'balloon-text', textContent: '⏸ Inactive: nothing connects until you activate it.'}) : '',
            this.idleStopped?.has(d.id) ? el('div', {className: 'balloon-text', textContent: '💤 claude was stopped after waiting for input; it resumes when you open the session.'}) : '',
            this.state.ui.cost_per_session && sessionCost(this.cost?.sessions?.[d.id])
                ? el('div', {className: 'balloon-text', textContent: sessionCost(this.cost.sessions[d.id])}) : '',
            s.todoCount() ? el('div', {className: 'balloon-todo'}, el('span', {className: 'todo-mark', textContent: '▲ '}), s.todoText()) : '',
        ], () => 1000 * (this.state.ui.description_delay ?? 1));
        item.dataset.id = d.id;
        item.classList.toggle('inactive', !!d.inactive);
        item.dataset.host = d.host;
        item.dataset.group = d.group;
        if (s === this.active) item.classList.add('active');
        item.onclick = e => !more.contains(e.target) && this.select(s);
        more.onclick = e => {
            e.stopPropagation();
            sessionMenu(s, e.clientX, e.clientY);
        };
        item.oncontextmenu = e => {
            e.preventDefault();
            sessionMenu(s, e.clientX, e.clientY);
        };
        enableDrag(item);
        // A session can have a row in Hosts/Groups and one in Active/Disconnected/Inactive.
        s.items = [...(s.items ?? []), item];
        s.item = s.items[0];
        this.renderBadges(s);
        return item;
    },

    // checkRepo runs the repository check for a session (one at a time per
    // session) and updates the sidebar and the Files tab.
    async checkRepo(s) {
        if (s.checking) return;
        s.checking = true;
        try {
            s.audit = await RepoCheck(s.id);
        } catch {
            s.audit = null;
        } finally {
            s.checking = false;
        }
        this.renderRepoWarn(s);
    },

    renderRepoWarn(s) {
        for (const it of s.items ?? []) it.querySelector('.repo-warn').hidden = !s.repoWarn();
        s.tab('files')?.view?.renderRepoBanner?.();
        this.tagsChanged();
    },

    // checkTodos finds the TODO lines in every session's notes (the files,
    // also when edited outside the app).
    async checkTodos() {
        for (const s of [...this.sessions.values()]) {
            const todos = await NotesTodos(s.id).catch(() => null);
            if (todos && this.sessions.get(s.id) === s) this.setTodos(s, todos);
        }
    },

    setTodos(s, todos) {
        s.todos = todos;
        for (const it of s.items ?? []) {
            const w = it.querySelector('.todo-warn');
            w.hidden = !s.todoCount();
            w.title = s.todoText();
        }
        if (s === this.active) this.renderBadges(s);
        this.tagsChanged();
    },

    // checkAll checks every session's repository, one after another.
    async checkAll() {
        for (const s of [...this.sessions.values()]) await this.checkRepo(s);
    },

    // scheduleChecks checks every session's repository again after the
    // interval of Settings → Checks (again after each change of it).
    scheduleChecks() {
        clearTimeout(this.checkTimer);
        this.checkTimer = setTimeout(async () => {
            await this.checkAll();
            this.scheduleChecks();
        }, every('repo_check_every'));
    },

    // renderBadges updates a session's sidebar badge, its tab badges when it
    // is the active session, and the window title.
    renderBadges(s) {
        const b = s.badge();
        for (const it of s.items ?? []) it.querySelector('.badge').className = 'badge' + (b ? ' ' + b : '');
        if (s === this.active) {
            $('#tabs').querySelectorAll('button').forEach(btn => {
                const t = s.tab(btn.dataset.key);
                btn.classList.toggle('bell', t?.badge === 'bell');
                btn.classList.toggle('activity', t?.badge === 'activity');
                const mark = btn.querySelector('.todo-mark');
                if (mark) mark.hidden = !s.todoCount();
                if (t?.key === 'notes') btn.title = btn.title.split('\n')[0] + (s.todoCount() ? '\n▲ ' + s.todoText() : '');
            });
        }
        this.renderTitle();
    },

    // renderTitle sets the window title: the number of sessions with a
    // badge, the app name and the active session's name.
    renderTitle() {
        const n = [...this.sessions.values()].filter(x => x.badge()).length;
        // The session first, so it shows where the title is cut short or
        // the desktop adds the program's name: "(2) alpha — Session Workbench".
        const name = this.appName ?? 'Session Workbench';
        const title = (n ? `(${n}) ` : '') + (this.active ? this.active.data.name + ' — ' : '') + name;
        if (title !== this.title) {
            this.title = title;
            WindowSetTitle(title);
        }
    },

    renderDot(s) {
        for (const it of s.items ?? []) Object.assign(it.querySelector('.dot'), {className: 'dot ' + s.dotClass(), title: s.dotTitle()});
    },

    renderMain() {
        const s = this.active;
        this.renderTitle();
        const hasHosts = this.state.hosts.length > 0;
        $('#bar').hidden = !s;
        $('#panes').hidden = !s;
        $('#empty').hidden = !!s;
        if (!s) {
            $('#empty-text').textContent = hasHosts ? 'No sessions yet.' : 'Add an agent host to get started.';
            const b = $('#empty-action');
            b.textContent = hasHosts ? 'New session…' : 'Add host…';
            b.onclick = () => hasHosts ? sessionDialog() : hostDialog();
            return;
        }
        const d = s.data;
        $('#session-name').textContent = d.name;
        const nav = $('#tabs');
        const active = s.activeTabObj();
        nav.replaceChildren(...s.visibleTabs().map((t, i) => {
            const label = el('span', {className: 'label', textContent: t.label});
            label.dataset.label = t.label;
            // The shortcut is in the tooltip, not on the tab.
            const key = keyHint(`tab_${t.key}`) || keyHint(`tab_${i + 1}`);
            const b = el('button', {title: key ? `${t.label} (${key})` : t.label}, label,
                t.key === 'notes' ? el('span', {className: 'todo-mark', textContent: '▲', hidden: true}) : '');
            b.dataset.key = t.key;
            if (t === active) b.classList.add('active');
            b.onclick = () => this.selectTab(t.key);
            return b;
        }));
        this.renderBadges(s);
        const sync = $('#sync-actions');
        sync.replaceChildren();
        if (this.recording?.[s.id]) {
            sync.append(el('span', {className: 'rec-state', textContent: '● recording',
                title: 'The Remote tab is recorded (input and output as text). Session menu: Open recordings folder.'}));
        }
        if (d.files === 'sshfs') {
            const st = s.share?.state ?? 'stopped';
            const label = {mounted: '● shared', starting: '◌ connecting share…', retrying: '◌ share reconnecting…',
                failed: '⚠ share failed', stopped: '○ not shared'}[st] ?? st;
            sync.append(el('span', {className: `share-state ${st}`, textContent: label,
                title: s.share?.error || (st === 'mounted' ? `${d.local_path} is mounted at ${d.host}:${d.remote_path}` :
                    'The share starts with the Remote tab')}));
        }
        if (d.files === 'sync') {
            const send = el('button', {textContent: '⇡ Send', title: 'Send this directory to the agent copy'});
            const get = el('button', {textContent: '⇣ Get', title: 'Get commits from the agent copy (its files, when this folder has no git)'});
            const full = el('button', {textContent: 'Full ▾', title: 'Everything at once: save the agent copy, take all its files, send all'});
            send.onclick = () => syncSendDialog(s);
            get.onclick = () => getFromAgent(s);
            full.onclick = () => {
                const r = full.getBoundingClientRect();
                showMenu(r.left, r.bottom + 2, fullItems(s));
            };
            sync.append(send, get, full);
            const st = this.autosave?.[s.id];
            if (st) sync.append(saveState(st));
        }
        // The command menu, on the Local and Remote tabs.
        const term = ['local', 'remote'].includes(active?.key) ? active : null;
        if (term && (term.key === 'local' || (d.commands?.length ?? 0) + (this.state.ui.commands?.length ?? 0) > 0)) {
            const cmds = el('button', {textContent: 'Commands ▾', title: `Type a command into the ${term.label} tab`});
            cmds.onclick = () => {
                const r = cmds.getBoundingClientRect();
                showMenu(r.left, r.bottom + 2, term.commandItems());
            };
            sync.append(cmds);
        }
        if (term) {
            const prompts = el('button', {textContent: 'Prompts ▾', title: `Paste a prompt into the ${term.label} tab (without Enter)`});
            prompts.onclick = async () => {
                const items = await term.promptItems();
                const r = prompts.getBoundingClientRect();
                showMenu(r.left, r.bottom + 2, items);
            };
            sync.append(prompts);
        }
        // Only a problem of the session shows here; host, path and tmux
        // session are in Edit… and the list balloon.
        const path = $('#session-path');
        path.classList.toggle('error', !!d.error);
        path.textContent = d.error ?? '';
        path.hidden = !d.error;
    },

    select(s) {
        this.leaveNotesPage(); // picking a session leaves the notes page
        if (this.active && this.active !== s) this.active.hide();
        this.active = s;
        SessionShown(s?.id ?? ''); // never stopped for being idle; resumed if it was
        this.renderMain(); // un-hides the pane area before the terminal measures itself
        if (s) {
            this.checkRepo(s);
            store.set('active', s.id);
            this.mru = [s.id, ...this.mru.filter(id => id !== s.id)].slice(0, 50);
            store.set('mru', this.mru);
            s.show();
            this.clearWaiting(s); // also when it opens on Files, Notes or Web
        }
        document.querySelectorAll('.session').forEach(i => i.classList.toggle('active', s && i.dataset.id === s.id));
    },

    selectTab(key) {
        if (!this.active) return;
        this.leaveNotesPage();
        this.active.selectTab(key);
        this.renderMain();
    },

    step(delta) {
        if (!this.order.length) return;
        const i = this.order.indexOf(this.active);
        this.select(this.order[(i + delta + this.order.length) % this.order.length]);
    },

    onKey(e) {
        if (document.querySelector('dialog[open]')) return;
        // A key the notes editor acted on (lists: Ctrl+Shift+8/9, also tab_8/9) is not also an app key.
        if (e.defaultPrevented && e.target.closest?.('.cm-editor')) return;
        const a = appKey(e);
        if (!a) {
            if (e.key === 'Escape') hideMenu();
            return;
        }
        e.preventDefault();
        hideMenu();
        const n = /^session_(\d)$/.exec(a)?.[1];
        if (n) this.order[n - 1] && this.select(this.order[n - 1]);
        else if (/^tab_\d$/.test(a)) this.active && this.selectTab(this.active.visibleTabs()[+a.slice(4) - 1]?.key);
        else if (a.startsWith('tab_')) this.selectTab(a.slice(4));
        else if (a === 'next_session') this.step(1);
        else if (a === 'prev_session') this.step(-1);
        else if (a === 'new_session') sessionDialog();
        else if (a === 'quick_switcher') quickSwitcher();
        else if (a === 'settings') settingsDialog();
        // The notes page covers the terminals: no find bar behind it.
        else if (a === 'find') (this.appNotes?.visible ? this.appNotes.view : this.active?.activeTabObj()?.view)?.openFind?.();
        else if (a === 'toggle_sidebar') this.setNarrow(!this.narrow);
        else if (a === 'app_notes') this.appNotes.toggle();
    },

    focusActive() {
        this.active?.show();
    },
};

export {app, appKey, keyHint, tabOrder};

app.init();
