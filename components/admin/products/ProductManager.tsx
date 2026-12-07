"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  Pencil,
  Plus,
  Shirt,
  Tag,
  Trash2,
  X
} from "lucide-react";
import {
  ProductBulkConfirmDialog,
  type BulkProductDialogMode
} from "@/components/admin/products/ProductBulkConfirmDialog";
import { ProductDeleteDialog } from "@/components/admin/products/ProductDeleteDialog";
import { ProductFormDialog } from "@/components/admin/products/ProductFormDialog";
import { ProductGalleryManager } from "@/components/admin/products/ProductGalleryManager";
import type { University } from "@/lib/domain/catalog";
import type { AdminCollectionRecord } from "@/lib/server/supabase/collection-admin-repository";
import type { AdminProductRecord } from "@/lib/server/supabase/product-admin-repository";

type ProductManagerProps = {
  university: University;
  collection: AdminCollectionRecord;
  siblingCollections: Array<{ id: string; name: string }>;
  initialProducts: AdminProductRecord[];
};

export function ProductManager({
  university,
  collection,
  siblingCollections,
  initialProducts
}: ProductManagerProps) {
  const router = useRouter();
  const [products, setProducts] =
    useState<AdminProductRecord[]>(initialProducts);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const [formModal, setFormModal] = useState<
    | { open: false }
    | { open: true; mode: "create"; product: null }
    | { open: true; mode: "edit"; product: AdminProductRecord }
  >({ open: false });

  const [deleteTarget, setDeleteTarget] = useState<AdminProductRecord | null>(
    null
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDialog, setBulkDialog] = useState<
    | { open: false }
    | {
        open: true;
        mode: BulkProductDialogMode;
        targets: AdminProductRecord[];
      }
  >({ open: false });

  const [notice, setNotice] = useState<{
    tone: "ok" | "bad";
    text: string;
  } | null>(null);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedProducts = useMemo(
    () => products.filter((p) => selectedIdSet.has(p.id)),
    [products, selectedIdSet]
  );
  const allSelected =
    products.length > 0 && selectedProducts.length === products.length;

  function toggleProductSelection(productId: string) {
    setSelectedIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );
  }

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(products.map((p) => p.id));
    }
  }

  async function refreshProducts(successMessage?: string) {
    const response = await fetch(
      `/api/admin/products?collectionId=${encodeURIComponent(collection.id)}`,
      { cache: "no-store" }
    );
    const payload = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      products?: AdminProductRecord[];
      message?: string;
    };

    if (!response.ok || !payload.ok || !payload.products) {
      setNotice({
        tone: "bad",
        text: payload.message || "Unable to refresh products."
      });
      return;
    }

    const nextIds = new Set(payload.products.map((p) => p.id));
    setProducts(payload.products);
    setSelectedIds((prev) => prev.filter((id) => nextIds.has(id)));
    if (successMessage) {
      setNotice({ tone: "ok", text: successMessage });
    }
  }

  async function handleUpsertedProduct(
    successMessage: string,
    saved?: AdminProductRecord
  ) {
    if (!saved) {
      await refreshProducts(successMessage);
      return;
    }

    setProducts((prev) => {
      const idx = prev.findIndex((p) => p.id === saved.id);
      if (idx === -1) {
        return [...prev, saved];
      }
      const next = [...prev];
      next[idx] = saved;
      return next;
    });
    setNotice({ tone: "ok", text: successMessage });
  }

  function handleDeletedProduct(deletedId: string, successMessage: string) {
    setProducts((prev) => prev.filter((p) => p.id !== deletedId));
    setSelectedIds((prev) => prev.filter((id) => id !== deletedId));
    setNotice({ tone: "ok", text: successMessage });
  }

  async function handleToggleActive(product: AdminProductRecord) {
    setBusyId(product.id);
    setNotice(null);

    try {
      const nextActive = !product.active;
      const response = await fetch(`/api/admin/products/${product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: nextActive })
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        product?: AdminProductRecord;
        message?: string;
      };

      if (!response.ok || !payload.ok) {
        setNotice({
          tone: "bad",
          text: payload.message || "Unable to update product status."
        });
        return;
      }

      await handleUpsertedProduct(
        nextActive
          ? `Activated "${product.name} (${product.color})".`
          : `Deactivated "${product.name} (${product.color})".`,
        payload.product
      );
    } catch {
      setNotice({
        tone: "bad",
        text: "Network error while updating product status."
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDuplicateProduct(product: AdminProductRecord) {
    setBusyId(product.id);
    setNotice(null);

    try {
      const response = await fetch(
        `/api/admin/products/${product.id}/duplicate`,
        { method: "POST" }
      );
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        product?: AdminProductRecord;
        message?: string;
      };

      if (!response.ok || !payload.ok || !payload.product) {
        setNotice({
          tone: "bad",
          text: payload.message || "Unable to duplicate product."
        });
        return;
      }

      await handleUpsertedProduct(
        `Duplicated into inactive product "${payload.product.name}" (${payload.product.productId}).`,
        payload.product
      );
    } catch {
      setNotice({
        tone: "bad",
        text: "Network error while duplicating product."
      });
    } finally {
      setBusyId(null);
    }
  }

  async function commitReorder(nextOrder: AdminProductRecord[]) {
    const previousOrder = products;
    setProducts(nextOrder);
    setReordering(true);
    setNotice(null);

    try {
      const response = await fetch("/api/admin/products/reorder", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          collectionId: collection.id,
          orderedIds: nextOrder.map((p) => p.id)
        })
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        products?: AdminProductRecord[];
        message?: string;
      };

      if (!response.ok || !payload.ok || !payload.products) {
        setProducts(previousOrder);
        setNotice({
          tone: "bad",
          text: payload.message || "Unable to save product order."
        });
        return;
      }

      setProducts(payload.products);
      setNotice({ tone: "ok", text: "Updated product display order." });
    } catch {
      setProducts(previousOrder);
      setNotice({
        tone: "bad",
        text: "Network error while saving product order."
      });
    } finally {
      setReordering(false);
    }
  }

  function moveByIndex(fromIndex: number, toIndex: number) {
    if (toIndex < 0 || toIndex >= products.length || fromIndex === toIndex) {
      return;
    }
    const next = [...products];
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
    const fromIndex = products.findIndex((p) => p.id === draggedId);
    const toIndex = products.findIndex((p) => p.id === targetId);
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
        <Link
          href={`/admin/universities/${university.id}/collections`}
          className="admin-breadcrumb-link"
        >
          {university.nameEn}
        </Link>
        <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
        <span className="admin-breadcrumb-current">{collection.name}</span>
        <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
        <span className="admin-breadcrumb-current">Products</span>
      </nav>

      <div className="admin-page-head">
        <div className="admin-page-head-copy">
          <p className="eyebrow">Catalog Hierarchy — Level 3</p>
          <h2 className="display-md">
            {collection.name} Products ({products.length})
          </h2>
          <p className="body-sm flush-bottom">
            Default price ฿{collection.defaultPriceThb} (prefilled on new
            products). Manage jersey designs, sizes XS–10XL, and ordered
            galleries.
          </p>
        </div>

        <div className="admin-head-controls">
          {siblingCollections.length > 1 ? (
            <label className="admin-inline-select">
              <span className="sr-only">Switch collection</span>
              <select
                className="admin-input admin-select"
                value={collection.id}
                onChange={(event) => {
                  router.push(
                    `/admin/collections/${event.target.value}/products`
                  );
                }}
              >
                {siblingCollections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <button
            type="button"
            className="admin-btn admin-btn-primary"
            onClick={() =>
              setFormModal({ open: true, mode: "create", product: null })
            }
          >
            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Add Product</span>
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

      {products.length === 0 ? (
        <section className="admin-empty-state" aria-label="No products">
          <Shirt size={28} strokeWidth={1.5} aria-hidden="true" />
          <h3 className="display-md">No products in {collection.name}</h3>
          <p className="body-sm flush-bottom">
            Add your first jersey design/color. The base price will prefill from
            the collection default (฿{collection.defaultPriceThb}).
          </p>
          <button
            type="button"
            className="admin-btn admin-btn-primary"
            onClick={() =>
              setFormModal({ open: true, mode: "create", product: null })
            }
          >
            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Add First Product</span>
          </button>
        </section>
      ) : (
        <>
          <div className="bulk-toolbar" role="region" aria-label="Bulk product actions">
            <label className="admin-checkbox-row bulk-select-all">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleSelectAll}
                disabled={reordering}
              />
              <span>
                {selectedProducts.length > 0
                  ? `${selectedProducts.length} of ${products.length} selected`
                  : `Select all (${products.length})`}
              </span>
            </label>

            <div className="uni-actions-row">
              {selectedProducts.length === 0 ? (
                <button
                  type="button"
                  className="admin-btn admin-btn-sm"
                  disabled={reordering}
                  onClick={() =>
                    setBulkDialog({
                      open: true,
                      mode: "set_price",
                      targets: products
                    })
                  }
                >
                  <Tag size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>Bulk Update Collection Prices</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="admin-btn admin-btn-sm"
                    disabled={reordering}
                    onClick={() =>
                      setBulkDialog({
                        open: true,
                        mode: "set_price",
                        targets: selectedProducts
                      })
                    }
                  >
                    <Tag size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>Set Price ({selectedProducts.length})</span>
                  </button>

                  <button
                    type="button"
                    className="admin-btn admin-btn-sm"
                    disabled={reordering}
                    onClick={() =>
                      setBulkDialog({
                        open: true,
                        mode: "activate",
                        targets: selectedProducts
                      })
                    }
                  >
                    <Eye size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>Activate ({selectedProducts.length})</span>
                  </button>

                  <button
                    type="button"
                    className="admin-btn admin-btn-sm"
                    disabled={reordering}
                    onClick={() =>
                      setBulkDialog({
                        open: true,
                        mode: "deactivate",
                        targets: selectedProducts
                      })
                    }
                  >
                    <EyeOff size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>Deactivate ({selectedProducts.length})</span>
                  </button>

                  <button
                    type="button"
                    className="admin-btn admin-btn-sm admin-btn-ghost"
                    disabled={reordering}
                    onClick={() => setSelectedIds([])}
                  >
                    <span>Clear</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="uni-list" aria-label="Configured products">
            {products.map((product, index) => {
              const isRowBusy = busyId === product.id || reordering;
              const isSelected = selectedIdSet.has(product.id);

              return (
                <article
                  key={product.id}
                  className="uni-item"
                  draggable={!reordering && products.length > 1}
                  data-selected={isSelected ? "true" : "false"}
                  data-dragging={draggedId === product.id ? "true" : "false"}
                  data-drag-over={dragOverId === product.id ? "true" : "false"}
                  onDragStart={(event) => {
                    setDraggedId(product.id);
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", product.id);
                  }}
                  onDragOver={(event) => {
                    event.preventDefault();
                    if (dragOverId !== product.id) {
                      setDragOverId(product.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverId === product.id) {
                      setDragOverId(null);
                    }
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    handleDropOn(product.id);
                  }}
                  onDragEnd={() => {
                    setDraggedId(null);
                    setDragOverId(null);
                  }}
                >
                  <div className="uni-item-head">
                    <div className="uni-item-identity">
                      <label className="bulk-item-check">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={isRowBusy}
                          aria-label={`Select ${product.name} (${product.color})`}
                          onChange={() => toggleProductSelection(product.id)}
                        />
                      </label>

                      <span
                        className="uni-drag-handle"
                        aria-hidden="true"
                        title="Drag to reorder"
                      >
                        <GripVertical size={18} strokeWidth={1.75} />
                      </span>

                    <div className="uni-title-group">
                      <div className="uni-title-row">
                        <h3 className="uni-title-en">{product.name}</h3>
                        <span className="admin-badge">{product.color}</span>
                        <span
                          className={`admin-badge ${
                            product.active
                              ? "admin-badge-ok"
                              : "admin-badge-muted"
                          }`}
                        >
                          {product.active ? "Active" : "Inactive"}
                        </span>
                      </div>

                      {product.description ? (
                        <p className="body-sm flush-bottom">
                          {product.description}
                        </p>
                      ) : null}

                      <div className="uni-meta-row">
                        <span className="uni-slug-chip">
                          {product.productId}
                        </span>
                        <strong>Base ฿{product.basePriceThb}</strong>
                        <span>Order #{index + 1}</span>
                        <span>
                          Sizes: {product.availableSizes.join(", ")}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="uni-actions-row">
                    <button
                      type="button"
                      className="admin-btn admin-btn-sm admin-btn-icon"
                      aria-label={`Move ${product.name} up`}
                      title="Move up"
                      disabled={isRowBusy || index === 0}
                      onClick={() => moveByIndex(index, index - 1)}
                    >
                      <ArrowUp size={15} strokeWidth={1.75} aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      className="admin-btn admin-btn-sm admin-btn-icon"
                      aria-label={`Move ${product.name} down`}
                      title="Move down"
                      disabled={isRowBusy || index === products.length - 1}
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
                      onClick={() => handleToggleActive(product)}
                    >
                      {product.active ? (
                        <>
                          <EyeOff
                            size={14}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>Deactivate</span>
                        </>
                      ) : (
                        <>
                          <Eye
                            size={14}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>Activate</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      className="admin-btn admin-btn-sm"
                      disabled={isRowBusy}
                      onClick={() => handleDuplicateProduct(product)}
                      title="Duplicate product into a new inactive record with safe media reuse"
                    >
                      <Copy size={14} strokeWidth={1.75} aria-hidden="true" />
                      <span>Duplicate</span>
                    </button>

                    <button
                      type="button"
                      className="admin-btn admin-btn-sm"
                      disabled={isRowBusy}
                      onClick={() =>
                        setFormModal({
                          open: true,
                          mode: "edit",
                          product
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
                      onClick={() => setDeleteTarget(product)}
                    >
                      <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>

                <ProductGalleryManager
                  productUuid={product.id}
                  productName={`${product.name} (${product.color})`}
                  images={product.images}
                  disabled={isRowBusy}
                  onUpdated={handleUpsertedProduct}
                />
              </article>
            );
          })}
          </div>
        </>
      )}

      {bulkDialog.open ? (
        <ProductBulkConfirmDialog
          collectionId={collection.id}
          collectionName={collection.name}
          collectionDefaultPriceThb={collection.defaultPriceThb}
          mode={bulkDialog.mode}
          targetProducts={bulkDialog.targets}
          onClose={() => setBulkDialog({ open: false })}
          onApplied={async (message, updatedProducts) => {
            setSelectedIds([]);
            if (updatedProducts) {
              setProducts(updatedProducts);
              setNotice({ tone: "ok", text: message });
            } else {
              await refreshProducts(message);
            }
          }}
        />
      ) : null}

      {formModal.open ? (
        <ProductFormDialog
          mode={formModal.mode}
          collectionId={collection.id}
          collectionSlug={collection.slug}
          collectionName={collection.name}
          collectionDefaultPriceThb={collection.defaultPriceThb}
          collectionSizeSurcharges={collection.sizeSurcharges}
          product={formModal.product}
          onClose={() => setFormModal({ open: false })}
          onSaved={handleUpsertedProduct}
        />
      ) : null}

      {deleteTarget ? (
        <ProductDeleteDialog
          product={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={async (message) => {
            handleDeletedProduct(deleteTarget.id, message);
          }}
        />
      ) : null}
    </>
  );
}
