import { redirect } from "next/navigation";

export default async function CheckoutIndexPage({
  searchParams
}: {
  searchParams: Promise<{ university?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawUni = Array.isArray(params.university)
    ? params.university[0]
    : params.university;
  const slug = typeof rawUni === "string" ? rawUni.trim() : "";

  if (slug) {
    redirect(`/checkout/customize?university=${encodeURIComponent(slug)}`);
  }
  redirect("/checkout/customize");
}
