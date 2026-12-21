package main

// Changing a session's directory without losing it (SPEC F16a): the new
// directory, the recordings folder that goes with it, and Claude Code's
// data moved from the old remote path to the new one on the same host.

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	wruntime "github.com/wailsapp/wails/v2/pkg/runtime"

	"session-workbench/internal/config"
	"session-workbench/internal/handover"
	"session-workbench/internal/idle"
	"session-workbench/internal/reclog"
	"session-workbench/internal/remote"
	"session-workbench/internal/session"
)

// DirChange is what changing a directory did: the change, and a note when
// the recordings folder could not move.
type DirChange struct {
	session.PathChange
	Note string `json:"note"`
}

// ChangeSessionDir gives the session another local directory (SPEC F16a);
// its recordings folder moves along. Claude Code's data is moved after,
// with MoveClaudeData.
func (a *App) ChangeSessionDir(id, dir string) (DirChange, error) {
	pc, err := a.sessions.ChangeDir(id, dir)
	if err != nil {
		return DirChange{}, err
	}
	return DirChange{PathChange: pc, Note: a.moveLogDir(pc)}, nil
}

// SaveHostMoving saves a host (as SaveHost) and returns its sessions whose
// paths changed; with move, sessions under the old local prefix move with
// it (SPEC F16a). Their recordings folders move along.
func (a *App) SaveHostMoving(oldName string, h config.Host, move bool) ([]DirChange, error) {
	pcs, err := a.sessions.SaveHostMoving(oldName, h, move)
	if err != nil {
		return nil, err
	}
	out := []DirChange{}
	for _, pc := range pcs {
		out = append(out, DirChange{PathChange: pc, Note: a.moveLogDir(pc)})
	}
	return out, nil
}

// moveLogDir moves a session's recordings and Q&A log folder to the name
// of its new directory; a note says why it stayed, "" when it moved or
// there was nothing to move.
func (a *App) moveLogDir(pc session.PathChange) string {
	base := a.recordBase()
	if base == "" {
		return ""
	}
	from, to := reclog.Dir(base, pc.OldHost, pc.OldLog), reclog.Dir(base, pc.NewHost, pc.NewLog)
	if from == to {
		return ""
	}
	if _, err := os.Stat(from); err != nil {
		return "" // no recordings yet
	}
	if _, err := os.Stat(to); err == nil {
		return fmt.Sprintf("the recordings stay in %s: %s exists already", from, to)
	}
	if err := os.MkdirAll(filepath.Dir(to), 0o755); err != nil {
		return fmt.Sprintf("the recordings stay in %s: %v", from, err)
	}
	if err := os.Rename(from, to); err != nil {
		return fmt.Sprintf("the recordings stay in %s: %v", from, err)
	}
	return ""
}

// MoveClaudeData moves Claude Code's data for the session from its old
// remote path (old_remote_path) to the current one on the same host, as
// Switch host does between hosts: with endOld it first ends the tmux
// session (still in the old folder), then fetches, renames, sends what the
// host lacks or has older and merges the ~/.claude.json entry; nothing is
// deleted. Progress goes out as "movedir:<id>" events. Without an old
// path (the share under the same path changed, e.g. NFS to a VM share)
// it looks for the data elsewhere: the session's last transcript, the
// only folder whose name ends in the path's, the new folder passed over.
func (a *App) MoveClaudeData(id string, endOld bool) (handover.Report, error) {
	var rep handover.Report
	r, err := a.sessions.Resolve(id)
	if err != nil {
		return rep, err
	}
	if r.Inactive {
		return rep, session.ErrInactive
	}
	if r.IsSSH() || r.Host.Kind == session.HostContainer {
		return rep, errors.New("this session has no Claude data on an agent host to move")
	}
	if a.dataDir == "" {
		return rep, errors.New("no data folder for the move's files")
	}
	out := eventWriter(func(s string) { wruntime.EventsEmit(a.ctx, "movedir:"+id, strings.ReplaceAll(s, "\n", "\r\n")) })
	if endOld && r.Tmux {
		fmt.Fprintf(out, "Ending tmux session %s on %s (it runs in the old folder)…\n", remote.TmuxName(id), r.Host.Name)
		if err := a.KillRemote(id); err != nil {
			return rep, err
		}
	}
	ctx, cancel := context.WithTimeout(a.ctx, 10*time.Minute)
	defer cancel()
	old := r.OldRemotePath
	if old == "" {
		old = r.RemotePath
	}
	from, err := remoteAbs(ctx, r.Host.SSHTarget, old)
	if err != nil {
		return rep, err
	}
	to, err := remoteAbs(ctx, r.Host.SSHTarget, r.RemotePath)
	if err != nil {
		return rep, err
	}
	// Claude files the project under its resolved folder (an automounted
	// share: /net/<host>/…), the old one maybe under a share gone by now.
	newSide, err := handover.Locate(ctx, handover.Side{Target: r.Host.SSHTarget, Path: to}, "", false, "")
	if err != nil {
		return rep, err
	}
	not := ""
	if r.OldRemotePath == "" {
		not = newSide.Folder
	}
	oldSide, err := handover.Locate(ctx, handover.Side{Target: r.Host.SSHTarget, Path: from}, idle.Dir()+"/"+id, true, not)
	if err != nil {
		return rep, err
	}
	if handover.Same(oldSide, newSide) {
		if r.OldRemotePath == "" {
			return rep, errors.New("no Claude data for this session found elsewhere on " + r.Host.Name)
		}
	} else {
		stage := filepath.Join(a.dataDir, "handover", id)
		rep, err = handover.Switch(ctx, oldSide, newSide, stage, out)
		if err != nil {
			return rep, err
		}
	}
	if r.OldRemotePath != "" {
		if err := a.sessions.LetOldPath(id); err != nil {
			return rep, err
		}
	}
	where := to
	if newSide.Real != "" {
		where = newSide.Real
	}
	fmt.Fprintf(out, "Claude's data for %s is filed under %s now.\n", r.Name, where)
	return rep, nil
}

// LetOldPath forgets the old remote path without moving anything.
func (a *App) LetOldPath(id string) error { return a.sessions.LetOldPath(id) }
