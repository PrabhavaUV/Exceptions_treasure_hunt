import mongoose from 'mongoose';

const roundSchema = new mongoose.Schema(
  {
    roundNumber: {
      type: Number,
      required: true,
      unique: true,
      enum: [1, 2, 3],
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    status: {
      type: String,
      enum: ['locked', 'active', 'completed'],
      default: 'locked',
    },
    qualificationLimit: {
      type: Number,
      default: null,
      min: 1,
    },
    rulesConfig: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    firstCompletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
    },
  },
  {
    collection: 'rounds',
    timestamps: true,
    minimize: false,
  }
);

const Round = mongoose.model('Round', roundSchema);

export default Round;
