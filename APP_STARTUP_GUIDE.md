# Application Startup & Configuration Guide

This guide explains how the Gathering Planner application starts and how Cloudflare components are configured differently for development vs production.

## 📋 Table of Contents

1. [Application Startup Flow](#application-startup-flow)
2. [Build Process](#build-process)
3. [Development Configuration](#development-configuration)
4. [Production Configuration](#production-configuration)
5. [Key Differences: Dev vs Prod](#key-differences-dev-vs-prod)

---

## 🚀 Application Startup Flow

### Frontend Entry Point

1. **HTML Entry** (`src/index.html`)
   - The browser loads `src/index.html`
   - This file includes a `<script type="module">` that loads `src/frontend.tsx`

2. **React Initialization** (`src/frontend.tsx`)
   - Creates React root and renders the `<App />` component
   - Uses `import.meta.hot` when available; otherwise renders normally

3. **App Component** (`src/App.tsx`)
   - Reads `localStorage.userEmail` on mount
   - Validates the session by calling `/api/responses?email=...` (cookie-backed)
   - Loads the user's response + summary data via `useAvailabilityData`
   - On password success, POSTs to `/api/auth/verify`, stores email, and transitions to the main UI
   - On sign out, DELETEs `/api/auth/verify` and clears local state
   - Renders either the password gate or the main interface (availability grid, summary, guest book)

### Backend Entry Point (Cloudflare Pages Functions)

Cloudflare Pages Functions use a file-based routing system:

1. **Routing Configuration** (`functions/_routes.json`)
   ```json
   {
     "version": 1,
     "include": ["/api/*"],
     "exclude": []
   }
   ```
   - All requests to `/api/*` are handled by Pages Functions

2. **Function Structure**
   - `functions/api/responses.ts` → handles `/api/responses`
   - `functions/api/auth/verify.ts` → handles `/api/auth/verify`
   - `functions/api/reactions.ts` → handles `/api/reactions`
   - Each file exports handlers like `onRequestGet`, `onRequestPost`, etc.

3. **Environment Access**
   - Functions receive `env` parameter containing:
     - `DB`: D1 database binding (used by `/api/responses` and `/api/reactions`)
     - `EVENT_ACCESS_PASSWORD`: Access password (used by `/api/auth/verify`)
     - `EVENT_SESSION_SECRET`: Session signing secret (used by all session-protected routes)

---

## 🏗️ Build Process

### Build Script (`build.ts`)

When you run `bun run build`:

1. **Cleans** previous `dist/` directory
2. **Finds** all HTML files in `src/` (entry points)
3. **Builds** with Bun:
   - Processes TypeScript/JSX
   - Applies Tailwind CSS via `bun-plugin-tailwind`
   - Minifies code
   - Generates source maps
   - Sets `process.env.NODE_ENV` to `"production"`
4. **Copies** `public/_redirects` to `dist/` (for SPA routing)
5. **Outputs** built files to `dist/` directory

### Build Output

The `dist/` directory contains:
- Static HTML, JS, CSS files
- Source maps
- `_redirects` file for Cloudflare Pages routing

---

## 🛠️ Development Configuration

### Starting Development Server

Command: `bun run dev`

This runs `scripts/dev.sh` which:

1. **Builds frontend**: `bun run build`
   - Creates production build in `dist/`

2. **Starts a build watcher**:
   - `bun --watch build.ts` rebuilds `dist/` on file changes

3. **Starts Wrangler dev server**:
   ```bash
   wrangler pages dev dist
   ```
   - Uses `wrangler.toml` for D1 bindings and `compatibility_date`
   - Applies migrations automatically in dev via `migrations_dir = "migrations"`

### Development Environment Variables

**File**: `.dev.vars` (in project root)

```env
EVENT_ACCESS_PASSWORD=changeme
EVENT_SESSION_SECRET=your-random-secret-string-here
```

- **Automatically loaded** by Wrangler when running `wrangler pages dev`
- **Not committed** to git (in `.gitignore`)
- **Local only** - only used when running `wrangler pages dev`

### Development Database

- **Type**: Local SQLite database (D1 local)
- **Location**: `.wrangler/state/v3/d1/` (created automatically)
- **Migrations**: Auto-applied on `wrangler pages dev` via `migrations_dir` (manual: `bun run d1:migrate:local`)
- **Isolated**: Separate from production database
- **Binding**: Same `DB` binding name, but points to local database

### Development Server Features

- **Auto Rebuild**: `bun --watch build.ts` rebuilds `dist/`; refresh to see changes
- **Port**: Default `8788` (http://localhost:8788)
- **Logs**: Console output shows requests and errors
- **Local D1**: Uses SQLite database stored locally

---

## 🚀 Production Configuration

### Deploying to Production

Command: `bun run deploy`

This:
1. **Builds** frontend: `bun run build`
2. **Deploys** to Cloudflare Pages: `wrangler pages deploy dist`

### Production Environment Variables

**Method**: Cloudflare Secrets (via Wrangler CLI)

```bash
wrangler secret put EVENT_ACCESS_PASSWORD
wrangler secret put EVENT_SESSION_SECRET
```

- **Stored** in Cloudflare's encrypted secret store
- **Accessed** via `env` object in Pages Functions
- **Secure**: Encrypted at rest, never exposed in logs
- **Per-project**: Secrets are project-specific

### Production Database

- **Type**: Cloudflare D1 database (SQLite in the cloud)
- **Location**: Cloudflare's infrastructure
- **Migrations**: Applied with: `wrangler d1 migrations apply gathering-planner` (no `--local` flag)
- **Binding**: Configured in `wrangler.toml`:
  ```toml
  [[d1_databases]]
  binding = "DB"
  database_name = "gathering-planner"
  database_id = "7140af54-fe08-43ec-a5bd-bc46be05bb4c"
  ```

### Production Server Features

- **CDN**: Served from Cloudflare's global edge network
- **Auto-scaling**: Handles traffic automatically
- **HTTPS**: Automatic SSL/TLS encryption
- **URL**: `https://your-project.pages.dev` or custom domain
- **Remote D1**: Uses cloud-hosted database

---

## 🔄 Key Differences: Dev vs Prod

### Configuration File: `wrangler.toml`

The same `wrangler.toml` is used for both, but Wrangler behaves differently:

**Development**:
- Uses local database (`.wrangler/state/v3/d1/`)
- Loads `.dev.vars` for environment variables
- Runs on `localhost:8788`
- `scripts/dev.sh` starts `bun --watch build.ts` for rebuilds

**Production**:
- Uses remote D1 database (via `database_id`)
- Uses Cloudflare Secrets (set via `wrangler secret put`)
- Deployed to Cloudflare's edge
- No file watching (build once before deploy)

### Environment Variables

| Component | Development | Production |
|-----------|------------|------------|
| **Location** | `.dev.vars` file | Cloudflare Secrets |
| **Loading** | Auto-loaded by Wrangler | Injected at runtime |
| **Access** | Same `env.EVENT_ACCESS_PASSWORD` | Same `env.EVENT_ACCESS_PASSWORD` |
| **Security** | Local file (gitignored) | Encrypted secrets |

### Database

| Component | Development | Production |
|-----------|------------|------------|
| **Type** | Local SQLite | Cloud D1 (SQLite) |
| **Location** | `.wrangler/state/v3/d1/` | Cloudflare infrastructure |
| **Migrations** | Auto via `migrations_dir` (manual: `--local` flag) | `wrangler d1 migrations apply` |
| **Binding** | Same `DB` binding | Same `DB` binding |
| **Isolation** | Separate database | Separate database |

### Build Process

**Both environments** use the same build:
- `bun run build` creates `dist/` with production-optimized code
- No separate dev build - always builds for production
- Development uses production build + local database

### API Functions

**Code is identical** in both environments:
- Same TypeScript code in `functions/`
- Same handlers (`onRequestGet`, `onRequestPost`, etc.)
- Same session management
- Same database queries

**Only difference**: Where the `env` object gets its values:
- Dev: From `.dev.vars` + local D1
- Prod: From Cloudflare Secrets + remote D1

---

## 📝 Example Startup Sequence

### Development Startup

```bash
$ bun run dev

# Step 1: Build frontend
🏗️  Building frontend...
✅ Build completed in 245ms

# Step 2: Start watch build
👀 Starting file watcher using Bun's --watch mode...
   Bun will automatically rebuild when files change

# Step 3: Start server
🚀 Starting dev server...
   Visit: http://localhost:8788
   Password: test123
   Migrations will be automatically applied on startup
   File changes will automatically trigger rebuilds

# Wrangler starts:
# - Reads wrangler.toml
# - Loads .dev.vars (EVENT_ACCESS_PASSWORD, EVENT_SESSION_SECRET)
# - Applies migrations from migrations/ in dev
# - Connects to local D1 database
# - Serves dist/ directory
# - Routes /api/* to functions/
```

Note: `scripts/dev.sh` prints `Password: test123` as a placeholder. The actual password comes from `.dev.vars`.

### Production Deployment

```bash
$ bun run deploy

# Step 1: Build frontend
🏗️  Building frontend...
✅ Build completed in 245ms

# Step 2: Deploy
wrangler pages deploy dist
# Prompts for project name, etc.
# Uploads dist/ to Cloudflare
# Configures functions/
# Uses secrets from Cloudflare dashboard
# Uses D1 database from wrangler.toml
```

### Runtime Request Flow (Both Environments)

1. **User Request** → Cloudflare Pages / Wrangler dev server
2. **Routing**:
   - If `/api/*` → Pages Function handler
   - Otherwise → Static file from `dist/`
3. **Function Execution**:
   - Receives `env` object with:
     - `env.DB` (D1 database)
     - `env.EVENT_SESSION_SECRET` (from `.dev.vars` or secrets)
     - `env.EVENT_ACCESS_PASSWORD` (only for `/api/auth/verify`)
   - Executes handler code
   - Returns response
4. **Response** → Browser

---

## 🔍 Code Examples

### How Functions Access Environment

```typescript
// functions/api/responses.ts
interface Env {
  DB: D1Database;
  EVENT_SESSION_SECRET: string;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  // env.DB - D1 database (local in dev, remote in prod)
  const result = await env.DB.prepare("SELECT * FROM event_responses").all();

  // env.EVENT_SESSION_SECRET - from .dev.vars (dev) or secrets (prod)
  const session = await getSessionFromRequest(env, request);

  return Response.json({ data: result });
};
```

### Database Binding

The `DB` binding is configured in `wrangler.toml`:

```toml
[[d1_databases]]
binding = "DB"              # Access as env.DB
database_name = "gathering-planner"
database_id = "7140af54-..."  # Used in production
```

- **Development**: Wrangler ignores `database_id`, creates local DB
- **Production**: Wrangler uses `database_id` to connect to remote D1

---

## 💡 Key Takeaways

1. **Same Build**: Both dev and prod use the same production build from `dist/`
2. **Same Code**: Functions code is identical; only `env` values differ
3. **Environment Variables**:
   - Dev: `.dev.vars` file
   - Prod: Cloudflare Secrets
4. **Database**:
   - Dev: Local SQLite (`.wrangler/state/`)
   - Prod: Remote D1 (Cloudflare)
5. **Configuration**: Single `wrangler.toml` handles both environments
6. **Wrangler Behavior**: `wrangler pages dev` uses local D1 + auto migrations; deploy uses remote D1

---

## 🎯 Quick Reference

### Development
```bash
# Setup
cp .dev.vars.example .dev.vars
# Edit .dev.vars with your values

# Run
bun run dev
# Starts: bun --watch build.ts + wrangler pages dev

# Watch only (optional, if you run wrangler manually)
bun run watch

# Migrations
bun run d1:migrate:local
```

### Production
```bash
# Setup
wrangler secret put EVENT_ACCESS_PASSWORD
wrangler secret put EVENT_SESSION_SECRET

# Deploy
bun run deploy
# Uses: Cloudflare Secrets + remote D1

# Migrations
bun run d1:migrate:remote
```
