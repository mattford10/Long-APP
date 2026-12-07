import RouteShell from "@/components/route-shell";
import { CalendarPage as Calendar } from "@/components/research-pages";

export default function CalendarRoute() {
  return <RouteShell title="Economic calendar" description="Events that can affect market conditions and portfolio risk."><Calendar /></RouteShell>;
}
