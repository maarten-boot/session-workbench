// The Settings window and its pages (Sidebar, Q&A, Cost, About) and the cost history window.

import {isMac} from './terminal';
import {ACTIONS} from './keys';
import {CommandList} from './commands';
import {commandLabel, missingCommands} from './cmdmenu';
import {$, el, store, toast, toastButton} from './ui';
import {loadChanges, newVersion} from './changes';
import {idleOptions} from './idle';
import {DOTS, dotWarnings, expand, minText, paint} from './sidebarcolors';
import {barChart, daily, localDay, monthly, trend, trendTitle, weekly} from './costhistory';
import {COST_COLUMNS, costRows, dollars, nextCostSort, sortCostRows, usageText} from './cost';
import {
    SaveUI, Version, RecordInfo, SpellLanguages, QAModels, QAFindClaude, CostSummary, CostHistory, ResetCost,
    ExampleCommands, ContainerEngineInfo,
} from '../wailsjs/go/main/App';
import logoUrl from './assets/logo.png'; // a copy of docs/logo.png (logo_test.go)
import {confirmDialog, moveWindow, runDialog} from './dialogs';
import {app, keyHint} from './main';

const ACTION_LABELS = {
    next_session: 'Next session', prev_session: 'Previous session', new_session: 'New session',
    quick_switcher: 'Quick switcher', settings: 'Settings', find: 'Find (terminal, notes)',
    toggle_sidebar: 'Narrow / wide sidebar', app_notes: 'Notes for all sessions',
};

// aboutPage fills Settings → About (the footer's What's new button): the
// version and what changed per release (SPEC §4.6), drawn with textContent.
function aboutPage(dlg) {
    const page = dlg.querySelector('.settings-page[data-page="about"]');
    page.querySelector('.about-logo').src = logoUrl;
    Version().then(v => page.querySelector('.about-version').textContent = `${app.appName ?? 'Session Workbench'} ${v}`);
    loadChanges().then(sections => {
        const box = page.querySelector('.changes');
        if (!sections) {
            box.replaceChildren(el('p', {textContent: 'This build has no list of changes (built without the git history).'}));
            return;
        }
        box.replaceChildren(...sections.flatMap(s => [
            el('h3', {textContent: s.title}),
            s.items.length ? el('ul', {}, ...s.items.map(t => el('li', {textContent: t})))
                : el('p', {textContent: 'No changes listed.'}),
        ]));
    });
}

// whatsNew: the first start of a release other than the one seen last
// points at Settings → About once (SPEC §4.6). Builds between releases
// and development builds never do.
async function whatsNew() {
    const v = await Version();
    const seen = store.get('seenVersion');
    if (!newVersion(v, seen)) return;
    store.set('seenVersion', v);
    if (await loadChanges()) toastButton(`Session Workbench ${v}`, "What's new", () => settingsDialog('about'));
}

async function settingsDialog(page) {
    const dlg = $('#dlg-settings');
    if (dlg.open) return;
    const f = dlg.querySelector('form').elements;
    const ui = app.state.ui;
    // Pages behind a tab bar; the last one used opens again.
    const pages = [...dlg.querySelectorAll('.settings-page')];
    const tabs = [...dlg.querySelectorAll('.settings-tabs button')];
    const showPage = name => {
        if (!pages.some(p => p.dataset.page === name)) name = 'appearance';
        pages.forEach(p => p.hidden = p.dataset.page !== name);
        tabs.forEach(t => {
            t.classList.toggle('active', t.dataset.page === name);
            t.ariaSelected = String(t.dataset.page === name);
        });
        if (name !== 'about') store.set('settingsPage', name); // About opens from its button only
    };
    tabs.forEach(t => t.onclick = () => showPage(t.dataset.page));
    // The tabs are a vertical tab list: Up/Down (Home/End) open the
    // previous/next (first/last) page and keep the focus on its tab.
    dlg.querySelector('.settings-tabs').onkeydown = e => {
        const i = tabs.indexOf(document.activeElement);
        const to = {ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: tabs.length - 1}[e.key];
        if (i < 0 || to === undefined) return;
        e.preventDefault();
        const t = tabs[(to + tabs.length) % tabs.length];
        showPage(t.dataset.page);
        t.focus();
    };
    dlg.querySelector('.whats-new').onclick = () => showPage('about');
    showPage(page ?? store.get('settingsPage', 'appearance'));
    costPage(dlg, f, ui);
    qaSettings(dlg, f, ui);
    aboutPage(dlg);
    f.container_engine.value = ui.container_engine ?? '';
    const found = dlg.querySelector('.container-found');
    const lookEngine = () => ContainerEngineInfo(f.container_engine.value)
        .then(v => found.textContent = `Found: ${v}`)
        .catch(err => found.textContent = err?.message ?? String(err));
    f.container_engine.onchange = lookEngine;
    lookEngine();
    const commands = new CommandList(dlg.querySelector('[data-list=commands]'), ui.commands ?? [], {run: true, group: true, where: true,
        groups: () => app.state.sessions.flatMap(d => (d.commands ?? []).map(c => c.group)),
        extra: list => {
            const b = el('button', {type: 'button', textContent: 'Add example commands…',
                title: 'The commands the app comes with that you don\'t have yet (same group and name)'});
            b.onclick = () => addExampleCommands(list);
            return b;
        }});
    const starts = new CommandList(dlg.querySelector('[data-list=start_commands]'), ui.start_commands ?? [],
        {emptyCommand: true, placeholder: {name: 'Name (start mode)'}});
    for (const k of ['theme', 'color_mode', 'min_contrast', 'scrollback', 'font_family', 'font_size', 'connect_on_start', 'description_delay']) f[k].value = ui[k] ?? '';
    f.max_active_sessions.value = ui.max_active_sessions || ''; // empty: no limit
    f.auto_reconnect.checked = !!ui.auto_reconnect;
    f.activity_badges.checked = !!ui.activity_badges;
    f.copy_on_select.checked = !!ui.copy_on_select;
    f.claude_backup.checked = ui.claude_backup !== false;
    f.notifications.checked = ui.notifications !== false;
    f.ctrl_copy_paste.checked = ui.ctrl_copy_paste !== false;
    f.private_history.checked = ui.private_history !== false;
    f.show_cost.checked = ui.show_cost !== false;
    f.cost_per_session.checked = !!ui.cost_per_session;
    fillIdleChoices(f.idle_stop, ui.idle_stop ?? '', 'never');
    f.ctrl_copy_paste.closest('label').hidden = isMac; // Cmd+C/V there
    f.private_history.closest('label').title = navigator.platform.startsWith('Win')
        ? 'On Windows only the Remote tab: PowerShell and cmd keep their own history' : '';
    const every = f.claude_backup_every;
    if (![...every.options].some(o => o.value === ui.claude_backup_every)) {
        every.append(el('option', {value: ui.claude_backup_every, textContent: ui.claude_backup_every}));
    }
    every.value = ui.claude_backup_every;
    f.record_remote.checked = !!ui.record_remote;
    f.save_agent_copies.checked = ui.save_agent_copies !== false;
    f.save_agent_copies_at_quit.checked = ui.save_agent_copies_at_quit !== false;
    const saveEvery = f.save_agent_copies_every;
    if (![...saveEvery.options].some(o => o.value === ui.save_agent_copies_every)) {
        saveEvery.append(el('option', {value: ui.save_agent_copies_every, textContent: ui.save_agent_copies_every}));
    }
    saveEvery.value = ui.save_agent_copies_every;
    f.saved_copies_hours.value = ui.saved_copies_hours ?? 24;
    f.saved_copies_days.value = ui.saved_copies_days ?? 14;
    const recEvery = f.record_every;
    if (![...recEvery.options].some(o => o.value === ui.record_every)) {
        recEvery.append(el('option', {value: ui.record_every, textContent: ui.record_every}));
    }
    recEvery.value = ui.record_every;
    // A hand-edited interval not in the list is added, so Save keeps it.
    for (const k of ['repo_check_every', 'web_runs_every', 'web_runs_active_every', 'cost_every', 'notify_every']) {
        if (ui[k] && ![...f[k].options].some(o => o.value === ui[k])) f[k].append(el('option', {value: ui[k], textContent: ui[k]}));
        f[k].value = ui[k] ?? '';
    }
    f.message_seconds.value = ui.message_seconds ?? 4;
    const sidebarColors = sidebarSettings(dlg, ui);
    f.record_dir.value = ui.record_dir ?? '';
    f.spell_check.checked = ui.spell_check !== false;
    const langs = await SpellLanguages().catch(() => ['en_US']);
    const lang = ui.spell_language || 'en_US';
    f.spell_language.replaceChildren(...[...new Set([...langs, lang])].map(l =>
        el('option', {value: l, textContent: l === 'en_US' ? 'en_US (English, built in)' : langs.includes(l) ? l : `${l} (not found)`})));
    f.spell_language.value = lang;
    f.spell_words.value = (ui.spell_words ?? []).join('\n');
    dlg.querySelector('.spell-hint').textContent = `More languages: Hunspell dictionaries (xx.aff and xx.dic) in ` +
        `${app.state.config_path.replace(/[^/\\]*$/, '')}dictionaries` +
        (navigator.platform.startsWith('Linux') ? ', or installed ones (hunspell-* packages)' : '') + '.';
    RecordInfo().then(r => dlg.querySelector('.record-default').textContent =
        `Default: ${r.default_dir || '(no data folder)'}. Files: <folder>/<host>/<session path>/YYYYMMDD-HHMM.log`).catch(() => {});
    // Tabs: order with ↑/↓, shown or not with the checkbox.
    const TAB_LABELS = {local: 'Local', files: 'Files', remote: 'Remote', notes: 'Notes', web: 'Web', qa: 'Q&A'};
    let order = [...(ui.tab_order ?? Object.keys(TAB_LABELS))];
    const hidden = new Set(ui.hidden_tabs ?? []);
    const tabList = dlg.querySelector('.tab-list');
    const renderTabs = () => tabList.replaceChildren(...order.map((k, i) => {
        const box = el('input', {type: 'checkbox', checked: !hidden.has(k), title: 'Show this tab'});
        box.onchange = () => box.checked ? hidden.delete(k) : hidden.add(k);
        const mv = (d, label) => {
            const b = el('button', {type: 'button', className: 'icon', textContent: label, disabled: !order[i + d]});
            b.onclick = () => {
                [order[i], order[i + d]] = [order[i + d], order[i]];
                renderTabs();
                tabList.querySelectorAll('.tab-row')[i + d]?.querySelector(`button[data-d="${d}"]`)?.focus();
            };
            b.dataset.d = d;
            return b;
        };
        return el('div', {className: 'tab-row'}, el('label', {className: 'check'}, box, ' ' + TAB_LABELS[k]),
            mv(-1, '↑'), mv(1, '↓'));
    }));
    renderTabs();
    dlg.querySelector('.tab-order .caption').textContent =
        `Tabs (order and which are shown; ${keyHint('tab_1') ? `${keyHint('tab_1')}… follow` : 'tab_1 … tab_9 follow'} this order)`;
    const rows = Object.keys(ACTIONS).filter(a => !a.startsWith('session_') && !/^tab_/.test(a)).map(a =>
        el('tr', {}, el('td', {textContent: ACTION_LABELS[a] ?? a}), el('td', {}, el('kbd', {textContent: keyHint(a) || '—'})),
            el('td', {className: 'action', textContent: a})));
    rows.push(el('tr', {}, el('td', {textContent: 'Tab 1…9 (by position)'}), el('td', {}, el('kbd', {textContent: keyHint('tab_1').replace(/1$/, '1…9')})),
        el('td', {className: 'action', textContent: 'tab_1 … tab_9; tab_local, tab_remote … per tab'})));
    rows.push(el('tr', {}, el('td', {textContent: 'Session 1…9'}), el('td', {}, el('kbd', {textContent: keyHint('session_1').replace(/1$/, '1…9')})),
        el('td', {className: 'action', textContent: 'session_1 … session_9'})));
    dlg.querySelector('.shortcuts table').replaceChildren(...rows);
    Version().then(v => dlg.querySelector('.about-text').textContent = `${app.appName ?? 'Session Workbench'} ${v}`);
    dlg.querySelector('.shortcuts .hint').textContent =
        `Change shortcuts in the [keys] section of ${app.state.config_path}, e.g. next_session = "Ctrl+Tab"; "none" disables one. Restart the app after editing.`;
    const ok = await runDialog(dlg, () => SaveUI({
        ...ui,
        theme: f.theme.value,
        color_mode: f.color_mode.value,
        min_contrast: Number(f.min_contrast.value),
        scrollback: Number(f.scrollback.value),
        font_family: f.font_family.value.trim(),
        font_size: Number(f.font_size.value),
        description_delay: f.description_delay.value === '' ? 1 : Number(f.description_delay.value), // empty: the default
        connect_on_start: f.connect_on_start.value,
        max_active_sessions: f.max_active_sessions.value === '' ? 0 : Number(f.max_active_sessions.value),
        idle_stop: f.idle_stop.value,
        show_cost: f.show_cost.checked,
        cost_per_session: f.cost_per_session.checked,
        cost_daily_limit: f.cost_daily_limit.value === '' ? 0 : Number(f.cost_daily_limit.value),
        usage_5h_limit: f.usage_5h_limit.value === '' ? 0 : Number(f.usage_5h_limit.value),
        usage_7d_limit: f.usage_7d_limit.value === '' ? 0 : Number(f.usage_7d_limit.value),
        auto_reconnect: f.auto_reconnect.checked,
        activity_badges: f.activity_badges.checked,
        copy_on_select: f.copy_on_select.checked,
        claude_backup: f.claude_backup.checked,
        notifications: f.notifications.checked,
        ctrl_copy_paste: f.ctrl_copy_paste.checked,
        private_history: f.private_history.checked,
        claude_backup_every: f.claude_backup_every.value,
        record_remote: f.record_remote.checked,
        save_agent_copies: f.save_agent_copies.checked,
        save_agent_copies_every: f.save_agent_copies_every.value,
        save_agent_copies_at_quit: f.save_agent_copies_at_quit.checked,
        saved_copies_hours: Number(f.saved_copies_hours.value),
        saved_copies_days: Number(f.saved_copies_days.value),
        record_every: f.record_every.value,
        record_dir: f.record_dir.value.trim(),
        repo_check_every: f.repo_check_every.value,
        web_runs_every: f.web_runs_every.value,
        web_runs_active_every: f.web_runs_active_every.value,
        cost_every: f.cost_every.value,
        notify_every: f.notify_every.value,
        message_seconds: f.message_seconds.value === '' ? 4 : Number(f.message_seconds.value), // empty: the default
        ...sidebarColors(),
        spell_check: f.spell_check.checked,
        spell_language: f.spell_language.value,
        spell_words: f.spell_words.value.split('\n'),
        qa_engine: f.qa_engine.value,
        qa_model: f.qa_model.value.trim(),
        qa_claude_model: f.qa_claude_model.value,
        qa_claude: f.qa_claude.value.trim(),
        container_engine: f.container_engine.value,
        commands: commands.value,
        start_commands: starts.value,
        tab_order: order,
        hidden_tabs: order.filter(k => hidden.has(k)),
    }), pages.find(p => !p.hidden)?.querySelector('input, select'), // the open page's first field
    () => moveWindow(dlg).pin());
    if (ok) await app.reload();
}

// sidebarSettings fills the Sidebar page of Settings (colors, SPEC §4.6)
// and returns a function giving its values for SaveUI.
function sidebarSettings(dlg, ui) {
    const min = minText(ui);
    const field = (label, value, onChange) => {
        const text = el('input', {value: value ?? '', placeholder: 'theme', autocomplete: 'off', spellcheck: false, size: 9,
            'aria-label': `${label} (#rrggbb, empty: the theme's)`});
        const pick = el('input', {type: 'color', title: `Pick the ${label.toLowerCase()} color`});
        const swatch = el('span', {className: 'swatch', textContent: 'Aa', title: 'The text on this color'});
        const clear = el('button', {type: 'button', className: 'icon', textContent: '×', title: "Back to the theme's"});
        const update = () => {
            const c = expand(text.value.trim());
            paint(swatch, c, min);
            swatch.style.visibility = c ? '' : 'hidden'; // keeps its place: the fields line up
            text.setCustomValidity(text.value.trim() && !c ? 'use #rrggbb' : '');
            if (c) pick.value = c;
            onChange?.();
        };
        pick.oninput = () => {
            text.value = pick.value;
            update();
        };
        text.oninput = update;
        clear.onclick = () => {
            text.value = '';
            update();
        };
        update();
        return {row: el('label', {className: 'color-row'}, el('span', {className: 'name', textContent: label}), text, pick, swatch, clear),
            value: () => text.value.trim()};
    };
    const warn = dlg.querySelector('.color-warn');
    const main = {};
    const check = () => {
        const bg = expand(main.sidebar_bg?.value()) ?? expand(getComputedStyle(document.documentElement).getPropertyValue('--panel').trim());
        const dots = Object.fromEntries(Object.keys(DOTS).map(k => [k, main[k]?.value()]));
        const low = dotWarnings(dots, bg).map(k => main[k].label);
        warn.textContent = low.length ? `⚠ Hard to see on the background (below 3:1): ${low.join(', ')}.` : '';
    };
    const names = {sidebar_bg: 'Background', sidebar_selected: 'Selected row', sidebar_selected_bar: 'Selected row bar',
        dot_idle: 'Dot: not connected yet', dot_connected: 'Dot: connected', dot_exited: 'Dot: not connected / disconnected',
        dot_error: 'Dot: error'};
    for (const [k, label] of Object.entries(names)) main[k] = {...field(label, ui[k], check), label};
    dlg.querySelector('[data-list=main]').replaceChildren(...Object.values(main).map(m => m.row));
    check();
    const list = (key, items, saved) => {
        const rows = items.map(n => ({name: n, ...field(n, saved?.[n])}));
        dlg.querySelector(`[data-list=${key}]`).replaceChildren(...(rows.length ? rows.map(r => r.row)
            : [el('span', {className: 'hint', textContent: 'None yet.'})]));
        return () => Object.fromEntries(rows.filter(r => r.value()).map(r => [r.name, r.value()]));
    };
    const hosts = list('hosts', app.state.hosts.map(h => h.name), ui.host_colors);
    const folders = list('folders', app.state.groups, ui.folder_colors);
    return () => ({
        ...Object.fromEntries(Object.entries(main).map(([k, m]) => [k, m.value()])),
        host_colors: hosts(),
        folder_colors: folders(),
    });
}

// qaSettings fills the Q&A page of Settings: who answers by default, the
// models, the Claude Code program (with where it is found).
function qaSettings(dlg, f, ui) {
    const option = (value, text) => el('option', {value, textContent: text});
    const cmds = (ui.qa_commands ?? []).map(c => c.name).filter(Boolean);
    f.qa_engine.replaceChildren(
        option('', 'automatic (see below)'),
        option('api', 'Claude API (needs an API key)'),
        option('claude', 'Claude Code (its own login, no API key)'),
        ...cmds.map(n => option(n, `${n} (own command)`)));
    if (ui.qa_engine && ![...f.qa_engine.options].some(o => o.value === ui.qa_engine)) {
        f.qa_engine.append(option(ui.qa_engine, `${ui.qa_engine} (unknown: automatic is used)`));
    }
    f.qa_engine.value = ui.qa_engine ?? '';
    f.qa_model.value = ui.qa_model ?? '';
    // The API's models as suggestions (none without an API key).
    const list = dlg.querySelector('#qa-api-models');
    list.replaceChildren();
    QAModels('api').then(ms => list.replaceChildren(...(ms ?? []).map(m => option(m.id, m.name)))).catch(() => {});
    f.qa_claude_model.replaceChildren(
        option('', "Claude Code's default"), option('fable', 'Fable (latest)'), option('opus', 'Opus (latest)'),
        option('sonnet', 'Sonnet (latest)'), option('haiku', 'Haiku (latest)'));
    if (ui.qa_claude_model && ![...f.qa_claude_model.options].some(o => o.value === ui.qa_claude_model)) {
        f.qa_claude_model.append(option(ui.qa_claude_model, ui.qa_claude_model));
    }
    f.qa_claude_model.value = ui.qa_claude_model ?? '';
    f.qa_claude.value = ui.qa_claude ?? '';
    const found = dlg.querySelector('.qa-claude-found');
    const look = () => QAFindClaude(f.qa_claude.value)
        .then(p => found.textContent = `Claude Code found: ${p}`)
        .catch(err => found.textContent = err?.message ?? String(err));
    f.qa_claude.oninput = look;
    look();
    dlg.querySelector('.qa-hint').textContent = 'Automatic: the Claude API when ANTHROPIC_API_KEY is set, else Claude Code ' +
        'when it is installed. A session keeps the engine and model chosen in its Q&A tab; these are ' +
        'the defaults for sessions that chose none. Own commands are [[ui.qa_commands]] entries in ' +
        `${app.state.config_path}` + (cmds.length ? ` (now: ${cmds.join(', ')}).` : ' (none yet).');
}

// costPage fills Settings → Cost (SPEC F18): the settings, the warning
// limits (empty = none), the subscription usage and a table of each
// session's cost with their sum and the top bar's figures.
function costPage(dlg, f, ui) {
    const page = dlg.querySelector('.settings-page[data-page="cost"]');
    // Each session's cost per day, for the Last 12 weeks column and the
    // history window (SPEC F18a); asked for when the page is filled.
    let history = {};
    f.cost_daily_limit.value = ui.cost_daily_limit || '';
    f.usage_5h_limit.value = ui.usage_5h_limit || '';
    f.usage_7d_limit.value = ui.usage_7d_limit || '';
    const fill = () => {
        const s = app.cost;
        const now = Date.now() / 1000;
        page.querySelector('.usage-text').textContent = usageText(s?.usage, now);
        const {rows, sum} = costRows(app.state.sessions, s);
        const sort = store.get('costSort', {});
        const td = (text, className = '') => el('td', {textContent: text, className});
        const row = (cells, className = '') => el('tr', {className}, ...cells);
        // The headings sort (SPEC F18): a click sorts by that column, again
        // turns it round; ▲/▼ and aria-sort say how, not only a colour.
        page.querySelector('.cost-table thead').replaceChildren(row([...COST_COLUMNS.map(c => {
            const on = sort.key === c.key;
            const th = el('th', {className: c.num ? 'num' : ''},
                el('button', {
                    type: 'button',
                    className: 'cost-sort',
                    textContent: c.label + (on ? (sort.desc ? ' ▼' : ' ▲') : ''),
                    title: `Sort by ${c.label.toLowerCase()}` + (on ? `, now ${sort.desc ? 'down' : 'up'}: click to turn round` : ''),
                    onclick: () => {
                        store.set('costSort', nextCostSort(sort, c.key));
                        fill();
                        page.querySelector(`.cost-table thead th:nth-child(${COST_COLUMNS.indexOf(c) + 1}) button`)?.focus();
                    },
                }));
            th.setAttribute('aria-sort', on ? (sort.desc ? 'descending' : 'ascending') : 'none');
            return th;
        }), el('th', {textContent: 'Last 12 weeks', title: 'The cost per week and its trend; click for the history'})]));
        const today = localDay();
        // The last 12 weeks as small bars and the trend in words, a button
        // that opens the session's history.
        const weeks = r => {
            const days = history[r.id] ?? {};
            const t = trend(days, today);
            const b = el('button', {type: 'button', className: 'cost-spark', title: `${trendTitle(t)}. Click for ${r.name}'s cost history`},
                barChart(weekly(days, today, 12), {width: 72, height: 14, name: `${r.name}, last 12 weeks`}),
                el('span', {className: `trend ${t.kind}`, textContent: t.text}));
            b.onclick = () => costHistoryDialog(r, days, b);
            return el('td', {}, b);
        };
        // Started: the first day with a reply counted, the start of the
        // session's cost (SPEC F18); — when there is none yet.
        const started = first => first ? td(first, 'day') :
            el('td', {textContent: '—', className: 'day', title: 'No reply of claude counted for this session yet'});
        page.querySelector('.cost-table tbody').replaceChildren(...sortCostRows(rows, sort).map(r =>
            row([td(r.name), td(r.host), started(r.first), td(dollars(r.today), 'num'), td(dollars(r.total), 'num'), weeks(r)])));
        const earliest = rows.map(r => r.first).filter(Boolean).sort()[0] ?? '';
        page.querySelector('.cost-table tfoot').replaceChildren(
            row([td('Sum'), td(''), td(earliest, 'day'), td(dollars(sum.today), 'num'), td(dollars(sum.total), 'num'), td('')], 'sum'),
            row([td('Top bar'), td(s?.since ? 'total since' : ''), td(s?.since ?? '', 'day'), td(dollars(s?.today), 'num'), td(dollars(s?.total), 'num'), td('')], 'top'));
    };
    fill();
    CostHistory().then(h => {
        history = h ?? {};
        fill();
    }).catch(() => {});
    page.querySelector('button[name=reset_cost]').onclick = () => confirmDialog({
        title: 'Reset the total cost',
        text: 'The top bar\'s total counts again from now. Today\'s cost and each session\'s stay as they are.',
        ok: 'Reset',
        action: async () => {
            await ResetCost();
            app.cost = await CostSummary().catch(() => app.cost);
            fill();
        },
    });
}

// costHistoryDialog shows a session's cost by day (30), week (26) and month
// (all), like an RRD, with its trend (SPEC F18a). It moves and resizes. It
// opens over Settings: closing it gives the focus back to opener.
function costHistoryDialog(r, days, opener) {
    const dlg = $('#dlg-costhistory');
    const today = localDay();
    const t = trend(days, today);
    dlg.querySelector('h2').textContent = `Cost history: ${r.name}`;
    dlg.querySelector('.trend-text').textContent = `Trend: ${t.text}. ${trendTitle(t)}. Total ${dollars(r.total)}` +
        (r.first ? `, since ${r.first}.` : '.');
    const chart = (title, bars) => el('figure', {className: 'cost-history-chart'},
        el('figcaption', {textContent: title}),
        barChart(bars, {width: 560, height: 110, labels: true, name: `${r.name}, ${title}`}));
    dlg.querySelector('.charts').replaceChildren(
        chart('Last 30 days', daily(days, today, 30)),
        chart('Last 26 weeks', weekly(days, today, 26)),
        chart('Months', monthly(days, today)));
    dlg.addEventListener('close', () => opener?.focus(), {once: true});
    dlg.showModal();
    moveWindow(dlg).pin();
    dlg.querySelector('button[value=cancel]').focus();
}

// addExampleCommands offers the example commands the list lacks (same
// group and name); they are added to the rows, saved with Settings' Save.
async function addExampleCommands(list) {
    let missing;
    try {
        missing = missingCommands(list.value, await ExampleCommands());
    } catch (err) {
        return toast(err?.message ?? String(err), true);
    }
    if (!missing.length) return toast('You have all the example commands.');
    await confirmDialog({
        title: 'Add example commands',
        text: `These ${missing.length} commands are added below; Save keeps them. Yours stay as they are.\n\n` +
            missing.map(c => `${commandLabel(c)}:  ${c.command}`).join('\n'),
        ok: `Add ${missing.length}`, safe: true,
        action: () => list.add(missing),
    });
}

// fillIdleChoices fills an idle time select (SPEC F17; see idle.js).
function fillIdleChoices(sel, value, first) {
    sel.replaceChildren(...idleOptions(value, first, first !== 'never').map(o => el('option', {value: o.value, textContent: o.text})));
    sel.value = value;
}

export {fillIdleChoices, settingsDialog, whatsNew};
