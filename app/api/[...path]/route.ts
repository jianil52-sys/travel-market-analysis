import type { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const origin = process.env.API_BASE_URL || (process.env.NODE_ENV === "development" ? "http://127.0.0.1:8000" : "");
  if (!origin) return Response.json({ detail: "API is not configured" }, { status: 503 });
  if (!(path.join("/") === "health" || path.join("/") === "v1/analytics/dashboard")) {
    return Response.json({ detail: "Not found" }, { status: 404 });
  }
  try {
    const upstream = new URL(`/api/${path.map(encodeURIComponent).join("/")}`, origin);
    upstream.search = request.nextUrl.search;
    const response = await fetch(upstream, { cache: "no-store", signal: AbortSignal.timeout(15000) });
    return new Response(await response.text(), {
      status: response.status,
      headers: { "content-type": response.headers.get("content-type") || "application/json", "cache-control": "no-store" },
    });
  } catch {
    return Response.json({ detail: "API unavailable" }, { status: 502 });
  }
}
