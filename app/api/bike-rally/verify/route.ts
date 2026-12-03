// Bike rally step 2: the registration fee. Checks the Razorpay signature, reads
// the rider from the order notes (never from the browser) and marks them
// "paid" in PROXe. The browser then goes on to /bike-rally/register.
//
// POST { razorpay_order_id, razorpay_payment_id, razorpay_signature }
//   -> { ok: true, name, phone, role }
import { NextResponse } from "next/server";
import { pilotFromNote, rallyInterestToProxe } from "@/lib/bike-rally";
import { checkRallyPayment } from "@/lib/bike-rally-pay";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const pay = await checkRallyPayment(b);
  if (!pay.ok) {
    return NextResponse.json({ ok: false, error: "We could not confirm the payment. If money left your account, message us on WhatsApp." }, { status: 400 });
  }
  const n = pay.notes;
  if (n.phone) {
    const proxe = await rallyInterestToProxe({ name: n.name || "", phone: n.phone, role: n.role || "", pilot: pilotFromNote(n.pilot) }, n, { paid: pay.paid });
    if (!proxe.ok) console.error("Bike rally: PROXe (paid) failed", proxe.error);
  }
  return NextResponse.json({ ok: true, name: (n.name || "").split(" ")[0], phone: n.phone || "", role: n.role || "" });
}
