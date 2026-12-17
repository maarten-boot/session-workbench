# Handover (2026-12-17, v1.3.0 prepared)

## Current state
- v1.2.7 released (dependency upgrades from the rl-secure scan); SPEC §6 explains the u-root false match.
- 62330f9: ssh sessions (SPEC F2d); CI green on all platforms (macOS after a rerun).
- v1.3.0 release commit prepared (wails.json 1.3.0, SPEC, README, PLAN, Tests.md); the user pushes and tags.
- Full GUI suite on 62330f9's code: 57 scripts, 591 checks ok; Go and npm tests (114) pass.

## Where the work stopped
- v1.3.0 committed; waiting for push, CI, cross-check, tag.

## Next steps
1. User pushes the v1.3.0 commit; poll CI (scratchpad poll.sh: `RUN=<id> poll.sh`); cross-check; the user tags v1.3.0; poll the release run.
2. After the release: 4 releases; propose cleanup only if artifacts are older than 14 days.
3. From 2026-12-22: x/net 0.64.0 and Go 1.27.5 (CVE-2026-97044, CVE-2026-97047); `make notices`.
4. Later: other AI agent kinds next to claude (`claude:` prefix ready).

## Open decisions / gaps
- Not tested: export/import of an ssh session (no Go export test; gui-smoke-export has none); screen only with a fake in TestKeepArgs.
- macOS runners keep failing to start; maybe pin `macos-15` instead of `macos-latest` in build.yml (not done).
- Defaults chosen without the user's answer: ssh sessions not counted for F19; `claude:` only on rows; Local without a folder starts in home.

## How to run/test
- Build: `PATH=$PATH:$HOME/go/bin make build`.
- `go test ./...`; `cd frontend && npm test`.
- GUI: `xvfb-run -a -s "-screen 0 1400x900x24" scripts/gui-smoke-ssh.sh build/bin/session-workbench /tmp/multi-session-ssh-dev/ssh`; all: `make -k smoke-all` (a failing script stops its target: run the rest by hand).

## Gotchas
- GUI tests reach menu items by typing initials: a new menu item can shift them (folders, listmenu needed "n n" / "n n n").
- The sidebar's second line is right-to-left (paths cut from the left): the kind prefix is its own span.
- An ssh session's View.Host is its group "ssh: <machine>"; config has no host; resolveSSH makes a host from the session.

## Files to read first
- SPEC.md F2d; internal/session/session.go (resolveSSH, newSSH, viewOf); internal/remote/remote.go (KeepArgs);
  frontend/src/dialogs.js (sessionDialog), menus.js (where, kindLabel, hostMenu).
