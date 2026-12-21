// Dialogs: runDialog and confirmDialog, the session and host dialogs, VM share setup,
// session colours and recording, the repository check.

import {CommandList} from './commands';
import {$, el, movable, store, toast} from './ui';
import {guideSections, shareLines} from './vmshare';
import {ClipboardSetText} from '../wailsjs/runtime/runtime';
import {idleLabel} from './idle';
import {addWarning} from './activelimit';
import {parseTags} from './tags';
import {
    BrowseDirectory, CreateSession, KillRemote, PreviewSession, SaveHostMoving, UpdateSession, TrustRepo, CheckShare,
    VMShareGuide,
} from '../wailsjs/go/main/App';
import {backsUp, folderChoices, hostWhere, sshLabel} from './menus';
import {fillIdleChoices} from './settings';
import {moveClaudeDialog} from './sessions';
import {app} from './main';

// ---------------------------------------------------------------- dialogs

// runDialog opens dlg and calls submit(form) when OK is pressed; the dialog
// stays open and shows the error if submit throws. Resolves true on success.
function runDialog(dlg, submit, focus = null, opened = null) {
    const form = dlg.querySelector('form');
    const errEl = dlg.querySelector('.error');
    errEl.textContent = '';
    return new Promise(resolve => {
        const onSubmit = async e => {
            if (e.submitter?.value !== 'ok') return; // Cancel closes normally
            e.preventDefault();
            e.submitter.disabled = true;
            try {
                await submit(form);
                dlg.close('ok');
            } catch (err) {
                errEl.textContent = err?.message ?? String(err);
            } finally {
                e.submitter.disabled = false;
            }
        };
        form.addEventListener('submit', onSubmit);
        dlg.addEventListener('close', () => {
            form.removeEventListener('submit', onSubmit);
            resolve(dlg.returnValue === 'ok');
            app.focusActive();
        }, {once: true});
        dlg.returnValue = '';
        dlg.showModal();
        opened?.();
        focus?.focus();
    });
}

// confirmDialog asks before action. check: a checkbox label (action gets
// whether it is ticked) or a list of them (action gets a list of booleans);
// they start unticked.
async function confirmDialog({title, text, ok = 'OK', cancel = 'Cancel', check, checked = false, action, safe = false}) {
    const dlg = $('#dlg-confirm');
    dlg.querySelector('h2').textContent = title;
    dlg.querySelector('.text').textContent = text;
    const okBtn = dlg.querySelector('button[value=ok]');
    okBtn.hidden = !ok;
    okBtn.textContent = ok || '';
    okBtn.className = safe ? 'primary' : 'danger'; // red only for what removes or ends something
    dlg.querySelector('button[value=cancel]').textContent = ok ? cancel : 'Close';
    const labels = check === undefined || check === null ? [] : Array.isArray(check) ? check : [check];
    const boxes = labels.map((_, i) => el('input', {type: 'checkbox', checked: Array.isArray(checked) ? !!checked[i] : checked}));
    dlg.querySelector('.checks').replaceChildren(...labels.map((l, i) => el('label', {className: 'check'}, boxes[i], ' ' + l)));
    const ticked = () => Array.isArray(check) ? boxes.map(b => b.checked) : !!boxes[0]?.checked;
    return runDialog(dlg, async () => action && action(ticked()));
}

// overLimitOk asks before one more session becomes active beyond the limit
// (SPEC F19): true to go ahead (also when within it or there is none).
async function overLimitOk(how, name) {
    const w = addWarning(app.state.sessions, app.state.ui, how, name);
    return !w || confirmDialog({title: w.title, text: w.text, ok: w.ok, safe: true});
}

// SSH is the host select's value for an ssh session (SPEC F2d): no host's
// name starts with "ssh:"; presetHost "ssh: <machine>" presets the machine.
const SSH = 'ssh:';

async function sessionDialog(s = null, presetHost = null, presetGroup = null) {
    const sshPreset = presetHost?.startsWith(SSH);
    if (!s && !sshPreset && app.state.hosts.length === 0) {
        if (!await hostDialog()) return;
    }
    if (!s && !sshPreset && !await overLimitOk('create')) return; // ssh sessions do not count (F2d)
    const dlg = $('#dlg-session');
    const f = dlg.querySelector('form');
    const editing = !!s;
    dlg.querySelector('h2').textContent = editing ? `Edit “${s.data.name}”` : 'New session';
    f.querySelector('button[value=ok]').textContent = editing ? 'Save' : 'Create';
    // The id names the session in config.toml and its folders; it cannot be changed.
    const idEl = dlg.querySelector('.session-id');
    idEl.hidden = !editing;
    idEl.replaceChildren(...(editing ? ['Id: ', el('code', {textContent: s.data.id}),
        ` — names it in config.toml, its folders (notes/${s.data.id}/, qa/${s.data.id}.json, ` +
        `working-copies/${s.data.id}/)${s.data.tmux ? ` and its tmux session ${s.data.tmux_name}` : ''}; it cannot be changed.`] : []));
    f.elements.host.replaceChildren(el('option', {value: SSH, textContent: 'SSH: a machine (no agent host)'}),
        ...app.state.hosts.map(h => el('option', {value: h.name, textContent: `${h.name}  (${hostWhere(h)})`})));
    const lastHost = store.get('lastHost', '');
    f.elements.host.value = s ? (s.data.kind === 'ssh' ? SSH : s.data.host) : sshPreset ? SSH
        : presetHost ?? (app.state.hosts.some(h => h.name === lastHost) ? lastHost : app.state.hosts[0]?.name ?? SSH);
    f.elements.machine.value = s?.data.machine ?? (sshPreset ? presetHost.slice(SSH.length).trim() : '');
    f.elements.login.value = s?.data.login ?? '';
    f.elements.port.value = s?.data.port ? String(s.data.port) : '';
    f.elements.dir.value = s?.data.local_path ?? '';
    f.elements.name.value = s?.data.name ?? '';
    f.elements.name.placeholder = '';
    f.elements.description.value = s?.data.description ?? '';
    f.elements.tags.value = (s?.data.tags ?? []).join(', ');
    const starts = app.state.ui.start_commands ?? [];
    f.elements.mode.replaceChildren(...starts.map(c => el('option', {value: c.name,
        textContent: c.command.trim() && c.command !== c.name ? `${c.name}  (${c.command})` : c.command.trim() ? c.name : `${c.name}  (a login shell)`})));
    if (s && !starts.some(c => c.name === s.data.start_mode)) {
        f.elements.mode.append(el('option', {value: s.data.start_mode, textContent: `${s.data.start_mode}  (not in Settings → Commands)`}));
    }
    const lastMode = store.get('lastMode', 'claude');
    f.elements.mode.value = s?.data.start_mode ?? (starts.some(c => c.name === lastMode) ? lastMode : starts[0]?.name ?? '');
    // The session's own commands (Edit only).
    const cmdBox = dlg.querySelector('.session-commands');
    cmdBox.hidden = !editing;
    const cmdList = new CommandList(cmdBox.querySelector('.command-list'), s?.data.commands ?? [],
        {run: true, group: true, where: true, groups: () => (app.state.ui.commands ?? []).map(c => c.group)});
    f.elements.colors.value = s?.data.color_mode ?? '';
    // New sessions look as set in Settings; an override is for Edit only.
    f.elements.colors.closest('label').hidden = !editing;
    f.elements.record.value = s?.data.record ?? '';
    f.elements.record.options[0].textContent = `default (${app.state.ui.record_remote ? 'on' : 'off'}, from Settings)`;
    f.elements.record.closest('label').hidden = !editing;
    f.elements.history.value = s?.data.history ?? '';
    f.elements.history.options[0].textContent = `default (${app.state.ui.private_history !== false ? 'its own' : 'shared'}, from Settings)`;
    f.elements.history.closest('label').hidden = !editing;
    // Stopping an idle claude (SPEC F17): sessions running claude in tmux.
    fillIdleChoices(f.elements.idle_stop, s?.data.idle_stop ?? '',
        `default (${idleLabel(app.state.ui.idle_stop)}, from Settings)`);
    f.elements.idle_stop.closest('label').hidden = !editing || !s.data.claude;
    // Container sessions: the ~/.claude volume (takes effect when the
    // container is made again: Dockerfile… → Rebuild).
    const inBox = editing && app.state.hosts.find(h => h.name === s.data.host)?.kind === 'container';
    f.elements.claude_volume.closest('label').hidden = !inBox;
    f.elements.claude_volume.value = s?.data.own_claude_volume ? 'own' : 'shared';
    f.elements.group.replaceChildren(el('option', {value: '', textContent: '(no folder)'}),
        // Full paths: the closed list shows only the chosen one, without the tree around it.
        ...folderChoices().map(({group}) => el('option', {value: group, textContent: group.replaceAll('/', ' / ')})));
    f.elements.group.value = s?.data.group ?? presetGroup ?? '';
    f.elements.colors.options[0].textContent = `default (${app.state.ui.color_mode})`;
    f.elements.host.disabled = f.elements.dir.disabled = f.elements.browse.disabled = editing;
    const preview = dlg.querySelector('.preview');
    preview.textContent = editing ? `→ ${s.data.remote_path || s.data.error}` : '';
    preview.classList.toggle('bad', editing && !!s.data.error);
    // With or without a local directory: the host's default, fixed once
    // made; a container host always mounts one.
    const hostOf = () => app.state.hosts.find(h => h.name === f.elements.host.value);
    const ssh = () => f.elements.host.value === SSH;
    const plain = () => !ssh() && f.elements.localdir.value === 'no';
    const port = () => {
        const p = f.elements.port.value.trim();
        return p === '' ? 0 : /^\d+$/.test(p) ? Number(p) : -1;
    };
    f.elements.remotedir.value = s?.data.remote_dir ?? '';
    // tmux: the host's setting unless the session has its own.
    const tmuxLabel = () => ssh() ? 'no: it ends with the connection (default)'
        : `default (${hostOf()?.tmux === false ? 'no: the host has no tmux' : 'yes'}, from the host)`;
    f.elements.tmux.value = s?.data.tmux_own == null ? 'host' : s.data.tmux_own ? 'yes' : 'no';
    f.elements.tmux.options[0].textContent = tmuxLabel();
    const showKind = () => {
        const box = hostOf()?.kind === 'container';
        if (box) f.elements.localdir.value = 'yes';
        f.elements.localdir.disabled = editing || box;
        // An ssh session: machine, login and port; an optional local
        // folder; no start command; tmux or screen when asked (SPEC F2d).
        dlg.querySelector('.ssh-target').hidden = !ssh();
        dlg.querySelector('.localdir-row').hidden = ssh();
        dlg.querySelector('.mode-row').hidden = ssh();
        dlg.querySelector('.dir-label').textContent = ssh()
            ? 'Local folder (optional: Local starts here and Files shows it; empty: Local starts in your home, no Files tab)'
            : 'Directory';
        f.elements.dir.placeholder = ssh() ? '(none)' : '/path/to/repository';
        dlg.querySelector('.tmux-label').textContent = ssh() ? 'Keep it running on the machine'
            : 'Keep it in tmux on the agent host';
        f.elements.tmux.options[0].textContent = tmuxLabel();
        f.elements.tmux.options[1].textContent = ssh() ? 'yes: in tmux, else screen; it keeps running when the connection drops'
            : 'yes: it keeps running when the connection drops';
        f.elements.tmux.options[2].hidden = ssh(); // for ssh, "no" is the default
        if (ssh() && f.elements.tmux.value === 'no') f.elements.tmux.value = 'host';
        dlg.querySelector('.dir-row').hidden = plain();
        dlg.querySelector('.remote-dir').hidden = !plain() && !ssh();
        // A new plain login starts a shell (a start command without a
        // command), not the last mode used for agent sessions.
        const shell = starts.find(c => !c.command.trim());
        if (!editing) f.elements.mode.value = plain() && shell ? shell.name
            : (starts.some(c => c.name === lastMode) ? lastMode : starts[0]?.name ?? '');
    };
    f.elements.localdir.value = editing ? (s.data.plain ? 'no' : 'yes') : (hostOf()?.local_dir === false ? 'no' : 'yes');
    showKind();

    let seq = 0;
    const update = async () => {
        if (editing) return;
        const n = ++seq;
        if (ssh()) {
            const p = await PreviewSession({kind: 'ssh', machine: f.elements.machine.value, login: f.elements.login.value,
                port: port(), local_path: f.elements.dir.value, remote_dir: f.elements.remotedir.value, name: '', group: ''});
            if (n !== seq) return;
            f.elements.name.placeholder = p.name;
            preview.classList.toggle('bad', !!p.error && !!f.elements.machine.value.trim());
            preview.textContent = !f.elements.machine.value.trim() ? '' : p.error || `→ ssh ${sshWhere()}:${p.remote_path}`;
            return;
        }
        if (plain()) {
            const p = await PreviewSession({host: f.elements.host.value, local_path: '', name: '', start_mode: f.elements.mode.value,
                color_mode: '', group: '', local_dir: false, remote_dir: f.elements.remotedir.value});
            if (n !== seq) return;
            f.elements.name.placeholder = p.name;
            preview.classList.toggle('bad', !!p.error);
            preview.textContent = p.error || `→ ${f.elements.host.value}:${p.remote_path}  (a plain login)`;
            return;
        }
        if (!f.elements.dir.value.trim()) {
            preview.textContent = '';
            f.elements.name.placeholder = '';
            return;
        }
        const p = await PreviewSession({host: f.elements.host.value, local_path: f.elements.dir.value, name: '', start_mode: f.elements.mode.value,
            color_mode: '', group: '', local_dir: true, remote_dir: ''});
        if (n !== seq) return; // a newer request is in flight
        f.elements.name.placeholder = p.name;
        preview.classList.toggle('bad', !!p.error);
        preview.textContent = p.error || `→ ${f.elements.host.value}:${p.remote_path}`;
    };
    let timer;
    f.elements.dir.oninput = () => {
        clearTimeout(timer);
        timer = setTimeout(update, 150);
    };
    f.elements.host.onchange = () => {
        f.elements.tmux.options[0].textContent = tmuxLabel();
        f.elements.localdir.value = hostOf()?.local_dir === false ? 'no' : 'yes';
        showKind();
        update();
    };
    f.elements.localdir.onchange = () => {
        showKind();
        update();
    };
    f.elements.remotedir.oninput = f.elements.machine.oninput = f.elements.login.oninput = f.elements.port.oninput = () => {
        clearTimeout(timer);
        timer = setTimeout(update, 150);
    };
    const sshWhere = () => sshLabel({machine: f.elements.machine.value.trim(), login: f.elements.login.value.trim(), port: port()});
    f.elements.browse.onclick = async () => {
        const host = app.state.hosts.find(h => h.name === f.elements.host.value);
        const start = f.elements.dir.value || app.state.workspace_roots?.[0] || host?.local_prefix || '';
        const dir = await BrowseDirectory(start);
        if (dir) {
            f.elements.dir.value = dir;
            update();
        }
    };
    update();

    let created = null;
    const oldMode = s?.data.start_mode;
    const ok = await runDialog(dlg, async () => {
        if (ssh() && port() < 0) throw new Error('the port is a number from 1 to 65535, or empty');
        if (editing) {
            await UpdateSession(s.id, {
                name: f.elements.name.value || s.data.name, start_mode: f.elements.mode.value,
                color_mode: f.elements.colors.value, group: f.elements.group.value, record: f.elements.record.value,
                history: f.elements.history.value, commands: cmdList.value, description: f.elements.description.value,
                tags: parseTags(f.elements.tags.value),
                idle_stop: f.elements.idle_stop.value,
                ...(inBox ? {own_claude_volume: f.elements.claude_volume.value === 'own'} : {}),
                ...(s.data.plain || s.data.kind === 'ssh' ? {remote_dir: f.elements.remotedir.value} : {}),
                ...(s.data.kind === 'ssh' ? {machine: f.elements.machine.value, login: f.elements.login.value, port: port()} : {}),
                tmux: f.elements.tmux.value,
            });
        } else if (ssh()) {
            created = await CreateSession({
                kind: 'ssh', machine: f.elements.machine.value, login: f.elements.login.value, port: port(),
                local_path: f.elements.dir.value, remote_dir: f.elements.remotedir.value, name: f.elements.name.value,
                color_mode: '', group: f.elements.group.value, description: f.elements.description.value,
                tags: parseTags(f.elements.tags.value), tmux: f.elements.tmux.value === 'yes' ? true : null,
            });
        } else {
            created = await CreateSession({
                host: f.elements.host.value, local_path: f.elements.dir.value, name: f.elements.name.value,
                start_mode: f.elements.mode.value, color_mode: '', group: f.elements.group.value,
                description: f.elements.description.value, tags: parseTags(f.elements.tags.value),
                local_dir: !plain(), remote_dir: plain() ? f.elements.remotedir.value : '',
                tmux: {host: null, yes: true, no: false}[f.elements.tmux.value],
            });
            store.set('lastHost', f.elements.host.value);
            if (!plain()) store.set('lastMode', f.elements.mode.value); // a login's shell is not the agents' default
        }
    }, ssh() && !editing ? f.elements.machine : editing || plain() ? f.elements.name : f.elements.dir);
    if (!ok) return;
    await app.reload();
    if (created) app.select(app.sessions.get(created.id));
    // Without tmux the next connection starts the new mode anyway.
    if (editing && s.data.start_mode !== oldMode && s.data.tmux) await offerRestart(s, oldMode);
}

// startLabel describes a start mode: its name and command.
function startLabel(name) {
    const c = app.state.ui.start_commands?.find(c => c.name === name);
    if (!c) return `“${name}”`;
    return c.command.trim() ? `“${c.name}” (${c.command})` : `“${c.name}” (a login shell)`;
}

// offerRestart: a new start mode only applies when the remote tmux session is
// created; one that is already running keeps what it started with. Offer to
// end it, and reconnect an open Remote tab so it starts in the new mode.
async function offerRestart(s, oldMode) {
    await confirmDialog({
        title: 'Restart the remote session?',
        text: `New sessions on the agent host now start with ${startLabel(s.data.start_mode)}. ` +
            `If tmux session ${s.data.tmux_name} on ${s.data.host} is already running, it keeps ` +
            `running what it started with (${startLabel(oldMode)}) until it ends. Restarting ends it now, ` +
            'including claude or anything else running in it.',
        ok: 'Restart now',
        cancel: 'Later',
        action: async () => {
            await KillRemote(s.id);
            const v = s.tab('remote').view;
            if (!v) return; // not open in this app run: starts in the new mode when shown
            for (let i = 0; i < 50 && !v.exited; i++) await new Promise(r => setTimeout(r, 100));
            if (v.exited) v.restart();
        },
    });
}

async function hostDialog(h = null, presetName = null) {
    const dlg = $('#dlg-host');
    const f = dlg.querySelector('form');
    dlg.querySelector('h2').textContent = h ? `Edit host “${h.name}”` : 'Add agent host';
    for (const k of ['name', 'ssh_target', 'local_prefix', 'remote_prefix', 'remote_workdir']) f.elements[k].value = h?.[k] ?? '';
    f.elements.files.value = h?.files || 'shared';
    f.elements.kind.value = h?.kind ?? '';
    f.elements.local_dir.value = h?.local_dir === false ? 'no' : 'yes';
    f.elements.tmux.value = h?.tmux === false ? 'no' : 'yes';
    // Claude backups: the host's own choice, else follow Sessions on this
    // host (plain logins: no claude there, so no backups) until changed.
    let backupSet = h?.backup != null;
    f.elements.backup.value = backsUp(h ?? {}) ? 'yes' : 'no';
    f.elements.backup.onchange = () => backupSet = true;
    const showMode = () => {
        const shared = f.elements.files.value === 'shared';
        const box = f.elements.kind.value === 'container';
        dlg.querySelector('.host-ssh').hidden = box;
        dlg.querySelector('.host-container').hidden = !box;
        dlg.querySelector('.files-shared').hidden = !shared;
        dlg.querySelector('.files-workdir').hidden = shared;
        // Plain logins share no directory: the file fields are shown, not
        // used (a session can still choose a directory, then they apply).
        const logins = f.elements.local_dir.value === 'no';
        if (!backupSet) f.elements.backup.value = logins ? 'no' : 'yes';
        for (const k of ['files', 'local_prefix', 'remote_prefix', 'browse', 'remote_workdir', 'check_share', 'vm_share']) f.elements[k].disabled = logins;
    };
    f.elements.files.onchange = showMode;
    f.elements.kind.onchange = showMode;
    f.elements.local_dir.onchange = showMode;
    showMode();
    if (presetName) f.elements.name.value = presetName;
    f.elements.browse.onclick = async () => {
        const dir = await BrowseDirectory(f.elements.local_prefix.value || '~');
        if (dir) f.elements.local_prefix.value = dir;
    };
    // Check share (SPEC F2c): the values as typed, saved or not.
    const result = dlg.querySelector('.share-result');
    result.replaceChildren();
    f.elements.check_share.onclick = async () => {
        const target = f.elements.ssh_target.value.trim();
        const btn = f.elements.check_share;
        btn.disabled = true;
        result.replaceChildren(el('p', {textContent: `Checking on ${target || 'the agent host'}…`}));
        try {
            const r = shareLines(await CheckShare(target, f.elements.local_prefix.value, f.elements.remote_prefix.value), target);
            result.replaceChildren(el('p', {textContent: r.head}), el('ul', {className: 'req-list'},
                ...r.lines.map(l => el('li', {className: l.level === 'ok' ? 'req-ok' : 'req-bad'},
                    el('span', {className: 'req-mark', textContent: l.mark + ' '}), l.text))));
        } catch (err) {
            result.replaceChildren(el('p', {className: 'error-text', textContent: `Problem: ${err?.message ?? err}`}));
        } finally {
            btn.disabled = false;
        }
    };
    f.elements.vm_share.onclick = () => vmShareDialog(f.elements.local_prefix.value, f.elements.remote_prefix.value);
    let changed = [];
    const ok = await runDialog(dlg, async () => changed = await SaveHostMoving(h?.name ?? '', f.elements.kind.value === 'container' ? {
        name: f.elements.name.value, kind: 'container', ssh_target: '', files: '', local_prefix: '', remote_prefix: '', remote_workdir: '',
    } : {
        name: f.elements.name.value, kind: '', ssh_target: f.elements.ssh_target.value, files: f.elements.files.value,
        local_dir: f.elements.local_dir.value === 'no' ? false : null,
        tmux: f.elements.tmux.value === 'no' ? false : null,
        // Stored only when it differs from what Sessions on this host implies.
        backup: (f.elements.backup.value === 'yes') === (f.elements.local_dir.value !== 'no') ? null : f.elements.backup.value === 'yes',
        ...(f.elements.files.value === 'shared'
            ? {local_prefix: f.elements.local_prefix.value, remote_prefix: f.elements.remote_prefix.value, remote_workdir: ''}
            : {local_prefix: '', remote_prefix: '', remote_workdir: f.elements.remote_workdir.value}),
    }, await movesWithPrefix(h, f.elements.local_prefix.value)), null, () => moveWindow(dlg).pin());
    // A session moved with the prefix: its Local tab's shell starts again
    // in the new directory, as after Change directory… (SPEC F16a).
    for (const c of changed ?? []) {
        if (c.old_local !== c.new_local) app.sessions.get(c.id)?.tab('local')?.dropView();
    }
    if (ok) await app.reload();
    // New prefixes moved its sessions: Claude's data can follow (SPEC F16a).
    const moved = (changed ?? []).map(c => app.sessions.get(c.id)).filter(x => x?.data.old_remote_path);
    for (const c of changed ?? []) if (c.note) toast(`“${c.name}”: ${c.note}`, true);
    if (moved.length) await moveClaudeDialog(moved);
    return ok;
}

// movesWithPrefix asks, when Edit host changes the local prefix of a host
// with sessions, whether they move with it (SPEC F16a): the same folders
// under the new prefix.
async function movesWithPrefix(h, prefix) {
    const old = (h?.local_prefix ?? '').trim();
    if (!h || !old || old === prefix.trim()) return false;
    const n = app.state.sessions.filter(d => d.host === h.name && d.local_path && d.kind !== 'ssh').length;
    if (!n) return false;
    return confirmDialog({
        title: `Move ${n === 1 ? 'its session' : `its ${n} sessions`} with the local prefix?`,
        text: `The local prefix changes from ${old} to ${prefix.trim()}. Move: each session's directory under ${old} becomes ` +
            `the same folder under ${prefix.trim()}, keeping the session (notes, Q&A, cost, history). Keep: their directories ` +
            'stay as they are, and those outside the new prefix need Change directory… each.',
        ok: 'Move', cancel: 'Keep', safe: true,
    });
}

// vmShareDialog shows the libvirt XML and the mount commands that share
// the local prefix into a KVM VM mounting it at the remote prefix, over the
// host dialog (it stays open below).
async function vmShareDialog(local, remote) {
    const dlg = $('#dlg-vmshare');
    const f = dlg.querySelector('form');
    const box = dlg.querySelector('.vmshare-sections');
    const draw = async () => {
        const g = await VMShareGuide(local, remote, f.elements.driver.value);
        box.replaceChildren(...guideSections(g).flatMap(sec => {
            const pre = el('pre', {textContent: sec.text});
            const parts = [el('h3', {textContent: sec.title}), pre];
            if (sec.copy) {
                parts.push(el('button', {type: 'button', className: 'copy', textContent: 'Copy',
                    onclick: () => ClipboardSetText(sec.text).then(() => toast('Copied'))}));
            }
            return parts;
        }));
    };
    f.elements.driver.value = 'virtiofs';
    f.elements.driver.onchange = draw;
    dlg.querySelector('.error').textContent = '';
    // Drawn before it opens: pinned at its full height, not grown off the screen.
    await draw().catch(err => dlg.querySelector('.error').textContent = err?.message ?? String(err));
    dlg.showModal();
    moveWindow(dlg).pin();
}

// moveWindow makes a dialog movable by its heading (ui.js movable) once;
// with its CSS resize corner, the size and place it was given stay for
// the next time in this run of the app (Settings, host dialog, VM share,
// repository check, cost history).
const movableDialogs = new WeakMap();
function moveWindow(dlg) {
    if (!movableDialogs.has(dlg)) movableDialogs.set(dlg, movable(dlg));
    return movableDialogs.get(dlg);
}

// setSessionColors stores a per-session override; choosing the global
// value clears the override so the session follows future global changes.
async function setSessionColors(s, mode) {
    const override = mode === app.state.ui.color_mode ? '' : mode;
    try {
        await UpdateSession(s.id, {name: s.data.name, start_mode: s.data.start_mode, color_mode: override, group: s.data.group,
            record: s.data.record, history: s.data.history});
    } catch (err) {
        await confirmDialog({title: 'Could not change colors', text: String(err), ok: null});
    }
    await app.reload();
}

// recordsRemote: does the session's Remote tab get recorded (its own
// setting, else the global one)?
const recordsRemote = (ui, d) => d.record === 'on' || (d.record !== 'off' && !!ui.record_remote);

// setSessionRecord turns recording on or off for one session; choosing what
// the global setting says clears the override.
async function setSessionRecord(s, on) {
    const override = on === !!app.state.ui.record_remote ? '' : on ? 'on' : 'off';
    try {
        await UpdateSession(s.id, {name: s.data.name, start_mode: s.data.start_mode, color_mode: s.data.color_mode,
            group: s.data.group, record: override, history: s.data.history});
    } catch (err) {
        await confirmDialog({title: 'Could not change recording', text: String(err), ok: null});
    }
    await app.reload();
}

// repoDialog lists what git on this machine would run from the session's
// repository, and lets the user mark the current state as reviewed.
async function repoDialog(s) {
    await app.checkRepo(s);
    const a = s.audit;
    if (!a?.findings?.length) return;
    const dlg = $('#dlg-repo');
    const reviewed = a.fingerprint === s.data.trusted_git;
    const hooks = a.findings.filter(f => f.kind === 'hook').length;
    const cfg = a.findings.length - hooks;
    dlg.querySelector('h2').textContent = `Repository check: ${s.data.name}`;
    dlg.querySelector('.text').textContent =
        `${hooks ? `${hooks} hook${hooks > 1 ? 's' : ''}` : ''}${hooks && cfg ? ' and ' : ''}` +
        `${cfg ? `${cfg} setting${cfg > 1 ? 's' : ''}` : ''} in this repository would make git on this computer ` +
        'run a program or send data elsewhere. If the agent host can write to this repository it may have put ' +
        'them there. Check each one before running git here. If you set them up yourself (for example ' +
        'pre-commit, husky or git-lfs), mark them as reviewed: the warning comes back when anything changes.' +
        (reviewed ? '\n\nYou have reviewed this exact state before.' : '');
    dlg.querySelector('.findings').replaceChildren(...a.findings.map(f => el('div', {className: 'finding'},
        el('div', {className: 'what'}, el('b', {textContent: f.kind === 'hook' ? `hook ${f.name}` : f.name}),
            el('span', {textContent: ` — ${f.why}`})),
        el('code', {className: 'detail', textContent: f.detail}),
        el('code', {className: 'fix', textContent: f.fix, title: 'Run in the Local tab, in the repository'}))));
    const ok = await runDialog(dlg, () => TrustRepo(s.id, a.fingerprint), null, () => moveWindow(dlg).pin());
    if (ok) {
        await app.reload();
        app.renderRepoWarn(s);
    }
}

export {
    confirmDialog, hostDialog, moveWindow, overLimitOk, recordsRemote, repoDialog, runDialog, sessionDialog,
    setSessionColors, setSessionRecord,
};
