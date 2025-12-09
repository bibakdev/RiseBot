import { RecordModel, SettingModel } from './db.js'; // ایمپورت مدل دیتابیس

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

// --- توابع مدیریت تنظیمات ---

// ذخیره تنظیمات
export async function saveSetting(key, value) {
  await SettingModel.findOneAndUpdate(
    { key },
    { value },
    { upsert: true, new: true }
  );
}

// خواندن تنظیمات (با قابلیت مقدار پیش‌فرض)
export async function getSetting(key, defaultValue) {
  const record = await SettingModel.findOne({ key });
  return record ? record.value : defaultValue;
}

// تبدیل ساعت ساده (مثلا 04:30) به فرمت کرون (30 4 * * *)
export function timeToCron(timeStr) {
  // ورودی باید فرمت HH:MM باشد
  const [hour, minute] = timeStr.split(':');
  // فرمت کرون: minute hour * * *
  return `${parseInt(minute)} ${parseInt(hour)} * * *`;
}

// تبدیل فرمت کرون (30 4 * * *) به ساعت قابل خواندن (04:30)
export function cronToTimeDisplay(cronStr) {
  if (!cronStr) return '---';

  const parts = cronStr.split(' '); // [30, 4, *, *, *]

  // padStart(2, '0') باعث می‌شود اگر عدد تک رقمی بود (مثلا 4)، پشت آن صفر بگذارد (04)
  const min = parts[0].toString().padStart(2, '0');
  const hour = parts[1].toString().padStart(2, '0');

  return `${hour}:${min}`;
}

// 7. تابع مقداردهی اولیه (Seed) - این را یک بار در index.js صدا بزنید
export async function seedDefaultMessages() {
  const count = await MessageModel.countDocuments();
  if (count === 0) {
    const defaultMsgs = [
      // --- سری کلاسیک و رقابتی ---
      'دنیای بی‌رحمیه رفیق! اگه تو نسازی، یکی دیگه جات می‌سازه. 👊\nامروزت رو طلایی شروع کن ✨',
      'فاصله‌ی بین رویا و واقعیت، دقیقاً همین لحظه‌هاییه که بقیه خوابن و تو بیداری! 💪\nبه اولین برد امروزت تبریک میگم.',
      'خورشید هنوز خوابه ولی تو بیداری؛ این یعنی تو یه قدم از دنیا جلوتری! 😎\nپاشو و سهم امروزت رو از زندگی بگیر.',
      'رقیبت هنوز زیر پتوئه. همین الان ۲-۰ جلویی! 🚀\nبرو برای گل سوم و تموم کردن بازی.',
      'وقتی بقیه دارن خواب رویاهاشون رو می‌بینن، تو بیداری و داری می‌سازیشون. 🏗️\nاین یعنی قدرت!',

      // --- سری "بی‌بهانه" و سخت‌کوشی ---
      'موفقیت زیر پتو پیدا نمیشه! 😉\nدمت‌گرم که بهونه‌ها رو کنار زدی. بترکون امروز رو 🔥',
      'برنده ها کارهایی رو میکنن که بازنده ها حالشو ندارن انجام بدن. 💎\nتو الان جزو برنده‌هایی.',
      'سختترین کار امروزت رو همین الان انجام دادی: دل کندن از رختخواب! 🛏️🚫\nبقیه‌ش دیگه بازیه. برو بریم!',
      'دردِ نظم و انضباط رو بکش، یا دردِ حسرت رو. انتخاب با خودته! ⚖️\nتو امروز انضباط رو انتخاب کردی. آفرین.',
      'پتو گرم و نرمه، اما موفقیت سرده و سخت. ❄️⚒️\nخوش اومدی به دنیای جنگجوها.',

      // --- سری امیدبخش و شروع تازه ---
      'یک روز دیگه، یک فرصت دیگه. 🌟\nخیلی‌ها هنوز خوابن، ولی تو استارت زدی. ایول!',
      'قهرمان‌ها توی باشگاه ساخته نمیشن، توی همین لحظه‌های سخت صبح ساخته میشن. 🥇',
      'سکوت صبح، صدای پول و موفقیته. 🤫💰\nامروز قراره شاهکار کنی.',
      'امروز همون «شنبه‌»ای هست که خیلیا منتظرش بودن ولی خواب موندن. 📅\nولی تو شروع کردی. دمت گرم!',
      'خورشید منتظره که تو اجازه طلوع بدی! ☀️\nپاشو که دنیا منتظر هنرنمایی توئه.',

      // --- سری کوتاه و کوبنده ---
      'یا الان پاشو، یا کلاً بیخیال رویاهات شو. 🚧\nخوشحالم که گزینه اول رو انتخاب کردی!',
      'هیچکس با خوابیدن به قله نرسیده. 🏔️\nبند کفشت رو محکم کن رفیق.',
      'آینده متعلق به کسانیه که قبل از طلوع بیدار میشن. 🔮\nآینده تو دستای توئه.',
      'تیک تاک... ساعت داره میره ولی تو جلو زدی. ⏱️⚡\nاین فرمون رو ول نکن.',
      'استراحت باشه برای وقتی که رسیدی، نه الان که وسط مسیری! 🏃‍♂️💨\nادامه بده...',

      // --- سری بمب انرژی ---
      'تو یه معجزه‌ای که منتظر رخ دادنی! ✨\nنذار خواب این معجزه رو عقب بندازه.',
      'امروز قراره تاریخ‌ساز بشی، حتی اگر فقط خودت بدونی. 📜🖋️\nصبحت بخیر قهرمان.',
      'یه شیر هیچوقت نگران نظر گوسفندایی که خوابن نیست! 🦁\nپادشاهی کن امروز رو.',
      'به خودت قول دادی، یادت نره. 🤝\nوفای به عهد یعنی همین لحظه بیدار شدن.',
      'پول، احترام و قدرت، عاشق آدمای سحرخیزن. 💼🎩\nامروز آهنربا باش!'
    ];

    for (const msg of defaultMsgs) {
      await MessageModel.create({ content: msg });
    }
    console.log('✅ جملات پیش‌فرض به دیتابیس اضافه شدند.');
  }
}
