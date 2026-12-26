#!/bin/sh
# dev build
cd "$(dirname "$0")/.." && npx esbuild src/main.js --bundle --format=iife --target=es2020 --outfile=game.js 2>&1 | grep -iA6 "error\|warning"
true
