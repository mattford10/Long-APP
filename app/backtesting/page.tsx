import BacktestTool from "@/components/backtest-tool";
import RouteShell from "@/components/route-shell";

export default function BacktestingPage() {
  return (
    <RouteShell title="Backtesting" description="Test date ranges, stock baskets, risk profiles, and benchmarks using historical adjusted prices.">
      <BacktestTool />
    </RouteShell>
  );
}
