import { RecordModel } from '../database/models.js';
import { getTehranTime } from '../utils/timeUtils.js';

export async function saveRecord(newRecord) {
  try {
    await RecordModel.create(newRecord);
    console.log(`💾 در دیتابیس ثبت شد: ${newRecord.name}`);
  } catch (e) {
    console.error('❌ خطا در ذخیره رکورد:', e);
  }
}

export async function hasUserRegisteredToday(userId) {
  const today = getTehranTime().dateOnly;
  const exists = await RecordModel.exists({
    userId: userId,
    formattedDate: { $regex: new RegExp(`^${today}`) }
  });
  return !!exists;
}

export async function getTodaysRanking() {
  const { dateOnly } = getTehranTime();
  try {
    const todayRecords = await RecordModel.find({
      formattedDate: { $regex: new RegExp(`^${dateOnly}`) }
    });
    todayRecords.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    return todayRecords;
  } catch (e) {
    console.error('Error fetching ranking:', e);
    return [];
  }
}

export async function getAllParticipants() {
  try {
    return await RecordModel.aggregate([
      {
        $group: {
          _id: '$userId',
          count: { $sum: 1 },
          name: { $last: '$name' },
          userId: { $first: '$userId' }
        }
      },
      { $sort: { count: -1 } }
    ]);
  } catch (e) {
    console.error('Error fetching participants:', e);
    return [];
  }
}

export async function getUserHistory(userId) {
  try {
    return await RecordModel.find({ userId: userId }).sort({ timestamp: -1 });
  } catch (e) {
    console.error('Error fetching history:', e);
    return [];
  }
}
