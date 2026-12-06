import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { toSafeErrorResponse } from "@/lib/server/errors";
import { PRIVATE_MEDIA_HEADERS } from "@/lib/server/security/request";
import {
  generateProductionExcelBuffer,
  parseProductionQueryParams
} from "@/lib/server/services/production-admin-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireAdminSession();
    const filters = parseProductionQueryParams(new URL(request.url));
    const { buffer, filename, rowCount } =
      await generateProductionExcelBuffer(filters);

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "X-Export-Row-Count": String(rowCount),
        ...PRIVATE_MEDIA_HEADERS
      }
    });
  } catch (error) {
    return toSafeErrorResponse(
      error,
      "Unable to generate production export right now."
    );
  }
}
