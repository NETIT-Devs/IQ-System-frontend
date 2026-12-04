// Auth storage helper for reading the currently authenticated user session

// Retrieve the authenticated user object from localStorage or sessionStorage
export function getAuthenticatedUser() {
  for (const storage of [localStorage, sessionStorage]) {
    const token = storage.getItem("authToken");
    const serializedUser = storage.getItem("authUser");

    if (!token || !serializedUser) continue;

    try {
      const user = JSON.parse(serializedUser);

      // Require a valid user object with an assigned role
      if (user && typeof user === "object" && user.role) {
        return user;
      }
    } catch {
      continue;
    }
  }

  return null;
}
