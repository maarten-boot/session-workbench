#!/bin/bash
# Headless GUI test of the cost history (SPEC F18a): made-up transcripts with
# replies over the last 8 weeks (in the real ~/.claude/projects, removed
# afterwards; more in the last 4 weeks than the 4 before: rising) give the
# session's row in Settings → Cost small bars per week and "rising"; its
# button opens the history window (bars by day, week and month), which
# closes again over Settings.
# usage: xvfb-run -a -s "-screen 0 1400x900x24" scripts/gui-smoke-costhistory.sh <binary> <outdir>
BIN=$1; OUT=$2; mkdir -p $OUT
. "$(dirname "$0")/smoke-lib.sh"
A=s-ch$$
PROF=swcosth$$
mkdir -p $OUT/p1
PROJ=$HOME/.claude/projects/$(cd $OUT/p1 && pwd -P | sed 's/[^a-zA-Z0-9]/-/g')
cleanup() { rm -rf "$PROJ" "$HOME/.local/state/$PROF"; }
trap cleanup EXIT
mkdir -p "$PROJ"
# reply <id> <days ago> <output tokens>: a reply of opus that many days ago ($20 per million).
reply() {
	printf '{"parentUuid":"p","cwd":"%s","message":{"model":"claude-opus-5-5","id":"%s","type":"message","role":"assistant","content":[{"type":"text","text":"hi"}],"usage":{"input_tokens":0,"cache_creation_input_tokens":0,"cache_read_input_tokens":0,"output_tokens":%s}},"type":"assistant","timestamp":"%s"}\n' \
		"$OUT/p1" "$1" "$3" "$(date -u -d "$2 days ago 12:00" +%Y-%m-%dT%H:%M:%S.000Z)"
}
{
	for d in 50 44 38 31; do reply msg_o$d $d 50000; done        # the 4 weeks before: $1 each
	for d in 25 18 11 4 1; do reply msg_n$d $d 100000; done      # the last 4 weeks: $2 each
} >"$PROJ/conv.jsonl"
CFG=$OUT/config.toml
cat >$CFG <<TOML
[[hosts]]
name = "local"
ssh_target = "localhost"
[[sessions]]
id = "$A"
name = "history"
host = "local"
local_path = "$OUT/p1"
start_mode = "shell"
TOML
k() { xdotool key "$@"; sleep 0.6; }
shot() { xdotool mousemove 1330 840; sleep 0.8; import -window root $OUT/$1.png; }
SW_IDLE_TICK=3s $BIN -config $CFG -profile $PROF >>$OUT/app.log 2>&1 &
APP=$!
wait_window
sleep 3; xdotool windowactivate --sync $W 2>/dev/null; sleep 5
k ctrl+shift+comma; sleep 0.8
xdotool mousemove 330 399 click 1; sleep 1.5         # Cost (tabs on the left)
shot 1-cost-page
# accent <shot> <geometry>: how many pixels there have the bars' colour (#005fb8).
accent() { convert $OUT/$1.png -crop $2 +repage -fill black +opaque '#005fb8' -fill white -opaque '#005fb8' -format '%[fx:round(mean*w*h)]' info:; }
check "the row has bars for the weeks" test "$(accent 1-cost-page 80x24+790+385)" -gt 20
xdotool mousemove 880 397 click 1; sleep 1.5          # the row's bars and trend: the history
shot 2-history
check "the history window has bars by day, week and month" test "$(accent 2-history 760x700+320+100)" -gt 300
k Escape; sleep 0.8
shot 3-closed
# Where the charts were, Settings' text again (no bars); the focus is back
# on the row's button (its ring, checked by eye).
check "Esc closes it, back on Settings → Cost" test "$(accent 3-closed 640x300+380+460)" -lt 20
k Escape; sleep 0.5
alive
stop_app
finish
