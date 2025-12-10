// src/handlers/adminHandlers.js
import { Markup } from 'telegraf';
import {
  ADMIN_ID,
  CHALLENGE_START_HOUR,
  CHALLENGE_END_HOUR
} from '../config/config.js';
import { adminState, editCache } from '../core/state.js';
import * as settingService from '../services/settingService.js';
import * as msgService from '../services/messageService.js';
import { cronToTimeDisplay } from '../utils/timeUtils.js';

export function setupAdminHandlers(bot) {
  // تابع نمایش منوی تنظیمات (هم برای دستور و هم دکمه بازگشت)
  const showSettingsMenu = async (ctx) => {
    const currentStartCron = await settingService.getSetting(
      'challenge_start',
      CHALLENGE_START_HOUR
    );
    const currentEndCron = await settingService.getSetting(
      'challenge_end',
      CHALLENGE_END_HOUR
    );
    const startTimeDisplay = cronToTimeDisplay(currentStartCron);
    const endTimeDisplay = cronToTimeDisplay(currentEndCron);

    const message =
      `⚙️ **پنل تنظیمات ربات**\n\n` +
      `📊 شروع: **${startTimeDisplay}** | پایان: **${endTimeDisplay}**`;

    const keyboard = Markup.inlineKeyboard([
      [
        Markup.button.callback('⏰ تغییر ساعت شروع', 'cmd_set_start'),
        Markup.button.callback('🏁 تغییر ساعت پایان', 'cmd_set_end')
      ],
      [Markup.button.callback('📝 جملات عمومی', 'cmd_manage_msgs')],
      [Markup.button.callback('💌 پیام‌های اختصاصی', 'cmd_custom_menu')],
      [Markup.button.callback('🔙 بستن', 'cmd_close_settings')]
    ]);

    if (ctx.message) {
      await ctx.reply(message, { parse_mode: 'Markdown', ...keyboard });
    } else {
      await ctx
        .editMessageText(message, { parse_mode: 'Markdown', ...keyboard })
        .catch(() => {});
    }
  };

  // دستور اصلی settings
  bot.command('settings', async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) return;
    await showSettingsMenu(ctx);
  });

  // بازگشت به منوی تنظیمات
  bot.action('cmd_back_settings', async (ctx) => {
    await showSettingsMenu(ctx);
  });

  // تنظیم ساعت شروع
  bot.action('cmd_set_start', async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) return;
    adminState.set(ctx.from.id, 'SET_START');
    await ctx.reply('✍️ ساعت شروع جدید (HH:MM):');
    await ctx.answerCbQuery();
  });

  // تنظیم ساعت پایان
  bot.action('cmd_set_end', async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) return;
    adminState.set(ctx.from.id, 'SET_END');
    await ctx.reply('✍️ ساعت پایان جدید (HH:MM):');
    await ctx.answerCbQuery();
  });

  bot.action('cmd_close_settings', async (ctx) =>
    ctx.deleteMessage().catch(() => {})
  );

  // --- مدیریت پیام‌های عمومی ---

  bot.action('cmd_manage_msgs', async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) return;
    await ctx.editMessageText(
      '📂 **مدیریت جملات انگیزشی (عمومی)**\n\nیکی را انتخاب کنید:',
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [Markup.button.callback('➕ افزودن جمله جدید', 'cmd_add_msg')],
          [Markup.button.callback('📋 لیست / ویرایش / حذف', 'cmd_list_msgs')],
          [Markup.button.callback('🔙 بازگشت به تنظیمات', 'cmd_back_settings')]
        ])
      }
    );
  });

  bot.action('cmd_add_msg', async (ctx) => {
    adminState.set(ctx.from.id, 'ADD_MSG');
    await ctx.reply('✍️ لطفاً متن جمله انگیزشی جدید را بفرستید:');
    await ctx.answerCbQuery();
  });

  bot.action('cmd_list_msgs', async (ctx) => {
    const msgs = await msgService.getAllMessages();
    if (msgs.length === 0) {
      return ctx.answerCbQuery('📭 هیچ جمله‌ای ثبت نشده است!', {
        show_alert: true
      });
    }
    const buttons = msgs.map((m) => {
      const shortText =
        m.content.length > 20 ? m.content.substring(0, 20) + '...' : m.content;
      return [Markup.button.callback(shortText, `msg_opt_${m._id}`)];
    });
    buttons.push([Markup.button.callback('🔙 بازگشت', 'cmd_manage_msgs')]);

    await ctx.editMessageText(
      '📜 **لیست جملات موجود:**\nروی جمله کلیک کنید تا حذف یا ویرایش کنید.',
      { parse_mode: 'Markdown', ...Markup.inlineKeyboard(buttons) }
    );
  });

  bot.action(/^msg_opt_(.+)$/, async (ctx) => {
    const msgId = ctx.match[1];
    const msg = await msgService.getMessageById(msgId);
    if (!msg)
      return ctx.answerCbQuery('❌ پیام یافت نشد.', { show_alert: true });

    await ctx.editMessageText(
      `📝 **متن کامل:**\n\n"${msg.content}"\n\nچه کاری انجام دهم؟`,
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [Markup.button.callback('✏️ ویرایش', `msg_edit_${msgId}`)],
          [Markup.button.callback('🗑 حذف', `msg_del_${msgId}`)],
          [Markup.button.callback('🔙 بازگشت به لیست', 'cmd_list_msgs')]
        ])
      }
    );
  });

  bot.action(/^msg_del_(.+)$/, async (ctx) => {
    const msgId = ctx.match[1];
    await msgService.deleteMessage(msgId);
    await ctx.answerCbQuery('🗑 حذف شد.');
    await ctx.editMessageText(
      '✅ پیام حذف شد.',
      Markup.inlineKeyboard([
        [Markup.button.callback('🔙 بازگشت به لیست', 'cmd_list_msgs')]
      ])
    );
  });

  bot.action(/^msg_edit_(.+)$/, async (ctx) => {
    const msgId = ctx.match[1];
    adminState.set(ctx.from.id, 'EDIT_MSG');
    editCache.set(ctx.from.id, msgId);
    await ctx.reply('✍️ لطفاً متن **جدید** را برای این جمله بفرستید:');
    await ctx.answerCbQuery();
  });
}
