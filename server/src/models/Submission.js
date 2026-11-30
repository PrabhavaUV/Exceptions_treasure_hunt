import mongoose from 'mongoose';

const submissionSchema = new mongoose.Schema(
  {
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      required: true,
      index: true,
    },
    roundId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Round',
      required: true,
    },
    challengeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Challenge',
      required: true,
    },
    actionType: {
      type: String,
      enum: ['qr_scan', 'text_answer'],
      required: true,
    },
    submittedPayload: {
      type: String,
      default: '',
    },
    isCorrect: {
      type: Boolean,
      required: true,
    },
    completedChallenge: {
      type: Boolean,
      default: false,
    },
    pointsAwarded: {
      type: Number,
      default: 0,
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: 'submissions',
    timestamps: true,
  }
);

// Anti-duplicate guard: guarantees a team can never complete the same challenge twice
submissionSchema.index(
  { teamId: 1, challengeId: 1 },
  {
    unique: true,
    partialFilterExpression: { completedChallenge: true },
  }
);

const Submission = mongoose.model('Submission', submissionSchema);

export default Submission;
