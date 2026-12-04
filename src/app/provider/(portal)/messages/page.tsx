import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { requireProvider } from "@/lib/provider/session";
import { getProviderMessages } from "@/lib/provider/account-queries";
import {
  markAllProviderNotificationsReadAction,
  markProviderNotificationReadAction,
} from "@/actions/provider-account.actions";

async function MessagesContent() {
  await connection();
  const { dbUser, provider } = await requireProvider();
  const { notifications, contacts } = await getProviderMessages(
    dbUser.id,
    provider.id,
  );
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  // Los <form action> de un Server Component deben devolver void:
  // por eso envolvemos las acciones en funciones "use server" locales.
  async function markAllRead() {
    "use server";
    await markAllProviderNotificationsReadAction();
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold text-tx-navy">Messages &amp; Alerts</h1>
          <p className="mt-1 text-sm text-tx-gray-dark">
            New requests, payment updates and contact details of your active clients.
          </p>
        </div>

        {unreadCount > 0 && (
          <form action={markAllRead}>
            <button
              type="submit"
              className="cursor-pointer rounded-full bg-tx-navy px-4 py-2 text-xs font-bold text-white transition hover:bg-tx-ink"
            >
              Mark all as read ({unreadCount})
            </button>
          </form>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <h2 className="text-sm font-bold uppercase tracking-wide text-tx-navy">
            Activity Feed ({notifications.length})
          </h2>

          {notifications.length === 0 ? (
            <div className="rounded-2xl bg-white p-10 text-center shadow-sm">
              <p className="text-base font-bold text-tx-ink">No notifications yet</p>
              <p className="mt-1 text-xs text-tx-gray-dark">
                Order requests, verification results and payment receipts will appear here.
              </p>
            </div>
          ) : (
            notifications.map((n) => {
              async function markOneRead() {
                "use server";
                await markProviderNotificationReadAction(n.id);
              }

              return (
                <article
                  key={n.id}
                  className={`rounded-2xl border p-4 shadow-sm ${
                    n.isRead ? "border-tx-gray-light/70 bg-white" : "border-tx-sky bg-sky-50/60"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        {!n.isRead && <span className="h-2 w-2 rounded-full bg-tx-sky" />}
                        <h3 className="text-sm font-bold text-tx-ink">{n.title}</h3>
                      </div>
                      <p className="text-xs leading-relaxed text-tx-gray-dark">{n.message}</p>
                      <p className="pt-1 text-[11px] text-tx-gray-muted">{n.dateLabel}</p>
                    </div>

                    {!n.isRead && (
                      <form action={markOneRead}>
                        <button
                          type="submit"
                          className="shrink-0 cursor-pointer text-xs font-semibold text-tx-sky hover:underline"
                        >
                          Mark read
                        </button>
                      </form>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>

        <div className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wide text-tx-navy">
            Active Client Contacts
          </h2>

          {contacts.length === 0 ? (
            <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
              <p className="text-xs text-tx-gray-dark">
                No active orders. Client contact details unlock once you accept an order.
              </p>
              <Link
                href="/provider/dashboard"
                className="mt-3 inline-block rounded-full bg-tx-sky px-4 py-2 text-xs font-bold text-white hover:bg-tx-teal"
              >
                View Requests
              </Link>
            </div>
          ) : (
            contacts.map((c) => (
              <Link
                key={c.orderId}
                href={`/provider/orders/${c.orderId}`}
                className="block space-y-2 rounded-2xl bg-white p-4 shadow-sm transition hover:ring-2 hover:ring-tx-sky"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-tx-ink">{c.clientName}</p>
                  <span className="rounded-full bg-tx-canvas px-2.5 py-0.5 text-[10px] font-bold text-tx-navy">
                    {c.status === "ACCEPTED" ? "ACCEPTED" : "IN PROGRESS"}
                  </span>
                </div>
                <p className="text-xs font-medium text-tx-teal">{c.serviceTitle}</p>
                <div className="space-y-1 border-t border-tx-canvas pt-2 text-xs text-tx-gray-dark">
                  <p>
                    <span className="font-semibold text-tx-ink">Email:</span> {c.email}
                  </p>
                  <p>
                    <span className="font-semibold text-tx-ink">Phone:</span>{" "}
                    {c.phone ?? "Not provided"}
                  </p>
                </div>
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export default function ProviderMessagesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl animate-pulse space-y-6">
          <div className="h-10 w-64 rounded-xl bg-white" />
          <div className="h-72 rounded-2xl bg-white" />
        </div>
      }
    >
      <MessagesContent />
    </Suspense>
  );
}
