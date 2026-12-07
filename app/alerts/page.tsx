import RouteShell from "@/components/route-shell";
import { AlertsPage as Alerts } from "@/components/research-pages";

export default function AlertsRoute() {
  return <RouteShell title="Alerts" description="Save price and ranking thresholds for your research workspace."><Alerts /></RouteShell>;
}
