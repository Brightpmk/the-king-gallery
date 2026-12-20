"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { KgImage } from "@/components/flagship/KgImage";

export type CampusPoster = {
  slug: string;
  nameEn: string;
  nameTh: string;
  collectionName: string | null;
  pieceCount: number;
  fromPriceLabel: string | null;
  /** First entry is the poster shown at rest; the rest are colourways. */
  frames: Array<{ src: string | null; colour: string | null }>;
};

const CYCLE_MS = 1150;

function CampusPosterCard({
  poster,
  index,
  priority
}: {
  poster: CampusPoster;
  index: number;
  priority: boolean;
}) {
  const [active, setActive] = useState(false);
  const [frame, setFrame] = useState(0);
  const count = poster.frames.length;

  useEffect(() => {
    if (!active || count < 2) {
      return;
    }
    const timer = window.setInterval(() => {
      setFrame((current) => (current + 1) % count);
    }, CYCLE_MS);
    return () => window.clearInterval(timer);
  }, [active, count]);

  function start() {
    if (count > 1) {
      setFrame(1);
    }
    setActive(true);
  }

  function stop() {
    setActive(false);
    setFrame(0);
  }

  const colour = frame > 0 ? poster.frames[frame]?.colour : null;

  return (
    <li className="kg-poster" style={{ ["--i" as string]: index }}>
      <Link
        href={`/shop/${poster.slug}`}
        className="kg-poster-link"
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") {
            start();
          }
        }}
        onPointerLeave={stop}
        onFocus={start}
        onBlur={stop}
      >
        <span className="kg-poster-frame">
          {poster.frames.map((item, position) => (
            <span
              key={`${item.src ?? "none"}-${position}`}
              className="kg-poster-layer"
              data-on={position === frame}
            >
              <KgImage
                src={item.src}
                alt={
                  position === 0
                    ? `${poster.nameEn}${poster.collectionName ? `, ${poster.collectionName}` : ""}`
                    : ""
                }
                sizes="(min-width: 1100px) 32vw, (min-width: 720px) 31vw, 92vw"
                priority={priority && position === 0}
              />
            </span>
          ))}
        </span>

        <span className="kg-poster-caption">
          <span className="kg-poster-name">{poster.nameEn}</span>
          <span className="kg-poster-thai kg-th">{poster.nameTh}</span>
          <span className="kg-poster-meta">
            {poster.collectionName ?? "No open collection"}
            {poster.pieceCount > 0 && poster.fromPriceLabel ? (
              <>
                <span className="kg-poster-sep" aria-hidden="true" />
                {poster.pieceCount === 1 ? "1 piece" : `${poster.pieceCount} pieces`}, from {poster.fromPriceLabel}
              </>
            ) : null}
          </span>
          <span className="kg-poster-colour" aria-hidden="true">
            {colour ?? "\u00a0"}
          </span>
        </span>
      </Link>
    </li>
  );
}

export function CampusPosters({ posters }: { posters: CampusPoster[] }) {
  return (
    <ul className="kg-posters" data-count={Math.min(posters.length, 4)}>
      {posters.map((poster, index) => (
        <CampusPosterCard
          key={poster.slug}
          poster={poster}
          index={index}
          priority={index < 3}
        />
      ))}
    </ul>
  );
}
