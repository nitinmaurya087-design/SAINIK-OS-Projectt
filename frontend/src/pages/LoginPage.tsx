import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Lock, Shield, User as UserIcon } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { extractErrorMessage } from "../api/client";

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(username.trim(), password);
      navigate(user.role === "commander" ? "/" : "/field", { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, "Authentication failed"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0B1220] px-4">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#172235] p-8 shadow-2xl">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl border border-[#C8A96B]/30 bg-[#C8A96B]/15 text-[#C8A96B]">
            <Shield className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-wide text-[#F5F2EB]">
            SAINIK OS
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Tactical Asset &amp; Command Management Platform
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 text-sm text-[#EF4444]"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="username"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#94A3B8]"
            >
              Username or Email
            </label>
            <div className="relative">
              <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                id="username"
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username or email"
                className="w-full rounded-lg border border-white/10 bg-[#0B1220] py-2.5 pl-10 pr-3 text-sm text-[#F5F2EB] placeholder-[#94A3B8]/50 focus:border-[#C8A96B] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#94A3B8]"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded-lg border border-white/10 bg-[#0B1220] py-2.5 pl-10 pr-3 text-sm text-[#F5F2EB] placeholder-[#94A3B8]/50 focus:border-[#C8A96B] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 flex w-full items-center justify-center rounded-lg bg-[#C8A96B] px-4 py-2.5 text-sm font-semibold text-[#0B1220] transition hover:bg-[#D6BA82] disabled:opacity-60"
          >
            {submitting ? "Authenticating..." : "Sign In to Command"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[#94A3B8]">
          Authorized personnel only. Contact your unit administrator for access
          credentials.
        </p>
      </div>
    </div>
  );
};
