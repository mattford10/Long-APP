import PortfolioBuilder from "@/components/portfolio-builder";
import RouteShell from "@/components/route-shell";

export default function PortfolioPage() {
  return (
    <RouteShell title="Portfolio lab" description="Explore risk-profile allocations built from ranked stocks and transparent constraints.">
      <PortfolioBuilder />
    </RouteShell>
  );
}
