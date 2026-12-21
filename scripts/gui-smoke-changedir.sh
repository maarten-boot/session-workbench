#!/bin/bash
# Headless GUI test of changing a session's directory (SPEC F16a): session
# menu → Change directory… gives it another directory, keeping its id and
# notes; the follow-up window moves Claude Code's data (conversation,
# memory) to the folder for the new path and ends the tmux session in the
# old one (the Remote tab starts a new one in the new folder); the Local tab starts again in the new directory. Then Edit host…
# with a new local and remote prefix, Move: the session goes along to the
# same folder under the new prefix, and Claude's data follows again.
# Last the share under the same path changes (an automount's /net/… name
# before): Move Claude's data here… finds the only folder named like the
# path and files it under the path.
# The "host" is localhost and shares this user's ~/.claude: the test makes
# and removes only its own project folders there; ~/.claude.json is read,
# never written (a test path has no entry in it).
# usage: xvfb-run -a -s "-screen 0 1400x900x24" scripts/gui-smoke-changedir.sh <binary> <outdir>
BIN=$1; OUT=$2; mkdir -p $OUT
. "$(dirname "$0")/smoke-lib.sh"
ID=s-cd$$
rm -rf $OUT/nfs $OUT/share
mkdir -p $OUT/nfs/app $OUT/nfs/app2 $OUT/share/app2 $OUT/notes/$ID
CFG=$OUT/config.toml
cat >$CFG <<TOML
[[hosts]]
name = "vm"
ssh_target = "localhost"
local_prefix = "$OUT/nfs"
remote_prefix = "$OUT/nfs"
[[sessions]]
id = "$ID"
name = "moving"
host = "vm"
local_path = "$OUT/nfs/app"
start_mode = "shell"
TOML
enc() { printf '%s' "$1" | sed 's/[^A-Za-z0-9]/-/g'; }
P1=$HOME/.claude/projects/$(enc $OUT/nfs/app)
P2=$HOME/.claude/projects/$(enc $OUT/nfs/app2)
P3=$HOME/.claude/projects/$(enc $OUT/share/app2)
P4=$HOME/.claude/projects/$(enc /net/sw-smoke$OUT/share/app2)
mkdir -p $P1/memory
echo '{"type":"user","message":"hello"}' >$P1/conv1.jsonl
echo '- remembered' >$P1/memory/MEMORY.md
cleanup() { rm -rf "$P1" "$P2" "$P3" "$P4"; tmux kill-session -t "=cw-$ID" 2>/dev/null; }
trap cleanup EXIT
k() { xdotool key "$@"; sleep 0.6; }
shot() { import -window root $OUT/$1.png; }
click() { xdotool mousemove $1 $2 click ${3:-1}; sleep ${4:-1}; }
menu() { sleep 0.3; for c in "$@"; do xdotool key "$c"; sleep 0.15; done; xdotool key Return; sleep 2; }
field() { awk -F'"' -v k="$1" '/^\[\[sessions\]\]/{s=1} s && $0 ~ "^ *"k" =" {print $2}' $CFG; }
$BIN -config $CFG >>$OUT/app.log 2>&1 &
APP=$!
wait_window
sleep 3; xdotool windowactivate --sync $W 2>/dev/null
k ctrl+shift+3; sleep 4                                 # Remote: its tmux session in the old folder
check "the tmux session runs" has_tmux $ID

# Change directory…: the new directory, then the follow-up window.
click 114 131 3; menu c                                 # session menu → Change directory…
shot 1-changedir
k ctrl+a; xdotool type --delay 5 "$OUT/nfs/app2"; k Return; sleep 2
shot 2-moveclaude
expect "the session's directory changed" "$OUT/nfs/app2" "$(field local_path)"
expect "the old remote path is kept until the move" "$OUT/nfs/app" "$(field old_remote_path)"
k Return; sleep 5                                       # Move Claude's data (ending the tmux session first)
shot 3-moved
check "the conversation moved to the new path's folder" test -f $P2/conv1.jsonl
check "the memory moved along" grep -q remembered $P2/memory/MEMORY.md
check "the old folder is kept" test -f $P1/conv1.jsonl
expect "no old remote path left" "" "$(field old_remote_path)"
check "the session kept its id" grep -q "id = \"$ID\"" $CFG
# The Remote tab is on screen: it reconnects at once, in a new tmux session in the new folder.
expect "the tmux session in the old folder ended; the new one is in the new folder" "$OUT/nfs/app2" \
    "$(tmux display -p -t "=cw-$ID:" '#{pane_start_path}' 2>&1)"
k ctrl+shift+1; sleep 2                                 # Local: started again in the new directory
xdotool type --delay 10 "pwd > $SW_OUT/local.txt"; k Return; sleep 1
expect "the Local tab starts in the new directory" "$OUT/nfs/app2" "$(cat $SW_OUT/local.txt 2>&1)"

# Edit host…: new prefixes (NFS → a local share), Move: the session goes along.
click 100 103 3; k e Return; sleep 1                    # host heading → Edit host…
for i in 1 2 3 4 5 6 7; do k Tab; done                  # Name → … → Local prefix
k ctrl+a; xdotool type --delay 5 "$OUT/share"
k Tab; k Tab; k ctrl+a; xdotool type --delay 5 "$OUT/share"   # past Browse… → Remote prefix
shot 4-edit-host
k Return; sleep 1.5                                     # Save → "Move its session with the local prefix?"
shot 5-move-question
k Return; sleep 2                                       # Move → the follow-up window
shot 6-moveclaude-host
expect "the session moved with the prefix" "$OUT/share/app2" "$(field local_path)"
k Return; sleep 5                                       # Move Claude's data
shot 7-moved-host
check "Claude's data followed the host's new prefix" test -f $P3/conv1.jsonl
expect "no old remote path left after the host move" "" "$(field old_remote_path)"
k ctrl+shift+1; sleep 2                                 # Local: started again in the moved directory
xdotool type --delay 10 "pwd > $SW_OUT/local2.txt"; k Return; sleep 1
expect "the Local tab starts in the directory moved with the prefix" "$OUT/share/app2" "$(cat $SW_OUT/local2.txt 2>&1)"

# The same path, another share under it: Claude had filed it as /net/….
mkdir -p $P4
echo '{"type":"user","message":"from nfs"}' >$P4/conv2.jsonl
click 114 131 3; menu m                                 # session menu → Move Claude's data here…
shot 8-moveclaude-here
k Return; sleep 5                                       # Move Claude's data
shot 9-moved-here
check "Claude's data under the /net/… name moved to the path's folder" test -f $P3/conv2.jsonl
check "the /net/… folder is kept" test -f $P4/conv2.jsonl
alive
stop_app
finish
