"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";

export type KgMenuCampus = {
  slug: string;
  nameEn: string;
  nameTh: string;
};

type KgMenuProps = {
  campuses: KgMenuCampus[];
  activeSlug?: string;
  /** When true the menu button is also shown on wide screens. */
  alwaysVisible: boolean;
};

export function KgMenu({ campuses, activeSlug, alwaysVisible }: KgMenuProps) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const [seenPath, setSeenPath] = useState(pathname);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const sheetId = useId();

  // Close the sheet whenever navigation lands on a new route.
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setOpen(false);
  }

  const close = useCallback(() => {
    setOpen(false);
    buttonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`kg-menu-btn${alwaysVisible ? " is-always" : ""}`}
        aria-expanded={open}
        aria-controls={sheetId}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <span className="kg-menu-icon" aria-hidden="true" data-open={open} />
        <span>{open ? "Close" : "Menu"}</span>
      </button>

      <div
        id={sheetId}
        className="kg-sheet"
        data-open={open}
        hidden={!open}
        role="dialog"
        aria-modal="true"
        aria-label="Campuses"
      >
        <nav className="kg-sheet-inner" aria-label="Campuses">
          <p className="kg-sheet-label">Shop by campus</p>
          <ul className="kg-sheet-list">
            {campuses.map((campus) => (
              <li key={campus.slug}>
                <Link
                  href={`/shop/${campus.slug}`}
                  className="kg-sheet-link"
                  aria-current={campus.slug === activeSlug ? "page" : undefined}
                  onClick={() => setOpen(false)}
                >
                  <span className="kg-sheet-name">{campus.nameEn}</span>
                  <span className="kg-sheet-thai">{campus.nameTh}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href="/tracking"
            className="kg-sheet-track"
            onClick={() => setOpen(false)}
          >
            Track your order
          </Link>
        </nav>
        <button
          type="button"
          className="kg-sheet-scrim"
          tabIndex={-1}
          aria-label="Close menu"
          onClick={close}
        />
      </div>
    </>
  );
}
