import crypto from 'node:crypto';
import { AppError } from '../middleware/errorHandler.js';
import Challenge from '../models/Challenge.js';
import GameState from '../models/GameState.js';
import Round from '../models/Round.js';
import Submission from '../models/Submission.js';
import Team from '../models/Team.js';
import { getIO } from '../sockets/index.js';
import { broadcastLeaderboard } from './leaderboard.service.js';
import { normalizeAnswer } from './normalize.util.js';

/**
 * Strips all sensitive/admin-only fields and conditionally reveals puzzleText and hintText.
 */
function sanitizeChallengeForTeam(challenge, team, activeIndex, totalActiveChallenges) {
  const isQrUnlocked = team.qrUnlockedChallenges.some((id) => id.equals(challenge._id));
  const isHintUnlocked = team.hintsUnlockedChallenges.some((id) => id.equals(challenge._id));

  const payload = {
    id: challenge._id.toString(),
    order: challenge.order,
    displayOrder: activeIndex + 1,
    totalActiveChallenges,
    title: challenge.title,
    type: challenge.type,
    clueText: challenge.clueText,
    mediaUrl: challenge.mediaUrl || '',
    points: challenge.points,
    hintCost: challenge.hintCost,
    hasHint: Boolean(challenge.hintText && challenge.hintText.trim()),
    qrUnlocked: challenge.type === 'qr_then_text' ? isQrUnlocked : true,
    hintUnlocked: isHintUnlocked,
  };

  if (challenge.type === 'text_puzzle' || (challenge.type === 'qr_then_text' && isQrUnlocked)) {
    payload.puzzleText = challenge.puzzleText || '';
  }

  if (isHintUnlocked) {
    payload.hintText = challenge.hintText || '';
  }

  return payload;
}

/**
 * Builds the zero-leak player game state payload for GET /api/game/state and action responses.
 */
export async function getPlayerGameState(teamOrId, { touchActivity = false } = {}) {
  const team =
    typeof teamOrId === 'string' || !teamOrId?.teamCode
      ? await Team.findById(teamOrId)
      : teamOrId;

  if (!team) {
    throw new AppError('Team not found', 404, 'TEAM_NOT_FOUND');
  }

  if (touchActivity) {
    team.lastActiveAt = new Date();
    await Team.updateOne({ _id: team._id }, { $set: { lastActiveAt: team.lastActiveAt } });
  }

  const gameState = await GameState.findOne({ key: 'global' }).lean();
  const eventName = gameState?.eventName || 'The Golden Ticket';
  const eventTagline =
    gameState?.eventTagline || "This time it's not a scam, it's a surprise.";
  const eventStatus = gameState?.eventStatus || 'waiting';
  const activeAnnouncement = gameState?.activeAnnouncement || {
    message: '',
    sentAt: null,
    active: false,
  };

  const baseTeamSummary = {
    id: team._id.toString(),
    teamName: team.teamName,
    teamCode: team.teamCode,
    currentRoundNumber: team.currentRoundNumber,
    currentChallengeOrder: team.currentChallengeOrder,
    schruteBucks: team.schruteBucks,
    hintsUsed: team.hintsUsed,
    lastSolvedAt: team.lastSolvedAt,
    status: team.status,
    isTestTeam: Boolean(team.isTestTeam),
  };

  if (team.currentRoundNumber > 3) {
    return {
      eventName,
      eventTagline,
      eventStatus,
      activeAnnouncement,
      team: baseTeamSummary,
      currentRound: null,
      gateStatus: 'completed_all',
      activeChallenge: null,
    };
  }

  const round = await Round.findOne({ roundNumber: team.currentRoundNumber }).lean();
  const activeChallenges = round
    ? await Challenge.find({ roundId: round._id, isActive: true }).sort({ order: 1 }).lean()
    : [];

  const currentRound = round
    ? {
        id: round._id.toString(),
        roundNumber: round.roundNumber,
        title: round.title,
        description: round.description,
        status: round.status,
        rulesConfig: round.rulesConfig || {},
        totalActiveChallenges: activeChallenges.length,
      }
    : null;

  const isPlayable =
    team.status === 'active' &&
    eventStatus === 'live' &&
    Boolean(round) &&
    round.status === 'active';

  if (!isPlayable) {
    return {
      eventName,
      eventTagline,
      eventStatus,
      activeAnnouncement,
      team: baseTeamSummary,
      currentRound,
      gateStatus: 'waiting_for_round',
      activeChallenge: null,
    };
  }

  const activeIndex = activeChallenges.findIndex(
    (ch) => ch.order >= team.currentChallengeOrder
  );

  const activeChallenge =
    activeIndex >= 0
      ? sanitizeChallengeForTeam(
          activeChallenges[activeIndex],
          team,
          activeIndex,
          activeChallenges.length
        )
      : null;

  return {
    eventName,
    eventTagline,
    eventStatus,
    activeAnnouncement,
    team: baseTeamSummary,
    currentRound,
    gateStatus: 'active',
    activeChallenge,
  };
}

/**
 * Validates that the team, global event, round gate, and active challenge allow submissions.
 */
async function resolvePlayableContext(teamId) {
  const team = await Team.findById(teamId);
  if (!team) {
    throw new AppError('Team not found', 404, 'TEAM_NOT_FOUND');
  }

  team.lastActiveAt = new Date();
  await Team.updateOne({ _id: team._id }, { $set: { lastActiveAt: team.lastActiveAt } });

  if (team.status === 'eliminated' || team.status === 'disqualified') {
    throw new AppError(
      `Your team has been ${team.status} and cannot submit actions.`,
      403,
      'TEAM_BLOCKED',
      { teamStatus: team.status }
    );
  }

  const gameState = await GameState.findOne({ key: 'global' }).lean();
  const eventStatus = gameState?.eventStatus || 'waiting';
  if (eventStatus !== 'live') {
    throw new AppError(
      `Game actions are locked while event status is "${eventStatus}".`,
      423,
      'EVENT_LOCKED',
      { eventStatus }
    );
  }

  if (team.currentRoundNumber > 3) {
    throw new AppError('Your team has already completed all rounds!', 400, 'HUNT_COMPLETED');
  }

  const round = await Round.findOne({ roundNumber: team.currentRoundNumber });
  if (!round || round.status !== 'active') {
    throw new AppError(
      'This round is currently locked. Please wait in the Break Room.',
      423,
      'ROUND_LOCKED',
      { roundStatus: round?.status || 'locked' }
    );
  }

  const activeChallenges = await Challenge.find({ roundId: round._id, isActive: true }).sort({
    order: 1,
  });

  const activeIndex = activeChallenges.findIndex(
    (ch) => ch.order >= team.currentChallengeOrder
  );

  if (activeIndex === -1) {
    throw new AppError(
      'No active challenge is currently available in this round.',
      400,
      'NO_ACTIVE_CHALLENGE'
    );
  }

  return {
    team,
    gameState,
    round,
    activeChallenges,
    activeIndex,
    challenge: activeChallenges[activeIndex],
  };
}

/**
 * Atomically records challenge completion, awards Schrute Bucks, advances team,
 * triggers first-clear Dundie milestone if applicable, and broadcasts leaderboard.
 */
async function completeActiveChallenge({
  team,
  round,
  activeChallenges,
  activeIndex,
  challenge,
  actionType,
  submittedPayload,
}) {
  try {
    await Submission.create({
      teamId: team._id,
      roundId: round._id,
      challengeId: challenge._id,
      actionType,
      submittedPayload,
      isCorrect: true,
      completedChallenge: true,
      pointsAwarded: challenge.points,
      submittedAt: new Date(),
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(
        'Challenge has already been completed by your team.',
        409,
        'ALREADY_COMPLETED'
      );
    }
    throw err;
  }

  const nextChallenge = activeChallenges[activeIndex + 1] || null;
  const roundCompleted = !nextChallenge;
  const nextRoundNumber = roundCompleted ? team.currentRoundNumber + 1 : team.currentRoundNumber;
  const nextChallengeOrder = roundCompleted ? 1 : nextChallenge.order;

  const updatedTeam = await Team.findOneAndUpdate(
    {
      _id: team._id,
      currentRoundNumber: team.currentRoundNumber,
      currentChallengeOrder: { $lte: challenge.order },
    },
    {
      $inc: { schruteBucks: challenge.points },
      $set: {
        currentRoundNumber: nextRoundNumber,
        currentChallengeOrder: nextChallengeOrder,
        lastSolvedAt: new Date(),
        lastActiveAt: new Date(),
      },
    },
    { new: true }
  );

  const effectiveTeam = updatedTeam || (await Team.findById(team._id));

  if (roundCompleted) {
    const claimedFirst = await Round.findOneAndUpdate(
      { _id: round._id, firstCompletedBy: null },
      { $set: { firstCompletedBy: team._id } },
      { new: true }
    );

    if (claimedFirst) {
      const io = getIO();
      io?.to('leaderboard')
        .to('admin')
        .emit('event:milestone', {
          id: crypto.randomUUID(),
          title: `Fine Work Award — First to clear Round ${round.roundNumber}!`,
          subtitle: `${team.teamName} was the first team to complete ${round.title}.`,
          teamName: team.teamName,
          timestamp: new Date().toISOString(),
        });
    }
  }

  await broadcastLeaderboard();
  const nextState = await getPlayerGameState(effectiveTeam);

  return {
    status: 'completed',
    pointsAwarded: challenge.points,
    roundCompleted,
    nextState,
  };
}

/**
 * Verifies a scanned QR token against the team's exact active challenge.
 */
export async function verifyChallengeQr(teamId, rawQrToken) {
  if (typeof rawQrToken !== 'string' || !rawQrToken.trim()) {
    throw new AppError('qrToken is required', 400, 'VALIDATION_ERROR');
  }

  const qrToken = rawQrToken.trim();
  const context = await resolvePlayableContext(teamId);
  const { team, round, challenge } = context;

  if (challenge.type === 'text_puzzle') {
    throw new AppError(
      'This challenge requires a text answer rather than a QR code.',
      400,
      'WRONG_SUBMISSION_TYPE'
    );
  }

  if (qrToken !== challenge.qrToken) {
    await Submission.create({
      teamId: team._id,
      roundId: round._id,
      challengeId: challenge._id,
      actionType: 'qr_scan',
      submittedPayload: qrToken,
      isCorrect: false,
      completedChallenge: false,
      pointsAwarded: 0,
      submittedAt: new Date(),
    });

    throw new AppError(
      'This QR code does not match your current active challenge.',
      400,
      'QR_MISMATCH'
    );
  }

  if (challenge.type === 'qr_only') {
    return completeActiveChallenge({
      ...context,
      actionType: 'qr_scan',
      submittedPayload: qrToken,
    });
  }

  // qr_then_text: unlock puzzleText once
  const alreadyUnlocked = team.qrUnlockedChallenges.some((id) => id.equals(challenge._id));
  let latestTeam = team;

  if (!alreadyUnlocked) {
    latestTeam = await Team.findByIdAndUpdate(
      team._id,
      {
        $addToSet: { qrUnlockedChallenges: challenge._id },
        $set: { lastActiveAt: new Date() },
      },
      { new: true }
    );

    await Submission.create({
      teamId: team._id,
      roundId: round._id,
      challengeId: challenge._id,
      actionType: 'qr_scan',
      submittedPayload: qrToken,
      isCorrect: true,
      completedChallenge: false,
      pointsAwarded: 0,
      submittedAt: new Date(),
    });
  }

  const nextState = await getPlayerGameState(latestTeam);
  return {
    status: 'unlocked',
    puzzleText: challenge.puzzleText || '',
    alreadyUnlocked,
    nextState,
  };
}

/**
 * Validates and grades a player's text answer against normalized acceptedAnswers.
 */
export async function submitChallengeAnswer(teamId, rawAnswer) {
  if (typeof rawAnswer !== 'string' || !rawAnswer.trim()) {
    throw new AppError('Answer is required', 400, 'VALIDATION_ERROR');
  }

  const context = await resolvePlayableContext(teamId);
  const { team, round, challenge } = context;

  if (challenge.type === 'qr_only') {
    throw new AppError(
      'This challenge is completed by scanning a QR code, not submitting text.',
      400,
      'WRONG_SUBMISSION_TYPE'
    );
  }

  if (challenge.type === 'qr_then_text') {
    const isQrUnlocked = team.qrUnlockedChallenges.some((id) => id.equals(challenge._id));
    if (!isQrUnlocked) {
      throw new AppError(
        'You must scan the challenge QR code before submitting an answer.',
        400,
        'QR_NOT_UNLOCKED'
      );
    }
  }

  const normalizedSubmission = normalizeAnswer(rawAnswer);
  const normalizedAccepted = (challenge.acceptedAnswers || []).map(normalizeAnswer).filter(Boolean);
  const isCorrect = Boolean(normalizedSubmission) && normalizedAccepted.includes(normalizedSubmission);

  if (!isCorrect) {
    await Submission.create({
      teamId: team._id,
      roundId: round._id,
      challengeId: challenge._id,
      actionType: 'text_answer',
      submittedPayload: rawAnswer.trim(),
      isCorrect: false,
      completedChallenge: false,
      pointsAwarded: 0,
      submittedAt: new Date(),
    });

    throw new AppError('Incorrect answer. Try again.', 400, 'INCORRECT_ANSWER', {
      isCorrect: false,
    });
  }

  return completeActiveChallenge({
    ...context,
    actionType: 'text_answer',
    submittedPayload: rawAnswer.trim(),
  });
}

/**
 * Unlocks the active challenge's hint and deducts hintCost once (floored at 0).
 */
export async function unlockChallengeHint(teamId) {
  const { team, challenge } = await resolvePlayableContext(teamId);

  if (!challenge.hintText || !challenge.hintText.trim()) {
    throw new AppError('No hint is configured for this challenge.', 400, 'NO_HINT');
  }

  const alreadyUnlocked = team.hintsUnlockedChallenges.some((id) => id.equals(challenge._id));
  if (alreadyUnlocked) {
    return {
      hintText: challenge.hintText,
      newBalance: team.schruteBucks,
      alreadyUnlocked: true,
      nextState: await getPlayerGameState(team),
    };
  }

  const hintCost = Math.max(0, Number(challenge.hintCost) || 0);
  const updatedTeam = await Team.findOneAndUpdate(
    { _id: team._id, hintsUnlockedChallenges: { $ne: challenge._id } },
    [
      {
        $set: {
          hintsUnlockedChallenges: {
            $concatArrays: ['$hintsUnlockedChallenges', [challenge._id]],
          },
          hintsUsed: { $add: ['$hintsUsed', 1] },
          schruteBucks: { $max: [0, { $subtract: ['$schruteBucks', hintCost] }] },
          lastActiveAt: new Date(),
        },
      },
    ],
    { new: true }
  );

  if (!updatedTeam) {
    const latest = await Team.findById(team._id);
    return {
      hintText: challenge.hintText,
      newBalance: latest.schruteBucks,
      alreadyUnlocked: true,
      nextState: await getPlayerGameState(latest),
    };
  }

  await broadcastLeaderboard();
  const nextState = await getPlayerGameState(updatedTeam);

  return {
    hintText: challenge.hintText,
    newBalance: updatedTeam.schruteBucks,
    alreadyUnlocked: false,
    nextState,
  };
}
