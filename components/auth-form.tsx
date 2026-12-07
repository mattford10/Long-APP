"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { LoaderCircle, LockKeyhole, Mail, UserRound } from "lucide-react";
import { useAuth } from "@/components/auth-provider";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const { setAccessToken } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const base = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
      if (!base) throw new Error("Account service is not configured. Set NEXT_PUBLIC_API_BASE_URL and start the API.");
      const response = await fetch(`${base}/auth/${mode === "login" ? "token" : "register"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "login" ? { email, password } : { email, password, display_name: name }),
      });
      const body = await response.json() as { access_token?: string; detail?: string };
      if (!response.ok) throw new Error(body.detail ?? `Account service returned ${response.status}`);
      if (mode === "register") {
        setNotice("Account created. You can now sign in.");
      } else if (body.access_token) {
        setAccessToken(body.access_token);
        router.push("/");
      } else {
        throw new Error("Account service returned no access token.");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The account request failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto mt-8 w-full max-w-[410px] rounded-xl border border-line bg-white p-6 shadow-[0_8px_30px_#1c3e3208]">
      <div className="mx-auto grid h-10 w-10 place-items-center rounded-xl bg-[#eaf4ef] text-accent"><LockKeyhole size={17} /></div>
      <h2 className="mt-4 text-center text-base font-semibold">{mode === "login" ? "Welcome back" : "Create your account"}</h2>
      <p className="mt-1 text-center text-[10px] text-muted">{mode === "login" ? "Sign in to your Northstar workspace" : "Your research workspace, saved securely"}</p>
      <form className="mt-5 grid gap-3" onSubmit={submit}>
        {mode === "register" && <label className="grid gap-1.5 text-[10px] font-semibold text-[#667477]">Name<span className="flex h-10 items-center gap-2 rounded-lg border border-line px-3 text-muted"><UserRound size={13} /><input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required className="w-full text-xs text-ink outline-none" autoComplete="name" /></span></label>}
        <label className="grid gap-1.5 text-[10px] font-semibold text-[#667477]">Email<span className="flex h-10 items-center gap-2 rounded-lg border border-line px-3 text-muted"><Mail size={13} /><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required className="w-full text-xs text-ink outline-none" autoComplete="email" /></span></label>
        <label className="grid gap-1.5 text-[10px] font-semibold text-[#667477]">Password<span className="flex h-10 items-center gap-2 rounded-lg border border-line px-3 text-muted"><LockKeyhole size={13} /><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={mode === "register" ? 12 : 1} maxLength={128} required className="w-full text-xs text-ink outline-none" autoComplete={mode === "login" ? "current-password" : "new-password"} /></span>{mode === "register" && <span className="font-normal text-muted">Use at least 12 characters.</span>}</label>
        <button disabled={loading} className="mt-1 flex h-10 items-center justify-center gap-2 rounded-lg bg-[#174e42] text-[11px] font-semibold text-white hover:bg-[#0e3c31] disabled:opacity-60">{loading && <LoaderCircle size={13} className="animate-spin" />}{mode === "login" ? "Sign in" : "Create account"}</button>
      </form>
      {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-[10px] leading-5 text-red-700">{error}</p>}
      {notice && <p role="status" className="mt-3 rounded-lg bg-[#eff7f2] p-3 text-[10px] text-accent">{notice}</p>}
      <p className="mt-5 text-center text-[10px] text-muted">{mode === "login" ? "New to Northstar?" : "Already have an account?"} <Link href={mode === "login" ? "/register" : "/login"} className="font-semibold text-accent hover:underline">{mode === "login" ? "Create an account" : "Sign in"}</Link></p>
    </div>
  );
}
