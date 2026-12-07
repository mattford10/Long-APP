"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Search } from "lucide-react";

type RankRow = {
  rank: number;
  symbol: string;
  name: string;
  sector: string;
  score: number;
  rating: "Buy" | "Hold" | "Sell";
  current_price: number | null;
  daily_change: number | null;
  estimated_factors: string[];
};
type MarketQuote = { symbol: string; price: number; daily_change: number | null };

const sampleRows: RankRow[] = [
  { rank: 1, symbol: "NVDA", name: "NVIDIA Corporation", sector: "Technology", score: 94, rating: "Buy", current_price: 142.87, daily_change: 3.42, estimated_factors: ["valuation"] },
  { rank: 2, symbol: "MSFT", name: "Microsoft Corporation", sector: "Technology", score: 91, rating: "Buy", current_price: 415.32, daily_change: 1.18, estimated_factors: ["earnings_growth"] },
  { rank: 3, symbol: "GOOGL", name: "Alphabet Inc.", sector: "Communication Services", score: 89, rating: "Buy", current_price: 176.49, daily_change: 0.86, estimated_factors: [] },
  { rank: 4, symbol: "AMZN", name: "Amazon.com, Inc.", sector: "Consumer Cyclical", score: 87, rating: "Buy", current_price: 220.66, daily_change: 2.12, estimated_factors: ["free_cash_flow"] },
  { rank: 5, symbol: "META", name: "Meta Platforms, Inc.", sector: "Communication Services", score: 86, rating: "Buy", current_price: 632.68, daily_change: -0.44, estimated_factors: [] },
  { rank: 6, symbol: "AVGO", name: "Broadcom Inc.", sector: "Technology", score: 85, rating: "Buy", current_price: 231.84, daily_change: 1.76, estimated_factors: ["debt_to_equity"] },
  { rank: 7, symbol: "LLY", name: "Eli Lilly and Company", sector: "Healthcare", score: 83, rating: "Buy", current_price: 836.28, daily_change: 0.62, estimated_factors: [] },
  { rank: 8, symbol: "COST", name: "Costco Wholesale", sector: "Consumer Defensive", score: 82, rating: "Buy", current_price: 991.46, daily_change: 0.91, estimated_factors: ["momentum"] },
  { rank: 9, symbol: "JPM", name: "JPMorgan Chase & Co.", sector: "Financial Services", score: 81, rating: "Buy", current_price: 251.42, daily_change: 1.37, estimated_factors: [] },
  { rank: 10, symbol: "V", name: "Visa Inc.", sector: "Financial Services", score: 80, rating: "Buy", current_price: 351.85, daily_change: -0.32, estimated_factors: [] },
];

export default function StockScreener() {
  const [rows, setRows] = useState(sampleRows);
  const [apiState, setApiState] = useState<"loading" | "live" | "error">("loading");
  const [search, setSearch] = useState("");
  const [rating, setRating] = useState("All ratings");
  const [sector, setSector] = useState("All sectors");
  const [minimumScore, setMinimumScore] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const loadStocks = async () => {
      try {
        const base = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
        const rankingRequest = base
          ? fetch(`${base}/rankings?limit=300`, { signal: controller.signal }).then(async (response) => {
              if (!response.ok) throw new Error(`Rankings API returned ${response.status}`);
              const body = await response.json() as { rankings: RankRow[] };
              return body.rankings;
            }).catch((error: unknown) => {
              if (!controller.signal.aborted) console.error("Could not load live ranking scores:", error);
              return null;
            })
          : Promise.resolve(null);
        const quoteResponse = await fetch(
          `/api/market/quotes?symbols=${encodeURIComponent(sampleRows.map((row) => row.symbol).join(","))}`,
          { signal: controller.signal },
        );
        if (!quoteResponse.ok) throw new Error(`Yahoo Finance quote request returned ${quoteResponse.status}`);
        const quotes = await quoteResponse.json() as { quotes: MarketQuote[] };
        const quoteMap = new Map(quotes.quotes.map((quote) => [quote.symbol, quote]));
        setRows((current) => current.map((row) => {
          const quote = quoteMap.get(row.symbol);
          return quote ? { ...row, current_price: quote.price, daily_change: quote.daily_change } : row;
        }));
        setApiState("live");
        const rankings = await rankingRequest;
        if (rankings?.length) {
          setRows((current) => {
            const quoteMap = new Map(current.map((row) => [row.symbol, row]));
            return rankings.map((row) => {
              const quote = quoteMap.get(row.symbol);
              return quote
                ? { ...row, current_price: row.current_price ?? quote.current_price, daily_change: row.daily_change ?? quote.daily_change }
                : row;
            });
          });
        }
      } catch (error: unknown) {
        if (controller.signal.aborted) return;
        console.error("Could not load stock data:", error);
        setApiState("error");
      }
    };
    void loadStocks();
    return () => controller.abort();
  }, []);

  const sectors = useMemo(() => [...new Set(rows.map((row) => row.sector))].sort(), [rows]);
  const visible = rows.filter((row) =>
    `${row.symbol} ${row.name}`.toLowerCase().includes(search.toLowerCase())
    && (rating === "All ratings" || row.rating === rating)
    && (sector === "All sectors" || row.sector === sector)
    && row.score >= minimumScore,
  );

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
        <div>
          <h2 className="text-xs font-semibold">Multi-factor rankings <span className="font-normal text-muted">· {apiState === "live" ? "live quote snapshot" : apiState === "error" ? "sample data" : "loading quotes"}</span></h2>
          <p className="mt-1 text-[10px] text-muted">{visible.length} matches · quote snapshots may be delayed · ranking scores require the API</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="flex h-8 items-center gap-2 rounded-lg border border-line px-2.5 text-muted"><Search size={12} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Company or ticker" className="w-32 text-[10px] text-ink outline-none" /></label>
          <select value={rating} onChange={(event) => setRating(event.target.value)} className="h-8 rounded-lg border border-line bg-white px-2 text-[10px]"><option>All ratings</option><option>Buy</option><option>Hold</option><option>Sell</option></select>
          <select value={sector} onChange={(event) => setSector(event.target.value)} className="h-8 max-w-36 rounded-lg border border-line bg-white px-2 text-[10px]"><option>All sectors</option>{sectors.map((item) => <option key={item}>{item}</option>)}</select>
          <select value={minimumScore} onChange={(event) => setMinimumScore(Number(event.target.value))} className="h-8 rounded-lg border border-line bg-white px-2 text-[10px]"><option value={0}>Any score</option><option value={60}>60+</option><option value={70}>70+</option><option value={80}>80+</option></select>
        </div>
      </div>
      {apiState === "error" && <div role="status" className="border-b border-red-100 bg-red-50 px-4 py-2 text-[10px] text-red-700">Live quote feed unavailable. Prices shown below are illustrative sample values.</div>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[690px] text-left text-[10px]">
          <thead className="border-b border-[#edf0ef] bg-[#fbfcfc] text-[8px] tracking-wide text-[#9ba5a6]"><tr><th className="px-4 py-3">RANK</th><th className="px-4 py-3">COMPANY</th><th className="px-4 py-3">SECTOR</th><th className="px-4 py-3">SAMPLE SCORE</th><th className="px-4 py-3">PRICE</th><th className="px-4 py-3">1D</th><th className="px-4 py-3">SAMPLE RATING</th><th className="px-4 py-3">DETAIL</th></tr></thead>
          <tbody>{visible.map((row) => <tr key={row.symbol} className="border-b border-[#f1f3f2] last:border-0 hover:bg-[#fafcfb]"><td className="px-4 py-3 text-muted">{row.rank}</td><td className="px-4 py-3"><b>{row.symbol}</b><span className="ml-2 text-muted">{row.name}</span></td><td className="px-4 py-3 text-[#667477]">{row.sector}</td><td className="px-4 py-3"><span className={`rounded px-2 py-1 font-semibold ${row.score >= 75 ? "bg-[#eaf4ef] text-accent" : "bg-[#f5f2e9] text-[#927d48]"}`}>{row.score}</span>{row.estimated_factors.length > 0 && <span className="ml-2 text-[8px] text-[#9c824e]">Estimated</span>}</td><td className="px-4 py-3">{row.current_price === null ? "—" : `$${row.current_price.toFixed(2)}`}</td><td className={`px-4 py-3 ${(row.daily_change ?? 0) >= 0 ? "text-accent" : "text-[#c15c54]"}`}>{row.daily_change === null ? "—" : `${row.daily_change > 0 ? "+" : ""}${row.daily_change.toFixed(2)}%`}</td><td className="px-4 py-3">{row.rating}</td><td className="px-4 py-3"><Link href={`/stocks/${row.symbol}`} aria-label={`View ${row.symbol} details`} className="text-accent"><ArrowUpRight size={14} /></Link></td></tr>)}</tbody>
        </table>
      </div>
      {visible.length === 0 && <div className="p-8 text-center text-[10px] text-muted">No companies match those filters.</div>}
      <div className="border-t border-line px-4 py-3 text-[9px] leading-5 text-muted">This preview lists sample companies with Yahoo Finance quote snapshots. Scores and ratings are illustrative unless a refreshed rankings API is connected. Provider data may be delayed.</div>
    </div>
  );
}
