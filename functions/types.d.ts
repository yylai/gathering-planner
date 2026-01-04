/// <reference types="@cloudflare/workers-types" />

interface Env {
  DB: D1Database;
  EVENT_ACCESS_PASSWORD: string;
  EVENT_SESSION_SECRET: string;
}

declare module "*.html" {
  const content: string;
  export default content;
}
