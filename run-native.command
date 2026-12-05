#!/bin/bash
set -euo pipefail
repo_dir="$(cd "$(dirname "$0")" && pwd)"
bundle="$repo_dir/native/bundle/Lazy Starcraft.app"
# Incremental build ensures old, possibly audible binaries are never relaunched.
"$repo_dir/native/build-app.sh"
open -g "$bundle"
