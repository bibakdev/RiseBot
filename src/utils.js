import { RecordModel } from './db.js'; // ایمپورت مدل دیتابیس

// --- توابع کمکی (بدون تغییر، چون به دیتابیس نیاز ندارند) ---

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
    dateOnly: dateFormatter.format(now)
  };
}

export function generateMathQuestion() {
  const num1 = Math.floor(Math.random() * 10) + 1;
  const num2 = Math.floor(Math.random() * 10) + 1;
  return {
    question: `${num1} + ${num2}`,
    answer: (num1 + num2).toString()
  };
}

// --- توابع دیتابیس (همگی Async شدند) ---

// 1. تابع ذخیره رکورد (جایگزین نوشتن در فایل)
export async function saveRecord(newRecord) {
  try {
    // دستور ساخت و ذخیره در مونگو
    await RecordModel.create(newRecord);
    console.log(`💾 در دیتابیس ثبت شد: ${newRecord.name}`);
  } catch (e) {
    console.error('❌ خطا در ذخیره رکورد:', e);
  }
}

// 2. بررسی ثبت نام تکراری
export async function hasUserRegisteredToday(userId) {
  const today = getTehranTime().dateOnly; // مثلا ۱۴۰۳/۰۹/۱۷

  // در دیتابیس می‌گردیم: آیا کاربری با این آیدی هست که تاریخش با امروز شروع بشه؟
  // از Regex استفاده می‌کنیم چون فرمت ذخیره شده شامل ساعت هم هست
  const exists = await RecordModel.exists({
    userId: userId,
    formattedDate: { $regex: new RegExp(`^${today}`) } // ^ یعنی شروع شود با
  });

  return !!exists; // تبدیل نتیجه به true یا false
}

// 3. دریافت رتبه‌بندی امروز
export async function getTodaysRanking() {
  const { dateOnly } = getTehranTime();

  try {
    // پیدا کردن رکوردهایی که تاریخشان با تاریخ امروز شروع می‌شود
    const todayRecords = await RecordModel.find({
      formattedDate: { $regex: new RegExp(`^${dateOnly}`) }
    });

    // مرتب‌سازی بر اساس زمان (timestamp) در خود جاوا اسکریپت
    // (چون رشته ISO قابل مقایسه است)
    todayRecords.sort((a, b) => a.timestamp.localeCompare(b.timestamp));

    return todayRecords;
  } catch (e) {
    console.error('Error fetching ranking:', e);
    return [];
  }
}

// 4. لیست تمام شرکت‌کنندگان یکتا
export async function getAllParticipants() {
  try {
    // همه رکوردها را از دیتابیس می‌گیریم
    const logs = await RecordModel.find({});

    // منطق تجمیع دقیقاً مثل قبل (استفاده از Map)
    const usersMap = new Map();

    logs.forEach((record) => {
      if (usersMap.has(record.userId)) {
        const userData = usersMap.get(record.userId);
        userData.count += 1;
        userData.name = record.name; // آپدیت نام به جدیدترین
      } else {
        usersMap.set(record.userId, {
          name: record.name,
          count: 1,
          userId: record.userId
        });
      }
    });

    return Array.from(usersMap.values());
  } catch (e) {
    console.error('Error fetching participants:', e);
    return [];
  }
}

// 5. دریافت تاریخچه یک کاربر خاص
export async function getUserHistory(userId) {
  try {
    // پیدا کردن رکوردهای کاربر و مرتب‌سازی نزولی بر اساس زمان
    // sort({ timestamp: -1 }) یعنی از جدیدترین به قدیمی‌ترین
    const userRecords = await RecordModel.find({ userId: userId }).sort({
      timestamp: -1
    });

    return userRecords;
  } catch (e) {
    console.error('Error fetching history:', e);
    return [];
  }
}

// export function convertToEnglishDigits(str) {
//   return str
//     .replace(/[۰٠]/g, '0')
//     .replace(/[۱١]/g, '1')
//     .replace(/[۲٢]/g, '2')
//     .replace(/[۳٣]/g, '3')
//     .replace(/[۴٤]/g, '4')
//     .replace(/[۵٥]/g, '5')
//     .replace(/[۶٦]/g, '6')
//     .replace(/[۷٧]/g, '7')
//     .replace(/[۸٨]/g, '8')
//     .replace(/[۹٩]/g, '9');
// }