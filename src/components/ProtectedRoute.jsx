// Route guard component that enforces authentication and role-based access control.
import { Navigate, Outlet } from "react-router-dom";
import { getAuthenticatedUser } from "../utils/authStorage";

// Renders nested routes only when the user is authenticated and matches allowedRoles.
export default function ProtectedRoute({ allowedRoles }) {
  // Retrieve the currently authenticated user from storage.
  const user = getAuthenticatedUser();

  // Redirect unauthenticated visitors to the login page.
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Normalize user and allowed roles for case-insensitive comparison.
  const role = String(user.role).trim().toLowerCase();
  const authorizedRoles = allowedRoles.map((allowedRole) =>
    allowedRole.toLowerCase()
  );

  // Redirect unauthorized roles back to their own dashboard home.
  if (!authorizedRoles.includes(role)) {
    const destination =
      role === "super admin"
        ? "/super-admin-dashboard"
        : "/admin-dashboard";
    return <Navigate to={destination} replace />;
  }

  // Render the matched child route.
  return <Outlet />;
}