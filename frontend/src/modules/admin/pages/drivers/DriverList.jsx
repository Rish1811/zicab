import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Search,
  MoreVertical,
  FileText,
  Star,
  Plus,
  Eye,
  Edit2,
  Key,
  XCircle,
  Trash2,
  Lock,
  Loader2,
  ChevronRight,
  ChevronLeft,
  LayoutGrid,
  Wallet,
  Users,
  MapPin,
  CalendarDays,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { adminService } from '../../services/adminService';
import { AnimatePresence } from 'framer-motion';
import autoImage from '../../../../assets/driver-cards/auto.jpg';
import carImage from '../../../../assets/driver-cards/car.jpg';
import bikeImage from '../../../../assets/driver-cards/bike.jpg';
import busImage from '../../../../assets/driver-cards/bus.jpg';

const ACTION_MENU_WIDTH = 220;
const ACTION_MENU_GAP = 8;
const ACTION_MENU_MAX_HEIGHT = 300;
const SUMMARY_REFRESH_MS = 30000;

/// The four vehicle groups, in the order the cards and tabs show them.
const VEHICLE_GROUPS = [
  { key: 'auto', label: 'Auto', cardLabel: 'Auto Drivers', image: autoImage, tint: 'bg-emerald-50 border-emerald-100', ring: 'ring-emerald-400', accent: 'text-emerald-700', pill: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { key: 'car', label: 'Car', cardLabel: 'Car Drivers', image: carImage, tint: 'bg-blue-50 border-blue-100', ring: 'ring-blue-400', accent: 'text-blue-700', pill: 'bg-blue-50 text-blue-700 border-blue-200' },
  { key: 'bike', label: 'Bike', cardLabel: 'Bike Drivers', image: bikeImage, tint: 'bg-violet-50 border-violet-100', ring: 'ring-violet-400', accent: 'text-violet-700', pill: 'bg-violet-50 text-violet-700 border-violet-200' },
  { key: 'bus', label: 'Bus', cardLabel: 'Bus Drivers', image: busImage, tint: 'bg-sky-50 border-sky-100', ring: 'ring-sky-400', accent: 'text-sky-700', pill: 'bg-sky-50 text-sky-700 border-sky-200' },
];
const GROUP_BY_KEY = Object.fromEntries(VEHICLE_GROUPS.map((group) => [group.key, group]));

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Status' },
  { value: 'approved', label: 'Approved' },
  { value: 'online', label: 'Online' },
  { value: 'on_ride', label: 'On a ride' },
  { value: 'offline', label: 'Offline' },
  { value: 'pending', label: 'Pending' },
  { value: 'disapproved', label: 'Disapproved' },
];

const ADDED_OPTIONS = [
  { value: '', label: 'Added: Any time' },
  { value: 'today', label: 'Added today' },
  { value: 'week', label: 'Last 7 days' },
  { value: 'month', label: 'Last 30 days' },
  { value: '90days', label: 'Last 90 days' },
];

const LIVE_STATUS_STYLE = {
  online: { label: 'Online', className: 'bg-green-50 text-green-700 border-green-200', dot: 'bg-green-500' },
  on_ride: { label: 'On a ride', className: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-500' },
  offline: { label: 'Offline', className: 'bg-gray-100 text-gray-600 border-gray-200', dot: 'bg-gray-400' },
  pending: { label: 'Pending', className: 'bg-yellow-50 text-yellow-700 border-yellow-200', dot: 'bg-yellow-500' },
  disapproved: { label: 'Disapproved', className: 'bg-red-50 text-red-700 border-red-200', dot: 'bg-red-500' },
  active: { label: 'Active', className: 'bg-sky-50 text-sky-700 border-sky-200', dot: 'bg-sky-500' },
};

const formatNumber = (value) => Number(value || 0).toLocaleString('en-IN');

const formatPhone = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  const local = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  if (local.length === 10) return `+91 ${local.slice(0, 5)} ${local.slice(5)}`;
  return phone || 'N/A';
};

const formatAddedDate = (value) => {
  if (!value) return 'N/A';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'N/A';
  const day = date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const time = date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  return `${day}, ${time}`;
};

/// "GPS 2 min ago" under the location, so a stale position is obvious.
const formatGpsAge = (value) => {
  if (!value) return '';
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return '';
  const minutes = Math.floor((Date.now() - time) / 60000);
  if (minutes < 1) return 'GPS just now';
  if (minutes < 60) return `GPS ${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `GPS ${hours} h ago`;
  return `GPS ${Math.floor(hours / 24)} d ago`;
};

const initialsOf = (name) => String(name || '?')
  .trim()
  .split(/\s+/)
  .slice(0, 2)
  .map((part) => part.charAt(0).toUpperCase())
  .join('') || '?';

/// Page numbers around the current one, with ellipses: 1 2 3 4 5 … 40.
const pageWindow = (current, total) => {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const pages = new Set([1, total, current - 1, current, current + 1]);
  if (current <= 4) [2, 3, 4, 5].forEach((page) => pages.add(page));
  if (current >= total - 3) [total - 1, total - 2, total - 3, total - 4].forEach((page) => pages.add(page));
  const sorted = [...pages].filter((page) => page >= 1 && page <= total).sort((a, b) => a - b);
  const result = [];
  sorted.forEach((page, index) => {
    if (index > 0 && page - sorted[index - 1] > 1) result.push('…');
    result.push(page);
  });
  return result;
};

const VehicleCard = ({ group, stats, selected, isLoading, onSelect }) => {
  const isBus = group.key === 'bus';
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`text-left rounded-xl border p-3.5 transition-all hover:shadow-md ${group.tint} ${selected ? `ring-2 ${group.ring}` : ''}`}
    >
      <div className="flex items-center gap-3">
        <img src={group.image} alt="" className="w-16 h-16 object-contain mix-blend-multiply shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold text-gray-800">{group.cardLabel}</div>
          <div className={`text-2xl font-extrabold leading-tight ${group.accent}`}>
            {isLoading ? '…' : formatNumber(stats?.total)}
          </div>
        </div>
        <ChevronRight size={16} className="text-gray-400 shrink-0" />
      </div>
      <div className="mt-2 flex items-center gap-4 text-[12px]">
        {isBus ? (
          <span className="text-gray-500">No live online status for bus drivers</span>
        ) : (
          <>
            <span className="flex items-center gap-1.5 text-gray-700">
              <span className="w-2 h-2 rounded-full bg-green-500" />
              Online <b>{isLoading ? '…' : formatNumber(stats?.online)}</b>
            </span>
            <span className="flex items-center gap-1.5 text-gray-500">
              <span className="w-2 h-2 rounded-full bg-gray-400" />
              Offline <b className="text-gray-700">{isLoading ? '…' : formatNumber(stats?.offline)}</b>
            </span>
          </>
        )}
      </div>
      <div className="mt-2.5 pt-2.5 border-t border-black/5 grid grid-cols-3 text-[11px] text-gray-500">
        <span>Active <b className="text-gray-800">{isLoading ? '…' : formatNumber(stats?.active)}</b></span>
        <span className="text-center">Pending <b className="text-gray-800">{isLoading ? '…' : formatNumber(stats?.pending)}</b></span>
        <span className="text-right">Suspended <b className="text-gray-800">{isLoading ? '…' : formatNumber(stats?.suspended)}</b></span>
      </div>
    </button>
  );
};

const DriverList = ({ mode = 'approved' }) => {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [vehicleTab, setVehicleTab] = useState('all');
  const [liveStatus, setLiveStatus] = useState(mode === 'active' ? 'online' : 'all');
  const [cityId, setCityId] = useState('');
  const [addedRange, setAddedRange] = useState('');
  const [activeMenu, setActiveMenu] = useState(null);
  const [menuPosition, setMenuPosition] = useState(null);
  const [passwordModal, setPasswordModal] = useState({ isOpen: false, driverId: null, password: '', isSubmitting: false });
  const [drivers, setDrivers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [paginator, setPaginator] = useState(null);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const latestRequestIdRef = useRef(0);
  const hasLoadedRef = useRef(false);

  const fetchSummary = useCallback(async () => {
    try {
      const response = await adminService.getDriversSummary();
      if (response?.success) setSummary(response.data || null);
    } catch {
      // The cards are extra; the table still works without them.
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSummary();
    const intervalId = window.setInterval(fetchSummary, SUMMARY_REFRESH_MS);
    return () => window.clearInterval(intervalId);
  }, [fetchSummary]);

  const fetchDrivers = useCallback(async ({ nextPage = page, nextLimit = itemsPerPage, nextSearch = searchTerm } = {}) => {
    const requestId = latestRequestIdRef.current + 1;
    latestRequestIdRef.current = requestId;
    if (!hasLoadedRef.current) setIsLoading(true);
    else setIsRefreshing(true);
    setError('');
    try {
      const responseData = await adminService.getDrivers(nextPage, nextLimit, {
        ...(vehicleTab !== 'all' ? { vehicleType: vehicleTab } : {}),
        ...(liveStatus !== 'all' ? { liveStatus } : {}),
        ...(cityId ? { serviceLocationId: cityId } : {}),
        ...(addedRange ? { addedRange } : {}),
        search: String(nextSearch || '').trim(),
      });
      if (requestId !== latestRequestIdRef.current) return;
      if (responseData.success) {
        const rows = (responseData.data?.results || []).map((d) => ({
          id: d._id,
          isBus: Boolean(d.is_bus_driver),
          busServiceId: d.bus_service_id || null,
          name: d.name || 'Unknown',
          driverCode: d.driver_code || '',
          phone: d.phone || d.mobile || '',
          vehicleNumber: d.vehicle_number || '',
          vehicleGroup: String(d.vehicle_type || '').toLowerCase(),
          vehicleLabel: d.is_bus_driver ? (d.bus_name || 'Bus') : (d.vehicle_icon_type || d.vehicle_type || ''),
          liveStatus: d.live_status || (d.isOnline ? 'online' : 'offline'),
          zoneName: d.zone_name || '',
          cityName: d.service_location_name || d.city || '',
          gpsAt: d.location_updated_at || null,
          rating: Number(d.rating_count || 0) > 0 ? Number(d.rating || 0) : 0,
          walletBalance: Number(d.wallet_balance ?? d.wallet?.balance ?? 0),
          registeredAt: d.createdAt || null,
        }));
        setDrivers(rows);
        setPaginator(responseData.data?.paginator || null);
        hasLoadedRef.current = true;
      } else {
        setError(responseData.message || 'Failed to fetch drivers');
      }
    } catch (err) {
      if (requestId !== latestRequestIdRef.current) return;
      setError(err.message || 'Network error occurred.');
    } finally {
      if (requestId === latestRequestIdRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [addedRange, cityId, itemsPerPage, liveStatus, page, searchTerm, vehicleTab]);

  useEffect(() => {
    const trimmed = String(searchTerm || '').trim();
    const delay = trimmed ? 250 : 0;
    const timeoutId = window.setTimeout(() => {
      fetchDrivers({ nextPage: page, nextLimit: itemsPerPage, nextSearch: trimmed });
    }, delay);
    return () => window.clearTimeout(timeoutId);
  }, [fetchDrivers, itemsPerPage, page, searchTerm]);

  const selectVehicle = (key) => {
    setVehicleTab(key);
    // Bus drivers have no online state, so those filters would show nothing.
    if (key === 'bus' && ['online', 'offline', 'on_ride'].includes(liveStatus)) setLiveStatus('all');
    setPage(1);
  };

  const refreshAll = () => {
    fetchSummary();
    fetchDrivers({ nextPage: page, nextLimit: itemsPerPage, nextSearch: searchTerm });
  };

  const closeMenu = () => {
    setActiveMenu(null);
    setMenuPosition(null);
  };

  const toggleMenu = (e, driver) => {
    e.stopPropagation();
    if (activeMenu?.id === driver.id) {
      closeMenu();
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const viewportPadding = 12;
    const spaceBelow = window.innerHeight - rect.bottom - ACTION_MENU_GAP;
    const spaceAbove = rect.top - ACTION_MENU_GAP;
    const openUp = spaceBelow < 240 && spaceAbove > spaceBelow;

    const left = Math.min(
      Math.max(viewportPadding, rect.right - ACTION_MENU_WIDTH),
      window.innerWidth - ACTION_MENU_WIDTH - viewportPadding,
    );

    setMenuPosition({
      left,
      ...(openUp
        ? { bottom: Math.max(viewportPadding, window.innerHeight - rect.top + ACTION_MENU_GAP) }
        : {
          top: Math.max(
            viewportPadding,
            Math.min(
              rect.bottom + ACTION_MENU_GAP,
              window.innerHeight - ACTION_MENU_MAX_HEIGHT - viewportPadding,
            ),
          ),
        }),
    });
    setActiveMenu(driver);
  };

  useEffect(() => {
    if (!activeMenu) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') closeMenu();
    };

    const handleReset = () => closeMenu();

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleReset, true);
    window.addEventListener('resize', handleReset);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleReset, true);
      window.removeEventListener('resize', handleReset);
    };
  }, [activeMenu]);

  const handleAction = async (action, driverId) => {
    const confirmMsg = action === 'delete' ? 'Are you sure you want to delete this driver?' : 'Are you sure you want to disapprove this driver?';
    if (action !== 'password' && !window.confirm(confirmMsg)) return;

    try {
      let resData;
      if (action === 'delete') {
        resData = await adminService.deleteDriver(driverId);
      } else if (action === 'disapprove') {
        resData = await adminService.updateDriverStatus(driverId, { approve: false, status: 'disapproved', active: false });
      } else if (action === 'password') {
        setPasswordModal(prev => ({ ...prev, isSubmitting: true }));
        resData = await adminService.updateDriverPassword(driverId, passwordModal.password);
      }

      if (resData.success) {
        alert(`${action.charAt(0).toUpperCase() + action.slice(1)} successful`);
        if (action === 'delete' || action === 'disapprove') {
          refreshAll();
        }
        if (action === 'password') {
          setPasswordModal({ isOpen: false, driverId: null, password: '', isSubmitting: false });
        }
      } else {
        alert(resData.message || `Failed to ${action}`);
        if (action === 'password') setPasswordModal(prev => ({ ...prev, isSubmitting: false }));
      }
    } catch (err) {
      alert(err.message || `Network error during ${action}`);
      if (action === 'password') setPasswordModal(prev => ({ ...prev, isSubmitting: false }));
    }
  };

  const groups = summary?.groups || {};
  const cities = summary?.cities || [];
  const totalPages = Math.max(1, Number(paginator?.last_page || 1));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const totalEntries = Number(paginator?.total || 0);
  const perPage = Number(paginator?.per_page || itemsPerPage);
  const startIndex = (safePage - 1) * perPage;
  const showingFrom = totalEntries === 0 ? 0 : startIndex + 1;
  const showingTo = totalEntries === 0 ? 0 : Math.min(startIndex + drivers.length, totalEntries);
  const title = mode === 'active' ? 'Active Drivers' : 'All Drivers';

  const menuItemClass = 'w-full flex items-center gap-2.5 px-3 py-2 hover:bg-gray-50 text-gray-700 rounded-lg transition-colors text-sm font-medium';

  return (
    <div className="min-h-screen bg-[#F5F8FC] p-3 lg:p-5 font-sans text-gray-900">
      {error && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
          {error}
        </div>
      )}

      {/* Header */}
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-blue-600/10 text-blue-600 flex items-center justify-center">
            <Users size={22} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-900 leading-tight">{title}</h1>
            <p className="text-[13px] text-gray-500">
              View and manage all drivers across all vehicle types
              {summary?.liveGpsMinutes ? (
                <span className="text-gray-400"> · Online = sent GPS in the last {summary.liveGpsMinutes} min</span>
              ) : null}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={refreshAll}
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50"
          title="Refresh"
        >
          <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {/* Vehicle cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 mb-4">
        {VEHICLE_GROUPS.map((group) => (
          <VehicleCard
            key={group.key}
            group={group}
            stats={groups[group.key]}
            isLoading={summaryLoading && !summary}
            selected={vehicleTab === group.key}
            onSelect={() => selectVehicle(vehicleTab === group.key ? 'all' : group.key)}
          />
        ))}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
        {/* Filters */}
        <div className="p-3 flex flex-col xl:flex-row gap-2.5 xl:items-center border-b border-gray-100">
          <div className="relative flex-1 min-w-0">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              className="w-full pl-9 pr-3 py-2 text-[13px] border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-blue-400"
              placeholder="Search by name, phone or vehicle no..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5">
            <select
              value={vehicleTab}
              onChange={(e) => selectVehicle(e.target.value)}
              className="border border-gray-200 rounded-lg px-2.5 py-2 text-[13px] text-gray-700 bg-white focus:outline-none focus:border-blue-400"
            >
              <option value="all">All Vehicle Types</option>
              {VEHICLE_GROUPS.map((group) => (
                <option key={group.key} value={group.key}>{group.label}</option>
              ))}
            </select>
            <select
              value={liveStatus}
              onChange={(e) => {
                setLiveStatus(e.target.value);
                setPage(1);
              }}
              className="border border-gray-200 rounded-lg px-2.5 py-2 text-[13px] text-gray-700 bg-white focus:outline-none focus:border-blue-400"
            >
              {STATUS_OPTIONS
                .filter((option) => vehicleTab !== 'bus' || !['online', 'offline', 'on_ride'].includes(option.value))
                .map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
            </select>
            <select
              value={cityId}
              onChange={(e) => {
                setCityId(e.target.value);
                setPage(1);
              }}
              disabled={vehicleTab === 'bus'}
              className="border border-gray-200 rounded-lg px-2.5 py-2 text-[13px] text-gray-700 bg-white focus:outline-none focus:border-blue-400 disabled:opacity-50"
            >
              <option value="">All Cities</option>
              {cities.map((city) => (
                <option key={city.id} value={city.id}>{city.name}</option>
              ))}
            </select>
            <select
              value={addedRange}
              onChange={(e) => {
                setAddedRange(e.target.value);
                setPage(1);
              }}
              className="border border-gray-200 rounded-lg px-2.5 py-2 text-[13px] text-gray-700 bg-white focus:outline-none focus:border-blue-400"
            >
              {ADDED_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <button
              onClick={() => navigate('/admin/drivers/create')}
              className="col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 px-3.5 py-2 text-[13px] text-white font-semibold bg-blue-600 rounded-lg shadow-sm hover:bg-blue-700 transition-colors"
            >
              <Plus size={15} /> Add Driver
            </button>
          </div>
        </div>

        {/* Vehicle tabs */}
        <div className="px-3 pt-3">
          <div className="flex overflow-x-auto rounded-lg border border-gray-200 bg-gray-50">
            {[{ key: 'all', label: 'All Vehicles' }, ...VEHICLE_GROUPS].map((tab) => {
              const active = vehicleTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => selectVehicle(tab.key)}
                  className={`flex-1 min-w-[110px] flex items-center justify-center gap-2 px-3 py-2.5 text-[13px] font-semibold transition-colors border-r last:border-r-0 border-gray-200 ${active ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-white'}`}
                >
                  {tab.key === 'all'
                    ? <LayoutGrid size={15} />
                    : <img src={tab.image} alt="" className={`w-5 h-5 object-contain ${active ? '' : 'mix-blend-multiply'}`} />}
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto px-3 pt-3">
          <table className="w-full text-left border-collapse whitespace-nowrap">
            <thead>
              <tr className="border-b border-gray-200 text-[12px] font-semibold text-gray-600">
                <th className="px-3 py-2.5">Driver Name</th>
                <th className="px-3 py-2.5">Phone Number</th>
                <th className="px-3 py-2.5">Vehicle Number</th>
                <th className="px-3 py-2.5">Vehicle Type</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Location</th>
                <th className="px-3 py-2.5">Added Date</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-[13px] text-gray-700">
              {isLoading ? (
                <tr>
                  <td colSpan="8" className="px-3 py-8 text-center text-gray-400">
                    <Loader2 size={18} className="animate-spin inline mr-2" />Loading drivers...
                  </td>
                </tr>
              ) : drivers.length === 0 ? (
                <tr>
                  <td colSpan="8" className="px-3 py-8 text-center text-gray-400">No drivers match these filters.</td>
                </tr>
              ) : (
                drivers.map((driver) => {
                  const group = GROUP_BY_KEY[driver.vehicleGroup];
                  const status = LIVE_STATUS_STYLE[driver.liveStatus] || LIVE_STATUS_STYLE.offline;
                  // A zone is often named after its city ("Bangalore, Bangalore").
                  const location = [...new Set([driver.zoneName, driver.cityName].filter(Boolean))].join(', ');
                  return (
                    <tr key={driver.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => !driver.isBus && navigate(`/admin/drivers/${driver.id}`)}
                          className="flex items-center gap-2.5 text-left"
                        >
                          <span className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center justify-center shrink-0">
                            {initialsOf(driver.name)}
                          </span>
                          <span>
                            <span className="block font-semibold text-gray-900 hover:text-blue-700">{driver.name}</span>
                            <span className="flex items-center gap-1.5 text-[11px] text-gray-400">
                              {driver.driverCode ? <span className="font-mono">{driver.driverCode}</span> : null}
                              {driver.rating > 0 ? (
                                <span className="flex items-center gap-0.5 text-amber-600">
                                  <Star size={10} className="fill-amber-400 text-amber-400" />{driver.rating.toFixed(1)}
                                </span>
                              ) : null}
                            </span>
                          </span>
                        </button>
                      </td>
                      <td className="px-3 py-2 font-medium">{formatPhone(driver.phone)}</td>
                      <td className="px-3 py-2 font-medium uppercase">{driver.vehicleNumber || '—'}</td>
                      <td className="px-3 py-2">
                        {group ? (
                          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[12px] font-semibold ${group.pill}`}>
                            <img src={group.image} alt="" className="w-4 h-4 object-contain mix-blend-multiply" />
                            {group.label}
                            {driver.vehicleLabel && driver.vehicleLabel.toLowerCase() !== group.key ? (
                              <span className="font-normal opacity-70 capitalize">· {driver.vehicleLabel}</span>
                            ) : null}
                          </span>
                        ) : (
                          <span className="text-gray-400">{driver.vehicleLabel || '—'}</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[12px] font-semibold ${status.className}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
                          {status.label}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <span className="flex items-start gap-1.5">
                          <MapPin size={14} className="text-gray-400 mt-0.5 shrink-0" />
                          <span>
                            <span className="block">{location || '—'}</span>
                            {!driver.isBus && driver.gpsAt ? (
                              <span className="block text-[11px] text-gray-400">{formatGpsAge(driver.gpsAt)}</span>
                            ) : null}
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-2 text-gray-600">
                        <span className="flex items-center gap-1.5">
                          <CalendarDays size={14} className="text-gray-400" />
                          {formatAddedDate(driver.registeredAt)}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          onClick={(e) => toggleMenu(e, driver)}
                          className="w-7 h-7 inline-flex items-center justify-center rounded-md hover:bg-gray-100 text-gray-500 transition-colors"
                          aria-label="Driver actions"
                        >
                          <MoreVertical size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="p-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-[13px] text-gray-500">
          <div className="flex items-center gap-3">
            <span>Showing {formatNumber(showingFrom)} to {formatNumber(showingTo)} of {formatNumber(totalEntries)} drivers</span>
            <span className="flex items-center gap-1.5">
              <select
                value={itemsPerPage}
                onChange={(e) => {
                  setItemsPerPage(parseInt(e.target.value, 10));
                  setPage(1);
                }}
                className="border border-gray-200 rounded-md px-1.5 py-1 text-xs text-gray-700 font-semibold focus:outline-none focus:border-blue-400"
              >
                {[10, 25, 50, 100, 250, 500, 1000].map((size) => (
                  <option key={size} value={size}>{size}</option>
                ))}
              </select>
              per page
              {isRefreshing && <Loader2 size={13} className="animate-spin text-blue-500" />}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              className="w-8 h-8 flex items-center justify-center rounded-md border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40"
              disabled={safePage <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              aria-label="Previous page"
            >
              <ChevronLeft size={15} />
            </button>
            {pageWindow(safePage, totalPages).map((item, index) => (
              item === '…' ? (
                <span key={`gap-${index}`} className="px-1.5 text-gray-400">…</span>
              ) : (
                <button
                  key={item}
                  onClick={() => setPage(item)}
                  className={`min-w-[2rem] h-8 px-2 rounded-md border text-[13px] font-semibold ${item === safePage ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'}`}
                >
                  {item}
                </button>
              )
            ))}
            <button
              className="w-8 h-8 flex items-center justify-center rounded-md border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40"
              disabled={safePage >= totalPages}
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              aria-label="Next page"
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>

      {activeMenu && menuPosition && createPortal(
        <>
          <div className="fixed inset-0 z-[9998] bg-transparent" onClick={closeMenu} />
          <div
            className="fixed z-[9999] bg-white rounded-xl shadow-xl border border-gray-200 p-1.5 overflow-y-auto transform origin-top-right transition-all"
            style={{
              width: ACTION_MENU_WIDTH,
              maxHeight: `min(${ACTION_MENU_MAX_HEIGHT}px, calc(100vh - 24px))`,
              ...menuPosition,
            }}
          >
            {activeMenu.isBus ? (
              <>
                {activeMenu.busServiceId ? (
                  <button
                    onClick={() => {
                      closeMenu();
                      navigate(`/admin/bus-service/${activeMenu.busServiceId}`);
                    }}
                    className={menuItemClass}
                  >
                    <ExternalLink size={15} className="text-sky-600" /> Open Bus Service
                  </button>
                ) : null}
                <button
                  onClick={() => {
                    closeMenu();
                    navigate('/admin/bus-service/pending-drivers');
                  }}
                  className={menuItemClass}
                >
                  <Users size={15} className="text-gray-500" /> Bus Driver Sign-ups
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    closeMenu();
                    navigate(`/admin/drivers/${activeMenu.id}`);
                  }}
                  className={menuItemClass}
                >
                  <Eye size={15} className="text-gray-500" /> View Profile
                </button>
                <button
                  onClick={() => {
                    closeMenu();
                    navigate(`/admin/drivers/${activeMenu.id}?tab=Documents`);
                  }}
                  className={menuItemClass}
                >
                  <FileText size={15} className="text-indigo-600" /> Documents
                </button>
                <button
                  onClick={() => {
                    closeMenu();
                    navigate(`/admin/drivers/${activeMenu.id}?tab=Payment History`);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-emerald-50 hover:text-emerald-700 text-gray-700 rounded-lg transition-colors text-sm font-medium"
                >
                  <Wallet size={15} className="text-emerald-600" /> Wallet · ₹{activeMenu.walletBalance.toFixed(2)}
                </button>
                <button
                  onClick={() => {
                    closeMenu();
                    navigate(`/admin/drivers/edit/${activeMenu.id}`);
                  }}
                  className={menuItemClass}
                >
                  <Edit2 size={15} className="text-yellow-600" /> Edit Details
                </button>
                <button
                  onClick={() => {
                    const id = activeMenu.id;
                    closeMenu();
                    setPasswordModal({ isOpen: true, driverId: id, password: '', isSubmitting: false });
                  }}
                  className={menuItemClass}
                >
                  <Key size={15} className="text-blue-600" /> Reset Password
                </button>
                {activeMenu.liveStatus !== 'disapproved' && activeMenu.liveStatus !== 'pending' ? (
                  <button
                    onClick={() => {
                      const id = activeMenu.id;
                      closeMenu();
                      handleAction('disapprove', id);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-red-50 hover:text-red-700 text-gray-700 rounded-lg transition-colors text-sm font-medium"
                  >
                    <XCircle size={15} className="text-red-600" /> Disapprove
                  </button>
                ) : null}
                <div className="h-px bg-gray-100 my-1 mx-1" />
                <button
                  onClick={() => {
                    const id = activeMenu.id;
                    closeMenu();
                    handleAction('delete', id);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-red-50 hover:text-red-700 text-gray-700 rounded-lg transition-colors text-sm font-medium"
                >
                  <Trash2 size={15} className="text-red-600" /> Delete Driver
                </button>
              </>
            )}
          </div>
        </>,
        document.body,
      )}

      {/* Password Modal */}
      <AnimatePresence>
        {passwordModal.isOpen && (
          <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl border border-gray-100 overflow-hidden p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Update Password</h3>
                  <p className="text-xs text-gray-500 mt-0.5">Set a new password for this driver</p>
                </div>
                <button
                  onClick={() => setPasswordModal({ isOpen: false, driverId: null, password: '', isSubmitting: false })}
                  className="text-gray-400 hover:text-gray-900 transition-colors"
                >
                  <XCircle size={20} />
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1.5">New Password</label>
                <div className="relative">
                  <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Enter new password"
                    autoFocus
                    className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-yellow-400 focus:border-yellow-400 transition-colors"
                    value={passwordModal.password}
                    onChange={(e) => setPasswordModal(prev => ({ ...prev, password: e.target.value }))}
                  />
                </div>
                <p className="text-[10px] text-gray-400 mt-1.5">Minimum 8 characters required.</p>
              </div>

              <button
                onClick={() => {
                  if (passwordModal.password.length < 4) { alert('Password too short'); return; }
                  handleAction('password', passwordModal.driverId);
                }}
                disabled={passwordModal.isSubmitting || !passwordModal.password}
                className="w-full py-2 bg-yellow-400 text-black rounded-lg text-sm font-bold shadow-sm hover:bg-yellow-500 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {passwordModal.isSubmitting ? <Loader2 className="animate-spin" size={15} /> : <Key size={15} />}
                Update Password
              </button>
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default DriverList;
