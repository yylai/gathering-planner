# 🌟 Gathering Planner 🌟

A single-page application for organizing event availability. Built with Bun, React, and Cloudflare D1.

## Features

- 🔐 **Shared Password Access**: Single password for all participants
- 👤 **Participant Management**: Name, email (required), and optional phone number
- 📅 **Availability Selection**: Pick weekday nights for the first two weeks of December
- 📊 **Summary Dashboard**: See which night works best for everyone
- 📖 **Guest Book**: Leave public notes for all participants
- 😀 **Emoji Reactions**: React to guest book entries
- ✏️ **Edit & Delete**: Participants can modify or remove their responses
- 🔄 **Session Management**: Sign back in with email to update responses

## Tech Stack

- **Runtime**: Cloudflare Workers (Pages Functions)
- **Frontend**: React 19
- **Database**: Cloudflare D1 (SQLite)
- **Styling**: Tailwind CSS + Custom CSS
- **Build Tool**: Bun
- **Deployment**: Cloudflare Pages

## Setup

### Prerequisites

- [Bun](https://bun.sh) installed
- [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/install-and-update/) installed
- Cloudflare account

### Installation

1. Clone the repository and install dependencies:

```bash
bun install
```

2. Login to Cloudflare:

```bash
wrangler login
```

3. Create your D1 database:

```bash
bun run d1:create
# or
wrangler d1 create gathering-planner
```

This will output a database ID. Copy it and update the `database_id` in `wrangler.toml`.

4. Run database migrations (local migrations are auto-applied by `wrangler pages dev`, but you can run them manually):

```bash
# Apply to local development database
bun run d1:migrate:local

# Apply to remote production database
bun run d1:migrate:remote
```

5. Set up environment secrets:

```bash
# Set shared password for participants
wrangler secret put EVENT_ACCESS_PASSWORD

# Set session secret (use a strong random string)
wrangler secret put EVENT_SESSION_SECRET
```

For local development, create a `.dev.vars` file in the root directory:

```bash
# Copy the example file
cp .dev.vars.example .dev.vars

# Then edit .dev.vars with your values
```

```env
EVENT_ACCESS_PASSWORD=your_shared_password_here
EVENT_SESSION_SECRET=your_random_secret_string_for_sessions
```

**Important Environment Variables:**

- **`EVENT_ACCESS_PASSWORD`**: The shared password all participants will use to access the app
  - This is a single password shared by everyone
  - No default value - you MUST set this
  - Example: `myevent2024` or `gathering2024`

- **`EVENT_SESSION_SECRET`**: A random secret string for signing session cookies
  - Use a strong random string (at least 32 characters)
  - Generate one with: `openssl rand -base64 32`
  - Keep this secret and never commit to git

### Development

Start the dev server (build + watch + Pages dev):

```bash
bun run dev
```

The app will be available at `http://localhost:8788` (or the port shown in the console).

Optional: run the watcher and dev server separately:

```bash
# Watch rebuilds
bun run watch

# In another terminal
bun run dev:raw
```

### Production Build & Deployment

1. Build for production:

```bash
bun run build
```

2. Deploy to Cloudflare Pages:

```bash
bun run deploy
# or
wrangler pages deploy dist
```

3. After first deployment, set up your environment variables in the Cloudflare dashboard:
   - Go to your Pages project settings
   - Add `EVENT_ACCESS_PASSWORD` and `EVENT_SESSION_SECRET` as environment variables
   - Or use the CLI: `wrangler secret put <SECRET_NAME>`

4. Your app will be live at `https://your-project.pages.dev`

## Database Schema

The application uses a single table `event_responses` with the following structure:

- `id`: Integer primary key (auto-increment)
- `name`: Participant's name (required)
- `email`: Participant's email (required, unique)
- `phone`: Participant's phone number (optional)
- `note`: Guest book note (optional, shared with everyone)
- `availability`: JSON text array of date strings (ISO format: YYYY-MM-DD)
- `reactions`: JSON text object keyed by emoji (defaults to `{}`)
- `created_at`: Timestamp (ISO 8601)
- `updated_at`: Timestamp (ISO 8601)

See `migrations/0001_init.sql` and `migrations/0002_add_reactions.sql` for the complete schema.

## How It Works

1. **Password Gate**: Users enter the shared password and their email address
2. **Profile Setup**: New users provide their name, optional phone, and optional guest book note
3. **Availability Selection**: Users select which weekday nights (Mon-Fri) in the first two weeks of December they're available
4. **Summary View**: All participants can see:
   - Total number of responses
   - Availability counts for each date
   - The best night (most participants available)
   - Guest book entries from all participants
   - Emoji reactions on guest book entries
5. **Editing**: Users can sign back in with the same password and email to update their information or availability

## API Endpoints

All endpoints are implemented as Cloudflare Pages Functions in the `functions/api` directory:

- `POST /api/auth/verify`: Verify password and create session
- `DELETE /api/auth/verify`: Clear session
- `GET /api/responses`: Get summary of all responses (or specific user's response with `?email=...`)
- `POST /api/responses`: Create a new response
- `PUT /api/responses`: Update an existing response
- `DELETE /api/responses?email=...`: Delete a response
- `POST /api/reactions`: Toggle a reaction on a guest book entry

All endpoints except the initial password verification require a valid session cookie.

## Database Management

### Query the database locally:

```bash
wrangler d1 execute gathering-planner --local --command "SELECT * FROM event_responses"
```

### Query the production database:

```bash
wrangler d1 execute gathering-planner --command "SELECT * FROM event_responses"
```

### Create a new migration:

1. Create a new SQL file in the `migrations/` directory with the next sequential number
2. Run the migration with `bun run d1:migrate:local` (local) or `bun run d1:migrate:remote` (production)

## Project Structure

```
.
├── functions/              # Cloudflare Pages Functions (API)
│   ├── api/
│   │   ├── auth/
│   │   │   └── verify.ts  # Authentication endpoint
│   │   ├── reactions.ts   # Emoji reactions
│   │   └── responses.ts   # Event responses CRUD
│   └── lib/
│       ├── csrf.ts        # Origin validation
│       ├── session.ts     # Session management (Web Crypto)
│       ├── sanitize.ts    # Input sanitization
│       └── dates.ts       # Date utilities
├── migrations/            # D1 database migrations
│   └── 0001_init.sql
├── src/                   # React frontend source
│   ├── components/
│   ├── lib/
│   └── index.html
├── dist/                  # Build output (generated)
├── wrangler.toml         # Cloudflare configuration
└── package.json
```

## Notes

- The application automatically calculates weekday nights (Monday-Friday) for the first two weeks of December based on the current year
- Sessions are stored in HTTP-only cookies using HMAC-SHA256 signatures and expire after 30 days
- Email addresses are normalized (lowercase, trimmed) for consistency
- All dates are stored in ISO format (YYYY-MM-DD)
- D1 uses SQLite, so JSON data is stored as TEXT with `json_valid()` constraints

## License

See LICENSE file for details.
