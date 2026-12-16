import React, { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { extractErrorMessage, publicApi } from "../../api/client";
import { PublicLayout } from "../../components/PublicLayout";
import { PageHero } from "../../components/PageHero";
import { useAuth } from "../../context/AuthContext";

export const ContactPage: React.FC = () => {
  const { token, user } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [organization, setOrganization] = useState("");
  const [missionScope, setMissionScope] = useState("Command & Control Evaluation");
  const [message, setMessage] = useState("");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<{
    reference_id: string;
    message: string;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const portalTarget = token
    ? user?.role === "commander"
      ? "/dashboard"
      : "/field"
    : "/login";

  const nameError =
    touched.fullName && fullName.trim().length < 2
      ? "Enter your full name (at least 2 characters)."
      : null;
  const emailError =
    touched.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      ? "Enter a valid work or command email address."
      : null;
  const msgError =
    touched.message && message.trim().length < 10
      ? "Provide at least 10 characters describing your operational requirements."
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ fullName: true, email: true, message: true });
    setFormError(null);
    setSubmittedResult(null);

    if (
      fullName.trim().length < 2 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      message.trim().length < 10
    ) {
      setFormError("Please resolve the highlighted fields before submitting.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await publicApi.submitContact({
        full_name: fullName.trim(),
        email: email.trim(),
        organization: organization.trim(),
        mission_scope: missionScope,
        message: message.trim(),
      });
      setSubmittedResult({
        reference_id: res.reference_id,
        message: res.message,
      });
      setFullName("");
      setEmail("");
      setOrganization("");
      setMessage("");
      setTouched({});
    } catch (err) {
      setFormError(
        extractErrorMessage(
          err,
          "Unable to deliver evaluation request to the backend server."
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <PageHero
        index="08"
        eyebrow="CONTACT & EVALUATION"
        title="Request a Command Demo"
        subtitle="Public visitors cannot access internal operational data. Submit an evaluation request below or sign in via the secure Command Portal if you hold authorized credentials."
      />

      <section className="border-b border-[#C8C8C0] bg-[#EAEAE4] text-[#101311]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-6">
              <h2 className="font-display text-3xl font-bold">
                Deployment Briefings
              </h2>
              <p className="text-sm leading-relaxed text-[#3D433C]">
                Request a guided walkthrough of SAINIK OS's India-wide geospatial theater,
                GeoTwin 3D integration, offline-first technician reporting, and Commander RBAC.
              </p>
              <div className="space-y-2 border-t border-[#C8C8C0] pt-6 text-xs text-[#2A2F2A]">
                <p className="font-mono-tech uppercase tracking-wider text-[#4D5742]">
                  Submission Policy
                </p>
                <p>Requests are persisted directly to the Command Operations database.</p>
                <p>
                  Authorized Operators:{" "}
                  <Link to={portalTarget} className="font-semibold underline underline-offset-4">
                    Open Command Portal
                  </Link>
                </p>
              </div>
            </div>

            <div className="lg:col-span-7">
              <form
                onSubmit={handleSubmit}
                noValidate
                aria-labelledby="demo-form-title"
                className="border border-[#B8B8AF] bg-[#F4F4EF] p-6 sm:p-8"
              >
                <h3 id="demo-form-title" className="font-display mb-6 text-xl font-semibold">
                  Operational Evaluation Form
                </h3>

                {submittedResult && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mb-6 flex items-start gap-3 border border-[#526B45] bg-[#526B45]/10 p-4 text-sm text-[#101311]"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#526B45]" />
                    <div>
                      <p className="font-semibold">
                        Request Persisted — Reference {submittedResult.reference_id}
                      </p>
                      <p className="mt-1 text-xs text-[#3D433C]">
                        {submittedResult.message}
                      </p>
                    </div>
                  </div>
                )}

                {formError && (
                  <div
                    role="alert"
                    className="mb-6 border border-[#C65B50] bg-[#C65B50]/10 p-3 text-xs font-medium text-[#9B2C22]"
                  >
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="req-name"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#2A2F2A]"
                    >
                      Full Name <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="req-name"
                      name="fullName"
                      type="text"
                      required
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      onBlur={() => setTouched((t) => ({ ...t, fullName: true }))}
                      aria-invalid={Boolean(nameError)}
                      aria-describedby={nameError ? "req-name-err" : undefined}
                      className="min-h-[44px] w-full border border-[#B8B8AF] bg-white px-3 py-2 text-sm text-[#101311] focus:border-[#4D5742] focus:outline-none"
                    />
                    {nameError && (
                      <p id="req-name-err" className="mt-1 text-xs text-[#9B2C22]">
                        {nameError}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="req-email"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#2A2F2A]"
                    >
                      Work / Command Email <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="req-email"
                      name="email"
                      type="email"
                      required
                      autoComplete="email"
                      spellCheck={false}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                      aria-invalid={Boolean(emailError)}
                      aria-describedby={emailError ? "req-email-err" : undefined}
                      className="min-h-[44px] w-full border border-[#B8B8AF] bg-white px-3 py-2 text-sm text-[#101311] focus:border-[#4D5742] focus:outline-none"
                    />
                    {emailError && (
                      <p id="req-email-err" className="mt-1 text-xs text-[#9B2C22]">
                        {emailError}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="req-org"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#2A2F2A]"
                    >
                      Unit / Organization
                    </label>
                    <input
                      id="req-org"
                      name="organization"
                      type="text"
                      autoComplete="organization"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      className="min-h-[44px] w-full border border-[#B8B8AF] bg-white px-3 py-2 text-sm text-[#101311] focus:border-[#4D5742] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="req-scope"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#2A2F2A]"
                    >
                      Primary Interest
                    </label>
                    <select
                      id="req-scope"
                      name="missionScope"
                      value={missionScope}
                      onChange={(e) => setMissionScope(e.target.value)}
                      className="min-h-[44px] w-full border border-[#B8B8AF] bg-white px-3 py-2 text-sm text-[#101311] focus:border-[#4D5742] focus:outline-none"
                    >
                      <option>Command &amp; Control Evaluation</option>
                      <option>India Geospatial &amp; GeoTwin 3D</option>
                      <option>Offline-First Field Operations</option>
                      <option>Security, RBAC &amp; Audit Deployment</option>
                    </select>
                  </div>
                </div>

                <div className="mt-5">
                  <label
                    htmlFor="req-message"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#2A2F2A]"
                  >
                    Operational Requirements <span aria-hidden="true">*</span>
                  </label>
                  <textarea
                    id="req-message"
                    name="message"
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    onBlur={() => setTouched((t) => ({ ...t, message: true }))}
                    aria-invalid={Boolean(msgError)}
                    aria-describedby={msgError ? "req-msg-err" : undefined}
                    className="w-full border border-[#B8B8AF] bg-white px-3 py-2 text-sm text-[#101311] focus:border-[#4D5742] focus:outline-none"
                  />
                  {msgError && (
                    <p id="req-msg-err" className="mt-1 text-xs text-[#9B2C22]">
                      {msgError}
                    </p>
                  )}
                </div>

                <div className="mt-6">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[44px] items-center gap-2 bg-[#101311] px-6 py-3 font-mono-tech text-xs font-semibold uppercase tracking-wider text-[#EAEAE4] transition hover:bg-[#3F4A32] disabled:opacity-60"
                  >
                    {submitting ? "Submitting..." : "Submit Evaluation Request"}{" "}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
};
