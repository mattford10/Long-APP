"use client";

import { useEffect, useState } from "react";
import { AlertCircle, ArrowDownRight, ArrowUpRight, LoaderCircle } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type StockDetailResponse = {
  symbol: string;
  name: string;
  sector: string;
  industry: string;
  market_cap: number | null;
  current_price: number | null;
  currency: string;
  price_as_of: string | null;
  ranking: {
    score: number | null;
    rating: string | null;
    factors: Record<string, number>;
    estimated_factors: string[];
    strengths: string[];
    weaknesses: string[];
  };
  fundamentals: Record<string, number | null>;
  prices: Array<{ date: string; close: number | null }>;
  reports: {
    income_statement: Array<{ period: string; metrics: Record<string, number | null> }>;
    balance_sheet: Array<{ period: string; metrics: Record<string, number | null> }>;
    cash_flow: Array<{ period: string; metrics: Record<string, number | null> }>;
    earnings_history: Array<{ period: string; metrics: Record<string, number | null> }>;
    analyst_ratings: Array<{ period: string; metrics: Record<string, number | null> }>;
    dividend_history: Array<{ date: string; dividend: number | null }>;
    unavailable_reports: string[];
  };
  data_source: string;
};
type QuoteResponse = {
  quotes?: Array<{
    symbol: string;
    name: string;
    currency: string;
    price: number;
    as_of: string | null;
    history: Array<{ date: string; close: number }>;
  }>;
  error?: string;
};

const humanize = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function StockDetail({ symbol }: { symbol: string }) {
  const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
  const [data, setData] = useState<StockDetailResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const request = apiBase
      ? fetch(`${apiBase}/stocks/${encodeURIComponent(symbol)}`, { signal: controller.signal })
          .then(async (response) => {
            const body = await response.json() as StockDetailResponse & { detail?: string };
            if (!response.ok) throw new Error(body.detail ?? `Stock API returned ${response.status}`);
            return body;
          })
      : fetch(`/api/market/quotes?symbols=${encodeURIComponent(symbol)}&range=1y`, { signal: controller.signal })
          .then(async (response) => {
            const body = await response.json() as QuoteResponse;
            const quote = body.quotes?.[0];
            if (!response.ok || !quote) throw new Error(body.error ?? `Quote API returned ${response.status}`);
            return {
              symbol: quote.symbol,
              name: quote.name,
              sector: "Unavailable without the API service",
              industry: "Unavailable without the API service",
              market_cap: null,
              current_price: quote.price,
              currency: quote.currency,
              price_as_of: quote.as_of,
              ranking: { score: null, rating: null, factors: {}, estimated_factors: [], strengths: [], weaknesses: [] },
              fundamentals: {},
              prices: quote.history,
              reports: {
                income_statement: [],
                balance_sheet: [],
                cash_flow: [],
                earnings_history: [],
                analyst_ratings: [],
                dividend_history: [],
                unavailable_reports: ["Configure FastAPI for financial reports and ranking factors"],
              },
              data_source: "Yahoo Finance daily quote snapshot",
            } satisfies StockDetailResponse;
          });
    void request.then(setData)
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Could not load stock research.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [apiBase, symbol]);

  if (loading) return <div className="grid min-h-64 place-items-center rounded-xl border border-line bg-white text-xs text-muted"><LoaderCircle size={16} className="animate-spin" />Loading research…</div>;
  if (!data) return <div role="alert" className="rounded-xl border border-[#f1e8d8] bg-[#fffaf0] p-5 text-xs leading-6 text-[#806b43]"><AlertCircle size={15} className="mb-2" />{error}</div>;

  const chart = data.prices.flatMap((item) => item.close === null ? [] : [{ date: item.date, close: item.close }]);
  const factors = Object.entries(data.ranking.factors).filter(([key]) => key !== "overall");
  const marketCap = data.market_cap ? `$${(data.market_cap / 1e9).toFixed(1)}B` : "Unavailable";

  return (
    <div className="grid gap-4">
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(250px,.8fr)]">
      <section className="rounded-xl border border-line bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="text-lg font-semibold">{data.name} <span className="text-muted">({data.symbol})</span></h2><p className="mt-1 text-[10px] text-muted">{data.sector} · {data.industry} · Market cap {marketCap}</p></div>
          <div className="text-right"><b className="text-xl">{data.current_price === null ? "—" : `${data.currency} ${data.current_price.toFixed(2)}`}</b><p className="mt-1 text-[9px] text-muted">As of {data.price_as_of ? new Date(data.price_as_of).toLocaleString() : "unavailable"}</p></div>
        </div>
        <div className="mt-6 h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chart} margin={{ top: 8, right: 12, left: 3, bottom: 4 }}>
              <defs><linearGradient id="stockPriceGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#278469" stopOpacity={0.14} /><stop offset="100%" stopColor="#278469" stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid vertical={false} strokeDasharray="2 4" />
              <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={55} tick={{ fontSize: 9, fill: "#98a4a4" }} />
              <YAxis tickLine={false} axisLine={false} width={55} domain={["auto", "auto"]} tickFormatter={(value: number) => `$${value.toFixed(0)}`} tick={{ fontSize: 9, fill: "#98a4a4" }} />
              <Tooltip formatter={(value) => [`${data.currency} ${Number(value).toFixed(2)}`, "Close"]} contentStyle={{ border: "1px solid #e8eeeb", borderRadius: 8, fontSize: 10 }} />
              <Area type="monotone" dataKey="close" stroke="#18836a" strokeWidth={2} fill="url(#stockPriceGradient)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-[9px] text-muted">One-year daily adjusted-close history · source: {data.data_source} · may be delayed.</p>
        <h3 className="mt-6 text-xs font-semibold">Factor analysis <span className="font-normal text-muted">{data.ranking.score === null ? "· Connect the API for ranking scores" : `· Score ${data.ranking.score}/100 · ${data.ranking.rating}`}</span></h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {factors.map(([factor, score]) => {
            const estimated = data.ranking.estimated_factors.includes(factor);
            return <div key={factor} className="rounded-lg bg-[#f7f9f8] p-3"><div className="flex justify-between gap-3 text-[9px]"><span className="text-[#657376]">{humanize(factor)}{estimated && <span className="ml-1 text-[#9c824e]">Estimated</span>}</span><b>{score.toFixed(0)}</b></div><div className="mt-2 h-1.5 rounded-full bg-[#e5ebe8]"><div className="h-full rounded-full bg-[#39836b]" style={{ width: `${score}%` }} /></div></div>;
          })}
        </div>
      </section>
      <aside className="grid content-start gap-4">
        <section className="rounded-xl border border-line bg-white p-5">
          <h3 className="text-xs font-semibold">Model observations</h3>
          <p className="mt-1 text-[9px] text-muted">Relative factor scores, not a forward-looking forecast</p>
          <div className="mt-4"><div className="flex items-center gap-2 text-[10px] font-semibold text-accent"><ArrowUpRight size={13} /> Strongest factors</div><div className="mt-2 flex flex-wrap gap-1.5">{data.ranking.strengths.map((item) => <span key={item} className="rounded-md bg-[#eaf4ef] px-2 py-1 text-[9px] text-[#32775b]">{humanize(item)}</span>)}</div></div>
          <div className="mt-4"><div className="flex items-center gap-2 text-[10px] font-semibold text-[#9a6d4f]"><ArrowDownRight size={13} /> Lowest factor scores</div><div className="mt-2 flex flex-wrap gap-1.5">{data.ranking.weaknesses.map((item) => <span key={item} className="rounded-md bg-[#f8f2eb] px-2 py-1 text-[9px] text-[#916c4f]">{humanize(item)}</span>)}</div></div>
        </section>
        <section className="rounded-xl border border-line bg-white p-5">
          <h3 className="text-xs font-semibold">Available fundamentals</h3>
          <div className="mt-3 divide-y divide-[#f1f3f2]">
            {Object.entries(data.fundamentals).map(([key, value]) => <div key={key} className="flex items-center justify-between gap-3 py-2 text-[9px]"><span className="text-[#758285]">{humanize(key)}</span><b>{value === null ? "Unavailable" : key.toLowerCase().includes("growth") || ["profitMargins", "returnOnEquity"].includes(key) ? `${(value * 100).toFixed(1)}%` : value.toLocaleString()}</b></div>)}
          </div>
          {data.ranking.estimated_factors.length > 0 && <p className="mt-3 text-[9px] leading-5 text-[#8b744b]">Neutral model inputs used for missing factors: {data.ranking.estimated_factors.map(humanize).join(", ")}.</p>}
        </section>
        {error && <p className="rounded-lg bg-red-50 p-3 text-[10px] text-red-700">{error}</p>}
      </aside>
    </div>
    <section className="rounded-xl border border-line bg-white p-5">
      <h3 className="text-xs font-semibold">Financial statements &amp; history</h3>
      <p className="mt-1 text-[9px] text-muted">Company-reported data supplied by Yahoo Finance; some line items or periods may be unavailable.</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {([
          ["Income statement", data.reports.income_statement],
          ["Balance sheet", data.reports.balance_sheet],
          ["Cash flow", data.reports.cash_flow],
          ["Earnings history", data.reports.earnings_history],
          ["Analyst rating history", data.reports.analyst_ratings],
        ] as const).map(([label, rows]) => (
          <details key={label} className="rounded-lg border border-[#edf0ef] p-3">
            <summary className="cursor-pointer text-[10px] font-semibold text-[#526164]">{label} <span className="ml-1 font-normal text-muted">({rows.length} periods)</span></summary>
            <div className="mt-3 overflow-x-auto">
              {rows.length ? rows.map((row) => (
                <div key={row.period} className="border-t border-[#f1f3f2] py-2">
                  <b className="text-[9px] text-[#59676a]">{row.period}</b>
                  <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1">
                    {Object.entries(row.metrics).slice(0, 10).map(([name, value]) => <div key={name} className="flex justify-between gap-2 text-[8px]"><span className="text-muted">{humanize(name)}</span><b>{value === null ? "—" : value.toLocaleString()}</b></div>)}
                  </div>
                </div>
              )) : <p className="py-2 text-[9px] text-muted">No statement data returned.</p>}
            </div>
          </details>
        ))}
        <details className="rounded-lg border border-[#edf0ef] p-3">
          <summary className="cursor-pointer text-[10px] font-semibold text-[#526164]">Dividend history <span className="ml-1 font-normal text-muted">({data.reports.dividend_history.length} payments)</span></summary>
          <div className="mt-3 max-h-48 overflow-auto">{data.reports.dividend_history.length ? data.reports.dividend_history.map((item) => <div key={item.date} className="flex justify-between border-t border-[#f1f3f2] py-2 text-[9px]"><span className="text-muted">{item.date}</span><b>{item.dividend === null ? "—" : `${data.currency} ${item.dividend.toFixed(4)}`}</b></div>) : <p className="py-2 text-[9px] text-muted">No dividend history returned.</p>}</div>
        </details>
      </div>
      {data.reports.unavailable_reports.length > 0 && <p className="mt-3 text-[9px] leading-5 text-[#8b744b]">Provider reports unavailable: {data.reports.unavailable_reports.map(humanize).join(", ")}.</p>}
    </section>
    </div>
  );
}
