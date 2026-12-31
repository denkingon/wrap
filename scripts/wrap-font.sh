#!/bin/sh
# Rebuild the heading font with only the characters the Wrap uses.
# Usage: scripts/wrap-font.sh path/to/NotoSansJP-Black.ttf   (needs: pip install fonttools brotli)
set -e
cd "$(dirname "$0")/.."
pyftsubset "$1" $(printf -- '--text-file=%s ' public/wrap/content.json public/wrap/*.js) --unicodes=U+20-7E --layout-features='palt,kern' --flavor=woff2 --output-file=public/wrap/black.woff2
