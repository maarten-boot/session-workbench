package handover

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"
)

func TestEncode(t *testing.T) {
	for in, want := range map[string]string{
		"/home/ann/src/app":                "-home-ann-src-app",
		"/net/192.168.122.1/home/x/my_dev": "-net-192-168-122-1-home-x-my-dev",
	} {
		if got := Encode(in); got != want {
			t.Errorf("%s: %s, want %s", in, got, want)
		}
	}
}

func write(t *testing.T, p, s string, mtime time.Time) {
	t.Helper()
	os.MkdirAll(filepath.Dir(p), 0o700)
	if err := os.WriteFile(p, []byte(s), 0o600); err != nil {
		t.Fatal(err)
	}
	os.Chtimes(p, mtime, mtime)
}

// TestChanges: missing or older on the other side goes; as new or newer
// there stays.
func TestChanges(t *testing.T) {
	from, to := t.TempDir(), t.TempDir()
	old, now := time.Now().Add(-time.Hour), time.Now()
	write(t, filepath.Join(from, "a.jsonl"), "new", now)
	write(t, filepath.Join(to, "a.jsonl"), "old", old)
	write(t, filepath.Join(from, "b.jsonl"), "same", old)
	write(t, filepath.Join(to, "b.jsonl"), "same", old)
	write(t, filepath.Join(from, "c.jsonl"), "older here", old)
	write(t, filepath.Join(to, "c.jsonl"), "newer there", now)
	write(t, filepath.Join(from, "memory", "MEMORY.md"), "m", now)
	got, err := Changes(from, to)
	if err != nil || strings.Join(got, ",") != "a.jsonl,memory/MEMORY.md" {
		t.Errorf("%v %v", got, err)
	}
	if got, err := Changes(filepath.Join(from, "none"), to); err != nil || len(got) != 0 {
		t.Errorf("no folder: %v %v", got, err)
	}
}

// TestMergeConfig: the entry goes under the new path; the new host's own
// keys win, allowedTools are joined, trust is kept; other projects and
// top-level keys stay.
func TestMergeConfig(t *testing.T) {
	from := `{"projects":{"/w/app":{"allowedTools":["Bash(make)","Read"],"hasTrustDialogAccepted":true,"mcpServers":{"x":{}},"lastCost":1.5}}}`
	to := `{"numStartups":7,"projects":{"/h/app":{"allowedTools":["Read","Edit"],"hasTrustDialogAccepted":false,"lastCost":0.25},"/h/other":{"a":1}}}`
	b, changed, err := MergeConfig([]byte(from), []byte(to), "/w/app", "/h/app")
	if err != nil || !changed {
		t.Fatalf("%v %v", changed, err)
	}
	var m map[string]any
	json.Unmarshal(b, &m)
	p := m["projects"].(map[string]any)
	e := p["/h/app"].(map[string]any)
	if got, _ := json.Marshal(e["allowedTools"]); string(got) != `["Read","Edit","Bash(make)"]` {
		t.Errorf("allowedTools %s", got)
	}
	if e["hasTrustDialogAccepted"] != true || e["lastCost"] != 0.25 || e["mcpServers"] == nil {
		t.Errorf("entry %v", e)
	}
	if p["/h/other"] == nil || m["numStartups"] != 7.0 || p["/w/app"] != nil {
		t.Errorf("rest %v", m)
	}
	if !strings.Contains(string(b), `"numStartups": 7`) {
		t.Errorf("numbers as written: %s", b)
	}
	// Again: nothing new.
	if _, changed, _ := MergeConfig([]byte(from), b, "/w/app", "/h/app"); changed {
		t.Error("changed twice")
	}
	// No file on the new host; no entry on the old one.
	if b, changed, err := MergeConfig([]byte(from), nil, "/w/app", "/w/app"); err != nil || !changed || !strings.Contains(string(b), `"/w/app"`) {
		t.Errorf("no file: %s %v %v", b, changed, err)
	}
	if _, changed, err := MergeConfig([]byte(`{"projects":{}}`), []byte(to), "/w/app", "/h/app"); changed || err != nil {
		t.Errorf("no entry: %v %v", changed, err)
	}
	if _, _, err := MergeConfig([]byte(`{bad`), nil, "/a", "/a"); err == nil {
		t.Error("bad JSON accepted")
	}
}

// TestSSHSwitch moves a project's state between two homes on one ssh
// target (two "hosts"), with different project paths. Run with
// SW_SSH_TARGET=localhost (make test-ssh).
func TestSSHSwitch(t *testing.T) {
	target := os.Getenv("SW_SSH_TARGET")
	if target == "" || runtime.GOOS == "windows" {
		t.Skip("set SW_SSH_TARGET (e.g. localhost)")
	}
	work, home := t.TempDir(), t.TempDir()
	old, now := time.Now().Add(-time.Hour), time.Now()
	wp := filepath.Join(work, ".claude", "projects", Encode("/work/app"))
	hp := filepath.Join(home, ".claude", "projects", Encode("/home/app"))
	write(t, filepath.Join(wp, "s1.jsonl"), "conversation one", now)
	write(t, filepath.Join(wp, "s2.jsonl"), "older at work", old)
	write(t, filepath.Join(wp, "s1", "tool-results", "r.txt"), "result", now)
	write(t, filepath.Join(wp, "memory", "MEMORY.md"), "- remember", now)
	write(t, filepath.Join(hp, "s2.jsonl"), "newer at home", now)
	write(t, filepath.Join(hp, "s3.jsonl"), "only at home", now)
	write(t, filepath.Join(work, ".claude.json"), `{"projects":{"/work/app":{"allowedTools":["Bash(make)"],"hasTrustDialogAccepted":true}}}`, now)
	write(t, filepath.Join(home, ".claude.json"), `{"userID":"h","projects":{}}`, now)
	var log strings.Builder
	rep, err := Switch(context.Background(), Side{Target: target, Home: work, Path: "/work/app"},
		Side{Target: target, Home: home, Path: "/home/app"}, filepath.Join(t.TempDir(), "stage"), &log)
	if err != nil {
		t.Fatalf("%v\n%s", err, log.String())
	}
	if !rep.Found || rep.Files != 3 || rep.Conversations != 1 || rep.Memory != 1 || !rep.Config {
		t.Errorf("report %+v", rep)
	}
	read := func(p string) string { b, _ := os.ReadFile(p); return string(b) }
	if read(filepath.Join(hp, "s1.jsonl")) != "conversation one" || read(filepath.Join(hp, "memory", "MEMORY.md")) != "- remember" ||
		read(filepath.Join(hp, "s1", "tool-results", "r.txt")) != "result" {
		t.Error("not copied")
	}
	if read(filepath.Join(hp, "s2.jsonl")) != "newer at home" || read(filepath.Join(hp, "s3.jsonl")) != "only at home" {
		t.Error("the newer or only copy at home was replaced")
	}
	if fi, err := os.Stat(filepath.Join(hp, "s1.jsonl")); err != nil || !fi.ModTime().Truncate(time.Second).Equal(now.Truncate(time.Second)) {
		t.Errorf("mtime not kept: %v", fi)
	}
	cfg := read(filepath.Join(home, ".claude.json"))
	if !strings.Contains(cfg, `"/home/app"`) || !strings.Contains(cfg, "Bash(make)") || !strings.Contains(cfg, `"userID": "h"`) {
		t.Errorf("config:\n%s", cfg)
	}
	if fi, _ := os.Stat(filepath.Join(home, ".claude.json")); fi.Mode().Perm() != 0o600 {
		t.Errorf("config mode %v", fi.Mode())
	}
	// Again: nothing new to send.
	if rep, err := Switch(context.Background(), Side{Target: target, Home: work, Path: "/work/app"},
		Side{Target: target, Home: home, Path: "/home/app"}, filepath.Join(t.TempDir(), "stage"), &log); err != nil || rep.Files != 0 || rep.Config {
		t.Errorf("second switch %+v %v", rep, err)
	}
}

// TestSSHMoveDir moves a project's state to another path in the same home
// (SPEC F16a: Change directory… on one host). Run with
// SW_SSH_TARGET=localhost (make test-ssh).
func TestSSHMoveDir(t *testing.T) {
	target := os.Getenv("SW_SSH_TARGET")
	if target == "" || runtime.GOOS == "windows" {
		t.Skip("set SW_SSH_TARGET (e.g. localhost)")
	}
	home := t.TempDir()
	now := time.Now()
	op := filepath.Join(home, ".claude", "projects", Encode("/net/nfs/app"))
	np := filepath.Join(home, ".claude", "projects", Encode("/home/me/share/app"))
	write(t, filepath.Join(op, "s1.jsonl"), "conversation one", now)
	write(t, filepath.Join(op, "memory", "MEMORY.md"), "- remember", now)
	write(t, filepath.Join(home, ".claude.json"),
		`{"userID":"u","projects":{"/net/nfs/app":{"allowedTools":["Bash(make)"],"hasTrustDialogAccepted":true}}}`, now)
	var log strings.Builder
	rep, err := Switch(context.Background(), Side{Target: target, Home: home, Path: "/net/nfs/app"},
		Side{Target: target, Home: home, Path: "/home/me/share/app"}, filepath.Join(t.TempDir(), "stage"), &log)
	if err != nil {
		t.Fatalf("%v\n%s", err, log.String())
	}
	if !rep.Found || rep.Files != 2 || rep.Conversations != 1 || rep.Memory != 1 || !rep.Config {
		t.Errorf("report %+v", rep)
	}
	read := func(p string) string { b, _ := os.ReadFile(p); return string(b) }
	if read(filepath.Join(np, "s1.jsonl")) != "conversation one" || read(filepath.Join(np, "memory", "MEMORY.md")) != "- remember" {
		t.Error("not moved to the new path")
	}
	if read(filepath.Join(op, "s1.jsonl")) != "conversation one" {
		t.Error("the old folder was not kept")
	}
	cfg := read(filepath.Join(home, ".claude.json"))
	if !strings.Contains(cfg, `"/home/me/share/app"`) || !strings.Contains(cfg, `"/net/nfs/app"`) ||
		strings.Count(cfg, "Bash(make)") != 2 || !strings.Contains(cfg, `"userID": "u"`) {
		t.Errorf("config:\n%s", cfg)
	}
}

// TestLocated: the last transcript's folder first, then the resolved and
// the given path's, the only name ending in the path's when guessing, else
// where claude will file it (SPEC F16a, automounted shares).
func TestLocated(t *testing.T) {
	s := Side{Path: "/home/me/app"}
	for _, c := range []struct {
		out          string
		guess        bool
		real, folder string
		not          string
	}{
		{"R\t/net/h/home/me/app\nT\t-old\nD\t-net-h-home-me-app\n", true, "/net/h/home/me/app", "-old", ""},
		{"R\t/net/h/home/me/app\nD\t-net-h-home-me-app\nD\t-home-me-app\n", true, "/net/h/home/me/app", "-net-h-home-me-app", ""},
		{"R\t/home/me/app\nD\t-home-me-app\n", true, "", "-home-me-app", ""},
		{"R\t\nS\t-net-h-home-me-app\n", true, "", "-net-h-home-me-app", ""},
		{"R\t\nS\t-net-h-home-me-app\n", false, "", "-home-me-app", ""},
		{"R\t\nS\t-net-a-home-me-app\nS\t-net-b-home-me-app\n", true, "", "-home-me-app", ""},
		{"R\t/vm/app\r\n", false, "/vm/app", "-vm-app", ""},
		// The share replaced under the same path: the new folder passed over.
		{"R\t/home/me/app\nT\t-home-me-app\nD\t-home-me-app\nS\t-net-h-home-me-app\nS\t-home-me-app\n", true, "", "-net-h-home-me-app", "-home-me-app"},
		{"R\t/home/me/app\nD\t-home-me-app\nS\t-home-me-app\n", true, "", "-home-me-app", "-home-me-app"},
	} {
		got := located(s, c.out, c.guess, c.not)
		if got.Real != c.real || got.Folder != c.folder {
			t.Errorf("%q guess %v: real %q folder %q, want %q %q", c.out, c.guess, got.Real, got.Folder, c.real, c.folder)
		}
	}
}

// TestConfigKeys: the old entry is the one Claude filed (its encoded name
// the folder's, Real, Path, or the only one ending in Path); the new one
// is the host's own matching the folder, else the resolved path.
func TestConfigKeys(t *testing.T) {
	from := Side{Path: "/home/me/app", Folder: "-net-h-home-me-app"}
	cfg := []byte(`{"projects":{"/net/h/home/me/app":{},"/home/me/other":{}}}`)
	if k := from.key(projects(must(t, cfg))); k != "/net/h/home/me/app" {
		t.Errorf("by folder: %q", k)
	}
	if k := (Side{Path: "/home/me/app"}).key(projects(must(t, cfg))); k != "/net/h/home/me/app" {
		t.Errorf("by suffix: %q", k)
	}
	two := []byte(`{"projects":{"/net/a/home/me/app":{},"/net/b/home/me/app":{}}}`)
	if k := (Side{Path: "/home/me/app"}).key(projects(must(t, two))); k != "" {
		t.Errorf("two by suffix: %q", k)
	}
	if k := (Side{Path: "/home/me/app", Real: "/net/b/home/me/app"}).key(projects(must(t, two))); k != "/net/b/home/me/app" {
		t.Errorf("by Real: %q", k)
	}
	to := Side{Path: "/home/me/app", Real: "/vm/app"}
	if f, n := configKeys(cfg, nil, from, to); f != "/net/h/home/me/app" || n != "/vm/app" {
		t.Errorf("keys %q %q", f, n)
	}
	if _, n := configKeys(cfg, []byte(`{"projects":{"/vm//app":{}}}`), from, Side{Path: "/vm/app", Folder: "-vm--app"}); n != "/vm//app" {
		t.Errorf("own key %q", n)
	}
}

func must(t *testing.T, b []byte) map[string]any {
	t.Helper()
	m, err := decode(b)
	if err != nil {
		t.Fatal(err)
	}
	return m
}

// TestSSHLocate: Claude's data under an automounted share's resolved path
// moves to a new path; found by the session's last transcript when the
// share is gone, or by the name ending in the path's (make test-ssh).
func TestSSHLocate(t *testing.T) {
	target := os.Getenv("SW_SSH_TARGET")
	if target == "" || runtime.GOOS == "windows" {
		t.Skip("set SW_SSH_TARGET (e.g. localhost)")
	}
	ctx := context.Background()
	home, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	real := filepath.Join(home, "net", "srv", "share", "app")
	os.MkdirAll(real, 0o755)
	link := filepath.Join(home, "share")
	if err := os.Symlink(filepath.Join(home, "net", "srv", "share"), link); err != nil {
		t.Fatal(err)
	}
	old := filepath.Join(link, "app")
	newDir := filepath.Join(home, "vm", "app")
	os.MkdirAll(newDir, 0o755)
	now := time.Now()
	op := filepath.Join(home, ".claude", "projects", Encode(real))
	write(t, filepath.Join(op, "s1.jsonl"), "conversation one", now)
	write(t, filepath.Join(home, ".claude.json"), `{"projects":{"`+real+`":{"allowedTools":["Bash(make)"]}}}`, now)

	from, err := Locate(ctx, Side{Target: target, Home: home, Path: old}, "", true, "")
	if err != nil || from.Real != real || from.Folder != Encode(real) {
		t.Fatalf("resolved: %+v %v", from, err)
	}
	to, err := Locate(ctx, Side{Target: target, Home: home, Path: newDir}, "", false, "")
	if err != nil || to.Folder != Encode(newDir) || Same(from, to) {
		t.Fatalf("new side: %+v %v", to, err)
	}
	var log strings.Builder
	rep, err := Switch(ctx, from, to, filepath.Join(t.TempDir(), "stage"), &log)
	if err != nil {
		t.Fatalf("%v\n%s", err, log.String())
	}
	b, _ := os.ReadFile(filepath.Join(home, ".claude", "projects", Encode(newDir), "s1.jsonl"))
	cfg, _ := os.ReadFile(filepath.Join(home, ".claude.json"))
	if rep.Conversations != 1 || !rep.Config || string(b) != "conversation one" || strings.Count(string(cfg), "Bash(make)") != 2 {
		t.Errorf("report %+v, moved %q, config %s\n%s", rep, b, cfg, log.String())
	}

	// The share gone: the session's hook state names the last transcript.
	os.Remove(link)
	state := filepath.Join(home, "state")
	write(t, state, "busy\n{\"transcript_path\":\""+filepath.Join(op, "s1.jsonl")+"\"}\n", now)
	if s, err := Locate(ctx, Side{Target: target, Home: home, Path: old}, state, true, ""); err != nil || s.Folder != Encode(real) || s.Real != "" {
		t.Errorf("by transcript: %+v %v", s, err)
	}
	// No state either: the only folder whose name ends in the path's.
	gone := "/sw-gone-" + filepath.Base(home) + "/app"
	sp := filepath.Join(home, ".claude", "projects", Encode("/net/10.0.0.1"+gone))
	os.MkdirAll(sp, 0o700)
	if s, err := Locate(ctx, Side{Target: target, Home: home, Path: gone}, "", true, ""); err != nil || s.Folder != filepath.Base(sp) {
		t.Errorf("by suffix: %+v %v", s, err)
	}
	if s, err := Locate(ctx, Side{Target: target, Home: home, Path: gone}, "", false, ""); err != nil || s.Folder != Encode(gone) {
		t.Errorf("no guess: %+v %v", s, err)
	}
}
