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
