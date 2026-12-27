import mongoose from 'mongoose';
import { probe } from './probe.js';

const { Schema, model } = mongoose;
const EVERY = 5 * 60 * 1000;
const KEEP = 288; // 24 hours of checks, one every 5 minutes

const check = new Schema({
  at: Date,
  ok: Boolean,
  status: Number,
  ms: Number,
  error: String,
}, { _id: false });

export const Monitor = model('Monitor', new Schema({
  owner: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: {
    type: String, required: [true, 'Name is required'], trim: true,
    maxlength: [40, 'Name can be 40 characters at most'],
  },
  url: { type: String, required: true, maxlength: [300, 'URL is too long'] },
  checks: [check],
}, { timestamps: true }));

// Checks one website and saves the result
export async function runCheck(monitor) {
  const result = await probe(monitor.url);
  return Monitor.findByIdAndUpdate(
    monitor._id,
    { $push: { checks: { $each: [{ at: new Date(), ...result }], $slice: -KEEP } } },
    { new: true }
  );
}

let running = false;

async function runAll() {
  if (running) return; // the last round is still going
  running = true;
  try {
    const list = await Monitor.find().select('url').lean();
    // 5 at a time, so a long list does not flood the network
    for (let i = 0; i < list.length; i += 5) {
      await Promise.all(list.slice(i, i + 5).map(m => runCheck(m).catch(console.error)));
    }
  } catch (e) {
    console.error(e);
  }
  running = false;
}

export function startMonitoring() {
  setInterval(runAll, EVERY);
  runAll();
}