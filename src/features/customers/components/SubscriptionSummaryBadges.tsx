import React from "react";
import { Repeat, PauseCircle } from "lucide-react";
import type { CustomerSubscriptionSummary } from "./types";

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const formatSubscriptionFrequency = (sub: CustomerSubscriptionSummary): string => {
  switch (sub.frequency) {
    case "daily":
      return "Daily";
    case "alternate":
      return "Alternate Days";
    case "weekdays":
      return "Mon–Fri";
    case "weekends":
      return "Sat–Sun";
    case "custom": {
      const days = (sub.custom_days || [])
        .filter((d) => d >= 0 && d < WEEKDAY_LABELS.length)
        .sort((a, b) => a - b)
        .map((d) => WEEKDAY_LABELS[d]);
      return days.length > 0 ? `Custom (${days.join(", ")})` : "Custom Days";
    }
    default:
      return sub.frequency_display || sub.frequency;
  }
};

const getFrequencyBadgeClass = (frequency: CustomerSubscriptionSummary["frequency"]) => {
  switch (frequency) {
    case "daily":
      return "bg-emerald-50 text-emerald-700 border-emerald-200/80";
    case "alternate":
      return "bg-sky-50 text-sky-700 border-sky-200/80";
    case "weekdays":
    case "weekends":
      return "bg-violet-50 text-violet-700 border-violet-200/80";
    case "custom":
      return "bg-amber-50 text-amber-700 border-amber-200/80";
    default:
      return "bg-primary/10 text-primary border-primary/20";
  }
};

interface SubscriptionSummaryBadgesProps {
  subscriptions?: CustomerSubscriptionSummary[];
  compact?: boolean;
  showEmpty?: boolean;
}

export const SubscriptionSummaryBadges: React.FC<SubscriptionSummaryBadgesProps> = ({
  subscriptions,
  compact = false,
  showEmpty = false,
}) => {
  if (!subscriptions || subscriptions.length === 0) {
    if (!showEmpty) return null;
    return (
      <span className="text-xs font-bold text-charcoal/30">
        No active plan
      </span>
    );
  }

  return (
    <div className={compact ? "space-y-1.5" : "space-y-2"}>
      {subscriptions.map((sub) => {
        const isPaused = sub.is_paused || sub.status === "paused";
        const freqText = formatSubscriptionFrequency(sub);
        const itemsText =
          sub.items && sub.items.length > 0
            ? sub.items
                .map((it) => `${it.quantity_display || it.quantity} × ${it.product_name}`)
                .join(", ")
            : "No items";

        if (compact) {
          return (
            <div key={sub.id} className="flex flex-col gap-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border ${getFrequencyBadgeClass(
                    sub.frequency,
                  )}`}
                >
                  <Repeat className="w-2.5 h-2.5 shrink-0" />
                  {freqText}
                </span>
                {isPaused && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase bg-amber-100 text-amber-800 border border-amber-200">
                    <PauseCircle className="w-2.5 h-2.5" />
                    Paused
                  </span>
                )}
              </div>
              <p className="text-[11px] font-bold text-charcoal/80 leading-snug">
                {itemsText}
              </p>
            </div>
          );
        }

        return (
          <div
            key={sub.id}
            className={`p-2.5 rounded-xl border text-xs ${
              isPaused
                ? "bg-amber-50/60 border-amber-200/80"
                : "bg-primary/[0.03] border-primary/15"
            }`}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap mb-1.5">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border ${getFrequencyBadgeClass(
                  sub.frequency,
                )}`}
              >
                <Repeat className="w-3 h-3 shrink-0" />
                {freqText}
              </span>
              {isPaused && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-black uppercase bg-amber-100 text-amber-800 border border-amber-200">
                  <PauseCircle className="w-3 h-3" />
                  Paused
                </span>
              )}
            </div>
            {sub.items && sub.items.length > 0 ? (
              <div className="space-y-0.5">
                {sub.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 text-[11px] font-bold text-charcoal/80"
                  >
                    <span className="truncate">{item.product_name}</span>
                    <span className="shrink-0 px-1.5 py-0.5 rounded bg-white border border-silver/50 font-mono text-[10px] font-black text-primary">
                      Qty: {item.quantity_display || item.quantity}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-charcoal/40 font-medium">No items configured</p>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default SubscriptionSummaryBadges;

