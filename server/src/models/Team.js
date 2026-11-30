import mongoose from 'mongoose';

const teamSchema = new mongoose.Schema(
  {
    teamName: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    teamCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    currentRoundNumber: {
      type: Number,
      default: 1,
      min: 1,
      max: 4,
    },
    currentChallengeOrder: {
      type: Number,
      default: 1,
      min: 1,
    },
    qrUnlockedChallenges: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Challenge',
      },
    ],
    hintsUnlockedChallenges: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Challenge',
      },
    ],
    schruteBucks: {
      type: Number,
      default: 0,
      min: 0,
    },
    hintsUsed: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastSolvedAt: {
      type: Date,
      default: null,
    },
    lastActiveAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['active', 'eliminated', 'disqualified'],
      default: 'active',
    },
    isTestTeam: {
      type: Boolean,
      default: false,
    },
  },
  {
    collection: 'teams',
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

const Team = mongoose.model('Team', teamSchema);

export default Team;
