// utils.js
import {
  RecordModel,
  SettingModel,
  MessageModel,
  CustomMessageModel
} from './db.js';

// ==========================================
// 🕒 بخش زمان و تاریخ
// ==========================================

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
    hour12: false
  });

  const timeFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tehran',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });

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

// تبدیل ساعت "04:30" به کرون "30 4 * * *"
export function timeToCron(timeStr) {
  const [hour, minute] = timeStr.split(':');
  return `${parseInt(minute)} ${parseInt(hour)} * * *`;
}

// تبدیل کرون "30 4 * * *" به ساعت "04:30"
export function cronToTimeDisplay(cronStr) {
  if (!cronStr) return '---';
  const parts = cronStr.split(' ');
  const min = parts[0].toString().padStart(2, '0');
  const hour = parts[1].toString().padStart(2, '0');
  return `${hour}:${min}`;
}

// ==========================================
// 🧠 بخش چالش ریاضی
// ==========================================

export function generateMathQuestion() {
  const num1 = Math.floor(Math.random() * 10) + 1;
  const num2 = Math.floor(Math.random() * 10) + 1;
  return {
    question: `${num1} + ${num2}`,
    answer: (num1 + num2).toString()
  };
}

// ==========================================
// 💌 بخش پیام‌های اختصاصی (جدید)
// ==========================================

// 1. دریافت پیام اختصاصی فعال برای یک کاربر (برای زمان ثبت بیداری)
export async function getActiveCustomMessage(userId) {
  try {
    const record = await CustomMessageModel.findOne({ userId, isActive: true });
    return record ? record.content : null; // اگر بود متن رو بده، اگر نبود null
  } catch (e) {
    console.error(e);
    return null;
  }
}

// 2. تنظیم یا آپدیت پیام اختصاصی
export async function setCustomMessage(userId, name, content) {
  try {
    // اگر وجود داشت آپدیت کن، اگر نه بساز (upsert)
    // همچنین به صورت پیش‌فرض فعالش کن
    await CustomMessageModel.findOneAndUpdate(
      { userId },
      { userId, name, content, isActive: true, updatedAt: new Date() },
      { upsert: true, new: true }
    );
  } catch (e) {
    console.error('Error setting custom msg:', e);
  }
}

// 3. دریافت لیست تمام پیام‌های اختصاصی (برای پنل ادمین)
export async function getAllCustomMessages() {
  return await CustomMessageModel.find().sort({ updatedAt: -1 });
}

// 4. تغییر وضعیت فعال/غیرفعال
export async function toggleCustomMessageStatus(userId) {
  const record = await CustomMessageModel.findOne({ userId });
  if (record) {
    record.isActive = !record.isActive;
    await record.save();
    return record.isActive;
  }
  return false;
}

// 5. دریافت یک رکورد خاص (برای ویرایش)
export async function getCustomMessageRecord(userId) {
  return await CustomMessageModel.findOne({ userId });
}

// 6. حذف پیام اختصاصی
export async function deleteCustomMessage(userId) {
  await CustomMessageModel.deleteOne({ userId });
}

// ==========================================
// 💾 بخش دیتابیس (رکوردها)
// ==========================================

export async function saveRecord(newRecord) {
  try {
    await RecordModel.create(newRecord);
    console.log(`💾 در دیتابیس ثبت شد: ${newRecord.name}`);
  } catch (e) {
    console.error('❌ خطا در ذخیره رکورد:', e);
  }
}

export async function hasUserRegisteredToday(userId) {
  const today = getTehranTime().dateOnly;
  const exists = await RecordModel.exists({
    userId: userId,
    formattedDate: { $regex: new RegExp(`^${today}`) }
  });
  return !!exists;
}

export async function getTodaysRanking() {
  const { dateOnly } = getTehranTime();
  try {
    const todayRecords = await RecordModel.find({
      formattedDate: { $regex: new RegExp(`^${dateOnly}`) }
    });
    todayRecords.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    return todayRecords;
  } catch (e) {
    console.error('Error fetching ranking:', e);
    return [];
  }
}

// دریافت لیست شرکت‌کنندگان (بهینه شده با Aggregation)
export async function getAllParticipants() {
  try {
    return await RecordModel.aggregate([
      {
        $group: {
          _id: '$userId',
          count: { $sum: 1 },
          name: { $last: '$name' },
          userId: { $first: '$userId' }
        }
      },
      { $sort: { count: -1 } }
    ]);
  } catch (e) {
    console.error('Error fetching participants:', e);
    return [];
  }
}

export async function getUserHistory(userId) {
  try {
    const userRecords = await RecordModel.find({ userId: userId }).sort({
      timestamp: -1
    });
    return userRecords;
  } catch (e) {
    console.error('Error fetching history:', e);
    return [];
  }
}

// ==========================================
// ⚙️ بخش تنظیمات (Settings)
// ==========================================

export async function saveSetting(key, value) {
  await SettingModel.findOneAndUpdate(
    { key },
    { value },
    { upsert: true, new: true }
  );
}

export async function getSetting(key, defaultValue) {
  const record = await SettingModel.findOne({ key });
  return record ? record.value : defaultValue;
}

// ==========================================
// 📝 بخش مدیریت پیام‌ها (کدهایی که باعث ارور شده بود)
// ==========================================

// 1. دریافت جمله تصادفی
export async function getRandomMessage() {
  const randomMsg = await MessageModel.aggregate([{ $sample: { size: 1 } }]);
  if (randomMsg.length > 0) {
    return randomMsg[0].content;
  }
  return 'آفرین! سحرخیز باش تا کامروا باشی.';
}

// 2. افزودن پیام جدید
export async function addMessage(text) {
  try {
    const result = await MessageModel.create({ content: text });
    console.log('✅ سند با موفقیت در دیتابیس ذخیره شد:');
    console.log('ID:', result._id);
    console.log('Content:', result.content);
    console.log('-----------------------------------');
  } catch (error) {
    console.error('❌ خطا در لحظه ذخیره‌سازی:', error);
    throw error; // خطا را پرتاب کن تا هندلر متوجه شود
  }
}

// 3. دریافت همه پیام‌ها
export async function getAllMessages() {
  return await MessageModel.find().sort({ createdAt: -1 });
}

// 4. حذف پیام
export async function deleteMessage(id) {
  await MessageModel.findByIdAndDelete(id);
}

// 5. ویرایش پیام
export async function editMessage(id, newText) {
  await MessageModel.findByIdAndUpdate(id, { content: newText });
}

// 6. دریافت تکی پیام
export async function getMessageById(id) {
  return await MessageModel.findById(id);
}

// 7. مقداردهی اولیه (Seed)
export async function seedDefaultMessages() {
  try {
    const count = await MessageModel.countDocuments();
    if (count === 0) {
      const defaultMsgs = [
        'دنیای بی‌رحمیه رفیق! اگه تو نسازی، یکی دیگه جات می‌سازه. 👊\nامروزت رو طلایی شروع کن ✨',
        'فاصله‌ی بین رویا و واقعیت، دقیقاً همین لحظه‌هاییه که بقیه خوابن و تو بیداری! 💪\nبه اولین برد امروزت تبریک میگم.',
        'خورشید هنوز خوابه ولی تو بیداری؛ این یعنی تو یه قدم از دنیا جلوتری! 😎\nپاشو و سهم امروزت رو از زندگی بگیر.',
        'رقیبت هنوز زیر پتوئه. همین الان ۲-۰ جلویی! 🚀\nبرو برای گل سوم و تموم کردن بازی.',
        'وقتی بقیه دارن خواب رویاهاشون رو می‌بینن، تو بیداری و داری می‌سازیشون. 🏗️\nاین یعنی قدرت!',
        'موفقیت زیر پتو پیدا نمیشه! 😉\nدمت‌گرم که بهونه‌ها رو کنار زدی. بترکون امروز رو 🔥',
        'برنده ها کارهایی رو میکنن که بازنده ها حالشو ندارن انجام بدن. 💎\nتو الان جزو برنده‌هایی.',
        'سختترین کار امروزت رو همین الان انجام دادی: دل کندن از رختخواب! 🛏️🚫\nبقیه‌ش دیگه بازیه. برو بریم!',
        'دردِ نظم و انضباط رو بکش، یا دردِ حسرت رو. انتخاب با خودته! ⚖️\nتو امروز انضباط رو انتخاب کردی. آفرین.',
        'پتو گرم و نرمه، اما موفقیت سرده و سخت. ❄️⚒️\nخوش اومدی به دنیای جنگجوها.',
        'یک روز دیگه، یک فرصت دیگه. 🌟\nخیلی‌ها هنوز خوابن، ولی تو استارت زدی. ایول!',
        'قهرمان‌ها توی باشگاه ساخته نمیشن، توی همین لحظه‌های سخت صبح ساخته میشن. 🥇',
        'سکوت صبح، صدای پول و موفقیته. 🤫💰\nامروز قراره شاهکار کنی.',
        'امروز همون «شنبه‌»ای هست که خیلیا منتظرش بودن ولی خواب موندن. 📅\nولی تو شروع کردی. دمت گرم!',
        'خورشید منتظره که تو اجازه طلوع بدی! ☀️\nپاشو که دنیا منتظر هنرنمایی توئه.',
        'یا الان پاشو، یا کلاً بیخیال رویاهات شو. 🚧\nخوشحالم که گزینه اول رو انتخاب کردی!',
        'هیچکس با خوابیدن به قله نرسیده. 🏔️\nبند کفشت رو محکم کن رفیق.',
        'آینده متعلق به کسانیه که قبل از طلوع بیدار میشن. 🔮\nآینده تو دستای توئه.',
        'تیک تاک... ساعت داره میره ولی تو جلو زدی. ⏱️⚡\nاین فرمون رو ول نکن.',
        'استراحت باشه برای وقتی که رسیدی، نه الان که وسط مسیری! 🏃‍♂️💨\nادامه بده...',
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
  } catch (e) {
    console.error('Seed Error:', e);
  }
}
