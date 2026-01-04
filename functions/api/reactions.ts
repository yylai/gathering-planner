import { getSessionFromRequest } from "../lib/session";
import { validateOrigin } from "../lib/csrf";

interface Env {
  DB: D1Database;
  EVENT_SESSION_SECRET: string;
}

// Fixed emoji set for reactions
const ALLOWED_EMOJIS = ["👍", "❤️", "😂", "🎉"];

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    // CSRF protection: validate request origin
    if (!validateOrigin(request)) {
      return Response.json(
        { error: "Invalid request origin" },
        { status: 403 }
      );
    }

    const session = await getSessionFromRequest(env, request);
    if (!session) {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json() as {
      targetEmail?: string;
      emoji?: string;
    };
    const { targetEmail, emoji } = body;

    // Validation
    if (!targetEmail || typeof targetEmail !== "string") {
      return Response.json(
        { error: "targetEmail is required" },
        { status: 400 }
      );
    }

    if (!emoji || typeof emoji !== "string") {
      return Response.json(
        { error: "emoji is required" },
        { status: 400 }
      );
    }

    // Validate emoji is in allowed set
    if (!ALLOWED_EMOJIS.includes(emoji)) {
      return Response.json(
        { error: "Invalid emoji. Allowed emojis: 👍 ❤️ 😂 🎉" },
        { status: 400 }
      );
    }

    const normalizedTargetEmail = targetEmail.toLowerCase().trim();
    const currentUserEmail = session.email.toLowerCase().trim();

    // Prevent users from reacting to their own comments (optional - remove if you want to allow self-reactions)
    if (normalizedTargetEmail === currentUserEmail) {
      return Response.json(
        { error: "You cannot react to your own comment" },
        { status: 400 }
      );
    }

    // Load the target response
    const row = await env.DB.prepare(
      "SELECT reactions FROM event_responses WHERE email = ? LIMIT 1"
    )
      .bind(normalizedTargetEmail)
      .first<{ reactions: string | null }>();

    if (!row) {
      return Response.json(
        { error: "Target comment not found" },
        { status: 404 }
      );
    }

    // Parse existing reactions or initialize empty object
    const reactions: Record<string, string[]> = row.reactions
      ? JSON.parse(row.reactions)
      : {};

    // Initialize emoji array if it doesn't exist
    if (!reactions[emoji]) {
      reactions[emoji] = [];
    }

    // Toggle reaction: add if not present, remove if present
    const emojiReactions = reactions[emoji];
    const userIndex = emojiReactions.indexOf(currentUserEmail);

    if (userIndex === -1) {
      // Add reaction
      emojiReactions.push(currentUserEmail);
    } else {
      // Remove reaction
      emojiReactions.splice(userIndex, 1);
    }

    // If emoji array is empty, remove the key
    if (emojiReactions.length === 0) {
      delete reactions[emoji];
    } else {
      reactions[emoji] = emojiReactions;
    }

    // Update database
    await env.DB.prepare(
      "UPDATE event_responses SET reactions = json(?) WHERE email = ?"
    )
      .bind(JSON.stringify(reactions), normalizedTargetEmail)
      .run();

    return Response.json({
      success: true,
      reactions,
    });
  } catch (error) {
    console.error("Toggle reaction error:", error);
    const errorMessage = error instanceof Error ? error.message : "Internal server error";
    return Response.json(
      { error: errorMessage },
      { status: 500 }
    );
  }
};














