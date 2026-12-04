function normalizePaymentStatus(value) {
  const status = String(value || "").trim().toLowerCase();
  if (status.includes("advanced") || status === "advance") return "Advanced";
  if (status.includes("partial")) return "Partial";
  if (status.includes("unpaid")) return "Unpaid";
  if (
    status === "paid" ||
    status === "full paid" ||
    status === "fully paid"
  ) {
    return "Paid";
  }
  return "";
}

function toAmount(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : 0;
}

export function getInvoicePaymentStatus(
  invoice,
  { totalAmount, amountPaid, balanceDue }
) {
  const knownStatus =
    normalizePaymentStatus(invoice.status) ||
    normalizePaymentStatus(invoice.payment_status);
  if (knownStatus) return knownStatus;

  const paymentHistory =
    Array.isArray(invoice.payment_history) && invoice.payment_history.length > 0
      ? invoice.payment_history
      : Array.isArray(invoice.payments)
        ? invoice.payments
        : [];
  const verifiedPayments = paymentHistory.filter(
    (payment) =>
      String(payment.payment_status || "").trim().toLowerCase() === "verified"
  );
  const historyAmountPaid = verifiedPayments.reduce(
    (total, payment) => total + toAmount(payment.amount),
    0
  );
  const effectiveAmountPaid = Math.max(amountPaid, historyAmountPaid);

  if (
    totalAmount > 0 &&
    (balanceDue <= 0 || effectiveAmountPaid >= totalAmount)
  ) {
    return "Paid";
  }

  const latestPaymentType = String(
    verifiedPayments[0]?.payment_type || ""
  ).toLowerCase();
  if (effectiveAmountPaid > 0 && latestPaymentType.includes("advance")) {
    return "Advanced";
  }
  return effectiveAmountPaid > 0 ? "Partial" : "Unpaid";
}
