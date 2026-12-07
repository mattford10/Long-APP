import RouteShell from "@/components/route-shell";
import { NewsPage as News } from "@/components/research-pages";

export default function NewsRoute() {
  return <RouteShell title="Market news" description="Provider-sourced headlines with clear demo-data boundaries."><News /></RouteShell>;
}
