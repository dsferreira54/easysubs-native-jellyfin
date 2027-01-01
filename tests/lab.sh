#!/usr/bin/env bash
# Only for this checkout's loopback lab. No link to a production deployment.
set -euo pipefail
cd "$(dirname "$0")/.."
instance=easysubs-lab
url=http://127.0.0.1:18096
mkdir -p .lab/{config,cache,media}
if [[ ! -e .lab/media/Embedded.mkv ]]; then bash tests/media.sh; fi
if podman container exists "$instance"; then
  config=$(podman inspect -f '{{range .Mounts}}{{if eq .Destination "/config"}}{{.Source}}{{end}}{{end}}' "$instance")
  [[ "$config" == "$PWD/.lab/config" ]] || { echo "Container belongs to another workspace" >&2; exit 1; }
  podman stop "$instance"
fi
if [[ -e artifacts/EasySubs.zip || ${1:-} == --baseline ]]; then
  mkdir -p .lab/config/plugins
  # Jellyfin adds a version suffix to installations from a catalog.
  for plugin in .lab/config/plugins/EasySubs .lab/config/plugins/EasySubs_[0-9]*; do
    if [[ -f "$plugin/Jellyfin.Plugin.EasySubs.dll" ]]; then
      mv "$plugin" "$(mktemp -d .lab/previous.XXXXXX)/"
    fi
  done
  if [[ ${1:-} != --baseline ]]; then unzip -q artifacts/EasySubs.zip -d .lab/config/plugins; fi
fi
if podman container exists "$instance"; then
  podman start "$instance"
else
  podman run -d --name "$instance" -p 127.0.0.1:18096:8096 \
    -v "$PWD/.lab/config:/config:Z" -v "$PWD/.lab/cache:/cache:Z" \
    -v "$PWD/.lab/media:/media:ro,Z" docker.io/jellyfin/jellyfin:12.4
fi
for attempt in {1..60}; do
  if [[ "$(curl --max-time 2 --fail --silent "$url/health" || true)" == Healthy ]]; then break; fi
  sleep 1
done
curl --fail --silent --show-error "$url/System/Info/Public" >/dev/null
python3 tests/setup.py
echo "$url/web/"
