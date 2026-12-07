import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";

export default function RouteShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-screen bg-canvas">
      <header className="flex h-[66px] items-center justify-between border-b border-line bg-white px-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5 text-[15px] font-bold tracking-tight text-ink">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#153f36] text-[#e3f7ef]"><Compass size={15} /></span>
          northstar<span className="text-muted">.</span>
        </Link>
        <Link href="/" className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-[11px] font-semibold text-[#566467] hover:bg-[#f8faf9]">
          <ArrowLeft size={13} /> Dashboard
        </Link>
      </header>
      <div className="mx-auto max-w-[1180px] px-4 py-8 sm:px-8">
        <div className="mb-6">
          <div className="mb-2 text-[9px] font-bold uppercase tracking-[1.1px] text-muted">Research workspace</div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
          <p className="mt-2 text-xs text-muted">{description}</p>
        </div>
        {children}
      </div>
    </main>
  );
}
