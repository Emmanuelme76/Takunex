import { AlertIcon, CheckIcon } from "./icons";

type Status = "PENDING" | "ACCEPTED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

interface Props {
  status: Status;
  paymentDeclined?: boolean;
}

export function StatusBadge({ status, paymentDeclined = false }: Props) {
  const base = "inline-flex items-center gap-2 rounded-lg px-3 py-1 text-sm font-bold";

  if (paymentDeclined) {
    return (
      <span className={`${base} bg-tx-error/15 text-tx-error`}>
        <AlertIcon className="h-4 w-4" />
        Payment Declined
      </span>
    );
  }

  switch (status) {
    case "COMPLETED":
      return (
        <span className={`${base} bg-tx-success/20 text-tx-success`}>
          <CheckIcon className="h-4 w-4" />
          Order complete
        </span>
      );
    case "IN_PROGRESS":
    case "ACCEPTED":
      return <span className={`${base} bg-tx-sky/25 text-tx-teal`}>In Progress</span>;
    case "CANCELLED":
      return <span className={`${base} bg-tx-gray-light text-tx-navy`}>Cancelled</span>;
    default:
      return <span className={`${base} bg-tx-star/30 text-tx-navy`}>Pending</span>;
  }
}