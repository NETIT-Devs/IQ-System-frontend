// Shared dashboard shell layout managing responsive sidebar visibility and route outlet.
import { useState } from "react";
import { Outlet } from "react-router-dom";

// Renders the provided sidebar component alongside the active nested route.
export default function DashboardLayout({ SidebarComponent }) {
  // Tracks whether the mobile/collapsible sidebar drawer is currently open.
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Render the sidebar and main content outlet with a callback to open the sidebar.
  return (
    <div className="sa-layout">
      <SidebarComponent
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      <main className="sa-main">
        <Outlet context={{ openSidebar: () => setSidebarOpen(true) }} />
      </main>
    </div>
  );
}
