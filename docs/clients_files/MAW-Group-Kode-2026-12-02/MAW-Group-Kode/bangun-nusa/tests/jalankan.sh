#!/bin/sh
# Jalankan uji Bangun Nusa dengan database lokal baru.
cd "$(dirname "$0")/.."
pkill -f "wrangler dev --port 8790" 2>/dev/null; sleep 2
rm -rf .wrangler/state
npx wrangler d1 migrations apply bangun-nusa-db --local >/dev/null 2>&1
(npx wrangler dev --port 8790 --inspector-port 9240 >/tmp/bn.log 2>&1 &)
for i in $(seq 1 30); do sleep 2; grep -q "Ready on" /tmp/bn.log && break; done
node tests/uji-bn.mjs; s=$?
pkill -f "wrangler dev --port 8790"
exit $s
