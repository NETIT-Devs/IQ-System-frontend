// Sidebar navigation component for standard admin users.
import { useState } from "react";
import {
  BarChart3,
  FileText,
  LayoutDashboard,
  LogOut,
  Receipt,
  UserRound,
  X,
} from "lucide-react";
import { NavLink } from "react-router-dom";
import SignOutModal from "./SignOutModal";
import { useCompanyBranding } from "../hooks/useCompanyBranding";

// Navigation links displayed in the admin sidebar menu.
const navigation = [
  { label: "Overview", icon: LayoutDashboard, path: "/admin-dashboard", isBuilt: true },
  { label: "Customers", icon: UserRound, path: "/admin/customers", isBuilt: true },
  { label: "Quotations", icon: FileText, path: "/quotations", isBuilt: true },
  { label: "Invoices", icon: Receipt, path: "/admin/invoices", isBuilt: true },
  { label: "Reports & Analytics", icon: BarChart3, path: "/reports", isBuilt: true },
];

// Renders the branded admin sidebar, navigation links, profile block, and sign-out modal.
export default function AdminSidebar({ isOpen, onClose }) {
  // Controls visibility of the sign-out confirmation modal.
  const [showSignOutModal, setShowSignOutModal] = useState(false);
  // Loads dynamic company logo and name for the sidebar header.
  const { logoUrl, companyName } = useCompanyBranding();

  // Clears stored authentication data and redirects to the login page.
  function handleConfirmSignOut() {
    localStorage.removeItem("authToken");
    localStorage.removeItem("authUser");
    sessionStorage.removeItem("authToken");
    sessionStorage.removeItem("authUser");
    window.location.assign("/login");
  }

  // Render the sign-out modal, mobile backdrop overlay, and sidebar navigation drawer.
  return (
    <>
      <SignOutModal
        isOpen={showSignOutModal}
        onClose={() => setShowSignOutModal(false)}
        onConfirm={handleConfirmSignOut}
      />
      {isOpen && (
        <button
          type="button"
          className="sa-sidebar-overlay"
          aria-label="Close navigation menu"
          onClick={onClose}
        />
      )}

      <aside className={`sa-sidebar ${isOpen ? "sidebar-open" : ""}`}>
        <div className="sa-brand">
          <img
            src={logoUrl || "/logo.jpg"}
            alt={companyName || "Company Logo"}
            className="sa-brand-logo"
            onError={(e) => {
              if (e.currentTarget.src !== window.location.origin + "/logo.jpg") {
                e.currentTarget.src = "/logo.jpg";
              }
            }}
          />
          <div className="sa-brand-text">
            <h2>{companyName || "Invoice & Quotation"}</h2>
            <span>Management System</span>
          </div>
          <button
            type="button"
            className="sa-close-sidebar"
            aria-label="Close sidebar"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>

        <div className="sa-role-label">MAIN MENU</div>
        <nav className="sa-navigation" aria-label="Main navigation">
          {navigation.map(({ label, icon: Icon, path, isBuilt }) => {
            if (!isBuilt) {
              return (
                <div
                  key={label}
                  className="sa-nav-item"
                  style={{ cursor: "default", opacity: 0.65 }}
                  title={`${label} (Not available yet)`}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                >
                  <Icon size={18} strokeWidth={1.8} />
                  <span>{label}</span>
                </div>
              );
            }

            return (
              <NavLink
                key={path}
                to={path}
                end={path === "/admin-dashboard"}
                onClick={onClose}
                className={({ isActive }) =>
                  `sa-nav-item ${isActive ? "active" : ""}`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon size={18} strokeWidth={1.8} />
                    <span>{label}</span>
                    {isActive && (
                      <span className="sa-active-indicator" aria-hidden="true" />
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="sa-sidebar-bottom">
          <div className="sa-sidebar-profile">
            <div className="sa-avatar">A</div>
            <div className="sa-user-info">
              <strong>Admin</strong>
              <span>System Administrator</span>
            </div>
          </div>
          <button
            type="button"
            className="sa-signout-button"
            onClick={() => setShowSignOutModal(true)}
          >
            <LogOut size={18} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
