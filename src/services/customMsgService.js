import { CustomMessageModel } from '../database/models.js';

export async function getActiveCustomMessage(userId) {
  try {
    const record = await CustomMessageModel.findOne({ userId, isActive: true });
    return record ? record.content : null;
  } catch (e) {
    console.error(e);
    return null;
  }
}

export async function setCustomMessage(userId, name, content) {
  try {
    await CustomMessageModel.findOneAndUpdate(
      { userId },
      { userId, name, content, isActive: true, updatedAt: new Date() },
      { upsert: true, new: true }
    );
  } catch (e) {
    console.error('Error setting custom msg:', e);
  }
}

export async function getAllCustomMessages() {
  return await CustomMessageModel.find().sort({ updatedAt: -1 });
}

export async function toggleCustomMessageStatus(userId) {
  const record = await CustomMessageModel.findOne({ userId });
  if (record) {
    record.isActive = !record.isActive;
    await record.save();
    return record.isActive;
  }
  return false;
}

export async function getCustomMessageRecord(userId) {
  return await CustomMessageModel.findOne({ userId });
}

export async function deleteCustomMessage(userId) {
  await CustomMessageModel.deleteOne({ userId });
}
