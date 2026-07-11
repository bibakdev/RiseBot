// src/handlers/index.js
import { setupCustomHandlers, handleCustomMsgInput } from './customHandlers.js';
import { setupAdminHandlers } from './adminHandlers.js';
import { setupUserHandlers } from './userHandlers.js';
import { adminState, editCache, pendingAnswers } from '../core/state.js';
import { ADMIN_ID, GROUP_CHAT_ID, TOPIC_ID } from '../config/config.js';
import * as settingService from '../services/settingService.js';
import * as msgService from '../services/messageService.js';
import * as recordService from '../services/recordService.js';
import * as customService from '../services/customMsgService.js';
import { loadAndStartCron } from '../jobs/scheduler.js';
import {
  timeToCron,
  getTehranTime,
  getTodayHeader
} from '../utils/timeUtils.js';

export function setupAllHandlers(bot) {
  // 1. راه‌اندازی ماژول‌های جداگانه
  setupCustomHandlers(bot, adminState, editCache);
  setupAdminHandlers(bot);
  setupUserHandlers(bot);

  // 2. هندلر اصلی TEXT (اینجا می‌ماند چون بین ادمین و کاربر مشترک است)
  bot.on('text', async (ctx, next) => {
    const userId = ctx.from.id;
    const text = ctx.message.text.trim();

    // ===========================
    // الف) عملیات ادمین (Stateful)
    // ===========================
    if (userId === ADMIN_ID && adminState.has(userId)) {
      const state = adminState.get(userId);

      try {
        if (state === 'SET_START') {
          const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
          if (!timeRegex.test(text))
            return ctx.reply('❌ فرمت نامعتبر! (مثال: 04:30)');

          await settingService.saveSetting('challenge_start', timeToCron(text));
          await loadAndStartCron(bot);
          await ctx.reply(`✅ ساعت شروع شد: ${text}`);
        } else if (state === 'SET_END') {
          const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
          if (!timeRegex.test(text))
            return ctx.reply('❌ فرمت نامعتبر! (مثال: 08:00)');

          await settingService.saveSetting('challenge_end', timeToCron(text));
          await loadAndStartCron(bot);
          await ctx.reply(`✅ ساعت پایان شد: ${text}`);
        } else if (state === 'ADD_MSG') {
          await msgService.addMessage(text);
          await ctx.reply('✅ جمله جدید ذخیره شد.');
        } else if (state === 'EDIT_MSG') {
          const msgId = editCache.get(userId);
          if (msgId) {
            await msgService.editMessage(msgId, text);
            await ctx.reply('✅ جمله با موفقیت ویرایش شد.');
            editCache.delete(userId);
          } else {
            await ctx.reply('❌ خطایی رخ داد. آیدی پیام پیدا نشد.');
          }
        } else if (state === 'SET_CUSTOM_MSG') {
          await handleCustomMsgInput(ctx, userId, text, adminState, editCache);
        }

        adminState.delete(userId);
      } catch (error) {
        console.error(error);
        ctx.reply('❌ خطا در انجام عملیات.');
      }
      return;
    }

    // ===========================
    // ب) منطق چالش ریاضی (برای کاربران)
    // ===========================
    if (ctx.chat.type === 'private' && pendingAnswers.has(userId)) {
      if (await recordService.hasUserRegisteredToday(userId)) {
        pendingAnswers.delete(userId);
        return ctx.reply('⚠️ قبلاً ثبت کرده‌اید.');
      }

      const correctAnswer = pendingAnswers.get(userId);
      if (text === correctAnswer) {
        const timeData = getTehranTime();
        const fullName =
          `${ctx.from.first_name} ${ctx.from.last_name || ''}`.trim();

        // 1. ثبت رکورد کاربر
        await recordService.saveRecord({
          userId: userId,
          name: fullName,
          timestamp: timeData.iso,
          formattedDate: timeData.formatted
        });
        pendingAnswers.delete(userId);

        // 2. ویرایش پیام اصلی گروه و افزودن لاگ
        try {
          const startMsgId = await settingService.getMsgId('start_msg_id');
          if (startMsgId) {
            const todaysRecords = await recordService.getTodaysRanking();
            const todayStr = getTodayHeader();

            // بازسازی متن پیام از صفر
            let newText = `☀️ چالش بیداری\n\n🗓 **${todayStr}**\n\n`;

            // چسباندن لاگ‌ها
            todaysRecords.forEach((r) => {
              const timeDisplay =
                r.formattedDate.split(',')[1] ||
                r.formattedDate.split(' ')[1] ||
                '---';
              newText += `🔹 **${r.name}** ساعت ${timeDisplay.trim()} بیدار شد\n`;
            });

            // ویرایش پیام به همراه قرار دادن مجدد دکمه
            await ctx.telegram.editMessageText(
              GROUP_CHAT_ID,
              startMsgId,
              null,
              newText,
              {
                parse_mode: 'Markdown',
                reply_markup: {
                  inline_keyboard: [
                    [{ text: '✅ من بیدارم', callback_data: 'im_awake' }]
                  ]
                }
              }
            );
          }
        } catch (updateErr) {
          console.error(
            '❌ خطا در آپدیت پیام گروه (ممکن است پیام یافت نشده باشد):',
            updateErr
          );
        }

        // 3. انتخاب پیام: اول اختصاصی، اگر نبود عمومی
        const customContent =
          await customService.getActiveCustomMessage(userId);

        let replyMessage;
        if (customContent) {
          replyMessage = `💌 **پیام اختصاصی:**\n\n${customContent}`;
        } else {
          replyMessage = await msgService.getRandomMessage();
        }

        // 4. ارسال پیام تایید و انگیزشی به پی‌وی کاربر
        await ctx.reply(
          `${replyMessage}\n\n⏰ ساعت ثبت شد: ${timeData.timeOnly}`
        );
      } else {
        await ctx.reply('❌ غلط بود! دوباره تلاش کن.');
      }
      return;
    }

    next();
  });
}
