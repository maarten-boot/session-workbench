# Conversation 2026-12-10

## Cost history per session (v1.2.5)

- dafef6b (the log of fb18fef's CI) was not pushed yet when this started; it goes with the next push.
- The user: "could we add a cost graph per project (possibly rrd like) so we can see historically when each project was used and if the trend is cost rising/falling/steady ?"
- The ledger already keeps tokens per day per transcript (as far back as the transcripts go): nothing new to collect.
- Asked; the user chose: per session; both a column in the Cost table and a window; the last 4 weeks against the 4 before, ±15% steady; v1.2.5.
- Go: Ledger.History (dollars per session and day; TestHistory), App.CostHistory, asked for when the Cost page opens.
- Frontend: costhistory.js (daily, ISO weekly, monthly, trend, SVG bar charts; costhistory.test.mjs);
  Cost table column *Last 12 weeks* (bars and the trend in words, a button); window *Cost history* (30 days, 26 weeks, all months),
  movable and resizable, over Settings; closing gives the focus back to the button (the shared dialog helper would send it to the terminal).
- Fixed while testing: the column heading went in as the row's class name (missing heading); the button made the rows taller
  (now as low as text); gui-smoke-cost follows the moved headings, Reset and Save.
- gui-smoke-costhistory: replies over 8 weeks give bars and "rising +150%"; the window's charts; Esc back. gui-smoke-cost and -settings pass.
- The tutorial's Cost screenshot retaken (the others of that step differed only in dates and figures).
- Version 1.2.5: wails.json, README, SPEC, PLAN, TUTORIAL, Tests.md.

## Resize from every side and corner (v1.2.5)

- The user: "currently the settings pane is only resizable from the bottom right corner, can we make it resizable also from all sides and all corners ?"
- Done for every window that moves by its heading (Settings, host, VM share, repository check, cost history, Dockerfile, Services),
  in the shared movable(): ui.js resizable with resize.js (edgeAt, resized; resize.test.mjs); the browser's own corner grip removed, a grip drawn instead.
- First tries: the size set was the content box, so the window came out 42 px wider and 38 px taller than dragged (fixed: padding and border subtracted);
  the host dialog's right edge could not be grabbed (its scroll bar takes the mouse): the zone now reaches 6 px outside the edge,
  where a modal dialog gets the backdrop's events; the cursor shows there too (data-resize, also on ::backdrop).
- gui-smoke-dialogs measures the window's edges after dragging each side; the old pixel-crop check had passed for the host dialog
  without it resizing at all (the shadow differed).
- GUI tests with these windows: repocheck, costhistory, cost, settings, dockerwin, container, compose, sidebarcolors, checks, activelimit, about, examples, idle pass.
  repocheck and dockerwin needed new positions: the browser's corner grip had made windows slightly off from the drag
  (the window now ends exactly where dragged: Save 200 right and 120 down); the drag keeps the focus, so repocheck presses Return again.

## CI of 3e4cd93 (v1.2.5)

- The user pushed dafef6b and 3e4cd93 together.
- The scratchpad (with poll.sh) had been cleared: poll.sh written again in the new scratchpad.
- Build run 48526937724 passed on the first attempt: linux-amd64, windows-amd64 and macos-universal (notices up to date); release skipped.

## Cross-check v1.2.5

- The user: "do a crosscheck".
- SPEC F18a and §4.7, PLAN, README, TUTORIAL and Tests.md checked against costhistory.js, resize.js, ui.js, main.js, index.html and style.css: they agree.
- One fix: SPEC wrote *falling −n%* (a minus sign); the app and README show *falling -25%* (a hyphen): SPEC now says *falling -n%*.
- The quick switcher still resizes at its corner only (SPEC L150, README): as intended, not one of the movable windows.

## CI of d112f61 and v1.2.5

- The user pushed d112f61 and tagged it v1.2.5 (the tag object points at d112f61).
- Main run 48545450026 passed; tag run 48545457119 passed on linux-amd64, windows-amd64 and macos-universal, and the release job published v1.2.5 with the .tar.gz, .zip (Windows, macOS), .deb and .rpm.
- Artifact check after the release: 3 artifacts from 2026-11-18 (macOS 29 MB, Linux 47 MB, Windows 14 MB) are older than 14 days; cleanup proposed to the user.
- The user asked whether to reorganise the project to cut token cost; proposed: a project CLAUDE.md, main.js and style.css split by feature, PLAN.md's old history moved out.
- The user: "do 1 and 4 now, 2 and 3 in v1.2.6".
- 1: CLAUDE.md at the root (50 lines): where things are, build and test commands, the Settings tab positions, the release routine, style rules.
- 4: PLAN.md cut from 720 to 143 lines: the milestones M0–M6, the work up to v0.9.7 and the releases v1.0.0 to v1.1.32 moved
  to docs/planning/PLAN-history.md (587 lines, unchanged text); PLAN keeps the v1.2 releases, Next, Testing and Development setup.
- 2 and 3 (main.js and style.css split by feature) planned for v1.2.6.

## v1.2.6: main.js and style.css split by feature

- The user, after /clear: "continue".
- Session start: CI of 483ef8d (run 48548215125) passed.
- Artifact check: the 3 artifacts from 2026-11-18 have expired; none older than 14 days are left.
  15 releases (v1.1.24 … v1.2.5); the question about deleting releases older than v1.2.4 is still open.
- main.js split into 10 modules by a script in the scratchpad (statements assigned by line range, imports worked out from the names used, exports from the imports):
  main.js (app, keys, theme, font), sessionui.js, switcher.js, drag.js, menus.js, dialogs.js, settings.js, sync.js, sessions.js, containerwin.js.
- First pass missed names used after a spread (`...folderChoices(`): eslint's no-undef found 5; the name match now allows `...`.
  Imports found only in strings or template text (when, where, counts) were removed after eslint's no-unused-vars.
- Line comparison: the modules hold the same lines as main.js, apart from imports, exports and a comment at the top of each.
- style.css cut into 12 consecutive files in styles/ (cascade order kept); the built CSS is identical to the build of 483ef8d.
- CLAUDE.md file map, README and SPEC file lists, index.html comments ("filled by main.js") updated.
- The user: "yes delete releases older than v1.2.4"; the user deleted the 13 releases v1.1.24 … v1.2.3 (their tags kept).
- GUI suite: 592 checks ok. gui-smoke-appnotes failed once (the right-click paste: `menu=[` typed lost `=[`), passed alone.
  `make -k` had skipped the 22 smoke-ui scripts after it (a recipe stops at its first failure): run by hand, all passed.
- The user: "commit when the GUI tests pass".

## CI of 76dcbe8 and cross-check v1.2.6

- The user pushed 76dcbe8; build run 48560013801 passed on linux-amd64, windows-amd64 and macos-universal; release skipped.
- Cross-check: SPEC, README, CLAUDE.md file lists match the files.
  Fixes: comments that named main.js or style.css for code that moved (vmshare.js → dialogs.js, ui.js → styles/windows.css,
  styles/settings.css → dialogs.js moveWindow); PLAN said main.js has 998 lines, it has 1010 with the style imports.
- The user: "yes commit".

## CI of 9d0235a and v1.2.6

- The user pushed 9d0235a and tagged it v1.2.6.
- Main run 48574454936 passed on linux-amd64, windows-amd64 and macos-universal.
- Tag run 48574463254: linux-amd64 and windows-amd64 passed, macos-universal was cancelled, so the release job was skipped (no v1.2.6 release yet).
- The user reran the failed job; macos-universal passed and the release job published v1.2.6 (.tar.gz, .zip for Windows and macOS, .deb, .rpm).
- Artifact check after the release: 3 releases (v1.2.4 … v1.2.6), no artifacts older than 14 days: nothing to clean up.
- The user: "commit the log".

## CI of e388598 and cross-check

- Run 48633534729 (e388598) passed on linux-amd64, windows-amd64 and macos-universal.
- The user: "do a crosscheck".
- Versions agree (wails.json, README, SPEC, PLAN: 1.2.6); the styles imported by main.js are the files in styles/; CLAUDE.md names every new module.
- Fixed, older than v1.2.6: SPEC §5's file list lacked 12 modules (qa.js, cost.js, vmshare.js, …), README's lacked 5
  (activelimit.js, costhistory.js, intervals.js, resize.js, sidebarcolors.js): both lists complete now.
- The user: "yes commit".

## CI of 5121d88

- Run 48636546060 (5121d88) passed on linux-amd64, windows-amd64 and macos-universal; release skipped.
- The user: "commit the log".

## CI of a041c0e

- Run 48637577131 (a041c0e, log only) passed on linux-amd64, windows-amd64 and macos-universal; logged here, committed with the next real change.
