#!/bin/sh
# Uji lintas unit DAARP ↔ KENDALI ↔ TAJAMA (data lokal DAARP bersih).
W=/home/claude/kendali-natara-v2/node_modules/.bin/wrangler
pkill -f "wrangler dev"; sleep 2
cd /home/claude/daarp-website && rm -rf .wrangler/state && $W d1 migrations apply daarp-db --local >/dev/null 2>&1
cd /home/claude/kendali-natara-v2 && DB=$(node -e "console.log(JSON.parse(require('fs').readFileSync('wrangler.jsonc','utf8').replace(/^\s*\/\/.*$/gm,'')).d1_databases[0].database_name)") && $W d1 execute $DB --local --command "DELETE FROM app_records WHERE collection IN ('drawing_requests')" >/dev/null 2>&1
cd /home/claude/tajama-website && $W d1 execute $(grep -m1 database_name wrangler.toml | cut -d'"' -f2) --local --command "DROP TABLE IF EXISTS drawing_requests" >/dev/null 2>&1
cd /home/claude/daarp-website && (nohup $W dev --port 8801 --inspector-port 9244 >/tmp/daarp.log 2>&1 &)
cd /home/claude/tajama-website && (nohup $W dev --port 8797 --inspector-port 9243 >/tmp/tjm.log 2>&1 &)
cd /home/claude/kendali-natara-v2 && (nohup $W dev --port 8788 --inspector-port 9242 --compatibility-date 2026-09-18 >/tmp/k.log 2>&1 &)
for i in $(seq 1 40); do sleep 2; grep -q "Ready on" /tmp/daarp.log && grep -q "Ready on" /tmp/tjm.log && grep -q "Ready on" /tmp/k.log && break; done; sleep 3
cd /home/claude/tests && timeout 300 node uji-daarp.mjs; s=$?
pkill -f "wrangler dev"
exit $s
