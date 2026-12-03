import { prisma } from "@/lib/prisma";

export type OrderStatusValue =
  | "PENDING"
  | "ACCEPTED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";

export interface OrderCard {
  id: string;
  clientName: string;
  categoryName: string;
  price: number;
  description: string | null;
  status: OrderStatusValue;
  paymentDeclined: boolean;
  createdAt: string;
}

export interface OrderDetail extends OrderCard {
  jobType: string;
  clientAvatar: string | null;
  clientPhone: string | null; // solo visible cuando la orden ya fue aceptada
  address: string;
  lat: number | null;
  lng: number | null;
}

export interface DashboardData {
  activeRequests: OrderCard[];
  suggested: OrderCard | null;
  review: { stars: number; comment: string | null; clientName: string } | null;
  weekly: number[]; // lunes a domingo
  weeklyTotal: number;
  todayIndex: number;
}

const orderInclude = {
  client: { include: { user: true } },
  service: { include: { category: true } },
  location: true,
  transaction: true,
} as const;

const rowQuery = (providerId: string, extra: { status?: "PENDING" } = {}) =>
  prisma.serviceOrder.findMany({
    where: { providerId, ...extra },
    orderBy: { createdAt: "desc" },
    include: orderInclude,
  });

type OrderRow = Awaited<ReturnType<typeof rowQuery>>[number];

const isOpen = (s: string) => s === "IN_PROGRESS" || s === "ACCEPTED";

function toCard(o: OrderRow): OrderCard {
  return {
    id: o.id,
    clientName: `${o.client.user.firstName} ${o.client.user.lastName}`,
    categoryName: o.service.category.name,
    price: Number(o.transaction?.totalAmount ?? o.service.hourlyRate),
    description: o.description,
    status: o.status,
    paymentDeclined: isOpen(o.status) && o.transaction?.status === "FAILED",
    createdAt: o.createdAt.toISOString(),
  };
}

function startOfWeek(date: Date): Date {
  const start = new Date(date);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7)); // semana desde el lunes
  start.setHours(0, 0, 0, 0);
  return start;
}

export async function getDashboardData(
  providerId: string,
): Promise<DashboardData> {
  const now = new Date();

  const [pending, review, sales] = await Promise.all([
    rowQuery(providerId, { status: "PENDING" }),
    prisma.review.findFirst({
      where: { targetId: providerId, isDeleted: false },
      orderBy: { feedbackDate: "desc" },
      include: { author: { include: { user: true } } },
    }),
    prisma.paymentTransaction.findMany({
      where: {
        status: "SUCCESS",
        transactionDate: { gte: startOfWeek(now) },
        order: { providerId, status: "COMPLETED" },
      },
      select: { providerNetAmount: true, transactionDate: true },
    }),
  ]);

  const weekly = [0, 0, 0, 0, 0, 0, 0];
  for (const sale of sales) {
    weekly[(sale.transactionDate.getDay() + 6) % 7] += Number(
      sale.providerNetAmount,
    );
  }

  const cards = pending.map(toCard);
  // Placeholder de "sugerida": la orden pendiente mejor pagada
  const suggested = cards.reduce<OrderCard | null>(
    (best, c) => (best === null || c.price > best.price ? c : best),
    null,
  );

  return {
    activeRequests: cards.slice(0, 3),
    suggested,
    review: review
      ? {
          stars: review.starRating,
          comment: review.comment,
          clientName: `${review.author.user.firstName} ${review.author.user.lastName}`,
        }
      : null,
    weekly,
    weeklyTotal: weekly.reduce((sum, n) => sum + n, 0),
    todayIndex: (now.getDay() + 6) % 7,
  };
}

export async function getProviderOrders(
  providerId: string,
): Promise<OrderCard[]> {
  return (await rowQuery(providerId)).map(toCard);
}

export async function getProviderOrder(
  providerId: string,
  orderId: string,
): Promise<OrderDetail | null> {
  const o = await prisma.serviceOrder.findFirst({
    where: { id: orderId, providerId },
    include: orderInclude,
  });
  if (!o) return null;

  return {
    ...toCard(o),
    jobType: `${o.service.category.name} Service`,
    clientAvatar: o.client.user.avatarUrl,
    clientPhone: isOpen(o.status) ? o.client.user.phoneNumber : null,
    address: o.location.address,
    lat: o.location.latitude,
    lng: o.location.longitude,
  };
}
