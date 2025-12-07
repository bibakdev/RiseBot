import fs from 'fs';
import { LOG_FILE } from './config.js';

// تابع ذخیره رکورد
export function saveRecord(newRecord) {
  let data = [];
  if (fs.existsSync(LOG_FILE)) {
    try {
      data = JSON.parse(fs.readFileSync(LOG_FILE));
    } catch (e) {}
  }
  data.push(newRecord);
  fs.writeFileSync(LOG_FILE, JSON.stringify(data, null, 2));
  console.log(`💾 ثبت شد: ${newRecord.name}`);
}

// تابع گرفتن تاریخ و ساعت فرمت شده تهران
export function getTehranTime() {
  const now = new Date();
  const fullFormatter = new Intl.DateTimeFormat('fa-IR', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false // فرمت ۲۴ ساعته
  });

  const timeFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tehran',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false // فرمت ۲۴ ساعته
  });

  return {
    iso: now.toISOString(),
    formatted: fullFormatter.format(now), // زمان کامل شمسی
    timeOnly: timeFormatter.format(now) // فقط ساعت دقیق (تهران)
  };
}
