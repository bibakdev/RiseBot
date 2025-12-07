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
  const formatted = new Intl.DateTimeFormat('fa-IR', {
    timeZone: 'Asia/Tehran',
    dateStyle: 'full',
    timeStyle: 'medium'
  }).format(now);

  return {
    iso: now.toISOString(),
    formatted: formatted,
    timeOnly: formatted.split(' ')[1] // فقط ساعت
  };
}
