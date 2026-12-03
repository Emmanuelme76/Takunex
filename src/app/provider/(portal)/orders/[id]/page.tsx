import { connection } from "next/server";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import Image from "next/image";
import { requireProvider } from "@/lib/provider/session";
import { getProviderOrder } from "@/lib/provider/queries";
import { money } from "@/lib/provider/format";
import { OrderActions } from "@/components/provider/portal/OrderActions";
import { OrderMap } from "@/components/provider/portal/OrderMap";
import { StatusBadge } from "@/components/provider/portal/StatusBadge";
import { PhoneIcon } from "@/components/provider/portal/icons";

async function OrderContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const { provider } = await requireProvider();
  const order = await getProviderOrder(provider.id, id);
  if (!order) notFound();

  const isPending = order.status === "PENDING";

  return (
    <>
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-4xl font-bold text-tx-navy">
          {isPending ? "New Order Request" : "Order Status"}
        </h1>
        {!isPending && <StatusBadge status={order.status} paymentDeclined={order.paymentDeclined} />}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <section className="rounded-3xl bg-white p-6 shadow-sm">
          <p className="text-lg font-bold text-tx-navy">Client name</p>
          <p className="text-3xl font-bold text-tx-navy">{order.clientName}</p>

          <dl className="mt-6 space-y-5">
            <div>
              <dt className="font-bold text-tx-navy">Job type:</dt>
              <dd className="text-tx-black">{order.jobType}</dd>
            </div>
            <div>
              <dt className="font-bold text-tx-navy">Description:</dt>
              <dd className="text-tx-black">{order.description ?? "No description provided."}</dd>
            </div>
            <div>
              <dt className="font-bold text-tx-navy">Address:</dt>
              <dd className="text-tx-black">{order.address}</dd>
            </div>
          </dl>

          <p className="mt-8 text-center text-5xl font-bold text-tx-navy">{money(order.price)}</p>

          <OrderActions
            orderId={order.id}
            status={order.status}
            price={order.price}
            paymentDeclined={order.paymentDeclined}
          />
        </section>

        <section className="rounded-3xl bg-white p-6 text-center shadow-sm">
          <h2 className="text-2xl font-bold text-tx-navy">Client Details</h2>

          <div className="relative mx-auto mt-4 flex h-28 w-28 items-center justify-center overflow-hidden rounded-full bg-tx-gray-light text-3xl font-bold text-tx-navy">
            {order.clientAvatar ? (
              <Image src={order.clientAvatar} alt="" fill unoptimized className="object-cover" />
            ) : (
              <span>{order.clientName.charAt(0)}</span>
            )}
          </div>

          <p className="mt-3 font-bold text-tx-navy">{order.clientName}</p>

          {order.clientPhone ? (
            <a
              href={`tel:${order.clientPhone}`}
              className="mt-3 inline-flex items-center gap-2 rounded-full bg-tx-navy px-5 py-2 text-xs font-semibold text-white shadow-md"
            >
              <PhoneIcon className="h-4 w-4" />
              Contact Client
            </a>
          ) : (
            <p className="mt-3 text-xs text-tx-gray-dark">
              Contact details are shown after you accept the order.
            </p>
          )}

          <p className="mt-4 text-sm text-tx-navy">
            <span className="font-bold">Address:</span> {order.address}
          </p>

          <div className="mt-4">
            <OrderMap lat={order.lat} lng={order.lng} />
          </div>
        </section>
      </div>
    </>
  );
}

export default function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-3xl bg-white" />}>
      <OrderContent params={params} />
    </Suspense>
  );
}