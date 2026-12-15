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
  const [totpCode, setTotpCode] = useState("");
  const [showTotp, setShowTotp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(username.trim(), password, showTotp ? totpCode.trim() : undefined);
      navigate(user.role === "commander" ? "/" : "/field", { replace: true });
    } catch (err) {
      const msg = extractErrorMessage(err, "Authentication failed");
      if (msg.toLowerCase().includes("totp")) {
        setShowTotp(true);
      }
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#101713] px-4">
      <div className="w-full max-w-md rounded-lg border border-[#344238] bg-[#202C24] p-8 shadow-2xl">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-lg border border-[#79845A]/30 bg-[#79845A]/15 text-[#79845A]">
            <Shield className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-wide text-[#E7EBDD]">
            SAINIK OS
          </h1>
          <p className="mt-1 text-sm text-[#A7B09F]">
            Tactical Asset &amp; Command Management Platform
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-[#C65B50]/40 bg-[#C65B50]/10 px-4 py-3 text-sm text-[#C65B50]"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="username"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A7B09F]"
            >
              Username or Email
            </label>
            <div className="relative">
              <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A7B09F]" />
              <input
                id="username"
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username or email"
                className="w-full rounded-lg border border-[#344238] bg-[#101713] py-2.5 pl-10 pr-3 text-sm text-[#E7EBDD] placeholder-[#A7B09F]/50 focus:border-[#79845A] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A7B09F]"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A7B09F]" />
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded-lg border border-[#344238] bg-[#101713] py-2.5 pl-10 pr-3 text-sm text-[#E7EBDD] placeholder-[#A7B09F]/50 focus:border-[#79845A] focus:outline-none"
              />
            </div>
          </div>

          {showTotp && (
            <div>
              <label
                htmlFor="totpCode"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A7B09F]"
              >
                TOTP MFA Code
              </label>
              <input
                id="totpCode"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="Enter 6-digit authenticator code"
                className="w-full rounded-lg border border-[#344238] bg-[#101713] px-3 py-2.5 font-mono text-sm text-[#E7EBDD] placeholder-[#A7B09F]/50 focus:border-[#79845A] focus:outline-none"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 flex w-full items-center justify-center rounded-lg bg-[#79845A] px-4 py-2.5 text-sm font-semibold text-[#101713] transition hover:bg-[#D6BA82] disabled:opacity-60"
          >
            {submitting ? "Authenticating..." : "Sign In to Command"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[#A7B09F]">
          Authorized personnel only. Contact your unit administrator for access
          credentials.
        </p>
      </div>
    </div>
  );
};
