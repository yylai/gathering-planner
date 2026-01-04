#!/bin/bash
# Reset local D1 database and re-run migrations

echo "🗑️  Removing local D1 database state..."
rm -rf .wrangler/state/v3/d1/

echo "📦 Running migrations..."
wrangler d1 migrations apply gathering-planner --local

echo "✅ Verifying table exists..."
wrangler d1 execute gathering-planner --local --command "SELECT name FROM sqlite_master WHERE type='table'"

echo ""
echo "🎉 Local database reset complete!"
echo "You can now run: bun run dev"
