import 'dotenv/config';

export const BOT_TOKEN = process.env.KEY;
export const GROUP_CHAT_ID = process.env.GROUP_CHAT_ID;
export const TOPIC_ID = process.env.TOPIC_ID;
export const LOG_FILE = process.env.LOG_FILE;
export const TIMEZONE = process.env.TIMEZONE || 'Asia/Tehran';
export const CHALLENGE_START_HOUR = process.env.CHALLENGE_START_HOUR; // 4 صبح
export const CHALLENGE_END_HOUR = process.env.CHALLENGE_END_HOUR;
export const ADMIN_ID = process.env.ADMIN_ID;
