#!/bin/sh
# Uji lintas unit ATI ↔ KENDALI ↔ Bangun Nusa dengan data lokal bersih (bagian ATI).
W=/home/claude/kendali-natara-v2/node_modules/.bin/wrangler
pkill -f "wrangler dev"; sleep 2
cd /home/claude/ati-website && rm -rf .wrangler/state && $W d1 migrations apply ati-db --local >/dev/null 2>&1
cd /home/claude/kendali-natara-v2 && DB=$(node -e "console.log(JSON.parse(require('fs').readFileSync('wrangler.jsonc','utf8').replace(/^\s*\/\/.*$/gm,'')).d1_databases[0].database_name)") && $W d1 execute $DB --local --command "DELETE FROM app_records WHERE collection IN ('tukang','ati_assessments','pelatihan','ati_field_issues','ati_issue_evaluations','ati_work_requests','daily_workers')" >/dev/null 2>&1
cd /home/claude/bangun-nusa && $W d1 execute bangun-nusa-db --local --command "DELETE FROM delivery_items WHERE delivery_id IN (SELECT d.id FROM deliveries d JOIN orders o ON o.id=d.order_id WHERE o.unit_kode='ATI'); DELETE FROM deliveries WHERE order_id IN (SELECT id FROM orders WHERE unit_kode='ATI'); DELETE FROM order_events WHERE order_id IN (SELECT id FROM orders WHERE unit_kode='ATI'); DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE unit_kode='ATI'); DELETE FROM internal_invoice_orders WHERE order_id IN (SELECT id FROM orders WHERE unit_kode='ATI'); DELETE FROM orders WHERE unit_kode='ATI'; UPDATE units SET app_url='http://127.0.0.1:8799' WHERE kode='ATI'" 2>&1 | grep -i error
cd /home/claude/bangun-nusa && (nohup $W dev --port 8790 --inspector-port 9240 >/tmp/bn.log 2>&1 &)
cd /home/claude/ati-website && (nohup $W dev --port 8799 --inspector-port 9241 >/tmp/ati.log 2>&1 &)
cd /home/claude/kendali-natara-v2 && (nohup $W dev --port 8788 --inspector-port 9242 --compatibility-date 2026-09-18 >/tmp/k.log 2>&1 &)
for i in $(seq 1 40); do sleep 2; grep -q "Ready on" /tmp/bn.log && grep -q "Ready on" /tmp/ati.log && grep -q "Ready on" /tmp/k.log && break; done; sleep 3
cd /home/claude/tests && timeout 300 node uji-ati.mjs; s=$?
pkill -f "wrangler dev"
exit $s
