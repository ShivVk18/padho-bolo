#!/usr/bin/env bash
# Hugging Face Space entrypoint: FastAPI on 127.0.0.1:8000 (private) + Next.js on 0.0.0.0:${PORT:-7860}.
# If either process exits, stop the other and exit, so the Space restarts the container.
set -uo pipefail

cd /app
uvicorn app.main:app --host 127.0.0.1 --port 8000 &
api=$!

cd /app/web/frontend
HOSTNAME=0.0.0.0 PORT="${PORT:-7860}" node server.js &
web=$!

trap 'kill -TERM "$api" "$web" 2>/dev/null' TERM INT

wait -n "$api" "$web"
status=$?
echo "start.sh: a server exited (status $status); stopping the container" >&2
kill -TERM "$api" "$web" 2>/dev/null
wait
[ "$status" -eq 0 ] && status=1
exit "$status"
