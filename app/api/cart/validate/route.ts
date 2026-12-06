import { SERVER_MAX_JERSEYS_PER_ORDER_CEILING } from "@/lib/domain/customization";
import { ValidationError, toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import { getAuthoritativeStoreSettings } from "@/lib/server/services/catalog-service";
import {
  MAX_CART_VALIDATION_PRODUCTS,
  resolveCartProductStatuses
} from "@/lib/server/services/storefront-service";
import type { StoreCartValidationResponse } from "@/lib/storefront/types";

export const runtime = "nodejs";

/**
 * Reconciles a shopper's device-local cart against live Supabase catalog
 * eligibility, pricing, size surcharges, and store order rules.
 *
 * Read-only display/recovery endpoint; never persists orders or accepts client
 * prices as authoritative.
 */
export async function POST(request: Request) {
  try {
    assertSameOriginRequest(request);

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      throw new ValidationError("Request body must be valid JSON.");
    }

    if (!Array.isArray(body.productIds)) {
      throw new ValidationError("productIds must be an array.");
    }

    if (body.productIds.length > MAX_CART_VALIDATION_PRODUCTS) {
      throw new ValidationError(
        `A maximum of ${MAX_CART_VALIDATION_PRODUCTS} distinct products can be validated at once.`
      );
    }

    const productIds = body.productIds.filter(
      (id): id is string => typeof id === "string" && id.trim().length > 0
    );

    const [settings, products] = await Promise.all([
      getAuthoritativeStoreSettings(),
      resolveCartProductStatuses(productIds)
    ]);

    const payload: StoreCartValidationResponse = {
      ok: true,
      rules: {
        maxOrderQuantity: settings.maxOrderQuantity,
        serverMaxJerseys: SERVER_MAX_JERSEYS_PER_ORDER_CEILING,
        shippingRates: settings.shippingRates,
        quantityDiscount: settings.quantityDiscount
      },
      products
    };

    return Response.json(payload, {
      status: 200,
      headers: NO_STORE_HEADERS
    });
  } catch (error) {
    return toSafeErrorResponse(
      error,
      "Unable to verify cart availability right now."
    );
  }
}
