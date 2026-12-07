import RouteShell from "@/components/route-shell";
import StockScreener from "@/components/stock-screener";

export default function ScreenerPage() {
  return (
    <RouteShell title="Stock rankings" description="Screen 300 US large-cap companies using a transparent, multi-factor score.">
      <StockScreener />
    </RouteShell>
  );
}
