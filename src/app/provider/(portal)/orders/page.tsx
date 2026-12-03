import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { requireProvider } from "@/lib/provider/session";
import { getProviderOrders } from "@/lib/provider/queries";
import { money } from "@/lib/provider/format";
import { StatusBadge } from "@/components/provider/portal/StatusBadge";

async function OrdersContent() {
  await connection();
  const { provider } = await requireProvider();
  const orders = await getProviderOrders(provider.id);

  return (
    <>
      <h1 className="text-4xl font-bold text-tx-navy">Orders</h1>

      {orders.length === 0 ? (
        <p className="mt-8 text-tx-gray-dark">You have no orders yet.</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {orders.map((o) => (
            <li key={o.id}>
              <Link
                href={`/provider/orders/${o.id}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm transition hover:ring-2 hover:ring-tx-sky"
              >
                <div>
                  <p className="font-bold text-tx-navy">{o.clientName}</p>
                  <p className="text-sm text-tx-black">{o.categoryName}</p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-bold text-tx-navy">{money(o.price)}</span>
                  <StatusBadge status={o.status} paymentDeclined={o.paymentDeclined} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<h1 className="text-4xl font-bold text-tx-navy">Orders</h1>}>
      <OrdersContent />
    </Suspense>
  );
}