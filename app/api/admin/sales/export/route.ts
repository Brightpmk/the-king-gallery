import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { toSafeErrorResponse } from "@/lib/server/errors";
import { PRIVATE_MEDIA_HEADERS } from "@/lib/server/security/request";
import {
  generateSalesSummaryExcelBuffer,
  parseSalesQueryParams
} from "@/lib/server/services/sales-admin-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireAdminSession();
    const filters = parseSalesQueryParams(new URL(request.url));
    const { buffer, filename } = await generateSalesSummaryExcelBuffer(filters);

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        ...PRIVATE_MEDIA_HEADERS
      }
    });
  } catch (error) {
    return toSafeErrorResponse(
      error,
      "Unable to export sales summary workbook right now."
    );
  }
}
