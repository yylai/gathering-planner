import { clearSessionCookie, createSessionCookie } from "@/lib/session";

const EVENT_PASSWORD = process.env.EVENT_ACCESS_PASSWORD || "changeme";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { password, email } = body;

    if (!password || password !== EVENT_PASSWORD) {
      return Response.json(
        { error: "Invalid password" },
        { status: 401 }
      );
    }

    if (!email || typeof email !== "string") {
      return Response.json(
        { error: "Email is required" },
        { status: 400 }
      );
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return Response.json(
        { error: "Invalid email format" },
        { status: 400 }
      );
    }

    // Create session with email
    const sessionCookie = createSessionCookie({
      email: email.toLowerCase().trim(),
      timestamp: Date.now(),
    });

    return Response.json(
      { success: true, email: email.toLowerCase().trim() },
      {
        headers: {
          "Set-Cookie": sessionCookie,
        },
      }
    );
  } catch (error) {
    console.error("Auth verification error:", error);
    return Response.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  // Clear session
  return Response.json(
    { success: true },
    {
      headers: {
        "Set-Cookie": clearSessionCookie(),
      },
    }
  );
}

