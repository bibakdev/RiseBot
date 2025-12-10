// ذخیره وضعیت پاسخ‌های ریاضی کاربران
export const pendingAnswers = new Map();

// ذخیره وضعیت عملیات جاری ادمین (مثلا در حال ویرایش پیام)
export const adminState = new Map();

// کش موقت برای ذخیره آیدی پیامی که در حال ویرایش است یا کاربری که انتخاب شده
export const editCache = new Map();
