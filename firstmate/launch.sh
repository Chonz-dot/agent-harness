#!/usr/bin/env bash
set -euo pipefail

firstmate_root="$HOME/.local/share/firstmate"

if [[ ! -d "$firstmate_root/.git" ]]; then
  echo "Firstmate is not installed at $firstmate_root." >&2
  echo "Clone https://github.com/kunchenguid/firstmate.git there first." >&2
  exit 1
fi

for command_name in pi herdr jq; do
  if ! command -v "$command_name" >/dev/null 2>&1; then
    echo "Required command is not available: $command_name" >&2
    exit 1
  fi
done

export FM_HOME="$firstmate_root"
export FM_BACKEND=herdr
cd "$firstmate_root"
exec pi --model xai/grok-4.6 --thinking high "$@"
