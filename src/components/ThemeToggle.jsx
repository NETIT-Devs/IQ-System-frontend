// Icon button that switches the application between light and dark themes.
import { Sun, Moon } from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import "./ThemeToggle.css";

// Renders a theme toggle button synced with ThemeContext.
export default function ThemeToggle({ className = "" }) {
  // Read the active theme and toggle handler from context.
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  // Render the Sun icon in dark mode and Moon icon in light mode.
  return (
    <button
      type="button"
      className={`theme-toggle-btn ${className}`}
      onClick={toggleTheme}
      title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
    >
      {isDark ? (
        <Sun size={18} className="theme-toggle-icon sun-icon" />
      ) : (
        <Moon size={18} className="theme-toggle-icon moon-icon" />
      )}
    </button>
  );
}

