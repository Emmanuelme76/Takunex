"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { sendPhoneOtp, verifyPhoneOtp } from "@/actions/auth.actions";
import { switchUserRoleAction } from "@/actions/homeowner.actions";
import {
  updateProviderAvatarAction,
  updateProviderProfileAction,
  updateServiceRatesAction,
} from "@/actions/provider-account.actions";
import { MAX_FILE_SIZE, ALLOWED_IMAGE, FILE_ERROR } from "@/lib/supabase/upload";
import { money } from "@/lib/provider/format";
import type { ProviderProfileExtras } from "@/lib/provider/account-queries";
import { StatusToggle } from "./StatusToggle";
import { StarIcon } from "./icons";

type Flash = { type: "ok" | "err"; text: string } | null;

interface Props {
  user: {
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber: string;
    avatarUrl: string | null;
    emailVerified: boolean;
    phoneVerified: boolean;
  };
  provider: {
    aboutMe: string;
    operationalStatus: "ACTIVE" | "BUSY" | "OFFLINE";
    verificationStatus: string;
    rejectionReason: string | null;
    rating: number;
    totalReviews: number;
    virtualBalance: number;
    address: string | null;
    payout: { bankName: string; accountLast4: string } | null;
  };
  extras: ProviderProfileExtras;
}

const card = "rounded-2xl bg-white p-6 shadow-sm";
const input =
  "mt-1.5 w-full rounded-xl border border-tx-gray-light px-3.5 py-2.5 text-sm text-tx-black focus:border-tx-sky focus:outline-none disabled:bg-tx-canvas/70 disabled:text-tx-gray-dark";

function FlashMessage({ flash }: { flash: Flash }) {
  if (!flash) return null;
  return (
    <div
      role={flash.type === "err" ? "alert" : "status"}
      className={`rounded-xl px-4 py-3 text-xs font-medium ${
        flash.type === "ok"
          ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border border-red-200 bg-red-50 text-red-700"
      }`}
    >
      {flash.text}
    </div>
  );
}

function VerificationBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    APPROVED: { label: "Verified Provider", cls: "bg-emerald-100 text-emerald-800" },
    PENDING_VERIFICATION: {
      label: "Verification Pending",
      cls: "bg-amber-100 text-amber-800",
    },
    DECLINED: { label: "Verification Declined", cls: "bg-red-100 text-red-700" },
    UNSUBMITTED: { label: "Not Submitted", cls: "bg-tx-canvas text-tx-gray-dark" },
  };
  const { label, cls } = map[status] ?? map.UNSUBMITTED;
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${cls}`}>
      {label}
    </span>
  );
}

export function ProviderProfileClient({ user, provider, extras }: Props) {
  const router = useRouter();

  // ---- Edición de nombre y "About me" ----
  const [editing, setEditing] = useState(false);
  const [firstName, setFirstName] = useState(user.firstName);
  const [lastName, setLastName] = useState(user.lastName);
  const [aboutMe, setAboutMe] = useState(provider.aboutMe);
  const [flash, setFlash] = useState<Flash>(null);
  const [isSaving, startSaving] = useTransition();

  // ---- Foto ----
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user.avatarUrl);
  const [isUploading, setIsUploading] = useState(false);

  // ---- Cambio de teléfono (OTP) ----
  const [phoneStep, setPhoneStep] = useState<"idle" | "enter" | "code">("idle");
  const [newPhone, setNewPhone] = useState("+52");
  const [otp, setOtp] = useState("");
  const [phoneMsg, setPhoneMsg] = useState<Flash>(null);
  const [isPhoneBusy, startPhoneBusy] = useTransition();

  // ---- Tarifas por servicio (texto, para permitir escribir "12." sin saltos) ----
  const [rates, setRates] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      extras.services.map((s) => [s.id, s.hourlyRate > 0 ? s.hourlyRate.toFixed(2) : ""]),
    ),
  );
  const [ratesMsg, setRatesMsg] = useState<Flash>(null);
  const [isSavingRates, startSavingRates] = useTransition();
  const hasUnpriced = extras.services.some((s) => s.hourlyRate <= 0);

  // ---- Cambio de rol ----
  const [roleError, setRoleError] = useState<string | null>(null);
  const [isSwitching, startSwitching] = useTransition();

  const initials =
    `${user.firstName[0] ?? ""}${user.lastName[0] ?? ""}`.toUpperCase() || "TX";

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFlash(null);
    startSaving(async () => {
      const res = await updateProviderProfileAction({ firstName, lastName, aboutMe });
      if (!res.ok) {
        setFlash({ type: "err", text: res.error });
        return;
      }
      setFlash({ type: "ok", text: res.message ?? "Profile updated." });
      setEditing(false);
      router.refresh();
    });
  };

  const handleCancelEdit = () => {
    setFirstName(user.firstName);
    setLastName(user.lastName);
    setAboutMe(provider.aboutMe);
    setFlash(null);
    setEditing(false);
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // permite volver a elegir el mismo archivo
    if (!file) return;

    if (!ALLOWED_IMAGE.includes(file.type) || file.size > MAX_FILE_SIZE) {
      setFlash({ type: "err", text: FILE_ERROR });
      return;
    }

    setIsUploading(true);
    setFlash(null);
    try {
      const supabase = createClient();
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      if (!authUser) {
        setFlash({ type: "err", text: "Session expired. Please sign in again." });
        return;
      }

      // La carpeta debe ser el ID del usuario (lo exige la RLS del bucket)
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "png";
      const path = `${authUser.id}/${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(path, file, { upsert: true, contentType: file.type });
      if (uploadError) {
        setFlash({ type: "err", text: "Upload failed. Please try again." });
        return;
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from("avatars").getPublicUrl(path);

      const res = await updateProviderAvatarAction(publicUrl);
      if (!res.ok) {
        setFlash({ type: "err", text: res.error });
        return;
      }
      setAvatarUrl(publicUrl);
      setFlash({ type: "ok", text: "Profile photo updated successfully." });
      router.refresh();
    } finally {
      setIsUploading(false);
    }
  };

  const handleSendCode = (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneMsg(null);
    startPhoneBusy(async () => {
      const res = await sendPhoneOtp(newPhone);
      if (!res.success) {
        setPhoneMsg({ type: "err", text: res.error ?? "Could not send SMS." });
        return;
      }
      setPhoneStep("code");
      setPhoneMsg({ type: "ok", text: `We sent a 6-digit code to ${newPhone}.` });
    });
  };

  const handleVerifyCode = (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneMsg(null);
    startPhoneBusy(async () => {
      const res = await verifyPhoneOtp(otp);
      if (!res.success) {
        setPhoneMsg({ type: "err", text: res.error ?? "Invalid verification code." });
        return;
      }
      // Mantiene el JWT (app_metadata) sincronizado con la base de datos
      await createClient().auth.refreshSession();
      setPhoneStep("idle");
      setOtp("");
      setPhoneMsg({ type: "ok", text: "Phone number updated and verified." });
      router.refresh();
    });
  };

  const handleCancelPhone = () => {
    // Si cancela, se conserva el número anterior (el OTP pendiente nunca lo sobrescribe)
    setPhoneStep("idle");
    setOtp("");
    setPhoneMsg(null);
  };

  const handleSaveRates = (e: React.FormEvent) => {
    e.preventDefault();
    setRatesMsg(null);
    const payload = extras.services.map((s) => ({
      serviceId: s.id,
      hourlyRate: Number(rates[s.id]),
    }));
    if (payload.some((p) => !rates[p.serviceId]?.trim() || Number.isNaN(p.hourlyRate))) {
      setRatesMsg({ type: "err", text: "Enter a rate for every service." });
      return;
    }
    startSavingRates(async () => {
      const res = await updateServiceRatesAction(payload);
      if (!res.ok) {
        setRatesMsg({ type: "err", text: res.error });
        return;
      }
      setRatesMsg({ type: "ok", text: res.message ?? "Rates updated." });
      router.refresh();
    });
  };

  const handleSwitchToHomeowner = () => {
    setRoleError(null);
    startSwitching(async () => {
      const res = await switchUserRoleAction("HOMEOWNER");
      if (!res.ok) {
        setRoleError(res.error);
        return;
      }
      await createClient().auth.refreshSession();
      window.location.href = res.redirectTo ?? "/homeowner/dashboard";
    });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-4xl font-bold text-tx-navy">My Profile</h1>
        <p className="mt-1 text-sm text-tx-gray-dark">
          Manage your personal details, availability, public profile and active role.
        </p>
      </div>

      {provider.verificationStatus === "PENDING_VERIFICATION" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
          Your documents are under review. You will be able to accept orders once an
          administrator approves your account.
        </div>
      )}
      {provider.verificationStatus === "DECLINED" && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          Your verification was declined
          {provider.rejectionReason ? `: ${provider.rejectionReason}` : "."}
        </div>
      )}

      {/* Cabecera: avatar, estado operativo, métricas */}
      <section className={`${card} flex flex-col justify-between gap-6 sm:flex-row sm:items-center`}>
        <div className="flex items-center gap-4">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUrl}
              alt={`${user.firstName} ${user.lastName}`}
              className="h-20 w-20 rounded-full border-2 border-tx-sky object-cover"
            />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-tx-navy text-xl font-bold text-white">
              {initials}
            </div>
          )}
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-tx-black">
              {user.firstName} {user.lastName}
            </h2>
            <p className="text-xs text-tx-gray-dark">{user.email}</p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <VerificationBadge status={provider.verificationStatus} />
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  user.phoneVerified
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-tx-canvas text-tx-gray-dark"
                }`}
              >
                {user.phoneVerified ? "Phone Verified" : "Phone Unverified"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-start gap-3 sm:items-end">
          {/* Estado operativo: mismo interruptor del Topbar, con fondo oscuro */}
          <div className="flex items-center gap-3 rounded-full bg-tx-navy px-4 py-2">
            <span className="text-xs font-semibold text-white/80">Status</span>
            <StatusToggle
              key={provider.operationalStatus}
              initial={provider.operationalStatus}
              canGoActive={provider.verificationStatus === "APPROVED"}
            />
          </div>
          <label className="cursor-pointer rounded-full border border-tx-sky px-4 py-2 text-xs font-bold text-tx-navy transition hover:bg-tx-sky/10">
            {isUploading ? "Uploading photo..." : "Change Profile Photo"}
            <input
              type="file"
              accept={ALLOWED_IMAGE.join(",")}
              disabled={isUploading}
              onChange={handleAvatarChange}
              className="hidden"
            />
          </label>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className={card}>
          <p className="text-xs font-semibold uppercase tracking-wide text-tx-gray-muted">
            Rating
          </p>
          <p className="mt-1 flex items-center gap-2 text-2xl font-extrabold text-tx-navy">
            {provider.rating.toFixed(1)}
            <StarIcon className="h-5 w-5 text-tx-star" />
          </p>
          <p className="text-xs text-tx-gray-dark">
            {provider.totalReviews} {provider.totalReviews === 1 ? "review" : "reviews"}
          </p>
        </div>
        <div className={card}>
          <p className="text-xs font-semibold uppercase tracking-wide text-tx-gray-muted">
            Completed Orders
          </p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">
            {extras.completedOrders}
          </p>
        </div>
        <div className={card}>
          <p className="text-xs font-semibold uppercase tracking-wide text-tx-gray-muted">
            Virtual Balance
          </p>
          <p
            className={`mt-1 text-2xl font-extrabold ${
              provider.virtualBalance < 0 ? "text-tx-error" : "text-tx-navy"
            }`}
          >
            {money(provider.virtualBalance)}
          </p>
          <p className="text-xs text-tx-gray-dark">Cash-order commissions are deducted here.</p>
        </div>
      </div>

      {/* Información personal */}
      <form onSubmit={handleSave} className={`${card} space-y-4`}>
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base font-bold text-tx-black">Personal Information</h3>
          {!editing && (
            <button
              type="button"
              onClick={() => {
                setFlash(null);
                setEditing(true);
              }}
              className="cursor-pointer rounded-full border border-tx-navy px-4 py-1.5 text-xs font-bold text-tx-navy transition hover:bg-tx-navy hover:text-white"
            >
              Edit Profile
            </button>
          )}
        </div>

        <FlashMessage flash={flash} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pFirstName" className="block text-xs font-semibold text-tx-ink">
              First Name
            </label>
            <input
              id="pFirstName"
              type="text"
              required
              disabled={!editing}
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className={input}
            />
          </div>
          <div>
            <label htmlFor="pLastName" className="block text-xs font-semibold text-tx-ink">
              Last Name
            </label>
            <input
              id="pLastName"
              type="text"
              required
              disabled={!editing}
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className={input}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pEmail" className="block text-xs font-semibold text-tx-ink">
              Email Address
            </label>
            <input id="pEmail" type="email" disabled value={user.email} className={input} />
          </div>
          <div>
            <label htmlFor="pPhone" className="block text-xs font-semibold text-tx-ink">
              Phone Number
            </label>
            <div className="flex gap-2">
              <input
                id="pPhone"
                type="tel"
                disabled
                value={user.phoneNumber || "Not provided"}
                className={input}
              />
              {phoneStep === "idle" && (
                <button
                  type="button"
                  onClick={() => {
                    setPhoneMsg(null);
                    setPhoneStep("enter");
                  }}
                  className="mt-1.5 shrink-0 cursor-pointer rounded-xl border border-tx-sky px-3 text-xs font-bold text-tx-navy transition hover:bg-tx-sky/10"
                >
                  Change
                </button>
              )}
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="pAbout" className="block text-xs font-semibold text-tx-ink">
            About me
          </label>
          <textarea
            id="pAbout"
            rows={4}
            maxLength={500}
            disabled={!editing}
            value={aboutMe}
            onChange={(e) => setAboutMe(e.target.value)}
            placeholder="Tell clients about your experience and the work you do."
            className={input}
          />
          <p className="mt-1 text-right text-[11px] text-tx-gray-muted">{aboutMe.length}/500</p>
        </div>

        {editing && (
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={handleCancelEdit}
              disabled={isSaving}
              className="cursor-pointer rounded-full border border-tx-gray-light px-5 py-2.5 text-sm font-semibold text-tx-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="cursor-pointer rounded-full bg-tx-sky px-6 py-2.5 text-sm font-bold text-white transition hover:bg-tx-teal disabled:opacity-60"
            >
              {isSaving ? "Saving..." : "Save"}
            </button>
          </div>
        )}
      </form>

      {/* Cambio de teléfono con verificación por SMS (fuera del <form> principal) */}
      {phoneStep !== "idle" && (
        <section className={`${card} space-y-3`}>
          <h3 className="text-base font-bold text-tx-black">Change Phone Number</h3>
          <FlashMessage flash={phoneMsg} />

          {phoneStep === "enter" ? (
            <form onSubmit={handleSendCode} className="flex flex-wrap items-end gap-3">
              <div className="min-w-[14rem] flex-1">
                <label htmlFor="newPhone" className="block text-xs font-semibold text-tx-ink">
                  New phone number (international format)
                </label>
                <input
                  id="newPhone"
                  type="tel"
                  required
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="+523312345678"
                  className={input}
                />
              </div>
              <button
                type="submit"
                disabled={isPhoneBusy}
                className="cursor-pointer rounded-full bg-tx-sky px-5 py-2.5 text-sm font-bold text-white hover:bg-tx-teal disabled:opacity-60"
              >
                {isPhoneBusy ? "Sending..." : "Send Code"}
              </button>
              <button
                type="button"
                onClick={handleCancelPhone}
                className="cursor-pointer rounded-full border border-tx-gray-light px-5 py-2.5 text-sm font-semibold text-tx-ink"
              >
                Cancel
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyCode} className="flex flex-wrap items-end gap-3">
              <div className="min-w-[14rem] flex-1">
                <label htmlFor="otp" className="block text-xs font-semibold text-tx-ink">
                  6-digit verification code
                </label>
                <input
                  id="otp"
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  className={`${input} font-mono tracking-widest`}
                />
              </div>
              <button
                type="submit"
                disabled={isPhoneBusy || otp.length !== 6}
                className="cursor-pointer rounded-full bg-tx-sky px-5 py-2.5 text-sm font-bold text-white hover:bg-tx-teal disabled:opacity-60"
              >
                {isPhoneBusy ? "Verifying..." : "Verify"}
              </button>
              <button
                type="button"
                onClick={handleCancelPhone}
                className="cursor-pointer rounded-full border border-tx-gray-light px-5 py-2.5 text-sm font-semibold text-tx-ink"
              >
                Cancel
              </button>
            </form>
          )}
        </section>
      )}
      {phoneStep === "idle" && phoneMsg && <FlashMessage flash={phoneMsg} />}

      {/* Servicios, ubicación y cobro */}
      <section className={`${card} space-y-4`}>
        <h3 className="text-base font-bold text-tx-black">Services &amp; Payout</h3>

        <form onSubmit={handleSaveRates} className="space-y-3">
          <p className="text-xs font-semibold text-tx-ink">Services &amp; hourly rates (USD)</p>

          {hasUnpriced && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
              Set a rate for every service. Clients cannot see or book a service without a
              rate, and you cannot go Active until all rates are set.
            </div>
          )}
          <FlashMessage flash={ratesMsg} />

          {extras.services.length === 0 ? (
            <p className="text-xs text-tx-gray-dark">No services selected yet.</p>
          ) : (
            <>
              <ul className="space-y-2">
                {extras.services.map((s) => (
                  <li
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-tx-canvas/70 px-4 py-3"
                  >
                    <label htmlFor={`rate-${s.id}`} className="text-sm font-bold text-tx-navy">
                      {s.categoryName}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold text-tx-gray-dark">$</span>
                      <input
                        id={`rate-${s.id}`}
                        type="number"
                        inputMode="decimal"
                        min={1}
                        max={10000}
                        step="0.01"
                        required
                        value={rates[s.id] ?? ""}
                        onChange={(e) =>
                          setRates((prev) => ({ ...prev, [s.id]: e.target.value }))
                        }
                        placeholder="0.00"
                        className="w-28 rounded-lg border border-tx-gray-light bg-white px-3 py-2 text-sm text-tx-black focus:border-tx-sky focus:outline-none"
                      />
                      <span className="text-xs text-tx-gray-dark">/ hr</span>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isSavingRates}
                  className="cursor-pointer rounded-full bg-tx-sky px-6 py-2.5 text-sm font-bold text-white transition hover:bg-tx-teal disabled:opacity-60"
                >
                  {isSavingRates ? "Saving..." : "Save Rates"}
                </button>
              </div>
            </>
          )}
        </form>

        <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
          <div className="rounded-xl bg-tx-canvas/70 p-3.5">
            <p className="font-semibold text-tx-gray-dark">Work area</p>
            <p className="mt-1 font-bold text-tx-ink">{provider.address ?? "Not set"}</p>
          </div>
          <div className="rounded-xl bg-tx-canvas/70 p-3.5">
            <p className="font-semibold text-tx-gray-dark">Payout method</p>
            <p className="mt-1 font-bold text-tx-ink">
              {provider.payout
                ? `${provider.payout.bankName} •••• ${provider.payout.accountLast4}`
                : "Not linked"}
            </p>
          </div>
        </div>
      </section>

      {/* Reseñas recibidas (vista pública) */}
      <section className={`${card} space-y-4`}>
        <div>
          <h3 className="text-base font-bold text-tx-black">Reviews Received</h3>
          <p className="text-xs text-tx-gray-dark">What clients see on your public profile.</p>
        </div>

        {extras.reviews.length === 0 ? (
          <p className="rounded-xl border border-dashed border-tx-gray-light p-6 text-center text-xs text-tx-gray-dark">
            No reviews yet. Complete orders to start building your reputation.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {extras.reviews.map((r) => (
              <div
                key={r.id}
                className="space-y-2 rounded-xl border border-tx-gray-light/90 bg-tx-canvas/40 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-tx-black">{r.serviceTitle}</p>
                    <p className="text-[11px] font-medium text-tx-teal">Client: {r.clientName}</p>
                  </div>
                  <div
                    className="flex text-tx-star"
                    role="img"
                    aria-label={`${r.stars} out of 5 stars`}
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <StarIcon key={n} className="h-4 w-4" filled={n <= r.stars} />
                    ))}
                  </div>
                </div>
                {r.comment && <p className="text-xs italic text-tx-ink">&ldquo;{r.comment}&rdquo;</p>}
                <p className="text-[11px] text-tx-gray-muted">{r.dateLabel}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Cambio de rol */}
      <section className={card}>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-tx-black">Account Mode</h3>
              <span className="rounded-full bg-tx-sky/15 px-2.5 py-0.5 text-[11px] font-bold text-tx-navy">
                Provider Mode
              </span>
            </div>
            <p className="text-xs text-tx-gray-dark">
              Switch to Homeowner to hire services without losing your provider history.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSwitchToHomeowner}
            disabled={isSwitching}
            className="shrink-0 cursor-pointer rounded-full bg-tx-navy px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tx-ink disabled:opacity-60"
          >
            {isSwitching ? "Switching..." : "Switch to Homeowner"}
          </button>
        </div>
        {roleError && (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700"
          >
            {roleError}
          </p>
        )}
      </section>
    </div>
  );
}
