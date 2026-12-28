#!/bin/sh
# Compatibility alias. Canonical SQL, data and migration order live in deploy/database.
set -eu
exec /opt/lex-database/init.sh "$@"
