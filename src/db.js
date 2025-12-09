// db.js
import mongoose from 'mongoose';
import { MONGO_URL } from './config.js';

// 1. اتصال به دیتابیس
export async function connectDB() {
  try {
    await mongoose.connect(MONGO_URL);
    console.log('✅ به دیتابیس MongoDB متصل شدیم.');
  } catch (error) {
    console.error('❌ خطا در اتصال به دیتابیس:', error);
    process.exit(1);
  }
}

// 2. تعریف طرح (Schema) رکوردها
const recordSchema = new mongoose.Schema({
  userId: { type: Number, required: true },
  name: { type: String, required: true },
  timestamp: { type: String, required: true }, // زمان ISO
  formattedDate: { type: String, required: true }, // تاریخ شمسی
  createdAt: { type: Date, default: Date.now } // زمان ثبت در دیتابیس
});

const stateSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true }, // مثلا 'start_msg_id'
  value: { type: Number, required: true } // آیدی پیام
});

const settingSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true }, // مثلا 'challenge_start'
  value: { type: String, required: true } // مقدار متنی (مثلا '0 5 * * *')
});

const messageSchema = new mongoose.Schema({
  content: { type: String, required: true }, // متن جمله
  createdAt: { type: Date, default: Date.now }
});

const customMessageSchema = new mongoose.Schema({
  userId: { type: Number, required: true, unique: true }, // آیدی عددی کاربر
  name: { type: String, required: true }, // نام کاربر (برای نمایش به ادمین)
  content: { type: String, required: true }, // متن پیام اختصاصی
  isActive: { type: Boolean, default: true }, // وضعیت فعال/غیرفعال
  updatedAt: { type: Date, default: Date.now }
});

// 3. ساخت مدل
export const RecordModel = mongoose.model('WakeUpRecord', recordSchema);
export const StateModel = mongoose.model('BotState', stateSchema);
export const SettingModel = mongoose.model('BotSetting', settingSchema);
export const MessageModel = mongoose.model('MotivationMsg', messageSchema);
export const CustomMessageModel = mongoose.model(
  'CustomMsg',
  customMessageSchema
);
