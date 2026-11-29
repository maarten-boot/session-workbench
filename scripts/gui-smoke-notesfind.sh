#!/bin/bash
# Headless GUI test of find and replace in the Notes tab (SPEC N1e): the app's
# Find key and Ctrl+F open the bar; Replace all with case sensitive (partial
# words), whole word, and regex; the page is saved with the result; Esc
# closes the bar; in the notes for all sessions too, where Esc closes the bar
# before the page.
# usage: xvfb-run -a -s "-screen 0 1400x900x24" scripts/gui-smoke-notesfind.sh <binary> <outdir>
BIN=$1; OUT=$2; mkdir -p $OUT; rm -rf $OUT/notes
. "$(dirname "$0")/smoke-lib.sh"
CFG=$OUT/config.toml
cat >$CFG <<TOML
[[hosts]]
name = "local"
ssh_target = "localhost"
[[sessions]]
id = "s-nf1"
name = "find"
host = "local"
local_path = "/tmp"
start_mode = "shell"
TOML
N=$OUT/notes/s-nf1; mkdir -p $N
printf 'apple Apple APPLE\npineapple applesauce\nitem1 item22 itemX\n' >$N/Home.md
k() { xdotool key "$@"; sleep 0.5; }
type() { xdotool type --delay 15 -- "$1"; }
shot() { import -window root $OUT/$1.png; }
$BIN -config $CFG >>$OUT/app.log 2>&1 &
APP=$!
wait_window
sleep 3; xdotool windowactivate --sync $W 2>/dev/null
k ctrl+alt+1; k ctrl+shift+4; sleep 1.5
xdotool mousemove 800 500 click 1; sleep 0.5      # into the text
k ctrl+shift+f; sleep 0.5                         # the app's Find key
shot 1-bar
k Escape
shot 2-closed
# The bar's fields in order: Find, Next, Previous, All, Case sensitive, Regex,
# Whole word, Replace with, Replace, Replace all, Close.
tabs() { for i in $(seq $1); do xdotool key Tab; sleep 0.15; done; }
# 1. Case sensitive, partial words: apple → pear.
k ctrl+f; type "apple"
tabs 4; k space                                   # Case sensitive on
tabs 3; type "pear"
tabs 2; k space; sleep 0.5                        # Replace all
shot 3-case
# 2. Whole word, any case: APPLE → fruit.
k ctrl+f; type "APPLE"                            # Ctrl+F selects the old search
tabs 4; k space                                   # Case sensitive off
tabs 2; k space                                   # Whole word on
tabs 1; k ctrl+a; type "fruit"
tabs 2; k space; sleep 0.5
shot 4-word
# 3. Regex: item\d+ → n.
k ctrl+f; type 'item\d+'
tabs 5; k space                                   # Regex on
tabs 1; k space                                   # Whole word off
tabs 1; k ctrl+a; type "n"
tabs 2; k space; sleep 0.5
shot 5-regex
k Escape; sleep 0.3
shot 6-done
k ctrl+shift+1; sleep 1                           # switching away saves
# Notes for all sessions: the bar there too; its Esc closes the bar, not the page.
k ctrl+shift+m; sleep 1.5
xdotool mousemove 800 500 click 1; sleep 0.5
shot 7-app-notes
k ctrl+f; sleep 0.5
shot 8-app-bar
k Escape; sleep 0.5
shot 9-app-bar-closed
k Escape; sleep 0.8                               # now Esc closes the page
shot 10-page-closed
alive
stop_app
check "the app's Find key opens the bar, Esc closes it" bash -c "[ \"\$(compare -metric AE $OUT/1-bar.png $OUT/2-closed.png null: 2>&1 | cut -d' ' -f1)\" != 0 ]"
differ() { [ "$(compare -metric AE $OUT/$1.png $OUT/$2.png null: 2>&1 | cut -d' ' -f1)" != 0 ]; }
check "notes for all sessions: Ctrl+F opens the bar" differ 7-app-notes 8-app-bar
check "its Esc closes only the bar" bash -c "$(declare -f differ); OUT=$OUT; ! differ 7-app-notes 9-app-bar-closed"
check "the next Esc closes the page" differ 9-app-bar-closed 10-page-closed
expect "case sensitive, whole word and regex replacements saved" $'pear fruit fruit\npinepear pearsauce\nn n itemX' "$(cat $N/Home.md)"
finish
