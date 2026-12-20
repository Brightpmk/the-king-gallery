import { KgFooter } from "@/components/flagship/KgFooter";
import { KgHeader } from "@/components/flagship/KgHeader";
import { KgProductCard } from "@/components/flagship/KgProductCard";
import { KgRail } from "@/components/flagship/KgRail";
import {
  CampusPosters,
  type CampusPoster
} from "@/components/flagship/CampusPosters";
import { FlagshipFrame } from "@/components/flagship/FlagshipFrame";
import { formatThb } from "@/lib/format";
import { displayTitle } from "@/lib/storefront/display";
import { getFlagshipCampuses } from "@/lib/server/services/flagship-service";
import { getStoreOrderRules } from "@/lib/server/services/storefront-service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [campuses, rules] = await Promise.all([
    getFlagshipCampuses(),
    getStoreOrderRules()
  ]);

  const posters: CampusPoster[] = campuses.map(({ university, featured, collections }) => {
    const shown = featured ?? collections[0] ?? null;
    const colourFrames = (featured?.products ?? [])
      .filter((product) => product.coverImageUrl)
      .map((product) => ({
        src: product.coverImageUrl,
        colour: displayTitle(product.color)
      }));
    const cover = shown?.collection.coverImageUrl ?? null;
    const frames = cover
      ? [{ src: cover, colour: null }, ...colourFrames]
      : colourFrames.length > 0
        ? colourFrames
        : [{ src: null, colour: null }];
    const lowest = featured
      ? Math.min(...featured.products.map((product) => product.fromPriceThb))
      : null;

    return {
      slug: university.slug,
      nameEn: university.nameEn,
      nameTh: university.nameTh,
      collectionName: shown?.collection.name ?? null,
      pieceCount: featured?.products.length ?? 0,
      fromPriceLabel: lowest !== null ? formatThb(lowest) : null,
      frames
    };
  });

  const railItems = campuses.flatMap(({ university, featured }) =>
    featured
      ? featured.products.map((product) => ({
          university,
          view: featured,
          product
        }))
      : []
  );

  const { shippingRates, quantityDiscount } = rules;
  const offer =
    quantityDiscount.enabled && quantityDiscount.fixedDiscountThb > 0
      ? `สั่งครบ ${quantityDiscount.minQuantity} ตัวขึ้นไป ลด ${formatThb(quantityDiscount.fixedDiscountThb)} ต่อออเดอร์`
      : null;

  return (
    <FlagshipFrame>
      <KgHeader />

      <main id="main-content" className="kg-main">
        <section className="kg-home-hero" aria-labelledby="home-title">
          <div className="kg-home-intro">
            <h1 id="home-title" className="kg-display kg-home-title">
              Choose your campus
            </h1>
            <p className="kg-home-note kg-th">
              เสื้อเจอร์ซีย์พรีออเดอร์ประจำมหาวิทยาลัย
              <br />
              รวมสกรีนชื่อและหมายเลขในราคาแล้ว
            </p>
          </div>

          {posters.length === 0 ? (
            <p className="kg-empty kg-th">
              ยังไม่มีมหาวิทยาลัยที่เปิดรับพรีออเดอร์ กรุณากลับมาตรวจสอบอีกครั้ง
            </p>
          ) : (
            <CampusPosters posters={posters} />
          )}
        </section>

        {railItems.length > 0 ? (
          <section className="kg-section" aria-labelledby="all-pieces-title">
            <header className="kg-section-head">
              <h2 id="all-pieces-title" className="kg-display kg-section-title">
                All pieces
              </h2>
              <p className="kg-section-count">{railItems.length}</p>
            </header>
            <KgRail label="pieces">
              {railItems.map(({ university, view, product }, index) => (
                <li key={product.productId} className="kg-rail-item">
                  <KgProductCard
                    context={university.nameEn}
                    fromPriceThb={product.fromPriceThb}
                    purchasable={view.collection.purchasable}
                    rules={rules}
                    sizes="(min-width: 1100px) 22vw, (min-width: 720px) 36vw, 62vw"
                    target={{
                      university: {
                        id: university.id,
                        slug: university.slug,
                        nameTh: university.nameTh,
                        nameEn: university.nameEn
                      },
                      collection: {
                        id: view.collection.id,
                        slug: view.collection.slug,
                        name: view.collection.name
                      },
                      product: {
                        productId: product.productId,
                        name: product.name,
                        color: product.color,
                        basePriceThb: product.basePriceThb,
                        availableSizes: product.availableSizes,
                        coverImageUrl: product.coverImageUrl
                      },
                      sizeSurcharges: view.sizeSurcharges
                    }}
                    priority={index < 2}
                  />
                </li>
              ))}
            </KgRail>
          </section>
        ) : null}

        <section className="kg-section kg-terms" aria-labelledby="terms-title">
          <h2 id="terms-title" className="kg-display kg-terms-title">
            Made to order,
            <br />
            printed with your name and number.
          </h2>
          <dl className="kg-terms-list">
            <div>
              <dt>Name and number</dt>
              <dd className="kg-th">
                รวมอยู่ในราคาทุกตัว กรอกชื่อและหมายเลขแยกทีละตัวในขั้นตอนชำระเงิน
              </dd>
            </div>
            <div>
              <dt>Delivery</dt>
              <dd className="kg-th">
                ค่าจัดส่งตัวแรก {formatThb(shippingRates.firstItemThb)} ตัวถัดไปตัวละ{" "}
                {formatThb(shippingRates.additionalItemThb)} รับเองที่จุดนัดรับไม่มีค่าใช้จ่าย
              </dd>
            </div>
            {offer ? (
              <div>
                <dt>Offer</dt>
                <dd className="kg-th">{offer}</dd>
              </div>
            ) : null}
          </dl>
        </section>
      </main>

      <KgFooter />
    </FlagshipFrame>
  );
}
