"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Eye,
  EyeOff,
  FolderKanban,
  GripVertical,
  LayoutTemplate,
  Pencil,
  Plus,
  Trash2,
  X
} from "lucide-react";
import { HomepageCampaignDialog } from "@/components/admin/universities/HomepageCampaignDialog";
import { UniversityDeleteDialog } from "@/components/admin/universities/UniversityDeleteDialog";
import { UniversityFormDialog } from "@/components/admin/universities/UniversityFormDialog";
import type { University } from "@/lib/domain/catalog";
import type { AdminUniversityRecord } from "@/lib/server/supabase/university-admin-repository";

type UniversityManagerProps = {
  initialUniversities: AdminUniversityRecord[];
};

export function UniversityManager({
  initialUniversities
}: UniversityManagerProps) {
  const [universities, setUniversities] =
    useState<AdminUniversityRecord[]>(initialUniversities);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const [formModal, setFormModal] = useState<
    | { open: false }
    | { open: true; mode: "create"; university: null }
    | { open: true; mode: "edit"; university: AdminUniversityRecord }
  >({ open: false });

  const [campaignTarget, setCampaignTarget] =
    useState<AdminUniversityRecord | null>(null);

  const [deleteTarget, setDeleteTarget] =
    useState<AdminUniversityRecord | null>(null);

  const [notice, setNotice] = useState<{
    tone: "ok" | "bad";
    text: string;
  } | null>(null);

  async function refreshUniversities(successMessage?: string) {
    const response = await fetch("/api/admin/universities", {
      cache: "no-store"
    });
    const payload = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      universities?: AdminUniversityRecord[];
      message?: string;
    };

    if (!response.ok || !payload.ok || !payload.universities) {
      setNotice({
        tone: "bad",
        text: payload.message || "Unable to refresh universities list."
      });
      return;
    }

    setUniversities(payload.universities);
    if (successMessage) {
      setNotice({ tone: "ok", text: successMessage });
    }
  }

  async function handleSavedUniversity(
    successMessage: string,
    saved?: University
  ) {
    if (!saved) {
      await refreshUniversities(successMessage);
      return;
    }

    setUniversities((prev) => {
      const idx = prev.findIndex((u) => u.id === saved.id);
      if (idx === -1) {
        return [
          ...prev,
          {
            ...saved,
            collectionCount: 0,
            productCount: 0,
            pickupPointCount: 0,
            collections: []
          }
        ];
      }
      const existing = prev[idx];
      if (!existing) {
        return prev;
      }
      const next = [...prev];
      next[idx] = { ...existing, ...saved };
      return next;
    });
    setNotice({ tone: "ok", text: successMessage });
  }

  function handleDeletedUniversity(deletedId: string, successMessage: string) {
    setUniversities((prev) => prev.filter((u) => u.id !== deletedId));
    setNotice({ tone: "ok", text: successMessage });
  }

  async function handleToggleActive(university: AdminUniversityRecord) {
    setBusyId(university.id);
    setNotice(null);

    try {
      const nextActive = !university.active;
      const response = await fetch(`/api/admin/universities/${university.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: nextActive })
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        university?: University;
        message?: string;
      };

      if (!response.ok || !payload.ok) {
        setNotice({
          tone: "bad",
          text: payload.message || "Unable to update active state."
        });
        return;
      }

      const message = nextActive
        ? `Activated "${university.nameEn}".`
        : `Deactivated "${university.nameEn}".`;
      if (payload.university) {
        setUniversities((prev) =>
          prev.map((u) =>
            u.id === university.id ? { ...u, ...payload.university } : u
          )
        );
        setNotice({ tone: "ok", text: message });
      } else {
        await refreshUniversities(message);
      }
    } catch {
      setNotice({
        tone: "bad",
        text: "Network error while updating university status."
      });
    } finally {
      setBusyId(null);
    }
  }

  async function commitReorder(nextOrder: AdminUniversityRecord[]) {
    const previousOrder = universities;
    setUniversities(nextOrder);
    setReordering(true);
    setNotice(null);

    try {
      const response = await fetch("/api/admin/universities/reorder", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedIds: nextOrder.map((u) => u.id) })
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        universities?: AdminUniversityRecord[];
        message?: string;
      };

      if (!response.ok || !payload.ok || !payload.universities) {
        setUniversities(previousOrder);
        setNotice({
          tone: "bad",
          text: payload.message || "Unable to save university order."
        });
        return;
      }

      setUniversities(payload.universities);
      setNotice({ tone: "ok", text: "Updated university display order." });
    } catch {
      setUniversities(previousOrder);
      setNotice({
        tone: "bad",
        text: "Network error while saving university order."
      });
    } finally {
      setReordering(false);
    }
  }

  function moveByIndex(fromIndex: number, toIndex: number) {
    if (
      toIndex < 0 ||
      toIndex >= universities.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    const next = [...universities];
    const [moved] = next.splice(fromIndex, 1);
    if (!moved) {
      return;
    }
    next.splice(toIndex, 0, moved);
    void commitReorder(next);
  }

  function handleDropOn(targetId: string) {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }

    const fromIndex = universities.findIndex((u) => u.id === draggedId);
    const toIndex = universities.findIndex((u) => u.id === targetId);
    setDraggedId(null);
    setDragOverId(null);

    if (fromIndex !== -1 && toIndex !== -1) {
      moveByIndex(fromIndex, toIndex);
    }
  }

  return (
    <>
      <div className="admin-page-head">
        <div className="admin-page-head-copy">
          <p className="eyebrow">Catalog Hierarchy — Level 1</p>
          <h2 className="display-md">Universities ({universities.length})</h2>
          <p className="body-sm flush-bottom">
            Create, edit, reorder, and activate or deactivate campuses. Drag
            cards or use the Up/Down buttons to reorder.
          </p>
        </div>

        <button
          type="button"
          className="admin-btn admin-btn-primary"
          onClick={() =>
            setFormModal({ open: true, mode: "create", university: null })
          }
        >
          <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>Add University</span>
        </button>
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

      {universities.length === 0 ? (
        <section className="admin-empty-state" aria-label="No universities">
          <Building2 size={28} strokeWidth={1.5} aria-hidden="true" />
          <h3 className="display-md">No universities yet</h3>
          <p className="body-sm flush-bottom">
            Add your first university campus (for example Bangmod, Ladkrabang,
            or North Bangkok) to begin configuring the catalog.
          </p>
          <button
            type="button"
            className="admin-btn admin-btn-primary"
            onClick={() =>
              setFormModal({ open: true, mode: "create", university: null })
            }
          >
            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Add First University</span>
          </button>
        </section>
      ) : (
        <div className="uni-list" aria-label="Configured universities">
          {universities.map((university, index) => {
            const isRowBusy = busyId === university.id || reordering;

            return (
              <article
                key={university.id}
                className="uni-item"
                draggable={!reordering && universities.length > 1}
                data-dragging={draggedId === university.id ? "true" : "false"}
                data-drag-over={dragOverId === university.id ? "true" : "false"}
                onDragStart={(event) => {
                  setDraggedId(university.id);
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", university.id);
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (dragOverId !== university.id) {
                    setDragOverId(university.id);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverId === university.id) {
                    setDragOverId(null);
                  }
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  handleDropOn(university.id);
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
                        <h3 className="uni-title-en">{university.nameEn}</h3>
                        <span
                          className={`admin-badge ${
                            university.active
                              ? "admin-badge-ok"
                              : "admin-badge-muted"
                          }`}
                        >
                          {university.active ? "Active" : "Inactive"}
                        </span>
                      </div>

                      <p className="uni-title-th">{university.nameTh}</p>

                      <div className="uni-meta-row">
                        <span className="uni-slug-chip">
                          /shop/{university.slug}
                        </span>
                        <span>Order #{index + 1}</span>
                        <span>{university.collectionCount} collections</span>
                        <span>{university.productCount} products</span>
                        <span>{university.pickupPointCount} pickup points</span>
                      </div>

                      <p className="caption flush-bottom">
                        {(() => {
                          const camp = university.homepageCampaign;
                          if (!camp.enabled) {
                            return "Homepage Campaign: Hidden";
                          }
                          const featured = camp.featuredCollectionId
                            ? university.collections.find(
                                (c) => c.id === camp.featuredCollectionId
                              )
                            : null;
                          const parts = [
                            featured
                              ? `Featured: ${featured.name}`
                              : "Featured: Auto"
                          ];
                          if (camp.imageUrl || camp.mobileImageUrl) {
                            parts.push(
                              camp.imageUrl && camp.mobileImageUrl
                                ? "Custom desktop + mobile art"
                                : camp.imageUrl
                                  ? "Custom desktop art"
                                  : "Custom mobile art"
                            );
                          }
                          parts.push(
                            `${camp.imageAspectRatio} · ${camp.imageFit}`
                          );
                          return `Homepage Campaign: ${parts.join(" · ")}`;
                        })()}
                      </p>
                    </div>
                  </div>

                  <div className="uni-actions-row">
                    <Link
                      href={`/admin/universities/${university.id}/collections`}
                      className="admin-btn admin-btn-sm admin-btn-primary"
                    >
                      <FolderKanban
                        size={14}
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>Collections ({university.collectionCount})</span>
                    </Link>

                    <button
                      type="button"
                      className="admin-btn admin-btn-sm admin-btn-icon"
                      aria-label={`Move ${university.nameEn} up`}
                      title="Move up"
                      disabled={isRowBusy || index === 0}
                      onClick={() => moveByIndex(index, index - 1)}
                    >
                      <ArrowUp size={15} strokeWidth={1.75} aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      className="admin-btn admin-btn-sm admin-btn-icon"
                      aria-label={`Move ${university.nameEn} down`}
                      title="Move down"
                      disabled={isRowBusy || index === universities.length - 1}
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
                      onClick={() => handleToggleActive(university)}
                    >
                      {university.active ? (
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
                      onClick={() => setCampaignTarget(university)}
                    >
                      <LayoutTemplate
                        size={14}
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>Homepage Campaign</span>
                    </button>

                    <button
                      type="button"
                      className="admin-btn admin-btn-sm"
                      disabled={isRowBusy}
                      onClick={() =>
                        setFormModal({
                          open: true,
                          mode: "edit",
                          university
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
                      onClick={() => setDeleteTarget(university)}
                    >
                      <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {formModal.open ? (
        <UniversityFormDialog
          mode={formModal.mode}
          university={formModal.university}
          onClose={() => setFormModal({ open: false })}
          onSaved={handleSavedUniversity}
        />
      ) : null}

      {campaignTarget ? (
        <HomepageCampaignDialog
          university={campaignTarget}
          onClose={() => setCampaignTarget(null)}
          onSaved={handleSavedUniversity}
        />
      ) : null}

      {deleteTarget ? (
        <UniversityDeleteDialog
          university={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={async (message) => {
            handleDeletedUniversity(deleteTarget.id, message);
          }}
        />
      ) : null}
    </>
  );
}
