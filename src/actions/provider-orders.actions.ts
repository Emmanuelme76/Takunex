"use server";

import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";

export interface OrderActionResult {
  success: boolean;
  error?: string;
  code?: "CARD_DECLINED";
  amount?: number;
}

const fail = (error: string): OrderActionResult => ({ success: false, error });

const KNOWN_ERRORS: Record<string, string> = {
  UNAVAILABLE: "This order is no longer available.",
  NOT_ACTIVE: "Your status must be Active to accept orders.",
  ALREADY_DONE: "This order was already processed.",
};

function toResult(e: unknown): OrderActionResult {
  if (e instanceof Error && e.message in KNOWN_ERRORS)
    return fail(KNOWN_ERRORS[e.message]);
  console.error("Provider order action failed:", e);
  return fail("Something went wrong. Please try again.");
}

async function approvedProvider() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const dbUser = await prisma.user.findUnique({
    where: { supabaseAuthId: user.id },
    include: { provider: true },
  });

  if (
    !dbUser ||
    dbUser.role !== "PROVIDER" ||
    dbUser.status !== "ACTIVE" ||
    dbUser.deletedAt !== null ||
    !dbUser.provider ||
    dbUser.provider.verificationStatus !== "APPROVED"
  ) {
    return null;
  }
  return { dbUser, provider: dbUser.provider };
}

// ---------------------------------------------------------------------------
// Toggle Active / Offline
// ---------------------------------------------------------------------------
export async function setOperationalStatus(
  next: "ACTIVE" | "OFFLINE",
): Promise<OrderActionResult> {
  if (next !== "ACTIVE" && next !== "OFFLINE") return fail("Invalid status.");

  const ctx = await approvedProvider();
  if (!ctx) return fail("Your account is not approved yet.");

  // Para ponerse Active, todos sus servicios activos deben tener tarifa
  if (next === "ACTIVE") {
    const unpriced = await prisma.providerService.count({
      where: {
        providerId: ctx.provider.id,
        isActive: true,
        hourlyRate: { lte: 0 },
      },
    });
    if (unpriced > 0)
      return fail("Set a rate for all your services in Profile before going Active.");
  }

  // Un provider BUSY (con trabajo en curso) no puede cambiar su estado a mano
  const updated = await prisma.provider.updateMany({
    where: { id: ctx.provider.id, operationalStatus: { not: "BUSY" } },
    data: { operationalStatus: next },
  });
  if (updated.count === 0)
    return fail("Finish your current order before changing your status.");

  return { success: true };
}

// ---------------------------------------------------------------------------
// Aceptar una orden
// ---------------------------------------------------------------------------
export async function acceptOrder(orderId: string): Promise<OrderActionResult> {
  const ctx = await approvedProvider();
  if (!ctx) return fail("Your account is not approved yet.");
  const { provider, dbUser } = ctx;

  if (provider.operationalStatus === "OFFLINE") {
    return fail("Switch your status to Active to accept orders.");
  }
  if (provider.operationalStatus === "BUSY") {
    return fail("Finish your current order before accepting a new one.");
  }

  try {
    await prisma.$transaction(async (tx) => {
      const order = await tx.serviceOrder.findFirst({
        where: { id: orderId, providerId: provider.id },
        select: { client: { select: { userId: true } } },
      });
      if (!order) throw new Error("UNAVAILABLE");

      const claimed = await tx.serviceOrder.updateMany({
        where: { id: orderId, providerId: provider.id, status: "PENDING" },
        data: { status: "IN_PROGRESS" },
      });
      if (claimed.count === 0) throw new Error("UNAVAILABLE");

      const busy = await tx.provider.updateMany({
        where: { id: provider.id, operationalStatus: "ACTIVE" },
        data: { operationalStatus: "BUSY" },
      });
      if (busy.count === 0) throw new Error("NOT_ACTIVE"); // revierte la reclamación

      await tx.notification.create({
        data: {
          userId: order.client.userId,
          title: "Your request was accepted",
          message: `${dbUser.firstName} accepted your service request.`,
          metadata: { type: "ORDER_ACCEPTED", orderId },
        },
      });
    });
    return { success: true };
  } catch (e) {
    return toResult(e);
  }
}

// ---------------------------------------------------------------------------
// Rechazar una orden
// ---------------------------------------------------------------------------
export async function declineOrder(
  orderId: string,
): Promise<OrderActionResult> {
  const ctx = await approvedProvider();
  if (!ctx) return fail("Your account is not approved yet.");
  const { provider, dbUser } = ctx;

  try {
    await prisma.$transaction(async (tx) => {
      const order = await tx.serviceOrder.findFirst({
        where: { id: orderId, providerId: provider.id },
        select: { client: { select: { userId: true } } },
      });
      if (!order) throw new Error("UNAVAILABLE");

      const claimed = await tx.serviceOrder.updateMany({
        where: { id: orderId, providerId: provider.id, status: "PENDING" },
        data: { status: "CANCELLED" },
      });
      if (claimed.count === 0) throw new Error("UNAVAILABLE");

      await tx.notification.create({
        data: {
          userId: order.client.userId,
          title: "Your request was declined",
          message: `${dbUser.firstName} could not take your request. Try another provider.`,
          metadata: { type: "ORDER_DECLINED", orderId },
        },
      });
    });
    return { success: true };
  } catch (e) {
    return toResult(e);
  }
}

// ---------------------------------------------------------------------------
// Completar orden: cobro simulado + motor de comisión (10% a 15%)
// ---------------------------------------------------------------------------
async function settleOrder(
  orderId: string,
  forceCash: boolean,
): Promise<OrderActionResult> {
  const ctx = await approvedProvider();
  if (!ctx) return fail("Your account is not approved yet.");
  const { provider } = ctx;

  const order = await prisma.serviceOrder.findFirst({
    where: { id: orderId, providerId: provider.id },
    include: {
      service: true,
      client: true,
      transaction: {
        include: { methodUsed: { include: { cardDetails: true } } },
      },
    },
  });
  if (!order) return fail("Order not found.");
  if (order.status !== "IN_PROGRESS" && order.status !== "ACCEPTED") {
    return fail("This order is not in progress.");
  }

  const existing = order.transaction;

  // Solo se puede cambiar a efectivo después de un rechazo de tarjeta
  if (forceCash && (!existing || existing.status !== "FAILED")) {
    return fail(
      "The payment method can only be changed after a declined card payment.",
    );
  }

  const total = Number(existing?.totalAmount ?? order.service.hourlyRate);
  if (!(total > 0)) return fail("This order has no price set.");

  // Si la orden no tiene transacción registrada, se asume efectivo
  const paymentType: "CARD" | "CASH" = forceCash
    ? "CASH"
    : (existing?.paymentType ?? "CASH");

  // Pasarela simulada: 0002 siempre rechaza; SIMULATE_CARD_DECLINE=true rechaza todo
  if (existing && paymentType === "CARD" && existing.status !== "SUCCESS") {
    const last4 = existing.methodUsed?.cardDetails?.last4Digits;
    const declined =
      process.env.SIMULATE_CARD_DECLINE === "true" || last4 === "0002";

    if (declined) {
      await prisma.paymentTransaction.update({
        where: { id: existing.id },
        data: { status: "FAILED" },
      });
      return {
        success: false,
        code: "CARD_DECLINED",
        error:
          "Card declined. Please try another card or coordinate cash payment with the client.",
      };
    }
  }

  // Comisión: la tasa guardada, siempre entre 10% y 15%. Se calcula en centavos
  const rate = Math.min(
    0.15,
    Math.max(0.1, Number(existing?.commissionRate ?? 0.12)),
  );
  const totalCents = Math.round(total * 100);
  const commissionCents = Math.round(totalCents * rate);
  const commission = commissionCents / 100;
  const net = (totalCents - commissionCents) / 100;

  try {
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.serviceOrder.updateMany({
        where: {
          id: order.id,
          providerId: provider.id,
          status: { in: ["IN_PROGRESS", "ACCEPTED"] },
        },
        data: { status: "COMPLETED" },
      });
      if (claimed.count === 0) throw new Error("ALREADY_DONE");

      const data = {
        paymentType,
        methodUsedId:
          paymentType === "CASH" ? null : (existing?.methodUsedId ?? null),
        totalAmount: total,
        commissionRate: rate,
        platformComission: commission,
        providerNetAmount: net,
        status: "SUCCESS" as const,
        transactionDate: new Date(),
      };

      if (existing) {
        await tx.paymentTransaction.update({
          where: { id: existing.id },
          data,
        });
      } else {
        await tx.paymentTransaction.create({
          data: { orderId: order.id, ...data },
        });
      }

      // Tarjeta: Takunex cobró, así que se acredita el neto al provider.
      // Efectivo: el provider ya cobró todo, así que se le descuenta la comisión.
      await tx.provider.update({
        where: { id: provider.id },
        data: {
          operationalStatus: "ACTIVE", // vuelve a estar disponible
          virtualBalance:
            paymentType === "CARD"
              ? { increment: net }
              : { decrement: commission },
        },
      });

      await tx.notification.create({
        data: {
          userId: order.client.userId,
          title: "Service completed",
          message:
            "Your service was marked as completed. Thank you for using Takunex.",
          metadata: { type: "ORDER_COMPLETED", orderId: order.id },
        },
      });
    });

    return { success: true, amount: total };
  } catch (e) {
    return toResult(e);
  }
}

export async function completeOrder(
  orderId: string,
): Promise<OrderActionResult> {
  return settleOrder(orderId, false);
}

export async function changePaymentToCash(
  orderId: string,
): Promise<OrderActionResult> {
  return settleOrder(orderId, true);
}
