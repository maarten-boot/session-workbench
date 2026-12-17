#!/bin/bash
# Headless GUI test of ssh sessions (SPEC F2d): sessions with kind = "ssh"
# and no agent host. One without a local folder: its Local tab starts in
# the home folder, its Remote tab is a plain ssh login (no tmux) in its
# remote folder. One with a local folder and "keep it running": Local starts
# in that folder, Remote runs in tmux in the login's home. + → New SSH
# session… makes one from the machine alone, named after it, without a host.
# Needs `ssh localhost` without prompts and tmux.
# usage: xvfb-run -a -s "-screen 0 1400x900x24" scripts/gui-smoke-ssh.sh <binary> <outdir>
BIN=$1; OUT=$2; mkdir -p $OUT
. "$(dirname "$0")/smoke-lib.sh"
CFG=$OUT/config.toml
PROJ=$OUT/proj
mkdir -p $PROJ
cat >$CFG <<TOML
[[sessions]]
id = "s-sa"
name = "plain ssh"
kind = "ssh"
machine = "localhost"
remote_dir = "/var/tmp"
[[sessions]]
id = "s-sb"
name = "kept"
kind = "ssh"
machine = "localhost"
login = "$USER"
tmux = true
local_path = "$PROJ"
TOML
k() { xdotool key "$@"; sleep 0.5; }
shot() { import -window root $OUT/$1.png; }
menu() { sleep 0.3; for c in "$@"; do xdotool key "$c"; sleep 0.15; done; xdotool key Return; sleep 1.5; }
ssh -o BatchMode=yes localhost "tmux kill-session -t '=cw-s-sb'" 2>/dev/null
$BIN -config $CFG >>$OUT/app.log 2>&1 &
APP=$!
wait_window
sleep 4; xdotool windowactivate --sync $W 2>/dev/null
shot 1-ssh
# "plain ssh": tabs Local, Remote, Notes, Q&A (no Files, no Web).
xdotool type --delay 10 "pwd > $SW_OUT/a-local.txt"; k Return; sleep 1
expect "without a local folder Local starts in the home folder" "$HOME" "$(cat $SW_OUT/a-local.txt 2>&1)"
k ctrl+shift+2; sleep 4                                 # the second tab: Remote
shot 2-plain-remote
xdotool type --delay 10 'echo "tmux=[$TMUX] $(pwd)" > '"$SW_OUT/a-remote.txt"; k Return; sleep 1.5
expect "Remote: a plain ssh login in the remote folder" "tmux=[] /var/tmp" "$(cat $SW_OUT/a-remote.txt 2>&1)"
check "no tmux session for it" bash -c "! ssh -o BatchMode=yes localhost \"tmux has-session -t '=cw-s-sa'\" 2>/dev/null"
# "kept": a local folder (Local, Files, Remote, …) and keep it running.
k ctrl+alt+2; sleep 2
xdotool type --delay 10 "pwd > $SW_OUT/b-local.txt"; k Return; sleep 1
expect "with a local folder Local starts there" "$PROJ" "$(cat $SW_OUT/b-local.txt 2>&1)"
k ctrl+shift+3; sleep 4                                 # the third tab: Remote
shot 3-kept-remote
check "keep it running: a tmux session" has_tmux s-sb
xdotool type --delay 10 'pwd'; k Return; sleep 1
in_pane "its shell started in the login's home" s-sb "$HOME"
# + → New SSH session…: the machine alone; named after it; no host.
xdotool mousemove 281 67 click 1; menu Down             # the second item
shot 4-new-ssh
xdotool type --delay 10 'localhost'; sleep 1; k Return; sleep 2
shot 5-created
check "the new session is an ssh session" bash -c "[ \$(grep -c 'kind = \"ssh\"' $CFG) = 3 ]"
check "named after the machine" bash -c "grep -q 'name = \"localhost\"' $CFG"
check "no host in the config" bash -c "! grep -q '^ *host *=' $CFG && ! grep -q '\[\[hosts\]\]' $CFG"
alive
stop_app
ssh -o BatchMode=yes localhost "tmux kill-session -t '=cw-s-sb'" 2>/dev/null
finish
