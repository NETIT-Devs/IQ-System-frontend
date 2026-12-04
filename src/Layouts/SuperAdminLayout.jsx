// Layout wrapper for super admin routes using the super admin sidebar.
import SuperAdminSidebar from "../components/SuperAdminSidebar";
import DashboardLayout from "./DashboardLayout";

// Renders the shared dashboard layout configured with SuperAdminSidebar.
export default function SuperAdminLayout() {
  return <DashboardLayout SidebarComponent={SuperAdminSidebar} />;
}
