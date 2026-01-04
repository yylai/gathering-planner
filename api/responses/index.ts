import { getSessionFromRequest, createSessionCookie } from "@/lib/session";
import { getAllDateSlotIds } from "@/lib/dates";
import { sanitizeText } from "@/lib/sanitize";
import { validateOrigin } from "@/lib/csrf";

interface EventResponse {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  note: string | null;
  availability: string[];
  created_at: string;
  updated_at: string;
}

/**
 * GET /api/responses
 * - If ?email=xxx is provided: Get a specific user's response
 * - Otherwise: Get summary of all responses (aggregated availability counts)
 */
export async function GET(request: Request) {
  try {
    const session = getSessionFromRequest(request);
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
      const result = await sql`
        SELECT id, name, email, phone, note, availability, created_at, updated_at
        FROM event_responses
        WHERE email = ${emailParam.toLowerCase().trim()}
        LIMIT 1
      `;

      if (result.rows.length === 0) {
        return Response.json({ response: null });
      }

      const row = result.rows[0] as EventResponse;
      return Response.json({
        response: {
          id: row.id,
          name: row.name,
          email: row.email,
          phone: row.phone,
          note: row.note,
          availability: row.availability,
          created_at: row.created_at,
          updated_at: row.updated_at,
        },
      });
    } else {
      // Get summary of all responses
      const result = await sql`
        SELECT name, email, phone, note, availability, created_at
        FROM event_responses
        ORDER BY created_at DESC
      `;

      const allSlots = getAllDateSlotIds();
      const availabilityCounts: Record<string, number> = {};
      const responses: Array<{
        name: string;
        email: string;
        phone: string | null;
        note: string | null;
        availability: string[];
        created_at: string;
      }> = [];

      // Initialize counts
      for (const slot of allSlots) {
        availabilityCounts[slot] = 0;
      }

      // Aggregate data
      for (const row of result.rows) {
        const response = row as EventResponse;
        responses.push({
          name: response.name,
          email: response.email,
          phone: response.phone,
          note: response.note,
          availability: response.availability,
          created_at: response.created_at,
        });

        // Count availability
        if (Array.isArray(response.availability)) {
          for (const slot of response.availability) {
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

    // Provide more helpful error messages
    if (errorMessage.includes("ENOTFOUND") || errorMessage.includes("ECONNREFUSED") || errorMessage.includes("connection")) {
      return Response.json(
        { error: "Database connection failed. Please check POSTGRES_URL environment variable." },
        { status: 500 }
      );
    }

    if (errorMessage.includes("relation") && errorMessage.includes("does not exist")) {
      return Response.json(
        { error: "Database table not found. Please run the migration: sql/event_responses.sql" },
        { status: 500 }
      );
    }

    return Response.json(
      { error: errorMessage },
      { status: 500 }
    );
  }
}

/**
 * POST /api/responses - Create a new response
 * PUT /api/responses - Update an existing response (upsert by email)
 */
export async function POST(request: Request) {
  return upsertResponse(request, false);
}

export async function PUT(request: Request) {
  return upsertResponse(request, true);
}

async function upsertResponse(request: Request, isUpdate: boolean) {
  try {
    // CSRF protection: validate request origin
    // SameSite=Lax cookie provides additional protection, but Origin validation adds defense-in-depth
    if (!validateOrigin(request)) {
      return Response.json(
        { error: "Invalid request origin" },
        { status: 403 }
      );
    }

    const session = getSessionFromRequest(request);
    if (!session) {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json();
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
    const result = await sql`
      INSERT INTO event_responses (name, email, phone, note, availability, updated_at)
      VALUES (${sanitizedName}, ${normalizedEmail}, ${sanitizedPhone}, ${sanitizedNote}, ${JSON.stringify(validAvailability)}::jsonb, CURRENT_TIMESTAMP)
      ON CONFLICT (email)
      DO UPDATE SET
        name = EXCLUDED.name,
        phone = EXCLUDED.phone,
        note = EXCLUDED.note,
        availability = EXCLUDED.availability,
        updated_at = CURRENT_TIMESTAMP
      RETURNING id, name, email, phone, note, availability, created_at, updated_at
    `;

    const row = result.rows[0] as EventResponse;

    // Update session if email changed (for new responses)
    if (!isUpdate) {
      const sessionCookie = createSessionCookie({
        email: normalizedEmail,
        timestamp: Date.now(),
      });

      return Response.json(
        {
          success: true,
          response: {
            id: row.id,
            name: row.name,
            email: row.email,
            phone: row.phone,
            note: row.note,
            availability: row.availability,
            created_at: row.created_at,
            updated_at: row.updated_at,
          },
        },
        {
          headers: {
            "Set-Cookie": sessionCookie,
          },
        }
      );
    }

    return Response.json({
      success: true,
      response: {
        id: row.id,
        name: row.name,
        email: row.email,
        phone: row.phone,
        note: row.note,
        availability: row.availability,
        created_at: row.created_at,
        updated_at: row.updated_at,
      },
    });
  } catch (error) {
    console.error("Upsert response error:", error);
    const errorMessage = error instanceof Error ? error.message : "Internal server error";

    // Provide more helpful error messages
    if (errorMessage.includes("ENOTFOUND") || errorMessage.includes("ECONNREFUSED") || errorMessage.includes("connection")) {
      return Response.json(
        { error: "Database connection failed. Please check POSTGRES_URL environment variable." },
        { status: 500 }
      );
    }

    if (errorMessage.includes("relation") && errorMessage.includes("does not exist")) {
      return Response.json(
        { error: "Database table not found. Please run the migration: sql/event_responses.sql" },
        { status: 500 }
      );
    }

    return Response.json(
      { error: errorMessage },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/responses - Delete a response
 */
export async function DELETE(request: Request) {
  try {
    // CSRF protection: validate request origin
    if (!validateOrigin(request)) {
      return Response.json(
        { error: "Invalid request origin" },
        { status: 403 }
      );
    }

    const session = getSessionFromRequest(request);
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

    await sql`
      DELETE FROM event_responses
      WHERE email = ${normalizedEmail}
    `;

    return Response.json({ success: true });
  } catch (error) {
    console.error("Delete response error:", error);
    const errorMessage = error instanceof Error ? error.message : "Internal server error";

    // Provide more helpful error messages
    if (errorMessage.includes("ENOTFOUND") || errorMessage.includes("ECONNREFUSED") || errorMessage.includes("connection")) {
      return Response.json(
        { error: "Database connection failed. Please check POSTGRES_URL environment variable." },
        { status: 500 }
      );
    }

    return Response.json(
      { error: errorMessage },
      { status: 500 }
    );
  }
}

