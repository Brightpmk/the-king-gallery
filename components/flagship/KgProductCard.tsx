"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { KgImage } from "@/components/flagship/KgImage";
import { KgSwitchDialog } from "@/components/flagship/KgSwitchDialog";
import {
  useAddToCart,
  type AddTarget
} from "@/components/flagship/useAddToCart";
import { JERSEY_SIZES, type JerseySize } from "@/lib/domain/sizes";
import { formatThb } from "@/lib/format";
import { displayTitle } from "@/lib/storefront/display";
import type { StoreOrderRules } from "@/lib/storefront/types";

type KgProductCardProps = {
  target: AddTarget;
  rules: StoreOrderRules;
  fromPriceThb: number;
  purchasable: boolean;
  /** Small line above the name, used where cards from several campuses mix. */
  context?: string;
  headingLevel?: "h2" | "h3";
  priority?: boolean;
  sizes?: string;
};

type QuickState = "closed" | "open" | "added";

export function KgProductCard({
  target,
  rules,
  fromPriceThb,
  purchasable,
  context,
  headingLevel = "h3",
  priority = false,
  sizes = "(min-width: 1500px) 24vw, (min-width: 720px) 31vw, 48vw"
}: KgProductCardProps) {
  const { product, university } = target;
  const href = `/products/${encodeURIComponent(product.productId)}`;
  const [state, setState] = useState<QuickState>("closed");
  const [lastSize, setLastSize] = useState<JerseySize | null>(null);
  const panelId = useId();
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const cart = useAddToCart(target, rules);

  const enabled = new Set<JerseySize>(product.availableSizes);
  const title = displayTitle(product.name);
  const TitleTag = headingLevel;

  useEffect(() => {
    if (state === "open") {
      panelRef.current?.querySelector<HTMLButtonElement>(".kg-size-chip")?.focus();
    }
  }, [state]);

  useEffect(() => {
    if (state === "closed") {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setState("closed");
        window.setTimeout(() => toggleRef.current?.focus(), 0);
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      const within =
        panelRef.current?.contains(event.target as Node) ||
        toggleRef.current?.contains(event.target as Node);
      if (!within) {
        setState("closed");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [state]);

  function pick(size: JerseySize) {
    if (cart.add(size, 1)) {
      setLastSize(size);
      setState("added");
    }
  }

  return (
    <article className="kg-card">
      <div className="kg-card-media">
        <Link
          href={href}
          className="kg-card-photo"
          aria-label={`${title}, ${product.color}`}
        >
          <KgImage
            src={product.coverImageUrl}
            alt={`${title} in ${product.color}`}
            sizes={sizes}
            priority={priority}
          />
        </Link>

        {purchasable ? (
          <>
            {state === "closed" ? (
              <button
                ref={toggleRef}
                type="button"
                className="kg-quick-toggle"
                aria-expanded="false"
                aria-controls={panelId}
                onClick={() => setState("open")}
              >
                Quick add
              </button>
            ) : null}

            <div
              ref={panelRef}
              id={panelId}
              className="kg-quick"
              data-state={state}
              hidden={state === "closed"}
            >
              {state === "added" ? (
                <div className="kg-quick-done" role="status">
                  <p>
                    Added in {lastSize}. <span className="kg-th">เพิ่มลงตะกร้าแล้ว</span>
                  </p>
                  <div className="kg-quick-head">
                    <Link href="/cart" className="kg-link">
                      View cart
                    </Link>
                    <button
                      type="button"
                      className="kg-link"
                      onClick={() => setState("closed")}
                    >
                      Close
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="kg-quick-head">
                    <p className="kg-quick-label" id={`${panelId}-label`}>
                      Select a size
                    </p>
                    <button
                      type="button"
                      className="kg-link"
                      onClick={() => setState("closed")}
                    >
                      Close
                    </button>
                  </div>
                  <div
                    className="kg-quick-sizes"
                    role="group"
                    aria-labelledby={`${panelId}-label`}
                  >
                    {JERSEY_SIZES.filter((size) => enabled.has(size)).map(
                      (size) => {
                        const fee = target.sizeSurcharges[size] ?? 0;
                        return (
                          <button
                            key={size}
                            type="button"
                            className="kg-size-chip"
                            aria-label={
                              fee > 0
                                ? `Size ${size}, plus ${fee} baht`
                                : `Size ${size}`
                            }
                            onClick={() => pick(size)}
                          >
                            {size}
                            {fee > 0 ? (
                              <span className="kg-size-fee" aria-hidden="true">
                                +{fee}
                              </span>
                            ) : null}
                          </button>
                        );
                      }
                    )}
                  </div>
                  {cart.error ? (
                    <p className="kg-quick-error" role="alert">
                      {cart.error}
                    </p>
                  ) : null}
                </>
              )}
            </div>
          </>
        ) : (
          <span className="kg-card-closed">Pre-order closed</span>
        )}
      </div>

      <div className="kg-card-label">
        <div className="kg-card-label-main">
          {context ? <p className="kg-card-context">{context}</p> : null}
          <TitleTag className="kg-card-title">
            <Link href={href}>{title}</Link>
          </TitleTag>
          <p className="kg-card-colour">{displayTitle(product.color)}</p>
        </div>
        <p className="kg-card-price">{formatThb(fromPriceThb)}</p>
      </div>

      {cart.pendingSwitch && cart.cartCampus ? (
        <KgSwitchDialog
          currentCampus={displayTitle(cart.cartCampus.nameEn)}
          nextCampus={displayTitle(university.nameEn)}
          confirmLabel={`Start a ${displayTitle(university.nameEn)} cart`}
          onCancel={cart.cancelSwitch}
          onConfirm={() => {
            const size = cart.pendingSize;
            if (cart.confirmSwitch() && size) {
              setLastSize(size);
              setState("added");
            }
          }}
        />
      ) : null}
    </article>
  );
}

