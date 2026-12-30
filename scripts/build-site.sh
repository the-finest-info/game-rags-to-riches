#!/usr/bin/env bash
# Builds the page with all playable versions in site/: a start page, the latest build and the
# game of every release from its zip file.
#
# Usage: scripts/build-site.sh <releases.json> <folder of the zip files> <latest build>
#                              <repository> <commit> <date>
set -euo pipefail

fail() {
	echo "build-site: $*" >&2
	exit 1
}

[[ $# -eq 6 ]] || fail "usage: build-site.sh <releases> <zips> <latest> <repository> <commit> <date>"
releases=$1
zips=$2
latest=$3
page="$(dirname "$0")/start-page.ts"
tags=$(node "$page" tags "$releases")

rm -rf site
mkdir -p site/latest
cp -R "$latest/." site/latest/
[[ -f site/latest/index.html ]] || fail "no built game in $latest"

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
for tag in $tags; do
	name="rags-to-riches-${tag#v}"
	[[ -f "$zips/$name.zip" ]] || fail "$name.zip is missing in $zips"
	unzip -q "$zips/$name.zip" "$name/game/*" -d "$work"
	[[ -f "$work/$name/game/index.html" ]] || fail "no game in $name.zip"
	mv "$work/$name/game" "site/$tag"
done

cp "$(dirname "$0")/../src/status-view/title.png" site/
node "$page" page "$releases" "$4" "$5" "$6" >site/index.html
