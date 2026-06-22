#!/bin/bash
# Start the Next.js dev server detached, survives parent shell exit.
# Used by webDevReview cron jobs and manual restarts.
# Usage:  bash scripts/start-dev.sh
cd /home/z/my-project

# Kill any stale Next.js processes on port 3000
pkill -f "next dev -p 3000" 2>/dev/null
pkill -f "next-server" 2>/dev/null
sleep 2

rm -f /home/z/my-project/dev.log

# Fully detached: subshell + setsid + nohup-style redirection
(
  setsid /home/z/my-project/node_modules/.bin/next dev -p 3000 \
    > /home/z/my-project/dev.log 2>&1 < /dev/null &
) >/dev/null 2>&1

sleep 5
# Confirm it started
if ss -tlnp 2>/dev/null | grep -q ':3000'; then
  echo "✓ Dev server is up on http://localhost:3000"
  tail -5 /home/z/my-project/dev.log
else
  echo "✗ Dev server failed to start. Log:"
  cat /home/z/my-project/dev.log
  exit 1
fi
