import Link from "next/link";
import { ChevronRight } from "lucide-react";

type CheckoutStepId = "cart" | "customize";

const STEPS: ReadonlyArray<{
  id: string;
  num: string;
  label: string;
  href?: string;
}> = [
  { id: "cart", num: "1", label: "ตะกร้าสินค้า", href: "/cart" },
  {
    id: "customize",
    num: "2",
    label: "สกรีนชื่อ & หมายเลข",
    href: "/checkout/customize"
  },
  { id: "delivery", num: "3", label: "ข้อมูลลูกค้า & จัดส่ง" },
  { id: "payment", num: "4", label: "ชำระเงิน" },
  { id: "review", num: "5", label: "ตรวจสอบ & ยืนยัน" }
];

export function CheckoutStepBar({ current }: { current: CheckoutStepId }) {
  const currentIdx = STEPS.findIndex((s) => s.id === current);

  return (
    <nav
      className="checkout-steps-bar"
      aria-label="ขั้นตอนการสั่งซื้อพรีออเดอร์"
    >
      <div className="container">
        <ol className="checkout-steps-list">
          {STEPS.map((step, index) => {
            const isCurrent = index === currentIdx;
            const isDone = index < currentIdx;

            return (
              <li
                key={step.id}
                className="checkout-step-item"
                data-current={isCurrent ? "true" : "false"}
                data-done={isDone ? "true" : "false"}
                aria-current={isCurrent ? "step" : undefined}
              >
                {index > 0 ? (
                  <ChevronRight
                    size={13}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                ) : null}

                {isDone && step.href ? (
                  <Link
                    href={step.href}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "8px"
                    }}
                  >
                    <span className="checkout-step-num">{step.num}</span>
                    <span>{step.label}</span>
                  </Link>
                ) : (
                  <>
                    <span className="checkout-step-num">{step.num}</span>
                    <span>{step.label}</span>
                  </>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}
