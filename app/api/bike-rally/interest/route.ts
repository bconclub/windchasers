// Bike rally step 1 (the short form on /bike-rally): name, mobile and pilot
// category, plus licence, type rating, where they fly and flying hours. Saves the rider to PROXe as an event lead tagged rally_stage
// "interested" (payment pending) with utm/click attribution, and opens a
// Razorpay order for the registration fee. /api/bike-rally/verify marks the
// same lead "paid"; the rider details (/api/bike-rally) update it after that.
// PROXe matches leads on phone.
//
// POST { name, phone, role, licence, aircraft, flies_with, hours, ...attribution }
//   -> { ok: true, name, order_id, amount, currency, key }
import { NextResponse } from "next/server";
import { RALLY, ROLES, cleanPilot, pilotNote, rallyInterestToProxe } from "@/lib/bike-rally";
import { createOrder, razorpayConfigured, razorpayKeyId } from "@/lib/razorpay";

export const dynamic = "force-dynamic";

const s = (v: unknown, max = 120) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

export async function POST(request: Request) {
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

  const name = s(b.name, 80);
  const phone = s(b.phone, 20).replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
  const role = ROLES.includes(s(b.role, 40)) ? s(b.role, 40) : "";

  if (name.length < 2) return bad("Please enter your name.");
  if (!/^[6-9]\d{9}$/.test(phone)) return bad("Please enter a valid 10-digit mobile number.");
  if (!role) return bad("Please pick the kind of pilot you are.");
  const { pilot, error } = cleanPilot(b, role);
  if (error) return bad(error);

  if (!razorpayConfigured()) {
    return NextResponse.json({ error: "Payments are not switched on yet. Please message us on WhatsApp." }, { status: 503 });
  }
  let order;
  try {
    // The rider is read back from these notes after payment, never from the browser.
    order = await createOrder(RALLY.feePaise, `rally-${phone}-${Date.now()}`, {
      event: RALLY.slug, name, phone, role, pilot: pilotNote(pilot),
      utm_source: s(b.utm_source, 100), utm_medium: s(b.utm_medium, 100), utm_campaign: s(b.utm_campaign, 150),
      utm_content: s(b.utm_content, 150), utm_term: s(b.utm_term, 100), fbclid: s(b.fbclid, 250), gclid: s(b.gclid, 250),
      traffic_source: s(b.traffic_source, 60),
    });
  } catch (e) {
    console.error("Bike rally: order failed", (e as Error).message);
    return NextResponse.json({ error: "Could not start the payment. Please try again in a minute." }, { status: 502 });
  }

  // Keep the lead even if they leave at the payment screen.
  const proxe = await rallyInterestToProxe({ name, phone, role, pilot }, b, { order_id: order.id });
  if (!proxe.ok) console.error("Bike rally interest: PROXe failed", proxe.error);

  return NextResponse.json({ ok: true, name: name.split(" ")[0], order_id: order.id, amount: order.amount, currency: order.currency, key: razorpayKeyId() });
}
