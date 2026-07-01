#!/bin/bash
# Why: remove the PATH symlink that after-install.sh created, but only if it
# still points into a Rox install dir — never delete an unrelated
# /usr/bin/rox-ide a user or other package may own.
set -e

link="/usr/bin/rox-ide"

if [ -L "$link" ]; then
  target="$(readlink "$link" || true)"
  case "$target" in
    /opt/Rox/*|/opt/rox-ide/*|/opt/rox/*)
      rm -f "$link"
      ;;
  esac
fi

exit 0
