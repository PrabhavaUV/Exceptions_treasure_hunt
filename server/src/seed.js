import bcrypt from 'bcryptjs';
import AdminUser from './models/AdminUser.js';
import GameState from './models/GameState.js';
import Round from './models/Round.js';

const DEFAULT_ROUNDS = [
  {
    roundNumber: 1,
    title: 'Round 1 — Orientation Day',
    description:
      'Welcome to Dunder Mifflin Scranton. Follow the leads carefully — every clue unlocks the next step.',
    status: 'locked',
    qualificationLimit: null,
    rulesConfig: {},
  },
  {
    roundNumber: 2,
    title: "Round 2 — Dwight's Security Drill",
    description:
      'Security protocols are active. Solve each challenge in strict sequence to earn Schrute Bucks.',
    status: 'locked',
    qualificationLimit: null,
    rulesConfig: {},
  },
  {
    roundNumber: 3,
    title: 'Round 3 — The Dundies Finale',
    description:
      'The final stretch at Chili’s. Top teams compete for the Golden Ticket and a Dundie Award.',
    status: 'locked',
    qualificationLimit: null,
    rulesConfig: {},
  },
];

/**
 * Idempotent bootstrapper run on server startup.
 * Ensures singleton GameState, initial super_admin, and the 3 fixed Rounds exist.
 */
export async function runSeed() {
  // 1. Ensure singleton GameState exists
  await GameState.findOneAndUpdate(
    { key: 'global' },
    {
      $setOnInsert: {
        key: 'global',
        eventName: 'The Golden Ticket',
        eventTagline: "This time it's not a scam, it's a surprise.",
        eventStatus: 'waiting',
        activeAnnouncement: {
          message: '',
          sentAt: null,
          active: false,
        },
      },
    },
    { upsert: true, new: true }
  );

  // 2. Ensure default super_admin exists when AdminUser collection is empty
  const adminCount = await AdminUser.countDocuments();
  if (adminCount === 0) {
    const email = (process.env.DEFAULT_ADMIN_EMAIL || 'admin@dundermifflin.local')
      .trim()
      .toLowerCase();
    const password = process.env.DEFAULT_ADMIN_PASSWORD || 'change_me_now';
    const passwordHash = await bcrypt.hash(password, 10);

    await AdminUser.create({
      name: 'Michael Scott (Regional Manager)',
      email,
      passwordHash,
      role: 'super_admin',
    });
    console.log(`[Seed] Created default super_admin (${email})`);
  }

  // 3. Ensure all 3 rounds exist
  for (const roundData of DEFAULT_ROUNDS) {
    await Round.updateOne(
      { roundNumber: roundData.roundNumber },
      { $setOnInsert: roundData },
      { upsert: true }
    );
  }

  console.log('[Seed] Bootstrap verification complete (GameState, AdminUser, 3 Rounds)');
}
