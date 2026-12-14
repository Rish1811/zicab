import mongoose from 'mongoose';
import { ApiError } from '../../../../utils/ApiError.js';
import { RIDE_STATUS } from '../../constants/index.js';
import { Driver } from '../../driver/models/Driver.js';
import { Ride } from '../../user/models/Ride.js';
import { User } from '../../user/models/User.js';

/// Fake rides: a driver books a ride from a rider account (often on their own
/// phone) and accepts it themself, to earn challenge days, referral rewards
/// and the rider's cashback.
///
/// IPs are not blocked: on Indian mobile data thousands of phones share one
/// address (carrier NAT), and a new one is an airplane-mode toggle away. They
/// are evidence instead. Each ride keeps the address it was booked from and
/// the one it was accepted from, and when it completes it is scored on a few
/// signs. A flagged ride earns no rewards until an admin clears it in Admin >
/// Suspicious Rides. A rider and a driver with the same phone number are
/// never matched at all.

export const FRAUD_FLAG_SCORE = 60;
export const FRAUD_WATCH_SCORE = 30;

const SIGNAL_POINTS = Object.freeze({
  same_phone: 100,
  confirmed_pair: 100,
  same_ip: 50,
  no_movement: 40,
  short_trip: 30,
  repeat_pair: 30,
  repeat_pair_heavy: 50,
  new_rider: 15,
});

const REPEAT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const NEW_RIDER_MS = 48 * 60 * 60 * 1000;

/// Last 10 digits: '+91 98765 43210', '919876543210' and '9876543210' match.
export const normalizePhoneDigits = (value) => {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : '';
};


const toObjectId = (value) => {
  const id = String(value?._id || value || '');
  return mongoose.isValidObjectId(id) ? new mongoose.Types.ObjectId(id) : null;
};

const metresBetween = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length < 2 || b.length < 2) return null;
  const [lng1, lat1] = a.map(Number);
  const [lng2, lat2] = b.map(Number);
  if (![lng1, lat1, lng2, lat2].every(Number.isFinite)) return null;
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
};

const usableIp = (ip) => {
  const value = String(ip || '').trim();
  return value && value !== 'unknown' && value !== '127.0.0.1' && value !== '::1' ? value : '';
};

const shortUserAgent = (value) => String(value || '').slice(0, 200);

/* ---------------- linking riders and drivers ---------------- */

/// Drivers who must never be offered this rider's rides: the same phone
/// number, or a pair an admin confirmed as fake before.
export const getDriverIdsLinkedToRider = async (userId) => {
  const riderId = toObjectId(userId);
  if (!riderId) return [];
  const user = await User.findById(riderId).select('phone').lean().catch(() => null);
  const digits = normalizePhoneDigits(user?.phone);
  const [samePhone, confirmed] = await Promise.all([
    digits
      ? Driver.find({ phone: new RegExp(`${digits}$`), deletedAt: null }).select('_id').lean()
      : [],
    Ride.distinct('driverId', { userId: riderId, 'fraud.review.status': 'confirmed', driverId: { $ne: null } }),
  ]);
  return [...new Set([...samePhone.map((d) => String(d._id)), ...confirmed.map(String)])];
};

/// Refuses an accept or bid from a driver linked to the rider. Dispatch
/// already leaves them out; this covers an offer that reached them anyway.
export const assertDriverMayTakeRide = async ({ userId, driverId }) => {
  const linked = await getDriverIdsLinkedToRider(userId).catch(() => []);
  if (linked.includes(String(driverId))) {
    throw new ApiError(409, 'Another driver accepted this ride');
  }
};

/* ---------------- evidence ---------------- */

/// Where the ride was booked from. Never throws.
export const recordBookingEvidence = async (rideId, { ip, userAgent } = {}) => {
  const id = toObjectId(rideId);
  if (!id) return;
  await Ride.updateOne(
    { _id: id },
    { $set: { 'fraud.booking': { ip: usableIp(ip), userAgent: shortUserAgent(userAgent), at: new Date() } } },
  ).catch((error) => console.warn('[fraud] booking evidence not saved', String(rideId), '-', error?.message));
};

/// Where the driver accepted from (address and their last location). Never throws.
export const recordAcceptEvidence = async (rideId, { driverId, ip, userAgent } = {}) => {
  const id = toObjectId(rideId);
  if (!id) return;
  try {
    const driver = driverId
      ? await Driver.findById(driverId).select('location').lean()
      : null;
    const coordinates = Array.isArray(driver?.location?.coordinates) && driver.location.coordinates.length === 2
      ? driver.location.coordinates
      : undefined;
    await Ride.updateOne(
      { _id: id },
      { $set: { 'fraud.accept': { ip: usableIp(ip), userAgent: shortUserAgent(userAgent), coordinates, at: new Date() } } },
    );
  } catch (error) {
    console.warn('[fraud] accept evidence not saved', String(rideId), '-', error?.message);
  }
};

/* ---------------- scoring ---------------- */

const levelFor = (score) => {
  if (score >= FRAUD_FLAG_SCORE) return 'flagged';
  if (score >= FRAUD_WATCH_SCORE) return 'watch';
  return 'none';
};

/// Works out the signals for one ride (read-only).
export const computeRideSignals = async (ride) => {
  const signals = [];
  const add = (code, detail) => signals.push({ code, points: SIGNAL_POINTS[code], detail });

  const [user, driver] = await Promise.all([
    User.findById(ride.userId).select('phone createdAt').lean().catch(() => null),
    Driver.findById(ride.driverId).select('phone').lean().catch(() => null),
  ]);

  const riderPhone = normalizePhoneDigits(user?.phone);
  if (riderPhone && riderPhone === normalizePhoneDigits(driver?.phone)) {
    add('same_phone', `Rider and driver both use ${riderPhone}`);
  }

  const confirmedBefore = await Ride.exists({
    _id: { $ne: ride._id },
    userId: ride.userId,
    driverId: ride.driverId,
    'fraud.review.status': 'confirmed',
  }).catch(() => null);
  if (confirmedBefore) add('confirmed_pair', 'An earlier ride of this rider and driver was confirmed fake');

  const bookingIp = usableIp(ride.fraud?.booking?.ip);
  const acceptIp = usableIp(ride.fraud?.accept?.ip);
  if (bookingIp && bookingIp === acceptIp) {
    add('same_ip', `Booked and accepted from the same address ${bookingIp}`);
  }

  // Ended where it started: the driver's last position at completion is still
  // by the pickup on a ride meant to go a kilometre or more.
  const plannedMetres = Number(ride.estimatedDistanceMeters || 0);
  const pickup = ride.pickupLocation?.coordinates;
  const endedAt = ride.lastDriverLocation?.coordinates;
  const fromPickup = metresBetween(pickup, endedAt);
  if (plannedMetres >= 1000 && fromPickup !== null && fromPickup < 250) {
    add('no_movement', `Completed ${Math.round(fromPickup)} m from the pickup on a ${(plannedMetres / 1000).toFixed(1)} km trip`);
  }

  // Far quicker than the trip could take.
  const startedAt = ride.startedAt ? new Date(ride.startedAt).getTime() : 0;
  const completedAt = ride.completedAt ? new Date(ride.completedAt).getTime() : Date.now();
  const tripMinutes = startedAt ? (completedAt - startedAt) / 60000 : null;
  const plannedMinutes = Number(ride.estimatedDurationMinutes || 0);
  if (tripMinutes !== null && plannedMetres >= 1000
    && (tripMinutes < 2 || (plannedMinutes >= 6 && tripMinutes < plannedMinutes * 0.25))) {
    add('short_trip', `Took ${tripMinutes.toFixed(1)} min, planned ${Math.round(plannedMinutes)} min`);
  }

  const pairCount = await Ride.countDocuments({
    _id: { $ne: ride._id },
    userId: ride.userId,
    driverId: ride.driverId,
    status: RIDE_STATUS.COMPLETED,
    completedAt: { $gte: new Date(completedAt - REPEAT_WINDOW_MS) },
  }).catch(() => 0);
  if (pairCount >= 4) add('repeat_pair_heavy', `${pairCount} other rides with this driver in 7 days`);
  else if (pairCount >= 2) add('repeat_pair', `${pairCount} other rides with this driver in 7 days`);

  const riderAgeMs = user?.createdAt ? completedAt - new Date(user.createdAt).getTime() : null;
  if (riderAgeMs !== null && riderAgeMs < NEW_RIDER_MS) {
    add('new_rider', 'Rider account is less than 2 days old');
  }

  const score = signals.reduce((sum, s) => sum + (s.points || 0), 0);
  return { score, level: levelFor(score), signals };
};

/// Scores a completed ride and stores the result. Returns true when the ride
/// is flagged (its rewards are held). Never throws: on an error the ride is
/// treated as not flagged, as before this check existed.
export const evaluateCompletedRide = async (ride) => {
  if (!ride?._id || !ride.userId || !ride.driverId) return false;
  try {
    const { score, level, signals } = await computeRideSignals(ride);
    const flagged = level === 'flagged';
    const $set = {
      'fraud.score': score,
      'fraud.level': level,
      'fraud.flagged': flagged,
      'fraud.signals': signals,
      'fraud.evaluatedAt': new Date(),
    };
    await Ride.updateOne({ _id: ride._id }, { $set });
    if (ride.fraud) {
      ride.fraud.score = score;
      ride.fraud.level = level;
      ride.fraud.flagged = flagged;
    }
    if (flagged) {
      console.warn('[fraud] ride flagged', String(ride._id), score, signals.map((s) => s.code).join(','));
    }
    return flagged;
  } catch (error) {
    console.warn('[fraud] ride not scored', String(ride._id), '-', error?.message);
    return false;
  }
};

/// For queries that count rides toward rewards.
export const NOT_FLAGGED = Object.freeze({ 'fraud.flagged': { $ne: true } });

/* ---------------- admin ---------------- */

const LEVELS = new Set(['flagged', 'watch']);
const REVIEWS = new Set(['pending', 'confirmed', 'cleared']);

const serialize = (ride) => ({
  id: String(ride._id),
  createdAt: ride.createdAt,
  completedAt: ride.completedAt,
  serviceType: ride.serviceType,
  fare: ride.fare,
  pickupAddress: ride.pickupAddress || '',
  dropAddress: ride.dropAddress || '',
  estimatedDistanceMeters: ride.estimatedDistanceMeters || 0,
  rider: ride.userId && typeof ride.userId === 'object'
    ? { id: String(ride.userId._id), name: ride.userId.name || '', phone: ride.userId.phone || '', active: ride.userId.active !== false }
    : null,
  driver: ride.driverId && typeof ride.driverId === 'object'
    ? { id: String(ride.driverId._id), name: ride.driverId.name || '', phone: ride.driverId.phone || '', vehicleNumber: ride.driverId.vehicleNumber || '' }
    : null,
  score: ride.fraud?.score || 0,
  level: ride.fraud?.level || 'none',
  flagged: Boolean(ride.fraud?.flagged),
  signals: ride.fraud?.signals || [],
  bookingIp: ride.fraud?.booking?.ip || '',
  acceptIp: ride.fraud?.accept?.ip || '',
  review: ride.fraud?.review || { status: 'pending' },
  cashbackEarned: ride.cashbackEarned?.amount || 0,
});

export const listSuspiciousRides = async ({ level = 'all', review = 'all', search = '', from, to, page = 1, limit = 50 } = {}) => {
  const safeLimit = Math.min(1000, Math.max(1, Math.floor(Number(limit)) || 50));
  const safePage = Math.max(1, Math.floor(Number(page)) || 1);
  const query = { 'fraud.score': { $gt: 0 } };
  query['fraud.level'] = LEVELS.has(level) ? level : { $in: ['flagged', 'watch'] };
  if (REVIEWS.has(review)) {
    query['fraud.review.status'] = review === 'pending' ? { $nin: ['confirmed', 'cleared'] } : review;
  }
  const range = {};
  if (from && !Number.isNaN(new Date(from).getTime())) range.$gte = new Date(from);
  if (to && !Number.isNaN(new Date(to).getTime())) range.$lte = new Date(to);
  if (Object.keys(range).length) query.completedAt = range;

  const term = String(search || '').trim();
  if (term) {
    const digits = normalizePhoneDigits(term) || term.replace(/\D/g, '');
    const regex = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const phoneRegex = digits.length >= 4 ? new RegExp(digits) : null;
    const [users, drivers] = await Promise.all([
      User.find({ $or: [{ name: regex }, ...(phoneRegex ? [{ phone: phoneRegex }] : [])] }).select('_id').limit(200).lean(),
      Driver.find({ $or: [{ name: regex }, { vehicleNumber: regex }, ...(phoneRegex ? [{ phone: phoneRegex }] : [])] }).select('_id').limit(200).lean(),
    ]);
    const or = [
      { userId: { $in: users.map((u) => u._id) } },
      { driverId: { $in: drivers.map((d) => d._id) } },
      { 'fraud.booking.ip': term },
      { 'fraud.accept.ip': term },
    ];
    if (mongoose.isValidObjectId(term)) or.push({ _id: new mongoose.Types.ObjectId(term) });
    query.$or = or;
  }

  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [total, rows, summary] = await Promise.all([
    Ride.countDocuments(query),
    Ride.find(query)
      .sort({ completedAt: -1, _id: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .select('createdAt completedAt serviceType fare pickupAddress dropAddress estimatedDistanceMeters userId driverId fraud cashbackEarned')
      .populate('userId', 'name phone active')
      .populate('driverId', 'name phone vehicleNumber')
      .lean(),
    Ride.aggregate([
      { $match: { 'fraud.score': { $gt: 0 }, completedAt: { $gte: since } } },
      { $group: {
        _id: null,
        flagged: { $sum: { $cond: [{ $eq: ['$fraud.level', 'flagged'] }, 1, 0] } },
        watch: { $sum: { $cond: [{ $eq: ['$fraud.level', 'watch'] }, 1, 0] } },
        confirmed: { $sum: { $cond: [{ $eq: ['$fraud.review.status', 'confirmed'] }, 1, 0] } },
        drivers: { $addToSet: { $cond: [{ $eq: ['$fraud.level', 'flagged'] }, '$driverId', null] } },
      } },
    ]),
  ]);

  const s = summary[0] || {};
  return {
    results: rows.map(serialize),
    paginator: { current_page: safePage, per_page: safeLimit, total, last_page: Math.max(1, Math.ceil(total / safeLimit)) },
    summary: {
      flagged7d: s.flagged || 0,
      watch7d: s.watch || 0,
      confirmed7d: s.confirmed || 0,
      flaggedDrivers7d: (s.drivers || []).filter(Boolean).length,
      flagScore: FRAUD_FLAG_SCORE,
      watchScore: FRAUD_WATCH_SCORE,
    },
  };
};

/// confirmed: fake. The ride stays without rewards and the pair is never
/// matched again. cleared: a real ride; its held rewards are paid now.
export const reviewSuspiciousRide = async (rideId, { decision, note = '' } = {}, admin = {}) => {
  if (!mongoose.isValidObjectId(String(rideId))) throw new ApiError(400, 'Invalid ride id');
  if (!['confirmed', 'cleared'].includes(decision)) throw new ApiError(400, 'decision must be confirmed or cleared');
  const ride = await Ride.findById(rideId);
  if (!ride) throw new ApiError(404, 'Ride not found');

  const wasFlagged = Boolean(ride.fraud?.flagged);
  ride.set('fraud.review', {
    status: decision,
    note: String(note || '').slice(0, 500),
    by: String(admin.name || admin.id || ''),
    at: new Date(),
  });
  ride.set('fraud.flagged', decision === 'confirmed');
  await ride.save();

  const released = { cashback: false, challengeDayRejudged: false };
  if (decision === 'cleared' && wasFlagged && ride.status === RIDE_STATUS.COMPLETED) {
    // Imported here: both modules import Ride, and rewardService is heavy.
    const { processRideCashback } = await import('../../rewards/services/rewardService.js');
    released.cashback = (await processRideCashback(ride).catch(() => 'failed')) === 'credited';
    const { rejudgeChallengeDayForRide } = await import('../../challenges/services/challengeService.js');
    released.challengeDayRejudged = await rejudgeChallengeDayForRide(ride).catch(() => false);
  }

  return { ...serialize((await Ride.findById(ride._id)
    .populate('userId', 'name phone active')
    .populate('driverId', 'name phone vehicleNumber')
    .lean())), released };
};
