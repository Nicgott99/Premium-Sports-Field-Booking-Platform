/**
 * venueBroadcastRightsEngine.js
 *
 * Stadium broadcast rights, regional blackout enforcement, commentary booth
 * assignment, and live 4K/HD uplink redundancy telemetry engine.
 *
 * @module venueBroadcastRightsEngine
 */

// ─── Broadcast Definitions ────────────────────────────────────────────────────

export const FEED_TIERS = {
  UHD_4K_HDR: { id: 'UHD_4K_HDR', label: '4K UHD HDR World Feed', minBitrateMbps: 45, licenseFeeGBP: 18500 },
  HD_1080P:   { id: 'HD_1080P',   label: '1080p50 Broadcast Feed', minBitrateMbps: 20, licenseFeeGBP: 9500 },
  RADIO_ONLY: { id: 'RADIO_ONLY', label: 'Live Audio Commentary',  minBitrateMbps: 1,  licenseFeeGBP: 1800 }
};

export const UPLINK_STATUS = {
  STANDBY:  'STANDBY',
  LIVE:     'LIVE',
  DEGRADED: 'DEGRADED',
  OFFLINE:  'OFFLINE'
};

// ─── Registry Initialization ──────────────────────────────────────────────────

/**
 * Create a broadcast rights and uplink registry for a matchday.
 * @param {string} matchId
 * @param {object} [config]
 * @returns {object} registry
 */
export function createBroadcastRegistry(matchId, config = {}) {
  const boothCount = config.commentaryBooths ?? 12;
  const booths = {};

  for (let i = 1; i <= boothCount; i += 1) {
    const boothId = `BOOTH-${String(i).padStart(2, '0')}`;
    booths[boothId] = { boothId, assignedTo: null, language: null };
  }

  return {
    matchId,
    createdAt: new Date().toISOString(),
    blackoutRegions: [...(config.blackoutRegions ?? [])],
    booths,
    broadcasters: {},
    totalRightsRevenueGBP: 0
  };
}

// ─── Rights Licensing & Booth Assignment ──────────────────────────────────────

/**
 * Grant broadcast rights to a network/streamer and optionally assign a commentary booth.
 * @param {object} registry
 * @param {object} grant - { broadcasterId, networkName, region, feedTierId, boothId? }
 * @returns {object} licenseRecord
 */
export function grantBroadcastRights(registry, grant) {
  const tier = FEED_TIERS[grant.feedTierId];
  if (!tier) {
    throw new Error(`Unknown feed tier: ${grant.feedTierId}`);
  }
  if (registry.blackoutRegions.includes(grant.region)) {
    throw new Error(`Region ${grant.region} is under active broadcast blackout.`);
  }

  let assignedBooth = null;
  if (grant.boothId) {
    const booth = registry.booths[grant.boothId];
    if (!booth) {
      throw new Error(`Commentary booth not found: ${grant.boothId}`);
    }
    if (booth.assignedTo) {
      throw new Error(`Booth ${grant.boothId} is already assigned to ${booth.assignedTo}`);
    }
    booth.assignedTo = grant.broadcasterId;
    booth.language = grant.language ?? 'English';
    assignedBooth = grant.boothId;
  }

  const record = {
    broadcasterId: grant.broadcasterId,
    networkName: grant.networkName,
    region: grant.region,
    feedTierId: grant.feedTierId,
    boothId: assignedBooth,
    licenseFeeGBP: tier.licenseFeeGBP,
    uplinkStatus: UPLINK_STATUS.STANDBY,
    currentBitrateMbps: 0,
    backupLinkReady: Boolean(grant.backupLinkReady ?? true),
    licensedAt: new Date().toISOString()
  };

  registry.broadcasters[grant.broadcasterId] = record;
  registry.totalRightsRevenueGBP += tier.licenseFeeGBP;

  return record;
}

// ─── Uplink Telemetry & Compliance ────────────────────────────────────────────

/**
 * Update live uplink bitrate and determine whether feed meets tier SLA.
 * @param {object} registry
 * @param {string} broadcasterId
 * @param {number} bitrateMbps
 * @returns {{ broadcasterId: string, uplinkStatus: string, slaMet: boolean }}
 */
export function updateUplinkTelemetry(registry, broadcasterId, bitrateMbps) {
  const broadcaster = registry.broadcasters[broadcasterId];
  if (!broadcaster) {
    throw new Error(`Broadcaster not found: ${broadcasterId}`);
  }

  const tier = FEED_TIERS[broadcaster.feedTierId];
  broadcaster.currentBitrateMbps = bitrateMbps;

  if (bitrateMbps <= 0) {
    broadcaster.uplinkStatus = UPLINK_STATUS.OFFLINE;
  } else if (bitrateMbps < tier.minBitrateMbps) {
    broadcaster.uplinkStatus = UPLINK_STATUS.DEGRADED;
  } else {
    broadcaster.uplinkStatus = UPLINK_STATUS.LIVE;
  }

  return {
    broadcasterId,
    uplinkStatus: broadcaster.uplinkStatus,
    slaMet: broadcaster.uplinkStatus === UPLINK_STATUS.LIVE
  };
}

/**
 * Check whether a viewer's region is permitted to stream a given broadcaster feed.
 * @param {object} registry
 * @param {string} regionCode
 * @returns {{ allowed: boolean, reason: string }}
 */
export function checkRegionalPlayback(registry, regionCode) {
  if (registry.blackoutRegions.includes(regionCode)) {
    return { allowed: false, reason: `Playback blocked: ${regionCode} blackout active.` };
  }
  return { allowed: true, reason: 'Region cleared for live broadcast.' };
}

// ─── Broadcast Operations Report ──────────────────────────────────────────────

/**
 * Generate a matchday broadcast rights and uplink health report.
 * @param {object} registry
 * @returns {object} report
 */
export function generateBroadcastReport(registry) {
  const list = Object.values(registry.broadcasters);
  const boothsOccupied = Object.values(registry.booths).filter((b) => b.assignedTo !== null).length;

  return {
    matchId: registry.matchId,
    generatedAt: new Date().toISOString(),
    licensedBroadcasters: list.length,
    liveFeeds: list.filter((b) => b.uplinkStatus === UPLINK_STATUS.LIVE).length,
    degradedFeeds: list.filter((b) => b.uplinkStatus === UPLINK_STATUS.DEGRADED).length,
    boothsOccupied,
    totalBooths: Object.keys(registry.booths).length,
    blackoutRegions: [...registry.blackoutRegions],
    totalRightsRevenueGBP: registry.totalRightsRevenueGBP
  };
}

// ─── Default Export ───────────────────────────────────────────────────────────

export default {
  FEED_TIERS,
  UPLINK_STATUS,
  createBroadcastRegistry,
  grantBroadcastRights,
  updateUplinkTelemetry,
  checkRegionalPlayback,
  generateBroadcastReport
};
