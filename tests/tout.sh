#!/bin/bash
# bash tests/tout.sh : tous les tests, en même temps (environ 30 s). Dit lesquels ont raté.
cd "$(dirname "$0")/.." || exit 1
declare -A p
for t in parcours etats-unis premium chinoises attaque mise-a-jour heure; do node tests/$t.js > "/tmp/test-$t.txt" 2>&1 & p[$t]=$!; done
rate=0
for t in "${!p[@]}"; do wait "${p[$t]}" || rate=1; echo "== $t"; cat "/tmp/test-$t.txt"; done
exit $rate
