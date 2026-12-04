// Central API configuration
// Base backend URL, configurable via VITE_API_BASE_URL in the frontend .env file

const API_BASE_URL =
    import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

export default API_BASE_URL;