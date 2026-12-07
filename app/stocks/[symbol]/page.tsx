import RouteShell from "@/components/route-shell";
import StockDetail from "@/components/stock-detail";

export default async function StockPage({ params }: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await params;
  return (
    <RouteShell title={`${symbol.toUpperCase()} research`} description="Price history, available fundamentals, factor scores, and data-quality notes.">
      <StockDetail symbol={symbol.toUpperCase()} />
    </RouteShell>
  );
}
