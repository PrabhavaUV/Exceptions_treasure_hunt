import mongoose from 'mongoose';

const gameStateSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      unique: true,
      default: 'global',
    },
    eventName: {
      type: String,
      default: 'The Golden Ticket',
      trim: true,
    },
    eventTagline: {
      type: String,
      default: "This time it's not a scam, it's a surprise.",
      trim: true,
    },
    eventStatus: {
      type: String,
      enum: ['waiting', 'live', 'paused', 'ended'],
      default: 'waiting',
    },
    activeAnnouncement: {
      message: { type: String, default: '' },
      sentAt: { type: Date, default: null },
      active: { type: Boolean, default: false },
    },
  },
  {
    collection: 'game_states',
    timestamps: true,
  }
);

const GameState = mongoose.model('GameState', gameStateSchema);

export default GameState;
