#!/bin/sh
# The whole suite, in independent parts, three or four at a time (about a minute).
cd "$(dirname "$0")/.." || exit 1
mkdir -p tests/out
fail=0
batch() {
  pids=""; i=0
  for c in "$@"; do i=$((i + 1)); node $c > tests/out/log_$i.txt 2>&1 & pids="$pids $!"; done
  i=0
  for p in $pids; do i=$((i + 1)); wait "$p" || fail=1; cut -c1-400 tests/out/log_$i.txt; done
}
batch "tests/pranks.mjs 1/3" "tests/pranks.mjs 2/3" "tests/pranks.mjs 3/3"
batch "tests/play.mjs" "tests/navcheck.mjs" "tests/small.mjs" "tests/menus.mjs"
batch "tests/bots.mjs 1 monkey 3 story autumn" "tests/bots.mjs 2 raccoon 3 rush winter" "tests/bots.mjs 3 raccoon 3 story spring 17.4"
[ $fail = 0 ] && echo "ALL GOOD" || echo "SOMETHING FAILED"
exit $fail
