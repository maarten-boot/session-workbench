# Handover (2026-12-21)

## Current state
- v1.3.0 released (ssh sessions, F2d).
- 8a16100: change a session's directory (SPEC F16a), v1.3.1 in progress; not released; wails.json still 1.3.0.
- Full GUI suite on 8a16100: 57 scripts, 600 checks ok; Go and npm tests (114) pass; TestSSHMoveDir passes with SW_SSH_TARGET=localhost.
- 1d4f7d9: sidebar list *Disconnected* between Active and Inactive (SPEC F5, R3); tags.js stateList.
- 90bb158: tag filter state tag *disconnected* (SPEC F5a). npm 115 ok; GUI disconnect (16 checks), inactive, hosts,
  reconnect, sync, tags PASS. Full GUI suite not rerun after these two.

## Where the work stopped
- 1d4f7d9 and 90bb158 pushed. CI run 50818435683 (1d4f7d9): linux, windows ok; macOS cancelled (no runner, no steps).
- CI run 50821305946 (90bb158, covers both): success (linux, windows, macOS); logged.
- The user: continue later; package updates (step 2 below) from 2026-12-22.

## Next steps
0. Full GUI suite on 90bb158 done: 63 runs, 651 ok; autosave count check fixed (timing), rerun PASS. All 61 scripts now in the Makefile.
1. CI: macOS runners are sometimes not acquired; the user reruns.
2. From 2026-12-22: x/net 0.64.0 and Go 1.27.5 (CVE-2026-97044, CVE-2026-97047); `make notices`; then release v1.3.1 with F16a
   (wails.json, SPEC status "app v1.3.1, in progress" → released, README status, PLAN entry dated, Tests.md row).
3. From 2026-12-24: artifacts older than 14 days and 5 releases: propose cleanup (keep the newest 2), list, ask.
4. Later: other AI agent kinds next to claude.

## Open decisions / gaps
- The user did not answer which paths changed in their NFS move (local, remote or both); both are supported.
- A working-copy (sync) session whose directory name changes gets a new remote workdir: Send to agent there (not automated).
- Not tested: ssh session export/import; screen on a real machine; F16a on Windows (Go tests run in CI).
- macOS runner: maybe `macos-15-intel` in build.yml (not done).

## How to run/test
- Build: `PATH=$PATH:$HOME/go/bin make build`; `go test ./...`; `cd frontend && npm test`; `make test-ssh SSH_TARGET=localhost`.
- GUI: `xvfb-run -a -s "-screen 0 1400x900x24" scripts/gui-smoke-changedir.sh build/bin/session-workbench /tmp/multi-session-ssh-dev/changedir`.
- All GUI: `make -k smoke-all` stops a target at its first failure; or loop over the Makefile's script lines.

## Gotchas
- gui-smoke-changedir, gui-smoke-switch and gui-smoke-costhistory use the real ~/.claude/projects (only their own folders, removed after); ~/.claude.json is read, not written.
- Menus are reached by typing initials in GUI tests: new items can shift them.
- The Remote tab on screen reconnects at once after Move Claude's data (a new tmux session in the new folder).

## Files to read first
- SPEC.md F5, F5a, R3 (Disconnected list); frontend/src/main.js renderTop; tags.js stateList.
- SPEC.md F16a, F2d; movedir.go; internal/session/session.go (ChangeDir, SaveHostMoving, keepOldRemote);
  frontend/src/sessions.js (changeDirDialog, moveClaudeDialog), dialogs.js (movesWithPrefix).
