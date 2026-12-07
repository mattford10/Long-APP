"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bookmark, LoaderCircle, ShieldAlert, Sparkles } from "lucide-react";
import { useAuth } from "@/components/auth-provider";

type RiskProfile = "conservative" | "moderate" | "aggressive";
type Result = {
  risk_profile: RiskProfile;
  holdings: Array<{ symbol: string; name: string; sector: string; weight: number; score: number; value: number }>;
  sector_allocation: Array<{ sector: string; weight: number }>;
  risk_score: number | null;
  expected_return: number | null;
  historical_return_proxy: number | null;
  return_note: string;
  estimated_factors: string[];
  estimated_fields?: string[];
};
type SavedPortfolio = { id: number; name: string; risk_profile: RiskProfile; holdings: Record<string, number> };

const demoHoldings: Record<RiskProfile, Array<[string, string, string, number]>> = {
  conservative: [
    ["BRK.B", "Berkshire Hathaway", "Financials", 14],
    ["COST", "Costco Wholesale", "Consumer Staples", 13],
    ["JNJ", "Johnson & Johnson", "Healthcare", 12],
    ["PG", "Procter & Gamble", "Consumer Staples", 11],
    ["KO", "Coca-Cola", "Consumer Staples", 10],
    ["JPM", "JPMorgan Chase", "Financials", 10],
    ["MSFT", "Microsoft", "Technology", 10],
    ["XOM", "Exxon Mobil", "Energy", 10],
    ["ABBV", "AbbVie", "Healthcare", 10],
  ],
  moderate: [
    ["MSFT", "Microsoft", "Technology", 14],
    ["NVDA", "NVIDIA", "Technology", 13],
    ["GOOGL", "Alphabet", "Communication Services", 12],
    ["JPM", "JPMorgan Chase", "Financials", 11],
    ["LLY", "Eli Lilly", "Healthcare", 10],
    ["COST", "Costco Wholesale", "Consumer Staples", 10],
    ["AMZN", "Amazon", "Consumer Discretionary", 10],
    ["V", "Visa", "Financials", 10],
    ["XOM", "Exxon Mobil", "Energy", 10],
  ],
  aggressive: [
    ["NVDA", "NVIDIA", "Technology", 15],
    ["AMD", "Advanced Micro Devices", "Technology", 14],
    ["PLTR", "Palantir", "Technology", 13],
    ["META", "Meta Platforms", "Communication Services", 13],
    ["AMZN", "Amazon", "Consumer Discretionary", 12],
    ["AVGO", "Broadcom", "Technology", 12],
    ["TSLA", "Tesla", "Consumer Discretionary", 11],
    ["GOOGL", "Alphabet", "Communication Services", 10],
  ],
};

function demoResult(profile: RiskProfile, capital: number): Result {
  const rows = demoHoldings[profile];
  const holdings = rows.map(([symbol, name, sector, weight], index) => ({
    symbol,
    name,
    sector,
    weight,
    score: Math.max(61, 93 - index * 4),
    value: Math.round(capital * weight / 100 * 100) / 100,
  }));
  const sectors = new Map<string, number>();
  holdings.forEach((holding) => sectors.set(holding.sector, (sectors.get(holding.sector) ?? 0) + holding.weight));
  return {
    risk_profile: profile,
    holdings,
    sector_allocation: [...sectors].map(([sector, weight]) => ({ sector, weight })),
    risk_score: profile === "conservative" ? 28 : profile === "aggressive" ? 76 : 52,
    expected_return: null,
    historical_return_proxy: null,
    return_note: "Illustrative allocation only. Configure the API for data-backed portfolio generation.",
    estimated_factors: [],
  };
}

export default function PortfolioBuilder() {
  const [profile, setProfile] = useState<RiskProfile>("moderate");
  const [capital, setCapital] = useState(10000);
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const { accessToken } = useAuth();
  const [savedPortfolios, setSavedPortfolios] = useState<SavedPortfolio[]>([]);

  useEffect(() => {
    const base = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
    if (!base || !accessToken) return;
    const controller = new AbortController();
    void fetch(`${base}/portfolios`, { headers: { Authorization: `Bearer ${accessToken}` }, signal: controller.signal })
      .then(async (response) => {
        const body = await response.json() as SavedPortfolio[] & { detail?: string };
        if (!response.ok) throw new Error(body.detail ?? `Portfolio API returned ${response.status}`);
        setSavedPortfolios(body);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Could not load saved portfolios.");
      });
    return () => controller.abort();
  }, [accessToken]);

  const generate = async () => {
    setError("");
    setLoading(true);
    try {
      const base = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
      if (!base) {
        setResult(demoResult(profile, capital));
        return;
      }
      const response = await fetch(`${base}/portfolios/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ risk_profile: profile, initial_capital: capital }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { detail?: string };
        throw new Error(body.detail ?? `Portfolio API returned ${response.status}`);
      }
      setResult(await response.json() as Result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not generate a portfolio.");
    } finally {
      setLoading(false);
    }
  };

  const save = async () => {
    if (!result) return;
    setSaveMessage("");
    try {
      const base = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
      if (!base || !accessToken) throw new Error("Sign in and connect the API to save portfolios.");
      const response = await fetch(`${base}/portfolios`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          name: `${result.risk_profile[0].toUpperCase()}${result.risk_profile.slice(1)} portfolio`,
          risk_profile: result.risk_profile,
          holdings: Object.fromEntries(result.holdings.map((holding) => [holding.symbol, holding.weight])),
        }),
      });
      const body = await response.json() as SavedPortfolio & { detail?: string };
      if (!response.ok) throw new Error(body.detail ?? `Portfolio API returned ${response.status}`);
      setSavedPortfolios((current) => [body, ...current]);
      setSaveMessage("Portfolio saved to your account.");
    } catch (reason) {
      setSaveMessage(reason instanceof Error ? reason.message : "Could not save this portfolio.");
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <section className="h-fit rounded-xl border border-line bg-white p-5">
        <h2 className="text-sm font-semibold">Build a portfolio</h2>
        <p className="mt-1 text-[11px] leading-5 text-muted">Choose a risk profile and see a diversified allocation. This is a research tool, not an investment recommendation.</p>
        <label className="mt-5 block text-[10px] font-semibold text-[#697679]">RISK PROFILE</label>
        <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-[#f4f7f6] p-1">
          {(["conservative", "moderate", "aggressive"] as const).map((value) => (
            <button key={value} onClick={() => setProfile(value)} className={`rounded-md px-1 py-2 text-[9px] font-semibold capitalize ${profile === value ? "bg-white text-accent shadow-sm" : "text-muted"}`}>{value}</button>
          ))}
        </div>
        <label htmlFor="capital" className="mt-5 block text-[10px] font-semibold text-[#697679]">INITIAL CAPITAL (USD)</label>
        <input id="capital" type="number" min={100} max={100000000} step={100} value={capital} onChange={(event) => setCapital(Number(event.target.value))} className="mt-2 h-10 w-full rounded-lg border border-line px-3 text-xs outline-none focus:border-accent" />
        <div className="mt-4 rounded-lg bg-[#f5f8f6] p-3 text-[10px] leading-5 text-[#6c8079]">
          <b className="text-[#48685d]">Profile guardrails</b><br />
          {profile === "conservative" ? "Lower concentration · stability-oriented sectors · lower volatility target" : profile === "aggressive" ? "Growth-oriented sectors · higher concentration · greater volatility accepted" : "Balanced sectors · diversified growth and value exposure"}
        </div>
        <button onClick={generate} disabled={loading || capital <= 0} className="mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#174e42] text-[11px] font-semibold text-white hover:bg-[#0e3c31] disabled:opacity-60">
          {loading ? <LoaderCircle size={14} className="animate-spin" /> : <Sparkles size={14} />}
          Generate allocation <ArrowRight size={13} />
        </button>
        {error && <div role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-[10px] leading-5 text-red-700">{error}</div>}
      </section>

      <section className="rounded-xl border border-line bg-white p-5">
        {!result ? (
          <div className="grid min-h-[310px] place-items-center text-center">
            <div className="max-w-[310px]">
              <span className="mx-auto grid h-10 w-10 place-items-center rounded-xl bg-[#eaf4ef] text-accent"><Sparkles size={19} /></span>
              <h2 className="mt-4 text-sm font-semibold">Your allocation, clearly explained</h2>
              <p className="mt-2 text-[11px] leading-5 text-muted">Generate an illustrative portfolio now, or connect the API to use refreshed company rankings and price histories.</p>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="text-sm font-semibold capitalize">{result.risk_profile} portfolio</h2><p className="mt-1 text-[10px] text-muted">{result.holdings.length} holdings · target capital ${capital.toLocaleString()}</p></div>
              <div className="flex items-center gap-2">
                <div className="rounded-lg bg-[#f4f7f6] px-3 py-2 text-right"><span className="block text-[9px] text-muted">Risk score</span><b className="mt-1 block text-sm">{result.risk_score ?? "—"}<span className="text-[9px] font-normal text-muted">{result.risk_score === null ? "" : " / 100"}</span></b></div>
                {accessToken ? <button onClick={save} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-2.5 text-[9px] font-semibold text-[#566467]"><Bookmark size={12} /> Save portfolio</button> : <Link href="/login" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-2.5 text-[9px] font-semibold text-[#566467]"><Bookmark size={12} /> Sign in to save</Link>}
              </div>
            </div>
            {saveMessage && <p role="status" className="mt-3 text-[10px] text-[#62716e]">{saveMessage}</p>}
            {result.expected_return !== null && <div className="mt-4 rounded-lg bg-[#f1f7f3] p-3 text-[10px] text-[#35604f]">Historical return proxy: <b>{(result.historical_return_proxy ?? result.expected_return * 100).toFixed(1)}%</b>. {result.return_note}</div>}
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[510px] text-left text-[10px]">
                <thead className="border-y border-[#eef1ef] bg-[#fbfcfc] text-[8px] tracking-wide text-[#9ba5a6]"><tr><th className="px-3 py-3">COMPANY</th><th className="px-3 py-3">SECTOR</th><th className="px-3 py-3">RANK</th><th className="px-3 py-3">WEIGHT</th><th className="px-3 py-3 text-right">VALUE</th></tr></thead>
                <tbody>{result.holdings.map((holding) => <tr key={holding.symbol} className="border-b border-[#f1f3f2] last:border-0"><td className="px-3 py-3"><b>{holding.symbol}</b><span className="ml-2 text-muted">{holding.name}</span></td><td className="px-3 py-3 text-[#667477]">{holding.sector}</td><td className="px-3 py-3"><span className="rounded bg-[#eaf4ef] px-2 py-1 font-semibold text-accent">{holding.score}</span></td><td className="px-3 py-3">{holding.weight.toFixed(1)}%</td><td className="px-3 py-3 text-right">${holding.value.toLocaleString()}</td></tr>)}</tbody>
              </table>
            </div>
            <h3 className="mt-6 text-[11px] font-semibold">Sector diversification</h3>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {result.sector_allocation.map((sector) => <div key={sector.sector} className="rounded-lg bg-[#f7f9f8] p-3"><div className="flex justify-between gap-3 text-[10px]"><span className="text-[#657376]">{sector.sector}</span><b>{sector.weight.toFixed(1)}%</b></div><div className="mt-2 h-1.5 rounded-full bg-[#e5ebe8]"><div className="h-full rounded-full bg-[#39836b]" style={{ width: `${Math.min(sector.weight, 100)}%` }} /></div></div>)}
            </div>
            <div className="mt-5 flex items-start gap-2 rounded-lg border border-[#f1e8d8] bg-[#fffaf0] p-3 text-[9px] leading-5 text-[#8a7448]"><ShieldAlert size={13} className="mt-0.5 shrink-0" /> {result.return_note} This output is not a forecast or personalized investment advice. {result.estimated_factors.length > 0 && `Estimated/missing factors: ${result.estimated_factors.join(", ")}.`} {result.estimated_fields && result.estimated_fields.length > 0 && `Unavailable risk inputs: ${result.estimated_fields.join(", ")}.`}</div>
          </>
        )}
      </section>
      {accessToken && <section className="rounded-xl border border-line bg-white p-5 lg:col-start-2">
        <h2 className="text-xs font-semibold">Saved portfolios <span className="font-normal text-muted">· {savedPortfolios.length}</span></h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">{savedPortfolios.map((portfolio) => <div key={portfolio.id} className="rounded-lg bg-[#f7f9f8] p-3"><b className="text-[10px]">{portfolio.name}</b><span className="ml-2 text-[9px] capitalize text-muted">{portfolio.risk_profile}</span><p className="mt-1 text-[9px] text-muted">{Object.keys(portfolio.holdings).length} holdings</p></div>)}{savedPortfolios.length === 0 && <p className="text-[9px] text-muted">Saved portfolios will appear here.</p>}</div>
      </section>}
    </div>
  );
}
