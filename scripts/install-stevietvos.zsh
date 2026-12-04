#!/bin/zsh
set -euo pipefail
root=${0:A:h:h}
if (( ! $+commands[uv] )); then
  print -u2 'The existing uv command is required. No software was installed.'
  exit 1
fi
# Use an existing uv interpreter only. This command performs no dependency download.
exec uv run --offline --no-project --no-python-downloads --python 3.12 python -E "$root/scripts/install_stevietvos.py" "$@"
