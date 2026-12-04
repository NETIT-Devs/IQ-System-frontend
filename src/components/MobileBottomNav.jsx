// Responsive bottom navigation bar and expandable "More" sheet for mobile viewports.
import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  Home,
  Users,
  FileText,
  Receipt,
  Menu,
  X,
  BarChart3,
  Settings,
  ClipboardList,
  CheckCircle2,
  LogOut,
} from "lucide-react";
import SignOutModal from "./SignOutModal";
import { getAuthenticatedUser } from "../utils/authStorage";
import "./MobileBottomNav.css";

// Renders role-aware mobile quick navigation tabs, a slide-up menu, and a sign-out modal.
export default function MobileBottomNav() {
  // Controls the "More" navigation sheet and sign-out confirmation dialog.
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [showMobileSignOut, setShowMobileSignOut] = useState(false);
  const location = useLocation();

  // Derive user role and avatar initials from stored authentication data.
  const user = getAuthenticatedUser();
  const isSuperAdmin =
    String(user?.role || "").trim().toLowerCase() === "super admin";

  const userRoleTitle = isSuperAdmin ? "Super Admin" : "Admin";
  const userInitials = (
    user?.fullName ||
    user?.name ||
    user?.username ||
    userRoleTitle
  )
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || (isSuperAdmin ? "SA" : "A");

  // Current pathname used to highlight active navigation tabs.
  const currentPath = location.pathname;

  // Render the sign-out modal, expandable options drawer, and bottom tab bar.
  return (
    <div className="qm-bottom-nav-wrap mobile-bottom-nav-wrap">
      <SignOutModal
        isOpen={showMobileSignOut}
        onClose={() => setShowMobileSignOut(false)}
        onConfirm={() => {
          localStorage.removeItem("authToken");
          localStorage.removeItem("authUser");
          sessionStorage.removeItem("authToken");
          sessionStorage.removeItem("authUser");
          window.location.assign("/login");
        }}
      />

      {mobileMoreOpen && (
        <>
          <button
            type="button"
            className="qm-more-backdrop"
            aria-label="Close more options"
            onClick={() => setMobileMoreOpen(false)}
          />
          <div
            className="qm-more-sheet"
            role="menu"
            aria-label="More navigation options"
          >
            <div className="qm-more-header">
              <div className="qm-more-user">
                <span className="qm-more-avatar">{userInitials}</span>
                <div className="qm-more-user-meta">
                  <strong>{userRoleTitle}</strong>
                  <span>More Options</span>
                </div>
              </div>
              <button
                type="button"
                className="qm-more-close"
                aria-label="Close more menu"
                onClick={() => setMobileMoreOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="qm-more-list">
              <NavLink
                to="/reports"
                className="qm-more-item"
                onClick={() => setMobileMoreOpen(false)}
              >
                <BarChart3 size={17} />
                <span>Reports & Analytics</span>
              </NavLink>

              {isSuperAdmin && (
                <>
                  <NavLink
                    to="/super-admin/users"
                    className="qm-more-item"
                    onClick={() => setMobileMoreOpen(false)}
                  >
                    <Users size={17} />
                    <span>User Management</span>
                  </NavLink>
                  <NavLink
                    to="/super-admin/approvals"
                    className="qm-more-item"
                    onClick={() => setMobileMoreOpen(false)}
                  >
                    <CheckCircle2 size={17} />
                    <span>Approvals</span>
                  </NavLink>
                  <NavLink
                    to="/super-admin/settings"
                    className="qm-more-item"
                    onClick={() => setMobileMoreOpen(false)}
                  >
                    <Settings size={17} />
                    <span>Company Settings</span>
                  </NavLink>
                  <NavLink
                    to="/super-admin/audit-logs"
                    className="qm-more-item"
                    onClick={() => setMobileMoreOpen(false)}
                  >
                    <ClipboardList size={17} />
                    <span>Audit Logs</span>
                  </NavLink>
                </>
              )}

              <div className="qm-more-divider" />

              <button
                type="button"
                className="qm-more-item qm-more-signout"
                onClick={() => {
                  setMobileMoreOpen(false);
                  setShowMobileSignOut(true);
                }}
              >
                <LogOut size={17} />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </>
      )}

      <nav className="qm-bottom-nav" aria-label="Mobile quick access">
        <NavLink
          to={isSuperAdmin ? "/super-admin-dashboard" : "/admin-dashboard"}
          className={({ isActive }) =>
            `qm-bottom-nav-item ${isActive || currentPath === "/" || currentPath.includes("dashboard") ? "active" : ""}`
          }
          onClick={() => setMobileMoreOpen(false)}
        >
          <Home size={19} strokeWidth={2} />
          <span>Overview</span>
        </NavLink>

        <NavLink
          to={isSuperAdmin ? "/super-admin/customers" : "/admin/customers"}
          className={({ isActive }) =>
            `qm-bottom-nav-item ${isActive || currentPath.includes("customers") ? "active" : ""}`
          }
          onClick={() => setMobileMoreOpen(false)}
        >
          <Users size={19} strokeWidth={2} />
          <span>Customers</span>
        </NavLink>

        <NavLink
          to="/quotations"
          className={({ isActive }) =>
            `qm-bottom-nav-item ${isActive || currentPath.includes("quotation") ? "active" : ""}`
          }
          onClick={() => setMobileMoreOpen(false)}
        >
          <FileText size={19} strokeWidth={2} />
          <span>Quotations</span>
        </NavLink>

        <NavLink
          to={isSuperAdmin ? "/super-admin/invoices" : "/admin/invoices"}
          className={({ isActive }) =>
            `qm-bottom-nav-item ${isActive || currentPath.includes("invoice") ? "active" : ""}`
          }
          onClick={() => setMobileMoreOpen(false)}
        >
          <Receipt size={19} strokeWidth={2} />
          <span>Invoices</span>
        </NavLink>

        <button
          type="button"
          className={`qm-bottom-nav-item ${mobileMoreOpen ? "active" : ""}`}
          aria-expanded={mobileMoreOpen}
          aria-label="More navigation options"
          onClick={() => setMobileMoreOpen((prev) => !prev)}
        >
          <Menu size={19} strokeWidth={2} />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
