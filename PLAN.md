# Session Workbench — Implementation Plan

See SPEC.md for requirements. Each milestone ends in something runnable.
All milestones are done; v0.6.0 was the first release (SPEC v1.0) and v1.0.0 (2026-10-31)
the first release version. Notes in *italics* record where the
implementation differs from the original plan.

## M0 — Skeleton (½ day) ✅
- `wails init` with vanilla JS template; Go module; Makefile (`dev`, `build`, `test`, …).
- Verify build on Linux; note Windows/macOS build prerequisites in README.

## M1 — One local terminal (1 day) ✅
- `internal/pty`: start process in PTY, read loop → batched events, Write, Resize, Close.
  *Named `internal/terminal`.*
- Frontend: single xterm.js + fit addon wired to backend.
- Done when: bash/zsh runs fully (vim, htop, colors, resize) on Linux.

## M2 — Remote terminal via ssh + tmux (1 day) ✅
- `internal/pathmap`: local→remote mapping + tests (incl. Windows paths).
- Remote command builder with quoting + tests; forced `ForwardAgent=no`/`ForwardX11=no`.
- Done when: tab runs `claude` in tmux on the agent host; closing/reopening the app re-attaches.

## M3 — Sessions + config (1–2 days) ✅
- `internal/config`: TOML load/save (atomic), defaults, per-OS location.
- `internal/session`: CRUD, ordering, start modes, lazy terminal creation.
- Frontend: sidebar, per-session tab bar (Remote/Local/Files), new-session dialog (dir picker
  under workspace roots, start mode).
- Done when: 5+ sessions persist across restarts and switching is instant.

## M4 — Files tab (1 day) ✅
- `internal/fsbrowse`: lazy ListDir (sorted, dirs first, hidden filter).
- `internal/opener`: xdg-open / open / start; refuse executables. *Windows uses ShellExecute.*
- Frontend tree, context menu (open, reveal, copy local/remote path, refresh).

## M5 — Keyboard + polish (1 day) ✅
- Keybinding layer (configurable, per-OS defaults), quick switcher.
- Bell/activity badges; disconnect overlay + reconnect; kill remote session.
- Theme/font settings: light theme (black on white) + dark; `color_mode` full (with
  minimum-contrast correction) / mono (no colors), global + per-session, live switch (SPEC T3).
  App chrome (sidebar, dialogs) follows the theme too.

## M6 — Cross-platform (1–2 days) ✅
- Windows: ConPTY, pwsh default, path mapping, `start`. macOS: Cmd bindings, `open`.
- CI build matrix (GitHub Actions) producing Linux/Windows/macOS artifacts (kept 14 days since v1.1.24).
- *Also: release on `v*` tags, version stamping, macOS app/Edit menu. Windows and macOS are
  tested and built in CI; the apps have not yet been tried interactively on those systems.*

## After SPEC v1.0 (app v0.6.0 to v1.0.0)
- Session folders (SPEC F5), keyboard-driven context menus.
- Git status in the Files tab (SPEC B5).
- Terminal find bar, Unicode 11 widths, copy on select (SPEC T1/T2, found missing in the
  docs/code cross-check).
- Repository check (SPEC B6); live share over ssh and working copies (docs/CONNECTIVITY.md
  modes B and C).
- Tab order Local, Files, Remote, Notes; Notes tab (SPEC N1); new sessions follow Settings.
- Web tab (SPEC W1); configurable tab order and hidden tabs; stronger current-session highlight.
- Linux `.deb`/`.rpm` packages (nfpm) with desktop entry and an own app icon; verified by
  installing in clean Ubuntu 24.04 and Fedora 44 containers.
- Keystrokes kept in order (one terminal write in flight); GUI tests check their results.
- claude from an interactive login shell (R2); app-wide font size; current tab marked like the
  current session; narrow sidebar (F6); black text everywhere (T3).
- `claude --continue` falls back to a new conversation; restart offer on a start-mode change.
- Claude backups (F7); one instance per config (F8); tab shortcuts in tooltips.
- Resizable sidebar; hosts and sessions checked when the config loads; more risky git keys;
  working copies and backups without rsync (Windows, F9); desktop notifications when claude
  waits (F4); signed commits and tags (ssh key).
- Notes and prompts for all sessions (N2); Ctrl+C/Ctrl+V and a right-click menu in terminals (T2).
- Docs/code cross-check (v0.8.11): shell-quoted fix commands in the repository check, Files tab
  refuses symlinks leading out of the session directory, failed live shares retried, backups
  paused without local rsync (until the built-in transfer of v0.8.18), `PgDn`/`PgUp` in `[keys]`.
- Docs/code cross-check (v0.8.22): live share crash on a retried mount fixed, no symlinks
  through linked parents (live share, built-in transfer), built-in Send for subdirectory
  sessions, injection-safe missing-directory message, repository check hardened (FIFO hooks,
  unreadable config, `config.worktree`, aliases with options, `git -C / config --file` fixes),
  opener checks link targets, config ranges, safer paste (bracketed paste only), key conflict
  rule, docs brought in line.
- Files tab: modification date column and sorting by name or date; window size and position
  remembered across restarts (SIGTERM closes the window the normal way).
- Notes as page trees (like Zim) per session and for the app, Markdown with formatting shown
  in a CodeMirror editor, B I U S toolbar and keys; prompts from the Prompts page.
- Remote tab recordings (F10): global and per session, readable text, hidden passwords,
  files per time segment.
- Docs/code cross-check (v0.8.30): recording, notes and window fixes; menus above the notes
  page; docs in line.
- v0.8.32: the live share no longer crashes on appending writes (git reflogs and lock files
  through sshfs: new branches arrived only after this); Get lists every agent branch and takes
  ticked ones over (F11); the session menu shows the file mode.
- Docs/code cross-check (v0.8.34): live share file modes and write offsets, unsafe agent branch
  names, docs in line.
- v0.8.35: command menu in the Local and Remote tabs (T5: right-click section and Commands ▾; global
  list plus the session's own, run or only type), editable start commands for the Remote tab
  (R2), Settings in pages behind a tab bar.
- Docs/code cross-check (v0.8.36): start command fallback outside the command's shell line,
  removed start modes, Settings save with a hidden bad value.
- v0.8.37: private shell history per session for the Local and Remote tabs (L4).
- Docs/code cross-check (v0.8.38): closing a tab hangs up the shell first (SIGHUP), so bash
  saves its history; tmux session environment for new windows; owner-only history folders on
  the agent host; docs in line.
- v0.8.39: lists and check lists in the notes (buttons, keys, Enter continues, clickable check
  boxes), spelling in the notes (in-app checker with corrections in the right-click menu, English
  built in, Hunspell dictionaries for other languages, own words; Settings → Notes), and a
  *Prompts ▾* menu in the Local and Remote tabs with the session's own prompts and those for
  all sessions (N1a, N1b, T6).
- Docs/code cross-check (v0.8.40): notes editors leave the spelling registry when a session is
  deleted, Enter in a code block is a plain new line, a missing dictionary says spelling is off;
  examples for lists, session prompts and a dictionary folder.
- v0.8.40: full transfers for working copies (F12): save the whole agent copy here, take all
  its files, send all (ignored files too), restore the saved copy to a (new) agent host; Get
  takes the files for a session directory without git.
- Docs/code cross-check (v0.8.41): Take all files counts uncommitted changes relative to the
  session directory (also in a repository's subdirectory) and asks before deleting such files
  too; the saved copy's file count is kept with it (Get no longer walks it); a key the notes
  editor acts on (Ctrl+Shift+8/9) is not also an app key; a worked example of restoring to a
  new agent host; saved copies are kept when a session is deleted.
- v0.8.42: prompts in the terminal's right-click menu, after the commands (T6); "Remove from
  dictionary" on an added word in the notes (N1b); deleting a session can delete its saved
  agent copy too (F1, F12); agent copies saved automatically every hour and at quit, with a
  progress overlay and Quit now (F12, `internal/autosave`); quitting waits for the notes to be
  saved also when one signal arrives twice (Wails' and the app's handler); dated saved copies
  (`internal/savedcopy`: every copy of the last 24 hours and one per day for 14 days, unchanged
  files hard-linked with rsync), Restore picks one.
- Docs/code cross-check (v0.8.43): a working-copy session never sent has nothing to save (no
  failure at quit, no error in the bar); ssh gets ConnectTimeout=20, so an agent host that is
  off fails a save (or reconnect) in 20 s instead of ~2 minutes; the quit overlay counts
  skipped sessions; no doubled "ssh:" in errors; GUI test of a failed save at quit; docs: the
  config values reset to defaults, the ssh options, what happens when a save fails.
- v0.8.44: a right-click on the empty space of the session list: the + menu (new session,
  folder, host) and Notes / Prompts for all sessions (F1, N2; the Prompts page made if missing).
- Docs/code cross-check (v0.8.44): the list menu also on the space between hosts and folders
  (and an empty folder's line), not only below the list; the notes docs name it as a way in.
- v0.8.45: a session description (New session / Edit dialog, `description` in config.toml),
  shown with name and path in a balloon on the session in the list after `description_delay`
  seconds (Settings → Appearance, default 1); it replaces the plain tooltip (F1).
- Docs/code cross-check (v0.8.45): an empty delay field saves the default (not 0); the balloon
  also goes when the list is scrolled with its scrollbar; a hand-edited description over 2000
  characters is reported; the Settings page summaries name the delay.
- v0.8.46: the quick switcher can be resized (the size is kept), finds sessions by text in
  their description and shows its first line; *Quick switcher…* in the session list's menu.
- Docs/code cross-check (v0.8.46): the as-typed description match moved into `rank`
  (frontend/src/fuzzy.js) with a unit test; the GUI test list in the README names the session
  list's menu, descriptions and switcher resizing.
- v0.9.0 (0.8.47 and 0.8.48 were not tagged): TODO marks (N1c): a line with the word TODO in
  a session's notes puts a red ▲ on the session in the list, its Notes tab and the page in the
  tree (`notes.Todos`, `NotesTodos`).
- v0.9.0: command groups (T5): `group` on a command puts it in a submenu of the command menus
  (menus can have submenus: hover, →, ← / Esc); the notes' + offers a subpage of the open page.
- Docs/code cross-check (v0.9.0): no code changes; the README names → / ← for submenus in the
  menu keys and the command groups in the GUI test list.
- v0.9.1: nested folders (F5): a folder path ("Work/Client A") in `groups` and `group`; the
  sidebar is a tree; *New subfolder…* and *Move folder to…* in the folder menu; rename, move
  and delete take the subfolders along (a deleted folder's sessions go one folder up).
- Docs/code cross-check (v0.9.1): the session dialog's folder list shows full paths (the closed
  list showed an indented name without its parent); the README names a / in a folder name and
  the folder path problems the config check reports.
- v0.9.2: github.com/labstack/echo/v4 4.15.3 → 4.16.1 (Dependabot, critical; only in Wails'
  dev server, not in release builds), with the golang.org/x modules it needs; Go 1.26+.
- 2026-11-20 (no version of its own; not in the release binary): github.com/labstack/echo/v4
  4.16.1 → 4.16.5, the newest v4, only in Wails' dev server. The user: "do the echo/v4 update".
  v4.16.3 fixes the v4 exposure of Dependabot #6 (GHSA-99jh-6h7p-pp36) and #7
  (GHSA-246p-cpwv-v3jq: X-Real-IP / X-Forwarded-For trusted by default), 4.16.4 an open
  redirect (GHSA-3f6j-cw5h-qw9c), 4.16.5 X-Forwarded-Proto dropped by the proxy
  (GHSA-h6x5-phvw-c55c). The two advisories still give only v5 versions (5.1.0, 5.4.0) as fixed,
  so Dependabot may keep the alerts open until GitHub updates them (or they are dismissed).
  No other module moved; built also with the dev tag; Go tests pass.
- v0.9.3: the window title ends with the active session's name: `(2) Session Workbench — alpha`.
- v0.9.4: Q&A tab (Q1) after Web: questions to Claude through the Claude API (Go SDK,
  streamed; model `qa_model`, default claude-opus-5-5; cached conversation, server-side
  fallbacks), one saved conversation per session, every question and answer logged in the
  session's log folder, SVG answers drawn as images. Credentials from ANTHROPIC_API_KEY or
  `ant auth login` only. Tested against a fake Claude API (internal/qa tests,
  scripts/fake-claude-api.py, gui-smoke-qa.sh).
- v0.9.5: Q&A without an API key: the engine is chosen in the tab's bar — Claude API, Claude
  Code (`claude -p` with its own login, no tools, its session resumed) or own commands
  (`[[ui.qa_commands]]`); the model list next to it (the API's live list, Claude Code's
  aliases, a command's `models`), both kept per session (`qa_engine`, `qa_claude`). Right-click
  menus with copy/paste in the turns and the question box. Tested with a fake claude and
  command (the test binary itself), the fake API's model list, gui-smoke-qa.sh; one real
  Claude Code round trip (haiku, session resumed).
- v0.9.6: Q&A answers shown as Markdown (headings, bold/italic/struck, code, lists, task
  lists, quotes, tables, links opened in the browser; DOM built with textContent only);
  copying (⧉, Ctrl+C, the right-click menu) gives the Markdown, also of a partial selection.
  Tests: qaparse.test.mjs (parser, copy back with a fake DOM), gui-smoke-qa.sh (rendering,
  partial and full copies). The Edit dialog shows the session id (read-only) and what it names.
- v0.9.7: Settings → Q&A: the defaults — who answers (`qa_engine`), the Claude API model
  (`qa_model`, the API's models suggested), the Claude Code model (new `qa_claude_model`) and
  program (`qa_claude`, with where it is found). Tested in gui-smoke-qa.sh.
- v1.2.5 (2026-12-10): windows resize at every side and corner (SPEC §4.7). The user: "currently
  the settings pane is only resizable from the bottom right corner, can we make it resizable also
  from all sides and all corners ?" For every window that moves (Settings, host, VM share,
  repository check, cost history, Dockerfile, Services): the browser's corner grip replaced by
  ui.js resizable and resize.js (edgeAt, resized): 6 px from an edge, also just outside it
  (a modal dialog gets the backdrop's events; inside, a scroll bar would take them: the host
  dialog could not be grabbed at its right edge), 12 px from a corner; the cursor via data-resize
  (also on ::backdrop); sizes converted between the outer box and the content box (first try made
  the window 42 px too wide); a grip drawn in the corner. The quick switcher keeps its own corner.
  Tests: resize.test.mjs, gui-smoke-dialogs measures the edges after each drag.
- v1.2.5 (2026-12-10): cost history per session (SPEC F18a). The user: "could we add a cost graph
  per project (possibly rrd like) so we can see historically when each project was used and if
  the trend is cost rising/falling/steady ?"; chosen: per session, both a column in the Cost table
  and a window, 4 vs 4 weeks with ±15% steady, v1.2.5. The ledger already keeps tokens per day
  per transcript: `Ledger.History` prices them per session and day (`App.CostHistory`, asked for
  when the Cost page opens, not with every minute's update). frontend/src/costhistory.js: days,
  ISO weeks, months, the trend, SVG bar charts. Cost table: *Last 12 weeks* (bars and the trend in
  words, a button); *Cost history* window: 30 days, 26 weeks, all months; movable and resizable,
  over Settings, the focus back on the button. gui-smoke-cost follows the moved headings and buttons.
- v1.2.4 (2026-11-29): find and replace in the notes (SPEC N1e). The user: "can we add
  find/replace (case sensitive/insensitive) (partioal word/whole word) (regex yes/no) to the
  Notes tab ?" CodeMirror's search panel (`@codemirror/search` 6.7.2, MIT; 6.7.3 was four days
  old) above the page: Ctrl+F (Cmd+F) in the editor or the app's Find key; its switches renamed
  Case sensitive, Whole word, Regex; styled like the app (inputs, buttons, black text), matches
  black on yellow/orange in both themes. Also on the notes for all sessions. THIRD-PARTY-NOTICES
  lists the package. gui-smoke-notesfind.
- v1.2.3 (2026-11-25): the repository check's Details… moves and resizes (SPEC §4.7, B6). The
  user: "the hooks warning popup window where we review the hooks should be resizable and
  movable." It moves by its heading and resizes at its corner like Settings and the host dialogs
  (moveWindow; place and size kept while the app runs). Its list of hooks and settings is no
  longer a 340 px box with its own scroll bar: it shows whole, the window scrolls when it does
  not fit, and a wider window unwraps the long commands. (A flex layout that would let only the
  list grow made WebKit size the window as if the list were empty.) gui-smoke-repocheck drags it.
- 2026-11-25 (no version of its own; only the tests): every GUI test stops the app with
  smoke-lib's `stop_app` (it waits up to 10 s for the app's children, e.g. an ssh cost read that
  would otherwise write ~/.local/state/<profile> again after the cleanup). The user: "switch the
  remaining GUI tests to stop_app". 61 stops in 51 scripts and tutorial-shots.sh; left as they
  were: gui-smoke-autosave (tests quitting while saving), gui-smoke-window (tests SIGTERM) and
  the MEASURE debug exits.
- v1.2.2 (2026-11-25): the notices cannot miss a dependency (SPEC §7.6). The user: "drop the
  output folding for now what is the second open item ?", then "yep build the notices check,
  output folding can be removed". TestThirdPartyNotices also checks that every production
  package of package-lock.json is listed; CI (Linux job) runs scripts/notices.sh and fails when
  THIRD-PARTY-NOTICES.txt changes, which catches a Go module that is missing (go.mod also names
  modules the program is not built from, so the test cannot use it). Output folding removed from
  Next. A dependency update (e.g. a Dependabot pull request) now fails CI until `make notices`
  is run and committed with it.
- v1.2.1 (2026-11-24): sidebar colors (SPEC §4.6 Sidebar). The user: "we should probably allow
  users to configure the sidebar colors"; chosen: background, selected row, status dot colors,
  per folder / host, in v1.2.1. Settings page Sidebar (after Checks): a field per color (#rrggbb,
  a picker, "Aa" showing the text on it, × back to the theme's), lists of hosts and folders.
  `[ui] sidebar_bg`, `sidebar_selected`, `sidebar_selected_bar`, `dot_idle`, `dot_connected`,
  `dot_exited`, `dot_error`, `host_colors`, `folder_colors` (config.SidebarColors; folder and
  host colors follow renames and go with deletes). Text black unless it misses 4.5:1 (or the
  Appearance minimum); dots below 3:1 against the background are named. frontend/src/sidebarcolors.js.
  Tests: TestSidebarColors, TestSidebarColorsFollow, sidebarcolors.test.mjs, gui-smoke-sidebarcolors.
- v1.2.1 (2026-11-24): Disconnect remembered (SPEC R3, F1). The user: "if we press disconnect on
  a session , that is currently not rememebered right ?", then "yes remember disconnect in v1.2.1
  (and show its color button after a restart)" (confirmed: the sidebar status dot).
  `disconnected` in the session's config (session.SetDisconnected, App.SetSessionDisconnected);
  after a restart its Local and Remote tabs wait for Enter ("Disconnected."), the dot is orange
  ("exited"), the sidebar line says "· disconnected"; connecting again or activating clears it.
  The dot now has a tooltip saying its state in words (it was color only).
  Tests: TestDisconnected, gui-smoke-disconnect.
- v1.2.1 (2026-11-24): intervals in Settings (SPEC §4.6). The user: "add the check interval time
  on web to the settings menue, any other internal constants we currently have make sense in
  settings ?"; offered the repository check, message time, notification gap and cost update; all
  four chosen. New page Checks (before Keys): `repo_check_every` (2m; 30s to 1h),
  `web_runs_every` (2m; 30s to 1h), `web_runs_active_every` (15s; 5s to 10m), `cost_every` (1m;
  15s to 1h). Appearance: `message_seconds` (4; 2 to 60; errors twice, with a button at least
  15 s). Terminals: `notify_every` (1m; 0s to 1h). config.Intervals validates them (bad
  hand-edits fall back to the default); frontend/src/intervals.js reads them; the repository
  check and the cost loop take a new value from Save (the cost loop is woken). The idle check
  stays at one minute. Tests: TestIntervals, intervals.test.mjs, gui-smoke-checks.
- v1.2.1 (2026-11-21): MIT and BSD licence notices (SPEC §7.6). The user: "add the MIT and
  BSD notices in v1.2.1". THIRD-PARTY-NOTICES.txt now covers everything the program is built from:
  part 4 every Go module (59, on Linux, Windows or macOS) with the licences its files name,
  part 5 Go itself (the same BSD text as golang.org/x, so named), part 6 the frontend's
  JavaScript packages (29: the lock file's production tree; a source-map build showed 26 of them in
  the bundle), part 7 the spelling dictionary (SCOWL). 64 → 115 → 208 KB.
  scripts/notices.sh now writes the file with Python (licence names from the texts; it stops when
  a module has no licence file or node_modules differs from the lock file).
  TestThirdPartyNotices checks each listed Go module against go.mod and each JavaScript package
  against package-lock.json. packaging/copyright: a section for the rest.
- v1.2.0 (2026-11-20): Apache licence notices (SPEC §7.6). The user: "on the next release go
  to v1.2.0", then "add the Apache licence notices in v1.2.0".
  scripts/notices.sh adds part 4 to THIRD-PARTY-NOTICES.txt: the Go modules the program is built
  from on Linux, Windows or macOS (`go list -deps` per system, the Wails tags) whose licence is the
  Apache License 2.0 or that have a NOTICE file, D2's own left to its notices: anthropic-sdk-go
  (also its LICENSE-MIT), purego (Windows and macOS), go-logr/logr and stdr, ordered-map,
  go-reflector, OpenTelemetry (otel, metric, trace, auto/sdk), go.yaml.in/yaml/v4 (with NOTICE).
  Their licence and NOTICE files unchanged; a text already given (apart from spacing) is named, not
  repeated. The file grows from 64 to 115 KB. packaging/copyright has an Apache-2.0 section.
  TestThirdPartyNotices checks each listed module against go.mod's version.
- v1.1.32 (2026-11-20): D2 from its new home, `github.com/d2lang/d2` v0.9.0 (was
  `oss.terrastruct.com/d2` v0.7.2, the last release under that name; util-go likewise), and the
  build on Go 1.27 (go.mod `go 1.27.0`, CI `GO_VERSION: '1.27.x'`), which v0.9.0 needs.
  The user: "explain the D2 move to github.com/d2lang/d2", then "yes start B as v1.1.32".
  Only the import paths changed; D2's API calls stayed the same.
  D2 now lays out with Go ports of dagre and ELK instead of their JavaScript run in goja,
  so the Linux binary (make build) shrinks from 52.2 to 47.9 MB.
  Drawings look as before (system fonts, black text); TestSVG now also checks that dark text is white.
  Cross-check: scripts/deps.sh asks for Go 1.27; README says an older Go fetches 1.27 itself.
  Licence notices (the user: "add the licence notices in v1.1.32"): D2 (MPL-2.0) was named only
  in README, ELK (EPL-2.0; JavaScript before, Go now) nowhere.
  THIRD-PARTY-NOTICES.txt (scripts/notices.sh, `make notices`) holds D2's licence with where its
  source is, util-go's licence and D2's own notices file (dagro, elk-go, rough-go, mathjax-go,
  go-text/typesetting, x/image, ...), unchanged; in the tar.gz and the zips beside the program,
  in the .deb and .rpm; packaging/copyright names it.
  TestThirdPartyNotices checks that it is for the D2 versions in go.mod.
  Other Go modules with Apache-2.0 licences (anthropic-sdk-go, OpenTelemetry, go-logr,
  go.yaml.in/yaml/v4 with a NOTICE) are not in it yet.
- v1.1.31 (2026-11-19): Settings with its pages as tabs on the left (SPEC §4.6). The user:
  "what about having the settings popup use a left sided notebook tab design ?" (confirmed),
  "yes left tabs in v1.1.31". A column of page names beside the pages, the open one bold and
  joined to its page; an invisible bold copy of each name keeps the column as wide as the
  longest bold name, so the pages do not move; the dialog 840 px wide (was 640), so the pages
  are a little wider than before. Nine GUI tests clicked the old tab row or page positions and
  were moved (about, commands, examples, cost, dialogs, idle, record, qa, activelimit), two more
  only took screenshots of the wrong page (settings, spell); the tutorial's three Settings
  screenshots retaken. gui-smoke-about also accepts a build with changes on a tag (vX-dirty).
- v1.1.30 (2026-11-19): a limit on active sessions that warns (SPEC F19). The user (noted for
  the future): "add a configurable limit on the amount of active sessions with a warning when
  exceeded, allow the addition but warn", then "use the Active list, warn with a dialog and the
  top bar". `max_active_sessions` (Settings → Terminals; 0: none, at most 1000); New session,
  Activate session and Import session… ask first when they would go over it (Add / Activate /
  Import anyway), and the top bar shows "⚠ 3 active (limit 2)" while over (a click opens
  Settings → Terminals). Checked in the frontend from the session list (activelimit.js), as the
  Active list counts. Tests: TestActiveLimit, activelimit.test.mjs, gui-smoke-activelimit.sh.
- v1.1.29 (2026-11-19): the day each session's cost started, in the Cost table (SPEC F18). The
  user: "can we add the start date of a session to the cost view ?", and of the two meanings
  (the day added in the workbench, not stored; or its first claude conversation) chose the
  second: "option 2 as that is the cost base". It comes from the cost ledger (the earliest day
  with tokens in the session's transcripts, also a shrunk one's kept counts), so sessions from
  before have it too; nothing new is read on the hosts. Column Started between Host and Today,
  — without one (last in either sort order); the Sum row shows the earliest, the Top bar row
  its reset time there. Tests: TestFirstDay, cost.test.mjs, gui-smoke-cost.sh (Started sorted
  both ways, the session without one last; Save and Reset moved 16 px by the longer hint).
- v1.1.28 (2026-11-19): the logo as the app icon (SPEC §4.6 App icon). The user: "add the logo
  as the app icon". The rounded square was cut from the logo's original (the user's
  tmp/image_9a8d16db.jpg, 1408x768, not in git; the square is about 355 px), made transparent outside its rounded corners, scaled to 960 px on a 1024 px canvas
  and reduced to 128 colours (alpha kept: 321 KB instead of 825 KB, it is embedded in the
  binary). `make icons` makes the Windows .ico and the Linux packages' icons from it. Tests:
  TestAppIcon (sizes, transparent corners, the logo's blue in each; fails on the old icons).
  Found on the way: the Linux window never had an icon. The binary embedded the 1024 px PNG,
  which GTK leaves out (too large for one X request); it now embeds packaging/icons/256.png.
  gui-smoke-icon.sh checks _NET_WM_ICON under xfwm4 (GDK sets it only when a window manager
  supports it): it fails on the earlier binary and passes now.
  A sharper icon would need a larger or vector original.
- v1.1.27 (2026-11-19): the logo on Settings → About (SPEC §4.6 About). The user: "add the
  logo to settings about". The frontend build cannot load docs/logo.png (outside its folder), so
  frontend/src/assets/logo.png is a copy; TestLogoCopy keeps them the same. The name and
  version stay black text beside it (the logo's green name is below 4.5:1). Tests:
  TestLogoCopy, gui-smoke-about (the logo's blue at its place).
- v1.1.26 (2026-11-18): Settings, Add/Edit host and VM share setup… move by their heading and
  resize by their corner (SPEC §4.7). The user: "what happened with the settings popup resize
  and move ?"; it had never been asked for (only the Dockerfile window, v1.1.2), then "yes add
  it to settings, host and vm share dialogs". They use ui.js movable() as the Dockerfile and
  Services windows do, and keep place and size while the app runs. VM share setup… is drawn
  before it opens, else it is fixed while still small and grows off the screen. Tests:
  gui-smoke-dialogs; the GUI tests that click in these dialogs run again.
- v1.1.25 (2026-11-18): checking a shared file system from the host dialog (SPEC F2c). The
  user: "do we already support sharing data to local kvm hosts via virtio ?"; only as a shared
  file system set up by hand (docs/TUTORIAL.md), then "add the mount check for remote_prefix
  and the settings helper". Add/Edit host gets *Check share* (internal/sharecheck: a /bin/sh
  script over ssh says whether the remote prefix exists, which mount holds it, whether it is
  writable, and compares its entries with the local prefix) and *VM share setup…* (the
  virt-manager steps, libvirt XML, mount commands and fstab line for virtiofs or virtio-9p,
  each with Copy). Hosts are set up in the host dialog, not in Settings, so the helper is
  there. Found on this machine's own autofs NFS mount: findmnt lists the autofs trigger
  first, so the script takes its last line. Tests: sharecheck (Go), vmshare.test.mjs,
  gui-smoke-sharecheck.
- v1.1.24 (2026-11-17): what changed per release (SPEC §4.6 About). The user: "dow we show a
  changes since last release in the settings or somewhere ?"; there was nothing in the app and
  the GitHub release notes held only the Full Changelog link; "do both". scripts/changes.sh
  lists the commit subjects per tag; the build carries them (frontend/public/changes.txt) for
  Settings → About, opened from *What's new* in the footer (a tenth tab would wrap the tab bar
  and move every page); a release build offers it once after an update. CI's release notes
  list the commits since the previous tag before GitHub's link. .gitattributes keeps *.sh LF
  (the Windows runner runs the script). Tests: TestChangesScript, changes.test.mjs,
  gui-smoke-about.
- v1.1.23 (2026-11-17): Copy image on a D2 drawing or SVG picture (SPEC N1d). The user: "could
  we add a copy image to clipboard of the D2 rendered image ?". Wails copies text only, so
  `golang.design/x/clipboard` v0.11.0 (no cgo; X11/Wayland, Windows, macOS) writes the PNG the
  frontend draws on a canvas at twice the size. The app grows 0.2 MB. Tests: TestPNGImage,
  gui-smoke-d2 (Notes and Q&A copies read back by scripts/clipimage; text copy still works).
- v1.1.22 (2026-11-17): D2 diagrams in Notes and Q&A (SPEC N1d). The user: "could we embed
  D2 graphs in the Notes tab ?"; offered D2's Go library in the app (A) or a `d2` program
  (B), and Mermaid (drawn by GitHub); "A with D2, also in Q&A". D2 v0.8+ (`github.com/d2lang/d2`)
  needs Go 1.27 (corrected 2026-11-20: only v0.8.2 and later; v0.8.0 and v0.8.1 need Go 1.25),
  so `oss.terrastruct.com/d2` v0.7.2 (Go 1.26). The app grows 27.8 → 51.8 MB
  (ELK 3.7 MB of it). Embedded fonts draw no text in an SVG image: replaced by system fonts;
  text black (white when dark); imports read no files; D2's logger silenced. Tests:
  internal/diagram, qaparse.test.mjs, gui-smoke-d2.
- v1.1.22 (2026-11-17): copying in a terminal where claude uses the mouse (SPEC T2a). The
  user: "why does copy no longer work in the Remote window, no matter what i try i cannot get
  the data in the clipboard", then "when i do shift + drag and release either shift or mouse
  the selection disapears". Cause: claude asks for every mouse move (mode 1003); xterm.js sends
  a report for each and clears the selection on every report. Fixed: moves without a button
  stay in the app while there is a selection; OSC 52 writes reach the clipboard (reads never);
  Option+drag selects on macOS. Tests: osc52.test.mjs, gui-smoke-copy (fails without the fix).
- v1.1.22 (2026-11-16): the Cost table in Settings sorts by a column (SPEC F18). The user:
  "can we add sorting up/down to the cost fields: Session Host Today Total in Settings ?".
  The headings are buttons: a click sorts by that column (names A to Z, amounts largest first),
  again turns it round; ▲/▼ in the heading and aria-sort (not only a colour); equal ones by
  name; remembered (web view storage, `costSort`). Tests: cost.test.mjs (sortCostRows,
  nextCostSort), gui-smoke-cost (Total twice, the rows compared, kept after reopening).
- v1.1.21 (2026-11-16): automatic state tags, grouped in the filter (SPEC F5a). The user:
  "can we add a dynamic tag for Active, Inactive ?"; offered more (container, login, stopped,
  todo, warning) and a different look for automatic tags; "1: all. 2: italic is a good idea",
  then "possibly group them by static/dynamic or auto". The filter now has rows Your tags,
  Host and folder, State; the automatic ones in italics; it shows with two or more sessions
  (with the state tags there are always two tags). The sidebar is drawn again when a TODO or
  a repository warning comes or goes (stopped already did), so counts and lists follow.
  Tests: tags.test.mjs (state tags, counts with the app's state), gui-smoke-tags (new
  positions; active + go), tutorial (todo shows as a state tag).
- v1.1.20 (2026-11-16): tags and a tag filter for Active and Inactive (SPEC F5a). The user:
  "currently we can organize sessions by group, what about adding tags? it would allow
  grouping and sessions can automatically be part of multiple tag groups we could then later
  either remove groups completely or keep them but allow views both in active and inactive by
  tags (possibly by selecting multiple tags)". Answers: a session with several tags shows under
  each; the host and the folder are tags automatically; several selected tags narrow the list
  (all of them), with a switch to any of them; remembered; asked what a Tags heading versus a
  filter means, then "start with B, the filter". Groups stay (removing them later is an open
  question). My choices: Tags next to Folder in the session dialog (one row, so no field below
  moves); a tag is the folder's full path; tags compare ignoring case; the filter is left out
  with fewer than two tags; selected tags marked with ✓, bold and a heavier border (no colour);
  filtered headings count "shown/all", an empty one says "None with …". Tests: session
  TestTags and TestTagsProblem, tags.test.mjs, gui-smoke-tags (Edit… tidies the tags; all
  narrows, any widens, remembered after a restart, none), gui-smoke-lists (positions below
  the new heading), the tutorial (demo sessions tagged, a filter screenshot).
- v1.1.19 (2026-11-12): a tutorial, docs/TUTORIAL.md, with screenshots and a PDF export.
  The user: "start working on a Tutorial: download the app; prepare your shared data (when using
  nfs/cifs), how to prepare kvm virtio sharing, how docker sharing works; start the first time
  … settings …; how you create new hosts …; how you create a new session and your first claude
  start (… only support claude …, re-affirm your licence authentication); … the remote has no
  access to github writing …; gh installed on the remote but with a limited token …; Explain
  the Tabs … Web and the Notes (with the automatic alert on todo), … the global commands and
  prompts …; did i miss someting important ?". Added after asking: agent host requirements,
  live share and working copies, the review step and the repository check, Files and Q&A tabs,
  cost and idle stop, the session list, notifications, backups, switch host, export, keys,
  contrast, profiles, troubleshooting. The user: "yes add all, one file with screenshots,
  read-only token, … also a pdf export … as a final goal". Markdown: one sentence per line,
  long ones broken after , ; : with a 2-space indent (the user's preference). Screenshots by
  scripts/tutorial-shots.sh (`make tutorial-shots`): made-up host and sessions on localhost,
  the profile "tutorial", a fake gh, made-up cost data (removed afterwards), tmux's status line
  off (it showed the real host name), the dialogs with the default start commands. PDF by
  scripts/tutorial-pdf.sh (`make tutorial-pdf`): markdown-it-py (CommonMark, as on GitHub) and
  weasyprint in a venv, A4, one chapter per page, black on white. Fixed on the way (found in
  the first screenshot): the empty window's *Add host…* / *New session…* button was white text
  on light grey ("#empty button" outranked button.primary); tutorial-shots checks its color
  (fails without the fix). The user's own commands and prompts as the examples
  (docs/tutorial/examples/, used by the screenshots). Not yet: the PDF as a release asset (the
  user: "as we near a release").
  Also: the cost is counted while the top bar hides it. The user: "also add that the cost in
  the settings menu is always updated even if we dont show it anywhere else" — it was not:
  show_cost = false stopped the counting and the usage status line. Now show_cost only hides
  the figure; Settings → Cost, the balloons (cost_per_session on its own) and the warnings
  (with their notifications) stay current, and claude always gets the usage status line
  (CostNow, only used to count at once after turning it on, is gone). gui-smoke-cost: a reply
  after hiding is counted; its Save and Reset clicks moved with the Cost page's longer note.
  Also: example commands and prompts ship with the app (SPEC T7). The user: "we could even
  consider adding them to the default release (after we correct spelling and accuracy)", then
  "yes, first start only plus the button" and "apply all spelling fixes, keep both, keep
  architecture". internal/examples embeds commands.toml and prompts.md (the user's own, with
  the spelling fixes); a first start without a config file gets the commands (in memory, saved
  with the first change) and, without a Prompts page for all sessions, that page; an existing
  config or page is never added to. *Add example commands…* (Settings → Commands) and *Add
  example prompts…* (prompts list) ask with the list of missing names (group and name, or
  name, ignoring case) and add only those; confirmDialog got `safe` for a blue OK. Tests:
  examples (commands pass ValidateCommands, prompts unique), session TestExampleCommands
  FirstStartOnly, cmdmenu/prompts tests (missing entries, appending), gui-smoke-examples (first
  start; an existing config and page untouched at start; both buttons add only what is missing,
  the user's git-push and crosscheck prompt kept).
- v1.1.18 (2026-11-10): Settings → Cost, warnings and the subscription usage (SPEC F18), and
  Deactivate ends tmux by default (F15). The user: "what happend with the configurable alert
  for cost ? Additions: by default select switch off tmux on disconnect; add a extra Cost tab in
  the settings where you see the cost for each session + a total (spreadsheet like …); can we
  also add show the daily and weekly usage ? … possible option start a hidden short session …
  every 5 to 10 minutes". Asked: "switch off tmux" = Deactivate's tick ticked by default;
  warnings for dollars and usage %; the usage from Claude Code's status line data (documented
  fields `rate_limits.five_hour` / `seven_day`; no hidden session: that would use tokens).
  Checked first: the user's own status line here (a jq command) must keep showing, so the
  app's status line saves the data and runs the user's command with it (helper installed by
  the cost check; python3, else jq, reads ~/.claude/settings.json). My choices: the figure
  opens Settings → Cost (the reset moved there); show_cost and cost_per_session moved from
  Terminals to Cost; a Top bar row under the Sum (they differ for shared folders and after a
  reset); the usage age shown after 2 minutes; settings tabs 3 px narrower so nine fit on one
  line (also the open one in bold). Tests: idle TestStatusLine (data saved only with
  rate_limits, the user's command with the same data, nothing left behind), cost TestScript
  (helper installed, usage with its age; also with busybox), config TestPrices (limits),
  cost.test.mjs, gui-smoke-cost (own -profile so the real usage file is untouched: usage in
  the figure, Cost page, limits saved and ⚠ shown, reset from the page, turned off),
  gui-smoke-inactive (tick by default); idle, record, qa and spell follow the moved Settings
  positions (spell's Notes click had been landing on Containers).
- v1.1.17 (2026-11-10): deactivating the session on screen no longer shifts the window.
  (the user: "when i deactivate a session the message … is added in a box under the
  current session and the content … partly moved offscreen"): deactivating the session on
  screen redrew it before its terminals were dropped, so the notice went below the terminal and
  focusing its button scrolled the window; the tab now drops its terminal first and the focus
  does not scroll. gui-smoke-inactive checks that the window did not move. gui-smoke-listmenu
  follows the Groups heading (the empty folder's line).
  Also: the GUI tests write into /tmp/multi-session-ssh-dev (`make clean-smoke`), and
  gui-smoke-login no longer writes into /tmp itself. Every GUI test passed on this version.
- v1.1.16 (2026-11-10): sidebar headings Groups, Active and Inactive (SPEC F5; the user: "group
  all other groups the user creates ins a Groups tab and add a Active Tab and a Disabled Tab
  … without the group path, we can show the group path on mouse hover there"). Decided
  (questions): headings in the one list, not tabs that switch the view; "Inactive", the app's
  word (Deactivate session…, ⏸); by name; Active and Inactive start collapsed, empty headings
  hidden. My choices: without folders the hosts keep no heading (as before; the GUI tests'
  positions stay); the rows below have no numbers, the balloon adds host and folder; every
  row of a session is updated (dot, badges, marks). Tests: gui-smoke-lists.sh; all GUI tests
  run again (the Groups heading moves folders down one row: folders and subfolders follow).
  Also (the user: "add the name of the current session to the window title … remove the long
  string … before the cost"): the title starts with the session, `(2) alpha — Session
  Workbench` (the app already ended it with the session, but the user's desktop showed
  "Session Workbench — session workbench"); the bar's host:path · tmux text shows only a
  session's error (asked: errors kept). gui-smoke-badges expects the new title; dockerwin's
  positions updated (its window is 18 px shorter than when the test was written; it failed on
  v1.1.15 too).
- v1.1.15 (2026-11-10): what claude cost at API prices (SPEC F18; the user: "could we
  monitor the cost and show that at regular intervals", then: API dollars (a subscription now,
  an API key later), a total first and per session as an option, "today: xxx, total: yyy",
  a figure that keeps updating in the window; the total counts everything in the transcripts,
  with a reset; claude runs the app did not start count too). Checked first on this machine's
  transcripts: every reply line has model, time and usage (5 min / 1 h cache writes, speed);
  a reply has a line per content block (the last one counts); copies of a reply in two
  transcripts are rare (5 of 6,532), so they are not looked for. Tokens are kept, dollars
  computed when shown. My choices: the figure at the end of the top bar, a click resets (after
  a question), on by default, prices in config.toml, a host that fails waits 5 min, a
  transcript that shrank keeps its counts. Verified: the script's total for this repo's 35
  transcripts equals a separate Python count ($403.53, today $3.60; 0.6 s for the first full
  read); with busybox tools only and with mawk. Tests: cost (TestDollars, TestParseReply,
  TestScript), config TestPrices, cost.test.mjs, gui-smoke-cost.sh. Next perhaps: an alert
  above a limit set in the app (the user: "later perhaps"; built in v1.1.18).
- v1.1.14 (2026-11-09): *Stop claude now* and idle stop in containers (SPEC F17; the user:
  "start Stop claude now, ask the questions; also add the idle stop for containers").
  Decided (questions): hooks in every claude session (the idle time only decides the
  automatic stop); a busy claude is stopped after a question; *Resume claude* in the menu and
  the next open bring it back; in a container only claude stops. My choices: a first check at
  start finds claudes stopped earlier (a manual stop with no idle time keeps its mark); the
  session on screen is resumed automatically only by that first check, so one stopped by hand
  stays stopped; a forced stop also ends what claude ran; `/proc` when an image has no `ps`
  (ubuntu has none; the template now installs procps). Tests: idle TestProcsWithoutPS,
  container TestRealIdle (a real Podman container, fake claude via sed), gui-smoke-idle.sh
  (29 checks: Stop claude now on screen, Resume claude, the question for a busy claude);
  gui-smoke-startmode expects the hooks after each claude. Cross-check: SPEC F15 (the inactive
  menu) and the template's package list (procps) updated.
- v1.1.13 (2026-11-08): stopping an idle claude (SPEC F17; the user: "can we detect when the
  claude process on the remote is ready for next input but no input is coming for a
  configurable time (say 5 minuts) would it then make sense to halt the claude process and
  resume when the user switches back to the session ?"). Measured: 7 idle claudes here took
  320–400 MB each and ~1.5 % CPU: memory is the gain; pausing (SIGSTOP) keeps it, so claude
  is ended and resumed with `--resume`. Decided (questions): global setting with a
  per-session override, off by default, resumed when the session is opened, a 💤 mark in the
  list. Detection by Claude Code hooks passed with `--settings` (checked first with a real
  claude: $PPID is claude, $TMUX_PANE set, SessionStart carries the conversation, an idle
  claude stops redrawing after ~25 s, respawning the pane ends it with SessionEnd). Found
  while testing: the start command's interactive shell survives the respawn and runs its
  `|| claude` fallback outside the pane — the shells are frozen before and killed after; and
  a session that just left the screen was stopped at once — idle counts from leaving it.
  Tests: idle (TestSettings, TestWithHooks, TestResumeCommand, TestParseAndIdle, TestScripts;
  TestSSHIdle with a fake claude in real tmux via make test-ssh), config (TestIdleStop),
  session (TestUpdateIdleStop), frontend idle.test.mjs, gui-smoke-idle.sh; once by hand with a
  real claude (stop leaves nothing running, resume with --resume). Cross-check: an import keeps
  the session's own idle time (F13).
- v1.1.12 (2026-11-08): v1.1.11's Windows build failed on TestSetHost (it added a container
  host, which SaveHost refuses on Windows; the app was fine); the test adds it only off Windows.
  No release of v1.1.11; v1.1.12 is the first release with Switch host… and Requirements….
- v1.1.11 (2026-11-08): one project on several agent hosts (SPEC F16; the user: "i work on one host
  at work and on another at home, is the current backup restore sufficient for that?" — no).
  Decided (questions): one laptop with the app; one session, several hosts, *Switch host…*;
  the code by the file mode (shared folder and live share: nothing to copy; a working copy: Get
  from agent first, Send on the new host), no git by the app; Claude's conversations and memory
  merged with newer wins, nothing deleted; a requirements list per project
  (`.session-workbench/requirements`, commands with optional versions) checked on demand and
  before a switch. My choices: the switch ends the old host's tmux session (ticked by default),
  container hosts and plain logins take no part, the project's `~/.claude.json` entry is merged
  and the file replaced only if claude did not change it meanwhile. Also: an unexpected error in
  an action now shows as a message (it did nothing before). Tests: handover (TestEncode,
  TestChanges, TestMergeConfig, TestSSHSwitch via make test-ssh), requirements (TestParse,
  TestCompare, TestEvaluate, TestScript), session (TestSetHost), gui-smoke-switch.sh; the new
  menu row moved Delete session… in gui-smoke-container and -compose. Cross-check: no Switch host…
  and no requirements check for an inactive session (F15).
- v1.1.10 (2026-11-08): inactive sessions (SPEC F15; the user: "some sessions remain in this app
  but are there only for holding until further development is required … does not need to
  reconnect to the remote (and to claude) when the app is restarted"). Decided (questions):
  Deactivate disconnects and asks about the rest (end tmux / stop the container, unticked);
  an inactive session opens with Notes, Files, Web and Q&A, its Local and Remote tabs show an
  Activate button; it stays in place in the list, marked ⏸ and "inactive" in italics; no live
  share, no notifications, nothing fetched from its host. Also the Hosts heading (F5; the
  user: "group them in a folder named Hosts"; decided: a heading in the list only) — my
  choice: shown only when there are folders (without folders the whole list is hosts).
  Tests: session (TestInactive), gui-smoke-inactive.sh; the menus' new row moved Delete
  session… in gui-smoke-hosts, -sync, -container and -compose; the heading moved a row in
  gui-smoke-folders and -listmenu.
- v1.1.9 (2026-11-05): v1.1.8's Windows build failed on two compose tests (TestComposeDoc,
  TestCheckDev built expected JSON with Windows paths unescaped; container hosts are not on
  Windows, the app was fine); the tests encode the paths. No release of v1.1.8; v1.1.9 is the
  first release with services (Compose).
- v1.1.8 (2026-11-04): services next to a container session's dev container (SPEC C7; the
  user: "would adding a docker compose edit window be helpful … specify the environment it
  needs (postgres, nginx, etc.)"). Decided (questions): the app writes the dev service and the
  session's file adds the rest; the file in the project (`.session-workbench/compose.yaml`,
  like the Dockerfile); the services start and stop with the dev container; an own window with
  service buttons. Found while building: the dev service's `environment` reaches only sshd, not
  the logins (passed with sshd `-o SetEnv`); Podman's compose needs its API socket (the app
  starts one when podman.socket does not run); Ubuntu 26.04's AppArmor refuses Podman's signal
  to pasta when the last container of a network stops (Stop and Remove check and carry on).
  Tests: container (TestComposeDoc, TestComposeFile, TestCheckDev, TestCheckCompose,
  TestComposeEnv, TestComposeProject, TestSetEnv, TestNetnsDenied; TestRealCompose with Podman
  and Docker), services.test.mjs, gui-smoke-compose.sh, gui-smoke-export.sh (the compose file
  in the archive).
- v1.1.7 (2026-11-03): Claude backups and ssh-only hosts (the user: "a vmware has no rsync so a
  remote backup can never be done and as it is a ssh only what would we need to replicate?" —
  nothing: no claude there). A host's *Back up Claude data from this host* (`backup`; off by
  default for plain-login hosts); a backup or restore whose agent host lacks rsync falls back to
  the built-in transfer and remembers it. Tests: config (TestBacksUp), backup (TestRemoteNoRsync;
  TestSSHNoRemoteRsync with a fake rsync, via make test-ssh), gui-smoke-login.sh (Add host…
  leaves backup to follow the logins).
- v1.1.6 (2026-11-03), also: sessions without tmux (SPEC F2b; the user: "make also a option for
  plain ssh logins not to have a tmux (vmware hosts have no tmux)"): a host's `tmux = false` and a
  per-session override, for any session; remote.PlainArgs; no End remote session, no tmux in the
  delete dialog, no restart offer. Tests: remote (TestPlainArgs), session (TestNoTmux),
  gui-smoke-login.sh (a no-tmux host: plain login in its folder, no tmux session; Add host…
  saves tmux = false).
- v1.1.6 (2026-11-03): Add/Edit host asks *Sessions on this host* right after Name, Kind and SSH
  target (the user: "move the sessions on this host as 4th item"); *are plain ssh logins*
  disables File access and the path fields. Tested in gui-smoke-login.sh.
- v1.1.5 (2026-11-03): v1.1.4's Windows build failed — TestPlainLogin made a session with a
  directory on a host without path mapping, which Windows paths need; the test host now has
  prefixes. v1.1.4 has no release; v1.1.5 is the first with -profile and plain logins.
- v1.1.4 (2026-11-03), also: plain ssh login sessions (SPEC F2a; the user's note "when using
  the app only for ssh remote sessions there is no need to share the local directory"): a host's
  `local_dir = false` and a per-session override; no local path, the shell in home or
  `remote_dir`; tabs Remote, Notes, Web, Q&A; named after the host; a shell by default. The
  backend refuses directory actions for them (Resolved.Dir); recordings under logins/<id>.
  Tests: session (TestPlainLogin), gui-smoke-login.sh.
- v1.1.4 (2026-11-03): separate setups (SPEC F14; asked by the user: "the default for AI supported
  development, but a second location for a simple ssh switcher"): `-profile NAME` or
  SESSION_WORKBENCH_PROFILE (the flag wins) puts config and data under NAME instead of
  session-workbench, tags tmux sessions (`cw-NAME-<id>`), the agent hosts' history folder,
  fish history names and containers, prefixes the browser storage's keys, and names the setup in
  the window title. Found: WebKit's storage folder on Linux does not follow Wails' program name
  (WebKit picks it first), hence the key prefix. Also: the Edit… dialog's commands on two lines
  (the command below, full width; the Where column had squeezed it); more GUI tests: a Remote
  command chosen on the Local tab, a Local command starting the ended Local shell again, export
  and import as .tar.gz. Tests: profile, remote, config, container units; gui-smoke-profile.sh.
- v1.1.3 (2026-11-02), also: Local and Remote commands (asked by the user while the export was
  built): `where` on a command ("" the tab it is chosen in, "local", "remote"); the menu lists
  the other tab's commands in their own section, and choosing one types it into that tab
  (started in the background when needed) while the tab on screen stays and keeps the keys.
  Settings → Commands and Edit… got a Where column. Tests: session (validation), cmdmenu
  (sections, sending, disabled), gui-smoke-commands.sh (a `where = "local"` command chosen on
  the Remote tab runs in the Local shell; the Remote tab still gets the keys).
- v1.1.3 (2026-11-02): export a session as a `.zip` or `.tar.gz` and import it as a new session
  (SPEC F13; decided with the user 2026-11-02): session menu → Export… asks the parts each time
  (always settings, notes, Dockerfile; ticked Q&A, recordings, shell history with the Remote one
  fetched over ssh; unticked saved agent copies and the project without git-ignored files);
  never keys, logins, Claude backups. + → Import session… makes a new session (new id): host
  suggested or added from the archive, project files only into an empty or new directory,
  env/local_init/trusted_git not imported, Claude Code session ids dropped, the Remote history
  pushed when the Remote tab connects. New package internal/sessionarchive (safe reading through
  os.Root; directories kept, so a fresh repository's empty .git/refs comes back). xfer now
  uses the target's own ssh options too (container sessions). Tests: unit tests (both formats,
  hostile archives, project file choice, modes, empty directories) and gui-smoke-export.sh.
- v1.1.2 (2026-11-02): the Dockerfile window can be moved (drag its heading) and resized (its
  corner), and keeps both while the app runs; its text and the build output have the right-click
  Cut/Copy/Paste/Select all menu (the Q&A question box's menu, now shared as `textMenu` in ui.js).
  Fixed on the way: a right-click menu opened inside a modal window was drawn behind it (a modal
  dialog is in the browser's top layer); the menu now goes into the open dialog. Tested in the new
  gui-smoke-dockerwin.sh (part of `make smoke-container`).
  Also in v1.1.2: the Local tab's command menu (right-click and Commands ▾, now always shown
  there) starts with *Back to the session directory* (`cd '<local_path>'`, Enter; `cd "<path>"`
  on Windows). Unit tests in cmdmenu.test.mjs (quoting, control characters refused); GUI test in
  gui-smoke-commands.sh.
- v1.1.1 (2026-11-02): v1.1.0's Windows build failed — three container tests check paths a mount
  cannot carry, and Windows temp paths have `C:`; they are skipped on Windows (container hosts are
  Linux and macOS only). v1.1.0 has no release; v1.1.1 is the first with container hosts.
- v1.1.0 (2026-11-02): containers as agent hosts (SPEC §4.2a, C1–C6; docs/CONNECTIVITY.md mode
  D): a "Containers (this computer)" host, each session in its own container (Podman or Docker,
  Settings → Containers) built from `.session-workbench/Dockerfile` or a template copy in the data
  folder; ssh into it on 127.0.0.1 with the app's key and a pinned host key; the directory
  mounted at the same path as you (rootless Podman: keep-id); the Claude Code login in the shared
  `sw-claude` volume or the session's own; the Dockerfile window with toolchain buttons, Save and
  rebuild with the build output; Stop container; delete removes container, image and own volume.
  Found while building: a company HTTPS proxy breaks downloads in the image — the app passes your
  extra CAs as a build context; claude.ai's installer is blocked there too — the app puts your
  own Claude Code (Linux) into the image. Tests: internal/container units (fake engine via the
  test binary), a real build/run/ssh test (SW_CONTAINER_TEST=podman|docker, both pass),
  gui-smoke-container.sh with Podman.
- v1.0.0 (2026-10-31): the first release version — the features of v0.9.7, plus (from the
  cross-check) *Claude Code's default* chosen in a session's Q&A bar stays its default when
  Settings name a Claude Code model.

## Next (ideas, not started)
- None queued. (Output folding in the Remote tab was dropped 2026-11-25.)

## Testing
- docs/planning/Tests.md lists every test with the SPEC items it covers.
- Go unit tests for every internal package (pathmap, remote command quoting executed through a
  real shell, config, session, notes, spell (dictionaries, encodings), autosave (scheduling,
  one save at a time, saving all at quit), savedcopy (which copies are kept, the old layout), forge, qa (fake Claude API, fake Claude Code and command), container (fake engine; a real
  Podman/Docker build with SW_CONTAINER_TEST), fsbrowse, opener, gitstatus incl. the repository
  check, syncer incl. the built-in transfer, xfer, share, backup, instance, winstate, reclog, terminal incl. a ConPTY test on Windows) —
  `make test`, and in CI on Linux, Windows and macOS (race detector on Linux).
- Frontend unit tests (`node --test`): mono color filter, fuzzy matching, keybindings, size/date format, notes formatting, lists, spelling (with the built-in dictionary), prompts and the prompts menu, command menu entries, Q&A answers (text, code, SVG), Dockerfile toolchain blocks
  on the notes page.
- Round trips against a real host (`make test-ssh`): ssh/tmux, working copies, live share,
  Claude backup and restore; working copies and backups also with the built-in transfer
  (`SW_NO_RSYNC=1`).
- Headless GUI tests driving the real app under Xvfb with screenshots (`make smoke-all`, 45
  scripts): terminal fidelity; sessions/dialogs/restart, add host, start-mode restart, one
  instance per config, remembered window size and position, Claude backups; Files; colors, switcher, settings/keys, reconnect,
  terminal extras (find, unicode widths, copy on select), folders, git markers, repository
  check, working copies (Get: a fast-forward and a new branch; save, take all files, restore after
  the agent copy is gone; Get without git; delete with the saved copy; saved automatically, at
  quit with progress, Quit now), live share (commits and
  branches through the mount), notes and tab order, Web tab, layout, desktop notifications
  (fake notification service), notes for all sessions and copy/paste, Remote tab recordings, command menu, prompts menu (also in the right-click menu) and start commands, private shell history, lists and spelling in the notes, badges and window title, Q&A tab (fake Claude API and Claude Code: engines, models, right-click menus); container hosts
  (real Podman or Docker: build, connect, Dockerfile window — also moving, resizing and its
  right-click menu — rebuild, stop, delete); exporting and importing a session (.zip and .tar.gz); a separate setup (-profile); plain ssh logins; working copies and backups also with the built-in
  transfer.
  Each test checks its results (terminal output, saved config, files, window title, screenshot
  pixels for the layout) and fails on a wrong one; colors are judged from the screenshots.
  CI runs neither vet, `test-ssh` nor the GUI tests.

## Development setup
- All development, builds and tests run on the agent host (Claude's side).
- GUI verification there runs headless under Xvfb with screenshots; the "Local" tab then is a
  VM-local shell, which is fine for testing. Real use: copy the built binary to the host.
- Linux build deps: npm, libgtk-3-dev, libwebkit2gtk-4.1-dev, build-essential, pkg-config;
  for the GUI tests: xvfb, xdotool, imagemagick, tmux, rsync (optional), sshfs, git, jq, dbus, python3-dbus, python3-gi, libglib2.0-bin (gdbus),
  `ssh localhost` without a password, and bash as the login shell (history test).
