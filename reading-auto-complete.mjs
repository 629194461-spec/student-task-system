import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

// Back up before converting existing records. Stars and pet events are written
// with the status change so an interrupted restart cannot lose or double awards.
export function completeLegacyReading(db, { dataDir, publishPetEvent, timestamp = new Date().toISOString() }) {
  const pending = db.prepare(`SELECT c.*, p.stars, b.title, b.total_pages FROM reading_checkins c
    JOIN reading_plans p ON p.id=c.plan_id JOIN reading_books b ON b.id=p.book_id
    WHERE c.status='pending_review' ORDER BY c.checkin_date, c.id`).all();
  const planCount = Number(db.prepare('SELECT COUNT(*) AS count FROM reading_plans WHERE needs_review<>0').get().count);
  let backupPath = '';
  if (pending.length || planCount) {
    const backupDir = join(dataDir, 'backups');
    mkdirSync(backupDir, { recursive: true });
    backupPath = join(backupDir, `before-reading-auto-complete-${timestamp.replace(/[:.]/g, '-')}-${randomUUID()}.db`);
    db.prepare('VACUUM INTO ?').run(backupPath);
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE reading_plans SET needs_review=0, updated_at=? WHERE needs_review<>0').run(timestamp);
      for (const check of pending) {
        const reward = db.prepare('SELECT SUM(stars) AS stars FROM rewards WHERE reading_checkin_id=?').get(check.id);
        const stars = reward.stars ?? check.stars;
        db.prepare("UPDATE reading_checkins SET status='completed', awarded_stars=?, reviewed_at=?, reviewed_by=NULL, updated_at=? WHERE id=?").run(stars, timestamp, timestamp, check.id);
        db.prepare(`UPDATE reading_plans SET current_page=MAX(current_page, ?),
          status=CASE WHEN status='active' AND MAX(current_page, ?) >= ? THEN 'awaiting_confirmation' ELSE status END,
          updated_at=? WHERE id=?`).run(check.end_page, check.end_page, check.total_pages, timestamp, check.plan_id);
        if (reward.stars === null && stars > 0) db.prepare('INSERT INTO rewards (student_id,task_id,reading_checkin_id,stars,message,created_at) VALUES (?,NULL,?,?,?,?)').run(check.student_id, check.id, stars, `阅读打卡：${check.title}`, timestamp);
        const event = { eventType: 'READING_COMPLETED', sourceType: 'reading_complete', sourceId: String(check.id), studentId: check.student_id, petId: check.submitted_active_pet_id || null, businessDate: check.pet_business_date || check.checkin_date, requestedDelta: 5, occurredAt: timestamp, reason: `完成阅读打卡：${check.title}` };
        const eventId = createHash('sha256').update(`${event.eventType}:${event.studentId}:${event.sourceId}`).digest('hex');
        db.prepare('INSERT OR IGNORE INTO pet_pending_events (event_id,event_type,source_id,student_id,pet_id,business_date,payload,created_at) VALUES (?,?,?,?,?,?,?,?)').run(eventId, event.eventType, event.sourceId, event.studentId, event.petId, event.businessDate, JSON.stringify(event), timestamp);
      }
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  // Retry the durable queue even if a previous run already converted the records.
  for (const event of db.prepare("SELECT payload FROM pet_pending_events WHERE event_type='READING_COMPLETED' AND status<>'done' ORDER BY created_at,event_id").all()) publishPetEvent(JSON.parse(event.payload));
  return { completedCount: pending.length, planCount, backupPath };
}
