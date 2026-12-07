import RouteShell from "@/components/route-shell";
import { WatchlistsPage as Watchlists } from "@/components/research-pages";

export default function WatchlistsRoute() {
  return <RouteShell title="Watchlists" description="Follow and organize supported stocks in your saved research lists."><Watchlists /></RouteShell>;
}
