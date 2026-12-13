export interface RawMaterial {
  id: string;
  name: string;
  sku: string;
  description: string;
  unit: string;
  is_active: boolean;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  description: string;
  unit_price: string;
  unit: string;
  is_active: boolean;
  bottle_type: string | null;
  bottle_type_name?: string | null;
  is_returnable: boolean;
  raw_material?: string | null;
  raw_material_name?: string | null;
}

export interface BottleGlobalSummary {
  bottle_type_id: string;
  bottle_type_name: string;
  total_with_customers: number;
  total_lost_broken: number;
  total_dispatched_today: number;
  total_returned_today: number;
}

export interface DriverBottleStats {
  bottle_type_id: string;
  bottle_type_name: string;
  dispatched: number;
  delivered: number;
  returned: number;
  broken: number;
  remaining_full: number;
}

export interface DriverBottleBreakdown {
  route_id: string;
  route_name: string;
  route_status: string;
  route_status_display: string;
  driver_id?: string | null;
  driver_warehouse_id?: string | null;
  driver_warehouse_name?: string | null;
  driver_name: string;
  vehicle_plate: string;
  bottles: DriverBottleStats[];
}

export interface BottleTrackingSummaryResponse {
  date: string;
  global_summary: BottleGlobalSummary[];
  driver_breakdown: DriverBottleBreakdown[];
  history_trend?: BottleTrackingHistoryEntry[];
}

export interface WarehouseDriver {
  id: string;
  name: string;
  vehicle_plate: string;
  phone: string;
}

export interface Warehouse {
  id: string;
  name: string;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
  is_active: boolean;
  location?: {
    type: "Point";
    coordinates: [number, number];
  };
  drivers?: WarehouseDriver[];
  drivers_count?: number;
}

export interface CreateWarehousePayload {
  name: string;
  address: string;
  latitude?: number;
  longitude?: number;
  is_active?: boolean;
  location?: {
    type: "Point";
    coordinates: [number, number];
  };
}

export interface WarehouseForecastItem {
  product_id: string;
  product_name: string;
  product_sku: string;
  product_unit: string;
  current_stock: number;
  reorder_level: number;
  dispatched_today: number;
  pending_today: number;
  tomorrow_demand: number;
  day_after_demand: number;
  projected_balance: number;
  order_recommendation: number;
  stock_health: "healthy" | "warning" | "critical";
  bottle_volume_l?: number | null;
  demand_sources?: {
    today?: string;
    tomorrow?: string;
    day_after?: string;
  };
}

export interface StockMovementItem {
  id: string;
  warehouse: string;
  warehouse_name?: string;
  raw_material: string;
  raw_material_name?: string;
  raw_material_sku?: string;
  raw_material_unit?: string;
  product_name?: string;
  product_sku?: string;
  movement_type: "inbound" | "outbound" | "adjustment" | "transfer";
  movement_type_display: string;
  quantity: number;
  reference?: string;
  notes?: string;
  recorded_by?: number | null;
  recorded_by_name?: string | null;
  created_at: string;
}

export interface BottleTrackingHistoryEntry {
  date: string;
  dispatched: number;
  returned: number;
  with_customers: number;
  lost_broken: number;
}

export interface BottleType {
  id: string;
  name: string;
  volume_ml: number;
  deposit_amount: string;
  is_active: boolean;
}

export interface CustomerBottleBalance {
  id: string;
  customer: string;
  customer_name: string;
  bottle_type: string;
  bottle_type_name: string;
  balance: number;
}
