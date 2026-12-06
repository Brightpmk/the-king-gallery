import { NextResponse } from "next/server";
import {
  normalizeTrackingName,
  normalizeTrackingPhone
} from "@/lib/domain/orders";
import {
  DEFAULT_TRACKING_PAGE_SIZE,
  MAX_TRACKING_NAME_LENGTH,
  MAX_TRACKING_PAGE_SIZE,
  MAX_TRACKING_PHONE_LENGTH,
  type TrackingSearchMode
} from "@/lib/domain/tracking";
import { ValidationError, toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertDeclaredContentLengthWithinLimit,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import {
  RATE_LIMIT_POLICIES,
  enforceRequestRateLimit
} from "@/lib/server/services/rate-limit-service";
import { findOrdersForPublicTracking } from "@/lib/server/supabase/order-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_TRACKING_REQUEST_BYTES = 4_096;

export async function POST(request: Request) {
  try {
    assertSameOriginRequest(request, "ไม่อนุญาตให้ค้นหาจากโดเมนภายนอก");
    assertDeclaredContentLengthWithinLimit(
      request,
      MAX_TRACKING_REQUEST_BYTES,
      "ข้อมูลค้นหายาวเกินกำหนด"
    );

    await enforceRequestRateLimit(
      request,
      RATE_LIMIT_POLICIES.publicTracking,
      "มีการค้นหาคำสั่งซื้อถี่เกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง"
    );

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ValidationError("รูปแบบคำขอค้นหาไม่ถูกต้อง");
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ValidationError("รูปแบบคำขอค้นหาไม่ถูกต้อง");
    }

    const record = body as Record<string, unknown>;
    const rawMode = record.mode;
    const mode: TrackingSearchMode | null =
      rawMode === "phone" || rawMode === "full_name" ? rawMode : null;
    if (!mode) {
      throw new ValidationError("กรุณาเลือกวิธีค้นหาด้วยเบอร์โทรศัพท์หรือชื่อ-นามสกุล");
    }

    const rawValue = typeof record.value === "string" ? record.value : "";
    const trimmed = rawValue.trim();

    if (mode === "phone") {
      if (!trimmed || trimmed.length > MAX_TRACKING_PHONE_LENGTH) {
        throw new ValidationError("กรุณากรอกเบอร์โทรศัพท์ให้ถูกต้อง");
      }
      const normalizedPhone = normalizeTrackingPhone(trimmed);
      if (normalizedPhone.length < 9 || normalizedPhone.length > 15) {
        throw new ValidationError(
          "กรุณากรอกเบอร์โทรศัพท์อย่างน้อย 9 หลักให้ตรงกับตอนสั่งซื้อ"
        );
      }
    } else {
      if (!trimmed || trimmed.length > MAX_TRACKING_NAME_LENGTH) {
        throw new ValidationError("กรุณากรอกชื่อ-นามสกุลให้ถูกต้อง");
      }
      const normalizedName = normalizeTrackingName(trimmed);
      if (normalizedName.length < 2) {
        throw new ValidationError("กรุณากรอกชื่อ-นามสกุลให้ครบถ้วน");
      }
    }

    const rawPage =
      typeof record.page === "number" && Number.isFinite(record.page)
        ? Math.floor(record.page)
        : 1;
    const rawPageSize =
      typeof record.pageSize === "number" && Number.isFinite(record.pageSize)
        ? Math.floor(record.pageSize)
        : DEFAULT_TRACKING_PAGE_SIZE;

    const page = Math.max(1, Math.min(50, rawPage));
    const pageSize = Math.max(
      1,
      Math.min(MAX_TRACKING_PAGE_SIZE, rawPageSize)
    );

    // Never log search terms or raw customer identifiers.
    const result = await findOrdersForPublicTracking({
      mode,
      query: trimmed,
      page,
      pageSize
    });

    return NextResponse.json(
      {
        ok: true as const,
        orders: result.orders,
        page: result.page,
        pageSize: result.pageSize,
        totalCount: result.totalCount,
        hasMore: result.hasMore
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(
      error,
      "ไม่สามารถตรวจสอบคำสั่งซื้อได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง"
    );
  }
}
