"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/** Horizontal, scroll-snapping row with previous/next controls. */
export function KgRail({
  children,
  label
}: {
  children: ReactNode;
  label: string;
}) {
  const trackRef = useRef<HTMLUListElement | null>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  const measure = useCallback(() => {
    const track = trackRef.current;
    if (!track) {
      return;
    }
    const max = track.scrollWidth - track.clientWidth;
    setEdges({ start: track.scrollLeft <= 2, end: track.scrollLeft >= max - 2 });
  }, []);

  useEffect(() => {
    measure();
    const track = trackRef.current;
    if (!track) {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, [measure]);

  function step(direction: 1 | -1) {
    const track = trackRef.current;
    if (!track) {
      return;
    }
    track.scrollBy({
      left: direction * Math.max(track.clientWidth * 0.8, 240),
      behavior: "smooth"
    });
  }

  return (
    <div className="kg-rail">
      <div className="kg-rail-controls">
        <button
          type="button"
          className="kg-rail-btn"
          aria-label={`Previous ${label}`}
          disabled={edges.start}
          onClick={() => step(-1)}
        >
          Prev
        </button>
        <button
          type="button"
          className="kg-rail-btn"
          aria-label={`Next ${label}`}
          disabled={edges.end}
          onClick={() => step(1)}
        >
          Next
        </button>
      </div>
      <ul
        ref={trackRef}
        className="kg-rail-track"
        onScroll={measure}
        aria-label={label}
      >
        {children}
      </ul>
    </div>
  );
}
