// customHandlers.js
import { Markup } from 'telegraf';
import {
  getAllParticipants,
  setCustomMessage,
  getAllCustomMessages,
  getCustomMessageRecord,
  toggleCustomMessageStatus,
  deleteCustomMessage,
  getUserHistory
} from './utils.js';

/**
 * راه‌اندازی هندلرهای مربوط به پیام‌های اختصاصی
 * @param {Object} bot - اینستنس اصلی ربات
 * @param {Map} adminState - وضعیت ادمین (برای مدیریت استیت‌ها)
 * @param {Map} editCache - کش موقت (برای ذخیره آیدی کاربر هدف)
 */
export function setupCustomHandlers(bot, adminState, editCache) {
  // 1. منوی اصلی پیام‌های اختصاصی
  bot.action('cmd_custom_menu', async (ctx) => {
    await ctx.editMessageText(
      '💌 **مدیریت پیام‌های اختصاصی**\n\n' +
        'می‌توانید برای کاربران خاص، پیام مخصوص تنظیم کنید.',
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [
            Markup.button.callback(
              '➕ افزودن برای کاربر',
              'cmd_add_custom_user'
            )
          ],
          [Markup.button.callback('📋 لیست / مدیریت', 'cmd_list_custom')],
          [Markup.button.callback('🔙 بازگشت به تنظیمات', 'cmd_back_settings')]
        ])
      }
    );
  });

  // 2. انتخاب کاربر برای افزودن پیام
  bot.action('cmd_add_custom_user', async (ctx) => {
    const users = await getAllParticipants();
    if (users.length === 0) {
      return ctx.answerCbQuery('هنوز هیچ کاربری در ربات فعالیتی نداشته است.', {
        show_alert: true
      });
    }

    // نمایش 30 نفر اول
    const buttons = users.slice(0, 30).map((u) => {
      return [Markup.button.callback(u.name, `sel_cust_${u.userId}`)];
    });
    buttons.push([Markup.button.callback('🔙 بازگشت', 'cmd_custom_menu')]);

    await ctx.editMessageText(
      '👤 **کاربر مورد نظر را انتخاب کنید:**\n(فقط کسانی که قبلاً بیدار شده‌اند در لیست هستند)',
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard(buttons)
      }
    );
  });

  // 3. دریافت متن برای کاربر انتخاب شده
  bot.action(/^sel_cust_(\d+)$/, async (ctx) => {
    const targetUserId = Number(ctx.match[1]);

    adminState.set(ctx.from.id, 'SET_CUSTOM_MSG');
    editCache.set(ctx.from.id, targetUserId); // ذخیره آیدی کاربر هدف

    await ctx.reply(`✍️ لطفاً متن پیام اختصاصی برای این کاربر را بفرستید:`);
    await ctx.answerCbQuery();
  });

  // 4. لیست پیام‌های اختصاصی ثبت شده
  bot.action('cmd_list_custom', async (ctx) => {
    const customMsgs = await getAllCustomMessages();
    if (customMsgs.length === 0) {
      return ctx.answerCbQuery('📭 لیست خالی است.', { show_alert: true });
    }

    const buttons = customMsgs.map((m) => {
      const statusIcon = m.isActive ? '✅' : '❌';
      return [
        Markup.button.callback(
          `${statusIcon} ${m.name}`,
          `mng_cust_${m.userId}`
        )
      ];
    });
    buttons.push([Markup.button.callback('🔙 بازگشت', 'cmd_custom_menu')]);

    await ctx.editMessageText(
      '📋 **لیست پیام‌های اختصاصی:**\nبرای مدیریت روی نام کلیک کنید.',
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard(buttons)
      }
    );
  });

  // 5. مدیریت یک پیام اختصاصی خاص
  bot.action(/^mng_cust_(\d+)$/, async (ctx) => {
    const targetUserId = Number(ctx.match[1]);
    const record = await getCustomMessageRecord(targetUserId);

    if (!record) {
      return ctx.answerCbQuery('یافت نشد!', { show_alert: true });
    }

    const statusText = record.isActive ? '🟢 فعال' : '🔴 غیرفعال';

    await ctx.editMessageText(
      `👤 **کاربر:** ${record.name}\n` +
        `وضعیت: ${statusText}\n\n` +
        `💬 **متن پیام:**\n"${record.content}"`,
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [
            Markup.button.callback(
              record.isActive ? '🔴 غیرفعال کردن' : '🟢 فعال کردن',
              `tog_cust_${targetUserId}`
            )
          ],
          [Markup.button.callback('✏️ ویرایش متن', `sel_cust_${targetUserId}`)],
          [Markup.button.callback('🗑 حذف کامل', `del_cust_${targetUserId}`)],
          [Markup.button.callback('🔙 بازگشت به لیست', 'cmd_list_custom')]
        ])
      }
    );
  });

  // 6. تغییر وضعیت (Toggle)
  bot.action(/^tog_cust_(\d+)$/, async (ctx) => {
    const targetUserId = Number(ctx.match[1]);
    const newStatus = await toggleCustomMessageStatus(targetUserId);
    await ctx.answerCbQuery(newStatus ? '✅ فعال شد' : '❌ غیرفعال شد');

    // رفرش کردن صفحه (بازگشت به منوی مدیریت همان کاربر)
    // برای سادگی کاربر را به لیست برمی‌گردانیم یا دستی دکمه‌ها را آپدیت می‌کنیم
    // اینجا دستی دکمه‌ها را برای رفرش می‌سازیم:
    const record = await getCustomMessageRecord(targetUserId);
    if (record) {
      const statusText = record.isActive ? '🟢 فعال' : '🔴 غیرفعال';
      await ctx
        .editMessageText(
          `👤 **کاربر:** ${record.name}\nوضعیت: ${statusText}\n\n💬 **متن پیام:**\n"${record.content}"`,
          {
            parse_mode: 'Markdown',
            ...Markup.inlineKeyboard([
              [
                Markup.button.callback(
                  record.isActive ? '🔴 غیرفعال کردن' : '🟢 فعال کردن',
                  `tog_cust_${targetUserId}`
                )
              ],
              [
                Markup.button.callback(
                  '✏️ ویرایش متن',
                  `sel_cust_${targetUserId}`
                )
              ],
              [
                Markup.button.callback('🗑 حذف کامل', `del_cust_${targetUserId}`)
              ],
              [Markup.button.callback('🔙 بازگشت به لیست', 'cmd_list_custom')]
            ])
          }
        )
        .catch(() => {});
    }
  });

  // 7. حذف پیام اختصاصی
  bot.action(/^del_cust_(\d+)$/, async (ctx) => {
    const targetUserId = Number(ctx.match[1]);
    await deleteCustomMessage(targetUserId);
    await ctx.answerCbQuery('🗑 حذف شد.');
    await ctx.editMessageText(
      '✅ پیام اختصاصی حذف شد.',
      Markup.inlineKeyboard([
        [Markup.button.callback('🔙 بازگشت به لیست', 'cmd_list_custom')]
      ])
    );
  });
}

/**
 * این تابع جداگانه وظیفه پردازش متنی که ادمین برای پیام اختصاصی فرستاده را دارد
 * و باید در هندلر اصلی Text صدا زده شود.
 */
export async function handleCustomMsgInput(
  ctx,
  userId,
  text,
  adminState,
  editCache
) {
  const targetUserId = editCache.get(userId);
  if (targetUserId) {
    // تلاش برای پیدا کردن نام کاربر از تاریخچه
    const records = await getUserHistory(targetUserId);
    const targetName =
      records.length > 0 ? records[0].name : `User ${targetUserId}`;

    await setCustomMessage(targetUserId, targetName, text);
    await ctx.reply(`✅ پیام اختصاصی برای **${targetName}** ثبت و فعال شد.`);
    editCache.delete(userId);
  } else {
    await ctx.reply('❌ خطا: کاربر مشخص نیست. لطفاً مجدد تلاش کنید.');
  }
}
