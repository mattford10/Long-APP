import AuthForm from "@/components/auth-form";
import RouteShell from "@/components/route-shell";

export default function RegisterPage() {
  return <RouteShell title="Create an account" description="Create a personal research workspace for your saved watchlists and portfolios."><AuthForm mode="register" /></RouteShell>;
}
