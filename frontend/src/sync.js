// Working copies (sync): send to and get from the agent copy, Full ▾ (save, take, send, restore),
// saving agent copies when quitting.

import {$, el, hideMenu, toast} from './ui';
import {
    SyncPreview, SyncSend, SyncGet, SyncTake, SyncInfo, SyncSave, SyncTakeFiles, SyncSendAll, OpenSaved,
} from '../wailsjs/go/main/App';
import {runDialog} from './dialogs';
import {app} from './main';

// ---------------------------------------------------------------- working copies (sync)

// syncSendDialog previews "Send to agent" and sends after confirmation.
async function syncSendDialog(s) {
    const dlg = $('#dlg-sync');
    if (dlg.open) return;
    const body = dlg.querySelector('.body');
    const okBtn = dlg.querySelector('button[value=ok]');
    dlg.querySelector('h2').textContent = `Send to agent: ${s.data.name}`;
    okBtn.textContent = 'Send';
    okBtn.hidden = false;
    okBtn.disabled = true;
    body.replaceChildren(el('p', {textContent: `Comparing with ${s.data.host}:${s.data.remote_path} …`}));
    let overwrite = null;
    const done = runDialog(dlg, async () => {
        const p = await SyncSend(s.id, !!overwrite?.checked);
        if (p.blocked) throw new Error(p.blocked);
        toast(`Sent to ${s.data.host}: ${p.new} new, ${p.changed} changed, ${p.deleted} deleted`);
    });
    let p;
    try {
        p = await SyncPreview(s.id);
    } catch (err) {
        body.replaceChildren(el('p', {className: 'bad', textContent: err?.message ?? String(err)}));
        return done;
    }
    const parts = [];
    if (p.blocked) {
        const get = el('button', {type: 'button', textContent: 'Get commits…'});
        get.onclick = () => {
            dlg.close();
            syncGetDialog(s);
        };
        parts.push(el('p', {className: 'bad', textContent: `Not now: ${p.blocked}.`}), get);
    }
    if (p.note) parts.push(el('p', {className: 'bad', textContent: `Note: ${p.note}.`}));
    const total = p.new + p.changed + p.deleted;
    parts.push(el('p', {textContent: !p.agent.exists ? `First copy: ${p.new} file(s) will be sent.` :
        total ? `On the agent host: ${p.new} new, ${p.changed} changed, ${p.deleted} deleted.` :
            'The agent copy is already up to date.'}));
    parts.push(el('p', {className: 'hint', textContent:
        'Your copy here is the source: the agent copy becomes identical to it (including .git). ' +
        'Files ignored by .gitignore are not sent and not deleted there.'}));
    if (p.agent.dirty && !p.blocked) {
        overwrite = el('input', {type: 'checkbox'});
        overwrite.onchange = () => okBtn.disabled = !overwrite.checked;
        parts.push(el('label', {className: 'check bad'}, overwrite,
            ` Overwrite uncommitted changes in ${p.agent.dirty} file(s) on the agent host`));
    }
    if (p.changes.length) parts.push(changeList(p)); // git's own files summarized
    body.replaceChildren(...parts);
    okBtn.disabled = !!p.blocked || (!total && p.agent.exists) || !!(p.agent.dirty && !overwrite?.checked);
    (okBtn.disabled ? overwrite : okBtn)?.focus();
    const ok = await done;
    if (ok) s.tab('remote').view?.exited && s.tab('remote').view.restart();
    return ok;
}

// saveState shows when a session's agent copy was last saved (autosave).
function saveState(st) {
    const known = t => t && !t.startsWith('0001-');
    if (st.busy) {
        return el('span', {className: 'save-state', textContent: `⟳ saving${st.percent >= 0 ? ` ${st.percent}%` : '…'}`,
            title: 'The agent copy is being saved (Full ▾ → Save agent copy)'});
    }
    if (st.error) {
        return el('span', {className: 'save-state failed', textContent: '⚠ not saved',
            title: `Saving the agent copy failed: ${st.error}` + (known(st.last_ok) ? `\nLast saved ${new Date(st.last_ok).toLocaleString()}` : '')});
    }
    if (!known(st.last_ok)) return el('span');
    const t = new Date(st.last_ok);
    const today = t.toDateString() === new Date().toDateString();
    return el('span', {className: 'save-state', textContent: `saved ${today ? t.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}) : t.toLocaleDateString()}`,
        title: `Agent copy saved ${t.toLocaleString()}${st.note ? ` (${st.note})` : ''}`});
}

// showQuitSaving shows the progress of saving the agent copies at quit;
// done: finished with failures (the app waits for Quit).
function showQuitSaving(p, done) {
    const box = $('#quit-saving');
    box.hidden = false;
    hideMenu();
    const failed = p.failed ?? [], skipped = p.skipped ?? [];
    box.querySelector('h2').textContent = done ? 'Not every agent copy could be saved' : 'Saving agent copies before quitting…';
    box.querySelector('.quit-text').textContent = done
        ? `${p.done - failed.length - skipped.length} of ${p.total} saved` +
            (skipped.length ? ` (${skipped.length} never sent, nothing to save)` : '') +
            '. For these the copy saved earlier (if any) is kept:'
        : p.current ? `${p.done + 1} of ${p.total}: ${p.current}${p.percent >= 0 ? ` — ${p.percent}%` : ' …'}` : `${p.done} of ${p.total} saved`;
    const bar = box.querySelector('progress');
    const part = p.current && p.percent >= 0 ? p.percent / 100 : 0;
    bar.value = p.total ? Math.round((p.done + part) / p.total * 100) : 0;
    const list = box.querySelector('.quit-failed');
    list.hidden = !failed.length;
    list.textContent = failed.join('\n');
    const btn = box.querySelector('.quit-now');
    btn.textContent = done ? 'Quit' : 'Quit now (stop saving)';
    btn.focus();
}

// getFromAgent is Get: commits when the session directory is a git
// repository, else (no commits to fetch) the agent copy's files.
async function getFromAgent(s) {
    const info = await SyncInfo(s.id).catch(() => ({git: true}));
    return info.git ? syncGetDialog(s) : takeFilesDialog(s, true);
}

// fullItems are the full transfers of a working copy (Full ▾, session menu).
const fullItems = s => [
    {label: 'Save agent copy (everything, with .git)…', action: () => saveCopyDialog(s)},
    {label: 'Take all files from the agent…', action: () => takeFilesDialog(s, false)},
    {label: 'Send all (ignored files too)…', action: () => sendAllDialog(s, false)},
    {label: 'Restore saved copy to the agent…', action: () => sendAllDialog(s, true)},
    {label: 'Open saved copy folder', action: () => OpenSaved(s.id).catch(err => toast(err?.message ?? String(err), true))},
];

// changeList shows a plan's changes, git's own files summarized.
function changeList(p) {
    const sign = {new: '+', changed: '~', deleted: '−'};
    const isGit = c => /(^|\/)\.git(\/|$)/.test(c.path);
    const git = p.changes.filter(isGit).length;
    const lines = p.changes.filter(c => !isGit(c)).map(c => `${sign[c.op]} ${c.path}`);
    if (git) lines.push(`  .git/ (${git} file${git > 1 ? 's' : ''} of git's own data)`);
    return el('pre', {className: 'changes', textContent: lines.join('\n') + (p.truncated ? '\n…' : '')});
}

const counts = p => `${p.new} new, ${p.changed} changed, ${p.deleted} deleted`;
const savedWhen = iso => iso ? new Date(iso).toLocaleString() : 'unknown';

// fullDialog runs one of the full transfers in #dlg-sync: preview() fills
// the body (returns false when there is nothing to do), run() does it.
async function fullDialog(s, {title, ok, preview, run}) {
    const dlg = $('#dlg-sync');
    if (dlg.open) return false;
    const body = dlg.querySelector('.body');
    const okBtn = dlg.querySelector('button[value=ok]');
    dlg.querySelector('h2').textContent = `${title}: ${s.data.name}`;
    okBtn.textContent = ok;
    okBtn.hidden = false;
    okBtn.disabled = true;
    body.replaceChildren(el('p', {textContent: `Looking at ${s.data.host}:${s.data.remote_path} …`}));
    const done = runDialog(dlg, async () => {
        body.append(el('p', {textContent: 'Working… (large copies take a while)'}));
        await run();
    });
    try {
        okBtn.disabled = !await preview(body, okBtn);
    } catch (err) {
        body.replaceChildren(el('p', {className: 'bad', textContent: err?.message ?? String(err)}));
    }
    if (!okBtn.disabled) okBtn.focus();
    return done;
}

// saveCopyDialog saves the whole agent copy here (SyncSave).
function saveCopyDialog(s) {
    return fullDialog(s, {
        title: 'Save agent copy', ok: 'Save',
        preview: async body => {
            const info = (await SyncInfo(s.id)).saved;
            const ui = app.state.ui;
            body.replaceChildren(
                el('p', {textContent: `Copies everything in ${s.data.host}:${s.data.remote_path} — committed or not, ` +
                    'files .gitignore ignores, and .git — to a dated folder here, so nothing is lost if the agent host goes away.'}),
                el('p', {textContent: info.exists ? `${info.copies.length} saved cop${info.copies.length > 1 ? 'ies' : 'y'}; ` +
                    `the newest from ${savedWhen(info.latest.when)} (${info.latest.files} files).` : 'No copy saved yet.'}),
                el('p', {className: 'hint', textContent: `Kept: every copy of the last ${ui.saved_copies_hours} hours and the last of each day ` +
                    `for ${ui.saved_copies_days} days (Settings → Backups and recordings). Folder: ${info.base}. Your session ` +
                    'directory is not changed; Full ▾ → Restore saved copy sends one to an agent host again.'}));
            return true;
        },
        run: async () => {
            const info = await SyncSave(s.id);
            const c = info.latest;
            toast(`Saved the agent copy of ${s.data.name}: ${c.files} files${c.note ? ` (${c.note})` : ''}`, !!c.note);
        },
    });
}

// takeFilesDialog brings the agent copy's files into the session directory
// (SyncTakeFiles); asGet: it is Get for a session without git.
function takeFilesDialog(s, asGet) {
    const deletes = el('input', {type: 'checkbox', checked: asGet}); // before the first preview
    let overwrite = null, p = null;
    return fullDialog(s, {
        title: asGet ? 'Get from agent (no git here)' : 'Take all files from the agent', ok: 'Take files',
        preview: async (body, okBtn) => {
            const show = async () => {
                p = await SyncTakeFiles(s.id, true, deletes.checked);
                const total = p.new + p.changed + p.deleted;
                const parts = [el('p', {textContent: total ? `Here: ${counts(p)}.` : 'Your files already match the agent copy.'})];
                parts.push(el('p', {className: 'hint', textContent: (asGet ? 'This directory is not a git repository, so there are no commits to fetch: ' +
                    'Get copies the agent copy\'s files here instead. ' : '') +
                    'New and changed files come here as they are on the agent host, unreviewed (not as commits); .git is never copied. ' +
                    'Check them before running anything here (Makefile, scripts, .envrc, editor settings).'}));
                deletes.onchange = () => show().catch(err => body.replaceChildren(el('p', {className: 'bad', textContent: err?.message ?? String(err)})));
                parts.push(el('label', {className: 'check'}, deletes, ' Also delete files here that the agent copy does not have (a full copy of the other side)'));
                if (p.overwrites) {
                    overwrite = el('input', {type: 'checkbox'});
                    overwrite.onchange = () => okBtn.disabled = !overwrite.checked;
                    parts.push(el('label', {className: 'check bad'}, overwrite,
                        ` Overwrite or delete ${p.overwrites} file(s) with uncommitted changes here`));
                } else {
                    overwrite = null;
                }
                if (p.changes.length) parts.push(changeList(p));
                body.replaceChildren(...parts);
                okBtn.disabled = !total || !!(overwrite && !overwrite.checked);
                return !okBtn.disabled;
            };
            return show();
        },
        run: async () => {
            const r = await SyncTakeFiles(s.id, false, deletes.checked);
            toast(`Took the agent's files: ${counts(r)}`);
        },
    });
}

// sendAllDialog sends in full (SyncSendAll): the session directory with
// the files .gitignore ignores, or (restore) a saved copy, picked from a list.
function sendAllDialog(s, restore) {
    let sure = null, pick = null;
    const from = () => restore ? pick?.value ?? '' : '';
    return fullDialog(s, {
        title: restore ? 'Restore saved copy to the agent' : 'Send all to the agent', ok: restore ? 'Restore' : 'Send all',
        preview: async (body, okBtn) => {
            const head = [];
            if (restore) {
                const info = (await SyncInfo(s.id)).saved;
                if (!info.exists) throw new Error('There is no saved copy of this session yet (Full ▾ → Save agent copy).');
                pick = el('select', {}, ...info.copies.map(c => el('option', {value: c.stamp,
                    textContent: `${savedWhen(c.when)} — ${c.files} files${c.from ? `, from ${c.from}` : ''}`})));
                head.push(el('label', {className: 'restore-pick'}, 'Saved copy ', pick),
                    el('p', {textContent: `It goes to ${s.data.host}:${s.data.remote_path}.`}));
            }
            const show = async () => {
                const p = await SyncSendAll(s.id, from(), true);
                const total = p.new + p.changed + p.deleted;
                const parts = [...head];
                parts.push(el('p', {textContent: !p.agent.exists ? `New agent copy: ${p.new} file(s).` :
                    total ? `On the agent host: ${counts(p)}.` : 'The agent copy is already identical.'}));
                parts.push(el('p', {className: 'hint', textContent: (restore ? 'Everything in that copy is sent, with .git and ignored files. ' :
                    'Everything here is sent, also the files .gitignore ignores (build output, .env…). ') +
                    'The agent copy becomes identical: what only it has is deleted there, ignored files too.'}));
                const risks = [];
                if (p.agent.unfetched) risks.push(`${p.agent.unfetched} branch(es) with commits you have not fetched`);
                if (p.agent.dirty) risks.push(`uncommitted changes in ${p.agent.dirty} file(s)`);
                sure = null;
                if (risks.length) {
                    sure = el('input', {type: 'checkbox'});
                    sure.onchange = () => okBtn.disabled = !sure.checked;
                    parts.push(el('label', {className: 'check bad'}, sure, ` Overwrite the agent copy's ${risks.join(' and ')}`));
                }
                if (p.changes.length) parts.push(changeList(p));
                body.replaceChildren(...parts);
                okBtn.disabled = !(total > 0 || !p.agent.exists) || !!sure;
                return !okBtn.disabled;
            };
            if (pick) pick.onchange = () => show().catch(err => body.replaceChildren(el('p', {className: 'bad', textContent: err?.message ?? String(err)})));
            return show();
        },
        run: async () => {
            const p = await SyncSendAll(s.id, from(), false);
            toast(`${restore ? 'Restored' : 'Sent all'} to ${s.data.host}: ${counts(p)}`);
            const v = s.tab('remote').view;
            if (v?.exited) v.restart();
        },
    });
}

// AGENT_STATES describes an agent branch next to the host's (syncer.AgentBranch).
const AGENT_STATES = {
    new: b => `new on the agent${b.ahead > 0 ? `, ${b.ahead} new commit(s)` : ''}`,
    ahead: b => `the agent has ${b.ahead} more commit(s)`,
    same: () => 'up to date',
    behind: b => `you have ${b.behind} more commit(s); not changed`,
    diverged: b => `both have commits (${b.ahead} / ${b.behind}): merge or rebase in the Local tab`,
    unsafe: () => 'the name has characters a shell would act on: not taken over, check it on the agent host',
};

// shq quotes s for a POSIX shell (suggested commands are pasted there).
const shq = s => /^[A-Za-z0-9._/+@-]+$/.test(s) ? s : `'${s.replaceAll("'", `'\\''`)}'`;

// syncGetDialog fetches the agent copy's branches, lists each next to the
// host's and takes the ticked ones over (SyncTake).
async function syncGetDialog(s) {
    const dlg = $('#dlg-sync');
    if (dlg.open) return;
    const body = dlg.querySelector('.body');
    const okBtn = dlg.querySelector('button[value=ok]');
    dlg.querySelector('h2').textContent = `Get commits: ${s.data.name}`;
    okBtn.hidden = true;
    body.replaceChildren(el('p', {textContent: `Fetching from ${s.data.host}:${s.data.remote_path} …`}));
    let boxes = [];
    const done = runDialog(dlg, async () => {
        const names = boxes.filter(b => b.checked).map(b => b.value);
        if (!names.length) throw new Error('Nothing is ticked.');
        const r = await SyncTake(s.id, names);
        // Nothing done: the dialog stays open with the reason.
        if (r.failed && !r.done?.length) throw new Error(r.failed);
        if (r.done?.length) toast(r.done.join('; '));
        if (r.failed) toast(`Not taken over: ${r.failed}`, true);
    });
    let f;
    try {
        f = await SyncGet(s.id);
    } catch (err) {
        body.replaceChildren(el('p', {className: 'bad', textContent: err?.message ?? String(err)}));
        return done;
    }
    const parts = [el('p', {className: 'hint', textContent:
        `Fetched ${f.branches?.length ?? 0} branch(es) as ${f.branches?.[0]?.replace(/\/[^/]*$/, '') ?? 'agent-…'}/… ` +
        '(commits only: hooks and config of the agent copy are never copied here).'})];
    // Every agent branch: new ones and ones you can fast-forward are ticked;
    // under each, the commits it brings and the files they change (as in
    // the Send preview).
    const sign = {new: '+', changed: '~', deleted: '−'};
    const rows = (f.agent ?? []).flatMap(b => {
        const takes = b.state === 'new' || b.state === 'ahead';
        const box = el('input', {type: 'checkbox', value: b.name, checked: takes, disabled: !takes});
        if (takes) boxes.push(box);
        const where = [b.current ? 'checked out here' : '', b.name === f.agent_branch ? 'the agent is on it' : ''].filter(Boolean).join(', ');
        const row = el('label', {className: 'check agent-branch'}, box,
            el('span', {className: 'name', textContent: b.name}),
            el('span', {textContent: ` — ${AGENT_STATES[b.state]?.(b) ?? b.state}${where ? ` (${where})` : ''}`}));
        if (!b.commits?.length && !b.changes?.length) return [row];
        const lines = [...(b.commits ?? []).map(c => `${c.hash} ${c.subject}`), '',
            ...(b.changes ?? []).map(c => `${sign[c.op] ?? '~'} ${c.path}`)];
        return [row, el('pre', {className: 'changes branch-changes', textContent: lines.join('\n') + (b.more ? '\n…' : '')})];
    });
    if (rows.length) parts.push(el('p', {textContent: 'Agent branches:'}), el('div', {className: 'agent-branches'}, ...rows));
    else parts.push(el('p', {textContent: 'The agent copy has no branches.'}));
    if (f.more_branches) parts.push(el('p', {className: 'hint', textContent:
        `Only the first ${f.agent.length} branches are compared; the others are fetched as ${f.branches[0].replace(/\/[^/]*$/, '')}/… too.`}));
    if (boxes.length) {
        parts.push(el('p', {className: 'hint', textContent:
            'Ticked branches are created here or fast-forwarded; you stay on the branch you are on.'}));
        okBtn.textContent = 'Take over ticked branches';
        okBtn.hidden = false;
        okBtn.focus();
    } else if (rows.length) {
        parts.push(el('p', {textContent: 'Nothing to take over.'}));
    }
    const diverged = (f.agent ?? []).filter(b => b.state === 'diverged');
    if (diverged.length) {
        parts.push(el('p', {textContent: 'For a branch where both sides have commits, for example:'}),
            el('pre', {className: 'changes', textContent: diverged.map(b => `git checkout ${shq(b.name)} && git merge ${shq(b.agent_ref)}`).join('\n')}));
    }
    if (f.agent_dirty) parts.push(el('p', {className: 'bad', textContent:
        `${f.agent_dirty} file(s) on the agent host have uncommitted changes; they are not included. ` +
        'Commit them there first if you want them.'}));
    body.replaceChildren(...parts);
    const ok = await done;
    if (ok) s.tab('files')?.view?.refresh();
    return ok;
}

export {fullItems, getFromAgent, saveState, savedWhen, showQuitSaving, syncSendDialog};
