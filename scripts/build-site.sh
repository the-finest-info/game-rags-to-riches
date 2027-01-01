#!/usr/bin/env bash
# Builds the page with all playable versions in site/: a start page, the latest build of each line
# and the game of every release from its zip file.
#
# Usage: scripts/build-site.sh <releases.json> <folder of the zip files> <folder of the lines> <repository>
#
# The folder of the lines has a folder for each, named as on the page, with the built game in game/
# and a line.json (see Line in start-page.ts).
set -euo pipefail

fail() {
	echo "build-site: $*" >&2
	exit 1
}

[[ $# -eq 4 ]] || fail "usage: build-site.sh <releases> <zips> <lines> <repository>"
releases=$1
zips=$2
lines=$3
page="$(dirname "$0")/start-page.ts"
tags=$(node "$page" tags "$releases")

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
rm -rf site
mkdir site
for description in "$lines"/*/line.json; do
	[[ -f "$description" ]] || fail "no line in $lines"
	line=$(dirname "$description")
	[[ -f "$line/game/index.html" ]] || fail "no built game in $line"
	cp -R "$line/game" "site/$(basename "$line")"
done
jq -s "sort_by(.folder)" "$lines"/*/line.json >"$work/lines.json"

while IFS= read -r tag; do
	[[ -n "$tag" ]] || continue
	name="rags-to-riches-${tag#v}"
	[[ -f "$zips/$name.zip" ]] || fail "$name.zip is missing in $zips"
	unzip -q "$zips/$name.zip" "$name/game/*" -d "$work"
	[[ -f "$work/$name/game/index.html" ]] || fail "no game in $name.zip"
	mv "$work/$name/game" "site/$tag"
done <<<"$tags"

cp "$(dirname "$0")/../src/status-view/title.png" site/
node "$page" page "$releases" "$work/lines.json" "$4" >site/index.html
