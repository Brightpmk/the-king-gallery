import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { ValidationError, toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import {
  getAdminStoreSettings,
  updateAdminStoreSettings
} from "@/lib/server/services/settings-admin-service";

export const runtime = "nodejs";

export async function GET() {
  try {
    await requireAdminSession();
    const settings = await getAdminStoreSettings();
    return Response.json(
      { ok: true, settings },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to load store settings.");
  }
}

export async function PATCH(request: Request) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      throw new ValidationError("Request body must be valid JSON.");
    }

    const settings = await updateAdminStoreSettings({
      ...(body.defaultBasePriceThb === null ||
      body.defaultBasePriceThb === ""
        ? { defaultBasePriceThb: null }
        : body.defaultBasePriceThb !== undefined
          ? { defaultBasePriceThb: Number(body.defaultBasePriceThb) }
          : {}),
      ...(body.defaultSizeSurchargesThb &&
      typeof body.defaultSizeSurchargesThb === "object"
        ? {
            defaultSizeSurchargesThb: body.defaultSizeSurchargesThb as Record<
              string,
              unknown
            >
          }
        : {}),
      ...(body.shippingFirstItemThb !== undefined
        ? { shippingFirstItemThb: Number(body.shippingFirstItemThb) }
        : {}),
      ...(body.shippingAdditionalItemThb !== undefined
        ? { shippingAdditionalItemThb: Number(body.shippingAdditionalItemThb) }
        : {}),
      ...(body.paymentPayeeName === null ||
      typeof body.paymentPayeeName === "string"
        ? { paymentPayeeName: body.paymentPayeeName }
        : {}),
      ...(body.paymentAccountLabel === null ||
      typeof body.paymentAccountLabel === "string"
        ? { paymentAccountLabel: body.paymentAccountLabel }
        : {}),
      ...(body.paymentInstructions === null ||
      typeof body.paymentInstructions === "string"
        ? { paymentInstructions: body.paymentInstructions }
        : {}),
      ...(body.maxOrderQuantity === null || body.maxOrderQuantity === ""
        ? { maxOrderQuantity: null }
        : body.maxOrderQuantity !== undefined
          ? { maxOrderQuantity: Number(body.maxOrderQuantity) }
          : {}),
      ...(typeof body.quantityDiscountEnabled === "boolean"
        ? { quantityDiscountEnabled: body.quantityDiscountEnabled }
        : {}),
      ...(body.quantityDiscountMinQty !== undefined
        ? { quantityDiscountMinQty: Number(body.quantityDiscountMinQty) }
        : {}),
      ...(body.quantityDiscountAmountThb !== undefined
        ? { quantityDiscountAmountThb: Number(body.quantityDiscountAmountThb) }
        : {})
    });

    return Response.json(
      { ok: true, settings },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to save store settings.");
  }
}
