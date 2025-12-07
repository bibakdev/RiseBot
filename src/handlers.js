import { Markup } from 'telegraf';
import { GROUP_CHAT_ID, TOPIC_ID } from './config.js';
import { saveRecord, getTehranTime } from './utils.js';

export function setupHandlers(bot) {
  // دستور دستی
  bot.command('start_challenge', async (ctx) => {
    try {
      await bot.telegram.sendMessage(GROUP_CHAT_ID, '☀️ چالش بیداری (دستی)!', {
        message_thread_id: TOPIC_ID,
        ...Markup.inlineKeyboard([
          Markup.button.callback('✅ من بیدارم', 'im_awake')
        ])
      });
      console.log('پیام دستی ارسال شد.');
    } catch (e) {
      console.log(e);
    }
  });

  // کلیک روی دکمه
  bot.action('im_awake', async (ctx) => {
    try {
      const user = ctx.from;
      const timeData = getTehranTime(); // استفاده از تابع کمکی

      const record = {
        userId: user.id,
        name: `${user.first_name} ${user.last_name || ''}`.trim(),
        timestamp: timeData.iso,
        formattedDate: timeData.formatted
      };

      saveRecord(record);

      await ctx.answerCbQuery(`✅ ثبت شد!\nساعت: ${timeData.timeOnly}`, {
        show_alert: true
      });
    } catch (error) {
      console.error('Action Error:', error);
    }
  });
}
