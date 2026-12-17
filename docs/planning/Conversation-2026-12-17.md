# Conversation 2026-12-17

## u-root findings of the rl-secure scan

- The user: "the remaining vilnerabilities reported by reversinglabs all center around the u-boot library ..., do we need it ?
  are there alternatives / newer version that is fixed ?" (u-boot read as u-root).
- u-root v0.16.0 comes in through go-pty v0.2.3 (`ssh_unix.go`, `pkg/termios`); only `pkg/termios` is in the binary.
- CVE-2020-7665/7666/7669 are in the zip, cpio and tar packages; OSV: fixed in 0.9.0, nothing for 7666; false match.
- v0.16.0 and go-pty v0.2.3 are the newest; the alternative (creack/pty on Unix) not worth it.
- The user: "add the note to SPEC, keep go-pty". SPEC §6 Dependency scans; SPEC v1.52.
