#!/bin/sh
# A mounted folder usually belongs to somebody else. Make it writable, then drop the root rights.
set -e
if [ "$(id -u)" = 0 ]; then
  chown -R node:node "$SAVE_DIR"
  exec setpriv --reuid=node --regid=node --init-groups "$@"
fi
exec "$@"
