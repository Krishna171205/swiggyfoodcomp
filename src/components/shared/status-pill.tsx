import { Badge, type Tone } from "@/components/ui/badge";
import { statusLabel } from "@/lib/order-state";
import { DELIVERY_STATUS_LABEL, type DeliveryStatus, type Fulfilment, type OrderStatus } from "@/lib/constants";

const ORDER_TONE: Record<OrderStatus, Tone> = {
  placed: "warning",
  accepted: "info",
  preparing: "brand",
  ready: "success",
  out_for_delivery: "brand",
  completed: "neutral",
  cancelled: "danger",
};

export function OrderStatusPill({ status, fulfilment }: { status: OrderStatus; fulfilment: Fulfilment }) {
  return (
    <Badge tone={ORDER_TONE[status]} dot={!["completed", "cancelled"].includes(status)}>
      {statusLabel(status, fulfilment)}
    </Badge>
  );
}

const DELIVERY_TONE: Record<DeliveryStatus, Tone> = {
  assigned: "warning",
  accepted: "info",
  at_merchant: "info",
  picked_up: "brand",
  en_route: "brand",
  at_customer: "brand",
  delivered: "success",
  declined: "neutral",
  cancelled: "danger",
  failed: "danger",
};

export function DeliveryStatusPill({ status }: { status: DeliveryStatus }) {
  return (
    <Badge tone={DELIVERY_TONE[status]} dot={!["delivered", "declined", "cancelled", "failed"].includes(status)}>
      {DELIVERY_STATUS_LABEL[status]}
    </Badge>
  );
}
