import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { toSafeErrorResponse } from "@/lib/server/errors";
import { NO_STORE_HEADERS } from "@/lib/server/security/request";
import {
  getAdminSalesSummary,
  parseSalesQueryParams
} from "@/lib/server/services/sales-admin-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireAdminSession();
    const url = new URL(request.url);
    const filters = parseSalesQueryParams(url);
    const includeOptions = url.searchParams.get("includeOptions") !== "0";
    const summary = await getAdminSalesSummary(filters, { includeOptions });
    return NextResponse.json(summary, { headers: NO_STORE_HEADERS });
  } catch (error) {
    return toSafeErrorResponse(
      error,
      "Unable to load sales summary right now."
    );
  }
}
