"use client";

import {
  Activity,
  AlertCircle,
  ArrowRight,
  Bell,
  Bookmark,
  BriefcaseBusiness,
  CalendarDays,
  ChartNoAxesCombined,
  CircleHelp,
  Compass,
  Download,
  FlaskConical,
  Landmark,
  LayoutDashboard,
  LineChart,
  Menu,
  MoreHorizontal,
  Newspaper,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/components/auth-provider";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useCallback, useEffect, useMemo, useState } from "react";

type Stock = {
  ticker: string;
  name: string;
  sector: string;
  price: number;
  change: number;
  score: number;
  rating: "Buy" | "Hold" | "Sell";
  marketCap: string;
  color: string;
  history: number[];
};
type MarketQuote = {
  symbol: string;
  name: string;
  currency: string;
  price: number;
  daily_change: number | null;
  as_of: string | null;
  history: Array<{ date: string; close: number }>;
};

const stocks: Stock[] = [
  { ticker: "NVDA", name: "NVIDIA Corporation", sector: "Semiconductors", price: 142.87, change: 3.42, score: 94, rating: "Buy", marketCap: "$3.49T", color: "#77a38e", history: [19, 16, 20, 13, 17, 7, 11, 5, 9] },
  { ticker: "MSFT", name: "Microsoft Corporation", sector: "Software", price: 415.32, change: 1.18, score: 91, rating: "Buy", marketCap: "$3.09T", color: "#75a895", history: [15, 17, 14, 14, 11, 12, 8, 10, 5] },
  { ticker: "GOOGL", name: "Alphabet Inc.", sector: "Interactive Media", price: 176.49, change: 0.86, score: 89, rating: "Buy", marketCap: "$2.16T", color: "#83a790", history: [16, 17, 13, 14, 8, 11, 9, 10, 5] },
  { ticker: "AMZN", name: "Amazon.com, Inc.", sector: "Broadline Retail", price: 220.66, change: 2.12, score: 87, rating: "Buy", marketCap: "$2.31T", color: "#7ba28f", history: [18, 19, 15, 13, 16, 9, 12, 7, 5] },
  { ticker: "META", name: "Meta Platforms, Inc.", sector: "Interactive Media", price: 632.68, change: -0.44, score: 86, rating: "Buy", marketCap: "$1.60T", color: "#87a28d", history: [16, 13, 17, 10, 14, 10, 8, 12, 6] },
  { ticker: "AVGO", name: "Broadcom Inc.", sector: "Semiconductors", price: 231.84, change: 1.76, score: 85, rating: "Buy", marketCap: "$1.09T", color: "#87a28d", history: [16, 17, 13, 12, 15, 9, 11, 6, 5] },
  { ticker: "LLY", name: "Eli Lilly and Company", sector: "Pharmaceuticals", price: 836.28, change: 0.62, score: 83, rating: "Buy", marketCap: "$793.4B", color: "#8da18a", history: [15, 16, 12, 14, 10, 12, 8, 9, 5] },
  { ticker: "COST", name: "Costco Wholesale", sector: "Consumer Staples", price: 991.46, change: 0.91, score: 82, rating: "Buy", marketCap: "$439.2B", color: "#91a188", history: [15, 14, 12, 13, 11, 12, 8, 8, 5] },
  { ticker: "JPM", name: "JPMorgan Chase & Co.", sector: "Banks", price: 251.42, change: 1.37, score: 81, rating: "Buy", marketCap: "$711.5B", color: "#91a188", history: [14, 15, 12, 12, 10, 10, 8, 9, 5] },
  { ticker: "V", name: "Visa Inc.", sector: "Financial Services", price: 351.85, change: -0.32, score: 80, rating: "Buy", marketCap: "$682.7B", color: "#91a188", history: [14, 14, 12, 11, 9, 12, 8, 9, 5] },
  { ticker: "ORCL", name: "Oracle Corporation", sector: "Software", price: 176.92, change: 0.78, score: 79, rating: "Buy", marketCap: "$494.1B", color: "#91a188", history: [14, 15, 12, 14, 10, 10, 8, 8, 5] },
  { ticker: "NFLX", name: "Netflix, Inc.", sector: "Entertainment", price: 936.56, change: 1.94, score: 78, rating: "Buy", marketCap: "$400.8B", color: "#91a188", history: [15, 16, 13, 14, 8, 11, 9, 7, 5] },
  { ticker: "MA", name: "Mastercard Incorporated", sector: "Financial Services", price: 567.54, change: 0.51, score: 78, rating: "Buy", marketCap: "$517.0B", color: "#91a188", history: [13, 14, 12, 13, 9, 10, 8, 9, 5] },
  { ticker: "XOM", name: "Exxon Mobil Corporation", sector: "Oil & Gas", price: 108.21, change: -0.73, score: 77, rating: "Buy", marketCap: "$475.3B", color: "#91a188", history: [15, 12, 14, 10, 12, 8, 9, 8, 6] },
  { ticker: "WMT", name: "Walmart Inc.", sector: "Consumer Staples", price: 91.84, change: 0.43, score: 76, rating: "Buy", marketCap: "$738.6B", color: "#91a188", history: [13, 14, 12, 12, 9, 10, 8, 8, 5] },
  { ticker: "PLTR", name: "Palantir Technologies", sector: "Software", price: 78.26, change: 4.65, score: 75, rating: "Buy", marketCap: "$178.9B", color: "#91a188", history: [17, 18, 13, 16, 9, 12, 7, 11, 5] },
  { ticker: "AMD", name: "Advanced Micro Devices", sector: "Semiconductors", price: 122.18, change: 2.43, score: 74, rating: "Buy", marketCap: "$197.5B", color: "#91a188", history: [16, 13, 15, 10, 12, 8, 11, 7, 5] },
  { ticker: "CRM", name: "Salesforce, Inc.", sector: "Software", price: 326.41, change: 0.29, score: 73, rating: "Hold", marketCap: "$311.4B", color: "#91a188", history: [12, 15, 12, 11, 10, 9, 12, 8, 6] },
  { ticker: "KO", name: "The Coca-Cola Company", sector: "Consumer Staples", price: 62.78, change: 0.18, score: 72, rating: "Hold", marketCap: "$270.3B", color: "#9b9f83", history: [11, 13, 11, 12, 9, 9, 10, 7, 6] },
  { ticker: "UBER", name: "Uber Technologies, Inc.", sector: "Transportation", price: 73.11, change: -1.26, score: 71, rating: "Hold", marketCap: "$152.2B", color: "#9b9f83", history: [14, 15, 11, 10, 12, 8, 10, 7, 5] },
  { ticker: "CSCO", name: "Cisco Systems, Inc.", sector: "Communications", price: 58.73, change: 0.35, score: 70, rating: "Hold", marketCap: "$232.9B", color: "#9b9f83", history: [12, 12, 11, 10, 11, 9, 9, 8, 6] },
  { ticker: "DIS", name: "The Walt Disney Company", sector: "Entertainment", price: 113.96, change: -0.58, score: 69, rating: "Hold", marketCap: "$205.1B", color: "#9b9f83", history: [14, 13, 11, 9, 11, 8, 9, 7, 6] },
  { ticker: "PFE", name: "Pfizer Inc.", sector: "Pharmaceuticals", price: 25.76, change: 0.87, score: 66, rating: "Hold", marketCap: "$146.2B", color: "#9b9f83", history: [10, 12, 10, 11, 8, 8, 10, 7, 6] },
  { ticker: "INTC", name: "Intel Corporation", sector: "Semiconductors", price: 20.62, change: -1.84, score: 62, rating: "Hold", marketCap: "$88.9B", color: "#aaa080", history: [13, 10, 11, 8, 10, 7, 9, 6, 7] },
  { ticker: "NKE", name: "NIKE, Inc.", sector: "Apparel", price: 76.82, change: -0.91, score: 61, rating: "Hold", marketCap: "$113.8B", color: "#aaa080", history: [12, 13, 9, 10, 8, 8, 10, 6, 7] },
];

const sectorSets = {
  Conservative: [
    { name: "Technology", value: 22, color: "#236e5c" },
    { name: "Healthcare", value: 26, color: "#68a58c" },
    { name: "Financials", value: 18, color: "#b3cfbf" },
    { name: "Consumer", value: 22, color: "#e0e9e3" },
    { name: "Other", value: 12, color: "#c5d0ca" },
  ],
  Moderate: [
    { name: "Technology", value: 34, color: "#236e5c" },
    { name: "Healthcare", value: 21, color: "#68a58c" },
    { name: "Financials", value: 18, color: "#b3cfbf" },
    { name: "Consumer", value: 15, color: "#e0e9e3" },
    { name: "Other", value: 12, color: "#c5d0ca" },
  ],
  Aggressive: [
    { name: "Technology", value: 47, color: "#236e5c" },
    { name: "Healthcare", value: 14, color: "#68a58c" },
    { name: "Financials", value: 15, color: "#b3cfbf" },
    { name: "Consumer", value: 14, color: "#e0e9e3" },
    { name: "Other", value: 10, color: "#c5d0ca" },
  ],
};

const demoSectors = [
  { name: "Technology", value: 34, color: "#236e5c" },
  { name: "Healthcare", value: 21, color: "#68a58c" },
  { name: "Financials", value: 18, color: "#b3cfbf" },
  { name: "Consumer", value: 15, color: "#e0e9e3" },
  { name: "Other", value: 12, color: "#c5d0ca" },
];

const chartData = [
  { date: "Jan 06", portfolio: 100, sp500: 100 },
  { date: "Jan 13", portfolio: 101.8, sp500: 100.9 },
  { date: "Jan 20", portfolio: 100.8, sp500: 101.4 },
  { date: "Jan 27", portfolio: 103.1, sp500: 101.8 },
  { date: "Feb 03", portfolio: 102.6, sp500: 101.1 },
  { date: "Feb 10", portfolio: 104.7, sp500: 102.4 },
  { date: "Feb 17", portfolio: 104.1, sp500: 102.1 },
  { date: "Feb 24", portfolio: 106.8, sp500: 103.2 },
  { date: "Mar 03", portfolio: 106.1, sp500: 102.8 },
  { date: "Mar 10", portfolio: 109.2, sp500: 104.3 },
  { date: "Mar 17", portfolio: 108.8, sp500: 104.1 },
  { date: "Mar 24", portfolio: 111.5, sp500: 105.5 },
  { date: "Mar 31", portfolio: 110.6, sp500: 105.1 },
  { date: "Apr 07", portfolio: 114.2, sp500: 106.8 },
];

const navItems = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Stock rankings", icon: ChartNoAxesCombined, trailing: "300" },
  { label: "AI screener", icon: Sparkles, trailing: "NEW" },
  { label: "Portfolio lab", icon: BriefcaseBusiness },
  { label: "Backtesting", icon: FlaskConical },
];
const secondaryItems = [
  { label: "Watchlists", icon: Bookmark },
  { label: "Market news", icon: Newspaper },
  { label: "Economic calendar", icon: CalendarDays },
];

function Sparkline({ values, positive }: { values: number[]; positive: boolean }) {
  const width = 65;
  const height = 22;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const points = values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * width;
      const y = height - 2 - ((value - min) / (max - min || 1)) * (height - 5);
      return `${x},${y}`;
    })
    .join(" ");
  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <polyline fill="none" stroke={positive ? "#62a38c" : "#c78279"} strokeWidth="1.5" points={points} />
    </svg>
  );
}

function initials(ticker: string) {
  return ticker.length <= 2 ? ticker : ticker.slice(0, 2);
}

function formatMarketCap(value: number | null): string {
  if (!value) return "—";
  const trillions = value / 1_000_000_000_000;
  return trillions >= 1 ? `$${trillions.toFixed(2)}T` : `$${(value / 1_000_000_000).toFixed(1)}B`;
}

export default function MarketDashboard() {
  const [visibleStocks, setVisibleStocks] = useState(stocks);
  const [apiState, setApiState] = useState<"loading" | "connected" | "error">("loading");
  const [indexQuotes, setIndexQuotes] = useState<Record<string, MarketQuote>>({});
  const [activeNav, setActiveNav] = useState("Overview");
  const [riskProfile, setRiskProfile] = useState("Moderate");
  const [period, setPeriod] = useState("3M");
  const [activeFilter, setActiveFilter] = useState("Top 25");
  const [search, setSearch] = useState("");
  const [watchlist, setWatchlist] = useState(["NVDA", "MSFT", "AMZN", "GOOGL"]);
  const [toast, setToast] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
  const { accessToken, setAccessToken } = useAuth();
  const [watchlistId, setWatchlistId] = useState<number | null>(null);
  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const loadRankings = async () => {
      try {
        const symbols = [...stocks.map((stock) => stock.ticker), "^GSPC", "^IXIC", "^DJI", "^VIX"].join(",");
        const quoteResponse = await fetch(`/api/market/quotes?symbols=${encodeURIComponent(symbols)}`, { signal: controller.signal });
        if (!quoteResponse.ok) throw new Error(`Yahoo Finance quote request returned ${quoteResponse.status}`);
        const quoteResult = await quoteResponse.json() as { quotes: MarketQuote[] };
        const quoteBySymbol = new Map(quoteResult.quotes.map((quote) => [quote.symbol, quote]));
        setIndexQuotes(Object.fromEntries(quoteResult.quotes.filter((quote) => quote.symbol.startsWith("^")).map((quote) => [quote.symbol, quote])));
        setVisibleStocks((current) => current.map((stock) => {
          const quote = quoteBySymbol.get(stock.ticker);
          if (!quote) return stock;
          return {
            ...stock,
            name: quote.name || stock.name,
            price: quote.price,
            change: quote.daily_change ?? 0,
            history: quote.history.slice(-9).map((item) => item.close),
          };
        }));
        setApiState("connected");
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("Could not load Yahoo Finance quotes:", error);
        setApiState("error");
      }

      if (!apiBase) return;
      try {
        const response = await fetch(`${apiBase}/rankings?limit=25`, { signal: controller.signal });
        if (!response.ok) throw new Error(`Market API returned ${response.status}`);
        const result = await response.json() as { rankings: Array<{
          symbol: string;
          name: string;
          sector: string;
          score: number;
          rating: Stock["rating"];
          current_price: number | null;
          market_cap: number | null;
          daily_change: number | null;
          estimated_factors: string[];
        }> };
        const liveStocks = result.rankings.flatMap((stock) => {
            const quote = stocks.find((item) => item.ticker === stock.symbol);
            if (stock.current_price === null && !quote) return [];
            const demo = stocks.find((item) => item.ticker === stock.symbol);
            return [{
              ticker: stock.symbol,
              name: stock.name,
              sector: stock.sector,
              price: stock.current_price ?? quote!.price,
              change: stock.daily_change ?? 0,
              score: stock.score,
              rating: stock.rating,
              marketCap: formatMarketCap(stock.market_cap),
              color: demo?.color ?? "#77a38e",
              history: demo?.history ?? [8, 10, 7, 12, 9, 13, 10, 14, 12],
            }];
        });
        if (liveStocks.length > 0) {
          setVisibleStocks(liveStocks);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("Could not load market rankings:", error);
      }
    };
    void loadRankings();
    return () => controller.abort();
  }, [apiBase]);

  useEffect(() => {
    if (!apiBase || !accessToken) return;
    const controller = new AbortController();
    void fetch(`${apiBase}/watchlists`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) throw new Error(`Watchlist API returned ${response.status}`);
      const lists = await response.json() as Array<{ id: number; symbols: string[] }>;
      if (lists[0]) {
        setWatchlistId(lists[0].id);
        setWatchlist(lists[0].symbols);
      }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        console.error("Could not load saved watchlist:", error);
        showToast("Saved watchlist could not be loaded");
      }
    });
    return () => controller.abort();
  }, [accessToken, apiBase, showToast]);

  const rankedStocks = useMemo(() => {
    return visibleStocks.filter((stock) => {
      const matchesSearch = `${stock.ticker} ${stock.name} ${stock.sector}`.toLowerCase().includes(search.toLowerCase());
      const matchesFilter = activeFilter === "Top 25" || (activeFilter === "Buy rated" ? stock.rating === "Buy" : stock.change > 1);
      return matchesSearch && matchesFilter;
    });
  }, [activeFilter, search, visibleStocks]);
  const watchStocks = visibleStocks.filter((stock) => watchlist.includes(stock.ticker));
  const portfolioSectors = riskProfile === "Conservative"
    ? sectorSets.Conservative
    : riskProfile === "Aggressive" ? sectorSets.Aggressive : demoSectors;
  const profileReturn = riskProfile === "Conservative" ? "8.4%" : riskProfile === "Aggressive" ? "16.2%" : "12.1%";
  const portfolioValue = riskProfile === "Conservative" ? "$108,400" : riskProfile === "Aggressive" ? "$116,200" : "$112,100";

  const toggleWatch = (ticker: string) => {
    const watching = watchlist.includes(ticker);
    const nextWatchlist = watching ? watchlist.filter((item) => item !== ticker) : [...watchlist, ticker];
    setWatchlist(nextWatchlist);
    if (apiBase && accessToken && watchlistId !== null) {
      void fetch(`${apiBase}/watchlists/${watchlistId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ symbols: nextWatchlist }),
      }).then((response) => {
        if (!response.ok) throw new Error(`Watchlist API returned ${response.status}`);
      }).catch((error: unknown) => {
        console.error("Could not save watchlist:", error);
        showToast("Watchlist update could not be saved");
      });
    }
    showToast(watching ? `${ticker} removed from your watchlist` : `${ticker} added to your watchlist`);
  };

  const handleNav = (label: string) => {
    const destinations: Record<string, string> = {
      "Stock rankings": "/screener",
      "AI screener": "/screener",
      "Portfolio lab": "/portfolio",
      Backtesting: "/backtesting",
      Watchlists: "/watchlists",
      "Market news": "/news",
      "Economic calendar": "/calendar",
    };
    const destination = destinations[label];
    if (destination) {
      window.location.assign(destination);
      return;
    }
    setActiveNav(label);
    if (label !== "Overview") showToast(`${label} workspace selected`);
    setMobileMenuOpen(false);
  };

  return (
    <div className="dashboard-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Compass size={16} strokeWidth={2.2} /></div>
          <span className="brand-name">northstar<span style={{ color: "#83918e", fontWeight: 450 }}> .</span></span>
        </div>
        <div className="workspace-label">Workspace</div>
        <nav className="nav-list" aria-label="Main navigation">
          {navItems.map(({ label, icon: Icon, trailing }) => (
            <button key={label} className={`nav-item ${activeNav === label ? "active" : ""}`} onClick={() => handleNav(label)}>
              <Icon size={15} strokeWidth={1.8} /><span>{label}</span>{trailing && <span className="nav-trailing">{trailing}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-divider" />
        <div className="workspace-label">Research</div>
        <nav className="nav-list" aria-label="Research navigation">
          {secondaryItems.map(({ label, icon: Icon }) => (
            <button key={label} className={`nav-item ${activeNav === label ? "active" : ""}`} onClick={() => handleNav(label)}>
              <Icon size={15} strokeWidth={1.8} /><span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        <nav className="nav-list" aria-label="Settings">
          <button className="nav-item" onClick={() => showToast("Settings are coming soon")}><Settings2 size={15} strokeWidth={1.8} /><span>Settings</span></button>
          <button className="nav-item" onClick={() => showToast("Help center opened")}><CircleHelp size={15} strokeWidth={1.8} /><span>Help center</span></button>
        </nav>
        <div className="sidebar-profile">
          <div className="avatar">JD</div>
          <div className="profile-meta"><b>{accessToken ? "Signed-in session" : "Guest workspace"}</b><span>Personal workspace</span></div>
          <MoreHorizontal size={16} color="#92a0a1" style={{ marginLeft: "auto" }} />
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <button className="icon-button mobile-menu" aria-label="Toggle menu" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
              {mobileMenuOpen ? <X size={15} /> : <Menu size={15} />}
            </button>
            <span>Workspace</span><span>/</span><strong>{activeNav}</strong>
          </div>
          <div className="top-actions">
            <div className="market-status"><span className={`status-dot ${apiState === "error" ? "status-dot-error" : ""}`} /> {apiState === "connected" ? "Yahoo Finance quotes · ranks illustrative" : apiState === "error" ? "Quote feed unavailable · showing samples" : "Loading quote snapshot"} <span style={{ color: "#b5bdbc" }}>·</span> Delayed</div>
            <button className="icon-button" aria-label="Search" onClick={() => document.getElementById("stock-search")?.focus()}><Search size={15} /></button>
            <Link href="/alerts" className="icon-button" aria-label="Alerts"><Bell size={15} /><i className="notification-dot" /></Link>
            <button className="icon-button" aria-label="Help" onClick={() => showToast("Help center opened")}><CircleHelp size={15} /></button>
            {accessToken ? <button onClick={() => setAccessToken(null)} className="rounded-lg border border-line bg-white px-2.5 py-2 text-[10px] font-semibold text-[#566467] hover:bg-[#f8faf9]">Sign out</button> : <Link href="/login" className="rounded-lg border border-line bg-white px-2.5 py-2 text-[10px] font-semibold text-[#566467] hover:bg-[#f8faf9]">Sign in</Link>}
          </div>
        </header>

        {mobileMenuOpen && (
          <div className="mobile-menu-panel">
            {[...navItems, ...secondaryItems].map(({ label, icon: Icon }) => (
              <button key={label} className="nav-item" onClick={() => handleNav(label)}><Icon size={15} /><span>{label}</span></button>
            ))}
          </div>
        )}

        <div className="content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">{apiState === "connected" ? "Yahoo Finance daily snapshot" : apiState === "error" ? "Illustrative sample quotes" : "Loading market quotes"} <span style={{ padding: "0 5px", color: "#c3cac9" }}>·</span> Market overview</div>
              <h1>Good morning, Jordan <span style={{ fontSize: 20 }}>✳</span></h1>
              <div className="subheading">Here&apos;s what&apos;s happening across your markets today.</div>
            </div>
            <div className="heading-actions">
              <button className="button" onClick={() => showToast("Report exported") }><Download size={13} /> Export</button>
              <button className="button button-primary" onClick={() => showToast("Briefing generation needs an AI provider configuration")}><Sparkles size={13} /> Research brief <ArrowRight size={12} /></button>
            </div>
          </div>

          <section className="stats-grid" aria-label="Market summary">
            <div className="card stat-card">
              <div className="stat-top"><span>S&amp;P 500</span><span className="stat-icon"><LineChart size={14} /></span></div>
              <div className="stat-value-row"><span className="stat-value">{indexQuotes["^GSPC"]?.price.toLocaleString("en-US", { maximumFractionDigits: 2 }) ?? "—"}</span><span className="stat-change">{indexQuotes["^GSPC"]?.daily_change == null ? "" : `${indexQuotes["^GSPC"].daily_change > 0 ? "+" : ""}${indexQuotes["^GSPC"].daily_change.toFixed(2)}%`}</span></div>
              <div className="stat-foot">{indexQuotes["^GSPC"]?.as_of ? "Yahoo Finance snapshot" : "Quote unavailable"}</div>
            </div>
            <div className="card stat-card">
              <div className="stat-top"><span>NASDAQ Composite</span><span className="stat-icon"><Activity size={14} /></span></div>
              <div className="stat-value-row"><span className="stat-value">{indexQuotes["^IXIC"]?.price.toLocaleString("en-US", { maximumFractionDigits: 2 }) ?? "—"}</span><span className="stat-change">{indexQuotes["^IXIC"]?.daily_change == null ? "" : `${indexQuotes["^IXIC"].daily_change > 0 ? "+" : ""}${indexQuotes["^IXIC"].daily_change.toFixed(2)}%`}</span></div>
              <div className="stat-foot">{indexQuotes["^IXIC"]?.as_of ? "Yahoo Finance snapshot" : "Quote unavailable"}</div>
            </div>
            <div className="card stat-card">
              <div className="stat-top"><span>Dow Jones</span><span className="stat-icon"><Landmark size={14} /></span></div>
              <div className="stat-value-row"><span className="stat-value">{indexQuotes["^DJI"]?.price.toLocaleString("en-US", { maximumFractionDigits: 2 }) ?? "—"}</span><span className="stat-change">{indexQuotes["^DJI"]?.daily_change == null ? "" : `${indexQuotes["^DJI"].daily_change > 0 ? "+" : ""}${indexQuotes["^DJI"].daily_change.toFixed(2)}%`}</span></div>
              <div className="stat-foot">{indexQuotes["^DJI"]?.as_of ? "Yahoo Finance snapshot" : "Quote unavailable"}</div>
            </div>
            <div className="card stat-card">
              <div className="stat-top"><span>VIX volatility index</span><span className="stat-icon"><ShieldCheck size={14} /></span></div>
              <div className="stat-value-row"><span className="stat-value">{indexQuotes["^VIX"]?.price.toFixed(2) ?? "—"}</span><span className="stat-change">{indexQuotes["^VIX"]?.daily_change == null ? "" : `${indexQuotes["^VIX"].daily_change > 0 ? "+" : ""}${indexQuotes["^VIX"].daily_change.toFixed(2)}%`}</span></div>
              <div className="stat-foot">{indexQuotes["^VIX"] ? "Yahoo Finance volatility snapshot" : "Quote unavailable"}</div>
            </div>
          </section>

          <section className="dashboard-grid">
            <div className="card chart-card">
              <div className="card-heading">
                <div><div className="card-title">Portfolio performance</div><div className="card-description">Your portfolio compared with the S&amp;P 500</div></div>
                <select className="period-select" value={period} onChange={(event) => setPeriod(event.target.value)} aria-label="Performance period">
                  <option>1M</option><option>3M</option><option>6M</option><option>1Y</option><option>All</option>
                </select>
              </div>
              <div className="chart-summary"><strong>{portfolioValue}</strong><span>↗ {profileReturn} <span style={{ color: "#96a4a1", fontWeight: 450 }}>illustrative demo</span></span></div>
              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 8, right: 16, left: 3, bottom: 2 }}>
                    <defs>
                      <linearGradient id="portfolioGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#278469" stopOpacity={0.14} /><stop offset="100%" stopColor="#278469" stopOpacity={0} /></linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} strokeDasharray="2 4" />
                    <XAxis dataKey="date" tickLine={false} axisLine={false} interval={2} />
                    <YAxis tickLine={false} axisLine={false} tickFormatter={(value: number) => `${value}`} domain={[96, 116]} width={31} />
                    <Tooltip formatter={(value) => [`${value}`, ""]} contentStyle={{ border: "1px solid #e8eeeb", borderRadius: 8, fontSize: 10 }} />
                    <Area type="monotone" dataKey="sp500" stroke="#bdc9c4" strokeWidth={1.5} strokeDasharray="4 4" fill="transparent" />
                    <Area type="monotone" dataKey="portfolio" stroke="#18836a" strokeWidth={2} fill="url(#portfolioGradient)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="chart-legend"><span className="legend-item"><i className="legend-swatch" /> Your portfolio</span><span className="legend-item"><i className="legend-swatch bench" /> S&amp;P 500</span></div>
              <div className="benchmark-row"><span>Period return<strong>+{profileReturn}</strong></span><span>Benchmark<strong>+6.8%</strong></span><span>Outperformance<strong>+5.3%</strong></span></div>
            </div>

            <div className="card">
              <div className="card-heading">
                <div><div className="card-title">Portfolio allocation</div><div className="card-description">AI-generated · {riskProfile} profile</div></div>
                <button className="icon-button" aria-label="Portfolio options" onClick={() => showToast("Portfolio options")}><MoreHorizontal size={15} /></button>
              </div>
              <div className="allocation-body">
                <div className="allocation-chart-row">
                  <div className="allocation-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart><Pie data={portfolioSectors} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={39} outerRadius={56} paddingAngle={2} stroke="none">{portfolioSectors.map((sector) => <Cell key={sector.name} fill={sector.color} />)}</Pie><Tooltip formatter={(value) => [`${value}%`, "Weight"]} contentStyle={{ border: "1px solid #e8eeeb", borderRadius: 8, fontSize: 10 }} /></PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="allocation-legend">
                    {portfolioSectors.map((sector) => <div key={sector.name} className="alloc-line"><span className="alloc-name"><i style={{ background: sector.color }} />{sector.name}</span><strong>{sector.value}%</strong></div>)}
                  </div>
                </div>
                <div className="risk-selector" role="group" aria-label="Risk profile">
                  {["Conservative", "Moderate", "Aggressive"].map((profile) => <button key={profile} className={`risk-option ${riskProfile === profile ? "active" : ""}`} onClick={() => setRiskProfile(profile)}>{profile}</button>)}
                </div>
                <div className="allocation-cta"><span>Estimated annual return <strong>{profileReturn}</strong></span><span>Risk score <strong>{riskProfile === "Conservative" ? "28" : riskProfile === "Aggressive" ? "76" : "52"}/100</strong></span></div>
              </div>
            </div>
          </section>

          <section className="lower-grid">
            <div className="card ranking-card">
              <div className="card-heading">
                <div><div className="card-title">Stock ranking samples <span style={{ color: "#a3adad", fontWeight: 450 }}>· {apiBase ? "API scores when refreshed" : "scores are illustrative"}</span></div><div className="card-description">Yahoo Finance quotes; sample factor scores without the API service</div></div>
                <button className="text-link" onClick={() => handleNav("Stock rankings")}>View all <ArrowRight size={12} /></button>
              </div>
              <div className="table-toolbar">
                <div className="table-tabs">
                  {["Top 25", "Buy rated", "Top movers"].map((filter) => <button key={filter} className={`table-tab ${activeFilter === filter ? "active" : ""}`} onClick={() => setActiveFilter(filter)}>{filter}</button>)}
                </div>
                <label className="table-search"><Search size={12} /><input id="stock-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search stocks" /></label>
              </div>
              <div className="table-scroll">
                <table className="stock-table">
                  <thead><tr><th>COMPANY</th><th>SCORE</th><th>PRICE</th><th>1D</th><th>1M TREND</th><th>RATING</th><th></th></tr></thead>
                  <tbody>
                    {rankedStocks.slice(0, 8).map((stock, index) => (
                      <tr key={stock.ticker}>
                        <td><div className="stock-name-cell"><div className="company-badge" style={{ color: stock.color, background: `${stock.color}15` }}>{initials(stock.ticker)}</div><div className="ticker-name"><Link href={`/stocks/${stock.ticker}`} className="font-semibold text-[#354346] hover:text-accent">{index + 1}. {stock.ticker}</Link><span>{stock.name}</span></div></div></td>
                        <td><span className={`score ${stock.score < 70 ? "medium" : ""}`}>{stock.score}</span></td>
                        <td>${stock.price.toFixed(2)}</td>
                        <td className={stock.change >= 0 ? "gain" : "loss"}>{stock.change >= 0 ? "+" : ""}{stock.change.toFixed(2)}%</td>
                        <td><Sparkline values={stock.history} positive={stock.change >= 0} /></td>
                        <td><span className={`rating-pill ${stock.rating.toLowerCase()}`}>{stock.rating}</span></td>
                        <td><button className="icon-button" style={{ width: 26, height: 26, border: 0 }} aria-label={`${watchlist.includes(stock.ticker) ? "Remove" : "Add"} ${stock.ticker} ${watchlist.includes(stock.ticker) ? "from" : "to"} watchlist`} onClick={() => toggleWatch(stock.ticker)}><Star size={13} fill={watchlist.includes(stock.ticker) ? "#c4984b" : "none"} color={watchlist.includes(stock.ticker) ? "#c4984b" : "#a3adae"} /></button></td>
                      </tr>
                    ))}
                    {rankedStocks.length === 0 && <tr><td colSpan={7}><div className="empty-state">No stocks match your search.</div></td></tr>}
                  </tbody>
                </table>
              </div>
              <div className="benchmark-row"><span>Showing <strong>{rankedStocks.length > 8 ? 8 : rankedStocks.length} of {rankedStocks.length}</strong></span><span style={{ display: "flex", alignItems: "center", gap: 4 }}><AlertCircle size={11} /> Scores update daily</span></div>
            </div>

            <div style={{ display: "grid", gap: 11, alignContent: "start" }}>
              <div className="card watchlist-card">
                <div className="card-heading">
                  <div><div className="card-title">Your watchlist</div><div className="card-description">{watchlist.length} stocks · Updated just now</div></div>
                  <button className="text-link" onClick={() => handleNav("Watchlists")}>Manage <ArrowRight size={12} /></button>
                </div>
                <div className="watchlist">
                  {watchStocks.slice(0, 4).map((stock) => (
                    <div className="watch-row" key={stock.ticker}>
                      <div className="watch-company"><div className="company-badge">{initials(stock.ticker)}</div><div className="ticker-name"><b>{stock.ticker}</b><span>{stock.sector}</span></div></div>
                      <div className="watch-price"><b>${stock.price.toFixed(2)}</b><span className={stock.change >= 0 ? "gain" : "loss"}>{stock.change >= 0 ? "+" : ""}{stock.change.toFixed(2)}%</span></div>
                      <div className="watch-change"><Sparkline values={stock.history} positive={stock.change >= 0} /></div>
                    </div>
                  ))}
                  {watchStocks.length === 0 && <div className="empty-state">Add stocks from the rankings table to get started.</div>}
                </div>
              </div>
              <div className="card">
                <div className="card-heading">
                  <div><div className="card-title">Market pulse</div><div className="card-description">What investors are watching</div></div>
                  <button className="text-link" onClick={() => handleNav("Market news")}>All news <ArrowRight size={12} /></button>
                </div>
                <div className="news-list">
                  <div className="news-row"><i className="news-marker" /><div className="news-copy"><strong>Markets rebound as investors assess latest inflation data</strong><span>Market outlook <span style={{ padding: "0 4px" }}>·</span> 18 min ago</span></div></div>
                  <div className="news-row"><i className="news-marker" style={{ background: "#d9b477" }} /><div className="news-copy"><strong>Chipmakers lead gains as AI infrastructure spending grows</strong><span>Technology <span style={{ padding: "0 4px" }}>·</span> 42 min ago</span></div></div>
                  <div className="upcoming-event"><div className="event-date">APR<br />16</div><div className="event-label"><b>Federal Reserve Beige Book</b><span>Economic calendar <span style={{ padding: "0 3px" }}>·</span> 2:00 PM ET</span></div><i className="event-impact" /></div>
                </div>
              </div>
            </div>
          </section>

          <div className="footer-note"><AlertCircle size={12} style={{ flex: "0 0 12px", marginTop: 1 }} /> Northstar is for informational and educational purposes only and is not investment advice. {apiState === "connected" ? "Stock and index quotes are Yahoo Finance snapshots and may be delayed; ranking scores remain illustrative without the API service, and portfolio charts/news remain demo data." : "Market prices and rankings are illustrative sample values when the quote provider is unavailable; portfolio charts and news are demo data."} Historical performance does not guarantee future results.</div>
        </div>
      </main>
      {toast && <div className="toast"><Sparkles size={14} />{toast}</div>}
    </div>
  );
}
