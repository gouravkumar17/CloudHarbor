import mongoose from 'mongoose';
const { Schema, model } = mongoose;

const owner = { type: Schema.Types.ObjectId, ref: 'User', required: true };
const text = { type: String, default: '', trim: true, maxlength: 300 };
const link = { ...text, match: [/^https?:\/\//, 'Links must start with http:// or https://'] };

export const User = model('User', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  email: {
    type: String, required: true, unique: true, lowercase: true, trim: true,
    match: [/^\S+@\S+\.\S+$/, 'Enter a valid email'],
  },
  password: { type: String, required: true },
  // Raising this number signs out every older login
  sessionVersion: { type: Number, default: 0 },
  // Small profile photo stored as a data URL
  avatar: {
    type: String, default: '',
    maxlength: [45000, 'Photo is too large'],
    match: [/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/, 'Upload a valid photo'],
  },
  headline: text,
  bio: text,
  github: link,
  linkedin: link,
}, { timestamps: true }));

export const Project = model('Project', new Schema({
  owner,
  name: {
    type: String, required: [true, 'Project name is required'], trim: true,
    minlength: [2, 'Project name needs at least 2 characters'],
    maxlength: [50, 'Project name can be 50 characters at most'],
  },
  repo: {
    type: String, required: [true, 'Repo URL is required'], trim: true,
    match: [/^https:\/\/[^\s/]+\/[^\s/]+\/\S+$/, 'Use a repo URL like https://github.com/you/app'],
  },
}, { timestamps: true }));

const envVar = new Schema({
  key: {
    type: String, required: true,
    match: [/^[A-Za-z_][A-Za-z0-9_]*$/, 'Variable names can use letters, numbers and _, and cannot start with a number'],
  },
  value: { type: String, default: '', maxlength: 2000 },
}, { _id: false });

// An older version of a deployment's settings
const revision = new Schema({
  number: Number,
  image: String,
  branch: String,
  port: Number,
  cpu: String,
  memory: String,
  env: [envVar],
  savedAt: { type: Date, default: Date.now },
}, { _id: false });

export const Deployment = model('Deployment', new Schema({
  owner,
  project: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  image: {
    type: String, required: true, trim: true,
    match: [/^[a-z0-9][a-z0-9._\-/:@]*$/i, 'Enter a valid image name, like nginx:latest'],
  },
  branch: { type: String, default: 'main', trim: true, maxlength: 100 },
  port: {
    type: Number, default: 3000, min: 1, max: 65535,
    validate: [Number.isInteger, 'Port must be a whole number'],
  },
  // Kubernetes units: 250m = a quarter of a CPU core, Mi = mebibytes
  cpu: { type: String, enum: ['250m', '500m', '1000m'], default: '250m' },
  memory: { type: String, enum: ['128Mi', '256Mi', '512Mi'], default: '256Mi' },
  env: [envVar],
  status: { type: String, default: 'pending' },
  revision: { type: Number, default: 1 },
  history: [revision],
}, { timestamps: true }));

// Who did what, and when. Old entries are removed after 1 year.
const KEEP = 366 * 24 * 3600;
const activity = new Schema({
  owner,
  action: { type: String, required: true },
  target: { type: String, default: '' },
}, { timestamps: { createdAt: true, updatedAt: false } });
activity.index({ owner: 1, createdAt: -1 });
activity.index({ createdAt: 1 }, { expireAfterSeconds: KEEP });

export const Activity = model('Activity', activity);

// Updates the expiry time on a database that still has the old 90-day rule
mongoose.connection.once('open', () => {
  mongoose.connection.db
    .command({ collMod: Activity.collection.name, index: { keyPattern: { createdAt: 1 }, expireAfterSeconds: KEEP } })
    .catch(() => {}); // a new database has nothing to update
});