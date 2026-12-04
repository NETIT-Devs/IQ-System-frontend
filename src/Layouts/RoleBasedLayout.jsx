// Layout wrapper that selects the sidebar component based on the signed-in user's role.
import AdminSidebar from "../components/AdminSidebar";
import SuperAdminSidebar from "../components/SuperAdminSidebar";
import DashboardLayout from "./DashboardLayout";
import { getAuthenticatedUser } from "../utils/authStorage";

// Chooses SuperAdminSidebar or AdminSidebar and renders DashboardLayout.
export default function RoleBasedLayout() {
  // Read the current authenticated user from storage to inspect their role.
  const user = getAuthenticatedUser();
  const SidebarComponent =
    String(user?.role || "").trim().toLowerCase() === "super admin"
      ? SuperAdminSidebar
      : AdminSidebar;

  // Render the shared dashboard layout with the role-appropriate sidebar.
  return <DashboardLayout SidebarComponent={SidebarComponent} />;
}
