"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { AlertCircle, Bell, ExternalLink, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { useAuth } from "@/components/auth-provider";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");

type NewsItem = { title: string; publisher?: string | null; url?: string | null; published_at?: string | number | null; symbol?: string | null };
type Watchlist = { id: number; name: string; symbols: string[] };
type AlertItem = { id: number; symbol: string; type: string; threshold: number; is_active: boolean };

const exampleNews: NewsItem[] = [
  { title: "Markets rebound as investors assess the latest inflation data", publisher: "Northstar sample", published_at: "Illustrative example" },
  { title: "Chipmakers lead gains as AI infrastructure spending grows", publisher: "Northstar sample", published_at: "Illustrative example" },
  { title: "Investors watch earnings revisions across large-cap stocks", publisher: "Northstar sample", published_at: "Illustrative example" },
];

export function NewsPage() {
  const [items, setItems] = useState(exampleNews);
  const [source, setSource] = useState<"demo" | "yahoo" | "error">("demo");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!API_BASE) return;
    const controller = new AbortController();
    void fetch(`${API_BASE}/news?limit=20`, { signal: controller.signal }).then(async (response) => {
      const body = await response.json() as { news?: NewsItem[]; detail?: string };
      if (!response.ok) throw new Error(body.detail ?? `News API returned ${response.status}`);
      setItems(body.news ?? []);
      setSource("yahoo");
    }).catch((reason: unknown) => {
      if (controller.signal.aborted) return;
      setError(reason instanceof Error ? reason.message : "Could not load market news.");
      setSource("error");
    });
    return () => controller.abort();
  }, []);

  return (
    <div className="grid gap-3">
      <div className={`rounded-lg px-4 py-3 text-[10px] ${source === "yahoo" ? "bg-[#eff7f2] text-[#426757]" : source === "error" ? "bg-red-50 text-red-700" : "bg-[#fff8e9] text-[#887243]"}`}>
        {source === "yahoo" ? "Yahoo Finance news snapshot · provider content and timestamps may be delayed." : source === "error" ? `News feed unavailable: ${error}` : "Illustrative news examples · configure the API for provider headlines."}
      </div>
      {items.length === 0 ? <div className="rounded-xl border border-line bg-white p-8 text-center text-xs text-muted">No news items were returned.</div> : items.map((item, index) => (
        <article key={`${item.title}-${index}`} className="flex items-start gap-3 rounded-xl border border-line bg-white p-4">
          <span className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#f0f5f2] text-accent">{item.symbol ? <span className="text-[8px] font-bold">{item.symbol}</span> : <ExternalLink size={14} />}</span>
          <div className="min-w-0 flex-1">
            <h2 className="text-xs font-semibold leading-5 text-[#3d4a4c]">{item.title}</h2>
            <p className="mt-1 text-[9px] text-muted">{item.publisher ?? "News source unavailable"} <span className="px-1">·</span> {formatPublished(item.published_at)}</p>
          </div>
          {item.url && <a href={item.url} target="_blank" rel="noopener noreferrer" aria-label="Open source article" className="rounded-md p-1.5 text-muted hover:bg-[#f4f7f6] hover:text-accent"><ExternalLink size={13} /></a>}
        </article>
      ))}
    </div>
  );
}

function formatPublished(value: NewsItem["published_at"]) {
  if (typeof value === "number") return new Date(value < 10_000_000_000 ? value * 1000 : value).toLocaleString();
  if (typeof value === "string" && value !== "Illustrative example") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString();
  }
  return value ?? "Time unavailable";
}

export function WatchlistsPage() {
  const { accessToken } = useAuth();
  const [lists, setLists] = useState<Watchlist[]>([]);
  const [symbol, setSymbol] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!API_BASE || !accessToken) {
      return;
    }
    const controller = new AbortController();
    void fetch(`${API_BASE}/watchlists`, { headers: { Authorization: `Bearer ${accessToken}` }, signal: controller.signal })
      .then(async (response) => {
        const body = await response.json() as Watchlist[] & { detail?: string };
        if (!response.ok) throw new Error(body.detail ?? `Watchlist API returned ${response.status}`);
        setLists(body);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Could not load watchlists.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [accessToken]);

  const update = async (list: Watchlist, symbols: string[]) => {
    setError("");
    setMessage("");
    if (!API_BASE || !accessToken) return;
    try {
      const response = await fetch(`${API_BASE}/watchlists/${list.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ symbols }),
      });
      const body = await response.json() as Watchlist & { detail?: string };
      if (!response.ok) throw new Error(body.detail ?? `Watchlist API returned ${response.status}`);
      setLists((current) => current.map((item) => item.id === body.id ? body : item));
      setMessage(`${list.name} saved.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update this watchlist.");
    }
  };

  const addSymbol = (event: FormEvent<HTMLFormElement>, list: Watchlist) => {
    event.preventDefault();
    const ticker = symbol.trim().toUpperCase();
    if (!ticker) return;
    void update(list, [...new Set([...list.symbols, ticker])]);
    setSymbol("");
  };

  if (!accessToken) return <AuthPrompt message="Sign in to view and manage your saved watchlists." />;
  if (loading) return <LoadingState />;
  return (
    <div className="grid gap-3">
      {error && <ErrorBanner message={error} />}
      {message && <p role="status" className="rounded-lg bg-[#eff7f2] px-4 py-3 text-[10px] text-accent">{message}</p>}
      {lists.map((list) => (
        <section key={list.id} className="rounded-xl border border-line bg-white p-5">
          <h2 className="text-sm font-semibold">{list.name}<span className="ml-2 text-[10px] font-normal text-muted">{list.symbols.length} stocks</span></h2>
          <form onSubmit={(event) => addSymbol(event, list)} className="mt-4 flex max-w-sm gap-2">
            <input value={symbol} onChange={(event) => setSymbol(event.target.value)} placeholder="Add ticker, e.g. AAPL" maxLength={16} className="h-9 min-w-0 flex-1 rounded-lg border border-line px-3 text-[10px] uppercase outline-none focus:border-accent" />
            <button className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#174e42] px-3 text-[10px] font-semibold text-white"><Plus size={12} /> Add</button>
          </form>
          <div className="mt-4 flex flex-wrap gap-2">
            {list.symbols.map((ticker) => <span key={ticker} className="inline-flex items-center gap-1 rounded-lg border border-line bg-[#fbfcfc] px-2.5 py-2 text-[10px]"><Link href={`/stocks/${ticker}`} className="font-semibold text-[#4c5b5e] hover:text-accent">{ticker}</Link><button onClick={() => void update(list, list.symbols.filter((item) => item !== ticker))} aria-label={`Remove ${ticker}`} className="ml-1 text-muted hover:text-red-600"><Trash2 size={11} /></button></span>)}
            {list.symbols.length === 0 && <span className="text-[10px] text-muted">No stocks yet. Add a supported ticker above.</span>}
          </div>
        </section>
      ))}
      {lists.length === 0 && <div className="rounded-xl border border-line bg-white p-7 text-center text-[10px] text-muted">No watchlists found for this account.</div>}
    </div>
  );
}

const calendarExamples = [
  { day: "08", month: "DEC", time: "8:30 AM ET", title: "Employment Cost Index", detail: "Economic indicator · sample", impact: "High" },
  { day: "10", month: "DEC", time: "2:00 PM ET", title: "Federal Reserve interest rate decision", detail: "Central bank · sample", impact: "High" },
  { day: "11", month: "DEC", time: "8:30 AM ET", title: "Consumer Price Index", detail: "Inflation · sample", impact: "High" },
  { day: "12", month: "DEC", time: "8:30 AM ET", title: "Initial jobless claims", detail: "Employment · sample", impact: "Medium" },
];

export function CalendarPage() {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-white">
      <div className="border-b border-line px-5 py-4"><h2 className="text-xs font-semibold">Upcoming market events</h2><p className="mt-1 text-[10px] text-muted">Economic releases and central-bank events</p></div>
      <div className="border-b border-[#f1e8d8] bg-[#fffaf0] px-5 py-3 text-[10px] text-[#887243]">Illustrative calendar only. Connect a licensed economic-calendar data provider for current release schedules.</div>
      {calendarExamples.map((event) => <article key={event.title} className="flex items-center gap-3 border-b border-[#f1f3f2] px-5 py-4 last:border-0"><span className="w-10 rounded-lg bg-[#f5f7f6] py-2 text-center"><b className="block text-xs">{event.day}</b><span className="text-[8px] text-muted">{event.month}</span></span><div className="flex-1"><h3 className="text-[10px] font-semibold">{event.title}</h3><p className="mt-1 text-[9px] text-muted">{event.time} · {event.detail}</p></div><span className={`rounded-full px-2 py-1 text-[8px] ${event.impact === "High" ? "bg-[#fbf0e9] text-[#a66d43]" : "bg-[#f5f7f6] text-muted"}`}>{event.impact} impact</span></article>)}
    </div>
  );
}

export function AlertsPage() {
  const { accessToken } = useAuth();
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [symbol, setSymbol] = useState("AAPL");
  const [type, setType] = useState("price_above");
  const [threshold, setThreshold] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!API_BASE || !accessToken) {
      return;
    }
    const controller = new AbortController();
    void fetch(`${API_BASE}/alerts`, { headers: { Authorization: `Bearer ${accessToken}` }, signal: controller.signal })
      .then(async (response) => {
        const body = await response.json() as AlertItem[] & { detail?: string };
        if (!response.ok) throw new Error(body.detail ?? `Alert API returned ${response.status}`);
        setAlerts(body);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Could not load alerts.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [accessToken]);

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!API_BASE || !accessToken) return;
    try {
      const response = await fetch(`${API_BASE}/alerts`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ symbol, type, threshold: Number(threshold) }),
      });
      const body = await response.json() as AlertItem & { detail?: string };
      if (!response.ok) throw new Error(body.detail ?? `Alert API returned ${response.status}`);
      setAlerts((current) => [body, ...current]);
      setMessage("Alert saved. Threshold monitoring/delivery is not enabled in this deployment.");
      setThreshold("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create alert.");
    }
  };

  if (!accessToken) return <AuthPrompt message="Sign in to create and view saved alert rules." />;
  if (loading) return <LoadingState />;
  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <form onSubmit={create} className="h-fit rounded-xl border border-line bg-white p-5">
        <h2 className="text-xs font-semibold">Create an alert rule</h2>
        <label className="mt-4 block text-[9px] font-semibold text-[#667477]">TICKER<input value={symbol} onChange={(event) => setSymbol(event.target.value.toUpperCase())} maxLength={16} required className="mt-2 h-9 w-full rounded-lg border border-line px-3 text-[10px]" /></label>
        <label className="mt-3 block text-[9px] font-semibold text-[#667477]">CONDITION<select value={type} onChange={(event) => setType(event.target.value)} className="mt-2 h-9 w-full rounded-lg border border-line bg-white px-3 text-[10px]"><option value="price_above">Price above</option><option value="price_below">Price below</option><option value="score_above">Rank score above</option><option value="score_below">Rank score below</option></select></label>
        <label className="mt-3 block text-[9px] font-semibold text-[#667477]">THRESHOLD<input type="number" step="any" value={threshold} onChange={(event) => setThreshold(event.target.value)} required className="mt-2 h-9 w-full rounded-lg border border-line px-3 text-[10px]" /></label>
        <button className="mt-4 h-9 w-full rounded-lg bg-[#174e42] text-[10px] font-semibold text-white">Save alert</button>
        {error && <ErrorBanner message={error} />}
        {message && <p role="status" className="mt-3 text-[9px] leading-5 text-[#7b6847]">{message}</p>}
      </form>
      <section className="overflow-hidden rounded-xl border border-line bg-white">
        <div className="flex items-center gap-2 border-b border-line px-4 py-4"><Bell size={14} className="text-accent" /><h2 className="text-xs font-semibold">Saved alerts <span className="font-normal text-muted">· {alerts.length}</span></h2></div>
        {alerts.map((alert) => <div key={alert.id} className="flex items-center justify-between gap-3 border-b border-[#f1f3f2] px-4 py-3 last:border-0"><div><b className="text-[10px]">{alert.symbol}</b><p className="mt-1 text-[9px] text-muted">{alert.type.replaceAll("_", " ")} ${alert.threshold}</p></div><span className="rounded-full bg-[#f5f7f6] px-2 py-1 text-[8px] text-muted">{alert.is_active ? "Saved · not monitored" : "Inactive"}</span></div>)}
        {alerts.length === 0 && <div className="p-8 text-center text-[10px] text-muted">No saved alerts yet.</div>}
        <div className="flex gap-2 border-t border-[#f1f3f2] bg-[#fbfcfc] p-4 text-[9px] leading-5 text-[#8b744b]"><AlertCircle size={12} className="mt-0.5 shrink-0" />Alert rules are stored but require a scheduled evaluator and delivery channel before they can trigger.</div>
      </section>
    </div>
  );
}

function AuthPrompt({ message }: { message: string }) {
  return <div className="rounded-xl border border-line bg-white p-7 text-center"><p className="text-xs text-[#667477]">{message}</p><Link href="/login" className="mt-4 inline-flex rounded-lg bg-[#174e42] px-4 py-2.5 text-[10px] font-semibold text-white">Sign in</Link><p className="mt-3 text-[9px] text-muted">Don&apos;t have an account? <Link href="/register" className="font-semibold text-accent">Register</Link></p></div>;
}

function LoadingState() {
  return <div className="grid min-h-40 place-items-center rounded-xl border border-line bg-white text-xs text-muted"><LoaderCircle size={15} className="animate-spin" />Loading…</div>;
}

function ErrorBanner({ message }: { message: string }) {
  return <p role="alert" className="mt-3 flex gap-2 rounded-lg bg-red-50 p-3 text-[9px] leading-5 text-red-700"><AlertCircle size={12} className="mt-0.5 shrink-0" />{message}</p>;
}
