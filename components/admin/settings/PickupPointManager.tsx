"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Building2,
  Eye,
  EyeOff,
  GripVertical,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  X
} from "lucide-react";
import type { PickupPoint, University } from "@/lib/domain/catalog";

type PickupPointManagerProps = {
  universities: University[];
  initialPickupPoints: PickupPoint[];
};

export function PickupPointManager({
  universities,
  initialPickupPoints
}: PickupPointManagerProps) {
  const [selectedUniversityId, setSelectedUniversityId] = useState(
    universities[0]?.id ?? ""
  );
  const [allPoints, setAllPoints] =
    useState<PickupPoint[]>(initialPickupPoints);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    tone: "ok" | "bad";
    text: string;
  } | null>(null);

  // Create/Edit modal state
  const [formModal, setFormModal] = useState<
    | { open: false }
    | { open: true; mode: "create"; point: null }
    | { open: true; mode: "edit"; point: PickupPoint }
  >({ open: false });
  const [labelInput, setLabelInput] = useState("");
  const [instructionsInput, setInstructionsInput] = useState("");
  const [activeInput, setActiveInput] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<PickupPoint | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const selectedUniversity = useMemo(
    () => universities.find((u) => u.id === selectedUniversityId) ?? null,
    [universities, selectedUniversityId]
  );

  const visiblePoints = useMemo(
    () =>
      allPoints
        .filter((p) => p.universityId === selectedUniversityId)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [allPoints, selectedUniversityId]
  );

  const countByUniversity = useMemo(() => {
    const map = new Map<string, number>();
    for (const point of allPoints) {
      map.set(point.universityId, (map.get(point.universityId) ?? 0) + 1);
    }
    return map;
  }, [allPoints]);

  useEffect(() => {
    if (!formModal.open && !deleteTarget) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (formModal.open && !submitting) {
          setFormModal({ open: false });
        }
        if (deleteTarget && !deleting) {
          setDeleteTarget(null);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [formModal.open, submitting, deleteTarget, deleting]);

  function openCreateModal() {
    setLabelInput("");
    setInstructionsInput("");
    setActiveInput(true);
    setFieldErrors({});
    setFormError("");
    setFormModal({ open: true, mode: "create", point: null });
  }

  function openEditModal(point: PickupPoint) {
    setLabelInput(point.label);
    setInstructionsInput(point.locationInstructions);
    setActiveInput(point.active);
    setFieldErrors({});
    setFormError("");
    setFormModal({ open: true, mode: "edit", point });
  }

  async function refreshAllPickupPoints(successMessage?: string) {
    const response = await fetch("/api/admin/pickup-points", {
      cache: "no-store"
    });
    const payload = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      pickupPoints?: PickupPoint[];
      message?: string;
    };

    if (!response.ok || !payload.ok || !payload.pickupPoints) {
      setNotice({
        tone: "bad",
        text: payload.message || "Unable to refresh pickup points."
      });
      return;
    }

    setAllPoints(payload.pickupPoints);
    if (successMessage) {
      setNotice({ tone: "ok", text: successMessage });
    }
  }

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formModal.open || !selectedUniversity) {
      return;
    }

    setSubmitting(true);
    setFieldErrors({});
    setFormError("");

    try {
      const endpoint =
        formModal.mode === "create"
          ? "/api/admin/pickup-points"
          : `/api/admin/pickup-points/${formModal.point.id}`;
      const method = formModal.mode === "create" ? "POST" : "PATCH";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(formModal.mode === "create"
            ? { universityId: selectedUniversity.id }
            : {}),
          label: labelInput,
          locationInstructions: instructionsInput,
          active: activeInput
        })
      });

      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        pickupPoint?: PickupPoint;
        message?: string;
        fieldErrors?: Record<string, string>;
      };

      if (!response.ok || !payload.ok || !payload.pickupPoint) {
        if (payload.fieldErrors) {
          setFieldErrors(payload.fieldErrors);
        }
        setFormError(payload.message || "Unable to save pickup point.");
        return;
      }

      const savedPoint = payload.pickupPoint;
      setFormModal({ open: false });
      setAllPoints((prev) => {
        const idx = prev.findIndex((p) => p.id === savedPoint.id);
        if (idx === -1) {
          return [...prev, savedPoint];
        }
        const next = [...prev];
        next[idx] = savedPoint;
        return next;
      });
      setNotice({
        tone: "ok",
        text:
          formModal.mode === "create"
            ? `Added pickup point "${savedPoint.label}".`
            : `Updated pickup point "${savedPoint.label}".`
      });
    } catch {
      setFormError("Network error while saving pickup point.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleActive(point: PickupPoint) {
    setBusyId(point.id);
    setNotice(null);

    try {
      const nextActive = !point.active;
      const response = await fetch(`/api/admin/pickup-points/${point.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: nextActive })
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        pickupPoint?: PickupPoint;
        message?: string;
      };

      if (!response.ok || !payload.ok) {
        setNotice({
          tone: "bad",
          text: payload.message || "Unable to update pickup point status."
        });
        return;
      }

      const message = nextActive
        ? `Activated pickup point "${point.label}".`
        : `Deactivated pickup point "${point.label}".`;
      if (payload.pickupPoint) {
        setAllPoints((prev) =>
          prev.map((p) => (p.id === point.id ? payload.pickupPoint! : p))
        );
        setNotice({ tone: "ok", text: message });
      } else {
        await refreshAllPickupPoints(message);
      }
    } catch {
      setNotice({
        tone: "bad",
        text: "Network error while updating pickup point status."
      });
    } finally {
      setBusyId(null);
    }
  }

  async function commitReorder(nextOrder: PickupPoint[]) {
    if (!selectedUniversity) return;

    const previousAll = allPoints;
    const reorderedWithIndex = nextOrder.map((point, index) => ({
      ...point,
      sortOrder: index
    }));
    const otherUniversities = allPoints.filter(
      (p) => p.universityId !== selectedUniversity.id
    );
    setAllPoints([...otherUniversities, ...reorderedWithIndex]);
    setReordering(true);
    setNotice(null);

    try {
      const response = await fetch("/api/admin/pickup-points/reorder", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          universityId: selectedUniversity.id,
          orderedIds: nextOrder.map((p) => p.id)
        })
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        pickupPoints?: PickupPoint[];
        message?: string;
      };

      if (!response.ok || !payload.ok || !payload.pickupPoints) {
        setAllPoints(previousAll);
        setNotice({
          tone: "bad",
          text: payload.message || "Unable to save pickup point order."
        });
        return;
      }

      setAllPoints([
        ...otherUniversities,
        ...payload.pickupPoints
      ]);
      setNotice({ tone: "ok", text: "Updated pickup point display order." });
    } catch {
      setAllPoints(previousAll);
      setNotice({
        tone: "bad",
        text: "Network error while saving pickup point order."
      });
    } finally {
      setReordering(false);
    }
  }

  function moveByIndex(fromIndex: number, toIndex: number) {
    if (
      toIndex < 0 ||
      toIndex >= visiblePoints.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    const next = [...visiblePoints];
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
    const fromIndex = visiblePoints.findIndex((p) => p.id === draggedId);
    const toIndex = visiblePoints.findIndex((p) => p.id === targetId);
    setDraggedId(null);
    setDragOverId(null);
    if (fromIndex !== -1 && toIndex !== -1) {
      moveByIndex(fromIndex, toIndex);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError("");

    try {
      const response = await fetch(
        `/api/admin/pickup-points/${deleteTarget.id}`,
        { method: "DELETE" }
      );
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
      };

      if (!response.ok || !payload.ok) {
        setDeleteError(payload.message || "Unable to delete pickup point.");
        return;
      }

      const removedId = deleteTarget.id;
      const removedLabel = deleteTarget.label;
      setDeleteTarget(null);
      setAllPoints((prev) => prev.filter((p) => p.id !== removedId));
      setNotice({ tone: "ok", text: `Deleted pickup point "${removedLabel}".` });
    } catch {
      setDeleteError("Network error while deleting pickup point.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section
      className="admin-card settings-section"
      aria-labelledby="settings-pickup-heading"
    >
      <div className="settings-section-head">
        <div>
          <p className="eyebrow">University-Scoped Fulfillment</p>
          <h3 id="settings-pickup-heading" className="settings-section-title">
            Campus Pickup Points
          </h3>
          <p className="body-sm flush-bottom">
            Configure free campus pickup locations per university. Customers can
            only select active pickup points belonging to their order&apos;s
            university.
          </p>
        </div>

        {selectedUniversity ? (
          <div className="admin-head-controls">
            <label className="admin-inline-select">
              <span className="sr-only">Filter pickup points by university</span>
              <select
                className="admin-input admin-select"
                value={selectedUniversityId}
                onChange={(event) => {
                  setSelectedUniversityId(event.target.value);
                  setNotice(null);
                }}
              >
                {universities.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nameEn} ({countByUniversity.get(u.id) ?? 0})
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              className="admin-btn admin-btn-primary"
              onClick={openCreateModal}
            >
              <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Add Pickup Point</span>
            </button>
          </div>
        ) : null}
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
        <div className="admin-empty-state">
          <Building2 size={26} strokeWidth={1.5} aria-hidden="true" />
          <p className="body-sm flush-bottom">
            Create a university first before adding university-scoped campus
            pickup points.
          </p>
          <Link href="/admin/universities" className="admin-btn admin-btn-primary">
            <span>Go to Universities</span>
          </Link>
        </div>
      ) : visiblePoints.length === 0 ? (
        <div className="admin-empty-state">
          <MapPin size={26} strokeWidth={1.5} aria-hidden="true" />
          <p className="body-sm flush-bottom">
            No pickup points configured for{" "}
            <strong>{selectedUniversity?.nameEn}</strong> yet.
          </p>
          <button
            type="button"
            className="admin-btn admin-btn-primary"
            onClick={openCreateModal}
          >
            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Add First Pickup Point</span>
          </button>
        </div>
      ) : (
        <div className="uni-list" aria-label="University pickup points">
          {visiblePoints.map((point, index) => {
            const isRowBusy = busyId === point.id || reordering;

            return (
              <article
                key={point.id}
                className="pickup-item"
                draggable={!reordering && visiblePoints.length > 1}
                data-dragging={draggedId === point.id ? "true" : "false"}
                data-drag-over={dragOverId === point.id ? "true" : "false"}
                onDragStart={(event) => {
                  setDraggedId(point.id);
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", point.id);
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (dragOverId !== point.id) {
                    setDragOverId(point.id);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverId === point.id) {
                    setDragOverId(null);
                  }
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  handleDropOn(point.id);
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
                        <h4 className="pickup-item-title">{point.label}</h4>
                        <span
                          className={`admin-badge ${
                            point.active ? "admin-badge-ok" : "admin-badge-muted"
                          }`}
                        >
                          {point.active ? "Active" : "Inactive"}
                        </span>
                        <span className="caption">Order #{index + 1}</span>
                      </div>
                      <p className="body-sm flush-bottom">
                        {point.locationInstructions}
                      </p>
                    </div>
                  </div>

                  <div className="uni-actions-row">
                    <button
                      type="button"
                      className="admin-btn admin-btn-sm admin-btn-icon"
                      aria-label={`Move ${point.label} up`}
                      title="Move up"
                      disabled={isRowBusy || index === 0}
                      onClick={() => moveByIndex(index, index - 1)}
                    >
                      <ArrowUp size={15} strokeWidth={1.75} aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      className="admin-btn admin-btn-sm admin-btn-icon"
                      aria-label={`Move ${point.label} down`}
                      title="Move down"
                      disabled={isRowBusy || index === visiblePoints.length - 1}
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
                      onClick={() => handleToggleActive(point)}
                    >
                      {point.active ? (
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
                          <Eye size={14} strokeWidth={1.75} aria-hidden="true" />
                          <span>Activate</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      className="admin-btn admin-btn-sm"
                      disabled={isRowBusy}
                      onClick={() => openEditModal(point)}
                    >
                      <Pencil size={14} strokeWidth={1.75} aria-hidden="true" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      className="admin-btn admin-btn-sm admin-btn-danger"
                      disabled={isRowBusy}
                      onClick={() => {
                        setDeleteError("");
                        setDeleteTarget(point);
                      }}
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

      {/* Create / Edit Pickup Point Modal */}
      {formModal.open && selectedUniversity ? (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pickup-form-title"
          onClick={(event) => {
            if (event.target === event.currentTarget && !submitting) {
              setFormModal({ open: false });
            }
          }}
        >
          <div className="admin-modal">
            <div className="admin-modal-head">
              <div>
                <p className="eyebrow">{selectedUniversity.nameEn}</p>
                <h2 id="pickup-form-title">
                  {formModal.mode === "create"
                    ? "Add Pickup Point"
                    : "Edit Pickup Point"}
                </h2>
              </div>
              <button
                type="button"
                className="admin-btn admin-btn-ghost admin-btn-icon"
                aria-label="Close dialog"
                onClick={() => setFormModal({ open: false })}
                disabled={submitting}
              >
                <X size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <form
              className="admin-form-stack"
              onSubmit={handleFormSubmit}
              noValidate
            >
              <div className="admin-field">
                <label htmlFor="pickup-label" className="admin-label">
                  Pickup Point Name
                </label>
                <input
                  id="pickup-label"
                  type="text"
                  required
                  maxLength={120}
                  className="admin-input"
                  placeholder="e.g. Main Student Union Booth"
                  autoFocus
                  value={labelInput}
                  onChange={(event) => setLabelInput(event.target.value)}
                />
                {fieldErrors.label ? (
                  <span className="admin-field-error">{fieldErrors.label}</span>
                ) : null}
              </div>

              <div className="admin-field">
                <label htmlFor="pickup-instructions" className="admin-label">
                  Location &amp; Pickup Instructions
                </label>
                <textarea
                  id="pickup-instructions"
                  rows={3}
                  required
                  maxLength={500}
                  className="admin-textarea"
                  placeholder="e.g. Ground floor near the cafeteria entrance. Bring your Order ID."
                  value={instructionsInput}
                  onChange={(event) => setInstructionsInput(event.target.value)}
                />
                {fieldErrors.locationInstructions ? (
                  <span className="admin-field-error">
                    {fieldErrors.locationInstructions}
                  </span>
                ) : null}
              </div>

              <label className="admin-checkbox-row">
                <input
                  type="checkbox"
                  checked={activeInput}
                  onChange={(event) => setActiveInput(event.target.checked)}
                />
                <span>Active (selectable by customers at checkout)</span>
              </label>

              {formError ? (
                <div className="admin-alert admin-alert-bad" role="alert">
                  <span>{formError}</span>
                </div>
              ) : null}

              <div className="admin-modal-actions">
                <button
                  type="button"
                  className="admin-btn"
                  onClick={() => setFormModal({ open: false })}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="admin-btn admin-btn-primary"
                  disabled={submitting}
                >
                  {submitting
                    ? "Saving…"
                    : formModal.mode === "create"
                      ? "Create Pickup Point"
                      : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Delete Pickup Point Confirmation Modal */}
      {deleteTarget ? (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pickup-delete-title"
          onClick={(event) => {
            if (event.target === event.currentTarget && !deleting) {
              setDeleteTarget(null);
            }
          }}
        >
          <div className="admin-modal">
            <div className="admin-modal-head">
              <div>
                <p className="eyebrow">Confirm Deletion</p>
                <h2 id="pickup-delete-title">Delete {deleteTarget.label}?</h2>
              </div>
              <button
                type="button"
                className="admin-btn admin-btn-ghost admin-btn-icon"
                aria-label="Close dialog"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                <X size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <div className="admin-alert admin-alert-warn">
              <div className="admin-inline-alert-row">
                <AlertTriangle size={18} strokeWidth={1.75} aria-hidden="true" />
                <span>
                  This pickup point will no longer appear at checkout. Existing
                  historical orders preserve their saved pickup location
                  snapshot.
                </span>
              </div>
            </div>

            {deleteError ? (
              <div className="admin-alert admin-alert-bad" role="alert">
                <span>{deleteError}</span>
              </div>
            ) : null}

            <div className="admin-modal-actions">
              <button
                type="button"
                className="admin-btn"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-btn admin-btn-danger"
                onClick={handleConfirmDelete}
                disabled={deleting}
              >
                <Trash2 size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>{deleting ? "Deleting…" : "Delete Pickup Point"}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
