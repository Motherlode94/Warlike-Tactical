#!/bin/bash
# usage: medrun.sh PORT DOSSIER ETIQUETTE [drapeaux] [N]  -> N parties, graines 11 à 10+N
N=${5:-30}; H=$((N/2))
(curl -s -o /dev/null localhost:$1 || (cd $2 && (python3 -m http.server $1 >/dev/null 2>&1 &))); sleep 1
timeout 2400 python3 $(dirname $0)/med_stats.py $(seq -s, 11 $((10+H))) $1 "$4" /tmp/m4a_$3.out &
timeout 2400 python3 $(dirname $0)/med_stats.py $(seq -s, $((11+H)) $((10+N))) $1 "$4" /tmp/m4b_$3.out
wait
python3 $(dirname $0)/med_sum.py $3
