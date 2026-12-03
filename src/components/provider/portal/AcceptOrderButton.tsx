"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { acceptOrder } from "@/actions/provider-orders.actions";

interface Props {
  orderId: string;
  size?: "sm" | "lg";
  className?: string;
}

export function AcceptOrderButton({ orderId, size = "sm", className = "" }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClick = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await acceptOrder(orderId);
      if (!result.success) {
        setError(result.error ?? "Could not accept this order.");
        return;
      }
      router.push(`/provider/orders/${orderId}`);
    } catch {
      setError("Connection error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const sizeClass = size === "lg" ? "px-4 py-2.5 text-sm" : "px-4 py-1.5 text-xs";

  return (
    <div className={className}>
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        className={`w-full rounded-full bg-tx-sky font-semibold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60 ${sizeClass}`}
      >
        {busy ? "Accepting..." : "Accept"}
      </button>
      {error && (
        <p role="alert" className="mt-1 text-xs font-medium text-tx-error">
          {error}
        </p>
      )}
    </div>
  );
}