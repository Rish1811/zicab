import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Ban, CheckCircle2, Eye, Loader2, RefreshCw, Search, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { adminService } from '../../services/adminService';

/**
 * Suspicious rides: rides that look booked by the driver themself (from a rider
 * account, often on their own phone) to earn challenge days, referral rewards
 * and cashback.
 *
 * Each completed ride is scored on the signs below. "Flagged" rides earn no
 * rewards until cleared here; "Watch" rides are only listed. A rider and a
 * driver with the same phone number are never matched at all.
 */

const unwrap = (response) => response?.data?.data ?? response?.data ?? response ?? {};
const errorText = (err, fallback) => err?.response?.data?.message || err?.message || fallback;
const timeText = (value) => (value ? new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');
const inputClass = 'border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:border-yellow-400 focus:ring-1 focus:ring-yellow-400 outline-none';

const SIGNAL_LABELS = {
  same_phone: 'Same phone number',
  confirmed_pair: 'Pair confirmed fake before',
  same_ip: 'Same IP address',
  no_movement: 'Ended at the pickup',
  short_trip: 'Too quick',
  repeat_pair: 'Same rider again',
  repeat_pair_heavy: 'Same rider many times',
  new_rider: 'New rider account',
};

const LevelChip = ({ level, score }) => (
  level === 'flagged'
    ? <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-50 text-red-700"><ShieldAlert size={11} />Flagged · {score}</span>
    : <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700"><Eye size={11} />Watch · {score}</span>
);

const ReviewChip = ({ review }) => {
  if (review?.status === 'confirmed') return <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-gray-900 text-white"><XCircle size={11} />Fake</span>;
  if (review?.status === 'cleared') return <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-green-50 text-green-700"><CheckCircle2 size={11} />Cleared</span>;
  return <span className="text-[11px] font-semibold text-gray-400">Not reviewed</span>;
};

const Stat = ({ label, value, tone }) => (
  <div className="bg-white rounded-xl border border-gray-200 px-4 py-3">
    <p className="text-xs font-medium text-gray-500">{label}</p>
    <p className={`text-2xl font-bold ${tone || 'text-gray-900'}`}>{value}</p>
  </div>
);

const SuspiciousRides = () => {
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({});
  const [paginator, setPaginator] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [level, setLevel] = useState('all');
  const [review, setReview] = useState('pending');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const body = unwrap(await adminService.getSuspiciousRides({ level, review, search, page, limit }));
      setRows(Array.isArray(body.results) ? body.results : []);
      setSummary(body.summary || {});
      setPaginator(body.paginator || { current_page: 1, last_page: 1, total: 0 });
    } catch (err) {
      toast.error(errorText(err, 'Could not load suspicious rides'));
    } finally {
      setLoading(false);
    }
  }, [level, review, search, page, limit]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const decide = async (ride, decision) => {
    const question = decision === 'confirmed'
      ? 'Mark this ride as fake? It keeps no rewards, and this rider and driver will never be matched again.'
      : 'Clear this ride as real? Its held cashback and challenge day are given now.';
    if (!window.confirm(question)) return;
    setBusyId(ride.id);
    try {
      await adminService.reviewSuspiciousRide(ride.id, { decision });
      toast.success(decision === 'confirmed' ? 'Marked as fake' : 'Ride cleared');
      await load();
    } catch (err) {
      toast.error(errorText(err, 'Could not save'));
    } finally {
      setBusyId('');
    }
  };

  const blockRider = async (ride) => {
    if (!ride.rider?.id) return;
    if (!window.confirm(`Block rider ${ride.rider.name || ride.rider.phone}? They will not be able to book.`)) return;
    setBusyId(ride.id);
    try {
      await adminService.updateUser(ride.rider.id, { active: false });
      toast.success('Rider blocked');
      await load();
    } catch (err) {
      toast.error(errorText(err, 'Could not block the rider'));
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2"><ShieldAlert size={20} className="text-red-500" />Suspicious Rides</h1>
          <p className="text-sm text-gray-500 max-w-3xl">
            Rides that look booked by the driver themself. A <b>flagged</b> ride (score {summary.flagScore ?? 60}+) earns no cashback,
            challenge day or referral reward until you clear it. <b>Watch</b> rides (score {summary.watchScore ?? 30}+) are only listed.
            A rider and a driver with the same phone number are never matched.
          </p>
        </div>
        <button type="button" onClick={load} className="inline-flex items-center gap-1.5 text-sm font-semibold border border-gray-200 rounded-lg px-3 py-2 bg-white hover:bg-gray-50">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Flagged, last 7 days" value={summary.flagged7d ?? 0} tone="text-red-600" />
        <Stat label="Drivers flagged, 7 days" value={summary.flaggedDrivers7d ?? 0} tone="text-red-600" />
        <Stat label="Watch, last 7 days" value={summary.watch7d ?? 0} tone="text-amber-600" />
        <Stat label="Confirmed fake, 7 days" value={summary.confirmed7d ?? 0} />
      </div>

      <div className="bg-white rounded-xl border border-gray-200">
        <div className="px-4 py-3 border-b border-gray-100 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Rider or driver name / phone, vehicle no., IP, ride id"
              className={`${inputClass} w-full pl-9`}
            />
          </div>
          <select value={level} onChange={(e) => { setLevel(e.target.value); setPage(1); }} className={inputClass}>
            <option value="all">Flagged and watch</option>
            <option value="flagged">Flagged only</option>
            <option value="watch">Watch only</option>
          </select>
          <select value={review} onChange={(e) => { setReview(e.target.value); setPage(1); }} className={inputClass}>
            <option value="pending">Not reviewed</option>
            <option value="confirmed">Confirmed fake</option>
            <option value="cleared">Cleared</option>
            <option value="all">Any review</option>
          </select>
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <span>Show</span>
            <select value={limit} onChange={(e) => { setLimit(Number(e.target.value) || 50); setPage(1); }} className={inputClass}>
              {[25, 50, 100, 250, 500, 1000].map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-[11px] uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-4 py-2.5">Ride</th>
                <th className="px-4 py-2.5">Rider</th>
                <th className="px-4 py-2.5">Driver</th>
                <th className="px-4 py-2.5">Why</th>
                <th className="px-4 py-2.5">IPs (booked / accepted)</th>
                <th className="px-4 py-2.5">Review</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading && rows.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-gray-400"><Loader2 size={18} className="animate-spin inline" /></td></tr>
              )}
              {!loading && rows.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-gray-400">No suspicious rides here.</td></tr>
              )}
              {rows.map((ride) => (
                <tr key={ride.id} className="align-top">
                  <td className="px-4 py-3 min-w-[190px]">
                    <div className="flex items-center gap-2 mb-1"><LevelChip level={ride.level} score={ride.score} /></div>
                    <p className="font-semibold text-gray-900">Rs {Number(ride.fare || 0).toFixed(0)} · {(Number(ride.estimatedDistanceMeters || 0) / 1000).toFixed(1)} km</p>
                    <p className="text-xs text-gray-500">{timeText(ride.completedAt)} · #{ride.id.slice(-6)}</p>
                    <p className="text-xs text-gray-400 truncate max-w-[220px]" title={`${ride.pickupAddress} → ${ride.dropAddress}`}>{ride.pickupAddress || '—'} → {ride.dropAddress || '—'}</p>
                  </td>
                  <td className="px-4 py-3 min-w-[150px]">
                    {ride.rider ? (
                      <>
                        <Link to={`/admin/users/${ride.rider.id}`} className="font-semibold text-gray-900 hover:underline">{ride.rider.name || 'Rider'}</Link>
                        <p className="text-xs text-gray-500">{ride.rider.phone}</p>
                        {!ride.rider.active && <p className="text-[11px] font-bold text-red-600">Blocked</p>}
                      </>
                    ) : '—'}
                  </td>
                  <td className="px-4 py-3 min-w-[150px]">
                    {ride.driver ? (
                      <>
                        <Link to={`/admin/drivers/${ride.driver.id}`} className="font-semibold text-gray-900 hover:underline">{ride.driver.name || 'Driver'}</Link>
                        <p className="text-xs text-gray-500">{ride.driver.phone}</p>
                        <p className="text-xs text-gray-400">{ride.driver.vehicleNumber}</p>
                      </>
                    ) : '—'}
                  </td>
                  <td className="px-4 py-3 min-w-[240px]">
                    <ul className="space-y-1">
                      {(ride.signals || []).map((signal) => (
                        <li key={signal.code} className="text-xs">
                          <span className="inline-flex items-center gap-1 font-semibold text-gray-800"><AlertTriangle size={11} className="text-amber-500" />{SIGNAL_LABELS[signal.code] || signal.code} <span className="text-gray-400">+{signal.points}</span></span>
                          <p className="text-gray-500 pl-4">{signal.detail}</p>
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className="px-4 py-3 text-xs font-mono text-gray-600 whitespace-nowrap">
                    <p>{ride.bookingIp || '—'}</p>
                    <p className={ride.bookingIp && ride.bookingIp === ride.acceptIp ? 'text-red-600 font-bold' : ''}>{ride.acceptIp || '—'}</p>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <ReviewChip review={ride.review} />
                    {ride.review?.by && <p className="text-[11px] text-gray-400 mt-1">{ride.review.by} · {timeText(ride.review.at)}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-end gap-1.5">
                      {ride.review?.status !== 'confirmed' && (
                        <button type="button" disabled={busyId === ride.id} onClick={() => decide(ride, 'confirmed')} className="inline-flex items-center gap-1 text-xs font-semibold rounded-lg px-2.5 py-1.5 bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 whitespace-nowrap">
                          <XCircle size={13} />Mark fake
                        </button>
                      )}
                      {ride.review?.status !== 'cleared' && (
                        <button type="button" disabled={busyId === ride.id} onClick={() => decide(ride, 'cleared')} className="inline-flex items-center gap-1 text-xs font-semibold rounded-lg px-2.5 py-1.5 border border-gray-200 hover:bg-gray-50 disabled:opacity-50 whitespace-nowrap">
                          <ShieldCheck size={13} />Real ride
                        </button>
                      )}
                      {ride.rider?.active && (
                        <button type="button" disabled={busyId === ride.id} onClick={() => blockRider(ride)} className="inline-flex items-center gap-1 text-xs font-semibold rounded-lg px-2.5 py-1.5 border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50 whitespace-nowrap">
                          <Ban size={13} />Block rider
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between text-sm text-gray-500">
          <span>{paginator.total || 0} rides</span>
          <div className="flex items-center gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="px-3 py-1.5 border border-gray-200 rounded-lg disabled:opacity-40">Previous</button>
            <span>Page {paginator.current_page || page} of {paginator.last_page || 1}</span>
            <button type="button" disabled={page >= (paginator.last_page || 1)} onClick={() => setPage((p) => p + 1)} className="px-3 py-1.5 border border-gray-200 rounded-lg disabled:opacity-40">Next</button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SuspiciousRides;
