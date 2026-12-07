import AuthForm from "@/components/auth-form";
import RouteShell from "@/components/route-shell";

export default function LoginPage() {
  return <RouteShell title="Sign in" description="Access your saved research, watchlists, and backtest history."><AuthForm mode="login" /></RouteShell>;
}
