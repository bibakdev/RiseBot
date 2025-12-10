import 'dotenv/config';

export const BOT_TOKEN = process.env.KEY;
export const ADMIN_ID = Number(process.env.ADMIN_ID);
export const GROUP_CHAT_ID = Number(process.env.GROUP_CHAT_ID);
export const TOPIC_ID = Number(process.env.TOPIC_ID);
export const LOG_FILE = process.env.LOG_FILE || 'wake_up_log.json';
export const TIMEZONE = process.env.TIMEZONE || 'Asia/Tehran';
export const CHALLENGE_START_HOUR =
  process.env.CHALLENGE_START_HOUR || '00 4 * * *';
export const CHALLENGE_END_HOUR =
  process.env.CHALLENGE_END_HOUR || '00 8 * * *';
export const MONGO_URL = process.env.MONGO_URL;
