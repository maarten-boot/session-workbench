# Conversation 2026-11-29

## Find and replace in the notes (v1.2.4)

- The user: "can we add find/replace (case sensitive/insensitive) (partioal word/whole word) (regex yes/no) to the Notes tab ?"
- CodeMirror's own search panel does exactly that: `@codemirror/search` added (6.7.2 from August; 6.7.3 was only four days old), MIT.
- Ctrl+F (Cmd+F) in the editor or the app's Find key opens it above the page; its words renamed: Case sensitive, Whole word, Regex, Replace with.
- Its default look (small text, CodeMirror buttons, yellow matches under light syntax colours in the dark theme) changed to the app's:
  inputs, buttons, black text; matches black on yellow, the current one on orange with a frame.
- Also in the notes for all sessions (the same notes view); Esc in the bar does not close that page (CodeMirror handles it first).
- THIRD-PARTY-NOTICES.txt written again: 30 JavaScript packages.
- gui-smoke-notesfind: three Replace-all passes (case sensitive, whole word, regex) and the saved page; passes.
- Version 1.2.4: wails.json, README, SPEC, PLAN, TUTORIAL, Tests.md.
- GUI tests around the editor pass: notes, appnotes, spell, lists, todo, d2, notesfind.

## CI of 9ce4a60 (v1.2.4)

- Build run 46264471157 passed on the first attempt: linux-amd64, windows-amd64 and macos-universal; release skipped.
- "Third-party notices up to date" passed with the new package listed.

## Cross-check of v1.2.4

- The user: "do a crosscheck".
- No app key clashes with the search keymap (Ctrl+F, F3, Ctrl+G, Ctrl+D, Ctrl+Shift+L, Ctrl+Alt+G); on macOS Cmd+F opens the bar either way.
- Not documented before: Ctrl+D, Ctrl+Shift+L and Ctrl+Alt+G, which the search keymap brings: now in SPEC N1e and README.
- The log said Esc in the bar does not close the notes for all sessions; untested: gui-smoke-notesfind now checks it (Esc closes the bar, the next Esc the page); passes.

## CI of e3c9375

- Build run 46267616438 passed on the first attempt: linux-amd64, windows-amd64 and macos-universal; release skipped.
- v1.2.4 is ready to tag (cross-check done).

## CI of v1.2.4

- The user pushed and tagged v1.2.4 (tag object c904e16 on e3c9375).
- Release run 46268217393 passed on the first attempt: linux-amd64, windows-amd64, macos-universal and release.
- The release has the .deb, .rpm, Linux tar.gz, Windows zip and macOS zip; the notes list the two commits since v1.2.3.
- Release check: 14 releases, no artifacts older than 14 days, so no cleanup warning.

## CI of fb18fef

- Build run 46269128468 passed on the first attempt: linux-amd64, windows-amd64 and macos-universal; release skipped. Only the log changed: no tag.
