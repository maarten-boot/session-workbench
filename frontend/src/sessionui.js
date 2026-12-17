// The tabs of a session (Local, Remote, Files, Notes, Web, Q&A) and SessionUI, which holds them.

import {TermView} from './terminal';
import {effectiveColorMode} from './appearance';
import {FilesView} from './files';
import {NotesView} from './notes';
import {sessionPrompts} from './appnotes';
import {promptMenu} from './prompts';
import {WebView} from './web';
import {QAView} from './qa';
import {commandItems, homeItem} from './cmdmenu';
import {$, el, store, toast} from './ui';
import {EventsOn} from '../wailsjs/runtime/runtime';
import {StartLocal, StartRemote, ShareStatus, SetSessionDisconnected} from '../wailsjs/go/main/App';
import {repoDialog} from './dialogs';
import {syncSendDialog} from './sync';
import {pageDialogs, setSessionActive} from './sessions';
import {app, appKey, tabOrder} from './main';

// ---------------------------------------------------------------- sessions

// Activity detection (SPEC F4). A hidden terminal gets a "bell" badge when
// it rings the bell (claude waiting for input, with Claude Code's
// preferredNotifChannel set to terminal_bell), and an "activity" badge when
// it starts producing real output after being quiet. tmux redraws its
// status line (~150-300 bytes) when the clock changes; the burst threshold
// keeps that from counting.
const IDLE_MS = 10000;
const BURST_MS = 2000;
const BURST_MIN = 512;

class Tab {
    // commandItems is this tab's command menu (see commands.js); disabled
    // while the terminal is not running.
    // The Local tab's menu starts with "Back to the session directory"
    // (it always runs a shell; the Remote tab may run claude).
    commandItems() {
        const send = d => {
            this.view?.send(d);
            this.view?.term.focus();
        };
        const disabled = this.view?.id ? null : 'not connected';
        const otherKey = this.key === 'local' ? 'remote' : 'local';
        const hasOther = this.session.visibleTabs().some(t => t.key === otherKey);
        const items = commandItems(this.session, app.state.ui.commands, send, disabled, {
            tab: this.key,
            sendOther: hasOther && ((d, c) => {
                this.view?.term.focus(); // keys keep going to the tab on screen
                return this.session.tab(otherKey)?.typeInBackground(d)
                    .then(() => toast(`“${c.name}” typed into the ${otherKey === 'local' ? 'Local' : 'Remote'} tab`))
                    .catch(err => toast(`“${c.name}”: ${err?.message ?? err}`, true))
                    .finally(() => {
                        if (app.active === this.session && !this.pane.hidden) this.view?.term.focus();
                    });
            }),
        });
        const home = this.key === 'local'
            ? homeItem(this.session.data.local_path, send, disabled, navigator.platform.startsWith('Win')) : null;
        return home ? [home, ...(items.length ? ['-', ...items] : [])] : items;
    }

    // typeInBackground types text into this tab without showing it: the
    // terminal is started first when it is not running (it stays hidden;
    // its activity badge shows what it prints). Waits up to 20 s for it.
    async typeInBackground(text) {
        const v = this.ensureView();
        if (!v) throw new Error('the session is inactive');
        if (v.exited) v.spawn(); // ended earlier: start it again
        for (let i = 0; i < 200 && !v.id; i++) {
            if (v.exited && i > 0) break;
            await new Promise(r => setTimeout(r, 100));
        }
        if (!v.id) throw new Error(`the ${this.label} tab is not connected`);
        v.send(text);
    }

    // promptItems is this tab's Prompts menu: the session's own prompts,
    // then those for all sessions, pasted here without Enter.
    // section: for the right-click menu (see promptMenu).
    async promptItems(section = false) {
        const own = await sessionPrompts(this.session.id, this.session.tab('notes')?.view);
        return promptMenu(own, app.appNotes?.prompts ?? [], text => app.pasteInto(this.key, text), section);
    }

    constructor(session, label, start, exitHint, onState) {
        this.session = session;
        this.label = label;
        this.start = start;
        this.exitHint = exitHint;
        this.onState = onState;
        this.badge = null; // null | 'activity' | 'bell'
        this.lastOutput = 0;
        this.burst = null;
        this.pane = el('div', {className: 'pane', hidden: true});
        session.container.append(this.pane);
        this.view = null;
    }

    // ensureView starts the terminal (null for an inactive session: it
    // connects nothing; a disconnected one waits for Enter).
    ensureView() {
        if (this.session.data.inactive) return null;
        if (!this.view) {
            const onState = st => {
                if (st === 'connected' && this.session.data.disconnected) this.session.setDisconnected(false);
                this.onState?.(st);
            };
            this.view = new TermView(this.pane, {
                start: this.start, exitHint: this.exitHint, ui: app.state.ui,
                colorMode: effectiveColorMode(app.state.ui, this.session.data),
                isAppKey: e => appKey(e) !== null, onState,
                onActivity: (kind, n) => this.activity(kind, n),
                commands: () => this.commandItems(),
                prompts: () => this.promptItems(true),
            });
            if (this.session.data.disconnected) this.view.showDisconnected();
            else this.view.spawn();
        }
        return this.view;
    }

    show() {
        this.pane.hidden = false;
        if (this.session.data.inactive) return this.showInactive();
        this.inactiveNote?.remove();
        this.inactiveNote = null;
        this.ensureView().focus();
        this.setBadge(null);
        app.clearWaiting(this.session);
    }

    // showInactive puts a notice with an Activate button where the
    // terminal would be. Deactivating the session on screen redraws it
    // before dropTerminals runs: the terminal goes first, so the notice is
    // not put below it (out of the window).
    showInactive() {
        if (this.view) this.dropView();
        if (!this.inactiveNote) {
            const btn = el('button', {type: 'button', className: 'primary', textContent: 'Activate session'});
            btn.onclick = () => setSessionActive(this.session, true);
            this.inactiveNote = el('div', {className: 'inactive-note'},
                el('p', {textContent: `“${this.session.data.name}” is inactive: kept for later, so its ${this.label} tab ` +
                    'connects nothing — not when the app starts and not when you open it. Notes, Files, Web and Q&A work as usual.'}),
                btn);
            this.pane.append(this.inactiveNote);
        }
        // No scrolling: a notice placed out of view must not shift the window.
        this.inactiveNote.querySelector('button').focus({preventScroll: true});
    }

    // dropView ends and removes the terminal (deactivating the session).
    dropView() {
        this.view?.dispose();
        this.view = null;
        this.pane.replaceChildren();
        this.inactiveNote = null;
        this.setBadge(null);
    }

    // visible: on screen and looked at (the notes page covers the terminals).
    visible() {
        return !this.pane.hidden && app.active === this.session && document.hasFocus() && !app.appNotes?.visible;
    }

    activity(kind, n) {
        const now = Date.now();
        if (kind === 'bell' && !this.visible()) app.notifyWaiting(this.session, this);
        if (this.visible() || !app.state.ui.activity_badges) {
            this.lastOutput = now;
            this.burst = null;
            return;
        }
        if (kind === 'bell') {
            this.setBadge('bell');
            return;
        }
        if (now - this.lastOutput >= IDLE_MS) this.burst = {start: now, bytes: 0};
        this.lastOutput = now;
        if (!this.burst) return;
        if (now - this.burst.start > BURST_MS) {
            this.burst = null;
            return;
        }
        this.burst.bytes += n;
        const min = Math.max(BURST_MIN, 2 * (this.view?.term.cols ?? 80));
        if (this.burst.bytes >= min) {
            this.burst = null;
            if (this.badge !== 'bell') this.setBadge('activity');
        }
    }

    setBadge(b) {
        if (this.badge === b) return;
        this.badge = b;
        app.renderBadges(this.session);
    }

    hide() {
        this.pane.hidden = true;
    }

    dispose() {
        this.view?.dispose();
        this.pane.remove();
    }
}

// WebTab shows the repository's web links and build runs; it refreshes when
// shown and polls only while visible.
class WebTab {
    constructor(session) {
        this.session = session;
        this.key = 'web';
        this.label = 'Web';
        this.badge = null;
        this.pane = el('div', {className: 'pane files-pane', hidden: true});
        session.container.append(this.pane);
        this.view = null;
    }

    show() {
        this.pane.hidden = false;
        if (!this.view) this.view = new WebView(this.pane, this.session);
        else this.view.refresh();
        this.view.visible = true;
    }

    hide() {
        this.pane.hidden = true;
        if (this.view) this.view.visible = false;
    }

    dispose() {
        this.view?.dispose();
        this.pane.remove();
    }
}

// QATab asks Claude questions through the Claude API (see qa.js).
class QATab {
    constructor(session) {
        this.session = session;
        this.key = 'qa';
        this.label = 'Q&A';
        this.badge = null;
        this.pane = el('div', {className: 'pane files-pane', hidden: true});
        session.container.append(this.pane);
        this.view = null;
    }

    show() {
        this.pane.hidden = false;
        if (!this.view) this.view = new QAView(this.pane, this.session, pageDialogs);
        else this.view.refresh();
        this.view.focus();
    }

    hide() {
        this.pane.hidden = true;
    }

    dispose() {
        this.view?.dispose();
        this.pane.remove();
    }
}

// NotesTab hosts the session's notes editor; it reloads when shown.
class NotesTab {
    constructor(session) {
        this.session = session;
        this.key = 'notes';
        this.label = 'Notes';
        this.badge = null;
        this.pane = el('div', {className: 'pane files-pane', hidden: true});
        session.container.append(this.pane);
        this.view = null;
    }

    show() {
        this.pane.hidden = false;
        if (!this.view) {
            this.view = new NotesView(this.pane, this.session.id, {dialogs: pageDialogs,
                onTodos: todos => app.setTodos(this.session, todos)});
        }
        else this.view.refresh();
        this.view.focus();
    }

    hide() {
        this.pane.hidden = true;
        this.view?.save();
    }

    dispose() {
        this.view?.dispose();
        this.pane.remove();
    }
}

// FilesTab hosts the session's file tree; it refreshes whenever shown.
class FilesTab {
    constructor(session) {
        this.session = session;
        this.key = 'files';
        this.label = 'Files';
        this.badge = null;
        this.pane = el('div', {className: 'pane files-pane', hidden: true});
        session.container.append(this.pane);
        this.view = null;
    }

    show() {
        this.pane.hidden = false;
        if (!this.view) {
            this.view = new FilesView(this.pane, this.session);
            this.view.renderRepoBanner();
        }
        else this.view.refresh();
        this.view.focus();
    }

    hide() {
        this.pane.hidden = true;
    }

    dispose() {
        this.pane.remove();
    }
}

class SessionUI {
    constructor(data) {
        this.data = data;
        // Disconnected before the restart: shown as after a Disconnect.
        this.remoteState = data.disconnected ? 'exited' : 'idle';
        this.container = el('div', {className: 'session-panes', hidden: true});
        $('#panes').append(this.container);
        this.tabs = [
            new Tab(this, 'Local', (c, r) => StartLocal(this.data.id, c, r),
                {what: 'shell', again: 'restart', remote: false}),
            new FilesTab(this),
            new Tab(this, 'Remote', (c, r) => StartRemote(this.data.id, c, r), {
                what: 'ssh', again: 'reconnect', remote: true,
                place: () => this.data.host,
                // A misconfigured session fails the same way every time.
                autoReconnect: () => app.state.ui.auto_reconnect && !this.data.error,
                problem: () => this.data.error,
                missingDir: () => this.data.files === 'sync'
                    ? {text: 'There is no working copy on the agent host yet.',
                        actions: [{label: 'Send to agent…', primary: true, action: () => syncSendDialog(this)}]}
                    : this.data.files === 'sshfs'
                        ? {text: `The live share is not mounted at ${this.data.remote_path}.`, actions: []}
                        : {text: `${this.data.remote_path} does not exist on ${this.data.host}. Check the share or the path mapping.`, actions: []},
            }, s => this.setRemoteState(s)),
            new NotesTab(this),
            new WebTab(this),
            new QATab(this),
        ];
        const keys = ['local', 'files', 'remote', 'notes', 'web', 'qa'];
        this.tabs.forEach((t, i) => t.key = keys[i]);
        // Each session reopens on the tab last used (Local for new ones).
        this.activeKey = store.get(`tab:${data.id}`, 'local');
        this.share = null; // live share status, for sshfs sessions
        EventsOn(`share:${data.id}`, st => {
            this.share = st;
            if (app.active === this) app.renderMain();
        });
        if (data.files === 'sshfs') ShareStatus(data.id).then(st => this.share ??= st);
    }

    get id() {
        return this.data.id;
    }

    setRemoteState(s) {
        this.remoteState = s;
        app.renderDot(this);
    }

    dotClass() {
        return this.data.error ? 'error' : this.remoteState;
    }

    // dotTitle says in words what the dot's color says.
    dotTitle() {
        if (this.data.error) return `Remote tab: ${this.data.error}`;
        if (this.data.disconnected) return 'Remote tab: disconnected (Enter in the tab connects)';
        return {idle: 'Remote tab: not connected yet', connected: 'Remote tab: connected', exited: 'Remote tab: not connected',
            reconnecting: 'Remote tab: reconnecting'}[this.remoteState] ?? '';
    }

    // setDisconnected remembers a Disconnect across restarts (false: it
    // connected again).
    setDisconnected(on) {
        if (!!this.data.disconnected === on) return;
        this.data.disconnected = on;
        SetSessionDisconnected(this.id, on).catch(err => toast(`Disconnect not remembered: ${err?.message ?? err}`, true));
        app.render();
    }

    // todoCount: the TODO lines in the session's notes; todoText says where.
    todoCount() {
        return Object.values(this.todos ?? {}).reduce((a, b) => a + b, 0);
    }

    todoText() {
        const n = this.todoCount();
        return n ? `${n} TODO ${n === 1 ? 'line' : 'lines'} in the notes: ${Object.keys(this.todos).sort().join(', ')}` : '';
    }

    // repoWarn: the repository has hooks or risky config the user has not
    // reviewed (or that changed since). See docs/CONNECTIVITY.md.
    repoWarn() {
        return !!(this.audit?.findings?.length && this.audit.fingerprint !== this.data.trusted_git);
    }

    checkRepo() {
        return app.checkRepo(this);
    }

    showRepoDetails() {
        return repoDialog(this);
    }

    badge() {
        const b = this.tabs.map(t => t.badge);
        return b.includes('bell') ? 'bell' : b.includes('activity') ? 'activity' : null;
    }

    // visibleTabs returns the shown tabs in the order set in Settings; a
    // plain login has no Local and Files tabs (no local directory); an ssh
    // session no Web tab, and no Files tab without a local folder (F2d).
    visibleTabs() {
        const none = this.data.plain ? ['local', 'files']
            : this.data.kind === 'ssh' ? (this.data.local_path ? ['web'] : ['web', 'files']) : [];
        return tabOrder().filter(k => !none.includes(k)).map(k => this.tab(k)).filter(Boolean);
    }

    activeTabObj() {
        const vis = this.visibleTabs();
        return vis.find(t => t.key === this.activeKey) ?? vis[0];
    }

    show() {
        this.container.hidden = false;
        const active = this.activeTabObj();
        this.activeKey = active?.key;
        this.tabs.forEach(t => t === active ? t.show() : t.hide());
    }

    hide() {
        this.container.hidden = true;
    }

    tab(key) {
        return this.tabs.find(t => t.key === key);
    }

    selectTab(key) {
        const t = this.visibleTabs().find(t => t.key === key);
        if (!t) return;
        this.activeTabObj()?.hide();
        this.activeKey = key;
        store.set(`tab:${this.id}`, key);
        this.show();
    }

    connectRemote() {
        this.tab('remote').ensureView();
    }

    applyAppearance(ui) {
        const mode = effectiveColorMode(ui, this.data);
        this.tabs.forEach(t => t.view?.setAppearance?.(ui, mode));
    }

    disconnect() {
        this.tabs.forEach(t => t.view?.disconnect?.());
    }

    // dropTerminals ends and removes the Local and Remote terminals (the
    // session was deactivated); show() puts the inactive notice there.
    dropTerminals() {
        this.tabs.forEach(t => t.dropView?.());
        this.setRemoteState('idle');
    }

    dispose() {
        this.tabs.forEach(t => t.dispose());
        this.container.remove();
    }
}

export {SessionUI};
