import React, { useMemo, useState, useRef, useEffect } from "react";
import {
  User,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  Phone,
  MapPin,
  Boxes,
  ChevronDown,
  Map as MapIcon,
  Maximize2,
  X,
  Loader2,
  Eye,
  Package,
} from "lucide-react";
import type { Route, Stop, Driver } from "./types";
import { deliveryApi } from "../api/deliveryApi";

interface RouteCustomersPanelProps {
  route: Route;
  drivers: Driver[];
  selectedStopId: string | null;
  onSelectStop: (stop: Stop) => void;
  onStatusChange: (stop: Stop, newStatus: string) => Promise<void>;
  onOpenDeliveryBottles: (stop: Stop) => void;
  updatingStopOrderId: string | null;
  isLoadingDetail: boolean;
  showMap: boolean;
  onToggleMap: () => void;
  onCloseRoute: () => void;
  isAuthorized: boolean;
  onRefreshRoute: () => Promise<void>;
  getStatusBadgeStyle: (status?: string) => string;
  getTripStatusLabel: (route: Route) => { text: string; style: string };
}

const ORDER_STATUS_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "dispatched", label: "Dispatched" },
  { value: "in_transit", label: "In Transit" },
  { value: "delivered", label: "Delivered" },
  { value: "undelivered", label: "Undelivered" },
  { value: "cancelled", label: "Cancelled" },
];

const formatQty = (qty: number): string => {
  const n = Number(qty);
  if (Number.isNaN(n)) return String(qty);
  return Number.isInteger(n) ? String(n) : String(parseFloat(n.toFixed(2)));
};

const RouteCustomersPanel: React.FC<RouteCustomersPanelProps> = ({
  route,
  drivers,
  selectedStopId,
  onSelectStop,
  onStatusChange,
  onOpenDeliveryBottles,
  updatingStopOrderId,
  isLoadingDetail,
  showMap,
  onToggleMap,
  onCloseRoute,
  isAuthorized,
  onRefreshRoute,
  getStatusBadgeStyle,
  getTripStatusLabel,
}) => {
  const [customerSearch, setCustomerSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "delivered" | "undelivered">("all");
  const [isEditingDriver, setIsEditingDriver] = useState(false);
  const [isAssignDriverDropdownOpen, setIsAssignDriverDropdownOpen] = useState(false);
  const [localAdditionalDrivers, setLocalAdditionalDrivers] = useState<number[]>(route.additional_drivers || []);
  const assignDriverDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLocalAdditionalDrivers(route.additional_drivers || []);
    setIsEditingDriver(false);
    setCustomerSearch("");
    setStatusFilter("all");
  }, [route.id]);

  useEffect(() => {
    setLocalAdditionalDrivers(route.additional_drivers || []);
  }, [route.additional_drivers]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (assignDriverDropdownRef.current && !assignDriverDropdownRef.current.contains(event.target as Node)) {
        setIsAssignDriverDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const summary = useMemo(() => {
    const stops = route.stops || [];
    let delivered = 0;
    let undelivered = 0;
    let pending = 0;
    let totalUnits = 0;

    stops.forEach((s) => {
      const st = (s.order_status || "pending").toLowerCase();
      if (st === "delivered") delivered += 1;
      else if (st === "undelivered" || st === "cancelled") undelivered += 1;
      else pending += 1;

      if (s.product_list) {
        totalUnits += s.product_list.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
      }
    });

    return {
      totalStops: stops.length,
      delivered,
      undelivered,
      pending,
      totalUnits: Number.isInteger(totalUnits) ? totalUnits : parseFloat(totalUnits.toFixed(2)),
    };
  }, [route.stops]);

  const filteredStops = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return (route.stops || []).filter((stop) => {
      const st = (stop.order_status || "pending").toLowerCase();
      if (statusFilter === "delivered" && st !== "delivered") return false;
      if (statusFilter === "undelivered" && st !== "undelivered" && st !== "cancelled") return false;
      if (statusFilter === "pending" && (st === "delivered" || st === "undelivered" || st === "cancelled")) {
        return false;
      }

      if (!q) return true;
      const matchesName = (stop.customer_name || "").toLowerCase().includes(q);
      const matchesPhone = (stop.customer_phone || "").toLowerCase().includes(q);
      const matchesAddr = (stop.address || "").toLowerCase().includes(q);
      const matchesProduct = (stop.product_list || []).some((p) =>
        (p.product_name || "").toLowerCase().includes(q),
      );
      return matchesName || matchesPhone || matchesAddr || matchesProduct;
    });
  }, [route.stops, customerSearch, statusFilter]);

  const tripBadge = getTripStatusLabel(route);
  const isTripActive =
    route.status === "started" ||
    route.status === "in_progress" ||
    route.status === "in_transit" ||
    route.status === "active";
  const primaryDriverObj = drivers.find((d) => d.user === route.driver);

  return (
    <div className="flex-1 min-w-0 bg-white flex flex-col overflow-hidden text-left">
      {/* Top Route & Driver Header */}
      <div className="p-4 sm:p-5 border-b border-silver/40 bg-silver/5 space-y-3 shrink-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-black uppercase tracking-widest text-primary bg-primary/10 px-2 py-0.5 rounded-md">
                {route.delivery_date}
              </span>
              <span className={`text-[9px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-lg border flex items-center gap-1.5 ${tripBadge.style}`}>
                {isTripActive && (
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                )}
                {tripBadge.text}
              </span>
            </div>
            <h3 className="text-base font-black text-charcoal tracking-tight mt-1.5 truncate" title={route.name}>
              {route.name}
            </h3>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isTripActive && !route.is_completed && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await deliveryApi.startTrip(route.id);
                    await onRefreshRoute();
                  } catch (err) {
                    alert("Failed to start trip: " + (err as any).message);
                  }
                }}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-black uppercase tracking-wider shadow-xs transition-all cursor-pointer"
              >
                Start Trip
              </button>
            )}
            <button
              type="button"
              onClick={onToggleMap}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all cursor-pointer ${
                showMap
                  ? "bg-primary/10 border-primary/25 text-primary hover:bg-primary/15"
                  : "bg-white border-silver/60 text-charcoal/70 hover:text-primary hover:border-primary/30"
              }`}
              title={showMap ? "Expand customer list (hide map)" : "Show route map"}
            >
              {showMap ? <Maximize2 className="w-3.5 h-3.5" /> : <MapIcon className="w-3.5 h-3.5" />}
              <span>{showMap ? "Expand List" : "Show Map"}</span>
            </button>
            <button
              type="button"
              onClick={onCloseRoute}
              className="p-1.5 rounded-xl bg-white border border-silver/50 text-charcoal/40 hover:text-charcoal hover:bg-silver/15 transition-colors cursor-pointer"
              title="Close route panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Driver Assignment Row */}
        <div className="bg-white border border-silver/45 rounded-2xl p-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 bg-primary/10 text-primary rounded-xl shrink-0">
                <User className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-black text-charcoal truncate">
                    {route.driver_name || "Unassigned Driver"}
                  </span>
                  {primaryDriverObj && (
                    <span className="text-[10px] font-semibold text-charcoal/50">
                      ({primaryDriverObj.vehicle_type} — {primaryDriverObj.vehicle_plate})
                    </span>
                  )}
                </div>
                {route.additional_driver_names && route.additional_driver_names.length > 0 && (
                  <div className="flex items-center gap-1 flex-wrap mt-1">
                    <span className="text-[9px] font-black uppercase text-charcoal/40">Backup:</span>
                    {route.additional_driver_names.map((name, i) => (
                      <span
                        key={i}
                        className="px-1.5 py-0.5 bg-amber-500/10 border border-amber-500/20 text-amber-800 text-[9px] font-bold rounded-md"
                      >
                        {name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {isAuthorized && (
              <button
                type="button"
                onClick={() => setIsEditingDriver(!isEditingDriver)}
                className="text-[10px] font-black text-primary hover:underline uppercase tracking-wide cursor-pointer shrink-0"
              >
                {isEditingDriver ? "Cancel" : "Change Driver"}
              </button>
            )}
          </div>

          {isEditingDriver && (
            <div className="mt-3 pt-3 border-t border-silver/30 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="text-[10px] font-bold text-charcoal/50 block mb-1">Primary Driver:</span>
                <div className="relative" ref={assignDriverDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setIsAssignDriverDropdownOpen(!isAssignDriverDropdownOpen)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 bg-primary/5 hover:bg-primary/10 rounded-xl border border-primary/15 transition-all cursor-pointer text-left"
                  >
                    <span className="text-xs font-bold text-primary truncate">
                      {primaryDriverObj
                        ? `${primaryDriverObj.full_name} (${primaryDriverObj.vehicle_plate})`
                        : "Select primary driver..."}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-primary/60 transition-transform shrink-0 ${
                        isAssignDriverDropdownOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {isAssignDriverDropdownOpen && (
                    <div className="absolute left-0 mt-1.5 w-full bg-white border border-silver/50 rounded-2xl shadow-xl py-2 z-50">
                      <div className="max-h-52 overflow-y-auto custom-scrollbar">
                        {drivers.map((d) => {
                          const isActive = d.user === route.driver;
                          return (
                            <button
                              key={d.id}
                              type="button"
                              onClick={async () => {
                                setIsAssignDriverDropdownOpen(false);
                                try {
                                  await deliveryApi.updateRoute(route.id, { driver: d.user });
                                  await onRefreshRoute();
                                } catch (err) {
                                  alert("Failed to update driver: " + (err as any).message);
                                }
                              }}
                              className={`w-full flex items-center justify-between px-3.5 py-2 text-xs text-left font-bold transition-all ${
                                isActive
                                  ? "text-primary bg-primary/5 border-l-2 border-primary"
                                  : "text-charcoal/70 hover:text-charcoal hover:bg-silver/10 border-l-2 border-transparent"
                              }`}
                            >
                              <span className="truncate">
                                {d.full_name} ({d.vehicle_type} - {d.vehicle_plate})
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-charcoal/50 block mb-1">Backup Drivers:</span>
                <div className="max-h-24 overflow-y-auto space-y-1 custom-scrollbar pr-1">
                  {drivers
                    .filter((d) => d.user !== route.driver)
                    .map((d) => {
                      const isChecked = localAdditionalDrivers.includes(d.user);
                      return (
                        <label
                          key={d.id}
                          className="flex items-center gap-2 text-xs font-semibold text-charcoal cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={async (e) => {
                              let next = [...localAdditionalDrivers];
                              if (e.target.checked) next.push(d.user);
                              else next = next.filter((id) => id !== d.user);
                              setLocalAdditionalDrivers(next);
                              try {
                                await deliveryApi.updateRoute(route.id, { additional_drivers: next });
                                await onRefreshRoute();
                              } catch (err) {
                                alert("Failed to update backup drivers: " + (err as any).message);
                                setLocalAdditionalDrivers(route.additional_drivers || []);
                              }
                            }}
                            className="rounded text-primary focus:ring-primary/30 w-3.5 h-3.5 border-silver/60"
                          />
                          <span className="truncate">{d.full_name}</span>
                        </label>
                      );
                    })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Summary KPI Chips & Search/Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="px-2.5 py-1 rounded-xl bg-white border border-silver/50 text-[10px] font-black text-charcoal">
            {summary.totalStops} Customers
          </div>
          <div className="px-2.5 py-1 rounded-xl bg-primary/10 border border-primary/20 text-[10px] font-black text-primary flex items-center gap-1">
            <Package className="w-3 h-3" />
            {summary.totalUnits} Total Qty
          </div>
          <div className="px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-[10px] font-black text-emerald-700 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            {summary.delivered} Delivered
          </div>
          <div className="px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-[10px] font-black text-amber-700 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {summary.pending} Pending
          </div>
          {summary.undelivered > 0 && (
            <div className="px-2.5 py-1 rounded-xl bg-rose-50 border border-rose-200 text-[10px] font-black text-rose-700 flex items-center gap-1">
              <XCircle className="w-3 h-3" />
              {summary.undelivered} Undelivered
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-charcoal/35" />
            <input
              type="text"
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Search customer, phone, address, or product..."
              className="w-full pl-8 pr-3 py-2 bg-white border border-silver/50 rounded-xl text-xs font-bold text-charcoal focus:outline-none focus:border-primary/40"
            />
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {(["all", "pending", "delivered", "undelivered"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all cursor-pointer ${
                  statusFilter === tab
                    ? "bg-primary text-white border-primary shadow-xs"
                    : "bg-white border-silver/50 text-charcoal/60 hover:border-primary/30"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Customer List */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-2.5">
        {isLoadingDetail && route.stops.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 gap-2 text-charcoal/50">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <span className="text-xs font-bold">Loading customers for this route...</span>
          </div>
        ) : filteredStops.length === 0 ? (
          <div className="p-10 text-center border border-dashed border-silver/50 rounded-2xl text-xs font-bold text-charcoal/40">
            No matching customers found on this route.
          </div>
        ) : (
          filteredStops.map((stop, idx) => {
            const isSelected = selectedStopId === stop.id;
            const statusVal = (stop.order_status || "pending").toLowerCase();
            const isUpdating = updatingStopOrderId === stop.order;
            const seqNum = stop.sequence_number || idx + 1;
            const stopTotalQty = (stop.product_list || []).reduce(
              (sum, it) => sum + Number(it.quantity || 0),
              0,
            );

            return (
              <div
                key={stop.id || idx}
                onClick={() => onSelectStop(stop)}
                className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col gap-3 ${
                  isSelected
                    ? "border-primary bg-primary/[0.03] ring-1 ring-primary/20 shadow-sm"
                    : "border-silver/50 bg-white hover:border-primary/30 hover:bg-silver/[0.03]"
                }`}
              >
                {/* Row Top: Sequence, Customer Info & Status Changer */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div
                      className={`w-7 h-7 rounded-xl flex items-center justify-center font-black text-xs shrink-0 mt-0.5 ${
                        statusVal === "delivered"
                          ? "bg-emerald-100 text-emerald-700 border border-emerald-200"
                          : statusVal === "undelivered" || statusVal === "cancelled"
                          ? "bg-rose-100 text-rose-700 border border-rose-200"
                          : isSelected
                          ? "bg-primary text-white"
                          : "bg-silver/30 text-charcoal/70"
                      }`}
                    >
                      {seqNum}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-black text-charcoal truncate">
                          {stop.customer_name || `Customer #${seqNum}`}
                        </h4>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${getStatusBadgeStyle(
                            stop.order_status,
                          )}`}
                        >
                          {stop.order_status || "Pending"}
                        </span>
                        {stop.subscription_details && (
                          <span className="px-2 py-0.5 rounded-md text-[9px] font-bold bg-primary/10 text-primary">
                            {stop.subscription_details.frequency}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-charcoal/55 font-medium mt-1">
                        {stop.customer_phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3 text-primary/50" />
                            {stop.customer_phone}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 truncate max-w-md">
                          <MapPin className="w-3 h-3 text-primary/50 shrink-0" />
                          <span className="truncate">{stop.address || "No address"}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Delivery Status Control */}
                  <div
                    className="flex items-center gap-1.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="relative">
                      <select
                        value={
                          ORDER_STATUS_OPTIONS.some((o) => o.value === statusVal)
                            ? statusVal
                            : "pending"
                        }
                        disabled={isUpdating}
                        onChange={(e) => onStatusChange(stop, e.target.value)}
                        aria-label={`Change delivery status for ${stop.customer_name}`}
                        className="pl-2.5 pr-6 py-1.5 bg-white border border-silver/60 hover:border-primary/40 rounded-xl text-[11px] font-black text-charcoal focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer disabled:opacity-50"
                      >
                        {ORDER_STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      {isUpdating && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-primary absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      )}
                    </div>

                    {statusVal !== "delivered" && (
                      <button
                        type="button"
                        onClick={() => onOpenDeliveryBottles(stop)}
                        disabled={isUpdating}
                        title="Confirm Delivery with Bottle Reconciliation"
                        className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50"
                      >
                        <Boxes className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Deliver</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onSelectStop(stop)}
                      title="Inspect stop details & POD"
                      className="p-1.5 rounded-xl border border-silver/50 bg-silver/10 hover:bg-primary/10 hover:text-primary text-charcoal/50 transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Row Bottom: Products & Quantities */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-silver/30">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {stop.product_list && stop.product_list.length > 0 ? (
                      stop.product_list.map((item) => (
                        <span
                          key={item.product_id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-silver/15 border border-silver/40 text-[11px] font-bold text-charcoal"
                        >
                          <span className="font-mono font-black text-primary">
                            {formatQty(item.quantity)}×
                          </span>
                          <span>{item.product_name}</span>
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] font-semibold text-charcoal/40">No items</span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-[11px] font-bold text-charcoal/60 shrink-0">
                    <span>
                      Qty: <strong className="text-charcoal">{formatQty(stopTotalQty)}</strong>
                    </span>
                    {stop.order_total !== undefined && stop.order_total !== null && (
                      <span>
                        ₹<strong className="text-charcoal">{Number(stop.order_total).toFixed(0)}</strong>
                      </span>
                    )}
                    {stop.delivered_at && (
                      <span className="text-[10px] text-emerald-700 font-bold">
                        {new Date(stop.delivered_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default RouteCustomersPanel;
