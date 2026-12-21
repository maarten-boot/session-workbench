// Session actions: folders, requirements, switch host, change directory and move Claude's data,
// stop/resume claude, active/inactive, end remote, delete, stop container, export, import, delete host.

import {$, el, store, toast} from './ui';
import {EventsOff, EventsOn} from '../wailsjs/runtime/runtime';
import {fmtSize} from './format';
import {
    BrowseDirectory, DeleteHost, DeleteSession, KillRemote, SaveGroup, DeleteGroup, SavedCopy, RemoveSaved,
    ContainerStop, ContainerRemove, ContainerCompose, SetSessionActive, SwitchTargets, SwitchHost, Requirements,
    SaveRequirements, CheckRequirements, StopClaude, ResumeClaude, ExportParts, ExportSession, ImportOpen,
    ImportSession, ChangeSessionDir, MoveClaudeData, LetOldPath,
} from '../wailsjs/go/main/App';
import {confirmDialog, overLimitOk, runDialog} from './dialogs';
import {getFromAgent, savedWhen} from './sync';
import {sshLabel} from './menus';
import {app} from './main';

// folderDialog adds a folder (in parent, '' = the top) or renames oldName
// (its last part; it stays where it is).
async function folderDialog(oldName = '', parent = '') {
    const dlg = $('#dlg-prompt');
    const f = dlg.querySelector('form').elements;
    if (oldName) parent = oldName.includes('/') ? oldName.slice(0, oldName.lastIndexOf('/')) : '';
    const name = oldName.slice(oldName.lastIndexOf('/') + 1);
    dlg.querySelector('h2').textContent = oldName ? `Rename folder “${name}”` : parent ? `New folder in “${parent}”` : 'New folder';
    dlg.querySelector('.hint').textContent = 'Folders group sessions in the sidebar, e.g. “Work” and “Private”. ' +
        'A / makes subfolders: “Clients/Acme”.';
    f.value.value = name;
    f.value.placeholder = 'Folder name';
    const path = () => parent ? `${parent}/${f.value.value}` : f.value.value;
    const ok = await runDialog(dlg, () => SaveGroup(oldName, path()), f.value);
    if (ok) await app.reload();
}

// pageDialogs are the notes pages' dialogs (new, rename, delete).
const pageDialogs = {
    async prompt({title, hint, value, ok, submit}) {
        const dlg = $('#dlg-prompt');
        const f = dlg.querySelector('form').elements;
        const okBtn = dlg.querySelector('button[value=ok]');
        dlg.querySelector('h2').textContent = title;
        dlg.querySelector('.hint').textContent = hint;
        f.value.value = value;
        f.value.placeholder = 'Page name';
        okBtn.textContent = ok;
        try {
            return await runDialog(dlg, () => submit(f.value.value), f.value);
        } finally {
            okBtn.textContent = 'Save';
        }
    },
    confirm: confirmDialog,
};

async function deleteFolder(f) {
    const n = f.count;
    const up = f.parent.group ? `in “${f.parent.group}”` : 'without a folder';
    const subs = f.children.length ? ' Its subfolders go too.' : '';
    const ok = await confirmDialog({
        title: `Delete folder “${f.group}”?`,
        text: n ? `Its ${n} session(s) stay, ${up}.${subs}` : `The folder has no sessions.${subs}`,
        ok: 'Delete folder',
        action: () => DeleteGroup(f.group),
    });
    if (ok) await app.reload();
}

// renderRequirements shows a requirements check (CheckRequirements) in box.
function renderRequirements(box, c) {
    if (!c.exists) {
        box.replaceChildren(el('p', {className: 'hint', textContent:
            'The project has no requirements list (session menu → Requirements…).'}));
        return;
    }
    const rows = (c.results ?? []).map(r => el('li', {className: r.ok ? 'req-ok' : 'req-bad'},
        el('span', {className: 'req-mark', textContent: r.ok ? '✓ ' : '✗ '}),
        `${r.name}${r.op ? ` ${r.op} ${r.version}` : ''}: ` +
        (r.ok ? (r.have ? `has ${r.have}` : 'installed') : r.problem)));
    const head = c.results?.length
        ? (c.missing ? `On ${c.host}, ${c.missing} of ${c.results.length} missing or too old:` : `On ${c.host}, all ${c.results.length} present:`)
        : 'The list has no requirements.';
    box.replaceChildren(el('p', {textContent: head}), el('ul', {className: 'req-list'}, ...rows),
        ...(c.errors ?? []).map(e => el('p', {className: 'error-text', textContent: e})));
}

// requirementsDialog edits the project's .session-workbench/requirements
// (SPEC F16) and checks it on the session's agent host.
async function requirementsDialog(s) {
    const dlg = $('#dlg-reqs');
    if (dlg.open) return;
    let file;
    try {
        file = await Requirements(s.id);
    } catch (err) {
        return confirmDialog({title: 'Requirements', text: err?.message ?? String(err), ok: null});
    }
    const f = dlg.querySelector('form').elements;
    const results = dlg.querySelector('.req-results');
    dlg.querySelector('h2').textContent = `Requirements of “${s.data.name}”`;
    dlg.querySelector('.reqs-where').textContent = `${file.path}${file.exists ? '' : ' (not made yet: saving makes it)'} — ` +
        'one command per line, optionally with a version (go >= 1.26). It goes with the project (git), and Switch host… checks it on the new host.';
    f.text.value = file.text;
    results.replaceChildren();
    const check = dlg.querySelector('button[name=check]');
    check.textContent = `Check on ${s.data.host}`;
    check.onclick = async () => {
        if (s.data.inactive) return results.replaceChildren(el('p', {textContent: 'The session is inactive: nothing is checked on its host.'}));
        check.disabled = true;
        results.replaceChildren(el('p', {textContent: `Checking on ${s.data.host}…`}));
        try {
            renderRequirements(results, await CheckRequirements(s.id, '', f.text.value));
        } catch (err) {
            results.replaceChildren(el('p', {className: 'error-text', textContent: err?.message ?? String(err)}));
        } finally {
            check.disabled = false;
        }
    };
    await runDialog(dlg, () => SaveRequirements(s.id, f.text.value).then(p => toast(`Saved ${p}`)), f.text);
}

// switchDialog moves a session to another agent host (SPEC F16): its
// Claude Code conversations and memory go along (newer wins, nothing is
// deleted); the requirements are checked there first. A working copy is
// fetched from the old host first (Get from agent); the new host's Remote
// tab then offers Send to agent.
async function switchDialog(s) {
    const dlg = $('#dlg-hostswitch');
    if (dlg.open) return;
    let targets;
    try {
        targets = await SwitchTargets(s.id);
    } catch (err) {
        return confirmDialog({title: 'Switch host', text: err?.message ?? String(err), ok: null});
    }
    const f = dlg.querySelector('form').elements;
    const results = dlg.querySelector('.req-results');
    const out = dlg.querySelector('.build-output');
    const old = s.data.host;
    dlg.querySelector('h2').textContent = `Switch “${s.data.name}” to another host`;
    dlg.querySelector('.switch-intro').textContent = `It is on ${old} now. Its Claude Code conversations and memory for this ` +
        'project go along (files the new host lacks or has older; nothing is deleted there), and so do its trust and allowed ' +
        'tools. Notes, Q&A and recordings stay as they are (they are on this computer).';
    const usable = targets.filter(t => !t.problem);
    f.host.replaceChildren(...targets.map(t => el('option', {value: t.name, disabled: !!t.problem,
        textContent: t.name + (t.previous ? '  (worked there before)' : '') + (t.problem ? `  — ${t.problem}` : '')})));
    f.host.value = usable[0]?.name ?? '';
    dlg.querySelector('.endold-text').textContent = s.data.tmux
        ? `End tmux session ${s.data.tmux_name} on ${old} first (stops claude there, which would go on writing)` : '';
    f.endold.closest('label').hidden = !s.data.tmux;
    f.endold.checked = !!s.data.tmux;
    const sync = s.data.files === 'sync';
    dlg.querySelector('.getfirst').hidden = !sync;
    dlg.querySelector('.getfirst-text').textContent = `Get the working copy's changes from ${old} first (Get from agent)`;
    f.getfirst.checked = sync;
    out.hidden = true;
    out.textContent = '';
    const where = dlg.querySelector('.switch-where');
    let seq = 0;
    const show = async () => {
        const t = targets.find(t => t.name === f.host.value);
        if (!t) {
            where.textContent = 'No other host can take this session (Add host… first).';
            return results.replaceChildren();
        }
        const mode = {shared: 'shared folder', sshfs: 'live share', sync: 'working copy'}[t.files] ?? t.files;
        where.textContent = `There: ${t.remote_path} (${mode})` +
            (t.files === 'sync' ? ' — the Remote tab offers Send to agent when the copy is not there yet.' : '.');
        const n = ++seq;
        results.replaceChildren(el('p', {textContent: `Checking the requirements on ${t.name}…`}));
        const c = await CheckRequirements(s.id, t.name, '').catch(err => ({error: err?.message ?? String(err)}));
        if (n !== seq) return;
        if (c.error) results.replaceChildren(el('p', {className: 'error-text', textContent: `Requirements not checked: ${c.error}`}));
        else renderRequirements(results, c);
    };
    f.host.onchange = show;
    show();
    const ok = await runDialog(dlg, async () => {
        const host = f.host.value;
        if (!host) throw new Error('There is no host to switch to.');
        if (sync && f.getfirst.checked) {
            await getFromAgent(s); // its own window, on top of this one
            if (!await confirmDialog({title: `Switch to ${host} now?`, text: `The working copy's changes from ${old} are taken (or ` +
                'you chose not to). Switch the session now?', ok: 'Switch'})) throw new Error('Not switched.');
        }
        s.tab('remote')?.dropView(); // its terminal is on the old host
        out.hidden = false;
        out.textContent = '';
        EventsOn(`switch:${s.id}`, chunk => {
            out.textContent += chunk.replaceAll('\r\n', '\n');
            out.scrollTop = out.scrollHeight;
        });
        try {
            const rep = await SwitchHost(s.id, host, f.endold.checked);
            const what = rep.found ? `${rep.conversations} conversations, ${rep.files} files (${rep.memory} memory)` +
                (rep.config ? ', settings merged' : '') : 'no Claude state to copy';
            toast(`“${s.data.name}” is on ${host} now: ${what}` + (rep.notes?.length ? ` — ${rep.notes.join('; ')}` : ''));
        } finally {
            EventsOff(`switch:${s.id}`);
        }
    }, f.host);
    if (!ok) return;
    await app.reload();
    if (app.active === s) s.show();
}

// canChangeDir: the session's directory can change (SPEC F16a): not
// inactive, not a container session, not a plain login.
const canChangeDir = d => !d.inactive && d.files !== 'container' && !d.plain;

// canMoveClaudeHere: Claude's data can be looked for elsewhere on the
// agent host and filed under the session's path, which stayed while the
// share under it changed (SPEC F16a): a session on an agent host.
const canMoveClaudeHere = d => canChangeDir(d) && d.kind !== 'ssh';

// changeDirDialog gives the session another local directory (SPEC F16a);
// it keeps its id, so notes, Q&A, cost and history stay. Then Claude's
// data is offered to follow (moveClaudeDialog).
async function changeDirDialog(s) {
    const dlg = $('#dlg-changedir');
    if (dlg.open) return;
    const f = dlg.querySelector('form').elements;
    const ssh = s.data.kind === 'ssh';
    dlg.querySelector('h2').textContent = `Change the directory of “${s.data.name}”`;
    dlg.querySelector('.changedir-intro').textContent = (ssh
        ? `Its local folder is ${s.data.local_path || 'none (Local starts in your home)'}; empty: none. `
        : `It is ${s.data.local_path}, on ${s.data.host} ${s.data.remote_path}. The new one must exist; its path on the ` +
            'agent host follows from the host\'s mapping. ') +
        'The session keeps its id: notes, Q&A, cost, recordings and shell history stay with it. ' +
        'Its Local tab starts again in the new directory' + (ssh ? '.' : '; Claude\'s data can follow next.');
    f.dir.value = s.data.local_path ?? '';
    f.browse.onclick = async () => {
        const dir = await BrowseDirectory(f.dir.value);
        if (dir) f.dir.value = dir;
    };
    let pc;
    const ok = await runDialog(dlg, async () => {
        pc = await ChangeSessionDir(s.id, f.dir.value);
    }, f.dir);
    if (!ok) return;
    s.tab('local')?.dropView(); // its shell is in the old directory
    await app.reload();
    toast(`“${s.data.name}” is in ${pc.new_local || 'no local folder'} now` + (pc.note ? ` — ${pc.note}` : ''), !!pc.note);
    const now = app.sessions.get(s.id);
    if (now?.data.old_remote_path) await moveClaudeDialog([now]);
}

// moveClaudeDialog moves Claude Code's data of the sessions from their old
// remote path to the new one on their host (SPEC F16a), one after another;
// Leave it forgets the old path, Later keeps the session's mark and menu
// entry.
async function moveClaudeDialog(list) {
    const dlg = $('#dlg-moveclaude');
    if (dlg.open || !list.length) return;
    const f = dlg.querySelector('form').elements;
    const out = dlg.querySelector('.build-output');
    dlg.querySelector('h2').textContent = list.length === 1 ? `Move Claude's data of “${list[0].data.name}”`
        : `Move Claude's data of ${list.length} sessions`;
    dlg.querySelector('.moveclaude-intro').textContent = 'Claude Code files conversations, memory, trust and allowed tools ' +
        'under the project\'s path on the agent host, with symbolic links resolved (an automounted share: /net/…). After a ' +
        'new path or a new share under it, it starts empty there, until they are moved: files the new place lacks or has ' +
        'older go there; nothing is deleted at the old place. Without a new path the old place is where the session\'s ' +
        'claude wrote last, or the only folder named like the path.';
    dlg.querySelector('.moveclaude-list').replaceChildren(...list.map(x =>
        el('li', {textContent: `${x.data.name} (${x.data.host}): ${x.data.old_remote_path || 'found on the host'} → ${x.data.remote_path}`})));
    f.leave.hidden = !list.some(x => x.data.old_remote_path);
    const tmux = list.some(x => x.data.tmux);
    f.endold.closest('label').hidden = !tmux;
    f.endold.checked = tmux;
    out.hidden = true;
    out.textContent = '';
    f.leave.onclick = async () => {
        for (const x of list) await LetOldPath(x.id).catch(err => toast(err?.message ?? String(err), true));
        dlg.close('cancel');
        await app.reload();
    };
    const done = [];
    const ok = await runDialog(dlg, async () => {
        out.hidden = false;
        for (const x of list) {
            if (done.includes(x.id)) continue;
            x.tab('remote')?.dropView(); // it starts again at the new path
            EventsOn(`movedir:${x.id}`, chunk => {
                out.textContent += chunk.replaceAll('\r\n', '\n');
                out.scrollTop = out.scrollHeight;
            });
            try {
                const rep = await MoveClaudeData(x.id, f.endold.checked);
                done.push(x.id);
                out.textContent += `${x.data.name}: ` + (rep.found ? `${rep.conversations} conversations, ${rep.files} files ` +
                    `(${rep.memory} memory)${rep.config ? ', settings merged' : ''}` : 'no Claude data at the old place') + '\n';
            } finally {
                EventsOff(`movedir:${x.id}`);
            }
        }
        toast(list.length === 1 ? `Claude's data of “${list[0].data.name}” moved` : `Claude's data of ${list.length} sessions moved`);
    }, dlg.querySelector('button[value=ok]'));
    if (ok || done.length) await app.reload();
}

// stopClaude stops the session's claude now (SPEC F17), after asking when
// it is busy; it resumes when the session is opened again, or with Resume
// claude.
async function stopClaude(s) {
    let res = await StopClaude(s.id, false).catch(err => toast(err?.message ?? String(err), true));
    if (!res) return;
    if (res.busy) {
        if (!await confirmDialog({title: `Stop claude in “${s.data.name}”?`,
            text: `${res.busy}. Stopping ends that; what it was doing is lost (the conversation so far is kept).`,
            ok: 'Stop claude'})) return;
        res = await StopClaude(s.id, true).catch(err => toast(err?.message ?? String(err), true));
    }
    if (res?.stopped) toast(`claude stopped in “${s.data.name}” (Resume claude, or open the session again)`);
}

// resumeClaude resumes a stopped claude (SPEC F17).
async function resumeClaude(s) {
    await ResumeClaude(s.id).catch(err => toast(err?.message ?? String(err), true));
}

// setSessionActive activates or deactivates a session; activating asks
// first when that goes over the limit on active sessions (SPEC F19).
async function setSessionActive(s, active) {
    if (active && s.data.kind !== 'ssh' && !await overLimitOk('activate', s.data.name)) return; // ssh: not counted (F2d)
    try {
        await SetSessionActive(s.id, active);
    } catch (err) {
        return toast(err?.message ?? String(err), true);
    }
    if (!active) s.dropTerminals();
    await app.reload();
    if (active) toast(`“${s.data.name}” is active again`);
}

// deactivateSession keeps a session for later: its tabs disconnect and it
// connects nothing until it is activated. It asks whether to end what runs
// for it (tmux and claude on the agent host, or its container).
async function deactivateSession(s) {
    const box = s.data.files === 'container';
    const tm = !box && !!s.data.tmux;
    const check = box ? [`Also stop its container sw-${s.id} and its services (its tmux session and claude end)`]
        : tm ? [`Also end tmux session ${s.data.tmux_name} on ${s.data.host} (stops claude there)`] : [];
    const ok = await confirmDialog({
        title: `Deactivate session “${s.data.name}”?`,
        text: 'It stays in the list, marked inactive, and connects nothing — not when the app starts and not when you ' +
            'open it — until you activate it again (session menu → Activate session). Its tabs disconnect now; ' +
            'Notes, Files, Web and Q&A keep working, but no live share is mounted and no notifications come.' +
            (check.length ? ' What runs for it keeps running unless you tick below.' : ''),
        ok: 'Deactivate',
        check,
        checked: true, // ending tmux (and claude) frees the agent host; untick to keep them
        action: async ticks => {
            await SetSessionActive(s.id, false);
            s.dropTerminals();
            if (tm && ticks[0]) await KillRemote(s.id);
            if (box && ticks[0]) await ContainerStop(s.id);
        },
    });
    if (!ok) return;
    await app.reload();
    toast(`“${s.data.name}” is inactive`);
}

async function endRemote(s) {
    await confirmDialog({
        title: `End remote session “${s.data.name}”?`,
        text: `This kills tmux session ${s.data.tmux_name} on ${s.data.host}, including claude or anything else running in it. The session stays in the list; connecting again starts fresh.`,
        ok: 'End session',
        action: () => KillRemote(s.id),
    });
}

async function deleteSession(s) {
    // A working copy's saved agent copy (Full ▾) can go with it; it is kept unless ticked.
    const saved = await SavedCopy(s.id).catch(() => ({exists: false}));
    // Without tmux nothing keeps running on the host: nothing to end.
    const tm = !!s.data.tmux;
    const check = tm ? [`Also end tmux session ${s.data.tmux_name} on ${s.data.host} (stops claude there)`] : [];
    const box = s.data.files === 'container';
    // A compose project: its services go with the container; their data
    // (volumes, e.g. a database) only when ticked.
    const compose = box ? await ContainerCompose(s.id).catch(() => null) : null;
    const services = !!(compose?.exists || compose?.services?.length);
    if (box) {
        check.push(`Also remove its container and image sw-${s.id}` + (services ? ' and its services\' containers' : '') +
            (s.data.own_claude_volume ? ', and its own Claude Code login volume' : ''));
        if (services) check.push('Also delete its services\' data volumes (databases and the like; needs the tick above)');
    }
    if (saved.exists) {
        const n = saved.copies.length;
        check.push(`Also delete its ${n > 1 ? `${n} saved agent copies` : 'saved agent copy'} (the newest from ${savedWhen(saved.latest.when)})`);
    }
    const ok = await confirmDialog({
        title: `Delete session “${s.data.name}”?`,
        text: 'Removes it from the list. Its files are not touched, and its notes are kept' +
            (saved.exists ? '; so are its saved agent copies unless you tick it below.' : '.'),
        ok: 'Delete',
        check,
        action: async ticks => {
            const o = tm ? 1 : 0;
            const kill = tm && ticks[0];
            const dropBox = box && ticks[o];
            const dropData = dropBox && services && ticks[o + 1];
            const dropSaved = saved.exists && ticks[o + (box ? 1 : 0) + (services ? 1 : 0)];
            // First the terminals, so that no auto-reconnect makes the
            // container (and its services) again while they are removed.
            if (kill || dropBox) s.disconnect();
            if (kill) await KillRemote(s.id);
            if (dropBox) await ContainerRemove(s.id, !!s.data.own_claude_volume, dropData);
            await DeleteSession(s.id);
            if (dropSaved) await RemoveSaved(s.id);
        },
    });
    if (!ok) return;
    const i = app.order.indexOf(s);
    await app.reload();
    if (!app.active) app.select(app.order[Math.min(i, app.order.length - 1)] || null);
}

// stopContainer stops a container session's container, after asking (what
// runs in its tmux ends; the Remote tab starts it again when it connects).
async function stopContainer(s) {
    const ok = await confirmDialog({
        title: `Stop the container of “${s.data.name}”?`,
        text: `Stops sw-${s.id} and its services (compose), if any: its tmux session and what runs there (claude) end. ` +
            'Its files, the services\' data and the Claude Code login stay; the Remote tab starts them again when it connects.',
        ok: 'Stop container',
        action: async () => {
            await ContainerStop(s.id);
            s.disconnect();
        },
    });
    if (ok) toast(`Container sw-${s.id} stopped`);
}

// exportDialog asks which parts of the session go into an archive (notes,
// Dockerfile and settings always), and its format; Export… then asks where.
async function exportDialog(s) {
    const dlg = $('#dlg-export');
    if (dlg.open) return;
    let parts;
    try {
        parts = await ExportParts(s.id);
    } catch (err) {
        return confirmDialog({title: 'Export', text: err?.message ?? String(err), ok: null});
    }
    const f = dlg.querySelector('form').elements;
    dlg.querySelector('h2').textContent = `Export “${s.data.name}”`;
    const status = dlg.querySelector('.export-status');
    status.textContent = '';
    const amount = p => p.files < 0 ? '' : p.files === 0 ? ' — nothing yet' : ` — ${p.files} file${p.files === 1 ? '' : 's'}, ${fmtSize(p.size)}`;
    dlg.querySelector('.export-parts').replaceChildren(...parts.map(p => {
        const box = el('input', {type: 'checkbox', name: 'part', value: p.id, checked: p.always || p.default, disabled: p.always});
        return el('label', {className: 'check', title: p.note},
            box, ` ${p.label}${p.always ? ' (always)' : ''}${amount(p)}`,
            ...(p.note ? [el('span', {className: 'part-note', textContent: p.note})] : []));
    }));
    f.kind.value = store.get('exportKind', 'zip');
    const ok = await runDialog(dlg, async () => {
        const chosen = [...dlg.querySelectorAll('input[name=part]:checked:not(:disabled)')].map(b => b.value);
        store.set('exportKind', f.kind.value);
        status.textContent = 'Exporting…';
        let res;
        try {
            res = await ExportSession(s.id, chosen, f.kind.value);
        } finally {
            status.textContent = '';
        }
        if (!res.file) throw new Error('Not exported: no file chosen.');
        const extra = [...(res.missing ?? []), ...(res.skipped ? [`${res.skipped} symlink(s) or special file(s) left out`] : [])];
        toast(`Exported to ${res.file}` + (extra.length ? ` — missing: ${extra.join('; ')}` : ''), extra.length > 0);
    }, dlg.querySelector('button[value=ok]'));
    return ok;
}

// importDialog opens an archive, then asks for the host (the archive's
// suggested, or added from it), the directory and the name of the new
// session.
async function importDialog() {
    const dlg = $('#dlg-import');
    if (dlg.open) return;
    let info;
    try {
        info = await ImportOpen();
    } catch (err) {
        return confirmDialog({title: 'Import session', text: err?.message ?? String(err), ok: null});
    }
    if (!info) return;
    if (!info.ssh && !await overLimitOk('import')) return; // ssh sessions do not count (SPEC F2d)
    const m = info.manifest;
    const f = dlg.querySelector('form').elements;
    const when = m.exported ? new Date(m.exported).toLocaleString() : '';
    const PARTS = {notes: 'notes', dockerfile: 'the Dockerfile', qa: 'Q&A', recordings: 'recordings',
        history: 'shell history', copies: 'saved agent copies', project: 'the project files'};
    dlg.querySelector('.import-about').textContent = `“${m.session.name}” from ${info.path.split(/[\\/]/).pop()}` +
        ` (exported ${when} by Session Workbench ${m.app}). In it: ${(m.parts ?? []).map(p => PARTS[p] ?? p).join(', ')}.` +
        (m.missing?.length ? ` Missing at export: ${m.missing.join('; ')}.` : '');
    const ADD = '\u0000add';
    f.host.replaceChildren(
        ...app.state.hosts.map(h => el('option', {value: h.name, textContent: h.name, selected: h.name === m.host.name})),
        ...(info.host_exists ? [] : [el('option', {value: ADD, selected: true,
            textContent: `Add “${m.host.name}” from the archive (${m.host.kind === 'container' ? 'containers' : m.host.ssh_target || 'ssh'})`})]));
    f.dir.value = m.session.local_path ?? '';
    f.name.value = m.session.name;
    f.dir.closest('label').hidden = info.plain; // a plain login has no directory
    f.host.closest('label').hidden = info.ssh; // an ssh session has no agent host (SPEC F2d)
    const hasProject = (m.parts ?? []).includes('project');
    dlg.querySelector('.import-dir-hint').textContent = info.ssh && info.plain
        ? `An ssh session to ${sshLabel(m.session)}: no agent host, no local folder; its shell starts in ${m.session.remote_dir || 'the home folder'}.`
        : info.ssh ? `An ssh session to ${sshLabel(m.session)} (no agent host), with this local folder. ` +
            (hasProject ? 'The project files are unpacked here: the directory must be empty or new.' : '')
        : info.plain
        ? `A plain ssh login: no directory; its shell starts in ${m.session.remote_dir || 'the home folder'}.`
        : hasProject
        ? 'The project files are unpacked here: the directory must be empty or new.'
        : 'The archive has no project files: an existing directory is used as it is, a new one is created.';
    dlg.querySelector('.import-notes').textContent = info.not_imported?.length
        ? `Not imported (they would run commands on this computer): ${info.not_imported.join(', ')}.` : '';
    f.browse.onclick = async () => {
        const dir = await BrowseDirectory(f.dir.value);
        if (dir) f.dir.value = dir;
    };
    let result;
    const ok = await runDialog(dlg, async () => {
        const add = f.host.value === ADD;
        result = await ImportSession({path: info.path, host: add ? m.host.name : f.host.value, add_host: add,
            local_path: f.dir.value, name: f.name.value});
    }, info.plain ? f.name : f.dir);
    if (!ok) return;
    await app.reload();
    app.select(app.sessions.get(result.session.id));
    const notes = result.notes ?? [];
    toast(`Imported “${result.session.name}”` + (notes.length ? ` — ${notes.join('; ')}` : ''), notes.length > 0);
}

async function deleteHost(h) {
    const ok = await confirmDialog({
        title: `Delete host “${h.name}”?`,
        text: 'Only hosts without sessions can be deleted.',
        ok: 'Delete',
        action: () => DeleteHost(h.name),
    });
    if (ok) await app.reload();
}

export {
    canChangeDir, canMoveClaudeHere, changeDirDialog, deactivateSession, deleteFolder, deleteHost, deleteSession, endRemote, exportDialog,
    folderDialog, importDialog, moveClaudeDialog,
    pageDialogs, requirementsDialog, resumeClaude, setSessionActive, stopClaude, stopContainer, switchDialog,
};
