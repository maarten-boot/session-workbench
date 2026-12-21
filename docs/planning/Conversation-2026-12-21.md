# Conversation 2026-12-21

## Status

- v1.3.0 released; a95711f pushed by the user. Releases v1.2.4–v1.3.0; artifacts older than 14 days from 2026-12-24.

## Changing a session's directory (SPEC F16a, v1.3.1)

- The user: "as i am phasing out NFS for locally hosted kvm workers, i will need to change the host directory of a session,
  currently that is not supporte so i have to delete the session and re-create it. That loses the history, the memory
  (and the historical cost). can we allow the modification of the remote path after a session has started ?
  ... a direct follow up action should be planned after any remote path change. what do you think ?"
- Plan written for review (Change directory…, Edit host prefixes, the follow-up window reusing the F16 handover on one host);
  the user: "Start the plan" (the plan's two questions unanswered: both changes supported, the follow-up offered for all sessions at once).
- Done: config old_remote_path; session.ChangeDir, LetOldPath, SaveHostMoving; movedir.go (ChangeSessionDir, SaveHostMoving,
  MoveClaudeData, LetOldPath, recordings folder moved); frontend: Change directory…, Move / Keep in Edit host…, the Move Claude's data
  window, ⇢ in the sidebar, the menu entry; SPEC F16a (v1.54), README, PLAN, Tests.md, Makefile.
- Tests: TestChangeDir, TestSaveHostMoving, TestSSHMoveDir (make test-ssh), gui-smoke-changedir 14 checks.
- Cross-check: SPEC F16a matches the code; CLAUDE.md file lists name movedir.go and change directory.
- Full GUI suite (every script, not stopping at a failure): 57 scripts, 600 checks ok.
- The user: "wait for the tests, then commit it".
- 8a16100 and 75f5df9 pushed by the user; CI run 50799189451 of 75f5df9: success (linux, windows, macOS; release skipped).
- 9c8052d pushed; CI run 50802128269: success (linux, windows, macOS; release skipped).
- 9d3904d pushed; CI run 50805057880: success (linux, windows, macOS; release skipped).

## Disconnected list in the sidebar

- The user: "on the left we have a Active tree and a Inactive tree, and a additional tree in between them Disconnected,
  and move all sessions that have the Disconnect state to that tab when the user selects Disconnect".
- Confirmed: only the session menu's Disconnect; connecting again moves it back to Active; an inactive session stays in Inactive.
- tags.js stateList; main.js renderTop lists Active, Disconnected, Inactive; SPEC F5, F5a, R3.
- npm test ok; GUI disconnect (16 checks), inactive, hosts, reconnect, sync, tags: PASS.
- 1d4f7d9 committed; pushed by the user; CI run 50818435683 watched.
- The user: "add the disconnected tag to the filter".
  The state tag now follows the list (active, disconnected or inactive); STATES has disconnected; SPEC F5a.
- npm test ok (115); gui-smoke-tags PASS; screenshot with a disconnected session shows the chip "disconnected 1".
- CI run 50818435683 of 1d4f7d9: linux, windows ok; macOS cancelled (no runner); superseded by the next run.
- 90bb158 pushed; CI run 50821305946: success (linux, windows, macOS; release skipped); covers 1d4f7d9 too.

## Full GUI suite before v1.3.1

- The user: "run the full GUI suite".
- All 61 scripts (with the Makefile's rsync-less runs of backup and sync: 63 runs), on 90bb158: 651 checks ok, 1 FAIL
  (gui-smoke.sh missed at first by the glob gui-smoke-*.sh; run after: PASS, 5 checks).
- gui-smoke-autosave: "the other session was still saved: expected 3, got 4".
  The save in the Quit now step finished before Quit now was pressed, leaving a fourth dated copy (timing, not the app).
  The check now counts from before the failed-save step (BEFORE + 1); rerun PASS (12 checks).
- Five scripts were not in the Makefile's smoke targets: checks, costhistory, disconnect, notesfind, sidebarcolors.
  The user: "yes, add them to the Makefile and commit".
  disconnect in smoke-sessions; checks, sidebarcolors, notesfind, costhistory in smoke-ui, next to their kin; `make -n smoke-all` lists 63 runs.
- a785316 pushed; CI run 50875449901: linux, windows ok; macOS cancelled (no runner after 15 min, no steps); the user reruns.
- Rerun of 50875449901 (attempt 2): success (macOS; linux, windows ok before).

## NFS paths and the macOS runner

- The user, on which paths changed in the NFS move: "the nfs paths used automount to the same location as local but realpath created names /net/<ip>/home/mboot/... from that."
  Gap found: Claude Code files a project under its resolved working directory (`pwd -P`: /net/<ip>/home/mboot/...),
  MoveClaudeData (movedir.go) and SwitchHost hand over the configured path's folder only, which then has no data.
  Cost counting (internal/cost) already tries `pwd` and `pwd -P` and the transcript folder its hooks record.
- The user: "yes swittch to macos-intel-15": build.yml macos-universal runs on `macos-15-intel` (was macos-latest); not committed.
- Proposed the fix (last transcript of the hook state, resolved old path, given path, `~/.claude.json` entry of the same name); the user: "yes, implement the fix in v1.3.1".
- Done: handover.Locate and located (lines R/T/D/S from one remote script), Side.Real and Side.Folder, Side.key and configKeys
  (`~/.claude.json` entry by folder name, Real, Path, or the only one ending in Path), Same; MoveClaudeData and SwitchHost locate both sides
  (the hook state only for the old side; the suffix guess only for the old side, else /home/me/x would match /net/<ip>/home/me/x's folder).
- Tests: TestLocated, TestConfigKeys, TestSSHLocate (localhost: symlinked share, link removed, suffix); go test ./..., make build,
  gui-smoke-changedir 14 ok, gui-smoke-switch 9 ok. SPEC F16a, PLAN, Tests.md updated. Not committed.
- Not covered: the share replaced under the same configured path (no Change directory, so no old_remote_path and no Move Claude's data entry).
- The user: "yes, add the menu entry, then commit".
  MoveClaudeData without old_remote_path: the new side located first, its folder passed over (Locate's not) when looking for the old;
  refused when nothing else is found; the old path is not cleared then. Session menu *Move Claude's data here…* (sessions.js canMoveClaudeHere:
  an agent-host session, active, no old path); the window says "found on the host", no *Leave it* button.
  gui-smoke-changedir: a folder under /net/sw-smoke…'s name moved to the path's folder (16 checks); folders, subfolders, hosts: one more "m".
  Go, npm (115), ssh handover tests ok. Seen: after Edit host… Move the Local tab's shell stays in the old directory (Change directory… restarts it).
- 71ed596 pushed; CI run 50887977013: success (linux, windows, macOS on macos-15-intel in 5 min 19 s; release skipped).
- The user: "fix the Local tab after Edit host Move". dialogs.js: after SaveHostMoving, a session whose local folder changed drops its Local view
  (starts again in the new directory, as after Change directory…). gui-smoke-changedir checks it (17 checks ok); npm 115 ok.
- 495e9c4 pushed; CI run 50890364813: success (linux, windows, macOS on macos-15-intel).
- Dependabot PR #3 vite 6.4.5 → 6.4.6: published 2026-11-09 (42 days), meets the 2-week rule; only package.json and lock; vite not in the notices; the user merges.
- The user merged PR #3; pulled over https (no ssh agent in this session): 5877192, vite 6.4.6; npm ci (0 vulnerabilities), npm test 115 ok,
  make build ok, TestThirdPartyNotices ok. origin/main locally stale until the user fetches over ssh.

## Package updates (v1.3.1)

- The user: "start the package updates now". x/net 0.64.0 and Go 1.27.5 both released 2026-12-08: 13 days, one short of the 2-week rule; asked; the user: "today is fine".
- go get golang.org/x/net@v0.64.0 go@1.27.5: go.mod `go 1.27.5`; x/net 0.64.0 brought x/crypto 0.60.0 (2026-12-04), x/sync 0.25.0, x/sys 0.50.0,
  x/text 0.44.0 (all older than 2 weeks). CI GO_VERSION '1.27.x' unchanged. `make notices` (61 Go modules, 30 JavaScript packages).
- go vet, go test ./..., npm test 115, make build ok; the binary: go1.27.5, x/net v0.64.0. govulncheck not installed. Not committed.

## v1.3.1

- The user: "yes, commit and prepare the v1.3.1 release": 29b5e14 (dependencies) committed; wails.json 1.3.1, SPEC and README status without
  "in progress", SPEC summary (F16a behind an automounted share, F5/F5a/R3), PLAN entry dated 2026-12-21.
- make test-ssh SSH_TARGET=localhost ok. Full GUI suite (63 runs): 653 checks ok, 2 failed: gui-smoke-repocheck (dragged corner position),
  gui-smoke-activelimit (Cancel: no New session dialog); both passed on two reruns each (timing; not in code changed since 90bb158).
- The user: "when the suite passes, commit v1.3.1": the first run had the 2 failures, so asked before committing.
- The user: "yes, commit v1.3.1".
- 0856e99 pushed; CI run 50903676681: linux, macOS ok; windows failed in Go tests: internal/share crashed in the Go runtime
  ("fatal error: exception dispatched below goroutine stack bottom" in sigtramp, then "unsafe.Slice: len out of range" in the traceback; no app frames).
  The run before (50891435848) was on go1.27.5 too and passed; new since: x/crypto 0.60.0, x/sys 0.50.0, x/net 0.64.0 (pure Go in share's path).
  Likely a runtime/race-detector flake on Windows; the user reruns the failed job.
- The user reran the failed job: CI run 50903676681 attempt 2 success (windows ok): the Windows crash was a one-off.
- Cross-check SPEC/PLAN/code for v1.3.1: handover.Locate/located/key/configKeys/Same, MoveClaudeData and SwitchHost use Locate,
  Move Claude's data here… (canMoveClaudeHere), Local tab after Edit host… Move, Disconnected list and state tag, versions: all as SPEC and PLAN say.
  Gaps fixed: README (automount note, Move Claude's data here…, Go 1.27.5+), CLAUDE.md (Go 1.27.5). Fix stays in v1.3.1 (before the tag).
