import mongoose from 'mongoose';
import { MONGO_URL } from '../config/config.js';

export async function connectDB() {
  try {
    await mongoose.connect(MONGO_URL);
    console.log('✅ به دیتابیس MongoDB متصل شدیم.');
  } catch (error) {
    console.error('❌ خطا در اتصال به دیتابیس:', error);
    process.exit(1);
  }
}
