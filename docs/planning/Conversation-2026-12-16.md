# Conversation 2026-12-16

## Project directory moved

- The share moved from NFS (`/net/192.168.122.1/home/mboot/share-local`, autofs) to virtiofs at `~/share-local`.
- Impact checked: Claude project key changed, so the `~/.claude/projects` symlink to `.claude-sessions` (memory, transcripts) is dead;
  `~/.claude/settings.json` trusted-repo rule names the old path;
  the workbench host's remote prefix on the workstation may still name `/net/...`.
- Repo code and build: no impact.
- Updated the memory note `session-history-in-repo` and the comment in `scripts/gui-smoke-sessions.sh` (remote prefix may equal the local one).
- Symlink and settings fix left to the user, after the session ends.

## rl-secure scan of the 1.2.6 .deb (`tmp/report.rl.json`)

- Not known before; no open Dependabot alerts.
- 8 CVEs in 5 Go modules, 3 "networking credential" hits.
- Upgraded (all versions at least 2 weeks old): wails/v2 2.16.0 → 2.17.1 (CVE-2026-136628, IPC origin check on Linux),
  brotli 1.2.2 → 1.2.7 (CVE-2026-111497, KEV), otel 1.33.0 → 1.47.0 (CVE-2026-128086),
  x/net 0.60.0 → 0.62.0 (CVE-2026-78661, CVE-2026-97045); `make notices`.
- u-root v0.16.0 (CVE-2020-7665/7666/7669): false match, the 2020 fixes are older than v0.16.0; OSV lists none; only `pkg/termios` is used.
- Credentials: the placeholder hints `postgres://dev:dev@postgres…` and `mysql://dev:dev@mariadb…` (services.js, README): false positives.
- Not in the report: x/net 0.64.0 and Go 1.27.5 fix http2/net/http CVE-2026-97044 and CVE-2026-97047; 0.64.0 is 8 days old.
- `go vet`, `go test ./...` and `make build` passed; GUI suite not run yet.
- Wails CLI on the agent host upgraded to v2.17.1 (`go install`), at the user's request.
- Wails CLI pin v2.16.0 → v2.17.1 in build.yml, scripts/deps.sh and README; SPEC names Wails v2.17.
- Other projects: no other Wails project under ~/share-local or ~ (go.mod / wails.json search).
- Full GUI suite on the upgraded build: 56 scripts, 581 checks ok, no failures.

## CI of 3885dbe

- Session resumed after `/clear`; no Handover.md, state read from this log and PLAN.md.
- Run 49818497578 (3885dbe) passed on linux-amd64, windows-amd64 and macos-universal; release skipped.
- Releases: v1.2.4, v1.2.5, v1.2.6; no artifacts older than 14 days, no cleanup needed.
- Open: x/net 0.64.0 and Go 1.27.5 (CVE-2026-97044, CVE-2026-97047) once at least 2 weeks old;
  release 1.2.7 with the dependency upgrades (user's call).

## Release v1.2.7

- The user: "release v1.2.7 now with the upgrades" (x/net 0.64.0 and Go 1.27.5 in a later release, after 2026-12-22).
- wails.json 1.2.7; SPEC status v1.51 (app v1.2.7), the Wails decision note names v2.17; README status; PLAN entry and Next; Tests.md row.
- What's new comes from the git history: nothing to add.
- Go tests, npm tests (112 pass), `make build` passed.

## CI of e35aba7 (v1.2.7)

- Run 49892805648: linux-amd64 and windows-amd64 passed; macos-universal cancelled after 15 min, never started
  ("The job was not acquired by Runner of type hosted even after multiple attempts"; macOS arm64 capacity); release skipped.
- No code cause; a rerun of the failed jobs is needed (the user runs it).
- Cross-check SPEC/PLAN/code: go.mod, the Wails CLI pins (build.yml, deps.sh, README), SPEC and THIRD-PARTY-NOTICES agree; no fixes needed.
- Rerun (attempt 2): macos-universal passed; all three platforms green; release skipped (no tag yet). Ready for the user to tag v1.2.7.

## Release run of v1.2.7

- Run 49900068826 (tag v1.2.7): linux-amd64 and windows-amd64 passed; macos-universal cancelled again
  (runner not acquired, macOS capacity); release skipped, so no v1.2.7 release yet. Rerun of the failed jobs needed (the user).
- Releases v1.2.4–v1.2.6; artifacts from 2026-12-10 and 2026-12-16, none older than 14 days.
- Reruns by the user: attempt 4 passed (macos-universal 22:16); release job published v1.2.7 (Latest).
- Releases now v1.2.4–v1.2.7; no artifacts older than 14 days, so no cleanup per the rule.

## CI of 1b666cf

- Run 49920602602 (1b666cf, log only) passed on linux-amd64, windows-amd64 and macos-universal; release skipped;
  logged here, committed with the next real change.
