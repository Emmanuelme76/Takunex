import { connection } from "next/server";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { requireProvider } from "@/lib/provider/session";
import { getDashboardData, type OrderCard } from "@/lib/provider/queries";
import { money } from "@/lib/provider/format";
import { AcceptOrderButton } from "@/components/provider/portal/AcceptOrderButton";
import { BoltIcon, StarIcon, WrenchIcon } from "@/components/provider/portal/icons";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const card = "rounded-3xl bg-white p-6 shadow-sm";

function WeeklyEarnings({
  weekly,
  total,
  todayIndex,
}: {
  weekly: number[];
  total: number;
  todayIndex: number;
}) {
  const max = Math.max(...weekly, 0);

  return (
    <section className={card} aria-labelledby="earnings-title">
      <div className="flex items-baseline justify-between">
        <h2 id="earnings-title" className="text-xl font-bold text-tx-navy">
          Weekly Earnings
        </h2>
        <span className="text-xl font-bold text-tx-navy">{money(total)}</span>
      </div>

      <ul className="mt-6 flex gap-3" aria-label="Earnings by day">
        {weekly.map((value, i) => {
          const pct = max > 0 ? Math.max((value / max) * 100, 4) : 4;
          return (
            <li key={DAYS[i]} className="flex flex-1 flex-col items-center gap-2">
              <div className="flex h-36 w-full items-end">
                <div
                  className={`w-full rounded-md ${i === todayIndex ? "bg-tx-navy" : "bg-tx-sky"}`}
                  style={{ height: `${pct}%` }}
                  title={`${DAYS[i]}: ${money(value)}`}
                />
              </div>
              <span className="text-xs font-semibold text-tx-black">{DAYS[i]}</span>
              <span className="sr-only">{money(value)}</span>
            </li>
          );
        })}
      </ul>

      {max === 0 && (
        <p className="mt-3 text-center text-xs text-tx-gray-dark">No earnings yet this week.</p>
      )}
    </section>
  );
}

function RecentReview({ review }: { review: { stars: number; comment: string | null; clientName: string } | null }) {
  return (
    <section className={card}>
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-2xl font-bold text-tx-navy">Recent review</h2>
        {review && (
          <div
            className="flex text-tx-star"
            role="img"
            aria-label={`${review.stars} out of 5 stars`}
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <StarIcon key={n} className="h-6 w-6" filled={n <= review.stars} />
            ))}
          </div>
        )}
      </div>

      {review ? (
        <>
          <p className="mt-4 text-tx-black">
            {review.comment ? `“${review.comment}”` : "This client left a rating without a comment."}
          </p>
          <p className="mt-6 text-tx-black">
            Client: <span className="font-semibold">{review.clientName}</span>
          </p>
        </>
      ) : (
        <p className="mt-4 text-sm text-tx-gray-dark">No reviews yet.</p>
      )}
    </section>
  );
}

function CategoryIcon({ name }: { name: string }) {
  const Icon = name.toLowerCase() === "electrical" ? BoltIcon : WrenchIcon;
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-tx-canvas text-tx-ink">
      <Icon className="h-5 w-5" />
    </span>
  );
}

function ActiveRequests({ orders }: { orders: OrderCard[] }) {
  return (
    <section className={card}>
      <h2 className="text-center text-xl font-bold text-tx-navy">Active Requests</h2>
      {orders.length === 0 ? (
        <p className="mt-6 text-center text-sm text-tx-gray-dark">No pending requests.</p>
      ) : (
        <ul className="mt-4 space-y-4">
          {orders.map((o) => (
            <li key={o.id} className="flex items-center gap-3">
              <CategoryIcon name={o.categoryName} />
              <Link
                href={`/provider/orders/${o.id}`}
                className="flex-1 text-tx-navy hover:underline"
              >
                {o.categoryName}
              </Link>
              <AcceptOrderButton orderId={o.id} className="w-28 shrink-0" />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SuggestedOrder({ order }: { order: OrderCard | null }) {
  return (
    <section className={card}>
      <h2 className="text-2xl font-bold text-tx-navy">Suggested Order</h2>
      {order ? (
        <>
          <p className="mt-4 text-lg font-bold text-tx-navy">
            {order.categoryName} - {money(order.price)}
          </p>
          <p className="mt-3 text-sm text-tx-black">
            {order.description ?? "No description provided."}
          </p>
          <div className="mt-6 flex items-start gap-3">
            <Link
              href={`/provider/orders/${order.id}`}
              className="flex-1 rounded-full border border-tx-navy px-4 py-2.5 text-center text-sm font-semibold text-tx-navy transition hover:bg-tx-canvas"
            >
              View details
            </Link>
            <AcceptOrderButton orderId={order.id} size="lg" className="flex-1" />
          </div>
        </>
      ) : (
        <p className="mt-4 text-sm text-tx-gray-dark">No suggested orders right now.</p>
      )}
    </section>
  );
}

function VerificationPendingModal() {
  return (
    <div className="absolute inset-0 z-10 flex items-start justify-center bg-white/70 p-4 pt-20 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-xl" role="dialog" aria-modal="true">
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-2xl font-bold text-tx-navy">Verification Pending</h2>
          <Image
            src="/lock.png"
            alt=""
            width={56}
            height={56}
            className="h-14 w-14 shrink-0 object-contain"
          />
        </div>
        <p className="mt-4 text-sm text-tx-black">
          We are reviewing your profile and documents to ensure a safe community. This usually
          takes 24 to 48 hours.
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <button type="button" className="rounded-lg bg-tx-sky px-4 py-2.5 text-sm font-semibold text-white">
            Learn How it works
          </button>
          <button
            type="button"
            className="rounded-lg border border-tx-navy px-4 py-2.5 text-sm font-semibold text-tx-navy"
          >
            Contact Support
          </button>
        </div>
      </div>
    </div>
  );
}

async function DashboardContent() {
  await connection();
  const { provider } = await requireProvider();
  const data = await getDashboardData(provider.id);
  const isApproved = provider.verificationStatus === "APPROVED";

  return (
    <>
      <h1 className="text-4xl font-bold text-tx-navy">Dashboard</h1>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <WeeklyEarnings weekly={data.weekly} total={data.weeklyTotal} todayIndex={data.todayIndex} />
        <RecentReview review={data.review} />
        <ActiveRequests orders={data.activeRequests} />
        <SuggestedOrder order={data.suggested} />
      </div>

      {!isApproved && <VerificationPendingModal />}
    </>
  );
}

export default function ProviderDashboardPage() {
  return (
    <Suspense fallback={<h1 className="text-4xl font-bold text-tx-navy">Dashboard</h1>}>
      <DashboardContent />
    </Suspense>
  );
}