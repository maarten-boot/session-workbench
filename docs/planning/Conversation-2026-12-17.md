# Conversation 2026-12-17

## u-root findings of the rl-secure scan

- The user: "the remaining vilnerabilities reported by reversinglabs all center around the u-boot library ..., do we need it ?
  are there alternatives / newer version that is fixed ?" (u-boot read as u-root).
- u-root v0.16.0 comes in through go-pty v0.2.3 (`ssh_unix.go`, `pkg/termios`); only `pkg/termios` is in the binary.
- CVE-2020-7665/7666/7669 are in the zip, cpio and tar packages; OSV: fixed in 0.9.0, nothing for 7666; false match.
- v0.16.0 and go-pty v0.2.3 are the newest; the alternative (creack/pty on Unix) not worth it.
- The user: "add the note to SPEC, keep go-pty". SPEC §6 Dependency scans; SPEC v1.52.

## CI of b01e7eb

- Run 50018381611: linux and windows passed; macos-universal not acquired by a runner again (third time); rerun needed (the user).

## SSH sessions (SPEC F2d, v1.3.0)

- The user: plain ssh sessions, the tabs mostly the same except Web (greyed out or removed), no cost data.
- Existing: plain logins (F2a), start mode shell, no tmux (F2b); asked what differs.
- The user: "for claude sessions and later other ai agent sessions i need to explicitly declare whare they will run in isolation hence the pre defined host/docker first,
  for ssh sessions host and login name become paramers of the session and there is no need for host";
  prefix `ssh:` and `claude:` in the sidebar; Q&A stays; not in the Cost table.
- Chosen (questions): Local and Files; keep it running per session, off by default ("if tmux is nit available and screen is we can use screen");
  grouped by machine; v1.3.0.
- Web hidden, not greyed (no grey text, never colour-only meaning).
- Defaults for the open points: not counted for the active limit; `claude:` on the rows only; Local without a local folder starts in home.
- The user: "yes put it in SPEC as F2d and implement".
- Done: SPEC F2d (v1.53), config, session, remote (KeepArgs, KeepKillArgs), app (Local in home, Remote, kill, cost, Web, paths, requirements),
  export/import, frontend (dialog, sidebar heading and menu, kind prefix in its own span, tabs, tag, cost rows, limit), Makefile, README, PLAN, Tests.md.
- Tests: go test ./... and npm test (114) pass; gui-smoke-ssh 10 checks; login, tags, cost, activelimit, export, dialogs, switch, layout, sidebarcolors, sessions pass.
- Not tested: export/import of an ssh session (no Go test for export; gui-smoke-export has no ssh session); screen only in the Go test (fake screen).
- The user: "yes run the full GUI suite and the cross-check".
- Full suite: gui-smoke-folders and gui-smoke-listmenu failed: they type "n" to reach New folder… / Notes for all sessions in the + and list menus,
  and New SSH session… now comes second; fixed (n n, n n n). Then all 57 scripts pass, 591 checks (581 + gui-smoke-ssh's 10).
- Cross-check: SPEC F2d corrected (machine and login: no `/`, login not starting with `-`; the Local tab's Back to the session directory
  goes to the local folder; copy path gives only the local path); F19 says ssh sessions do not count. Code matched otherwise.
- The user: "wait for the tests, then commit it".

## CI of 19a546e (ssh sessions)

- Run 50041509197: linux-amd64 and windows-amd64 passed (Go tests incl. TestSSHSession, TestKeepArgs on Linux; Windows skips the shell ones);
  macos-universal cancelled again, no runner acquired (fourth time); rerun needed (the user).
- Rerun (attempt 2): macos-universal passed; all three platforms green for the ssh sessions.

## Release v1.3.0

- Run 50051996514 (1cf6587, log only) passed on all three platforms.
- The user: "wait for CI, then prepare the v1.3.0 release".
- wails.json 1.3.0; SPEC status (app v1.3.0, F2d in the summary); README status; PLAN entry dated; Tests.md row.

## CI of 11d4da9 (v1.3.0)

- Run 50059837640: linux-amd64 and windows-amd64 passed; macos-universal cancelled, no runner acquired (fifth time); rerun needed (the user).
- Cross-check: version 1.3.0 in wails.json, SPEC, README, PLAN; nothing "in progress" left.
- Rerun: macos-universal passed; all three platforms green. Ready for the user to tag v1.3.0.

## Release run of v1.3.0

- Run 50072927357 (tag v1.3.0): all three platforms and the release job passed on the first attempt; v1.3.0 published (Latest)
  with the .deb, .rpm, Linux tar.gz, Windows and macOS zips.
- Releases v1.2.4–v1.3.0 (5); artifacts from 2026-12-10, -16, -17: none older than 14 days, so no cleanup per the rule.

## CI of 77a3fda

- Run 50077008920 (77a3fda, log only) passed on linux-amd64, windows-amd64 and macos-universal; release skipped;
  logged here, committed with the next real change.
