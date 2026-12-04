import { prisma } from "@/lib/prisma";

// Todo lo que devolvemos son tipos simples (string / number / boolean):
// los componentes cliente no pueden recibir Decimal ni Date de Prisma.

const dateFmt = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });
const dateTimeFmt = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
});

export const formatDate = (d: Date) => dateFmt.format(d);
export const formatDateTime = (d: Date) => dateTimeFmt.format(d);

// ---------------------------------------------------------------------------
// PROFILE
// ---------------------------------------------------------------------------
export interface ProfileReview {
  id: string;
  stars: number;
  comment: string | null;
  clientName: string;
  serviceTitle: string;
  dateLabel: string;
}

export interface ProfileService {
  id: string;
  title: string;
  categoryName: string;
  hourlyRate: number;
}

export interface ProviderProfileExtras {
  reviews: ProfileReview[];
  services: ProfileService[];
  completedOrders: number;
}

export async function getProviderProfileExtras(
  providerId: string,
): Promise<ProviderProfileExtras> {
  const [reviews, services, completedOrders] = await Promise.all([
    prisma.review.findMany({
      where: { targetId: providerId, isDeleted: false },
      orderBy: { feedbackDate: "desc" },
      take: 20,
      include: {
        author: { include: { user: true } },
        order: { include: { service: true } },
      },
    }),
    prisma.providerService.findMany({
      where: { providerId, isActive: true },
      orderBy: { title: "asc" },
      include: { category: true },
    }),
    prisma.serviceOrder.count({ where: { providerId, status: "COMPLETED" } }),
  ]);

  return {
    reviews: reviews.map((r) => ({
      id: r.id,
      stars: r.starRating,
      comment: r.comment,
      clientName: `${r.author.user.firstName} ${r.author.user.lastName}`.trim(),
      serviceTitle: r.order.service.title,
      dateLabel: formatDate(r.feedbackDate),
    })),
    services: services.map((s) => ({
      id: s.id,
      title: s.title,
      categoryName: s.category.name,
      hourlyRate: Number(s.hourlyRate),
    })),
    completedOrders,
  };
}

// payoutAccountInfo se guarda como JSON string (ver submitProviderOnboarding).
export function parsePayout(raw: string | null): {
  bankName: string;
  accountLast4: string;
} | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as { bankName?: string; accountLast4?: string };
    return {
      bankName: data.bankName ?? "Bank account",
      accountLast4: data.accountLast4 ?? "••••",
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// MESSAGES
// ---------------------------------------------------------------------------
export interface ProviderNotification {
  id: string;
  title: string;
  message: string;
  isRead: boolean;
  dateLabel: string;
}

export interface ActiveClientContact {
  orderId: string;
  clientName: string;
  serviceTitle: string;
  status: string;
  email: string;
  phone: string | null;
}

export async function getProviderMessages(userId: string, providerId: string) {
  const [notifications, activeOrders] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    // El contacto del cliente solo se habilita con la orden aceptada (RF 3.2.4)
    prisma.serviceOrder.findMany({
      where: { providerId, status: { in: ["ACCEPTED", "IN_PROGRESS"] } },
      orderBy: { updatedAt: "desc" },
      include: {
        service: { select: { title: true } },
        client: { include: { user: true } },
      },
    }),
  ]);

  return {
    notifications: notifications.map<ProviderNotification>((n) => ({
      id: n.id,
      title: n.title,
      message: n.message,
      isRead: n.isRead,
      dateLabel: formatDateTime(n.createdAt),
    })),
    contacts: activeOrders.map<ActiveClientContact>((o) => ({
      orderId: o.id,
      clientName: `${o.client.user.firstName} ${o.client.user.lastName}`.trim(),
      serviceTitle: o.service.title,
      status: o.status,
      email: o.client.user.email,
      phone: o.client.user.phoneNumber,
    })),
  };
}

// ---------------------------------------------------------------------------
// HISTORY
// ---------------------------------------------------------------------------
export interface HistoryItem {
  id: string;
  clientName: string;
  serviceTitle: string;
  categoryName: string;
  status: "COMPLETED" | "CANCELLED";
  dateLabel: string;
  paymentType: "CARD" | "CASH" | null;
  total: number | null;
  commission: number | null;
  commissionPct: number | null;
  net: number | null;
  stars: number | null;
}

export interface ProviderHistory {
  items: HistoryItem[];
  completedCount: number;
  totalNet: number;
  totalCommission: number;
}

export async function getProviderHistory(
  providerId: string,
): Promise<ProviderHistory> {
  const orders = await prisma.serviceOrder.findMany({
    where: { providerId, status: { in: ["COMPLETED", "CANCELLED"] } },
    orderBy: { updatedAt: "desc" },
    include: {
      client: { include: { user: true } },
      service: { include: { category: true } },
      transaction: true,
      review: true,
    },
  });

  let completedCount = 0;
  let totalNet = 0;
  let totalCommission = 0;

  const items = orders.map<HistoryItem>((o) => {
    const status = o.status === "COMPLETED" ? "COMPLETED" : "CANCELLED";
    // Solo cuentan los pagos exitosos (un pago FAILED no genera ganancia)
    const paid = o.transaction?.status === "SUCCESS" ? o.transaction : null;

    if (status === "COMPLETED") completedCount += 1;
    if (paid) {
      totalNet += Number(paid.providerNetAmount);
      totalCommission += Number(paid.platformComission);
    }

    return {
      id: o.id,
      clientName: `${o.client.user.firstName} ${o.client.user.lastName}`.trim(),
      serviceTitle: o.service.title,
      categoryName: o.service.category.name,
      status,
      dateLabel: formatDate(o.updatedAt),
      paymentType: o.transaction?.paymentType ?? null,
      total: paid ? Number(paid.totalAmount) : null,
      commission: paid ? Number(paid.platformComission) : null,
      commissionPct: paid ? Math.round(Number(paid.commissionRate) * 100) : null,
      net: paid ? Number(paid.providerNetAmount) : null,
      stars: o.review && !o.review.isDeleted ? o.review.starRating : null,
    };
  });

  return { items, completedCount, totalNet, totalCommission };
}
