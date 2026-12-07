"use client";

import { useState } from "react";
import { Activity, AlertTriangle, LoaderCircle, Play, ShieldAlert } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAuth } from "@/components/auth-provider";

type BacktestResult = {
  holdings: string[];
  benchmark: string;
  start_date: string;
  end_date: string;
  metrics: {
    cagr: number;
    total_return: number;
    maximum_drawdown: number;
    annualized_volatility: number;
    sharpe_ratio: number;
    annual_returns: Array<{ year: number; return: number }>;
  };
  benchmark_metrics: {
    cagr: number;
    total_return: number;
    maximum_drawdown: number;
    annualized_volatility: number;
    sharpe_ratio: number;
  };
  equity_curve: Array<{ date: string; portfolio: number; benchmark: number }>;
  methodology: string;
};

const percentage = (value: number) => `${(value * 100).toFixed(2)}%`;

export default function BacktestTool() {
  const [startDate, setStartDate] = useState("2024-01-01");
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [benchmark, setBenchmark] = useState<"SPY" | "QQQ" | "DIA">("SPY");
  const [profile, setProfile] = useState<"conservative" | "moderate" | "aggressive">("moderate");
  const [symbols, setSymbols] = useState("");
  const [result, setResult] = useState<BacktestResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { accessToken } = useAuth();

  const run = async () => {
    setError("");
    setResult(null);
    setLoading(true);
    try {
      const base = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
      if (!base) throw new Error("Connect the FastAPI service by setting NEXT_PUBLIC_API_BASE_URL to run historical backtests.");
      const holdings = symbols.split(",").map((symbol) => symbol.trim().toUpperCase()).filter(Boolean);
      const response = await fetch(`${base}/backtests/run`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          start_date: startDate,
          end_date: endDate,
          benchmark,
          risk_profile: profile,
          holdings,
        }),
      });
      const body = await response.json() as BacktestResult & { detail?: string };
      if (!response.ok) throw new Error(body.detail ?? `Backtest API returned ${response.status}`);
      setResult(body);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The backtest could not be completed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <section className="h-fit rounded-xl border border-line bg-white p-5">
        <h2 className="text-sm font-semibold">Test a strategy</h2>
        <p className="mt-1 text-[11px] leading-5 text-muted">Daily adjusted-close, equal-weight buy-and-hold simulation.</p>
        <label htmlFor="backtest-start" className="mt-5 block text-[10px] font-semibold text-[#697679]">START DATE</label>
        <input id="backtest-start" type="date" value={startDate} max={endDate} onChange={(event) => setStartDate(event.target.value)} className="mt-2 h-10 w-full rounded-lg border border-line px-3 text-xs" />
        <label htmlFor="backtest-end" className="mt-4 block text-[10px] font-semibold text-[#697679]">END DATE</label>
        <input id="backtest-end" type="date" value={endDate} min={startDate} max={new Date().toISOString().slice(0, 10)} onChange={(event) => setEndDate(event.target.value)} className="mt-2 h-10 w-full rounded-lg border border-line px-3 text-xs" />
        <label htmlFor="backtest-benchmark" className="mt-4 block text-[10px] font-semibold text-[#697679]">BENCHMARK</label>
        <select id="backtest-benchmark" value={benchmark} onChange={(event) => setBenchmark(event.target.value as "SPY" | "QQQ" | "DIA")} className="mt-2 h-10 w-full rounded-lg border border-line bg-white px-3 text-xs">
          <option value="SPY">S&amp;P 500 · SPY</option><option value="QQQ">Nasdaq-100 · QQQ</option><option value="DIA">Dow Jones · DIA</option>
        </select>
        <label htmlFor="backtest-profile" className="mt-4 block text-[10px] font-semibold text-[#697679]">PORTFOLIO PROFILE</label>
        <select id="backtest-profile" value={profile} onChange={(event) => setProfile(event.target.value as typeof profile)} className="mt-2 h-10 w-full rounded-lg border border-line bg-white px-3 text-xs">
          <option value="conservative">Conservative</option><option value="moderate">Moderate</option><option value="aggressive">Aggressive</option>
        </select>
        <label htmlFor="backtest-symbols" className="mt-4 block text-[10px] font-semibold text-[#697679]">CUSTOM TICKERS <span className="font-normal text-muted">(optional)</span></label>
        <input id="backtest-symbols" value={symbols} onChange={(event) => setSymbols(event.target.value)} placeholder="AAPL, MSFT, COST" className="mt-2 h-10 w-full rounded-lg border border-line px-3 text-xs outline-none focus:border-accent" />
        <p className="mt-1.5 text-[9px] text-muted">Enter up to 30 comma-separated symbols. Custom portfolios use equal weights.</p>
        <button onClick={run} disabled={loading} className="mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#174e42] text-[11px] font-semibold text-white hover:bg-[#0e3c31] disabled:opacity-60">
          {loading ? <LoaderCircle size={14} className="animate-spin" /> : <Play size={13} />} Run backtest
        </button>
        {error && <div role="alert" className="mt-3 flex gap-2 rounded-lg bg-red-50 p-3 text-[10px] leading-5 text-red-700"><AlertTriangle size={13} className="mt-0.5 shrink-0" />{error}</div>}
      </section>

      <section className="min-w-0 rounded-xl border border-line bg-white p-5">
        {!result ? (
          <div className="grid min-h-[310px] place-items-center text-center">
            <div className="max-w-[360px]">
              <span className="mx-auto grid h-10 w-10 place-items-center rounded-xl bg-[#eaf4ef] text-accent"><Activity size={18} /></span>
              <h2 className="mt-4 text-sm font-semibold">Historical performance, not hindsight</h2>
              <p className="mt-2 text-[11px] leading-5 text-muted">Connect the FastAPI service to download historical market prices and calculate performance against an index.</p>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="text-sm font-semibold">Strategy vs. {result.benchmark}</h2><p className="mt-1 text-[10px] text-muted">{result.start_date} — {result.end_date} · {result.holdings.join(", ")}</p></div>
              <div className="rounded-lg bg-[#f1f7f3] px-3 py-2 text-right"><span className="block text-[9px] text-muted">Portfolio return</span><b className="mt-1 block text-sm text-accent">{percentage(result.metrics.total_return)}</b></div>
            </div>
            <div className="mt-5 h-[290px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={result.equity_curve} margin={{ top: 8, right: 12, left: 3, bottom: 4 }}>
                  <defs><linearGradient id="backtestPortfolio" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#278469" stopOpacity={0.14} /><stop offset="100%" stopColor="#278469" stopOpacity={0} /></linearGradient></defs>
                  <CartesianGrid vertical={false} strokeDasharray="2 4" />
                  <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={50} tick={{ fontSize: 9, fill: "#98a4a4" }} />
                  <YAxis tickLine={false} axisLine={false} width={55} tickFormatter={(value: number) => `$${Math.round(value).toLocaleString()}`} tick={{ fontSize: 9, fill: "#98a4a4" }} />
                  <Tooltip formatter={(value) => [`$${Number(value).toLocaleString()}`, ""]} contentStyle={{ border: "1px solid #e8eeeb", borderRadius: 8, fontSize: 10 }} />
                  <Area type="monotone" dataKey="benchmark" name={result.benchmark} stroke="#bdc9c4" strokeWidth={1.5} strokeDasharray="4 4" fill="transparent" />
                  <Area type="monotone" dataKey="portfolio" name="Portfolio" stroke="#18836a" strokeWidth={2} fill="url(#backtestPortfolio)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {[
                ["CAGR", percentage(result.metrics.cagr), percentage(result.benchmark_metrics.cagr)],
                ["Total return", percentage(result.metrics.total_return), percentage(result.benchmark_metrics.total_return)],
                ["Maximum drawdown", percentage(result.metrics.maximum_drawdown), percentage(result.benchmark_metrics.maximum_drawdown)],
                ["Annualized volatility", percentage(result.metrics.annualized_volatility), percentage(result.benchmark_metrics.annualized_volatility)],
                ["Sharpe ratio", result.metrics.sharpe_ratio.toFixed(2), result.benchmark_metrics.sharpe_ratio.toFixed(2)],
                ["Benchmark", result.benchmark, ""],
              ].map(([label, portfolio, index]) => <div key={label} className="rounded-lg bg-[#f7f9f8] p-3"><span className="block text-[9px] text-muted">{label}</span><b className="mt-1.5 block text-xs">{portfolio}</b>{index && <span className="mt-1 block text-[9px] text-muted">{result.benchmark}: {index}</span>}</div>)}
            </div>
            <h3 className="mt-5 text-[11px] font-semibold">Annual returns</h3>
            <div className="mt-2 flex flex-wrap gap-2">{result.metrics.annual_returns.map((item) => <span key={item.year} className="rounded-md bg-[#f2f6f4] px-2.5 py-1.5 text-[9px] text-[#62716e]">{item.year} · {percentage(item.return)}</span>)}</div>
            <div className="mt-5 flex items-start gap-2 rounded-lg border border-[#f1e8d8] bg-[#fffaf0] p-3 text-[9px] leading-5 text-[#8a7448]"><ShieldAlert size={13} className="mt-0.5 shrink-0" /> {result.methodology} Past performance is not a forecast. Sharpe ratio uses an assumed 4.5% annual risk-free rate.</div>
          </>
        )}
      </section>
    </div>
  );
}
