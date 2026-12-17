#!/usr/bin/env bash
# Builds the two extra bundles the EFT-stage e2e tests run against, from the REAL course content:
#   dist-real: the normal build (what the live site gets).
#   dist-eft:  the same, with test-only review rows that register EFT module 1, as if the owner had reviewed it.
#   dist-hans: the same, but with the real zh-Hans rows removed and only foundations module 1 registered (the gate for generated Simplified Chinese open).
#   dist-person: real content with test-only review rows for the ethics module, and the prologue, the studio, deliberate
#                practice and growth switched on: the person-centred screens as students would see them once opened.
# Run after the main build. Leaves public/content holding the last of these.
set -euo pipefail

# The test-only review rows must carry each module's CURRENT version, or they stop matching when a module's version changes.
ver() { grep -m1 '^version:' "content/$1/stages/$2/$3/module.yaml" | awk '{print $2}'; }
INTAKE_HANT=$(ver zh-Hant foundations intake)
EFT1_EN=$(ver en eft eft-attunement)
EFT1_HANT=$(ver zh-Hant eft eft-attunement)

CONTENT_DIR=content npm run content --silent
npx vite build --outDir dist-real --emptyOutDir

rm -rf .e2e-eft

rm -rf .e2e-hans
cp -r content .e2e-hans
sed -i '/| zh-Hans |/d' .e2e-hans/REVIEW.md  # the gate test: only module 1 registered
printf '| intake | zh-Hans | %s | 2026-01-01 |\n' "$INTAKE_HANT" >> .e2e-hans/REVIEW.md
CONTENT_DIR=.e2e-hans npm run content --silent
npx vite build --outDir dist-hans --emptyOutDir
rm -rf .e2e-hans
cp -r content .e2e-eft
printf '| eft-attunement | en | %s | 2026-01-01 |\n| eft-attunement | zh-Hant | %s | 2026-01-01 |\n' "$EFT1_EN" "$EFT1_HANT" >> .e2e-eft/REVIEW.md
CONTENT_DIR=.e2e-eft npm run content --silent
npx vite build --outDir dist-eft --emptyOutDir
rm -rf .e2e-eft

rm -rf .e2e-hans
cp -r content .e2e-hans
sed -i '/| zh-Hans |/d' .e2e-hans/REVIEW.md  # the gate test: only module 1 registered
printf '| intake | zh-Hans | %s | 2026-01-01 |\n' "$INTAKE_HANT" >> .e2e-hans/REVIEW.md
CONTENT_DIR=.e2e-hans npm run content --silent
npx vite build --outDir dist-hans --emptyOutDir
rm -rf .e2e-hans

ETHICS_EN=$(ver en foundations ethics)
ETHICS_HANT=$(ver zh-Hant foundations ethics)
rm -rf .e2e-person
cp -r content .e2e-person
printf '| ethics | en | %s | 2026-01-01 |\n| ethics | zh-Hant | %s | 2026-01-01 |\n' "$ETHICS_EN" "$ETHICS_HANT" >> .e2e-person/REVIEW.md
CONTENT_DIR=.e2e-person npm run content --silent
VITE_PRACTICE_PROLOGUE=true VITE_PRACTICE_DELIBERATE=true VITE_PRACTICE_STUDIO=true VITE_PRACTICE_GROWTH=true npx vite build --outDir dist-person --emptyOutDir
rm -rf .e2e-person
