# Conversation 2026-12-16

## Project directory moved

- The share moved from NFS (`/net/192.168.122.1/home/mboot/share-local`, autofs) to virtiofs at `~/share-local`.
- Impact checked: Claude project key changed, so the `~/.claude/projects` symlink to `.claude-sessions` (memory, transcripts) is dead;
  `~/.claude/settings.json` trusted-repo rule names the old path;
  the workbench host's remote prefix on the workstation may still name `/net/...`.
- Repo code and build: no impact.
- Updated the memory note `session-history-in-repo` and the comment in `scripts/gui-smoke-sessions.sh` (remote prefix may equal the local one).
- Symlink and settings fix left to the user, after the session ends.
