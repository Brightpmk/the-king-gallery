import { NextResponse } from "next/server";
import type { AdminOrderSort } from "@/lib/admin/orders";
import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { toSafeErrorResponse } from "@/lib/server/errors";
import { NO_STORE_HEADERS } from "@/lib/server/security/request";
import {
  isFulfillmentStatus,
  isPaymentStatus,
  listAdminOrdersWithFilters
} from "@/lib/server/services/order-admin-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_SORTS = new Set<AdminOrderSort>([
  "created_desc",
  "created_asc",
  "total_desc",
  "total_asc"
]);

export async function GET(request: Request) {
  try {
    await requireAdminSession();

    const url = new URL(request.url);
    const paymentRaw = url.searchParams.get("paymentStatus");
    const fulfillmentRaw = url.searchParams.get("fulfillmentStatus");
    const deliveryRaw = url.searchParams.get("deliveryMethod");
    const sortRaw = url.searchParams.get("sort");
    const pageRaw = Number(url.searchParams.get("page") ?? "1");
    const pageSizeRaw = Number(url.searchParams.get("pageSize") ?? "20");

    const includeUniversities =
      url.searchParams.get("includeUniversities") !== "0";

    const result = await listAdminOrdersWithFilters(
      {
        search: url.searchParams.get("search") ?? undefined,
        paymentStatus: isPaymentStatus(paymentRaw) ? paymentRaw : "all",
        fulfillmentStatus: isFulfillmentStatus(fulfillmentRaw)
          ? fulfillmentRaw
          : "all",
        deliveryMethod:
          deliveryRaw === "shipping" || deliveryRaw === "pickup"
            ? deliveryRaw
            : "all",
        universityId: url.searchParams.get("universityId") ?? undefined,
        dateFrom: url.searchParams.get("dateFrom") ?? undefined,
        dateTo: url.searchParams.get("dateTo") ?? undefined,
        sort:
          sortRaw && VALID_SORTS.has(sortRaw as AdminOrderSort)
            ? (sortRaw as AdminOrderSort)
            : "created_desc",
        page: Number.isFinite(pageRaw) ? pageRaw : 1,
        pageSize: Number.isFinite(pageSizeRaw) ? pageSizeRaw : 20
      },
      { includeUniversities }
    );

    return NextResponse.json(result, { headers: NO_STORE_HEADERS });
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to load orders right now.");
  }
}
