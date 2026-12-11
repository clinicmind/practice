#!/usr/bin/env bash
# Builds the two extra bundles the EFT-stage e2e tests run against, from the REAL course content:
#   dist-real: the normal build (what the live site gets).
#   dist-eft:  the same, with test-only review rows that register EFT module 1, as if the owner had reviewed it.
#   dist-hans: the same, but with the real zh-Hans rows removed and only foundations module 1 registered (the gate for generated Simplified Chinese open).
# Run after the main build. Leaves public/content holding the last of these.
set -euo pipefail

CONTENT_DIR=content npm run content --silent
npx vite build --outDir dist-real --emptyOutDir

rm -rf .e2e-eft

rm -rf .e2e-hans
cp -r content .e2e-hans
sed -i '/| zh-Hans |/d' .e2e-hans/REVIEW.md  # the gate test: only module 1 registered
printf '| intake | zh-Hans | 1.0.0 | 2026-01-01 |\n' >> .e2e-hans/REVIEW.md
CONTENT_DIR=.e2e-hans npm run content --silent
npx vite build --outDir dist-hans --emptyOutDir
rm -rf .e2e-hans
cp -r content .e2e-eft
printf '| eft-attunement | en | 1.0.0 | 2026-01-01 |\n| eft-attunement | zh-Hant | 1.0.0 | 2026-01-01 |\n' >> .e2e-eft/REVIEW.md
CONTENT_DIR=.e2e-eft npm run content --silent
npx vite build --outDir dist-eft --emptyOutDir
rm -rf .e2e-eft

rm -rf .e2e-hans
cp -r content .e2e-hans
sed -i '/| zh-Hans |/d' .e2e-hans/REVIEW.md  # the gate test: only module 1 registered
printf '| intake | zh-Hans | 1.0.0 | 2026-01-01 |\n' >> .e2e-hans/REVIEW.md
CONTENT_DIR=.e2e-hans npm run content --silent
npx vite build --outDir dist-hans --emptyOutDir
rm -rf .e2e-hans
