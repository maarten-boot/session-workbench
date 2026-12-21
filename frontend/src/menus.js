// The sidebar menus: session, folder, host, New and the list menu; Claude backups of a host.

import {effectiveColorMode} from './appearance';
import {PROMPTS} from './appnotes';
import {showMenu, toast} from './ui';
import {
    BackupNow, OpenBackupFolder, RestoreBackup, SaveGroup, MoveGroup, StopShare, OpenLogFolder,
} from '../wailsjs/go/main/App';
import {quickSwitcher} from './switcher';
import {groupAction, moveBy, setGroup} from './drag';
import {confirmDialog, hostDialog, recordsRemote, sessionDialog, setSessionColors, setSessionRecord} from './dialogs';
import {fullItems, getFromAgent, syncSendDialog} from './sync';
import {
    canChangeDir, canMoveClaudeHere, changeDirDialog, deactivateSession, deleteFolder, deleteHost, deleteSession, endRemote, exportDialog,
    folderDialog, importDialog, moveClaudeDialog, requirementsDialog, resumeClaude, setSessionActive, stopClaude,
    stopContainer, switchDialog,
} from './sessions';
import {dockerfileDialog, servicesDialog} from './containerwin';
import {app, keyHint} from './main';

// ---------------------------------------------------------------- menus

// hostWhere says where a host is: its ssh target, or for a container host
// that its sessions run in containers here.
const hostWhere = h => h.kind === 'container' ? 'containers on this computer' : h.ssh_target;

// sshLabel is an ssh session's target as people write it:
// [login@]machine[:port] (SPEC F2d).
const sshLabel = d => `${d.login ? d.login + '@' : ''}${d.machine}${d.port > 0 ? ':' + d.port : ''}`;

// FILE_MODES names a host's file access mode (docs/CONNECTIVITY.md).
// where is a session's place for the list, after what kind it is (SPEC
// F2d): "ssh: <target>" for an ssh session; for a session on an agent host
// "claude: " and its local directory, or for a plain login the folder it
// starts in on the host.
const kindLabel = d => d.kind === 'ssh' ? 'ssh:' : 'claude:';
const place = d => d.kind === 'ssh' ? sshLabel(d) : d.plain ? `ssh login: ${d.remote_dir || '~'}` : d.local_path;
const where = d => `${kindLabel(d)} ${place(d)}`;

const FILE_MODES = {
    ssh: ['its local folder only (an ssh session)', 'An ssh session: the local folder, if it has one, is not shared with the machine.'],
    login: ['none (a plain ssh login)', 'No local directory: the shell starts in the login\'s home or the remote folder set in Edit….'],
    container: ['mounted in its container', 'The session directory is mounted at the same path in the session\'s own container.'],
    shared: ['shared folder', 'The agent host sees this directory through a shared file system (NFS, SMB, VM share).'],
    sshfs: ['live share (sshfs)', 'The agent host mounts this directory over ssh while the app runs.'],
    sync: ['working copy (sync)', 'The agent host has its own copy: Send to agent copies files there, Get fetches its commits ' +
        '(its files, without git here); Full ▾ saves, takes, sends or restores everything.'],
};

function sessionMenu(s, x, y) {
    const [mode, about] = FILE_MODES[s.data.files] ?? [s.data.files || 'unknown', ''];
    const shareState = s.data.files === 'sshfs' ? (s.share?.state === 'mounted' ? ', mounted' : ', not mounted') : '';
    const info = s.data.error ? [] : [{info: `Files: ${mode}${shareState}`, title: about}, '-'];
    const sync = s.data.files === 'sync' ? [
        {label: 'Send to agent…', action: () => syncSendDialog(s)},
        {label: 'Get from agent…', action: () => getFromAgent(s)},
        ...fullItems(s),
        '-',
    ] : [];
    showMenu(x, y, [
        ...info,
        ...sync,
        ...(s.data.files === 'sshfs' ? [{label: 'Stop sharing', disabled: s.share?.state !== 'mounted',
            action: () => StopShare(s.id)}, '-'] : []),
        ...(s.data.files === 'container' ? [
            {label: 'Dockerfile…', action: () => dockerfileDialog(s)},
            {label: 'Services (compose)…', action: () => servicesDialog(s)},
            {label: 'Stop container…', action: () => stopContainer(s)},
            '-'] : []),
        {label: 'Edit…', action: () => sessionDialog(s)},
        // A new directory, keeping the session; then Claude's data (SPEC F16a).
        ...(canChangeDir(s.data) ? [{label: 'Change directory…', action: () => changeDirDialog(s)}] : []),
        ...(s.data.old_remote_path ? [{label: 'Move Claude\'s data to the new path…', action: () => moveClaudeDialog([s])}]
            : canMoveClaudeHere(s.data) ? [{label: 'Move Claude\'s data here…', action: () => moveClaudeDialog([s])}] : []),
        {label: 'Move up', action: () => moveBy(s, -1)},
        {label: 'Move down', action: () => moveBy(s, 1)},
        {label: 'Move to folder…', disabled: !app.state.groups.length && !s.data.group, action: () => folderPicker(s, x, y)},
        '-',
        {
            label: effectiveColorMode(app.state.ui, s.data) === 'mono' ? 'Use full colors' : 'Use mono colors (no colors)',
            action: () => setSessionColors(s, effectiveColorMode(app.state.ui, s.data) === 'mono' ? 'full' : 'mono'),
        },
        {
            label: recordsRemote(app.state.ui, s.data) ? 'Stop recording the Remote tab' : 'Record the Remote tab',
            action: () => setSessionRecord(s, !recordsRemote(app.state.ui, s.data)),
        },
        {label: 'Open recordings folder', action: () => OpenLogFolder(s.id).catch(err => toast(err?.message ?? String(err), true))},
        {label: 'Export…', action: () => exportDialog(s)},
        ...(s.data.plain || s.data.kind === 'ssh' ? [] : [
            ...(s.data.files === 'container' || s.data.inactive ? [] : [{label: 'Switch host…', action: () => switchDialog(s)}]),
            {label: 'Requirements…', action: () => requirementsDialog(s)},
        ]),
        '-',
        ...(s.data.inactive ? [{label: 'Activate session', action: () => setSessionActive(s, true)}] : [
            {label: 'Disconnect', action: () => {
                s.disconnect();
                s.setDisconnected(true); // also after a restart
            }},
            ...(!s.data.claude ? [] : app.idleStopped?.has(s.id)
                ? [{label: 'Resume claude', action: () => resumeClaude(s)}]
                : [{label: 'Stop claude now', action: () => stopClaude(s)}]),
            {label: 'Deactivate session…', action: () => deactivateSession(s)},
        ]),
        ...(s.data.tmux ? [{label: 'End remote session…', danger: true, action: () => endRemote(s)}] : []),
        {label: 'Delete session…', danger: true, action: () => deleteSession(s)},
    ]);
}

// folderChoices lists the folders in sidebar order, indented by depth,
// as [{group, label}]; skip(group) leaves a folder and its subfolders out.
function folderChoices(skip = () => false) {
    const out = [];
    const walk = (f, depth) => {
        for (const sub of f.children) {
            if (skip(sub.group)) continue;
            if (sub.known) out.push({group: sub.group, label: '\u00a0\u00a0\u00a0'.repeat(depth) + sub.name});
            walk(sub, depth + 1);
        }
    };
    walk(app.folderTree(), 0);
    return out;
}

// folderPicker is the second step of "Move to folder…".
function folderPicker(s, x, y) {
    showMenu(x, y, [
        {label: s.data.group ? 'No folder' : '✓ No folder', disabled: !s.data.group, action: () => setGroup(s.id, '')},
        ...folderChoices().map(({group, label}) => ({
            label: (group === s.data.group ? '✓ ' : '') + label, disabled: group === s.data.group, action: () => setGroup(s.id, group),
        })),
    ]);
}

function folderMenu(f, x, y) {
    // Up and down move it among its siblings (with its subfolders).
    const sibs = f.parent.children.filter(c => c.known);
    const i = sibs.indexOf(f);
    showMenu(x, y, [
        {label: 'New session in this folder…', disabled: !f.known, action: () => sessionDialog(null, null, f.group)},
        {label: 'New subfolder…', disabled: !f.known, action: () => folderDialog('', f.group)},
        '-',
        {label: f.known ? 'Rename folder…' : 'Create this folder', action: () => f.known ? folderDialog(f.group) :
                groupAction(() => SaveGroup('', f.group), 'Could not create folder')},
        {label: 'Move folder up', disabled: i <= 0, action: () => groupAction(() => MoveGroup(f.group, sibs[i - 1].group), 'Could not move folder')},
        {label: 'Move folder down', disabled: i < 0 || i >= sibs.length - 1,
            action: () => groupAction(() => MoveGroup(f.group, sibs[i + 2]?.group ?? ''), 'Could not move folder')},
        {label: 'Move folder to…', disabled: !f.known, action: () => folderMovePicker(f, x, y)},
        '-',
        {label: 'Delete folder…', danger: true, disabled: !f.known, action: () => deleteFolder(f)},
    ]);
}

// folderMovePicker is the second step of "Move folder to…": the top or
// another folder, not one inside it.
function folderMovePicker(f, x, y) {
    const into = parent => groupAction(() => SaveGroup(f.group, parent ? `${parent}/${f.name}` : f.name), 'Could not move folder');
    const here = f.parent.group;
    showMenu(x, y, [
        {label: (here ? '' : '✓ ') + 'Top level', disabled: !here, action: () => into('')},
        ...folderChoices(g => g === f.group).map(({group, label}) => ({
            label: (group === here ? '✓ ' : '') + label, disabled: group === here, action: () => into(group),
        })),
    ]);
}

const newItems = () => [
    {label: `New session…   ${keyHint('new_session')}`, action: () => sessionDialog()},
    {label: 'New SSH session…', action: () => sessionDialog(null, 'ssh: ')},
    {label: 'New folder…', action: () => folderDialog()},
    {label: 'Add host…', action: () => hostDialog()},
    {label: 'Import session…', action: () => importDialog()},
];

function newMenu(x, y) {
    showMenu(x, y, newItems());
}

// listMenu is the menu of the empty space in the session list: the + menu,
// and the notes and prompts for all sessions.
function listMenu(x, y) {
    showMenu(x, y, [...newItems(), '-',
        {label: `Notes for all sessions…   ${keyHint('app_notes')}`, action: () => app.appNotes.showPage('Home')},
        {label: 'Prompts for all sessions…', action: () => app.appNotes.showPage(PROMPTS)},
        '-',
        {label: `Quick switcher…   ${keyHint('quick_switcher')}`, disabled: !app.order.length, action: () => quickSwitcher()},
    ]);
}

// when formats a backup time: the time today, else date and time; '' for
// Go's zero time (never).
function when(t) {
    const d = new Date(t);
    if (!t || d.getFullYear() < 2000) return '';
    const today = new Date().toDateString() === d.toDateString();
    return today ? d.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}) : d.toLocaleString([], {dateStyle: 'medium', timeStyle: 'short'});
}

function backupText(st, on) {
    if (st?.busy) return 'Claude data: backing up…';
    if (st?.error) return `Claude backup failed${when(st.last) ? ` (${when(st.last)})` : ''}: ${st.error}` +
        (when(st.last_ok) ? `\nLast good backup: ${when(st.last_ok)}` : '');
    if (when(st?.last_ok)) return `Claude data backed up ${when(st.last_ok)}` + (st.note ? ` (${st.note})` : '');
    return on ? 'Claude data not backed up yet' : 'Claude backups are off (Settings → Backups and recordings)';
}

async function backupNow(name) {
    toast(`Backing up the Claude data of ${name}…`);
    try {
        await BackupNow(name);
        toast(`Claude data of ${name} backed up.`);
    } catch (err) {
        toast(`Backup of ${name} failed: ${err?.message ?? err}`, true);
    }
}

async function restoreBackup(h) {
    const st = app.backups?.[h.name];
    const ok = await confirmDialog({
        title: `Restore Claude data to “${h.name}”?`,
        text: `Copies the backup from ${when(st?.last_ok)} to ~/.claude and ~/.claude.json on ${h.ssh_target}. ` +
            'Files that already exist there are kept, so this is meant for a new or reinstalled agent host. ' +
            'claude\'s login is not in the backup: start claude there and log in once.',
        ok: 'Restore',
        action: () => RestoreBackup(h.name),
    });
    if (ok) toast(`Claude data restored to ${h.name}.`);
}

// backsUp: the Claude backups include host h (config.BacksUp): its own
// backup setting, else yes unless its sessions are plain logins.
const backsUp = h => h?.backup ?? (h?.local_dir !== false);

function hostMenu(g, x, y) {
    if (!g.host && g.name.startsWith('ssh: ')) {
        // The heading of an ssh session's machine (SPEC F2d): no host to manage.
        showMenu(x, y, [{label: 'New SSH session to this machine…', action: () => sessionDialog(null, g.name, g.group)}]);
        return;
    }
    const st = app.backups?.[g.name];
    const backedUp = !!when(st?.last_ok);
    // A container host's ~/.claude is a volume, kept across rebuilds; a host
    // can have backups switched off (plain logins): no backup items.
    const box = g.host?.kind === 'container' || (g.host && !backsUp(g.host));
    showMenu(x, y, [
        {label: 'New session on this host…', disabled: !g.host, action: () => sessionDialog(null, g.name, g.group)},
        {label: g.host ? 'Edit host…' : 'Configure host…', action: () => hostDialog(g.host, g.host ? null : g.name)},
        '-',
        ...(box ? [] : [{label: 'Back up Claude data now', disabled: !g.host || st?.busy, action: () => backupNow(g.name)},
        {label: 'Restore Claude data to this host…', disabled: !g.host || !backedUp, action: () => restoreBackup(g.host)},
        {label: 'Open Claude backup folder', disabled: !backedUp,
            action: () => OpenBackupFolder(g.name).catch(err => toast(String(err), true))},
        '-']),
        {label: 'Delete host…', danger: true, disabled: !g.host, action: () => deleteHost(g.host)},
    ]);
}

export {backsUp, backupText, folderChoices, folderMenu, hostMenu, hostWhere, kindLabel, listMenu, newMenu, place, sessionMenu, sshLabel, where};
