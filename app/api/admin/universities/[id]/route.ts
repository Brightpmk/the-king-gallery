import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { ValidationError, toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import {
  deleteAdminUniversity,
  updateAdminUniversity
} from "@/lib/server/services/university-admin-service";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();

    const { id } = await context.params;
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      throw new ValidationError("Request body must be valid JSON.");
    }

    const rawCampaign =
      body.homepageCampaign &&
      typeof body.homepageCampaign === "object" &&
      !Array.isArray(body.homepageCampaign)
        ? (body.homepageCampaign as Record<string, unknown>)
        : null;

    const university = await updateAdminUniversity(id, {
      ...(typeof body.nameTh === "string" ? { nameTh: body.nameTh } : {}),
      ...(typeof body.nameEn === "string" ? { nameEn: body.nameEn } : {}),
      ...(typeof body.slug === "string" ? { slug: body.slug } : {}),
      ...(typeof body.active === "boolean" ? { active: body.active } : {}),
      ...(rawCampaign
        ? {
            homepageCampaign: {
              ...(typeof rawCampaign.enabled === "boolean"
                ? { enabled: rawCampaign.enabled }
                : {}),
              ...(rawCampaign.featuredCollectionId === null ||
              typeof rawCampaign.featuredCollectionId === "string"
                ? { featuredCollectionId: rawCampaign.featuredCollectionId }
                : {}),
              ...(rawCampaign.imageAspectRatio !== undefined
                ? { imageAspectRatio: rawCampaign.imageAspectRatio }
                : {}),
              ...(rawCampaign.imageFit !== undefined
                ? { imageFit: rawCampaign.imageFit }
                : {}),
              ...(rawCampaign.headline === null ||
              typeof rawCampaign.headline === "string"
                ? { headline: rawCampaign.headline }
                : {}),
              ...(rawCampaign.subtitle === null ||
              typeof rawCampaign.subtitle === "string"
                ? { subtitle: rawCampaign.subtitle }
                : {}),
              ...(rawCampaign.description === null ||
              typeof rawCampaign.description === "string"
                ? { description: rawCampaign.description }
                : {}),
              ...(rawCampaign.ctaLabel === null ||
              typeof rawCampaign.ctaLabel === "string"
                ? { ctaLabel: rawCampaign.ctaLabel }
                : {})
            }
          }
        : {})
    });

    return Response.json(
      { ok: true, university },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to update university.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();

    const { id } = await context.params;
    const deleted = await deleteAdminUniversity(id);

    return Response.json(
      { ok: true, deleted },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to delete university.");
  }
}
