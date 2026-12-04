// Reports and analytics page displaying quotation/invoice summaries, charts, records table, and CSV export
import MobileBottomNav from "../components/MobileBottomNav";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  Activity,
  AlertCircle,
  ArrowDownToLine,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  FileText,
  LoaderCircle,
  RefreshCw,
  Receipt,
  Search,
  TrendingUp,
  Wallet,
  X,
  XCircle,
  Menu,
} from "lucide-react";
import API_BASE_URL from "../services/api";
import ThemeToggle from "../components/ThemeToggle";
import { getAuthenticatedUser } from "../utils/authStorage";
import { filterByOverviewPeriod } from "../utils/formatters";
import { useCompanyBranding } from "../hooks/useCompanyBranding";
import "./Report.css";

// Backend report endpoints (seamlessly utilized when backend developer adds them)
const API_ENDPOINTS = {
  summary: "/api/reports/summary",
  invoices: "/api/reports/invoices",
  quotations: "/api/reports/quotations",
  monthlyIncome: "/api/reports/monthly-income",
  fallbackQuotations: "/api/quotations",
  fallbackInvoices: "/api/invoices",
};

// Default zeroed summary metrics used before data loads
const EMPTY_SUMMARY = {
  totalInvoices: 0,
  totalQuotations: 0,
  paidInvoices: 0,
  partialInvoices: 0,
  unpaidInvoices: 0,
  overdueInvoices: 0,
  outstandingAmount: 0,
  totalInvoiceValue: 0,
  approvedQuotations: 0,
  customerAcceptedQuotations: 0,
  approvedOnlyQuotations: 0,
  pendingQuotations: 0,
  draftQuotations: 0,
  rejectedQuotations: 0,
  totalQuotationValue: 0,
  approvedQuotationValue: 0,
};

// Check whether a quotation was accepted by the customer
function isCustomerAccepted(q) {
  const cs = String(q?.customer_status || "").trim().toLowerCase();
  return cs === "customer accepted" || cs === "accepted";
}

// Check whether a quotation was rejected by the customer
function isCustomerRejected(q) {
  const cs = String(q?.customer_status || "").trim().toLowerCase();
  return cs === "customer rejected" || cs === "rejected";
}

// Resolve the canonical status label for quotation reports and charts
function resolveQuotationReportStatus(q) {
  if (!q) return "Draft";
  if (isCustomerAccepted(q)) {
    return "Accepted by Customer";
  }
  if (isCustomerRejected(q)) {
    return "Rejected by Customer";
  }

  const approval = String(q.approval_status || "").trim().toLowerCase();
  const rawStatus = String(
    q.status || q.quotation_status || ""
  ).trim().toLowerCase();
  const role = String(q.created_by_role || "").trim().toLowerCase();
  const isSuperCreator = role.includes("super") || q.created_by === 2;

  if (isSuperCreator) {
    return rawStatus === "draft" ? "Draft" : "Approved";
  }
  if (
    approval === "pending" ||
    rawStatus.includes("pending") ||
    rawStatus === "sent"
  ) {
    return "Pending Approval";
  }
  if (
    approval === "approved" ||
    ["approved", "accepted"].includes(rawStatus)
  ) {
    return "Approved";
  }
  if (
    approval === "rejected" ||
    ["rejected", "declined"].includes(rawStatus)
  ) {
    return "Rejected";
  }
  if (rawStatus === "draft") {
    return "Draft";
  }
  return q.status || "Draft";
}

// Read the authentication token saved by the login flow
function getAuthToken() {
  const possibleKeys = ["authToken", "token", "accessToken"];

  for (const storage of [localStorage, sessionStorage]) {
    for (const key of possibleKeys) {
      const value = storage.getItem(key);
      if (value) {
        try {
          const parsed = JSON.parse(value);
          if (typeof parsed === "string") return parsed;
          if (parsed?.token) return parsed.token;
          if (parsed?.accessToken) return parsed.accessToken;
        } catch {
          return value;
        }
      }
    }
  }

  try {
    const user = JSON.parse(localStorage.getItem("authUser") || localStorage.getItem("user") || "null");
    return user?.token || user?.accessToken || "";
  } catch {
    return "";
  }
}

// Return the first available value without replacing valid zero values
function readValue(object, ...keys) {
  for (const key of keys) {
    if (object?.[key] !== undefined && object?.[key] !== null) {
      return object[key];
    }
  }
  return 0;
}

// Extract arrays safely from various API response shapes
function extractArray(response) {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.quotations)) return response.quotations;
  if (Array.isArray(response?.invoices)) return response.invoices;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.rows)) return response.rows;
  if (Array.isArray(response?.results)) return response.results;
  return [];
}

// Unwrap a plain object payload from an API response envelope
function extractObject(response) {
  return response?.data && !Array.isArray(response.data)
    ? response.data
    : response;
}

// Format financial amounts using Sri Lankan Rupees
function formatCurrency(value) {
  const amount = Number(value) || 0;
  return new Intl.NumberFormat("en-LK", {
    style: "currency",
    currency: "LKR",
    maximumFractionDigits: 2,
  }).format(amount);
}

// Format integer counts using Sri Lankan locale grouping
function formatNumber(value) {
  return new Intl.NumberFormat("en-LK").format(Number(value) || 0);
}

// Convert any date value or UTC ISO string to local YYYY-MM-DD matching Quotations page
function toLocalDateStr(value) {
  if (!value) return "";
  const str = String(value).trim();
  if (!str) return "";
  const date = str.includes("T") ? new Date(str) : new Date(`${str.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return str.slice(0, 10);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Resolve the effective date for a quotation or invoice record
function resolveRecordDate(record, isQuotation) {
  if (!record) return "";
  if (isQuotation) {
    const qDate = toLocalDateStr(record.quotation_date || record.date);
    const cDate = toLocalDateStr(record.created_at || record.createdAt);
    if (qDate && cDate && qDate < cDate) {
      return cDate;
    }
    return qDate || cDate || "";
  }
  const iDate = toLocalDateStr(record.invoice_date || record.date);
  const cDate = toLocalDateStr(record.created_at || record.createdAt);
  if (iDate && cDate && iDate < cDate) {
    return cDate;
  }
  return iDate || cDate || "";
}

// Format a date value as DD Mon YYYY for table display
function formatDate(value) {
  if (!value) return "—";
  try {
    const str = String(value).trim();
    const date = str.includes("T") ? new Date(str) : new Date(`${str.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(date.getTime())) return str;
    return date.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return String(value);
  }
}

// Safe fetch that returns response metadata without crashing on 404
async function safeFetchJson(url, token) {
  try {
    const headers = { Accept: "application/json" };
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    const response = await fetch(url, {
      method: "GET",
      headers,
      cache: "no-store",
    });

    if (!response.ok) {
      return { ok: false, status: response.status, data: null };
    }

    const data = await response.json();
    return { ok: true, status: response.status, data };
  } catch (err) {
    return { ok: false, status: 0, error: err, data: null };
  }
}

// Reusable metric card for the reports dashboard matching Overview size and structure
function SummaryCard({ title, value, description, icon: Icon, tone, money }) {
  return (
    <article className="report-metric-card">
      <div className={`report-metric-icon ${tone}`}>
        <Icon size={18} strokeWidth={1.9} />
      </div>

      <div className="report-metric-content">
        <p className="report-metric-title">{title}</p>
        <h3 className={`report-metric-value ${money ? "report-money-value" : ""}`}>
          {money ? formatCurrency(value) : formatNumber(value)}
        </h3>
        <span className="report-metric-note">{description}</span>
      </div>
    </article>
  );
}

// Display donut chart breakdown for either Quotations or Invoices
function StatusBreakdownChart({ summary, reportType }) {
  if (reportType === "quotations") {
    const acceptedByCustomer = Number(summary.customerAcceptedQuotations) || 0;
    const approved = Number(summary.approvedOnlyQuotations) || 0;
    const pending = Number(summary.pendingQuotations) || 0;
    const draft = Number(summary.draftQuotations) || 0;
    const rejected = Number(summary.rejectedQuotations) || 0;
    const total =
      acceptedByCustomer + approved + pending + draft + rejected ||
      Number(summary.totalQuotations) ||
      0;

    const acceptedPercent = total ? (acceptedByCustomer / total) * 100 : 0;
    const approvedPercent = total ? (approved / total) * 100 : 0;
    const pendingPercent = total ? (pending / total) * 100 : 0;
    const draftPercent = total ? (draft / total) * 100 : 0;

    const segments = [
      { label: "Accepted by Customer", value: acceptedByCustomer, color: "#16a34a" },
      { label: "Approved", value: approved, color: "#0284c7" },
      { label: "Pending", value: pending, color: "#f59e0b" },
      { label: "Draft", value: draft, color: "#2563eb" },
      { label: "Rejected", value: rejected, color: "#dc2626" },
    ];

    const p1 = acceptedPercent;
    const p2 = p1 + approvedPercent;
    const p3 = p2 + pendingPercent;
    const p4 = p3 + draftPercent;

    const chartStyle = {
      background:
        total > 0
          ? `conic-gradient(
              #16a34a 0% ${p1}%,
              #0284c7 ${p1}% ${p2}%,
              #f59e0b ${p2}% ${p3}%,
              #2563eb ${p3}% ${p4}%,
              #dc2626 ${p4}% 100%
            )`
          : "#e8edf5",
    };

    return (
      <div className="payment-chart-content">
        <div
          className="payment-donut"
          style={chartStyle}
          role="img"
          aria-label={`Accepted by Customer ${acceptedByCustomer}, approved ${approved}, pending ${pending}, draft ${draft}, rejected ${rejected}`}
        >
          <div className="payment-donut-inner">
            <strong>{formatNumber(total)}</strong>
            <span>Quotations</span>
          </div>
        </div>

        <div className="payment-legend">
          {segments.map((segment) => (
            <div className="payment-legend-item" key={segment.label}>
              <span
                className="payment-legend-dot"
                style={{ backgroundColor: segment.color }}
              />
              <span className="payment-legend-label">{segment.label}</span>
              <strong>{formatNumber(segment.value)}</strong>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Invoice Breakdown
  const paid = Number(summary.paidInvoices) || 0;
  const partial = Number(summary.partialInvoices) || 0;
  const unpaid = Number(summary.unpaidInvoices) || 0;
  const overdue = Number(summary.overdueInvoices) || 0;
  const total = paid + partial + unpaid + overdue || Number(summary.totalInvoices) || 0;

  const paidPercent = total ? (paid / total) * 100 : 0;
  const partialPercent = total ? (partial / total) * 100 : 0;
  const unpaidPercent = total ? (unpaid / total) * 100 : 0;

  const segments = [
    { label: "Paid", value: paid, color: "#16a34a" },
    { label: "Partial Paid", value: partial, color: "#f97316" },
    { label: "Unpaid", value: unpaid, color: "#2563eb" },
    { label: "Overdue", value: overdue, color: "#dc2626" },
  ];

  const paidEnd = paidPercent;
  const partialEnd = paidPercent + partialPercent;
  const unpaidEnd = partialEnd + unpaidPercent;

  const chartStyle = {
    background:
      total > 0
        ? `conic-gradient(
            #16a34a 0% ${paidEnd}%,
            #f97316 ${paidEnd}% ${partialEnd}%,
            #2563eb ${partialEnd}% ${unpaidEnd}%,
            #dc2626 ${unpaidEnd}% 100%
          )`
        : "#e8edf5",
  };

  return (
    <div className="payment-chart-content">
      <div
        className="payment-donut"
        style={chartStyle}
        role="img"
        aria-label={`Paid ${paid}, partial paid ${partial}, unpaid ${unpaid}, overdue ${overdue}`}
      >
        <div className="payment-donut-inner">
          <strong>{formatNumber(total)}</strong>
          <span>Invoices</span>
        </div>
      </div>

      <div className="payment-legend">
        {segments.map((segment) => (
          <div className="payment-legend-item" key={segment.label}>
            <span
              className="payment-legend-dot"
              style={{ backgroundColor: segment.color }}
            />
            <span className="payment-legend-label">{segment.label}</span>
            <strong>{formatNumber(segment.value)}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

// Display monthly income / revenue bar chart
function MonthlyIncomeChart({ items }) {
  const chartItems = items.slice(-6);

  const highestValue = Math.max(
    ...chartItems.map((item) => Number(item.amount) || 0),
    0
  );

  if (chartItems.length === 0) {
    return (
      <div className="report-empty-chart">
        <BarChart3 size={30} />
        <p>No monthly revenue trend data available.</p>
      </div>
    );
  }

  return (
    <div className="monthly-income-chart">
      {chartItems.map((item, index) => {
        const amount = Number(item.amount) || 0;
        const width = highestValue > 0 ? (amount / highestValue) * 100 : 0;

        return (
          <div className="income-bar-row" key={`${item.label}-${index}`}>
            <span className="income-month-label">{item.label}</span>

            <div className="income-bar-track">
              <div
                className="income-bar-fill"
                style={{ width: `${width}%` }}
                role="img"
                aria-label={`${item.label}: ${formatCurrency(amount)}`}
              />
            </div>

            <strong className="income-bar-value">
              {formatCurrency(amount)}
            </strong>
          </div>
        );
      })}
    </div>
  );
}

// Display consistent status badge
function StatusBadge({ status }) {
  const normalized = String(status || "Unknown").toLowerCase();

  let className = "report-status-badge";

  if (normalized.includes("partial")) {
    className += " status-partial";
  } else if (normalized.includes("paid") && !normalized.includes("unpaid")) {
    className += " status-paid";
  } else if (normalized.includes("overdue")) {
    className += " status-overdue";
  } else if (
    normalized.includes("unpaid") ||
    normalized.includes("pending")
  ) {
    className += " status-pending";
  } else if (normalized.includes("approved") || normalized.includes("accept")) {
    className += " status-approved";
  } else if (normalized.includes("draft")) {
    className += " status-draft status-default";
  } else if (normalized.includes("reject") || normalized.includes("declin")) {
    className += " status-overdue";
  } else {
    className += " status-default";
  }

  return <span className={className}>{status || "Unknown"}</span>;
}

export default function Reports() {
  const { openSidebar } = useOutletContext() || {};
  const { companyName, logoUrl } = useCompanyBranding();
  const mobileBrandName =
    companyName && companyName !== "Invoice & Quotation"
      ? companyName
      : "NetIT Technology";
  const formattedMobileDate = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(new Date());

  const authUser = getAuthenticatedUser();
  const isSuperAdmin =
    String(authUser?.role || "").trim().toLowerCase() === "super admin" ||
    authUser?.role === "super_admin";
  const userInitials = isSuperAdmin ? "SA" : "A";
  const userRoleTitle = isSuperAdmin ? "Super Admin" : "Admin";

  const [rawSummary, setRawSummary] = useState(EMPTY_SUMMARY);
  const [invoices, setInvoices] = useState([]);
  const [quotations, setQuotations] = useState([]);
  const [rawMonthlyIncome, setRawMonthlyIncome] = useState([]);
  const [hasBackendSummary, setHasBackendSummary] = useState(false);
  const [hasBackendIncome, setHasBackendIncome] = useState(false);

  // Default to quotations report so real live data immediately populates
  const [reportType, setReportType] = useState("quotations");
  const [reportDropdownOpen, setReportDropdownOpen] = useState(false);
  const reportDropdownRef = useRef(null);
  const [periodDropdownOpen, setPeriodDropdownOpen] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState("all");
  const [customRange, setCustomRange] = useState({ startDate: "", endDate: "" });
  const [customExpanded, setCustomExpanded] = useState(false);
  const [draftStart, setDraftStart] = useState("");
  const [draftEnd, setDraftEnd] = useState("");
  const [customRangeError, setCustomRangeError] = useState("");
  const periodDropdownRef = useRef(null);
  const [searchTerm, setSearchTerm] = useState("");

  // Close report type and period dropdowns on outside click or Escape key
  useEffect(() => {
    function handleClickOutside(event) {
      if (
        reportDropdownRef.current &&
        !reportDropdownRef.current.contains(event.target)
      ) {
        setReportDropdownOpen(false);
      }
      if (
        periodDropdownRef.current &&
        !periodDropdownRef.current.contains(event.target)
      ) {
        setPeriodDropdownOpen(false);
      }
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setReportDropdownOpen(false);
        setPeriodDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isUsingLiveCalculated, setIsUsingLiveCalculated] = useState(false);
  const reportFetchInFlight = useRef(false);

  // Fetch report datasets from backend endpoints with live record fallbacks
  const fetchReports = useCallback(async ({ showLoading = true } = {}) => {
    if (reportFetchInFlight.current) return;
    reportFetchInFlight.current = true;
    if (showLoading) setLoading(true);
    setError("");

    try {
      const token = getAuthToken();
      const reportQuery = new URLSearchParams();
      reportQuery.set(
        "period",
        selectedPeriod === "custom" ? "all" : selectedPeriod
      );
      if (selectedPeriod === "custom") {
        if (customRange.startDate) {
          reportQuery.set("startDate", customRange.startDate);
        }
        if (customRange.endDate) {
          reportQuery.set("endDate", customRange.endDate);
        }
      }
      const reportUrl = (endpoint) =>
        `${API_BASE_URL}${endpoint}?${reportQuery.toString()}`;

      // 1. Fetch Backend Report Endpoints in parallel
      const [
        reportSummaryRes,
        reportInvoicesRes,
        reportQuotationsRes,
        reportIncomeRes,
      ] = await Promise.all([
        safeFetchJson(reportUrl(API_ENDPOINTS.summary), token),
        safeFetchJson(reportUrl(API_ENDPOINTS.invoices), token),
        safeFetchJson(reportUrl(API_ENDPOINTS.quotations), token),
        safeFetchJson(reportUrl(API_ENDPOINTS.monthlyIncome), token),
      ]);

      let finalQuotations = [];
      let finalInvoices = [];
      let finalIncome = [];
      let finalSummary = { ...EMPTY_SUMMARY };
      let backendIncomeUsed = false;
      let backendSummaryUsed = false;
      let liveFallbackUsed = false;

      // 2. Resolve Quotations: Use backend report endpoint if available, or fall back to /api/quotations
      if (reportQuotationsRes.ok) {
        finalQuotations = extractArray(reportQuotationsRes.data);
      } else {
        liveFallbackUsed = true;
        const fallbackRes = await safeFetchJson(
          `${API_BASE_URL}${API_ENDPOINTS.fallbackQuotations}`,
          token
        );
        if (fallbackRes.ok) {
          finalQuotations = extractArray(fallbackRes.data);
        }
      }

      // 3. Resolve Invoices: Use backend report endpoint if available, or fallback to /api/invoices
      if (reportInvoicesRes.ok) {
        finalInvoices = extractArray(reportInvoicesRes.data);
      } else {
        const fallbackInvRes = await safeFetchJson(
          `${API_BASE_URL}${API_ENDPOINTS.fallbackInvoices}`,
          token
        );
        if (fallbackInvRes.ok) {
          finalInvoices = extractArray(fallbackInvRes.data);
        } else {
          finalInvoices = [];
        }
      }

      // 4. Use verified backend payment totals for invoice income trends.
      if (reportIncomeRes.ok) {
        backendIncomeUsed = true;
        finalIncome = extractArray(reportIncomeRes.data).map((item) => ({
          label: String(
            readValue(item, "month_label", "monthLabel", "month", "period")
          ),
          amount: Number(
            readValue(item, "total_income", "totalIncome", "amount", "income")
          ),
        }));
      } else {
        liveFallbackUsed = true;
      }

      // 5. Preserve backend summary fallback if no live records exist
      if (reportSummaryRes.ok && finalQuotations.length === 0 && finalInvoices.length === 0) {
        backendSummaryUsed = true;
        const summaryData = extractObject(reportSummaryRes.data);
        finalSummary = {
          totalInvoices: Number(readValue(summaryData, "totalInvoices", "total_invoices")),
          totalQuotations: Number(readValue(summaryData, "totalQuotations", "total_quotations")),
          paidInvoices: Number(readValue(summaryData, "paidInvoices", "paid_invoices")),
          partialInvoices: Number(readValue(summaryData, "partialInvoices", "partial_invoices", "partiallyPaidInvoices")),
          unpaidInvoices: Number(readValue(summaryData, "unpaidInvoices", "unpaid_invoices")),
          overdueInvoices: Number(readValue(summaryData, "overdueInvoices", "overdue_invoices")),
          outstandingAmount: Number(readValue(summaryData, "outstandingAmount", "outstanding_amount")),
          approvedQuotations: Number(readValue(summaryData, "approvedQuotations", "approved_quotations")),
          customerAcceptedQuotations: 0,
          approvedOnlyQuotations: Number(readValue(summaryData, "approvedQuotations", "approved_quotations")),
          pendingQuotations: Number(readValue(summaryData, "pendingQuotations", "pending_quotations")),
          draftQuotations: Number(readValue(summaryData, "draftQuotations", "draft_quotations")),
          rejectedQuotations: Number(readValue(summaryData, "rejectedQuotations", "rejected_quotations")),
          totalQuotationValue: Number(readValue(summaryData, "totalQuotationValue", "total_quotation_value")),
          approvedQuotationValue: Number(readValue(summaryData, "approvedQuotationValue", "approved_quotation_value")),
        };
      }

      setQuotations(finalQuotations);
      setInvoices(finalInvoices);
      setRawMonthlyIncome(finalIncome);
      setRawSummary(finalSummary);
      setHasBackendIncome(backendIncomeUsed);
      setHasBackendSummary(backendSummaryUsed);
      setIsUsingLiveCalculated(liveFallbackUsed);
    } catch (err) {
      console.error("Reports loading error:", err);
      setError(
        err.message ||
        "Unable to load reports. Please check your backend connection."
      );
    } finally {
      reportFetchInFlight.current = false;
      if (showLoading) setLoading(false);
    }
  }, [selectedPeriod, customRange.startDate, customRange.endDate]);

  // Reload live reports after changes and periodically while this page is open.
  useEffect(() => {
    Promise.resolve().then(() => fetchReports());
    const refreshReports = () => fetchReports({ showLoading: false });
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") refreshReports();
    };

    window.addEventListener("iq-notifications-updated", refreshReports);
    window.addEventListener("storage", refreshReports);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") refreshReports();
    }, 10000);

    return () => {
      clearInterval(timer);
      window.removeEventListener("iq-notifications-updated", refreshReports);
      window.removeEventListener("storage", refreshReports);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchReports]);

  // Active time-period filter object passed to period filtering helper
  const periodFilter = useMemo(
    () => ({
      period: selectedPeriod,
      startDate: customRange.startDate,
      endDate: customRange.endDate,
    }),
    [selectedPeriod, customRange.startDate, customRange.endDate]
  );

  // Quotations filtered by the selected reporting period
  const periodQuotations = useMemo(
    () =>
      filterByOverviewPeriod(quotations, periodFilter, (q) =>
        resolveRecordDate(q, true)
      ),
    [quotations, periodFilter]
  );

  // Invoices filtered by the selected reporting period
  const periodInvoices = useMemo(
    () =>
      filterByOverviewPeriod(invoices, periodFilter, (inv) =>
        resolveRecordDate(inv, false)
      ),
    [invoices, periodFilter]
  );

  // Aggregate monthly revenue totals from accepted quotations or invoices
  const monthlyIncome = useMemo(() => {
    if (reportType === "invoices" && hasBackendIncome) {
      return rawMonthlyIncome;
    }

    const useQuotationsForTrend = reportType === "quotations";
    const acceptedQuotationsForTrend = periodQuotations.filter((q) =>
      isCustomerAccepted(q)
    );
    const recordsForTrend = useQuotationsForTrend
      ? acceptedQuotationsForTrend
      : periodInvoices;

    const monthlyMap = {};
    recordsForTrend.forEach((record) => {
      const dateStr = String(
        resolveRecordDate(record, useQuotationsForTrend)
      ).slice(0, 7);

      if (dateStr && dateStr.length === 7) {
        const amount =
          Number(
            readValue(
              record,
              "total_amount",
              "totalAmount",
              "grand_total",
              "grandTotal"
            )
          ) || 0;
        monthlyMap[dateStr] = (monthlyMap[dateStr] || 0) + amount;
      }
    });

    const sortedMonths = Object.keys(monthlyMap).sort();
    return sortedMonths.map((key) => {
      const [y, m] = key.split("-");
      const d = new Date(Number(y), Number(m) - 1, 1);
      const label = !Number.isNaN(d.getTime())
        ? d.toLocaleDateString("en-US", { month: "short", year: "numeric" })
        : key;
      return { label, amount: monthlyMap[key] };
    });
  }, [
    reportType,
    hasBackendIncome,
    rawMonthlyIncome,
    periodQuotations,
    periodInvoices,
  ]);

  // Compute summary KPIs across period-filtered quotations and invoices
  const summary = useMemo(() => {
    if (
      selectedPeriod === "all" &&
      hasBackendSummary &&
      quotations.length === 0 &&
      invoices.length === 0
    ) {
      return rawSummary;
    }

    const totalQuotations = periodQuotations.length;
    const totalInvoices = periodInvoices.length;

    let customerAcceptedQuotations = 0;
    let approvedOnlyQuotations = 0;
    let pendingQuotations = 0;
    let draftQuotations = 0;
    let rejectedQuotations = 0;

    periodQuotations.forEach((q) => {
      const resolvedStatus = resolveQuotationReportStatus(q);
      if (resolvedStatus === "Accepted by Customer") {
        customerAcceptedQuotations += 1;
      } else if (resolvedStatus === "Approved") {
        approvedOnlyQuotations += 1;
      } else if (resolvedStatus === "Pending Approval") {
        pendingQuotations += 1;
      } else if (
        resolvedStatus === "Rejected" ||
        resolvedStatus === "Rejected by Customer"
      ) {
        rejectedQuotations += 1;
      } else {
        draftQuotations += 1;
      }
    });

    const approvedQuotations =
      customerAcceptedQuotations + approvedOnlyQuotations;

    const totalQuotationValue = periodQuotations.reduce(
      (sum, q) =>
        sum +
        (Number(
          readValue(
            q,
            "total_amount",
            "totalAmount",
            "grand_total",
            "grandTotal"
          )
        ) || 0),
      0
    );

    const approvedQuotationValue = periodQuotations
      .filter((q) => isCustomerAccepted(q))
      .reduce(
        (sum, q) =>
          sum +
          (Number(
            readValue(
              q,
              "total_amount",
              "totalAmount",
              "grand_total",
              "grandTotal"
            )
          ) || 0),
        0
      );

    const isPaid = (invoice) => {
      const statuses = [invoice.payment_status, invoice.status]
        .map((status) => String(status || "").trim().toLowerCase());
      const hasPaidStatus = statuses.some(
        (status) =>
          status === "paid" ||
          (status.includes("paid") &&
            !status.includes("unpaid") &&
            !status.includes("partial"))
      );
      const total = Number(invoice.total_amount || 0);
      const amountPaid = Number(invoice.amount_paid || 0);
      const balanceDue = Number(
        invoice.balance_due ??
          invoice.remaining_amount ??
          (total - amountPaid)
      );

      return (
        hasPaidStatus ||
        balanceDue <= 0 ||
        (total > 0 && amountPaid >= total)
      );
    };

    const paidInvoices = periodInvoices.filter(isPaid).length;
    const partialInvoices = periodInvoices.filter(
      (invoice) =>
        !isPaid(invoice) &&
        String(invoice.payment_status || invoice.status || "")
          .toLowerCase()
          .includes("partial")
    ).length;
    const unpaidInvoices = periodInvoices.filter(
      (invoice) =>
        !isPaid(invoice) &&
        String(invoice.payment_status || invoice.status || "")
          .toLowerCase()
          .includes("unpaid")
    ).length;
    const overdueInvoices = periodInvoices.filter(
      (invoice) =>
        !isPaid(invoice) &&
        String(invoice.payment_status || invoice.status || "")
          .toLowerCase()
          .includes("overdue")
    ).length;

    const outstandingAmount = periodInvoices.reduce(
      (sum, i) =>
        sum +
        Math.max(
          0,
          isPaid(i)
            ? 0
            : Number(
                i.balance_due ??
                  i.remaining_amount ??
                  (Number(i.total_amount || 0) - Number(i.amount_paid || 0))
              ) || 0
        ),
      0
    );

    const totalInvoiceValue = periodInvoices.reduce(
      (sum, i) => sum + (Number(i.total_amount) || 0),
      0
    );

    return {
      totalInvoices,
      totalQuotations,
      paidInvoices,
      partialInvoices,
      unpaidInvoices,
      overdueInvoices,
      outstandingAmount,
      totalInvoiceValue,
      approvedQuotations,
      customerAcceptedQuotations,
      approvedOnlyQuotations,
      pendingQuotations,
      draftQuotations,
      rejectedQuotations,
      totalQuotationValue,
      approvedQuotationValue,
    };
  }, [
    selectedPeriod,
    hasBackendSummary,
    quotations.length,
    invoices.length,
    rawSummary,
    periodQuotations,
    periodInvoices,
  ]);

  const allRecords = reportType === "quotations" ? periodQuotations : periodInvoices;

  // Search filtered records matching reference or customer name
  const currentRecords = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return allRecords;

    const isQuotation = reportType === "quotations";

    return allRecords.filter((record) => {
      const id = String(
        readValue(record, isQuotation ? "quotation_id" : "invoice_id", "id") || ""
      ).toLowerCase();

      const reference = String(
        readValue(
          record,
          isQuotation ? "quotation_number" : "invoice_number",
          "quotation_id"
        ) || id
      ).toLowerCase();

      const customerName = String(
        readValue(
          record,
          "customer_name",
          "clientName",
          "customer_company"
        ) || ""
      ).toLowerCase();

      const customerId = String(readValue(record, "customer_id") || "").toLowerCase();

      return (
        reference.includes(term) ||
        id.includes(term) ||
        customerName.includes(term) ||
        customerId.includes(term)
      );
    });
  }, [allRecords, searchTerm, reportType]);

  // Sum the monetary value of currently displayed search-filtered records
  const totalFilteredValue = useMemo(() => {
    return currentRecords.reduce((sum, record) => {
      const amount = Number(
        readValue(
          record,
          "total_amount",
          "totalAmount",
          "grand_total",
          "grandTotal"
        )
      );
      return sum + amount;
    }, 0);
  }, [currentRecords]);

  // Download the currently displayed records as a CSV file
  const downloadCSV = () => {
    if (currentRecords.length === 0) return;

    const isQuotation = reportType === "quotations";
    const headers = isQuotation
      ? [
        "Quotation ID",
        "Quotation Number",
        "Customer",
        "Date",
        "Total Amount",
        "Status",
      ]
      : [
        "Invoice ID",
        "Invoice Number",
        "Customer",
        "Date",
        "Total Amount",
        "Payment Status",
      ];

    const csvRows = [
      headers,
      ...currentRecords.map((record) => {
        const id = readValue(record, isQuotation ? "quotation_id" : "invoice_id");
        const ref =
          readValue(
            record,
            isQuotation ? "quotation_number" : "invoice_number"
          ) || id;
        const customer =
          readValue(
            record,
            "customer_name",
            "clientName",
            "customer_company"
          ) ||
          (readValue(record, "customer_id")
            ? `Customer #${readValue(record, "customer_id")}`
            : "");
        const date = resolveRecordDate(record, isQuotation);
        const amount =
          readValue(
            record,
            "total_amount",
            "totalAmount",
            "grand_total",
            "grandTotal"
          ) || 0;
        const status = isQuotation
          ? resolveQuotationReportStatus(record)
          : readValue(
            record,
            "payment_status",
            "status",
            "quotation_status"
          ) || "Unknown";

        return [
          `"${id || ""}"`,
          `"${ref || ""}"`,
          `"${String(customer).replace(/"/g, '""')}"`,
          `"${date}"`,
          Number(amount) || 0,
          `"${status}"`,
        ];
      }),
    ];

    const csvContent =
      "data:text/csv;charset=utf-8," +
      csvRows.map((e) => (Array.isArray(e) ? e.join(",") : e)).join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `${reportType}_report_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Render reports header, filters, summary cards, charts, and records table
  return (
    <main className="reports-page">
      {/* Top bar header matching Overview styling */}
      <header className="reports-topbar">
        <div className="reports-topbar-left">
          {openSidebar && (
            <button
              type="button"
              className="reports-menu-button"
              aria-label="Open navigation menu"
              onClick={openSidebar}
            >
              <Menu size={20} />
            </button>
          )}

          <div className="reports-topbar-brand">
            <img
              src={logoUrl || "/logo.jpg"}
              alt={mobileBrandName}
              className="reports-topbar-brand-logo"
              onError={(e) => {
                if (e.currentTarget.src !== window.location.origin + "/logo.jpg") {
                  e.currentTarget.src = "/logo.jpg";
                }
              }}
            />
            <span className="reports-topbar-brand-name">{mobileBrandName}</span>
          </div>

          <div className="reports-breadcrumb-wrap">
            <span className="reports-breadcrumb">Dashboard / Reports</span>
          </div>
        </div>

        <div className="reports-header-actions">
          <ThemeToggle />
          <span className="reports-header-date" title="Today's Date">
            {new Intl.DateTimeFormat("en-US", {
              weekday: "short",
              day: "numeric",
              month: "short",
              year: "numeric",
            }).format(new Date())}
          </span>

          <div className="reports-header-profile" title={userRoleTitle}>
            <span className="reports-profile-avatar" aria-label={`${userRoleTitle} profile`}>
              {userInitials}
            </span>
          </div>
        </div>
      </header>

      <div className="reports-content">
        {/* Welcome / Heading Row right below topbar */}
        <div className="reports-welcome-bar">
          <div className="reports-welcome-text">
            <div className="reports-welcome-heading-row">
              <h1>Reports &amp; Analytics</h1>
              <div className="reports-mobile-meta">
                <span className="reports-mobile-date" title="Today's Date">
                  {formattedMobileDate}
                </span>
                <button
                  type="button"
                  className="reports-refresh-button reports-mobile-refresh-btn"
                  onClick={fetchReports}
                  disabled={loading}
                  title="Refresh reports"
                  aria-label="Refresh reports"
                >
                  {loading ? (
                    <LoaderCircle size={15} className="reports-spin" />
                  ) : (
                    <RefreshCw size={15} />
                  )}
                </button>
              </div>
            </div>
            <p className="reports-subtitle">
              Track system financial performance, active quotations, and client billing analytics.
            </p>
          </div>

          <div className="reports-welcome-controls">
            <div className="report-dropdown-wrap" ref={reportDropdownRef}>
              <button
                type="button"
                id="report-type"
                className={`report-dropdown-btn ${reportDropdownOpen ? "active" : ""}`}
                onClick={() => {
                  setPeriodDropdownOpen(false);
                  setReportDropdownOpen((prev) => !prev);
                }}
                aria-expanded={reportDropdownOpen}
                aria-label="Select report type"
              >
                <span className="report-dropdown-label">
                  {reportType === "invoices" ? "Invoice Report" : "Quotation Report"}
                </span>
                <ChevronDown
                  size={15}
                  className={`report-dropdown-chevron ${reportDropdownOpen ? "open" : ""}`}
                />
              </button>

              {reportDropdownOpen && (
                <div className="report-dropdown-menu" role="listbox">
                  <div className="report-dropdown-header">
                    <span>Report Type</span>
                  </div>
                  <div className="report-dropdown-list">
                    {[
                      { value: "quotations", label: "Quotation Report", color: "#2563eb" },
                      { value: "invoices", label: "Invoice Report", color: "#7c3aed" },
                    ].map((opt) => {
                      const isSelected = reportType === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          className={`report-dropdown-item ${isSelected ? "selected" : ""}`}
                          onClick={() => {
                            setReportType(opt.value);
                            setReportDropdownOpen(false);
                          }}
                        >
                          <div className="report-dropdown-item-left">
                            <span
                              className="report-dropdown-dot"
                              style={{ backgroundColor: opt.color }}
                            />
                            <span className="report-dropdown-item-text">{opt.label}</span>
                          </div>
                          {isSelected && <Check size={14} className="report-dropdown-check" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="report-period-wrap" ref={periodDropdownRef}>
              <button
                type="button"
                id="report-period"
                className={`report-period-btn ${periodDropdownOpen ? "active" : ""}`}
                onClick={() => {
                  setReportDropdownOpen(false);
                  if (!periodDropdownOpen) {
                    setDraftStart(customRange.startDate);
                    setDraftEnd(customRange.endDate);
                    setCustomExpanded(selectedPeriod === "custom");
                    setCustomRangeError("");
                  }
                  setPeriodDropdownOpen((prev) => !prev);
                }}
                aria-haspopup="listbox"
                aria-expanded={periodDropdownOpen}
                aria-label="Select time period"
              >
                <span className="report-period-btn-left">
                  <Calendar size={14} className="report-period-btn-icon" />
                  <span className="report-period-label">
                    {(() => {
                      const fmt = (dateStr) => {
                        if (!dateStr) return "";
                        const d = new Date(`${dateStr}T00:00:00`);
                        if (Number.isNaN(d.getTime())) return dateStr;
                        return d.toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                        });
                      };
                      if (selectedPeriod === "custom") {
                        if (customRange.startDate && customRange.endDate) {
                          return `${fmt(customRange.startDate)} – ${fmt(customRange.endDate)}`;
                        }
                        if (customRange.startDate) return `From ${fmt(customRange.startDate)}`;
                        if (customRange.endDate) return `Until ${fmt(customRange.endDate)}`;
                        return "Custom Range";
                      }
                      const presetLabels = {
                        all: "All Time",
                        "1w": "1 Week",
                        "1m": "1 Month",
                        "1y": "1 Year",
                      };
                      return presetLabels[selectedPeriod] || "All Time";
                    })()}
                  </span>
                </span>
                <ChevronDown
                  size={15}
                  className={`report-dropdown-chevron ${periodDropdownOpen ? "open" : ""}`}
                />
              </button>

              {periodDropdownOpen && (
                <div className="report-period-menu" role="listbox" aria-label="Time period options">
                  <div className="report-dropdown-header">
                    <span>Time Period</span>
                  </div>
                  <div className="report-dropdown-list">
                    {[
                      { value: "all", label: "All Time", color: "#64748b" },
                      { value: "1w", label: "1 Week", color: "#0ea5e9" },
                      { value: "1m", label: "1 Month", color: "#2563eb" },
                      { value: "1y", label: "1 Year", color: "#7c3aed" },
                    ].map((opt) => {
                      const isSelected = selectedPeriod === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          className={`report-dropdown-item ${isSelected ? "selected" : ""}`}
                          onClick={() => {
                            setSelectedPeriod(opt.value);
                            setCustomExpanded(false);
                            setCustomRangeError("");
                            setPeriodDropdownOpen(false);
                          }}
                        >
                          <div className="report-dropdown-item-left">
                            <span
                              className="report-dropdown-dot"
                              style={{ backgroundColor: opt.color }}
                            />
                            <span className="report-dropdown-item-text">{opt.label}</span>
                          </div>
                          {isSelected && <Check size={14} className="report-dropdown-check" />}
                        </button>
                      );
                    })}

                    <div className="report-period-divider" />

                    <button
                      type="button"
                      role="option"
                      aria-selected={selectedPeriod === "custom"}
                      className={`report-dropdown-item ${selectedPeriod === "custom" || customExpanded ? "selected" : ""
                        }`}
                      onClick={() => {
                        setDraftStart(customRange.startDate);
                        setDraftEnd(customRange.endDate);
                        setCustomRangeError("");
                        setCustomExpanded((prev) => !prev);
                      }}
                    >
                      <div className="report-dropdown-item-left">
                        <Calendar size={13} className="report-period-custom-icon" />
                        <span className="report-dropdown-item-text">Custom Range</span>
                      </div>
                      {selectedPeriod === "custom" ? (
                        <Check size={14} className="report-dropdown-check" />
                      ) : (
                        <ChevronDown
                          size={13}
                          className={`report-period-sub-chevron ${customExpanded ? "open" : ""}`}
                        />
                      )}
                    </button>
                  </div>

                  {customExpanded && (
                    <form
                      className="report-period-custom-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!draftStart && !draftEnd) {
                          setCustomRangeError("Select at least a From or To date.");
                          return;
                        }
                        if (draftStart && draftEnd && draftStart > draftEnd) {
                          setCustomRangeError("From date cannot be after To date.");
                          return;
                        }
                        setCustomRangeError("");
                        setCustomRange({ startDate: draftStart, endDate: draftEnd });
                        setSelectedPeriod("custom");
                        setPeriodDropdownOpen(false);
                      }}
                      aria-label="Custom date range"
                    >
                      <div className="report-period-custom-fields">
                        <label className="report-period-date-field">
                          <span>From</span>
                          <input
                            type="date"
                            value={draftStart}
                            onChange={(e) => {
                              setDraftStart(e.target.value);
                              setCustomRangeError("");
                            }}
                          />
                        </label>
                        <label className="report-period-date-field">
                          <span>To</span>
                          <input
                            type="date"
                            value={draftEnd}
                            min={draftStart || undefined}
                            onChange={(e) => {
                              setDraftEnd(e.target.value);
                              setCustomRangeError("");
                            }}
                          />
                        </label>
                      </div>

                      {customRangeError && (
                        <p className="report-period-custom-error" role="alert">
                          {customRangeError}
                        </p>
                      )}

                      <div className="report-period-custom-actions">
                        {selectedPeriod === "custom" && (
                          <button
                            type="button"
                            className="report-period-reset-link"
                            onClick={() => {
                              setDraftStart("");
                              setDraftEnd("");
                              setCustomRange({ startDate: "", endDate: "" });
                              setCustomRangeError("");
                              setCustomExpanded(false);
                              setSelectedPeriod("all");
                              setPeriodDropdownOpen(false);
                            }}
                          >
                            Reset
                          </button>
                        )}
                        <div className="report-period-action-group">
                          <button
                            type="button"
                            className="report-period-cancel-btn"
                            onClick={() => setPeriodDropdownOpen(false)}
                          >
                            Cancel
                          </button>
                          <button type="submit" className="report-period-apply-btn">
                            Apply
                          </button>
                        </div>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              className="reports-refresh-button"
              onClick={fetchReports}
              disabled={loading}
              title="Refresh reports"
              aria-label="Refresh reports"
            >
              {loading ? (
                <LoaderCircle size={17} className="reports-spin" />
              ) : (
                <RefreshCw size={17} />
              )}
            </button>
          </div>
        </div>

        {/* Fatal connection error notice */}
        {error && (
          <div className="reports-error-message" role="alert">
            <AlertCircle size={20} />
            <div>
              <strong>Could not load reports</strong>
              <p>{error}</p>
              <span>
                Check that the backend server is running and accessible at {API_BASE_URL}.
              </span>
            </div>
            <button type="button" onClick={fetchReports} aria-label="Retry">
              <RefreshCw size={17} />
            </button>
          </div>
        )}

        {loading ? (
          <div className="reports-loading" role="status">
            <LoaderCircle size={30} className="reports-spin" />
            <p>Loading reports and computing analytics...</p>
          </div>
        ) : (
          <>
            {/* Summary Metric Cards */}
            <section className="reports-summary-grid" aria-label="Report summary">
              {reportType === "quotations" ? (
                <>
                  <SummaryCard
                    title="Total Quotations"
                    value={summary.totalQuotations}
                    description="All recorded quotations"
                    icon={FileText}
                    tone="metric-purple"
                  />
                  <SummaryCard
                    title="Approved Quotations"
                    value={summary.approvedQuotations}
                    description="Client accepted / approved"
                    icon={CheckCircle2}
                    tone="metric-green"
                  />
                  <SummaryCard
                    title="Pending Quotations"
                    value={summary.pendingQuotations}
                    description="Awaiting approval / sent"
                    icon={Wallet}
                    tone="metric-orange"
                  />
                  <SummaryCard
                    title="Draft Quotations"
                    value={summary.draftQuotations}
                    description="Draft quotations"
                    icon={Receipt}
                    tone="metric-blue"
                  />
                  <SummaryCard
                    title="Total Pipeline Value"
                    value={summary.totalQuotationValue}
                    description="Gross value of all quotations"
                    icon={TrendingUp}
                    tone="metric-navy"
                    money
                  />
                  <SummaryCard
                    title="Customer Accepted Value"
                    value={summary.approvedQuotationValue}
                    description="Customer accepted quotations value"
                    icon={TrendingUp}
                    tone="metric-green"
                    money
                  />
                </>
              ) : (
                <>
                  <SummaryCard
                    title="Total Invoices"
                    value={summary.totalInvoices}
                    description="All recorded invoices"
                    icon={Receipt}
                    tone="metric-blue"
                  />
                  <SummaryCard
                    title="Paid Invoices"
                    value={summary.paidInvoices}
                    description="Fully paid invoices"
                    icon={CheckCircle2}
                    tone="metric-green"
                  />
                  <SummaryCard
                    title="Unpaid Invoices"
                    value={summary.unpaidInvoices}
                    description="Awaiting payment"
                    icon={Wallet}
                    tone="metric-orange"
                  />
                  <SummaryCard
                    title="Overdue Invoices"
                    value={summary.overdueInvoices}
                    description="Past their due date"
                    icon={XCircle}
                    tone="metric-red"
                  />
                  <SummaryCard
                    title="Total Invoiced Value"
                    value={summary.totalInvoiceValue || 0}
                    description="Gross value of invoices"
                    icon={TrendingUp}
                    tone="metric-purple"
                    money
                  />
                  <SummaryCard
                    title="Outstanding Amount"
                    value={summary.outstandingAmount}
                    description="Amount still outstanding"
                    icon={TrendingUp}
                    tone="metric-navy"
                    money
                  />
                </>
              )}
            </section>

            {/* Charts section */}
            <section className="reports-charts-grid">
              <article className="reports-panel">
                <div className="reports-panel-heading">
                  <div className="reports-panel-icon">
                    <Activity size={19} />
                  </div>
                  <div>
                    <h2>
                      {reportType === "quotations"
                        ? "Quotation Status Distribution"
                        : "Invoice Payment Status"}
                    </h2>
                    <p>
                      {reportType === "quotations"
                        ? "Breakdown of quotations by current stage"
                        : "Breakdown of payment performance"}
                    </p>
                  </div>
                </div>

                <StatusBreakdownChart summary={summary} reportType={reportType} />
              </article>

              <article className="reports-panel">
                <div className="reports-panel-heading">
                  <div className="reports-panel-icon">
                    <BarChart3 size={19} />
                  </div>
                  <div>
                    <h2>Monthly Revenue &amp; Income Trends</h2>
                    <p>
                      {reportType === "quotations"
                        ? "Monthly revenue from customer accepted quotations"
                        : isUsingLiveCalculated
                          ? "Monthly trend calculated from active database records"
                          : "Income returned by backend reports endpoint"}
                    </p>
                  </div>
                </div>

                <MonthlyIncomeChart items={monthlyIncome} />
              </article>
            </section>

            {/* Table section */}
            <section className="reports-panel reports-table-panel">
              <div className="reports-table-heading">
                <div className="reports-table-heading-info">
                  <h2>
                    {reportType === "quotations"
                      ? "Quotation Records"
                      : "Invoice Records"}
                  </h2>
                  <p>
                    {formatNumber(currentRecords.length)} records · Total value:{" "}
                    {formatCurrency(totalFilteredValue)}
                  </p>
                </div>

                <div className="reports-table-actions">
                  <div className="reports-search-wrap">
                    <Search size={16} className="reports-search-icon" />
                    <input
                      id="report-search"
                      type="text"
                      placeholder="Search records..."
                      value={searchTerm}
                      onChange={(event) => setSearchTerm(event.target.value)}
                      className="reports-search-input"
                      aria-label="Search records"
                    />
                    {searchTerm && (
                      <button
                        type="button"
                        className="reports-search-clear"
                        onClick={() => setSearchTerm("")}
                        aria-label="Clear search"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  <button
                    className="reports-export-button"
                    type="button"
                    onClick={downloadCSV}
                    disabled={currentRecords.length === 0}
                  >
                    <ArrowDownToLine size={17} />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              {currentRecords.length === 0 ? (
                <div className="reports-empty-state">
                  <FileText size={34} />
                  <h3>No records available</h3>
                  <p>
                    {searchTerm
                      ? `No ${reportType === "quotations" ? "quotation" : "invoice"} records found matching "${searchTerm}".`
                      : selectedPeriod !== "all"
                        ? `No ${reportType === "quotations" ? "quotation" : "invoice"} records found for the selected period.`
                        : reportType === "invoices"
                          ? "No invoice records found. The Invoicing module is currently under development on the backend."
                          : "No quotation records were found."}
                  </p>
                </div>
              ) : (
                <div className="reports-table-wrapper">
                  <table className="reports-table">
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Reference</th>
                        <th>Customer</th>
                        <th>Date</th>
                        <th>Amount</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentRecords.map((record, index) => {
                        const isQuotation = reportType === "quotations";

                        const id = readValue(
                          record,
                          isQuotation ? "quotation_id" : "invoice_id"
                        );

                        const reference =
                          readValue(
                            record,
                            isQuotation
                              ? "quotation_number"
                              : "invoice_number"
                          ) || id;

                        const customerId = readValue(record, "customer_id");
                        const customerName = readValue(
                          record,
                          "customer_name",
                          "clientName",
                          "customer_company"
                        );

                        const date = resolveRecordDate(record, isQuotation);

                        const amount = readValue(
                          record,
                          "total_amount",
                          "totalAmount",
                          "grand_total",
                          "grandTotal"
                        );

                        const status = isQuotation
                          ? resolveQuotationReportStatus(record)
                          : readValue(
                            record,
                            "status",
                            "payment_status",
                            "quotation_status"
                          );

                        return (
                          <tr key={id || `${reference}-${index}`}>
                            <td className="report-id-cell">{id || "—"}</td>
                            <td className="report-reference-cell">
                              {reference || "—"}
                            </td>
                            <td>
                              {customerName ||
                                (customerId ? `Customer #${customerId}` : "—")}
                            </td>
                            <td>{formatDate(date)}</td>
                            <td className="report-amount-cell">
                              {formatCurrency(amount)}
                            </td>
                            <td>
                              <StatusBadge status={status} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
      <MobileBottomNav />
    </main>
  );
}
