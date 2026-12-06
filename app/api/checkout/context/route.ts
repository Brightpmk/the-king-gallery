import { NextResponse } from "next/server";
import { toSafeErrorResponse } from "@/lib/server/errors";
import { NO_STORE_HEADERS } from "@/lib/server/security/request";
import { getLiveStoreCheckoutContext } from "@/lib/server/services/storefront-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const universitySlug = url.searchParams.get("university");
    const context = await getLiveStoreCheckoutContext(universitySlug);

    return NextResponse.json(
      {
        ok: true as const,
        ...context
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(
      error,
      "ไม่สามารถโหลดข้อมูลการจัดส่งและการชำระเงินได้ในขณะนี้"
    );
  }
}
