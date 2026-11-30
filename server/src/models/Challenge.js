import crypto from 'node:crypto';
import mongoose from 'mongoose';

const challengeSchema = new mongoose.Schema(
  {
    roundId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Round',
      required: true,
      index: true,
    },
    order: {
      type: Number,
      required: true,
      min: 1,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    clueText: {
      type: String,
      required: true,
    },
    puzzleText: {
      type: String,
      default: '',
    },
    mediaUrl: {
      type: String,
      default: '',
      trim: true,
    },
    type: {
      type: String,
      enum: ['qr_only', 'text_puzzle', 'qr_then_text'],
      default: 'qr_then_text',
    },
    qrToken: {
      type: String,
      unique: true,
      default: () => crypto.randomBytes(16).toString('hex'),
    },
    acceptedAnswers: {
      type: [String],
      default: [],
    },
    points: {
      type: Number,
      default: 100,
      min: 0,
    },
    hintText: {
      type: String,
      default: '',
    },
    hintCost: {
      type: Number,
      default: 25,
      min: 0,
    },
    locationNote: {
      type: String,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    collection: 'challenges',
    timestamps: true,
  }
);

challengeSchema.index({ roundId: 1, order: 1 });

const Challenge = mongoose.model('Challenge', challengeSchema);

export default Challenge;
