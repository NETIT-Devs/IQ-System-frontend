// Payment Management Service
// Connected directly to Backend Payments API (MySQL). No dummy data or local fallbacks.

import API_BASE_URL from "./api";

// Retrieve stored auth token from localStorage or sessionStorage
function getAuthToken() {
  return (
    localStorage.getItem("authToken") ||
    sessionStorage.getItem("authToken") ||
    ""
  );
}

// Build request headers, omitting Content-Type when sending multipart FormData
function getHeaders(isFormData = false) {
  const token = getAuthToken();
  const headers = {};
  if (!isFormData) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

// Parse JSON response and throw user-friendly errors on non-OK HTTP status codes
async function handleResponse(response) {
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      data?.message ||
      (response.status === 401
        ? "Session expired. Please sign in again."
        : response.status === 403
          ? "You do not have permission to perform this action."
          : `Request failed with status ${response.status}`);
    throw new Error(message);
  }

  return data;
}

// Fetch aggregate payment metrics for summary cards
export async function getPaymentSummary() {
  const res = await fetch(`${API_BASE_URL}/api/payments/summary`, {
    method: "GET",
    headers: getHeaders(),
  });
  const data = await handleResponse(res);
  return data?.summary || {
    totalPayments: 0,
    approvedCount: 0,
    totalPaidAmount: 0,
    pendingVerificationCount: 0,
    pendingVerificationAmount: 0,
    rejectedCount: 0,
    outstandingBalance: 0,
    unpaidInvoiceCount: 0,
  };
}

// Fetch approved quotations eligible to receive payment records
export async function getEligibleQuotations() {
  const res = await fetch(`${API_BASE_URL}/api/payments/eligible-quotations`, {
    method: "GET",
    headers: getHeaders(),
  });
  const data = await handleResponse(res);
  return Array.isArray(data?.quotations) ? data.quotations : [];
}

// Fetch payments with optional status, search, approval queue, and invoice filters
export async function getPayments(params = {}) {
  const query = new URLSearchParams();
  if (params.status && params.status !== "All") {
    query.set("status", params.status);
  }
  if (params.search) {
    query.set("search", params.search);
  }
  if (params.approval_queue) {
    query.set("approval_queue", "true");
  }
  if (params.invoice_id) {
    query.set("invoice_id", String(params.invoice_id));
  }

  const qs = query.toString();
  const url = `${API_BASE_URL}/api/payments${qs ? `?${qs}` : ""}`;
  const res = await fetch(url, {
    method: "GET",
    headers: getHeaders(),
  });
  const data = await handleResponse(res);
  return Array.isArray(data?.payments) ? data.payments : [];
}

// Fetch a single payment record by ID
export async function getPaymentById(id) {
  const res = await fetch(`${API_BASE_URL}/api/payments/${id}`, {
    method: "GET",
    headers: getHeaders(),
  });
  const data = await handleResponse(res);
  return data?.payment || null;
}

// Create a new payment record (supports JSON or FormData with receipt upload)
export async function createPayment(formData) {
  const isFormData = formData instanceof FormData;
  const res = await fetch(`${API_BASE_URL}/api/payments`, {
    method: "POST",
    headers: getHeaders(isFormData),
    body: isFormData ? formData : JSON.stringify(formData),
  });
  const data = await handleResponse(res);
  return data;
}

// Update an existing payment record by ID
export async function updatePayment(id, formData) {
  const isFormData = formData instanceof FormData;
  const res = await fetch(`${API_BASE_URL}/api/payments/${id}`, {
    method: "PUT",
    headers: getHeaders(isFormData),
    body: isFormData ? formData : JSON.stringify(formData),
  });
  const data = await handleResponse(res);
  return data;
}

// Delete a payment record by ID
export async function deletePayment(id) {
  const res = await fetch(`${API_BASE_URL}/api/payments/${id}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  return await handleResponse(res);
}

// Approve a pending payment (Super Admin)
export async function approvePayment(id) {
  const res = await fetch(`${API_BASE_URL}/api/payments/${id}/approve`, {
    method: "POST",
    headers: getHeaders(),
  });
  return await handleResponse(res);
}

// Reject a pending payment with a reason (Super Admin)
export async function rejectPayment(id, rejection_reason) {
  const res = await fetch(`${API_BASE_URL}/api/payments/${id}/reject`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({ rejection_reason }),
  });
  return await handleResponse(res);
}

