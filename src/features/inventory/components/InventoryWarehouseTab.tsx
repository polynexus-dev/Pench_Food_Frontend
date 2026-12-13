import React, { useState, useEffect, useMemo } from "react";
import type {
  Warehouse as WarehouseType,
  CreateWarehousePayload,
  RawMaterial,
  WarehouseForecastItem,
  StockMovementItem,
} from "./types";
import { inventoryApi } from "../api/inventoryApi";
import { driverApi } from "../../drivers/api/driverApi";
import type { Driver } from "../../drivers/components/types";
import { useAuthStore } from "../../../store/useAuthStore";
import {
  Search,
  Grid,
  List,
  MapPin,
  AlertCircle,
  RefreshCw,
  Building2,
  Plus,
  X,
  Check,
  History,
  TrendingUp,
  AlertTriangle,
  ArrowDownToLine,
  Sliders,
  Clock,
  User,
  Pencil,
  Trash2,
  UserPlus,
  UserMinus,
  PackageCheck,
} from "lucide-react";

const apiErrorMessage = (err: any, fallback: string): string => {
  const data = err?.response?.data;
  if (typeof data?.detail === "string") return data.detail;
  if (typeof data?.error === "string") return data.error;
  if (data && typeof data === "object") {
    const firstKey = Object.keys(data)[0];
    const firstVal = data[firstKey];
    if (Array.isArray(firstVal) && firstVal.length > 0) return `${firstKey}: ${firstVal[0]}`;
    if (typeof firstVal === "string") return `${firstKey}: ${firstVal}`;
  }
  return err?.message || fallback;
};

const InventoryWarehouseTab: React.FC = () => {
  const tenant = useAuthStore((state) => state.tenant) || "nagpur";

  const [warehouses, setWarehouses] = useState<WarehouseType[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [listError, setListError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");

  // Selected Warehouse Master-Detail Controls
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [forecast, setForecast] = useState<WarehouseForecastItem[]>([]);
  const [history, setHistory] = useState<StockMovementItem[]>([]);
  const [activeDetailTab, setActiveDetailTab] = useState<"forecast" | "history" | "drivers">("forecast");
  const [forecastSearch, setForecastSearch] = useState<string>("");
  const [ledgerFilter, setLedgerFilter] = useState<"all" | "inbound" | "outbound" | "adjustment">("all");

  // Drivers for assignment
  const [allDrivers, setAllDrivers] = useState<Driver[]>([]);
  const [assignDriverId, setAssignDriverId] = useState<string>("");
  const [isDriverActionLoading, setIsDriverActionLoading] = useState<boolean>(false);
  const [driverError, setDriverError] = useState<string | null>(null);

  // Stock Adjustment Dialog States
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState<boolean>(false);
  const [adjustType, setAdjustType] = useState<"inbound" | "adjustment">("inbound");
  const [adjustProduct, setAdjustProduct] = useState<string>("");
  const [adjustQuantity, setAdjustQuantity] = useState<string>("");
  const [adjustReorderLevel, setAdjustReorderLevel] = useState<string>("");
  const [adjustReference, setAdjustReference] = useState<string>("");
  const [adjustNotes, setAdjustNotes] = useState<string>("");
  const [isAdjustSubmitting, setIsAdjustSubmitting] = useState<boolean>(false);
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [adjustSuccess, setAdjustSuccess] = useState<string | null>(null);
  const [rawMaterials, setRawMaterials] = useState<RawMaterial[]>([]);

  // Warehouse Create / Edit Modal States
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingWarehouse, setEditingWarehouse] = useState<WarehouseType | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    address: "",
    longitude: "79.0882",
    latitude: "21.1458",
    is_active: true,
  });

  const openCreateModal = () => {
    setEditingWarehouse(null);
    setSubmitError(null);
    setSuccessMessage(null);
    setFormData({
      name: "",
      address: "",
      longitude: "79.0882",
      latitude: "21.1458",
      is_active: true,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (wh: WarehouseType) => {
    const coords = wh.location?.coordinates;
    const lat = wh.latitude ?? (coords ? coords[1] : null) ?? 21.1458;
    const lng = wh.longitude ?? (coords ? coords[0] : null) ?? 79.0882;
    setEditingWarehouse(wh);
    setSubmitError(null);
    setSuccessMessage(null);
    setFormData({
      name: wh.name || "",
      address: wh.address || "",
      longitude: String(lng),
      latitude: String(lat),
      is_active: wh.is_active,
    });
    setIsModalOpen(true);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    if (type === "checkbox") {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData((prev) => ({ ...prev, [name]: checked }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.address.trim()) {
      setSubmitError("Warehouse Name and Physical Address are required.");
      return;
    }

    const lng = parseFloat(formData.longitude);
    const lat = parseFloat(formData.latitude);
    if (isNaN(lng) || isNaN(lat)) {
      setSubmitError("Please provide valid Latitude and Longitude coordinates.");
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    setSuccessMessage(null);

    const payload: CreateWarehousePayload = {
      name: formData.name.trim(),
      address: formData.address.trim(),
      latitude: lat,
      longitude: lng,
      is_active: formData.is_active,
      location: {
        type: "Point",
        coordinates: [lng, lat],
      },
    };

    try {
      if (editingWarehouse) {
        const updated = await inventoryApi.updateWarehouse(editingWarehouse.id, payload);
        setSuccessMessage("Warehouse hub updated successfully.");
        setWarehouses((prev) => prev.map((w) => (w.id === updated.id ? { ...w, ...updated } : w)));
        if (selectedWarehouseId === updated.id) {
          fetchWarehouseDetails(updated.id);
        }
      } else {
        const created = await inventoryApi.createWarehouse(payload);
        setSuccessMessage("Warehouse hub created successfully.");
        await fetchWarehouses(true);
        setSelectedWarehouseId(created.id);
      }

      setTimeout(() => {
        setIsModalOpen(false);
        setEditingWarehouse(null);
        setSuccessMessage(null);
      }, 900);
    } catch (err: any) {
      setSubmitError(apiErrorMessage(err, "Failed to save warehouse hub. Please try again."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteWarehouse = async (wh: WarehouseType) => {
    if (!window.confirm(`Delete warehouse "${wh.name}"? This cannot be undone.`)) return;
    setIsDeletingId(wh.id);
    try {
      await inventoryApi.deleteWarehouse(wh.id);
      setWarehouses((prev) => prev.filter((w) => w.id !== wh.id));
      if (selectedWarehouseId === wh.id) {
        setSelectedWarehouseId(null);
      }
    } catch (err: any) {
      alert(apiErrorMessage(err, "Could not delete warehouse. Ensure no active dependencies exist."));
    } finally {
      setIsDeletingId(null);
    }
  };

  const fetchWarehouses = async (silent = false) => {
    if (!silent) setIsLoading(true);
    setListError(null);
    try {
      const data = await inventoryApi.getWarehouses();
      setWarehouses(data);
      // Auto-select the first warehouse on initial load if none is selected
      if (!selectedWarehouseId && data.length > 0) {
        setSelectedWarehouseId(data[0].id);
      }
    } catch (err: any) {
      console.error("Failed to fetch warehouses:", err);
      setListError(apiErrorMessage(err, "Failed to load warehouse locations from server."));
      setWarehouses([]);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchWarehouseDetails = async (whId: string) => {
    setIsDetailLoading(true);
    setDetailError(null);
    try {
      const [forecastResponse, historyResponse, warehouseResponse] = await Promise.all([
        inventoryApi.getWarehouseForecast(whId),
        inventoryApi.getWarehouseHistory(whId),
        inventoryApi.getWarehouseById(whId),
      ]);

      setForecast(Array.isArray(forecastResponse?.forecast) ? forecastResponse.forecast : []);
      setHistory(Array.isArray(historyResponse) ? historyResponse : []);

      if (warehouseResponse) {
        setWarehouses((prev) =>
          prev.map((w) => (w.id === whId ? { ...w, ...warehouseResponse } : w)),
        );
      }
    } catch (err: any) {
      console.error("Failed to fetch warehouse details:", err);
      setDetailError(apiErrorMessage(err, "Could not load warehouse forecast and movement ledger."));
      setForecast([]);
      setHistory([]);
    } finally {
      setIsDetailLoading(false);
    }
  };

  const openStockModal = (
    type: "inbound" | "adjustment",
    productId?: string,
    currentReorder?: number,
  ) => {
    const targetProductId = productId || rawMaterials[0]?.id || "";
    const matchingForecast = forecast.find((f) => f.product_id === targetProductId);
    setAdjustType(type);
    setAdjustProduct(targetProductId);
    setAdjustQuantity("");
    setAdjustReorderLevel(
      currentReorder !== undefined
        ? String(currentReorder)
        : matchingForecast
        ? String(matchingForecast.reorder_level)
        : "10",
    );
    setAdjustReference("");
    setAdjustNotes("");
    setAdjustError(null);
    setAdjustSuccess(null);
    setIsAdjustModalOpen(true);
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWarehouseId || !adjustProduct) {
      setAdjustError("Please select a raw material.");
      return;
    }

    const qtyVal = adjustQuantity.trim() === "" ? 0 : parseInt(adjustQuantity, 10);
    const reorderVal =
      adjustReorderLevel.trim() === "" ? undefined : parseInt(adjustReorderLevel, 10);

    if (isNaN(qtyVal)) {
      setAdjustError("Quantity must be a valid integer.");
      return;
    }
    if (qtyVal === 0 && reorderVal === undefined) {
      setAdjustError("Enter a non-zero quantity or a reorder level.");
      return;
    }
    if (adjustType === "inbound" && qtyVal <= 0 && reorderVal === undefined) {
      setAdjustError("Inbound quantity must be a positive integer.");
      return;
    }

    setIsAdjustSubmitting(true);
    setAdjustError(null);
    setAdjustSuccess(null);

    const actualQty = adjustType === "inbound" ? Math.abs(qtyVal) : qtyVal;

    try {
      await inventoryApi.adjustWarehouseStock(selectedWarehouseId, {
        product: adjustProduct,
        quantity: actualQty,
        movement_type: adjustType,
        reorder_level: reorderVal,
        reference: adjustReference.trim() || undefined,
        notes: adjustNotes.trim() || undefined,
      });

      setAdjustSuccess("Stock level updated and logged successfully.");
      await fetchWarehouseDetails(selectedWarehouseId);
      fetchWarehouses(true);

      setTimeout(() => {
        setIsAdjustModalOpen(false);
        setAdjustSuccess(null);
      }, 900);
    } catch (err: any) {
      setAdjustError(apiErrorMessage(err, "Failed to update warehouse stock."));
    } finally {
      setIsAdjustSubmitting(false);
    }
  };

  const handleAssignDriver = async () => {
    if (!selectedWarehouseId || !assignDriverId) return;
    setIsDriverActionLoading(true);
    setDriverError(null);
    try {
      await inventoryApi.reassignDriverWarehouse(assignDriverId, selectedWarehouseId);
      setAssignDriverId("");
      await Promise.all([
        fetchWarehouseDetails(selectedWarehouseId),
        fetchWarehouses(true),
        driverApi.getDrivers().then(setAllDrivers).catch(() => {}),
      ]);
    } catch (err: any) {
      setDriverError(apiErrorMessage(err, "Failed to assign driver to warehouse."));
    } finally {
      setIsDriverActionLoading(false);
    }
  };

  const handleUnassignDriver = async (driverId: string) => {
    if (!selectedWarehouseId) return;
    setIsDriverActionLoading(true);
    setDriverError(null);
    try {
      await inventoryApi.reassignDriverWarehouse(driverId, null);
      await Promise.all([
        fetchWarehouseDetails(selectedWarehouseId),
        fetchWarehouses(true),
        driverApi.getDrivers().then(setAllDrivers).catch(() => {}),
      ]);
    } catch (err: any) {
      setDriverError(apiErrorMessage(err, "Failed to unassign driver from warehouse."));
    } finally {
      setIsDriverActionLoading(false);
    }
  };

  useEffect(() => {
    setSelectedWarehouseId(null);
    fetchWarehouses();
    inventoryApi.getRawMaterials().then(setRawMaterials).catch(() => {});
    driverApi.getDrivers().then(setAllDrivers).catch(() => {});
  }, [tenant]);

  useEffect(() => {
    if (selectedWarehouseId) {
      fetchWarehouseDetails(selectedWarehouseId);
    }
  }, [selectedWarehouseId]);

  // Load Leaflet assets dynamically from CDN
  const [mapLoaded, setMapLoaded] = useState<boolean>(false);
  const mapRef = React.useRef<any>(null);
  const markerRef = React.useRef<any>(null);

  useEffect(() => {
    if (!(window as any).L) {
      const cssLink = document.createElement("link");
      cssLink.rel = "stylesheet";
      cssLink.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(cssLink);

      const jsScript = document.createElement("script");
      jsScript.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
      jsScript.async = true;
      jsScript.onload = () => setMapLoaded(true);
      document.body.appendChild(jsScript);
    } else {
      setMapLoaded(true);
    }
  }, []);

  // Initialize and handle Leaflet Map lifecycle
  useEffect(() => {
    if (!isModalOpen || !mapLoaded || !(window as any).L) return;

    const timer = setTimeout(() => {
      const L = (window as any).L;
      const mapContainer = document.getElementById("wh-location-map");
      if (!mapContainer) return;

      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }

      const initialLat = parseFloat(formData.latitude) || 21.1458;
      const initialLng = parseFloat(formData.longitude) || 79.0882;

      const map = L.map("wh-location-map", { zoomControl: true }).setView([initialLat, initialLng], 13);

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
      }).addTo(map);

      const customIcon = L.divIcon({
        html: `<div class="flex items-center justify-center w-8 h-8 rounded-full bg-primary/20 border-2 border-primary text-primary shadow-lg">
                 <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3" fill="white"/></svg>
               </div>`,
        className: "custom-map-marker",
        iconSize: [32, 32],
        iconAnchor: [16, 32],
      });

      const marker = L.marker([initialLat, initialLng], { draggable: true, icon: customIcon }).addTo(map);
      mapRef.current = map;
      markerRef.current = marker;

      marker.on("dragend", () => {
        const position = marker.getLatLng();
        setFormData((prev) => ({
          ...prev,
          latitude: position.lat.toFixed(6),
          longitude: position.lng.toFixed(6),
        }));
      });

      map.on("click", (e: any) => {
        const { lat, lng } = e.latlng;
        marker.setLatLng([lat, lng]);
        setFormData((prev) => ({
          ...prev,
          latitude: lat.toFixed(6),
          longitude: lng.toFixed(6),
        }));
      });
    }, 200);

    return () => {
      clearTimeout(timer);
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
  }, [isModalOpen, mapLoaded]);

  useEffect(() => {
    if (!mapRef.current || !markerRef.current) return;
    const lat = parseFloat(formData.latitude);
    const lng = parseFloat(formData.longitude);
    if (!isNaN(lat) && !isNaN(lng)) {
      const currentLatLng = markerRef.current.getLatLng();
      if (currentLatLng.lat.toFixed(6) !== lat.toFixed(6) || currentLatLng.lng.toFixed(6) !== lng.toFixed(6)) {
        markerRef.current.setLatLng([lat, lng]);
        mapRef.current.setView([lat, lng], mapRef.current.getZoom());
      }
    }
  }, [formData.latitude, formData.longitude]);

  const filteredWarehouses = useMemo(() => {
    return warehouses.filter((wh) => {
      const query = searchQuery.toLowerCase().trim();
      const matchName = wh.name.toLowerCase().includes(query);
      const matchAddress = wh.address.toLowerCase().includes(query);
      if (!matchName && !matchAddress) return false;
      if (statusFilter === "active" && !wh.is_active) return false;
      if (statusFilter === "inactive" && wh.is_active) return false;
      return true;
    });
  }, [warehouses, searchQuery, statusFilter]);

  const activeWarehouse = useMemo(() => {
    return warehouses.find((w) => w.id === selectedWarehouseId) || null;
  }, [warehouses, selectedWarehouseId]);

  const forecastStats = useMemo(() => {
    let healthy = 0;
    let warning = 0;
    let critical = 0;
    forecast.forEach((f) => {
      if (f.stock_health === "critical") critical += 1;
      else if (f.stock_health === "warning") warning += 1;
      else healthy += 1;
    });
    return { total: forecast.length, healthy, warning, critical };
  }, [forecast]);

  const filteredForecast = useMemo(() => {
    const q = forecastSearch.trim().toLowerCase();
    if (!q) return forecast;
    return forecast.filter(
      (f) =>
        (f.product_name || "").toLowerCase().includes(q) ||
        (f.product_sku || "").toLowerCase().includes(q),
    );
  }, [forecast, forecastSearch]);

  const filteredHistory = useMemo(() => {
    if (ledgerFilter === "all") return history;
    return history.filter((m) => m.movement_type === ledgerFilter);
  }, [history, ledgerFilter]);

  const unassignedDrivers = useMemo(() => {
    const linkedIds = new Set((activeWarehouse?.drivers || []).map((d) => String(d.id)));
    return allDrivers.filter((d) => !linkedIds.has(String(d.id)));
  }, [allDrivers, activeWarehouse]);

  return (
    <div className="animate-in fade-in duration-300 relative text-left">
      {/* 1. Control Ribbon */}
      <div className="bg-white p-4 rounded-2xl border border-silver/60 shadow-xs mb-6 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-charcoal/40" />
          <input
            type="text"
            placeholder="Search warehouses by name or address..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-8 py-2 bg-silver/20 rounded-xl border-none text-xs text-charcoal font-medium placeholder:text-charcoal/40 focus:ring-2 focus:ring-primary/20 outline-none transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-charcoal/30 hover:text-charcoal text-xs font-bold cursor-pointer"
            >
              &times;
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center bg-silver/20 p-1 rounded-xl border border-silver/40 text-[11px] font-bold text-charcoal/60">
            {(["all", "active", "inactive"] as const).map((statusKey) => (
              <button
                key={statusKey}
                onClick={() => setStatusFilter(statusKey)}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer capitalize ${
                  statusFilter === statusKey
                    ? statusKey === "active"
                      ? "bg-white text-emerald-600 shadow-2xs font-black"
                      : "bg-white text-charcoal shadow-2xs font-black"
                    : "hover:text-charcoal"
                }`}
              >
                {statusKey === "all" ? "All Hubs" : statusKey}
              </button>
            ))}
          </div>

          <div className="flex items-center bg-silver/20 p-1 rounded-xl border border-silver/40">
            <button
              onClick={() => setViewMode("grid")}
              className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                viewMode === "grid" ? "bg-white text-primary shadow-2xs" : "text-charcoal/40 hover:text-charcoal"
              }`}
              title="Card View"
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode("table")}
              className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                viewMode === "table" ? "bg-white text-primary shadow-2xs" : "text-charcoal/40 hover:text-charcoal"
              }`}
              title="Compact List View"
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={() => fetchWarehouses(false)}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-silver/60 rounded-xl text-xs font-bold text-charcoal hover:bg-silver/10 active:scale-95 transition-all shadow-xs disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-primary ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            onClick={openCreateModal}
            className="px-4 py-2 bg-primary text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-xs hover:bg-primary/90 active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[3]" /> Add Warehouse
          </button>
        </div>
      </div>

      {/* Error State */}
      {listError && (
        <div className="mb-6 p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl text-xs font-bold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{listError}</span>
          </div>
          <button
            onClick={() => fetchWarehouses(false)}
            className="px-3 py-1 bg-white border border-rose-200 rounded-lg text-[11px] font-black text-rose-700 hover:bg-rose-100 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* 2. Main Split Layout */}
      {isLoading ? (
        <div className="bg-white rounded-3xl p-16 text-center border border-silver/50 shadow-xs flex flex-col items-center justify-center">
          <div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin mb-4"></div>
          <p className="text-sm font-bold text-charcoal">Loading Warehouse Hubs...</p>
        </div>
      ) : filteredWarehouses.length === 0 ? (
        <div className="bg-white rounded-3xl p-16 text-center border border-silver/50 shadow-xs flex flex-col items-center justify-center">
          <AlertCircle className="w-12 h-12 text-charcoal/20 mb-3" />
          <p className="text-base font-black text-charcoal">No Warehouses Found</p>
          <p className="text-xs text-charcoal/50 max-w-sm mt-1 font-medium">
            {warehouses.length === 0
              ? "Create your first regional distribution hub to manage raw material stock and driver assignments."
              : "Try resetting your search query or switching the status filter."}
          </p>
          {warehouses.length === 0 && (
            <button
              onClick={openCreateModal}
              className="mt-4 px-4 py-2 bg-primary text-white rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add First Warehouse
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col lg:flex-row gap-5 items-start">
          {/* Left Warehouse Sidebar (compact width when hub is selected so forecast table has breathing room) */}
          <div className={`w-full ${selectedWarehouseId ? "lg:w-[270px] xl:w-[290px] shrink-0" : "w-full"} space-y-3`}>
            {viewMode === "grid" ? (
              <div className={`grid grid-cols-1 ${selectedWarehouseId ? "gap-3" : "md:grid-cols-2 lg:grid-cols-3 gap-4"}`}>
                {filteredWarehouses.map((wh) => {
                  const isSelected = wh.id === selectedWarehouseId;
                  const driverCount = wh.drivers?.length ?? wh.drivers_count ?? 0;

                  return (
                    <div
                      key={wh.id}
                      onClick={() => setSelectedWarehouseId(wh.id)}
                      className={`bg-white rounded-2xl border transition-all duration-200 overflow-hidden flex flex-col cursor-pointer group relative ${
                        isSelected
                          ? "border-primary ring-2 ring-primary/15 shadow-md"
                          : "border-silver/60 shadow-2xs hover:border-primary/40 hover:shadow-sm"
                      }`}
                    >
                      <div className={`h-1.5 w-full ${wh.is_active ? "bg-emerald-500" : "bg-silver"}`} />
                      <div className="p-4 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div
                              className={`p-2 rounded-xl border transition-colors ${
                                isSelected
                                  ? "bg-primary/10 border-primary/20 text-primary"
                                  : "bg-silver/20 border-silver/40 text-charcoal/60 group-hover:bg-primary/5 group-hover:text-primary"
                              }`}
                            >
                              <Building2 className="w-4 h-4" />
                            </div>

                            <div className="flex items-center gap-1.5">
                              <span
                                className={`text-[10px] font-black tracking-wider uppercase px-2 py-0.5 rounded-full flex items-center gap-1 ${
                                  wh.is_active
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : "bg-silver/40 text-charcoal/50 border border-silver"
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    wh.is_active ? "bg-emerald-500" : "bg-charcoal/30"
                                  }`}
                                />
                                {wh.is_active ? "Active" : "Inactive"}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditModal(wh);
                                }}
                                title="Edit Warehouse"
                                className="p-1.5 rounded-lg text-charcoal/40 hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <h3 className="text-sm font-black text-charcoal tracking-tight mt-2.5 group-hover:text-primary transition-colors">
                            {wh.name}
                          </h3>

                          <div className="mt-1.5 flex items-start gap-1.5 text-xs text-charcoal/60 font-medium">
                            <MapPin className="w-3.5 h-3.5 text-primary/70 shrink-0 mt-0.5" />
                            <span className="leading-snug text-xs line-clamp-2">{wh.address}</span>
                          </div>
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-silver/40 flex items-center justify-between text-[11px] font-bold text-charcoal/55">
                          <span className="flex items-center gap-1.5">
                            <User className="w-3.5 h-3.5 text-primary/70 shrink-0" />
                            {driverCount} driver{driverCount !== 1 ? "s" : ""}
                          </span>
                          <span className="text-[10px] font-black text-primary/80 uppercase tracking-wider">
                            {isSelected ? "Selected" : "Inspect →"}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-silver/60 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-silver/10 text-[10px] font-black uppercase tracking-wider text-charcoal/40 border-b border-silver/40">
                      <tr>
                        <th className="px-4 py-3">Hub</th>
                        {!selectedWarehouseId && <th className="px-4 py-3">Address</th>}
                        {!selectedWarehouseId && <th className="px-4 py-3 text-center">Drivers</th>}
                        <th className="px-4 py-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-silver/30 text-xs">
                      {filteredWarehouses.map((wh) => {
                        const isSelected = wh.id === selectedWarehouseId;
                        const driverCount = wh.drivers?.length ?? wh.drivers_count ?? 0;
                        return (
                          <tr
                            key={wh.id}
                            onClick={() => setSelectedWarehouseId(wh.id)}
                            className={`transition-colors cursor-pointer ${
                              isSelected ? "bg-primary/5 font-bold" : "hover:bg-silver/10"
                            }`}
                          >
                            <td className="px-4 py-3 font-black text-charcoal flex items-center gap-2">
                              <Building2 className={`w-3.5 h-3.5 shrink-0 ${isSelected ? "text-primary" : "text-charcoal/30"}`} />
                              <span className="truncate">{wh.name}</span>
                            </td>
                            {!selectedWarehouseId && (
                              <td className="px-4 py-3 text-charcoal/70 font-medium max-w-[240px] truncate">
                                {wh.address}
                              </td>
                            )}
                            {!selectedWarehouseId && (
                              <td className="px-4 py-3 text-center font-bold text-charcoal/70">
                                {driverCount}
                              </td>
                            )}
                            <td className="px-4 py-3 text-right">
                              <span
                                className={`inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                                  wh.is_active
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : "bg-silver/40 text-charcoal/50 border border-silver"
                                }`}
                              >
                                {wh.is_active ? "Active" : "Inactive"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Right Detailed Warehouse Workspace */}
          {selectedWarehouseId && activeWarehouse && (
            <div className="w-full lg:flex-1 min-w-0 bg-white rounded-3xl border border-silver/60 shadow-sm overflow-hidden animate-in fade-in duration-200">
              {/* Clean Light Header */}
              <div className="p-5 sm:p-6 border-b border-silver/40 bg-gradient-to-r from-emerald-50/60 via-white to-white">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="p-3 bg-primary/10 border border-primary/20 rounded-2xl text-primary shrink-0">
                      <Building2 className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-black text-lg text-charcoal tracking-tight">
                          {activeWarehouse.name}
                        </h3>
                        <span
                          className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                            activeWarehouse.is_active
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-silver/30 text-charcoal/60 border-silver"
                          }`}
                        >
                          {activeWarehouse.is_active ? "Active Hub" : "Inactive"}
                        </span>
                      </div>
                      <p className="text-xs text-charcoal/60 font-medium mt-1 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span>{activeWarehouse.address}</span>
                      </p>
                      {activeWarehouse.latitude != null && activeWarehouse.longitude != null && (
                        <p className="text-[10px] font-mono text-charcoal/40 mt-0.5">
                          Coordinates: {Number(activeWarehouse.latitude).toFixed(5)},{" "}
                          {Number(activeWarehouse.longitude).toFixed(5)}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Header Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      onClick={() => openStockModal("inbound")}
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-xl flex items-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-95"
                    >
                      <ArrowDownToLine className="w-3.5 h-3.5" />
                      Log Inbound
                    </button>
                    <button
                      onClick={() => openStockModal("adjustment")}
                      className="px-3.5 py-2 bg-white hover:bg-silver/15 text-charcoal border border-silver/60 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
                    >
                      <Sliders className="w-3.5 h-3.5 text-primary" />
                      Adjust Stock
                    </button>
                    <button
                      onClick={() => openEditModal(activeWarehouse)}
                      className="px-3 py-2 bg-white hover:bg-silver/15 text-charcoal border border-silver/60 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer"
                      title="Edit Warehouse Details"
                    >
                      <Pencil className="w-3.5 h-3.5 text-charcoal/60" />
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteWarehouse(activeWarehouse)}
                      disabled={isDeletingId === activeWarehouse.id}
                      className="p-2 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 rounded-xl transition-all cursor-pointer disabled:opacity-50"
                      title="Delete Warehouse"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setSelectedWarehouseId(null)}
                      className="p-2 bg-white hover:bg-silver/20 text-charcoal/50 hover:text-charcoal border border-silver/50 rounded-xl transition-all cursor-pointer"
                      title="Expand Hub Grid"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Detail Sub-tabs */}
              <div className="border-b border-silver/40 bg-silver/5 flex items-center px-5 overflow-x-auto">
                <button
                  onClick={() => setActiveDetailTab("forecast")}
                  className={`py-3.5 px-4 text-xs font-black flex items-center gap-1.5 transition-all relative cursor-pointer whitespace-nowrap ${
                    activeDetailTab === "forecast" ? "text-primary" : "text-charcoal/50 hover:text-charcoal"
                  }`}
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  Stock & 3-Day Forecast
                  {forecastStats.critical > 0 && (
                    <span className="ml-1 px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[9px] font-black">
                      {forecastStats.critical}
                    </span>
                  )}
                  {activeDetailTab === "forecast" && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
                  )}
                </button>
                <button
                  onClick={() => setActiveDetailTab("history")}
                  className={`py-3.5 px-4 text-xs font-black flex items-center gap-1.5 transition-all relative cursor-pointer whitespace-nowrap ${
                    activeDetailTab === "history" ? "text-primary" : "text-charcoal/50 hover:text-charcoal"
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  Stock Movement Ledger
                  <span className="ml-1 px-1.5 py-0.2 rounded-full bg-silver/40 text-charcoal/70 text-[9px] font-black">
                    {history.length}
                  </span>
                  {activeDetailTab === "history" && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
                  )}
                </button>
                <button
                  onClick={() => setActiveDetailTab("drivers")}
                  className={`py-3.5 px-4 text-xs font-black flex items-center gap-1.5 transition-all relative cursor-pointer whitespace-nowrap ${
                    activeDetailTab === "drivers" ? "text-primary" : "text-charcoal/50 hover:text-charcoal"
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  Associated Drivers
                  <span className="ml-1 px-1.5 py-0.2 rounded-full bg-silver/40 text-charcoal/70 text-[9px] font-black">
                    {activeWarehouse.drivers?.length ?? activeWarehouse.drivers_count ?? 0}
                  </span>
                  {activeDetailTab === "drivers" && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
                  )}
                </button>
              </div>

              {/* Detail Content */}
              <div className="p-5">
                {detailError && (
                  <div className="mb-4 p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-bold flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{detailError}</span>
                    </div>
                    <button
                      onClick={() => fetchWarehouseDetails(activeWarehouse.id)}
                      className="px-3 py-1 bg-white border border-rose-200 rounded-lg text-[11px] font-black text-rose-700 hover:bg-rose-100 cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                )}

                {isDetailLoading ? (
                  <div className="py-16 text-center">
                    <div className="w-8 h-8 border-3 border-primary/20 border-t-primary rounded-full animate-spin mx-auto mb-3"></div>
                    <p className="text-xs font-bold text-charcoal/60">Loading live stock & demand data...</p>
                  </div>
                ) : activeDetailTab === "forecast" ? (
                  <div className="space-y-4">
                    {/* KPI Tiles */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="p-3.5 rounded-2xl border border-silver/50 bg-silver/5">
                        <span className="text-[10px] font-black uppercase tracking-wider text-charcoal/45 block">
                          Raw Materials
                        </span>
                        <span className="text-xl font-black text-charcoal mt-0.5 block">
                          {forecastStats.total}
                        </span>
                      </div>
                      <div className="p-3.5 rounded-2xl border border-emerald-200/70 bg-emerald-50/50">
                        <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700/75 block">
                          Healthy Stock
                        </span>
                        <span className="text-xl font-black text-emerald-700 mt-0.5 block">
                          {forecastStats.healthy}
                        </span>
                      </div>
                      <div className="p-3.5 rounded-2xl border border-amber-200/70 bg-amber-50/50">
                        <span className="text-[10px] font-black uppercase tracking-wider text-amber-700/75 block">
                          Low Stock
                        </span>
                        <span className="text-xl font-black text-amber-700 mt-0.5 block">
                          {forecastStats.warning}
                        </span>
                      </div>
                      <div className="p-3.5 rounded-2xl border border-rose-200/70 bg-rose-50/50">
                        <span className="text-[10px] font-black uppercase tracking-wider text-rose-700/75 block">
                          Deficit
                        </span>
                        <span className="text-xl font-black text-rose-700 mt-0.5 block">
                          {forecastStats.critical}
                        </span>
                      </div>
                    </div>

                    {/* Alert Banners */}
                    {forecastStats.critical > 0 && (
                      <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-bold flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <div>
                          <span>Stock deficit detected!</span>
                          <span className="font-medium text-rose-700/90 block mt-0.5">
                            {forecastStats.critical} raw material{forecastStats.critical !== 1 ? "s" : ""} won't cover upcoming demand. Log inbound stock immediately.
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Search Raw Materials in Forecast */}
                    {forecast.length > 0 && (
                      <div className="relative max-w-xs">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-charcoal/35" />
                        <input
                          type="text"
                          value={forecastSearch}
                          onChange={(e) => setForecastSearch(e.target.value)}
                          placeholder="Filter raw materials..."
                          className="w-full pl-8 pr-3 py-1.5 bg-silver/15 border border-silver/50 rounded-xl text-xs font-semibold text-charcoal focus:outline-none focus:border-primary/40"
                        />
                      </div>
                    )}

                    {/* Forecast Table */}
                    {filteredForecast.length === 0 ? (
                      <div className="py-12 text-center border border-dashed border-silver/60 rounded-2xl bg-silver/5">
                        <PackageCheck className="w-10 h-10 text-charcoal/20 mx-auto mb-2" />
                        <p className="text-xs font-bold text-charcoal/50">
                          {forecast.length === 0
                            ? "No active raw materials configured yet."
                            : "No raw materials match your search."}
                        </p>
                        {forecast.length === 0 && (
                          <p className="text-[11px] text-charcoal/40 mt-1">
                            Add raw materials in Manage Inventory or click Log Inbound above to initialize stock.
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="border border-silver/60 rounded-2xl overflow-hidden shadow-2xs">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse min-w-[760px]">
                            <thead className="bg-silver/10 text-[10px] font-black uppercase tracking-wider text-charcoal/50 border-b border-silver/40">
                              <tr>
                                <th className="px-4 py-3">Raw Material</th>
                                <th className="px-3 py-3 text-center">Health</th>
                                <th className="px-3 py-3 text-right">In Stock</th>
                                <th className="px-3 py-3 text-center">Today (Disp / Pend)</th>
                                <th className="px-3 py-3 text-center">Tomorrow</th>
                                <th className="px-3 py-3 text-center">Day After</th>
                                <th className="px-3 py-3 text-right">3-Day Bal</th>
                                <th className="px-3 py-3 text-right">Order Now</th>
                                <th className="px-4 py-3 text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-silver/30 text-xs font-medium text-charcoal">
                              {filteredForecast.map((item) => {
                                const healthColors: Record<string, string> = {
                                  healthy: "bg-emerald-500",
                                  warning: "bg-amber-500",
                                  critical: "bg-rose-500",
                                };
                                const healthLabels: Record<string, string> = {
                                  healthy: "OK",
                                  warning: "Low",
                                  critical: "Deficit",
                                };
                                const healthBadge: Record<string, string> = {
                                  healthy: "bg-emerald-50 text-emerald-700 border-emerald-200",
                                  warning: "bg-amber-50 text-amber-700 border-amber-200",
                                  critical: "bg-rose-50 text-rose-700 border-rose-200",
                                };
                                const sourceLabel: Record<string, string> = {
                                  routes: "Routes",
                                  orders: "Orders",
                                  subscriptions: "Predicted",
                                };

                                return (
                                  <tr
                                    key={item.product_id}
                                    className={`hover:bg-silver/5 transition-colors ${
                                      item.stock_health === "critical" ? "bg-rose-50/30" : ""
                                    }`}
                                  >
                                    <td className="px-4 py-3">
                                      <span className="font-black block text-charcoal text-xs">
                                        {item.product_name}
                                      </span>
                                      <span className="text-[10px] text-charcoal/45 font-mono">
                                        {item.product_sku} · {item.product_unit}
                                      </span>
                                    </td>

                                    <td className="px-3 py-3 text-center">
                                      <span
                                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                                          healthBadge[item.stock_health] || healthBadge.healthy
                                        }`}
                                      >
                                        <span
                                          className={`w-1.5 h-1.5 rounded-full ${
                                            healthColors[item.stock_health] || healthColors.healthy
                                          }`}
                                        />
                                        {healthLabels[item.stock_health] || "OK"}
                                      </span>
                                    </td>

                                    <td className="px-3 py-3 text-right font-black">
                                      <span
                                        className={
                                          item.current_stock < item.reorder_level
                                            ? "text-amber-600 block text-xs"
                                            : "text-charcoal block text-xs"
                                        }
                                      >
                                        {item.current_stock} {item.product_unit}
                                      </span>
                                      <span className="text-[9px] block font-bold text-charcoal/40">
                                        min: {item.reorder_level}
                                      </span>
                                    </td>

                                    <td className="px-3 py-3 text-center font-mono text-[11px]">
                                      <div className="inline-flex items-center gap-1">
                                        <span
                                          className="px-1.5 py-0.5 rounded bg-silver/30 text-charcoal/70 font-bold"
                                          title="Dispatched today"
                                        >
                                          {item.dispatched_today}
                                        </span>
                                        <span className="text-charcoal/30">/</span>
                                        <span
                                          className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-black"
                                          title="Pending today"
                                        >
                                          {item.pending_today}
                                        </span>
                                      </div>
                                    </td>

                                    <td className="px-3 py-3 text-center">
                                      <span className="font-black text-xs block">
                                        {item.tomorrow_demand || "0"}
                                      </span>
                                      {item.demand_sources?.tomorrow && (
                                        <span
                                          className={`block text-[9px] font-bold ${
                                            item.demand_sources.tomorrow === "subscriptions"
                                              ? "text-violet-500"
                                              : "text-charcoal/40"
                                          }`}
                                        >
                                          {sourceLabel[item.demand_sources.tomorrow] || item.demand_sources.tomorrow}
                                        </span>
                                      )}
                                    </td>

                                    <td className="px-3 py-3 text-center">
                                      <span className="font-bold text-xs text-charcoal/70 block">
                                        {item.day_after_demand || "0"}
                                      </span>
                                      {item.demand_sources?.day_after && (
                                        <span
                                          className={`block text-[9px] font-bold ${
                                            item.demand_sources.day_after === "subscriptions"
                                              ? "text-violet-500"
                                              : "text-charcoal/40"
                                          }`}
                                        >
                                          {sourceLabel[item.demand_sources.day_after] || item.demand_sources.day_after}
                                        </span>
                                      )}
                                    </td>

                                    <td
                                      className={`px-3 py-3 text-right font-black font-mono text-xs ${
                                        item.projected_balance < 0
                                          ? "text-rose-600"
                                          : item.projected_balance < item.reorder_level
                                          ? "text-amber-600"
                                          : "text-emerald-600"
                                      }`}
                                    >
                                      {item.projected_balance}
                                    </td>

                                    <td className="px-3 py-3 text-right">
                                      {item.order_recommendation > 0 ? (
                                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-black bg-rose-50 border border-rose-200 text-rose-600">
                                          +{item.order_recommendation}
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 border border-emerald-100 text-emerald-700">
                                          ✓ Stocked
                                        </span>
                                      )}
                                    </td>

                                    <td className="px-4 py-3 text-right">
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            openStockModal("inbound", item.product_id, item.reorder_level)
                                          }
                                          className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-[10px] font-black cursor-pointer transition-colors"
                                          title="Add Inbound Stock"
                                        >
                                          + Add
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            openStockModal("adjustment", item.product_id, item.reorder_level)
                                          }
                                          className="p-1 bg-silver/15 hover:bg-silver/30 text-charcoal/70 border border-silver/50 rounded-lg cursor-pointer transition-colors"
                                          title="Adjust Stock / Min Threshold"
                                        >
                                          <Sliders className="w-3 h-3" />
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                ) : activeDetailTab === "history" ? (
                  /* Stock Movement Ledger */
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {(["all", "inbound", "outbound", "adjustment"] as const).map((typeKey) => (
                          <button
                            key={typeKey}
                            type="button"
                            onClick={() => setLedgerFilter(typeKey)}
                            className={`px-3 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all cursor-pointer ${
                              ledgerFilter === typeKey
                                ? "bg-primary text-white border-primary"
                                : "bg-white border-silver/60 text-charcoal/60 hover:border-primary/30"
                            }`}
                          >
                            {typeKey}
                          </button>
                        ))}
                      </div>
                      <span className="text-[11px] font-bold text-charcoal/45">
                        Showing {filteredHistory.length} movement{filteredHistory.length !== 1 ? "s" : ""}
                      </span>
                    </div>

                    {filteredHistory.length === 0 ? (
                      <div className="py-12 text-center border border-dashed border-silver/60 rounded-2xl bg-silver/5">
                        <Clock className="w-10 h-10 text-charcoal/20 mx-auto mb-2" />
                        <p className="text-xs font-bold text-charcoal/40">
                          No stock movements recorded for this filter.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                        {filteredHistory.map((move) => {
                          const isInbound = move.movement_type === "inbound";
                          const isOutbound = move.movement_type === "outbound";
                          const itemName = move.raw_material_name || move.product_name || "Raw Material";
                          const itemSku = move.raw_material_sku || move.product_sku;
                          const itemUnit = move.raw_material_unit || "";

                          return (
                            <div
                              key={move.id}
                              className="bg-white rounded-xl border border-silver/50 p-4 shadow-2xs flex items-start justify-between gap-3 relative hover:border-silver transition-all"
                            >
                              <div
                                className={`absolute top-0 bottom-0 left-0 w-1 rounded-l-xl ${
                                  isInbound
                                    ? "bg-emerald-500"
                                    : isOutbound
                                    ? "bg-rose-500"
                                    : "bg-slate-400"
                                }`}
                              />

                              <div className="pl-1.5 space-y-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-black text-charcoal">{itemName}</span>
                                  {itemSku && (
                                    <span className="text-[10px] font-mono text-charcoal/45">{itemSku}</span>
                                  )}
                                </div>

                                {move.notes && (
                                  <p className="text-xs text-charcoal/70 leading-relaxed font-medium">
                                    {move.notes}
                                  </p>
                                )}

                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-bold text-charcoal/45 pt-1">
                                  <span
                                    className={`px-2 py-0.5 rounded-md text-[9px] uppercase tracking-wider ${
                                      isInbound
                                        ? "bg-emerald-50 text-emerald-700"
                                        : isOutbound
                                        ? "bg-rose-50 text-rose-700"
                                        : "bg-slate-100 text-slate-700"
                                    }`}
                                  >
                                    {move.movement_type_display || move.movement_type}
                                  </span>

                                  {move.reference && (
                                    <span className="bg-silver/30 px-2 py-0.5 rounded-md font-mono text-charcoal/70">
                                      Ref: {move.reference}
                                    </span>
                                  )}

                                  <span className="flex items-center gap-1">
                                    <User className="w-3 h-3 text-charcoal/35" />
                                    {move.recorded_by_name || "System"}
                                  </span>

                                  <span className="flex items-center gap-1 font-mono">
                                    <Clock className="w-3 h-3 text-charcoal/35" />
                                    {new Date(move.created_at).toLocaleDateString("en-IN", {
                                      day: "2-digit",
                                      month: "short",
                                    })}{" "}
                                    {new Date(move.created_at).toLocaleTimeString([], {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })}
                                  </span>
                                </div>
                              </div>

                              <div
                                className={`text-right shrink-0 font-black font-mono text-sm px-2.5 py-1 rounded-lg ${
                                  move.quantity > 0
                                    ? "bg-emerald-50 text-emerald-700"
                                    : move.quantity < 0
                                    ? "bg-rose-50 text-rose-700"
                                    : "bg-slate-50 text-slate-700"
                                }`}
                              >
                                {move.quantity > 0 ? `+${move.quantity}` : move.quantity}
                                {itemUnit ? ` ${itemUnit}` : ""}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  /* Associated Drivers Tab */
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-silver/10 border border-silver/40 p-3.5 rounded-2xl">
                      <div>
                        <h4 className="text-xs font-black text-charcoal uppercase tracking-wider">
                          Assign Driver to {activeWarehouse.name}
                        </h4>
                        <p className="text-[11px] text-charcoal/50 font-medium">
                          Link fleet drivers to route dispatches and track warehouse stock demand.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          value={assignDriverId}
                          onChange={(e) => setAssignDriverId(e.target.value)}
                          className="px-3 py-2 bg-white border border-silver/60 rounded-xl text-xs font-bold text-charcoal focus:outline-none focus:ring-2 focus:ring-primary/20 min-w-[200px]"
                        >
                          <option value="">Select driver to assign...</option>
                          {unassignedDrivers.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.full_name} ({d.vehicle_plate})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={handleAssignDriver}
                          disabled={!assignDriverId || isDriverActionLoading}
                          className="px-3.5 py-2 bg-primary text-white rounded-xl text-xs font-black flex items-center gap-1.5 hover:bg-primary/90 disabled:opacity-40 cursor-pointer shrink-0"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Assign
                        </button>
                      </div>
                    </div>

                    {driverError && (
                      <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-bold">
                        {driverError}
                      </div>
                    )}

                    {!activeWarehouse.drivers || activeWarehouse.drivers.length === 0 ? (
                      <div className="p-10 text-center bg-silver/5 rounded-2xl border border-dashed border-silver/70">
                        <User className="w-8 h-8 text-charcoal/20 mx-auto mb-2" />
                        <p className="text-xs font-bold text-charcoal/60">
                          No drivers linked to this warehouse hub yet.
                        </p>
                      </div>
                    ) : (
                      <div className="border border-silver/60 rounded-2xl overflow-hidden shadow-2xs">
                        <table className="w-full text-left border-collapse">
                          <thead className="bg-silver/10 text-[10px] font-black uppercase tracking-wider text-charcoal/40 border-b border-silver/40">
                            <tr>
                              <th className="px-4 py-3">Driver Name</th>
                              <th className="px-4 py-3">Vehicle Plate</th>
                              <th className="px-4 py-3">Phone</th>
                              <th className="px-4 py-3 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-silver/30 text-xs font-medium text-charcoal">
                            {activeWarehouse.drivers.map((drv) => (
                              <tr key={drv.id} className="hover:bg-silver/5 transition-colors">
                                <td className="px-4 py-3.5 flex items-center gap-2">
                                  <div className="p-1.5 bg-primary/10 border border-primary/20 text-primary rounded-lg">
                                    <User className="w-3.5 h-3.5" />
                                  </div>
                                  <span className="font-bold">{drv.name}</span>
                                </td>
                                <td className="px-4 py-3.5 font-mono text-xs text-charcoal/80">
                                  {drv.vehicle_plate || "—"}
                                </td>
                                <td className="px-4 py-3.5 text-charcoal/70">{drv.phone || "—"}</td>
                                <td className="px-4 py-3.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() => handleUnassignDriver(drv.id)}
                                    disabled={isDriverActionLoading}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 cursor-pointer disabled:opacity-40"
                                  >
                                    <UserMinus className="w-3 h-3" />
                                    Unlink
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Warehouse Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl border border-silver/60 shadow-xl max-w-md lg:max-w-4xl w-full overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="bg-gradient-to-r from-primary to-primary/90 text-white p-5 flex items-center justify-between">
              <div>
                <h3 className="font-black text-base tracking-tight">
                  {editingWarehouse ? `Edit Hub: ${editingWarehouse.name}` : "Add Warehouse Hub"}
                </h3>
                <p className="text-[10px] text-white/75 font-medium mt-0.5">
                  Configure hub details and pin its exact coordinates on the map.
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-white/10 text-white/80 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit}>
              <div className="flex flex-col lg:flex-row divide-y lg:divide-y-0 lg:divide-x divide-silver/30">
                <div className="w-full lg:w-1/2 p-5 space-y-4 flex flex-col justify-between">
                  <div className="space-y-4">
                    {successMessage && (
                      <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                        {successMessage}
                      </div>
                    )}

                    {submitError && (
                      <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-bold">
                        {submitError}
                      </div>
                    )}

                    <div>
                      <label className="block text-[11px] font-black uppercase tracking-wider text-charcoal/70 mb-1">
                        Warehouse Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        name="name"
                        required
                        placeholder="e.g. Revati Nagar Hub"
                        value={formData.name}
                        onChange={handleInputChange}
                        className="w-full px-3 py-2 bg-silver/20 rounded-xl border border-silver/60 text-xs text-charcoal font-medium focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-black uppercase tracking-wider text-charcoal/70 mb-1">
                        Physical Address <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        name="address"
                        required
                        placeholder="e.g. 149, Revati Nagar, Besa"
                        value={formData.address}
                        onChange={handleInputChange}
                        className="w-full px-3 py-2 bg-silver/20 rounded-xl border border-silver/60 text-xs text-charcoal font-medium focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-black uppercase tracking-wider text-charcoal/70 mb-1">
                          Latitude <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="number"
                          step="0.000001"
                          name="latitude"
                          required
                          value={formData.latitude}
                          onChange={handleInputChange}
                          className="w-full px-3 py-2 bg-silver/20 rounded-xl border border-silver/60 text-xs text-charcoal font-bold focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-black uppercase tracking-wider text-charcoal/70 mb-1">
                          Longitude <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="number"
                          step="0.000001"
                          name="longitude"
                          required
                          value={formData.longitude}
                          onChange={handleInputChange}
                          className="w-full px-3 py-2 bg-silver/20 rounded-xl border border-silver/60 text-xs text-charcoal font-bold focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                        />
                      </div>
                    </div>

                    <div className="pt-2 border-t border-silver/40 flex items-center justify-between">
                      <div>
                        <label className="block text-xs font-black text-charcoal">Active Hub Status</label>
                        <span className="text-[10px] text-charcoal/45 font-medium block">
                          Enable for route dispatch and stock tracking
                        </span>
                      </div>
                      <label htmlFor="is_active" className="relative inline-flex items-center cursor-pointer">
                        <input
                          id="is_active"
                          type="checkbox"
                          name="is_active"
                          checked={formData.is_active}
                          onChange={handleInputChange}
                          className="sr-only peer"
                        />
                        <div className="w-9 h-5 bg-silver rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-silver/40 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500" />
                      </label>
                    </div>
                  </div>

                  <div className="pt-5 mt-4 border-t border-silver/40 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      className="px-4 py-2 bg-silver/20 rounded-xl text-xs font-bold text-charcoal/70 hover:bg-silver/40 transition-all cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="px-5 py-2 bg-primary text-white rounded-xl text-xs font-black shadow-sm hover:bg-primary/90 active:scale-95 transition-all disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                    >
                      {isSubmitting
                        ? "Saving..."
                        : editingWarehouse
                        ? "Save Changes"
                        : "Create Warehouse"}
                    </button>
                  </div>
                </div>

                <div className="hidden lg:flex lg:w-1/2 p-5 bg-silver/5 flex-col justify-between">
                  <div className="space-y-3 flex flex-col h-full w-full">
                    <div>
                      <label className="block text-[11px] font-black uppercase tracking-wider text-charcoal/70">
                        Pin Hub Location
                      </label>
                      <span className="text-[10px] text-charcoal/45 font-medium block mt-0.5">
                        Drag the pin or click anywhere on the map to update coordinates.
                      </span>
                    </div>

                    <div className="relative flex-1 min-h-[300px] bg-silver/10 rounded-2xl border border-silver/60 overflow-hidden shadow-inner flex items-center justify-center">
                      {!mapLoaded ? (
                        <div className="text-center p-4">
                          <div className="w-8 h-8 border-3 border-primary/20 border-t-primary rounded-full animate-spin mx-auto mb-2" />
                          <span className="text-[10px] font-bold text-charcoal/40">Loading Map...</span>
                        </div>
                      ) : (
                        <div id="wh-location-map" className="absolute inset-0 z-0 w-full h-full" />
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Adjustment / Inbound Receipt Modal */}
      {isAdjustModalOpen && activeWarehouse && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl border border-silver/60 shadow-xl max-w-md w-full overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="bg-gradient-to-r from-primary to-primary/90 text-white p-5 flex items-center justify-between">
              <div>
                <h3 className="font-black text-sm tracking-tight flex items-center gap-1.5">
                  {adjustType === "inbound" ? (
                    <>
                      <ArrowDownToLine className="w-4 h-4" />
                      Log Inbound Stock
                    </>
                  ) : (
                    <>
                      <Sliders className="w-4 h-4" />
                      Manual Stock Adjustment
                    </>
                  )}
                </h3>
                <p className="text-[10px] text-white/75 font-medium mt-0.5">
                  Hub: {activeWarehouse.name}
                </p>
              </div>
              <button
                onClick={() => setIsAdjustModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-white/10 text-white/80 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAdjustSubmit} className="p-5 space-y-4">
              {adjustSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  {adjustSuccess}
                </div>
              )}

              {adjustError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-bold">
                  {adjustError}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-charcoal/70 mb-1">
                  Raw Material <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={adjustProduct}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setAdjustProduct(pid);
                    const match = forecast.find((f) => f.product_id === pid);
                    if (match) setAdjustReorderLevel(String(match.reorder_level));
                  }}
                  className="w-full px-3 py-2 bg-silver/20 rounded-xl border border-silver/60 text-xs text-charcoal font-medium focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                >
                  <option value="" disabled>
                    -- Select Raw Material --
                  </option>
                  {rawMaterials.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku} · {p.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-charcoal/70 mb-1">
                    {adjustType === "inbound" ? "Quantity to Add" : "Adjust Qty (+/-)"}
                  </label>
                  <input
                    type="number"
                    placeholder={adjustType === "inbound" ? "e.g. 500" : "e.g. -15 or 25"}
                    value={adjustQuantity}
                    onChange={(e) => setAdjustQuantity(e.target.value)}
                    className="w-full px-3 py-2 bg-silver/20 rounded-xl border border-silver/60 text-xs text-charcoal font-bold focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-charcoal/70 mb-1">
                    Min Reorder Level
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="e.g. 50"
                    value={adjustReorderLevel}
                    onChange={(e) => setAdjustReorderLevel(e.target.value)}
                    className="w-full px-3 py-2 bg-silver/20 rounded-xl border border-silver/60 text-xs text-charcoal font-bold focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-charcoal/70 mb-1">
                  Reference (Optional)
                </label>
                <input
                  type="text"
                  placeholder={adjustType === "inbound" ? "e.g. Supplier Invoice SUP-982" : "e.g. Daily physical count"}
                  value={adjustReference}
                  onChange={(e) => setAdjustReference(e.target.value)}
                  className="w-full px-3 py-2 bg-silver/20 rounded-xl border border-silver/60 text-xs text-charcoal font-medium focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                />
              </div>

              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-charcoal/70 mb-1">
                  Notes (Optional)
                </label>
                <textarea
                  placeholder="Batch details or reason for adjustment..."
                  rows={2}
                  value={adjustNotes}
                  onChange={(e) => setAdjustNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-silver/20 rounded-xl border border-silver/60 text-xs text-charcoal font-medium focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                />
              </div>

              <div className="pt-4 border-t border-silver/40 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAdjustModalOpen(false)}
                  className="px-4 py-2 bg-silver/20 rounded-xl text-xs font-bold text-charcoal/70 hover:bg-silver/40 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAdjustSubmitting}
                  className="px-5 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-black shadow-sm transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  {isAdjustSubmitting ? "Saving..." : "Save Stock Entry"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default InventoryWarehouseTab;
