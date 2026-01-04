import { getSessionFromRequest, createSessionCookie } from "../lib/session";
import { getAllDateSlotIds } from "../lib/dates";
import { sanitizeText } from "../lib/sanitize";
import { validateOrigin } from "../lib/csrf";

interface Env {
  DB: D1Database;
  EVENT_SESSION_SECRET: string;
}

interface EventResponse {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  note: string | null;
  availability: string;
  reactions: string | null;
  created_at: string;
  updated_at: string;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const session = await getSessionFromRequest(env, request);
    if (!session) {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const url = new URL(request.url);
    const emailParam = url.searchParams.get("email");

    if (emailParam) {
      // Get specific user's response
      const row = await env.DB.prepare(
        "SELECT id, name, email, phone, note, availability, reactions, created_at, updated_at FROM event_responses WHERE email = ? LIMIT 1"
      )
        .bind(emailParam.toLowerCase().trim())
        .first<EventResponse>();

      if (!row) {
        return Response.json({ response: null });
      }

      const reactions = row.reactions ? JSON.parse(row.reactions) : {};

      return Response.json({
        response: {
          id: row.id,
          name: row.name,
          email: row.email,
          phone: row.phone,
          note: row.note,
          availability: JSON.parse(row.availability),
          reactions,
          created_at: row.created_at,
          updated_at: row.updated_at,
        },
      });
    } else {
      // Get summary of all responses
      const { results } = await env.DB.prepare(
        "SELECT name, email, phone, note, availability, reactions, created_at FROM event_responses ORDER BY created_at DESC"
      ).all<EventResponse>();

      const allSlots = getAllDateSlotIds();
      const availabilityCounts: Record<string, number> = {};
      const responses: Array<{
        name: string;
        email: string;
        phone: string | null;
        note: string | null;
        availability: string[];
        reactions: Record<string, string[]>;
        created_at: string;
      }> = [];

      // Initialize counts
      for (const slot of allSlots) {
        availabilityCounts[slot] = 0;
      }

      // Aggregate data
      for (const row of results || []) {
        const availability = JSON.parse(row.availability || "[]");
        const reactions = row.reactions ? JSON.parse(row.reactions) : {};
        responses.push({
          name: row.name,
          email: row.email,
          phone: row.phone,
          note: row.note,
          availability,
          reactions,
          created_at: row.created_at,
        });

        // Count availability
        if (Array.isArray(availability)) {
          for (const slot of availability) {
            if (availabilityCounts[slot] !== undefined) {
              availabilityCounts[slot]++;
            }
          }
        }
      }

      // Find the best night (most participants)
      const bestNight = Object.entries(availabilityCounts).reduce(
        (best, [date, count]) => {
          return count > best.count ? { date, count } : best;
        },
        { date: "", count: 0 }
      );

      return Response.json({
        summary: {
          totalResponses: responses.length,
          availabilityCounts,
          bestNight: bestNight.count > 0 ? { date: bestNight.date, count: bestNight.count } : null,
        },
        responses,
      });
    }
  } catch (error) {
    console.error("Get responses error:", error);
    const errorMessage = error instanceof Error ? error.message : "Internal server error";
    return Response.json(
      { error: errorMessage },
      { status: 500 }
    );
  }
};

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  return upsertResponse(ctx, false);
};

export const onRequestPut: PagesFunction<Env> = async (ctx) => {
  return upsertResponse(ctx, true);
};

async function upsertResponse(
  { request, env }: EventContext<Env, any, any>,
  isUpdate: boolean
) {
  try {
    // CSRF protection: validate request origin
    // SameSite=Lax cookie provides additional protection, but Origin validation adds defense-in-depth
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
      name?: string;
      email?: string;
      phone?: string | null;
      note?: string | null;
      availability?: string[];
    };
    const { name, email, phone, note, availability } = body;

    // Validation
    if (!name || typeof name !== "string" || name.trim().length === 0) {
      return Response.json(
        { error: "Name is required" },
        { status: 400 }
      );
    }

    if (!email || typeof email !== "string") {
      return Response.json(
        { error: "Email is required" },
        { status: 400 }
      );
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const normalizedEmail = email.toLowerCase().trim();
    if (!emailRegex.test(normalizedEmail)) {
      return Response.json(
        { error: "Invalid email format" },
        { status: 400 }
      );
    }

    // Verify session email matches request email (unless it's a new response)
    if (isUpdate && session.email !== normalizedEmail) {
      return Response.json(
        { error: "You can only update your own response" },
        { status: 403 }
      );
    }

    // Validate availability
    if (!Array.isArray(availability)) {
      return Response.json(
        { error: "Availability must be an array" },
        { status: 400 }
      );
    }

    const allSlots = getAllDateSlotIds();
    const validAvailability = availability.filter((slot: string) =>
      allSlots.includes(slot)
    );

    // Sanitize user input to prevent XSS attacks
    const sanitizedName = sanitizeText(name.trim());
    const sanitizedPhone = sanitizeText(phone);
    const sanitizedNote = sanitizeText(note);

    if (!sanitizedName) {
      return Response.json(
        { error: "Name is required" },
        { status: 400 }
      );
    }

    // Upsert the response
    const row = await env.DB.prepare(`
      INSERT INTO event_responses (name, email, phone, note, availability, updated_at)
      VALUES (?, ?, ?, ?, json(?), CURRENT_TIMESTAMP)
      ON CONFLICT(email) DO UPDATE SET
        name = excluded.name,
        phone = excluded.phone,
        note = excluded.note,
        availability = excluded.availability,
        updated_at = CURRENT_TIMESTAMP
      RETURNING id, name, email, phone, note, availability, created_at, updated_at
    `)
      .bind(
        sanitizedName,
        normalizedEmail,
        sanitizedPhone,
        sanitizedNote,
        JSON.stringify(validAvailability)
      )
      .first<EventResponse>();

    if (!row) {
      throw new Error("Failed to insert/update response");
    }

    const response = {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      note: row.note,
      availability: JSON.parse(row.availability),
      created_at: row.created_at,
      updated_at: row.updated_at,
    };

    // Update session if email changed (for new responses)
    if (!isUpdate) {
      const sessionCookie = await createSessionCookie(env, {
        email: normalizedEmail,
        timestamp: Date.now(),
      });

      return Response.json(
        { success: true, response },
        {
          headers: {
            "Set-Cookie": sessionCookie,
          },
        }
      );
    }

    return Response.json({
      success: true,
      response,
    });
  } catch (error) {
    console.error("Upsert response error:", error);
    const errorMessage = error instanceof Error ? error.message : "Internal server error";
    return Response.json(
      { error: errorMessage },
      { status: 500 }
    );
  }
}

export const onRequestDelete: PagesFunction<Env> = async ({ request, env }) => {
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

    const url = new URL(request.url);
    const emailParam = url.searchParams.get("email");

    if (!emailParam) {
      return Response.json(
        { error: "Email parameter is required" },
        { status: 400 }
      );
    }

    const normalizedEmail = emailParam.toLowerCase().trim();

    // Verify session email matches
    if (session.email !== normalizedEmail) {
      return Response.json(
        { error: "You can only delete your own response" },
        { status: 403 }
      );
    }

    await env.DB.prepare(
      "DELETE FROM event_responses WHERE email = ?"
    )
      .bind(normalizedEmail)
      .run();

    return Response.json({ success: true });
  } catch (error) {
    console.error("Delete response error:", error);
    const errorMessage = error instanceof Error ? error.message : "Internal server error";
    return Response.json(
      { error: errorMessage },
      { status: 500 }
    );
  }
};
