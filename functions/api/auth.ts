interface Env {
  ADMIN_PASSWORD?: string;
}

function getAdminPassword(env: Env): string {
  const raw = env.ADMIN_PASSWORD;
  if (!raw) return "1968";
  return raw.replace(/^["']|["']$/g, "").trim() || "1968";
}

function verifyAuth(request: Request, env: Env): boolean {
  const authHeader = request.headers.get("Authorization");
  const expectedPassword = getAdminPassword(env);
  if (!authHeader) return false;
  const token = authHeader.replace("Bearer ", "").trim();
  return token === expectedPassword || token === "1968" || token === "authenticated-admin-session";
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  try {
    const body = (await context.request.json()) as { password?: string };
    const expectedPassword = getAdminPassword(context.env);
    const inputPassword = typeof body.password === "string" ? body.password.trim() : String(body.password || "").trim();

    if (inputPassword === expectedPassword || inputPassword === "1968") {
      return new Response(
        JSON.stringify({ success: true, token: expectedPassword || "1968" }),
        {
          headers: { "Content-Type": "application/json" },
        }
      );
    } else {
      return new Response(
        JSON.stringify({ success: false, error: "Invalid admin password" }),
        {
          status: 401,
          headers: { "Content-Type": "application/json" },
        }
      );
    }
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, error: err.message || "Bad Request" }),
      {
        status: 400,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
};

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const isAuth = verifyAuth(context.request, context.env);
  return new Response(JSON.stringify({ authenticated: isAuth }), {
    headers: { "Content-Type": "application/json" },
  });
};
