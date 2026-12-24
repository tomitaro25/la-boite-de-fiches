#!/bin/bash
# Porneste aplicatia local si ruleaza toate testele, 6 deodata. Iesire 0 = totul bine.
# Are nevoie de node cu playwright si de python3.
cd "$(dirname "$0")" || exit 1
mkdir -p out
python3 -m http.server 8147 -d .. >/dev/null 2>&1 & srv=$!
trap 'kill $srv' EXIT
sleep 1
export APP_URL=${APP_URL:-http://localhost:8147/index.html}
ls [0-9][0-9]-*.js | xargs -P6 -I{} sh -c 'timeout 110 node {} > out/{}.log 2>&1; r=$?; echo "{} iesire $r, OK: $(grep -c ^OK out/{}.log)"; grep "^BUG\|^ESEC" out/{}.log | cut -c1-500; exit $r'
