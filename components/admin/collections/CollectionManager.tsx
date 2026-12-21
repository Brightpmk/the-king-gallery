"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  FolderKanban,
  GripVertical,
  Pencil,
  Plus,
  Ruler,
  Shirt,
  Trash2,
  X
} from "lucide-react";
import { CollectionDeleteDialog } from "@/components/admin/collections/CollectionDeleteDialog";
import { CollectionFormDialog } from "@/components/admin/collections/CollectionFormDialog";
import { CollectionMediaControl } from "@/components/admin/collections/CollectionMediaControl";
import { SizeGuideDialog } from "@/components/admin/collections/SizeGuideDialog";
import {
  formatImageDisplaySummary,
  type SizeSurchargeMap,
  type University
} from "@/lib/domain/catalog";
import { summarizeSizeGuide } from "@/lib/domain/size-guide";
import { JERSEY_SIZES } from "@/lib/domain/sizes";
import type { AdminCollectionRecord } from "@/lib/server/supabase/collection-admin-repository";

type CollectionManagerProps = {
  university: University;
  allUniversities: University[];
  initialCollections: AdminCollectionRecord[];
  defaultPriceThb: number | null;
  defaultSizeSurcharges: SizeSurchargeMap;
};

function summarizeNonZeroSurcharges(surcharges: SizeSurchargeMap): string {
  const nonZero = JERSEY_SIZES.filter((size) => (surcharges[size] ?? 0) > 0).map(
    (size) => `${size} +฿${surcharges[size]}`
  );
  return nonZero.length > 0 ? nonZero.join(" · ") : "No size surcharges";
}

export function CollectionManager({
  university,
  allUniversities,
  initialCollections,
  defaultPriceThb,
  defaultSizeSurcharges
}: CollectionManagerProps) {
  const router = useRouter();
  const [collections, setCollections] =
    useState<AdminCollectionRecord[]>(initialCollections);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const [formModal, setFormModal] = useState<
    | { open: false }
    | { open: true; mode: "create"; collection: null }
    | { open: true; mode: "edit"; collection: AdminCollectionRecord }
  >({ open: false });
  const [sizeGuideTarget, setSizeGuideTarget] =
    useState<AdminCollectionRecord | null>(null);

  const [deleteTarget, setDeleteTarget] =
    useState<AdminCollectionRecord | null>(null);

  const [notice, setNotice] = useState<{
    tone: "ok" | "bad";
    text: string;
  } | null>(null);

  async function refreshCollections(successMessage?: string) {
    const response = await fetch(
      `/api/admin/collections?universityId=${encodeURIComponent(university.id)}`,
      { cache: "no-store" }
    );
    const payload = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      collections?: AdminCollectionRecord[];
      message?: string;
    };

    if (!response.ok || !payload.ok || !payload.collections) {
      setNotice({
        tone: "bad",
        text: payload.message || "Unable to refresh collections."
      });
      return;
    }

    setCollections(payload.collections);
    if (successMessage) {
      setNotice({ tone: "ok", text: successMessage });
    }
  }

  async function handleUpsertedCollection(
    successMessage: string,
    saved?: AdminCollectionRecord
  ) {
    if (!saved) {
      await refreshCollections(successMessage);
      return;
    }

    setCollections((prev) => {
      const idx = prev.findIndex((c) => c.id === saved.id);
      if (idx === -1) {
        return [...prev, saved];
      }
      const next = [...prev];
      next[idx] = saved;
      return next;
    });
    setNotice({ tone: "ok", text: successMessage });
  }

  function handleDeletedCollection(deletedId: string, successMessage: string) {
    setCollections((prev) => prev.filter((c) => c.id !== deletedId));
    setNotice({ tone: "ok", text: successMessage });
  }

  async function handleToggleActive(collection: AdminCollectionRecord) {
    setBusyId(collection.id);
    setNotice(null);

    try {
      const nextActive = !collection.active;
      const response = await fetch(`/api/admin/collections/${collection.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: nextActive })
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        collection?: AdminCollectionRecord;
        message?: string;
      };

      if (!response.ok || !payload.ok) {
        setNotice({
          tone: "bad",
          text: payload.message || "Unable to update collection status."
        });
        return;
      }

      await handleUpsertedCollection(
        nextActive
          ? `Opened "${collection.name}" for pre-order.`
          : `Closed "${collection.name}".`,
        payload.collection
      );
    } catch {
      setNotice({
        tone: "bad",
        text: "Network error while updating collection status."
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDuplicateSettings(collection: AdminCollectionRecord) {
    setBusyId(collection.id);
    setNotice(null);

    try {
      const response = await fetch(
        `/api/admin/collections/${collection.id}/duplicate`,
        { method: "POST" }
      );
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        collection?: AdminCollectionRecord;
        message?: string;
      };

      if (!response.ok || !payload.ok || !payload.collection) {
        setNotice({
          tone: "bad",
          text: payload.message || "Unable to duplicate collection settings."
        });
        return;
      }

      await handleUpsertedCollection(
        `Duplicated settings into inactive collection "${payload.collection.name}" (no products copied).`,
        payload.collection
      );
    } catch {
      setNotice({
        tone: "bad",
        text: "Network error while duplicating collection settings."
      });
    } finally {
      setBusyId(null);
    }
  }

  async function commitReorder(nextOrder: AdminCollectionRecord[]) {
    const previousOrder = collections;
    setCollections(nextOrder);
    setReordering(true);
    setNotice(null);

    try {
      const response = await fetch("/api/admin/collections/reorder", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          universityId: university.id,
          orderedIds: nextOrder.map((c) => c.id)
        })
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        collections?: AdminCollectionRecord[];
        message?: string;
      };

      if (!response.ok || !payload.ok || !payload.collections) {
        setCollections(previousOrder);
        setNotice({
          tone: "bad",
          text: payload.message || "Unable to save collection order."
        });
        return;
      }

      setCollections(payload.collections);
      setNotice({ tone: "ok", text: "Updated collection display order." });
    } catch {
      setCollections(previousOrder);
      setNotice({
        tone: "bad",
        text: "Network error while saving collection order."
      });
    } finally {
      setReordering(false);
    }
  }

  function moveByIndex(fromIndex: number, toIndex: number) {
    if (
      toIndex < 0 ||
      toIndex >= collections.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    const next = [...collections];
    const [moved] = next.splice(fromIndex, 1);
    if (!moved) return;
    next.splice(toIndex, 0, moved);
    void commitReorder(next);
  }

  function handleDropOn(targetId: string) {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const fromIndex = collections.findIndex((c) => c.id === draggedId);
    const toIndex = collections.findIndex((c) => c.id === targetId);
    setDraggedId(null);
    setDragOverId(null);
    if (fromIndex !== -1 && toIndex !== -1) {
      moveByIndex(fromIndex, toIndex);
    }
  }

  return (
    <>
      <nav className="admin-breadcrumb" aria-label="Catalog hierarchy">
        <Link href="/admin/universities" className="admin-breadcrumb-link">
          Universities
        </Link>
        <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
        <span className="admin-breadcrumb-current">{university.nameEn}</span>
        <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
        <span className="admin-breadcrumb-current">Collections</span>
      </nav>

      <div className="admin-page-head">
        <div className="admin-page-head-copy">
          <p className="eyebrow">Catalog Hierarchy — Level 2</p>
          <h2 className="display-md">
            {university.nameEn} Collections ({collections.length})
          </h2>
          <p className="body-sm flush-bottom">
            Configure default prices, per-size surcharges, size charts, covers,
            and ordering visibility. Open any collection to manage its products.
          </p>
        </div>

        <div className="admin-head-controls">
          {allUniversities.length > 1 ? (
            <label className="admin-inline-select">
              <span className="sr-only">Switch university</span>
              <select
                className="admin-input admin-select"
                value={university.id}
                onChange={(event) => {
                  router.push(
                    `/admin/universities/${event.target.value}/collections`
                  );
                }}
              >
                {allUniversities.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nameEn} ({u.slug})
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <button
            type="button"
            className="admin-btn admin-btn-primary"
            onClick={() =>
              setFormModal({ open: true, mode: "create", collection: null })
            }
          >
            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Add Collection</span>
          </button>
        </div>
      </div>

      {notice ? (
        <div
          className={`admin-alert ${
            notice.tone === "ok" ? "admin-alert-ok" : "admin-alert-bad"
          }`}
          role={notice.tone === "bad" ? "alert" : "status"}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            className="admin-btn admin-btn-ghost admin-btn-icon"
            aria-label="Dismiss notification"
            onClick={() => setNotice(null)}
          >
            <X size={15} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {collections.length === 0 ? (
        <section className="admin-empty-state" aria-label="No collections">
          <FolderKanban size={28} strokeWidth={1.5} aria-hidden="true" />
          <h3 className="display-md">No collections in {university.nameEn}</h3>
          <p className="body-sm flush-bottom">
            Create your first collection to set default jersey pricing, size
            surcharges, and size chart before adding products.
          </p>
          <button
            type="button"
            className="admin-btn admin-btn-primary"
            onClick={() =>
              setFormModal({ open: true, mode: "create", collection: null })
            }
          >
            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Add First Collection</span>
          </button>
        </section>
      ) : (
        <div className="uni-list" aria-label="Configured collections">
          {collections.map((collection, index) => {
            const isRowBusy = busyId === collection.id || reordering;

            return (
              <article
                key={collection.id}
                className="uni-item"
                draggable={!reordering && collections.length > 1}
                data-dragging={draggedId === collection.id ? "true" : "false"}
                data-drag-over={dragOverId === collection.id ? "true" : "false"}
                onDragStart={(event) => {
                  setDraggedId(collection.id);
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", collection.id);
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (dragOverId !== collection.id) {
                    setDragOverId(collection.id);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverId === collection.id) {
                    setDragOverId(null);
                  }
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  handleDropOn(collection.id);
                }}
                onDragEnd={() => {
                  setDraggedId(null);
                  setDragOverId(null);
                }}
              >
                <div className="uni-item-head">
                  <div className="uni-item-identity">
                    <span
                      className="uni-drag-handle"
                      aria-hidden="true"
                      title="Drag to reorder"
                    >
                      <GripVertical size={18} strokeWidth={1.75} />
                    </span>

                    <div className="uni-title-group">
                      <div className="uni-title-row">
                        <h3 className="uni-title-en">{collection.name}</h3>
                        <span
                          className={`admin-badge ${
                            collection.active
                              ? "admin-badge-ok"
                              : "admin-badge-muted"
                          }`}
                        >
                          {collection.active ? "Open" : "Closed"}
                        </span>
                        {!collection.active && collection.showWhenClosed ? (
                          <span className="admin-badge">
                            Visible as Closed
                          </span>
                        ) : null}
                      </div>

                      {collection.description ? (
                        <p className="body-sm flush-bottom">
                          {collection.description}
                        </p>
                      ) : null}

                      <div className="uni-meta-row">
                        <span className="uni-slug-chip">
                          /shop/{university.slug}/{collection.slug}
                        </span>
                        <span>Default ฿{collection.defaultPriceThb}</span>
                        <span>Order #{index + 1}</span>
                        <span>{collection.productCount} products</span>
                      </div>

                      <p className="caption flush-bottom">
                        {summarizeNonZeroSurcharges(collection.sizeSurcharges)}
                      </p>
                      <p className="caption flush-bottom">
                        {`Cover: ${formatImageDisplaySummary(
                          collection.coverImageAspectRatio,
                          collection.coverImageFit
                        )} · Products: ${formatImageDisplaySummary(
                          collection.productImageAspectRatio,
                          collection.productImageFit
                        )} · Size Guide: ${
                          summarizeSizeGuide(collection.sizeGuide) ??
                          (collection.sizeChartImageUrl
                            ? "Image fallback"
                            : "Not configured")
                        }`}
                      </p>
                    </div>
                  </div>

                  <div className="uni-actions-row">
                    <Link
                      href={`/admin/collections/${collection.id}/products`}
                      className="admin-btn admin-btn-sm admin-btn-primary"
                    >
                      <Shirt size={14} strokeWidth={1.75} aria-hidden="true" />
                      <span>Products ({collection.productCount})</span>
                    </Link>

                    <button
                      type="button"
                      className="admin-btn admin-btn-sm admin-btn-icon"
                      aria-label={`Move ${collection.name} up`}
                      title="Move up"
                      disabled={isRowBusy || index === 0}
                      onClick={() => moveByIndex(index, index - 1)}
                    >
                      <ArrowUp size={15} strokeWidth={1.75} aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      className="admin-btn admin-btn-sm admin-btn-icon"
                      aria-label={`Move ${collection.name} down`}
                      title="Move down"
                      disabled={isRowBusy || index === collections.length - 1}
                      onClick={() => moveByIndex(index, index + 1)}
                    >
                      <ArrowDown
                        size={15}
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </button>

                    <button
                      type="button"
                      className="admin-btn admin-btn-sm"
                      disabled={isRowBusy}
                      onClick={() => handleToggleActive(collection)}
                    >
                      {collection.active ? (
                        <>
                          <EyeOff
                            size={14}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>Close</span>
                        </>
                      ) : (
                        <>
                          <Eye
                            size={14}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>Open</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      className="admin-btn admin-btn-sm"
                      disabled={isRowBusy}
                      onClick={() => setSizeGuideTarget(collection)}
                      title="Edit structured size guide table"
                    >
                      <Ruler size={14} strokeWidth={1.75} aria-hidden="true" />
                      <span>Size Guide</span>
                    </button>

                    <button
                      type="button"
                      className="admin-btn admin-btn-sm"
                      disabled={isRowBusy}
                      onClick={() => handleDuplicateSettings(collection)}
                      title="Duplicate settings, surcharges, and size guide (no products)"
                    >
                      <Copy size={14} strokeWidth={1.75} aria-hidden="true" />
                      <span>Duplicate Settings</span>
                    </button>

                    <button
                      type="button"
                      className="admin-btn admin-btn-sm"
                      disabled={isRowBusy}
                      onClick={() =>
                        setFormModal({
                          open: true,
                          mode: "edit",
                          collection
                        })
                      }
                    >
                      <Pencil size={14} strokeWidth={1.75} aria-hidden="true" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      className="admin-btn admin-btn-sm admin-btn-danger"
                      disabled={isRowBusy}
                      onClick={() => setDeleteTarget(collection)}
                    >
                      <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>

                <div className="uni-artwork-grid">
                  <CollectionMediaControl
                    collectionId={collection.id}
                    collectionName={collection.name}
                    slot="cover"
                    currentUrl={collection.coverImageUrl}
                    disabled={isRowBusy}
                    onUpdated={handleUpsertedCollection}
                  />
                  <CollectionMediaControl
                    collectionId={collection.id}
                    collectionName={collection.name}
                    slot="size_chart"
                    currentUrl={collection.sizeChartImageUrl}
                    disabled={isRowBusy}
                    onUpdated={handleUpsertedCollection}
                  />
                </div>
              </article>
            );
          })}
        </div>
      )}

      {formModal.open ? (
        <CollectionFormDialog
          mode={formModal.mode}
          universityId={university.id}
          universityName={university.nameEn}
          collection={formModal.collection}
          defaultPriceThb={defaultPriceThb}
          defaultSizeSurcharges={defaultSizeSurcharges}
          onClose={() => setFormModal({ open: false })}
          onSaved={handleUpsertedCollection}
        />
      ) : null}

      {sizeGuideTarget ? (
        <SizeGuideDialog
          universityName={university.nameEn}
          collection={sizeGuideTarget}
          onClose={() => setSizeGuideTarget(null)}
          onSaved={handleUpsertedCollection}
        />
      ) : null}

      {deleteTarget ? (
        <CollectionDeleteDialog
          collection={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={async (message) => {
            handleDeletedCollection(deleteTarget.id, message);
          }}
        />
      ) : null}
    </>
  );
}
