import { SettingModel, StateModel } from '../database/models.js';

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

// مدیریت ID پیام‌های شروع/پایان برای حذف خودکار
export async function saveMsgId(key, msgId) {
  try {
    await StateModel.findOneAndUpdate(
      { key },
      { value: msgId },
      { upsert: true, new: true }
    );
  } catch (e) {
    console.error(e);
  }
}

export async function getMsgId(key) {
  try {
    const r = await StateModel.findOne({ key });
    return r ? r.value : null;
  } catch (e) {
    return null;
  }
}

export async function deleteMsgId(key) {
  try {
    await StateModel.deleteOne({ key });
  } catch (e) {
    console.error(e);
  }
}
