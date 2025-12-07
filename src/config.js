import 'dotenv/config';

// توکن معمولاً استرینگ است، مشکلی ندارد
export const BOT_TOKEN = process.env.KEY;

// ⚠️ تبدیل به عدد بسیار مهم است (استفاده از Number)
export const ADMIN_ID = Number(process.env.ADMIN_ID) || 8586178318;

// آیدی گروه و تاپیک هم باید عدد باشند
export const GROUP_CHAT_ID =
  Number(process.env.GROUP_CHAT_ID) || -1003469425296;
export const TOPIC_ID = Number(process.env.TOPIC_ID) || 77;

// مقادیر متنی با یک مقدار پیش‌فرض (Fallback)
export const LOG_FILE = process.env.LOG_FILE || 'wake_up_log.json';
export const TIMEZONE = process.env.TIMEZONE || 'Asia/Tehran';

// زمان‌بندی‌ها (اگر در محیط ست نشده بود، پیش‌فرض را استفاده کن)
export const CHALLENGE_START_HOUR =
  process.env.CHALLENGE_START_HOUR || '30 0 * * *'; // مثال
export const CHALLENGE_END_HOUR =
  process.env.CHALLENGE_END_HOUR || '30 4 * * *'; // مثال

export const MONGO_URL = process.env.MONGO_URL;
