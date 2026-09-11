#!/bin/bash
# Double-clickable launcher for the Frame Studio hub (macOS).
# Starts the server if it isn't already running, then opens the hub in Chrome.
# Leave this Terminal window open: it's what runs the hub.
cd "$(dirname "$0")/.." || exit 1

PORT=4200
if curl -s -o /dev/null --max-time 2 "http://localhost:$PORT/api/state"; then
  echo "The hub is already running on port $PORT."
else
  echo "Starting the hub…"
  pnpm run os &
  for i in $(seq 1 40); do
    curl -s -o /dev/null --max-time 1 "http://localhost:$PORT/api/state" && break
    sleep 0.5
  done
fi

open "http://localhost:$PORT/"
echo
echo "Hub open at http://localhost:$PORT/"
echo "Close this window to stop the hub."
wait
