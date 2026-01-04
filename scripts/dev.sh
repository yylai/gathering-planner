#!/bin/bash
# Development startup script with hot reload using Bun's native --watch mode
# Migrations are automatically applied by wrangler pages dev (via migrations_dir in wrangler.toml)

set -e

# Function to cleanup background processes
cleanup() {
    echo ""
    echo "👋 Shutting down..."
    kill $WATCH_PID 2>/dev/null || true
    kill $WRANGLER_PID 2>/dev/null || true
    exit 0
}

trap cleanup SIGINT SIGTERM

echo "🏗️  Building frontend (initial build)..."
bun run build

echo ""
echo "👀 Starting file watcher using Bun's --watch mode..."
echo "   Bun will automatically rebuild when files change"
bun --watch build.ts &
WATCH_PID=$!

# Give watch script a moment to start
sleep 2

echo ""
echo "🚀 Starting dev server..."
echo "   Visit: http://localhost:8788"
PASSWORD_LABEL="(set EVENT_ACCESS_PASSWORD in .dev.vars)"
if [ -f ".dev.vars" ]; then
    PASSWORD_VALUE=$(grep -E '^EVENT_ACCESS_PASSWORD=' .dev.vars | head -n 1 | cut -d= -f2-)
    if [ -n "$PASSWORD_VALUE" ]; then
        PASSWORD_LABEL="$PASSWORD_VALUE"
    fi
fi
echo "   Password: $PASSWORD_LABEL"
echo "   Migrations will be automatically applied on startup"
echo "   File changes will automatically trigger rebuilds"
echo ""

wrangler pages dev dist &
WRANGLER_PID=$!

# Wait for both processes
wait $WRANGLER_PID
