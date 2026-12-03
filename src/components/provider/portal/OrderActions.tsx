"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  acceptOrder,
  changePaymentToCash,
  completeOrder,
  declineOrder,
  type OrderActionResult,
} from "@/actions/provider-orders.actions";
import { money } from "@/lib/provider/format";
import { CheckIcon, CloseIcon } from "./icons";

type View = "idle" | "confirm" | "declined" | "success";

interface Props {
  orderId: string;
  status: "PENDING" | "ACCEPTED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  price: number;
  paymentDeclined: boolean;
}

const primary =
  "w-full rounded-full bg-tx-sky px-6 py-3 text-base font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60";
const outline =
  "w-full rounded-full border border-tx-navy px-6 py-3 text-base font-bold text-tx-navy transition hover:bg-tx-canvas disabled:cursor-not-allowed disabled:opacity-60";

function Modal({
  children,
  onClose,
  className,
}: {
  children: ReactNode;
  onClose: () => void;
  className: string;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-tx-ink/40 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md rounded-3xl p-8 text-center shadow-xl ${className}`}
      >
        {children}
      </div>
    </div>
  );
}

export function OrderActions({ orderId, status, price, paymentDeclined }: Props) {
  const router = useRouter();
  const [view, setView] = useState<View>(paymentDeclined ? "declined" : "idle");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paid, setPaid] = useState(price);

  const inProgress = status === "IN_PROGRESS" || status === "ACCEPTED";

  // Ejecuta una acción del servidor sin dejar nunca la pantalla "cargando"
  const call = async (fn: () => Promise<OrderActionResult>): Promise<OrderActionResult> => {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch {
      return { success: false, error: "Connection error. Please try again." };
    } finally {
      setBusy(false);
    }
  };

  const handleAccept = async () => {
    const result = await call(() => acceptOrder(orderId));
    if (!result.success) return setError(result.error ?? "Could not accept this order.");
    router.refresh();
  };

  const handleDecline = async () => {
    const result = await call(() => declineOrder(orderId));
    if (!result.success) return setError(result.error ?? "Could not decline this order.");
    router.push("/provider/dashboard");
  };

  const handleSettled = (result: OrderActionResult) => {
    if (result.success) {
      setPaid(result.amount ?? price);
      setView("success");
      router.refresh();
    } else if (result.code === "CARD_DECLINED") {
      setView("declined");
      router.refresh();
    } else {
      setView("idle");
      setError(result.error ?? "Could not complete this order.");
    }
  };

  const handleComplete = async () => handleSettled(await call(() => completeOrder(orderId)));
  const handleCash = async () => handleSettled(await call(() => changePaymentToCash(orderId)));
  const goBack = () => router.push("/provider/orders");

  return (
    <>
      {status === "PENDING" && (
        <div className="mt-8 space-y-3">
          <button type="button" onClick={handleAccept} disabled={busy} className={primary}>
            {busy ? "Please wait..." : "Accept"}
          </button>
          <button type="button" onClick={handleDecline} disabled={busy} className={outline}>
            Decline
          </button>
        </div>
      )}

      {inProgress && (
        <div className="mt-8">
          <button
            type="button"
            onClick={() => {
              setError(null);
              setView("confirm");
            }}
            className={primary}
          >
            Complete the Order
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-center text-sm font-medium text-tx-error">
          {error}
        </p>
      )}

      {view === "confirm" && (
        <Modal onClose={() => setView("idle")} className="bg-white">
          <h2 className="text-3xl font-bold text-tx-navy">Are you sure?</h2>
          <p className="mt-4 text-tx-black">Are you sure you want to mark this job as completed?</p>
          <div className="mt-8 grid grid-cols-2 gap-3">
            <button type="button" onClick={() => setView("idle")} className={outline}>
              No
            </button>
            <button type="button" onClick={handleComplete} disabled={busy} className={primary}>
              {busy ? "Processing..." : "Yes"}
            </button>
          </div>
        </Modal>
      )}

      {view === "declined" && (
        <Modal onClose={() => setView("idle")} className="border border-tx-error bg-tx-error-soft">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-tx-error text-white">
            <CloseIcon className="h-8 w-8" />
          </span>
          <h2 className="mt-4 text-3xl font-bold text-tx-error">Something went wrong</h2>
          <p className="mt-4 text-tx-black">
            Card declined. Please try another card or coordinate cash payment with the client.
          </p>
          <button type="button" onClick={handleCash} disabled={busy} className={`mt-8 ${outline}`}>
            {busy ? "Updating..." : "Change payment method"}
          </button>
          {error && (
            <p role="alert" className="mt-3 text-sm font-medium text-tx-error">
              {error}
            </p>
          )}
        </Modal>
      )}

      {view === "success" && (
        <Modal onClose={goBack} className="bg-tx-success text-white">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white text-tx-success">
            <CheckIcon className="h-9 w-9" />
          </span>
          <p className="mt-4 text-5xl font-bold">{money(paid)}</p>
          <p className="mt-4 text-sm">The payment was completed successfully.</p>
          <button
            type="button"
            onClick={goBack}
            className="mt-8 w-full rounded-full border border-white px-6 py-3 text-base font-bold text-white transition hover:bg-white/10"
          >
            Go back / Return to Orders
          </button>
        </Modal>
      )}
    </>
  );
}