# Session Workbench — Implementation Plan

See SPEC.md for requirements.
v0.6.0 was the first release (SPEC v1.0) and v1.0.0 (2026-10-31) the first release version.
The milestones M0 to M6 and the releases up to v1.1.32 are in
  [docs/planning/PLAN-history.md](docs/planning/PLAN-history.md).
Notes in *italics* record where the implementation differs from the original plan.

## Releases since v1.2.0 (newest first)
- v1.3.1 (2026-12-21): change a session's directory (SPEC F16a). The user: "as i am phasing out NFS for locally
  hosted kvm workers, i will need to change the host directory of a session ... can we allow the modification of the
  remote path after a session has started ? ... a direct follow up action should be planned after any remote path
  change"; plan reviewed, then "Start the plan". session.ChangeDir, SaveHostMoving (move with the local prefix),
  `old_remote_path` until Claude's data moves; movedir.go: ChangeSessionDir, SaveHostMoving, MoveClaudeData (the F16
  handover on one host), LetOldPath, the recordings folder moved; frontend: Change directory…, the Move / Keep
  question in Edit host…, the Move Claude's data window, ⇢ in the sidebar. Tests: TestChangeDir,
  TestSaveHostMoving, TestSSHMoveDir, gui-smoke-changedir.
  Sidebar list *Disconnected* between Active and Inactive (SPEC F5, R3). The user: "on the left we have a Active
  tree and a Inactive tree, and a additional tree in between them Disconnected, and move all sessions that have the
  Disconnect state to that tab when the user selects Disconnect"; confirmed: only the menu's Disconnect, connecting
  again moves it back, inactive stays in Inactive. tags.js stateList; tests: tags.test.mjs, gui-smoke-disconnect.
  Then "add the disconnected tag to the filter": the state tag follows the list (active, disconnected or inactive).
  Claude's data behind an automounted share. The user: "the nfs paths used automount to the same location as local
  but realpath created names /net/<ip>/home/mboot/... from that": Claude Code files the project under the resolved
  path, Move Claude's data and Switch host looked under the given one. handover.Locate (last transcript of the hook
  state, resolved and given path, the only name ending in the path's), Side.Real/Folder, the `~/.claude.json` entry
  of that folder; then "yes, add the menu entry, then commit": session menu *Move Claude's data here…* for a share
  replaced under the same path (MoveClaudeData without an old path, the path's own folder passed over). Tests:
  TestLocated, TestConfigKeys, TestSSHLocate, gui-smoke-changedir (Move here); folders, subfolders, hosts one more "m". CI macOS job on `macos-15-intel` (macos-latest
  runners often not acquired; the user: "yes swittch to macos-intel-15").
  The user: "fix the Local tab after Edit host Move": its shell starts again in the moved directory (dialogs.js,
  as Change directory… does); gui-smoke-changedir checks it.
  Dependencies: Go 1.27.0 → 1.27.5 (go.mod minimum; CI takes the newest 1.27) and x/net 0.62.0 → 0.64.0
  (CVE-2026-97044, CVE-2026-97047; both of 2026-12-08, 13 days: the user "today is fine"), with x/crypto 0.60.0,
  x/sync 0.25.0, x/sys 0.50.0, x/text 0.44.0 (all older than 2 weeks); `make notices`.
  Cross-check after CI (run 50903676681, windows passed on the rerun): SPEC, PLAN and code agree; README got the
  automount note and Move Claude's data here…, and Go 1.27.5+; CLAUDE.md Go 1.27.5.
- v1.3.0 (2026-12-17): ssh sessions (SPEC F2d). The user: "i have been thinking of adding also plain ssh sessions,
  the tabs would stay mostly the same except for the web tab ... there would also be no cost data", then
  "for ssh sessions host and login name become paramers of the session and there is no need for host"; chosen:
  Local and Files (a local folder optional), keep it running per session (off by default; tmux, else screen),
  grouped by machine, `ssh:` / `claude:` before each session's second line, Q&A stays, not in the Cost table.
  config.Session `kind = "ssh"`, `machine`, `login`, `port` (target `[login@]machine` or `ssh://…:port`), no host;
  session.resolveSSH makes a host from the session (name `ssh: <machine>`, kind ssh); remote.KeepArgs and
  KeepKillArgs; excluded from cost, idle stop, Switch host, requirements, working copies, Web; export/import keep it;
  no host name may start with `ssh:`. Frontend: New session's first host entry, machine/login/port fields,
  the heading's menu, the tabs, the kind before the path (its own span: the path is cut from the left), the
  `ssh` tag, not counted for the active limit. Tests: TestSSHSession, TestSSHTarget, TestKeepArgs,
  TestKeepKillArgs, activelimit/cost/tags tests, gui-smoke-ssh.
- v1.2.7 (2026-12-16): dependencies from the rl-secure scan of the 1.2.6 .deb, no change in behaviour.
  wails/v2 2.16.0 → 2.17.1 (CVE-2026-136628, IPC origin check on Linux), brotli 1.2.2 → 1.2.7 (CVE-2026-111497),
  otel 1.33.0 → 1.47.0 (CVE-2026-128086), x/net 0.60.0 → 0.62.0 (CVE-2026-78661, CVE-2026-97045);
  Wails CLI pin v2.17.1 (CI, scripts/deps.sh, README); THIRD-PARTY-NOTICES regenerated.
  u-root v0.16.0 (CVE-2020-7665/7666/7669) and the `dev:dev` placeholder hints: false positives.
  Left for later: x/net 0.64.0 and Go 1.27.5 (CVE-2026-97044, CVE-2026-97047), once at least 2 weeks old (from 2026-12-22).
- v1.2.6 (2026-12-10): frontend split by feature, no change in behaviour (to cut the tokens read per task).
  frontend/src/main.js (3781 lines) keeps `app`, the keys, theme and font (1010 lines with the style imports);
  moved out unchanged: sessionui.js (a session's tabs), menus.js, dialogs.js, settings.js (with the cost
  history window), sync.js (working copies), sessions.js (session actions, export, import),
  containerwin.js (Dockerfile, Services), switcher.js, drag.js.
  The modules import `app` from main.js (cyclic imports: their top level only declares).
  The split was made by a script (statements by line range, imports and exports worked out),
  checked by eslint (no undefined names, no unused imports; eslint in the scratchpad, not a dependency)
  and by comparing the lines: the same, apart from imports, exports and a comment at the top of each module.
  style.css (3178 lines) cut into 12 files in frontend/src/styles/, in the same order:
  the built CSS is byte for byte the same as before.
  Tests: npm and Go tests, make build, the full GUI suite (make -k smoke-all).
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

## Next (ideas, not started)
- x/net 0.64.0 and Go 1.27.5 (CVE-2026-97044, CVE-2026-97047) from 2026-12-22 (2-week rule).
- Later: other AI agent kinds next to claude (the `claude:` prefix is ready for them).
- None else queued. (Output folding in the Remote tab was dropped 2026-11-25.)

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
