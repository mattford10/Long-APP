import { NextRequest, NextResponse } from "next/server";

type YahooChart = {
  chart?: {
    error?: { code?: string; description?: string };
    result?: Array<{
      meta?: {
        currency?: string;
        longName?: string;
        shortName?: string;
        regularMarketPrice?: number;
        regularMarketTime?: number;
        chartPreviousClose?: number;
      };
      timestamp?: number[];
      indicators?: { quote?: Array<{ close?: Array<number | null> }> };
    }>;
  };
};

const cacheSeconds = 600;

async function loadQuote(symbol: string, range: "1mo" | "1y") {
  const url = new URL(`https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}`);
  url.searchParams.set("range", range);
  url.searchParams.set("interval", "1d");
  url.searchParams.set("events", "div,splits");

  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "Mozilla/5.0 (compatible; NorthstarResearch/1.0)",
    },
    next: { revalidate: cacheSeconds },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Quote provider returned ${response.status}`);

  const payload = await response.json() as YahooChart;
  const result = payload.chart?.result?.[0];
  if (!result?.meta || payload.chart?.error) throw new Error("Quote provider returned no data");

  const timestamps = result.timestamp ?? [];
  const closes = result.indicators?.quote?.[0]?.close ?? [];
  const history = timestamps.flatMap((timestamp, index) => {
    const close = closes[index];
    if (typeof close !== "number" || !Number.isFinite(close)) return [];
    return [{ date: new Date(timestamp * 1000).toISOString().slice(0, 10), close }];
  });
  const price = result.meta.regularMarketPrice ?? history.at(-1)?.close;
  if (typeof price !== "number" || !Number.isFinite(price)) throw new Error("Quote provider returned no valid price");
  const previousClose = result.meta.chartPreviousClose;
  const latestClose = history.at(-1)?.close ?? price;
  const dailyChange = typeof previousClose === "number" && previousClose !== 0
    ? (price / previousClose - 1) * 100
    : history.length > 1 && history.at(-2)?.close
      ? (latestClose / (history.at(-2)!.close) - 1) * 100
      : null;

  return {
    symbol,
    name: result.meta.longName ?? result.meta.shortName ?? symbol,
    currency: result.meta.currency ?? "USD",
    price,
    previous_close: previousClose ?? null,
    daily_change: dailyChange === null ? null : Number(dailyChange.toFixed(2)),
    as_of: result.meta.regularMarketTime
      ? new Date(result.meta.regularMarketTime * 1000).toISOString()
      : history.at(-1)?.date ?? null,
    history,
    data_source: "Yahoo Finance chart snapshot",
  };
}

export async function GET(request: NextRequest) {
  const requestedSymbols = request.nextUrl.searchParams.get("symbols")?.split(",") ?? [];
  const symbols = [...new Set(requestedSymbols.map((symbol) => symbol.trim().toUpperCase()).filter(Boolean))];
  const rangeParameter = request.nextUrl.searchParams.get("range") ?? "1mo";
  const range = rangeParameter === "1y" ? "1y" : "1mo";
  const maxSymbols = range === "1y" ? 5 : 30;

  if (symbols.length === 0 || symbols.length > maxSymbols || symbols.some((symbol) => !/^\^?[A-Z][A-Z0-9.^=-]{0,14}$/.test(symbol))) {
    return NextResponse.json(
      { error: `Provide 1 to ${maxSymbols} valid ticker symbols.` },
      { status: 400 },
    );
  }

  const quotes: Array<Awaited<ReturnType<typeof loadQuote>>> = [];
  const failures: string[] = [];
  for (let index = 0; index < symbols.length; index += 5) {
    const batch = symbols.slice(index, index + 5);
    const results = await Promise.allSettled(batch.map((symbol) => loadQuote(symbol, range)));
    results.forEach((result, batchIndex) => {
      if (result.status === "fulfilled") quotes.push(result.value);
      else {
        console.error(`Yahoo Finance quote failed for ${batch[batchIndex]}`, result.reason);
        failures.push(batch[batchIndex]);
      }
    });
  }

  if (quotes.length === 0) {
    return NextResponse.json(
      { error: "Yahoo Finance did not return quotes. Please retry later.", failed_symbols: failures },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { quotes, failed_symbols: failures, data_source: "Yahoo Finance chart snapshot" },
    {
      headers: {
        "Cache-Control": `public, s-maxage=${cacheSeconds}, stale-while-revalidate=300`,
      },
    },
  );
}
