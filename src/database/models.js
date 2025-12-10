import mongoose from 'mongoose';

const recordSchema = new mongoose.Schema({
  userId: { type: Number, required: true },
  name: { type: String, required: true },
  timestamp: { type: String, required: true },
  formattedDate: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

const stateSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  value: { type: Number, required: true }
});

const settingSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  value: { type: String, required: true }
});

const messageSchema = new mongoose.Schema({
  content: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

const customMessageSchema = new mongoose.Schema({
  userId: { type: Number, required: true, unique: true },
  name: { type: String, required: true },
  content: { type: String, required: true },
  isActive: { type: Boolean, default: true },
  updatedAt: { type: Date, default: Date.now }
});

export const RecordModel = mongoose.model('WakeUpRecord', recordSchema);
export const StateModel = mongoose.model('BotState', stateSchema);
export const SettingModel = mongoose.model('BotSetting', settingSchema);
export const MessageModel = mongoose.model('MotivationMsg', messageSchema);
export const CustomMessageModel = mongoose.model(
  'CustomMsg',
  customMessageSchema
);
