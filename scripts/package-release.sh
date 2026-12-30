#!/usr/bin/env bash
# Puts the built game, the rendered documentation, the README and the licences into one zip file
# for the players: release/rags-to-riches-<version>.zip.
#
# Usage: scripts/package-release.sh <version> <folder of the game> <folder of the HTML files>
set -euo pipefail

fail() {
	echo "package-release: $*" >&2
	exit 1
}

[[ $# -eq 3 && -n "$1" ]] || fail "usage: package-release.sh <version> <game> <documentation>"
name="rags-to-riches-$1"
game=$2
documentation=$3
[[ -f "$game/index.html" && -f "$game/config.json" ]] || fail "no built game in $game"
[[ -f "$documentation/release-notes.html" ]] || fail "no rendered documentation in $documentation"

folder="release/$name"
rm -rf "$folder" "$folder.zip"
mkdir -p "$folder/game" "$folder/documentation"
cp -R "$game/." "$folder/game/"
cp "$documentation"/*.html "$folder/documentation/"
cp README.md COPYING COPYING.LESSER "$folder/"
(cd release && zip -qrX "$name.zip" "$name")
rm -rf "$folder"
echo "$folder.zip"
