import Challenge from '../models/Challenge.js';
import GameState from '../models/GameState.js';
import Round from '../models/Round.js';
import Team from '../models/Team.js';
import { getIO } from '../sockets/index.js';

/**
 * Compares two teams by leaderboard tie-breaking rules:
 * 1. schruteBucks descending
 * 2. lastSolvedAt ascending (nulls last)
 * 3. teamName ascending
 */
export function compareTeamsForRanking(a, b) {
  if (b.schruteBucks !== a.schruteBucks) {
    return b.schruteBucks - a.schruteBucks;
  }

  const aTime = a.lastSolvedAt ? new Date(a.lastSolvedAt).getTime() : Number.POSITIVE_INFINITY;
  const bTime = b.lastSolvedAt ? new Date(b.lastSolvedAt).getTime() : Number.POSITIVE_INFINITY;
  if (aTime !== bTime) {
    return aTime - bTime;
  }

  return a.teamName.localeCompare(b.teamName);
}

/**
 * Computes active challenge counts per roundNumber (1..3) so rankings can show progress.
 */
async function getActiveChallengeOrdersByRound() {
  const [rounds, activeChallenges] = await Promise.all([
    Round.find().select('_id roundNumber').lean(),
    Challenge.find({ isActive: true }).select('roundId order').sort({ order: 1 }).lean(),
  ]);

  const roundIdToNumber = new Map(rounds.map((r) => [r._id.toString(), r.roundNumber]));
  const ordersByRound = new Map([
    [1, []],
    [2, []],
    [3, []],
  ]);

  for (const ch of activeChallenges) {
    const rNum = roundIdToNumber.get(ch.roundId.toString());
    if (rNum && ordersByRound.has(rNum)) {
      ordersByRound.get(rNum).push(ch.order);
    }
  }

  return ordersByRound;
}

/**
 * Builds ranked leaderboard entries from Team records and active challenge metadata.
 */
export function buildRankedEntries(teams, ordersByRound) {
  const sorted = [...teams].sort(compareTeamsForRanking);

  return sorted.map((team, index) => {
    const roundOrders = ordersByRound.get(team.currentRoundNumber) || [];
    const totalActiveChallengesInRound = team.currentRoundNumber > 3 ? 0 : roundOrders.length;
    const completedChallengesInRound =
      team.currentRoundNumber > 3
        ? 0
        : roundOrders.filter((order) => order < team.currentChallengeOrder).length;

    return {
      id: team._id.toString(),
      rank: index + 1,
      teamName: team.teamName,
      teamCode: team.teamCode,
      schruteBucks: team.schruteBucks,
      currentRoundNumber: team.currentRoundNumber,
      currentChallengeOrder: team.currentChallengeOrder,
      totalActiveChallengesInRound,
      completedChallengesInRound,
      hintsUsed: team.hintsUsed,
      status: team.status,
      isTestTeam: Boolean(team.isTestTeam),
      lastSolvedAt: team.lastSolvedAt,
    };
  });
}

/**
 * Fetches full leaderboard snapshot for GET /api/leaderboard.
 */
export async function getLeaderboardSnapshot({ includeTest = false } = {}) {
  const query = { status: { $ne: 'disqualified' } };
  if (!includeTest) {
    query.isTestTeam = { $ne: true };
  }

  const [gameState, teams, ordersByRound] = await Promise.all([
    GameState.findOne({ key: 'global' }).lean(),
    Team.find(query).lean(),
    getActiveChallengeOrdersByRound(),
  ]);

  const rankings = buildRankedEntries(teams, ordersByRound);

  return {
    eventName: gameState?.eventName || 'The Golden Ticket',
    eventTagline: gameState?.eventTagline || "This time it's not a scam, it's a surprise.",
    eventStatus: gameState?.eventStatus || 'waiting',
    activeAnnouncement: gameState?.activeAnnouncement || {
      message: '',
      sentAt: null,
      active: false,
    },
    rankings,
  };
}

/**
 * Broadcasts real-time leaderboard rankings to all connected Socket.IO clients.
 */
export async function broadcastLeaderboard() {
  const io = getIO();
  if (!io) return null;

  const [teams, ordersByRound] = await Promise.all([
    Team.find({ status: { $ne: 'disqualified' } }).lean(),
    getActiveChallengeOrdersByRound(),
  ]);

  const allRankings = buildRankedEntries(teams, ordersByRound);
  const rankings = buildRankedEntries(
    teams.filter((team) => !team.isTestTeam),
    ordersByRound
  );

  const payload = {
    rankings,
    allRankings,
    updatedAt: new Date().toISOString(),
  };

  io.emit('leaderboard:update', payload);
  return payload;
}
