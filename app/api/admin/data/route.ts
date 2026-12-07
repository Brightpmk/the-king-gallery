import { NextResponse } from "next/server";
import { isAdminDataTableId } from "@/lib/admin/data";
import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { toSafeErrorResponse } from "@/lib/server/errors";
import { NO_STORE_HEADERS } from "@/lib/server/security/request";
import { getAdminDataPage } from "@/lib/server/services/data-admin-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireAdminSession();
    const url = new URL(request.url);
    const rawTable = url.searchParams.get("table");
    const table = isAdminDataTableId(rawTable) ? rawTable : "orders";
    const pageRaw = Number(url.searchParams.get("page") ?? "1");
    const pageSizeRaw = Number(url.searchParams.get("pageSize") ?? "50");

    const includeCounts = url.searchParams.get("includeCounts") !== "0";
    const result = await getAdminDataPage({
      table,
      search: url.searchParams.get("search") ?? undefined,
      dateFrom: url.searchParams.get("dateFrom") ?? undefined,
      dateTo: url.searchParams.get("dateTo") ?? undefined,
      page: Number.isFinite(pageRaw) ? pageRaw : 1,
      pageSize: Number.isFinite(pageSizeRaw) ? pageSizeRaw : 50,
      includeCounts
    });

    return NextResponse.json(result, { headers: NO_STORE_HEADERS });
  } catch (error) {
    return toSafeErrorResponse(
      error,
      "Unable to load operational data right now."
    );
  }
}
