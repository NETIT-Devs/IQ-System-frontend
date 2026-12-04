// User management API service for Super Admin account administration
import API_BASE_URL from "./api";

// Retrieve stored JWT token from localStorage or sessionStorage
function getAuthToken() {
  return (
    localStorage.getItem("authToken") ||
    sessionStorage.getItem("authToken") ||
    ""
  );
}

// Build JSON request headers with optional Bearer authorization
function getHeaders() {
  const token = getAuthToken();
  const headers = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

// Parse JSON response and throw descriptive errors for failed requests
async function handleResponse(response) {
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const errorMsg =
      data?.message ||
      (response.status === 401
        ? "Unauthorized request."
        : response.status === 403
        ? "Access denied. Super Admin privileges required."
        : `Request failed with status ${response.status}`);
    throw new Error(errorMsg);
  }

  return data;
}

// Fetch all user accounts
export async function fetchUsers() {
  const response = await fetch(`${API_BASE_URL}/api/users`, {
    method: "GET",
    headers: getHeaders(),
  });
  const data = await handleResponse(response);
  return data?.users || (Array.isArray(data) ? data : []);
}

// Create a new Admin or Super Admin user account
export async function createAdminUser({ username, email, password, role = "Admin" }) {
  const response = await fetch(`${API_BASE_URL}/api/users`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({
      username: username.trim(),
      full_name: username.trim(),
      email: email.trim().toLowerCase(),
      password,
      role,
    }),
  });
  return await handleResponse(response);
}

// Update an existing user account by ID
export async function updateUserAccount(userId, payload) {
  const response = await fetch(`${API_BASE_URL}/api/users/${userId}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(payload),
  });
  return await handleResponse(response);
}

// Toggle active/inactive status for a user account
export async function toggleUserAccountStatus(userId) {
  const response = await fetch(`${API_BASE_URL}/api/users/${userId}/status`, {
    method: "PATCH",
    headers: getHeaders(),
  });
  return await handleResponse(response);
}

// Delete a user account by ID
export async function deleteUserAccount(userId) {
  const response = await fetch(`${API_BASE_URL}/api/users/${userId}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  return await handleResponse(response);
}

// Transfer Super Admin privileges to another user account
export async function transferUserAccount({
  targetUserId,
  sourceUserId,
  password,
  email,
}) {
  const response = await fetch(
    `${API_BASE_URL}/api/users/${targetUserId}/transfer-super-admin`,
    {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({
        target_user_id: targetUserId,
        source_user_id: sourceUserId,
        password,
        email,
      }),
    }
  );
  return await handleResponse(response);
}
