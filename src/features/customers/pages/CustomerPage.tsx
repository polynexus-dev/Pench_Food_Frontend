import React, { useEffect, useState, useMemo } from "react";
import { customerApi } from "../api/customerApi";
import { Users, Download, UserPlus, RefreshCw, PieChart, UserCircle, Map, MapPin, CheckCircle, AlertTriangle, QrCode, Upload, Loader2, UserX } from "lucide-react";
import { useAuthStore } from "../../../store/useAuthStore";
import { useNotificationStore } from "../../../store/useNotificationStore";
import CustomerDashboardTab from "../components/CustomerDashboardTab";
import CustomerDetailTab from "../components/CustomerDetailTab";
import CustomerProfileTab from "../components/CustomerProfileTab";
import CustomerQrTab from "../components/CustomerQrTab";
import TrialApprovalsTab from "../components/TrialApprovalsTab";
import CreateCustomerModal from "../components/CreateCustomerModal";
import { BulkCreateCustomersModal } from "../components/BulkCreateCustomersModal";
import { useSearchParams } from "react-router-dom";
import type { Customer } from "../components/types";

const CustomerPage: React.FC = () => {
  const tenant = useAuthStore((state) => state.tenant);
  const user = useAuthStore((state) => state.user);
  const addNotification = useNotificationStore((state) => state.addNotification);
  const [searchParams, setSearchParams] = useSearchParams();
  
  // Tab State
  type CustomerTab = "dashboard" | "leads" | "deactivated" | "detail" | "profile" | "customer-qr" | "trial-approvals";
  const [activeTab, setActiveTab] = useState<CustomerTab>("dashboard");
  const [previousTab, setPreviousTab] = useState<CustomerTab>("dashboard");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [deactivatedCount, setDeactivatedCount] = useState<number>(0);

  // Data State
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isAutoAssigning, setIsAutoAssigning] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const [notification, _setNotification] = useState<{
    title?: string;
    message: string;
    type: "success" | "error";
  } | null>(null);

  // Profile Lazy-Loading State
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState<boolean>(false);

  const setNotification = (val: { title?: string; message: string; type: "success" | "error" } | null) => {
    _setNotification(val);
    if (val) {
      addNotification({
        title: val.title || (val.type === "success" ? "Auto-Assignment Complete 🎉" : "Operation Failed ⚠️"),
        message: val.message,
        type: val.type
      });
    }
  };

  // Check authorization (CRM_Managers or ERP_Admins)
  const isAuthorized = useMemo(() => {
    if (!user) return false;
    return (
      user.groups.includes("CRM_Managers") || 
      user.groups.includes("ERP_Admins") || 
      user.role === "SuperAdmin"
    );
  }, [user]);

  const fetchCustomers = async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const data = await customerApi.getCustomers();
      setCustomers(data);
    } catch (error) {
      console.error("Failed to fetch customers:", error);
      setCustomers([]);
    } finally {
      setIsLoading(false);
    }
  };

  const refreshDeactivatedCount = async () => {
    try {
      const s = await customerApi.getCustomerStats();
      setDeactivatedCount(s.deactivated ?? 0);
    } catch {
      // Non-blocking badge count
    }
  };

  useEffect(() => {
    if (tenant) {
      refreshDeactivatedCount();
      if (activeTab === "detail" || activeTab === "customer-qr") {
        if (customers.length === 0) {
          fetchCustomers();
        }
      } else {
        setIsLoading(false);
      }
    } else {
      setCustomers([]);
      setDeactivatedCount(0);
      setIsLoading(false);
    }
  }, [tenant, activeTab]);

  // Handle switching to profile details tab
  const handleViewProfile = async (customerId: string) => {
    if (activeTab !== "profile") {
      setPreviousTab(activeTab);
    }
    setSelectedCustomerId(customerId);
    setActiveTab("profile");
    setIsLoadingProfile(true);
    setSelectedCustomer(null);
    try {
      const fullCust = await customerApi.getCustomerById(customerId);
      setSelectedCustomer(fullCust);
    } catch (err) {
      console.error("Failed to load customer profile details:", err);
      // Fallback to the list version
      const fallback = customers.find(c => c.id === customerId);
      if (fallback) setSelectedCustomer(fallback);
    } finally {
      setIsLoadingProfile(false);
    }
  };

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam && ["dashboard", "leads", "deactivated", "detail", "profile", "customer-qr", "trial-approvals"].includes(tabParam)) {
      setActiveTab(tabParam as any);
    }

    // Deep link: /customers?viewProfile=<id> (or legacy ?customer=<id>) opens that profile.
    // The profile is fetched by id, so the customer list doesn't need to be loaded first.
    const custId = searchParams.get("viewProfile") || searchParams.get("customer");
    if (custId) {
      handleViewProfile(custId);
      // Clear query parameter to avoid locking view on refresh
      setSearchParams({}, { replace: true });
    }
  }, [searchParams]);

  const handleAutoAssignZones = async () => {
    setIsAutoAssigning(true);
    try {
      const res = await customerApi.autoAssignZones();
      setNotification({
        message: `${res.message}\nScanned: ${res.scanned} customers | Updated: ${res.updated} assignments`,
        type: "success"
      });
      // Refresh the customer list to reflect the updated zone assignments
      await fetchCustomers(true);
    } catch (error: any) {
      console.error("Failed to auto-assign zones:", error);
      setNotification({
        message: error?.response?.data?.detail || "Failed to auto-assign zones. Please check your permissions.",
        type: "error"
      });
    } finally {
      setIsAutoAssigning(false);
    }
  };

  const handleSyncRefresh = async () => {
    if (!isAuthorized) {
      await fetchCustomers(false);
      return;
    }

    setIsSyncing(true);
    try {
      const res = await customerApi.syncRefreshCustomers(false);
      await fetchCustomers(true);
      
      const linked = (res.customer_to_user?.linked_existing_user || 0) + (res.user_to_customer?.linked_existing_customer || 0);
      const created = (res.customer_to_user?.created_new_user || 0) + (res.user_to_customer?.created_new_customer || 0);
      const merged = res.duplicates_cleaned?.merged || 0;
      
      let msg = `Database synchronized successfully!\nLinked: ${linked} | Created: ${created} new profiles/users.`;
      if (merged > 0) {
        msg += `\nCleaned up ${merged} duplicate customer profiles.`;
      }
      
      addNotification({
        title: "Sync & Refresh Success 🔄",
        message: msg,
        type: "success"
      });
    } catch (error: any) {
      console.error("Failed to sync customers:", error);
      addNotification({
        title: "Sync Failed ⚠️",
        message: error?.response?.data?.error || error?.message || "Failed to synchronize customers. Please check permissions.",
        type: "error"
      });
      await fetchCustomers(false);
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => {
        setNotification(null);
      }, 6000);
      return () => clearTimeout(timer);
    }
  }, [notification]);
  const escapeCSV = (val: any) => {
    if (val === null || val === undefined) return '""';
    const str = String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };

  const downloadCSV = (headers: string[], rows: string[][], filePrefix: string) => {
    const csvRows = [headers.join(","), ...rows.map((r) => r.join(","))];
    const csvContent = "\uFEFF" + csvRows.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `${filePrefix}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Export Customer List to CSV
  const handleExportCSV = async () => {
    setIsExporting(true);
    let exportData = customers;
    if (exportData.length === 0) {
      try {
        exportData = await customerApi.getCustomers({ paginate: false });
        setCustomers(exportData);
      } catch (err) {
        console.error("Failed to load customers for CSV export:", err);
      }
    }

    if (exportData.length === 0) {
      setNotification({
        title: "Export Failed ⚠️",
        message: "No customer data available to export.",
        type: "error"
      });
      setIsExporting(false);
      return;
    }

    setTimeout(() => {
      try {
        const headers = [
          "ID",
          "Name",
          "Company",
          "Email",
          "Phone",
          "Address",
          "Latitude",
          "Longitude",
          "Status",
          "QR Code ID",
          "Zone Name",
          "Discount Rate",
          "Created At"
        ];

        downloadCSV(
          headers,
          exportData.map(c => [
            escapeCSV(c.id),
            escapeCSV(c.name),
            escapeCSV(c.company),
            escapeCSV(c.email),
            escapeCSV(c.phone),
            escapeCSV(c.address),
            c.latitude !== undefined ? String(c.latitude) : "",
            c.longitude !== undefined ? String(c.longitude) : "",
            c.is_active ? "Active" : "Inactive",
            escapeCSV(c.qr_code_id),
            escapeCSV(c.zone_name || c.zone || ""),
            c.discount_rate !== undefined ? String(c.discount_rate) : "",
            escapeCSV(c.created_at)
          ]),
          "customers_export"
        );

        setNotification({
          title: "Export Successful 🎉",
          message: `Successfully exported ${exportData.length} customers to CSV.`,
          type: "success"
        });
      } catch (error) {
        console.error("Failed to export customers:", error);
        setNotification({
          title: "Export Failed ⚠️",
          message: "An error occurred while generating the CSV.",
          type: "error"
        });
      } finally {
        setIsExporting(false);
      }
    }, 800);
  };

  // Export customers nobody delivers to (no dedicated driver and no zone driver)
  const [isExportingNoRider, setIsExportingNoRider] = useState<boolean>(false);
  const handleExportNoRiderCSV = async () => {
    setIsExportingNoRider(true);
    try {
      const data = await customerApi.getCustomers({ paginate: false, rider: "none" });
      if (data.length === 0) {
        setNotification({
          title: "Nothing to Export ✅",
          message: "Every active customer has a rider assigned.",
          type: "success"
        });
        return;
      }

      downloadCSV(
        ["Name", "Company", "Phone", "Email", "Address", "Zone Name", "Reason", "Latitude", "Longitude", "Customer ID"],
        data.map((c) => [
          escapeCSV(c.name),
          escapeCSV(c.company),
          escapeCSV(c.phone),
          escapeCSV(c.email),
          escapeCSV(c.address),
          escapeCSV(c.zone_name || ""),
          escapeCSV(c.zone ? "Zone has no rider" : "No zone assigned"),
          c.latitude !== undefined && c.latitude !== null ? String(c.latitude) : "",
          c.longitude !== undefined && c.longitude !== null ? String(c.longitude) : "",
          escapeCSV(c.id),
        ]),
        "customers_without_rider"
      );

      setNotification({
        title: "Export Successful 🎉",
        message: `Exported ${data.length} customer${data.length > 1 ? "s" : ""} without a rider.`,
        type: "success"
      });
    } catch (err) {
      console.error("Failed to export customers without rider:", err);
      setNotification({
        title: "Export Failed ⚠️",
        message: "Could not load customers without a rider. Please try again.",
        type: "error"
      });
    } finally {
      setIsExportingNoRider(false);
    }
  };



  return (
    <div className="max-w-8xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500 pb-2">
      {/* 1. Header Navigation Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-6">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-primary/10 rounded-2xl text-primary border border-primary/20 shadow-xs">
              <Users className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-3xl font-black text-charcoal tracking-tight flex items-center gap-2">
                Customer Directory
              </h1>
              <p className="text-charcoal/50 font-medium text-xs mt-0.5">
                Manage your retail and wholesale dairy partners.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 self-start md:self-auto">
          <button
            onClick={handleSyncRefresh}
            disabled={isLoading || isSyncing}
            className="flex items-center gap-2 px-4 py-2.5 bg-white border border-silver/60 rounded-xl text-xs font-bold text-charcoal hover:bg-silver/10 active:scale-95 transition-all shadow-xs disabled:opacity-50"
            title={isAuthorized ? "Sync & Refresh List" : "Refresh List"}
          >
            <RefreshCw className={`w-3.5 h-3.5 text-primary ${isLoading || isSyncing ? "animate-spin" : ""}`} />
            {isSyncing ? "Syncing..." : "Refresh"}
          </button>
          {isAuthorized && (
            <button
              onClick={handleAutoAssignZones}
              disabled={isAutoAssigning || isLoading}
              className="flex items-center gap-2 px-4 py-2.5 bg-white border border-silver/60 rounded-xl text-xs font-bold text-charcoal hover:bg-silver/10 active:scale-95 transition-all shadow-xs disabled:opacity-50 cursor-pointer"
              title="Auto-Assign Zones"
            >
              <MapPin className={`w-3.5 h-3.5 text-primary ${isAutoAssigning ? "animate-spin" : ""}`} />
              {isAutoAssigning ? "Assigning..." : "Auto-Assign Zones"}
            </button>
          )}
          <button
            onClick={handleExportCSV}
            disabled={isExporting || customers.length === 0}
            className="flex items-center gap-2 px-4 py-2.5 bg-white border border-silver/50 text-charcoal text-xs font-bold rounded-xl hover:bg-silver/10 active:scale-95 transition-all shadow-sm disabled:opacity-50 cursor-pointer"
            title="Export Customers to CSV"
          >
            {isExporting ? (
              <div className="w-3.5 h-3.5 border-2 border-primary/20 border-t-primary rounded-full animate-spin"></div>
            ) : (
              <Download className="w-3.5 h-3.5 text-primary" />
            )}
            {isExporting ? "Exporting..." : "Export CSV"}
          </button>
          <button
            onClick={handleExportNoRiderCSV}
            disabled={isExportingNoRider}
            className="flex items-center gap-2 px-4 py-2.5 bg-white border border-silver/50 text-charcoal text-xs font-bold rounded-xl hover:bg-silver/10 active:scale-95 transition-all shadow-sm disabled:opacity-50 cursor-pointer"
            title="Export customers who have no rider (no dedicated rider and no zone rider)"
          >
            {isExportingNoRider ? (
              <div className="w-3.5 h-3.5 border-2 border-primary/20 border-t-primary rounded-full animate-spin"></div>
            ) : (
              <UserX className="w-3.5 h-3.5 text-primary" />
            )}
            {isExportingNoRider ? "Exporting..." : "Export No Rider"}
          </button>
          <button 
            onClick={() => setIsBulkModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-accent text-charcoal text-xs font-bold rounded-xl hover:bg-accent/95 shadow-md transition-all active:scale-95 cursor-pointer"
            title="Bulk Import Customers"
          >
            <Upload className="w-3.5 h-3.5" />
            Bulk Import
          </button>
          <button 
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-primary text-white rounded-xl text-xs font-bold shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Add Customer
          </button>
        </div>
      </div>

      {/* 2. Top-level Nested Section Tabs matching custom UI design layout reference */}
      <div className="border-b border-silver/60 mb-8 flex items-center gap-6 lg:gap-8 px-2 overflow-x-auto [scrollbar-width:none]">
        <button
          onClick={() => {
            setActiveTab("dashboard");
            setSelectedCustomerId(null);
          }}
          className={`pb-3 font-bold text-sm transition-all relative cursor-pointer flex items-center gap-2 shrink-0 whitespace-nowrap ${
            activeTab === "dashboard"
              ? "text-primary font-black"
              : "text-charcoal/50 hover:text-charcoal"
          }`}
        >
          <PieChart
            className={`w-4 h-4 ${activeTab === "dashboard" ? "text-primary" : "text-charcoal/40"}`}
          />
          Dashboard Overview
          {activeTab === "dashboard" && (
            <div className="absolute bottom-[-1px] left-0 right-0 h-0.5 bg-primary rounded-full shadow-xs"></div>
          )}
        </button>

        <button
          onClick={() => {
            setActiveTab("leads");
            setSelectedCustomerId(null);
          }}
          className={`pb-3 font-bold text-sm transition-all relative cursor-pointer flex items-center gap-2 shrink-0 whitespace-nowrap ${
            activeTab === "leads"
              ? "text-primary font-black"
              : "text-charcoal/50 hover:text-charcoal"
          }`}
        >
          <Users
            className={`w-4 h-4 ${activeTab === "leads" ? "text-primary" : "text-charcoal/40"}`}
          />
          Leads / Non-Subscribed
          {activeTab === "leads" && (
            <div className="absolute bottom-[-1px] left-0 right-0 h-0.5 bg-primary rounded-full shadow-xs"></div>
          )}
        </button>

        <button
          onClick={() => {
            setActiveTab("deactivated");
            setSelectedCustomerId(null);
          }}
          className={`pb-3 font-bold text-sm transition-all relative cursor-pointer flex items-center gap-2 shrink-0 whitespace-nowrap ${
            activeTab === "deactivated"
              ? "text-rose-600 font-black"
              : "text-charcoal/50 hover:text-charcoal"
          }`}
        >
          <UserX
            className={`w-4 h-4 ${activeTab === "deactivated" ? "text-rose-600" : "text-charcoal/40"}`}
          />
          Deactivated
          {deactivatedCount > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                activeTab === "deactivated"
                  ? "bg-rose-100 text-rose-700"
                  : "bg-silver/30 text-charcoal/60"
              }`}
            >
              {deactivatedCount}
            </span>
          )}
          {activeTab === "deactivated" && (
            <div className="absolute bottom-[-1px] left-0 right-0 h-0.5 bg-rose-600 rounded-full shadow-xs"></div>
          )}
        </button>

        <button
          onClick={() => {
            setActiveTab("detail");
            setSelectedCustomerId(null);
          }}
          className={`pb-3 font-bold text-sm transition-all relative cursor-pointer flex items-center gap-2 shrink-0 whitespace-nowrap ${
            activeTab === "detail"
              ? "text-primary font-black"
              : "text-charcoal/50 hover:text-charcoal"
          }`}
        >
          <Map
            className={`w-4 h-4 ${activeTab === "detail" ? "text-primary" : "text-charcoal/40"}`}
          />
          Customer Map View
          {activeTab === "detail" && (
            <div className="absolute bottom-[-1px] left-0 right-0 h-0.5 bg-primary rounded-full shadow-xs"></div>
          )}
        </button>

        <button
          onClick={() => {
            setActiveTab("customer-qr");
            setSelectedCustomerId(null);
          }}
          className={`pb-3 font-bold text-sm transition-all relative cursor-pointer flex items-center gap-2 shrink-0 whitespace-nowrap ${
            activeTab === "customer-qr"
              ? "text-primary font-black"
              : "text-charcoal/50 hover:text-charcoal"
          }`}
        >
          <QrCode
            className={`w-4 h-4 ${activeTab === "customer-qr" ? "text-primary" : "text-charcoal/40"}`}
          />
          Customer QR
          {activeTab === "customer-qr" && (
            <div className="absolute bottom-[-1px] left-0 right-0 h-0.5 bg-primary rounded-full shadow-xs"></div>
          )}
        </button>

        {isAuthorized && (
          <button
            onClick={() => {
              setActiveTab("trial-approvals");
              setSelectedCustomerId(null);
            }}
            className={`pb-3 font-bold text-sm transition-all relative cursor-pointer flex items-center gap-2 shrink-0 whitespace-nowrap ${
              activeTab === "trial-approvals"
                ? "text-primary font-black"
                : "text-charcoal/50 hover:text-charcoal"
            }`}
          >
            <CheckCircle
              className={`w-4 h-4 ${activeTab === "trial-approvals" ? "text-primary" : "text-charcoal/40"}`}
            />
            Trial Approvals
            {activeTab === "trial-approvals" && (
              <div className="absolute bottom-[-1px] left-0 right-0 h-0.5 bg-primary rounded-full shadow-xs"></div>
            )}
          </button>
        )}

        {selectedCustomerId && (
          <button
            onClick={() => setActiveTab("profile")}
            className={`pb-3 font-bold text-sm transition-all relative cursor-pointer flex items-center gap-2 shrink-0 whitespace-nowrap ${
              activeTab === "profile"
                ? "text-primary font-black"
                : "text-charcoal/50 hover:text-charcoal"
            }`}
          >
            <UserCircle
              className={`w-4 h-4 ${activeTab === "profile" ? "text-primary" : "text-charcoal/40"}`}
            />
            {isLoadingProfile ? "Profile: Loading..." : `Profile: ${selectedCustomer?.name || ""}`}
            {activeTab === "profile" && (
              <div className="absolute bottom-[-1px] left-0 right-0 h-0.5 bg-primary rounded-full shadow-xs"></div>
            )}
          </button>
        )}
      </div>

      {/* 3. Render Sub-Component Pages Modularly */}
      {activeTab === "dashboard" && (
        <CustomerDashboardTab
          customers={customers}
          isLoading={isLoading}
          onViewDetails={handleViewProfile}
          onRefresh={() => {
            fetchCustomers(true);
            refreshDeactivatedCount();
          }}
          mode="subscribed"
        />
      )}

      {activeTab === "leads" && (
        <CustomerDashboardTab
          customers={customers}
          isLoading={isLoading}
          onViewDetails={handleViewProfile}
          onRefresh={() => {
            fetchCustomers(true);
            refreshDeactivatedCount();
          }}
          mode="leads"
        />
      )}

      {activeTab === "deactivated" && (
        <CustomerDashboardTab
          customers={customers}
          isLoading={isLoading}
          onViewDetails={handleViewProfile}
          onRefresh={() => {
            fetchCustomers(true);
            refreshDeactivatedCount();
          }}
          mode="deactivated"
        />
      )}

      {activeTab === "detail" && (
        <CustomerDetailTab
          customers={customers}
          selectedCustomerId={selectedCustomerId}
          setSelectedCustomerId={setSelectedCustomerId}
          onBack={() => {
            setActiveTab("dashboard");
            setSelectedCustomerId(null);
          }}
          onManageProfile={handleViewProfile}
        />
      )}

      {activeTab === "profile" && (
        isLoadingProfile ? (
          <div className="flex items-center justify-center p-20 bg-white rounded-3xl border border-silver/50 shadow-sm mt-8">
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-8 h-8 text-primary animate-spin" />
              <p className="text-xs text-charcoal/40 font-bold uppercase tracking-wider">Fetching Profile Details...</p>
            </div>
          </div>
        ) : selectedCustomer ? (
          <CustomerProfileTab
            customer={selectedCustomer}
            onBack={() => {
              setActiveTab(previousTab !== "profile" ? previousTab : "dashboard");
              setSelectedCustomerId(null);
              setSelectedCustomer(null);
            }}
            onUpdateCustomer={(updatedCustomer) => {
              setSelectedCustomer(updatedCustomer);
              setCustomers((prev) =>
                prev.map((c) => (c.id === updatedCustomer.id ? updatedCustomer : c))
              );
              refreshDeactivatedCount();
            }}
          />
        ) : null
      )}

      {activeTab === "customer-qr" && (
        <CustomerQrTab
          customers={customers}
          isLoading={isLoading}
        />
      )}

      {activeTab === "trial-approvals" && (
        <TrialApprovalsTab
          onViewProfile={handleViewProfile}
        />
      )}

      {/* Toast Notification Banner */}
      {notification && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-4 rounded-2xl shadow-xl border animate-in slide-in-from-bottom-10 duration-300 ${
            notification.type === "success"
              ? "bg-emerald-50 border-emerald-500/20 text-emerald-800"
              : "bg-rose-50 border-rose-500/20 text-rose-800"
          }`}
        >
          <div
            className={`p-1.5 rounded-lg ${
              notification.type === "success"
                ? "bg-emerald-500/10 text-emerald-600"
                : "bg-rose-500/10 text-rose-600"
            }`}
          >
            {notification.type === "success" ? (
              <CheckCircle className="w-5 h-5" />
            ) : (
              <AlertTriangle className="w-5 h-5" />
            )}
          </div>
          <div>
            <h4 className="font-bold text-sm">
              {notification.title || (notification.type === "success" ? "Auto-Assignment Complete" : "Error Occurred")}
            </h4>
            <p className="text-xs opacity-90 mt-0.5 whitespace-pre-line">{notification.message}</p>
          </div>
          <button
            onClick={() => setNotification(null)}
            className="ml-4 text-xs font-bold opacity-50 hover:opacity-100 transition-opacity cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}
      {/* Create Customer Modal */}
      <CreateCustomerModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSuccess={() => fetchCustomers(true)}
      />
      {/* Bulk Import Customers Modal */}
      <BulkCreateCustomersModal
        isOpen={isBulkModalOpen}
        onClose={() => setIsBulkModalOpen(false)}
        onSuccess={() => fetchCustomers(true)}
      />
    </div>
  );
};

export default CustomerPage;
