#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if ! command -v dotnet >/dev/null && [[ -x .lab/dotnet/dotnet ]]; then
  export PATH="$PWD/.lab/dotnet:$PATH"
fi
(
  cd client
  pnpm install --frozen-lockfile
  pnpm build
)
dotnet build server/EasySubs.csproj --configuration Release
mkdir -p artifacts
work=$(mktemp -d "$PWD/artifacts/.build.XXXXXX")
trap 'rm -rf "$work"' EXIT
dest="$work/EasySubs"
mkdir -p "$dest/ui"
cp server/bin/Release/net10.0/Jellyfin.Plugin.EasySubs.dll "$dest/"
cp client/LICENSE NOTICE.md "$dest/"
cp -r client/dist/{assets,frequency,expressions,client.js,client.css,bootstrap.js} "$dest/ui/"
# The original bundles for other streaming sites are not part of this port.
rm -rf "$dest/ui/assets/js" "$dest/ui/assets/images"
(
  cd "$work"
  # Stable names, permissions and timestamps even when built from a source ZIP.
  export TZ=UTC LC_ALL=C
  find EasySubs -type f -exec chmod 0644 {} + -exec touch -t 200001010000 {} +
  find EasySubs -type f | sort | zip -qX EasySubs.zip -@
)
mv "$work/EasySubs.zip" artifacts/EasySubs.zip
sha256sum artifacts/EasySubs.zip
