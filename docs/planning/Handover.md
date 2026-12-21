# Handover (2026-12-21, night)

## Current state
- v1.3.0 released (ssh sessions, F2d).
- v1.3.1 in progress, not released; wails.json still 1.3.0. In it:
  8a16100 change a session's directory (SPEC F16a);
  1d4f7d9 sidebar list *Disconnected* between Active and Inactive (SPEC F5, R3);
  90bb158 tag filter state tag *disconnected* (SPEC F5a).
  Claude's data behind an automounted share (SPEC F16a): handover.Locate finds the folder Claude filed under
  (last transcript of the hook state, resolved `pwd -P` path, given path, the only folder named like the path),
  used by Move Claude's data and Switch host; session menu *Move Claude's data here…* (same path, another share).
  CI macOS job on `macos-15-intel`.
- Full GUI suite on 90bb158: 61 scripts, 63 runs (backup and sync also without rsync), 651 checks ok.
  The one failure (gui-smoke-autosave, copy count 4 instead of 3) was test timing: fixed, rerun PASS.
- a785316: all 61 GUI scripts now in the Makefile (checks, sidebarcolors, notesfind, costhistory in smoke-ui; disconnect in smoke-sessions);
  autosave counts copies from before its failed-save step.
- Go tests and npm tests (115) pass.

## Where the work stopped
- 0856e99 (v1.3.1) pushed; CI run 50903676681: windows crashed once in the Go runtime (internal/share), passed on the rerun.
- Cross-check done: SPEC, PLAN, code agree; README (automount note, Move Claude's data here…, Go 1.27.5+) and CLAUDE.md fixed,
  committed; the user pushes, CI, then tags v1.3.1.

## Next steps
1. After the cross-check commit's CI passes the user tags v1.3.1 (gh release follows from the tag in CI).
2. From 2026-12-24: artifacts older than 14 days and 5 releases: propose cleanup (keep the newest 2), list, ask.
3. Later: other AI agent kinds next to claude.

## Open decisions / gaps
- NFS answer: the remote paths equal the local ones, but automount made Claude file them as /net/<ip>/home/mboot/...;
  handled by Locate and Move Claude's data here….
- A working-copy (sync) session whose directory name changes gets a new remote workdir: Send to agent there (not automated).
- Not tested: ssh session export/import; screen on a real machine; F16a on Windows (Go tests run in CI).
- CI: Windows Go tests crashed once in the runtime (exception below goroutine stack bottom, internal/share, -race); rerun passed.
- CI: macOS runners were often not acquired on macos-latest; switched to `macos-15-intel` (Go tests now run on Intel only).

## How to run/test
- Build: `PATH=$PATH:$HOME/go/bin make build`; `go test ./...`; `cd frontend && npm test`; `make test-ssh SSH_TARGET=localhost`.
- One GUI test: `xvfb-run -a -s "-screen 0 1400x900x24" scripts/gui-smoke-X.sh build/bin/session-workbench /tmp/multi-session-ssh-dev/X`.
- All GUI: `make -k smoke-all` (stops a target at its first failure), or loop over `scripts/gui-smoke*.sh`
  (note: `gui-smoke-*.sh` misses `gui-smoke.sh`), plus `SW_NO_RSYNC=1` runs of backup and sync; count `^ok:` / `^FAIL:` per log.
  Takes about 45 min.
- CI poll: loop `gh run view $RUN --json status` every 150 s in the background, then print the jobs' conclusions.

## Gotchas
- The full GUI suite writes ~35 GB into /tmp/multi-session-ssh-dev (autosave's 600 MB files, screenshots): check `df -h /tmp`, remove sw-smoke-* after.
- gui-smoke-changedir, gui-smoke-switch and gui-smoke-costhistory use the real ~/.claude/projects (only their own folders, removed after);
  ~/.claude.json is read, not written.
- ~/sw-autosave-1366067 (2026-11-24) is left over from an earlier session; not removed.
- Menus are reached by typing initials in GUI tests: new items can shift them.
- The Remote tab on screen reconnects at once after Move Claude's data (a new tmux session in the new folder).

## Files to read first
- Makefile (smoke targets); docs/planning/Conversation-2026-12-21.md (end).
- SPEC.md status line, F5, F5a, R3, F16a; PLAN.md top; wails.json; go.mod (x/net, toolchain).
- internal/handover/handover.go (Locate, located, Side.key, configKeys); movedir.go MoveClaudeData.
