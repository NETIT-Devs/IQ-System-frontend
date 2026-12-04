// Theme context and provider managing light/dark mode state and persistence
import { createContext, useContext, useEffect, useState } from "react";

// Shared React context for theme state and controls
const ThemeContext = createContext();

// Provide theme state and toggle helpers to descendant components
export function ThemeProvider({ children }) {
  // Initialize theme from localStorage or the user's system color-scheme preference
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem("iq_theme");
      if (saved === "dark" || saved === "light") {
        return saved;
      }
      if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
        return "dark";
      }
    } catch {
      // Ignore storage errors if localStorage is restricted
    }
    return "light";
  });

  // Sync the active theme to the document root attributes, class list, and localStorage
  useEffect(() => {
    try {
      const root = document.documentElement;
      root.setAttribute("data-theme", theme);
      if (theme === "dark") {
        root.classList.add("dark");
      } else {
        root.classList.remove("dark");
      }
      localStorage.setItem("iq_theme", theme);
    } catch (e) {
      console.warn("Could not save theme preference:", e);
    }
  }, [theme]);

  // Switch between dark and light themes
  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

// Hook to consume the current theme and toggle helpers
export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}

