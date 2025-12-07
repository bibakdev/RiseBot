import fs from 'fs';
import { LOG_FILE } from './config.js';

// دریافت فایل لاگ‌ها
function getLogs() {
  if (fs.existsSync(LOG_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(LOG_FILE, 'utf-8'));
    } catch (e) {
      return [];
    }
  }
  return [];
}

// تابع ذخیره رکورد
export function saveRecord(newRecord) {
  const data = getLogs();
  data.push(newRecord);
  fs.writeFileSync(LOG_FILE, JSON.stringify(data, null, 2));
  console.log(`💾 ثبت شد: ${newRecord.name}`);
}

// تابع گرفتن تاریخ و ساعت فرمت شده تهران
export function getTehranTime() {
  const now = new Date();

  // فرمت کامل (برای نمایش و ذخیره)
  const fullFormatter = new Intl.DateTimeFormat('fa-IR', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });

  // فرمت فقط ساعت
  const timeFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tehran',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });

  // فرمت فقط تاریخ (برای بررسی تکراری نبودن)
  // خروجی مثال: ۱۴۰۳/۰۹/۱۷
  const dateFormatter = new Intl.DateTimeFormat('fa-IR', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });

  return {
    iso: now.toISOString(),
    formatted: fullFormatter.format(now),
    timeOnly: timeFormatter.format(now),
    dateOnly: dateFormatter.format(now) // <--- این مورد اضافه شد
  };
}

export function generateMathQuestion() {
  const num1 = Math.floor(Math.random() * 10) + 1; // عدد بین 1 تا 10
  const num2 = Math.floor(Math.random() * 10) + 1;
  return {
    question: `${num1} + ${num2}`,
    answer: (num1 + num2).toString() // جواب را به رشته تبدیل می‌کنیم
  };
}

// +++++ تابع جدید برای بررسی ثبت نام تکراری +++++
export function hasUserRegisteredToday(userId) {
  const logs = getLogs();
  const today = getTehranTime().dateOnly; // تاریخ امروز (مثلاً ۱۴۰۳/۰۹/۱۷)

  // بررسی می‌کنیم آیا رکوردی هست که آیدی کاربر یکی باشد
  // و تاریخ ثبت شده با تاریخ امروز شروع شود
  return logs.some(
    (record) =>
      record.userId === userId && record.formattedDate.startsWith(today)
  );
}

// +++++ تابع جدید برای دریافت رتبه‌بندی امروز +++++
export function getTodaysRanking() {
  const logs = getLogs();
  const { dateOnly } = getTehranTime(); // تاریخ امروز (مثلاً ۱۴۰۳/۰۹/۱۷)

  // 1. فیلتر کردن رکوردهایی که مربوط به امروز هستند
  const todayRecords = logs.filter((record) =>
    record.formattedDate.startsWith(dateOnly)
  );

  // 2. مرتب‌سازی بر اساس زمان (timestamp) به صورت صعودی (زودتر = بهتر)
  todayRecords.sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  return todayRecords;
}

// +++++ تابع جدید: لیست تمام شرکت‌کنندگان یکتا +++++
export function getAllParticipants() {
  const logs = getLogs();
  const usersMap = new Map();

  logs.forEach((record) => {
    // اگر قبلاً بوده، تعدادش رو زیاد کن و اسمش رو آپدیت کن (برای هندل کردن تغییر نام)
    if (usersMap.has(record.userId)) {
      const userData = usersMap.get(record.userId);
      userData.count += 1;
      userData.name = record.name; // همیشه آخرین اسم استفاده می‌شود
    } else {
      // اگر جدید است، اضافه کن
      usersMap.set(record.userId, {
        name: record.name,
        count: 1,
        userId: record.userId
      });
    }
  });

  // تبدیل Map به آرایه
  return Array.from(usersMap.values());
}

// +++++ تابع جدید برای دریافت تاریخچه یک کاربر خاص +++++
export function getUserHistory(userId) {
  const logs = getLogs();

  // فیلتر کردن رکوردهای مربوط به کاربر
  const userRecords = logs.filter((record) => record.userId === userId);

  // مرتب‌سازی بر اساس زمان (از جدیدترین به قدیمی‌ترین)
  userRecords.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  return userRecords;
}
