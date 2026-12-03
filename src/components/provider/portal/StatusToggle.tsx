"use client";

import { useState, useTransition } from "react";
import { setOperationalStatus } from "@/actions/provider-orders.actions";

type Status = "ACTIVE" | "BUSY" | "OFFLINE";

interface Props {
  initial: Status;
  canGoActive: boolean; // solo providers aprobados
}

export function StatusToggle({ initial, canGoActive }: Props) {
  const [status, setStatus] = useState<Status>(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const isOn = status !== "OFFLINE";
  const disabled = pending || status === "BUSY" || (status === "OFFLINE" && !canGoActive);

  const toggle = () => {
    const previous = status;
    const next = status === "ACTIVE" ? "OFFLINE" : "ACTIVE";
    setStatus(next);
    setError(null);

    startTransition(async () => {
      const result = await setOperationalStatus(next);
      if (!result.success) {
        setStatus(previous);
        setError(result.error ?? "Could not change your status.");
      }
    });
  };

  const trackColor =
    status === "ACTIVE" ? "bg-tx-green" : status === "BUSY" ? "bg-tx-star" : "bg-tx-error";
  const label = status === "ACTIVE" ? "Active" : status === "BUSY" ? "Busy" : "Offline";

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={isOn}
        aria-label="Availability status"
        onClick={toggle}
        disabled={disabled}
        title={
          !canGoActive
            ? "Available after your account is approved"
            : status === "BUSY"
            ? "You have an order in progress"
            : undefined
        }
        className={`relative h-6 w-11 rounded-full transition disabled:cursor-not-allowed disabled:opacity-80 ${trackColor}`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${
            isOn ? "left-[22px]" : "left-0.5"
          }`}
        />
      </button>
      <span className="text-sm font-medium text-white">{label}</span>
      {error && (
        <span role="alert" className="hidden text-xs text-white/80 lg:inline">
          {error}
        </span>
      )}
    </div>
  );
}