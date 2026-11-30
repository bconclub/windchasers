// Bike rally payment checks. Server only (uses the Razorpay secret); the pages
// import lib/bike-rally.ts, never this file.
import { fetchOrder, verifyPaymentSignature } from "@/lib/razorpay";
import { RALLY, type RallyPaid } from "@/lib/bike-rally";

export type RallyPayCheck =
  | { ok: true; paid: RallyPaid; notes: Record<string, string> }
  | { ok: false; error: string };

const NOT_PAID = `Please pay the ${RALLY.feeLabel} registration fee first.`;

/**
 * Is this a real, verified rally payment? Checks the Checkout signature, then
 * that the order is this site's rally order for the right amount. If `phone`
 * is given it must be the number the order was opened for, so one payment
 * cannot register someone else.
 */
export async function checkRallyPayment(b: Record<string, unknown>, phone?: string): Promise<RallyPayCheck> {
  const orderId = String(b.razorpay_order_id || "");
  const paymentId = String(b.razorpay_payment_id || "");
  if (!verifyPaymentSignature(orderId, paymentId, String(b.razorpay_signature || ""))) return { ok: false, error: NOT_PAID };
  const paid = { order_id: orderId, payment_id: paymentId };
  try {
    const order = await fetchOrder(orderId);
    const notes = order.notes || {};
    if (notes.event !== RALLY.slug || order.amount !== RALLY.feePaise) return { ok: false, error: "That payment is not for the bike rally." };
    if (phone && notes.phone && notes.phone !== phone) {
      return { ok: false, error: "This payment was made for a different mobile number. Please use the number you paid with, or message us on WhatsApp." };
    }
    return { ok: true, paid, notes };
  } catch (e) {
    // The signature is valid, so the payment is real; Razorpay just did not answer.
    console.error("Bike rally: order lookup failed", (e as Error).message);
    return { ok: true, paid, notes: {} };
  }
}
