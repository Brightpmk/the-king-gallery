import { NO_STORE_HEADERS } from "@/lib/server/security/request";

export const runtime = "nodejs";

export async function GET() {
  return Response.json(
    {
      ok: true,
      service: "the-king-gallery"
    },
    {
      status: 200,
      headers: NO_STORE_HEADERS
    }
  );
}
