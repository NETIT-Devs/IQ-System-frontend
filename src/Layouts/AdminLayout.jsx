// Layout wrapper for standard admin routes using the admin sidebar.
import AdminSidebar from "../components/AdminSidebar";
import DashboardLayout from "./DashboardLayout";

// Renders the shared dashboard layout configured with AdminSidebar.
export default function AdminLayout() {
  return <DashboardLayout SidebarComponent={AdminSidebar} />;
}
