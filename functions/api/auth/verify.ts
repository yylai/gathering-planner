import { clearSessionCookie, createSessionCookie } from "../../lib/session";

interface Env {
  EVENT_ACCESS_PASSWORD: string;
  EVENT_SESSION_SECRET: string;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const body = await request.json() as { password?: string; email?: string };
    const { password, email } = body;

    if (!password || password !== env.EVENT_ACCESS_PASSWORD) {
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
    const sessionCookie = await createSessionCookie(env, {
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
};

export const onRequestDelete: PagesFunction<Env> = async () => {
  return Response.json(
    { success: true },
    {
      headers: {
        "Set-Cookie": clearSessionCookie(),
      },
    }
  );
};
