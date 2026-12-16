import React, { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ArrowLeft, KeyRound, Lock, Shield, User as UserIcon } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { authApi, extractErrorMessage, setStoredSession } from "../api/client";

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [showTotp, setShowTotp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [setupOpen, setSetupOpen] = useState(false);
  const [setupStatus, setSetupStatus] = useState<{
    setup_configured: boolean;
    custom_commander_exists: boolean;
  } | null>(null);
  const [setupSecret, setSetupSecret] = useState("");
  const [setupEmail, setSetupEmail] = useState("");
  const [setupUsername, setSetupUsername] = useState("");
  const [setupName, setSetupName] = useState("");
  const [setupPassword, setSetupPassword] = useState("");
  const [setupError, setSetupError] = useState<string | null>(null);
  const [setupBusy, setSetupBusy] = useState(false);

  useEffect(() => {
    authApi.getSetupStatus().then(setSetupStatus).catch(() => {});
  }, []);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSetupError(null);
    setSetupBusy(true);
    try {
      const res = await authApi.setupCommander({
        setup_secret: setupSecret,
        email: setupEmail.trim(),
        username: setupUsername.trim(),
        full_name: setupName.trim(),
        password: setupPassword,
      });
      setStoredSession(res.access_token, res.user);
      window.location.href = "/";
    } catch (err) {
      setSetupError(extractErrorMessage(err, "Commander setup failed"));
    } finally {
      setSetupBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(username.trim(), password, showTotp ? totpCode.trim() : undefined);
      navigate(user.role === "commander" ? "/dashboard" : "/field", { replace: true });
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#080A09] px-4 py-8">
      <div className="mb-4 w-full max-w-md">
        <Link
          to="/showcase"
          className="inline-flex items-center gap-1.5 font-mono-tech text-xs uppercase tracking-wider text-[#A7B09F] transition hover:text-[#E7EBDD]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Public Showcase
        </Link>
      </div>
      <div className="w-full max-w-md border border-[#2B352E] bg-[#111613] p-8 shadow-2xl">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-lg border border-[#79845A]/30 bg-[#79845A]/15 text-[#79845A]">
            <Shield className="h-7 w-7" />
          </div>
          <p className="font-mono-tech mb-1 text-[10px] uppercase tracking-[0.22em] text-[#79845A]">
            SAINIK OS · RESTRICTED PORTAL
          </p>
          <h1 className="font-display text-2xl font-bold tracking-wide text-[#E7EBDD]">
            Commander Secure Login
          </h1>
          <p className="mt-1 text-xs text-[#A7B09F]">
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

        {!setupStatus?.custom_commander_exists && (
          <div className="mt-5 border-t border-[#344238] pt-4">
            <button
              type="button"
              onClick={() => setSetupOpen((v) => !v)}
              className="flex w-full items-center justify-center gap-1.5 text-xs font-medium text-[#79845A] hover:underline"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {setupOpen ? "Hide First-Time Commander Setup" : "First-Time Owner Setup (Create Commander Account)"}
            </button>

            {setupOpen && (
              <form onSubmit={handleSetupSubmit} className="mt-3 space-y-2.5 rounded-lg border border-[#344238] bg-[#101713] p-3 text-xs">
                <p className="text-[11px] text-[#A7B09F]">
                  Protected one-time provisioning: set <span className="font-mono text-[#E7EBDD]">INITIAL_SETUP_SECRET</span> on the backend, then enter your personal Commander credentials. Setup disables permanently after completion.
                </p>
                {setupStatus && !setupStatus.setup_configured && (
                  <div className="rounded border border-[#D5A441]/40 bg-[#D5A441]/10 p-2 text-[11px] text-[#D5A441]">
                    Backend status: <span className="font-mono">INITIAL_SETUP_SECRET</span> is not set in Render yet. Add it in Render Environment Variables before submitting.
                  </div>
                )}
                {setupError && (
                  <div className="rounded border border-[#C65B50]/40 bg-[#C65B50]/10 p-2 text-[#C65B50]">
                    {setupError}
                  </div>
                )}
                <input
                  type="password"
                  required
                  value={setupSecret}
                  onChange={(e) => setSetupSecret(e.target.value)}
                  placeholder="One-time setup secret (INITIAL_SETUP_SECRET)"
                  className="w-full rounded border border-[#344238] bg-[#202C24] px-2.5 py-1.5 text-[#E7EBDD]"
                />
                <input
                  type="email"
                  required
                  minLength={5}
                  value={setupEmail}
                  onChange={(e) => setSetupEmail(e.target.value)}
                  placeholder="Commander email"
                  className="w-full rounded border border-[#344238] bg-[#202C24] px-2.5 py-1.5 text-[#E7EBDD]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={setupUsername}
                    onChange={(e) => setSetupUsername(e.target.value)}
                    placeholder="Username (min 3 chars)"
                    className="w-full rounded border border-[#344238] bg-[#202C24] px-2.5 py-1.5 text-[#E7EBDD]"
                  />
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={setupName}
                    onChange={(e) => setSetupName(e.target.value)}
                    placeholder="Full name (min 2 chars)"
                    className="w-full rounded border border-[#344238] bg-[#202C24] px-2.5 py-1.5 text-[#E7EBDD]"
                  />
                </div>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  placeholder="Password (min 8 chars)"
                  className="w-full rounded border border-[#344238] bg-[#202C24] px-2.5 py-1.5 text-[#E7EBDD]"
                />
                <button
                  type="submit"
                  disabled={setupBusy}
                  className="w-full rounded bg-[#526B45] py-1.5 font-semibold text-[#E7EBDD] disabled:opacity-50"
                >
                  {setupBusy ? "Provisioning..." : "Create First Commander Account"}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
