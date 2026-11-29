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
