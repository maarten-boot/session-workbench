// The Dockerfile and Services windows of a container session.

import {$, el, movable, textMenu, toast} from './ui';
import {EventsOff, EventsOn} from '../wailsjs/runtime/runtime';
import {TOOLCHAINS, addToolchain} from './dockerfile';
import {SERVICES, addService, hasService} from './services';
import {
    ContainerDockerfile, SaveContainerDockerfile, ContainerRebuild, ContainerStopBuild, ContainerCompose,
    SaveContainerCompose, ContainerComposeApply,
} from '../wailsjs/go/main/App';
import {confirmDialog, runDialog} from './dialogs';

// dockerfileDialog edits a container session's Dockerfile: the add-on
// buttons, Save, and Save and rebuild with the build's output. The window
// can be moved (by its heading) and resized (its corner); the text and the
// output have the right-click Cut/Copy/Paste menu.
let dockerfileWindow;
async function dockerfileDialog(s) {
    const dlg = $('#dlg-dockerfile');
    if (dlg.open) return;
    if (!dockerfileWindow) {
        dockerfileWindow = movable(dlg);
        for (const field of [dlg.querySelector('.dockerfile-text'), dlg.querySelector('.build-output')]) {
            field.addEventListener('contextmenu', e => {
                e.preventDefault();
                e.stopPropagation();
                textMenu(e.clientX, e.clientY, field);
            });
        }
    }
    let file;
    try {
        file = await ContainerDockerfile(s.id);
    } catch (err) {
        return confirmDialog({title: 'Dockerfile', text: err?.message ?? String(err), ok: null});
    }
    const f = dlg.querySelector('form').elements;
    const out = dlg.querySelector('.build-output');
    const status = dlg.querySelector('.build-status');
    dlg.querySelector('h2').textContent = `Dockerfile of “${s.data.name}”`;
    f.text.value = file.text;
    f.where.value = file.in_repo ? 'repo' : 'app';
    const where = () => dlg.querySelector('.where-hint').textContent = f.where.value === 'repo'
        ? `Saved in the repository: ${s.data.local_path}/.session-workbench/Dockerfile (versioned with the project).`
        : file.in_repo
            ? 'Saved in the app\'s data folder — but the repository\'s .session-workbench/Dockerfile is used while it exists.'
            : `Saved in the app's data folder (${file.path}).`;
    f.where.onchange = where;
    where();
    status.textContent = `Container sw-${s.id}: ${file.state === 'none' ? 'not made yet' : file.state}.`;
    out.textContent = '';
    out.hidden = true;
    dlg.querySelector('.toolchains').replaceChildren(...Object.entries(TOOLCHAINS).map(([name, lines]) => {
        const b = el('button', {type: 'button', textContent: '+ ' + name, title: lines});
        b.onclick = () => {
            f.text.value = addToolchain(f.text.value, lines, name);
            f.text.focus();
        };
        return b;
    }));
    const save = () => SaveContainerDockerfile(s.id, f.text.value, f.where.value === 'repo');
    let building = false;
    const rebuild = dlg.querySelector('button[name=rebuild]');
    rebuild.onclick = async () => {
        if (building) return ContainerStopBuild(s.id);
        if (file.state === 'running' && !await confirmDialog({
            title: 'Rebuild and replace the container?',
            text: `Builds the image again, then replaces the running container sw-${s.id}: its tmux session and what ` +
                'runs there (claude) end. Your files and the Claude Code login stay.',
            ok: 'Rebuild',
        })) return;
        try {
            await save();
        } catch (err) {
            return status.textContent = err?.message ?? String(err);
        }
        building = true;
        rebuild.textContent = 'Stop build';
        out.hidden = false;
        out.textContent = '';
        status.textContent = 'Building…';
        EventsOn(`container:build:${s.id}`, chunk => {
            out.textContent += chunk.replaceAll('\r\n', '\n');
            out.scrollTop = out.scrollHeight;
        });
        try {
            await ContainerRebuild(s.id);
            status.textContent = 'Built. The Remote tab starts the new container when it connects.';
            file.state = 'none';
            s.disconnect();
        } catch (err) {
            const msg = err?.message ?? String(err);
            const line = /line (\d+)/i.exec(msg);
            status.textContent = `The build failed: ${msg}` + (line ? ` (Dockerfile line ${line[1]})` : '');
        } finally {
            EventsOff(`container:build:${s.id}`);
            building = false;
            rebuild.textContent = 'Save and rebuild';
        }
    };
    await runDialog(dlg, () => save().then(p => toast(`Saved ${p}`)), f.text, () => dockerfileWindow.pin());
    if (building) ContainerStopBuild(s.id);
}

// servicesDialog edits a container session's compose file (SPEC C7): the
// services next to its dev container. The add-on buttons, Save (compose
// checks the file first), and Save and restart services with compose's
// output. Moves and resizes like the Dockerfile window.
let servicesWindow;
async function servicesDialog(s) {
    const dlg = $('#dlg-services');
    if (dlg.open) return;
    if (!servicesWindow) {
        servicesWindow = movable(dlg);
        for (const field of [dlg.querySelector('.dockerfile-text'), dlg.querySelector('.build-output')]) {
            field.addEventListener('contextmenu', e => {
                e.preventDefault();
                e.stopPropagation();
                textMenu(e.clientX, e.clientY, field);
            });
        }
    }
    let file;
    try {
        file = await ContainerCompose(s.id);
    } catch (err) {
        return confirmDialog({title: 'Services', text: err?.message ?? String(err), ok: null});
    }
    const f = dlg.querySelector('form').elements;
    const out = dlg.querySelector('.build-output');
    const status = dlg.querySelector('.build-status');
    const errBox = dlg.querySelector('.error');
    dlg.querySelector('h2').textContent = `Services of “${s.data.name}”`;
    f.text.value = file.text;
    f.where.value = file.in_repo ? 'repo' : 'app';
    const repoPath = `${s.data.local_path}/.session-workbench/compose.yaml`;
    const where = () => dlg.querySelector('.where-hint').textContent = f.where.value === 'repo'
        ? `Saved in the repository: ${repoPath} (versioned with the project; its relative paths and a .env file there count from that folder).`
        : file.exists && file.in_repo
            ? 'Saved in the app\'s data folder — but the repository\'s .session-workbench/compose.yaml is used while it exists.'
            : 'Saved in the app\'s data folder (only for you).';
    f.where.onchange = where;
    where();
    const describe = () => {
        const svc = file.services?.length ? ` Service containers: ${file.services.join(', ')}.` : '';
        status.textContent = file.problem ? `Compose cannot run: ${file.problem}`
            : (file.exists ? `Container sw-${s.id}: ${file.state === 'none' ? 'not made yet' : file.state}.${svc}`
                : 'No services yet: the container runs on its own. Saving makes it a Compose project with the dev container as service "dev".') +
            ` (${file.compose})`;
    };
    describe();
    out.textContent = '';
    out.hidden = true;
    errBox.textContent = '';
    dlg.querySelector('.toolchains').replaceChildren(...Object.entries(SERVICES).map(([label, svc]) => {
        const b = el('button', {type: 'button', textContent: '+ ' + label, title: svc.lines});
        b.onclick = () => {
            const name = svc.lines.split(':')[0];
            if (hasService(f.text.value, name)) return toast(`There is a service “${name}” already`);
            f.text.value = addService(f.text.value, label);
            f.text.focus();
        };
        return b;
    }));
    const save = async () => {
        errBox.textContent = '';
        const p = await SaveContainerCompose(s.id, f.text.value, f.where.value === 'repo');
        file.exists = true;
        file.in_repo = f.where.value === 'repo';
        return p;
    };
    let applying = false;
    const apply = dlg.querySelector('button[name=apply]');
    apply.onclick = async () => {
        if (applying) return ContainerStopBuild(s.id);
        try {
            await save();
        } catch (err) {
            return errBox.textContent = err?.message ?? String(err);
        }
        if (file.state !== 'running') {
            return status.textContent = 'Saved. The services start with the container when the Remote tab connects.';
        }
        if (!await confirmDialog({
            title: 'Restart the services?',
            text: 'Services that changed are made again and removed ones stop. When you changed the "dev" part, the dev ' +
                `container sw-${s.id} is made again too: its tmux session and what runs there (claude) end.`,
            ok: 'Restart services',
        })) return status.textContent = 'Saved; the running services are unchanged until the container starts again.';
        applying = true;
        apply.textContent = 'Stop';
        out.hidden = false;
        out.textContent = '';
        status.textContent = 'Starting the services…';
        EventsOn(`container:compose:${s.id}`, chunk => {
            out.textContent += chunk.replaceAll('\r\n', '\n');
            out.scrollTop = out.scrollHeight;
        });
        try {
            await ContainerComposeApply(s.id);
            const now = await ContainerCompose(s.id).catch(() => null);
            if (now) Object.assign(file, {state: now.state, services: now.services});
            describe();
            status.textContent = 'Services restarted. ' + status.textContent;
        } catch (err) {
            status.textContent = `Starting the services failed: ${err?.message ?? String(err)}`;
        } finally {
            EventsOff(`container:compose:${s.id}`);
            applying = false;
            apply.textContent = 'Save and restart services';
        }
    };
    await runDialog(dlg, () => save().then(p => toast(`Saved ${p}`)), f.text, () => servicesWindow.pin());
    if (applying) ContainerStopBuild(s.id);
}

export {dockerfileDialog, servicesDialog};
